// look/render-strategies.ts —— 渲染策略的表：画风里「渲染」那一节的预设，一个渲染策略一起填两格——面的着色、线（画哪些边 × 怎么画）。
// created 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 82 件）。词 = 用语规范 G22–G26；规则 = ai-docs/talks/20261215-material-render-epoch-environment-vs-rendering.md 开头「现在的理解」。
// 和环境预设、屏幕预设同一个做法：文件里存名字（StoredLook.render_strategy），这两格文件里不写 = 跟它；改这张表里的一格（今天二阶、明天无明暗）= 点名它的画风、跟着它的老文件一起变。
// 引擎不认识渲染策略：交给引擎之前在 src/look/stored.ts 填满。
// 以后归这一节、还没搬来的：阴影（第 87 件）、边缘硬不硬和贴图一格一格（第 91 件）、一件一色和显示贴图（第 88 件；现在还由画风模板自己填在表面那一格）。
// 线配哪一种的指导意见（不是硬规则，user 12-15「就是规则是没明暗就有结构线，nds是模仿硬件渲染所以有明暗，没结构线」）：没明暗 = 轮廓 + 结构线；有明暗 = 只画轮廓。
// 前三个是 user 定的渲染策略；后面的是从现有画风的叶子收来的（值一个没改，名字只描述它画成什么样）。哪片画风改用哪一个 = 第 83 件；还等 user 定的几片定完之后，没有画风点名的几个（现在是 cutout、black_outline、smooth_outline）可以删。
import { ENGINE_PLAIN_LOOK, type LookShading } from "./render-engine.ts";
import type { StoredLine } from "./stored.ts";

/** 一个渲染策略填的两格（和 RENDER_BLOCKS 一一对上）。 */
export interface RenderFill { readonly shading: LookShading; readonly line: StoredLine }
/** 渲染策略填的几格（文件里的键）。 */
export const RENDER_BLOCKS = ["shading", "line"] as const;

const SHADELESS: LookShading = { kind: "shadeless" };
/** 正反两面一样亮的平滑明暗（建模时的看法）。 */
const TWO_SIDED = ENGINE_PLAIN_LOOK.shading;
const smooth = (contrast: number, shadow_tint: string): LookShading => ({ kind: "fixed_function", falloff: "half_lambert", contrast, shadow_tint });
/** 像素描边、一个固定的颜色：描在物体边界里面那一圈。 */
const outline = (edges: "silhouette" | "silhouette_structure", color: string): StoredLine => ({ edges, edge_style: { kind: "pixel_outline", side: "inside", color, follow_base: 0, shade: 1, dark_side: false, inner: true } });
const NO_LINE: StoredLine = { edges: "none", edge_style: { kind: "line_art" } };

export const RENDER_STRATEGIES: readonly { readonly id: string; readonly name: string; readonly note: string; readonly fill: RenderFill }[] = [
  { id: "full", name: "全量渲染", note: "照材质设定的画：天光、太阳、高光都算；不画线", fill: { shading: { kind: "standard" }, line: NO_LINE } },
  // 下面两个的数是 tentative 的（Claude Opus 5.5 填的，user 看着调）。像素画三渲二 2026-12-16 起 GB、GBA、方块机、卡西欧、1602、12864、OLED、Nokia 5110 点名（第 83 件）；预渲染 sprite 还没有画风点名
  { id: "pixel_art", name: "像素画三渲二", note: "用 3D 冒充人手点出来的像素画：明暗只有亮面和影子两档、硬边；只描轮廓", fill: {
    shading: { kind: "quantized", bands: 2, soft: 0, contrast: 1, shadow_tint: "#9a9a9a" }, line: outline("silhouette", "#000000") } },
  { id: "prerendered_sprite", name: "预渲染 sprite", note: "像用老的三维软件渲一张图、缩小了当 sprite：平滑的明暗，不画线", fill: { shading: smooth(1, "#5a5a5a"), line: NO_LINE } },
  // ---- 从现有画风的叶子收来的 ----
  { id: "line_art", name: "线稿", note: "正反两面一样亮的平滑明暗 + 深灰的线，画轮廓和结构线（建模时的默认看法）", fill: { shading: TWO_SIDED, line: ENGINE_PLAIN_LOOK.line } },
  { id: "line_art_black", name: "线稿 · 黑线", note: "同线稿，线是纯黑的（文曲星彩屏用的）", fill: { shading: TWO_SIDED, line: { edges: "silhouette_structure", edge_style: { kind: "line_art", color: "#000000" } } } },
  { id: "pixel_outline", name: "无明暗 · 底色描边", note: "无明暗；轮廓和结构线描一格，颜色 = 旁边的底色压暗", fill: { shading: SHADELESS,
    line: { edges: "silhouette_structure", edge_style: { kind: "pixel_outline", side: "inside", color: "#1b1b1b", follow_base: 1, shade: 0.25, dark_side: true, inner: true } } } },   // inside：线稿画着，描边和它合成一条
  { id: "ink_outline", name: "无明暗 · 墨色描边", note: "无明暗；轮廓和结构线描一格墨色（1-bit 线稿用的）", fill: { shading: SHADELESS, line: outline("silhouette_structure", "#111111") } },
  { id: "black_outline", name: "无明暗 · 黑描边", note: "无明暗；轮廓和结构线描一格纯黑（卡西欧那一类单色小屏以前用的）", fill: { shading: SHADELESS, line: outline("silhouette_structure", "#000000") } },
  { id: "black_silhouette", name: "无明暗 · 黑外框", note: "无明暗；只描轮廓、纯黑一格（LowRez64、像素描边、VFD 用的；user 12-16 看九格图选的）", fill: { shading: SHADELESS, line: outline("silhouette", "#000000") } },
  { id: "flat_line_art", name: "无明暗 · 线稿", note: "无明暗；轮廓和结构线画深灰的线（VFD 以前用的）", fill: { shading: SHADELESS, line: { edges: "silhouette_structure", edge_style: { kind: "line_art" } } } },
  { id: "cutout", name: "无明暗 · 不画线", note: "无明暗、不画线，只剩一整块颜色（俄罗斯方块机以前用的）", fill: { shading: SHADELESS, line: NO_LINE } },
  { id: "smooth_outline", name: "平滑 · 黑描边", note: "背着灯的一面明显变暗的平滑明暗；只描轮廓、纯黑（NDS 用的）", fill: { shading: smooth(0.9, "#5a5a5a"), line: outline("silhouette", "#000000") } },
  // 影子的偏色是纯白 = 乘上去不变，所以明暗强度 0.6 在画面上看不出来；值照 NDS 以前的原样搬（这一件不改样子），要不要给它真的明暗 = 第 83 件
  { id: "pale_smooth_outline", name: "平滑 · 深灰描边", note: "影子的偏色是纯白，所以画面上看不出明暗；只描轮廓、深灰（NDS 以前用的）", fill: { shading: smooth(0.6, "#ffffff"), line: outline("silhouette", "#1b1b1b") } },
  { id: "tinted_smooth", name: "平滑 · 影子带紫", note: "浅的平滑明暗、影子偏紫；不画线（剪纸用的）", fill: { shading: smooth(0.4, "#a7859c"), line: NO_LINE } },
  { id: "glow_line", name: "发光的线", note: "面只有表面自己写的底色；轮廓和结构线是发光的青色（CRT Tron 用的）", fill: { shading: { kind: "rim", shade: 0, rim: 0, rim_power: 3, rim_color: "#3fe6ff" },
    line: { edges: "silhouette_structure", edge_style: { kind: "glow", color: "#3fe6ff", core: 0.45, width_px: 1, profile: 1.3, hidden: 0.12 } } } },
];
export const renderFill = (id: string): RenderFill | null => RENDER_STRATEGIES.find((r) => r.id === id)?.fill ?? null;
export const renderStrategyName = (id: string): string => RENDER_STRATEGIES.find((r) => r.id === id)?.name ?? id;
