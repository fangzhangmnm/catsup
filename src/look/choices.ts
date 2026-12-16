// look/choices.ts —— 看法面板上几样东西的档：选中色的几套、像素的几档、屏幕的几档；比两份画风是不是同一份。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀；工单「验收第 2 刀之后改的」第 3–5 条定了这一期面板放什么）
//
// · 选中色（视图设置「选中色」，住配置里本机那一家：配置组 display 的 selection_color）：整组换掉画风写明的那一套（look.marks），画风标了 keep 的（1-bit、Tron）不换；
//   「跟画风」= 不换。蓝 = 线稿那一套、红 = 写实 / 铸铜 / 像素描边那一套（照 src/look/tree.ts 的两路，user 10-29）；橙、绿是老程序的选项（老 main.ts 的 ACCENTS），
//   老程序只记一个选中色，新的引擎要整套，所以面和 Active 的几色是照「选中边色往白里掺」排的：面 50%、Active 的面 30%、悬停的面 70%、Active 的边和点 45%（Opus 选的，待 user 调）。
//   将删（scrub）、检查（warn）让开的颜色照老程序原样：蓝里将删是红、检查是橙；红里将删是橙、检查是紫；橙里检查是紫。
// edited 2026-12-10 by Claude Fable 5.2：像素、屏幕两张单子换成「设备填的七块各有哪几档」（BLOCK_FIELDS）：每块在面板上一格，第一档是「跟设备」。
// 这里只有数据和纯函数，不 import 渲染引擎的实现（只拿轴的类型）；选中色在总接线翻成引擎要的数。
import type { Look } from "./render-engine.ts";
import { DEVICES } from "./devices.ts";
import type { DeviceBlock } from "./stored.ts";

type Marks = Look["marks"];
/** 一套选中色：marks = 整组换成这些（null = 跟画风）；scrub、warn = 将删、检查让开到的颜色（不给 = 用画风的警示色）。 */
export interface AccentChoice {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly marks: Omit<Marks, "warn" | "keep"> | null;
  readonly scrub?: string;
  readonly warn?: string;
}
/** 选中色的几套（先后 = 下拉里的先后；第一套是默认）。 */
export const ACCENTS: readonly AccentChoice[] = [
  { id: "look", label: "跟画风", hint: "线稿 / 剪纸蓝，写实 / 铸铜 / 像素描边红；1-bit / Tron 用自己的", marks: null },
  { id: "blue", label: "蓝", marks: { face_selected: "#96bde5", face_active: "#679fda", face_hover: "#b9d3ee", edge_selected: "#2b6cb0", edge_active: "#7eaee0", point_selected: "#2b6cb0", point_active: "#7eaee0" }, scrub: "#cc3333", warn: "#d97706" },
  { id: "red", label: "红", hint: "将删换成橙、检查换成紫", marks: { face_selected: "#eda3a6", face_active: "#e67a7f", face_hover: "#f3c2c4", edge_selected: "#d8323a", edge_active: "#ea8e93", point_selected: "#d8323a", point_active: "#ea8e93" }, scrub: "#f08a00", warn: "#8b5cf6" },
  { id: "orange", label: "橙", hint: "检查换成紫", marks: { face_selected: "#f4bb85", face_active: "#ef9f54", face_hover: "#f8d6b6", edge_selected: "#e8760a", edge_active: "#f2b478", point_selected: "#e8760a", point_active: "#f2b478" }, warn: "#8b5cf6" },
  { id: "green", label: "绿", marks: { face_selected: "#97c5ab", face_active: "#6dae89", face_hover: "#c0dccd", edge_selected: "#2e8b57", edge_active: "#8cbfa3", point_selected: "#2e8b57", point_active: "#8cbfa3" } },
];
export const DEFAULT_ACCENT = ACCENTS[0]!.id;
export const accentOf = (id: string): AccentChoice => ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]!;

/** 一档：id 进下拉、不进文件（文件里是那一块的值）；group = 下拉里的小标题（同一组挨着放）。 */
export interface BlockChoice { readonly id: string; readonly label: string; readonly group?: string; readonly hint?: string; readonly value: unknown }
/** 设备填的一块在面板上的一格：名字、几档。下拉里第一档永远是「跟设备」（界面加，不在这张表里）。 */
export interface BlockField { readonly block: DeviceBlock; readonly label: string; readonly choices: readonly BlockChoice[] }

const fillN = (n: number): BlockChoice => ({ id: `fill-${n}`, label: n === 1 ? "原生" : `像素 ×${n}`, group: "铺满", value: { mode: "fill", pixel_size: n } });
const fixedWH = (id: string, w: number, h: number, who: string): BlockChoice => ({ id, label: `${w}×${h}`, group: "固定屏", hint: who, value: { mode: "fixed", width: w, height: h } });
const withShell = DEVICES.filter((d) => d.fill.shell);
const mono = DEVICES.filter((d) => d.fill.panel.kind === "reflective_mono");
const glowing = DEVICES.find((d) => d.fill.bloom);

/** 设备填的七块各有哪几档（值都是文件里那一块的样子）。两色、壳、辉光的数不在这里另抄一份：取设备表里现成的。
 *  像素：「铺满（设备的像素大小）」「固定屏」不写 sizePx = 一个画面像素看上去多大照设备的（src/look/stored.ts 的 StoredPixel）。 */
export const BLOCK_FIELDS: readonly BlockField[] = [
  { block: "pixel", label: "分辨率", choices: [
    { id: "fill-device", label: "铺满 · 照屏幕的像素大小", group: "铺满", hint: "铺满画布，一个画面像素 = 模拟屏幕表里这台机器的像素大小", value: { mode: "fill" } },
    fillN(1), fillN(2), fillN(3), fillN(4), fillN(6), fillN(8),
    fixedWH("brick", 10, 20, "俄罗斯方块机"), fixedWH("lowrezjam", 64, 64, "LowRezJam"), fixedWH("casio", 128, 64, "卡西欧 fx-9860G / 9750GII"),
    fixedWH("gb", 160, 144, "GB"), fixedWH("gba", 240, 160, "GBA"), fixedWH("nds", 256, 192, "NDS"), fixedWH("snes", 256, 224, "SNES"), fixedWH("nes", 256, 240, "NES"),
    fixedWH("md", 320, 224, "MD"), fixedWH("ps1", 320, 240, "PS1 / N64"), fixedWH("psp", 480, 272, "PSP"), fixedWH("vga", 640, 480, "VGA / GameCube"),
  ] },
  { block: "tones", label: "几档", choices: [
    { id: "any", label: "不限", value: { levels: null, bits_per_channel: null } },
    { id: "2", label: "两档（黑白）", group: "灰阶", value: { levels: 2, bits_per_channel: null } },
    { id: "4", label: "四档", group: "灰阶", value: { levels: 4, bits_per_channel: null } },
    { id: "b5", label: "15 位色", group: "色深", hint: "每通道 5 位", value: { levels: null, bits_per_channel: 5 } },
    { id: "b6", label: "18 位色", group: "色深", hint: "每通道 6 位", value: { levels: null, bits_per_channel: 6 } },
  ] },
  { block: "palette", label: "色板", choices: [   // 2026-12-15 从画风搬到屏幕（屏幕和画风工单第 74 件）：屏幕能显示哪几色
    { id: "any", label: "不限", value: null },
    ...DEVICES.filter((d) => d.fill.palette).map((d) => ({ id: `pal-${d.id}`, label: `${d.fill.palette!.colors.length} 色（${d.name}）`, value: d.fill.palette })),
  ] },
  { block: "panel", label: "面板", choices: [
    { id: "none", label: "无", hint: "最近邻放大，不加面板的效果", value: { kind: "none" } },
    { id: "crt_tv", label: "CRT 电视", group: "CRT", hint: "复合视频的色度横糊、扫描线、荫罩、四角暗", value: { kind: "crt_tv" } },
    { id: "crt_pc", label: "CRT 显示器", group: "CRT", hint: "电脑的显示器：看不见扫描线和栅格，只有柔边和亮处一圈晕", value: { kind: "crt_pc", line_doubling: false } },
    { id: "crt_pc_double", label: "CRT 显示器（每行画两遍）", group: "CRT", hint: "VGA 的 320×200 模式：一个像素上下两条扫描线、中间一道细暗缝", value: { kind: "crt_pc", line_doubling: true } },
    { id: "crt_rgb", label: "街机 CRT", group: "CRT", hint: "接红绿蓝信号：不串色，扫描线重、荫罩、四角暗", value: { kind: "crt_rgb" } },
    { id: "backlit", label: "带背光的液晶", group: "液晶", hint: "黑不是纯黑、颜色留九成多", value: { kind: "backlit", saturation: 0.92, black: 0.025, tint: "#ffffff" } },
    { id: "backlit_faded", label: "带背光的液晶（褪色）", group: "液晶", hint: "颜色只留三分之二，黑是真黑（PSP-1000 实测）", value: { kind: "backlit", saturation: 1 / 1.5, black: 0, tint: "#ffffff" } },
    { id: "reflective_color", label: "彩色反射屏", group: "液晶", hint: "没有背光：偏暗、偏灰、对比低", value: { kind: "reflective_color", tint: "#ccc9bd", black: 0.05 } },
    ...DEVICES.filter((d) => d.fill.panel.kind === "emissive_mono").map((d) => ({ id: `emissive-${d.id}`, label: `自己发光的单色屏（${d.name}）`, group: "发光", hint: "OLED、VFD：黑底、点自己发光", value: d.fill.panel })),
    ...mono.map((d) => ({ id: `mono-${d.id}`, label: `单色反射屏（${d.name}）`, group: "液晶", hint: "没有背光：画面的亮度 = 透光率，颜色是反光板和通电的液晶", value: d.fill.panel })),
  ] },
  { block: "cell", label: "像素形状", choices: [
    { id: "none", label: "方格，没有缝", value: { shape: "square", gap: 0 } },
    { id: "g6", label: "方格，缝 6%", value: { shape: "square", gap: 0.06 } },
    { id: "g10", label: "方格，缝 10%", value: { shape: "square", gap: 0.1 } },
    { id: "g12", label: "方格，缝 12%", value: { shape: "square", gap: 0.12 } },
    { id: "ring", label: "回字格", hint: "外框 + 空一圈 + 实心（俄罗斯方块机）；配大的像素", value: { shape: "ring", gap: 0 } },
      { id: "char5x8", label: "按字分格（5×8）", hint: "1602：每个字 5×8 个点，字和字之间、行和行之间是不显示的空玻璃", value: { shape: "char", gap: 0.1, char_w: 5, char_h: 8 } },
  ] },
  { block: "vignette", label: "四角暗", choices: [   // 屏自己的压暗（背光照不匀、显像管的玻璃）；壳的压暗归塑料壳的 depth
    { id: "0", label: "不暗", value: 0 },
    { id: "light", label: "一点", hint: "背光液晶（NDS）", value: 0.2 },
    { id: "crt", label: "显像管", hint: "CRT 电视", value: 0.6 },
    { id: "heavy", label: "很暗", hint: "四角暗一半（街机 CRT）", value: 1 },
  ] },
  { block: "bloom", label: "辉光", choices: [
    { id: "none", label: "无", value: null },
    ...(glowing ? [{ id: "glow", label: "辉光", hint: `亮的线发光（${glowing.name}那一份）`, value: glowing.fill.bloom }] : []),
  ] },
  { block: "ghost_seconds", label: "残影", choices: [
    { id: "0", label: "无", value: 0 },
    { id: "crt", label: "CRT 的余辉", hint: "亮的地方慢慢暗下去，约 0.012 秒", value: 0.012 },
    { id: "fast", label: "快的液晶", hint: "约 0.02 秒（背光液晶）", value: 0.02 },
    { id: "slow", label: "慢的液晶", hint: "约 0.06 秒（GB）", value: 0.06 },
    { id: "slowest", label: "很慢的液晶", hint: "约 0.15 秒（卡西欧）", value: 0.15 },
  ] },
  { block: "shell", label: "塑料壳", choices: [
    { id: "none", label: "无", hint: "固定屏外面涂黑", value: null },
    ...withShell.map((d) => ({ id: d.id, label: `${d.name}的壳`, value: d.fill.shell })),
  ] },
];
/** 抖动的两档（颜色轴里画风自己的那一半，不归设备）。 */
export const DITHER_CHOICES: readonly { readonly id: string; readonly label: string; readonly hint: string }[] = [
  { id: "none", label: "不抖动", hint: "档与档之间按最近的一档硬切" },
  { id: "ordered_4x4", label: "4×4 有序抖动", hint: "档与档之间用网点过渡（要有色板、档数或者色深）" },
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
/** 这一块的值落在哪一档（都不是 = OTHER_CHOICE）。像素那一块：设备给的值带着 sizePx，固定屏只比宽高。 */
export function blockChoiceOf(f: BlockField, value: unknown): string {
  if (f.block === "pixel") {
    const v = value as { mode?: string; width?: number; height?: number; pixel_size?: number };
    if (v.mode === "fixed") return f.choices.find((c) => { const x = c.value as { mode: string; width?: number; height?: number }; return x.mode === "fixed" && x.width === v.width && x.height === v.height; })?.id ?? OTHER_CHOICE;
  }
  return f.choices.find((c) => sameValue(c.value, value))?.id ?? OTHER_CHOICE;
}
/** 设备给这一块填的是什么，说成几个字（「跟设备」那一档后面的括号里）。 */
export function describeBlock(f: BlockField, value: unknown): string {
  const r = value as { mode?: string; aspect?: number };
  if (f.block === "pixel" && r.mode === "ratio" && typeof r.aspect === "number") return `只定比例 ${r.aspect >= 1 ? r.aspect.toFixed(2) + " : 1" : "1 : " + (1 / r.aspect).toFixed(2)}`;   // 手机这一类（屏幕和画风工单第 27 件）
  const id = blockChoiceOf(f, value);
  return f.choices.find((c) => c.id === id)?.label ?? (f.block === "pixel" ? describePixel(value) : "屏幕自己的值");
}
/** 一份分辨率说成几个字：固定屏 = 宽×高（像素不是方的再写高宽比），铺满 = 像素 ×n，只定比例 = 比例。 */
export function describePixel(value: unknown): string {
  const p = value as { mode?: string; width?: number; height?: number; pixel_size?: number; pixel_aspect?: number; aspect?: number };
  if (p.mode === "fixed") return `${p.width}×${p.height}${p.pixel_aspect !== undefined && p.pixel_aspect !== 1 ? ` · 像素高宽比 ${+p.pixel_aspect.toFixed(3)}` : ""}`;
  if (p.mode === "ratio" && typeof p.aspect === "number") return `只定比例 ${p.aspect >= 1 ? p.aspect.toFixed(2) + " : 1" : "1 : " + (1 / p.aspect).toFixed(2)}`;
  return p.pixel_size === undefined || p.pixel_size === 1 ? "原生" : `像素 ×${p.pixel_size}`;
}

/** 视场角的几档预设（竖直，度；画风的「摄像机」那一节，2026-12-16）。毫米 = 全画幅相机（感光面高 24 mm）的等效焦距：12 ÷ tan(视场角 ÷ 2)。 */
export const FOV_PRESETS: readonly { readonly id: string; readonly deg: number; readonly name: string; readonly note: string }[] = [
  { id: "tele", deg: 15, name: "长焦", note: "约 90 mm：几乎没有近大远小，像斜俯视的老游戏、像素画" },
  { id: "portrait", deg: 25, name: "中焦", note: "约 54 mm：透视很弱，适合看单个物件、角色" },
  { id: "normal", deg: 35, name: "标准", note: "约 38 mm：平常的产品图" },
  { id: "default", deg: 45, name: "三维默认", note: "约 29 mm：新文档的镜头，《超级马里奥 64》也是它" },
  { id: "wide", deg: 60, name: "广角", note: "约 21 mm：第三人称游戏常见，空间感强" },
  { id: "ultra_wide", deg: 74, name: "超广角", note: "约 16 mm：DOOM、CS 这类第一人称（4:3 的屏上横向 90°）" },
];
