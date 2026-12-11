import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { DisplayGeometryFrom } from "./index.ts";
/** 这份做法读的 property。 */
export declare const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string>;
/** default_smooth_mode 的意思是这份做法定的：它的定义（名字 → 现在的号）。总接线把这张登记单递给文档的口。 */
export declare const MESH_DISPLAY_REGISTRATION: Readonly<{
    name: "mesh-display";
    properties: Readonly<{
        default_smooth_mode: import("../../backward-compatibility/version.ts").Version;
    }>;
    definitionOnly: readonly string[];
}>;
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export declare const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom;
export declare const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean;
