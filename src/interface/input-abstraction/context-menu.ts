// src/interface/input-abstraction/context-menu.ts —— 整页的右键拦截（UX 表第 42 件后半；user 11-30「我们没做全屏全量右键拦截和快捷键拦截，可以参考weebpaint」）。
// created 2026-12-02 by Claude Opus 5.5。规矩照老程序的兜底 src/app/ui/context-menu-guard.ts（user 10-30「不要弹浏览器的右键，这个能深模块窄接口的统一拦截吗，而不是得一个一个写？」）；
//   老程序那份新程序不打包，新程序在输入抽象层这里另装一份，和键盘的拦法同一处接到网页上（attachInput）。
// 规则：右键冒到 window 还没人处理（defaultPrevented = false）→ 拦掉浏览器的菜单。画布上的右键由 dom.ts 自己处理，不经这里的判断。
//   放回浏览器的只有两种（白名单，同键盘那一半的做法）：能打字的地方（输入框 / 文本框 / 可编辑区：浏览器菜单里有粘贴、拼写）；
//   标了 data-native-menu 的元素和它里面的（以后哪里要浏览器的菜单就标它，不改这里）。

/** 这个目标要不要浏览器自己的右键菜单：能打字的地方 + 标了 data-native-menu 的（含祖先）。 */
export function wantsNativeMenu(target: EventTarget | null): boolean {
  const el = typeof Element !== "undefined" && target instanceof Element ? target : null;
  if (!el) return false;
  if (el.closest("[data-native-menu]")) return true;
  const field = el.closest("input, textarea, [contenteditable]");
  if (!field) return false;
  if (field instanceof HTMLInputElement) return !["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"].includes(field.type);
  if (field instanceof HTMLElement && field.hasAttribute("contenteditable")) return field.isContentEditable;
  return true;
}

/** 装到 window 上（冒泡阶段 = 排在所有元素自己的右键处理之后）；交回拆掉的口。 */
export function attachContextMenuGuard(win: Window): { dispose(): void } {
  const onMenu = (ev: MouseEvent): void => { if (!ev.defaultPrevented && !wantsNativeMenu(ev.target)) ev.preventDefault(); };
  win.addEventListener("contextmenu", onMenu);
  return { dispose() { win.removeEventListener("contextmenu", onMenu); } };
}
