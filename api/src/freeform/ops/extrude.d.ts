import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface ExtrudeInput {
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly points: readonly number[];
}
export interface ExtrudeOptions {
    /** 翻法向：侧面的绕向整个反过来。Blender 的 use_normal_flip，默认关。 */
    readonly normalFlip?: boolean;
    /** 流形挤出：和挤出方向垂直的侧面并进旁边的面。Blender 的 use_dissolve_ortho_edges（Extrude Manifold），默认关。 */
    readonly dissolveOrtho?: boolean;
    /** 这些边界边不长侧面（Blender 的 edges_exclude）。 */
    readonly edgesExclude?: ReadonlySet<number>;
}
/** 新长出来的一条侧边照着哪几条边带值（bm_extrude_region_edge_flag）：from 不空 = 有接缝的就带接缝、有棱的就带棱。 */
export interface SideEdgeFrom {
    readonly edge: number;
    readonly from: readonly number[];
}
export interface ExtrudeResult {
    /** 被复制的点（照冲刷的先后）和它们各自的新点，一一对上。 */
    readonly sources: readonly number[];
    readonly copies: readonly number[];
    /** 复制出来的面（照给的面的先后）、复制出来的边（照冲刷后的边的先后）、边界上长出来的四边形（流形挤出并掉的不在里面）、单独的点连出来的线。 */
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly sides: readonly number[];
    readonly wires: readonly number[];
    readonly sideEdges: readonly SideEdgeFrom[];
    /** 原来的删了没有（Blender 的 delorig）。没删 = 原来的面翻过来当底。 */
    readonly deletedOriginal: boolean;
}
/** 挤出（区域）= bmo_extrude_face_region_exec。面、边、点不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export declare function extrudeRegion(A: EditMesh, input: ExtrudeInput, opts?: ExtrudeOptions): ExtrudeResult;
/** 挤出各自的面（bmo_extrude_discrete_faces_exec）的结果：每张面复制出来的那张、它的新点各自原来是谁。 */
export interface ExtrudeFacesResult {
    /** 照给的面的先后：复制出来的面。 */
    readonly faces: readonly number[];
    /** 新点、它从哪个点复制来、属于哪张给的面（每张面自己一份新点）。 */
    readonly copies: readonly number[];
    readonly sources: readonly number[];
    readonly ofFace: readonly number[];
    /** 每条边长出来的四边形。 */
    readonly sides: readonly number[];
}
/**
 * 挤出各自的面 = bmo_extrude_discrete_faces_exec：每张面单独复制一份（点、边都是它自己的，BM_face_copy），原来那一圈每条边长一张四边形
 * [下一个老点 下一个新点 新点 老点]，照着原面；最后只删原来的面（DEL_ONLYFACES），点和边留着当侧面的一边。
 */
export declare function extrudeFaces(A: EditMesh, faces: readonly number[], skipSide?: (p: number, q: number) => boolean): ExtrudeFacesResult;
type V3 = [number, number, number];
/** 一张面的 Newell 法向（没归一；算法只经接口，同 inset.ts / make-face.ts）。膨胀 / 收缩（./shrink-fatten.ts）也用这一份。 */
export declare function newell(A: EditMesh, f: number): V3;
/** 这张面在 c 这个角上的内角（BM_loop_calc_face_angle）。膨胀 / 收缩（./shrink-fatten.ts）也用这一份。 */
export declare function cornerAngle(A: EditMesh, c: number): number;
/**
 * 每个被挤的点往哪「垂直」走（本地、单位长）和等厚的倍数：挤之前按原来的样子算。
 *   有面 = Blender 的 Extrude Along Normals（挤出 + 收缩 / 膨胀）：面选着时收缩 / 膨胀用的法向 = 这个点上选中的面的法向按内角加权（BM_vert_calc_normal_ex），
 *     等厚的倍数 = 选中的面的 1 / cos(法向和面法向的夹角) 按内角加权平均（BM_vert_calc_shell_factor_ex）。复制出来的面和原面一样，所以拿原面算。
 *   只有边 / 点：不是 Blender 的（Blender 收缩 / 膨胀拿的是复制出来的点的点法向，新点只挨着零面积的侧面）——老页面挤出手柄中心那一种拖法的读法原样留着
 *     （user 10-27「默认垂直」，10-28 晚改成手柄中心）：只有边 = 每条输入边两侧面的法向平均、加到它的两头；只有点 = 连着它的面的法向之和；倍数 = 1。
 *   没有面、抵消了 = 本地 +Z。
 */
export declare function extrudeDirections(A: EditMesh, input: ExtrudeInput): Map<number, {
    readonly dir: readonly number[];
    readonly shell: number;
}>;
export {};
