import type { UxItem } from "./ux/words.ts";
/** 一个外框（八个角，24 个数）→ 八个角上的短线：先往外放大 OUTSET，每个角三根短线，顺着从这个角出发的三条边。选中的部件、打开的组件共用这一个形状（user 12-07）。 */
export declare function boxCornerLines(b: ArrayLike<number>): number[];
/** 选中的部件：每个外框画成八个角，选中的蓝。 */
export declare function selectionBoxAux(boxes: readonly ArrayLike<number>[]): UxItem[];
/** 打开的组件（正在编辑的那一层）的外框（2026-12-07；user「打开的组件画一个灰色虚线框」，随后改：「框还是和选择的框一个样式，只是颜色不一样，而不是dashed，我觉得这样好看一点」）：
 *  和选中的部件同一个形状（八个角），颜色是灰（layerBox）。 */
export declare function layerBoxAux(box: ArrayLike<number> | null): UxItem[];
