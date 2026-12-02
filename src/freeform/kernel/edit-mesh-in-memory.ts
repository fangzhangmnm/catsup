// src/freeform/kernel/edit-mesh-in-memory.ts —— 底座的实现二：内存里几条数组（大刀第四十六刀「几何引擎收窄·上」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 第六十一刀甲（edited 2026-11-27 by Claude Opus 5.5；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第四节）：
//   只剩底座（base.ts 的 MeshBase）：点的位置（米）、角的点 / 面 / 下一个、面的第一个角、边的两头、活不活。
//   第 62 刀第 5 步（退场，edited 2026-11-27 by Claude Opus 5.5）：反过来查 = 整份扫一遍（这一份只给公共乱走对拍用，不讲快；写在表上的那一份问元婴的行号反查——上岸表第 113 件改，2026-11-30）。
//   规则和来历归中层（edit-mesh-core.ts），两份底座共用；这里没有别的列（columnsOf 交回空的），所以列的值在这一份上什么都不算。
// 和写在表上的那一个讲同一套话：一条命令之内新行接在末尾、删过的号不再发；建面先分面、再分这几张面的角（边由叫的人交进来，底座不补）；换圈时新角照先后分行。
// 用处：公共乱走里同一个算法文件在它上面再跑一遍，几何逐个和文档上的比（test/freeform-walk.test.ts）。算法不在这里抄第二份。
import type { MeshBase, RingSlot } from "./base.ts";
import { editMeshOver } from "./edit-mesh-core.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";

type D = "point" | "edge" | "face" | "corner";
/** 一份网格的样子：行号 = 下标，null = 死的行。 */
export interface MeshSnapshot {
  readonly points: readonly (readonly [number, number, number] | null)[];
  readonly edges: readonly (readonly [number, number] | null)[];
  readonly faces: readonly (readonly number[] | null)[];
  /** 每张面的一圈角（行号 = 面的行号）。 */
  readonly faceCorners: readonly (readonly number[] | null)[];
  /** 每个角：[点, 面]。 */
  readonly corners: readonly (readonly [number, number] | null)[];
}

/** 照一份只读的网格抄一份样子（每一种图元前 ends 行）。
 *  ends 给表的末尾（table.end）：末尾以内死着的行照抄成 null = 当空的、但占着号——内存版从这个长度往后发号，和表从它的末尾往后发号是同一个数（第五十七刀）。 */
export function snapshotOf(v: MeshView, ends: { readonly point: number; readonly edge: number; readonly face: number; readonly corner: number }): MeshSnapshot {
  const rows = <T>(n: number, alive: (x: number) => boolean, at: (x: number) => T): (T | null)[] => Array.from({ length: n }, (_, x) => (alive(x) ? at(x) : null));
  return {
    points: rows(ends.point, (p) => v.pointAlive(p), (p) => { const q = v.pointAt(p); return [q[0], q[1], q[2]] as const; }),
    edges: rows(ends.edge, (e) => v.edgeAlive(e), (e) => { const q = v.edgePoints(e); return [q[0], q[1]] as const; }),
    faces: rows(ends.face, (f) => v.faceAlive(f), (f) => v.ringPoints(f)),
    faceCorners: rows(ends.face, (f) => v.faceAlive(f), (f) => v.ringCorners(f)),
    corners: rows(ends.corner, (c) => v.cornerAlive(c), (c) => [v.cornerPoint(c), v.cornerFace(c)] as const),
  };
}

/** 开一份内存版：mesh 交给算法；book = 这一条命令的账；now() = 现在的样子（拿去比）。 */
export function openInMemory(s: MeshSnapshot): { readonly mesh: EditMesh; readonly book: { born(d: D): number[]; readonly comments: readonly MeshComment[] }; now(): MeshSnapshot } {
  const pos: ([number, number, number] | null)[] = s.points.map((p) => (p ? [p[0], p[1], p[2]] : null));
  const edges: ([number, number] | null)[] = s.edges.map((e) => (e ? [e[0], e[1]] : null));
  const cor: ([number, number, number] | null)[] = s.corners.map((c) => (c ? [c[0], c[1], -1] : null));   // [点, 面, 下一个]
  const first: (number | null)[] = s.faceCorners.map((r) => (r && r.length ? r[0] : null));
  s.faceCorners.forEach((r) => { if (r) r.forEach((c, j) => { cor[c]![2] = r[(j + 1) % r.length]; }); });
  // 角挂在哪条边上（第 65 刀：拆边之后一对点两行边，按点对找不准，要记下来）。开始时照点对找（快照里一对点一行边）
  const cEdge: number[] = cor.map(() => -1);
  const arr = { point: pos, edge: edges, face: first, corner: cor } as const;
  const startLen = { point: pos.length, edge: edges.length, face: first.length, corner: cor.length } as const;

  const alive = (d: D, x: number): boolean => Number.isInteger(x) && x >= 0 && x < arr[d].length && arr[d][x] !== null;
  const alloc = (d: D, n: number): number[] => { const a = arr[d] as unknown[], out: number[] = []; while (out.length < n) { out.push(a.length); a.push(null); } return out; };
  // 内存版没有元婴的容器在下面拦，自己照容器的规矩查（2026-11-28 edited by Claude Fable 5.2）：都要是活的；删行的口同一行不许给两遍（容器的 removeRows），写值的口不查重复（容器的 set：后写的算数）。
  const checkRows = (who: string, d: D, rows: readonly number[], distinct: boolean): void => {
    const seen = distinct ? new Set<number>() : null;
    for (const x of rows) { if (!alive(d, x)) throw new Error(`inMemory.${who}: ${d} ${x} is not alive`); if (seen) { if (seen.has(x)) throw new Error(`inMemory.${who}: ${d} ${x} is given twice`); seen.add(x); } }
  };
  const meters = (who: string, m: ArrayLike<number>, n: number): number[] => {
    if (m.length !== 3 * n) throw new Error(`inMemory.${who}: ${m.length} numbers for ${n} points`);
    const out = Array.from(m);
    for (const v of out) if (!Number.isFinite(v)) throw new Error(`inMemory.${who}: ${v} is not a finite length`);
    return out;
  };
  const C = (c: number, who: string): [number, number, number] => { if (!alive("corner", c)) throw new Error(`inMemory.${who}: ${c} is not a live corner`); return cor[c]!; };
  const cornersOfPoint = (p: number): number[] => { const out: number[] = []; for (let c = 0; c < cor.length; c++) if (cor[c] && cor[c]![0] === p) out.push(c); return out; };
  const edgesOfPoint = (p: number): number[] => { const out: number[] = []; for (let e = 0; e < edges.length; e++) if (edges[e] && (edges[e]![0] === p || edges[e]![1] === p)) out.push(e); return out; };
  const ringOf = (f: number): number[] => { const f0 = first[f]!, out = [f0]; for (let c = cor[f0]![2]; c !== f0; c = cor[c]![2]) out.push(c); return out; };
  cor.forEach((c, i) => { if (!c) return; const n = cor[c[2]]![0]; cEdge[i] = edges.findIndex((e) => !!e && ((e[0] === c[0] && e[1] === n) || (e[0] === n && e[1] === c[0]))); });
  const edgeCornersOf = (e: number): number[] => { const out: number[] = []; for (let c = 0; c < cor.length; c++) if (cor[c] && cEdge[c] === e) out.push(c); return out; };
  /** 交进来的边（第 65 刀，加二）：要活着、两头正是 a、b；不对 = 抛（内存版不存反查，只查）。 */
  const checkEdge = (who: string, e: number, a: number, b: number): void => {
    if (!alive("edge", e)) throw new Error(`inMemory.${who}: edge ${e} is not alive`);
    const [u, v] = edges[e]!;
    if (!((u === a && v === b) || (u === b && v === a))) throw new Error(`inMemory.${who}: edge ${e} goes between points ${u} and ${v}, not ${a} and ${b}`);
  };

  const base: MeshBase = {
    pointAlive: (p) => alive("point", p), edgeAlive: (e) => alive("edge", e), faceAlive: (f) => alive("face", f), cornerAlive: (c) => alive("corner", c),
    allPoints() { const out: number[] = []; pos.forEach((q, x) => { if (q !== null) out.push(x); }); return out; },
    pointAt(p) { if (!alive("point", p)) throw new Error(`inMemory.pointAt: ${p} is not a live point`); const q = pos[p]!; return [q[0], q[1], q[2]]; },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!alive("point", rows[i])) throw new Error(`inMemory.pointsAt: ${rows[i]} is not a live point`);
      if (out.length < 3 * rows.length) throw new Error(`inMemory.pointsAt: out has ${out.length} numbers for ${rows.length} points`);
      for (let i = 0; i < rows.length; i++) { const q = pos[rows[i]]!; out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    },
    edgePoints(e) { if (!alive("edge", e)) throw new Error(`inMemory.edgePoints: ${e} is not a live edge`); const q = edges[e]!; return [q[0], q[1]]; },
    cornerPoint: (c) => C(c, "cornerPoint")[0], cornerFace: (c) => C(c, "cornerFace")[1], cornerNext: (c) => C(c, "cornerNext")[2],
    ringPointsInto(f, out) {   // 第六十一刀丙：同底座那一份的约定
      if (!alive("face", f)) return 0;
      let m = 0;
      for (let c = first[f]!; ; ) { const x = C(c, "ringPointsInto"); if (m < out.length) out[m] = x[0]; m++; c = x[2]; if (c === first[f]) break; }
      return m;
    },
    faceCorner(f) { if (!alive("face", f)) throw new Error(`inMemory.faceCorner: ${f} is not a live face`); return first[f]!; },
    cornersOfPoint, edgesOfPoint,
    cornerEdge: (c) => { C(c, "cornerEdge"); return cEdge[c]; },
    edgeCorners(e) { if (!alive("edge", e)) throw new Error(`inMemory.edgeCorners: ${e} is not a live edge`); return edgeCornersOf(e); },

    addPoints(m) {
      const n = m.length / 3;
      if (!Number.isInteger(n)) throw new Error(`inMemory.addPoints: ${m.length} numbers is not x y z groups`);
      const v = meters("addPoints", m, n), rows = alloc("point", n);
      rows.forEach((p, i) => { pos[p] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]]; });
      return rows;
    },
    movePoints(rows, m) {
      checkRows("movePoints", "point", rows, false);
      const v = meters("movePoints", m, rows.length);
      rows.forEach((p, i) => { pos[p] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]]; });
    },
    addEdges(pairs) {
      for (const [a, b] of pairs) {
        if (a === b) throw new Error(`inMemory.addEdges: point ${a} to itself is not an edge`);
        for (const p of [a, b]) if (!alive("point", p)) throw new Error(`inMemory.addEdges: point ${p} is not alive`);
      }
      const rows = alloc("edge", pairs.length);
      rows.forEach((e, i) => { const [a, b] = pairs[i]; edges[e] = [a, b]; });
      return rows;
    },
    setEdgeEnd(e, end, to) {
      if (!alive("edge", e)) throw new Error(`inMemory.setEdgeEnd: edge ${e} is not alive`);
      if (end !== 0 && end !== 1) throw new Error(`inMemory.setEdgeEnd: end ${String(end)} is not 0 or 1`);
      if (!alive("point", to)) throw new Error(`inMemory.setEdgeEnd: point ${to} is not alive`);
      const now: [number, number] = [edges[e]![0], edges[e]![1]];
      now[end] = to;
      if (now[0] === now[1]) throw new Error(`inMemory.setEdgeEnd: edge ${e} would go from point ${to} to itself`);
      edges[e] = now;
    },
    addFaces(rs, es) {
      if (es.length !== rs.length) throw new Error(`inMemory.buildFaces: ${es.length} edge lists for ${rs.length} rings`);
      rs.forEach((ring, i) => {
        if (ring.length < 3) throw new Error(`inMemory.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("inMemory.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!alive("point", p)) throw new Error(`inMemory.buildFaces: point ${p} is not alive`);
        if (es[i].length !== ring.length) throw new Error(`inMemory.buildFaces: ${es[i].length} edges for a ring of ${ring.length} points`);
        ring.forEach((p, j) => checkEdge("buildFaces", es[i][j], p, ring[(j + 1) % ring.length]));
      });
      if (!rs.length) return { faces: [], corners: [] };
      const faces = alloc("face", rs.length), cs = alloc("corner", rs.reduce((n, r) => n + r.length, 0)), perFace: number[][] = [];
      let at = 0;
      rs.forEach((ring, i) => {
        const f = faces[i], mine = cs.slice(at, at + ring.length); at += ring.length;
        mine.forEach((c, j) => { cor[c] = [ring[j], f, mine[(j + 1) % mine.length]]; cEdge[c] = es[i][j]; });
        first[f] = mine[0]; perFace.push(mine);
      });
      return { faces, corners: perFace };
    },
    setRing(f, slots: readonly RingSlot[], es: readonly number[], _cells?: unknown, absorb: readonly number[] = []) {
      if (!alive("face", f)) throw new Error(`inMemory.setRing: face ${f} is not alive`);
      if (slots.length < 3) throw new Error(`inMemory.setRing: a ring of ${slots.length} corners is not a face`);
      for (const g of absorb) { if (g === f || !alive("face", g)) throw new Error(`inMemory.setRing: face ${g} cannot be absorbed into face ${f}`); }
      if (new Set(absorb).size !== absorb.length) throw new Error("inMemory.setRing: a face is absorbed twice");
      const old = [...ringOf(f), ...absorb.flatMap((g) => ringOf(g))], mine = new Set(old), used = new Set<number>(), pts: number[] = [];
      for (const s of slots) {
        const c = "keep" in s ? s.keep : "move" in s ? s.move : -1;
        if (c >= 0) { if (!mine.has(c)) throw new Error(`inMemory.setRing: corner ${c} is not on face ${f}`); if (used.has(c)) throw new Error(`inMemory.setRing: corner ${c} is used twice`); used.add(c); }
        const p = "keep" in s ? cor[s.keep]![0] : "move" in s ? s.to : s.add;
        if (!alive("point", p)) throw new Error(`inMemory.setRing: point ${p} is not alive`);
        pts.push(p);
      }
      if (new Set(pts).size !== pts.length) throw new Error("inMemory.setRing: a ring goes through one point twice");
      if (es.length !== slots.length) throw new Error(`inMemory.setRing: ${es.length} edges for a ring of ${slots.length} corners`);
      pts.forEach((p, j) => checkEdge("setRing", es[j], p, pts[(j + 1) % pts.length]));
      const adds = slots.filter((s): s is { readonly add: number } => "add" in s), fresh = alloc("corner", adds.length);
      let k = 0;
      const ring = slots.map((s) => ("keep" in s ? s.keep : "move" in s ? s.move : fresh[k++]));
      for (const c of old) if (!used.has(c)) cor[c] = null;
      ring.forEach((c, j) => { const p = pts[j]; cor[c] = [p, f, ring[(j + 1) % ring.length]]; cEdge[c] = es[j]; });
      for (const g of absorb) first[g] = null;
      first[f] = ring[0];
      return ring;
    },
    deleteFaces(rows) { checkRows("deleteFaces", "face", rows, true); for (const f of rows) { for (const c of ringOf(f)) cor[c] = null; first[f] = null; } },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows, true);
      const going = new Set(rows);
      for (const e of rows) {
        const [a, b] = edges[e]!, along = (x: number, y: number) => cornersOfPoint(x).some((c) => cor[cor[c]![2]]![0] === y);
        const another = edgesOfPoint(a).some((o) => !going.has(o) && edges[o]!.includes(b));   // 同一对点上还剩一行边
        if ((along(a, b) || along(b, a)) && !another) throw new Error(`inMemory.deleteEdges: edge ${e} still has a face along it`);
      }
      for (const e of rows) {   // 走它的角挂到同一对点上剩下的那行（上面查过有）
        const [a, b] = edges[e]!, keep = edgesOfPoint(a).find((o) => !going.has(o) && edges[o]!.includes(b));
        for (const c of edgeCornersOf(e)) cEdge[c] = keep!;
      }
      for (const e of rows) edges[e] = null;
    },
    splicePoints(from, into) {   // 第 65 刀（加二）：同表上那一份（BM_vert_splice；from 留给叫的人删）
      if (!alive("point", from) || !alive("point", into)) throw new Error(`inMemory.splicePoints: point ${alive("point", from) ? into : from} is not alive`);
      if (from === into) throw new Error(`inMemory.splicePoints: point ${from} into itself`);
      const between = edgesOfPoint(from).find((e) => edges[e]!.includes(into));
      if (between !== undefined) throw new Error(`inMemory.splicePoints: points ${from} and ${into} have edge ${between} between them; deal with it first`);
      for (const e of edgesOfPoint(from)) { const q = edges[e]!; edges[e] = [q[0] === from ? into : q[0], q[1] === from ? into : q[1]]; }
      for (const c of cornersOfPoint(from)) cor[c]![0] = into;
    },
    spliceEdges(from, into) {   // 第 65 刀（加二）：BM_edge_splice；内存版不存角挂哪条边，只查、删
      if (!alive("edge", from) || !alive("edge", into)) throw new Error(`inMemory.spliceEdges: edge ${alive("edge", from) ? into : from} is not alive`);
      if (from === into) throw new Error(`inMemory.spliceEdges: edge ${from} into itself`);
      const [a, b] = edges[from]!;
      checkEdge("spliceEdges", into, a, b);
      for (const c of edgeCornersOf(from)) cEdge[c] = into;
      edges[from] = null;
    },
    copyEdge(e, _cells?: unknown) {   // 2026-11-28（区域插入）：同表上那一份
      if (!alive("edge", e)) throw new Error(`inMemory.copyEdges: edge ${e} is not alive`);
      const [ne] = alloc("edge", 1);
      edges[ne] = [edges[e]![0], edges[e]![1]];
      return ne;
    },
    separateEdge(e, c, _cells?: unknown) {   // 第 65 刀：同表上那一份
      if (!alive("edge", e)) throw new Error(`inMemory.separateEdges: edge ${e} is not alive`);
      C(c, "separateEdges");
      const rs = edgeCornersOf(e);
      if (!rs.includes(c)) throw new Error(`inMemory.separateEdges: corner ${c} is not on edge ${e}`);
      if (rs.length < 2) throw new Error(`inMemory.separateEdges: edge ${e} has only one corner; nothing to separate it from`);
      const [ne] = alloc("edge", 1);
      edges[ne] = [edges[e]![0], edges[e]![1]];
      cEdge[c] = ne;
      return ne;
    },
    separatePoint(p, es, cs, _cells?: unknown) {   // 第 65 刀：同表上那一份
      if (!alive("point", p)) throw new Error(`inMemory.separatePoints: point ${p} is not alive`);
      for (const e of es) if (!alive("edge", e) || !edges[e]!.includes(p)) throw new Error(`inMemory.separatePoints: edge ${e} does not touch point ${p}`);
      for (const c of cs) if (!alive("corner", c) || cor[c]![0] !== p) throw new Error(`inMemory.separatePoints: corner ${c} is not on point ${p}`);
      const [q] = alloc("point", 1);
      pos[q] = [pos[p]![0], pos[p]![1], pos[p]![2]];
      for (const e of es) { const x = edges[e]!; edges[e] = [x[0] === p ? q : x[0], x[1] === p ? q : x[1]]; }
      for (const c of cs) cor[c]![0] = q;
      return q;
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows, true);
      for (const p of rows) if (cornersOfPoint(p).length || edgesOfPoint(p).length) throw new Error(`inMemory.deletePoints: point ${p} is still used by a corner or an edge`);
      for (const p of rows) pos[p] = null;
    },
    columnsOf: () => [],
    readCells(d, column) { throw new Error(`inMemory.readCells: ${d} has no column ${column} (the in-memory base keeps only the six columns)`); },
    writeCells(d, column) { throw new Error(`inMemory.writeCells: ${d} has no column ${column} (the in-memory base keeps only the six columns)`); },
  };
  const { mesh, comments } = editMeshOver(base, "inMemory");
  return {
    mesh,
    book: { born: (d) => { const out: number[] = []; for (let x = startLen[d]; x < arr[d].length; x++) if (alive(d, x)) out.push(x); return out; }, comments },
    now: () => {
      const faceCorners = first.map((f, i) => (f === null ? null : ringOf(i)));
      return {
        points: pos.map((p) => (p ? [p[0], p[1], p[2]] as const : null)), edges: edges.map((e) => (e ? [e[0], e[1]] as const : null)),
        faces: faceCorners.map((r) => (r ? r.map((c) => cor[c]![0]) : null)), faceCorners,
        corners: cor.map((c) => (c ? [c[0], c[1]] as const : null)),
      };
    },
  };
}
