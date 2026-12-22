// mesh 交出去的「交给显示的三角形和线」的做法。算法两种几何共用，在 ./boundary.ts（BRep 第 25 刀从这个文件搬过去的，历史也在那边）。
// edited 2026-12-21 by Claude Code（BRep 第 25 刀）
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import { boundaryDisplayGeometry, boundaryTouched } from "./boundary.ts";
import type { DisplayGeometryFrom } from "./index.ts";

/** 这份做法读的 property：没有（平滑工单第 3 刀起；以前是 default_smooth_mode，退役了，见 src/backward-compatibility/name-changes.ts）。 */
export const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string> = new Set();
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom = (tables, tris, _properties, uvColumns) => boundaryDisplayGeometry(tables, tris, uvColumns, false);
export const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean = boundaryTouched(MESH_GEOMETRY_TYPE.truthColumns);
