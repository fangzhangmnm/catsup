// src/freeform/tools/handle-gizmo.ts —— 自由建模的手柄原点和三根轴（读网格的那一半）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀 ④ 后一半；统筹定「甲」）：从 src/user-space/tools/handles.ts 原样搬来（gizmoOf / axesOf），
//   底座那一半（画、抓把手）留在 src/user-space/tools/handles.ts，不再读网格。挪 / 转 / 缩三把工具的 handles.gizmo 就是这里的 freeformGizmo。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：读网格经底座的读（meshViewOf），面的法向问中层的 faceNormal，点连着哪些面问 facesOfPoint（不再扫整张面表）。
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { faceNormal as newellOf } from "../kernel/face-geometry.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import type { HandleGizmo, Orient } from "../../user-space/tools/handles.ts";
import type { PointerSample, ToolCtx } from "../../user-space/tools/tool.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { applyM, invM, layerGeom, pointsOf, type M34 } from "./layer-points.ts";

const WORLD = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } as const;
const ZUP = { x: 0, y: 0, z: 1 };

/** 这一刻的手柄：有选区才有（开没开归底座问）。原点 = 选区的点的平均（世界）；轴 = 朝向。
 *  选区只有一个点 = 只给「挪」：转和缩绕的就是这个点，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。 */
export function freeformGizmo(ctx: ToolCtx, orient: Orient): HandleGizmo | null {
  const G = layerGeom(ctx), sel = ctx.selection;
  if (!G || !(sel.point.length || sel.edge.length || sel.face.length)) return null;
  const rows = pointsOf(ctx, G.layer, sel);
  if (!rows.length) return null;
  const P = ctx.reader.table(G.layer, "point")!.column("position");
  const MICRO = pointPositionPerMeterOf(ctx.reader, G.layer);
  let c = { x: 0, y: 0, z: 0 };
  for (const r of rows) c = add3(c, { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO });
  return { origin: applyM(G.M, scale3(c, 1 / rows.length)), axes: axesOf(ctx, G.layer, G.M, rows, orient), ...(rows.length === 1 ? { ops: ["move"] as const } : {}) };
}
/** 锁轴选「n」（沿法向；2026-12-03）时锁的那根轴（世界、单位长）：按在这一层选区外的东西上 = 它的法向，不然 = 选区的法向；算法同手柄的「法向」朝向的 Z（axesOf）。
 *  这一层不是自由建模的几何、什么都没按到也没有选区 = null（底座照不锁办）。 */
export function freeformNormalAt(ctx: ToolCtx, at: PointerSample): Pt3 | null {
  const G = layerGeom(ctx);
  if (!G) return null;
  const hit = ctx.pick(at), sel = ctx.selection;
  const own = hit !== null && hit.asset === G.layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  const inSel = own && (hit.domain === "point" ? sel.point : hit.domain === "edge" ? sel.edge : sel.face).includes(hit.row);
  const s = own && !inSel ? { point: hit.domain === "point" ? [hit.row] : [], edge: hit.domain === "edge" ? [hit.row] : [], face: hit.domain === "face" ? [hit.row] : [] } : sel;
  const g = freeformGizmo(Object.assign(Object.create(ctx) as ToolCtx, { selection: s }), "normal");
  return g ? g.axes.z : null;
}
/** 三根轴（世界、单位长、右手系）。物件 = 这一层的坐标架；法向 = 选中的面的法向当 Z（边 / 点 = 连着的面的平均），X 取物件 X 去掉法向那一份。 */
function axesOf(ctx: ToolCtx, layer: string, M: M34, rows: readonly number[], orient: Orient): Readonly<Record<AxisName, Pt3>> {
  const F = ctx.world().frame, obj = { x: normalize3(F.x), y: normalize3(F.y), z: normalize3(F.z) };
  if (orient === "world") return WORLD;
  if (orient !== "normal") return obj;
  const view = meshViewOf(ctx.reader, layer);
  if (!view) return obj;
  const Minv = invM(M);
  const toWorld = (n: Pt3): Pt3 => normalize3({ x: Minv[0] * n.x + Minv[4] * n.y + Minv[8] * n.z, y: Minv[1] * n.x + Minv[5] * n.y + Minv[9] * n.z, z: Minv[2] * n.x + Minv[6] * n.y + Minv[10] * n.z });   // 法向 = 逆的转置
  const faceNormal = (f: number): Pt3 => { if (!view.faceAlive(f)) return ZUP; const v = newellOf(view, f); return v[0] || v[1] || v[2] ? { x: v[0], y: v[1], z: v[2] } : ZUP; };   // 本地、单位长；面积是零 = +Z（同老的内核）
  const faces = ctx.selection.face;
  let n = { x: 0, y: 0, z: 0 };
  if (faces.length) for (const f of faces) n = add3(n, toWorld(faceNormal(f)));
  else for (const r of rows) {   // 点 / 边：每个点 = 连着它的面的法向之和（老的 extrudeNormalDirs 点那一支），归一（抵消 = +Z）
    let d = { x: 0, y: 0, z: 0 };
    for (const f of [...new Set(view.facesOfPoint(r))].sort((a, b) => a - b)) d = add3(d, faceNormal(f));
    const l = len3(d); n = add3(n, toWorld(l > 1e-12 ? scale3(d, 1 / l) : ZUP));
  }
  if (len3(n) < 1e-9) return obj;   // 法向互相抵消（选了一圈朝外的面）= 没有法向可言，退回物件
  n = normalize3(n);
  let x = sub3(obj.x, scale3(n, dot3(obj.x, n)));
  if (len3(x) < 1e-6) x = sub3(obj.y, scale3(n, dot3(obj.y, n)));
  x = normalize3(x);
  return { x, y: cross3(n, x), z: n };
}

