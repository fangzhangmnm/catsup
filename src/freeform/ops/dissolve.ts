// src/freeform/ops/dissolve.ts —— 溶解（去掉点 / 边 / 面，周围的并起来，不开洞）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半；user 11-28「catsup 合并点、溶解重写」）。旧的 src/mesh/ops/delete.ts 里的溶解没沿用。
// 照 Blender 4.5.0 bmo_dissolve.cc 一段一段搬（源码拷在 ~/jupyter/third-party/blender-source/bmesh-operators/）；函数名后注 Blender 原名。
// 底下用的中层动作：并两张面 joinFaces（BM_faces_join_pair）、并一片面 joinFaceRegions（BM_faces_join）、并边 joinEdges（BM_vert_collapse_edge）、分面 splitFaces（BM_face_split）。
// 和 Blender 不一样的（照实写）：
//   · Blender 有几处「把整个网格的点过一遍」（溶解面的 use_verts、溶解边的 use_face_split）；这里只过碰得到的那些点（写的时候接口还没有「所有的点」这一问；同日为按距离合并加了 allPoints，这里不用它：只过碰得到的才不随整个网格走）
//     （给的面上的点 / 记了号的边的两头）。别的点在这一步里边数不会变，结果一样。
//   · 并面时 Blender 先留着里面的边和点、末尾再清（do_del = false）；中层的并面当场去掉。末尾的清理照写，多半没有东西可清。
//   · 并边时 Blender 只合并两条边的「藏」，别的留一边的；我们照每一列的继承规则并（上岸表第 50 件记着「照 Blender 简化」，user 说先不动）。
//     Blender 另有一条「并成的边不藏、两头有藏着的点 = 把边藏起来」：点上没有「藏」这一列，没搬。
//   · 一片面里面的边上还有片外的面：Blender 留着那条边、老面和新面一起在；我们这一片不并（中层 notManifold）。
//   · 有限溶解、溶解退化的在旁边两个文件（dissolve-limit.ts / dissolve-degenerate.ts；2026-11-28 补，Claude Fable 5.2）。
// 照搬下来 Blender 也有的：溶解边的角度容差写的是 RAD2DEGF(0.0001f)（约 0.0057），拿来和弧度比——照抄。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";

type V3 = readonly [number, number, number];
const asc = (xs: Iterable<number>): number[] => [...new Set(xs)].sort((a, b) => a - b);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3): number => hypot(a[0], a[1], a[2]);
/** 两个向量的夹角（angle_v3v3 那一族：先归一，长度是零当 0）。 */
export function angle(a: V3, b: V3): number {
  const la = len(a), lb = len(b);
  if (!(la > 0) || !(lb > 0)) return 0;
  return acos(Math.min(1, Math.max(-1, dot(a, b) / (la * lb))));
}

/** 一张面的法向（BM_face_calc_normal：一圈点的 Newell 法向归一；面积是零 = 0 0 0）。 */
export function faceNormal(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = hypot(n[0], n[1], n[2]);
  return l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
}
/** 走这条边的角（BMesh 的 radial：边上的 loop）。 */
export function loopsOfEdge(A: EditMesh, e: number): number[] {
  const [a, b] = A.edgePoints(e);
  return [...A.cornersOfPoint(a), ...A.cornersOfPoint(b)].filter((c) => A.cornerEdge(c) === e);
}
/** BM_vert_is_edge_pair：点上正好两条边。 */
const isEdgePair = (A: EditMesh, v: number): boolean => A.edgesOfPoint(v).length === 2;
/** 这一次叫溶解改了几下（每个对外的函数开头清零、末尾交回「改没改」）。 */
let touched = 0;
const otherEnd = (A: EditMesh, e: number, v: number): number => { const [a, b] = A.edgePoints(e); return a === v ? b : a; };

/** bm_vert_collapse_edge_and_merge：点上正好两条边 = 去掉这个点、两条边并成一条。并不了（中层说了原因）= 不动。 */
function collapseVert(A: EditMesh, v: number): boolean {
  if (A.whyNotJoinEdges(v) !== "") return false;
  A.joinEdges([v]); touched++;
  return true;
}
/** BM_edge_loop_pair + BM_faces_join_pair：边上正好两张面 = 并成一张。并不了 = 不动。 */
function joinPair(A: EditMesh, e: number): boolean {
  if (A.whyNotJoinFaces(e) !== "") return false;
  A.joinFaces([e]); touched++;
  return true;
}

/** bm_face_split：记了号的点（不是正好两条边的），它在每张多于三个角的面上的角：前后两个点都没记号 = 在前后两个点之间切一刀，把这个点切成一个三角形的尖。
 *  前后两个点之间已经有边 = 不切（BM_face_split 的 no_double）。useEdgeDelete = 切完把这些点上的边连同面一起删掉（撕开边界用）。 */
function faceSplit(A: EditMesh, tagged: ReadonlySet<number>, useEdgeDelete: boolean): void {
  const kill: number[] = [];
  for (const v of asc(tagged)) {
    if (!A.pointAlive(v) || isEdgePair(A, v)) continue;
    for (const c of A.cornersOfPoint(v)) {
      if (!A.cornerAlive(c)) continue;
      const f = A.cornerFace(c);
      if (A.ringCorners(f).length <= 3) continue;
      const next = A.cornerPoint(A.nextCorner(c)), prev = A.cornerPoint(A.prevCorner(c));
      if (tagged.has(next) || tagged.has(prev) || A.edgeRowsOfPair(next, prev).length) continue;
      A.splitFaces([{ face: f, a: next, b: prev }]); touched++;
    }
    if (useEdgeDelete) kill.push(v);
  }
  for (const v of kill) { const es = A.edgesOfPoint(v); if (es.length) { A.deleteEdges(es); touched++; } }
}

/** 清理（三个溶解末尾都有）：记了「可以清」的边没有面走了 = 删；记了「可以清」的点没有边了 = 删。 */
function collect(A: EditMesh, gcEdges: ReadonlySet<number>, gcPoints: ReadonlySet<number>, doEdges = true): void {
  if (doEdges) { const es = asc(gcEdges).filter((e) => A.edgeAlive(e) && !loopsOfEdge(A, e).length); if (es.length) { A.deleteEdges(es); touched++; } }
  const ps = asc(gcPoints).filter((p) => A.pointAlive(p) && !A.edgesOfPoint(p).length);
  if (ps.length) { A.deletePoints(ps); touched++; }
}
/** 一张面的一圈点和边都记成「可以清」。 */
function tagFace(A: EditMesh, f: number, gcEdges: Set<number>, gcPoints: Set<number>): void {
  for (const c of A.ringCorners(f)) { gcPoints.add(A.cornerPoint(c)); const e = A.cornerEdge(c); if (e >= 0) gcEdges.add(e); }
}

export interface DissolveVertsOptions {
  /** 先把点从周围的面上切成三角形的尖再溶（Blender 的 use_face_split；默认关）：周围的面不会并成一张大的。 */
  readonly faceSplit?: boolean;
  /** 边界上的点：切完把它连同那几个尖一起删掉，边界往里缩（use_boundary_tear；默认关）。 */
  readonly boundaryTear?: boolean;
}
/** 溶解点（bmo_dissolve_verts_exec）。交回改没改。正好两条边的点 = 去掉、两条边并成一条；别的点 = 隔着它的每条边把两边的面并起来，点自己最后没了。 */
export function dissolveVerts(A: EditMesh, verts: readonly number[], o: DissolveVertsOptions = {}): boolean {
  touched = 0;
  const vs = asc(verts).filter((v) => A.pointAlive(v)), mark = new Set(vs), gcPoints = new Set(vs), gcEdges = new Set<number>();
  if (o.faceSplit) faceSplit(A, mark, false);
  if (o.boundaryTear) {
    const tear = new Set(vs.filter((v) => A.pointAlive(v) && !isEdgePair(A, v) && A.edgesOfPoint(v).some((e) => loopsOfEdge(A, e).length === 1)));
    faceSplit(A, tear, true);
  }
  for (const v of vs) {
    if (!A.pointAlive(v)) continue;
    const cs = A.cornersOfPoint(v);
    for (const c of cs) tagFace(A, A.cornerFace(c), gcEdges, gcPoints);
    if (cs.length) {   // 点上有面：点上没有面走的边删掉（Blender 只在 e_first 不空时做）
      const wire = A.edgesOfPoint(v).filter((e) => !loopsOfEdge(A, e).length);
      if (wire.length) { A.deleteEdges(wire); touched++; }
    }
  }
  const pair = new Set(vs.filter((v) => A.pointAlive(v) && isEdgePair(A, v)));   // 先记下（边改边查会跟着变）
  for (const v of vs) {
    if (pair.has(v) || !A.pointAlive(v)) continue;
    for (const e of A.edgesOfPoint(v)) { if (!A.pointAlive(v)) break; if (A.edgeAlive(e)) joinPair(A, e); }
  }
  collect(A, gcEdges, new Set(), true);
  for (const v of vs) if (A.pointAlive(v) && isEdgePair(A, v)) collapseVert(A, v);
  collect(A, new Set(), gcPoints, false);
  return touched > 0;
}

/** bmo_find_end_of_chain：从 e 的 v 这一头出去，一路都是「正好两条边」的点就一直走，走到头交回那个点。
 *  flag：走过的边记进去；走到已经记过的边 = 交回 −1（这一串别人走过了）。绕回出发的点 = −1。 */
function findEndOfChain(A: EditMesh, e: number, v: number, flag: Set<number>): number {
  const init = v;
  while (isEdgePair(A, v)) {
    const es = A.edgesOfPoint(v);
    e = es[0] === e ? es[1] : es[0];
    v = otherEnd(A, e, v);
    if (flag.has(e)) return -1;
    flag.add(e);
    if (v === init) return -1;
  }
  return v;
}
/** bmo_vert_tagged_edges_count_at_most。 */
function taggedCountAtMost(A: EditMesh, v: number, tag: ReadonlySet<number>, max: number): number {
  let n = 0;
  for (const e of A.edgesOfPoint(v)) { if (tag.has(e)) n++; if (n === max) return n; }
  return n;
}
/** bmo_vert_touches_unselected_face：这个点上有没有一张面，它在这个点上的两条边都没记号（溶了这个点会改到一张没选的面）。已经记了要溶的点 = 不再查。 */
function touchesUnselectedFace(A: EditMesh, v: number, vertMark: ReadonlySet<number>, edgeTag: ReadonlySet<number>): boolean {
  if (vertMark.has(v)) return false;
  for (const c of A.cornersOfPoint(v)) if (!edgeTag.has(A.cornerEdge(c)) && !edgeTag.has(A.cornerEdge(A.prevCorner(c)))) return true;
  return false;
}
/** 点的法向（Blender 的 v->no：点上每张面的法向照它在这个点上的角的大小加权）。 */
function vertNormal(A: EditMesh, v: number): V3 {
  const at = A.pointAt(v), n = [0, 0, 0];
  for (const c of A.cornersOfPoint(v)) {
    const w = angle(sub(A.pointAt(A.cornerPoint(A.prevCorner(c))), at), sub(A.pointAt(A.cornerPoint(A.nextCorner(c))), at)), fn = faceNormal(A, A.cornerFace(c));
    for (let k = 0; k < 3; k++) n[k] += w * fn[k];
  }
  const l = hypot(n[0], n[1], n[2]);
  return l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
}
/** bmo_vert_calc_edge_angle_blended：正好两条边的点上，两条边拐了多少（0 = 一条直线）。两边各一张面时，照两张面折得多厉害，把「绕着点的法向量」的拐角和直接量的拐角混起来。 */
function edgeAngleBlended(A: EditMesh, v: number): number {
  const [e0, e1] = A.edgesOfPoint(v), a = A.pointAt(otherEnd(A, e0, v)), b = A.pointAt(otherEnd(A, e1, v)), at = A.pointAt(v);
  let ang = Math.PI - angle(sub(a, at), sub(b, at));
  const ls = loopsOfEdge(A, e0);
  if (ls.length === 2) {
    const na = faceNormal(A, A.cornerFace(ls[0])), nb = faceNormal(A, A.cornerFace(ls[1]));
    const raw = Math.min(1, Math.max(0, -dot(na, nb)));
    // angle_on_axis_v3v3v3_v3：两条边先投到垂直于点的法向的平面上再量
    const n = vertNormal(A, v), proj = (x: V3): V3 => { const d = dot(x, n); return [x[0] - d * n[0], x[1] - d * n[1], x[2] - d * n[2]]; };
    const normalAngle = Math.PI - angle(proj(sub(a, at)), proj(sub(b, at)));
    ang = raw * ang + (1 - raw) * normalAngle;   // interpf(angle, normal_angle, raw_factor)
  }
  return ang;
}

export interface DissolveEdgesOptions {
  /** 溶完边，把因此只剩两条边的点也溶掉（use_verts；默认开，同 Blender 的溶解边）。 */
  readonly useVerts?: boolean;
  /** 先把边两头的点从别的面上切成三角形的尖（use_face_split；默认关）。 */
  readonly faceSplit?: boolean;
  /** 点上两条边拐得超过这个角度（弧度）就不溶这个点（angle_threshold；默认 π = 不限）。0 = 一个点都不溶。 */
  readonly angleThreshold?: number;
}
/** 溶解边（bmo_dissolve_edges_exec；交回改没改）：每条两边正好各一张面的边，把两张面并成一张；边上没有面、只有一张、多于两张的不动。 */
export function dissolveEdges(A: EditMesh, edges: readonly number[], o: DissolveEdgesOptions = {}): boolean {
  touched = 0;
  const es = asc(edges).filter((e) => A.edgeAlive(e));
  const eps = 0.0001 * (180 / Math.PI), threshold = o.angleThreshold ?? Math.PI;
  const useVerts = (o.useVerts ?? true) && threshold > eps, dissolveAll = threshold > Math.PI - eps, useFaceSplit = o.faceSplit === true;
  const tag = new Set<number>(useFaceSplit || useVerts ? es : []), chain = new Set<number>();
  const gcEdges = new Set<number>(), gcPoints = new Set<number>(), vertMark = new Set<number>();
  /** 这条边两边正好各一张面 = 那两张面；不是 = 空。 */
  const facePair = (e: number): number[] => { const ls = loopsOfEdge(A, e); return ls.length === 2 ? ls.map((c) => A.cornerFace(c)) : []; };

  for (const e of es) {
    const [v1, v2] = A.edgePoints(e);
    if (isEdgePair(A, v1) || isEdgePair(A, v2)) chain.add(e);   // 一串边里的一段：两头的点照老规矩都溶，不受角度限制
    const fs = facePair(e);
    if (!fs.length) continue;
    for (const f of fs) tagFace(A, f, gcEdges, gcPoints);
    if (useVerts && chain.has(e)) { findEndOfChain(A, e, v1, tag); findEndOfChain(A, e, v2, tag); }   // 这一串没选的那几段也会跟着并掉：一起记号，好数「溶完还剩几条边」
  }
  if (useVerts) {
    for (const e of es) {
      const fs = facePair(e);
      if (!fs.length) continue;
      const tris = A.ringCorners(fs[0]).length === 3 && A.ringCorners(fs[1]).length === 3;
      for (const end of A.edgePoints(e)) {
        let v = end;
        // 两张三角形并成四边形（反三角化）：别把四边形的角也溶掉
        if (tris && taggedCountAtMost(A, v, tag, 2) === 1) continue;
        if (isEdgePair(A, v)) v = findEndOfChain(A, e, v, chain);   // 一串的头上才是碰到别的几何的地方，到那里去查
        if (v < 0) continue;
        // 几条要溶的边在一个点上碰头，点上还有没选的面：穿过环切线的、丁字顶在环切线上的要溶；只是从一个角上路过的不溶
        if (touchesUnselectedFace(A, v, vertMark, tag) && taggedCountAtMost(A, v, tag, 2) !== 1) continue;
        vertMark.add(v);
      }
    }
  }
  if (useFaceSplit) {
    // Blender 过整个网格的点：记号边以外剩不到三条边的。没有记号边的点要么本来就不到三条边（什么都不切）、要么不合条件，所以只看记号边的两头
    const vtag = new Set<number>();
    for (const e of tag) for (const v of A.edgePoints(e)) if (A.edgesOfPoint(v).filter((x) => !tag.has(x)).length <= 2) vtag.add(v);
    faceSplit(A, vtag, false);
  }
  for (const e of es) if (A.edgeAlive(e)) joinPair(A, e);
  collect(A, gcEdges, gcPoints);
  if (useVerts) {
    for (const v of asc(vertMark)) {
      if (!A.pointAlive(v) || !isEdgePair(A, v)) { vertMark.delete(v); continue; }
      if (dissolveAll) continue;
      const [e0, e1] = A.edgesOfPoint(v);
      if (chain.has(e0) || chain.has(e1)) continue;
      if (edgeAngleBlended(A, v) > threshold - eps) vertMark.delete(v);
    }
    // 另起一遍再溶：边溶边量的话，前面溶掉的会改掉后面量到的角度
    for (const v of asc(vertMark)) if (A.pointAlive(v) && isEdgePair(A, v)) collapseVert(A, v);
  }
  return touched > 0;
}

export interface DissolveFacesOptions {
  /** 并完，把因此只剩两条边的点也溶掉（use_verts；默认关，同 Blender 的溶解面）。 */
  readonly useVerts?: boolean;
}
/** 溶解面（bmo_dissolve_faces_exec）：给的面里隔着「正好两张面的边」连着的算一片，每一片（两张以上）并成一张。并不了的那一片不动。交回并成的面。 */
export function dissolveFaces(A: EditMesh, faces: readonly number[], o: DissolveFacesOptions = {}): number[] {
  const fs = asc(faces).filter((f) => A.faceAlive(f)), mark = new Set(fs), seen = new Set<number>(), out: number[] = [];
  // Blender 记的是整个网格里「一开始不是正好两条边」的点；会变的只有这些面上的点
  const facePoints = asc(fs.flatMap((f) => A.ringPoints(f)));
  const notPair = o.useVerts ? facePoints.filter((v) => !isEdgePair(A, v)) : [];
  const regions: number[][] = [];
  for (const f0 of fs) {
    if (seen.has(f0)) continue;
    // 一片：BMW_ISLAND_MANIFOLD——只隔着正好两张面的边走，只走记了号的面
    const region: number[] = [], stack = [f0];
    seen.add(f0);
    while (stack.length) {
      const f = stack.pop()!;
      region.push(f);
      for (const c of A.ringCorners(f)) {
        const ls = loopsOfEdge(A, A.cornerEdge(c));
        if (ls.length !== 2) continue;
        const g = A.cornerFace(ls[0]) === f ? A.cornerFace(ls[1]) : A.cornerFace(ls[0]);
        if (g !== f && mark.has(g) && !seen.has(g)) { seen.add(g); stack.push(g); }
      }
    }
    if (region.length >= 2) regions.push(region);
  }
  for (const region of regions) {
    if (A.whyNotJoinFaceRegion(region) !== "") continue;   // Blender 3.0 起：一片并不了不算整条失败，接着做别的片
    out.push(A.joinFaceRegions([region])[0]); touched++;
  }
  for (const v of notPair) if (A.pointAlive(v) && isEdgePair(A, v)) collapseVert(A, v);
  return out;
}
