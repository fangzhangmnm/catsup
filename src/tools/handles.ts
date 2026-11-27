// src/tools/handles.ts —— 操纵手柄（大刀第四十二刀第 4 步）：哪一家把手、轴朝哪、按在哪个把手上、提示行怎么说、这一帧画什么。底座（base.ts）用它；工具只从 ctx.grip 读这一下的锁。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩从老的 src/editor/tools/mesh-handles.ts 原样搬（老文件不动），一条不改；去掉「变换」那一家（新的线没有那把工具，op / 等比块跟着去掉）。
// 手柄 = 锁轴 / 锁面的另一个入口（user 10-29、10-30；设计稿 ai-docs/20261027-gizmo-design.md）：
//   · 有选区才有；原点 = 选区的点的平均（世界）；轴 = 朝向（物件 = 这一层的坐标架、和 X / Y / Z 锁轴同一套 / 世界 / 法向 = 选中的面的法向当 Z，边 / 点 = 连着的面的平均）。
//   · 按在哪个把手上：屏距最近；中心 / 箭头 / 方块 / 平面块先比，都不在圈里才看环（handle-pick.ts）。
//   · 开没开、朝向：住工作台 tool_options 的 handles 组（几把工具共用）；读写都归底座。
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../lib/exact-math/vec3.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import { type AxisName, type XformGizmo, type XformHandle, type XformLayout, hitXformGizmo, planeAxes, xformGizmoGeom } from "../view/transform-gizmo.ts";
import { pickHandle } from "../view/handle-pick.ts";
import type { HandleDraw, HandlePart } from "../view/handle-aux.ts";
import { HIT_PX, XG_ARROW_PX, XG_CUBE_PX } from "../controller/feel.ts";
import { MICRO, applyM, invM, layerGeom, pointsOf, type M34 } from "./layer-points.ts";
import type { ToolCtx } from "./tool.ts";

/** 哪一家：移动 / 旋转 / 缩放 / 挤出（箭头 + 中心；把手做好了、第四十五刀才接工具）。 */
export type HandleFamily = "move" | "rotate" | "scale" | "pull";
/** 按下抓到的把手：axis = 只沿 / 绕这根（世界、单位长）；plane = 只在这个面里（它的法向）；两个都没有 = 中心（这把工具的默认做法）。say = 提示行里怎么说。 */
export interface Grip { readonly id: XformHandle | "mc"; readonly axis: Pt3 | null; readonly plane: Pt3 | null; readonly say: string }
export type Orient = "object" | "world" | "normal";
/** 这一刻的手柄（和相机无关的那一半）：哪一家、原点、三根轴、悬停 / 正抓着的那个。画的时候 handleDraw 按相机算像素尺寸。 */
export interface HandleFrame { readonly family: HandleFamily; readonly origin: Pt3; readonly axes: Readonly<Record<AxisName, Pt3>>; readonly hot: string | null }

/** 每一家有哪几样把手（设计稿 §1：移动 = 箭头、旋转 = 环、缩放 = 方头；中心 = 默认做法；平面块 = 在两根轴张成的面里，移动和缩放都有）。 */
const PARTS: Readonly<Record<HandleFamily, readonly HandlePart[]>> = {
  move: ["arrows", "planes", "center"],
  rotate: ["rings", "center"],
  scale: ["cubes", "planes", "center"],
  pull: ["arrows", "center"],
};
const PART_OF = (h: XformHandle): HandlePart => (h[0] === "m" ? "arrows" : h[0] === "r" ? "rings" : h[0] === "p" ? "planes" : "cubes");
/** 缩放没有箭头：方块挪到箭头尖那里、杆从环外画到方块（= 方头箭头）；不挤在中心旁边，手指也分得开。 */
const LAYOUT: Readonly<Record<HandleFamily, XformLayout>> = { move: {}, rotate: {}, scale: { cubePx: XG_ARROW_PX - XG_CUBE_PX }, pull: {} };
const CENTER_SAY: Readonly<Record<HandleFamily, string>> = { move: "中心 = 随手拖", rotate: "中心 = 绕视线转", scale: "中心 = 等比缩放", pull: "中心 = 换一种拖法" };
/** 朝向的轮换顺序（点第二下以后每点一下换一个）。 */
const ORIENTS: readonly Orient[] = ["object", "world", "normal"];
const ORIENT_SAY: Readonly<Record<Orient, string>> = { object: "物件（这个网格体自己的轴）", world: "世界", normal: "法向（选中的东西的法向 = Z）" };   // 第四十四刀开头：老的那句「选中的面朝外」只对面说得通，选边 / 点时法向 = 连着的面的平均（axesOf）
const WORLD = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } as const;
const ZUP = { x: 0, y: 0, z: 1 };

/** 这一刻的手柄：有选区才有（开没开归底座问）。原点 = 选区的点的平均（世界）；轴 = 朝向。 */
export function gizmoOf(ctx: ToolCtx, orient: Orient): XformGizmo | null {
  const G = layerGeom(ctx), sel = ctx.selection;
  if (!G || !(sel.point.length || sel.edge.length || sel.face.length)) return null;
  const rows = pointsOf(ctx, G.layer, sel);
  if (!rows.length) return null;
  const P = ctx.reader.table(G.layer, "point")!.column("position");
  let c = { x: 0, y: 0, z: 0 };
  for (const r of rows) c = add3(c, { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO });
  return { origin: applyM(G.M, scale3(c, 1 / rows.length)), axes: axesOf(ctx, G.layer, G.M, rows, orient) };
}
/** 三根轴（世界、单位长、右手系）。物件 = 这一层的坐标架；法向 = 选中的面的法向当 Z（边 / 点 = 连着的面的平均），X 取物件 X 去掉法向那一份。 */
function axesOf(ctx: ToolCtx, layer: string, M: M34, rows: readonly number[], orient: Orient): Readonly<Record<AxisName, Pt3>> {
  const F = ctx.world().frame, obj = { x: normalize3(F.x), y: normalize3(F.y), z: normalize3(F.z) };
  if (orient === "world") return WORLD;
  if (orient !== "normal") return obj;
  const m = readMesh(meshTablesOf(ctx.reader, layer));
  if (m.kind !== "mesh") return obj;
  const P = ctx.reader.table(layer, "point")!.column("position"), CP = ctx.reader.table(layer, "corner")!.column("point"), Minv = invM(M);
  const toWorld = (n: Pt3): Pt3 => normalize3({ x: Minv[0] * n.x + Minv[4] * n.y + Minv[8] * n.z, y: Minv[1] * n.x + Minv[5] * n.y + Minv[9] * n.z, z: Minv[2] * n.x + Minv[6] * n.y + Minv[10] * n.z });   // 法向 = 逆的转置
  const faceNormal = (f: number): Pt3 => {   // 环的 Newell 法向（本地，单位长；面积是零 = +Z，同老的内核）
    let x = 0, y = 0, z = 0;
    const s = m.rings.start[f], e = m.rings.start[f + 1], pt = (j: number) => { const r = CP[m.rings.corners[j]]; return { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO }; };
    for (let j = s; j < e; j++) { const a = pt(j), b = pt(j + 1 < e ? j + 1 : s); x += (a.y - b.y) * (a.z + b.z); y += (a.z - b.z) * (a.x + b.x); z += (a.x - b.x) * (a.y + b.y); }
    const l = Math.hypot(x, y, z); return l > 0 ? { x: x / l, y: y / l, z: z / l } : ZUP;
  };
  const faces = ctx.selection.face, nf = m.rings.start.length - 1;
  let n = { x: 0, y: 0, z: 0 };
  if (faces.length) for (const f of faces) n = add3(n, toWorld(faceNormal(f)));
  else {   // 点 / 边：每个点 = 连着它的面的法向之和（老的 extrudeNormalDirs 点那一支），归一（抵消 = +Z）
    const want = new Set(rows), acc = new Map<number, Pt3>();
    for (let f = 0; f < nf; f++) {
      const seen = new Set<number>();
      for (let j = m.rings.start[f]; j < m.rings.start[f + 1]; j++) { const r = CP[m.rings.corners[j]]; if (want.has(r) && !seen.has(r)) { seen.add(r); acc.set(r, add3(acc.get(r) ?? { x: 0, y: 0, z: 0 }, faceNormal(f))); } }
    }
    for (const r of rows) { const d = acc.get(r), l = d ? len3(d) : 0; n = add3(n, toWorld(d && l > 1e-12 ? scale3(d, 1 / l) : ZUP)); }
  }
  if (len3(n) < 1e-9) return obj;   // 法向互相抵消（选了一圈朝外的面）= 没有法向可言，退回物件
  n = normalize3(n);
  let x = sub3(obj.x, scale3(n, dot3(obj.x, n)));
  if (len3(x) < 1e-6) x = sub3(obj.y, scale3(n, dot3(obj.y, n)));
  x = normalize3(x);
  return { x, y: cross3(n, x), z: n };
}

/** 按下处抓到哪个把手（屏距最近；中心 / 箭头 / 方块 / 平面块先比，都不在圈里才看环）；没抓到 = null。 */
export function gripAt(g: XformGizmo, family: HandleFamily, pf: PointerFrame, vp: Viewport, sx: number, sy: number): Grip | null {
  const parts = PARTS[family], pts: { id: XformHandle | "mc"; d: number; z: number }[] = [], rings: typeof pts = [];
  const q = pf.project?.(g.origin, vp);
  if (q) pts.push({ id: "mc", d: Math.hypot(q.x - sx, q.y - sy), z: -1 });
  for (const c of hitXformGizmo(g, pf, vp, sx, sy, LAYOUT[family])) if (parts.includes(PART_OF(c.handle))) (c.handle[0] === "r" ? rings : pts).push({ id: c.handle, d: c.d, z: c.z });
  const hit = pf.eps?.(vp).hit ?? HIT_PX, i = pickHandle(pts, hit), j = i < 0 ? pickHandle(rings, hit) : -1;
  const p = i >= 0 ? pts[i] : j >= 0 ? rings[j] : null;
  if (!p) return null;
  if (p.id === "mc") return { id: "mc", axis: null, plane: null, say: CENTER_SAY[family] };
  if (p.id[0] === "p") { const { a, b, n } = planeAxes(p.id); return { id: p.id, axis: null, plane: g.axes[n], say: `在 ${a.toUpperCase()}${b.toUpperCase()} 面里` }; }
  const ax = p.id[1] as AxisName;
  return { id: p.id, axis: g.axes[ax], plane: null, say: `${p.id[0] === "r" ? "绕" : "沿"} ${ax.toUpperCase()} 轴` };
}
/** 下一个朝向（物件 → 世界 → 法向 → 物件）和提示行那一句。 */
export function nextOrient(cur: string): { orient: Orient; say: string } {
  const next = ORIENTS[(ORIENTS.indexOf(cur as Orient) + 1) % ORIENTS.length];
  return { orient: next, say: `手柄朝向：${ORIENT_SAY[next]}（再点一下换下一个；右下「朝向」直接选）` };
}
/** 手柄刚出来时提示行那一句。 */
export function handlesSay(family: HandleFamily): string {
  const tail = "；再点一下 = 换朝向，点空处收起";
  return family === "move" ? `手柄：拖箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 随手拖${tail}`
    : family === "rotate" ? `手柄：拖哪个环 = 绕哪根轴转、拖中心 = 绕视线转${tail}`
      : family === "scale" ? `手柄：拖方头箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 等比${tail}`
        : `手柄：拖箭头 = 沿那根轴挤、拖中心 = 换一种拖法（面 = 随手拖、边 / 点 = 沿各自的垂直方向）${tail}`;
}
/** 点了别处、手柄收起之后，还有选区时提示行那一句。 */
export const TAP_SAY = "选中了；再点一下选中的东西 = 出手柄（快速点两下 = 双击，那是另一回事）";
/** 这一帧画什么：按相机算像素尺寸（xformGizmoGeom），带上这一家画哪几样。 */
export function handleDraw(h: HandleFrame, pf: PointerFrame, vp: Viewport): HandleDraw {
  return { ...xformGizmoGeom({ origin: h.origin, axes: h.axes }, pf, vp, LAYOUT[h.family]), hot: h.hot, uniform: null, parts: PARTS[h.family] };
}
