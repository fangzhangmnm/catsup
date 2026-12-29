// src/freeform/ops/bridge.ts —— 桥接边环（Bridge Edge Loops）：两圈（或好几圈）边之间连一圈面；可以只焊起来不建面；建了面可以再沿着桥切几刀。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做blender的桥接和一个成熟的nurbs放样，桥接的时候多圈也和blender本体对齐。做」）。
// 照 Blender 4.5.0 一段一段搬，函数名后面注 Blender 原名；源码拷在 ~/jupyter/third-party/blender-source/bridge-loft/：
//   · 一对一对地连 = bmo_bridge.cc 的 bridge_loop_pair；几圈怎么排、怎么配对 = bmo_bridge_loops_exec；
//   · 选了面时先把面挖掉、只用外沿 = editmesh_tools.cc 的 edbm_bridge_tag_boundary_edges / edbm_bridge_edge_loops_for_single_editmesh；
//   · 切几刀 = 同一个函数里接着叫的 subdivide_edgering（./subdivide-edgering.ts）。
// 和 Blender 不一样的地方：
//   · Blender 选了面、桥接又失败时，面已经挖掉了（源码注释 #123405 认了这个毛病，要人撤销）；这里整条命令不做，什么都不变（命令层说一句）。
//   · 圈不干净整条不做（2026-12-16，Claude Opus 5.5；user 12-16：「圈不干净就整个不做 可以」）：外沿上有分叉（一个点上三条以上的边）、开口的和闭合的混着。
//     Blender 把分叉的那一串悄悄扔掉、别的照连——选了面时那一串的面已经挖掉，留下一个洞；开闭混着连出来带破口和三张面以上的边。
//   · 「这张新面照着哪张面」：Blender 是 e->l->f（边上径向环的第一张）；这里取这条边上行号最小的面；边上没有面时，取这个点上第一个角的面（Blender 同，「随便一个」）。
//   · 角上的值：Blender 从四个现成的角逐个抄（BM_elem_attrs_copy）；这里只说「照着那张面」，角上的值照几何引擎的继承规则（设计第二节第 3 条）。
//   · 点数不一样时 Blender 先切三角再翻边整理（./beautify.ts 里写了各自和 Blender 的出入）。
//   · 藏起来的不管（算法不认识哪一列是藏）。
import type { EditMesh, FaceHow, MeshView } from "../kernel/edit-mesh.ts";
import { add, at, cross, dot, len, sub, unit } from "./position-adjust/shared.ts";
import { beautifyFill, triangulateQuadsBeauty } from "./beautify.ts";
import { calcCenter, calcNormal, calcNormalAligned, calcOrder, copyLoop, expandLoop, findEdgeLoops, flipLoop, loopEdges, type EdgeLoop } from "./edge-loops.ts";
import { subdivideEdgering, type EdgeringOptions } from "./subdivide-edgering.ts";

/** 几圈怎么连（Blender 的 Connect Loops）：single = 一圈接一圈连成一串（Open Loop）；closed = 再把最后一圈接回第一圈（Closed Loop，三圈以上才有用）；pairs = 两两成对（Loop Pairs）。 */
export type BridgeType = "single" | "closed" | "pairs";

export interface BridgeOptions {
  readonly type?: BridgeType;
  /** 不建面，两圈焊成一圈（Blender use_merge；两圈点数要一样）。 */
  readonly merge?: boolean;
  /** 焊在哪：0 = 第一圈的位置，1 = 第二圈的位置（Blender merge_factor，默认 0.5）。 */
  readonly mergeFactor?: number;
  /** 闭合的两圈错开几个点再连（Blender twist_offset）。 */
  readonly twist?: number;
  /** 桥上再切几刀，和切的样子（Blender number_cuts / interpolation / smoothness / profile_shape / profile_shape_factor）。cuts = 0 不切。 */
  readonly subdivide?: EdgeringOptions;
}

export interface BridgeResult {
  /** 新建的面（切过的话连切出来的）。焊的时候是空。 */
  readonly faces: number[];
  /** 桥上新建的边（不含两圈原来的边；Blender edges.out）。焊的时候是空。 */
  readonly edges: number[];
  /** 选了面时挖掉了几张。 */
  readonly removedFaces: number;
}

/** 做不了：说一句的代号（Blender 的报错原样）。 */
export type BridgeRefusal = "needTwoLoops" | "pairsNeedEven" | "mergeNeedsEqualCounts" | "forkedLoop" | "mixedOpenClosed";
export class BridgeRefused extends Error {
  readonly code: BridgeRefusal;
  readonly loops: number;
  constructor(code: BridgeRefusal, loops: number) { super(`bridge: ${code} (${loops} loops)`); this.code = code; this.loops = loops; }
}

const lenSq = (v: readonly number[]) => dot(v, v);
const isZero = (v: readonly number[]) => v[0] === 0 && v[1] === 0 && v[2] === 0;
const nextIndex = (L: EdgeLoop, i: number): number | null => (i + 1 < L.verts.length ? i + 1 : L.closed ? 0 : null);   // BM_EDGELINK_NEXT

/** 边上的「第一张」面：行号最小的；没有 = −1。 */
function firstFaceOfPair(A: MeshView, a: number, b: number): number {
  const fs = A.facesOnPair(a, b);
  return fs.length ? Math.min(...fs) : -1;
}
/** 这个点上随便一张面（第一个角的面）；没有 = −1。 */
function anyFaceOfPoint(A: MeshView, v: number): number {
  const cs = A.cornersOfPoint(v);
  return cs.length ? A.cornerFace(cs[0]) : -1;
}
/** 只有一张面走的边：那张面上的角是不是从 v 起（Blender e->l->v == v）。 */
function boundaryStartsAt(A: MeshView, v: number, w: number): boolean | null {
  const fs = A.facesOnPair(v, w);
  if (fs.length !== 1) return null;
  const ring = A.ringPoints(fs[0]), n = ring.length;
  for (let i = 0; i < n; i++) if (ring[i] === v && ring[(i + 1) % n] === w) return true;
  return false;
}

/** 闭合的两圈对齐：b 从哪个点起，a、b 逐个配对的距离之和最小（bm_bridge_best_rotation）。 */
export function bestRotation(A: MeshView, a: EdgeLoop, b: EdgeLoop): void {
  const PA = a.verts.map((v) => at(A, v)), PB = b.verts.map((v) => at(A, v)), n = PB.length;
  let best = -1, lenBest = Number.MAX_VALUE;
  for (let s = 0; s < n; s++) {
    let l = 0;
    for (let i = 0; i < PA.length && l < lenBest; i++) l += len(sub(PA[i], PB[(s + i) % n]));
    if (l < lenBest) { lenBest = l; best = s; }
  }
  if (best > 0) b.verts = [...b.verts.slice(best), ...b.verts.slice(0, best)];
}

/**
 * 两圈对上方向（bridge_loop_pair 前半段，建面之前的那些翻转）：先算法向（闭的 Newell；开的对着两圈中心的连线），b 和 a 不同向就翻 b；
 * winding = 再定绕向（两个法向之和背着 a → b 就两圈都翻；再照连着的现成的面投票）。放样（./loft.ts）一圈接一圈对齐时也用它。
 */
export function orientPair(A: MeshView, a: EdgeLoop, b: EdgeLoop, winding: boolean): void {
  const eps = 0.00001, isClosed = a.closed && b.closed, lenA = a.verts.length, lenB = b.verts.length;
  const elDir = sub(a.co, b.co);
  if (isClosed) { calcNormal(A, a); calcNormal(A, b); }
  else {
    const dirAOrig = sub(at(A, a.verts[0]), at(A, a.verts[lenA - 1])), dirBOrig = sub(at(A, b.verts[0]), at(A, b.verts[lenB - 1]));
    const dirA = cross(cross(dirAOrig, elDir), elDir), dirB = cross(cross(dirBOrig, elDir), elDir);
    const [ta, tb] = !isZero(dirA) && !isZero(dirB) ? [dirA, dirB] : [dirAOrig, dirBOrig];
    if (dot(ta, tb) < 0) flipLoop(b);
    const no = unit(elDir);
    calcNormalAligned(A, a, no); calcNormalAligned(A, b, no);
  }
  const dotA = dot(a.no, elDir), dotB = dot(b.no, elDir);
  if (lenSq(elDir) < eps || (Math.abs(dotA) < eps && Math.abs(dotB) < eps)) { if (dot(a.no, b.no) < 0) flipLoop(b); }
  else if ((dotA < 0) !== (dotB < 0)) flipLoop(b);

  if (winding) {
    if (dot(add(a.no, b.no), elDir) < 0) { flipLoop(a); flipLoop(b); }
    // 照连着的现成的面投票定绕向（#48356）
    const votes = [0, 0];
    [a, b].forEach((L, i) => {
      const dir = i === 0 ? 1 : -1;
      L.verts.forEach((v, k) => {
        const nk = nextIndex(L, k);
        if (nk === null) return;
        const w = L.verts[nk];
        if (!A.edgeRowsOfPair(v, w).length) return;
        const s = boundaryStartsAt(A, v, w);
        if (s !== null) votes[i] += s ? dir : -dir;
      });
    });
    if (votes[0] || votes[1]) {
      const flip = [false, false];
      if (Math.abs(dotA) < eps && votes[0] < 0) { flip[0] = !flip[0]; votes[0] *= -1; }
      if (Math.abs(dotB) < eps && votes[1] < 0) { flip[1] = !flip[1]; votes[1] *= -1; }
      if (votes[0] + votes[1] < 0) { flip[0] = !flip[0]; flip[1] = !flip[1]; }
      if (flip[0]) flipLoop(a);
      if (flip[1]) flipLoop(b);
    }
  }
}

/** 连一对（bridge_loop_pair）。新面、新边记进 out。会翻转 / 转动传进来的两圈（Blender 同：后面的一对看到的是翻过的）。 */
function bridgePair(A: EditMesh, a0: EdgeLoop, b0: EdgeLoop, merge: boolean, mergeFactor: number, twist: number, out: { faces: Set<number>; edges: Set<number> }): void {
  let a = a0, b = b0;
  const isClosed = a.closed && b.closed;
  if (a.verts.length < b.verts.length) [a, b] = [b, a];
  const lenA = a.verts.length, lenB = b.verts.length;
  orientPair(A, a, b, !merge);

  const unequal = lenA !== lenB;
  if (lenA > lenB) { b = copyLoop(b); expandLoop(b, lenA); }
  if (isClosed) {
    bestRotation(A, a, b);
    if (twist !== 0) {
      const n = b.verts.length, m = ((twist % n) + n) % n, s = n - 1 - m;   // BLI_rfindlink(lb_b, mod_i(twist, len))
      b.verts = [...b.verts.slice(s), ...b.verts.slice(0, s)];
    }
  }

  if (merge) {
    // bm_bridge_splice_loops：b 挪到 a、b 之间 merge_factor 处，a 焊进 b
    A.weldPoints(a.verts.map((va, i) => ({ points: [b.verts[i], va], to: { weights: [mergeFactor, 1 - mergeFactor] } })));
    return;
  }

  const pairFaces: number[] = [];
  const n = a.verts.length;
  for (let i = 0; ; ) {
    const ni = isClosed ? (i + 1) % n : i + 1;
    if (!isClosed && ni >= n) break;
    const va = a.verts[i], vb = b.verts[i], van = a.verts[ni], vbn = b.verts[ni];
    // 「照着」哪张面（f_example = l_a 的面，没有就 l_b 的面）
    //   bm_vert_loop_pair：边上有面 = 那张；没有 = 两头各自随便一个角；l_a 没有就用 l_a_next（同 l_b）
    let ex = firstFaceOfPair(A, va, van);
    if (ex < 0) ex = anyFaceOfPoint(A, va);
    if (ex < 0) ex = anyFaceOfPoint(A, van);
    if (ex < 0 && vb !== vbn) ex = firstFaceOfPair(A, vb, vbn);
    if (ex < 0) ex = anyFaceOfPoint(A, vb);
    if (ex < 0 && vb !== vbn) ex = anyFaceOfPoint(A, vbn);
    const ring = vb !== vbn ? [vb, vbn, van, va] : [vb, van, va];
    const dup = vb !== vbn ? (vb === van || vb === va || vbn === van || vbn === va) : (vb === van || vb === va);   // USE_DUPLICATE_FACE_VERT_CHECK
    if (!dup && !faceExists(A, ring)) {
      const how: FaceHow | undefined = ex >= 0 ? { from: ex, off: true } : undefined;
      const r = A.buildFaces([ring], [how]);
      const f = r.faces[0];
      pairFaces.push(f);
      out.faces.add(f);
      for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0) out.edges.add(e); }
    }
    if (ni === 0) break;
    i = ni;
  }

  if (unequal) {
    // 点数不一样：先切三角，再翻边整理（只许翻成连着两圈的边）
    const tris = triangulateQuadsBeauty(A, pairFaces);
    for (const f of tris) { out.faces.add(f); for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0) out.edges.add(e); } }
    const side = new Map<number, boolean>();
    for (const v of a.verts) side.set(v, false);
    for (const v of b.verts) side.set(v, true);
    const r = beautifyFill(A, tris, side);
    for (const f of r.faces) { out.faces.add(f); for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0) out.edges.add(e); } }
  }

  // 两圈自己的边不算新边
  for (const L of [a, b]) for (const e of loopEdges(A, L)) out.edges.delete(e);
}

/** 这一圈点已经有一张面了吗（BM_face_exists：同一圈点，不分起点和方向）。 */
function faceExists(A: MeshView, ring: readonly number[]): boolean {
  const set = new Set(ring);
  for (const f of A.facesOfPoint(ring[0])) {
    const r = A.ringPoints(f);
    if (r.length === ring.length && r.every((p) => set.has(p))) return true;
  }
  return false;
}

/**
 * 选中的东西里哪些边当边环（edbm_bridge_tag_boundary_edges）。faces = 选中的面（可以空）；选了面 = 面的一圈边也算选中（Blender 选面时边跟着选上）。
 * 选了面：只被选中的面走的边不算，那些面记进 kill（之后挖掉）。交回的边照行号升序。
 */
export function loopInput(A: MeshView, edges: readonly number[], faces: readonly number[]): { readonly tagged: number[]; readonly kill: Set<number> } {
  const selFaces = new Set(faces.filter((f) => A.faceAlive(f)));
  const selEdges = new Set(edges.filter((e) => A.edgeAlive(e)));
  for (const f of selFaces) for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0) selEdges.add(e); }
  const kill = new Set<number>(), sorted = [...selEdges].sort((x, y) => x - y);
  if (!selFaces.size) return { tagged: sorted, kill };
  const tagged: number[] = [];
  for (const e of sorted) {
    const [p, q] = A.edgePoints(e), fs = A.facesOnPair(p, q);
    if (fs.length <= 1) { tagged.push(e); continue; }   // 线或者破口
    let allSel = true;
    for (const f of fs) { if (selFaces.has(f)) kill.add(f); else allSel = false; }
    if (!allSel) tagged.push(e);
  }
  return { tagged, kill };
}

/** 选着的边和面说的是几圈、干不干净（只读）。命令和右键菜单都问这一处。 */
export interface LoopSurvey {
  /** 找到几圈（分叉的那一串不在里面）。 */
  readonly count: number;
  /** 外沿上有分叉：一个点上有三条以上的边。 */
  readonly forked: boolean;
  /** 开口的和闭合的混着。 */
  readonly mixed: boolean;
  /** 每一圈都闭合。 */
  readonly closed: boolean;
  /** 有一圈旁边有挖完还在的面：一圈接一圈地连，夹在中间的圈上会挤三张面以上。 */
  readonly besideFaces: boolean;
}
function surveyLoops(A: MeshView, tagged: readonly number[], kill: ReadonlySet<number>, loops: readonly EdgeLoop[]): LoopSurvey {
  const degree = new Map<number, number>();
  for (const e of tagged) for (const p of A.edgePoints(e)) degree.set(p, (degree.get(p) ?? 0) + 1);
  const closedN = loops.filter((L) => L.closed).length;
  return {
    count: loops.length, forked: [...degree.values()].some((n) => n > 2), mixed: closedN > 0 && closedN < loops.length, closed: loops.length > 0 && closedN === loops.length,
    besideFaces: tagged.some((e) => { const [p, q] = A.edgePoints(e); return A.facesOnPair(p, q).some((f) => !kill.has(f)); }),
  };
}
export function bridgeSurvey(A: MeshView, edges: readonly number[], faces: readonly number[]): LoopSurvey {
  const { tagged, kill } = loopInput(A, edges, faces);
  return surveyLoops(A, tagged, kill, findEdgeLoops(A, tagged));
}

/** 挖掉 kill 里的面（DEL_FACES_KEEP_BOUNDARY）：面去掉；只被这些面用着、又不在 tagged 里的边和点一起去掉，外沿留着。 */
export function removeInside(A: EditMesh, kill: ReadonlySet<number>, tagged: readonly number[]): void {
  if (!kill.size) return;
  const keep = new Set(tagged), innerE = new Set<number>(), pts = new Set<number>();
  for (const f of kill) for (const c of A.ringCorners(f)) { pts.add(A.cornerPoint(c)); const e = A.cornerEdge(c); if (e >= 0 && !keep.has(e)) innerE.add(e); }
  A.deleteFaces([...kill]);
  A.dropUnused([...pts].filter((p) => A.pointAlive(p)), [...innerE].filter((e) => A.edgeAlive(e)));
}

/**
 * 桥接边环（MESH_OT_bridge_edge_loops）。edges = 选中的边，faces = 选中的面（可以空）。
 * 选了面：选中的边里，只被选中的面走的那些不算（面要挖掉），挖掉的面、它们里面的边和点去掉，外沿留着（DEL_FACES_KEEP_BOUNDARY）。
 * 做不了 = 抛 BridgeRefused（抛之前一格没写）。
 */
export function bridgeEdgeLoops(A: EditMesh, edges: readonly number[], faces: readonly number[], o: BridgeOptions = {}): BridgeResult {
  const type = o.type ?? "single", merge = o.merge === true, mergeFactor = o.mergeFactor ?? 0.5, twist = o.twist ?? 0;
  const { tagged, kill } = loopInput(A, edges, faces);

  // 先在挖之前把边环找出来、查一遍能不能做（Blender 是挖了再找；挖只去掉不在 tagged 里的边，找出来的一样）
  let loops = findEdgeLoops(A, tagged);
  for (const L of loops) calcCenter(A, L);
  const count = loops.length, seen = surveyLoops(A, tagged, kill, loops);
  if (seen.forked) throw new BridgeRefused("forkedLoop", count);
  if (count < 2) throw new BridgeRefused("needTwoLoops", count);
  if (seen.mixed) throw new BridgeRefused("mixedOpenClosed", count);
  if (type === "pairs" && count % 2) throw new BridgeRefused("pairsNeedEven", count);
  if (merge && loops.some((L) => L.verts.length !== loops[0].verts.length)) throw new BridgeRefused("mergeNeedsEqualCounts", count);

  removeInside(A, kill, tagged);

  if (count > 2) {
    if (type === "pairs") for (const L of loops) calcNormal(A, L);
    loops = calcOrder(loops, type === "pairs");
  }
  const cyclic = type === "closed" && !merge;
  const out = { faces: new Set<number>(), edges: new Set<number>() };
  for (let i = 0; i < loops.length; i++) {
    let j = i + 1;
    if (j >= loops.length) { if (cyclic && count > 2) j = 0; else break; }
    bridgePair(A, loops[i], loops[j], merge, mergeFactor, twist, out);
    if (type === "pairs") i++;
  }
  if (merge) return { faces: [], edges: [], removedFaces: kill.size };

  let fs = [...out.faces].filter((f) => A.faceAlive(f));
  const es = [...out.edges].filter((e) => A.edgeAlive(e));
  const cuts = o.subdivide?.cuts ?? 0;
  if (cuts > 0) {
    const r = subdivideEdgering(A, es, o.subdivide!);
    fs = [...new Set([...fs, ...r.faces])].filter((f) => A.faceAlive(f));
  }
  return { faces: fs.sort((x, y) => x - y), edges: es.sort((x, y) => x - y), removedFaces: kill.size };
}

