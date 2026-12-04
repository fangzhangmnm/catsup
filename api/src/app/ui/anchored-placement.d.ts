export interface Rect {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
/** 一条 anchor 规则：窗贴在矩形的哪一边（side），沿那条边怎么对齐（align）。
 *  side = right / left：窗在矩形的右 / 左，align 管上下——start = 窗的顶对矩形的顶，center = 居中，end = 窗的底对矩形的底。
 *  side = above / below：窗在矩形的上 / 下，align 管左右——start = 窗的左对矩形的左，center = 居中，end = 窗的右对矩形的右。 */
export interface AnchorRule {
    readonly side: "right" | "left" | "above" | "below";
    readonly align: "start" | "center" | "end";
}
export interface AnchoredPlacementInput {
    readonly anchor: Rect;
    readonly size: {
        readonly w: number;
        readonly h: number;
    };
    readonly bounds: Rect;
    /** 窗和矩形之间留多少。 */
    readonly gap: number;
    /** 窗和视口的边之间留多少。 */
    readonly margin: number;
    readonly rules: readonly AnchorRule[];
}
export interface AnchoredPlacement {
    readonly left: number;
    readonly top: number;
    readonly rule: AnchorRule;
}
export declare function placeAnchored(i: AnchoredPlacementInput): AnchoredPlacement | null;
