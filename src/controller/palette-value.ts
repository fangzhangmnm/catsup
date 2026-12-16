// src/controller/palette-value.ts —— 「色板」这种字段的值怎么写（tool-options.ts 的 kind "palette"）。
// created 2026-12-16 by Claude Opus 5.5（UI 预制件工单第 4 刀）。
// 和曲线、色带一样是一串字：JSON = [ { color: "#rrggbb", label: 叫什么, note: 旁边写的一小段字（占比） } … ]，先后 = 画的先后。可以是空的一串。
// 纯函数，不碰 DOM。
export interface PaletteEntry { readonly color: string; readonly label: string; readonly note: string }

const COLOR_RE = /^#[0-9a-f]{6}$/;
const isEntry = (v: unknown): v is PaletteEntry => {
  if (v === null || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return typeof e.color === "string" && COLOR_RE.test(e.color) && typeof e.label === "string" && typeof e.note === "string";
};
/** 一串字 → 几种颜色；样子不对 = null。 */
export function readPalette(text: unknown): readonly PaletteEntry[] | null {
  if (typeof text !== "string") return null;
  let o: unknown;
  try { o = JSON.parse(text); } catch { return null; }
  return Array.isArray(o) && o.every(isEntry) ? o : null;
}
export const writePalette = (entries: readonly PaletteEntry[]): string => JSON.stringify(entries.map((e) => ({ color: e.color, label: e.label, note: e.note })));
