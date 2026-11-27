// src/workpiece-view/scene-source.ts —— 上游的那一头（asset 那一层 → 引擎来拉的接口）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀第三段）；大刀第十一刀搬到新的线上，第十三刀（改）起只听部件图（edited 2026-11-23）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
//   只经 asset 那一层的读的面和订阅的口、走法的出口、引擎的接口、这个文件夹的显示几何。施工单 ai-docs/20261121-big-knife-workorder.md「第十一刀」。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号、changedSince、留着的日志拿掉，改成开账（cursor）；加 placementOf。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）：加 placementsUnder（选中的部件下面的每一份摆放）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，小刀「脏归算出来的表」）：不再被推。发布时这一层只立记号；翻账在引擎取账的那一刻。
//   每本引擎开的账底下开两本：工件的账（只要表、说明、JSON）和摆放的账（PlaceChanges.cursor）。往上问、往下走用 parts（部件的读法）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十四刀）：几何不再自己切，读同一份 document 的切好的网格（mesh-cuts.ts，构造时递进来）。
// 它认识：走法交出来的物体、一份形状（definition_type 是 mesh 的 asset）、它的表、引擎的接口。它只读、只听：不写、不开步、不碰撤销。
// 账：发布时每本开着的账只立一个「发布过」的记号，不算东西（一步开着、还没发布的那一段不立：谁开着一步谁在帧末发布，引擎只在发布之后来拉）。
//   take：开账后的第一次 = 底下两本取掉、交 null。之后没有记号（眼睛也没变）= 交两个空的，底下两本不取、留着；
//   有记号 = 清掉、取底下两本，照第 2 节那张表翻成「几何要重拿的」「位置表要重拿的」两组；摆放的账交 null（从头重算过、重算也坏）= 交 null。
//   层的眼睛变了 = 这本账记「位置表全部」（take 时往下走、算出是哪些）。
// 留着的只有开着的账：每本 = 底下两本 + 「发布过」「眼睛变了」「全部重拿」三个记号。
//   「谁摆着谁」问部件图（parts；第十六刀起它只有这一刻、问到才补账），自己不留。不留每个物体的任何东西、顶点、矩阵、读出来的 JSON。
// 摆放那张表坏着（重算也坏）：它的账交 null = 这本账交 null；往上问、往下走会抛，原样抛出去。
// 代价（指导意见）：发布 = 每本账立一个记号；有记号的 take = 随两本账交来的长度 + 要答的那几样下面走得到的东西数（一批部件先收成不重复的一组，「下面」只走一趟）；
//   placements / pathOf = 只走通到它的那几枝；placementOf = 路径上那一枝 + 通到那份几何的几枝；pools = 全部走一遍；geometry = 现算那一份。没有开着的账 = 发布时什么都不做。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十五刀「引擎手里的那一份进名单」）：末尾加 listEngineHeld——引擎手里的那一份登记进 document 的名单（每个视图一行）。
import type { AssetCursor, AssetChanges, AssetReader, AssetTouched, Guid, JsonPath, JsonStep } from "../../lib/asset-workpiece/index.ts";
import { walk, type Answer, type ExpandedObject, type PartReads, type PlaceCursor, type PlaceEdge } from "../../lib/expansion/index.ts";
import { geometryDigest, placementsDigest, type Held, type HeldJson, type HeldSource, type PoolGeometry, type PoolId, type PoolPlacements, type SceneCursor, type SceneDelta, type SceneSource } from "../minccino/contract/scene-source.ts";

/** 一份形状怎么画（大刀第四十七刀「几何引擎收窄·下」）：登记形状的那个模块交（自由建模 = freeformModule().open(doc).display），boot 递进来；
 *  这一层不认识形状里面是什么，只照它说的读法判「几何要不要重拿」。形状照这里定（用的人这一头）。 */
export interface ShapeDisplay {
  /** 这样东西是不是一份形状（读得懂读不懂都算）。 */
  isShape(g: Guid): boolean;
  /** 交给引擎的几何；不是形状、读不懂 = null。 */
  geometry(g: Guid): PoolGeometry | null;
  /** 几何读到的：tables = 这几种表（整张加了 / 没了 / 行有增删 / 列加了删了 = 重拿）和每种表里读的那几列（改了 = 重拿）；
   *  keys = 这几个 property（改了 = 重拿）；selfKeys = 其中改了还要重答这一样东西本身的。 */
  readonly reads: { readonly tables: ReadonlyMap<string, ReadonlySet<string>>; readonly keys: ReadonlySet<string>; readonly selfKeys: ReadonlySet<string> };
}
/** 位置表里要 X 和 X 下面走得到的那三个 property。 */
const PLACING: ReadonlySet<string> = new Set(["transform", "display", "edit"]);

/** 一本开着的账。底下两本：工件的账、摆放的账。published = 发布过（take 才去翻底下两本）；eyes = 位置表全部要重拿（take 时往下走算出来）；reset = 全部重拿（开账后的第一次）。 */
interface Book { readonly assets: AssetCursor; readonly places: PlaceCursor; published: boolean; eyes: boolean; reset: boolean; open: boolean }
/** 一次发布里要答的：几何的；位置表：它自己（不管是不是网格体：整个加了 / 没了、种类变了，引擎手上那份得丢）、
 *  它自己（是网格体才算）和它下面的、只要它下面的。 */
interface Ask { readonly geometry: Set<Guid>; readonly self: Set<Guid>; readonly selfBelow: Set<Guid>; readonly below: Set<Guid> }
/** 显示那一层要的工件的口：读的面、开账、听发布（document 结构上就是）。 */
interface Src { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor; onChanges(fn: (c: AssetChanges) => void): () => void;
  /** 同一份 document 照名字拿算出来的数据（大刀第四十七刀：形状怎么画 = "ShapeDisplay"）。 */
  readonly derived: { get(name: string): unknown } }
const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

export class AssetSceneSource implements SceneSource {
  readonly #r: AssetReader;
  readonly #root: Guid;
  readonly #eye: (layer: Guid | null) => boolean;
  readonly #parts: PartReads;
  readonly #off: () => void;
  readonly #books = new Set<Book>();
  #skipped = { missing: 0, notMesh: 0, unreadable: 0 };

  readonly #src: Src;
  readonly #places: { cursor(): PlaceCursor };
  readonly #display: ShapeDisplay;
  /** src = asset 那一层读的面 + 开工件的账的口 + 听发布的口（document 就是；不要写的面）。parts = 同一份工件上部件的读法；
   *  places = 同一份工件上开摆放的账的口（PlaceChanges）。cuts = 同一份 document 的切好的网格（mesh-cuts.ts openMeshCuts，大刀第四十四刀：
   *  显示不再自己切，和能吸的样子读同一份）。eye = 这一层开着吗；null = 物体没有层；不给 = 都开着。 */
  constructor(src: Src, parts: PartReads, places: { cursor(): PlaceCursor }, root: Guid, eye?: (layer: Guid | null) => boolean) {
    if (!src || typeof src.cursor !== "function" || typeof src.onChanges !== "function") throw new Error("AssetSceneSource: src is the reader + cursor + onChanges of the workpiece (the document)");
    if (!parts || typeof parts.places !== "function" || typeof parts.placedBy !== "function") throw new Error("AssetSceneSource: parts is the parts reads (places, placedBy, …) of the same workpiece");
    if (!places || typeof places.cursor !== "function") throw new Error("AssetSceneSource: places is something with cursor() (PlaceChanges) on the same workpiece");
    const display = src.derived?.get("ShapeDisplay") as ShapeDisplay | undefined;   // 大刀第四十七刀：照名字拿，登记形状的模块交的
    if (!display || typeof display.isShape !== "function" || typeof display.geometry !== "function" || !display.reads) throw new Error("AssetSceneSource: the document's derived ShapeDisplay is not a shape display (isShape, geometry, reads)");
    this.#display = display;
    this.#src = src; this.#r = src.reader; this.#parts = parts; this.#places = places; this.#root = root; this.#eye = eye ?? (() => true);
    this.#off = src.onChanges(() => { for (const b of this.#books) b.published = true; });   // 发布时只立记号
  }
  /** 上一次全部走一遍（pools）时没画的，各几个物体。 */
  get skipped(): { readonly missing: number; readonly notMesh: number; readonly unreadable: number } { return { ...this.#skipped }; }
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void { for (const b of this.#books) b.eyes = true; }
  /** 不再听，开着的账一起关。 */
  dispose(): void { this.#off(); for (const b of this.#books) { b.open = false; b.assets.close(); b.places.close(); } this.#books.clear(); }

  cursor(): SceneCursor {
    const b: Book = { assets: this.#src.cursor({ json: true, tables: true }), places: this.#places.cursor(), published: false, eyes: false, reset: true, open: true };
    this.#books.add(b);
    return {
      take: (): SceneDelta | null => {
        if (!b.open) throw new Error("AssetSceneSource: this cursor is closed");
        const { published, eyes, reset } = b;
        b.published = false; b.eyes = false; b.reset = false;
        if (reset) { b.assets.take(); b.places.take(); return null; }
        const g = new Set<Guid>(), p = new Set<Guid>();
        if (published && !this.#translate(b, g, p)) return null;
        if (eyes) this.#meshBelow([this.#root], p);
        return { geometry: [...g], placements: [...p] };
      },
      close: (): void => { b.open = false; b.assets.close(); b.places.close(); this.#books.delete(b); },
    };
  }

  pools(): readonly PoolId[] {
    const out = new Set<PoolId>(), readable = new Map<Guid, boolean>();
    const sk = { missing: 0, notMesh: 0, unreadable: 0 };
    walk(this.#r, this.#root, (o) => {
      const v = this.#visible(o);
      if (v !== "draw") { if (v === "missing") sk.missing++; return "skip"; }
      if (this.#isMesh(o.asset)) {
        let ok = readable.get(o.asset);
        if (ok === undefined) readable.set(o.asset, (ok = this.geometry(o.asset) !== null));   // 只为数「读不懂」：每个 asset 这一趟算一次，不留
        if (!ok) sk.unreadable++;
        out.add(o.asset);
      } else sk.notMesh++;
      return o.looped ? "skip" : "descend";
    });
    this.#skipped = sk;
    return [...out];
  }

  geometry(pool: PoolId): PoolGeometry | null {
    return this.#display.geometry(pool);   // 大刀第四十七刀：怎么画归登记形状的模块
  }

  placements(pool: PoolId): PoolPlacements {
    let m = new Float64Array(12 * 4), n = 0;
    this.#walkTo(pool, (o) => {
      if (12 * (n + 1) > m.length) { const g = new Float64Array(m.length * 2); g.set(m); m = g; }
      m.set(o.matrix, 12 * n); n++;
      return true;
    });
    return { count: n, matrices: m.slice(0, 12 * n) };
  }

  placementOf(path: readonly string[]): { readonly pool: PoolId; readonly index: number } | null {
    // 顺着路径往下走到那个物体（只走路径上的那一枝）；它是网格体、画得出来，再数它是那份几何的第几个放置
    let hit: ExpandedObject["asset"] | null = null;
    walk(this.#r, this.#root, (o): Answer => {
      if (this.#visible(o) !== "draw") return "skip";
      if (o.depth > 0 && o.part !== path[o.depth - 1]) return "skip";
      if (o.depth === path.length) { hit = o.asset; return "stop"; }
      return o.looped ? "skip" : "descend";
    });
    if (hit === null || !this.#isMesh(hit)) return null;
    const pool: PoolId = hit;
    let k = 0, index = -1;
    this.#walkTo(pool, (o) => {
      const p = o.path();
      if (p.length === path.length && p.every((x, j) => x === path[j])) { index = k; return false; }
      k++; return true;
    });
    return index < 0 ? null : { pool, index };
  }

  /** 每一条路径下面（含它自己）画得出来的每一份摆放（大刀第三十五刀：选中的部件整个标出来）。全部走一遍，按 placements 的先后数号。 */
  placementsUnder(paths: readonly (readonly string[])[]): { readonly pool: PoolId; readonly index: number }[] {
    const out: { pool: PoolId; index: number }[] = [];
    if (!paths.length) return out;
    const k = new Map<Guid, number>();
    walk(this.#r, this.#root, (o): Answer => {
      if (this.#visible(o) !== "draw") return "skip";
      if (this.#isMesh(o.asset)) {
        const i = k.get(o.asset) ?? 0; k.set(o.asset, i + 1);
        const p = o.path();
        if (paths.some((h) => h.length <= p.length && h.every((x, j) => x === p[j]))) out.push({ pool: o.asset, index: i });
      }
      return o.looped ? "skip" : "descend";
    });
    return out;
  }

  pathOf(pool: PoolId, i: number): string[] {
    let k = 0, out: string[] = [];
    this.#walkTo(pool, (o) => { if (k++ === i) { out = o.path(); return false; } return true; });
    return out;
  }

  // ───── 走法

  /** 这个物体画不画：藏着、层关着 = hidden；找不到 = missing；绕回来的照样算到（不往下由调用的人管）。 */
  #visible(o: ExpandedObject): "draw" | "hidden" | "missing" {
    if (o.hidden || !this.#eye(o.layer)) return "hidden";
    if (o.missing) return "missing";
    return "draw";
  }
  #isMesh(g: Guid): boolean { return this.#display.isShape(g); }

  /** 只走通到 pool 的那几枝，每摆到一次 pool（且它是网格体）叫一次 hit；hit 交回 false = 停。 */
  #walkTo(pool: Guid, hit: (o: ExpandedObject) => boolean): void {
    if (!this.#isMesh(pool)) return;
    const up = this.#above(pool);
    if (this.#root !== pool && !up.has(this.#root)) return;
    walk(this.#r, this.#root, (o): Answer => {
      if (this.#visible(o) !== "draw") return "skip";
      if (o.asset === pool && !hit(o)) return "stop";
      return !o.looped && up.has(o.asset) ? "descend" : "skip";
    }, { into: (asset) => asset === pool || up.has(asset) });
  }
  /** 从「谁摆着谁」往上问：哪些 asset 摆着（一层一层）pool。跟着通到它的路走，不看整个场景。 */
  #above(pool: Guid): Set<Guid> {
    const out = new Set<Guid>(), todo = [pool];
    const v = this.#parts;
    while (todo.length) for (const g of v.placedBy(todo.pop()!)) if (!out.has(g)) { out.add(g); todo.push(g); }
    return out;
  }
  /** self 里的每一样自己（是网格体才算），加上 from 里每一样下面（顺着「谁摆着谁」一层一层往下）走得到的网格体，收进 into。一趟走完，共用一份走过的。 */
  #meshBelow(from: Iterable<Guid>, into: Set<Guid>, self: Iterable<Guid> = from): void {
    for (const x of self) if (this.#isMesh(x)) into.add(x);
    const v = this.#parts, seen = new Set<Guid>(), todo: Guid[] = [];
    for (const x of from) for (const y of v.places(x)) if (!seen.has(y)) { seen.add(y); todo.push(y); }
    while (todo.length) {
      const g = todo.pop()!;
      if (this.#isMesh(g)) into.add(g);
      for (const y of v.places(g)) if (!seen.has(y)) { seen.add(y); todo.push(y); }
    }
  }

  // ───── 翻账

  /** 翻账：取底下两本，照第 2 节那张表算出两组（变了的边由摆放的账交来），加进 g / p。摆放的账交 null（全部重来）= 交 false。 */
  #translate(b: Book, g: Set<Guid>, p: Set<Guid>): boolean {
    const edges = b.places.take(), touched = b.assets.take();
    if (edges === null) return false;
    const ask: Ask = { geometry: new Set(), self: new Set(), selfBelow: new Set(), below: new Set() };
    if (touched) for (const [x, a] of touched) this.#ask(x, a, ask);
    for (const e of edges) ask.selfBelow.add(e.asset);
    for (const x of ask.self) p.add(x);
    this.#meshBelow([...ask.selfBelow, ...ask.below], p, ask.selfBelow);
    for (const x of ask.geometry) g.add(x);
    return true;
  }
  /** 一样东西变了的那些 → 第 2 节那张表。 */
  #ask(x: Guid, a: AssetTouched, ask: Ask): void {
    for (const t of a.json) {
      if (t.children === null) this.#address(x, t.at, ask);
      else {
        const { by, ids, sub } = t.children;
        for (const id of ids) {
          const step: JsonStep = by === null ? String(id) : { by, is: id };
          this.#address(x, [...t.at, step, ...sub], ask);
        }
      }
    }
    for (const [k, tt] of a.tables) {
      const reads = this.#display.reads.tables.get(k);
      if (!reads) continue;
      if (tt.whole || tt.rows || tt.columnsChanged) { ask.geometry.add(x); continue; }   // 整张加了 / 没了 / 换了、行有增删、列加了删了（不说是哪列：多报）
      if (tt.columns.some((n) => reads.has(n))) ask.geometry.add(x);
    }
    if (a.notes) ask.geometry.add(x);
  }
  /** 一处写的完整地址 → 要答什么。 */
  #address(x: Guid, at: JsonPath, ask: Ask): void {
    if (at.length === 0) { ask.geometry.add(x); ask.self.add(x); ask.below.add(x); return; }
    const k = at[0];
    if (typeof k === "string" && this.#display.reads.keys.has(k)) { ask.geometry.add(x); if (this.#display.reads.selfKeys.has(k)) ask.self.add(x); return; }
    if (typeof k === "string" && PLACING.has(k)) { ask.selfBelow.add(x); return; }
    if (k !== "parts") return;
    if (at.length <= 2) { ask.below.add(x); return; }                         // parts 本身，或者 parts 里的一项本身
    const item = at[1], key = at[2];
    const placing = key === "asset" || (key === "override" && (at.length === 3 || (typeof at[3] === "string" && PLACING.has(at[3]))));
    if (!placing) return;                                                      // 一项的别的键、override 里别的 property
    if (typeof item === "string") { ask.below.add(x); return; }               // parts 不是带 guid 的清单：照它整张答
    const it = this.#r.find(x, ["parts", item]);
    if (!isObj(it) || !isObj(it.asset) || typeof it.asset.ref !== "string") return;  // 这一项照地址读不到了（没了这件事另有一处会报）
    ask.selfBelow.add(it.asset.ref);
  }
}

/** 名单上的一行（形状照 document 的 derived.add 收的那一个写；新的线里别处不许 import lib/document）。 */
interface HeldRow { rebuild(): void; readonly fault: null; readonly loadBearing: boolean; snapshot(): HeldJson; scratch(): HeldJson }
/** 引擎手里的那一份进名单（大刀第四十五刀）：一个视图一行，名字带视图（name）。
 *  snapshot = 先叫引擎把账上的拿完（每帧开头那一下），再问它手里每份形状的摘要；
 *  scratch = 现在从头问这一层每份形状该是什么（放置零个的引擎会放掉，不算），拍同样的摘要；
 *  rebuild = 叫引擎全部重拿；不承重。乱走时名单自动对照：看住的是整条路——这一层把账翻成「哪几份要重拿」、引擎照着重拿。交回拿掉这一行的函数。 */
export function listEngineHeld(doc: { readonly derived: { add(name: string, row: HeldRow): () => void } }, name: string, src: SceneSource, engine: HeldSource): () => void {
  if (!engine || typeof engine.takeSource !== "function" || typeof engine.refetchSource !== "function" || typeof engine.held !== "function") throw new Error(`listEngineHeld ${name}: engine has takeSource(), refetchSource() and held()`);
  return doc.derived.add(name, {
    rebuild() { engine.refetchSource(); }, fault: null, loadBearing: false,
    snapshot() { engine.takeSource(); return engine.held(); },
    scratch() { return heldFromScratch(src); },
  });
}
function heldFromScratch(src: SceneSource): Held {
  return [...src.pools()].sort().flatMap((p) => { const pl = src.placements(p); return pl.count === 0 ? [] : [[p, geometryDigest(src.geometry(p)), placementsDigest(pl)] as const]; });
}
