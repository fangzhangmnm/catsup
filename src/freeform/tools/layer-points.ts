// src/freeform/tools/layer-points.ts（第四十七刀从 src/user-space/tools/ 搬进模块）—— 这一层自由建模几何的点：这一份摆放的矩阵、选区（点 / 边 / 面）→ 点的行号。移动 / 旋转 / 缩放和手柄（handles.ts）共用。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十二刀第 4 步）：从 transform.ts 原样挪出来（手柄要算选区的中心和法向，不另抄一份）。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：读得懂不懂、面的一圈点问底座的读（meshViewOf），不再自己问 readMesh。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { boxCorners, type ToolCtx } from "../../user-space/tools/tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";

export type M34 = number[];   // 3×4 行优先
export const applyM = (m: M34, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] });
export function invM(m: M34): M34 {
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 0)) throw new Error("transform: the layer's matrix is singular");
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, C / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const t = applyM(r, { x: m[3], y: m[7], z: m[11] });
  r[3] = -t.x; r[7] = -t.y; r[11] = -t.z;
  return r;
}

/** 这一层的几何：这一份摆放的矩阵。不是自由建模的几何 = null。 */
export function layerGeom(ctx: ToolCtx): { layer: Guid; M: M34 } | null {
  const layer = ctx.layer, sc = ctx.scene;
  if (!layer || !sc || !ctx.reader.table(layer, "point")) return null;
  if (!meshViewOf(ctx.reader, layer)) return null;
  // 这一层摆在世界里的矩阵：先问底座（ctx.activeMatrix；起手在修改器算出来的那一半上时，底座交的是乘过位移换算的那一个——修改器工单第 4 刀，工具自己不用知道），
  //   底座说没有这一行（根）再问吸附的世界里那一份（第五十五刀），都没有 = 单位阵。
  const am = ctx.activeMatrix();
  if (am) return { layer, M: Array.from(am) };
  const w = ctx.world(), k = w.find(ctx.layerPath);
  return { layer, M: k >= 0 ? Array.from(w.matrix(k)) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] };
}
/** 选区（点 / 边 / 面）→ 点的行号（升序、不重）。 */
export function pointsOf(ctx: ToolCtx, layer: Guid, sel: { point: readonly number[]; edge: readonly number[]; face: readonly number[] }): number[] {
  const out = new Set<number>(sel.point);
  if (sel.edge.length) { const E = ctx.reader.table(layer, "edge")!.column("point"); for (const e of sel.edge) { out.add(E[2 * e]); out.add(E[2 * e + 1]); } }
  if (sel.face.length) {
    const view = meshViewOf(ctx.reader, layer);
    if (view) for (const f of sel.face) if (view.faceAlive(f)) for (const p of view.ringPoints(f)) out.add(p);
  }
  return [...out].sort((a, b) => a - b);
}
/** 包住这一层选区的球（世界）：中心 = 选区的点的平均，半径 = 离中心最远的那个点。没有选区、不是自由建模的几何 = null。
 *  钉在三维位置上的页拿它当钉子（UX 表第 74 件，2026-12-02，Claude Fable 5.2）：球里面是选区，页贴在球外面。 */
export function selectionSphere(ctx: ToolCtx): { center: Pt3; radius: number; extent: Pt3[] } | null {
  const sel = ctx.selection;
  if (!(sel.point.length || sel.edge.length || sel.face.length)) return null;
  const G = layerGeom(ctx);
  if (!G) return null;
  const rows = pointsOf(ctx, G.layer, sel), tb = ctx.reader.table(G.layer, "point")!, P = tb.column("position");
  if (!rows.length) return null;
  const PER = pointPositionPerMeterOf(ctx.reader, G.layer), world: Pt3[] = [];   // 一米是多少格：照点的位置那一列写的单位查
  for (const r of rows) world.push(applyM(G.M, { x: P[3 * r] / PER, y: P[3 * r + 1] / PER, z: P[3 * r + 2] / PER }));
  let c = { x: 0, y: 0, z: 0 };
  for (const p of world) c = { x: c.x + p.x, y: c.y + p.y, z: c.z + p.z };
  c = { x: c.x / world.length, y: c.y / world.length, z: c.z / world.length };
  let r = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of world) {
    r = Math.max(r, hypot(p.x - c.x, p.y - c.y, p.z - c.z));
    const q = [p.x, p.y, p.z];
    for (let a = 0; a < 3; a++) { if (q[a] < lo[a]) lo[a] = q[a]; if (q[a] > hi[a]) hi[a] = q[a]; }
  }
  return { center: c, radius: r, extent: boxCorners(lo, hi) };   // extent = 世界外框的八个角（小页贴在它投到屏幕上的外框的右上角外面；2026-12-14）
}
