import type { MeshView } from "../kernel/edit-mesh.ts";
export type Falloff = "smooth" | "sphere" | "root" | "inverse_square" | "sharp" | "linear" | "constant" | "random";
export declare const FALLOFFS: readonly Falloff[];
type V3 = readonly [number, number, number];
/** 衰减（calculatePropRatio）：d = 距离，R = 半径；rand = 这个点的随机数（只有 random 用）。选中的不问这里（= 1）。 */
export declare function falloff(kind: Falloff, d: number, R: number, rand?: number): number;
/** 直线距离（set_prop_dist）：没选中的每个点到最近的选中点（世界里量）。view = 按视线投影时的视线方向（世界，不用是单位长），不投影 = null。
 *  交回 点 → 距离（只含没选中的点）。整个网格的点过一遍：人按一下才算一次（手势开头），不是每帧。 */
export declare function straightDistances(m: MeshView, M: readonly number[], picked: ReadonlySet<number>, view: V3 | null): Map<number, number>;
/** 只沿连着的（transform_convert_mesh_connectivity_distance）：从选中的点沿网格往外推的距离，世界里量。走不到的点不在表里（= 无穷远）。
 *  交回 点 → 距离（选中的 = 0）。 */
export declare function connectedDistances(m: MeshView, M: readonly number[], picked: ReadonlySet<number>): Map<number, number>;
export {};
