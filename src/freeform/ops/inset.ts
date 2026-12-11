// src/freeform/ops/inset.ts —— 插入（各自）：每张面在自己里面长一张小面，中间一圈四边形（筑基的验收样板，上岸表第 9 件）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5。
// 照 Blender 4.5 的 bmo_face_inset_individual（source/blender/bmesh/operators/bmo_inset.cc 259–410）一段一段搬，段落和那边对齐，并排的对照 = ai-docs/20261127-freeform-modeling/20261128-inset-side-by-side.md。
// 没搬的：use_interpolate（角上的连续的值按位置重新插）——新的线现在没有连续的角列，等第一列来时照设计第七节第 3 条一起做。
// 和 Blender 不一样的地方（对照文档第五节）：面的法向一律 Newell（Blender 三角、四边形用叉乘）；没有「面已经存在就不建」（Blender 这里也是 NOP）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";
const sq = (v: number): number => v * v;   // 平方用乘法：`x ** 2` 和 Math.pow 一样是引擎近似，规范不保证逐位

export interface InsetOptions {
  /** 往里收多少（米）。Blender 的 thickness。 */
  readonly thickness: number;
  /** 沿面的法向抬多少（米，负的 = 往下压）。Blender 的 depth，默认 0。 */
  readonly depth?: number;
  /** 等宽（尖角处按半角补长，边到边的距离处处一样）。Blender 的 use_even_offset，菜单默认开。 */
  readonly even?: boolean;
  /** 收的量乘这个角两边的边的平均长度。Blender 的 use_relative_offset，默认关。 */
  readonly relative?: boolean;
  /** 插到最小就停住：宽度最多到「里面那一圈有一条边缩到 0.98 × 零长」那一下，再宽里圈会翻过来交叉（2026-12-11 user「insert…都很难缩到最小」）。
   *  各自 = 每张面停在自己的最小；区域 = 整块一起停。名字借 Blender 倒角的 clamp_overlap；Blender 的内插没有这一格，默认关 = 照 Blender。 */
  readonly clampOverlap?: boolean;
}
/** 停住了的话记下实际插了多宽（各自 = 各面里最小的那个）。 */
export interface InsetReport { clampedTo: number | null }
/** 停在最小时留的余量（老内核 src/mesh/ops/inset.ts 的 maxInset 同一个数：正好到零 = 里圈的点叠在一起）。 */
const CLAMP_MARGIN = 0.98;
/** 里圈每个点 p(t) = p0 + d·t（对宽度 t 线性）。一条边 e(t) = e0 + Δd·t 在 t = |e0|² / −(e0·Δd) 时转过 90° 以上（平行收缩时正好缩到零）；交回所有边里最早的那个，没有 = Infinity。 */
function firstCollapse(edges: Iterable<readonly [readonly number[], readonly number[], readonly number[], readonly number[]]>): number {
  let tMax = Infinity;
  for (const [pa, da, pb, db] of edges) {
    const e0 = sub(pb, pa), dd = sub(db, da), k = dot(e0, dd);
    if (k < 0) tMax = Math.min(tMax, dot(e0, e0) / -k);
  }
  return tMax;
}

type V3 = [number, number, number];
const SMALL_NUMBER = 1e-8;   // Blender BLI_math_base.h
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: readonly number[]): number => hypot(a[0], a[1], a[2]);
/** normalize_v3：长度是零 = 原样（零向量），交回原来的长度。 */
const normalize = (a: V3): number => { const l = len(a); if (l > 0) { a[0] /= l; a[1] /= l; a[2] /= l; } return l; };
/** shell_v3v3_mid_normalized_to_dist（math_geom_inline.cc 145）：两个单位向量的半角 θ，交回 1 / cos θ。 */
function shellMid(a: readonly number[], b: readonly number[]): number {
  const ab: V3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const c = normalize(ab) !== 0 ? Math.abs(dot(a, ab)) : 0;
  return c < SMALL_NUMBER ? 1 : 1 / c;
}

/** 面的法向 = 一圈点的 Newell 法向归一（算法只经接口，不 import 中层的 face-geometry；同 make-face.ts 的 ringNewell）。面积是零 = [0, 0, 0]。 */
function faceNormal(A: EditMesh, f: number): V3 {
  const ring = A.ringPoints(f), P = ring.map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  normalize(n);
  return n;
}

/** 一张面（bmo_face_inset_individual）。交回长出来的一圈四边形。 */
function insetOne(A: EditMesh, f: number, thickness: number, depth: number, even: boolean, relative: boolean, clamp: boolean, report?: InsetReport): number[] {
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
  // 每个角宽度为 1 时走多远（方向 × 系数）；宽度只在最后乘上（停住时先在这里算出最多多宽）
  const dirs: V3[] = [];
  for (let i = 0; i < n; i++) {
    const enoPrev = edgeNors[(i ? i : n) - 1], enoNext = edgeNors[i];
    const tvec: V3 = [enoPrev[0] + enoNext[0], enoPrev[1] + enoNext[1], enoPrev[2] + enoNext[2]];
    normalize(tvec);
    let s = 1;
    if (even) s *= shellMid(enoPrev, enoNext);
    if (relative) s *= (elen(i) + elen((i + n - 1) % n)) / 2;
    s3(tvec, s); dirs.push(tvec);
  }
  if (clamp) {
    const tMax = firstCollapse(co.map((p, i) => [p, dirs[i], co[(i + 1) % n], dirs[(i + 1) % n]] as const)) * CLAMP_MARGIN;
    if (thickness > tMax) { thickness = tMax; if (report) report.clampedTo = Math.min(report.clampedTo ?? Infinity, tMax); }
  }
  let eLengthPrev = depth !== 0 ? elen(n - 1) : 0;
  const coords: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = [...co[i]];
    for (let k = 0; k < 3; k++) v[k] += dirs[i][k] * thickness;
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
export function insetIndividual(A: EditMesh, faces: readonly number[], o: InsetOptions, report?: InsetReport): number[] {
  const depth = o.depth ?? 0, even = o.even ?? true, relative = o.relative ?? false;
  return faces.flatMap((f) => insetOne(A, f, o.thickness, depth, even, relative, o.clampOverlap === true, report));
}

// ======================================================================================
// 区域插入 = Blender 4.5 的 bmo_inset_region_exec（bmo_inset.cc 663–1390），段落和那边对齐。
// 复杂度（user 11-28「留意时间和空间复杂度」）：Blender 有几处整份过网格——开头清全部面的标记、扫全部边找要插的边（BM_EDGES_OF_MESH 两遍）、
//   抬高时扫全部点（BM_VERTS_OF_MESH 两遍）、按全网格的点数开两个数组（varr_co、vert_lengths）、退一步的平均边长又扫一遍全部边。
//   这里全部从给的面出发：找边 = 走这些面的一圈角 + 隔着每条边的角；别的都只碰这些边的两头、这些面的点。时间、空间 = O(选区的角数 + 它们一圈邻居的度数)，和网格多大无关。
// 往外插（use_outset，2026-11-29 补上，Claude Opus 5.5）：Blender 把选区以外的面（藏起来的除外）全都标上、破口不插——这里由命令那一层把那些面交进来当 faces，
//   选区本身交进 depthFaces：Blender 抬高那一步走的是输入的「faces」（选区），不是标了的面（bmo_inset.cc 1346「tag face verts」）。往外插天生要整份过网格（Blender 也一样）。
// 没搬：use_interpolate（同各自那一种，等连续的角列）。

export interface InsetRegionOptions extends InsetOptions {
  /** 选区挨着网格的破口时，破口那条边也往里插。Blender 的 use_boundary，默认开。 */
  readonly boundary?: boolean;
  /** 沿边滑：两张不同的面在这个点上相邻时，沿它们共用的那条边走。Blender 的 use_edge_rail，默认关。 */
  readonly edgeRail?: boolean;
  /** 抬高时挪哪些面的点（Blender 抬高那一步走的输入的「faces」）。不给 = 就是 faces；往外插时 = 选区，faces = 选区以外的面。 */
  readonly depthFaces?: readonly number[];
  /** 这些开口边不插，boundary 开着也不插（2026-12-09；借 Blender 挤出给镜像修改器的 Clipping 用的 edges_exclude，Blender 的内插没有这一格）。
   *  哪些边点名由命令那一层定（躺在夹住的坐标面上、只有一张面的边，同挤出）：那条边在镜像出来的整份网格里挨着另一半的面，不是破口；
   *  插它 = 长一张躺在坐标面里的夹层面。不插 = 点在那里照「1 edge user」那一支沿这条边滑，镜像之后和整块一起插一样。 */
  readonly edgesExclude?: ReadonlySet<number>;
}

/** shell_v3v3_normalized_to_dist（math_geom_inline.cc 130）。 */
function shellNorm(a: readonly number[], b: readonly number[]): number { const c = Math.abs(dot(a, b)); return c < SMALL_NUMBER ? 1 : 1 / c; }
/** angle_v3v3v3(a, b, c)：在 b 处、a 和 c 之间的角。 */
function angleAt(a: readonly number[], b: readonly number[], c: readonly number[]): number {
  const u = sub(a, b), v = sub(c, b);
  if (normalize(u) === 0 || normalize(v) === 0) return 0;
  return acos(Math.max(-1, Math.min(1, dot(u, v))));
}

interface SplitEdgeInfo { no: V3; length: number; eOld: number; eNew: number; l: number }

/**
 * 区域插入：给的这些面当一整块，只插它和外面交界的那一圈（还有破口，boundary 开着时）。原来的面都留着（行不变）、往里收；交回长出来的一圈面（Blender 的 faces.out）。
 * 面不是活的、给了两遍 = 命令那一层查。
 */
export function insetRegion(A: EditMesh, faces: readonly number[], o: InsetRegionOptions, report?: InsetReport): number[] {
  let thickness = o.thickness;
  const depth = o.depth ?? 0, useEven = o.even ?? true, useRelative = o.relative ?? false;
  const useBoundary = o.boundary ?? true, useEdgeRail = o.edgeRail ?? false, useEvenBoundary = useEven;
  const tagged = new Set(faces), depthFaces = o.depthFaces ?? faces;
  const faceNo = new Map<number, readonly number[]>();   // 面的法向：Blender 的 f->no 是做之前算好的；新面抄样板面的（BM_face_create 带 example）
  const noOf = (f: number): readonly number[] => { let n = faceNo.get(f); if (!n) { n = faceNormal(A, f); faceNo.set(f, n); } return n; };
  const co = (p: number): readonly number[] => A.pointAt(p);

  // first count all inset edges we will split：只走给的面的一圈角（Blender 扫全部边）
  // bm_edge_is_mixed_face_tag：这条边上正好一张标了的面、至少一张没标的；或者破口（只有这一张面）且 boundary 开着
  const found = new Map<number, number>();   // 边 → 标了的那张面在这条边上的角
  for (const f of faces) for (const c of A.ringCorners(f)) {
    const e = A.cornerEdge(c);
    if (found.has(e)) continue;
    const across = A.cornersAcross(c);
    let tag = 1, untag = 0;
    for (const x of across) { if (tagged.has(A.cornerFace(x))) tag++; else untag++; }
    if ((tag === 1 && untag >= 1) || (useBoundary && across.length === 0 && !o.edgesExclude?.has(e))) found.set(e, c);
  }
  const insetEdges = [...found.keys()].sort((a, b) => a - b);   // Blender 照边在网格里的先后；这里照行号
  const edgeInfo: SplitEdgeInfo[] = insetEdges.map((e) => { const [a, b] = A.edgePoints(e); return { no: [0, 0, 0], length: len(sub(co(b), co(a))), eOld: e, eNew: e, l: found.get(e)! }; });
  const vertTag = new Set<number>();

  // 每条边：标了的那张面那一份拆成单独的一行（破口 = 另拷一行重边留在外面，后面拆点时两头会被换掉）
  edgeInfo.forEach((es) => {
    if (A.cornersAcross(es.l).length > 0) A.separateEdges([{ edge: es.eOld, corner: es.l }]);   // run the separate arg
    es.eNew = A.cornerEdge(es.l);
    const t = cross(sub(co(A.cornerPoint(es.l)), co(A.cornerPoint(A.nextCorner(es.l)))), noOf(A.cornerFace(es.l)));   // BM_edge_calc_face_tangent
    normalize(t); es.no = t;
    if (es.eNew === es.eOld) es.eOld = A.copyEdges([es.eNew])[0];   // happens on boundary edges
    for (const p of A.edgePoints(es.eNew)) vertTag.add(p);
  });
  const infoOfNew = new Map<number, SplitEdgeInfo>(edgeInfo.map((es) => [es.eNew, es]));
  const insetRow = new Set<number>(edgeInfo.flatMap((es) => [es.eNew, es.eOld]));   // Blender 里标了 TAG 的边

  // Execute the split and position verts：照边、再照它的两头走
  const moved = new Map<number, readonly number[]>();
  for (const es of edgeInfo) for (let j = 0; j < 2; j++) {
    const v = A.edgePoints(es.eNew)[j];
    if (!vertTag.has(v)) continue;
    vertTag.delete(v);   // disable touching twice
    const vout = A.separatePoints([v])[0];   // bmesh_kernel_vert_separate
    if (vout.length === 1) continue;   // in some cases the edge doesn't split off
    let vGlue = -1;
    for (const vSplit of vout) {
      const pair = A.edgesOfPoint(vSplit).filter((e) => infoOfNew.has(e));   // find adjacent：挂在标了的面上、要插的边
      if (pair.length) {
        const p0 = co(vSplit);
        let tvec: V3;
        if (pair.length >= 2) {   // 2 edge users - common case
          const a = infoOfNew.get(pair[0])!, b = infoOfNew.get(pair[1])!;
          let isMid = true;
          tvec = [a.no[0] + b.no[0], a.no[1] + b.no[1], a.no[2] + b.no[2]];
          if (useEdgeRail && A.cornerFace(a.l) !== A.cornerFace(b.l)) {
            const otherLoop = (l: number): number => (A.cornerPoint(l) === vSplit ? A.prevCorner(l) : A.nextCorner(A.nextCorner(l)));   // BM_loop_other_vert_loop
            const qa = A.cornerPoint(otherLoop(a.l)), qb = A.cornerPoint(otherLoop(b.l));
            if (qa === qb) { tvec = sub(co(qa), p0); isMid = false; }   // 两张面相邻：沿共用的边走
          }
          normalize(tvec);
          if (useEven) {
            if (isMid) s3(tvec, shellMid(a.no, b.no));
            else { const d2 = (x: readonly number[]) => sq(tvec[0] - x[0]) + sq(tvec[1] - x[1]) + sq(tvec[2] - x[2]); s3(tvec, shellNorm(tvec, d2(a.no) > d2(b.no) ? a.no : b.no)); }   // use the largest angle
          }
          if (useRelative) s3(tvec, (a.length + b.length) / 2);
        } else {   // 1 edge user - boundary vert：贴着没插的那条边走，不鼓包
          const a = infoOfNew.get(pair[0])!;
          if (useEvenBoundary) {
            const l = A.cornerPoint(a.l) === vSplit ? a.l : A.nextCorner(a.l);   // 这张面在这个点上的角（Blender 取点上第一条边的第一个角，先后随内存）
            const eOther = !insetRow.has(A.cornerEdge(l)) ? A.cornerEdge(l) : !insetRow.has(A.cornerEdge(A.prevCorner(l))) ? A.cornerEdge(A.prevCorner(l)) : -1;
            if (eOther < 0) tvec = [0, 0, 0];
            else {
              const [x, y] = A.edgePoints(eOther);
              tvec = sub(co(x === vSplit ? y : x), p0); normalize(tvec);
              if (useEven) s3(tvec, shellNorm(a.no, tvec));
            }
          } else tvec = [a.no[0], a.no[1], a.no[2]];
          if (useRelative) s3(tvec, a.length);
        }
        moved.set(vSplit, tvec);   // apply the offset：先记宽度为 1 时走多远，宽度在挪点之前乘（停住时要先算出最多多宽）
      }
      if (vout.length > 2 && A.facesOfPoint(vSplit).every((f) => !tagged.has(f))) {   // 没标的几把扇子并回一个点
        if (vGlue < 0) vGlue = vSplit;
        else A.splicePoints([{ from: vSplit, into: vGlue }]);   // BM_vert_splice
      }
    }
  }

  // 抬高要的点法向（做之前的样子，所以在挪点之前算）：被插的边上的点 = 它挨着的标了的面的法向之和；别的标了的面上的点 = 角度加权的点法向
  const vNo = new Map<number, V3>();
  const regionVerts: number[] = [];
  if (depth !== 0) {
    const seen = new Set<number>();
    for (const f of depthFaces) for (const p of A.ringPoints(f)) if (!seen.has(p)) { seen.add(p); regionVerts.push(p); }
    for (const es of edgeInfo) for (const p of A.edgePoints(es.eNew)) {
      const n = vNo.get(p) ?? [0, 0, 0], fn = noOf(A.cornerFace(es.l));
      n[0] += fn[0]; n[1] += fn[1]; n[2] += fn[2]; vNo.set(p, n);
    }
    for (const n of vNo.values()) normalize(n);
    for (const p of regionVerts) if (!vNo.has(p)) {
      const n: V3 = [0, 0, 0];
      for (const c of A.cornersOfPoint(p)) {
        const fac = angleAt(co(A.cornerPoint(A.prevCorner(c))), co(p), co(A.cornerPoint(A.nextCorner(c)))), fn = noOf(A.cornerFace(c));
        n[0] += fn[0] * fac; n[1] += fn[1] * fac; n[2] += fn[2] * fac;
      }
      normalize(n); vNo.set(p, n);
    }
  }
  if (o.clampOverlap === true && moved.size) {   // 停在最小：标了的面的一圈边里最早缩没的那一下（这时点都已拆好，一圈里的点就是要挪的那些）
    const zero = [0, 0, 0], at = (p: number) => moved.get(p) ?? zero;
    const ring = function* () { for (const f of tagged) { const R = A.ringPoints(f); for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; if (moved.has(a) || moved.has(b)) yield [co(a), at(a), co(b), at(b)] as const; } } };
    const tMax = firstCollapse(ring()) * CLAMP_MARGIN;
    if (thickness > tMax) { thickness = tMax; if (report) report.clampedTo = tMax; }
  }
  if (moved.size) A.movePoints([...moved.keys()], [...moved.entries()].flatMap(([p, d]) => { const q = co(p); return [q[0] + d[0] * thickness, q[1] + d[1] * thickness, q[2] + d[2] * thickness]; }));

  // create faces：新边两头（照这张面走的反方向）+ 老边上和新边不一样的那一两个点；只剩两个点 = 建不了
  const rings: number[][] = [], how: { from: number }[] = [];
  for (const es of edgeInfo) {
    const [n1, n2] = A.edgePoints(es.eNew), [o1, o2] = A.edgePoints(es.eOld);
    const varr = [A.cornerPoint(A.nextCorner(es.l)), A.cornerPoint(es.l)];
    if (varr[0] === n1) { if (o2 !== n2) varr.push(o2); if (o1 !== n1) varr.push(o1); }
    else { if (o1 !== n1) varr.push(o1); if (o2 !== n2) varr.push(o2); }
    if (varr.length === 2) continue;   // can't make face!
    rings.push(varr); how.push({ from: A.cornerFace(es.l) });
  }
  const rims = rings.length ? A.buildFaces(rings, how).faces : [];
  rims.forEach((f, i) => faceNo.set(f, noOf(how[i].from)));   // 新面的法向 = 样板面的

  // cheap feature to add depth to the inset
  if (depth !== 0) {
    const lengthOf = new Map<number, number>();
    for (const es of edgeInfo) { lengthOf.set(es.eNew, es.length); lengthOf.set(es.eOld, es.length); }
    const avgLength = (v: number): number => {   // bm_edge_info_average_length
      let s = 0, n = 0;
      for (const e of A.edgesOfPoint(v)) { const x = lengthOf.get(e); if (x !== undefined) { s += x; n++; } }
      return n ? s / n : -1;
    };
    const inRegion = new Set(regionVerts);
    let fallback: Map<number, number> | null = null;
    const lengthWithFallback = (v: number): number => {
      const x = avgLength(v);
      if (x !== -1) return x;
      fallback ??= regionLengths(A, edgeInfo, depthFaces, inRegion, avgLength);
      return fallback.get(v) ?? 0;
    };
    const shellFactor = (v: number): number => {   // BM_vert_calc_shell_factor：角度用挪过之后的位置，法向用做之前的
      let accShell = 0, accAngle = 0;
      const vn = vNo.get(v)!;
      for (const c of A.cornersOfPoint(v)) {
        const ang = angleAt(co(A.cornerPoint(A.prevCorner(c))), co(v), co(A.cornerPoint(A.nextCorner(c))));
        accShell += shellNorm(vn, noOf(A.cornerFace(c))) * ang; accAngle += ang;
      }
      return accAngle !== 0 ? accShell / accAngle : 1;
    };
    const out: number[] = [];
    for (const v of regionVerts) {   // 两遍：先全算、再一起挪，挪点不回头影响角度
      const fac = depth * (useRelative ? lengthWithFallback(v) : 1) * (useEvenBoundary ? shellFactor(v) : 1), p = co(v), n = vNo.get(v)!;
      out.push(p[0] + n[0] * fac, p[1] + n[1] * fac, p[2] + n[2] * fac);
    }
    A.movePoints(regionVerts, out);
  }
  return rims;
}
const s3 = (v: V3, k: number): void => { v[0] *= k; v[1] *= k; v[2] *= k; };

/**
 * bm_edge_info_average_length_fallback：区域里不挨着被插的边的点，平均边长按离边界的拓扑距离一层一层往里摊。
 * 照 Blender 的栈和「一遍里先除再往外加」的先后（同一层里谁先谁后会影响结果，Blender 也一样）；只走区域里的点和边（Blender 按全网格的点数开数组、扫全部边）。
 */
function regionLengths(A: EditMesh, edgeInfo: readonly SplitEdgeInfo[], faces: readonly number[], inRegion: ReadonlySet<number>, avgLength: (v: number) => number): Map<number, number> {
  const acc = new Map<number, number>(), count = new Map<number, number>(), stack: number[] = [];
  const edgeTag = new Set<number>(edgeInfo.flatMap((es) => [es.eNew, es.eOld]));
  for (const f of faces) for (const c of A.ringCorners(f)) edgeTag.add(A.cornerEdge(c));
  for (const e of [...new Set(edgeInfo.flatMap((es) => [es.eNew, es.eOld]))].sort((a, b) => a - b)) for (const v of A.edgePoints(e)) {
    if (inRegion.has(v) && !count.get(v)) { stack.push(v); count.set(v, 1); acc.set(v, avgLength(v)); }
  }
  while (stack.length) {
    let i = stack.length;
    while (i--) {
      const v = stack[i];
      const last = stack.pop()!; if (i < stack.length) stack[i] = last;   // STACK_REMOVE：拿最后一个填进来
      acc.set(v, acc.get(v)! / count.get(v)!); count.set(v, -1);
      for (const e of A.edgesOfPoint(v)) {
        if (!edgeTag.has(e)) continue;
        const [x, y] = A.edgePoints(e), w = x === v ? y : x;
        if (!inRegion.has(w)) continue;
        const k = count.get(w) ?? 0;
        if (k >= 0) { if (k === 0) stack.push(w); count.set(w, k + 1); acc.set(w, (acc.get(w) ?? 0) + acc.get(v)!); }
      }
    }
  }
  return acc;
}
