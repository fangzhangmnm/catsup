// mesh/reserved-columns.ts —— 带保留名的列（属性地基轮第三步；规程 ai-docs/20261112-attribute-protocol.md 第二½节、第八¾节的保留名表、第九½节）。created 2026-11-13 by Claude Opus 5.5
// 核心（mesh-kernel / columns / merge-points）不认任何名字、不 import 这里（守卫 test/reserved-columns.test.ts）；操作和读的人按名字从这里取。
// 带保留名的列和用户以后自己加的是同一种槽：可以没有（= 每个元素都是缺省值，第一次写进非缺省值时才建）、可以删（= 全部回缺省值）。
// 名字在整个物体里不重复：照 Blender 把类别写进名字（面上的隐藏 hide_poly、边上的隐藏 hide_edge；Blender 原名带前导点，我们不带）。
// 3b 落面上的两列，3c 落边上的五列。声明（类型、缺省值、挂在哪、怎么并、什么意思）住两个种类共用的那张表 attr/reserved.ts（筑基第一步刀 1，2026-11-14 Claude Opus 5.5）；
//   这里按名字取出自由网格那一份，加上自由网格自己的读写小函数和边字节的打包。是不是保留名只看名字在不在那张表里（统筹 11-13：声明上不另带「内置」记号）。
// 读的人：热路径（渲染、导出、拾取）先拿 hiddenColumn / materialColumn 那个列对象（data 永远是现在那条），没有 = 全是缺省值；rev 变了再拿一次。
import type { EdgeColumn, FaceColumn, MeshKernel } from "./mesh-kernel.ts";
import { F_HIDDEN, F_SEAM, F_SHARP, F_SMOOTH, F_SOFT, F_WIRE } from "./edge-bits.ts";
import type { ColumnDef } from "../attr/column-def.ts";
import { mustReserved } from "../attr/reserved.ts";

/** 面上的隐藏（意思、并成规矩见 attr/reserved.ts 那一行）。 */
export const HIDE_POLY: ColumnDef = mustReserved("mesh", "hide_poly");
/** 面用网格体材质槽表（MeshBody.materialSlots）的第几个；缺省 −1 = 没有槽（attr/reserved.ts 那一行）。 */
export const MATERIAL_INDEX: ColumnDef = mustReserved("mesh", "material_index");
/** 这一步的保留名（属性页、守卫用）。 */
export const RESERVED_FACE: readonly ColumnDef[] = Object.freeze([HIDE_POLY, MATERIAL_INDEX]);

const faceCol = (k: MeshKernel, d: ColumnDef): FaceColumn | null => { const c = k.column(d.id); return c && c.def.on === "face" ? (c as FaceColumn) : null; };
/** 面上的隐藏这一列（拿在手里读；没有 = null = 全都看得见）。 */
export const hiddenColumn = (k: MeshKernel): FaceColumn | null => faceCol(k, HIDE_POLY);
/** 材质槽号这一列（拿在手里读；没有 = null = 全是 −1）。 */
export const materialColumn = (k: MeshKernel): FaceColumn | null => faceCol(k, MATERIAL_INDEX);
/** 这张面藏着吗。 */
export function faceHidden(k: MeshKernel, f: number): boolean { const c = hiddenColumn(k); return !!c && k.hasF(f) && c.data[f] === 1; }
/** 这张面用第几个材质槽（−1 = 没有槽）。 */
export function faceMaterial(k: MeshKernel, f: number): number { const c = materialColumn(k); return c && k.hasF(f) ? c.data[f] : MATERIAL_INDEX.fill; }
/** 写一张面藏不藏（第一次写「藏」才建这一列；没有这一列时写「不藏」= 什么都不做）。 */
export function setFaceHidden(k: MeshKernel, f: number, on: boolean): void {
  if (!k.hasF(f)) return;
  if (!hiddenColumn(k)) { if (!on) return; k.addColumn(HIDE_POLY); }
  k.setFaceValue(f, HIDE_POLY.id, on ? 1 : 0);
}
/** 写一张面的材质槽号（第一次写非 −1 才建这一列）。 */
export function setFaceMaterial(k: MeshKernel, f: number, slot: number): void {
  if (!k.hasF(f)) return;
  if (!materialColumn(k)) { if (slot === MATERIAL_INDEX.fill) return; k.addColumn(MATERIAL_INDEX); }
  k.setFaceValue(f, MATERIAL_INDEX.id, slot);
}
/**
 * 凭空来的面（装载、基本体、导入、粘贴）给定的材质 / 隐藏：要写非缺省值的列先建好，返回交给 fresh 来历的面上的值（base 里别的列原样带上）。
 * 来历本身由调用方写（「凭空来的」只许出现在白名单里的文件，守卫 test/corner-columns.test.ts）。
 */
export function givenFaceValues(k: MeshKernel, o: { material?: number; hidden?: boolean }, base?: ReadonlyMap<string, number>): Map<string, number> {
  const face = new Map(base ?? []);
  if (o.material !== undefined && o.material !== MATERIAL_INDEX.fill) { if (!materialColumn(k)) k.addColumn(MATERIAL_INDEX); face.set(MATERIAL_INDEX.id, o.material); }
  if (o.hidden) { if (!hiddenColumn(k)) k.addColumn(HIDE_POLY); face.set(HIDE_POLY.id, 1); }
  return face;
}

// ---------------------------------------------------------------- 边上的五列（3c）
// 都是布尔、缺省 0。并成：棱、平滑、不画线、隐藏 = 都有才留（defaultIfMixed）；接缝 = 有一个就留（firstNonDefault）。新长的边全是缺省值。意思见 attr/reserved.ts 各行。
export const SHARP_EDGE: ColumnDef = mustReserved("mesh", "sharp_edge");
export const SMOOTH: ColumnDef = mustReserved("mesh", "smooth");
export const SOFT: ColumnDef = mustReserved("mesh", "soft");
export const UV_SEAM: ColumnDef = mustReserved("mesh", "uv_seam");
export const HIDE_EDGE: ColumnDef = mustReserved("mesh", "hide_edge");
export const RESERVED_EDGE: readonly ColumnDef[] = Object.freeze([SHARP_EDGE, SMOOTH, SOFT, UV_SEAM, HIDE_EDGE]);

/** 边上的一列（拿在手里读；没有 = null = 全是 0）。 */
export const edgeColumn = (k: MeshKernel, d: ColumnDef): EdgeColumn | null => { const c = k.column(d.id); return c && c.def.on === "edge" ? (c as EdgeColumn) : null; };
/** 这条边有这个标记吗（没有这一列 = 没有）。 */
export function edgeMark(k: MeshKernel, e: number, d: ColumnDef): boolean { const c = edgeColumn(k, d); return !!c && k.hasE(e) && c.data[e] === 1; }
/**
 * 成批问一列（每条边都问的：画线、导出、整模型判平滑）：列对象一次拿在手里，返回「这条边有没有这个标记」（3d，统筹 11-13：单条问每次按名字找列，
 * 16 万面上整模型判一遍慢 28–45%）。只在这一趟用：内核改了（rev 变了，列数组扩容会换）要重拿；边要是活的（调用的地方按 k.edges() 走）。
 */
export function edgeMarkReader(k: MeshKernel, d: ColumnDef): (e: number) => boolean {
  const c = edgeColumn(k, d);
  if (!c) return () => false;
  const data = c.data;
  return (e) => data[e] === 1;
}
/** 写一条边的标记（操作本意 / 指令点名写的；第一次写「有」才建这一列，没有这一列时写「没有」= 什么都不做）。 */
export function setEdgeMark(k: MeshKernel, e: number, d: ColumnDef, on: boolean): void {
  if (!k.hasE(e)) return;
  if (!edgeColumn(k, d)) { if (!on) return; k.addColumn(d); }
  k.setEdgeValue(e, d.id, on ? 1 : 0);
}

// ---------------------------------------------------------------- 文件 / 剪贴板载荷里那个字节 ↔ 列（门口用；内存里是列，载荷的形状不变）
/** 字节里每一位是哪一列（edge-bits.ts 的位）；F_WIRE 是结构位（内核自己记），64 / 128 没有定义。 */
export const EDGE_BYTE_BITS: readonly (readonly [ColumnDef, number])[] = Object.freeze([[SOFT, F_SOFT], [SMOOTH, F_SMOOTH], [UV_SEAM, F_SEAM], [HIDE_EDGE, F_HIDDEN], [SHARP_EDGE, F_SHARP]] as const);
/** 字节里定义了的位（五列 + 裸线）；别的位 = 这一版不认识（读的门口去掉、记一笔）。 */
export const EDGE_BYTE_KNOWN = EDGE_BYTE_BITS.reduce((a, [, b]) => a | b, F_WIRE);
/** 一条边打包成那个字节。 */
export function packEdgeByte(k: MeshKernel, e: number): number {
  let b = k.isWire(e) ? F_WIRE : 0;
  for (const [d, bit] of EDGE_BYTE_BITS) if (edgeMark(k, e, d)) b |= bit;
  return b;
}
/** 那个字节拆回一条已经在的边（列第一次有值才建；裸线位 = 结构位）。字节里不认识的位调用的地方先去掉（读的门口）。 */
export function unpackEdgeByte(k: MeshKernel, e: number, b: number): void {
  if (b & ~EDGE_BYTE_KNOWN) throw new Error(`unpackEdgeByte: bits ${b & ~EDGE_BYTE_KNOWN} are not defined (the read door drops them first)`);
  for (const [d, bit] of EDGE_BYTE_BITS) setEdgeMark(k, e, d, (b & bit) !== 0);
  if (b & F_WIRE) k.setWire(e, true);
}
