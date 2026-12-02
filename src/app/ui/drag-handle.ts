// src/app/ui/drag-handle.ts —— 拖动手柄：看上去可以像一颗按钮，实际上是按住拖的东西（界面小部件）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 34 件）。user 12-02：「它们的原件还是再用一层控件，就是那个看上去像按钮，但是实际上是一个拖动手柄的东西」。
// 从右上角那一列里原来写了两遍的「按下、挪过门槛才算拖、松手」抽出来的，手感照原样。
// 一次按下分三段报给调用的人：开始拖（挪过门槛的那一刻）→ 拖动中（每挪一下，这一下挪了多少 CSS 像素）→ 拖完（松手或者被系统取消）。
// 按下没挪过门槛就松手 = 点一下（onTap，带着松手的那个事件，调用的人自己看点在哪）；这种时候三段一段都不报。
// 它不认识相机、工具、接口：拖了做什么、点了做什么全归调用的人。
import { hypot } from "../../utilities/exact-math/index.ts";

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

export function mountDragHandle(el: HTMLElement | SVGElement, o: DragHandleOptions): void {
  let d: { id: number; x: number; y: number; moving: boolean } | null = null;
  el.addEventListener("pointerdown", (e) => {
    const ev = e as PointerEvent;
    ev.preventDefault(); ev.stopPropagation(); el.setPointerCapture(ev.pointerId);
    d = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moving: false };
    if (o.pressedClass) el.classList.add(o.pressedClass);
  });
  el.addEventListener("pointermove", (e) => {
    const ev = e as PointerEvent;
    if (!d || ev.pointerId !== d.id) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    if (!d.moving) {
      if (hypot(dx, dy) < o.slopPx) return;
      d.moving = true; o.onStart?.();
      if (!o.carrySlop) { d.x = ev.clientX; d.y = ev.clientY; return; }
    }
    o.onDrag(dx, dy); d.x = ev.clientX; d.y = ev.clientY;
  });
  const end = (e: Event): void => {
    const ev = e as PointerEvent;
    if (!d || ev.pointerId !== d.id) return;
    const moved = d.moving;
    d = null;
    if (o.pressedClass) el.classList.remove(o.pressedClass);
    if (moved) o.onEnd?.(); else if (ev.type === "pointerup") o.onTap?.(ev);
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}
