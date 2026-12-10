// look/choices.ts —— 看法面板上几样东西的档：选中色的几套、像素的几档、屏幕的几档；比两份画风是不是同一份。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀；工单「验收第 2 刀之后改的」第 3–5 条定了这一期面板放什么）
//
// · 选中色（视图设置「选中色」，住配置里本机那一家：配置组 display 的 selection_color）：整组换掉画风写明的那一套（look.marks），画风标了 keep 的（1-bit、Tron）不换；
//   「跟画风」= 不换。蓝 = 线稿那一套、红 = 写实 / 铸铜 / 像素描边那一套（照 src/look/tree.ts 的两路，user 10-29）；橙、绿是老程序的选项（老 main.ts 的 ACCENTS），
//   老程序只记一个选中色，新的引擎要整套，所以面和 Active 的几色是照「选中边色往白里掺」排的：面 50%、Active 的面 30%、悬停的面 70%、Active 的边和点 45%（Opus 选的，待 user 调）。
//   将删（scrub）、检查（warn）让开的颜色照老程序原样：蓝里将删是红、检查是橙；红里将删是橙、检查是紫；橙里检查是紫。
// · 像素：铺满（×1–×8）和固定屏（实验室那张真机分辨率表）两组（2026-12-10 补固定屏，Claude Opus 5.5）。切换时的换算是以后的（设计第三节）。
// · 屏幕：无、CRT 三档（电视、电视 + 辉光 + 暗角 = Tron 那一份、显示器）、液晶五档（2026-12-10 补，照实验室）。暗角要配辉光才画（引擎的 lookGaps），所以没有「只有暗角」这一档。
// 这里只有数据和纯函数，不 import 渲染引擎；选中色在总接线翻成引擎要的数。
import type { Look } from "./check.ts";

type Marks = Look["marks"];
/** 一套选中色：marks = 整组换成这些（null = 跟画风）；scrub、warn = 将删、检查让开到的颜色（不给 = 用画风的警示色）。 */
export interface AccentChoice {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly marks: Omit<Marks, "warn" | "keep" | "faces"> | null;
  readonly scrub?: string;
  readonly warn?: string;
}
/** 选中色的几套（先后 = 下拉里的先后；第一套是默认）。 */
export const ACCENTS: readonly AccentChoice[] = [
  { id: "look", label: "跟画风", hint: "线稿 / 剪纸蓝，写实 / 铸铜 / 像素描边红；1-bit / Tron 用自己的", marks: null },
  { id: "blue", label: "蓝", marks: { faceSelected: "#96bde5", faceActive: "#679fda", faceHover: "#b9d3ee", edgeSelected: "#2b6cb0", edgeActive: "#7eaee0", pointSelected: "#2b6cb0", pointActive: "#7eaee0" }, scrub: "#cc3333", warn: "#d97706" },
  { id: "red", label: "红", hint: "将删换成橙、检查换成紫", marks: { faceSelected: "#eda3a6", faceActive: "#e67a7f", faceHover: "#f3c2c4", edgeSelected: "#d8323a", edgeActive: "#ea8e93", pointSelected: "#d8323a", pointActive: "#ea8e93" }, scrub: "#f08a00", warn: "#8b5cf6" },
  { id: "orange", label: "橙", hint: "检查换成紫", marks: { faceSelected: "#f4bb85", faceActive: "#ef9f54", faceHover: "#f8d6b6", edgeSelected: "#e8760a", edgeActive: "#f2b478", pointSelected: "#e8760a", pointActive: "#f2b478" }, warn: "#8b5cf6" },
  { id: "green", label: "绿", marks: { faceSelected: "#97c5ab", faceActive: "#6dae89", faceHover: "#c0dccd", edgeSelected: "#2e8b57", edgeActive: "#8cbfa3", pointSelected: "#2e8b57", pointActive: "#8cbfa3" } },
];
export const DEFAULT_ACCENT = ACCENTS[0]!.id;
export const accentOf = (id: string): AccentChoice => ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]!;

/** 一档：id 进下拉、不进文件（文件里是轴的值）；group = 下拉里的小标题（同一组挨着放）。 */
interface Choice<T> { readonly id: string; readonly label: string; readonly group: string; readonly hint?: string; readonly value: T }
const fill = (n: number): Choice<Look["pixel"]> => ({ id: String(n), label: n === 1 ? "原生" : `像素 ×${n}`, group: "铺满", value: { mode: "fill", sizePx: n } });
const fixed = (id: string, w: number, h: number, who: string): Choice<Look["pixel"]> => ({ id, label: `${w}×${h}`, group: "固定屏", hint: who, value: { mode: "fixed", width: w, height: h } });
/** 像素的几档。铺满：一个画面像素 = 几个 CSS 像素。固定屏：画面就这么多像素，放大取整数倍、居中、四周黑边（表照实验室 lab/core.js 的 LOWREZ，那张表照 user 的 Unity 工具 LowRezRendering）。 */
export const PIXEL_CHOICES: readonly Choice<Look["pixel"]>[] = [
  fill(1), fill(2), fill(3), fill(4), fill(6), fill(8),
  fixed("brick", 10, 20, "俄罗斯方块机"), fixed("lowrezjam", 64, 64, "LowRezJam"), fixed("casio", 128, 64, "卡西欧 fx-9860G / 9750GII"),
  fixed("gb", 160, 144, "GB"), fixed("gba", 240, 160, "GBA"), fixed("nds", 256, 192, "NDS"), fixed("snes", 256, 224, "SNES"), fixed("nes", 256, 240, "NES"),
  fixed("md", 320, 224, "MD"), fixed("ps1", 320, 240, "PS1 / N64"), fixed("psp", 480, 272, "PSP"), fixed("vga", 640, 480, "VGA / GameCube"),
];
const scr = (id: string, label: string, group: string, hint: string, kind: Look["screen"]["kind"], glow = false): Choice<Look["screen"]> =>
  ({ id, label, group, hint, value: glow ? { glow: { amount: 1.8, radius: 1.2, cap: 1.8 }, vignette: 0.55, kind } : { glow: null, vignette: 0, kind } });
/** 屏幕的几档（实验室 lab/app.js SCREENS，按物理画；残影、机框、CRT 的弧面没搬）。辉光 + 暗角那一档是 CRT Tron 那一份（暗角要配辉光才画，引擎的 lookGaps）。 */
export const SCREEN_CHOICES: readonly Choice<Look["screen"]>[] = [
  scr("none", "无", "无", "不加屏幕特效（最近邻放大）", "none"),
  scr("crt-tv", "CRT 电视", "CRT", "复合视频的色度横糊、扫描线、荫罩、四角暗", "crt-tv"),
  scr("crt-glow", "CRT 电视 + 辉光", "CRT", "CRT 电视，亮的地方发光、四角暗（CRT Tron 那一份）", "crt-tv", true),
  scr("crt-pc", "CRT 显示器", "CRT", "细扫描线、栅格、四角暗得少", "crt-pc"),
  scr("tft", "带背光的 TFT", "液晶", "PSP、NDS：黑不是纯黑，像素之间细黑框", "tft"),
  scr("gb", "GB 反射屏", "液晶", "没有背光、单色橄榄绿，像素在反光板上投影子", "gb"),
  scr("gba", "GBA 反射屏", "液晶", "没有背光、彩色、偏暗，像素之间黑框", "gba"),
  scr("casio", "卡西欧液晶", "液晶", "没有背光、黑白发青，屏嵌得深", "casio"),
  scr("brick", "俄罗斯方块机", "液晶", "每格是「回」字方块，没点亮的格子也淡淡看得见", "brick"),
];
/** 下拉里「文件里的值不是上面哪一档」时的那一档（灰着、选不了）。 */
export const OTHER_CHOICE = "other";

/** 两份 JSON 的值一样（对象不看键的先后）。比画风、比轴的值用：文件里读来的那一份键的先后可以和程序里的不一样，也可以带着程序不认识的格。 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { const bb = b as unknown[]; return a.length === bb.length && a.every((x, i) => sameValue(x, bb[i])); }
  const ka = Object.keys(a), kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
/** 这一份画风的像素、屏幕落在哪一档（都不是 = OTHER_CHOICE）。 */
export const pixelChoiceOf = (look: Look): string => PIXEL_CHOICES.find((c) => sameValue(c.value, look.pixel))?.id ?? OTHER_CHOICE;
export const screenChoiceOf = (look: Look): string => SCREEN_CHOICES.find((c) => sameValue(c.value, look.screen))?.id ?? OTHER_CHOICE;
