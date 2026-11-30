import type { ColumnSpec } from "../undo/index.ts";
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
/** 几何类型 mesh 的登记。 */
export declare const MESH_GEOMETRY_TYPE: GeometryTypeEntry;
