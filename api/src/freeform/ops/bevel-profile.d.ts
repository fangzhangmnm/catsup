import { type M4, type RV3, type V3 } from "./bevel-math.ts";
export declare const PRO_SQUARE_R = 10000;
export declare const PRO_CIRCLE_R = 2;
export declare const PRO_LINE_R = 1;
export declare const PRO_SQUARE_IN_R = 0;
export declare const BEVEL_EPSILON_ANG: number;
/** 截面（struct Profile）。 */
export interface Profile {
    superR: number;
    height: number;
    start: V3;
    middle: V3;
    end: V3;
    planeNo: V3;
    planeCo: V3;
    projDir: V3;
    /** seg + 1 个点（seg > 1 才有）。 */
    profCo: V3[] | null;
    /** seg_2 + 1 个点（seg_2 = ≥ seg 的 2 的幂、至少 4）；seg_2 == seg 时和 profCo 同一个数组。 */
    profCo2: V3[] | null;
    specialParams: boolean;
}
export declare const newProfile: () => Profile;
/** struct ProfileSpacing：截面在单位正方形里的二维点（x、y 各 seg + 1 个），和细分用的 seg_2 那一份。 */
export interface ProfileSpacing {
    xvals: number[];
    yvals: number[];
    xvals2: number[];
    yvals2: number[];
    seg2: number;
    fullness: number;
}
/** 截面的设置（BevelParams 里和截面有关的那几样）。 */
export interface ProfileParams {
    readonly seg: number;
    readonly profile: number;
    readonly superR: number;
    readonly custom: boolean;
    /** 自定义截面：一串二维控制点（Blender CurveProfile 那张小图的坐标，从 (1, 0) 走到 (0, 1)），按折线均匀取样。 */
    readonly customPoints: readonly (readonly [number, number])[] | null;
    readonly cutoff: boolean;
}
/** superellipse_co。 */
export declare function superellipseCo(x: number, r: number, rbig: boolean): number;
/** find_even_superellipse_chords：超椭圆第一象限上 n 段等长弦的端点（x 从 0 到 1、y 从 1 到 0）。 */
export declare function findEvenSuperellipseChords(n: number, r: number, xvals: number[], yvals: number[]): void;
/** set_profile_spacing。custom = 用自定义截面（miter 那一份永远是 false）。 */
export declare function setProfileSpacing(pp: ProfileParams, custom: boolean): ProfileSpacing;
/** find_profile_fullness：角上网格起头时中心点放多「鼓」。 */
export declare function findProfileFullness(pp: ProfileParams, sp: ProfileSpacing): number;
/** make_unit_square_map：单位正方形 (0,1,0) → va、(1,1,0) → vmid、(1,0,0) → vb；做不出（退化）= null。 */
export declare function makeUnitSquareMap(va: RV3, vmid: RV3, vb: RV3): M4 | null;
/** make_unit_cube_map：单位立方体 (1,0,0) → va、(0,1,0) → vb、(0,0,1) → vc、(1,1,1) → vd。 */
export declare function makeUnitCubeMap(va: RV3, vb: RV3, vc: RV3, vd: RV3): M4;
/** calculate_profile：算好这个截面的三维点（seg > 1 才算）。miter = 用 miter 那一份取样。 */
export declare function calculateProfile(pp: ProfileParams, sp: ProfileSpacing, spMiter: ProfileSpacing | null, pro: Profile, reversed: boolean, miter: boolean): void;
/** get_profile_point：截面上第 i 个点（共 nseg 段；nseg = seg，或 ≤ seg_2 的 2 的幂）。 */
export declare function getProfilePoint(pp: ProfileParams, sp: ProfileSpacing, pro: Profile, i: number, nseg: number): V3;
/** snap_to_superellipsoid（只给管子、方块角两种特殊情况用）。 */
export declare function snapToSuperellipsoid(co: RV3, superR: number, midline: boolean): V3;
