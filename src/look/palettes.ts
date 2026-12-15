// look/palettes.ts —— 屏幕的配色预设：反射屏的几种颜色（单色液晶 = 玻璃 / 没亮的点 / 亮的点，彩色反射屏 = 偏色 / 黑抬多亮）。
// created 2026-12-14 by Claude Opus 5.5。user 12-14：「这些液晶屏应该是可以调色彩，可以看一下yard里面的一大堆配色，用户可以覆盖用其他的颜色」
//   「我们有自己的颜色和颜色预设两种。走预设覆盖跟着系统更新，或者自己填就是自定义的规矩」。
// 规矩：画风里写 panel_palette = 一个预设的 id → 交给引擎之前照这张表填颜色（这张表改了，用这个预设的文件跟着变）；自己填的颜色写进 panel 那一块（= 自定义），不写预设的名字。
// 引擎不认识这张表（它只收 panel 里明写的颜色）。每一行的出处：
//   · casio / gb / brick = 模拟屏幕表（src/look/devices.ts）里那台机器自己的两色。
//   · zimo = 字模仓字模台的液晶屏（小黑屋 src/ui/lcd.ts 的 LCD_COLORS：底 #B9C98A、没亮的点 #ADBE7E、字 #1D2A12；读书 styles.css 的液晶主题同一组）。
//   · yard-* = YARD（GameDev 仓 20261031 Yet Another RTS Dungeon 的 src/screen.ts PALETTES；作者 11-01「中古像素风」、Opus 挑的颜色）：bg → 玻璃、px → 亮的点。
//     YARD 的「液晶」和卡西欧同一组颜色（[134,151,145] / [21,33,36]），没有另列。
//   · gba / gba-sp = 彩色反射屏：gba = 改之前写死在着色器里的偏色（台灯下、眼睛适应以后）；gba-sp = 前光版，Opus 估的、没对过真机。
import type { LookColor } from "./render-engine.ts";

export type PanelPalette =
  | { readonly id: string; readonly name: string; readonly kind: "reflective_mono" | "emissive_mono"; readonly off: LookColor; readonly dot: LookColor | null; readonly on: LookColor }
  | { readonly id: string; readonly name: string; readonly kind: "reflective_color"; readonly tint: LookColor; readonly black: number };

const rgb = (r: number, g: number, b: number): LookColor => `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
const yard = (id: string, name: string, bg: readonly [number, number, number], px: readonly [number, number, number]): PanelPalette =>
  ({ id: `yard-${id}`, name, kind: "reflective_mono", off: rgb(...bg), dot: null, on: rgb(...px) });

export const PANEL_PALETTES: readonly PanelPalette[] = [
  { id: "casio", name: "卡西欧", kind: "reflective_mono", off: "#869791", dot: null, on: "#152124" },
  { id: "zimo", name: "字模台（黄绿）", kind: "reflective_mono", off: "#b9c98a", dot: "#adbe7e", on: "#1d2a12" },
  { id: "gb", name: "GB 橄榄绿", kind: "reflective_mono", off: "#808a5e", dot: null, on: "#212b1f" },
  { id: "lcd-blue", name: "蓝屏白字", kind: "reflective_mono", off: "#2346c8", dot: "#2f55d6", on: "#e8f0ff" },   // 1602、12864 常见的蓝色背光版，颜色是 Opus 估的
  { id: "brick", name: "方块机", kind: "reflective_mono", off: "#99a38a", dot: null, on: "#1f241f" },
  yard("bw", "纯黑白", [255, 255, 255], [0, 0, 0]),
  yard("gameboy", "Game Boy 绿（YARD）", [176, 186, 140], [44, 58, 40]),
  yard("parchment", "羊皮纸", [233, 220, 184], [58, 42, 30]),
  yard("slate", "灰石板", [177, 175, 168], [50, 47, 40]),
  yard("eink", "墨水纸", [216, 216, 208], [42, 42, 42]),
  yard("amber", "琥珀屏", [38, 30, 22], [214, 168, 100]),
  yard("phosphor", "绿磷屏", [22, 32, 26], [150, 200, 160]),
  yard("night", "夜蓝", [34, 38, 54], [190, 196, 214]),
  yard("blood", "血月", [34, 24, 24], [196, 110, 98]),
  { id: "oled-white", name: "OLED 白", kind: "emissive_mono", off: "#000000", dot: "#070707", on: "#f0f0f0" },   // 下面几行 = 自己发光的屏，颜色是 Opus 估的
  { id: "oled-blue", name: "OLED 蓝", kind: "emissive_mono", off: "#000000", dot: "#05080c", on: "#48b6ff" },
  { id: "vfd-cyan", name: "VFD 青绿", kind: "emissive_mono", off: "#060b0a", dot: "#0d1a17", on: "#6ef2d2" },
  { id: "gba", name: "GBA 原版（台灯下）", kind: "reflective_color", tint: "#ccc9bd", black: 0.05 },
  { id: "gba-sp", name: "GBA SP 前光", kind: "reflective_color", tint: "#e8e6de", black: 0.09 },
];
export const panelPalette = (id: string): PanelPalette | null => PANEL_PALETTES.find((p) => p.id === id) ?? null;
