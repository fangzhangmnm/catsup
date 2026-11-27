// src/freeform/kernel/edit-mesh-in-memory.ts —— 几何引擎接口的第二个实现：内存里几条数组（大刀第四十六刀「几何引擎收窄·上」，施工单 ai-docs/20261121-big-knife-workorder.md 那一节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 不靠 asset、不靠文档：点的位置（米）、每张面的一圈点和一圈角、每个角的点和面、每条边的两个点；死的行 = null。只记来历的账（新长了哪些、抱怨）。
// 角（大刀第四十八刀）：行号的分法和写在表上的那个一样（建面时先分面、再分这几张面的角、再分缺的边；删面连它的角一起删；翻面角的行不变、先后倒过来）。
// 和写在表上的那一个（edit-mesh-on-asset.ts）讲同一套话：
//   · 问法的先后：开始时就活着的照行号升序，后面跟这一条命令里新长的、照长出来的先后；死的不交。
//   · 新行：先填空出来的槽（行号小的先），这一条命令里刚删掉的行号不重新用；不够再往后长。
//   · 建面缺的边：照环的先后补，方向 = 第一次见到它的那一圈；翻面 = 一圈倒过来。
// 用处：公共乱走里同一个算法文件在它上面再跑一遍，几何逐个和文档上的比（test/freeform-walk.test.ts）。算法不在这里抄第二份。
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

/** 照一份只读的网格抄一份样子（每一种图元前 ends 行）。 */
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

const pairKey = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
const push = <K>(m: Map<K, number[]>, k: K, v: number): void => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };

/** 开一份内存版：mesh 交给算法；book = 这一条命令的账；now() = 现在的样子（拿去比）。 */
export function openInMemory(s: MeshSnapshot): { readonly mesh: EditMesh; readonly book: { born(d: D): number[]; readonly comments: readonly MeshComment[] }; now(): MeshSnapshot } {
  const pos: ([number, number, number] | null)[] = s.points.map((p) => (p ? [p[0], p[1], p[2]] : null));
  const edges: ([number, number] | null)[] = s.edges.map((e) => (e ? [e[0], e[1]] : null));
  const rings: (number[] | null)[] = s.faces.map((f) => (f ? [...f] : null));
  const fc: (number[] | null)[] = s.faceCorners.map((f) => (f ? [...f] : null));
  const cor: ([number, number] | null)[] = s.corners.map((c) => (c ? [c[0], c[1]] : null));
  const arr = { point: pos, edge: edges, face: rings, corner: cor } as const;

  // 开始时的样子的索引（照行号升序）
  const sFacesByPair = new Map<string, number[]>(), sFacesByPoint = new Map<number, number[]>();
  const sEdgesByPair = new Map<string, number[]>(), sEdgesByPoint = new Map<number, number[]>();
  s.faces.forEach((r, f) => { if (!r) return; const seen = new Set<number>(); r.forEach((p, j) => { push(sFacesByPair, pairKey(p, r[(j + 1) % r.length]), f); if (!seen.has(p)) { seen.add(p); push(sFacesByPoint, p, f); } }); });
  for (const m of [sFacesByPair]) for (const [k, v] of m) m.set(k, [...new Set(v)]);
  const sCornersByPoint = new Map<number, number[]>();
  s.corners.forEach((c, x) => { if (c) push(sCornersByPoint, c[0], x); });
  s.edges.forEach((e, x) => { if (!e) return; push(sEdgesByPair, pairKey(e[0], e[1]), x); push(sEdgesByPoint, e[0], x); if (e[1] !== e[0]) push(sEdgesByPoint, e[1], x); });
  const startView: MeshView = {
    pointAlive: (p) => Number.isInteger(p) && !!s.points[p], edgeAlive: (e) => Number.isInteger(e) && !!s.edges[e], faceAlive: (f) => Number.isInteger(f) && !!s.faces[f],
    cornerAlive: (c) => Number.isInteger(c) && !!s.corners[c],
    ringCorners: (f) => [...(s.faceCorners[f] ?? [])],
    cornerPoint(c) { const q = Number.isInteger(c) ? s.corners[c] : null; if (!q) throw new Error(`inMemory.start.cornerPoint: ${c} was not a live corner at the start`); return q[0]; },
    cornerFace(c) { const q = Number.isInteger(c) ? s.corners[c] : null; if (!q) throw new Error(`inMemory.start.cornerFace: ${c} was not a live corner at the start`); return q[1]; },
    cornersOfPoint: (p) => [...(sCornersByPoint.get(p) ?? [])],
    pointAt(p) { const q = Number.isInteger(p) ? s.points[p] : null; if (!q) throw new Error(`inMemory.start.pointAt: ${p} was not a live point at the start`); return q; },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!s.points[rows[i]]) throw new Error(`inMemory.start.pointsAt: ${rows[i]} was not a live point at the start`);
      for (let i = 0; i < rows.length; i++) { const q = s.points[rows[i]]!; out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    },
    ringPoints: (f) => [...(s.faces[f] ?? [])], edgePoints: (e) => { const q = s.edges[e]; if (!q) throw new Error(`inMemory.start.edgePoints: ${e} was not a live edge at the start`); return q; },
    edgeRowsOfPair: (a, b) => [...(sEdgesByPair.get(pairKey(a, b)) ?? [])], facesOnPair: (a, b) => [...(sFacesByPair.get(pairKey(a, b)) ?? [])],
    edgesOfPoint: (p) => [...(sEdgesByPoint.get(p) ?? [])], facesOfPoint: (p) => [...(sFacesByPoint.get(p) ?? [])],
    pointUsed: (p) => (sFacesByPoint.get(p)?.length ?? 0) > 0 || (sEdgesByPoint.get(p)?.length ?? 0) > 0,
  };

  // 这一条命令自己的账
  const born = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>(), corner: new Set<number>() };
  const killed = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>(), corner: new Set<number>() };
  const bCornersByPoint = new Map<number, number[]>();
  const bFacesByPair = new Map<string, number[]>(), bFacesByPoint = new Map<number, number[]>();
  const bEdgesByPair = new Map<string, number[]>(), bEdgesByPoint = new Map<number, number[]>();
  const comments: MeshComment[] = [];
  const alive = (d: D, x: number): boolean => Number.isInteger(x) && x >= 0 && x < arr[d].length && arr[d][x] !== null;
  const live = (d: D, xs: readonly number[] | undefined, ys: readonly number[] | undefined): number[] => {
    const out: number[] = [];
    for (const x of xs ?? []) if (alive(d, x) && !born[d].has(x)) out.push(x);
    for (const y of ys ?? []) if (alive(d, y) && born[d].has(y) && !out.includes(y)) out.push(y);
    return out;
  };
  /** 新行：先填空槽（行号小的先，这一条命令里删掉的不用），不够往后长。 */
  const alloc = (d: D, n: number): number[] => {
    const a = arr[d] as unknown[], out: number[] = [];
    for (let r = 0; r < a.length && out.length < n; r++) if (a[r] === null && !killed[d].has(r)) out.push(r);
    while (out.length < n) { out.push(a.length); a.push(null); }
    for (const r of out) born[d].add(r);
    return out;
  };
  const kill = (d: D, rows: readonly number[]): void => { for (const x of rows) { arr[d][x] = null; killed[d].add(x); born[d].delete(x); } };
  const checkRows = (atom: string, d: D, rows: readonly number[]): void => {
    const seen = new Set<number>();
    for (const x of rows) { if (!alive(d, x)) throw new Error(`inMemory.${atom}: ${d} ${x} is not alive`); if (seen.has(x)) throw new Error(`inMemory.${atom}: ${d} ${x} is given twice`); seen.add(x); }
  };
  const meters = (atom: string, m: ArrayLike<number>, n: number): number[] => {
    if (m.length !== 3 * n) throw new Error(`inMemory.${atom}: ${m.length} numbers for ${n} points`);
    const out = Array.from(m);
    for (const v of out) if (!Number.isFinite(v)) throw new Error(`inMemory.${atom}: ${v} is not a finite length`);
    return out;
  };

  const facesOnPair = (a: number, b: number) => live("face", sFacesByPair.get(pairKey(a, b)), bFacesByPair.get(pairKey(a, b)));
  const edgeRowsOfPair = (a: number, b: number) => live("edge", sEdgesByPair.get(pairKey(a, b)), bEdgesByPair.get(pairKey(a, b)));
  const edgesOfPoint = (p: number) => live("edge", sEdgesByPoint.get(p), bEdgesByPoint.get(p));
  const facesOfPoint = (p: number) => live("face", sFacesByPoint.get(p), bFacesByPoint.get(p));
  const pointUsed = (p: number) => facesOfPoint(p).length > 0 || edgesOfPoint(p).length > 0;
  const edgePoints = (e: number): readonly [number, number] => { const q = edges[e]; if (!q) throw new Error(`inMemory.edgePoints: ${e} is not a live edge`); return [q[0], q[1]]; };
  const addEdgeRows = (want: readonly (readonly [number, number])[]): number[] => {
    const rows = alloc("edge", want.length);
    rows.forEach((e, i) => { const [a, b] = want[i]; edges[e] = [a, b]; push(bEdgesByPair, pairKey(a, b), e); push(bEdgesByPoint, a, e); if (b !== a) push(bEdgesByPoint, b, e); });
    return rows;
  };
  const notYet = (name: string) => (): never => { throw new Error(`inMemory: ${name} is not done yet (big knife 46)`); };

  const mesh: EditMesh = {
    start: startView,
    pointAlive: (p) => alive("point", p), edgeAlive: (e) => alive("edge", e), faceAlive: (f) => alive("face", f),
    pointAt(p) { if (!alive("point", p)) throw new Error(`inMemory.pointAt: ${p} is not a live point`); const q = pos[p]!; return [q[0], q[1], q[2]]; },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!alive("point", rows[i])) throw new Error(`inMemory.pointsAt: ${rows[i]} is not a live point`);
      if (out.length < 3 * rows.length) throw new Error(`inMemory.pointsAt: out has ${out.length} numbers for ${rows.length} points`);
      for (let i = 0; i < rows.length; i++) { const q = pos[rows[i]]!; out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    },
    ringPoints: (f) => [...(rings[f] ?? [])], edgePoints, edgeRowsOfPair, facesOnPair, edgesOfPoint, facesOfPoint, pointUsed,
    cornerAlive: (c) => alive("corner", c), ringCorners: (f) => [...(fc[f] ?? [])],
    cornerPoint(c) { if (!alive("corner", c)) throw new Error(`inMemory.cornerPoint: ${c} is not a live corner`); return cor[c]![0]; },
    cornerFace(c) { if (!alive("corner", c)) throw new Error(`inMemory.cornerFace: ${c} is not a live corner`); return cor[c]![1]; },
    cornersOfPoint: (p) => live("corner", sCornersByPoint.get(p), bCornersByPoint.get(p)),
    comment(c) {
      if (!c || typeof c !== "object" || typeof c.code !== "string" || !c.code) throw new Error("inMemory.comment: a comment is { code: string, ...numbers or strings }");
      for (const [k, v] of Object.entries(c)) if (typeof v !== "string" && !(typeof v === "number" && Number.isFinite(v))) throw new Error(`inMemory.comment: ${k} is ${String(v)}, not a string or a finite number`);
      comments.push(Object.freeze({ ...c }));
    },
    addPoints(m) {
      const n = m.length / 3;
      if (!Number.isInteger(n)) throw new Error(`inMemory.addPoints: ${m.length} numbers is not x y z groups`);
      const v = meters("addPoints", m, n), rows = alloc("point", n);
      rows.forEach((p, i) => { pos[p] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]]; });
      return rows;
    },
    movePoints(rows, m) {
      checkRows("movePoints", "point", rows);
      const v = meters("movePoints", m, rows.length);
      rows.forEach((p, i) => { pos[p] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]]; });
    },
    buildFaces(rs) {
      for (const ring of rs) {
        if (ring.length < 3) throw new Error(`inMemory.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("inMemory.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!alive("point", p)) throw new Error(`inMemory.buildFaces: point ${p} is not alive`);
      }
      if (!rs.length) return { faces: [], edges: [], corners: [] };
      const want: [number, number][] = [], wantKeys = new Set<string>();
      for (const ring of rs) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], k = pairKey(a, b);
        if (wantKeys.has(k) || edgeRowsOfPair(a, b).length) continue;
        wantKeys.add(k); want.push([a, b]);
      }
      const faces = alloc("face", rs.length);
      const cs = alloc("corner", rs.reduce((n, r) => n + r.length, 0)), perFace: number[][] = [];
      let at = 0;
      rs.forEach((ring, i) => {
        const f = faces[i]; rings[f] = [...ring];
        const mine = cs.slice(at, at + ring.length); at += ring.length;
        mine.forEach((c, j) => { cor[c] = [ring[j], f]; push(bCornersByPoint, ring[j], c); });
        fc[f] = mine; perFace.push(mine.slice());
        const seen = new Set<number>();
        ring.forEach((p, j) => { push(bFacesByPair, pairKey(p, ring[(j + 1) % ring.length]), f); if (!seen.has(p)) { seen.add(p); push(bFacesByPoint, p, f); } });
      });
      return { faces, edges: addEdgeRows(want), corners: perFace };
    },
    addEdges(pairs) {
      for (const [a, b] of pairs) {
        if (a === b) throw new Error(`inMemory.addEdges: point ${a} to itself is not an edge`);
        for (const p of [a, b]) if (!alive("point", p)) throw new Error(`inMemory.addEdges: point ${p} is not alive`);
      }
      const want: [number, number][] = [], wantKeys = new Map<string, number>(), at: (number | [number])[] = [];
      for (const [a, b] of pairs) {
        const k = pairKey(a, b), have = edgeRowsOfPair(a, b);
        if (have.length) { at.push(have[0]); continue; }
        let i = wantKeys.get(k);
        if (i === undefined) { i = want.length; wantKeys.set(k, i); want.push([a, b]); }
        at.push([i]);
      }
      const added = addEdgeRows(want);
      return { rows: at.map((x) => (typeof x === "number" ? x : added[x[0]])), added };
    },
    deleteFaces(rows) { checkRows("deleteFaces", "face", rows); const cs = rows.flatMap((f) => fc[f] ?? []); kill("face", rows); kill("corner", cs); for (const f of rows) fc[f] = null; },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows);
      for (const e of rows) { const [a, b] = edgePoints(e); if (facesOnPair(a, b).length) throw new Error(`inMemory.deleteEdges: edge ${e} still has a face along it`); }
      kill("edge", rows);
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows);
      for (const p of rows) if (pointUsed(p)) throw new Error(`inMemory.deletePoints: point ${p} is still used by a corner or an edge`);
      kill("point", rows);
    },
    flipFaces(rows) { checkRows("flipFaces", "face", rows); for (const f of rows) { rings[f] = [...rings[f]!].reverse(); fc[f] = [...fc[f]!].reverse(); } },
    copyPoints: notYet("copyPoints"), splitEdge: notYet("splitEdge"), splitFace: notYet("splitFace"), joinFaces: notYet("joinFaces"),
    joinEdges: notYet("joinEdges"), weldPoints: notYet("weldPoints"), setRing: notYet("setRing"),
  };
  return {
    mesh,
    book: { born: (d) => [...born[d]].filter((x) => alive(d, x)), comments },
    now: () => ({ points: pos.map((p) => (p ? [p[0], p[1], p[2]] as const : null)), edges: edges.map((e) => (e ? [e[0], e[1]] as const : null)), faces: rings.map((r) => (r ? [...r] : null)),
      faceCorners: fc.map((r) => (r ? [...r] : null)), corners: cor.map((c) => (c ? [c[0], c[1]] as const : null)) }),
  };
}
