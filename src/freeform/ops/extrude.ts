// src/freeform/ops/extrude.ts —— 挤出：选的面 / 边 / 点复制一份，原来的边界和复制出来的边界之间连一圈四边形，单独的点连一条线。不挪：挪归命令（offset / along）。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件，user 11-28「挤出、插入、倒角在新的底层动作上重写」）。算法只对着接口（../kernel/edit-mesh.ts）写。
// edited 2026-11-29 by Claude Opus 5.5（user「catsup 自己开一个worktree解决一下自由建模的E和I没做彻底的问题，和blender对拍」）：
//   侧面照着谁、先删后建的先后、单独的点连线的方向照 Blender 改对；补上翻法向（use_normal_flip）、流形挤出（use_dissolve_ortho_edges）、
//   挤出各自的面（bmo_extrude_discrete_faces）、沿各自法向的方向（Blender 的 Extrude Along Normals = 挤出 + 收缩 / 膨胀）。
// 照 Blender 4.5 的 bmo_extrude_face_region_exec（source/blender/bmesh/operators/bmo_extrude.cc；源码拷在 ~/jupyter/third-party/blender-source/extrude-inset/）一段一段搬，段落和那边对齐：
//   ① 输入 = 面、边、点；和 editmesh 交给它的一样「冲刷」过：面带上它的边和点，边带上它的两头（EXT_INPUT）。
//   ② 原来的要不要删（delorig）：输入的边里只要有一条挨着输入以外的面 = 删；输入的边的面全在输入里、而且不止一张 = 这条边是里面的边（EXT_DEL）。
//      要删的点 = 这个点的边全是里面的边、面全在输入里（Blender 的点那一段）；这里等价地写成「删完面和里面的边以后没人用了」（dropUnused），
//      只在冲刷出来的点里找，单独的点（没有边）不算——Blender 跳过没有边的点（#33651）。
//   ③ 复制（bmo_duplicate）：点 → copyPoints；面 → 照着原面建在新点上；边 → 补上新点之间的边（照抄原来的边）。
//   ④ delorig = 删原来的面、里面的边、没人用了的点（Blender 的 delete DEL_ONLYTAGGED）；不删 = 原来的面翻过来当底。Blender 在建侧面之前做这一步，这里也是。
//   ⑤ 边界（duplicate 的 boundary_map）= 输入里、输入的面在它上面不到两张的边：每条长一张四边形，照边的行号的先后一张一张建（Blender 照边在网格里的先后）。
//      绕向照 edge_normal_flip：复制出来的那条边上有面 = 和它反着走；没有 = 和原来那条边上（这时候）的面反着走；都没有 = 照边自己写的先后。翻法向 = 整个反过来。
//      照着谁（bm_extrude_copy_face_loop_attributes）= 这时候原来那条边上的那张面：删了原来的 = 外面的那张，没删 = 翻过来的原面，一张都没有 = 不照着谁（Blender 也一样）。
//      两条侧边的值（bm_extrude_region_edge_flag）：建之前看新点上「两边都有面」的边，有接缝的就带接缝、有棱的就带棱——这里只交回「照着哪几条边」，值归命令那一层。
//      流形挤出（use_dissolve_ortho_edges）：原来那条边这时候只有一张面、它和复制出来的面的平均法向垂直 = 建完侧面立刻和它并成一张（bmesh_kernel_join_face_kill_edge），
//      两头的点记下来，最后剩两条边的点去掉、两条边并成一条（BM_edge_collapse）。
//   ⑥ 单独的点（isovert_map：输入里、不在任何输入的边和面上的点）= 新点和老点连一条边；老点是一条没有面的边的端头、并且是那条边写的第一个点 = 新点写在前（Blender 为了挤出来的面法向连得上）。
// 和 Blender 不一样的地方：
//   · 「第一张」：Blender 的 e->l 是半边结构的先后，我们没有，取行号最小的。
//   · 流形挤出：只剩一条边的点 Blender 也塌掉，这里不动（whyNotJoinEdges 不空的都跳过）；变换里的「自动合并、切开」（Extrude Manifold 那个宏里 TRANSFORM_OT_translate 的 use_automerge_and_split）没有。
//   · 没搬：use_keep_orig、use_select_history；选区归命令那一层（胶水）。
//   · edges_exclude（2026-12-08 搬来；Blender 给镜像修改器的 Clipping 用的）：点了名的边界边不长侧面；原来的面删掉之后它成了没有面的线 = 连同两头没人用的点一起删掉。
//     哪些边点名由命令那一层定（躺在夹住的坐标面上、只有一张面的边；Blender 的 edbm_extrude_edge_exclude_mirror）。
import type { EditMesh, FaceHow } from "../kernel/edit-mesh.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";

export interface ExtrudeInput { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] }
export interface ExtrudeOptions {
  /** 翻法向：侧面的绕向整个反过来。Blender 的 use_normal_flip，默认关。 */
  readonly normalFlip?: boolean;
  /** 流形挤出：和挤出方向垂直的侧面并进旁边的面。Blender 的 use_dissolve_ortho_edges（Extrude Manifold），默认关。 */
  readonly dissolveOrtho?: boolean;
  /** 这些边界边不长侧面（Blender 的 edges_exclude）。 */
  readonly edgesExclude?: ReadonlySet<number>;
}
/** 新长出来的一条侧边照着哪几条边带值（bm_extrude_region_edge_flag）：from 不空 = 有接缝的就带接缝、有棱的就带棱。 */
export interface SideEdgeFrom { readonly edge: number; readonly from: readonly number[] }
export interface ExtrudeResult {
  /** 被复制的点（照冲刷的先后）和它们各自的新点，一一对上。 */
  readonly sources: readonly number[];
  readonly copies: readonly number[];
  /** 复制出来的面（照给的面的先后）、复制出来的边（照冲刷后的边的先后）、边界上长出来的四边形（流形挤出并掉的不在里面）、单独的点连出来的线。 */
  readonly faces: readonly number[];
  readonly edges: readonly number[];
  readonly sides: readonly number[];
  readonly wires: readonly number[];
  readonly sideEdges: readonly SideEdgeFrom[];
  /** 原来的删了没有（Blender 的 delorig）。没删 = 原来的面翻过来当底。 */
  readonly deletedOriginal: boolean;
}

/** 这张面上 p 之后是不是 q（绕向）。 */
function goesTo(A: EditMesh, f: number, p: number, q: number): boolean {
  const r = A.ringPoints(f), i = r.indexOf(p);
  return i >= 0 && r[(i + 1) % r.length] === q;
}
/** 两边都有面的边（Blender 的 e->l && !BM_edge_is_boundary(e)）。 */
const manifoldish = (A: EditMesh, e: number): boolean => { const [a, b] = A.edgePoints(e); return A.facesOnPair(a, b).length >= 2; };

/** 挤出（区域）= bmo_extrude_face_region_exec。面、边、点不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export function extrudeRegion(A: EditMesh, input: ExtrudeInput, opts: ExtrudeOptions = {}): ExtrudeResult {
  const normalFlip = opts.normalFlip === true, dissolveOrtho = opts.dissolveOrtho === true;
  // ① 冲刷：面 → 边、点；边 → 点（先后 = 给的先后，第一次见到的位置）
  const faceSet = new Set(input.faces);
  const edges: number[] = [], edgeSeen = new Set<number>();
  const addE = (e: number): void => { if (!edgeSeen.has(e)) { edgeSeen.add(e); edges.push(e); } };
  for (const f of input.faces) for (const c of A.ringCorners(f)) addE(A.cornerEdge(c));
  for (const e of input.edges) addE(e);
  const sources: number[] = [], pointSeen = new Set<number>();
  const addP = (p: number): void => { if (!pointSeen.has(p)) { pointSeen.add(p); sources.push(p); } };
  for (const f of input.faces) for (const p of A.ringPoints(f)) addP(p);
  for (const e of edges) { const [a, b] = A.edgePoints(e); addP(a); addP(b); }
  for (const p of input.points) addP(p);

  // ② delorig、里面的边（EXT_DEL）、边界（输入的面不到两张）
  let delorig = false;
  const innerEdges: number[] = [], onEdge = new Set<number>(), boundary: number[] = [];
  for (const e of edges) {
    const [p, q] = A.edgePoints(e);
    onEdge.add(p); onEdge.add(q);
    const fs = A.facesOnPair(p, q), inR = fs.filter((f) => faceSet.has(f));
    if (fs.some((f) => !faceSet.has(f))) delorig = true;
    else if (fs.length >= 2) innerEdges.push(e);
    if (inR.length < 2) boundary.push(e);
  }
  boundary.sort((x, y) => x - y);
  // 绕向要看复制出来的那张面（= 原面翻之前的绕向）：先记下每条边界上那张输入的面是不是 p → q
  const dupFwd = new Map<number, boolean>();
  for (const e of boundary) { const [p, q] = A.edgePoints(e), inR = A.facesOnPair(p, q).filter((f) => faceSet.has(f)); if (inR.length === 1) dupFwd.set(e, goesTo(A, inR[0], p, q)); }
  // 流形挤出要的平均法向 = 复制出来的面（= 原面）的法向之和，挤之前算；和是零 = +Z
  const avgNo = dissolveOrtho ? (unit(input.faces.reduce<V3>((s, f) => { const n = unit(newell(A, f)) ?? [0, 0, 0]; return [s[0] + n[0], s[1] + n[1], s[2] + n[2]]; }, [0, 0, 0])) ?? ZUP) : ZUP;

  // ③ 复制：点、面（照着原面）、边（补上新点之间的；照抄原来的边由 copyPoints 推）
  const copies = A.copyPoints(sources), copyOf = new Map(sources.map((p, i) => [p, copies[i]] as const));
  const m = (p: number): number => copyOf.get(p)!;
  const faces = A.buildFaces(input.faces.map((f) => A.ringPoints(f).map(m)), input.faces.map((f): FaceHow => ({ from: f }))).faces;
  const dupEdges = A.addEdges(edges.map((e) => { const [a, b] = A.edgePoints(e); return [m(a), m(b)] as const; })).rows;
  const iso = input.points.filter((p) => !onEdge.has(p) && !A.facesOfPoint(p).some((f) => faceSet.has(f)));

  // ④ 原来的：删（面、里面的边、没人用了的点）或者翻过来当底——Blender 在建侧面之前做
  if (delorig) {
    if (input.faces.length) A.deleteFaces(input.faces);
    const isoSet = new Set(iso);
    A.dropUnused(sources.filter((p) => !isoSet.has(p)), innerEdges);
  } else if (input.faces.length) A.flipFaces(input.faces);

  // ⑤ 边界上一张一张长四边形
  const sides: number[] = [], sideEdges: SideEdgeFrom[] = [], dissolvePts: number[] = [], dissolveSeen = new Set<number>();
  const excluded: number[] = [];
  for (const e of boundary) {
    const [p, q] = A.edgePoints(e);
    if (opts.edgesExclude?.has(e)) { excluded.push(e); continue; }   // 点了名的不长侧面（bmo_extrude_face_region_exec：skip creating face for excluded edges）
    const now = A.facesOnPair(p, q).sort((x, y) => x - y);   // 这时候原来那条边上的面（删过 / 翻过之后）
    // Blender 的 edge_normal_flip（true = [v2 v1 v1' v2']）：复制出来的面 p → q = false；没有 = 这时候原来那条边上的面 p → q = true
    let flip = dupFwd.has(e) ? !dupFwd.get(e)! : now.length > 0 && goesTo(A, now[0], p, q);
    if (normalFlip) flip = !flip;
    const [a, b] = flip ? [q, p] : [p, q];
    const ring = [a, b, m(b), m(a)];
    // 两条侧边（b–b'、a'–a）：没有才建，建之前看新点（b'、a'）上两边都有面的边
    const want = ([[b, m(b)], [a, m(a)]] as const).filter(([x, y]) => A.edgeRowsOfPair(x, y).length === 0).map(([, c]) => A.edgesOfPoint(c).filter((k) => manifoldish(A, k)));
    const join = dissolveOrtho && now.length === 1 && Math.abs(dot(avgNo, unit(newell(A, now[0])) ?? [0, 0, 0])) <= 0.0001 ? now[0] : -1;
    const built = A.buildFaces([ring], [now.length ? { from: now[0] } : undefined]);
    // buildFaces 交回的新边照环的先后（b–b' 在 a'–a 前面），原来那条边和复制出来的那条都在 = 新边正好是缺的那几条侧边
    if (built.edges.length !== want.length) throw new Error(`extrudeRegion: side face on edge ${e} added ${built.edges.length} edges, expected ${want.length}`);
    built.edges.forEach((k, i) => sideEdges.push({ edge: k, from: want[i] }));
    if (join >= 0) {
      for (const v of [p, q]) if (!dissolveSeen.has(v)) { dissolveSeen.add(v); dissolvePts.push(v); }
      A.joinFaces([e]);
    } else sides.push(built.faces[0]);
  }

  // 点了名的边：原来的面删掉之后成了没有面的线 = 删掉，两头没人用了的点一起删（Blender：The original edge was excluded, this would result in a standalone wire edge）
  for (const e of excluded) {
    if (!A.edgeAlive(e)) continue;
    const [p, q] = A.edgePoints(e);
    if (A.facesOnPair(p, q).length) continue;
    A.deleteEdges([e]);
    A.dropUnused([p, q].filter((x) => A.pointAlive(x)), []);
  }

  // ⑥ 单独的点连一条线
  const wires = iso.length ? A.addEdges(iso.map((p) => {
    const es = A.edgesOfPoint(p);
    const endFirst = es.length === 1 && A.facesOnPair(...A.edgePoints(es[0])).length === 0 && A.edgePoints(es[0])[0] === p;   // BM_vert_is_wire_endpoint && v->e->v1 == v
    return endFirst ? [m(p), p] as const : [p, m(p)] as const;
  })).rows : [];

  // 流形挤出：剩两条边的点去掉、两条边并成一条
  for (const v of dissolvePts) if (A.pointAlive(v) && A.whyNotJoinEdges(v) === "") A.joinEdges([v]);
  return { sources, copies, faces, edges: dupEdges, sides: sides.filter((f) => A.faceAlive(f)), wires, sideEdges: sideEdges.filter((s) => s.edge >= 0 && A.edgeAlive(s.edge)), deletedOriginal: delorig };
}

/** 挤出各自的面（bmo_extrude_discrete_faces_exec）的结果：每张面复制出来的那张、它的新点各自原来是谁。 */
export interface ExtrudeFacesResult {
  /** 照给的面的先后：复制出来的面。 */
  readonly faces: readonly number[];
  /** 新点、它从哪个点复制来、属于哪张给的面（每张面自己一份新点）。 */
  readonly copies: readonly number[];
  readonly sources: readonly number[];
  readonly ofFace: readonly number[];
  /** 每条边长出来的四边形。 */
  readonly sides: readonly number[];
}

/**
 * 挤出各自的面 = bmo_extrude_discrete_faces_exec：每张面单独复制一份（点、边都是它自己的，BM_face_copy），原来那一圈每条边长一张四边形
 * [下一个老点 下一个新点 新点 老点]，照着原面；最后只删原来的面（DEL_ONLYFACES），点和边留着当侧面的一边。
 */
export function extrudeFaces(A: EditMesh, faces: readonly number[], skipSide?: (p: number, q: number) => boolean): ExtrudeFacesResult {
  const out: number[] = [], copiesAll: number[] = [], sourcesAll: number[] = [], ofFace: number[] = [], sides: number[] = [], skipped: [number, number][] = [];
  for (const f of faces) {
    const ring = A.ringPoints(f), cp = A.copyPoints(ring), n = ring.length;
    out.push(A.buildFaces([cp], [{ from: f }]).faces[0]);
    ring.forEach((p, i) => { copiesAll.push(cp[i]); sourcesAll.push(p); ofFace.push(f); });
    // skipSide（2026-12-09，修改器收尾）：这条边不长侧面——两头都躺在夹住的坐标面上的边，长出来的侧面夹在两半中间（同区域挤出的 edgesExclude）
    const keep = ring.map((p, i) => !(skipSide && skipSide(p, ring[(i + 1) % n])));
    ring.forEach((p, i) => { if (!keep[i]) skipped.push([p, ring[(i + 1) % n]]); });
    const rings = ring.map((p, i) => [ring[(i + 1) % n], cp[(i + 1) % n], cp[i], p]).filter((_, i) => keep[i]);
    if (rings.length) sides.push(...A.buildFaces(rings, rings.map(() => ({ from: f }))).faces);
  }
  A.deleteFaces(faces);
  // 不长侧面的那条原来的边：原来的面删掉之后没有面了 = 删掉，两头没人用了的点一起删（同区域挤出）
  for (const [p, q] of skipped) {
    if (!A.pointAlive(p) || !A.pointAlive(q) || A.facesOnPair(p, q).length) continue;
    const es = A.edgeRowsOfPair(p, q).filter((e) => A.edgeAlive(e));
    if (es.length) A.deleteEdges(es);
    A.dropUnused([p, q].filter((x) => A.pointAlive(x)), []);
  }
  return { faces: out, copies: copiesAll, sources: sourcesAll, ofFace, sides };
}

type V3 = [number, number, number];
const ZUP: V3 = [0, 0, 1];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 一张面的 Newell 法向（没归一；算法只经接口，同 inset.ts / make-face.ts）。膨胀 / 收缩（./shrink-fatten.ts）也用这一份。 */
export function newell(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}
const unit = (v: V3): V3 | null => { const l = hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const addTo = (acc: Map<number, V3>, p: number, d: readonly number[]): void => { const a = acc.get(p) ?? [0, 0, 0]; acc.set(p, [a[0] + d[0], a[1] + d[1], a[2] + d[2]]); };
/** 这张面在 c 这个角上的内角（BM_loop_calc_face_angle）。膨胀 / 收缩（./shrink-fatten.ts）也用这一份。 */
export function cornerAngle(A: EditMesh, c: number): number {
  const p = A.pointAt(A.cornerPoint(c)), a = A.pointAt(A.cornerPoint(A.prevCorner(c))), b = A.pointAt(A.cornerPoint(A.nextCorner(c)));
  const u = unit([a[0] - p[0], a[1] - p[1], a[2] - p[2]]), v = unit([b[0] - p[0], b[1] - p[1], b[2] - p[2]]);
  return u && v ? acos(Math.max(-1, Math.min(1, dot(u, v)))) : 0;
}

/**
 * 每个被挤的点往哪「垂直」走（本地、单位长）和等厚的倍数：挤之前按原来的样子算。
 *   有面 = Blender 的 Extrude Along Normals（挤出 + 收缩 / 膨胀）：面选着时收缩 / 膨胀用的法向 = 这个点上选中的面的法向按内角加权（BM_vert_calc_normal_ex），
 *     等厚的倍数 = 选中的面的 1 / cos(法向和面法向的夹角) 按内角加权平均（BM_vert_calc_shell_factor_ex）。复制出来的面和原面一样，所以拿原面算。
 *   只有边 / 点：不是 Blender 的（Blender 收缩 / 膨胀拿的是复制出来的点的点法向，新点只挨着零面积的侧面）——老页面挤出手柄中心那一种拖法的读法原样留着
 *     （user 10-27「默认垂直」，10-28 晚改成手柄中心）：只有边 = 每条输入边两侧面的法向平均、加到它的两头；只有点 = 连着它的面的法向之和；倍数 = 1。
 *   没有面、抵消了 = 本地 +Z。
 */
export function extrudeDirections(A: EditMesh, input: ExtrudeInput): Map<number, { readonly dir: readonly number[]; readonly shell: number }> {
  const acc = new Map<number, V3>(), faceSet = new Set(input.faces);
  if (input.faces.length) {
    for (const f of input.faces) { const n = unit(newell(A, f)) ?? [0, 0, 0]; for (const c of A.ringCorners(f)) { const w = cornerAngle(A, c); addTo(acc, A.cornerPoint(c), [n[0] * w, n[1] * w, n[2] * w]); } }
  } else if (input.edges.length) for (const e of input.edges) {
    const [a, b] = A.edgePoints(e), s: V3 = [0, 0, 0];
    for (const f of A.facesOnPair(a, b)) { const n = unit(newell(A, f)) ?? [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
    const n = unit(s) ?? [0, 0, 0];
    addTo(acc, a, n); addTo(acc, b, n);
  }
  for (const p of input.points) if (!acc.has(p)) {
    const s: V3 = [0, 0, 0];
    for (const f of A.facesOfPoint(p)) { const n = unit(newell(A, f)) ?? [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
    acc.set(p, s);
  }
  const out = new Map<number, { dir: readonly number[]; shell: number }>();
  for (const [p, d] of acc) {
    const dir = unit(d) ?? ZUP;
    let shell = 1;
    if (input.faces.length) {
      let accShell = 0, accAngle = 0;
      for (const c of A.cornersOfPoint(p)) {
        const f = A.cornerFace(c);
        if (!faceSet.has(f)) continue;
        const w = cornerAngle(A, c), fn = unit(newell(A, f)) ?? [0, 0, 0], k = Math.abs(dot(dir, fn));
        accShell += (k < 1e-8 ? 1 : 1 / k) * w; accAngle += w;   // shell_v3v3_normalized_to_dist
      }
      if (accAngle !== 0) shell = accShell / accAngle;
    }
    out.set(p, { dir, shell });
  }
  return out;
}
