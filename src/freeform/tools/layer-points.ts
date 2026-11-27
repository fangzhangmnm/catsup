// src/freeform/tools/layer-points.ts（第四十七刀从 src/tools/ 搬进模块）—— 这一层自由建模几何的点：这一份摆放的矩阵、选区（点 / 边 / 面）→ 点的行号。移动 / 旋转 / 缩放和手柄（handles.ts）共用。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十二刀第 4 步）：从 transform.ts 原样挪出来（手柄要算选区的中心和法向，不另抄一份）。
import type { Guid } from "../../../lib/asset-workpiece/index.ts";
import { meshTablesOf, readMesh } from "../../../lib/mesh/index.ts";
import type { Pt3 } from "../../../lib/exact-math/vec3.ts";
import type { ToolCtx } from "../../tools/tool.ts";

export const MICRO = 1e6;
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
  if (readMesh(meshTablesOf(ctx.reader, layer)).kind !== "mesh") return null;
  const part = ctx.world().parts.find((p) => p.path.length === sc.activePath.length && p.path.every((x, i) => x === sc.activePath[i]));
  return { layer, M: part ? Array.from(part.matrix) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] };
}
/** 选区（点 / 边 / 面）→ 点的行号（升序、不重）。 */
export function pointsOf(ctx: ToolCtx, layer: Guid, sel: { point: readonly number[]; edge: readonly number[]; face: readonly number[] }): number[] {
  const out = new Set<number>(sel.point);
  if (sel.edge.length) { const E = ctx.reader.table(layer, "edge")!.column("point"); for (const e of sel.edge) { out.add(E[2 * e]); out.add(E[2 * e + 1]); } }
  if (sel.face.length) {
    const m = readMesh(meshTablesOf(ctx.reader, layer));
    if (m.kind === "mesh") { const CP = ctx.reader.table(layer, "corner")!.column("point"); for (const f of sel.face) for (let j = m.rings.start[f]; j < m.rings.start[f + 1]; j++) out.add(CP[m.rings.corners[j]]); }
  }
  return [...out].sort((a, b) => a - b);
}
