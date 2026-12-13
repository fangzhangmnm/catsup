// src/user-space/ui-adapter/tool-guard.ts —— 工具护栏：display.toolGuard ↔ 画布上面居中的一条横幅（一句为什么 + 可以有的一颗 consent 钮）。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 21 刀；设计 = ai-docs/20261209-paint-workorder.md 第四节「第 21 刀」；工具护栏 = 用语规范 H35）。
// user 12-12：「这个反而是类似banner的吧就是上面居中」「banner需要注意力，就是比如你看大家都停了为什么然后一看发现校车弹出了stop sign，
//   注意这个stop sign不是弹你脸上的，也不是让大家都没法走的」。所以：不是模态、不罩画布、不吃输入（只有那颗钮接点击）；所有工具共用这一条。
// 它和提示行的那一句、报错的通知是三样东西：不借通知面（src/app/ui/notice.ts）、不借 toast 的样子。
// 只做翻译：display.toolGuard 变了 → 照它画（n 变大 = 又被拦了一次，闪一下）；点钮 → ui.act(那颗钮的 id)。什么时候出、什么时候收都以 display 为准，这里不计时、不另记。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

/** parent = 画布外面那一层（横幅挂在里面，上面居中；styles.css .tool-guard）。 */
export function toolGuardPart(ui: InteractionUiInterface, parent: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  const el = document.createElement("div");
  el.className = "tool-guard"; el.setAttribute("role", "status"); el.hidden = true;
  const text = document.createElement("span"); text.className = "tool-guard-text";
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "tool-guard-consent";
  btn.addEventListener("click", () => { const c = ui.display.toolGuard?.consent; if (c) ui.act(c.id); });
  el.append(text, btn); parent.append(el);
  let shownN = 0;
  function push(): void {
    const g = ui.display.toolGuard;
    if (!g) { el.hidden = true; return; }
    text.textContent = g.text;
    btn.hidden = g.consent === null; btn.textContent = g.consent?.label ?? "";
    el.hidden = false;
    if (g.n !== shownN) { shownN = g.n; el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }   // 又被拦了一次：闪一下
  }
  push();
  return {
    sync() { const f = tc.take(); if (f && !f.has("toolGuard")) return; push(); },
    close() { tc.close(); el.remove(); },
  };
}
