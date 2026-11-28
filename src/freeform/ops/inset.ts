// src/freeform/ops/inset.ts —— 插入（各自）：每张面在自己里面长一张小面，中间一圈四边形（筑基的验收样板，上岸表第 9 件）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5。
// 照 Blender 4.5 的 bmo_face_inset_individual（source/blender/bmesh/operators/bmo_inset.cc 259–410）一段一段搬，段落和那边对齐，并排的对照 = ai-docs/20261127-freeform-modeling/20261128-inset-side-by-side.md。
// 没搬的：use_interpolate（角上的连续的值按位置重新插）——新的线现在没有连续的角列，等第一列来时照设计第七节第 3 条一起做。
// 和 Blender 不一样的地方（对照文档第五节）：面的法向一律 Newell（Blender 三角、四边形用叉乘）；没有「面已经存在就不建」（Blender 这里也是 NOP）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { faceNormal } from "../kernel/face-geometry.ts";

export interface InsetOptions {
  /** 往里收多少（米）。Blender 的 thickness。 */
  readonly thickness: number;
  /** 沿面的法向抬多少（米，负的 = 往下压）。Blender 的 depth，默认 0。 */
  readonly depth?: number;
  /** 等宽（尖角处按半角补长，边到边的距离处处一样）。Blender 的 use_even_offset，菜单默认开。 */
  readonly even?: boolean;
  /** 收的量乘这个角两边的边的平均长度。Blender 的 use_relative_offset，默认关。 */
  readonly relative?: boolean;
}

type V3 = [number, number, number];
const SMALL_NUMBER = 1e-8;   // Blender BLI_math_base.h
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: readonly number[]): number => Math.hypot(a[0], a[1], a[2]);
/** normalize_v3：长度是零 = 原样（零向量），交回原来的长度。 */
const normalize = (a: V3): number => { const l = len(a); if (l > 0) { a[0] /= l; a[1] /= l; a[2] /= l; } return l; };
/** shell_v3v3_mid_normalized_to_dist（math_geom_inline.cc 145）：两个单位向量的半角 θ，交回 1 / cos θ。 */
function shellMid(a: readonly number[], b: readonly number[]): number {
  const ab: V3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const c = normalize(ab) !== 0 ? Math.abs(dot(a, ab)) : 0;
  return c < SMALL_NUMBER ? 1 : 1 / c;
}

/** 一张面（bmo_face_inset_individual）。交回长出来的一圈四边形。 */
function insetOne(A: EditMesh, f: number, thickness: number, depth: number, even: boolean, relative: boolean): number[] {
  const corners = A.ringCorners(f), n = corners.length, no = faceNormal(A, f);   // Blender 的 f->no 是做之前就算好的
  const co = corners.map((c) => A.pointAt(A.cornerPoint(c)));   // 剥的时候点的位置不变，先读下来

  // split off all loops：每个角从邻居身上剥下来；剥下来的点留在这张面上（往里收的那一圈），verts[i] = 留在外面的那一圈
  const before = corners.map((c) => A.cornerPoint(c));
  const sep = A.separateCorners(corners);
  const verts = before.map((v, i) => (sep[i] === v ? A.copyPoints([v])[0] : v));   // 没剥出新点（点上本来只有这两条边）= 外面那一圈另起一个点（BM_vert_create 带 example）
  // unrelated to splitting, but calc here：每条边指向面里的方向 = (这一头 − 下一头) × 法向
  const edgeNors = co.map((p, i) => { const t = cross(sub(p, co[(i + 1) % n]), no); normalize(t); return t; });

  // build rim faces：外面那一圈的边（有就用现成的，BM_CREATE_NO_DOUBLE）+ 每条边一张四边形，照着原来那张面
  A.addEdges(verts.map((v, i) => [v, verts[(i + 1) % n]] as const));
  const inner = corners.map((c) => A.cornerPoint(c));
  const rims = A.buildFaces(verts.map((v, i) => [v, verts[(i + 1) % n], inner[(i + 1) % n], inner[i]]), verts.map(() => ({ from: f }))).faces;

  // Calculate translation vector for new：每个角沿两条边的内向的平分线走
  const elen = (i: number): number => len(sub(co[(i + 1) % n], co[i]));   // BM_edge_calc_length(l->e)：这个角起头的那条边
  let eLengthPrev = depth !== 0 ? elen(n - 1) : 0;
  const coords: number[] = [];
  for (let i = 0; i < n; i++) {
    const enoPrev = edgeNors[(i ? i : n) - 1], enoNext = edgeNors[i];
    const tvec: V3 = [enoPrev[0] + enoNext[0], enoPrev[1] + enoNext[1], enoPrev[2] + enoNext[2]];
    normalize(tvec);
    const v = [...co[i]];
    let s = thickness;
    if (even) s *= shellMid(enoPrev, enoNext);
    if (relative) s *= (elen(i) + elen((i + n - 1) % n)) / 2;
    for (let k = 0; k < 3; k++) v[k] += tvec[k] * s;
    if (depth !== 0) {
      const eLength = elen(i), fac = depth * (relative ? (eLengthPrev + eLength) * 0.5 : 1);
      eLengthPrev = eLength;
      for (let k = 0; k < 3; k++) v[k] += no[k] * fac;
    }
    coords.push(v[0], v[1], v[2]);
  }

  // update the coords
  A.movePoints(inner, coords);
  return rims;
}

/**
 * 插入（各自）= Blender bmo_inset_individual_exec：照给的先后一张一张做，前一张做完的样子后一张看得见。
 * 原来那张面留着（行不变）、缩到里面；交回长出来的一圈四边形（Blender 的 faces.out），照面的先后、每张面照它的一圈的先后。
 * 面不是活的、给了两遍 = 命令那一层查（这里不再查）。
 */
export function insetIndividual(A: EditMesh, faces: readonly number[], o: InsetOptions): number[] {
  const depth = o.depth ?? 0, even = o.even ?? true, relative = o.relative ?? false;
  return faces.flatMap((f) => insetOne(A, f, o.thickness, depth, even, relative));
}
