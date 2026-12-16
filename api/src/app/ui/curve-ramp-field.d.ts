/** 正在拖的编辑器（宿主重画前看它）。 */
export declare const EDITOR_DRAGGING = ".wbe-curve-editor.is-dragging, .wbe-ramp-editor.is-dragging";
/** 一格曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export declare function curveControl(label: string, value: string, onChange: (v: string) => void, accent?: string): HTMLElement;
/** 一格色带：色带条、色标、插值和色彩空间。点着的色标的颜色在下面另一行的色块里改（field-control.ts 画）。 */
export declare function rampControl(label: string, value: string, onChange: (v: string) => void): HTMLElement;
