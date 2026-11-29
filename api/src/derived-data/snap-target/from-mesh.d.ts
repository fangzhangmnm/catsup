import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { type SnapTargetFrom } from "./index.ts";
/** 多边形网格的那一份做法（登记时和它的三角形缓存一起交给 openSnapTargets）。 */
export declare const MESH_SNAP_TARGET: SnapTargetFrom;
/** 多边形网格的那一份「写过的算不算数」（同上，一起交）。 */
export declare const MESH_SNAP_TARGET_TOUCHED: (a: AssetTouched) => boolean;
