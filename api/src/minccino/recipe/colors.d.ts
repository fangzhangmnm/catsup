/** 选中的那一套标记色（sRGB）。 */
export interface MarkColors {
    readonly faceSelected: number;
    /** Active Selection 那一个面（UX 表第 39 件）。 */
    readonly faceActive: number;
    readonly faceHover: number;
    readonly edgeSelected: number;
    readonly edgeActive: number;
    readonly pointSelected: number;
    readonly pointActive: number;
}
/** 有标记色的材质槽（面的淡出、边的淡出 / 隐线不在这：它们跟底色走）。 */
export type MarkColorSlot = keyof MarkColors | "edgeHot" | "edgeWarn";
/** 纸是深色的吗（相对亮度 < 0.35）：界面用夜间那套（面板底、图标、字一起换）。 */
export declare function isDarkPaper(paper: number): boolean;
