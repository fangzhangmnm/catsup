// look/themes.ts —— 主题色预设表：一个主题色预设填画风里的一格——选中的那一套颜色（marks）。
// created 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 74 件）。user 12-15：
//   「主题色跟画风然后环境里面有自己的默认主题色之类的拉」「画风有自己的选中色，你看看，本机是用户偏好覆盖」。
// 和环境预设、屏幕预设同一个做法：文件里存名字（StoredLook.theme_preset），选中的那一套文件里不写 = 跟它，程序改了这张表 = 跟着它的老文件跟着变。
// 一格取值的先后（src/look/stored.ts 的 fillTemplate）：文件写的 marks → 主题色预设（文件点名的 → 画风模板点名的）→ 环境预设推荐的那一套。
// 本机的选中色（配置组 display 的 selection_color，src/look/choices.ts 的 ACCENTS）是用户偏好，在总接线盖在最上面；标了 keep 的不换。
// 表里的几套 = 环境预设里现成的几套（值一个没改，只是起了名字）；以后要加一套 = 下面加一行，环境预设推荐哪一套照旧写在环境预设里。
import { ENGINE_PLAIN_LOOK, type LookMarks } from "./render-engine.ts";
import { BRIGHT_SKY_MARKS, GB_SELECTION, ONEBIT_SELECTION, RED, SKY_BLUE_MARKS, TRON_SELECTION, WARM_ORANGE_MARKS, ink2 } from "./environments.ts";

export interface Theme { readonly id: string; readonly name: string; readonly note: string; readonly marks: LookMarks }
export const THEMES: readonly Theme[] = [
  { id: "blue", name: "蓝", note: "建模时默认的那一套（线稿、白底）", marks: ENGINE_PLAIN_LOOK.marks },
  { id: "red", name: "红", note: "写实、雕塑、像素描边那一套", marks: RED },
  { id: "sky_blue", name: "群青", note: "浅蓝天底下用的蓝，和天拉开", marks: SKY_BLUE_MARKS },
  { id: "bright_sky", name: "亮天蓝", note: "银白的底上用的亮天蓝", marks: BRIGHT_SKY_MARKS },
  { id: "warm_orange", name: "暖橙", note: "深蓝天、白云上用的橙", marks: WARM_ORANGE_MARKS },
  { id: "arcade_orange", name: "街机橙", note: "黑底发光线那一套（画风自己的一部分，本机的选中色不换它）", marks: TRON_SELECTION },
  { id: "ink_cream", name: "墨 · 米白纸", note: "两色：选中涂成墨", marks: ink2("#111111", "#f4f1e8") },
  { id: "ink_white", name: "墨 · 白底", note: "两色屏：选中涂成墨", marks: ink2("#000000", "#ffffff") },
  { id: "onebit_dots", name: "网点", note: "1-bit 抖动：选中是网点（画风自己的一部分，本机的选中色不换它）", marks: ONEBIT_SELECTION },
  { id: "gb_four", name: "四档灰", note: "GB 那种四档屏：选中落在四档上", marks: GB_SELECTION },
];
/** 这个名字的主题色填什么；不认识 = null。 */
export const themeMarks = (id: string): LookMarks | null => THEMES.find((t) => t.id === id)?.marks ?? null;
export const themeName = (id: string): string => THEMES.find((t) => t.id === id)?.name ?? id;
/** 一套选中色是表里哪一套（给「跟环境（…）」那一档起名字用）；都不是 = null。 */
export const themeOf = (m: LookMarks): Theme | null => { const k = JSON.stringify(m); return THEMES.find((t) => JSON.stringify(t.marks) === k) ?? null; };
