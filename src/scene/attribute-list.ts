// scene/attribute-list.ts —— 属性页（物体窗口「图元」页，属性地基轮第 3½ 步）要的只读清单：两种身体出同一种行，**同一个函数、只经通用层的契约**（attr/host.ts AttributeHost）。
// created 2026-11-13 by Claude Opus 5.5 · 筑基第一步刀 2a（2026-11-14，Claude Opus 5.5）：硬表面也换成按保留名的列之后，两个函数合成一个（施工单 3.9）。
// 一列一行：声明了的列都列（两个种类同一个规矩；「保留名的列分配了没有不是数据」那一条——只列有非缺省值的——收口时两个种类一起改，施工单第十节第 2 条）；
//   个数 = 这一类图元现在有几个，大小 = 逻辑上的字节数（布尔 1、整数 4、每个小数 4）。显示名（保留名 → 中文）不在这里：归界面那一层（app/attribute-names.ts）。
// 几何本身有多少（点 / 边 / 面 / 角 / 不挂面的线）各内核自己数（不是属性，契约里没有）。
import type { AttributeHost } from "../attr/host.ts";
import { typeName, type ColumnDef } from "../attr/column-def.ts";
import type { MeshKernel } from "../mesh/mesh-kernel.ts";
import type { Kernel } from "../kernel/kernel.ts";

/** 一行：哪一列、挂在哪一类图元上、什么类型、个数、占多少字节。 */
export interface AttributeRow {
  readonly id: string;
  readonly on: ColumnDef["on"];
  readonly type: string;
  /** 这一类图元有几个（每个都有一个值）。 */
  readonly count: number;
  readonly bytes: number;
}
/** 几何本身有多少（属性页「几何」那一块）。corners 只有网格体有；wires = 不挂面的线。 */
export interface GeometryCounts { readonly points: number; readonly edges: number; readonly faces: number; readonly corners: number | null; readonly wires: number }
export interface AttributeList { readonly kind: "mesh" | "brep"; readonly geometry: GeometryCounts; readonly rows: readonly AttributeRow[] }

const perValue = (d: ColumnDef): number => (d.type === "bool" ? 1 : d.type === "int" ? 4 : 4 * d.type.floats);

/** 清单：每一列一行（个数按 host.domains()）。 */
export function attributeList(kind: "mesh" | "brep", host: AttributeHost, geometry: GeometryCounts): AttributeList {
  const count = new Map(host.domains().map((d) => [d.id, d.count]));
  return { kind, geometry, rows: host.columnDefs().map((d) => { const n = count.get(d.on) ?? 0; return { id: d.id, on: d.on, type: typeName(d.type), count: n, bytes: n * perValue(d) }; }) };
}

/** 网格体的几何个数。 */
export const meshGeometry = (k: MeshKernel): GeometryCounts => { const g = k.elementCounts(); return { points: g.points, edges: g.edges, faces: g.faces, corners: g.corners, wires: g.wires }; };
/** 硬表面体的几何个数（没有角）。 */
export function brepGeometry(k: Kernel): GeometryCounts {
  const edges = k.edges();
  return { points: k.vertices().length, edges: edges.length, faces: k.faces().length, corners: null, wires: edges.filter((e) => !e.faceLinks.length).length };
}
