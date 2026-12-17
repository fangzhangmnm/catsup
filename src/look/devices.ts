// look/devices.ts —— 设备表：每台设备填画风里的哪几块、填什么（程序里带的数据；文件里只存设备的名字）。
// created 2026-12-10 by Claude Fable 5.2（讨论日记 ai-docs/talks/20261210-screens-and-presets.md；设备的单子 user 12-10 第三、四轮定的：
//   「俄罗斯方块、卡西欧、GB、GBA、NDS、PSP、老电视游戏机、VGA 可以」「包括 Tron 也算是一个设备」「无也算啦」）。
// 设备是一种预设，引擎不认识它：存的画风里跟设备的块，交给引擎之前照这张表填满（src/look/stored.ts 的 resolveLook）。改了这张表 = 跟设备的老文件跟着变（user 第三轮）。
// 每一列的出处：
//   · 真机分辨率 = 实验室 lab/core.js 的 LOWREZ（那张表照 user 的 Unity 工具 LowRezRendering）。
//   · sizePx（一个画面像素看上去多大，CSS 像素）= 2687 × 点距 ÷ 观看距离、取整（第七轮；点距照公开规格，距离是 AI 假设的：掌机、计算器 30 cm，桌上显示器 60 cm，电视 2 m；
//     user 第十二轮「算出来的像素大小，我觉得是蛮合理的」）。老电视算出来 1.1、写 3（1 的时候扫描线画不出来，第二轮）。
//   · 面板、反射屏的两色、缝宽 = 实验室 lab/app.js 的 SCREEN_FS（卡西欧的两色照 user 那台 fx-9750GII 的照片：不通电 ≈ (134, 151, 145)、像素 ≈ (21, 33, 36)）。
//   · 能显示几档：卡西欧、方块机 2（user 12-10「卡西欧液晶不应该支持灰度」），GB 4；色深照实验室「复古平台」各预设的 bits。
//   · 残影 = 实验室 GHOST_TAU。壳的两色 = 实验室 BEZELS（屏四周的面板色、机身色）；depth（屏嵌多深）照实验室反射屏那道窗框影子的宽窄折的（卡西欧最深）。
//   · PSP 的面板（2026-12-14，Claude Opus 5.5；user 12-14 看了截图选的「固定屏带壳 + 褪色」）：饱和度 1/1.5 = 私仓 PSP prepare 的
//     PSP-1000 实测（灰阶近 sRGB、黑 0、白不削、淡色要提 1.5 倍）倒过来；没有缝、不抬黑、四角不暗。NDS 照旧（user「nds现状我很喜欢」）。
//   · DOS、VGA、街机 CRT（2026-12-14，Claude Opus 5.5；user 12-14「dos先按照标准doom画」「VGA 这一档『几乎不模拟』 好，这个主要是用来开发vs红警」「一台通用的『街机 CRT』屏幕模板。好」（tentative））：
//     DOS = mode 13h 320×200（显卡扫描加倍成 400 行；DOOM 在 4:3 显示器上像素高 ÷ 宽 = 1.2）；色深 6 位 = VGA 调色板的 DAC，256 色调色板本身没做（不按色板挑色）。
//     VGA = 800×600、不画两遍：看不见扫描线。街机 CRT 的 id 还叫 tron（文件里存的是 id，改 id 要走改名表；名字改了）。
//   · 12864（2026-12-14，Claude Opus 5.5；user 12-14「我还想要一块12864甚至是1602，看一下小说仓，字模仓和写作仓，找一下它们的并集」「casio 12864就是两个不同的表」）：
//     颜色 = 字模台（小黑屋 lcd.ts 的 LCD_COLORS）；缝 = 点距的 10%（读书 config.ts 的 PIXEL_SEAM_RATIO，真 1602 约 9%）；壳 = 读书液晶主题外框的塑料色 #DAD7CE、框边 #4F524C。
//     反应时间、屏嵌多深是 AI 估的（和卡西欧一个量级）。
//   · 1602（2026-12-14，user「有希望争取一下1602吗」）：95×17 = 16×(5+1)−1 列、2×(8+1)−1 行，格外的那一列、一行没有点（像素形状 char）；
//     点距照常见的 1602 模块（字格约 2.95×5.55 mm、5×8 点）≈ 0.6 × 0.7 mm，所以像素高 ÷ 宽 = 7/6。颜色同 12864。自定义字形一次只能 8 个这件事没做。
//   · Nokia 5110、OLED 小屏、VFD、文曲星彩屏（2026-12-14，user「nokia, oled，以及文曲星的TFT都要」「可以都tentative试一下，之后整理」）：分辨率照常见的型号，
//     颜色、反应时间、壳、VFD 的像素高宽比（点是竖长的）都是 Opus 估的，没对过真机；VFD 2026-12-16 起四档、没有辉光（user 看九格图选的）：引擎有辉光时不收档数、不画像素描边，两样都要得改引擎。
//   · VGA 显示器的壳（米色机身）实验室没有，是 AI 选的，待 user 调。
//   · 带背光的液晶的偏色 tint（2026-12-14，Claude Opus 5.5；user「背光的偏色当然算屏幕的效果，不是渲染的背景」「其他的面板你也考据之后定一下」；屏幕和画风工单第 46 件）：
//     GBA（SP 背光版）#f0f4ff 略冷：爱好者站说 AGS-101 的背光「a bit blue」，照片也偏蓝，没有实测；
//     NDS #fffaf2 略暖：libretro 论坛「Real GBA and DS-Phat colors」有人用色度计量 DS 初代，白比 6500K 略暖（下屏更暖，这里画上屏）；
//     PSP #ffffff：私仓 PSP prepare 的 PSP-1000 实测灰阶近 sRGB；文曲星彩屏 #ffffff：没有资料，user 说过它「不应该偏黄」。
// 推荐的视场角（竖直；2026-12-16，Claude Opus 5.5；屏幕和画风工单第 99 件。没有对着真机截图量过，user 看了再改）：
//   · 有出处的：老电视 45° = 《超级马里奥 64》的默认镜头；DOS 74° = DOOM 横向 90° 在 4:3 的屏上折成的竖直角。
//   · 照那台机器上常见的游戏类型估的：VGA 20° = 红警那一类俯视的即时战略（斜俯视、几乎没有透视）；NDS 30° = 掌机上常见的远镜头俯视；街机 60° = 赛车、射击的宽镜头。
//   · 格子少的屏往窄里推（user 12-15「low rez的时候fov小一点会有帮助」）：一格很大时，近大远小会让边歪歪扭扭。10×20 到 84×48 = 20–25°，128×64 到 240×160 = 30°，320×240 的文曲星、480×272 的 PSP = 35°（PSP 不照实验室调天空时的 45°：那是实验室的缺省值，不是依据；user 2026-12-16「PSP不应该将错就错」）。
//   · 只定比例的屏照 ratioFovY 算。
import { atan, tan } from "../utilities/exact-math/index.ts";
import type { LookCell, LookCutout, LookGlow, LookPalette, LookPanel, LookPixel, LookShell } from "./render-engine.ts";

/** 壳在设备表和文件里的样子：圆角、屏上盖着的几块可以不写 = 方的、什么都不盖（look 子模块 2.9.0 加的这两格；2.8.0 以前存的壳都是方的、没有盖着的，所以不写读成那个样子，resolveLook 明写进引擎收的值）。 */
export type DeviceShell = Omit<LookShell, "corner" | "cutouts"> & { readonly corner?: number; readonly cutouts?: readonly LookCutout[] };

/** 一台设备填的七块（和 src/look/stored.ts 的 DEVICE_BLOCKS 一一对上；每块都明写）。 */
const deg = (d: number): number => (d * Math.PI) / 180;
/** 缺省的视场角 45°：「不模拟」、这个程序不认识的屏；新文档的相机也是它。 */
export const DEFAULT_FOV_Y = deg(45);
/** 只定比例的屏推荐的竖直视场角：短边看到 45°；竖着的屏竖直最多 60°，横着的屏横向最多 75°（再宽，两边的东西拉得太长）。取整到度。 */
export const ratioFovY = (aspect: number): number => {
  const t = tan(deg(22.5)), short = aspect >= 1 ? t : t / aspect;
  return deg(Math.round((2 * atan(Math.min(short, tan(deg(30)), tan(deg(37.5)) / aspect)) * 180) / Math.PI));
};
export interface DeviceFill {
  /** 这块屏是从这个宽高比的屏上裁下来的一条（user 2026-12-16：「屏幕有一个裁下来的这个属性」）：特别矮的字符屏照正常的屏算取景和手感，只露中间一段。
   *  跟着屏走，改了几字几行也在；改到比它还方 = 没有东西可裁。不写 = 不是裁下来的（带鱼屏也不是）。 */
  readonly cropped_from?: number;
  /** 一个渲染像素横竖各分成几个鼠标位置的子像素（正整数；不写 = 1）：格子很大的屏上，光标指得比画面的一格细，小东西才点得中（user 2026-12-16：「大屏的时候，鼠标位置的像素可以比渲染的像素要密。但是必须是整数倍的关系」）。
   *  数是 tentative 的，原则 = 一个鼠标位置的子像素大约 2 到 4 个手感像素。只管指着谁；画、取颜色照旧是看见的那一格。 */
  readonly pointer_subpixels?: number;
  /** 推荐的竖直视场角（弧度；裁下来的一条 = 没裁之前那块屏的）：画风的「摄像机」那一格不写 = 照它；人换屏、换画风时相机换成它。每块屏都明写，依据见文件头「推荐的视场角」。
   *  user 2026-12-16：「推荐fov属于画风，相机跟着动。不是写相机，而是用户自定画风的规矩，也可以一起存模版」「你把设备推荐给填了」。 */
  readonly fov_y_recommendation: number;
  readonly tones: { readonly levels: number | null; readonly bits_per_channel: number | null };
  /** 量化的色板（屏幕能显示哪几色）：不写 = 不限（2026-12-15 从画风搬来，屏幕和画风工单第 74 件；现在只有「1-bit 纸」「PICO-8」写了）。带影子表（第 85 件）：每个颜色的影子是第几个颜色；几档灰（tones.levels）不用写，引擎往暗走一档。 */
  readonly palette?: LookPalette | null;
  readonly pixel: LookPixel;
  readonly panel: LookPanel;
  readonly cell: LookCell;
  /** 屏自己的四角暗（0 = 不暗，1 = 四角暗一半；壳的压暗是 shell 的 depth）。 */
  readonly vignette: number;
  readonly bloom: LookGlow | null;
  readonly ghost_seconds: number;
  readonly shell: DeviceShell | null;
}
export interface Device { readonly id: string; readonly name: string; readonly note: string; readonly fill: DeviceFill;
  /** 模拟屏幕下拉里归哪一类（DEVICE_CATEGORIES 的 id；不写 = 放在最上面，不分类：「无」）。屏幕和画风分开之后屏也要分类（user 12-14）。 */
  readonly category?: string }
/** 模拟屏幕的分类（下拉里的先后；分类不进文件，文件里只存设备的 id）。2026-12-14 照 user 改成四类（「就叫复古啊不是有专业词的」「反正就是单片机那一系的」「移动设备之类的。然后电脑怎么办」）：
 *  复古 = 老游戏机和老电脑（DOS、VGA 并进来）；幻想主机 = fantasy console，没有真机的游戏机（2026-12-16 user 要的一栏）；嵌入式 = 单片机那一系的显示模块，卡西欧、文曲星这类不算正式游戏机的也在这里；移动设备 = 只定比例的手机、平板、手表、掌机；桌面 = 只定比例的显示器。 */
export const DEVICE_CATEGORIES: readonly { readonly id: string; readonly name: string; readonly short: string }[] = [
  { id: "retro", name: "复古", short: "复古" }, { id: "fantasy", name: "幻想主机", short: "幻想" }, { id: "embedded", name: "嵌入式", short: "嵌入式" },
  { id: "mobile", name: "移动设备", short: "移动" }, { id: "desktop", name: "桌面", short: "桌面" },
];   // short = 下拉第一级的页签上写的

const NO_GAP: LookCell = { shape: "square", gap: 0 };
const fixed = (width: number, height: number, pixel_size: number, pixel_aspect = 1): LookPixel => ({ mode: "fixed", width, height, pixel_size, pixel_aspect, fit: false });
/** 只定比例的屏（手机、平板、手表、宽屏；屏幕和画风工单第 27 件，2026-12-14 Claude Opus 5.5）：原生像素、不降分辨率，没有面板；壳 = 一圈黑框 + 机身，圆角、盖着的几块照真机的比例。
 *  名字写比例、不写型号（user 12-14「尽量不要写型号，因为变得快，可以拿最知名的型号举例，写比例」），举例写在 note。竖横各一行，不做开关（user 12-14 问过开关会不会增加复杂度）。
 *  圆角、刘海、挖孔、底部横条的数是 Opus 照常见机型的 pt 尺寸估的，没对过真机。 */
type Cut = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color: string };
const ratioScreen = (aspect: number, corner: number, cutouts: readonly Cut[], body = "#2b2b2e"): DeviceFill => ({
  fov_y_recommendation: ratioFovY(aspect), tones: { levels: null, bits_per_channel: null }, pixel: { mode: "ratio", aspect, pixel_size: 1 }, panel: { kind: "none" }, cell: NO_GAP,
  vignette: 0, bloom: null, ghost_seconds: 0, shell: { bezel: "#050505", body, depth: 0, corner, cutouts } });
const INK = "#000000", BAR = "#d0d0d0";
/** 竖着的一块（x、y、w、h 是竖屏的比例）转成横屏（竖屏的上沿 = 横屏的左沿）。 */
const turned = (c: Cut): Cut => ({ x: c.y, y: 1 - c.x, w: c.h, h: c.w, color: c.color });

/** 「无」：现在的屏，原生像素，什么都不加。 */
export const NO_DEVICE: DeviceFill = { fov_y_recommendation: DEFAULT_FOV_Y, tones: { levels: null, bits_per_channel: null }, pixel: { mode: "fill", pixel_size: 1 }, panel: { kind: "none" }, cell: NO_GAP, vignette: 0, bloom: null, ghost_seconds: 0, shell: null };

/** PICO-8 的十六色（官方手册的色值，0–15 的先后）和影子表（2026-12-16，屏幕和画风工单第 85 件；Claude Opus 5.5 照像素画的习惯填的，user 看图改）：
 *  每一行 = 颜色 → 影子。冷的往蓝、暖的往红和棕走；不串到相反的色相，没有合适的就往黑走。 */
const PICO8: LookPalette = (() => {
  const C = { black: "#000000", navy: "#1d2b53", plum: "#7e2553", green: "#008751", brown: "#ab5236", slate: "#5f574f", silver: "#c2c3c7", white: "#fff1e8",
    red: "#ff004d", orange: "#ffa300", yellow: "#ffec27", lime: "#00e436", blue: "#29adff", mauve: "#83769c", pink: "#ff77a8", peach: "#ffccaa" } as const;
  const SHADOW: Readonly<Record<keyof typeof C, keyof typeof C>> = { black: "black", navy: "black", plum: "navy", green: "navy", brown: "plum", slate: "navy", silver: "mauve", white: "silver",
    red: "plum", orange: "brown", yellow: "orange", lime: "green", blue: "mauve", mauve: "slate", pink: "red", peach: "brown" };
  const names = Object.keys(C) as (keyof typeof C)[];
  return { colors: names.map((n) => C[n]), shadows: names.map((n) => names.indexOf(SHADOW[n])) };
})();

/** 设备表（先后 = 下拉里的先后 = 照分辨率从小到大；user 12-14「按屏幕大小排的整理思路你忘了」）。 */
export const DEVICES: readonly Device[] = [
  { id: "none", name: "无", note: "现在的屏：原生像素，不加屏幕效果", fill: NO_DEVICE },
  // 不是哪台真机的两块（2026-12-15，屏幕和画风工单第 74 件，user「像素描边和 1-bit 写的分辨率，改成点名一个屏幕预设」tentative）：
  // 以前像素描边、1-bit 两个画风直接写了分辨率（和色板），越过了屏幕预设；现在画风只点名这两块屏。
  { id: "pixel3", name: "像素 ×3", note: "铺满画布，三个屏幕像素一格；不加别的屏幕效果", fill: { ...NO_DEVICE, fov_y_recommendation: deg(45), pixel: { mode: "fill", pixel_size: 3 } } },
  { id: "pixel8", name: "像素 ×8", note: "铺满画布，八个屏幕像素一格；不加别的屏幕效果（像素描边用的，2026-12-16 起）", fill: { ...NO_DEVICE, fov_y_recommendation: deg(30), pixel: { mode: "fill", pixel_size: 8 } } },
  { id: "lowrez64", category: "fantasy", name: "LowRez 64", note: "64×64 的画面（LowRezJam），不加别的屏幕效果", fill: { ...NO_DEVICE, fov_y_recommendation: deg(25), pointer_subpixels: 4, pixel: fixed(64, 64, 1) } },
  { id: "onebit_paper", name: "1-bit 纸", note: "铺满画布、三个屏幕像素一格，只有墨和米白纸两色（1-bit 用的）", fill: { ...NO_DEVICE, fov_y_recommendation: deg(45), palette: { colors: ["#111111", "#f4f1e8"], shadows: [0, 0] }, pixel: { mode: "fill", pixel_size: 3 } } },
  { id: "brick", category: "retro", name: "俄罗斯方块机", note: "10×20 个回字格的单色液晶，只有两档；一格很大", fill: {
    fov_y_recommendation: deg(20), pointer_subpixels: 12, tones: { levels: 2, bits_per_channel: null }, pixel: fixed(10, 20, 36), panel: { kind: "reflective_mono", off: "#99a38a", on: "#1f241f", dot: null }, cell: { shape: "ring", gap: 0 },
    vignette: 0, bloom: null, ghost_seconds: 0.1, shell: { bezel: "#262626", body: "#d9b23c", depth: 0.45 } } },
  { id: "lcd1602", category: "embedded", name: "1602 液晶", note: "16 个字 × 2 行的字符液晶模块：每个字 5×8 个点，字和字之间、行和行之间是不显示的空玻璃；黄绿玻璃、两档", fill: {
    fov_y_recommendation: deg(25), pointer_subpixels: 6, tones: { levels: 2, bits_per_channel: null }, cropped_from: 16 / 9, pixel: fixed(95, 17, 4, 7 / 6), panel: { kind: "reflective_mono", off: "#b9c98a", on: "#1d2a12", dot: "#adbe7e" }, cell: { shape: "char", gap: 0.1, char_w: 5, char_h: 8 },
    vignette: 0, bloom: null, ghost_seconds: 0.12, shell: { bezel: "#4f524c", body: "#dad7ce", depth: 0.5 } } },
  { id: "vfd", category: "embedded", name: "VFD", note: "20 个字 × 2 行的点阵荧光显示管（收银机、老音响）：黑底、青绿色的点自己发光、四档亮度；每个字 5×7 个点", fill: {
    fov_y_recommendation: deg(25), pointer_subpixels: 5, tones: { levels: 4, bits_per_channel: null }, cropped_from: 16 / 9, pixel: fixed(119, 15, 4, 1.3), panel: { kind: "emissive_mono", off: "#060b0a", on: "#6ef2d2", dot: "#0d1a17" }, cell: { shape: "char", gap: 0.15, char_w: 5, char_h: 7 },
    vignette: 0, bloom: null, ghost_seconds: 0.01, shell: { bezel: "#0c0c0d", body: "#26262a", depth: 0.3 } } },
  { id: "nokia5110", category: "embedded", name: "Nokia 5110", note: "84×48 的单色液晶（老诺基亚手机、单片机玩具）：灰绿底、绿色背光、两档", fill: {
    fov_y_recommendation: deg(25), pointer_subpixels: 6, tones: { levels: 2, bits_per_channel: null }, pixel: fixed(84, 48, 4), panel: { kind: "reflective_mono", off: "#a9c29a", on: "#18261a", dot: null }, cell: { shape: "square", gap: 0.08 },
    vignette: 0, bloom: null, ghost_seconds: 0.15, shell: { bezel: "#1e232a", body: "#33465e", depth: 0.4 } } },
  { id: "casio", category: "embedded", name: "卡西欧", note: "fx-9750GII：128×64 黑白点阵液晶，没有背光、只有两档、反应很慢，屏嵌得深", fill: {
    fov_y_recommendation: deg(30), pointer_subpixels: 4, tones: { levels: 2, bits_per_channel: null }, pixel: fixed(128, 64, 3), panel: { kind: "reflective_mono", off: "#869791", on: "#152124", dot: null }, cell: { shape: "square", gap: 0.06 },
    vignette: 0, bloom: null, ghost_seconds: 0.15, shell: { bezel: "#dddbc4", body: "#31333a", depth: 1 } } },
  { id: "lcd12864", category: "embedded", name: "12864 液晶", note: "128×64 整面点阵的液晶模块（字模台那块屏）：黄绿玻璃、没亮的点也看得见、只有两档；点距的 10% 是缝", fill: {
    fov_y_recommendation: deg(30), pointer_subpixels: 4, tones: { levels: 2, bits_per_channel: null }, pixel: fixed(128, 64, 4), panel: { kind: "reflective_mono", off: "#b9c98a", on: "#1d2a12", dot: "#adbe7e" }, cell: { shape: "square", gap: 0.1 },
    vignette: 0, bloom: null, ghost_seconds: 0.12, shell: { bezel: "#4f524c", body: "#dad7ce", depth: 0.5 } } },
  { id: "oled", category: "embedded", name: "OLED 小屏", note: "0.96 寸 128×64 的单色 OLED（SSD1306）：纯黑底、点自己发光、没有残影", fill: {
    fov_y_recommendation: deg(30), pointer_subpixels: 4, tones: { levels: 2, bits_per_channel: null }, pixel: fixed(128, 64, 2), panel: { kind: "emissive_mono", off: "#000000", on: "#f0f0f0", dot: "#070707" }, cell: { shape: "square", gap: 0.12 },
    vignette: 0, bloom: null, ghost_seconds: 0, shell: { bezel: "#0a0a0a", body: "#1d4f7c", depth: 0 } } },
  { id: "pico8", category: "fantasy", name: "PICO-8", note: "128×128 的 fantasy console：固定的十六个颜色，每个颜色写着影子用哪个颜色；画面是电脑上的一个窗口，不加面板的效果", fill: {
    ...NO_DEVICE, fov_y_recommendation: deg(30), palette: PICO8, pixel: fixed(128, 128, 4) } },
  { id: "gb", category: "retro", name: "GB", note: "160×144 单色反射屏，没有背光、四档橄榄绿，像素在反光板上投影子", fill: {
    fov_y_recommendation: deg(30), tones: { levels: 4, bits_per_channel: null }, pixel: fixed(160, 144, 3), panel: { kind: "reflective_mono", off: "#808a5e", on: "#212b1f", dot: null }, cell: { shape: "square", gap: 0.1 },
    vignette: 0, bloom: null, ghost_seconds: 0.06, shell: { bezel: "#4e5060", body: "#c4c1b9", depth: 0.45 } } },
  // GBA 照 SP 背光版（AGS-101）画（2026-12-14，Claude Opus 5.5；user 12-14「真机的暗、灰没必要照搬，好看优先」「背光版」）：
  // 原来照原版没有光的反射屏、在「台灯下」画，暖色偏色 #ccc9bd 是实验室 10-27 照那个设想加的，没有来源（反射屏的样子还在屏的配色「GBA 原版（台灯下）」）。
  // 黑抬 0.03 = 背光漏一点（有人说 AGS-101 的黑不够黑）；背光板不均匀没做（屏幕和画风工单第 42 件）；偏冷没做（带背光的面板没有偏色这一格）。
  { id: "gba", category: "retro", name: "GBA", note: "240×160 带背光的液晶（照 SP 背光版），15 位色", fill: {
    fov_y_recommendation: deg(30), tones: { levels: null, bits_per_channel: 5 }, pixel: fixed(240, 160, 2), panel: { kind: "backlit", saturation: 1, black: 0.03, tint: "#f0f4ff" }, cell: { shape: "square", gap: 0.12 },
    vignette: 0, bloom: null, ghost_seconds: 0.04, shell: { bezel: "#1c1c22", body: "#4c3f92", depth: 0.3 } } },
  { id: "nds", category: "retro", name: "NDS", note: "256×192 带背光的液晶，18 位色", fill: {
    fov_y_recommendation: deg(30), tones: { levels: null, bits_per_channel: 6 }, pixel: fixed(256, 192, 2), panel: { kind: "backlit", saturation: 0.92, black: 0.025, tint: "#fffaf2" }, cell: { shape: "square", gap: 0.12 },
    vignette: 0.2, bloom: null, ghost_seconds: 0.02, shell: { bezel: "#232327", body: "#cfd0d6", depth: 0.3 } } },
  { id: "dos", category: "retro", name: "DOS", note: "VGA 的 320×200、256 色模式（DOOM）：像素拉高 1.2 倍铺成 4:3，显卡把每一行送两遍（行间一道细暗缝），CRT 显示器、不串色", fill: {
    fov_y_recommendation: deg(74), tones: { levels: null, bits_per_channel: 6 }, pixel: fixed(320, 200, 3, 1.2), panel: { kind: "crt_pc", line_doubling: true }, cell: NO_GAP,
    vignette: 0.2, bloom: null, ghost_seconds: 0.008, shell: { bezel: "#1a1a18", body: "#cfc9b8", depth: 0 } } },
  { id: "tv", category: "retro", name: "老电视游戏机", note: "320×240 接 CRT 电视：复合视频的色度横糊、扫描线、荫罩、四角暗，16 位色", fill: {
    fov_y_recommendation: deg(45), tones: { levels: null, bits_per_channel: 5 }, pixel: fixed(320, 240, 3), panel: { kind: "crt_tv" }, cell: NO_GAP,
    vignette: 0.6, bloom: null, ghost_seconds: 0.012, shell: { bezel: "#0c0c0e", body: "#232326", depth: 0 } } },
  { id: "wenquxing", category: "embedded", name: "文曲星彩屏", note: "文曲星（电子词典）后期的彩色 TFT：320×240、带背光、颜色鲜艳但对比低（背光很亮、黑被抬起来，千禧年的样子；user 12-14「不应该偏黄，然后平艳一点」「是不是和对比度有关，就是有一个比较亮的背屏」）", fill: {
    fov_y_recommendation: deg(35), tones: { levels: null, bits_per_channel: 5 }, pixel: fixed(320, 240, 2), panel: { kind: "backlit", saturation: 1.15, black: 0.12, tint: "#ffffff" }, cell: { shape: "square", gap: 0.08 },
    vignette: 0.04, bloom: null, ghost_seconds: 0.03, shell: { bezel: "#1a1a1c", body: "#9aa0a8", depth: 0.3 } } },
  { id: "psp", category: "retro", name: "PSP", note: "480×272 带背光的液晶，16 位色；颜色褪一些，黑是真黑、没有缝、四角不暗", fill: {
    fov_y_recommendation: deg(35), tones: { levels: null, bits_per_channel: 5 }, pixel: fixed(480, 272, 2), panel: { kind: "backlit", saturation: 1 / 1.5, black: 0, tint: "#ffffff" }, cell: NO_GAP,
    vignette: 0, bloom: null, ghost_seconds: 0.02, shell: { bezel: "#08080a", body: "#17171b", depth: 0 } } },
  { id: "vga", category: "retro", name: "VGA 显示器", note: "800×600 的 CRT 显示器（红警、CS 那一代；严格说是 SVGA）：看不见扫描线和栅格，只有柔边和亮处一圈晕", fill: {
    fov_y_recommendation: deg(20), tones: { levels: null, bits_per_channel: null }, pixel: fixed(800, 600, 2), panel: { kind: "crt_pc", line_doubling: false }, cell: NO_GAP,
    vignette: 0.2, bloom: null, ghost_seconds: 0.008, shell: { bezel: "#1a1a18", body: "#cfc9b8", depth: 0 } } },
  // Tron 的那台：实验室「青 Tron · 复古」= 320×240 + CRT 电视 + 街机显示器的框；三维用铺满 ×3（user 10 月 T85「tron的分辨率能不能别那么拉跨」），铺满没有地方画壳。
  // 辉光 1.8 / 1.2（2026-12-10 Opus 从 1 / 0.7 调的，待 user 调）。
  { id: "tron", category: "retro", name: "街机 CRT", note: "街机的显示器：接红绿蓝信号、不串色，扫描线重、荫罩，亮的线发光、四角压暗；按 1/3 分辨率铺满", fill: {
    fov_y_recommendation: deg(60), tones: { levels: null, bits_per_channel: null }, pixel: { mode: "fill", pixel_size: 3 }, panel: { kind: "crt_rgb" }, cell: NO_GAP,
    vignette: 1, bloom: { amount: 1.8, radius: 1.2, cap: 1.8 }, ghost_seconds: 0.012, shell: { bezel: "#050506", body: "#121214", depth: 0 } } },
  // ---- 只定比例的屏（屏幕和画风工单第 27 件）：手机、平板和折叠屏、手表、掌机、宽屏 ----
  { id: "phone_16_9_portrait", category: "mobile", name: "16:9 手机 · 竖", note: "方角、没有刘海的老式手机（例：iPhone SE）；原生像素，只定比例", fill: ratioScreen(9 / 16, 0, []) },
  { id: "phone_16_9_landscape", category: "mobile", name: "16:9 手机 · 横", note: "方角、没有刘海的老式手机横着拿（例：iPhone SE）", fill: ratioScreen(16 / 9, 0, []) },
  { id: "phone_19_5_9_portrait", category: "mobile", name: "19.5:9 手机 · 竖", note: "圆角 + 顶上一颗药丸（灵动岛）+ 底部横条（例：iPhone 15、16）", fill: ratioScreen(9 / 19.5, 0.14, [
    { x: 0.5, y: 0.034, w: 0.32, h: 0.043, color: INK }, { x: 0.5, y: 0.988, w: 0.34, h: 0.006, color: BAR }]) },
  { id: "phone_19_5_9_landscape", category: "mobile", name: "19.5:9 手机 · 横", note: "圆角 + 左边一颗药丸（灵动岛）+ 底部横条（例：iPhone 15、16 横着拿）", fill: ratioScreen(19.5 / 9, 0.14, [
    turned({ x: 0.5, y: 0.034, w: 0.32, h: 0.043, color: INK }), { x: 0.5, y: 0.973, w: 0.157, h: 0.013, color: BAR }]) },
  { id: "phone_20_9_portrait", category: "mobile", name: "20:9 手机 · 竖", note: "圆角 + 顶上正中一个挖孔（例：Pixel、Galaxy S）", fill: ratioScreen(9 / 20, 0.08, [
    { x: 0.5, y: 0.02, w: 0.037, h: 0.0167, color: INK }, { x: 0.5, y: 0.99, w: 0.3, h: 0.005, color: BAR }]) },
  { id: "phone_20_9_landscape", category: "mobile", name: "20:9 手机 · 横", note: "圆角 + 左边一个挖孔（例：Pixel、Galaxy S 横着拿）", fill: ratioScreen(20 / 9, 0.08, [
    turned({ x: 0.5, y: 0.02, w: 0.037, h: 0.0167, color: INK }), { x: 0.5, y: 0.975, w: 0.14, h: 0.011, color: BAR }]) },
  { id: "phone_21_9_portrait", category: "mobile", name: "21:9 手机 · 竖", note: "最长的那一档，小圆角、没有刘海（例：Xperia 1）", fill: ratioScreen(9 / 21, 0.04, []) },
  { id: "phone_21_9_landscape", category: "mobile", name: "21:9 手机 · 横", note: "最长的那一档横着拿（例：Xperia 1）", fill: ratioScreen(21 / 9, 0.04, []) },
  { id: "tablet_4_3_portrait", category: "mobile", name: "4:3 平板 · 竖", note: "最方的那一档，方角（例：老一代的 iPad）", fill: ratioScreen(1 / (4 / 3), 0, [], "#c9cacc") },
  { id: "tablet_4_3", category: "mobile", name: "4:3 平板 · 横", note: "最方的那一档，方角（例：老一代的 iPad）", fill: ratioScreen(4 / 3, 0, [], "#c9cacc") },
  { id: "tablet_10_7_portrait", category: "mobile", name: "10:7 平板 · 竖", note: "约 1.43 的圆角平板（例：iPad Pro 11）；iPhone Duo 的两块屏也在这一档（内屏约 1.42、外屏约 1.45）", fill: ratioScreen(1 / (1.43), 0.06, [], "#c9cacc") },
  { id: "tablet_10_7", category: "mobile", name: "10:7 平板 · 横", note: "约 1.43 的圆角平板（例：iPad Pro 11）；iPhone Duo 的两块屏也在这一档（内屏约 1.42、外屏约 1.45）", fill: ratioScreen(1.43, 0.06, [], "#c9cacc") },
  { id: "tablet_3_2_portrait", category: "mobile", name: "3:2 小平板 · 竖", note: "约 1.52 的圆角小平板（例：iPad mini）", fill: ratioScreen(1 / (1.52), 0.06, [], "#c9cacc") },
  { id: "tablet_3_2", category: "mobile", name: "3:2 小平板 · 横", note: "约 1.52 的圆角小平板（例：iPad mini）", fill: ratioScreen(1.52, 0.06, [], "#c9cacc") },
  { id: "fold_inner", category: "mobile", name: "折叠屏内屏", note: "约 1.16，近乎正方形（例：Galaxy Z Fold 打开）；折痕没画", fill: ratioScreen(1.16, 0.03, []) },
  { id: "watch", category: "mobile", name: "手表", note: "约 0.82 的竖着的圆角矩形，四角圆得很大（例：Apple Watch）", fill: ratioScreen(0.82, 0.22, [], "#1a1a1c") },
  { id: "handheld_16_9", category: "mobile", name: "16:9 掌机", note: "只定比例（例：Switch、Switch 2；初代 Switch 才 720p，按真机像素画和原生几乎一样）", fill: ratioScreen(16 / 9, 0.02, [], "#3a3a3e") },
  { id: "handheld_16_10", category: "mobile", name: "16:10 掌机", note: "只定比例（例：Steam Deck）", fill: ratioScreen(16 / 10, 0.02, [], "#3a3a3e") },
  { id: "monitor_21_9", category: "desktop", name: "21:9 带鱼屏", note: "只定比例的宽屏显示器", fill: ratioScreen(21 / 9, 0, [], "#1c1c1e") },
  { id: "monitor_32_9", category: "desktop", name: "32:9 超宽屏", note: "只定比例，最宽的那一头", fill: ratioScreen(32 / 9, 0, [], "#1c1c1e") },
];
export const deviceName = (id: string): string => DEVICES.find((d) => d.id === id)?.name ?? id;
