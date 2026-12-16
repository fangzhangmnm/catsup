// 预制块「色块」（颜色默认的那一块）：标签 + 一块照现在的值涂的色块；点色块 = 请宿主用取色面板改这一格（这一块自己不改值）。绘制工单第 24 刀（2026-12-12）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。
import type { FieldControl } from "./contract.ts";
import { labeledField } from "./number-face.ts";

export interface SwatchFace { readonly el: HTMLElement; /** color = null：没有颜色可改，色块点不动。 */ set(label: string, color: string | null): void }
/** 标签 + 色块（色带下面那一行「色标颜色」也是它）。 */
export function swatchFace(pick: () => void): SwatchFace {
  const { wrap, label } = labeledField("span", "strip-field-color");
  const b = document.createElement("button"); b.type = "button"; b.className = "strip-color-swatch";
  b.addEventListener("click", () => pick());
  wrap.appendChild(b);
  return { el: wrap, set(name, color) {
    const shown = color ?? "transparent";
    label.textContent = name; b.style.background = shown; b.dataset.color = shown; b.disabled = color === null;
    b.title = `${name}：${shown}${color === null ? "" : "（点一下在取色面板里改）"}`; b.setAttribute("aria-label", `${name}：${shown}`);
  } };
}
export const swatch: FieldControl<"color"> = {
  name: "swatch", kind: "color", layout: "row", labeled: true,
  mount(host) {
    const face = swatchFace(() => host.editPart([]));
    return { el: face.el, dispose() {}, update(_d, value, state) { face.set(state.label, String(value)); } };
  },
};
