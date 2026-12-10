// ui/float-host.ts —— 三维的窗口系统在页面上的规矩，只此一处（施工单十七 / 家族周账 F-253；2026-11-11 by Claude Opus 5.5；2026-12-10 窗口系统整理 by Claude Fable 5.2）。
// 一扇浮窗的一生（前后次序 / 钳进视口 / 拖 / 改大小 / 壳零件）住界面零件库 @internal/workbench-elements 的 float-window；三维要浮窗的模块都从这里拿，不直接 import 库。
// 这个文件管三样，别处不许再有第二份：
//   ① 顶边的下限 = 0：整个视口都能拖到（user 2026-12-10：「建议是全视口都可以拖」）。以前 = 左上那排钮的下缘，整个屏幕宽度都照这条线拦（「窗口拖不到最上条上面」）。
//      参考窗的库有自己的钳制，它的顶边下限也从这里拿（windowTopFloor，总接线递）。
//   ② 前后次序只有一个栈（界面零件库的）：按在哪扇窗上，哪扇窗到最前。别的库的窗（参考窗）经 joinWindowStack 加入——以前参考窗的 z-index 是固定的，点它到不了前面。
//   ③ 第一次打开摆在哪：firstSpot——想要的位置上已经有开着的窗就挪开（规则 = ./window-placement.ts）。人摆过的窗不归它管。
// 名册：经这个文件登记、加入的窗（③ 要知道现在开着哪几扇、各在哪）。
import { configureFloatingWindows, joinFloatingWindowStack, registerFloatingWindow as register, type FloatingWindowGuest, type FloatingWindowHandle, type FloatingWindowSpec, type PanelPos } from "@internal/workbench-elements";
import { firstOpenSpot, type WindowRect } from "./window-placement.ts";
export type { FloatingWindowHandle, PanelPos } from "@internal/workbench-elements";

/** 浮窗的上沿不高过它（CSS px，视口坐标）。 */
export const windowTopFloor = (): number => 0;
configureFloatingWindows({ topFloor: windowTopFloor });

const roster = new Map<HTMLElement, () => boolean>();   // 窗的元素 → 现在开着没有

/** 登记一扇浮窗（界面零件库的 registerFloatingWindow，同一个签名）。 */
export function registerFloatingWindow(el: HTMLElement, spec: FloatingWindowSpec): FloatingWindowHandle {
  const h = register(el, spec);
  roster.set(el, () => h.isOpen());
  return h;
}
/** 别的库的窗加入前后次序：按在它上面 = 到最前；它打开的时候叫 raise()。显隐、位置、钳制照旧归它自己。 */
export function joinWindowStack(el: HTMLElement, id: string, isOpen: () => boolean): FloatingWindowGuest {
  roster.set(el, isOpen);
  return joinFloatingWindowStack(el, id);
}
/** 一扇窗第一次打开摆在哪：想摆在 want，已经有开着的窗就挪开。self = 这扇窗自己的元素（不和自己比）。 */
export function firstSpot(want: PanelPos, size: { readonly w: number; readonly h: number }, self: HTMLElement): PanelPos {
  const others: WindowRect[] = [];
  for (const [el, isOpen] of roster) {
    if (el === self || !el.isConnected || !isOpen()) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) others.push({ left: r.left, top: r.top, w: r.width, h: r.height });
  }
  return firstOpenSpot({ ...want, ...size }, others, { w: window.innerWidth, h: window.innerHeight });
}
