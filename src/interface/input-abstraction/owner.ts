// src/interface/input-abstraction/owner.ts —— 页面上这一下输入归谁（UX 表第 42 件返工，2026-12-02；created by Claude Opus 5.5）。
// user 12-02 问「我们是和键盘在一个地方做的吗？是否符合优秀的架构设计？」，答的是没有：键盘和右键各有一张「什么算能打字的控件」，右键还靠和画布监听的先后默契。
// 收成一处：键盘那一半（keyboard.ts）、右键那一半（context-menu.ts）都先问这里「归谁」，再照各自的表定给不给浏览器、交不交给交互内核。
//   composing = 输入法正在组字；text = 能打字的控件；face = 面开着（输入闸的名册，src/controller/input-gate.ts）；canvas = 别处，归画布和交互内核。
// 各自的表：
//   键盘（keyboard.ts givenToBrowser）：组字 = 全给；能打字的控件、面 = 默认给、只拦一张固定的表；画布 = 默认不给、只放白名单。
//   右键（下面 contextMenuGivenToBrowser）：只有能打字的控件给（浏览器菜单里有粘贴、拼写）；别的一律不给。画布上的右键怎么交给交互内核归 dom.ts。
// 放回浏览器的东西只在这两张表里改，加一样先报 user（同键盘白名单的规矩）。没有让界面元素自己标「我要浏览器菜单」的口子。

/** 这一下输入归谁。 */
export type InputOwner = "composing" | "text" | "face" | "canvas";

/** input 里不是打字用的那几种（钮、勾选、滑杆……）：焦点在、或者点在它们上面，不算能打字的控件。 */
const NOT_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"]);
/** 能打字的控件（文本框、多行文本框、可以编辑的元素；含它里面的）。下拉框不算：选完焦点留在上面，键盘要照旧归画布。 */
export function isTextElement(el: Element | null): boolean {
  const field = el?.closest?.("input, textarea, [contenteditable]") ?? null;
  if (!field) return false;
  if (field.tagName === "TEXTAREA") return true;
  if (field.tagName === "INPUT") return !NOT_TEXT_INPUTS.has(((field as HTMLInputElement).type || "text").toLowerCase());
  return (field as HTMLElement).isContentEditable === true;
}

/** 归谁：先看组字，再看这一下落在哪个元素上（键盘 = 焦点所在的元素；右键 = 点中的元素），再看面开没开着。 */
export function inputOwner(o: { readonly composing: boolean; readonly el: Element | null; readonly faceOpen: boolean }): InputOwner {
  if (o.composing) return "composing";
  if (isTextElement(o.el)) return "text";
  return o.faceOpen ? "face" : "canvas";
}

/** 右键给不给浏览器的菜单：只有能打字的控件给。 */
export function contextMenuGivenToBrowser(owner: InputOwner): boolean {
  return owner === "text";
}
