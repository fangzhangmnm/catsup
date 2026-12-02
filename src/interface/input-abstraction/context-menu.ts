// src/interface/input-abstraction/context-menu.ts —— 输入抽象层的右键那一半：整页的右键在这里定给不给浏览器（UX 表第 42 件）。
// created 2026-12-02 by Claude Opus 5.5；同日返工（user：「是否符合优秀的架构设计？……深模块窄接口单一职责无知」）：
//   归谁问 owner.ts（和键盘那一半同一处判），给不给浏览器照 owner.ts 的右键那张表；不再看别的监听拦没拦过（defaultPrevented），
//   也不再有界面元素自己标「我要浏览器菜单」的口子。
// 这里只管浏览器的菜单弹不弹；画布上的右键交给交互内核（右键拖成转视角就不弹、手势里的右键归手势）归 dom.ts。
// user 11-30：「我们没做全屏全量右键拦截和快捷键拦截，可以参考weebpaint」。
import { contextMenuGivenToBrowser, inputOwner } from "./owner.ts";

/** 面开没开着要问的口（输入闸满足；这里不 import 它）。 */
export interface ContextMenuGate { admits(source: "pointer"): boolean }

/** 装到 window 上；交回拆掉的口。 */
export function attachContextMenu(win: Window, opts: { readonly gate?: ContextMenuGate } = {}): { dispose(): void } {
  const onMenu = (ev: MouseEvent): void => {
    const el = ev.target && typeof (ev.target as Element).closest === "function" ? (ev.target as Element) : null;
    const owner = inputOwner({ composing: false, el, faceOpen: opts.gate ? !opts.gate.admits("pointer") : false });
    if (!contextMenuGivenToBrowser(owner)) ev.preventDefault();
  };
  win.addEventListener("contextmenu", onMenu, true);
  return { dispose() { win.removeEventListener("contextmenu", onMenu, true); } };
}
