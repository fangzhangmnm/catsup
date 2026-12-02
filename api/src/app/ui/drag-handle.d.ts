export interface DragHandleOptions {
    /** 挪过多少 CSS 像素才算拖（笔手抖不误动）。 */
    readonly slopPx: number;
    /** 挪过门槛之前的那一段路：true = 算进第一下「拖动中」；false = 不算，从过门槛的位置起算。 */
    readonly carrySlop: boolean;
    /** 按着的时候挂在元素上的类名。 */
    readonly pressedClass?: string;
    onStart?(): void;
    onDrag(dxPx: number, dyPx: number): void;
    onEnd?(): void;
    onTap?(ev: PointerEvent): void;
}
export declare function mountDragHandle(el: HTMLElement | SVGElement, o: DragHandleOptions): void;
