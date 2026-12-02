export interface StyleColors {
    /** 墨：线稿线、结构线、描边、字、顶点小点（sRGB）。 */
    readonly ink: number;
    /** 纸：背景、字的底板；深浅决定界面用日间还是夜间那套（sRGB）。 */
    readonly paper: number;
    /** 警示：刮擦将删、检查（sRGB）。 */
    readonly warn: number;
}
/** 选中的那一套标记色（sRGB），每个画风写明（Preset.marks），视图「选中色」的每个选项也写明一整组。 */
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
