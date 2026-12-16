// src/look/ux/facts.ts —— 画风的函数向画风别的部分要的几样事实。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀）。
//
// **画风的值长什么样，这一摊（src/look/ux/）里只有这个文件读。** 画风的函数（./answer.ts）只读 LookFacts，不碰画风的值。
// 画风理成五节（环境 / 材质覆盖 / 渲染 / 显示变换 / 屏幕；屏幕和画风工单第 81–95 件）时，哪一格搬到哪一节只改这个文件里的 lookFacts：
//   · background、selection 现在在环境、选中的那一套里；主题色那一节退掉之后（屏幕和画风工单第 92 件）selection = 环境预设推荐的那一套。
//   · glow_line 现在读线那一格（发光的线）；Tron 照管线拆了之后（第 89 件）还是从渲染那一节的线读。
//   · palette 读屏幕声明的色板的颜色（影子表不归 UX）。
// 加一样事实 = 函数里真的有一条答案要它。一个画面像素多大是这一帧的事（跟画布和屏走），不在这里：翻成引擎收的样子时从引擎的量尺拿。
import { ENGINE_PLAIN_LOOK, PALETTE, type Look } from "../render-engine.ts";

/** 选中的那一套（sRGB 的数）：面、边、点各自选中、Active 的颜色，悬停的面，警示色；keep = 这一套是画风自己的一部分，本机的选中色不换它。 */
export interface SelectionSet {
  readonly face_selected: number; readonly face_active: number; readonly face_hover: number;
  readonly edge_selected: number; readonly edge_active: number;
  readonly point_selected: number; readonly point_active: number;
  readonly warn: number;
  readonly keep: boolean;
}
export interface LookFacts {
  /** 背景色。 */
  readonly background: number;
  /** 线是发光的 = 线色；不是 = null。 */
  readonly glow_line: number | null;
  /** 画面只有这几个颜色时的色板（第一个 = 最暗）；不限 = null。 */
  readonly palette: readonly number[] | null;
  /** 画风推荐的选中的那一套。 */
  readonly selection: SelectionSet;
  /** 画在量化之后的用的那一套：这块屏颜色不够、推荐的那一套是照它的几个颜色挑的（墨、几档灰）= 换成缺省的那一套；别的画风 = 和 selection 一样。 */
  readonly selection_in_color: SelectionSet;
  /** 画面只有深浅、没有颜色（黑白、几档灰）= 选中和没选中只能靠形状分：最深、最浅两端各是什么颜色；有颜色 = null。 */
  readonly shades: { readonly dark: number; readonly light: number } | null;
  /** 自己发光的单色屏（画面是反的：纸黑、墨亮）：亮的点是什么颜色；别的 = null。画在屏幕之后的不过面板，要自己换成亮的。 */
  readonly lit: number | null;
  /** 固定屏的短边几个画面像素；不是固定屏 = null。 */
  readonly screen_short_side: number | null;
  /** 画面有没有像素化（固定屏，或者一个画面像素比一个 CSS 像素大）；没有 = 编辑辅助的三档是同一个样子。 */
  readonly pixelated: boolean;
  /** 固定屏一共几个画面像素（宽 × 高）；不是固定屏 = null。 */
  readonly screen_pixels: number | null;
}

const hexOf = (c: string): number => parseInt(c.slice(1), 16);
const selectionOf = (m: Look["marks"]): SelectionSet => ({ face_selected: hexOf(m.face_selected), face_active: hexOf(m.face_active), face_hover: hexOf(m.face_hover), edge_selected: hexOf(m.edge_selected), edge_active: hexOf(m.edge_active),
  point_selected: hexOf(m.point_selected), point_active: hexOf(m.point_active), warn: hexOf(m.warn), keep: m.keep });
const cache = new WeakMap<Look, LookFacts>();
/** 一份画风（轴的值）的几样事实。同一份值只算一次。 */
export function lookFacts(look: Look): LookFacts {
  let f = cache.get(look);
  if (!f) {
    const m = look.marks, limited = look.color.palette !== null || look.color.levels !== null, p = look.pixel;
    const selection = selectionOf(m);
    f = {
      background: look.environment.kind === "override" ? hexOf(look.environment.background) : PALETTE.background,
      glow_line: look.line.edges !== "none" && look.line.edge_style.kind === "glow" ? hexOf(look.line.edge_style.color) : null,
      palette: look.color.palette ? look.color.palette.colors.map(hexOf) : null,
      selection, selection_in_color: limited && m.keep ? selectionOf(ENGINE_PLAIN_LOOK.marks) : selection,
      shades: look.color.palette ? (look.color.palette.colors.length <= 2 ? { dark: hexOf(look.color.palette.colors[0]!), light: hexOf(look.color.palette.colors[look.color.palette.colors.length - 1]!) } : null) : look.color.levels !== null ? { dark: 0x000000, light: 0xffffff } : null,
      lit: look.screen.panel.kind === "emissive_mono" ? hexOf(look.screen.panel.on) : null,
      screen_short_side: p.mode === "fixed" ? Math.min(p.width, p.height) : null,
      pixelated: p.mode === "fixed" || p.pixel_size > 1,
      screen_pixels: p.mode === "fixed" ? p.width * p.height : null,
    };
    cache.set(look, f);
  }
  return f;
}
