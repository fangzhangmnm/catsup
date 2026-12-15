/** 页贴在圆的哪一边：四个角（右下、右上、左下、左上）和四条边的正中（上、下、左、右）。 */
export type PinnedPageSide = "right-below" | "right-above" | "left-below" | "left-above" | "above" | "below" | "right" | "left";
export interface PinnedPagePlacementInput {
    /** 钉子在屏幕上的样子；null = 在相机后面。 */
    readonly pin: {
        readonly x: number;
        readonly y: number;
        readonly r: number;
        readonly rect?: PinRect;
    } | null;
    /** 页多大。 */
    readonly size: {
        readonly w: number;
        readonly h: number;
    };
    /** 页可以待的那一块（视口）。 */
    readonly bounds: {
        readonly left: number;
        readonly top: number;
        readonly right: number;
        readonly bottom: number;
    };
    /** 页和圆之间留多少。 */
    readonly gap: number;
    /** 页和视口的边之间留多少。 */
    readonly margin: number;
    /** 先试哪一边、再试哪一边。 */
    readonly prefer: readonly PinnedPageSide[];
    /** 钉子在视口外面时怎么办。 */
    readonly offscreen: "hide" | "clamp";
}
/** 钉子也可以是屏幕上的一个矩形（选区的外框）：页贴在矩形的那个角 / 那条边的正中外面，留同样的缝；这时不看圆。 */
export interface PinRect {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
/** 摆在哪；null = 这一刻不出。 */
export type PinnedPagePlacement = {
    readonly left: number;
    readonly top: number;
    readonly side: PinnedPageSide;
} | null;
export declare function placePinnedPage(i: PinnedPagePlacementInput): PinnedPagePlacement;
