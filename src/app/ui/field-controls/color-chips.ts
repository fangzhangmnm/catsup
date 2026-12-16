// 预制块「一排色块」（色板默认的那一块）：一种颜色一格 = 色块、旁边写的字（占比）、名字，一行四个，放不下就换行。只看：点了没有事，从不交值。
// created 2026-12-16 by Claude Opus 5.5（UI 预制件工单第 4 刀；画法照原来 section-pane.ts 里给「按颜色拆开」写的那一段，绘制工单第 64 刀）。
// 占满标签和控件两列，自己不写标签（名字给读屏）。样式 = styles.css 的 .chip-row、.color-chip。
import { readPalette } from "../../../controller/palette-value.ts";
import type { FieldControl } from "./contract.ts";

const span = (cls: string, text: string): HTMLElement => { const e = document.createElement("span"); e.className = cls; e.textContent = text; return e; };

export const colorChips: FieldControl<"palette"> = {
  name: "color_chips", kind: "palette", layout: "block", labeled: true,
  mount() {
    const el = document.createElement("div"), row = document.createElement("div");
    el.className = "strip-field strip-field-tall"; row.className = "chip-row"; row.setAttribute("role", "group"); el.append(row);
    let shown: string | null = null;
    return { el, dispose() {}, update(_d, value, state) {
      row.setAttribute("aria-label", state.label);
      if (value === shown) return;
      const entries = readPalette(value);
      if (!entries) throw new Error(`color_chips: not a palette value: ${String(value)}`);
      shown = value as string;
      row.replaceChildren(...entries.map((e) => {
        const c = span("color-chip", ""), face = document.createElement("i");
        face.className = "color-chip-color"; face.style.background = e.color; c.title = `${e.label} ${e.color} ${e.note}`;
        c.append(face, span("color-chip-value", e.note), span("color-chip-name", e.label));
        return c;
      }));
    } };
  },
};
