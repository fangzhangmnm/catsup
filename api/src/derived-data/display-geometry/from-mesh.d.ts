import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { DisplayGeometryFrom } from "./index.ts";
/** 这份做法读的 property。 */
export declare const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string>;
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export declare const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom;
export declare const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean;
