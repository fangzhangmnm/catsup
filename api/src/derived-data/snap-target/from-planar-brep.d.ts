import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { SnapTargetFrom } from "./index.ts";
export declare const PLANAR_BREP_SNAP_TARGET: SnapTargetFrom;
/** 比 mesh 多听一列：派生的硬边 edge.sharp_edge（软边不参与吸附）。 */
export declare const PLANAR_BREP_SNAP_TARGET_TOUCHED: (a: AssetTouched) => boolean;
