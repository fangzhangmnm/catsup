// src/systems/paint/base/open-stroke.ts —— 一笔：笔尖的单子、笔迹缓冲、跟着这一步走。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀；归属 = 那一页 8.1、8.3，user 12-16 定）。
//
// 知道：这一步里在一张图的一个图层上画过的每一笔的笔尖的单子；什么时候让笔迹缓冲跟上现在的表面；把它上了色的图交给那个图层的伪图层；什么时候开着、收了没有。
// 不知道：笔迹缓冲在 CPU 上还是显卡上、怎么攒（./stroke-coverage.ts；绘制返工工单第 4 刀）、画画内核、怎么合成、图层里面、伪图层怎么落进图层（收笔时叫的人落）、UV 怎么铺、画布多大（原样递给笔迹缓冲）、命令的参数。
//
// 两样东西分开：
//   · 源头 =【还没有提交的真相】（用语规范 H42）：每一笔的笔尖（只追加）和笔，加上「开着没有」。每个记号记下那一刻的长度；回到记号 = 截短。
//   · 缓存 = 笔迹缓冲（./stroke-coverage.ts）。照派生数据的规矩管：扔了只会慢。源头变短了、表面动过、缓冲自己说不在了（显卡画面丢了、画布换了大小）= 扔掉、另开一份、照源头从头重算，只有这一条路；只是笔尖多了 = 接着算。
//     表面动没动过 = 自己在 derived attributes 上订阅一本账（reads.ts 的 surfaceTouched：点的位置、面的圈、那一列 UV）。只比对象不够：只挪了点时派生数据是原地补的，对象不换。
//     （第 4 刀以前听的是「每一格归谁」：没人问过它时它不报，而显卡的那一份从不问它。）
//     这一笔自己要来的新位置不算动过（laying）：铺只给没有位置的 face 位置，已经攒着的 texel 一格不挪，接着算。
// 尾巴 = 还会变的那几颗笔尖：每次 extend 整个换掉，以定了的为底重算，从不进源头、不落进图层；回到记号之后尾巴是空的。
//
// 铺过哪些 face 也是源头（绘制返工工单第 10 刀，2026-12-16）：laying 记下，跟着记号截短；收笔时交回其中一个看得见的 texel 都没画到的几张，UV 删不删是叫的人和 auto uv 的事。
//   记的是面的行号，面没有不变的身份：这一笔开着时存着的面增删过 = 行号作不得数，收笔时一张都不交、说 stale（第 30 刀，2026-12-17；user 批）。
//   认的是元婴那本账上「面这张表加删过行」（写 uv、挪点不算）；不看 derived attributes 的账：有修改器时那边写什么都报整张换过。「作不得数」跟着记号走。
//
// 跟着这一步走 = 不交记录的参与者（StepParticipant）。名字 = paint.stroke:<图>:<图层>，一步里一个图层一个，先后的几笔都在它里面；所以两张图、两个图层上可以同时各开着一笔。
//   回到记号的那一下只改源头、不重算（那时文档还在往回退）；重算在下一次 extend、finish，或者下一次发布问 visibleChanges 的时候。
// 往笔里加一样会改变结果的东西 = 加进 StrokeBrush 和 keyOf，不然两支不一样的笔会续成一笔。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { PaintingRect } from "../../../paint-blob/painting.ts";
import { unionRect, type PseudoLayer } from "../../../paint-blob/pseudo-layer.ts";
import { derivedAttributesOf } from "../../../derived-data/of-document.ts";
import type { CommandContext, StepParticipant } from "../../api/registry.ts";
import { cancel, finalSurface, surfaceTouched } from "../reads.ts";
import { openTipCoverage, type StrokeCoverage, type StrokeSurface } from "./stroke-coverage.ts";

export interface StrokeBrush {
  /** sRGB，0–1。 */
  readonly color: readonly [number, number, number];
  readonly hardness: number;
  readonly accumulate: "max" | "over";
  readonly erase: boolean;
  readonly pixel: boolean;
  /** 像素笔几格宽；不是像素笔、没给（照单子里的球）= null。 */
  readonly pixelSize: number | null;
}
/** 画在哪：哪个定义、照哪一列 UV、哪张图的哪个图层、那个图层的伪图层；canvas = 那张图现在多大（随时问，原样递给笔迹缓冲）。 */
export interface StrokePlace { readonly asset: Guid; readonly column: string; readonly image: Guid; readonly layer: number; readonly pseudoLayer: PseudoLayer; canvas(): { readonly width: number; readonly height: number } }
/** 参与者报的「看得见的变了」：哪张图的哪个图层、画布上哪一块。 */
export interface StrokeVisibleChange { readonly image: Guid; readonly layer: number; readonly rect: PaintingRect }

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

/** 一笔的源头。key = 续不续得成同一笔只比它。 */
type Source = { readonly key: string; readonly asset: Guid; readonly column: string; readonly brush: StrokeBrush; readonly tips: Growing; /** 为这一笔铺的存着的面，照铺的先后。 */ readonly laid: number[]; /** 这一笔开了之后，存着的面增删过：laid 的行号作不得数。 */ stale: boolean };
/** 一个记号记下的：那时有几笔、最后一笔的单子多长、铺过几张面、那些行号作不作数、它开着没有。 */
interface Mark { readonly strokes: number; readonly length: number; readonly laid: number; readonly stale: boolean; readonly open: boolean }

const NO_TIPS = new Float64Array(0);
const NAME = "paint.stroke:";
const nameOf = (image: Guid, layer: number): string => `${NAME}${image}:${layer}`;
const keyOf = (p: StrokePlace, b: StrokeBrush): string => JSON.stringify([p.asset, p.column, b.color[0], b.color[1], b.color[2], b.hardness, b.accumulate, b.erase, b.pixel, b.pixelSize]);

export class OpenStroke implements StepParticipant {
  readonly name: string;
  readonly records = false;
  readonly #image: Guid; readonly #layer: number;
  readonly #slot: PseudoLayer;
  readonly #canvas: StrokePlace["canvas"];
  /** 命令的上下文里活得和文档一样久的那一样（不留 call）。 */
  readonly #ctx: Pick<CommandContext, "derivedData">;
  readonly #surfaceTouched: ReturnType<ReturnType<typeof derivedAttributesOf>["tablesTouched"]["subscribe"]>;
  /** 元婴的账：只用来认存着的面增删过没有。 */
  readonly #stored: ReturnType<CommandContext["derivedData"]["subscribeChanges"]>;
  // 源头
  readonly #strokes: Source[] = [];
  readonly #marks: Mark[] = [];
  #open = false;
  #tail: Float64Array = NO_TIPS;
  // 缓存：笔迹缓冲（没开 = null）；#done = 它攒到了单子的第几个数；#fresh = 尾巴也是照现在的源头算的
  #coverage: StrokeCoverage | null = null;
  #done = 0;
  #fresh = false;
  /** 这一笔碰到过没铺上的 face（手动的 UV map）：以后铺上了，前面的笔尖在那上面也要算，所以不接着算、从头算。 */
  #passedOver = false;
  // 交出去的
  #shown: PaintingRect | null = null;
  #said: PaintingRect | null = null;
  #left = false;

  constructor(ctx: CommandContext, place: StrokePlace) {
    this.name = nameOf(place.image, place.layer); this.#image = place.image; this.#layer = place.layer; this.#slot = place.pseudoLayer; this.#canvas = place.canvas;
    this.#ctx = Object.freeze({ derivedData: ctx.derivedData });
    this.#surfaceTouched = derivedAttributesOf(ctx.derivedData).tablesTouched.subscribe();
    this.#stored = ctx.derivedData.subscribeChanges({ tables: true });
  }

  // ───── 对命令
  get isOpen(): boolean { return this.#open; }
  /** 续得成开着的这一笔吗（同一个定义、同一列、同一支笔）。 */
  continues(key: string): boolean { return this.#open && this.#strokes[this.#strokes.length - 1].key === key; }
  /** 新开一笔（上一笔已经收了）。 */
  start(source: Source): void {
    if (this.#open) throw new Error(`${this.name}: the stroke before is still open`);
    this.#stored.take();   // 开之前的增删和这一笔没关系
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
  /** 单子后面接上定了的笔尖，尾巴换成给的这一串。表面读不出来 = false。 */
  extend(tips: Float64Array, tail: Float64Array): boolean {
    if (!this.#open) throw new Error(`${this.name}: no stroke is open`);
    this.#strokes[this.#strokes.length - 1].tips.push(tips); this.#tail = tail.length ? tail.slice() : NO_TIPS;
    this.#fresh = false;
    return this.#refresh();
  }
  /** 收笔：land = 把伪图层这一格落进图层（落完格是空的）；一个 texel 都没画到 = 不叫它。cells = 画到的 texel 有几个；unpainted = 这一笔铺过、一个看得见的 texel 都没画到的存着的面；stale = 铺过几张、可是行号作不得数了（unpainted 是空的）。表面读不出来 = null（没有收）。
   *  land 抛了 = 这一条命令整条退掉，源头跟着回到记号。 */
  finish(land: () => void): { readonly cells: number; readonly unpainted: readonly number[]; readonly stale: boolean } | null {
    if (!this.#open) throw new Error(`${this.name}: no stroke is open`);
    this.#fresh = this.#fresh && !this.#tail.length; this.#tail = NO_TIPS;
    if (!this.#refresh()) return null;
    const s = this.#strokes[this.#strokes.length - 1], on = this.#on(s);
    if (!on) return null;
    this.#lookAtStoredFaces();
    const stale = s.stale && s.laid.length > 0;
    const end = this.#coverage!.finish(on, new Set(stale ? [] : s.laid));   // 笔迹缓冲扔掉之前问
    this.#open = false;   // 先记成收了：land 是一条命令，它做完时元婴会立记号
    if (end.box) { this.#show(end.box, null); land(); this.#shown = null; } else this.#hide();
    this.#forget();
    return { cells: end.cells, unpainted: end.unpainted, stale };
  }
  /** 手上各占多少字节（量内存用）：单子、笔迹缓冲。 */
  get bytes(): { readonly tips: number; readonly coverage: number } { return { tips: this.#strokes.reduce((n, s) => n + s.tips.bytes, this.#tail.byteLength), coverage: this.#coverage?.bytes ?? 0 }; }

  // ───── 参与者的五个回调
  marked(k: number): void {
    this.#lookAtStoredFaces();
    const n = this.#strokes.length, last = n ? this.#strokes[n - 1] : null;
    this.#marks[k] = { strokes: n, length: last?.tips.length ?? 0, laid: last?.laid.length ?? 0, stale: last?.stale ?? false, open: this.#open };
  }
  rewound(k: number): void {
    const m = this.#marks[k];
    if (!m) throw new Error(`${this.name}: no mark ${k}`);
    this.#marks.length = k + 1;
    const same = m.strokes === this.#strokes.length && m.open === this.#open;
    this.#strokes.length = m.strokes; this.#open = m.open; this.#tail = NO_TIPS;
    if (m.strokes) { const last = this.#strokes[m.strokes - 1]; last.tips.length = m.length; last.laid.length = m.laid; last.stale = m.stale; }
    this.#stored.take();   // 文档已经退回那一刻：退的这一路上的增删不算
    this.#fresh = false;
    if (!m.open) { this.#forget(); this.#hide(); }
    else if (!same || m.length < this.#done) this.#forget();
  }
  unfinished(): string | null { return this.#open ? `a stroke in layer ${this.#layer} of image ${this.#image} is still open` : null; }
  left(): void {
    this.#left = true; this.#open = false;
    this.#surfaceTouched.close(); this.#stored.close();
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
  #say(rect: PaintingRect | null): void { if (rect) this.#said = this.#said ? unionRect(this.#said, rect) : rect; }
  #hide(): void { this.#say(this.#shown); this.#shown = null; this.#slot.clear(); }
  /** 把笔迹缓冲现在的图放进那一格。贴图那一种：画面丢了又回来时，合成的人来要贴图的那一下先跟上（重画）再交。 */
  #show(box: PaintingRect, changed: PaintingRect | null): void {
    this.#shown = box; this.#say(changed);
    const erase = this.#strokes[this.#strokes.length - 1].brush.erase, picture = this.#coverage!.picture;
    if ("pixels" in picture) this.#slot.show({ erase, box, pixels: picture.pixels }, changed);
    else this.#slot.show({ erase, box, texture: () => {
      if (this.#open && !this.#left) this.#refresh();
      const now = this.#coverage?.picture;
      return now && "texture" in now ? now.texture() : null;
    } }, changed);
  }
  /** 缓存扔掉：下一次照源头从头算。伪图层那一格不动（它要图时先有下一次 #refresh 换上新的）。 */
  #forget(): void { this.#coverage?.release(); this.#coverage = null; this.#done = 0; this.#fresh = false; }

  /** 这一笔现在的表面；读不出来 = null。 */
  #on(s: Source): StrokeSurface | null {
    const surface = finalSurface(this.#ctx, s.asset, s.column);
    return surface?.uv ? { surface } : null;
  }
  /** 存着的面增删过 = 这一笔记着的行号作不得数。 */
  #lookAtStoredFaces(): void {
    const s = this.#strokes[this.#strokes.length - 1], faces = this.#stored.take()?.get(s?.asset)?.tables.get("face");
    if (s && this.#open && faces && (faces.rows || faces.whole)) s.stale = true;
  }
  /** 表面动过 = 缓存扔掉。 */
  #lookAtSurface(): void {
    const s = this.#strokes[this.#strokes.length - 1], touched = this.#surfaceTouched.take()?.get(s.asset);
    if (touched && surfaceTouched(touched, s.column)) this.#forget();
  }
  /** 让笔迹缓冲和伪图层跟上源头和表面。已经跟上 = 什么都不做。表面读不出来 = false，格清空。 */
  #refresh(): boolean {
    const s = this.#strokes[this.#strokes.length - 1];
    this.#lookAtSurface();
    if (this.#coverage?.lost()) this.#forget();
    if (this.#fresh) return true;
    const on = this.#on(s), anew = this.#coverage === null, brush = { shape: { hardness: s.brush.hardness, accumulate: s.brush.accumulate, pixel: s.brush.pixel, pixelSize: s.brush.pixelSize }, color: s.brush.color };
    const coverage = this.#coverage ??= openTipCoverage(this.#ctx.derivedData, brush, this.#canvas);
    const wrote = on ? coverage.add(on, s.tips.from(this.#done), this.#tail) : false;
    if (wrote === false) { this.#forget(); this.#hide(); return false; }
    this.#done = s.tips.length; this.#fresh = true;
    // 变了的那一块：从头算 = 原来盖着的整块也算变了
    const changed = anew && this.#shown ? (wrote ? unionRect(this.#shown, wrote) : this.#shown) : wrote;
    if (coverage.box) this.#show(coverage.box, changed); else this.#hide();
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
  stroke.start({ key, asset: place.asset, column: place.column, brush, tips: new Growing(), laid: [], stale: false });
  return stroke;
}
