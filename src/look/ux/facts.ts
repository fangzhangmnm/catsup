// src/look/ux/facts.ts —— 画风的函数向画风别的部分要的几样事实。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀）。
//
// **画风的值长什么样，这一摊（src/look/ux/）里只有这个文件读。** 画风的函数（./answer.ts）只读 LookFacts，不碰画风的值。
// 画风理成五节（环境 / 材质覆盖 / 渲染 / 显示变换 / 屏幕；屏幕和画风工单第 81–95 件）时，哪一格搬到哪一节只改这个文件里的 lookFacts：
//   · background、selection 现在在环境、选中的那一套里；主题色那一节退掉之后（屏幕和画风工单第 92 件）selection = 环境预设推荐的那一套。
//   · glow_line 现在读线那一格（发光的线）；Tron 照管线拆了之后（第 89 件）还是从渲染那一节的线读。
//   · palette 现在读颜色轴的色板；渲染读屏幕声明的色板之后（第 85 件）= 屏幕声明的那一份。
// 加一样事实 = 函数里真的有一条答案要它。一个画面像素多大是这一帧的事（跟画布和屏走），不在这里：翻成引擎收的样子时从引擎的量尺拿。
import { PALETTE, type Look } from "../render-engine.ts";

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
}

const hexOf = (c: string): number => parseInt(c.slice(1), 16);
const cache = new WeakMap<Look, LookFacts>();
/** 一份画风（轴的值）的几样事实。同一份值只算一次。 */
export function lookFacts(look: Look): LookFacts {
  let f = cache.get(look);
  if (!f) {
    const m = look.marks;
    f = {
      background: look.environment.kind === "override" ? hexOf(look.environment.background) : PALETTE.background,
      glow_line: look.line.edges !== "none" && look.line.edge_style.kind === "glow" ? hexOf(look.line.edge_style.color) : null,
      palette: look.color.palette?.length ? look.color.palette.map(hexOf) : null,
      selection: { face_selected: hexOf(m.face_selected), face_active: hexOf(m.face_active), face_hover: hexOf(m.face_hover), edge_selected: hexOf(m.edge_selected), edge_active: hexOf(m.edge_active),
        point_selected: hexOf(m.point_selected), point_active: hexOf(m.point_active), warn: hexOf(m.warn), keep: m.keep },
    };
    cache.set(look, f);
  }
  return f;
}

/** 交给渲染引擎的画风（第 5 刀引擎的选中色的口拿掉时一起拿掉）：选中的那一套「不换」的记号关掉，引擎的标记槽一律照画风的函数合成好的那一套画
 *  （./to-engine.ts 的 engineAccent）——谁盖谁只在画风的函数里定，引擎里那一条判断不再起作用。别的格一个不动。 */
export function engineLook(look: Look): Look { return look.marks.keep ? { ...look, marks: { ...look.marks, keep: false } } : look; }
