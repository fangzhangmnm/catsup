// src/look/ux/answer.ts —— 画风和 UX 之间的接口：画风的函数。词进，几格答案出。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀；定义 = golden《画风的定义》第六节）。
// user 12-15：「这个思路好，比我一开始想的一个统一的struct也许更好，而是一个函数」「是一个概念的接口，不是一个系统的接口，或者我们可以专门写一个小类，但是这个也是画风管」。
//
// 每个词在这个画风里长什么样、谁和谁同色，只写在这个文件里。
//   · 进来的：词、限定、状态、图元（UxQuery），画风的几样事实（./facts.ts 的 LookFacts），本机的偏好（UxPreferences：本机的选中色），视图的编辑辅助（UxSwitches：哪些词被挡住的那一段也画）。
//   · 出去的：UxAnswer 那几格。这个文件不认识渲染引擎收的样子（翻译在 ./to-engine.ts），也不读画风的值（只读事实）。
// 盖的先后：标准的答案 → 照事实推（线发光、有色板）→ 画风推荐的选中的那一套 → 本机的选中色（那一套标了 keep 的不换）。
// 改「谁和谁同色」「在某个画风里长什么样」= 只改这里。加一种新颜色之前先问 user（底色的总结 = ai-docs/20261202-look-palette-summary.md）。
// 第 3 刀照搬以前两处的数（src/look/aux.ts 的几张表、src/look/points.ts），每个画风的画面不变。
import { XG_RING_PX } from "../../controller/feel.ts";
import { PALETTE } from "../render-engine.ts";
import type { LookFacts, SelectionSet } from "./facts.ts";
import type { UxFacePart, UxLinePart, UxSolidPart, UxState, UxTier, UxTierGroup, UxWhich, UxWord } from "./words.ts";

/** 图元：交来的几何是哪一种（screen_line = 屏幕坐标的折线）。 */
export type UxPrimitive = "line" | "point" | "face" | "solid" | "screen_line";
export interface UxQuery { readonly word: UxWord; readonly primitive: UxPrimitive; readonly part?: UxLinePart | UxSolidPart | UxFacePart; readonly which?: UxWhich; readonly state?: UxState;
  /** 一个渲染像素有几个手感像素（屏的事，不是画风的事实，所以跟着问法进来）；不给 = 当作没有像素化。 */
  readonly feel_per_render_pixel?: number;
  /** 闪到哪一半：rest 原样（不给 = 这个）/ flip 翻过去。只有会闪的屏看它（blinks）。 */
  readonly phase?: "rest" | "flip" }

/** 画风答的几格。 */
export interface UxAnswer {
  /** 颜色（sRGB）、涂多浓（不写 = 1）。 */
  readonly color: number; readonly alpha?: number;
  /** 线的粗细（渲染像素；画面没有像素化 = CSS 像素）、点的大小（手感像素）。不写 = 这一样多大不归这一格：实心的零件是 UX 给的世界长度；指着一份摆放的边 = 跟线稿粗细走（视图里那一格，不是画风的值）。 */
  readonly size_px?: number;
  /** 形状。线：solid 实线 / dashed 虚线（dash_px = 画几个 CSS 像素、空几个）；点：disc 平的圆点 / ball 小球；面：fill 涂 / outline 不涂、画它那一圈边（这时别的几格说的是那一圈边）；零件：cone / box / half_sphere / plane / pixel_square 正对屏幕的实心方块 / hollow_square 正对屏幕的空心方块，边长 size_cells 个画面像素；面的 dots 隔几格一个点 / invert 每一格都翻（两样都照底下的深浅挑最深或者最浅，不看 color）；none 这一刻不画。 */
  readonly shape: "solid" | "dashed" | "disc" | "ball" | "fill" | "outline" | "cone" | "box" | "half_sphere" | "plane" | "pixel_square" | "hollow_square" | "dots" | "invert" | "none";
  readonly size_cells?: number;
  readonly dash_px?: readonly [number, number];
  /** 被挡住时：hide 不画 / same 照画 / faint 被挡住的那一段淡淡地画（涂多浓 = occluded_alpha，颜色和粗细跟没挡住的一样）。 */
  readonly occluded: "hide" | "same" | "faint";
  readonly occluded_alpha?: number;
  /** 叠放次序（大的压在上面）；不写 = 引擎的缺省（盖在面上的：垫在网格、坐标轴和线底下）。 */
  readonly layer?: number;
  /** 画在这一帧的哪一步：with_content 跟内容一起（描边、量化、抖动都过）/ after_quantize 量化之后（还在画面的像素上，残影、面板、像素形状、壳都过）/ after_screen 屏幕之后（画布的分辨率，什么都不过）。 */
  readonly pass: "with_content" | "after_quantize" | "after_screen";
  /** 点往相机拉多少（现在的引擎画点要的数；深度的做法在点上也收干净之后拿掉）。 */
  readonly nudge?: number;
  /** 外面镶一格相反的颜色（偏浅的镶最深、偏深的镶最浅）。 */
  readonly rim?: boolean;
  /** 指着一份摆放的边才有意思：true = 这一样画着的那份摆放上，画风的线不画，由这一样顶替（user 12-14：那一层两样都要画时画编辑线）。不写 = 两样都画，这一样盖在上面。 */
  readonly replaces_look_lines?: boolean;
  /** 盖在面上的才有意思：画上的洞（透明的地方）盖不盖。true = 洞里也涂（选中的是整张面，user 12-16）；不写 = 只盖画出来的地方。 */
  readonly covers_holes?: boolean;
}

/** 本机的偏好：本机的选中色（整组换掉画风推荐的那一套；scrub、warn = 将删、检查让开到的颜色，不给 = 用画风的警示色）。 */
export interface DeviceSelection extends Omit<SelectionSet, "warn" | "keep"> { readonly scrub?: number; readonly warn?: number }
export interface UxPreferences { readonly selection: DeviceSelection | null }

/** 视图的编辑辅助里函数要知道的：reveals_occluded = 哪些词的线、点被挡住的那一段也画（X 光；哪几族归它管在 src/user-space/interaction/edit-aids.ts 的表里）。淡成什么样在这里答。 */
export interface UxSwitches {
  readonly reveals_occluded: readonly UxWord[];
  /** 这个词跟哪一组换档；null = 不分档（样子表里写着画在哪一步）。 */
  readonly tier_group: (word: UxWord) => UxTierGroup | null;
  /** 每一组照哪一档画：一档 = 人选的；auto = 这里照这块屏定。 */
  readonly tiers: Readonly<Record<UxTierGroup, UxTier | "auto">>;
}

/** 这个画风的函数（一份事实、一份偏好、一组开关一个）。key = 换了其中一样就变的缓存键。 */
export interface UxLook {
  answer(q: UxQuery): UxAnswer; readonly key: string;
  /** 这个词在这块屏上靠不靠闪（总接线照它定要不要接着画；没有一样在闪 = 不用重画）。 */
  blinks(word: UxWord): boolean;
  /** auto 在这块屏上是哪一档（feel_per_render_pixel = 一个渲染像素有多少个手感像素）；画面没有像素化、三档一个样子 = null。 */
  auto_tier(feel_per_render_pixel: number): Readonly<Record<UxTierGroup, UxTier>> | null;
}

// ---------------- 底色 ----------------
/** 十种彩色、五级灰（2026-12-02 收、12-03 并过；和 src/look/aux.ts 里老程序用的那一份同值）。 */
const BASE = { blue: 0x2b6cb0, blueLight: 0x6fa8dc, green: 0x2e8b57, yellow: 0xe6b800, yellowDeep: 0xb08500, orange: 0xd97706, red: 0xcc3333, violet: 0x8b5cf6 } as const;
const GRAY = { ink: 0x222222, dark: 0x666666, mid: 0x8a8a8a } as const;
const half = (c: number): number => ((((c >> 16) & 255) >> 1) << 16) | ((((c >> 8) & 255) >> 1) << 8) | ((c & 255) >> 1);

// ---------------- 样子（颜色之外的几格）----------------
type Style = Omit<UxAnswer, "color">;
const HINT_PX = 1.2;
const line = (size_px: number | undefined, occluded: "hide" | "same", layer?: number, alpha?: number): Style => ({ shape: "solid", occluded, pass: "with_content", ...(size_px !== undefined ? { size_px } : {}), ...(layer !== undefined ? { layer } : {}), ...(alpha !== undefined ? { alpha } : {}) });
/** 点画在量化之后：像素化的画面里不被描边涂成线色、不被抖动、不发光（user 10-29「像素里面点应该遮住线，而不是被线遮住」）。 */
const dot = (size_px: number, nudge: number, layer: number): Style => ({ shape: "disc", size_px, nudge, occluded: "hide", layer, pass: "after_quantize" });
const fill = (occluded: "hide" | "same", layer: number, alpha?: number): Style => ({ shape: "fill", occluded, layer, pass: "with_content", ...(alpha !== undefined ? { alpha } : {}) });
const solid = (shape: "cone" | "box" | "half_sphere" | "plane", alpha?: number): Style => ({ shape, occluded: "same", layer: 12, pass: "with_content", ...(alpha !== undefined ? { alpha } : {}) });
/** 选中的面：盖一层、洞里也涂，不写叠放次序 = 垫在线底下。 */
const UNDER_LINES: Style = { shape: "fill", occluded: "hide", pass: "with_content", covers_holes: true };
/** 选中的面涂多浓：盖一层、底下的画看得见。只有深浅的屏没有中间色，不走这里（shapedAnswer）。 */
const FACE_ALPHA = 0.5;
/** 外面变淡：往背景色拉多少（user 12-16：一半，tentative）。洞不盖，不然洞后面的（可能正是在编辑的那一份）也跟着淡。 */
const OUTSIDE: Style = { shape: "fill", occluded: "hide", pass: "with_content", alpha: 0.5 };
/** 标准的答案（pass 那一格只有不分档的词用得上）：词 / 图元（把手的零件 = 词 / 零件）一行。这里没有的组合 = 这个词不会以这种图元出现，问了就抛。 */
const STYLES: Readonly<Record<string, Style>> = {
  // 选区。涂的面盖一层、垫在线底下，涂多浓 = FACE_ALPHA。选中的边压在软边淡线上面、Active 的再压一层；不写粗细 = 走内容的线那一路的外轮廓（走小图的画风里 1 像素）
  "selected/face": UNDER_LINES, "active/face": UNDER_LINES, "hover/face": UNDER_LINES,
  "selected/line": line(undefined, "hide", 1.1), "active/line": line(undefined, "hide", 1.2), "scrub/line": line(undefined, "hide", 1.1), "warn/line": line(undefined, "hide", 1.1),
  "selected/point": dot(9, 0.994, 4), "active/point": dot(9, 0.994, 5),
  // 编辑叠加层
  "edit_edge/line": { ...line(undefined, "hide"), replaces_look_lines: true },
  "edit_point/point": dot(5, 0.996, 3),
  "soft_edge/line": line(1, "hide", 1),
  // 打开着一个组件时的外面：面和画风的线各盖一层背景色
  "outside/face": OUTSIDE, "outside/line": { ...OUTSIDE, shape: "solid" },
  // 预选和拾取：线压在边线上面，面淡淡涂一层，点比选中的点大一圈；拾取比预选粗一点、浓一点、大一圈
  "preselect/line": line(2.5, "hide", 3), "preselect/face": fill("hide", 2.5, 0.25), "preselect/point": dot(12, 0.993, 4.5),
  "pick/line": line(3.5, "hide", 3.2), "pick/face": fill("hide", 2.6, 0.32), "pick/point": dot(14, 0.992, 4.7),
  "remove/line": line(3.5, "hide", 3.2), "remove/face": fill("hide", 2.6, 0.32), "remove/point": dot(14, 0.992, 4.7),
  // 把手：不被模型挡；旋转环比箭杆细；中心的记号压在别的零件上面
  "gizmo/shaft": line(HINT_PX * 1.5, "same", 11), "gizmo/ring": line(1, "same", 11), "gizmo/center_mark": line(HINT_PX * 1.5, "same", 13),
  "gizmo/arrow_head": solid("cone"), "gizmo/scale_handle": solid("box"), "gizmo/center": solid("half_sphere"), "gizmo/plane_handle": solid("plane", 0.85),
  "gizmo/flat_arrow_head": fill("same", 12),
  // 吸附和引导
  "snap/point": { shape: "ball", size_px: 5, occluded: "hide", pass: "with_content" },
  "lock_axis/line": line(HINT_PX, "same", 11, 0.75),
  // 外框（八个角的短线）、框选的圈（像素化的画风里也是一条细线）
  "selection_box/line": line(2, "hide"), "layer_box/line": line(2, "hide"),
  "area_select/screen_line": { shape: "dashed", dash_px: [4, 3], size_px: 1, occluded: "same", layer: 20, pass: "after_screen" },
};

// ---------------- 档（接口工单第 9 刀）----------------
/** 看不看得清照渲染像素判：把手多大是手感像素（手感表 src/controller/feel.ts），除以一个渲染像素有多少个手感像素 = 它占几格。两个单位都只由屏定，不知道窗口
 *  （src/minccino/screen-layout.ts 文件头；user 2026-12-16：「窗口大小不得进入任何3d。屏的大小是唯一真相」）。不从屏的总格数、短边去猜。 */
/** 把手的自动：旋转环的直径占不到这么多格 = 环和箭头糊在一起，不像素化（user 同日：「为什么不是看球的大小？」；LowRez 64、卡西欧都是 64 行，约 9 格，不像素化）。 */
const BALL_CELLS = 12;
const ballCells = (feel_per_render_pixel: number): number => (2 * XG_RING_PX) / feel_per_render_pixel;
/** 点线面的自动：贴着模型，没有自己的大小可除，看屏本身：比 64 × 64 还少才不像素化（同日看模拟图定的：「卡西欧和六十四都可以，但是比六十四更小的，我觉得可以试下高清」）。 */
const ELEMENT_PIXELS = 64 * 64;
const PASS: Readonly<Record<UxTier, UxAnswer["pass"]>> = { unpixelated: "after_screen", pixelated: "after_quantize", pixelated_quantized: "with_content" };
/** 把手的实心零件在像素化的画面里：一个渲染像素到了这么多手感像素，圆锥只剩几格、认不出来，改成数着像素画的方块（user 2026-12-16「就是相当于一个四个像素的方块，或者九个像素的这种，就差不多就够了，不用太区分」）。 */
const SQUARE_FROM = 3, SQUARE_CELLS = 2;   // user 同日看过 3 × 3：「三乘三太大了，能不能改成二乘二」
const SQUARE_PARTS: readonly (UxQuery["part"])[] = ["arrow_head", "scale_handle", "center"];

// ---------------- 只有深浅的屏（接口工单第 8 刀）----------------
// 黑白、几档灰的屏上选了「像素化并量化」：颜色全要落在屏的那几档里，选中和没选中只能靠形状分（user 2026-12-16 看着图定的）。用的只有最深、最浅两端。
//   格子多的（GB、铺满的 1-bit）：静止。选中的边 = 亮线镶黑边；选中的点 = 空心方块镶一圈浅边；选中的面 = 疏网点；把手 = 黑的镶一圈浅边。
//   格子少的（卡西欧、Nokia、1602、方块机这一类）：闪。镶边会盖住旁边的东西，网点和画面混在一起。边 = 一格宽的细线、点 = 3 × 3 整块、面 = 整面，在原样和翻过去之间来回（user：「边：1 格宽的细线闪，不加粗也不镶边……点：3 × 3 整块闪。面：整面闪。」）。
//   手上的工具正在说的话（预选、拾取、吸附、锁轴线、把手）两类都不闪，靠镶边。没选中的边、点照旧跟内容一起量化。
/** 短边不到这么多格 = 格子少的那一类：卡西欧 64、GB 144，中间没有别的只有深浅的屏。 */
const FEW_CELLS = 100;
const POINT_CELLS = 3;
/** 闪的节奏（毫秒）：原样停多久、翻过去停多久（user 2026-12-16：「闪试一下零点七秒」）。 */
export const BLINK_MS = { rest: 700, flip: 200 } as const;
const PICKED: readonly UxWord[] = ["selected", "active", "hover", "scrub", "warn"];
/** 画成墨色的几样：自己发光的屏是黑底，画在屏幕之后要换成屏自己亮的颜色（VFD；接口工单第 10 刀的单子查出来的）。 */
const INK: readonly UxWord[] = ["edit_edge", "edit_point", "soft_edge"];
/** 没选中的和外面变淡：不归这一套。 */
const PLAIN: readonly UxWord[] = ["edit_edge", "edit_point", "soft_edge", "outside"];

/** 被挡住的也画的线、点，被挡住的那一段涂多浓。点只有几个像素大，照线那么淡就和经过它的线分不开（2026-12-28 看着图定的）。 */
const OCCLUDED_ALPHA = { line: 0.35, point: 0.7 } as const;

/** 选中的那一套最后是哪一套：画风推荐的，本机的选中色整组换（标了 keep 的不换）；将删、检查撞色时让开。 */
function finalSelection(look: SelectionSet, device: DeviceSelection | null): Omit<SelectionSet, "keep"> & { readonly scrub: number } {
  if (look.keep || !device) return { ...look, scrub: look.warn };
  const { scrub, warn, ...marks } = device;
  return { ...marks, scrub: scrub ?? look.warn, warn: warn ?? scrub ?? look.warn };
}

/** 词表里的词（缓存键里列每个词的档用）。 */
const TIERED: readonly UxWord[] = [...new Set(Object.keys(STYLES).map((k) => k.split("/")[0] as UxWord))];

/** 这个画风的函数。 */
export function uxLookOf(facts: LookFacts, prefs: UxPreferences, switches: UxSwitches = { reveals_occluded: [], tier_group: () => null, tiers: { gizmo: "auto", element: "auto" } }): UxLook {
  const autoOf = (g: UxTierGroup, feel_per_render_pixel = 0): UxTier => ((g === "gizmo" ? ballCells(feel_per_render_pixel) < BALL_CELLS : (facts.screen_pixels ?? Infinity) < ELEMENT_PIXELS) ? "unpixelated" : "pixelated");
  // 选中的那一套两份：跟内容一起量化的用画风照这块屏挑的；量化之后画的颜色不受屏的限制
  const quantized = finalSelection(facts.selection, prefs.selection), in_color = finalSelection(facts.selection_in_color, prefs.selection), glow = facts.glow_line, darkest = facts.palette ? facts.palette[0]! : null;
  // 三根轴：线发光的画风里用线色（Tron，user 10-29「tron三色轴换成主色调」）
  const axis = (w: UxWhich | undefined): number | null => (w === "x" || w === "y" || w === "z" ? glow ?? (w === "x" ? PALETTE.axisX : w === "y" ? PALETTE.axisY : PALETTE.axisZ) : null);
  // 线发光的画风面近黑，涂上去不像它：选中的面不涂、亮它那一圈边（user 12-10「边变色同意」）
  const outlined = (q: UxQuery): boolean => glow !== null && q.primitive === "face" && (q.word === "selected" || q.word === "active");
  const color = (q: UxQuery, sel: typeof quantized): number => {
    switch (q.word) {
      case "selected": return q.primitive === "face" ? sel.face_selected : q.primitive === "point" ? sel.point_selected : sel.edge_selected;
      case "active": return q.primitive === "face" ? sel.face_active : q.primitive === "point" ? sel.point_active : sel.edge_active;
      case "hover": return sel.face_hover;
      case "scrub": return sel.scrub;
      case "outside": return facts.background;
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
      // 把手：分三根轴的 = 轴的颜色、指着变橙；只有一种拖法的 = 橙、指着变黄（user 12-03）；等比 = 深黄；中心 = 墨；视线环 = 中灰（这两样 2026-12-16 各深一档：原来的黄和浅灰在浅底的画风里对比度只有 1.6–1.9，scripts/ux-contrast.mts）
      case "gizmo":
        if (q.which === "single") return q.state === "hot" ? BASE.yellow : BASE.orange;
        if (q.state === "hot") return BASE.orange;
        return axis(q.which) ?? (q.which === "uniform" ? BASE.yellowDeep : q.which === "view" ? GRAY.mid : GRAY.ink);
    }
  };
  /** 这个词照「只有深浅的屏」那一套画吗：屏没有颜色，并且它落在跟内容一起量化的那一档。 */
  const shaped = (word: UxWord, feel_per_render_pixel?: number): boolean => { const g = switches.tier_group(word); return !!facts.shades && !!g && !PLAIN.includes(word) && (switches.tiers[g] === "auto" ? autoOf(g, feel_per_render_pixel) : switches.tiers[g]) === "pixelated_quantized"; };
  const few = facts.screen_short_side !== null && facts.screen_short_side < FEW_CELLS;
  const blinks = (word: UxWord): boolean => few && PICKED.includes(word) && shaped(word);
  const shapedAnswer = (q: UxQuery): UxAnswer => {
    const { dark, light } = facts.shades!, style = STYLES[`${q.word}/${q.part ?? q.primitive}`]!, blink = blinks(q.word), flip = q.phase === "flip", picked = PICKED.includes(q.word);
    const base = { occluded: style.occluded, pass: "after_quantize" as const, ...(style.layer !== undefined ? { layer: style.layer } : {}), ...(style.nudge !== undefined ? { nudge: style.nudge } : {}), ...(style.covers_holes ? { covers_holes: true } : {}) };
    const hot = q.state === "hot", ours = ["gizmo", "snap", "lock_axis"].includes(q.word);   // 把手这一组：黑的镶浅边，指着的反过来
    const ink = ours ? (hot ? light : dark) : light;
    switch (q.primitive) {
      case "face": return q.part ? { ...base, shape: "fill", color: ink, rim: true } : { ...base, shape: blink ? (flip ? "invert" : "none") : "dots", color: light, size_px: 1 };
      // 指着一份摆放的边不写粗细 = 一格；自带坐标的线写 1 = 一格
      case "line": return { ...base, shape: "solid", color: blink ? (flip ? light : dark) : ink, ...(style.size_px !== undefined ? { size_px: 1 } : {}), ...(blink ? {} : { rim: true }) };
      case "point": return blink ? { ...base, shape: "pixel_square", size_cells: POINT_CELLS, color: flip ? light : dark } : { ...base, shape: picked || !ours ? "hollow_square" : "pixel_square", size_cells: POINT_CELLS, color: dark, rim: true };
      case "solid": return style.shape === "plane" ? { ...base, shape: "plane", color: ink, rim: true } : { ...base, shape: "pixel_square", size_cells: SQUARE_CELLS, color: ink, rim: true };
      default: return { ...style, color: dark };
    }
  };
  return {
    blinks,
    key: JSON.stringify([facts, prefs.selection, switches.reveals_occluded, switches.tiers, TIERED.map(switches.tier_group)]), auto_tier: (css) => (facts.pixelated ? { gizmo: autoOf("gizmo", css), element: autoOf("element", css) } : null),
    answer(asked) {
      const ring = outlined(asked), q: UxQuery = ring ? { ...asked, primitive: "line" } : asked;   // 选中的面亮它那一圈边 = 照选中的边答，形状写 outline
      const style = STYLES[`${q.word}/${q.part ?? q.primitive}`];
      if (!style) throw new Error(`画风的函数没有答「${q.word}」的 ${q.part ?? q.primitive}（src/look/ux/answer.ts 的 STYLES）`);
      if (!ring && shaped(q.word, q.feel_per_render_pixel)) return shapedAnswer(q);
      const covers = q.primitive === "face" && (q.word === "selected" || q.word === "active" || q.word === "hover");
      const faint = (q.primitive === "line" || q.primitive === "point") && switches.reveals_occluded.includes(q.word) ? OCCLUDED_ALPHA[q.primitive] : null;
      const g = switches.tier_group(q.word), tier = g && switches.tiers[g], pass = !g || !tier ? style.pass : PASS[tier === "auto" ? autoOf(g, q.feel_per_render_pixel) : tier];
      const square = pass !== "after_screen" && (q.feel_per_render_pixel ?? 0) >= SQUARE_FROM && SQUARE_PARTS.includes(q.part);
      return { ...style, pass, color: facts.lit !== null && pass === "after_screen" && INK.includes(q.word) ? facts.lit : color(q, pass === "with_content" ? quantized : in_color), ...(covers ? { alpha: FACE_ALPHA } : {}), ...(square ? { shape: "pixel_square" as const, size_cells: SQUARE_CELLS } : {}), ...(ring ? { shape: "outline" as const } : {}), ...(faint !== null ? { occluded: "faint" as const, occluded_alpha: faint } : {}) };
    },
  };
}
