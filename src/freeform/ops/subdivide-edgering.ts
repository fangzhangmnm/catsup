// src/freeform/ops/subdivide-edgering.ts —— 沿一圈边细分（Subdivide Edge-Ring）：两圈边（「边沿」）之间横着的那一圈边（「环」）每条切几刀，切出来的点照直线 / 沿路径 / 沿曲面摆。
//   桥接切几刀就是叫它（./bridge.ts）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做blender的桥接……做」）。
// 照 Blender 4.5.0 的 source/blender/bmesh/operators/bmo_subdivide_edgering.cc 一段一段搬，函数名后面注 Blender 原名；源码拷在
//   ~/jupyter/third-party/blender-source/knife-loopcut/（数学小函数在 bridge-loft/math_rotation.c.cc、bmesh-operators/math_geom.cc）。
// 和 Blender 不一样的地方：
//   · double，不是 float。三次贝塞尔直接按式子求值（Blender 用前向差分 BKE_curve_forward_diff_bezier，同一个多项式，最后几位不一样）。
//   · 沿路径（PATH）：Blender 每一格立一个小三角当标架（vec_to_quat 给第一格定朝向，之后一格一格转过去），再用 transform_point_by_tri_v3 把点从头尾的标架搬到这一格。
//     搬法是相似变换，第一格标架绕法向转多少在一来一回里消掉，所以这里不立三角，直接用「从头一格转到这一格」的转动和截面大小的比——结果一样（最后几位除外）。
//   · 切一张面（bm_face_slice）：Blender 从这张面上第一条边沿边起，一刀一刀连对面的切点；这里照同样的先后连，只是「下一刀在哪张面上」靠找同时有这两个点的面（splitFaces 不保证哪一半留在原来的行）。
//   · 几对边沿的先后：Blender 是哈希集合的先后（不定）；这里照找出来的先后。一对边沿自己和自己（环上的边两头在同一圈里）不当一对。
//   · 藏起来的不管。
import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
import { asin, cos, hypot, sin } from "../../utilities/exact-math/index.ts";
import { add, at, cross, dot, lerp, scale, sub, type V3 } from "./position-adjust/shared.ts";
import { calcCenter, calcNormal, calcNormalAligned, findEdgeLoops, flipLoop, loopEdges, type EdgeLoop } from "./edge-loops.ts";
import { falloffCalc, type SubdivideFalloff } from "./subdivide-edges.ts";

/** 切出来的点怎么摆（Blender SUBD_RING_INTERP_*）：linear = 直线上；path = 沿着两圈中心之间的一条弯路（Blend Path，默认）；surface = 每条环上的边各自沿着两头的面弯（Blend Surface）。 */
export type EdgeringInterp = "linear" | "path" | "surface";

export interface EdgeringOptions {
  /** 每条切几刀（≥ 0；0 = 不切）。Blender number_cuts。 */
  readonly cuts: number;
  readonly interpolation?: EdgeringInterp;
  /** 弯多少（Blender smoothness，默认 1）。 */
  readonly smooth?: number;
  /** 截面大小沿着桥怎么变（Blender profile_shape，默认 smooth）和变多少（profile_shape_factor，默认 0 = 不变）。 */
  readonly profileShape?: SubdivideFalloff;
  readonly profileFactor?: number;
}

/** 做不了（Blender 的报错原样）。 */
export type EdgeringRefusal = "noEdgeRings" | "pairNotConnected" | "ringsNotConnected";
export class EdgeringRefused extends Error {
  readonly code: EdgeringRefusal;
  constructor(code: EdgeringRefusal) { super(`subdivideEdgering: ${code}`); this.code = code; }
}

const FLT_EPSILON = 1.1920928955078125e-7;
const has = (A: MeshView, a: number, b: number) => A.edgeRowsOfPair(a, b).length > 0;   // BM_edge_exists
/** 面的法向：一圈点的 Newell 法向归一（同 ./subdivide-edges.ts；ops 只经接口读几何）。 */
function faceNormal(A: MeshView, f: number): V3 {
  const P = A.ringPoints(f).map((p) => at(A, p)), n = P.length, no: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const c = P[i], d = P[(i + 1) % n];
    no[0] += (c[1] - d[1]) * (c[2] + d[2]); no[1] += (c[2] - d[2]) * (c[0] + d[0]); no[2] += (c[0] - d[0]) * (c[1] + d[1]);
  }
  return normalized(no);
}
const lenOf = (v: readonly number[]) => hypot(v[0], v[1], v[2]);
const normalized = (v: readonly number[]): V3 => { const l = lenOf(v); return l > 1e-35 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0]; };

/** bezier_handle_calc_length_v3。 */
function handleLength(coA: V3, noA: V3, coB: V3, noB: V3): number {
  const d = dot(noA, noB);
  let fac = 1.333333;
  if (d < 0) { const t = 1 + d; fac = fac * t + 0.75 * (1 - t); }
  let ofs = cross(noA, noB);
  if (dot(ofs, ofs) > FLT_EPSILON) {
    ofs = add(ofs, coA);
    // closest_to_line_v3(ofs, coB, coA, ofs)
    const u = sub(ofs, coA), uu = dot(u, u);
    ofs = uu === 0 ? coA : add(coA, scale(u, dot(u, sub(coB, coA)) / uu));
  } else ofs = coA;
  return lenOf(sub(ofs, coB)) * 0.5 * fac;
}
/** 三次贝塞尔在 t 处（BKE_curve_forward_diff_bezier 求的同一个多项式）。 */
function bezier(q0: V3, q1: V3, q2: V3, q3: V3, t: number): V3 {
  const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t;
  return [0, 1, 2].map((k) => a * q0[k] + b * q1[k] + c * q2[k] + d * q3[k]) as V3;
}

// ───── 四元数（math_rotation_c.cc）─────
type Q = [number, number, number, number];
const mulQQ = (a: Q, b: Q): Q => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] + a[2] * b[0] + a[3] * b[1] - a[1] * b[3],
  a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1],
];
const normQ = (q: Q): Q => { const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); return l > 0 ? [q[0] / l, q[1] / l, q[2] / l, q[3] / l] : [1, 0, 0, 0]; };
/** axis_angle_to_quat：轴归一不了 = 不转。 */
function axisAngle(axis: V3, angle: number): Q {
  const l = lenOf(axis);
  if (l === 0) return [1, 0, 0, 0];
  const s = sin(0.5 * angle);
  return [cos(0.5 * angle), axis[0] / l * s, axis[1] / l * s, axis[2] / l * s];
}
/** mul_qt_v3。 */
function rotate(q: Q, v: readonly number[]): V3 {
  const r = [v[0], v[1], v[2]];
  const t0 = -q[1] * r[0] - q[2] * r[1] - q[3] * r[2];
  let t1 = q[0] * r[0] + q[2] * r[2] - q[3] * r[1];
  let t2 = q[0] * r[1] + q[3] * r[0] - q[1] * r[2];
  r[2] = q[0] * r[2] + q[1] * r[1] - q[2] * r[0];
  r[0] = t1; r[1] = t2;
  t1 = t0 * -q[1] + r[0] * q[0] - r[1] * q[3] + r[2] * q[2];
  t2 = t0 * -q[2] + r[1] * q[0] - r[2] * q[1] + r[0] * q[3];
  const z = t0 * -q[3] + r[2] * q[0] - r[0] * q[2] + r[1] * q[1];
  return [t1, t2, z];
}
const conj = (q: Q): Q => [q[0], -q[1], -q[2], -q[3]];
/** angle_normalized_v3v3。 */
function angleNormalized(a: V3, b: V3): number {
  if (dot(a, b) >= 0) return 2 * asin(Math.min(1, lenOf(sub(a, b)) / 2));
  return Math.PI - 2 * asin(Math.min(1, lenOf(add(a, b)) / 2));
}

interface Ctx {
  readonly A: EditMesh;
  readonly ring: Set<number>;     // EDGE_RING
  readonly rim: Set<number>;      // EDGE_RIM
  readonly faceOut: Set<number>;  // FACE_OUT
}

/** bm_edgeloop_check_overlap_all：a 的每个点都有一条环上的边通到 b，反过来也是。 */
function overlapAll(C: Ctx, a: EdgeLoop, b: EdgeLoop): boolean {
  const test = (from: EdgeLoop, to: EdgeLoop) => {
    const T = new Set(to.verts);
    return from.verts.every((v) => C.A.edgesOfPoint(v).some((e) => { if (!C.ring.has(e)) return false; const [p, q] = C.A.edgePoints(e); return T.has(p === v ? q : p); }));
  };
  return test(a, b) && test(b, a);
}

/** bm_vert_calc_surface_tangent：点在面上的「往外」方向，只看边沿上的边、两边的面。 */
function surfaceTangent(C: Ctx, v: number, shared: Set<number>): V3 {
  const { A } = C;
  let inner: V3 = [0, 0, 0], outer: V3 = [0, 0, 0], foundInner = false, foundOuter = false, foundOuterTag = false;
  for (const e of A.edgesOfPoint(v)) {
    const [p, q] = A.edgePoints(e), fs = A.facesOnPair(p, q);
    if (!fs.length || !C.rim.has(e)) continue;   // 线（BM_edge_is_wire）跳过
    for (const f of fs) {
      // BM_edge_calc_face_tangent：这张面上走这条边的角从 v1 到 v2，切向 = (v1 − v2) × 面法向
      const ringP = A.ringPoints(f), n = ringP.length;
      let v1 = p, v2 = q;
      for (let i = 0; i < n; i++) if ((ringP[i] === p && ringP[(i + 1) % n] === q) || (ringP[i] === q && ringP[(i + 1) % n] === p)) { v1 = ringP[i]; v2 = ringP[(i + 1) % n]; break; }
      const no = faceNormal(A, f), t = normalized(cross(sub(at(A, v1), at(A, v2)), no));
      if (shared.has(f)) { inner = add(inner, t); foundInner = true; }
      else { outer = add(outer, t); foundOuter = true; if (C.faceOut.has(f)) foundOuterTag = true; }
    }
  }
  if (foundInner && foundOuterTag) return normalized(add(normalized(scale(outer, -1)), normalized(inner)));
  if (foundOuter) return normalized(scale(outer, -1));
  return normalized(inner);
}

/** bm_edgering_pair_store_create：只有 surface 要，记下两圈每个点的切向（切之前算，切的时候不再算）。 */
function pairStore(C: Ctx, a: EdgeLoop, b: EdgeLoop, interp: EdgeringInterp): Map<number, V3> | null {
  if (interp !== "surface") return null;
  const { A } = C, sharedV = new Set([...a.verts, ...b.verts]), shared = new Set<number>();
  for (const e of [...loopEdges(A, a), ...loopEdges(A, b)]) {
    const [p, q] = A.edgePoints(e);
    for (const f of A.facesOnPair(p, q)) if (A.ringPoints(f).every((x) => sharedV.has(x))) shared.add(f);
  }
  const nors = new Map<number, V3>();
  for (const v of [...a.verts, ...b.verts]) nors.set(v, surfaceTangent(C, v, shared));
  return nors;
}

/** bm_edgering_pair_order_is_flipped。 */
function isFlipped(A: MeshView, a: EdgeLoop, b: EdgeLoop): boolean {
  const la = a.verts.length, lb = b.verts.length, A0 = a.verts, B0 = b.verts;
  let sa = 0;
  do sa++; while (sa < la && (has(A, A0[sa], B0[0]) || has(A, A0[sa], B0[1])));
  let sb = 0;
  do sb++; while (sb < lb && (has(A, B0[sb], A0[0]) || has(A, B0[sb], A0[1])));
  sa = sa < la ? sa - 1 : la - 1;
  sb = sb < lb ? sb - 1 : lb - 1;
  return !(has(A, A0[sa], B0[sb]) || has(A, A0[1], B0[sb]) || has(A, B0[1], A0[sa]));
}

/** bm_edgering_pair_order：两圈对齐、同一个方向。 */
function pairOrder(C: Ctx, a: EdgeLoop, b: EdgeLoop): void {
  const { A } = C, T = new Set(b.verts);
  const rotateTo = (v: number) => { const i = b.verts.indexOf(v); b.verts = [...b.verts.slice(i), ...b.verts.slice(0, i)]; };
  if (a.closed && b.closed) {
    let other = -1;
    for (const e of A.edgesOfPoint(a.verts[0])) {
      if (!C.ring.has(e)) continue;
      const [p, q] = A.edgePoints(e), o = p === a.verts[0] ? q : p;
      if (T.has(o)) { other = o; break; }
    }
    if (other < 0) return;
    rotateTo(other);
    if (isFlipped(A, a, b)) { flipLoop(b); rotateTo(other); }
  } else {
    const e = A.edgeRowsOfPair(a.verts[0], b.verts[0])[0];
    if (e === undefined || !C.ring.has(e)) flipLoop(b);
  }
}

/** 把一条边切成 cuts + 1 等份，交回从 from 那头到另一头的一串点（含两头；bm_edge_subdiv_as_loop 交出来的那一串）。 */
function splitEven(A: EditMesh, e: number, from: number, cuts: number): number[] {
  const [p1, p2] = A.edgePoints(e), made: number[] = [];
  let row = e;
  for (let k = cuts; k >= 1; k--) {
    const [np] = A.splitEdges([{ edge: row, t: k / (k + 1) }]);
    made.push(np);
    row = A.edgeRowsOfPair(p1, np)[0];
  }
  const seq = [p1, ...made.reverse(), p2];
  return seq[0] === from ? seq : seq.reverse();
}

/** bm_face_slice：一张面上两串切点一对一对连起来。 */
function sliceFace(C: Ctx, f: number, cuts: number): void {
  const { A } = C, ring = A.ringPoints(f), corners = A.ringCorners(f), n = ring.length;
  const i = corners.findIndex((c) => C.rim.has(A.cornerEdge(c)));
  if (i < 0) return;
  const pool = new Set([f]);
  for (let j = 0; j < cuts; j++) {
    const x = ring[(((i - 1 - j) % n) + n) % n], y = ring[(i + 2 + j) % n];
    if (x === y) break;
    // 找同时有 x、y 又不挨着的那张面
    let target = -1;
    for (const g of pool) {
      if (!A.faceAlive(g)) continue;
      const r = A.ringPoints(g), m = r.length, ix = r.indexOf(x), iy = r.indexOf(y);
      if (ix < 0 || iy < 0) continue;
      if ((ix + 1) % m === iy || (iy + 1) % m === ix) continue;
      target = g; break;
    }
    if (target < 0) break;   // Blender：l_new == nullptr 就停
    const r = A.splitFaces([{ face: target, a: x, b: y }]);
    for (const g of r.faces) { pool.add(g); C.faceOut.add(g); }
    C.faceOut.add(target);
  }
}

/** bm_edgering_pair_subdiv：两圈之间的边都切了，挨着的面都连上。交回每条环上的边切出来的那一串（从 a 那头到 b 那头）。 */
function pairSubdiv(C: Ctx, a: EdgeLoop, b: EdgeLoop, cuts: number): number[][] {
  const { A } = C, T = new Set(b.verts), es: number[] = [], fs: number[] = [], inE = new Set<number>(), inF = new Set<number>();
  for (const v of a.verts) {
    for (const e of A.edgesOfPoint(v)) {
      if (inE.has(e)) continue;
      const [p, q] = A.edgePoints(e), o = p === v ? q : p;
      if (!T.has(o)) continue;
      inE.add(e); es.push(e);
      for (const f of A.facesOnPair(p, q)) if (C.faceOut.has(f) && !inF.has(f)) { inF.add(f); fs.push(f); }
    }
  }
  const rings: number[][] = [];
  while (es.length) {
    const e = es.pop()!;
    C.ring.delete(e);
    const [p, q] = A.edgePoints(e), bSide = T.has(p) ? p : q, aSide = bSide === p ? q : p;
    rings.push(splitEven(A, e, aSide, cuts));
  }
  while (fs.length) sliceFace(C, fs.pop()!, cuts);
  return rings;
}

/** bm_edgering_pair_interpolate：切出来的点摆到位。 */
function interpolate(C: Ctx, nors: Map<number, V3> | null, a: EdgeLoop, b: EdgeLoop, rings: number[][], interp: EdgeringInterp, cuts: number, smooth: number, falloff: number[] | null): void {
  const { A } = C, resolu = cuts + 2;
  calcCenter(A, a); calcCenter(A, b);
  let okA = calcNormal(A, a), okB = calcNormal(A, b);
  const coA = a.co, coB = b.co, elDir = sub(coA, coB), no = normalized(elDir);
  if (!okA) okA = calcNormalAligned(A, a, no);
  if (!okB) okB = calcNormalAligned(A, b, no);
  let noA: V3 = [...a.no] as V3, noB: V3 = [...b.no] as V3;
  if (dot(noA, elDir) > 0) noA = scale(noA, -1);
  if (dot(noB, elDir) < 0) noB = scale(noB, -1);
  let main: V3[] | null = null;
  if (interp === "path" || falloff) {
    const h = handleLength(coA, noA, coB, noB) * smooth;
    const hA = add(coA, scale(noA, h)), hB = add(coB, scale(noB, h));
    main = [];
    for (let i = 0; i < resolu; i++) main.push(bezier(coA, hA, hB, coB, i / (resolu - 1)));
  }
  const move = (v: number, p: V3) => A.movePoints([v], p);
  if (interp === "linear") {
    if (falloff) {
      const coord: V3[] = [];
      for (let i = 0; i < resolu; i++) coord.push(lerp(coA, coB, i / (resolu - 1)));
      for (const r of rings) for (let i = 1; i < resolu - 1; i++) move(r[i], lerp(coord[i], at(A, r[i]), falloff[i]));
    }
    return;
  }
  if (interp === "path") {
    const M = main!, dir: V3[] = new Array(resolu);
    dir[0] = noA; dir[resolu - 1] = scale(noB, -1);
    for (let i = 1; i < resolu - 1; i++) dir[i] = normalized(add(normalized(sub(M[i], M[i - 1])), normalized(sub(M[i + 1], M[i]))));   // bisect_v3_v3v3v3
    // 每一格的转动（从第一格转过来）：Blender 的 quat_array[i] 乘上第一格的逆，第一格的朝向在一来一回里消掉
    const R: Q[] = [[1, 0, 0, 0]];
    for (let i = 1; i < resolu; i++) {
      const ang = angleNormalized(dir[i - 1], dir[i]);
      R.push(ang > 0 ? normQ(mulQQ(axisAngle(cross(dir[i - 1], dir[i]), ang), R[i - 1])) : R[i - 1]);
    }
    const size = (i: number) => (falloff ? falloff[i] : 1);
    // transform_point_by_tri_v3（第 s 格的三角 → 第 t 格的三角）= 相似变换：转、缩放（截面大小之比），截面大小变号 = 在平面里转半圈
    const carry = (p: V3, s: number, t: number): V3 => {
      let local = rotate(conj(R[s]), sub(p, M[s]));
      if ((size(s) < 0) !== (size(t) < 0)) { const d = dir[0], k = 2 * dot(d, local); local = [k * d[0] - local[0], k * d[1] - local[1], k * d[2] - local[2]]; }
      const ratio = size(s) === 0 ? 0 : Math.abs(size(t)) / Math.abs(size(s));
      return add(M[t], scale(rotate(R[t], local), ratio));
    };
    for (const r of rings) {
      const pa = at(A, r[0]), pb = at(A, r[r.length - 1]);
      for (let i = 1; i < resolu - 1; i++) move(r[i], lerp(carry(pa, 0, i), carry(pb, resolu - 1, i), i / (resolu - 1)));
    }
    return;
  }
  // surface
  for (const r of rings) {
    const va = r[0], vb = r[r.length - 1], ca = at(A, va), cb = at(A, vb);
    const na = nors?.get(va) ?? [0, 0, 0] as V3, nb = nors?.get(vb) ?? [0, 0, 0] as V3;
    const h = handleLength(ca, na, cb, nb) * smooth;
    const hA = add(ca, scale(na, h)), hB = add(cb, scale(nb, h));
    for (let i = 1; i < resolu - 1; i++) {
      let p = bezier(ca, hA, hB, cb, i / (resolu - 1));
      if (falloff) p = lerp(main![i], p, falloff[i]);
      move(r[i], p);
    }
  }
}

/**
 * 沿一圈边细分（bmo_subdivide_edgering_exec）。edges = 环上的边。只看四条边以内、还有第二条环上的边的面。
 * 做不了 = 抛 EdgeringRefused（抛之前一格没写）。交回动过的面（原来的和切出来的）。
 */
export function subdivideEdgering(A: EditMesh, edges: readonly number[], o: EdgeringOptions): { readonly faces: number[] } {
  const cuts = o.cuts, interp = o.interpolation ?? "path", smooth = o.smooth ?? 1, shape = o.profileShape ?? "smooth", factor = o.profileFactor ?? 0;
  const C: Ctx = { A, ring: new Set(edges.filter((e) => A.edgeAlive(e))), rim: new Set(), faceOut: new Set() };
  for (const e of edges) {
    if (!A.edgeAlive(e)) continue;
    const [p, q] = A.edgePoints(e);
    for (const f of [...A.facesOnPair(p, q)].sort((x, y) => x - y)) {
      const cs = A.ringCorners(f);
      if (cs.length > 4 || C.faceOut.has(f)) continue;
      if (!cs.some((c) => { const e2 = A.cornerEdge(c); return C.ring.has(e2) && e2 !== e; })) continue;
      C.faceOut.add(f);
      for (const c of cs) { const e2 = A.cornerEdge(c); if (e2 >= 0 && !C.ring.has(e2)) C.rim.add(e2); }
    }
  }
  let falloff: number[] | null = null;
  if (factor !== 0) {
    falloff = [];
    const resolu = cuts + 2;
    for (let i = 0; i < resolu; i++) {
      let fac = i / (resolu - 1);
      fac = Math.abs(1 - 2 * Math.abs(0.5 - fac));
      falloff.push(1 + falloffCalc(shape, fac) * factor);
    }
  }
  const rims = findEdgeLoops(A, [...C.rim].sort((x, y) => x - y));
  if (rims.length < 2) throw new EdgeringRefused("noEdgeRings");
  const work: { a: EdgeLoop; b: EdgeLoop; nors: Map<number, V3> | null }[] = [];
  if (rims.length === 2) {
    const [a, b] = rims;
    if (!overlapAll(C, a, b)) throw new EdgeringRefused("pairNotConnected");
    work.push({ a, b, nors: pairStore(C, a, b, interp) });
  } else {
    // bm_edgering_pair_calc：每圈的第一个点，顺着环上的边找到对面那一圈
    const owner = new Map<number, number>();
    rims.forEach((L, i) => { for (const v of L.verts) owner.set(v, i); });
    const pairs: [number, number][] = [], seen = new Set<string>();
    rims.forEach((L, i) => {
      const v = L.verts[0];
      for (const e of A.edgesOfPoint(v)) {
        if (!C.ring.has(e)) continue;
        const [p, q] = A.edgePoints(e), j = owner.get(p === v ? q : p);
        if (j === undefined || j === i) continue;
        const k = `${Math.min(i, j)},${Math.max(i, j)}`;
        if (!seen.has(k)) { seen.add(k); pairs.push([Math.min(i, j), Math.max(i, j)]); }
      }
    });
    if (!pairs.length) throw new EdgeringRefused("ringsNotConnected");
    for (const [i, j] of pairs) if (overlapAll(C, rims[i], rims[j])) work.push({ a: rims[i], b: rims[j], nors: pairStore(C, rims[i], rims[j], interp) });
  }
  for (const w of work) {
    pairOrder(C, w.a, w.b);
    const rings = pairSubdiv(C, w.a, w.b, cuts);
    interpolate(C, w.nors, w.a, w.b, rings, interp, cuts, smooth, falloff);
  }
  return { faces: [...C.faceOut].filter((f) => A.faceAlive(f)).sort((x, y) => x - y) };
}

