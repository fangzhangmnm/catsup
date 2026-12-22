// mesh 交出去的吸附对象的做法。算法两种几何共用，在 ./boundary.ts（BRep 第 25 刀从这个文件搬过去的，历史也在那边）。
// edited 2026-12-21 by Claude Code（BRep 第 25 刀）
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { boundarySnapTarget, boundaryTouched } from "./boundary.ts";
import type { SnapTargetFrom } from "./index.ts";

/** 多边形网格的那一份做法（登记时和它的三角形缓存一起交给 openSnapTargets）。 */
export const MESH_SNAP_TARGET: SnapTargetFrom = (geo, tris) => boundarySnapTarget(geo, tris, false);
/** 多边形网格的那一份「写过的算不算数」（同上，一起交）。 */
export const MESH_SNAP_TARGET_TOUCHED = (a: AssetTouched): boolean => boundaryTouched(a, false);
