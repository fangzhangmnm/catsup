// src/view/handle-aux.ts —— 把操纵手柄交给画风：每样零件一个词（gizmo）加零件名、哪根轴、指着没有（画风和 UX 之间的接口，src/look/ux/words.ts；接口工单第 3 刀，2026-12-16）。只认手柄，不认老的 ViewState。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十二刀「操纵手柄」第 3 步；施工单 ai-docs/20261121-big-knife-workorder.md 那一节）。
// 内容从老的两处原样合过来（老文件不动）：src/editor/overlay-lines.ts「变换 gizmo 的线」（三根箭杆 + 三个环）、
//   src/editor/overlay.ts「变换 gizmo 的实心小件」（箭头锥 / 轴上缩放块 / 等比块 / 中心点 / 平面片）。id、角色、颜色角色、比例一字不改；
//   三根轴各说自己是哪根轴，悬停 / 拖着的那个说 hot；颜色、线宽、深度、叠放次序都归画风表那一行，这里不写。
import type { Pt3 } from "../utilities/exact-math/vec3.ts";
import { hypot } from "../utilities/exact-math/index.ts";
import type { UxItem, UxTone, UxWhich } from "../look/ux/words.ts";
import { planeCenterOf, planeRingPoints, ringPoints, screenRingPoints, sidesOf, slideArrowSegs, splitArrowSegs, splitWedges, uniformCenter, type XformGizmoGeom } from "./transform-gizmo.ts";

/** 手柄的几样东西：不给 parts = 全画移动箭头 + 旋转环 + 缩放块 + 平面片 + 中心；视线环、等比块（2026-11-30）只有点名要的那一家画。 */
/** normalArrow = 只有一根箭头，沿把手的 Z（工具把法向放在 Z 上），用法向的颜色（挤出那一家：建议的拖动方向）。 */
/** dragRing = 只有一圈环，躺在把手的 X、Y 平面里（Z = 法向）、和选区一样大，抓住往里、往外拖（插入那一家；user 2026-12-03「插入的环能不能和选区一样大而且是3d的」）。 */
/** slideArrows = 圆圈加号两边沿 ±X 的两根箭头（环切：拖 = 沿边滑）。 */
export type HandlePart = "arrows" | "normalArrow" | "slideArrows" | "dragRing" | "rings" | "viewRing" | "uniform" | "cubes" | "planes" | "center";
/** 这一帧要画的手柄：几何（transform-gizmo.ts xformGizmoGeom 的输出）+ 悬停 / 拖着的那一个 + 画哪几样。 */
export interface HandleDraw extends XformGizmoGeom {
  readonly hot: string | null;
  readonly parts?: readonly HandlePart[];
  /** 中心画成什么：不写 = 一个小方点；plus = 圆圈里一个加号（面朝相机；这副把手拖下去会多出一份：复制。user 2026-12-02「把中心那个黑点画成加号 同意，或者圆圈加号」）。 */
  readonly center?: "plus";
  /** 只有一种拖法的把手（不分三根轴）：画成橙、指着变黄（颜色的意思见画风的色板）。 */
  readonly single?: true;
  /** 分开那一家：几根箭头的方向（世界）。 */
  readonly splitDirs?: readonly Pt3[];
  /** 分开那一家：给了 = 每个方向一块实心楔子，底边沿它；没有 = 圆锥头的箭头。 */
  readonly splitWedgeAlong?: Pt3;
  /** dragRing 那一圈环的半径（世界长度）：环躺在 X、Y 张成的平面里。 */
  readonly dragRadius?: number;
}

/** 中心的圆圈加号：圆的半径是小方块半边长的几倍；加号的臂伸到圆的几成。 */
const PLUS_RING = 3.4, PLUS_ARM = 0.55;
/** 法向箭头的锥长是小方块半边长的几倍。 */
const NORMAL_CONE = 4;
/** 把手上的一样东西的限定和状态：哪根轴（single = 只有一种拖法的把手，不分轴；uniform = 等比；view = 视线环；center = 中心）、指着或者拖着没有。
 *  什么颜色由画风的函数答（src/look/ux/answer.ts；接口工单第 3 刀，2026-12-16）：这里不写颜色的名字。 */
const tone = (which: UxWhich, hot: boolean): UxTone => (hot ? { which, state: "hot" } : { which });
const tk = (t: UxTone): string => `${t.which}${t.state === "hot" ? "!" : ""}`;
const r6 = (p: Pt3): string => `${p.x.toFixed(6)},${p.y.toFixed(6)},${p.z.toFixed(6)}`;

export function handleAux(xg: HandleDraw): UxItem[] {
  const out: UxItem[] = [];
  const has = (p: HandlePart): boolean => !xg.parts || xg.parts.includes(p);
  const at = (d: Pt3, t: number): Pt3 => ({ x: xg.origin.x + d.x * t, y: xg.origin.y + d.y * t, z: xg.origin.z + d.z * t });
  // ---- 线：三根箭杆 + 三个环 ----
  const pos: number[] = [], col: UxTone[] = [], rpos: number[] = [], rcol: UxTone[] = [];   // 环单独一份：零件不一样（ring），画风答得比箭杆细（2026-11-30）
  const push = (a: Pt3, b: Pt3, c: UxTone): void => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z); col.push(c); };
  const pushRing = (a: Pt3, b: Pt3, c: UxTone): void => { rpos.push(a.x, a.y, a.z, b.x, b.y, b.z); rcol.push(c); };
  for (const ax of ["x", "y", "z"] as const) {
    const d = xg.axes[ax];
    const hm = tone(ax, xg.hot === `m${ax}`), hr = tone(ax, xg.hot === `r${ax}`);
    if (has("arrows")) for (const sg of sidesOf(xg)) push(at(d, sg * xg.start), at(d, sg * (xg.arrow - (xg.arrow - xg.start) * 0.32)), hm);   // 箭杆（mirror = 两头）；箭头 = 实心锥（下面的标记）
    else if (ax === "z" && xg.parts?.includes("normalArrow")) push(at(d, xg.start), at(d, xg.arrow - xg.cubeHalf * NORMAL_CONE), tone("single", xg.hot === "mz"));
    else if (xg.parts?.includes("cubes")) for (const sg of sidesOf(xg)) push(at(d, sg * xg.start), at(d, sg * (xg.cube - xg.cubeHalf)), tone(ax, xg.hot === `s${ax}`));   // 没箭头的缩放手柄：方头箭头的杆
    if (has("rings")) { const R = ringPoints(xg, ax); for (let i = 0; i + 1 < R.length; i++) pushRing(R[i], R[i + 1], hr); }   // 朝镜头的半圈（正对镜头时整圈），和拾取同一份点
  }
  const screenRing = (radius: number, c: UxTone): void => { const R = screenRingPoints(xg, radius); for (let i = 0; i + 1 < R.length; i++) pushRing(R[i], R[i + 1], c); };
  if (xg.parts?.includes("dragRing")) { const R = planeRingPoints(xg, xg.dragRadius ?? xg.ring), c = tone("single", xg.hot === "rv"); for (let i = 0; i + 1 < R.length; i++) push(R[i], R[i + 1], c); }   // 可以拖的环：用箭杆那一种线（比旋转环粗）
  if (xg.parts?.includes("viewRing")) screenRing(xg.ring, tone("view", xg.hot === "rv"));   // 视线环：和三个旋转环一样大
  if (has("center") && xg.center === "plus") {   // 圆圈里一个加号：圆和两根短线都在过中心、面朝相机的平面里，用箭杆那一种线
    const c = tone(xg.single ? "single" : "center", xg.hot === "mc"), r = xg.cubeHalf * PLUS_RING, R = screenRingPoints(xg, r), q = (R.length - 1) / 4, o = xg.origin;
    const cpos: number[] = [], seg = (a: Pt3, b: Pt3): void => { cpos.push(a.x, a.y, a.z, b.x, b.y, b.z); };
    for (let i = 0; i + 1 < R.length; i++) seg(R[i], R[i + 1]);
    const arm = (p: Pt3): Pt3 => ({ x: o.x + (p.x - o.x) * PLUS_ARM, y: o.y + (p.y - o.y) * PLUS_ARM, z: o.z + (p.z - o.z) * PLUS_ARM });
    seg(arm(R[0]), arm(R[2 * q])); seg(arm(R[q]), arm(R[3 * q]));
    out.push({ geometry: "lines", word: "gizmo", part: "center_mark", id: "xformCenterMark", key: `${r6(o)}/${r6(xg.view)}/${xg.arrow.toExponential(3)}/${tk(c)}`, positions: cpos, tone: c });   // 单独一组线：压在把手的小件上面（等比块落在中心上时不被盖住）
  }
  const key = `${xg.center ?? ""}/${r6(xg.origin)}/${r6(xg.axes.x)}/${r6(xg.axes.y)}/${r6(xg.axes.z)}/${xg.arrow.toExponential(3)}/${xg.parts?.includes("viewRing") ? r6(xg.view) : "-"}/${xg.dragRadius?.toExponential(4) ?? ""}/${xg.hot ?? ""}/${xg.parts?.join(",") ?? "*"}`;
  if (pos.length) out.push({ geometry: "lines", word: "gizmo", part: "shaft", id: "xformGizmo", key, positions: pos, tones: col });
  if (rpos.length) out.push({ geometry: "lines", word: "gizmo", part: "ring", id: "xformRing", key, positions: rpos, tones: rcol });
  // ---- 实心小件：箭头锥（尖在 arrow，长 = 箭头段的 32%，粗 = 长的 0.36）----
  const onlyNormal = !has("arrows") && !!xg.parts?.includes("normalArrow");
  if (has("arrows") || onlyNormal) {
    const hl = onlyNormal ? xg.cubeHalf * NORMAL_CONE : (xg.arrow - xg.start) * 0.32;   // 法向那一根的杆从中心起、很长：箭头的锥照小方块的大小定，不照杆长
    for (const ax of onlyNormal ? (["z"] as const) : (["x", "y", "z"] as const)) for (const sg of onlyNormal ? ([1] as const) : sidesOf(xg)) {
      const d = { x: xg.axes[ax].x * sg, y: xg.axes[ax].y * sg, z: xg.axes[ax].z * sg }, mid = xg.arrow - hl / 2;
      out.push({ geometry: "solid", word: "gizmo", part: "arrow_head", id: `xgCone${ax}${sg < 0 ? "-" : ""}`, at: at(d, mid), size: { x: hl * 0.36, y: hl, z: hl * 0.36 }, tone: tone(onlyNormal ? "single" : ax, xg.hot === `m${ax}`), orient: { kind: "upTo", dir: d } });
    }
  }
  if (xg.splitDirs?.length && xg.splitWedgeAlong) {   // 分开的楔子（倒角）：每边一块实心三角，平躺在那一边的面上、底边沿边、尖朝外；抓着那一下整组变黄
    const c = tone("single", xg.hot === "mx");
    splitWedges(xg, xg.splitDirs, xg.splitWedgeAlong).forEach(([l, r, tip], i) => {
      out.push({ geometry: "faces", word: "gizmo", part: "flat_arrow_head", id: `xgWedge${i}`, key: `${r6(l)}/${r6(r)}/${r6(tip)}/${tk(c)}`, positions: [l.x, l.y, l.z, r.x, r.y, r.z, tip.x, tip.y, tip.z], tone: c });
    });
  } else if (xg.splitDirs?.length) {   // 分开的几根箭头（倒点）：杆 + 锥，抓着那一下整组变黄
    const c = tone("single", xg.hot === "mx"), hl = xg.cubeHalf * NORMAL_CONE, spos: number[] = [];
    splitArrowSegs(xg, xg.splitDirs).forEach(([a, b, d], i) => {
      const e = { x: b.x - d.x * hl, y: b.y - d.y * hl, z: b.z - d.z * hl };
      spos.push(a.x, a.y, a.z, e.x, e.y, e.z);
      out.push({ geometry: "solid", word: "gizmo", part: "arrow_head", id: `xgSplit${i}`, at: { x: b.x - d.x * hl / 2, y: b.y - d.y * hl / 2, z: b.z - d.z * hl / 2 }, size: { x: hl * 0.36, y: hl, z: hl * 0.36 }, tone: c, orient: { kind: "upTo", dir: d } });
    });
    out.push({ geometry: "lines", word: "gizmo", part: "shaft", id: "xformSplit", key: `${r6(xg.origin)}/${xg.splitDirs.map(r6).join(";")}/${xg.arrow.toExponential(3)}/${tk(c)}`, positions: spos, tone: c });
  }
  if (xg.parts?.includes("slideArrows")) {   // 圆圈加号两边的滑动箭头：杆 + 锥，悬停 / 抓着的变橙
    const c = tone("single", xg.hot === "mx"), hl = xg.cubeHalf * NORMAL_CONE, spos: number[] = [];
    slideArrowSegs(xg).forEach(([a, b], i) => {
      const L = hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1, d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L, z: (b.z - a.z) / L }, e = { x: b.x - d.x * hl, y: b.y - d.y * hl, z: b.z - d.z * hl };
      spos.push(a.x, a.y, a.z, e.x, e.y, e.z);
      out.push({ geometry: "solid", word: "gizmo", part: "arrow_head", id: `xgSlide${i}`, at: { x: b.x - d.x * hl / 2, y: b.y - d.y * hl / 2, z: b.z - d.z * hl / 2 }, size: { x: hl * 0.36, y: hl, z: hl * 0.36 }, tone: c, orient: { kind: "upTo", dir: d } });
    });
    out.push({ geometry: "lines", word: "gizmo", part: "shaft", id: "xformSlide", key: `${r6(xg.origin)}/${r6(xg.axes.x)}/${xg.arrow.toExponential(3)}/${tk(c)}`, positions: spos, tone: c });
  }
  // ---- 轴上缩放块 / 等比块 / 中心点 ----
  const basis = { kind: "basis", x: xg.axes.x, y: xg.axes.y, z: xg.axes.z } as const;
  const cube = (id: string, part: "scale_handle" | "center", c: Pt3, size: number, t: UxTone): void => { out.push({ geometry: "solid", word: "gizmo", part, id, at: c, size, tone: t, orient: basis }); };
  if (has("cubes")) for (const ax of ["x", "y", "z"] as const) for (const sg of sidesOf(xg)) cube(`xgCube${ax}${sg < 0 ? "-" : ""}`, "scale_handle", at(xg.axes[ax], sg * xg.cube), xg.cubeHalf * 2, tone(ax, xg.hot === `s${ax}`));   // mirror = 两头
  if (xg.parts?.includes("uniform")) cube("xgCubeU", "scale_handle", uniformCenter(xg), xg.cubeHalf * 2.4, tone("uniform", xg.hot === "su"));   // 等比块：视线环外面、朝镜头那一角的方向，黄
  if (has("center") && xg.center !== "plus") cube("xgCenter", "center", xg.origin, xg.cubeHalf * 2.2, tone(xg.single ? "single" : "center", xg.hot === "mc"));
  // ---- 平面片：铺在两根轴张成的面里，颜色 = 垂直于它的那根轴（Blender 同款）；每个面一片，在朝相机的那个象限（xg.planeSide）----
  if (has("planes")) {
    for (const [h, a, b, n] of [["pxy", "x", "y", "z"], ["pyz", "y", "z", "x"], ["pxz", "x", "z", "y"]] as const) {
      const A = xg.axes[a], B = xg.axes[b];
      const cr = { x: A.y * B.z - A.z * B.y, y: A.z * B.x - A.x * B.z, z: A.x * B.y - A.y * B.x };
      out.push({ geometry: "solid", word: "gizmo", part: "plane_handle", id: `xgPlane${h}`, at: planeCenterOf(xg, h), size: { x: xg.planeHalf * 2, y: xg.planeHalf * 2, z: 1 }, tone: tone(n, xg.hot === h), orient: { kind: "basis", x: A, y: B, z: cr } });   // 在 planeSide 那个象限（朝相机），和拾取同一份中心
    }
  }
  return out;
}
