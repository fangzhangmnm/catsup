// planar_brep 交出去的吸附对象的做法。算法和 mesh 共用，在 ./boundary.ts。
// created 2026-12-21 by Claude Code（BRep 第 25 刀；两个出口是第 12 刀写的，原来在 from-mesh.ts 里）
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { boundarySnapTarget, boundaryTouched } from "./boundary.ts";
import type { SnapTargetFrom } from "./index.ts";

export const PLANAR_BREP_SNAP_TARGET: SnapTargetFrom = (geo, tris) => boundarySnapTarget(geo, tris, true);
/** 比 mesh 多听一列：派生的硬边 edge.sharp_edge（软边不参与吸附）。 */
export const PLANAR_BREP_SNAP_TARGET_TOUCHED = (a: AssetTouched): boolean => boundaryTouched(a, true);
