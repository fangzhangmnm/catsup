// attr/column-def.ts —— 一列的声明（自由网格、硬表面两个内核共用）。created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：从 mesh/columns.ts 原样搬来，
//   施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.1；规程 = ai-docs/20261112-attribute-protocol.md 第七½节 E）。
// src/attr/ = 和「网格怎么存」无关的那部分：声明、并成 / 「之间」的规矩、在多边形上取值、保留名、报告的形状、通用层的契约。
//   这个目录不 import mesh/、kernel/（几何的点类型 kernel/geom.ts 除外）、scene/、editor/（守卫 test/attr.test.ts）。
// · 一列 = 一份声明 ColumnDef（一个形状）。挂在哪（on）六类都能声明；「这个内核做不做得了这种组合」由各自的内核查（mesh/columns.ts checkColumnDef），
//   这里只查和内核无关的那几条（checkColumnDefBasics）。布尔 = 0 / 1，一定离散。
// · 名字（id）在整个物体里不重复，不是每一类各自不重复（所以面上的隐藏叫 hide_poly、边上的叫 hide_edge，照 Blender 把类别写进名字）。
// · continuous：连续 = 「之间」按权重混（插出来的数取整到 quantum 那一格）；离散 = 取权重最大的那个来源（规矩在 attr/sample.ts）。
// · fill = 缺省值：新长出来、凭空来但调用方没给的，填它。
// · merge = 并成时怎么取（规矩在 attr/merge.ts）：first = 排在最前的来源；firstNonDefault = 第一个不是缺省值的来源；defaultIfMixed = 来源之间不一样就回缺省值。
// · followNeighbor：新长的照抄旁边那一个的值。

/** 列挂在哪一类东西上：点、边、面、面的一侧（硬表面：面号 × 2 + 哪一侧）、角、面边。实现了哪几类看各自的内核。 */
export type Domain = "vertex" | "edge" | "face" | "faceSide" | "corner" | "faceEdge";
/** 每个东西上几个什么数：floats = 几个 32 位浮点；int = 一个 32 位整数；bool = 0 / 1（开关一位一列）。 */
export type ColumnType = { readonly floats: number } | "int" | "bool";
/** 并成时怎么取。 */
export type MergeRule = "first" | "firstNonDefault" | "defaultIfMixed";
/** 一列的声明。内核只把 id 当名字；kind / extra 不透明。 */
export interface ColumnDef {
  readonly id: string;
  readonly on: Domain;
  readonly type: ColumnType;
  /** 连续 = 「之间」按权重混；离散 = 取权重最大的来源。int 一定离散。 */
  readonly continuous: boolean;
  /** 缺省值（floats 每个分量同一个数）。 */
  readonly fill: number;
  /** 格子多细（只对连续的 floats）：值是 1/quantum 的整数倍，插出来的数取整到这一格。 */
  readonly quantum?: number;
  /** 新长的跟不跟旁边。 */
  readonly followNeighbor?: boolean;
  readonly merge: MergeRule;
  readonly kind?: string;
  readonly extra?: unknown;
}
export const MERGE_RULES: readonly MergeRule[] = Object.freeze(["first", "firstNonDefault", "defaultIfMixed"]);
/** 类型的名字（比声明、列清单用）。 */
export const typeName = (t: ColumnType): string => (typeof t === "string" ? t : `floats:${t.floats}`);

/** 和内核无关的那几条：不合 = 抛（人话里带 id）。各内核的 checkColumnDef 先调它，再查自己做不做得了这种组合。 */
export function checkColumnDefBasics(d: ColumnDef): void {
  const where = `column ${d.id}`;
  if (typeof d.id !== "string" || !d.id) throw new Error(`column def: id must be a non-empty string`);
  if (!Number.isFinite(d.fill)) throw new Error(`${where}: fill must be a finite number`);
  if (!MERGE_RULES.includes(d.merge)) throw new Error(`${where}: merge ${String(d.merge)} is not one of first / firstNonDefault / defaultIfMixed`);
  if (d.quantum !== undefined && !(d.quantum > 0 && Number.isFinite(d.quantum))) throw new Error(`${where}: quantum must be a positive number`);
  if (d.type === "bool" && d.fill !== 0 && d.fill !== 1) throw new Error(`${where}: fill of a bool column must be 0 or 1`);
}
/** 两份声明是不是同一列（逐项；extra 不透明，按引用比）。 */
export function sameColumnDef(a: ColumnDef, b: ColumnDef): boolean {
  return a.id === b.id && a.on === b.on && typeName(a.type) === typeName(b.type) && a.continuous === b.continuous && a.fill === b.fill && a.quantum === b.quantum
    && !!a.followNeighbor === !!b.followNeighbor && a.merge === b.merge && a.kind === b.kind && a.extra === b.extra;
}
