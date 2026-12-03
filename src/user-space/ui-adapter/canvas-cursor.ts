// src/user-space/ui-adapter/canvas-cursor.ts —— 画布上的光标：直接指令式的工具拿在手上时，光标换成这把工具的图标。
// created 2026-12-03 by Claude Fable 5.2（UX 表第 45 件剩下的那一条；user 11-30：「【直接指令式模式工具】……特点是鼠标需要变成对应的图标」、12-03：「按住拖的工具的光标换成工具图标 做」）。
// 换不换、换成哪个图标 = display.pointerIcon（交互内核定：手上的 / 进着的那把工具是不是直接指令式）。这里只管画：
//   左上角一个小十字 = 真正点下去的那一点（热点），右下方挂这把工具的图标；深色线外面一圈白边，深浅背景上都看得见。
//   图标从页面的 sprite 里取（<symbol id>），拼成一张 SVG 当光标；sprite 里没有这个图标 = 用十字光标。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

/** 光标那张图多大、热点在哪、图标画多大（CSS 像素）。 */
const SIZE = 30, HOT = 6, ICON = 18, ICON_AT = 9.5;   // 图标贴着十字的右下角（13 试过，user 12-03「图标距离小加号感觉有点远」）
function cursorOf(icon: string): string | null {
  const sym = document.getElementById(icon);
  if (!(sym instanceof SVGSymbolElement)) return null;
  const vb = (sym.getAttribute("viewBox") ?? "0 0 24 24").split(/\s+/).map(Number), k = ICON / (vb[2] || 24);
  const layer = (stroke: string, w: number): string =>
    `<g fill="none" stroke="${stroke}" color="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M${HOT} ${HOT - 4.5}V${HOT + 4.5}M${HOT - 4.5} ${HOT}H${HOT + 4.5}" stroke-width="${w * 0.8}"/>`
    + `<g transform="translate(${ICON_AT} ${ICON_AT}) scale(${k})">${sym.innerHTML}</g></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${layer("#fff", 4)}${layer("#222", 1.7)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${HOT} ${HOT}, crosshair`;
}

export function canvasCursorPart(d: { readonly ui: InteractionUiInterface; readonly canvas: HTMLElement }): AdapterPart {
  const tc = d.ui.cursor(), made = new Map<string, string | null>();
  let shown: string | null | undefined;
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("pointerIcon")) return;
      const icon = d.ui.display.pointerIcon;
      if (icon === shown) return;
      shown = icon;
      if (icon !== null && !made.has(icon)) made.set(icon, cursorOf(icon));
      d.canvas.style.cursor = icon === null ? "" : made.get(icon) ?? "crosshair";
    },
    close() { tc.close(); d.canvas.style.cursor = ""; },
  };
}
