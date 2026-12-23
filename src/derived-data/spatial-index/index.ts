// src/derived-data/spatial-index/index.ts —— 点边的空间索引：「距离 d 以内有哪些点和边」，一个定义一份。
// created 2026-12-23 by Claude Code（BRep 工单第 33 刀）。设计和 user 定的 = ai-docs/20261221-planar-brep-spatial-index-design.md。
//
// 给谁：planar-brep 的结算机找邻近（承重：漏报一个，「不相邻的元素距离大于 r」就悄悄不成立）。和视线有关的查询（吸附、拾取、框选）不归它；面不进。
// 听谁：元婴存着的表（不听 derived attributes：结算机改的是真相），账订到行。报来的点重看它自己和指着它的边，报来的边重看它自己；说不出是哪几行 = 整份重建。
// 只看点的 position 和边的 point 两列，单位就是那一列存着的单位（planar-brep = 格），不认识几何类型。归属（组）也不看：索引不按组分，候选由结算机筛。
// 两棵树：点一棵、边一棵，同一份代码（./two-box-tree.ts）。一条边 = 从坐标字典序小的那头走到另一头。
// 一条命令当中：段和段之间可以问；开着的一段里问 = 抛（元婴的账那时取不了）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import { live, openBoundaryTables, type BoundaryTables } from "../../document-model/geometry-type/boundary-tables.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
import { unionRows } from "../touched-rows.ts";
import { TwoBoxTree } from "./two-box-tree.ts";

export type Position = readonly [number, number, number];
/** 问的东西：表里的一个点、一条边，或者还没写进表的一个位置、一条线段（两头）。 */
export type NearTarget = { readonly point: number } | { readonly edge: number } | Position | readonly [Position, Position];

/** 一个定义的索引。拿到就用，不留着（写表之后重新拿）。 */
export interface SpatialIndex {
  /** 距离可能在 d 以内的点和边的 index。是超集，不漏；先后不算数；不替人筛掉相邻的，问表里的一个点、一条边时也包含它自己。 */
  near(what: NearTarget, d: number): { readonly points: Int32Array; readonly edges: Int32Array };
}

const isPosition = (x: unknown): x is Position => Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === "number" && Number.isFinite(v));

class Index implements SpatialIndex {
  readonly #r: AssetReader;
  readonly #g: Guid;
  readonly points: TwoBoxTree;
  readonly edges: TwoBoxTree;
  readonly #q = new Float64Array(12);
  constructor(r: AssetReader, g: Guid) {
    this.#r = r; this.#g = g;
    if (!["point", "edge", "corner", "face"].every((d) => r.domains(g).includes(d))) throw new Error(`SpatialIndex: ${g} has no points and edges`);
    this.points = new TwoBoxTree({ moving: false, box: (p, out) => { for (let k = 0; k < 3; k++) out[k] = out[3 + k] = this.#position[3 * p + k]; } });
    this.edges = new TwoBoxTree({ moving: true, box: (e, out) => { this.#edgeBox(e, out); } });
    const m = this.#open();
    for (const [t, tree] of [[m.P, this.points], [m.E, this.edges]] as const) {
      const rows = new Int32Array(t.end);
      let n = 0;
      for (let i = 0; i < t.end; i++) if (t.alive(i)) rows[n++] = i;
      tree.build(rows.slice(0, n), t.end);
    }
  }
  #position: ArrayLike<number> = [];
  #ends: ArrayLike<number> = [];
  /** 现拿两张表和两列：加了行、整列写过之后先前拿的就不算数了。一次查询、一次更新开头拿一回。 */
  #open(): BoundaryTables { const m = openBoundaryTables(this.#r, this.#g); this.#position = m.P.column("position"); this.#ends = m.ep; return m; }
  #edgeBox(e: number, out: Float64Array): void {
    const x = this.#position;
    let a = 3 * this.#ends[2 * e], b = 3 * this.#ends[2 * e + 1];
    if ((x[a] - x[b] || x[a + 1] - x[b + 1] || x[a + 2] - x[b + 2]) > 0) { const c = a; a = b; b = c; }
    for (let k = 0; k < 3; k++) { out[k] = out[3 + k] = x[a + k]; out[6 + k] = out[9 + k] = x[b + k]; }
  }
  /** 照现在的表重看这些点（和指着它们的边）、这些边。 */
  patch(points: Int32Array, edges: Int32Array): void {
    const m = this.#open(), touched = new Set<number>(edges);
    for (const p of points) if (live(m.P, m.nP, p)) this.#r.referrers(this.#g, "point", p, (domain, column, e) => { if (domain === "edge" && column === "point") touched.add(e); });
    this.points.update(points, (p) => live(m.P, m.nP, p));
    this.edges.update([...touched], (e) => live(m.E, m.nE, e));
  }
  near(what: NearTarget, d: number): { points: Int32Array; edges: Int32Array } {
    if (typeof d !== "number" || !(d >= 0) || d === Infinity) throw new Error(`SpatialIndex: the distance is a finite number, zero or more (got ${String(d)})`);
    const m = this.#open(), q = this.#q, moving = this.#target(what, m);
    for (let k = 0; k < (moving ? 12 : 6); k++) {
      // 格的整数加减在 2⁵³ 以内精确；带小数的、更大的多扩一点，盖住这一次加减的舍入
      const x = q[k], reach = Math.abs(x) + d, extra = Number.isInteger(x) && Number.isInteger(d) && reach <= Number.MAX_SAFE_INTEGER ? 0 : 4 * Number.EPSILON * reach;
      q[k] = k % 6 < 3 ? x - d - extra : x + d + extra;
    }
    const points: number[] = [], edges: number[] = [], query = { moving, box: q };
    this.points.query(query, (p) => { points.push(p); });
    this.edges.query(query, (e) => { edges.push(e); });
    return { points: Int32Array.from(points), edges: Int32Array.from(edges) };
  }
  /** 问的东西写进 #q（还没往外扩）；交回它是不是一条线段。 */
  #target(what: NearTarget, m: BoundaryTables): boolean {
    const q = this.#q, put = (at: number, p: ArrayLike<number>, from = 0): void => { for (let k = 0; k < 3; k++) q[at + k] = q[at + 3 + k] = p[from + k]; };
    if (isPosition(what)) { put(0, what); return false; }
    if (Array.isArray(what) && what.length === 2 && isPosition(what[0]) && isPosition(what[1])) { put(0, what[0]); put(6, what[1]); return true; }
    const { point, edge } = (what ?? {}) as { point?: number; edge?: number };
    if ((point === undefined) === (edge === undefined)) throw new Error("SpatialIndex: near takes { point }, { edge }, a position, or two positions");
    const i = (point ?? edge)!;
    if (!(point !== undefined ? live(m.P, m.nP, i) : live(m.E, m.nE, i))) throw new Error(`SpatialIndex: ${point !== undefined ? "point" : "edge"} ${i} is not alive`);
    if (point !== undefined) { put(0, this.#position, 3 * point); return false; }
    this.#edgeBox(i, q);
    return true;
  }
  photo(): Json { this.#open(); return { points: this.points.rows(), edges: this.edges.rows(), problem: this.points.problem() ?? this.edges.problem() }; }
}

const NO_ROWS = new Int32Array(0);
type Pending = { readonly points: Int32Array; readonly edges: Int32Array };
/** 账上这样东西写过的，要重看的点和边；null = 说不出，整份重建。和点边都没关系 = 两份都空。 */
function rowsOf(a: AssetTouched): Pending | null {
  const of = (domain: string, column: string): Int32Array | null => {
    const t = a.tables.get(domain);
    if (!t) return NO_ROWS;
    return t.rowsTouched ? unionRows(t.rowsTouched.cells(column), t.rowsTouched.alive) : null;
  };
  const points = of("point", "position"), edges = of("edge", "point");
  return points && edges ? { points, edges } : null;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly tables: true; readonly rows: true }): DocumentChangeSubscription; readonly derived: DerivedDataList };

/** 一份文档上的点边索引 = 一样派生数据（名单上叫 SpatialIndex）。get(定义) = 它现在的索引。 */
export class SpatialIndexes extends DerivedData<Guid, SpatialIndex> {
  readonly #r: AssetReader;
  /** 记成 patch、还没补的：要重看哪几行。取一次账到真的补之间可能又取过几次，在这里攒着；重算了没取走的留着只是多看几行。 */
  readonly #pending = new Map<Guid, Pending>();
  constructor(src: Src) {
    super("SpatialIndex", src.derived);
    const r = this.#r = src.reader;
    this.listen({ subscribe: () => src.subscribeChanges({ tables: true, rows: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) { this.#pending.delete(g); continue; }
        if (!r.has(g)) { this.#pending.delete(g); mark(g, "gone"); continue; }
        const now = rowsOf(a);
        if (!now) { this.#pending.delete(g); mark(g, "rebuild"); continue; }
        if (!now.points.length && !now.edges.length) continue;
        const had = this.#pending.get(g);
        this.#pending.set(g, had ? { points: unionRows(had.points, now.points)!, edges: unionRows(had.edges, now.edges)! } : now);
        mark(g, "patch");
      }
    });
  }
  protected compute(g: Guid): SpatialIndex { return new Index(this.#r, g); }
  protected patch(g: Guid, index: SpatialIndex): boolean {
    const p = this.#pending.get(g);
    this.#pending.delete(g);
    if (!p) return false;
    (index as Index).patch(p.points, p.edges);
    return true;
  }
  /** 两棵树各有哪几行，加上整棵查出来的毛病（树的样子和加删的先后有关，不拍）。 */
  protected photo(index: SpatialIndex): Json { return (index as Index).photo(); }
  /** 这个定义的两棵树占多少字节、有几层；上一次 near 看了几个节点、几行（对照实验和测试读）。 */
  measure(g: Guid): Record<"points" | "edges", { readonly bytes: number; readonly levels: number; readonly nodes: number; readonly rows: number }> {
    const index = this.get(g) as Index, of = (t: TwoBoxTree) => ({ bytes: t.bytes, levels: t.levels, ...t.visited });
    return { points: of(index.points), edges: of(index.edges) };
  }
}
