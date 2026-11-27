// src/freeform/tools/handle-gizmo.ts —— 自由建模的手柄原点和三根轴（读网格的那一半）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀 ④ 后一半；统筹定「甲」）：从 src/tools/handles.ts 原样搬来（gizmoOf / axesOf），
//   底座那一半（画、抓把手）留在 src/tools/handles.ts，不再读网格。挪 / 转 / 缩三把工具的 handles.gizmo 就是这里的 freeformGizmo。
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../../lib/exact-math/vec3.ts";
import { meshTablesOf, readMesh } from "../../../lib/mesh/index.ts";
import type { AxisName, XformGizmo } from "../../view/transform-gizmo.ts";
import type { Orient } from "../../tools/handles.ts";
import type { ToolCtx } from "../../tools/tool.ts";
import { MICRO, applyM, invM, layerGeom, pointsOf, type M34 } from "./layer-points.ts";

const WORLD = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } as const;
const ZUP = { x: 0, y: 0, z: 1 };

/** 这一刻的手柄：有选区才有（开没开归底座问）。原点 = 选区的点的平均（世界）；轴 = 朝向。 */
export function freeformGizmo(ctx: ToolCtx, orient: Orient): XformGizmo | null {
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

