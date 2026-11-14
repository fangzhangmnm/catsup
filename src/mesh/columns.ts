// mesh/columns.ts —— 网格体上挂的通用的列 + 面的旧样子 + 面的来历（五种）。created 2026-11-10 by Claude Opus 5.5（原名 corner-columns.ts）
// 2026-11-13 施工单十八第 1½ 刀改写（user 11-13：「几何内核对属性无感，只知道是面、点还是角，不知道它们是什么意思」；规程 = ai-docs/20261112-attribute-protocol.md，
//   接口 = 它的第七½节 E，统筹 11-13 批）：内核只知道一列数挂在哪一类东西上、是什么类型的数、连续还是离散、并成时怎么取、新长的跟不跟旁边。
//   这列数是什么意思、什么时候算坏了，归用它的那一层。内核只如实报告每张新面是怎么来的、哪几列在来源之间对不上。
//
// · 一列的声明（ColumnDef）、并成 / 「之间」的规矩、在多边形上取值、保留名、报告的形状住 src/attr/（两个内核共用；筑基第一步刀 1 搬过去，2026-11-14 Claude Opus 5.5）。
//   这里留的是「网格怎么存」的那部分：这个内核做得了哪几种组合（checkColumnDef）、列在内核里的样子、面 / 边的旧样子和来历、按来历往列里写值。
//   实现了的组合：角上的浮点（每角 floats 个 32 位浮点，和 loopVert 平行）、面上的整数 / 布尔（每面一个）、边上的整数 / 布尔（每条边一个；属性地基轮第三步 3a）。别的组合加列时抛「还没做」。
//   名字（id）在整个物体里不重复：同一个 id 再加到另一类上 = 抛（addColumn 的「已经有、声明不一样」），这是规矩，不是巧合。
//   不管哪一种并成规则，来源之间不一样都记进报告（面上的列带各来源的值；角上的列记「对不上」，哪张来源都没有这个点记「取不到」）。
// · followNeighbor：新长的面（grown 带 neighbor）照抄旁边那张面的值。这一刀只做面上的列（角上的声明了抛「还没做」）。
// · 面的旧样子（FaceShape）：改一张面之前先记下它现在的样子（环、环上各点当时的位置、每一列的值，以及它身上还没交出去的「对不上」的标记）。内核一列都没有时什么都不记。
// · 五种来历（FaceOrigin）对应规程第四节的七种：原样 = 不申报（面没被动）；一块 = piece（「之间」= piece.from 里写位置）；一份 = copy；并成 = joined；
//   新长 = grown（可带 neighbor）；给定 = fresh；删除不走这里。**给角上的数取值的代码全仓只有这里一份**（守卫 test/corner-columns.test.ts）：
//     piece  是它的一块：面上的列 = 原面的值；角上的列：新角正好是原来的角 → 原值；不是 → 在原来那张面「显示时用的那套三角形」（format/triangulate.ts triangulateFace，
//            用旧位置算）上找离这个点最近的点，连续的按三角形里的位置插值、离散的取权重最大的那个角。可以带一张取样处的表 from：第 i 个角写「原来第 j 个角」= 照抄（逐位相同），
//            写一个位置 = 在那套三角形上取那个位置；空着 = 默认规矩（点现在的位置）。旧面切不出三角形 = 这一列填 fill、报告「取不到」。
//            取样处表里写的角号不在旧环里 = 调用的地方写错了 → 抛。
//     copy   是它的一份：面上的列 = 原面的值；角上的列：新环第 i 个角 = 原来第 corners[i] 个角，照抄。角号不在旧环里 = 抛。
//     grown  新长出来的：每一列填 fill；带 neighbor（一张活面）时 followNeighbor 的列照抄它。neighbor 不是活面 = 抛。
//     joined 几张面并成的：面上的列按 merge 取；角上的列：每个点在有这个点的来源里按 merge 取。不一样 / 没有 = 记进报告。
//     fresh  凭空来的：调用方给值（装载、整张面原样搬到另一个内核）；没给的列填 fill——只许出现在白名单里的文件（守卫）。
// · 边的来历（EdgeOrigin，3a；规程第九½节：一条边的值在它被造出来的那一刻就按来历填好）：piece / copy = 照抄原来那条边的值（旧样子 EdgeShape 改之前记）；
//   joined = 几条边并成一条，每列按 merge 取、来源不一样进报告（oddEdges）；grown = 新长的，全是 fill；fresh = 调用方给值。**给边上的数取值的代码全仓只有这里一份**（writeEdgeColumns）。
//   造边的口在内核：addEdge(a, b, 来历) 只造新边，对已经在的边申报来历 = 抛；addFace / setFaceRing 顺手补的环上缺的边 = 新长。
// · 「对不上」的标记跟着来历往下传：一张面身上带着标记、又被切开 / 照抄 / 并进别的面，新面也带上（同一列、同一组来源的值），直到用的那一层拿走（MeshKernel.takeReport）。
//   编辑器每一步开头调一次 takeReport() 丢掉上一步没人取的（规程第六节的寿命）。
import type { Pt3 } from "../kernel/geom.ts";
import { triangulateFace } from "../format/triangulate.ts";
import { checkColumnDefBasics, type ColumnDef } from "../attr/column-def.ts";
import { pickMerged } from "../attr/merge.ts";
import { quantize, samplePolygon } from "../attr/sample.ts";
import type { CornerOdd, OddEdge, OddFace } from "../attr/report.ts";

/** 角上的一列（内核里的）：data 和 loopVert 平行，长度 ≥ 角的槽数 × arity。 */
export interface CornerColumn { readonly def: ColumnDef; readonly id: string; readonly arity: number; data: Float32Array }
/** 面上的一列（内核里的）：data[面编号]，长度 ≥ 面的槽数。整数 = Int32Array，布尔 = Uint8Array。 */
export interface FaceColumn { readonly def: ColumnDef; readonly id: string; data: Int32Array | Uint8Array }
/** 边上的一列（内核里的）：data[边编号]，长度 ≥ 边的槽数。整数 = Int32Array，布尔 = Uint8Array。 */
export interface EdgeColumn { readonly def: ColumnDef; readonly id: string; data: Int32Array | Uint8Array }
/**
 * 一列（读的人长期拿在手里的就是它，规程第九½节）：data 永远是现在那一条（数组扩容在这个对象上换）。
 * 内核整份换表（撤销 / 提交的影子互换）、加列、删列之后这个对象可能不再属于这个内核——rev 变了就再问一次 MeshKernel.column(id)。
 */
export type Column = CornerColumn | FaceColumn | EdgeColumn;
/** 一份声明这个内核做不做得了、合不合规矩：不合 = 抛（人话里带 id）；做得了 = 角上的返回每角几个数，面上的返回 0。 */
export function checkColumnDef(d: ColumnDef): number {
  checkColumnDefBasics(d);   // 和内核无关的那几条（attr/column-def.ts）
  const where = `column ${d.id}`;
  if (d.on === "corner") {
    if (typeof d.type === "string") throw new Error(`${where}: ${d.type} columns on corners are not implemented yet`);
    const n = d.type.floats;
    if (!(Number.isInteger(n) && n >= 1)) throw new Error(`${where}: floats must be a positive integer`);
    if (d.quantum !== undefined && !d.continuous) throw new Error(`${where}: quantum is only for continuous columns`);
    if (d.followNeighbor) throw new Error(`${where}: followNeighbor on corner columns is not implemented yet`);
    return n;
  }
  if (d.on === "face" || d.on === "edge") {
    if (typeof d.type !== "string") throw new Error(`${where}: float columns on ${d.on}s are not implemented yet`);
    if (d.continuous) throw new Error(`${where}: ${d.type} columns are discrete (continuous must be false)`);
    if (d.quantum !== undefined) throw new Error(`${where}: quantum is only for continuous float columns`);
    if (!Number.isInteger(d.fill)) throw new Error(`${where}: fill of an ${d.type} column must be an integer`);
    if (d.on === "edge" && d.followNeighbor) throw new Error(`${where}: followNeighbor on edge columns is not implemented yet`);
    return 0;
  }
  throw new Error(`${where}: columns on ${String(d.on)} are not implemented yet`);
}
/** 这一步里没了的面（被操作明着删的不进）：为什么（原因由调用方给，比如塌了 / 重叠 / 夹层；内核不认它）、和哪张重叠、没了之前的样子。 */
/**
 * 面为什么没了（报告「没了的面」的原因；调用方给）：collapsed = 合并点之后不同的点不到三个；overlap = 合并点之后和另一张面是同一圈点（with = 留下的那张）；
 * seam-wall = 强行对称删掉的躺在镜像面上的夹层面。新加一种 = 这里加一个值，收尾那一层（editor/paint-upkeep.ts GONE_WORDS）不填说法编译不过。
 */
export type GoneWhy = "collapsed" | "overlap" | "seam-wall";
export interface GoneFace { readonly why: GoneWhy; readonly with?: number; readonly shape: FaceShape }
/**
 * 内核的报告：这段时间里新面 / 改过的面当中「有列对不上」的那些（面编号 → 哪几列）；面已经不在了的不报。
 * gone = 这段时间里没了的面（列表，不拿面编号当键：编号同一步里可能被新面复用）。
 */
export interface FaceReport { readonly odd: ReadonlyMap<number, OddFace>; readonly gone: readonly GoneFace[]; readonly oddEdges: ReadonlyMap<number, OddEdge> }
/** 边的旧样子（改之前记，MeshKernel.edgeShape）：两头、每一列的值（没有边上的列 = null）、它身上还没交出去的「对不上」。 */
export interface EdgeShape { readonly a: number; readonly b: number; readonly values: ReadonlyMap<string, number> | null; readonly odd?: OddEdge }
/** 边的来历（规程第四节；piece = 原来那条边的一块〔劈边的两半〕，copy = 一份〔复制、镜像、挤出的帽〕，joined = 几条并成一条，grown = 新长，fresh = 调用方给值）。 */
export type EdgeOrigin =
  | { readonly kind: "piece"; readonly of: EdgeShape }
  | { readonly kind: "copy"; readonly of: EdgeShape }
  | { readonly kind: "joined"; readonly of: readonly EdgeShape[] }
  | { readonly kind: "grown" }
  | { readonly kind: "fresh"; readonly values?: ReadonlyMap<string, number> };
export const GROWN_EDGE: EdgeOrigin = Object.freeze({ kind: "grown" });

/** 面的旧样子。没有列的内核：ring / pts / corner / face 都是 null（几乎不花时间；材质、隐藏都是列，3b 起不另记）。 */
export interface FaceShape {
  readonly ring: readonly number[] | null;
  /** 环上各点当时的位置（x y z × 角）。 */
  readonly pts: Float64Array | null;
  /** 角上的每一列在各角上的值（id → 角数 × arity）。 */
  readonly corner: ReadonlyMap<string, Float32Array> | null;
  /** 面上的每一列的值（id → 值）。 */
  readonly face: ReadonlyMap<string, number> | null;
  /** 它身上还没交出去的「对不上」（跟着来历传给新面）。 */
  readonly odd?: OddFace;
  /** 显示时用的那套三角形（懒算、记在这里，一张旧面只算一次）。 */
  tris?: [number, number, number][];
}

/** 取样处：原来第几个角（照抄）/ 一个位置（在旧样子的三角形上取）/ 空着（默认规矩）。 */
export type SampleAt = number | Pt3 | undefined;
export type FaceOrigin =
  | { readonly kind: "piece"; readonly of: FaceShape; readonly from?: readonly SampleAt[] }
  | { readonly kind: "copy"; readonly of: FaceShape; readonly corners: readonly number[] }
  | { readonly kind: "grown"; readonly neighbor?: number }
  | { readonly kind: "joined"; readonly of: readonly FaceShape[] }
  | { readonly kind: "fresh"; readonly corner?: ReadonlyMap<string, Float32Array>; readonly face?: ReadonlyMap<string, number> };
export const GROWN: FaceOrigin = Object.freeze({ kind: "grown" });
export const FRESH: FaceOrigin = Object.freeze({ kind: "fresh" });

/**
 * 算一条新边上的数（全仓给边上的数取值只有这里一份）：每一列一个值（和 cols 同序）+ 这条边「对不上」的列（没有 = null）。只算不写：
 * 布尔列给了不是 0 / 1 的值 = 调用的地方写错了 → 抛（这时内核还什么都没动，造边全有或全无）。
 */
export function edgeColumnValues(cols: readonly EdgeColumn[], origin: EdgeOrigin): { values: number[]; odd: OddEdge | null } {
  const odd = new Map<string, readonly number[]>(), values: number[] = [];
  const inherit = (o: OddEdge | undefined): void => { if (o) for (const [k, v] of o.edge) if (!odd.has(k)) odd.set(k, v); };
  if (origin.kind === "piece" || origin.kind === "copy") inherit(origin.of.odd);
  if (origin.kind === "joined") for (const p of origin.of) inherit(p.odd);
  for (const col of cols) {
    const d = col.def;
    let v = d.fill;
    switch (origin.kind) {
      case "grown": break;
      case "fresh": { const g = origin.values?.get(col.id); if (g !== undefined) v = g; break; }
      case "piece": case "copy": { const g = origin.of.values?.get(col.id); if (g !== undefined) v = g; break; }
      case "joined": {
        const vals = origin.of.map((p) => p.values?.get(col.id) ?? d.fill);
        if (!vals.length) break;
        const r = pickMerged(d.merge, vals.map((x) => [x]), d.fill);
        v = r.at < 0 ? d.fill : vals[r.at];
        if (r.mixed && !odd.has(col.id)) odd.set(col.id, vals);
        break;
      }
    }
    if (!Number.isInteger(v)) throw new Error(`edge column ${col.id}: ${v} is not an integer`);
    if (d.type === "bool" && v !== 0 && v !== 1) throw new Error(`edge column ${col.id}: bool column ${col.id} got ${v}`);
    values.push(v);
  }
  return { values, odd: odd.size ? { edge: odd } : null };
}
/** 把算好的值写进边 e（数组已经装得下）。 */
export function writeEdgeColumns(cols: readonly EdgeColumn[], origin: EdgeOrigin, e: number): OddEdge | null {
  const { values, odd } = edgeColumnValues(cols, origin);
  cols.forEach((c, i) => { c.data[e] = values[i]; });
  return odd;
}

/** 内核那边给这一段代码看的窄接口（不让这里认识整个内核）。 */
export interface ColumnHost {
  readonly cornerCols: readonly CornerColumn[];
  readonly faceCols: readonly FaceColumn[];
  pt(v: number): Pt3;
  hasF(f: number): boolean;
}

/** 收集「对不上」：面上的列带各来源的值，角上的列记对不上 / 取不到。 */
class OddBuilder {
  face = new Map<string, readonly number[]>(); corner = new Map<string, CornerOdd>();
  mark(id: string, how: CornerOdd): void { if (how === "missing" || !this.corner.has(id)) this.corner.set(id, how); }
  /** 并进来源身上带着的标记（面上的列已经有就留先来的那一份来源值）。 */
  inherit(o: OddFace | undefined): void { if (!o) return; for (const [k, v] of o.face) if (!this.face.has(k)) this.face.set(k, v); for (const [k, v] of o.corner) this.mark(k, v); }
  done(): OddFace | null { return this.face.size || this.corner.size ? { face: this.face, corner: this.corner } : null; }
}

/**
 * 算一张新面 / 新环上的数：面上的列写进 data[f]，角上的列写进 data[slot × arity …]（slot = 这个环在 loopVert 里的起点）。
 * 返回这张面「对不上」的列（没有 = null）。调用方（MeshKernel.addFace / setFaceRing）保证数组已经长到能装下。
 */
export function writeColumns(h: ColumnHost, origin: FaceOrigin, f: number, ring: readonly number[], slot: number): OddFace | null {
  const odd = new OddBuilder();
  if (origin.kind === "piece" && origin.from && origin.of.ring) {
    const m = origin.of.ring.length;
    origin.from.forEach((at, i) => { if (typeof at === "number" && !(Number.isInteger(at) && at >= 0 && at < m)) throw new Error(`writeColumns: piece.from[${i}] = ${at} is not a corner of the old ring (length ${m})`); });
  }
  if (origin.kind === "copy" && origin.of.ring) {
    const m = origin.of.ring.length;
    origin.corners.forEach((j, i) => { if (!(Number.isInteger(j) && j >= 0 && j < m)) throw new Error(`writeColumns: copy.corners[${i}] = ${j} is not a corner of the old ring (length ${m})`); });
  }
  if (origin.kind === "grown" && origin.neighbor !== undefined && !h.hasF(origin.neighbor)) throw new Error(`writeColumns: grown.neighbor ${origin.neighbor} is not a live face`);
  if (origin.kind === "piece" || origin.kind === "copy") odd.inherit(origin.of.odd);
  if (origin.kind === "joined") for (const p of origin.of) odd.inherit(p.odd);
  // —— 面上的列
  for (const col of h.faceCols) {
    const d = col.def;
    let v = d.fill;
    switch (origin.kind) {
      case "grown": if (d.followNeighbor && origin.neighbor !== undefined) v = col.data[origin.neighbor]; break;
      case "fresh": { const g = origin.face?.get(col.id); if (g !== undefined) v = g; break; }
      case "piece": case "copy": { const g = origin.of.face?.get(col.id); if (g !== undefined) v = g; break; }
      case "joined": {
        const vals = origin.of.map((p) => p.face?.get(col.id) ?? d.fill);
        if (!vals.length) break;
        const r = pickMerged(d.merge, vals.map((x) => [x]), d.fill);
        v = r.at < 0 ? d.fill : vals[r.at];
        if (r.mixed && !odd.face.has(col.id)) odd.face.set(col.id, vals);
        break;
      }
    }
    if (d.type === "bool" && v !== 0 && v !== 1) throw new Error(`writeColumns: bool column ${col.id} got ${v}`);
    col.data[f] = v;
  }
  // —— 角上的列
  for (const col of h.cornerCols) {
    const d = col.def, A = col.arity, out = col.data, base = slot * A, n = ring.length;
    const fill = (): void => { out.fill(d.fill, base, base + n * A); };
    switch (origin.kind) {
      case "grown": fill(); break;
      case "fresh": {
        const v = origin.corner?.get(col.id);
        if (!v) { fill(); break; }
        if (v.length !== n * A) throw new Error(`writeColumns: fresh values for column ${col.id} have ${v.length} numbers, need ${n * A}`);
        out.set(v, base);
        break;
      }
      case "copy": {
        const v = origin.of.corner?.get(col.id);
        if (!v) { fill(); break; }
        for (let i = 0; i < n; i++) { const j = origin.corners[i]; for (let c = 0; c < A; c++) out[base + i * A + c] = v[j * A + c]; }
        break;
      }
      case "piece": {
        const of = origin.of, v = of.corner?.get(col.id);
        if (!v || !of.ring || !of.pts) { fill(); break; }
        for (let i = 0; i < n; i++) {
          const at = origin.from?.[i];
          const j = typeof at === "number" ? at : at === undefined ? of.ring.indexOf(ring[i]) : -1;
          if (j >= 0) { for (let c = 0; c < A; c++) out[base + i * A + c] = v[j * A + c]; continue; }
          if (!sampleAt(of, v, A, typeof at === "object" ? at : h.pt(ring[i]), out, base + i * A, d)) { for (let c = 0; c < A; c++) out[base + i * A + c] = d.fill; odd.mark(col.id, "missing"); }
        }
        break;
      }
      case "joined": {
        const parts = origin.of;
        for (let i = 0; i < n; i++) {
          const groups: Float32Array[] = [];
          for (const p of parts) {
            const j = p.ring ? p.ring.indexOf(ring[i]) : -1;
            const pv = j >= 0 ? p.corner?.get(col.id) : undefined;
            if (pv) groups.push(pv.subarray(j * A, j * A + A));
          }
          if (!groups.length) { for (let c = 0; c < A; c++) out[base + i * A + c] = d.fill; odd.mark(col.id, "missing"); continue; }   // 哪张来源都没有这个点
          const r = pickMerged(d.merge, groups, d.fill);
          if (r.mixed) odd.mark(col.id, "mixed");   // 共用的点上值不一样（逐位比）：照 merge 取，记一笔
          for (let c = 0; c < A; c++) out[base + i * A + c] = r.at < 0 ? d.fill : groups[r.at][c];
        }
        break;
      }
    }
  }
  return odd.done();
}

/** 在旧样子显示时用的那套三角形（懒算、记在旧样子上，一张旧面只算一次）上取 p 的值，写进 out[o …]：取法在 attr/sample.ts（自由网格 = 夹到最近的点）。
 *  旧面切不出三角形 = 取不到，返回 false（调用方填 fill、报告）。 */
function sampleAt(of: FaceShape, v: Float32Array, A: number, p: Pt3, out: Float32Array, o: number, d: ColumnDef): boolean {
  const P = of.pts!, n = P.length / 3;
  const tris = (of.tris ??= triangulateFace(Array.from({ length: n }, (_, i) => ({ x: P[3 * i], y: P[3 * i + 1], z: P[3 * i + 2] }))));
  return samplePolygon(tris, P, v, A, p, d, "clamp", out, o);
}

// ---------------------------------------------------------------- 合并点时角上的数（属性地基轮第二步；规程第七¾节第 3 条「一伙角一起走」）
/** 合并点一张面的输入：合并之前的样子 + 挤过之后的环（每个角 = 原环里哪几个角挤成的，连续一段）。 */
export interface MergeCornerInput { readonly shape: FaceShape; readonly corners: readonly { readonly src: readonly number[] }[] }
/**
 * 合并点之后每张面挤过的环上每个角在每一列角上的列的值（面的下标 → 列 → 角数 × arity）。不管拓扑，只算数；全仓取值只在这个文件（守卫）。
 * 连续的列：一伙 = 同一个点上、这一列的值逐位相同的那些角；环上相邻、合并到同一个点的两个角（挤成一个的那一段）各自的伙并成一大伙，一路传下去。
 *   每一大伙取一个值：每个点上先把这一伙在那个点上的几个值等权平均（按值的字节排好再加），再按点的权重混（点按编号从小到大加；大伙里的点权重都是 0 = 等权）；
 *   有格子的取整到格子。没并进大伙的角不动。加的先后都固定，和组的先后、面的先后无关（结果逐位相同）。
 * 离散的列不并伙：挤成一个的角取权重最大的那个点的角（一样大取原环里靠前的）。
 * weight = 组里每个点的权重（不在任何组里的点没有）。
 */
export function mergeCornerValues(cols: readonly CornerColumn[], faces: readonly MergeCornerInput[], weight: ReadonlyMap<number, number>): Map<string, Float32Array>[] {
  const out = faces.map(() => new Map<string, Float32Array>());
  for (const col of cols) {
    const A = col.arity, d = col.def;
    if (!faces.every((x) => x.shape.corner?.has(col.id) && x.shape.ring)) continue;   // 没有列的内核：shapeOf 不记值
    const valOf = (fi: number, i: number): Float32Array => faces[fi].shape.corner!.get(col.id)!.subarray(i * A, i * A + A);
    const vOf = (fi: number, i: number): number => faces[fi].shape.ring![i];
    if (!d.continuous) {
      faces.forEach((x, fi) => {
        const o = new Float32Array(x.corners.length * A);
        x.corners.forEach((c, k) => {
          let best = c.src[0];
          for (const i of c.src) { const wi = weight.get(vOf(fi, i)) ?? 0, wb = weight.get(vOf(fi, best)) ?? 0; if (wi > wb || (wi === wb && i < best)) best = i; }
          o.set(valOf(fi, best), k * A);
        });
        out[fi].set(col.id, o);
      });
      continue;
    }
    // 连续的列：一伙的键 = 点 + 值的字节
    const keyOf = (fi: number, i: number): string | null => {
      const v = vOf(fi, i);
      if (!weight.has(v)) return null;
      return `${v}:${Array.from(new Uint32Array(Float32Array.from(valOf(fi, i)).buffer)).join(",")}`;
    };
    const parent = new Map<string, string>(), find = (a: string): string => { let r = a; while (parent.get(r) !== r) r = parent.get(r)!; let x = a; while (x !== r) { const n = parent.get(x)!; parent.set(x, r); x = n; } return r; };
    const val = new Map<string, Float32Array>();
    faces.forEach((x, fi) => x.shape.ring!.forEach((_, i) => { const key = keyOf(fi, i); if (key !== null && !parent.has(key)) { parent.set(key, key); val.set(key, Float32Array.from(valOf(fi, i))); } }));
    faces.forEach((x, fi) => x.corners.forEach((c) => {
      if (c.src.length < 2) return;
      const keys = c.src.map((i) => keyOf(fi, i)!).sort();
      for (let j = 1; j < keys.length; j++) { const a = find(keys[0]), b = find(keys[j]); if (a !== b) parent.set(a < b ? b : a, a < b ? a : b); }
    }));
    const members = new Map<string, string[]>();
    for (const key of [...parent.keys()].sort()) { const r = find(key); (members.get(r) ?? members.set(r, []).get(r)!).push(key); }
    const big = new Map<string, Float32Array>();
    for (const [root, keys] of members) {
      if (keys.length < 2) continue;
      const byPoint = new Map<number, string[]>();
      for (const key of keys) { const v = Number(key.slice(0, key.indexOf(":"))); (byPoint.get(v) ?? byPoint.set(v, []).get(v)!).push(key); }
      const pts = [...byPoint.keys()].sort((a, b) => a - b);
      const wsum = pts.reduce((s, v) => s + (weight.get(v) ?? 0), 0), acc = new Float64Array(A);
      for (const v of pts) {
        const w = wsum > 0 ? (weight.get(v) ?? 0) / wsum : 1 / pts.length, ks = byPoint.get(v)!;   // 已按字节排好（keys 排过序）
        for (let c = 0; c < A; c++) { let m = 0; for (const key of ks) m += val.get(key)![c]; acc[c] += w * (m / ks.length); }
      }
      const q = d.quantum, o = new Float32Array(A);
      for (let c = 0; c < A; c++) o[c] = quantize(acc[c], q);
      big.set(root, o);
    }
    faces.forEach((x, fi) => {
      const o = new Float32Array(x.corners.length * A);
      x.corners.forEach((c, k) => {
        const key = keyOf(fi, c.src[0]), b = key !== null ? big.get(find(key)) : undefined;
        o.set(b ?? valOf(fi, c.src[0]), k * A);
      });
      out[fi].set(col.id, o);
    });
  }
  return out;
}

