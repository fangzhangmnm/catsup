// src/workpiece-view/scene-source.ts —— 上游的那一头（asset 那一层 → 引擎来拉的接口）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀第三段）；大刀第十一刀搬到新的线上，第十三刀（改）起只听部件图（edited 2026-11-23）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
//   只经 asset 那一层的读的面和订阅的口、走法的出口、引擎的接口、这个文件夹的显示几何。施工单 ai-docs/20261121-big-knife-workorder.md「第十一刀」。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号、changedSince、留着的日志拿掉，改成开账（cursor）；加 placementOf。
// 听 PlaceChanges 的 onSettled（大刀第二十二刀第 4 节：显示那一段搬出了部件图；edited 2026-11-25 Opus）；往上问、往下走用 parts（部件的读法）。
//   收到两个 null（从头重算过）= 每本开着的账记「全部重拿」。
// 它认识：走法交出来的物体、一份形状（definition_type 是 mesh 的 asset）、它的表、引擎的接口。它只读、只听：不写、不开步、不碰撤销。
// 账：每收到一次发布，照第 2 节那张表算出「几何要重拿的」「位置表要重拿的」两组，记进每本开着的账（两组都空 = 不记）。
//   层的眼睛变了 = 每本账记「位置表全部」（take 时才往下走、算出是哪些）；部件图交来两个 null = 每本账记「全部重拿」。
//   一步开着、还没发布的那一段不记：谁开着一步谁在帧末发布，引擎只在发布之后来拉。
// 留着的只有开着的账：每本 = 几何要重拿的一组 + 位置表要重拿的一组 + 「位置表全部」「全部重拿」两个记号。take 交出去就清。
//   「谁摆着谁」问部件图（parts；第十六刀起它只有这一刻、问到才补账），自己不留。不留每个物体的任何东西、顶点、矩阵、读出来的 JSON。
// 部件图坏着（重算也坏）：它不往下叫（这一段的发布显示听不到），往上问、往下走会抛，原样抛出去；rebuild() 之后收到两个 null = 说不清。
// 代价（指导意见）：收到一次发布 = 随清单的长度 + 要答的那几样下面走得到的东西数（一批部件先收成不重复的一组，「下面」只走一趟）；
//   placements / pathOf = 只走通到它的那几枝；placementOf = 路径上那一枝 + 通到那份几何的几枝；pools = 全部走一遍；geometry = 现算那一份。没有开着的账 = 收到发布什么都不算。
import type { AssetDoc, AssetChange, AssetChanges, AssetReader, Guid, JsonPath, JsonStep } from "../../lib/asset-workpiece/index.ts";
import { walk, type Answer, type ExpandedObject, type PartReads, type PlaceEdge, type Settled } from "../../lib/expansion/index.ts";
import type { PoolGeometry, PoolId, PoolPlacements, SceneCursor, SceneDelta, SceneSource } from "../minccino/contract/scene-source.ts";
import { displayGeometry, READ_COLUMNS } from "./display-geometry.ts";
import { meshTablesOf } from "../../lib/mesh/index.ts";   // 大刀第二十七刀甲：拼读表的那一样搬进 lib/mesh

/** 四种图元的表：加了、没了、行有增删 = 几何要重拿。 */
const PRIMS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
/** 表的种类 → 显示几何读的那几列。 */
const READS: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const m = new Map<string, Set<string>>();
  for (const x of READ_COLUMNS) { const [k, c] = x.split("."); let s = m.get(k); if (!s) m.set(k, (s = new Set())); s.add(c); }
  return m;
})();
/** 位置表里要 X 和 X 下面走得到的那三个 property。 */
const PLACING: ReadonlySet<string> = new Set(["transform", "display", "edit"]);

/** 一本开着的账。eyes = 位置表全部要重拿（take 时往下走算出来）；reset = 全部重拿（开账后的第一次也是）。 */
interface Book { geometry: Set<Guid>; placements: Set<Guid>; eyes: boolean; reset: boolean; open: boolean }
/** 一次发布里要答的：几何的；位置表：它自己（不管是不是网格体：整个加了 / 没了、种类变了，引擎手上那份得丢）、
 *  它自己（是网格体才算）和它下面的、只要它下面的。 */
interface Ask { readonly geometry: Set<Guid>; readonly self: Set<Guid>; readonly selfBelow: Set<Guid>; readonly below: Set<Guid> }
const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

export class AssetSceneSource implements SceneSource {
  readonly #r: AssetReader;
  readonly #root: Guid;
  readonly #eye: (layer: Guid | null) => boolean;
  readonly #parts: PartReads;
  readonly #off: () => void;
  readonly #books = new Set<Book>();
  #skipped = { missing: 0, notMesh: 0, unreadable: 0 };

  /** src = asset 那一层读的面（不要写的面）。parts = 同一份工件上部件的读法；places = 同一份工件上能 onSettled 的（PlaceChanges），显示只听它。
   *  eye = 这一层开着吗；null = 物体没有层；不给 = 都开着。 */
  constructor(src: { readonly reader: AssetReader }, parts: PartReads, places: { onSettled(fn: Settled): () => void },
              root: Guid, eye?: (layer: Guid | null) => boolean) {
    if (!parts || typeof parts.places !== "function" || typeof parts.placedBy !== "function") throw new Error("AssetSceneSource: parts is the parts reads (places, placedBy, …) of the same workpiece");
    if (!places || typeof places.onSettled !== "function") throw new Error("AssetSceneSource: places is something with onSettled (PlaceChanges) on the same workpiece");
    this.#r = src.reader; this.#parts = parts; this.#root = root; this.#eye = eye ?? (() => true);
    this.#off = places.onSettled((c, edges) => this.#settled(c, edges));
  }
  /** 上一次全部走一遍（pools）时没画的，各几个物体。 */
  get skipped(): { readonly missing: number; readonly notMesh: number; readonly unreadable: number } { return { ...this.#skipped }; }
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void { for (const b of this.#books) b.eyes = true; }
  /** 不再听。 */
  dispose(): void { this.#off(); }

  cursor(): SceneCursor {
    const b: Book = { geometry: new Set(), placements: new Set(), eyes: false, reset: true, open: true };
    this.#books.add(b);
    return {
      take: (): SceneDelta | null => {
        if (!b.open) throw new Error("AssetSceneSource: this cursor is closed");
        const { geometry: g, placements: p, eyes, reset } = b;
        b.geometry = new Set(); b.placements = new Set(); b.eyes = false; b.reset = false;
        if (reset) return null;
        if (eyes) this.#meshBelow([this.#root], p);
        return { geometry: [...g], placements: [...p] };
      },
      close: (): void => { b.open = false; this.#books.delete(b); },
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
    if (!this.#isMesh(pool)) return null;
    const res = displayGeometry(meshTablesOf(this.#r, pool), (this.#r.find(pool, []) as AssetDoc | undefined)?.smooth_default);
    return res.kind === "drawn" ? res.geometry : null;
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
  #isMesh(g: Guid): boolean { return (this.#r.find(g, []) as AssetDoc | undefined)?.definition_type === "mesh"; }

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

  // ───── 变动记进账

  /** 部件图做完一次发布：照表算出两组（变了的边由部件图交来），记进每本开着的账；两组都空 = 不记。两个 null = 每本账全部重拿。 */
  #settled(c: AssetChanges | null, edges: readonly PlaceEdge[] | null): void {
    if (!this.#books.size) return;
    if (c === null || edges === null) { for (const b of this.#books) b.reset = true; return; }
    const ask: Ask = { geometry: new Set(), self: new Set(), selfBelow: new Set(), below: new Set() };
    for (const [x, a] of c.assets) this.#ask(x, a, ask);
    for (const e of edges) ask.selfBelow.add(e.asset);
    const p = new Set<Guid>(ask.self);
    this.#meshBelow([...ask.selfBelow, ...ask.below], p, ask.selfBelow);
    for (const b of this.#books) { for (const x of ask.geometry) b.geometry.add(x); for (const x of p) b.placements.add(x); }
  }
  /** 一样东西变了的那些 → 第 2 节那张表。 */
  #ask(x: Guid, a: AssetChange, ask: Ask): void {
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
    for (const k of a.tablesAdded) if (PRIMS.has(k)) ask.geometry.add(x);
    for (const k of a.tablesRemoved) if (PRIMS.has(k)) ask.geometry.add(x);
    for (const [k, tc] of a.tables) {
      if (!PRIMS.has(k)) continue;
      if (tc.added.length || tc.removed.length) { ask.geometry.add(x); continue; }
      const reads = READS.get(k);
      if (reads && [tc.columns, tc.columnsAdded, tc.columnsRemoved].some((l) => l.some((n) => reads.has(n)))) ask.geometry.add(x);
    }
    if (a.notes) ask.geometry.add(x);
  }
  /** 一处写的完整地址 → 要答什么。 */
  #address(x: Guid, at: JsonPath, ask: Ask): void {
    if (at.length === 0) { ask.geometry.add(x); ask.self.add(x); ask.below.add(x); return; }
    const k = at[0];
    if (k === "smooth_default") { ask.geometry.add(x); return; }
    if (k === "definition_type") { ask.geometry.add(x); ask.self.add(x); return; }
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
