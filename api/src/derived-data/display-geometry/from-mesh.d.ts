import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { type DisplayGeometryFrom } from "./index.ts";
/** 这份做法读的 property：没有（平滑工单第 3 刀起；以前是 default_smooth_mode，退役了，见 src/backward-compatibility/name-changes.ts）。 */
export declare const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string>;
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export declare const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom;
export declare const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean;
