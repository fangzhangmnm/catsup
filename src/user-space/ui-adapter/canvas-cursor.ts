// src/user-space/ui-adapter/canvas-cursor.ts —— 画布上的光标：手上的工具有自己的光标时，画布换成它。
// created 2026-12-03 by Claude Fable 5.2（UX 表第 45 件剩下的那一条；user 11-30：「【直接指令式模式工具】……特点是鼠标需要变成对应的图标」、12-03：「按住拖的工具的光标换成工具图标 做」）。
// edited 2026-12-10 by Claude Opus 5.5：不再在左上叠一个十字、右下挂图标（user 12-10「tweak的光标范式很奇怪……左上一个小点，然后左上再一个十字」）。
//   光标 = 这把工具的那一张（图标库热点表里按工具的图标名查：复用左栏图标或者 cursor-<名字> 特供版），热点照表；怎么画在 cursor-images.ts。
//   display.pointerBlocked（绘制工单第 21 刀，2026-12-12）= 手上的工具这一刻整把用不了：照下面选出来的那一张（没有 = 箭头）右下加一个红叉。
//   换不换、换成哪个 = display.pointerIcon（交互内核定）；带把手的工具（变换这类）= display.pointerBadge：箭头 + 右下挂它的图标；都是 null = 画布照 styles.css 的箭头。表里没有这把工具 = 箭头，控制台说一次。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { badgeCursorFor, blockedCursorFor, cursorFor } from "./cursor-images.ts";

export function canvasCursorPart(d: { readonly ui: InteractionUiInterface; readonly canvas: HTMLElement }): AdapterPart {
  const tc = d.ui.cursor(), told = new Set<string>();
  let shown: string | null | undefined;
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("pointerIcon") && !f.has("pointerBadge") && !f.has("pointerBlocked")) return;
      const { pointerIcon: icon, pointerBadge: badge, pointerBlocked: blocked } = d.ui.display, key = blocked ? `blocked:${icon ?? ""}:${badge ?? ""}` : icon ?? (badge === null ? null : `badge:${badge}`);
      if (key === shown) return;
      shown = key;
      const css = blocked ? blockedCursorFor(icon, badge) : icon !== null ? cursorFor(icon) : badge !== null ? badgeCursorFor(badge) : null;   // 打叉（绘制工单第 21 刀）：这把工具的那一张 + 右下一个红叉
      if (key !== null && css === null && !told.has(key)) { told.add(key); console.warn(`canvas-cursor: no cursor for "${key}" (cursors.json / sprite); showing the arrow`); }
      d.canvas.style.cursor = css ?? "";
    },
    close() { tc.close(); d.canvas.style.cursor = ""; },
  };
}
