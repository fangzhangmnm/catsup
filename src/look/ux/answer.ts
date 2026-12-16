// src/look/ux/answer.ts —— 画风和 UX 之间的接口：画风的函数。词进，几格答案出。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀；定义 = golden《画风的定义》第六节）。
// user 12-15：「这个思路好，比我一开始想的一个统一的struct也许更好，而是一个函数」「是一个概念的接口，不是一个系统的接口，或者我们可以专门写一个小类，但是这个也是画风管」。
//
// 每个词在这个画风里长什么样、谁和谁同色，只写在这个文件里。
//   · 进来的：词、限定、状态、图元（UxQuery），画风的几样事实（./facts.ts 的 LookFacts），本机的偏好（UxPreferences：本机的选中色）。
//   · 出去的：UxAnswer 那几格。这个文件不认识渲染引擎收的样子（翻译在 ./to-engine.ts），也不读画风的值（只读事实）。
// 盖的先后：标准的答案 → 照事实推（线发光、有色板）→ 画风推荐的选中的那一套 → 本机的选中色（那一套标了 keep 的不换）。
// 改「谁和谁同色」「在某个画风里长什么样」= 只改这里。加一种新颜色之前先问 user（底色的总结 = ai-docs/20261202-look-palette-summary.md）。
// 第 3 刀照搬以前两处的数（src/look/aux.ts 的几张表、src/look/points.ts），每个画风的画面不变。
import { PALETTE } from "../render-engine.ts";
import type { LookFacts, SelectionSet } from "./facts.ts";
import type { UxFacePart, UxLinePart, UxSolidPart, UxState, UxWhich, UxWord } from "./words.ts";

/** 图元：交来的几何是哪一种（screen_line = 屏幕坐标的折线）。 */
export type UxPrimitive = "line" | "point" | "face" | "solid" | "screen_line";
export interface UxQuery { readonly word: UxWord; readonly primitive: UxPrimitive; readonly part?: UxLinePart | UxSolidPart | UxFacePart; readonly which?: UxWhich; readonly state?: UxState }

/** 画风答的几格。 */
export interface UxAnswer {
  /** 颜色（sRGB）、涂多浓（不写 = 1）。 */
  readonly color: number; readonly alpha?: number;
  /** 线的粗细、点的大小（CSS 像素）。不写 = 这一样多大不归这一格：实心的零件是 UX 给的世界长度；指着一份摆放的边 = 跟线稿粗细走（视图里那一格，不是画风的值）。 */
  readonly size_px?: number;
  /** 形状。线：solid 实线 / dashed 虚线（dash_px = 画几个 CSS 像素、空几个）；点：disc 平的圆点 / ball 小球；面：fill 涂；零件：cone / box / half_sphere / plane。 */
  readonly shape: "solid" | "dashed" | "disc" | "ball" | "fill" | "cone" | "box" | "half_sphere" | "plane";
  readonly dash_px?: readonly [number, number];
  /** 被挡住时：hide 不画 / same 照画。 */
  readonly occluded: "hide" | "same";
  /** 叠放次序（大的压在上面）；不写 = 引擎的缺省。 */
  readonly layer?: number;
  /** 过不过后处理：content 跟内容（描边、量化、抖动都过）/ after_post 排在后处理之后（还在像素格上）。 */
  readonly stage: "content" | "after_post";
  /** 画面的像素 / 画布原分辨率。 */
  readonly resolution: "render" | "native";
  /** 点往相机拉多少（现在的引擎画点要的数；深度的做法在点上也收干净之后拿掉）。 */
  readonly nudge?: number;
  /** 指着一份摆放的边才有意思：true = 这一样画着的那份摆放上，画风的线不画，由这一样顶替（user 12-14：那一层两样都要画时画编辑线）。不写 = 两样都画，这一样盖在上面。 */
  readonly replaces_look_lines?: boolean;
}

/** 本机的偏好：本机的选中色（整组换掉画风推荐的那一套；scrub、warn = 将删、检查让开到的颜色，不给 = 用画风的警示色）。 */
export interface DeviceSelection extends Omit<SelectionSet, "warn" | "keep"> { readonly scrub?: number; readonly warn?: number }
export interface UxPreferences { readonly selection: DeviceSelection | null }

/** 这个画风的函数（一份事实、一份偏好一个）。key = 换了事实或者偏好就变的缓存键。 */
export interface UxLook { answer(q: UxQuery): UxAnswer; readonly key: string }

// ---------------- 底色 ----------------
/** 十种彩色、五级灰（2026-12-02 收、12-03 并过；和 src/look/aux.ts 里老程序用的那一份同值）。 */
const BASE = { blue: 0x2b6cb0, blueLight: 0x6fa8dc, green: 0x2e8b57, yellow: 0xe6b800, orange: 0xd97706, red: 0xcc3333, violet: 0x8b5cf6 } as const;
const GRAY = { ink: 0x222222, dark: 0x666666, pale: 0xbdbdbd } as const;
const half = (c: number): number => ((((c >> 16) & 255) >> 1) << 16) | ((((c >> 8) & 255) >> 1) << 8) | ((c & 255) >> 1);

// ---------------- 样子（颜色之外的几格）----------------
type Style = Omit<UxAnswer, "color">;
const HINT_PX = 1.2;
const line = (size_px: number | undefined, occluded: "hide" | "same", layer?: number, alpha?: number): Style => ({ shape: "solid", occluded, stage: "content", resolution: "render", ...(size_px !== undefined ? { size_px } : {}), ...(layer !== undefined ? { layer } : {}), ...(alpha !== undefined ? { alpha } : {}) });
/** 点排在后处理之后：像素化的画面里不被描边涂成线色、不被抖动、不发光（user 10-29「像素里面点应该遮住线，而不是被线遮住」）。 */
const dot = (size_px: number, nudge: number, layer: number): Style => ({ shape: "disc", size_px, nudge, occluded: "hide", layer, stage: "after_post", resolution: "render" });
const fill = (occluded: "hide" | "same", layer: number, alpha?: number): Style => ({ shape: "fill", occluded, layer, stage: "content", resolution: "render", ...(alpha !== undefined ? { alpha } : {}) });
const solid = (shape: "cone" | "box" | "half_sphere" | "plane", alpha?: number): Style => ({ shape, occluded: "same", layer: 12, stage: "content", resolution: "render", ...(alpha !== undefined ? { alpha } : {}) });
/** 标准的答案：词 / 图元（把手的零件 = 词 / 零件）一行。这里没有的组合 = 这个词不会以这种图元出现，问了就抛。 */
const STYLES: Readonly<Record<string, Style>> = {
  // 选区（面、边现在还是渲染引擎的标记槽，粗细由引擎定；第 5、6 刀改成照这里画。点从第 4 刀起照这里画）
  "selected/face": fill("hide", 2), "active/face": fill("hide", 2), "hover/face": fill("hide", 2),
  "selected/line": line(undefined, "hide"), "active/line": line(undefined, "hide"), "scrub/line": line(undefined, "hide"), "warn/line": line(undefined, "hide"),
  "selected/point": dot(9, 0.994, 4), "active/point": dot(9, 0.994, 5),
  // 编辑叠加层
  "edit_edge/line": { ...line(undefined, "hide"), replaces_look_lines: true },
  "edit_point/point": dot(5, 0.996, 3),
  "soft_edge/line": line(1, "hide", 1),
  // 预选和拾取：线压在边线上面，面淡淡涂一层，点比选中的点大一圈；拾取比预选粗一点、浓一点、大一圈
  "preselect/line": line(2.5, "hide", 3), "preselect/face": fill("hide", 2.5, 0.25), "preselect/point": dot(12, 0.993, 4.5),
  "pick/line": line(3.5, "hide", 3.2), "pick/face": fill("hide", 2.6, 0.32), "pick/point": dot(14, 0.992, 4.7),
  "remove/line": line(3.5, "hide", 3.2), "remove/face": fill("hide", 2.6, 0.32), "remove/point": dot(14, 0.992, 4.7),
  // 把手：不被模型挡；旋转环比箭杆细；中心的记号压在别的零件上面
  "gizmo/shaft": line(HINT_PX * 1.5, "same", 11), "gizmo/ring": line(1, "same", 11), "gizmo/center_mark": line(HINT_PX * 1.5, "same", 13),
  "gizmo/arrow_head": solid("cone"), "gizmo/scale_handle": solid("box"), "gizmo/center": solid("half_sphere"), "gizmo/plane_handle": solid("plane", 0.85),
  "gizmo/flat_arrow_head": fill("same", 12),
  // 吸附和引导
  "snap/point": { shape: "ball", size_px: 5, occluded: "hide", stage: "content", resolution: "render" },
  "lock_axis/line": line(HINT_PX, "same", 11, 0.75),
  // 外框（八个角的短线）、框选的圈（像素化的画风里也是一条细线）
  "selection_box/line": line(2, "hide"), "layer_box/line": line(2, "hide"),
  "area_select/screen_line": { shape: "dashed", dash_px: [4, 3], size_px: 1, occluded: "same", layer: 20, stage: "after_post", resolution: "native" },
};

/** 选中的那一套最后是哪一套：画风推荐的，本机的选中色整组换（标了 keep 的不换）；将删、检查撞色时让开。 */
function finalSelection(look: SelectionSet, device: DeviceSelection | null): Omit<SelectionSet, "keep"> & { readonly scrub: number } {
  if (look.keep || !device) return { ...look, scrub: look.warn };
  const { scrub, warn, ...marks } = device;
  return { ...marks, scrub: scrub ?? look.warn, warn: warn ?? scrub ?? look.warn };
}

/** 这个画风的函数。 */
export function uxLookOf(facts: LookFacts, prefs: UxPreferences): UxLook {
  const sel = finalSelection(facts.selection, prefs.selection), glow = facts.glow_line, darkest = facts.palette ? facts.palette[0]! : null;
  // 三根轴：线发光的画风里用线色（Tron，user 10-29「tron三色轴换成主色调」）
  const axis = (w: UxWhich | undefined): number | null => (w === "x" || w === "y" || w === "z" ? glow ?? (w === "x" ? PALETTE.axisX : w === "y" ? PALETTE.axisY : PALETTE.axisZ) : null);
  const color = (q: UxQuery): number => {
    switch (q.word) {
      case "selected": return q.primitive === "face" ? sel.face_selected : q.primitive === "point" ? sel.point_selected : sel.edge_selected;
      case "active": return q.primitive === "face" ? sel.face_active : q.primitive === "point" ? sel.point_active : sel.edge_active;
      case "hover": return sel.face_hover;
      case "scrub": return sel.scrub;
      case "warn": return sel.warn;
      // 选中的部件的外框和选中的边同色：「选着」只有一个颜色，靠形状分
      case "selection_box": return sel.edge_selected;
      // 编辑叠加层：有色板 = 最暗的一色（半透明会混出色板之外的颜色）；线发光的画风面近黑，用线色，软边淡线压暗一半
      case "edit_edge": return darkest ?? glow ?? PALETTE.edge;
      case "edit_point": return darkest ?? glow ?? GRAY.ink;
      case "soft_edge": return glow !== null ? half(glow) : GRAY.dark;
      case "preselect": return BASE.blueLight;
      case "pick": return BASE.orange;
      // 按下去会被删掉、溶掉、切开的那一样：红只留给这一种
      case "remove": return BASE.red;
      case "layer_box": case "area_select": return GRAY.dark;
      case "lock_axis": return axis(q.which) ?? GRAY.dark;
      // 吸附（SketchUp 的老规矩：端点绿、在面上蓝、推断紫；在边上 = 橙，user 12-03）
      case "snap": return q.which === "endpoint" ? BASE.green : q.which === "on_edge" ? BASE.orange : q.which === "inferred" ? BASE.violet : BASE.blue;
      // 把手：分三根轴的 = 轴的颜色、指着变橙；只有一种拖法的 = 橙、指着变黄（user 12-03）；等比 = 黄；中心 = 墨；视线环 = 浅灰
      case "gizmo":
        if (q.which === "single") return q.state === "hot" ? BASE.yellow : BASE.orange;
        if (q.state === "hot") return BASE.orange;
        return axis(q.which) ?? (q.which === "uniform" ? BASE.yellow : q.which === "view" ? GRAY.pale : GRAY.ink);
    }
  };
  return {
    key: JSON.stringify([facts, prefs.selection]),
    answer(q) {
      const style = STYLES[`${q.word}/${q.part ?? q.primitive}`];
      if (!style) throw new Error(`画风的函数没有答「${q.word}」的 ${q.part ?? q.primitive}（src/look/ux/answer.ts 的 STYLES）`);
      return { ...style, color: color(q) };
    },
  };
}
