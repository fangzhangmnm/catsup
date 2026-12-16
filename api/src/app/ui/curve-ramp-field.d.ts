import { type ValueControl, type ValueControlOpts } from "@internal/workbench-elements";
/** 曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export declare function curveEditor(o: ValueControlOpts<string> & {
    readonly label: string;
    readonly accent?: string;
}): ValueControl<string>;
/** 色带：色带条、色标、插值和色彩空间。一开始点着头一个色标；点着的换了（人点的、加了、删了、拖过了邻居、外面换的值里没有那个号了）= 叫 onSelect，排在这一下的交值前面。 */
export interface RampCell extends ValueControl<string> {
    selected(): {
        readonly index: number;
        readonly color: string;
    } | null;
}
export declare function rampEditor(o: ValueControlOpts<string> & {
    readonly label: string;
    onSelect(): void;
}): RampCell;
