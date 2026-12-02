import type { AuxItem } from "./aux.ts";
/** 每个外框 = 八个角的坐标（24 个数）→ 一组线。 */
export declare function selectionBoxAux(boxes: readonly ArrayLike<number>[]): AuxItem[];
