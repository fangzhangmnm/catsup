import type { StoredLook } from "./stored.ts";
export type LookEntry = {
    readonly kind: "group";
    readonly id: string;
    readonly name: string;
    readonly children: readonly LookEntry[];
}
/** note = 选了之后的一句说明（画面上会怎样）；source = 出处（Shader 实验室哪个插件 · 哪个预设；视觉归 user 调，改值要说清改了什么）。 */
 | {
    readonly kind: "leaf";
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly source: string;
    readonly look: StoredLook;
};
/** 线稿：跟着相机的平光 + 线稿（建模时的默认看法）；设备 = 无。填满之后 = 渲染引擎自己的那一份（test/look-axes.test.ts 对着）。 */
export declare const SKETCH_LOOK: StoredLook;
/** 入口树。四页：default；像素（不接哪台设备的像素风，user 12-10「像素，算是专门的一个类别」）；retro（一台设备一片叶子，带抖动的另一片）；sculpt。 */
export declare const LOOK_TREE: readonly LookEntry[];
/** 树上的全部叶子（深度优先，按树里的顺序）。 */
export declare function lookLeaves(tree?: readonly LookEntry[]): Extract<LookEntry, {
    kind: "leaf";
}>[];
