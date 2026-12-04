// src/freeform/tools/handle-gizmo.ts —— 自由建模的手柄原点和三根轴（读网格的那一半）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀 ④ 后一半；统筹定「甲」）：从 src/user-space/tools/handles.ts 原样搬来（gizmoOf / axesOf），
//   底座那一半（画、抓把手）留在 src/user-space/tools/handles.ts，不再读网格。挪 / 转 / 缩三把工具的 handles.gizmo 就是这里的 freeformGizmo。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：读网格经底座的读（meshViewOf），面的法向问中层的 faceNormal，点连着哪些面问 facesOfPoint（不再扫整张面表）。
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { faceNormal as newellOf } from "../kernel/face-geometry.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import type { CustomFrame, HandleGizmo, Orient, Pivot } from "../../user-space/tools/handles.ts";
import type { PointerSample, ToolCtx } from "../../user-space/tools/tool.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { applyM, invM, layerGeom, pointsOf, type M34 } from "./layer-points.ts";

const WORLD = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } as const;
const ZUP = { x: 0, y: 0, z: 1 };

/** 这一刻的手柄 = 「三根轴朝哪、绕哪一点」的唯一来处（2026-12-03，UX 表第 85 件）：有选区才有。把手、X / Y / Z 键、变换工具绕的那一点都问这里。
 *  轴 = 朝向（只从选区算，不看变换中心）；原点 = 变换中心：物体 = 这一层的原点；中间 = 选中的点的包围盒的中心；底面中间 = 包围盒背着 Z 的那一面的中心。
 *  包围盒照朝向的那三根轴量（user 12-03「照着你选的朝向啊」）；不用点的平均（user 12-03：会被细分带偏）。
 *  选区只有一个点 = 只给「挪」：转和缩绕的就是这个点，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。 */
export function freeformGizmo(ctx: ToolCtx, orient: Orient, pivot: Pivot = "center"): HandleGizmo | null {
  const G = layerGeom(ctx), sel = ctx.selection;
  if (!G || !(sel.point.length || sel.edge.length || sel.face.length)) return null;
  const rows = pointsOf(ctx, G.layer, sel);
  if (!rows.length) return null;
  const P = ctx.reader.table(G.layer, "point")!.column("position");
  const MICRO = pointPositionPerMeterOf(ctx.reader, G.layer);
  const cf = ctx.customFrame ?? null;   // 改过的轴（UX 表第 76 件）：改过的那一样盖过规则档；没改的照规则档算（包围盒照这一刻的轴量）
  const axes = cf?.axes ?? axesOf(ctx, G.layer, G.M, rows, orient), one = rows.length === 1 ? { ops: ["move"] as const } : {};
  if (cf?.origin) return { origin: cf.origin, axes, ...one };
  if (pivot === "object") return { origin: applyM(G.M, { x: 0, y: 0, z: 0 }), axes, ...one };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], A = [axes.x, axes.y, axes.z];
  for (const r of rows) {
    const w = applyM(G.M, { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO });
    for (let k = 0; k < 3; k++) { const t = dot3(w, A[k]); if (t < lo[k]) lo[k] = t; if (t > hi[k]) hi[k] = t; }
  }
  const t = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, pivot === "bottom" ? lo[2] : (lo[2] + hi[2]) / 2];
  return { origin: add3(add3(scale3(A[0], t[0]), scale3(A[1], t[1])), scale3(A[2], t[2])), axes, ...one };
}
/** 改轴时点了一下（ToolHandles.alignTo；UX 表第 76 件）：点 = 只挪中心（落在那个点上）；边 = 中心落在边上离点中处最近的那一点，最贴着这条边的那根轴顺着边、另两根跟着转正；
 *  面 = 中心在点中处，Z = 面的法向（朝外），X = 原来的 X 去掉法向那一份。点中的不是这一层的图元（别的部件）= 只把中心挪到点中处。点空 = null。 */
export function freeformAlignTo(ctx: ToolCtx, at: PointerSample, cur: HandleGizmo): CustomFrame | null {
  const hit = ctx.pick(at);
  if (!hit) return null;
  const G = layerGeom(ctx), view = G ? meshViewOf(ctx.reader, G.layer) : null;
  const own = !!G && !!view && hit.asset === G.layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  const hitAt: Pt3 = { x: hit.at.x, y: hit.at.y, z: hit.at.z };
  if (!own || !G || !view) return { origin: hitAt, axes: null };
  const W = (p: readonly number[]): Pt3 => applyM(G.M, { x: p[0], y: p[1], z: p[2] });
  if (hit.domain === "point") return { origin: W(view.pointAt(hit.row)), axes: null };
  if (hit.domain === "edge") {
    const [a0, b0] = view.edgePoints(hit.row), a = W(view.pointAt(a0)), b = W(view.pointAt(b0)), ab = sub3(b, a), L2 = dot3(ab, ab);
    if (L2 < 1e-18) return { origin: a, axes: null };
    const t = Math.max(0, Math.min(1, dot3(sub3(hitAt, a), ab) / L2));
    return { origin: add3(a, scale3(ab, t)), axes: alignOneAxis(cur.axes, normalize3(ab)) };
  }
  const v = view.faceAlive(hit.row) ? newellOf(view, hit.row) : [0, 0, 0];
  if (!(v[0] || v[1] || v[2])) return { origin: hitAt, axes: null };
  const n = normalToWorld(G.M, { x: v[0], y: v[1], z: v[2] });
  let x = sub3(cur.axes.x, scale3(n, dot3(cur.axes.x, n)));
  if (len3(x) < 1e-6) x = sub3(cur.axes.y, scale3(n, dot3(cur.axes.y, n)));
  x = normalize3(x);
  return { origin: hitAt, axes: { x, y: cross3(n, x), z: n } };
}
/** 三根轴里最贴着 d 的那一根换成 d（朝向不翻：和原来那根同向），下一根（x → y → z → x）去掉 d 那一份当第二根，第三根 = 叉乘（右手系）。 */
function alignOneAxis(A: Readonly<Record<AxisName, Pt3>>, d: Pt3): Readonly<Record<AxisName, Pt3>> {
  const names: readonly AxisName[] = ["x", "y", "z"];
  let k = 0; for (let i = 1; i < 3; i++) if (Math.abs(dot3(A[names[i]], d)) > Math.abs(dot3(A[names[k]], d))) k = i;
  const u = dot3(A[names[k]], d) < 0 ? scale3(d, -1) : d;
  const nx = names[(k + 1) % 3], nz = names[(k + 2) % 3];
  let v = sub3(A[nx], scale3(u, dot3(A[nx], u)));
  if (len3(v) < 1e-6) v = sub3(A[nz], scale3(u, dot3(A[nz], u)));
  v = normalize3(v);
  const w = cross3(u, v);
  return { [names[k]]: u, [nx]: v, [nz]: w } as Record<AxisName, Pt3>;
}
/** 这一层本地的法向 → 世界（逆的转置）、单位长。 */
function normalToWorld(M: M34, n: Pt3): Pt3 {
  const Minv = invM(M);
  return normalize3({ x: Minv[0] * n.x + Minv[4] * n.y + Minv[8] * n.z, y: Minv[1] * n.x + Minv[5] * n.y + Minv[9] * n.z, z: Minv[2] * n.x + Minv[6] * n.y + Minv[10] * n.z });
}
/** 三根轴（世界、单位长、右手系）。物体（坐标架工具做出来之前，坐标架同它）= 这一层的摆放；法向 = 选中的面的法向当 Z（边 / 点 = 连着的面的平均），X 取物件 X 去掉法向那一份。 */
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

