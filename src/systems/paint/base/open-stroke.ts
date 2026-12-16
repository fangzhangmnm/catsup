// src/systems/paint/base/open-stroke.ts —— 一笔：笔尖的单子、笔迹缓冲、跟着这一步走。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀；归属 = 那一页 8.1、8.3，user 12-16 定）。
//
// 知道：这一步里在一张图的一个图层上画过的每一笔从哪来（笔尖的单子，或者一批 face）；照现在的表面算出笔迹缓冲；上了色交给那个图层的伪图层；什么时候开着、收了没有。
// 不知道：画画内核、怎么合成、图层里面、伪图层怎么落进图层（收笔时叫的人落）、UV 怎么铺、画布多大、命令的参数。
//
// 两样东西分开：
//   · 源头 =【还没有提交的真相】（用语规范 H42）：每一笔的笔尖（只追加）和笔，加上「开着没有」。每个记号记下那一刻的长度；回到记号 = 截短。
//   · 缓存 = 定了的笔迹缓冲，和尾巴的那一层。照派生数据的规矩管：扔了只会慢。源头变短了、表面或者「每一格归谁」动过 = 照源头从头重算；只是笔尖多了 = 接着算。
//     表面动没动过 = 自己在派生数据「每一格归谁」上订阅一本账（它听三角形和那一列 UV）。只比对象不够：只挪了点时那一份是原地补的，对象不换。
//     这一笔自己要来的新位置不算动过（laying）：铺只给没有位置的 face 位置，已经攒着的 texel 一格不挪，接着算。
// 尾巴 = 还会变的那几颗笔尖：每次 extend 整个换掉，以定了的为底重算，从不进源头、不落进图层；回到记号之后尾巴是空的。
//
// 铺过哪些 face 也是源头（绘制返工工单第 10 刀，2026-12-16）：laying 记下，跟着记号截短；收笔时交回其中一个看得见的 texel 都没画到的几张，UV 删不删是叫的人和 auto uv 的事。
//
// 跟着这一步走 = 不交记录的参与者（StepParticipant）。名字 = paint.stroke:<图>:<图层>，一步里一个图层一个，先后的几笔都在它里面；所以两张图、两个图层上可以同时各开着一笔。
//   回到记号的那一下只改源头、不重算（那时文档还在往回退）；重算在下一次 extend、finish，或者下一次发布问 visibleChanges 的时候。
// 往笔里加一样会改变结果的东西 = 加进 StrokeBrush 和 keyOf，不然两支不一样的笔会续成一笔。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { PaintingRect } from "../../../paint-blob/painting.ts";
import { unionRect, type PseudoLayer } from "../../../paint-blob/pseudo-layer.ts";
import { texelOwnersOf } from "../../../derived-data/of-document.ts";
import { texelOwnersKeyAsset, type TexelOwnersOf } from "../../../derived-data/texel-owners/index.ts";
import { COVERAGE_ONE } from "../../../utilities/tip-coverage/index.ts";
import type { CommandContext, StepParticipant } from "../../api/registry.ts";
import { cancel, finalSurface, texelOwners } from "../reads.ts";
import { coverFaces, coverTips, type TexelCoverage } from "./tips-on-surface.ts";

export interface StrokeBrush {
  /** sRGB，0–1。 */
  readonly color: readonly [number, number, number];
  readonly hardness: number;
  readonly accumulate: "max" | "over";
  readonly erase: boolean;
  readonly pixel: boolean;
}
/** 画在哪：哪个定义、照哪一列 UV、哪张图的哪个图层、那个图层的伪图层。 */
export interface StrokePlace { readonly asset: Guid; readonly column: string; readonly image: Guid; readonly layer: number; readonly pseudoLayer: PseudoLayer }
/** 参与者报的「看得见的变了」：哪张图的哪个图层、画布上哪一块。 */
export interface StrokeVisibleChange { readonly image: Guid; readonly layer: number; readonly rect: PaintingRect }

/** 笔迹缓冲一块多大（texel）；一块的名字 = 行 × TILE_KEY + 列。 */
const TILE = 256, TILE_KEY = 65536;
/** 落成每通道 8 位之后看得见（四舍五入不是 0）。 */
const visible = (units: number): boolean => Math.round((units / COVERAGE_ONE) * 255) > 0;

/** 矩形长到含 (x, y) 这个 texel。 */
const grown = (b: PaintingRect | null, x: number, y: number): PaintingRect => (b && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h ? b : b ? unionRect(b, { x, y, w: 1, h: 1 }) : { x, y, w: 1, h: 1 });

/** 一块笔迹缓冲：一格一个 0–32768 的整数，一块一块按需要开。 */
class CoverageBuffer implements TexelCoverage {
  #tiles = new Map<number, Uint16Array>();
  /** 写过的 texel 围着的矩形。 */
  box: PaintingRect | null = null;
  at(x: number, y: number): number {
    const t = this.#tiles.get(Math.floor(y / TILE) * TILE_KEY + Math.floor(x / TILE));
    return t ? t[(y % TILE) * TILE + (x % TILE)] : 0;
  }
  put(x: number, y: number, units: number): void {
    const key = Math.floor(y / TILE) * TILE_KEY + Math.floor(x / TILE);
    let t = this.#tiles.get(key);
    if (!t) this.#tiles.set(key, t = new Uint16Array(TILE * TILE));
    t[(y % TILE) * TILE + (x % TILE)] = units;
    this.box = grown(this.box, x, y);
  }
  clear(): void { if (this.#tiles.size) this.#tiles = new Map(); this.box = null; }
  get bytes(): number { return this.#tiles.size * TILE * TILE * 2; }
}

/** 这一遍写进 into 的：围着的矩形；比 before 多出来几个看得见的 texel。 */
class Written {
  box: PaintingRect | null = null;
  gained = 0;
  readonly #before: CoverageBuffer; readonly #into: CoverageBuffer;
  constructor(before: CoverageBuffer, into: CoverageBuffer) { this.#before = before; this.#into = into; }
  put(x: number, y: number, units: number): void {
    if (visible(units) && !visible(this.#before.at(x, y))) this.gained++;
    this.#into.put(x, y, units);
    this.box = grown(this.box, x, y);
  }
}

/** 一串只追加、能截短的数。 */
class Growing {
  #data = new Float64Array(0);
  length = 0;
  push(more: Float64Array): void {
    const to = this.length + more.length;
    if (to > this.#data.length) { const d = new Float64Array(Math.max(to, 2 * this.#data.length)); d.set(this.#data.subarray(0, this.length)); this.#data = d; }
    this.#data.set(more, this.length); this.length = to;
  }
  from(i: number): Float64Array { return this.#data.subarray(i, this.length); }
  get bytes(): number { return this.#data.byteLength; }
}

/** 一笔的源头：照笔尖，或者照一批存着的 face（每个 texel 吃满）。key = 续不续得成同一笔只比它。 */
type Source = { readonly key: string; readonly asset: Guid; readonly column: string; readonly brush: StrokeBrush; readonly tips: Growing; readonly faces: ReadonlySet<number> | null; /** 为这一笔铺的存着的面，照铺的先后。 */ readonly laid: number[] };
/** 一个记号记下的：那时有几笔、最后一笔的单子多长、铺过几张面、它开着没有。 */
interface Mark { readonly strokes: number; readonly length: number; readonly laid: number; readonly open: boolean }

const NO_TIPS = new Float64Array(0);
const NAME = "paint.stroke:";
const nameOf = (image: Guid, layer: number): string => `${NAME}${image}:${layer}`;
const keyOf = (p: StrokePlace, b: StrokeBrush): string => JSON.stringify([p.asset, p.column, b.color[0], b.color[1], b.color[2], b.hardness, b.accumulate, b.erase, b.pixel]);

export class OpenStroke implements StepParticipant {
  readonly name: string;
  readonly records = false;
  readonly #image: Guid; readonly #layer: number;
  readonly #slot: PseudoLayer;
  /** 命令的上下文里活得和文档一样久的那一样（不留 call）。 */
  readonly #ctx: Pick<CommandContext, "derivedData">;
  readonly #surfaceTouched: ReturnType<ReturnType<typeof texelOwnersOf>["subscribe"]>;
  // 源头
  readonly #strokes: Source[] = [];
  readonly #marks: Mark[] = [];
  #open = false;
  #tail: Float64Array = NO_TIPS;
  // 缓存：#settled 算到了单子的第几个数（faces：1 = 算过了）；#fresh = 尾巴也是照现在的源头算的
  readonly #settled = new CoverageBuffer();
  readonly #tailOver = new CoverageBuffer();
  #done = 0;
  #fresh = false;
  /** 这一笔碰到过没铺上的 face（手动的 UV map）：以后铺上了，前面的笔尖在那上面也要算，所以不接着算、从头算。 */
  #passedOver = false;
  /** 画到的（落成每通道 8 位看得见的）texel 有几个：定了的、只在尾巴里的。 */
  #settledCells = 0; #tailCells = 0;
  // 交出去的
  #shown: PaintingRect | null = null;
  #said: PaintingRect | null = null;
  #left = false;

  constructor(ctx: CommandContext, place: StrokePlace) {
    this.name = nameOf(place.image, place.layer); this.#image = place.image; this.#layer = place.layer; this.#slot = place.pseudoLayer;
    this.#ctx = Object.freeze({ derivedData: ctx.derivedData });
    this.#surfaceTouched = texelOwnersOf(ctx.derivedData).subscribe();
  }

  // ───── 对命令
  get isOpen(): boolean { return this.#open; }
  /** 续得成开着的这一笔吗（同一个定义、同一列、同一支笔）。 */
  continues(key: string): boolean { return this.#open && this.#strokes[this.#strokes.length - 1].key === key; }
  /** 新开一笔（上一笔已经收了）。 */
  start(source: Source): void {
    if (this.#open) throw new Error(`${this.name}: the stroke before is still open`);
    this.#strokes.push(source); this.#open = true; this.#tail = NO_TIPS; this.#passedOver = false;
    this.#forget();
  }
  /** 叫的人替这一笔铺新 face（在 extend 之前）。lay 只许给还没有位置的 face 位置，有位置的一格不挪；交回铺上了哪几张存着的面（null = 没铺，这个 UV map 不归 auto uv 管）。
   *  先看一遍账（别人动过 = 照旧从头算），铺完把自己这一下从账上划掉。没铺上过 = 不划（见 #passedOver）。 */
  laying(lay: () => readonly number[] | null): void {
    this.#lookAtSurface();
    const placed = lay();
    if (placed) this.#strokes[this.#strokes.length - 1].laid.push(...placed);
    if (!placed) this.#passedOver = true;
    else if (!this.#passedOver) this.#surfaceTouched.take();
  }
  /** 单子后面接上定了的笔尖，尾巴换成给的这一串。交回这一笔到现在画到的 texel 有几个（尾巴也算）；表面读不出来 = null。 */
  extend(tips: Float64Array, tail: Float64Array): number | null {
    if (!this.#open) throw new Error(`${this.name}: no stroke is open`);
    this.#strokes[this.#strokes.length - 1].tips.push(tips); this.#tail = tail.length ? tail.slice() : NO_TIPS;
    this.#fresh = false;
    return this.#refresh() ? this.#settledCells + this.#tailCells : null;
  }
  /** 收笔：land = 把伪图层这一格落进图层（落完格是空的）；一个 texel 都没画到 = 不叫它。cells = 画到的 texel 有几个；unpainted = 这一笔铺过、一个看得见的 texel 都没画到的存着的面。表面读不出来 = null（没有收）。
   *  land 抛了 = 这一条命令整条退掉，源头跟着回到记号。 */
  finish(land: () => void): { readonly cells: number; readonly unpainted: readonly number[] } | null {
    if (!this.#open) throw new Error(`${this.name}: no stroke is open`);
    this.#tail = NO_TIPS; this.#fresh = this.#fresh && !this.#tailOver.box;
    if (!this.#refresh()) return null;
    const cells = this.#settledCells, unpainted = this.#unpainted();   // 笔迹缓冲扔掉之前问
    this.#open = false;   // 先记成收了：land 是一条命令，它做完时元婴会立记号
    if (this.#shown) { land(); this.#shown = null; }
    this.#forget();
    return { cells, unpainted };
  }
  /** 手上各占多少字节（量内存用）：单子、笔迹缓冲（定了的加尾巴）。 */
  get bytes(): { readonly tips: number; readonly coverage: number } { return { tips: this.#strokes.reduce((n, s) => n + s.tips.bytes, this.#tail.byteLength), coverage: this.#settled.bytes + this.#tailOver.bytes }; }

  // ───── 参与者的五个回调
  marked(k: number): void { const n = this.#strokes.length; this.#marks[k] = { strokes: n, length: n ? this.#strokes[n - 1].tips.length : 0, laid: n ? this.#strokes[n - 1].laid.length : 0, open: this.#open }; }
  rewound(k: number): void {
    const m = this.#marks[k];
    if (!m) throw new Error(`${this.name}: no mark ${k}`);
    this.#marks.length = k + 1;
    const same = m.strokes === this.#strokes.length && m.open === this.#open;
    this.#strokes.length = m.strokes; this.#open = m.open; this.#tail = NO_TIPS;
    if (m.strokes) { const last = this.#strokes[m.strokes - 1]; last.tips.length = m.length; last.laid.length = m.laid; }
    this.#fresh = false;
    if (!m.open) { this.#forget(); this.#hide(); }
    else if (!same || m.length < this.#done) this.#forget();
  }
  unfinished(): string | null { return this.#open ? `a stroke in layer ${this.#layer} of image ${this.#image} is still open` : null; }
  left(): void {
    this.#left = true; this.#open = false;
    this.#surfaceTouched.close();
    this.#hide(); this.#forget();
    this.#strokes.length = 0; this.#marks.length = 0; this.#tail = NO_TIPS;
  }
  visibleChanges(): StrokeVisibleChange | null {
    if (this.#open && !this.#left) this.#refresh();   // 回到过记号、表面被别的命令动过：发布之前让伪图层跟上。表面读不出来 = 格清空了，下一次 extend / finish 会说
    const rect = this.#said;
    this.#said = null;
    return rect && { image: this.#image, layer: this.#layer, rect };
  }

  // ───── 里面
  /** 这一笔铺过的面里，归它的 texel（mirror、细分出来的也算它的）一个看得见的都没画到的几张。笔迹缓冲要是跟上了的。 */
  #unpainted(): number[] {
    const s = this.#strokes[this.#strokes.length - 1];
    if (!s.laid.length) return [];
    const surface = finalSurface(this.#ctx, s.asset, s.column), owners = texelOwners(this.#ctx, s.asset, s.column);
    if (!surface || !owners) return [];
    const laid = new Set(s.laid), painted = new Set<number>(), placed = new Set<number>();
    owners.polygonFaces.forEach((faces, i) => {
      const mine = faces.map((f) => surface.storedFace(f)).filter((f) => laid.has(f));
      if (!mine.length) return;
      for (const f of mine) placed.add(f);
      if (mine.some((f) => !painted.has(f)) && this.#paintedIn(owners, i)) for (const f of mine) painted.add(f);
    });
    return [...placed].filter((f) => !painted.has(f)).sort((a, b) => a - b);
  }
  /** 归第 i 块多边形的 texel 里有没有看得见的笔迹。 */
  #paintedIn(owners: TexelOwnersOf, i: number): boolean {
    const P = owners.polygons[i];
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    for (let k = 0; k < P.length; k += 2) { u0 = Math.min(u0, P[k]); u1 = Math.max(u1, P[k]); v0 = Math.min(v0, P[k + 1]); v1 = Math.max(v1, P[k + 1]); }
    const x1 = Math.min(owners.width, Math.ceil(u1)), y1 = Math.min(owners.height, Math.ceil(v1));
    for (let y = Math.max(0, Math.floor(v0)); y < y1; y++) for (let x = Math.max(0, Math.floor(u0)); x < x1; x++) if (owners.owner[y * owners.width + x] === i && visible(this.#settled.at(x, y))) return true;
    return false;
  }
  #say(rect: PaintingRect | null): void { if (rect) this.#said = this.#said ? unionRect(this.#said, rect) : rect; }
  #hide(): void { this.#say(this.#shown); this.#shown = null; this.#slot.clear(); }
  /** 缓存扔掉：下一次照源头从头算。伪图层那一格不动（它要像素时先有下一次 #refresh 换上新的）。 */
  #forget(): void { this.#settled.clear(); this.#tailOver.clear(); this.#done = 0; this.#settledCells = 0; this.#tailCells = 0; this.#fresh = false; }

  /** 表面或者「每一格归谁」动过 = 缓存扔掉。 */
  #lookAtSurface(): void {
    const s = this.#strokes[this.#strokes.length - 1], touched = this.#surfaceTouched.take();
    if (touched && (touched === "all" || [...touched].some((key) => texelOwnersKeyAsset(key) === s.asset))) this.#forget();
  }
  /** 让笔迹缓冲和伪图层跟上源头和表面。已经跟上 = 什么都不做。表面读不出来 = false，格清空。 */
  #refresh(): boolean {
    const s = this.#strokes[this.#strokes.length - 1];
    this.#lookAtSurface();
    if (this.#fresh) return true;
    const surface = finalSurface(this.#ctx, s.asset, s.column), owners = texelOwners(this.#ctx, s.asset, s.column);
    if (!surface || !surface.uv || !owners) { this.#forget(); this.#hide(); return false; }
    // 变了的那一块：从头算 = 原来盖着的整块加新的整块；接着算 = 换下来的尾巴加这一次写到的
    let changed = this.#done === 0 ? this.#shown : this.#tailOver.box;
    const settled = this.#settled, over = this.#tailOver, written = new Written(settled, settled), tail = new Written(settled, over);
    over.clear();
    const shape = { hardness: s.brush.hardness, accumulate: s.brush.accumulate, pixel: s.brush.pixel };
    if (s.faces) { if (this.#done === 0) coverFaces(surface, owners, s.faces, COVERAGE_ONE, written); this.#done = 1; }
    else if (s.tips.length > this.#done) { coverTips(surface, owners, s.tips.from(this.#done), shape, settled, written); this.#done = s.tips.length; }
    if (this.#tail.length) coverTips(surface, owners, this.#tail, shape, settled, tail);
    this.#settledCells += written.gained; this.#tailCells = tail.gained;
    for (const r of [written.box, tail.box]) if (r) changed = changed ? unionRect(changed, r) : r;
    this.#fresh = true;
    const box = settled.box && over.box ? unionRect(settled.box, over.box) : settled.box ?? over.box;
    if (!box) { this.#hide(); return true; }
    this.#shown = box; this.#say(changed);
    const [r, g, b] = s.brush.color;
    this.#slot.show({ erase: s.brush.erase, box, pixels: (rect) => {
      const px = new Uint8Array(4 * rect.w * rect.h);
      for (let cy = 0, o = 0; cy < rect.h; cy++) for (let cx = 0; cx < rect.w; cx++, o += 4) {
        const x = rect.x + cx, y = rect.y + cy, c = Math.max(settled.at(x, y), over.at(x, y)) / COVERAGE_ONE;
        if (c === 0) continue;
        px[o] = Math.round(r * c * 255); px[o + 1] = Math.round(g * c * 255); px[o + 2] = Math.round(b * c * 255); px[o + 3] = Math.round(c * 255);
      }
      return px;
    } }, changed);
    return true;
  }
}

/** 这张图的这个图层上开着的那一笔；没有开着的 = null。 */
export function openStrokeOn(ctx: CommandContext, image: Guid, layer: number): OpenStroke | null { const s = ctx.participants.get(nameOf(image, layer)) as OpenStroke | undefined; return s?.isOpen ? s : null; }
/** 这一步里，这几个图层上除了 (image, layer) 还画过别的笔没有（收了的也算）。 */
export function otherStrokesOn(ctx: CommandContext, places: Iterable<{ readonly image: Guid; readonly layer: number }>, image: Guid, layer: number): boolean {
  for (const p of places) if ((p.image !== image || p.layer !== layer) && ctx.participants.get(nameOf(p.image, p.layer))) return true;
  return false;
}
/** 发布的第二栏（VisibleChanges.participants）里一笔报的那几份；别家的参与者报的不看。 */
export function strokeVisibleChanges(participants: ReadonlyMap<string, object>): StrokeVisibleChange[] { return [...participants].filter(([name]) => name.startsWith(NAME)).map(([, said]) => said as StrokeVisibleChange); }

/** 这一步里这个图层的那一个参与者：没有就建、登记。 */
function strokesOn(ctx: CommandContext, place: StrokePlace): OpenStroke {
  const had = ctx.participants.get(nameOf(place.image, place.layer)) as OpenStroke | undefined;
  if (had) return had;
  const made = new OpenStroke(ctx, place);
  ctx.participants.register(made);
  return made;
}
const otherOpen = (cmd: string, place: StrokePlace): never => cancel(cmd, "strokeOpen", { image: place.image, layer: place.layer }, `another stroke is still open in layer ${place.layer} of image ${place.image} (finish it first)`);

/** 照笔尖的一笔：这支笔在这里开着 = 续它；没有开着的 = 新开；开着的是别的一笔 = 这条命令不做，说 strokeOpen。 */
export function openTipsStroke(ctx: CommandContext, cmd: string, place: StrokePlace, brush: StrokeBrush): OpenStroke {
  const stroke = strokesOn(ctx, place), key = keyOf(place, brush);
  if (stroke.continues(key)) return stroke;
  if (stroke.isOpen) otherOpen(cmd, place);
  stroke.start({ key, asset: place.asset, column: place.column, brush, tips: new Growing(), faces: null, laid: [] });
  return stroke;
}
/** 照一批存着的 face 的一笔：归它们的每个 texel 吃满这个颜色。开着的是别的一笔 = 这条命令不做，说 strokeOpen。 */
export function openFacesStroke(ctx: CommandContext, cmd: string, place: StrokePlace, color: readonly [number, number, number], faces: ReadonlySet<number>): OpenStroke {
  const stroke = strokesOn(ctx, place);
  if (stroke.isOpen) otherOpen(cmd, place);
  stroke.start({ key: "faces", asset: place.asset, column: place.column, brush: { color, hardness: 1, accumulate: "max", erase: false, pixel: true }, tips: new Growing(), faces: new Set(faces), laid: [] });
  return stroke;
}
