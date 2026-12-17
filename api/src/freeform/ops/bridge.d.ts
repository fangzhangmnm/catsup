import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
import { type EdgeLoop } from "./edge-loops.ts";
import { type EdgeringOptions } from "./subdivide-edgering.ts";
/** 几圈怎么连（Blender 的 Connect Loops）：single = 一圈接一圈连成一串（Open Loop）；closed = 再把最后一圈接回第一圈（Closed Loop，三圈以上才有用）；pairs = 两两成对（Loop Pairs）。 */
export type BridgeType = "single" | "closed" | "pairs";
export interface BridgeOptions {
    readonly type?: BridgeType;
    /** 不建面，两圈焊成一圈（Blender use_merge；两圈点数要一样）。 */
    readonly merge?: boolean;
    /** 焊在哪：0 = 第一圈的位置，1 = 第二圈的位置（Blender merge_factor，默认 0.5）。 */
    readonly mergeFactor?: number;
    /** 闭合的两圈错开几个点再连（Blender twist_offset）。 */
    readonly twist?: number;
    /** 桥上再切几刀，和切的样子（Blender number_cuts / interpolation / smoothness / profile_shape / profile_shape_factor）。cuts = 0 不切。 */
    readonly subdivide?: EdgeringOptions;
}
export interface BridgeResult {
    /** 新建的面（切过的话连切出来的）。焊的时候是空。 */
    readonly faces: number[];
    /** 桥上新建的边（不含两圈原来的边；Blender edges.out）。焊的时候是空。 */
    readonly edges: number[];
    /** 选了面时挖掉了几张。 */
    readonly removedFaces: number;
}
/** 做不了：说一句的代号（Blender 的报错原样）。 */
export type BridgeRefusal = "needTwoLoops" | "pairsNeedEven" | "mergeNeedsEqualCounts" | "forkedLoop" | "mixedOpenClosed";
export declare class BridgeRefused extends Error {
    readonly code: BridgeRefusal;
    readonly loops: number;
    constructor(code: BridgeRefusal, loops: number);
}
/** 闭合的两圈对齐：b 从哪个点起，a、b 逐个配对的距离之和最小（bm_bridge_best_rotation）。 */
export declare function bestRotation(A: MeshView, a: EdgeLoop, b: EdgeLoop): void;
/**
 * 两圈对上方向（bridge_loop_pair 前半段，建面之前的那些翻转）：先算法向（闭的 Newell；开的对着两圈中心的连线），b 和 a 不同向就翻 b；
 * winding = 再定绕向（两个法向之和背着 a → b 就两圈都翻；再照连着的现成的面投票）。放样（./loft.ts）一圈接一圈对齐时也用它。
 */
export declare function orientPair(A: MeshView, a: EdgeLoop, b: EdgeLoop, winding: boolean): void;
/**
 * 选中的东西里哪些边当边环（edbm_bridge_tag_boundary_edges）。faces = 选中的面（可以空）；选了面 = 面的一圈边也算选中（Blender 选面时边跟着选上）。
 * 选了面：只被选中的面走的边不算，那些面记进 kill（之后挖掉）。交回的边照行号升序。
 */
export declare function loopInput(A: MeshView, edges: readonly number[], faces: readonly number[]): {
    readonly tagged: number[];
    readonly kill: Set<number>;
};
/** 选着的边和面说的是几圈、干不干净（只读）。命令和右键菜单都问这一处。 */
export interface LoopSurvey {
    /** 找到几圈（分叉的那一串不在里面）。 */
    readonly count: number;
    /** 外沿上有分叉：一个点上有三条以上的边。 */
    readonly forked: boolean;
    /** 开口的和闭合的混着。 */
    readonly mixed: boolean;
    /** 每一圈都闭合。 */
    readonly closed: boolean;
    /** 有一圈旁边有挖完还在的面：一圈接一圈地连，夹在中间的圈上会挤三张面以上。 */
    readonly besideFaces: boolean;
}
export declare function bridgeSurvey(A: MeshView, edges: readonly number[], faces: readonly number[]): LoopSurvey;
/** 挖掉 kill 里的面（DEL_FACES_KEEP_BOUNDARY）：面去掉；只被这些面用着、又不在 tagged 里的边和点一起去掉，外沿留着。 */
export declare function removeInside(A: EditMesh, kill: ReadonlySet<number>, tagged: readonly number[]): void;
/**
 * 桥接边环（MESH_OT_bridge_edge_loops）。edges = 选中的边，faces = 选中的面（可以空）。
 * 选了面：选中的边里，只被选中的面走的那些不算（面要挖掉），挖掉的面、它们里面的边和点去掉，外沿留着（DEL_FACES_KEEP_BOUNDARY）。
 * 做不了 = 抛 BridgeRefused（抛之前一格没写）。
 */
export declare function bridgeEdgeLoops(A: EditMesh, edges: readonly number[], faces: readonly number[], o?: BridgeOptions): BridgeResult;
