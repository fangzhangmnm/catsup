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
// 账 = 到取的这一刻为止写过的（第五十一刀，统筹 11-26：拿掉「发布过」那个记号，不听发布）。引擎只在一帧开头来拉；写的人在同一个事件里写完就发布，
//   拉的那一刻没有没发布的写。一步开着时来取 = 照样取到这一段，之后发布了再取不重复、不漏。
//   take：开账后的第一次 = 底下两本取掉、交 null。之后每次都取底下两本（没写过的自己交空），
//   翻成「几何要重拿的」「位置表要重拿的」两组（底下两本 = 工件的账 + 实例化物体的表的账，第五十三刀）；表的账交 null（从头重算过）= 交 null。
//   层的眼睛变了 = 这本账记「位置表全部」（take 时往下走、算出是哪些）。
// 留着的只有开着的账：每本 = 底下两本 + 「眼睛变了」「全部重拿」两个记号。
//   「谁摆着谁」问部件图（parts；第十六刀起它只有这一刻、问到才补账），自己不留。不留每个物体的任何东西、顶点、矩阵、读出来的 JSON。
//   哪一行摆着什么、矩阵、藏不藏、在哪层、找不找得到 = 读实例化物体的表（document.instances(root)，第五十三刀）；画不画 = drawn.ts。
// 代价（指导意见）：发布 = 这一层什么都不做；take = 随两本账交来的长度（眼睛变了 = 扫一遍表的列）；
//   placements = 只走表里通到它的那几枝 + 按 id 排一次；placementOf = 表上按路径找那一行 + placements 那一趟；pools = 表全部走一遍；geometry = 现算那一份。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十一刀第四处）：拿掉「发布过」的记号和听发布的订阅，take 每次都翻底下两本。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十三刀）：读的那一半全读实例化物体的表（document.instances(root)），不再 walk；
//   翻账只开表的账 + 工件的账（摆放的账收掉，统筹 11-26 B）；位置表带 ids、先后 = id 从小到大；pathOf 拿掉。画不画只问 drawn.ts。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十五刀「引擎手里的那一份进名单」）：末尾加 listEngineHeld——引擎手里的那一份登记进 document 的名单（每个视图一行）。
import type { AssetCursor, AssetReader, AssetTouched, Guid, JsonPath, JsonStep } from "../../lib/asset-workpiece/index.ts";
import type { InstanceCursor, InstanceId, InstancedObjects, PartReads } from "../../lib/expansion/index.ts";
import { whyNotDrawn } from "./drawn.ts";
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
/** 一本开着的账。底下两本（第五十三刀，统筹 11-26 B）：工件的账（样子：几何、种类）+ 实例化物体的表的账（摆放、藏、锁、层、生、死）。
 *  不再开摆放的账。eyes = 位置表全部要重拿（take 时扫一遍表）；reset = 全部重拿（开账后的第一次）。 */
interface Book { readonly assets: AssetCursor; readonly inst: InstanceCursor; eyes: boolean; reset: boolean; open: boolean }
/** 一次取账里样子那一本要答的：几何的；位置表要丢的（整个加了 / 没了、种类变了，不管是不是网格体）。摆放那一半全在表的账里。 */
interface Ask { readonly geometry: Set<Guid>; readonly self: Set<Guid> }
/** 显示那一层要的工件的口：读的面、开账、实例化物体的表（document 结构上就是）。 */
interface Src { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor;
  /** 同一份 document 照名字拿算出来的数据（大刀第四十七刀：形状怎么画 = "ShapeDisplay"）。 */
  readonly derived: { get(name: string): unknown };
  /** 这个根的实例化物体的表（第五十二刀）。 */
  instances(root: Guid): InstancedObjects }

export class AssetSceneSource implements SceneSource {
  readonly #root: Guid;
  readonly #eye: (layer: Guid | null) => boolean;
  readonly #eyeOpen = (l: string): boolean => this.#eye(l);
  readonly #parts: PartReads;
  readonly #books = new Set<Book>();
  #skipped = { missing: 0, notMesh: 0, unreadable: 0 };

  readonly #src: Src;
  readonly #t: InstancedObjects;
  readonly #display: ShapeDisplay;
  /** src = asset 那一层读的面 + 开工件的账的口 + 实例化物体的表（document 就是；不要写的面）。parts = 同一份工件上部件的读法（往上问「谁摆着谁」，只为少走几枝）。
   *  eye = 这一层开着吗；null = 物体没有层；不给 = 都开着。 */
  constructor(src: Src, parts: PartReads, root: Guid, eye?: (layer: Guid | null) => boolean) {
    if (!src || typeof src.cursor !== "function" || typeof src.instances !== "function") throw new Error("AssetSceneSource: src is the reader + cursor + instances of the workpiece (the document)");
    if (!parts || typeof parts.places !== "function" || typeof parts.placedBy !== "function") throw new Error("AssetSceneSource: parts is the parts reads (places, placedBy, …) of the same workpiece");
    const display = src.derived?.get("ShapeDisplay") as ShapeDisplay | undefined;   // 大刀第四十七刀：照名字拿，登记形状的模块交的
    if (!display || typeof display.isShape !== "function" || typeof display.geometry !== "function" || !display.reads) throw new Error("AssetSceneSource: the document's derived ShapeDisplay is not a shape display (isShape, geometry, reads)");
    this.#display = display;
    this.#src = src; this.#parts = parts; this.#root = root; this.#eye = eye ?? (() => true);
    this.#t = src.instances(root);   // 表跟 document 同寿命（统筹 11-26），这里拿一次
  }
  /** 上一次全部走一遍（pools）时没画的，各几个物体。 */
  get skipped(): { readonly missing: number; readonly notMesh: number; readonly unreadable: number } { return { ...this.#skipped }; }
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void { for (const b of this.#books) b.eyes = true; }
  /** 开着的账一起关。 */
  dispose(): void { for (const b of this.#books) { b.open = false; b.assets.close(); b.inst.close(); } this.#books.clear(); }

  cursor(): SceneCursor {
    const b: Book = { assets: this.#src.cursor({ json: true, tables: true }), inst: this.#t.cursor(), eyes: false, reset: true, open: true };
    this.#books.add(b);
    return {
      take: (): SceneDelta | null => {
        if (!b.open) throw new Error("AssetSceneSource: this cursor is closed");
        const { eyes, reset } = b;
        b.eyes = false; b.reset = false;
        if (reset) { b.assets.take(); b.inst.take(); return null; }
        const g = new Set<Guid>(), p = new Set<Guid>();
        if (!this.#translate(b, g, p)) return null;
        if (eyes) { const c = this.#t.columns(); for (let s = 0; s < c.size; s++) if (c.alive[s] && this.#isMesh(c.asset[s])) p.add(c.asset[s]); }
        return { geometry: [...g], placements: [...p] };
      },
      close: (): void => { b.open = false; b.assets.close(); b.inst.close(); this.#books.delete(b); },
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
    return this.#display.geometry(pool);   // 大刀第四十七刀：怎么画归登记形状的模块
  }

  placements(pool: PoolId): PoolPlacements {
    const ids = this.#rowsOf(pool), m = new Float64Array(12 * ids.length);
    for (let k = 0; k < ids.length; k++) m.set(this.#t.matrix(ids[k]), 12 * k);
    return { count: ids.length, ids: Float64Array.from(ids), matrices: m };
  }

  placementOf(path: readonly string[]): { readonly pool: PoolId; readonly index: number } | null {
    const t = this.#t, id = t.instance(path);
    if (id === undefined || whyNotDrawn(t, id, this.#eyeOpen) !== null) return null;
    const pool = t.asset(id);
    if (!this.#isMesh(pool)) return null;
    const index = this.#rowsOf(pool).indexOf(id);
    return index < 0 ? null : { pool, index };
  }

  /** 每一条路径下面（含它自己）画得出来的每一份摆放（大刀第三十五刀：选中的部件整个标出来）。号 = placements 的先后。 */
  placementsUnder(paths: readonly (readonly string[])[]): { readonly pool: PoolId; readonly index: number }[] {
    const out: { pool: PoolId; index: number }[] = [];
    if (!paths.length) return out;
    const t = this.#t, at = new Map<Guid, Map<InstanceId, number>>(), seen = new Set<InstanceId>();
    const indexOf = (pool: Guid, id: InstanceId): number | undefined => {
      let m = at.get(pool);
      if (!m) at.set(pool, (m = new Map(this.#rowsOf(pool).map((x, k) => [x, k] as const))));
      return m.get(id);
    };
    for (const h of paths) {
      const id = t.instance(h);
      if (id === undefined) continue;
      this.#dfs(id, (r, asset) => {
        if (seen.has(r)) return false;
        seen.add(r);
        if (this.#isMesh(asset)) { const k = indexOf(asset, r); if (k !== undefined) out.push({ pool: asset, index: k }); }
        return true;
      });
    }
    return out;
  }

  // ───── 读表

  #isMesh(g: Guid): boolean { return this.#display.isShape(g); }
  /** 从 from 往下（深度优先，孩子照部件的先后）走表里画得出来的行；不画的那一行连同下面都不走（找不到的叫 missing）。visit 交回 false = 不往下。 */
  #dfs(from: InstanceId, visit: (id: InstanceId, asset: Guid) => boolean, missing?: () => void): void {
    const t = this.#t, stack: InstanceId[] = [from];
    while (stack.length) {
      const id = stack.pop()!;
      const why = whyNotDrawn(t, id, this.#eyeOpen);
      if (why !== null) { if (why === "missing") missing?.(); continue; }
      if (!visit(id, t.asset(id))) continue;
      const ks = t.children(id);
      for (let i = ks.length - 1; i >= 0; i--) stack.push(ks[i]);
    }
  }
  /** pool 画得出来的每一行，id 从小到大。只往「摆着（一层一层）pool」的那几枝里走。 */
  #rowsOf(pool: Guid): InstanceId[] {
    if (!this.#isMesh(pool)) return [];
    const up = this.#above(pool);
    if (this.#root !== pool && !up.has(this.#root)) return [];
    const out: InstanceId[] = [];
    this.#dfs(this.#t.root, (id, asset) => { if (asset === pool) out.push(id); return up.has(asset); });
    return out.sort((a, b) => a - b);
  }
  /** 从「谁摆着谁」往上问：哪些 asset 摆着（一层一层）pool。跟着通到它的路走，不看整个场景。 */
  #above(pool: Guid): Set<Guid> {
    const out = new Set<Guid>(), todo = [pool];
    const v = this.#parts;
    while (todo.length) for (const g of v.placedBy(todo.pop()!)) if (!out.has(g)) { out.add(g); todo.push(g); }
    return out;
  }

  // ───── 翻账

  /** 翻账：取底下两本。表的账交来的生 / 死 / 变了的行 → 它们摆的那份形状的位置表要重拿（死的照 diedAsset）；
   *  样子那一本 → 几何要重拿的、位置表要丢的。表的账交 null（从头来过）= 交 false。 */
  #translate(b: Book, g: Set<Guid>, p: Set<Guid>): boolean {
    const ch = b.inst.take(), touched = b.assets.take();
    if (ch === null) return false;
    const ask: Ask = { geometry: new Set(), self: new Set() };
    if (touched) for (const [x, a] of touched) this.#ask(x, a, ask);
    for (const x of ask.self) p.add(x);
    const t = this.#t;
    for (const id of ch.born) { const a = t.asset(id); if (this.#isMesh(a)) p.add(a); }
    for (const id of ch.changed) { const a = t.asset(id); if (this.#isMesh(a)) p.add(a); }
    for (const a of ch.diedAsset) if (this.#isMesh(a)) p.add(a);
    for (const x of ask.geometry) g.add(x);
    return true;
  }
  /** 一样东西变了的那些 → 第 2 节那张表（只剩样子那一半）。 */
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
  /** 一处写的完整地址 → 要答什么。摆放的那几样（transform / display / edit、parts）不在这里答：表重算那几行，账里交生 / 死 / 变了。 */
  #address(x: Guid, at: JsonPath, ask: Ask): void {
    if (at.length === 0) { ask.geometry.add(x); ask.self.add(x); return; }
    const k = at[0];
    if (typeof k === "string" && this.#display.reads.keys.has(k)) { ask.geometry.add(x); if (this.#display.reads.selfKeys.has(k)) ask.self.add(x); }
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
