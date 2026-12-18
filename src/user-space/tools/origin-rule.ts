// src/user-space/tools/origin-rule.ts —— 新东西的原点摆在哪：水平、竖直两格，互不相干（导入工单第二节第 11 条；第一期第 4 刀，2026-12-18 Claude Opus 5.5）。
// user 12-17：「底对齐、水平居中 这两个正交」「嗯对和这个对齐，用一个规则就行」「导模型也是有用原点 底对齐 xz居中等不同选项」。
// 一份规则，三处用：分离成同级的马后炮（hierarchy-items.ts）、做成组件的「底面中间」「中间」两档（同一个文件，照这里算）、图片平面（image-import-step.ts）；以后导模型照用。
//
// 规则：东西有自己原来的坐标（来源的坐标架：分离出来的那一块 = 原来那个物体的坐标；一张图 = 像素的原点，左上角），叫的人把它的点交进来（在那个坐标架里），交「朝上的是哪根轴」。
//   · 水平（朝上那根轴之外的两根）：照原来的 = 原来坐标的 0；居中 = 包围盒的中间。
//   · 竖直（朝上那根轴）：照原来的 = 原来坐标的 0；底 = 包围盒的最低处；中 = 包围盒的中间。
// 交回原点在那个坐标架里的位置。轴不转（只挪位置）。没有点 = 只有「照原来的」算得出，别的两档当成照原来的。
import type { EnumOption } from "../../controller/tool-options.ts";

export type OriginHorizontal = "keep" | "center";
export type OriginVertical = "keep" | "bottom" | "middle";
export const ORIGIN_HORIZONTALS: readonly OriginHorizontal[] = ["keep", "center"];
export const ORIGIN_VERTICALS: readonly OriginVertical[] = ["keep", "bottom", "middle"];

/** 原点在来源的坐标架里的位置。points = 来源的坐标里的点；up = 朝上的那根轴（0 = x、1 = y、2 = z）。 */
export function originBy(points: readonly (readonly number[])[], up: 0 | 1 | 2, h: OriginHorizontal, v: OriginVertical): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  if (!points.length) return out;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  for (let k = 0; k < 3; k++) {
    if (k === up) out[k] = v === "bottom" ? lo[k] : v === "middle" ? (lo[k] + hi[k]) / 2 : 0;
    else out[k] = h === "center" ? (lo[k] + hi[k]) / 2 : 0;
  }
  return out;
}

/** 马后炮、弹窗里的两格（声明照这一份，几处一样）。keepLabel = 「照原来的」这一处叫什么（分离成同级 = 跟原来的物体；图片 = 照图的左上角）。 */
export function originHorizontalOption(def: OriginHorizontal, keepLabel: string): EnumOption {
  return { kind: "enum", label: "原点 · 水平", control: { name: "icon_select" }, def, scope: "session", pinned: "bar",
    values: [{ id: "keep", label: keepLabel, icon: "axes" }, { id: "center", label: "居中", icon: "pivot-center" }] };
}
export function originVerticalOption(def: OriginVertical, keepLabel: string): EnumOption {
  return { kind: "enum", label: "原点 · 竖直", control: { name: "icon_select" }, def, scope: "session", pinned: "bar",
    values: [{ id: "keep", label: keepLabel, icon: "axes" }, { id: "bottom", label: "底", icon: "pivot-bottom" }, { id: "middle", label: "中", icon: "pivot-center" }] };
}
export const asOriginHorizontal = (x: unknown): OriginHorizontal => (x === "center" ? "center" : "keep");
export const asOriginVertical = (x: unknown): OriginVertical => (x === "bottom" || x === "middle" ? x : "keep");
