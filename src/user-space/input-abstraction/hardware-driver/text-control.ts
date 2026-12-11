// src/user-space/input-abstraction/hardware-driver/text-control.ts —— 能打字的控件（UX 表第 42 件，2026-12-02；created by Claude Opus 5.5）。
// 键盘输入路由（keyboard-input-router.ts）和右键那一半（context-menu.ts）都要认「这是不是能打字的控件」：只在这里认一处。
// 原来在键盘那一半里一份、右键那一半里抄了一份（user 12-02：「是否符合优秀的架构设计？……深模块窄接口单一职责无知」）。

/** input 里不是打字用的那几种（钮、勾选、滑杆……）：焦点在、或者点在它们上面，不算能打字的控件。 */
const NOT_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"]);
/** 能打字的控件（文本框、多行文本框、可以编辑的元素；含它里面的）。下拉框不算：选完焦点留在上面，键盘要照旧归画布。 */
export function isTextControl(el: Element | null): boolean {
  const field = el?.closest?.("input, textarea, [contenteditable]") ?? null;
  if (!field) return false;
  if (field.tagName === "TEXTAREA") return true;
  if (field.tagName === "INPUT") return !NOT_TEXT_INPUTS.has(((field as HTMLInputElement).type || "text").toLowerCase());
  return (field as HTMLElement).isContentEditable === true;
}
