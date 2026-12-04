import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ColumnInheritance, ColumnSpec } from "../undo/index.ts";
import type { GeometryTypeEntry } from "./index.ts";
export type MeshDomain = "point" | "corner" | "face" | "edge";
/** 内置列的声明，按名字（自由建模照名字拿；别的系统经 builtinColumnOf 按几何类型问）。 */
export declare const MESH_BUILTIN_COLUMNS: Readonly<{
    select: ColumnSpec;
    sharp_edge: ColumnSpec;
    smooth: ColumnSpec;
    soft: ColumnSpec;
    hide_edge: ColumnSpec;
    uv_seam: ColumnSpec;
    hide_poly: ColumnSpec;
    material_slot: ColumnSpec;
}>;
export type MeshBuiltinName = keyof typeof MESH_BUILTIN_COLUMNS;
/** mesh 的四张表上一列没写继承规则时补什么；不是这四张表（active、用户自己的表）= null（规矩不要求，不补）。 */
export declare function meshDefaultInheritance(domain: string, spec: ColumnSpec): ColumnInheritance | null;
export declare const MESH_ACTIVE_TABLE: Readonly<{
    domain: "active";
    columns: readonly ColumnSpec[];
    rows: 1;
}>;
/** Active Selection 指着的那一个：哪一种图元、哪一行。 */
export interface ActiveSelection {
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
}
/** 读这个定义的 Active Selection；没有（没有这张表、没有行、三格都是 −1）= null。不查规矩（规矩在每条命令之后查过）；一条命令当中两格有值时交回头一格。 */
export declare function activeSelectionOf(r: AssetReader, g: Guid): ActiveSelection | null;
/** 几何类型 mesh 的登记。 */
export declare const MESH_GEOMETRY_TYPE: GeometryTypeEntry;
