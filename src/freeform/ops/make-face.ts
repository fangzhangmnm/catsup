// src/freeform/ops/make-face.ts —— 造面（Blender F）的规矩：选区说的是哪一种面、点序、朝向、「会坏吗」（大刀第四十刀，施工单 ai-docs/20261121-big-knife-workorder.md「第四十刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，五十一刀之后的三件之二）：做不成的原因从一句人话换成代号 + 字段（统筹批的六个 + 表外暂定几个），人话留作 why；cannotFill 拿掉。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟）：照统筹改——顺着填两头都不行 = 两头各说一句（bothEndsBlocked 拿掉）；facesNotPointsOrEdges → facesGiven；计划做不成交回几句（FaceRefused）。
// 大刀第四十六刀（edited 2026-11-26 by Claude Opus 5.5）：从 kernel/ 搬进 ops/（算法只对着接口 kernel/edit-mesh.ts 写）；读只经 MeshView，造经 EditMesh（下面的 fillFaces = 原来命令里那一段，原样搬）。判法一个字没改。
// 规矩照老的 src/mesh/ops/make-face.ts + duplicate.ts 的 edgeLoops / orientAsHole / loneFaceRim / faceExists / faceBlocker / looseFrame / ringNewell
// + split.ts ringCrossing + kernel/geom.ts segIntersections 原样搬（判法、门槛、人话一字没改）；只换了碰数据的那一半：
//   · 规矩只读（MeshView）；造 = fillFaces 调接口的「建面」「补边」。
//   · 边 = 点对。表里没有那一行的面边也算边（这条是从老内核读表的做法继承来的；改不改成「每条面边都有一行」见上岸表第 53 件）：
//     「点上的边」= 边行的另一头 ∪ 面环上的前后两个点；「这对点有没有边」= 有边行或有面走过。
//   · 先后：选区的边照行号、点照行号排（老的照内核的号排，内核的号是读表时按行的先后给的；面边先造的那几条例外——老结构的约定，不搬）。
//     「一个点上的开口边」照另一头的行号排（老的照内核里挂边的先后）。
//   · 坐标是米（表里存微米，读出来 / 1e6），所以容差（Q = 1e-6 m 的量化格）和老的一样。
// 没搬的：eye（朝着眼睛）——命令从来不给（老的命令传 null）；桥接——这条命令走不到（选两圈就拒绝）。
import type { EditMesh, MeshComment, MeshView } from "../kernel/edit-mesh.ts";
import { atan2, hypot } from "../../utilities/exact-math/index.ts";
const sq = (v: number): number => v * v;   // 平方用乘法：`x ** 2` 和 Math.pow 一样是引擎近似，规范不保证逐位

type Pt3 = { readonly x: number; readonly y: number; readonly z: number };
type Pt = { readonly x: number; readonly y: number };
export interface FaceSel { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] }
export type FacePlan =
  | { readonly kind: "fill"; readonly ring: readonly number[] }   // ① 补洞：这一圈（已经照洞的朝向排好）
  | { readonly kind: "ring"; readonly ring: readonly number[] }
  | { readonly kind: "edge"; readonly a: number; readonly b: number };
/** 做不成的原因 = 代号 + 字段（统筹 11-26 批的六个 + 表外暂定的几个）；why = 原来那句人话，只给开发。 */
export type FaceRefusal = MeshComment & { readonly why: string };
/** 计划做不成 = 一句或几句（顺着填两头都不行 = 两头各说一句）。 */
export type FaceRefused = readonly FaceRefusal[];
const no = (code: string, fields: Readonly<Record<string, string | number>>, why: string): FaceRefusal => ({ code, ...fields, why });
/** 这对点的边行（面边没有边行 = 带两个点）。 */
const edgeOf = (A: MeshView, a: number, b: number): Readonly<Record<string, number>> => { const e = A.edgeRowsOfPair(a, b); return e.length ? { edge: Math.min(...e) } : { a, b }; };

// ---- 读（米、点对）
const P = (A: MeshView, v: number): Pt3 => { const [x, y, z] = A.pointAt(v); return { x, y, z }; };
/** 点上的边的另一头（照行号升序，不重复）。 */
function around(A: MeshView, v: number): number[] {
  const s = new Set<number>();
  for (const e of A.edgesOfPoint(v)) { const [a, b] = A.edgePoints(e); if (a === v && b !== v) s.add(b); else if (b === v && a !== v) s.add(a); }
  for (const f of A.facesOfPoint(v)) { const r = A.ringPoints(f), i = r.indexOf(v); if (i >= 0) { s.add(r[(i + 1) % r.length]); s.add(r[(i + r.length - 1) % r.length]); } }
  s.delete(v);
  return [...s].sort((a, b) => a - b);
}
const hasEdge = (A: MeshView, a: number, b: number): boolean => A.edgeRowsOfPair(a, b).length > 0 || A.facesOnPair(a, b).length > 0;
const nFaces = (A: MeshView, a: number, b: number): number => A.facesOnPair(a, b).length;
const sharedFace = (A: MeshView, v: number, x: number, y: number): number | undefined => { const fy = A.facesOnPair(v, y); return A.facesOnPair(v, x).find((f) => fy.includes(f)); };   // 边 v–x 和边 v–y 挨的同一张面（没有 = undefined）
const shareFace = (A: MeshView, v: number, x: number, y: number): boolean => sharedFace(A, v, x, y) !== undefined;

// ---- 几何（照抄 kernel/geom.ts、duplicate.ts）
const Q = 1e-6, EPS = Q / 2;
const sub = (a: Pt3, b: Pt3): Pt3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Pt3, b: Pt3): Pt3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a: Pt3, b: Pt3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Pt3): number => hypot(a.x, a.y, a.z);
const d2 = (a: Pt3, b: Pt3): number => sq(a.x - b.x) + sq(a.y - b.y) + sq(a.z - b.z);
const quantize = (p: Pt): Pt => ({ x: Math.round(p.x / Q) * Q, y: Math.round(p.y / Q) * Q });
const samePt = (a: Pt, b: Pt): boolean => Math.abs(a.x - b.x) <= EPS && Math.abs(a.y - b.y) <= EPS;
const cross2 = (o: Pt, a: Pt, b: Pt): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function segIntersections(a1: Pt, a2: Pt, b1: Pt, b2: Pt): Pt[] {
  const dax = a2.x - a1.x, day = a2.y - a1.y, dbx = b2.x - b1.x, dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx, lenA = hypot(dax, day), lenB = hypot(dbx, dby);
  if (lenA <= EPS || lenB <= EPS) return [];
  if (Math.abs(denom) / (lenA * lenB) < 1e-12) {
    if (Math.abs(cross2(a1, a2, b1)) / lenA > EPS) return [];
    const tOf = (p: Pt): number => ((p.x - a1.x) * dax + (p.y - a1.y) * day) / (lenA * lenA);
    let t1 = tOf(b1), t2 = tOf(b2);
    if (t1 > t2) [t1, t2] = [t2, t1];
    const lo = Math.max(0, t1), hi = Math.min(1, t2);
    if (hi < lo - EPS / lenA) return [];
    const at = (t: number): Pt => quantize({ x: a1.x + t * dax, y: a1.y + t * day });
    const p1 = at(lo), p2 = at(hi);
    return samePt(p1, p2) ? [p1] : [p1, p2];
  }
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom, s = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;
  const tolT = EPS / lenA, tolS = EPS / lenB;
  if (t < -tolT || t > 1 + tolT || s < -tolS || s > 1 + tolS) return [];
  return [quantize({ x: a1.x + t * dax, y: a1.y + t * day })];
}
function ringCrossing(q: readonly Pt[]): boolean {
  const m = q.length;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    if (j === i) continue;
    const hits = segIntersections(q[i], q[(i + 1) % m], q[j], q[(j + 1) % m]), adjacent = j === (i + 1) % m || i === (j + 1) % m;
    if (adjacent ? hits.length > 1 : hits.length > 0) return true;
  }
  return false;
}
/** 环的 Newell 法向（长度 = 面积的两倍）。 */
function newell(A: MeshView, ring: readonly number[]): Pt3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < ring.length; i++) { const p = P(A, ring[i]), q = P(A, ring[(i + 1) % ring.length]); x += (p.y - q.y) * (p.z + q.z); y += (p.z - q.z) * (p.x + q.x); z += (p.x - q.x) * (p.y + q.y); }
  return { x, y, z };
}
/** 一组点（不看点序）的平面：形心 c、离形心最远那个点的方向 u、和 u 张成面积最大的那个点定法向 n、w = n × u；全在一条线上 = null。 */
function looseFrame(Ps: readonly Pt3[]): { c: Pt3; u: Pt3; w: Pt3; n: Pt3 } | null {
  if (Ps.length < 3) return null;
  const c = Ps.reduce((s, p) => ({ x: s.x + p.x / Ps.length, y: s.y + p.y / Ps.length, z: s.z + p.z / Ps.length }), { x: 0, y: 0, z: 0 });
  const d = (p: Pt3): Pt3 => sub(p, c);
  let far = 0, scale = 0; for (let i = 0; i < Ps.length; i++) { if (d2(Ps[i], c) > d2(Ps[far], c)) far = i; for (const q of Ps) scale = Math.max(scale, d2(Ps[i], q)); }
  let n: Pt3 = { x: 0, y: 0, z: 0 }; for (const p of Ps) { const m = cross(d(Ps[far]), d(p)); if (len(m) > len(n)) n = m; }
  if (len(n) <= 1e-9 * Math.max(scale, 1e-12)) return null;
  const lu = len(d(Ps[far])), u = { x: d(Ps[far]).x / lu, y: d(Ps[far]).y / lu, z: d(Ps[far]).z / lu }, ln = len(n), N = { x: n.x / ln, y: n.y / ln, z: n.z / ln };
  return { c, u, w: cross(N, u), n: N };
}

// ---- 「会坏吗」、已经有了吗
/** 已经有一张面正好是这组点（不看顺序）。 */
function faceExists(A: MeshView, ring: readonly number[]): boolean { return existingFace(A, ring) !== undefined; }
/** 正好是这组点的那张面（没有 = undefined）。 */
function existingFace(A: MeshView, ring: readonly number[]): number | undefined {
  const want = [...ring].sort((a, b) => a - b).join(",");
  return A.facesOfPoint(ring[0]).find((f) => [...A.ringPoints(f)].sort((a, b) => a - b).join(",") === want);
}
/** 造这张面会坏的情况（代号 + 字段，why = 人话）；没有 = null。计划和造之前各核一遍。 */
export function faceBlocker(A: MeshView, ring: readonly number[]): FaceRefusal | null {
  if (ring.length < 3 || new Set(ring).size !== ring.length) return no("tooFewElements", { kind: "point", need: 3, got: new Set(ring).size }, "点不够——至少要三个不同的点");
  const Ps = ring.map((v) => P(A, v)), fr = looseFrame(Ps);
  if (!fr) return no("pointsOnOneLine", {}, "这些点在一条线上，造不出有面积的面");
  const q = Ps.map((p) => { const r = sub(p, fr.c); return { x: dot(r, fr.u), y: dot(r, fr.w) }; });
  if (ringCrossing(q)) return no("ringCrossesItself", {}, "这些点按这个顺序连起来会自己交叉（打结了）");
  const n = newell(A, ring);
  let scale = 0; for (const v of Ps) for (const w of Ps) scale = Math.max(scale, d2(v, w));
  if (len(n) <= 1e-9 * Math.max(scale, 1e-12)) return no("ringHasNoArea", {}, "这些点围不出面积");
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (nFaces(A, a, b) >= 2) return no("edgeWouldHaveThreeFaces", edgeOf(A, a, b), "会造出一条边挂三张面（有一条边两边都已经有面了）"); }
  const f = existingFace(A, ring);
  if (f !== undefined) return no("faceAlreadyExists", { face: f }, "这里已经有这张面了");
  return null;
}
/** 这一圈正好是孤零零一张面的边（圈上每条边只挂这一张面）= 补洞会在它背面叠一张。 */
function loneFaceRim(A: MeshView, loop: readonly number[]): boolean {
  if (!faceExists(A, loop)) return false;
  for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; if (!hasEdge(A, a, b) || nFaces(A, a, b) !== 1) return false; }
  return true;
}

// ---- 圈、朝向
/** 选中的边（或只选了点时：选中点之间开口的边）连成的圈。每个点在圈里恰好连两条 = 合格；不合格 = 人话错误。 */
function edgeLoops(A: MeshView, edges: readonly number[], points: readonly number[]): number[][] | string {
  let pairs: (readonly [number, number])[] = edges.map((e) => A.edgePoints(e));
  if (!pairs.length && points.length) {   // 只选了点：选中点之间、开口的边（只挨一张面或没有面）
    const vs = new Set(points);
    pairs = [];
    for (const v of [...vs].sort((a, b) => a - b)) for (const w of around(A, v)) if (w > v && vs.has(w) && nFaces(A, v, w) <= 1) pairs.push([v, w]);
  }
  if (pairs.length < 3) return "要先选一圈开口的边（至少三条），或者一圈点";
  const adj = new Map<number, number[]>();
  for (const [x, y] of pairs) for (const [a, b] of [[x, y], [y, x]]) { const l = adj.get(a) ?? []; l.push(b); adj.set(a, l); }
  for (const [, l] of adj) if (l.length !== 2) return "选的边要首尾相连成圈（每个点正好连两条）";
  const seen = new Set<number>(), loops: number[][] = [];
  for (const start of [...adj.keys()].sort((a, b) => a - b)) {
    if (seen.has(start)) continue;
    const ring = [start]; seen.add(start);
    let prev = start, cur = Math.min(...adj.get(start)!);
    while (cur !== start) { ring.push(cur); seen.add(cur); const nx = adj.get(cur)!.find((x) => x !== prev)!; prev = cur; cur = nx; }
    loops.push(ring);
  }
  return loops;
}
/** 让这一圈的方向和旁边已有的面一致：填出来的面过共享边要和邻面反向。旁边没有面 = 原样。 */
function orientAsHole(A: MeshView, ring: readonly number[]): number[] {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], fs = A.facesOnPair(a, b);
    if (fs.length !== 1) continue;
    const fv = A.ringPoints(fs[0]), j = fv.indexOf(a);
    return j >= 0 && fv[(j + 1) % fv.length] === b ? [...ring].reverse() : [...ring];   // 邻面走 a → b：新面要走 b → a
  }
  return [...ring];
}
/** 朝向：有开口边挨着邻面 = 和邻面反向（同补洞）；只沾到点 = 和这些点上的面大致同向；都没有 = 原样。 */
function orient(A: MeshView, ring: readonly number[]): number[] {
  for (let i = 0; i < ring.length; i++) if (nFaces(A, ring[i], ring[(i + 1) % ring.length]) === 1) return orientAsHole(A, ring);
  const n = newell(A, ring), seen = new Set<number>();
  let acc: Pt3 = { x: 0, y: 0, z: 0 };
  for (const v of ring) for (const f of A.facesOfPoint(v)) if (!seen.has(f)) { seen.add(f); const m = newell(A, A.ringPoints(f)), l = len(m); if (l > 0) acc = { x: acc.x + m.x / l, y: acc.y + m.y / l, z: acc.z + m.z / l }; }
  if (len(acc) > 1e-9) return dot(n, acc) >= 0 ? [...ring] : [...ring].reverse();
  return [...ring];
}

// ---- 顺着填（Blender 单边 / 单点 F；出处见老的 make-face.ts 头注释）
const FILL_CORNER_FROM_VERTEX = true;
/** 点 v 上除了 v–not 之外的开口边（只挨一张面或没有面），交另一头。 */
const openAt = (A: MeshView, v: number, not: number): number[] => around(A, v).filter((w) => w !== not && nFaces(A, v, w) <= 1);
/** 顺着填里 faceBlocker 说的：代号字段照旧，why 前面加「顺着填：」。 */
const alongFill = (r: FaceRefusal): FaceRefusal => ({ ...r, why: `顺着填：${r.why}` });
function stripFromEdge(A: MeshView, e: number, a: number, b: number): FacePlan | FaceRefused {
  if (nFaces(A, a, b) >= 2) return [no("edgeHasTwoFaces", { edge: e }, "顺着填：这条边两边都有面了，不在洞边上（选洞边上的一条边再按）")];
  const na = openAt(A, a, b).filter((w) => !shareFace(A, a, w, b)), nb = openAt(A, b, a).filter((w) => !shareFace(A, b, w, a));
  const say = (n: number[]): string => (n.length === 0 ? "接不上开口边（不在洞边上）" : `分叉了（那个点上有 ${n.length} 条开口边，不知道往哪接）`);
  if (na.length !== 1 || nb.length !== 1) {   // 哪一头不行就说哪一头（两头都不行 = 两句）；统筹 11-26：不另起「两头都不行」的代号
    const end = (v: number, n: number[]): FaceRefusal => { const why = `顺着填：这条边的一头${say(n)}`; return n.length === 0 ? no("noOpenEdgeAtPoint", { point: v }, why) : no("openEdgesBranchAtPoint", { point: v, count: n.length }, why); };
    return [...(na.length !== 1 ? [end(a, na)] : []), ...(nb.length !== 1 ? [end(b, nb)] : [])];
  }
  const a2 = na[0], b2 = nb[0], ring = a2 === b2 ? [a, b, a2] : [a, b, b2, a2];
  const why = faceBlocker(A, ring);
  if (why) return [alongFill(why)];
  return { kind: "ring", ring: orient(A, ring) };
}
function cornerFromVertex(A: MeshView, v: number): FacePlan | FaceRefused {
  const n = openAt(A, v, -1);
  if (n.length === 0) return [no("noOpenEdgeAtPoint", { point: v }, "顺着填：这个点不在洞边上（接不上两条开口边）")];
  if (n.length === 1) return [no("oneOpenEdgeAtPoint", { point: v }, "顺着填：这个点不在洞边上（接不上两条开口边）")];
  if (n.length > 2) return [no("openEdgesBranchAtPoint", { point: v, count: n.length }, `顺着填：这个点分叉了（有 ${n.length} 条开口边，不知道补哪个角）`)];
  if (nFaces(A, v, n[0]) !== nFaces(A, v, n[1])) return [no("wireAndFaceEdgesAtPoint", { point: v }, "顺着填：这个点的两条边一条是裸线、一条挨着面，不知道往哪补")];
  const shared = sharedFace(A, v, n[0], n[1]);
  if (shared !== undefined) return [no("openEdgesOnSameFace", { point: v, face: shared }, "顺着填：这个点的两条开口边挨着同一张面（是那张面的尖角，不是洞的拐角）")];
  const ring = [v, n[0], n[1]], why = faceBlocker(A, ring);
  if (why) return [alongFill(why)];
  return { kind: "ring", ring: orient(A, ring) };
}

/**
 * 选区说的是哪一种面（只读）。认的选法照老的：① 一圈开口的边 / 这一圈上的点 = 补洞；② 沿现成的边连成一条不闭合的链 = 把两头接上；
 * ③ 两条不相邻的边 = 四边形；④ 散的点 = 按最贴合的平面绕一圈；⑤ 两个点 = 连一条边；⑥ 只选一条边 / 一个点 = 顺着填。做不了 = 代号 + 字段（why = 人话原因）。
 * sel 里都是活着的行、没有重复（命令那边查过）。
 */
export function planMakeFace(A: MeshView, sel: FaceSel): FacePlan | FaceRefused {
  const selE = [...sel.edges].sort((a, b) => a - b), selV = [...sel.points];
  const V = [...new Set([...selV, ...selE.flatMap((e) => [...A.edgePoints(e)])])].sort((a, b) => a - b);
  if (!V.length) return [sel.faces.length ? no("facesGiven", {}, "选的是面——要选点或边（选一圈边 / 几个点）") : no("tooFewElements", { kind: "element", need: 1, got: 0 }, "先选点或边")];
  if (!sel.faces.length && selE.length === 1) { const [a, b] = A.edgePoints(selE[0]); if (selV.every((v) => v === a || v === b)) return stripFromEdge(A, selE[0], a, b); }
  if (FILL_CORNER_FROM_VERTEX && !sel.faces.length && !selE.length && selV.length === 1) return cornerFromVertex(A, selV[0]);
  // ① 补洞
  const loops = edgeLoops(A, selE, selE.length ? [] : selV);
  if (typeof loops !== "string") {
    if (loops.length === 1 && loops[0].length === V.length) {
      const why = faceBlocker(A, loops[0]);
      if (why) return [why];
      if (loneFaceRim(A, loops[0])) return [no("faceAlreadyExists", { face: existingFace(A, loops[0])! }, "这里已经有这张面了（选的是一张面的边，不是洞）")];   // loneFaceRim 先查过有这张面
      return { kind: "fill", ring: orientAsHole(A, loops[0]) };
    }
    if (loops.length > 1) return [no("moreThanOneLoop", { count: loops.length }, `选了 ${loops.length} 圈——一次补一圈；两圈之间连一圈四边形用右键「补洞 / 桥接」`)];
  }
  if (V.length < 2) return [no("tooFewElements", { kind: "point", need: 2, got: V.length }, "点不够——至少要两个点（两个点 = 连一条边，三个以上 = 一张面）")];
  // ⑤ 两个点
  if (V.length === 2) {
    const [a, b] = V;
    if (hasEdge(A, a, b)) return [selE.length ? no("tooFewElements", { kind: "point", need: 3, got: 2 }, "点不够——一条边造不出面，至少要三个点") : no("edgeAlreadyExists", edgeOf(A, a, b), "这两个点之间已经有边了")];
    return { kind: "edge", a, b };
  }
  let ring: number[] | null = null;
  // ③ 两条不相邻的边 = 四边形
  if (selE.length === 2 && V.length === 4 && selV.every((v) => V.includes(v))) {
    const [a0, a1] = A.edgePoints(selE[0]), [b0, b1] = A.edgePoints(selE[1]);
    const straight = d2(P(A, a1), P(A, b0)) + d2(P(A, a0), P(A, b1)) <= d2(P(A, a1), P(A, b1)) + d2(P(A, a0), P(A, b0));
    ring = straight ? [a0, a1, b0, b1] : [a0, a1, b1, b0];
  }
  // ② 链：选了边 = 只看选中的边；只选了点 = 这些点之间现成的边
  if (!ring) {
    const vs = new Set(V), pairs: (readonly [number, number])[] = selE.length ? selE.map((e) => A.edgePoints(e)) : [];
    if (!selE.length) for (const v of V) for (const w of around(A, v)) if (w > v && vs.has(w)) pairs.push([v, w]);
    if (pairs.length === V.length - 1) {
      const adj = new Map<number, number[]>(V.map((v) => [v, []]));
      for (const [a, b] of pairs) { adj.get(a)!.push(b); adj.get(b)!.push(a); }
      const ends = V.filter((v) => adj.get(v)!.length === 1);
      if (ends.length === 2 && V.every((v) => adj.get(v)!.length <= 2)) {
        const path = [ends[0]]; let prev = -1, cur = ends[0];
        while (path.length < V.length) { const nx = adj.get(cur)!.find((x) => x !== prev); if (nx === undefined) break; prev = cur; cur = nx; path.push(cur); }
        if (path.length === V.length) ring = path;
      }
    }
  }
  // ④ 散的点：先用 looseFrame 的法向排一遍，再用排好的环的 Newell 法向重排一遍
  if (!ring) {
    const Ps = V.map((v) => P(A, v)), fr = looseFrame(Ps);
    const order = (n: Pt3, u: Pt3, c: Pt3): number[] => { const W = cross(n, u); return V.map((v, i) => ({ v, t: atan2(dot(sub(Ps[i], c), W), dot(sub(Ps[i], c), u)) })).sort((a, b) => a.t - b.t || a.v - b.v).map((x) => x.v); };
    if (fr) { ring = order(fr.n, fr.u, fr.c); const n1 = newell(A, ring), l1 = len(n1); if (l1 > 1e-18) ring = order({ x: n1.x / l1, y: n1.y / l1, z: n1.z / l1 }, fr.u, fr.c); }
    else ring = V;   // 全在一条线上：下面的检查说原因
  }
  const why = faceBlocker(A, ring);
  if (why) return [why];
  return { kind: "ring", ring: orient(A, ring) };
}

/** 补面（mesh.make_edge_face 的几何那一段，第四十六刀从命令里原样搬来）：做不成 = 说一句（代号 + 字段，why = 原因，只给开发；一格没写）、交回三个空的；
 *  做成 = 新长出来的 { points, edges, faces }。（第四十九刀：以前交回原因字符串让命令去抛；五十一刀之后：cannotFill 拿掉，换成各自的代号。）
 *  造之前再核一遍（老的指令本体也核）：核出毛病 = 抛（写过的跟着这一步撤）。 */
export function fillFaces(A: EditMesh, s: FaceSel): { readonly points: number[]; readonly edges: number[]; readonly faces: number[] } {
  const plan = planMakeFace(A, s);
  if (!("kind" in plan)) { for (const c of plan) A.comment(c); return { points: [], edges: [], faces: [] }; }   // 做不成 = 一句或几句
  if (plan.kind === "edge") { const r = A.addEdges([[plan.a, plan.b]]); return { points: [], edges: r.added, faces: [] }; }
  const why = faceBlocker(A, plan.ring);
  if (why) throw new Error(why.why);
  const built = A.buildFaces([plan.ring]);
  return { points: [], edges: built.edges, faces: built.faces };
}
