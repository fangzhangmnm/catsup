import type { AssetChange, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ColumnInheritance, ColumnSpec } from "../undo/index.ts";
import type { GeometryTypeEntry } from "./index.ts";
export { ACTIVE_SELECTION_TABLE as MESH_ACTIVE_TABLE, activeSelectionOf, type ActiveSelection } from "./active-selection.ts";
export type MeshDomain = "point" | "corner" | "face" | "edge";
/** 内置列的声明，按名字（自由建模照名字拿；别的系统经 builtinColumnOf 按几何类型问）。 */
export declare const MESH_BUILTIN_COLUMNS: Readonly<{
    selected: ColumnSpec;
    sharp_edge: ColumnSpec;
    smooth: ColumnSpec;
    auxiliary: ColumnSpec;
    uv_seam: ColumnSpec;
    hidden: ColumnSpec;
    material_slot: ColumnSpec;
}>;
export type MeshBuiltinName = keyof typeof MESH_BUILTIN_COLUMNS;
/** mesh 的四张表上一列没写继承规则时补什么；不是这四张表（active、用户自己的表）= null（规矩不要求，不补）。 */
export declare function meshDefaultInheritance(domain: string, spec: ColumnSpec): ColumnInheritance | null;
/** 列的继承规则：a = null 查四张表全部的列；不是 = 只查这一步新加的表和列。 */
export declare function inheritanceProblemOf(r: AssetReader, g: Guid, a: AssetChange | null, type: Pick<GeometryTypeEntry, "name" | "truthColumns">): string | null;
/** 几何类型 mesh 的登记。 */
export declare const MESH_GEOMETRY_TYPE: GeometryTypeEntry;
