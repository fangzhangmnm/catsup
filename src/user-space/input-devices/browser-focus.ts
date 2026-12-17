// src/user-space/input-devices/browser-focus.ts —— 架空浏览器的焦点（输入模块施工单第 27 刀，2026-12-17；created by Claude Opus 5.5）。
// user 12-17：「架空浏览器！……我们确实不能让我们app行为被浏览器绑死」。键归谁由输入闸答，浏览器的焦点只留给打字的框：
//   按在画布上 = 正在打字的框放手（「点外面」是它的出口之一；框自己在失焦时定值）。浏览器本来会这么做，画布拦了按下的默认行为，所以在这里补；
//   按在一个编辑器块上 = 同样放手（letGo，第 30 刀）；
//   每一下按下之后，把不是打字的框的焦点摘掉（点过的钮不再留着焦点）；键盘换了主人也摘一次（drop）。
// 超然的面、菜单开着时不管：它们自己的钮靠浏览器的焦点才能用键盘点。
import { isTextControl } from "./text-control.ts";

export interface BrowserFocus { /** 现在就摘（打字的框不动）。 */ drop(): void; /** 正在打字的框放手，除非这一下就按在它里面（where = 这一下的 composedPath）。 */ letGo(where: unknown): void; dispose(): void }
export interface BrowserFocusOpts {
  /** 这一刻不归这里管（面、菜单开着）。 */
  skip(): boolean;
}
/** 真正拿着焦点的那个元素（进得去 shadow root）。 */
const deepActive = (doc: Document): HTMLElement | null => {
  let a = doc.activeElement as HTMLElement | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement as HTMLElement;
  return a && a !== doc.body ? a : null;
};
export function attachBrowserFocus(win: Window, canvas: Element, opts: BrowserFocusOpts): BrowserFocus {
  const doc = win.document;
  let pressed: readonly EventTarget[] = [];
  const held = (): HTMLElement | null => { const a = deepActive(doc); return a && !isTextControl(a) ? a : null; };
  const drop = (): void => { held()?.blur(); };
  const onDown = (ev: PointerEvent): void => {
    pressed = ev.composedPath();
    if (opts.skip()) return;
    if (ev.target === canvas) { deepActive(doc)?.blur(); return; }
    const a = held();
    if (a && !pressed.includes(a)) a.blur();   // 按在别处：旧的焦点不留
  };
  // 焦点在 mousedown 的默认行为里落下：鼠标在 pointerup 之前，触屏在 pointerup 之后、mouseup 之前，所以两样都听。程序自己在 click 里给的焦点在这之后，不受影响。
  const onRelease = (): void => {
    if (opts.skip()) return;
    const a = held();
    if (a && pressed.includes(a)) a.blur();
  };
  win.addEventListener("pointerdown", onDown, true);
  win.addEventListener("pointerup", onRelease, true);
  win.addEventListener("mouseup", onRelease, true);
  const letGo = (where: unknown): void => { const a = deepActive(doc); if (a && isTextControl(a) && !(Array.isArray(where) && where.includes(a))) a.blur(); };
  return { drop, letGo, dispose() { win.removeEventListener("pointerdown", onDown, true); win.removeEventListener("pointerup", onRelease, true); win.removeEventListener("mouseup", onRelease, true); } };
}
