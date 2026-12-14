export interface BrushPresetRow {
    readonly id: string;
    readonly label: string;
    /** 对像素做什么：brush 上色、eraser 擦。 */
    readonly tool: "brush" | "eraser";
    /** 一格一格的笔：texel 要么整个在笔尖里、要么不在；大小的单位是 texel。 */
    readonly pixel: boolean;
    /** 出厂的大小（屏幕像素；像素笔 = texel）、大小的上限。 */
    readonly size: number;
    readonly sizeMax: number;
    readonly hardness: number;
    /** 一笔里自己叠自己：wash = 取最浓（paint.stroke 的 max）、buildup = 越叠越浓（over）。 */
    readonly composite: "wash" | "buildup";
    /** 画画内核的预设里手感那几样（间距、压感、渐细、跟手）。 */
    readonly feel: {
        readonly spacing: number;
        readonly sizeCoeff: number;
        readonly opaCoeff: number;
        readonly flowCoeff: number;
        readonly pressureGamma: number;
        readonly pressureLPF: number;
        readonly taper: {
            readonly in: number;
            readonly out: number;
        };
        readonly taperFloor: number;
        readonly smooth: {
            readonly streamline: number;
            readonly stabilization: number;
        };
    };
}
/** 画笔那一个下拉。 */
export declare const PEN_PRESETS: readonly BrushPresetRow[];
/** 橡皮那一个下拉。 */
export declare const ERASER_PRESETS: readonly BrushPresetRow[];
export declare function presetOf(rows: readonly BrushPresetRow[], id: unknown): BrushPresetRow;
/** 画画内核要的那一份预设的样子（硬度照工具选项现在的值；类型由画笔工具对上内核的 KernelBrushPreset）。 */
export declare function kernelPresetOf(r: BrushPresetRow, hardness: number): Readonly<Record<string, unknown>>;
/** 下拉的几档。 */
export declare const presetChoices: (rows: readonly BrushPresetRow[]) => {
    id: string;
    label: string;
}[];
/** 一格一格的那几支的 id。 */
export declare const pixelIds: (rows: readonly BrushPresetRow[]) => string[];
export declare const smoothIds: (rows: readonly BrushPresetRow[]) => string[];
