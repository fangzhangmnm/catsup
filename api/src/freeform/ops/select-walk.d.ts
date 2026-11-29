import type { MeshView } from "../kernel/edit-mesh.ts";
/** 从一条边走出边环（Blender BMW_EDGELOOP）：照 Blender 走的先后交回边。 */
export declare function walkEdgeLoop(m: MeshView, e: number): number[];
/** 从一条边界边走出连着的整圈边界（Blender BMW_EDGEBOUNDARY）。不是边界边 = 空（Blender 断言）。 */
export declare function walkEdgeBoundary(m: MeshView, e: number): number[];
/** 从一条挂着三张以上面的边走（Blender BMW_EDGELOOP_NONMANIFOLD）：一路只走挂着同样多张面的边，岔路口停。 */
export declare function walkEdgeLoopNonManifold(m: MeshView, e: number): number[];
/** 从一条边走出面环（Blender BMW_FACELOOP）：穿过这条边、一路隔着对边走的那一串面。起不了（裸线、非流形、边界边旁边那张不是四边面）= 空。 */
export declare function walkFaceLoop(m: MeshView, e: number): number[];
/** 从一条边走出边圈（Blender BMW_EDGERING）：隔着四边面的对边一路走。裸线 = 只有它自己。 */
export declare function walkEdgeRing(m: MeshView, e: number): number[];
/** 挂着几张面（选成环的入口要分：挂三张以上 = 非流形的走法；只挂一张 = 边界，能在边环 / 整圈边界之间换）。 */
export declare const edgeFaceCount: (m: MeshView, e: number) => number;
