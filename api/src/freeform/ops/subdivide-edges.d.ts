import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 平滑的衰减（Blender SUBD_FALLOFF_*）。环切默认 inverse_square（editmesh_loopcut.cc 的 falloff 默认 PROP_INVSQUARE）。 */
export type SubdivideFalloff = "smooth" | "sphere" | "root" | "sharp" | "linear" | "inverse_square";
/** 四边形上两条挨着的边被选时怎么连（Blender SUBD_CORNER_*）。环切用 path。 */
export type SubdivideCorner = "innerVert" | "path" | "fan" | "straightCut";
export interface SubdivideOptions {
    /** 每条边切几刀（≥ 1）。Blender 的 cuts。 */
    readonly cuts: number;
    /** 平滑：新点往两头的法向定的球面上鼓多少（0 = 直线上）。Blender 的 smooth。 */
    readonly smooth?: number;
    readonly smoothFalloff?: SubdivideFalloff;
    /** 平滑按两头法向的夹角补长（Blender use_smooth_even）。 */
    readonly smoothEven?: boolean;
    readonly corner?: SubdivideCorner;
    /** 一张面上只选了一条边也连（Blender use_single_edge）。 */
    readonly singleEdge?: boolean;
    /** 四边形四条边、三角形三条边都选了 = 填成网格（Blender use_grid_fill）。 */
    readonly gridFill?: boolean;
    /** 只动四边形（Blender use_only_quads）。 */
    readonly onlyQuads?: boolean;
}
export interface SubdivideResult {
    /** 每条给的边上切出来的点，从这条边写的第一个点往第二个点排。 */
    readonly splitPoints: ReadonlyMap<number, readonly number[]>;
    /** 里面长出来的（Blender geom_inner.out = ELE_INNER）：切出来的点、连出来的边、连出来的面。 */
    readonly inner: {
        readonly points: readonly number[];
        readonly edges: readonly number[];
        readonly faces: readonly number[];
    };
}
/** bmesh_subd_falloff_calc（bmesh_query.cc）。 */
export declare function falloffCalc(f: SubdivideFalloff, v: number): number;
/** 细分边（bmo_subdivide_edges_exec）。edges 里不是活的、重复的 = 抛，抛之前一格不写。 */
export declare function subdivideEdges(A: EditMesh, edges: readonly number[], o: SubdivideOptions): SubdivideResult;
