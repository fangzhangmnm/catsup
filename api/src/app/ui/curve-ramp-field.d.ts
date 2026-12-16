/** 一块编辑器：read = 现在的值（一串字）；write = 照外面来的值换；dragging = 手还按着。 */
export interface EditorCell {
    readonly el: HTMLElement;
    read(): string;
    write(value: string): void;
    dragging(): boolean;
    dispose(): void;
}
/** 曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export declare function curveEditor(o: {
    readonly label: string;
    readonly value: string;
    readonly accent?: string;
    changed(changing: boolean): void;
}): EditorCell;
/** 色带：色带条、色标、插值和色彩空间。 */
export declare function rampEditor(o: {
    readonly label: string;
    readonly value: string;
    changed(changing: boolean): void;
}): EditorCell;
