import { type Look } from "../minccino/index.ts";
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
    readonly look: Look;
};
/** 线稿：跟着相机的平光 + 线稿（建模时的默认看法）= 渲染引擎自己的那一份。 */
export declare const SKETCH_LOOK: Look;
/** 入口树（第一版）。「全量」（default 的默认）、掌机、家用机等以后的叶子不在这里；全量现在落到「写实」。 */
export declare const LOOK_TREE: readonly LookEntry[];
/** 树上的全部叶子（深度优先，按树里的顺序）。 */
export declare function lookLeaves(tree?: readonly LookEntry[]): Extract<LookEntry, {
    kind: "leaf";
}>[];
