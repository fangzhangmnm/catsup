import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 这几个点各自乘 xform（3×4、行优先、米：[r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz]），写回去；别的不动。没有点 = 什么都不做。 */
export declare function transformPoints(m: EditMesh, rows: readonly number[], x: readonly number[]): void;
