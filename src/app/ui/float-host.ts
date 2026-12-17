// ui/float-host.ts —— 三维的窗口系统在页面上的规矩，只此一处（施工单十七 / 家族周账 F-253；2026-11-11 by Claude Opus 5.5；2026-12-10 窗口系统整理 by Claude Fable 5.2）。
// 一扇浮窗的一生（前后次序 / 钳进视口 / 拖 / 改大小 / 壳零件）住界面零件库 @internal/workbench-elements 的 float-window；三维要浮窗的模块都从这里拿，不直接 import 库。
// 这个文件管三样，别处不许再有第二份：
//   ① 顶边的下限 = 0：整个视口都能拖到（user 2026-12-10：「建议是全视口都可以拖」）。以前 = 左上那排钮的下缘，整个屏幕宽度都照这条线拦（「窗口拖不到最上条上面」）。
//      参考窗的库有自己的钳制，它的顶边下限也从这里拿（windowTopFloor，总接线递）。
//   ② 前后次序只有一个栈（界面零件库的）：按在哪扇窗上，哪扇窗到最前。别的库的窗（参考窗）经 joinWindowStack 加入——以前参考窗的 z-index 是固定的，点它到不了前面。
//   ③ 第一次打开摆在哪：firstSpot——想要的位置上已经有开着的窗就挪开（规则 = ./window-placement.ts）。人摆过的窗不归它管。
//   ④ 一扇窗的开关只有窗口系统拨（2026-12-13 整顿；user：「界面零件应该不知道有两种不同的开关，只知道开关。然后开关应该是深模块」）：
//      每扇窗一条记录——要不要开着（wanted；主人说的：交互内核经适配器、参考窗的宿主）、弹窗开着时留不留（登记时声明，缺省 = 不留）、怎么拨这扇窗的开关。
//      规矩只有一条：开关的值 = 要开着，并且（没有弹窗开着，或者这扇窗留着）。两样里任何一样变了就重算，值变了才拨。
//      对外：登记时拿到的 open / close / isOpen（库的浮窗）或者 setWanted / wanted（别的库的窗）说的都是「要不要开着」；holdForDialog = 弹窗开了 / 关了。
//      谁都不问「这扇窗现在显示着没有」：适配器每次同步照 display 说一遍要不要开着就行，说几遍都一样。
//      界面零件库只知道开关（0.7.1 起库里没有临时藏窗的口）；第 20 刀头一版在开关之外加的那个样式类拿掉了。
//   ⑤ 键盘归指针指着的那扇窗（输入模块施工单第 27、28 刀，2026-12-17）：每扇窗露着时在输入闸（src/user-space/input-abstraction/input-gate.ts）登记着，
//      键盘归了它 = 标题栏亮（类 has-keyboard，样子在 styles.css）。窗有自己的键 = 登记时交 key（键表住 src/controller/keymap.ts 的 WINDOW_LAYERS）；没交 = 没有自己的键，也不透传给主视口。
// 名册：经这个文件登记、加入的窗（③ 要知道现在开着哪几扇、各在哪）。
import { configureFloatingWindows, joinFloatingWindowStack, registerFloatingWindow as register, type FloatingWindowGuest, type FloatingWindowHandle, type FloatingWindowSpec, type PanelPos } from "@internal/workbench-elements";
/** 浮窗标题栏上的页签条（零件库 tab-strip，带「»」）从这里转出：浮窗壳要的零件库的东西都经这一个文件（2026-12-14，下拉第一级的页签和浮窗标题栏共用这一份）。 */
export { createTabStrip } from "@internal/workbench-elements";
import { inputGate, type WindowEntry } from "../../user-space/input-abstraction/index.ts";
import { firstOpenSpot, type WindowRect } from "./window-placement.ts";
export type { FloatingWindowHandle, PanelPos } from "@internal/workbench-elements";

/** 浮窗的上沿不高过它（CSS px，视口坐标）。 */
export const windowTopFloor = (): number => 0;
configureFloatingWindows({ topFloor: windowTopFloor });

/** 一扇窗在窗口系统里的记录。 */
interface WindowRecord { want: boolean; shown: boolean; readonly keep: boolean; readonly apply: (shown: boolean) => void }
const roster = new Map<HTMLElement, WindowRecord>();
/** 弹窗开着没有。 */
let holding = false;
/** 那一条规矩：开关的值 = 要开着，并且（没有弹窗开着，或者这扇窗留着）；值变了才拨。 */
const settle = (r: WindowRecord): void => { const shown = r.want && (!holding || r.keep); if (shown === r.shown) return; r.shown = shown; r.apply(shown); };
/** 登记时的声明：弹窗开着时这扇窗留不留（不写 = 不留：先藏起、弹窗关了放回来）。 */
export interface WindowStance { readonly keepDuringDialog?: true; /** 窗自己的键（⑤）。 */ readonly key?: NonNullable<WindowEntry["key"]> }
/** 一扇窗「要不要开着」：说几遍都一样。 */
export interface WindowSwitch { setWanted(open: boolean): void; wanted(): boolean }
const enroll = (el: HTMLElement, label: string, stance: WindowStance | undefined, apply: (shown: boolean) => void): WindowRecord & WindowSwitch & { leave(): void } => {
  const out = inputGate.window({ label, up: () => r.shown && el.isConnected, contains: (where) => Array.isArray(where) && where.includes(el), light: (on) => el.classList.toggle("has-keyboard", on), ...(stance?.key ? { key: stance.key } : {}) });
  const r: WindowRecord & WindowSwitch & { leave(): void } = { leave() { out(); roster.delete(el); }, want: false, shown: false, keep: stance?.keepDuringDialog === true, apply,
    setWanted(open) { if (r.want === open) return; r.want = open; settle(r); }, wanted: () => r.want };
  roster.set(el, r);
  return r;
};
/** 弹窗开了 / 关了（弹窗的适配器照 display.dialog 叫）。 */
export function holdForDialog(on: boolean): void {
  if (on === holding) return;
  holding = on;
  for (const r of roster.values()) settle(r);
}

/** 登记一扇浮窗（界面零件库的 registerFloatingWindow，同一个签名）。交回的 open / close / toggle / isOpen 说的是「要不要开着」，经上面那一条规矩才到库的开关。 */
export function registerFloatingWindow(el: HTMLElement, spec: FloatingWindowSpec, stance?: WindowStance): FloatingWindowHandle {
  const h = register(el, spec);
  const r = enroll(el, spec.id, stance, (shown) => { if (shown) h.open(); else h.close(); });
  return { el: h.el, id: h.id, raise: () => h.raise(), clamp: () => h.clamp(), restore: (pos) => h.restore(pos), collapsed: () => h.collapsed(), setCollapsed: (on) => h.setCollapsed(on),
    open: () => r.setWanted(true), close: () => r.setWanted(false), toggle: (force) => { const to = force ?? !r.wanted(); r.setWanted(to); return to; }, isOpen: () => r.wanted(),
    dispose: () => { r.leave(); h.dispose(); } };
}
/** 别的库的窗（参考窗）：加入前后次序（按在它上面 = 到最前），并且把开关交给窗口系统拨——show = 怎么设那扇窗自己的开关；它的主人经交回的 setWanted 说要不要开着。
 *  位置、大小、钳制照旧归它自己。 */
export function joinWindowStack(el: HTMLElement, id: string, show: (on: boolean) => void, stance?: WindowStance): FloatingWindowGuest & WindowSwitch {
  const z = joinFloatingWindowStack(el, id);
  const r = enroll(el, id, stance, (shown) => { show(shown); if (shown) z.raise(); });
  return { raise: () => z.raise(), dispose: () => { r.leave(); z.dispose(); }, setWanted: (open) => r.setWanted(open), wanted: () => r.wanted() };
}
/** 一扇窗第一次打开摆在哪：想摆在 want，已经有开着的窗就挪开。self = 这扇窗自己的元素（不和自己比）。 */
export function firstSpot(want: PanelPos, size: { readonly w: number; readonly h: number }, self: HTMLElement): PanelPos {
  const others: WindowRect[] = [];
  for (const [el, rec] of roster) {
    if (el === self || !el.isConnected || !rec.shown) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) others.push({ left: r.left, top: r.top, w: r.width, h: r.height });
  }
  return firstOpenSpot({ ...want, ...size }, others, { w: window.innerWidth, h: window.innerHeight });
}
