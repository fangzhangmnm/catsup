import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
export type V3 = [number, number, number];
/** 一串点：closed = 首尾连着（LoopTools 的 circular）。 */
export interface Chain {
    readonly points: number[];
    readonly closed: boolean;
}
/** 一个位置调整算出来的结果：每个点挪到哪（米）。 */
export type Moves = Map<number, V3>;
export declare const sub: (a: readonly number[], b: readonly number[]) => V3;
export declare const add: (a: readonly number[], b: readonly number[]) => V3;
export declare const scale: (a: readonly number[], s: number) => V3;
export declare const dot: (a: readonly number[], b: readonly number[]) => number;
export declare const cross: (a: readonly number[], b: readonly number[]) => V3;
export declare const len: (a: readonly number[]) => number;
export declare const lerp: (a: readonly number[], b: readonly number[], t: number) => V3;
export declare const unit: (a: readonly number[]) => V3;
export declare const at: (m: MeshView, p: number) => V3;
export declare function centroid(m: MeshView, ps: readonly number[]): V3;
/** 给的边连成一串一串（LoopTools 的 get_connected_selections，照原样搬：从还剩连接的第一个点起往一头长，长不动了掉头往另一头长；
 *  首尾之间还有一条没用过的边 = 闭合）。有分叉时和 LoopTools 一样贪心地走，分出去的那一截另成一串。
 *  起点：LoopTools 取字典里的第一个点（边给的先后）；这里同样照边给的先后。 */
export declare function chainsOfEdges(m: MeshView, edges: readonly number[]): Chain[];
/** 给的点按给的边分成连着的几块（LoopTools 的 flatten_get_input）：一条边都没给 = 所有点一块。只连在给的边上、不在给的点里的点不算进来。 */
export declare function groupsByEdges(m: MeshView, points: readonly number[], edges: readonly number[]): number[][];
/** LoopTools 的 check_loops：至少三个点、不是所有点叠在同一处（相邻两个点之间有一段长过 1e-6 米）。 */
export declare function usableChain(m: MeshView, c: Chain): boolean;
/** 对称 3×3 矩阵的特征分解（Jacobi 转）：交回特征值从小到大、对应的单位特征向量。 */
export declare function symEigen3(a: readonly number[][]): {
    values: number[];
    vectors: V3[];
};
/** 最贴的平面（LoopTools calculate_plane 的 best_fit）：过重心，法向 = 协方差最小的特征值的特征向量。
 *  和 LoopTools 不一样：LoopTools 用逆矩阵的幂迭代求同一个向量，协方差刚好奇异（点已经在一个和坐标轴对齐的平面上）时退到一根坐标轴；
 *  这里直接做特征分解，奇异时照样交回那个平面的法向。 */
export declare function bestFitPlane(ps: readonly V3[]): {
    center: V3;
    normal: V3;
};
/** 最贴的直线：过重心，方向 = 协方差最大的特征值的特征向量（S X 0 S Y 0 的「自己找方向」版本；LoopTools 没有）。 */
export declare function bestFitLine(ps: readonly V3[]): {
    center: V3;
    direction: V3;
};
/** 面的法向：一圈点的 Newell 法向归一（和 src/freeform/kernel/face-geometry.ts 的 faceNormal 同一个算法；算法文件只许读接口，照 subdivide-edges.ts 在这里另写一份）。面积是零 = [0, 0, 0]。 */
export declare function faceNormal(m: MeshView, f: number): V3;
/** 点的法向（Blender 的点法向：连着的面的法向按这张面在这个点上的角度加权，再归一）。没有面 = [0, 0, 0]。 */
export declare function pointNormal(m: MeshView, p: number): V3;
/** 一段：cubic = 每个坐标 [a, b, c, d, t0]（a + b s + c s² + d s³，s = t − t0）；linear = 起点、差、t0、tΔ。 */
export type Spline = {
    readonly kind: "cubic";
    readonly co: readonly (readonly number[])[];
} | {
    readonly kind: "linear";
    readonly a: V3;
    readonly d: V3;
    readonly t: number;
    readonly u: number;
};
/** 一条样条：一段一段，和取段用的参数表（闭合的三次样条两头各借了四个点，参数表也跟着加长；LoopTools 里调用的人手上的 tknots 被就地改长了，这里照样交回加长后的那一份）。 */
export interface SplineSet {
    readonly segs: readonly Spline[];
    readonly tknots: readonly number[];
}
/** 过这些结点、参数为 tknots 的样条，一段一个。首尾是同一个点 = 闭合（LoopTools 的 hack：两头各借四个点再算）。少于两个结点 = 没有段。 */
export declare function splines(kind: "cubic" | "linear", pos: (p: number) => V3, tknots0: readonly number[], knots0: readonly number[]): SplineSet;
/** 样条在参数 m 处的位置。 */
export declare function evalSpline(sp: SplineSet, m: number): V3;
/** 照力度把点挪过去（LoopTools 的 move_verts：新 = 算出来的 × 力度 + 原来的 ×（1 − 力度）；力度 0–1）。
 *  只写真的会变的点（存的时候按微米记：换成微米后三个数都和原来一样的不写），交回写了几个点。 */
export declare function applyMoves(m: EditMesh, moves: Moves, influence?: number): number;
/** 一个位置调整做完的交代：挪了几个点、跳过了几块（点太少、叠在一起、成不了圆……）。 */
export interface AdjustResult {
    readonly moved: number;
    readonly skipped: number;
}
