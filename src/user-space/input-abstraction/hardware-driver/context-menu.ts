// src/user-space/input-abstraction/hardware-driver/context-menu.ts —— 输入抽象层的右键那一半：整页的右键在这里定给不给浏览器的菜单（UX 表第 42 件）。
// created 2026-12-02 by Claude Opus 5.5；同日返工两次（user：「是否符合优秀的架构设计？……深模块窄接口单一职责无知」「把「路由」做实。 可以」）。
// 规矩只有一条：点在能打字的控件上（text-control.ts，和键盘输入路由同一处认）= 给浏览器（菜单里有粘贴、拼写）；别处一律不给。
//   不看别的监听拦没拦过；没有让界面元素自己标「我要浏览器菜单」的口子。放回浏览器的东西加一样先报 user（同键盘的白名单）。
// 这里只管浏览器的菜单弹不弹；画布上的右键交给交互内核（右键拖成转视角就不弹、手势里的右键归手势）归 dom.ts。
// user 11-30：「我们没做全屏全量右键拦截和快捷键拦截，可以参考weebpaint」。
import { isTextControl } from "./text-control.ts";

/** 装到 window 上（捕获阶段）；交回拆掉的口。 */
export function attachContextMenu(win: Window): { dispose(): void } {
  const onMenu = (ev: MouseEvent): void => {
    const el = ev.target && typeof (ev.target as Element).closest === "function" ? (ev.target as Element) : null;
    if (!isTextControl(el)) ev.preventDefault();
  };
  win.addEventListener("contextmenu", onMenu, true);
  return { dispose() { win.removeEventListener("contextmenu", onMenu, true); } };
}
