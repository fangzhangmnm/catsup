// src/freeform/kernel/edit-mesh-core.ts —— 中层：共用的规则和几何（第六十一刀甲；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第二、三、四节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// 只写一遍，两份底座（base.ts 的 MeshBase：写在表上的、内存里的）共用。上层只认 edit-mesh.ts 那一个接口；这个文件把底座包成那个接口。
// 规矩：
//   · 来历只在这里推：写操作的人只说「拷贝」「照着」「挨着」，边和角的来历由这里照设计第二节推；每一列的值照列属性继承规则（provenance.ts）算。
//   · 底座只给结构的读写和「反过来查」；老的问法（一对点上的边、一对点上的面、一个点上的面……）在这里从底座的问法拼出来，不另存。
//   · 值先算好、不许空着的列拿不到值先抛，再交给底座写：抛之前一格不写。
//   · 「谁是谁的拷贝」只在这一份里记（这一条命令开一份）。换过圈的老面原来那一圈角也只记在这里（照着它建面时，第 1、2 条要对着开始时的那一圈，先换圈后建面才和先建面后换圈一样）。
import type { BaseDomain, Cell, Cells, MeshBase, RingSlot } from "./base.ts";
import type { EditMesh, FaceHow, MeshComment } from "./edit-mesh.ts";
import { ruleOf } from "./provenance.ts";

/** 一个角，连同它那一刻指着的点。 */
interface Was { readonly c: number; readonly p: number }
const pk = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
const asc = (a: number[]): number[] => { a.sort((x, y) => x - y); let w = 0; for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[w++] = a[i]; a.length = w; return a; };

/** 包一份底座。comments = 这一条命令里算法记下的抱怨。 */
export function editMeshOver(b: MeshBase, prefix: string): { readonly mesh: EditMesh; readonly comments: readonly MeshComment[] } {
  const copyOf = new Map<number, number>();          // 新点 → 它接替的老点（这一条命令里）
  // 这一条命令里换过圈、翻过、删掉的老面：开始时那一圈——每个角连同它当时指着的点（角后来可能删了、改指了，所以点要当时记下，不回头问）
  const startRing = new Map<number, readonly Was[]>();
  const bornFaces = new Set<number>(), goneFaces = new Set<number>();
  const comments: MeshComment[] = [];
  const err = (what: string): never => { throw new Error(`${prefix}.${what}`); };
  const mustCorner = (c: number, who: string): void => { if (!b.cornerAlive(c)) err(`${who}: ${c} is not a live corner`); };

  // ---- 读：底座原样 + 从底座拼出来的
  const ringCorners = (f: number): number[] => {
    if (!b.faceAlive(f)) return [];
    const first = b.faceCorner(f), out = [first];
    for (let c = b.cornerNext(first); c !== first; c = b.cornerNext(c)) out.push(c);
    return out;
  };
  const ringPoints = (f: number): number[] => ringCorners(f).map((c) => b.cornerPoint(c));
  const ringWas = (f: number): Was[] => ringCorners(f).map((c) => ({ c, p: b.cornerPoint(c) }));
  /** 老面头一回换圈 / 翻 / 删之前记下开始时那一圈（这一条命令里新长的面不记：照着它就照着现在的样子）。 */
  const noteStart = (f: number, was: readonly Was[]): void => { if (!bornFaces.has(f) && !startRing.has(f)) startRing.set(f, was); };
  const edgeRowsOfPair = (x: number, y: number): number[] => b.edgesOfPoint(x).filter((e) => { const [p, q] = b.edgePoints(e); return (p === x && q === y) || (p === y && q === x); });
  /** 走这对点的角（这一对点是它起头的那条边）：在 x 起头去 y 的、在 y 起头去 x 的。 */
  const cornersOnPair = (x: number, y: number): number[] => {
    const out: number[] = [];
    for (const c of b.cornersOfPoint(x)) if (b.cornerPoint(b.cornerNext(c)) === y) out.push(c);
    for (const c of b.cornersOfPoint(y)) if (b.cornerPoint(b.cornerNext(c)) === x) out.push(c);
    return asc(out);
  };
  const facesOnPair = (x: number, y: number): number[] => asc(cornersOnPair(x, y).map((c) => b.cornerFace(c)));
  const facesOfPoint = (p: number): number[] => asc(b.cornersOfPoint(p).map((c) => b.cornerFace(c)));
  const pointUsed = (p: number): boolean => b.cornersOfPoint(p).length > 0 || b.edgesOfPoint(p).length > 0;
  const prevCorner = (c: number): number => { mustCorner(c, "prevCorner"); let x = c; for (let n = b.cornerNext(x); n !== c; n = b.cornerNext(x)) x = n; return x; };

  // ---- 值：照列属性继承规则算（底座不解释）
  /** 新行的别的列：每一新行一个「从哪一行抄」（−1 = 凭空）和「挨着谁」（−1 = 没有）。抄 = 每一列照抄；凭空 = 规则写了「跟旁边」的列抄旁边那一个，别的空着。
   *  不许空着的列拿不到值 = 抛（一格还没写）。 */
  const cellsFor = (d: BaseDomain, from: readonly number[], near: readonly number[]): Cells | undefined => {
    const cols = b.columnsOf(d);
    if (!cols.length || !from.length) return undefined;
    const out: Record<string, Cell[]> = {};
    for (const col of cols) {
      const rule = ruleOf(d, col.name), src = from.map((s, i) => (s >= 0 ? s : rule.grown === "neighbour" ? near[i] : -1));
      const want = [...new Set(src.filter((s) => s >= 0))], got = new Map<number, Cell>();
      if (want.length) b.readCells(d, col.name, want).forEach((v, i) => got.set(want[i], v));
      const cells = src.map((s) => (s >= 0 ? got.get(s) ?? null : null));
      if (!col.optional && cells.some((v) => v === null)) err(`${d}.${col.name} cannot be empty, so a new ${d} that is not a copy of anything has nothing to take`);
      if (cells.some((v) => v !== null)) out[col.name] = cells;
    }
    return out;
  };
  /** 边的来历（设计第二节第 4 条）：两头各换回「它是谁的拷贝」；换完不一样、那一对点上有边 = 照着那条边；否则凭空。 */
  const edgeSource = (x: number, y: number): number => {
    const x0 = copyOf.get(x) ?? x, y0 = copyOf.get(y) ?? y;
    if (x0 === x && y0 === y) return -1;
    if (x0 === y0) return -1;
    return edgeRowsOfPair(x0, y0)[0] ?? -1;
  };
  /** 补边（中层自己的）：want 里这对点还没有边的，照先后、照第 4 条的来历加行。 */
  const addMissingEdges = (want: readonly (readonly [number, number])[]): number[] => {
    if (!want.length) return [];
    const src = want.map(([x, y]) => edgeSource(x, y));
    return b.addEdges(want, cellsFor("edge", src, src.map(() => -1)));
  };
  const missingOnRings = (rings: readonly (readonly number[])[]): [number, number][] => {
    const want: [number, number][] = [], keys = new Set<string>();
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const x = ring[i], y = ring[(i + 1) % ring.length], k = pk(x, y);
      if (keys.has(k) || edgeRowsOfPair(x, y).length) continue;
      keys.add(k); want.push([x, y]);
    }
    return want;
  };
  /** 一圈新点上每个点的角从哪个老角抄（设计第二节第 3 条前两种）：先办第 1 条（点本来就在那一圈上），再办第 2 条（是圈上某个点的拷贝，那个点不在新圈里）。
   *  交回每个位置的老角（−1 = 都不是：第 3 条「按位置取值」——新的线现在没有连续的列，新角空着；等第一列来时照设计第七节第 3 条对标 Blender 的多边形内插再写）。
   *  moved[i] = 第 2 条里头一个接走老角的（换圈时那个角的行留着改指，照着建时也只是抄）。 */
  const cornerSources = (oldRing: readonly Was[], ring: readonly number[]): { readonly src: number[]; readonly first2: boolean[] } => {
    const at = new Map<number, number>();
    for (const w of oldRing) at.set(w.p, w.c);
    const inNew = new Set(ring), src = ring.map((p) => at.get(p) ?? -1), first2 = ring.map(() => false), taken = new Set<number>();
    ring.forEach((p, i) => {
      if (src[i] >= 0) return;
      const q = copyOf.get(p);
      if (q === undefined || !at.has(q)) return;
      src[i] = at.get(q)!;
      if (!inNew.has(q) && !taken.has(q)) { taken.add(q); first2[i] = true; }
    });
    return { src, first2 };
  };
  const checkRing = (who: string, ring: readonly number[]): void => {
    if (ring.length < 3) err(`${who}: a ring of ${ring.length} points is not a face`);
    if (new Set(ring).size !== ring.length) err(`${who}: a ring goes through one point twice`);
    for (const p of ring) if (!b.pointAlive(p)) err(`${who}: point ${p} is not alive`);
  };

  const mesh: EditMesh = {
    pointAlive: (p) => b.pointAlive(p), edgeAlive: (e) => b.edgeAlive(e), faceAlive: (f) => b.faceAlive(f), cornerAlive: (c) => b.cornerAlive(c),
    pointAt: (p) => b.pointAt(p), pointsAt: (rows, out) => b.pointsAt(rows, out),
    ringPoints, ringCorners,
    cornerPoint: (c) => b.cornerPoint(c), cornerFace: (c) => b.cornerFace(c),
    edgePoints: (e) => b.edgePoints(e), edgeRowsOfPair, facesOnPair,
    edgesOfPoint: (p) => b.edgesOfPoint(p), facesOfPoint, cornersOfPoint: (p) => b.cornersOfPoint(p), pointUsed,
    nextCorner: (c) => b.cornerNext(c), prevCorner,
    cornersAcross(c) {
      mustCorner(c, "cornersAcross");
      return cornersOnPair(b.cornerPoint(c), b.cornerPoint(b.cornerNext(c))).filter((x) => x !== c);
    },
    cornerEdge(c) { mustCorner(c, "cornerEdge"); return edgeRowsOfPair(b.cornerPoint(c), b.cornerPoint(b.cornerNext(c)))[0] ?? -1; },
    comment(c) {
      if (!c || typeof c !== "object" || typeof c.code !== "string" || !c.code) err("comment: a comment is { code: string, ...numbers or strings }");
      for (const [k, v] of Object.entries(c)) if (typeof v !== "string" && !(typeof v === "number" && Number.isFinite(v))) err(`comment: ${k} is ${String(v)}, not a string or a finite number`);
      comments.push(Object.freeze({ ...c }));
    },

    addPoints(meters) {
      const n = meters.length / 3;
      if (!Number.isInteger(n)) err(`addPoints: ${meters.length} numbers is not x y z groups`);
      return b.addPoints(meters, cellsFor("point", new Array<number>(n).fill(-1), []));
    },
    copyPoints(points) {
      const seen = new Set<number>();
      for (const p of points) { if (!b.pointAlive(p)) err(`copyPoints: point ${p} is not alive`); if (seen.has(p)) err(`copyPoints: point ${p} is given twice`); seen.add(p); }
      if (!points.length) return [];
      const at = new Float64Array(3 * points.length);
      b.pointsAt(points, at);
      const rows = b.addPoints(at, cellsFor("point", points, []));
      rows.forEach((r, i) => copyOf.set(r, points[i]));   // 拷贝的拷贝：只往回换一层（设计第七节那张表）——记的是直接拷的那一个
      return rows;
    },
    movePoints: (rows, meters) => b.movePoints(rows, meters),
    setRing(f, ring) {
      if (!b.faceAlive(f)) err(`setRing: face ${f} is not alive`);
      checkRing("setRing", ring);
      const was = ringWas(f), old = was.map((w) => w.c), { src, first2 } = cornerSources(was, ring), inOld = new Set(old);
      const slots: RingSlot[] = [], fresh: number[] = [];
      ring.forEach((p, i) => {
        const c = src[i];
        if (c >= 0 && inOld.has(c) && b.cornerPoint(c) === p) slots.push({ keep: c });
        else if (c >= 0 && first2[i]) slots.push({ move: c, to: p });
        else { slots.push({ add: p }); fresh.push(c); }
      });
      const cells = cellsFor("corner", fresh, fresh.map(() => -1));
      const want = missingOnRings([ring]);
      const edgeSrc = want.map(([x, y]) => edgeSource(x, y)), edgeCells = cellsFor("edge", edgeSrc, edgeSrc.map(() => -1));   // 值先算完再写
      noteStart(f, was);
      b.setRing(f, slots, cells);
      if (want.length) b.addEdges(want, edgeCells);
    },
    buildFaces(rings, how) {
      for (const ring of rings) checkRing("buildFaces", ring);
      if (how && how.length !== rings.length) err(`buildFaces: ${how.length} hows for ${rings.length} rings`);
      for (const h of how ?? []) {
        if (h === undefined) continue;
        const f = "from" in h ? h.from : (h as { near: number }).near;
        if (!b.faceAlive(f) && !goneFaces.has(f)) err(`buildFaces: face ${f} is not a live face (nor one deleted in this command)`);   // 设计第七节：挨着的那张面这一步里删了，格还读得到
      }
      if (!rings.length) return { faces: [], edges: [], corners: [] };
      const hw = (i: number): FaceHow | undefined => how?.[i];
      const fFrom = rings.map((_, i) => { const h = hw(i); return h && "from" in h ? h.from : -1; });
      const fNear = rings.map((_, i) => { const h = hw(i); return h && "near" in h ? h.near : -1; });
      const faceCells = cellsFor("face", fFrom, fNear);
      const cSrc: number[] = [];
      rings.forEach((ring, i) => {
        if (fFrom[i] < 0) { for (const _ of ring) cSrc.push(-1); return; }
        const f0 = fFrom[i], oldRing = startRing.get(f0) ?? ringWas(f0);
        cSrc.push(...cornerSources(oldRing, ring).src);
      });
      const cornerCells = cellsFor("corner", cSrc, cSrc.map(() => -1));
      const want = missingOnRings(rings);
      const edgeSrc = want.map(([x, y]) => edgeSource(x, y)), edgeCells = cellsFor("edge", edgeSrc, edgeSrc.map(() => -1));
      const built = b.addFaces(rings, faceCells, cornerCells);
      for (const f of built.faces) bornFaces.add(f);
      const edges = want.length ? b.addEdges(want, edgeCells) : [];
      return { faces: built.faces, edges, corners: built.corners };
    },
    addEdges(pairs) {
      for (const [x, y] of pairs) {
        if (x === y) err(`addEdges: point ${x} to itself is not an edge`);
        for (const p of [x, y]) if (!b.pointAlive(p)) err(`addEdges: point ${p} is not alive`);
      }
      const want: [number, number][] = [], wantKeys = new Map<string, number>(), at: (number | [number])[] = [];
      for (const [x, y] of pairs) {
        const k = pk(x, y), have = edgeRowsOfPair(x, y);
        if (have.length) { at.push(have[0]); continue; }
        let i = wantKeys.get(k);
        if (i === undefined) { i = want.length; wantKeys.set(k, i); want.push([x, y]); }
        at.push([i]);
      }
      const added = addMissingEdges(want);
      return { rows: at.map((x) => (typeof x === "number" ? x : added[x[0]])), added };
    },
    deleteFaces(rows) {
      const was = rows.map((f) => (b.faceAlive(f) ? ringWas(f) : []));
      b.deleteFaces(rows);
      rows.forEach((f, i) => { goneFaces.add(f); noteStart(f, was[i]); });
    },
    deleteEdges: (rows) => b.deleteEdges(rows),
    deletePoints: (rows) => b.deletePoints(rows),
    dropUnused(points, edges) {
      for (const e of edges) if (!b.edgeAlive(e)) err(`dropUnused: edge ${e} is not alive`);
      for (const p of points) if (!b.pointAlive(p)) err(`dropUnused: point ${p} is not alive`);
      const es = asc(edges.filter((e) => { const [x, y] = b.edgePoints(e); return !cornersOnPair(x, y).length; }));
      b.deleteEdges(es);
      const ps = asc(points.filter((p) => !pointUsed(p)));
      b.deletePoints(ps);
      return { points: ps, edges: es };
    },
    flipFaces(rows) {
      const seen = new Set<number>();
      for (const f of rows) { if (!b.faceAlive(f)) err(`flipFaces: face ${f} is not alive`); if (seen.has(f)) err(`flipFaces: face ${f} is given twice`); seen.add(f); }
      for (const f of rows) {   // 一圈倒过来（第一个角 = 原来的最后一个）；角的行不变，角上的东西跟着它的点走
        const now = ringCorners(f), rev = [...now].reverse();
        noteStart(f, ringWas(f));
        b.setRing(f, rev.map((c) => ({ keep: c })));
      }
    },
    splitEdge: notYet("splitEdge", prefix), splitFace: notYet("splitFace", prefix), joinFaces: notYet("joinFaces", prefix),
    joinEdges: notYet("joinEdges", prefix), weldPoints: notYet("weldPoints", prefix),
  };
  return { mesh, comments };
}

function notYet(name: string, prefix: string): () => never { return () => { throw new Error(`${prefix}: ${name} is not done yet (knife 61 乙)`); }; }
