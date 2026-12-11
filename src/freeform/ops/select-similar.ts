// src/freeform/ops/select-similar.ts —— 选相似（Blender 的 Select Similar，Shift+G）。只读网格，交回要加进选区的行号，不写。
// created 2026-11-30 by Claude Opus 5.5（user 11-30：「catsup 开一个worktree把欠的做了，只要做命令」）。
// 照 Blender 4.5.0 editmesh_select_similar.cc 的 similar_vert / edge / face_select_exec，select_utils.cc 的 ED_select_similar_compare_float(_tree)
//   （源码在 ~/jupyter/third-party/blender-source/select-path-similar/）。
// 拿这一种现在选着的当样本，同一种里没选着的、和某个样本「相似」的加进来；从不拿掉。
// 和 Blender 不一样的地方：
//   · 只有一样东西（一个几何），没有物体的变换：Blender 换到世界坐标算的这里都是这样东西自己的坐标（米）。
//   · 网格没有的数据的几种不做：点的顶点组、点 / 边的折痕（crease）、边的倒角权重、Freestyle 标记、面的平滑（我们的平滑标在边上）。
//   · 材质照面上的材质槽那一列原样比（Blender 比槽里放的材质，空槽不选；槽 → 材质的对照在命令外面）；没写的那几张面算一种。
//   · Blender 用 kd 树找最近的样本；这里样本去重之后一个一个比，结果一样。
//   · 边长照 Blender 比的是长度的平方（阈值也用在平方上），点和边的角度阈值加 FLT_EPSILON、面的不加，都照抄。
import type { MeshView } from "../kernel/edit-mesh.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";
import { angleNormalized, edgeLoops, faceNormal } from "./select-misc.ts";

export const SIMILAR_TYPES = [
  "point_normal", "point_faces", "point_edges",
  "edge_length", "edge_direction", "edge_faces", "edge_face_angle", "edge_seam", "edge_sharp",
  "face_material", "face_area", "face_sides", "face_perimeter", "face_normal", "face_coplanar",
] as const;
export type SimilarType = typeof SIMILAR_TYPES[number];
export type SimilarCompare = "equal" | "greater" | "less";
export const kindOfSimilar = (t: SimilarType): "point" | "edge" | "face" => (t.startsWith("point") ? "point" : t.startsWith("edge") ? "edge" : "face");

/** 网格之外要读的几列（胶水递进来）：边是不是接缝、是不是棱，面的材质槽（没写 = null）。 */
export interface SimilarColumns {
  readonly seam: (e: number) => boolean;
  readonly sharp: (e: number) => boolean;
  readonly material: (f: number) => number | null;
}

const FLT_EPSILON = 1.1920928955078125e-7;
type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function compareInt(delta: number, c: SimilarCompare): boolean { return c === "equal" ? delta === 0 : c === "greater" ? delta > 0 : delta < 0; }
function compareFloat(delta: number, thresh: number, c: SimilarCompare): boolean { return c === "equal" ? Math.abs(delta) <= thresh : c === "greater" ? delta + thresh >= 0 : delta - thresh <= 0; }
/** ED_select_similar_compare_float_tree：等于 = 和最近的样本比；大于 = 和最小的比；小于 = 和最大的比。samples 升序。 */
function compareFloatTree(samples: readonly number[], x: number, thresh: number, c: SimilarCompare): boolean {
  if (!samples.length) return false;
  let near: number;
  if (c === "greater") near = samples[0];
  else if (c === "less") near = samples[samples.length - 1];
  else {
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid] < x) lo = mid + 1; else hi = mid; }
    near = samples[lo];
    if (lo > 0 && Math.abs(samples[lo - 1] - x) <= Math.abs(near - x)) near = samples[lo - 1];
  }
  return compareFloat(x - near, thresh, c);
}
/** 一批向量里离 x 最近的那个（kd 树的 find_nearest）。 */
function nearest(samples: readonly (readonly number[])[], x: readonly number[]): readonly number[] | null {
  let best: readonly number[] | null = null, bd = Infinity;
  for (const s of samples) { let d = 0; for (let i = 0; i < x.length; i++) { const t = s[i] - x[i]; d += t * t; } if (d < bd) { bd = d; best = s; } }
  return best;
}
const dedupe = (xs: (readonly number[])[]) => { const seen = new Set<string>(); return xs.filter((x) => { const k = x.join(","); if (seen.has(k)) return false; seen.add(k); return true; }); };

/** 点的法向量（BM_vert_normal_update）：绕着它的角按角的张角加权的面法向量之和；没有面 = 自己的位置归一。 */
function pointNormal(m: MeshView, v: number): V3 {
  const at = m.pointAt(v), n: [number, number, number] = [0, 0, 0];
  for (const c of m.cornersOfPoint(v)) {
    const e1 = unit(sub(m.pointAt(m.cornerPoint(m.prevCorner(c))), at)), e2 = unit(sub(m.pointAt(m.cornerPoint(m.nextCorner(c))), at));
    const w = acos(Math.max(-1, Math.min(1, dot(e1, e2)))), fn = faceNormal(m, m.cornerFace(c));
    n[0] += fn[0] * w; n[1] += fn[1] * w; n[2] += fn[2] * w;
  }
  return len(n) > 0 ? unit(n) : unit(at);
}
/** BM_face_calc_area：面的一圈点按 Newell 法算的面积。 */
function faceArea(m: MeshView, f: number): number {
  const r = m.ringPoints(f).map((p) => m.pointAt(p)), n: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return len(n) / 2;
}
function facePerimeter(m: MeshView, f: number): number {
  const r = m.ringPoints(f).map((p) => m.pointAt(p));
  let s = 0;
  for (let i = 0; i < r.length; i++) s += len(sub(r[(i + 1) % r.length], r[i]));
  return s;
}
/** BM_edge_calc_face_angle：两张面的法向量夹角；挂着三张面以上 = 90°（Blender 的 fallback）。 */
function edgeFaceAngle(m: MeshView, e: number): number | null {
  const ls = edgeLoops(m, e);
  if (ls.length < 2) return null;
  if (ls.length > 2) return Math.PI / 2;
  return angleNormalized(faceNormal(m, m.cornerFace(ls[0])), faceNormal(m, m.cornerFace(ls[1])));
}
function edgeDir(m: MeshView, e: number): V3 { const [a, b] = m.edgePoints(e); return unit(sub(m.pointAt(a), m.pointAt(b))); }
function edgeLenSq(m: MeshView, e: number): number { const [a, b] = m.edgePoints(e); const d = sub(m.pointAt(a), m.pointAt(b)); return dot(d, d); }
/** plane_from_point_normal_v3：法向量 + 过第一个角的点的常数项。 */
function facePlane(m: MeshView, f: number): number[] { const n = faceNormal(m, f), co = m.pointAt(m.cornerPoint(m.ringCorners(f)[0])); return [n[0], n[1], n[2], -dot(n, co)]; }

/** 交回这一种里没选着、和样本相似的行（升序）。selected = 这一种现在选着的（至少一个）；candidates = 这一种所有活着的。 */
export function selectSimilar(m: MeshView, type: SimilarType, compare: SimilarCompare, threshold: number,
  selected: readonly number[], candidates: readonly number[], cols: SimilarColumns): number[] {
  const sel = new Set(selected), rest = candidates.filter((x) => !sel.has(x));
  const radEdgeVert = threshold * Math.PI + FLT_EPSILON, radFace = threshold * Math.PI;
  const ints = (f: (x: number) => number) => { const s = [...new Set(selected.map(f))]; return rest.filter((x) => s.some((v) => compareInt(f(x) - v, compare))); };
  const floats = (f: (x: number) => number | null, cmp: SimilarCompare = compare) => {
    const s = [...new Set(selected.map(f).filter((v): v is number => v !== null))].sort((a, b) => a - b);
    return rest.filter((x) => { const v = f(x); return v !== null && compareFloatTree(s, v, threshold, cmp); });
  };
  const flag = (f: (x: number) => boolean) => {
    const has = new Set(selected.map(f));
    if (has.size === 2) return rest;   // 样本里两种都有 = 全选（Blender 的 *_select_all）
    const want = has.has(true);
    return rest.filter((x) => f(x) === want);
  };
  const dirs = (f: (x: number) => V3, rad: number, both: boolean) => {
    const s = dedupe(selected.flatMap((x) => { const d = f(x); return both ? [d, [-d[0], -d[1], -d[2]] as V3] : [d]; }));
    return rest.filter((x) => { const d = f(x), n = nearest(s, d); return n !== null && angleNormalized(d, n as unknown as V3) <= rad; });
  };
  switch (type) {
    case "point_faces": return ints((v) => m.cornersOfPoint(v).length);   // BM_vert_face_count 数的是角
    case "point_edges": return ints((v) => m.edgesOfPoint(v).length);
    case "point_normal": return dirs((v) => pointNormal(m, v), radEdgeVert, false);
    case "edge_faces": return ints((e) => edgeLoops(m, e).length);
    case "edge_direction": return dirs((e) => edgeDir(m, e), radEdgeVert, true);
    case "edge_length": return floats((e) => edgeLenSq(m, e));
    case "edge_face_angle": return floats((e) => edgeFaceAngle(m, e), "equal");   // Blender 这一种只比相等
    case "edge_seam": return flag(cols.seam);
    case "edge_sharp": return flag(cols.sharp);
    case "face_sides": return ints((f) => m.ringCorners(f).length);
    case "face_material": { const s = new Set(selected.map(cols.material)); return rest.filter((f) => s.has(cols.material(f))); }
    case "face_area": return floats((f) => faceArea(m, f));
    case "face_perimeter": return floats((f) => facePerimeter(m, f));
    case "face_normal": return dirs((f) => faceNormal(m, f), radFace, false);
    case "face_coplanar": {
      const s = dedupe(selected.map((f) => facePlane(m, f)));
      return rest.filter((f) => {
        const p = facePlane(m, f), n = nearest(s, p);
        if (!n) return false;
        const dist = hypot(hypot(p[0] - n[0], p[1] - n[1], p[2] - n[2]), p[3] - n[3]);
        return dist <= threshold && Math.abs(p[3] - n[3]) <= threshold && angleNormalized([p[0], p[1], p[2]], [n[0], n[1], n[2]]) <= radFace;
      });
    }
  }
}
