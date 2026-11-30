import type { MeshView } from "../kernel/edit-mesh.ts";
/** 一张面的法向（BM_face_calc_normal：一圈点的 Newell 法向归一；面积是零 = 0 0 0）。同 dissolve.ts 那一份，这里收 MeshView。 */
export declare function faceNormal(m: MeshView, f: number): readonly [number, number, number];
export type Kind = "point" | "edge" | "face";
type V3 = readonly [number, number, number];
/** 挂在这条边上的角（行号升序）= Blender 这条边的 radial 一圈（同 select-walk.ts）。 */
export declare function edgeLoops(m: MeshView, e: number): number[];
/** 所有活着的边 / 面（行号升序）：从所有点推（没有点的边和面不存在）。随整个网格走。 */
export declare function allEdges(m: MeshView): number[];
export declare function allFaces(m: MeshView): number[];
export declare function allOf(m: MeshView, k: Kind): number[];
export interface NonManifoldOptions {
    readonly wire: boolean;
    readonly boundary: boolean;
    readonly multiFace: boolean;
    readonly nonContiguous: boolean;
    readonly verts: boolean;
}
/** 交回不是流形的点（verts 开时）和边（四种各自开关）。 */
export declare function selectNonManifold(m: MeshView, o: NonManifoldOptions): {
    points: number[];
    edges: number[];
};
/** 正好两张面、两张面的朝向夹角大于 sharpness（弧度）的边。 */
export declare function selectSharpEdges(m: MeshView, sharpness: number): number[];
/** 这一种的所有活着的元素照行号排好、用 seed 洗一遍（BLI_rng_shuffle_array），取前 ratio 那么多（向零取整）。 */
export declare function selectRandom(m: MeshView, kind: Kind, ratio: number, seed: number): number[];
export interface CheckerInterval {
    readonly skip: number;
    readonly nth: number;
    readonly offset: number;
}
/** WM_operator_properties_checker_interval_from_op + _test：nth 个留、skip 个去，offset 挪起点（模 nth + skip 取正）。 */
export declare function checkerTest(p: CheckerInterval, depth: number): boolean;
/** 交回要拿掉的（层数不合 checker 的）。sel = 这一种现在选着的；start 必须在 sel 里。 */
export declare function checkerDeselect(m: MeshView, kind: Kind, start: number, sel: ReadonlySet<number>, p: CheckerInterval): number[];
/** Blender 的 BM_SEARCH_MAXDIST_MIRR：镜过去的位置和最近的点差这么多以内才算对上（米）。 */
export declare const MIRROR_MAX_DIST = 0.00002;
/** 每一种选着的元素的镜像（EDBM_verts_mirror_get / _get_edge / _get_face），交回镜到的和镜不到的个数。 */
export declare function selectMirror(m: MeshView, axis: 0 | 1 | 2, sel: {
    readonly points: readonly number[];
    readonly edges: readonly number[];
    readonly faces: readonly number[];
}): {
    points: number[];
    edges: number[];
    faces: number[];
    mirrored: number;
    failed: number;
};
/** 面的法向量是单位长（faceNormal）；这里给别的文件用的一个小工具：两单位向量的夹角（angle_normalized_v3v3 的数值稳的写法）。 */
export declare function angleNormalized(a: V3, b: V3): number;
export {};
