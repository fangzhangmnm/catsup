export interface ToolRailItem {
    /** 原样交回给 onPick。 */
    readonly id: string;
    readonly label: string;
    /** 图标（共享图标库的 symbol id）；没有 = 缺图占位（末尾固定的一格没有图标时写 label）。 */
    readonly icon?: string;
    readonly look?: "solid" | "hollow";
    /** 给人看的快捷键（画在右上角）。控件不知道按了会怎样。 */
    readonly key?: string;
    /** 灰着，写明为什么。灰着的项照样可以点。 */
    readonly disabled?: string;
    /** 悬停提示；没有 = label 加键、加灰着的理由。 */
    readonly title?: string;
    /** 一格装一组（小三角）。只认一层：成员的 members 不看。 */
    readonly members?: readonly ToolRailItem[];
}
export interface ToolRailGroup {
    readonly id: string;
    readonly pinned: readonly ToolRailItem[];
    readonly pool: readonly ToolRailItem[];
    readonly budget: number;
    readonly fill: boolean;
}
export interface ToolRailInput {
    readonly groups: readonly ToolRailGroup[];
    /** 末尾的一格：给了才画（前面一条横线）；没给 = 不画、不占位（2026-12-02 user「剩下的空也修，有了快捷工具才长出来」）。 */
    readonly tail?: ToolRailItem;
}
export interface ToolRail {
    set(input: ToolRailInput): void;
    close(): void;
}
/** 排好的一格：item = 输入里的那一项；face = 这一格此刻显示的（没有成员 = item 自己；有成员 = 最近实心过的那个成员，没有 = 第一个）。 */
export interface ToolRailCell {
    readonly item: ToolRailItem;
    readonly face: ToolRailItem;
}
export interface ToolRailArrangedGroup {
    readonly id: string;
    readonly pinned: readonly ToolRailCell[];
    /** pool 里此刻露着的。 */
    readonly grown: readonly ToolRailCell[];
}
/** 「…」里的一项；firstOfGroup = 这一组在里面的第一项。 */
export interface ToolRailMoreEntry {
    readonly cell: ToolRailCell;
    readonly firstOfGroup: boolean;
}
/** 排好的结果。 */
export interface ToolRailArrangement {
    readonly groups: readonly ToolRailArrangedGroup[];
    /** 所有组的 pool（露着的也在里面）；没有一项藏着 = null（不画「…」）。 */
    readonly more: readonly ToolRailMoreEntry[] | null;
    /** 藏着的项里有空心的（空心框画在「…」上）。 */
    readonly moreHollow: boolean;
    readonly tail: ToolRailInput["tail"];
}
/** 逻辑：分组、用过才长出来（连同记忆，只记这次会话）、「…」里有什么、带成员的格子显示哪一个。不碰 DOM。 */
export declare class ToolRailModel {
    /** 每组的 pool 里用过的项，最近的在前。 */
    private readonly used;
    /** 带成员的项：最近实心过的成员。 */
    private readonly lastMember;
    private solidWas;
    /** spare = 栏上还空着几格（画法量的；VR 的 grid 照自己的版面给）：每组没用满的 budget 格照优先级补上，合计最多 spare 格。不给 = 0。 */
    arrange(input: ToolRailInput, spare?: number): ToolRailArrangement;
    private remember;
    private shownOf;
    private faceOf;
}
/** 画法：竖着的一列 DOM 钮。model = 逻辑那一层；不给 = 自己建一个（要和别的画法共用记忆就递同一个）。 */
export declare function mountToolRail(el: HTMLElement, onPick: (id: string) => void, model?: ToolRailModel): ToolRail;
