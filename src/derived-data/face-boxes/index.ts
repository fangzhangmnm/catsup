// src/derived-data/face-boxes/index.ts —— 面包围盒：「这个盒子可能碰到哪些面」，一个定义一份。
// created 2026-12-25 by Claude Code（BRep 工单第 34 刀）。道理 = ai-docs/20261222-planar-brep-engine-proposal.md 第四节，口 = 同名 .d.ts 的 FaceCandidates。
//
// 给谁：planar-brep 的结算机按包含找面（大墙中央画一扇窗：离墙的点和边都远，点边的空间索引答不出来）。承重：漏报一张，画在墙上的线就切不开墙。
//   可以多报：交回的面还要由结算机验在不在平面上、在不在区域里、归不归这个组。查询往外扩多少也归它（2τ）。
// 一张面的盒 = 外圈各角的点逐轴最小、最大。洞在外圈里面，不看；平面、正背、组也不看。
// 听谁：元婴存着的表，账订到行（../row-patched.ts）。报来的面重看它自己；报来的角沿 next 走一圈，找到以这一圈为外圈的面；报来的点先经反查找到用它的角。
//   只报现在的行就够，不用另记旧主人：外圈起点没换、位置的次序变了的面，从起点顺着走，新旧分岔的那个角写过 next，它现在还在这一圈上；起点换了的，这张面自己被写过。
// 盒留着一份（一张面 6 个 float32，往外取整）：树在叶子里要反复问每一行的盒，现算要绕外圈走一趟，角多的一张会拖着同一个叶子里别的面。
//   整数格在 ±2²⁴ 以内精确，更远只多报。树 = ../spatial-index/two-box-tree.ts 存一个盒子的那一种。
// 一条命令当中：段和段之间可以问；开着的一段里问 = 抛（元婴的账那时取不了）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { live, openBoundaryTables, type BoundaryTables } from "../../document-model/geometry-type/boundary-tables.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { RowPatchedDerivedData, type RowPatchedSource, type RowsToRevisit } from "../row-patched.ts";
import { isPosition, type Position } from "../spatial-index/index.ts";
import { above, below, TwoBoxTree } from "../spatial-index/two-box-tree.ts";

/** 一个定义的面包围盒。拿到就用，不留着（写表之后重新拿）。 */
export interface FaceCandidates {
  /** 包围盒可能碰到闭盒 [lower, upper] 的面的 index。是超集，不漏；先后不算数；不重。 */
  intersecting(lower: Position, upper: Position): Iterable<number>;
}

type Watched = "point" | "corner" | "face";
// 草稿，一次调用里用完
const ONE = new Float64Array(6), QUERY = new Float64Array(6);

class Boxes implements FaceCandidates {
  readonly #r: AssetReader;
  readonly #g: Guid;
  /** 面的行号 → 盒：下界 x y z、上界 x y z。不在树里的行的数没有意义。 */
  #box: Float32Array;
  readonly tree: TwoBoxTree;
  constructor(r: AssetReader, g: Guid) {
    this.#r = r; this.#g = g;
    if (!["point", "edge", "corner", "face"].every((d) => r.domains(g).includes(d))) throw new Error(`FaceBoxes: ${g} has no faces`);
    this.tree = new TwoBoxTree({ moving: false, box: (f, out) => { for (let k = 0; k < 6; k++) out[k] = this.#box[6 * f + k]; } });
    const m = openBoundaryTables(r, g), rows = new Int32Array(m.F.count);
    this.#box = new Float32Array(6 * m.nF);
    let n = 0;
    for (let f = 0; f < m.nF; f++) if (m.F.alive(f)) { this.#fit(m, f); rows[n++] = f; }
    this.tree.build(rows, m.nF);
  }
  get bytes(): number { return this.#box.byteLength + this.tree.bytes; }
  /** 沿 next 从 start 走一圈。圈走不回来（表过不了几何类型的规矩）= 抛。 */
  #walk(m: BoundaryTables, start: number, each: (corner: number) => void): void {
    let c = start, left = m.nC;
    do {
      if (!(c >= 0) || --left < 0) throw new Error(`FaceBoxes: ${this.#g}: following next from corner ${start} does not come back to it`);
      each(c);
      c = m.cn[c];
    } while (c !== start);
  }
  /** 照现在的外圈重算一张面的盒；交回变没变。 */
  #fit(m: BoundaryTables, f: number): boolean {
    const one = ONE, box = this.#box, x = m.P.column("position");
    one.fill(Infinity, 0, 3); one.fill(-Infinity, 3, 6);
    this.#walk(m, m.fc[f], (c) => {
      for (let k = 0, at = 3 * m.cp[c]; k < 3; k++) { const v = x[at + k]; if (v < one[k]) one[k] = v; if (v > one[3 + k]) one[3 + k] = v; }
    });
    let changed = false;
    for (let k = 0; k < 6; k++) { const v = k < 3 ? below(one[k]) : above(one[k]); if (box[6 * f + k] !== v) { box[6 * f + k] = v; changed = true; } }
    return changed;
  }
  /** 照现在的表重看这些点、角、面。 */
  patch(rows: RowsToRevisit<Watched>): void {
    const m = openBoundaryTables(this.#r, this.#g), faces = new Set<number>(rows.face), corners: number[] = [], seen = new Set<number>();
    for (const c of rows.corner) if (live(m.C, m.nC, c)) corners.push(c);
    for (const p of rows.point) if (live(m.P, m.nP, p)) this.#r.referrers(this.#g, "point", p, (domain, column, c) => { if (domain === "corner" && column === "point") corners.push(c); });
    for (const start of corners) if (!seen.has(start)) this.#walk(m, start, (c) => {
      seen.add(c);
      this.#r.referrers(this.#g, "corner", c, (domain, column, f) => { if (domain === "face" && column === "corner") faces.add(f); });
    });
    if (6 * m.nF > this.#box.length) { const was = this.#box; this.#box = new Float32Array(6 * Math.max(m.nF, Math.ceil(was.length / 4))); this.#box.set(was); }
    // 盒没变的面不动树（面里开个洞、外圈上多一个落在边上的点……）
    this.tree.update([...faces].filter((f) => !live(m.F, m.nF, f) || this.#fit(m, f) || !this.tree.has(f)), (f) => live(m.F, m.nF, f));
  }
  intersecting(lower: Position, upper: Position): Int32Array {
    if (!isPosition(lower) || !isPosition(upper) || lower.some((x, k) => x > upper[k])) throw new Error("FaceBoxes: intersecting takes a lower and an upper corner, three finite numbers each, none of the lower above the upper");
    const out: number[] = [];
    QUERY.set(lower); QUERY.set(upper, 3);
    this.tree.query({ moving: false, box: QUERY }, (f) => { out.push(f); });
    return Int32Array.from(out);
  }
  /** x + 0：−0 拍成 0（谁先走到不算数）。 */
  photo(): Json { const rows = this.tree.rows(); return { faces: rows, boxes: rows.map((f) => Array.from(this.#box.subarray(6 * f, 6 * f + 6), (x) => x + 0)), problem: this.tree.problem() }; }
}

/** 一份文档上的面包围盒 = 一样派生数据（名单上叫 FaceBoxes）。get(定义) = 它现在的那一份。 */
export class FaceBoxes extends RowPatchedDerivedData<FaceCandidates, Watched> {
  constructor(src: RowPatchedSource) { super("FaceBoxes", src, { point: ["position"], corner: ["point", "next"], face: ["corner"] }); }
  protected compute(g: Guid): FaceCandidates { return new Boxes(this.reader, g); }
  protected patchRows(boxes: FaceCandidates, rows: RowsToRevisit<Watched>): void { (boxes as Boxes).patch(rows); }
  /** 每张面的盒，加上整棵树查出来的毛病（树的样子和加删的先后有关，不拍）。 */
  protected photo(boxes: FaceCandidates): Json { return (boxes as Boxes).photo(); }
  /** 这个定义的那一份占多少字节、树有几层；上一次 intersecting 看了几个节点、几张面（对照实验和测试读）。 */
  measure(g: Guid): { readonly bytes: number; readonly levels: number; readonly nodes: number; readonly rows: number } {
    const { bytes, tree } = this.get(g) as Boxes;
    return { bytes, levels: tree.levels, ...tree.visited };
  }
}
