// src/workpiece-view/scene-source.ts —— 上游的那一头（asset 那一层 → 引擎来拉的接口）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀第三段）；大刀第十一刀搬到新的线上，第十三刀（改）起只听部件图（edited 2026-11-23）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
//   只经 asset 那一层的读的面和订阅的口、走法的出口、引擎的接口、这个文件夹的显示几何。施工单 ai-docs/20261121-big-knife-workorder.md「第十一刀」。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号、changedSince、留着的日志拿掉，改成开账（cursor）；加 placementOf。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）：加 placementsUnder（选中的部件下面的每一份摆放）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，小刀「脏归算出来的表」）：不再被推。发布时这一层只立记号；翻账在引擎取账的那一刻。
//   每本引擎开的账底下开两本：工件的账（只要表、说明、JSON）和实例化物体的表的账（第五十三刀起；摆放的账第五十四刀删了）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十四刀）：几何不再自己切，读同一份 document 的切好的网格（mesh-cuts.ts，构造时递进来）。第六十一刀丙：切好的那一份删了，显示读名单上的 MeshRead（src/freeform/mesh-read.ts）。
// 它认识：走法交出来的物体、一份形状（geometry_type 是 mesh 的 asset）、它的表、引擎的接口。它只读、只听：不写、不开步、不碰撤销。
// 账 = 到取的这一刻为止写过的（第五十一刀，统筹 11-26：拿掉「发布过」那个记号，不听发布）。引擎只在一帧开头来拉；写的人在同一个事件里写完就发布，
//   拉的那一刻没有没发布的写。一步开着时来取 = 照样取到这一段，之后发布了再取不重复、不漏。
//   take：开账后的第一次 = 底下两本取掉、交 null。之后每次都取底下两本（没写过的自己交空），
//   翻成「几何要重拿的」「位置表要重拿的」两组（底下两本 = 工件的账 + 实例化物体的表的账，第五十三刀）；表的账交 null（从头重算过）= 交 null。
//   层的眼睛变了 = 这本账记「位置表全部」（take 时往下走、算出是哪些）。
// 留着的只有开着的账：每本 = 底下两本 + 「眼睛变了」「全部重拿」两个记号。
//   不问部件图（第五十四刀）：摆着一样东西的那些行 = 表的 instancesOf，矩阵 = matricesInto。不留每个物体的任何东西、顶点、矩阵、读出来的 JSON。
//   哪一行摆着什么、矩阵、藏不藏、在哪层、找不找得到 = 读实例化物体的表（document.instances(root)，第五十三刀）；画不画 = 摆放表（当时是 drawn.ts，上岸表第 79 件删了）。
// 代价（指导意见）：发布 = 这一层什么都不做；take = 随两本账交来的长度（眼睛变了 = 扫一遍表的列）；
//   placements = 摆着它的那些行 × 每行往上看一遍层的眼睛 + 一次成批读矩阵；placementOf = 表上按路径找那一行 + 往上看一遍；pools = 表全部走一遍；geometry = 现算那一份。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 103 件）：placementsUnder 删了（选中的部件改画外框，选中的标记搬进 src/derived-data/selection-marks）。
// edited 2026-11-27 by Claude Opus 5.5（Catsup小弟，大刀第五十四刀第 2 条）：placements / placementOf / placementsUnder 不再从根往下走、不再问部件图（parts 参数拿掉）；
//   位置表的先后 = 稳定（一行活着时相对别的行不变，统筹 11-27），不再是「id 从小到大」。眼睛变了照着表往下数所有的行（不用 columns()：槽号不出元婴）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十一刀第四处）：拿掉「发布过」的记号和听发布的订阅，take 每次都翻底下两本。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十三刀）：读的那一半全读实例化物体的表（document.instances(root)），不再 walk；
//   翻账只开表的账 + 工件的账（摆放的账收掉，统筹 11-26 B）；位置表带 ids、先后 = id 从小到大；pathOf 拿掉。画不画只问 drawn.ts（上岸表第 79 件起 = 摆放表）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十五刀「引擎手里的那一份进名单」）：末尾加 listEngineHeld——引擎手里的那一份登记进 document 的名单（每个视图一行）。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 79 件）：「哪几行画、每份几何摆在哪几行」不再在这里拼、不再在这里开账——读摆放表（src/derived-data/placements，
//   和吸附、拾取拿到的是同一份）。移走的：实例表的那本账、「眼睛变了」的记号、构造时递的眼睛（层的眼睛现在是摆放表的参数 eyes，壳去 set）、自己判画不画（drawn.ts 删了）。
//   位置表要重拿的 = 摆放表交给下游的「哪几份几何动过」（每本引擎开的账底下 = 工件的账 + 摆放表的一份订阅）。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 96 件）：几何那一半也移走了。「交给显示的三角形和线」是一样派生数据（src/derived-data/display-geometry，名单上 DisplayGeometry），
//   这里不再在元婴上开账、不再认识它读哪几张表哪几列（ShapeDisplay 那个把手删了）。每本引擎开的账底下 = 两样派生数据的订阅：显示的几何 + 摆放表。
//   这个文件现在剩的：把两样派生数据接到画的引擎的接口上（pools / geometry / placements / placementOf / cursor）、数「没画的各几个」、引擎手里那一份的对照（listEngineHeld）。
//   显示的几何报「动过」的那几份，这里两组都报（几何要重拿 + 位置表要重拿）：它报的里面有「是不是形状变了」（整个加了 / 没了、种类换了），这时那份几何摆不摆跟着变；
//   派生数据的账不分这两种，所以只改了形状的也多报一次位置表（多报，不漏）。
// edited 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀）：一份几何带着的 image_mapping 的每一行原样交给渲染引擎——UV 列变成三角形上的属性 "uv:" + 列名，行里的图 = 贴图的 id（图的 GUID）；
//   哪一行画成什么是渲染引擎和以后的材质的事。图的像素不归这里：总接线递一个口（DisplayImages；产品里是绘制系统的 openPaintImagePixels），这里只转手——
//   texture(id) 问它要像素，每本引擎开的账底下多一本它的订阅（哪几张图的像素要重拿）。没递 = 没有一张图拿得到像素（面照白模画）。
//   行里写的图在不在、是不是图、读不读得了，这里不判断：拿不到像素 = 那个口交 null。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 11 刀）：texture(id) 记着这个入口上一次交出去的那一份的号、问的时候带上，上游答变了的矩形（TexturePixels.changed），原样转给渲染引擎。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 14 刀）：图的像素的口也可以交一张已经在显卡上的贴图（TextureOnGraphics），原样转给渲染引擎；显示不看里面。
import type { DocumentChangeSubscription, AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import type { OccurrenceId, Occurrences } from "../document-model/expansion/index.ts";
import { DRAWN, SCENE, placementsOf, type Placements } from "../derived-data/placements/index.ts";
import { displayGeometriesOf } from "../derived-data/of-document.ts";
import type { LINE_FLAG_FACES, LINE_FLAG_SMOOTH, DisplayGeometries, DisplayGeometry } from "../derived-data/display-geometry/index.ts";   // 两个常量只拿它们的类型（typeof）
import { geometryDigest, placementsDigest, type LINE_FLAG, type AttrArray, type Held, type HeldJson, type HeldSource, type PoolGeometry, type PoolId, type PoolPlacements, type SceneCursor, type SceneDelta, type SceneSource, type TextureId, type TextureOnGraphics, type TexturePixels } from "../minccino/contract/scene-source.ts";

/** 图的像素的口（总接线递；显示不 import 交它的那一家）：一张图现在的像素（拿不到 = null）、开一本账记哪几张图的像素要重拿。 */
export interface DisplayImages {
  /** have = 这个显示入口上一次从这个口拿到的那一份的号（没有就不给）；交回的 serial = 这一份的号，changed = 从 have 那一份到这一份只有这个矩形变了（不给 = 整张）。
   *  交回的可以是像素（TexturePixels），也可以是一张已经在显卡上的贴图（TextureOnGraphics；绘制工单第 14 刀）：哪一种由交的那一家定，显示原样转给渲染引擎。 */
  pixels(image: Guid, have?: number): ((TexturePixels | TextureOnGraphics) & { readonly serial?: number }) | null;
  subscribe(): { take(): readonly Guid[]; close(): void };
}
/** UV 列在渲染引擎的接口上的属性名。 */
/** 线的 flag 的打包规则两头各写一份（派生数据不认识渲染引擎，渲染引擎什么都不 import）；这里是唯一两头都认识的地方：两份值不一样 = 这一句编译不过。
 *  绘制工单第 57 刀（2026-12-15，Claude Fable 5.2）。往 flag 里加一位 = 两头各加、这里的类型加一格。 */
type SameType<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const LINE_FLAGS_MATCH: SameType<typeof LINE_FLAG, { readonly FACES: typeof LINE_FLAG_FACES; readonly SMOOTH: typeof LINE_FLAG_SMOOTH }> = true;
void LINE_FLAGS_MATCH;
const uvAttribute = (column: string): string => `uv:${column}`, texelsAttribute = (column: string): string => `texels:${column}`;

/** 一本开着的账。底下两本都是派生数据的订阅：显示的几何（哪几份几何的样子动过、是不是形状变了）+ 摆放表（哪几份几何的摆放动过：摆放、藏、层、眼睛、生、死都在里面）。
 *  reset = 全部重拿（开账后的第一次）。 */
interface Book { readonly geo: ReturnType<DisplayGeometries["subscribe"]>; readonly pl: ReturnType<Placements["subscribe"]>; /** 图的像素的账（没递那个口 = null）。 */ readonly img: ReturnType<DisplayImages["subscribe"]> | null; reset: boolean; open: boolean }
/** 显示那一层要的文档的口：读的面、订阅变动、名单、occurrence 的表（document 结构上就是）。 */
interface Src { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription;
  readonly derived: Parameters<typeof placementsOf>[0]["derived"] & Parameters<typeof displayGeometriesOf>[0]["derived"];
  /** 这个根的实例化物体的表（第五十二刀）。 */
  occurrences(root: Guid): Occurrences }

export class AssetSceneSource implements SceneSource {
  readonly #books = new Set<Book>();
  #skipped = { missing: 0, notMesh: 0, unreadable: 0 };

  readonly #t: Occurrences;
  readonly #p: Placements;
  readonly #display: DisplayGeometries;
  readonly #images: DisplayImages | null;
  /** 带图的几何交出去的那一份（跟着派生数据留着的那一份走，它没了这一份也没了）。 */
  readonly #withImages = new WeakMap<DisplayGeometry, PoolGeometry>();
  /** src = asset 那一层读的面 + 开工件的账的口 + occurrence 的表 + 名单（document 就是；不要写的面）。
   *  层的眼睛不在这里递：它是这个根的摆放表的参数（placementsOf(doc, root).eyes，壳去 set）。
   *  images = 图的像素的口（绘制工单第 4 刀）；不给 = 没有一张图拿得到像素。 */
  constructor(src: Src, root: Guid, images?: DisplayImages) {
    if (!src || typeof src.subscribeChanges !== "function" || typeof src.occurrences !== "function") throw new Error("AssetSceneSource: src is the reader + cursor + instances of the workpiece (the document)");
    this.#display = displayGeometriesOf(src);   // 这份文档交给显示的三角形和线：跟 document 同寿命，第一次问才开
    this.#p = placementsOf(src, root);   // 这个根的摆放表：跟 document 同寿命，显示、吸附、拾取同一份
    this.#t = this.#p.table;
    if (images !== undefined && (!images || typeof images.pixels !== "function" || typeof images.subscribe !== "function")) throw new Error("AssetSceneSource: images is { pixels(image), subscribe() }");
    this.#images = images ?? null;
  }
  /** 上一次全部走一遍（pools）时没画的，各几个物体。 */
  get skipped(): { readonly missing: number; readonly notMesh: number; readonly unreadable: number } { return { ...this.#skipped }; }
  /** 开着的账一起关。 */
  dispose(): void { for (const b of this.#books) { b.open = false; b.geo.close(); b.pl.close(); b.img?.close(); } this.#books.clear(); }

  cursor(): SceneCursor {
    const b: Book = { geo: this.#display.subscribe(), pl: this.#p.subscribe(), img: this.#images ? this.#images.subscribe() : null, reset: true, open: true };
    this.#books.add(b);
    return {
      take: (): SceneDelta | null => {
        if (!b.open) throw new Error("AssetSceneSource: this cursor is closed");
        const { reset } = b;
        b.reset = false;
        if (reset) { b.geo.take(); b.pl.take(); b.img?.take(); return null; }
        const g = new Set<Guid>(), p = new Set<Guid>();
        const textures = b.img ? b.img.take() : [];   // 全部重拿时贴图也全部重拿：这一本取掉就行
        if (!this.#translate(b, g, p)) return null;
        return { geometry: [...g], placements: [...p], textures };
      },
      close: (): void => { b.open = false; b.geo.close(); b.pl.close(); b.img?.close(); this.#books.delete(b); },
    };
  }

  pools(): readonly PoolId[] {
    const out = new Set<PoolId>(), readable = new Map<Guid, boolean>();
    const sk = { missing: 0, notMesh: 0, unreadable: 0 };
    this.#dfs(this.#t.root, (_id, asset) => {
      if (this.#isMesh(asset)) {
        let ok = readable.get(asset);
        if (ok === undefined) readable.set(asset, (ok = this.geometry(asset) !== null));   // 只为数「读不懂」：每个 asset 这一趟算一次，不留
        if (!ok) sk.unreadable++;
        out.add(asset);
      } else sk.notMesh++;
      return true;
    }, () => { sk.missing++; });
    this.#skipped = sk;
    return [...out];
  }

  geometry(pool: PoolId): PoolGeometry | null {
    const g = this.#display.geometry(pool);   // 留着的那一份（派生数据：没动过就不重算）
    if (!g) return null;
    if (g.imageMapping.length === 0) { const plain: Omit<DisplayGeometry, "imageMapping"> = g; return plain; }   // 不带图：原样那一份（多出来的几格是空的，渲染引擎不看）
    // 带着图的行：UV 列挂到三角形的属性上（数组还是那一份，不抄），行原样交
    const made = this.#withImages.get(g);
    if (made) return made;   // 同一份留着的几何 = 同一份交出去的（没动的时候两次问是同一份）
    const attributes: Record<string, AttrArray> = { ...g.tris.attributes };
    for (const [column, a] of Object.entries(g.uvs)) attributes[uvAttribute(column)] = a;
    for (const [column, a] of Object.entries(g.uvTexels)) attributes[texelsAttribute(column)] = a;
    const out: PoolGeometry = { tris: { ...g.tris, attributes }, groups: g.groups, lines: g.lines, ...(g.hiddenLines ? { hiddenLines: g.hiddenLines } : {}), points: g.points, ...(g.faceEdges ? { faceEdges: g.faceEdges } : {}),
      imageMapping: g.imageMapping.map((r) => (r.image === null ? { name: r.name, uv: uvAttribute(r.uv), texels: texelsAttribute(r.uv) } : { name: r.name, texture: r.image, uv: uvAttribute(r.uv), texels: texelsAttribute(r.uv) })) };
    this.#withImages.set(g, out);
    return out;
  }

  texture(id: TextureId): TexturePixels | TextureOnGraphics | null {
    if (!this.#images) return null;
    // 这个入口上一次交出去的是哪一份（号）：问的时候带上，上游答「从那一份到现在变了哪一块」（绘制工单第 11 刀：只重传改到的那一块）
    const px = this.#images.pixels(id, this.#serials.get(id));
    if (px && px.serial !== undefined) this.#serials.set(id, px.serial); else this.#serials.delete(id);
    return px;
  }
  /** 每张贴图上一次交给渲染引擎的那一份的号。 */
  readonly #serials = new Map<TextureId, number>();

  placements(pool: PoolId): PoolPlacements {
    const ids = this.#isMesh(pool) ? this.#p.ofAsset(pool).rows : [], m = new Float64Array(12 * ids.length);   // 画的那几行、先后稳定：摆放表说的
    this.#t.matricesInto(ids, m);
    return { count: ids.length, ids: Float64Array.from(ids), matrices: m };
  }

  placementOf(path: readonly string[]): { readonly pool: PoolId; readonly id: number } | null {
    const t = this.#t, id = t.occurrence(path);
    if (id === undefined || !(this.#p.mask(id) & DRAWN)) return null;
    const pool = t.asset(id);
    return this.#isMesh(pool) ? { pool, id } : null;   // 画得出来（往上一路都看过）的形状的一行 = 在 placements 里
  }

  // ───── 读表

  #isMesh(g: Guid): boolean { return this.#display.isShape(g); }
  /** 从 from 往下（深度优先，孩子照部件的先后）走表里画得出来的行；不画的那一行连同下面都不走（找不到的叫 missing）。visit 交回 false = 不往下。 */
  #dfs(from: OccurrenceId, visit: (id: OccurrenceId, asset: Guid) => boolean, missing?: () => void): void {
    const t = this.#t, stack: OccurrenceId[] = [from];
    while (stack.length) {
      const id = stack.pop()!;
      const why = this.#p.whyNotDrawn(id);
      if (why !== null) { if (why === "missing") missing?.(); continue; }
      if (!visit(id, t.asset(id))) continue;
      const ks = t.children(id);
      for (let i = ks.length - 1; i >= 0; i--) stack.push(ks[i]);
    }
  }

  // ───── 翻账

  /** 翻账：取底下两本。显示的几何交来「哪几份动过」→ 几何要重拿、位置表也重拿（见文件头）；摆放表交来「哪几份几何的摆放动过」→ 是形状的那几份的位置表要重拿。
   *  哪一本交「全部」（它整份被名单扔掉重来）= 交 false（全部重拿）。 */
  #translate(b: Book, g: Set<Guid>, p: Set<Guid>): boolean {
    const keys = b.pl.take(), geo = b.geo.take();
    if (keys === "all" || geo === "all") return false;
    if (geo) for (const x of geo) { g.add(x); p.add(x); }
    if (keys) for (const k of keys) if (k !== SCENE && this.#isMesh(k)) p.add(k);
    return true;
  }
}

/** 引擎手里的那一份的对照（大刀第四十五刀）：一个视图一份，名字带视图（name）。
 *  snapshot = 先叫引擎把账上的拿完（每帧开头那一下），再问它手里每份形状的摘要；
 *  scratch = 现在从头问这一层每份形状该是什么（放置零个的引擎会放掉，不算），拍同样的摘要。
 *  上岸表第 93 件（edited 2026-11-29 by Claude Fable 5.2；user：三种不是 DerivedData 的老行「用甲，保持旧行为就行」）：它不是 DerivedData，名单不收，所以不再上名单——
 *  历史作废时叫引擎全部重拿，改成听 document 现成的 onBroken；两张照片交给拿着这个对象的人自己比（乱走的测试在比；文档的开发检查暂时不比它）。
 *  上岸表第 96 件（user 没反对的读法，Claude Fable 5.2）：回到名单上的是「交给显示的三角形和线」那样派生数据（DisplayGeometry）；引擎手里显卡上的这一份不是派生数据
 *  （基类不能替它从头算，扔了要重传），照旧不上名单、由拿着这个对象的人比。dispose = 不再听。 */
export interface HeldCheck { readonly name: string; snapshot(): HeldJson; scratch(): HeldJson; dispose(): void }
export function listEngineHeld(doc: { onBroken(fn: () => void): () => void }, name: string, src: SceneSource, engine: HeldSource): HeldCheck {
  if (!engine || typeof engine.takeSource !== "function" || typeof engine.refetchSource !== "function" || typeof engine.held !== "function") throw new Error(`listEngineHeld ${name}: engine has takeSource(), refetchSource() and held()`);
  if (!doc || typeof doc.onBroken !== "function") throw new Error(`listEngineHeld ${name}: doc has onBroken()`);
  const off = doc.onBroken(() => { engine.refetchSource(); });
  return Object.freeze({
    name,
    snapshot() { engine.takeSource(); return engine.held(); },
    scratch() { return heldFromScratch(src); },
    dispose() { off(); },
  });
}
function heldFromScratch(src: SceneSource): Held {
  return [...src.pools()].sort().flatMap((p) => { const pl = src.placements(p); return pl.count === 0 ? [] : [[p, geometryDigest(src.geometry(p)), placementsDigest(pl)] as const]; });
}
