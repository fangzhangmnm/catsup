// src/freeform/kernel/atoms.ts —— 原子：操作改几何的唯一入口（大刀第四十刀；属性规程 ai-docs/20261112-attribute-protocol.md 第 7.1 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 规矩：
//   · 操作只调这里的原子，不直接写六列（点的位置、角的点 / 面 / 下一个、面的第一个角、边的两个点）。原子直接经工件的写的面（AssetWriter）写表。
//   · 原子只申报来历（provenance.ts）；六列之外的列填什么由 provenance.ts 算，这里不认识任何一列的名字。写值是例外：上层点名写某一列，原子照写、不问为什么。
//   · 一条命令开一份（openAtoms），命令结束就扔：开的时候读环、拷几列（adjacency.ts），别的邻接头一回有原子或查询要用时才从拷的那份建（统筹 11-26 审地基 B）；
//     这一条命令里做过的改动记在这一份自己的账上；不跨命令留任何东西。
//   · 每个原子做完，lib/mesh 认得出、行号列的规矩过：原子先查自己的前提（点活着、删边时没有面走它、删点时没有角和边指着它……），不满足就抛，
//     抛之前一格不写；命令里先抛的原子之前做过的写，跟着整条命令的这一步一起撤（document 的一步）。
//   · 长度：原子收米，表里存微米（× 1e6，和转接一样）。查询 pointAt 交米（规矩在米上算，和老内核的容差一样）。
// 第 7.1 节的原子这一刀做了：加点、挪点、建面（给一圈点，缺的边补上）、删面、删边、删点、翻面、写值；另有「补边」（7.1 现状那一句里的口、7.2 挤出边 / 点用的，
//   7.1 的表里没有单独一行——报统筹）。分边、分面、并面、并边、焊点、拷贝、搬进来留了名字，调了抛「还没做」。
import type { AssetWriter, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { ArrayTable, WritePass } from "../../../lib/undo/index.ts";
import { adjacencyOf, pairKey, type Adjacency } from "./adjacency.ts";
import { newRowValues, NEW_GROWN, STRUCTURE, type Domain, type Provenance } from "./provenance.ts";

export const MICRO = 1e6;
const GEOMETRY = ["point", "corner", "face", "edge"] as const;

/** 第 7.1 节的原子 → 这里的方法名；done = 这一刀做了没有。没做的那几个方法就从这张表生出来（调了抛「还没做」），做没做只记这一处。 */
export const ATOMS: readonly { readonly name: string; readonly method: string; readonly done: boolean }[] = Object.freeze([
  { name: "加点", method: "addPoints", done: true },
  { name: "挪点", method: "movePoints", done: true },
  { name: "分边", method: "splitEdge", done: false },
  { name: "分面", method: "splitFace", done: false },
  { name: "并面", method: "joinFaces", done: false },
  { name: "并边", method: "joinEdges", done: false },
  { name: "建面", method: "buildFaces", done: true },
  { name: "补边", method: "addEdges", done: true },
  { name: "删面", method: "deleteFaces", done: true },
  { name: "删边", method: "deleteEdges", done: true },
  { name: "删点", method: "deletePoints", done: true },
  { name: "焊点", method: "weldPoints", done: false },
  { name: "拷贝", method: "copy", done: false },
  { name: "翻面", method: "flipFaces", done: true },
  { name: "搬进来", method: "bringIn", done: false },
  { name: "写值", method: "writeValues", done: true },
].map((a) => Object.freeze(a)));

export interface Atoms {
  /** 命令开始时的邻接（懒：头一回问才建，答的永远是开的时候的样子）。原子做过的改动不在里面：问现在的样子用下面这几个。 */
  readonly start: Adjacency;
  pointAlive(p: number): boolean;
  edgeAlive(e: number): boolean;
  faceAlive(f: number): boolean;
  /** 现在走过这对点的面（活着的）。 */
  facesOnPair(a: number, b: number): number[];
  /** 现在这对点的边的行（活着的）。 */
  edgeRowsOfPair(a: number, b: number): number[];
  /** 现在连着这个点的边的行、用到这个点的面（活着的）。 */
  edgesOfPoint(p: number): number[];
  facesOfPoint(p: number): number[];
  /** 现在这张面的点（照环的先后）。 */
  ringPoints(f: number): number[];
  edgePoints(e: number): readonly [number, number];
  /** 还有活着的角或边指着这个点。 */
  pointUsed(p: number): boolean;
  /** 这个点现在在哪（米；表里存微米）。不是活的点 = 抛。 */
  pointAt(p: number): readonly [number, number, number];

  /** 加点（新长）。meters = x y z 一组一组。交回新行。 */
  addPoints(meters: ArrayLike<number>): number[];
  /** 挪点（全部原样）。meters 和 rows 一一对上，三个一组。 */
  movePoints(rows: readonly number[], meters: ArrayLike<number>): void;
  /** 建面：每一圈点一张面（新长），缺的边补上（新长）。交回新面、新补的边（照先后）。 */
  buildFaces(rings: readonly (readonly number[])[]): { readonly faces: number[]; readonly edges: number[] };
  /** 补边：这对点没有边的行就加一行（新长）；有了不加。交回每一对的那一行、和其中新加的。 */
  addEdges(pairs: readonly (readonly [number, number])[]): { readonly rows: number[]; readonly added: number[] };
  /** 删面：面和它的角（删除）。 */
  deleteFaces(rows: readonly number[]): void;
  /** 删边：边的行（删除）。还有面走这对点 = 抛。 */
  deleteEdges(rows: readonly number[]): void;
  /** 删点（删除）。还有角或边指着它 = 抛。 */
  deletePoints(rows: readonly number[]): void;
  /** 翻面：环倒过来（面 = 原样；角不换行，所以角上每一列按位置原样跟着）。第一个角 = 原来的最后一个（照老内核 [...环].reverse()）。 */
  flipFaces(rows: readonly number[]): void;
  /** 写值：上层点名写某一列（不走来历，照写）。六列不许走这里。null = 空着（「没有」；不可以空着的列 = 抛）。
   *  type = 这一列不在、又要写数时加的那种（可以空着）；列不在时写 null = 本来就空着，什么都不加。 */
  writeValues(domain: Domain, column: string, type: "bool" | "i32" | "u8" | "f64", rows: readonly number[], values: readonly (number | null)[]): void;

  splitEdge(): never; splitFace(): never; joinFaces(): never; joinEdges(): never; weldPoints(): never; copy(): never; bringIn(): never;
}
type NotDone = "splitEdge" | "splitFace" | "joinFaces" | "joinEdges" | "weldPoints" | "copy" | "bringIn";

const notYet = (name: string) => (): never => { throw new Error(`atoms: ${name} is not done yet (big knife 40)`); };
/** ATOMS 里 done = false 的那几个：调了抛。表和接口对不上（表里没做的不在接口的 never 里，或者反过来）= 开模块就抛。 */
const NOT_DONE: Pick<Atoms, NotDone> = (() => {
  const out: Record<string, () => never> = {};
  for (const a of ATOMS) if (!a.done) out[a.method] = notYet(a.name);
  const want: readonly NotDone[] = ["splitEdge", "splitFace", "joinFaces", "joinEdges", "weldPoints", "copy", "bringIn"];
  if (Object.keys(out).sort().join() !== [...want].sort().join()) throw new Error(`atoms: ATOMS says not done ${Object.keys(out).join()}, the interface says ${want.join()}`);
  return out as unknown as Pick<Atoms, NotDone>;
})();

/** 开一份原子（一条命令一份）。几何认不出 = unreadable。 */
export function openAtoms(w: AssetWriter, pass: WritePass, g: Guid): { readonly kind: "ok"; readonly atoms: Atoms } | { readonly kind: "unreadable"; readonly detail: string } {
  const r = adjacencyOf(w, g);
  if (r.kind === "unreadable") return r;
  const start = r.adj;
  const tab = (d: Domain): ArrayTable | undefined => w.table(g, d);
  const must = (d: Domain): ArrayTable => { const t = tab(d); if (!t) throw new Error(`atoms: ${g} has no ${d} table`); return t; };
  const ensureTables = (): void => {
    if (!GEOMETRY.every((d) => !tab(d))) return;   // 一张几何的表都没有 = 空网格：第一次加东西时建六列 + 单位注记（和转接一样）
    const ix = (name: string, of: string, width = 1) => ({ spec: { name, type: "index" as const, of, width, optional: true as const }, data: new Int32Array(0), has: new Uint8Array(0) });
    w.addTable(pass, g, "point", 0, [{ spec: { name: "position", type: "f64", width: 3 }, data: new Float64Array(0) }]);
    w.addTable(pass, g, "corner", 0, [ix("point", "point"), ix("face", "face"), ix("next", "corner")]);
    w.addTable(pass, g, "face", 0, [ix("corner", "corner")]);
    w.addTable(pass, g, "edge", 0, [ix("point", "point", 2)]);
    w.setTableNote(pass, g, "unit.point.position", "1e-6 m");
  };

  // ---- 这一条命令自己的账
  const dead = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>() };
  const born = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>() };
  const atLoad = (d: "point" | "edge" | "face", x: number): boolean => { const t = tab(d); return !!t && x >= 0 && x < t.end && t.alive(x) && !born[d].has(x); };
  const alive = (d: "point" | "edge" | "face", x: number): boolean => Number.isInteger(x) && !dead[d].has(x) && (born[d].has(x) || atLoad(d, x));
  const bornFacesByPair = new Map<number, number[]>(), bornEdgesByPair = new Map<number, number[]>();
  const bornEdgesByPoint = new Map<number, number[]>(), bornFacesByPoint = new Map<number, number[]>();
  const bornEdgePts = new Map<number, readonly [number, number]>();
  const cornersNow = new Map<number, number[]>();   // 这一条命令里建的、翻过的面：现在的角（照先后）
  const add = (m: Map<number, number[]>, k: number, v: number) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  const drop = (m: Map<number, number[]>, k: number, v: number) => { const a = m.get(k), i = a ? a.indexOf(v) : -1; if (i >= 0) a!.splice(i, 1); };
  /** 新生的行：表先填空出来的槽，同一条命令里刚删掉的行号会被重新用上——它现在是新的那一个。 */
  const birth = (d: "point" | "edge" | "face", rows: readonly number[]) => { for (const x of rows) { born[d].add(x); dead[d].delete(x); } };
  const live = (d: "edge" | "face", xs: readonly number[] | undefined, ys: readonly number[] | undefined): number[] => {
    const out: number[] = [];
    for (const x of xs ?? []) if (!dead[d].has(x) && !born[d].has(x)) out.push(x);
    for (const y of ys ?? []) if (!dead[d].has(y) && !out.includes(y)) out.push(y);
    return out;
  };
  const cornersOf = (f: number): number[] => cornersNow.get(f) ?? start.ring(f).slice();
  const ringPoints = (f: number): number[] => {
    const cs = cornersNow.get(f);
    if (!cs) return start.ringPoints(f).slice();
    const cp = must("corner").column("point");   // 有效期只到这张表下一次加行：现拿现用
    return cs.map((c) => cp[c]);
  };
  const edgePoints = (e: number): readonly [number, number] => bornEdgePts.get(e) ?? start.edgePoints(e);
  const facesOnPair = (a: number, b: number) => live("face", start.facesOfPair(a, b), bornFacesByPair.get(pairKey(a, b)));
  const edgeRowsOfPair = (a: number, b: number) => live("edge", start.edgeRows(a, b), bornEdgesByPair.get(pairKey(a, b)));
  const edgesOfPoint = (p: number) => live("edge", start.edgesOfPoint(p), bornEdgesByPoint.get(p));
  const facesOfPoint = (p: number) => live("face", start.facesOfPoint(p), bornFacesByPoint.get(p));
  const pointUsed = (p: number) => facesOfPoint(p).length > 0 || edgesOfPoint(p).length > 0;

  const checkRows = (atom: string, d: "point" | "edge" | "face", rows: readonly number[]): void => {
    const seen = new Set<number>();
    for (const x of rows) {
      if (!alive(d, x)) throw new Error(`atoms.${atom}: ${d} ${x} is not alive`);
      if (seen.has(x)) throw new Error(`atoms.${atom}: ${d} ${x} is given twice`);
      seen.add(x);
    }
  };
  const micro = (atom: string, meters: ArrayLike<number>, n: number): number[] => {
    if (meters.length !== 3 * n) throw new Error(`atoms.${atom}: ${meters.length} numbers for ${n} points`);
    const out = new Array<number>(3 * n);
    for (let i = 0; i < 3 * n; i++) { const v = meters[i] * MICRO; if (!Number.isFinite(v)) throw new Error(`atoms.${atom}: ${meters[i]} is not a finite length`); out[i] = v; }
    return out;
  };
  /** 新行：六列之外的列由来历算（provenance.ts），六列由原子给。 */
  const addRows = (d: Domain, count: number, structural: Record<string, number[]>): number[] => {
    if (!count) return [];
    const t = must(d), provs: Provenance[] = new Array<Provenance>(count).fill(NEW_GROWN);
    const values: Record<string, number[]> = { ...newRowValues(t, d, provs) };
    for (const c of t.columns()) {
      if (!STRUCTURE[d].includes(c.name)) continue;
      const v = structural[c.name];
      if (v) values[c.name] = v;
      else if (!c.optional) values[c.name] = new Array<number>(count * (c.width ?? 1)).fill(0);   // 不可以空着的行号列先占 0，下面同一个原子里马上写真的
    }
    return t.addRows(pass, count, values);
  };

  const atoms: Atoms = {
    start, pointAlive: (p) => alive("point", p), edgeAlive: (e) => alive("edge", e), faceAlive: (f) => alive("face", f),
    facesOnPair, edgeRowsOfPair, edgesOfPoint, facesOfPoint, ringPoints, edgePoints, pointUsed,
    pointAt(p) {
      if (!alive("point", p)) throw new Error(`atoms.pointAt: ${p} is not a live point`);
      const pos = must("point").column("position");   // 现拿现用（有效期见上）
      return [pos[3 * p] / MICRO, pos[3 * p + 1] / MICRO, pos[3 * p + 2] / MICRO];
    },

    addPoints(meters) {
      const n = meters.length / 3;
      if (!Number.isInteger(n)) throw new Error(`atoms.addPoints: ${meters.length} numbers is not x y z groups`);
      const pos = micro("addPoints", meters, n);
      if (!n) return [];
      ensureTables();
      const rows = addRows("point", n, { position: pos });
      birth("point", rows);
      return rows;
    },
    movePoints(rows, meters) {
      checkRows("movePoints", "point", rows);
      const pos = micro("movePoints", meters, rows.length);
      if (rows.length) must("point").set(pass, "position", rows, pos);
    },
    buildFaces(rings) {
      for (const ring of rings) {
        if (ring.length < 3) throw new Error(`atoms.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("atoms.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!alive("point", p)) throw new Error(`atoms.buildFaces: point ${p} is not alive`);
      }
      if (!rings.length) return { faces: [], edges: [] };
      must("face"); must("corner"); must("edge");   // 一格写之前先看三张表都在
      // 缺的边：照环的先后，第一次见到的那一圈的方向
      const want: [number, number][] = [], wantKeys = new Set<number>();
      for (const ring of rings) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], k = pairKey(a, b);
        if (wantKeys.has(k) || edgeRowsOfPair(a, b).length) continue;
        wantKeys.add(k); want.push([a, b]);
      }
      const faces = addRows("face", rings.length, {});
      let m = 0; for (const ring of rings) m += ring.length;
      const cp: number[] = [], cf: number[] = [];
      rings.forEach((ring, i) => { for (const p of ring) { cp.push(p); cf.push(faces[i]); } });
      const corners = addRows("corner", m, { point: cp, face: cf });
      const next: number[] = [], first: number[] = [];
      let at = 0;
      rings.forEach((ring, i) => {
        const cs = corners.slice(at, at + ring.length); at += ring.length;
        for (let j = 0; j < cs.length; j++) next.push(cs[(j + 1) % cs.length]);
        first.push(cs[0]);
        const f = faces[i];
        birth("face", [f]); cornersNow.set(f, cs);
        for (let j = 0; j < ring.length; j++) { add(bornFacesByPair, pairKey(ring[j], ring[(j + 1) % ring.length]), f); add(bornFacesByPoint, ring[j], f); }
      });
      must("corner").set(pass, "next", corners, next);
      must("face").set(pass, "corner", faces, first);
      const edges = addEdgeRows(want);
      return { faces, edges };
    },
    addEdges(pairs) {
      for (const [a, b] of pairs) {
        if (a === b) throw new Error(`atoms.addEdges: point ${a} to itself is not an edge`);
        for (const p of [a, b]) if (!alive("point", p)) throw new Error(`atoms.addEdges: point ${p} is not alive`);
      }
      const want: [number, number][] = [], wantKeys = new Map<number, number>();
      const at: (number | [number])[] = [];
      for (const [a, b] of pairs) {
        const k = pairKey(a, b), have = edgeRowsOfPair(a, b);
        if (have.length) { at.push(have[0]); continue; }
        let i = wantKeys.get(k);
        if (i === undefined) { i = want.length; wantKeys.set(k, i); want.push([a, b]); }
        at.push([i]);
      }
      if (want.length) must("edge");
      const added = addEdgeRows(want);
      return { rows: at.map((x) => (typeof x === "number" ? x : added[x[0]])), added };
    },
    deleteFaces(rows) {
      checkRows("deleteFaces", "face", rows);
      if (!rows.length) return;
      const cs: number[] = [];
      for (const f of rows) {
        cs.push(...cornersOf(f));
        if (born.face.has(f)) { const r = ringPoints(f); r.forEach((p, j) => { drop(bornFacesByPair, pairKey(p, r[(j + 1) % r.length]), f); drop(bornFacesByPoint, p, f); }); }
      }
      must("face").removeRows(pass, rows);
      if (cs.length) must("corner").removeRows(pass, cs);
      for (const f of rows) { dead.face.add(f); cornersNow.delete(f); }
    },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows);
      for (const e of rows) { const [a, b] = edgePoints(e); if (facesOnPair(a, b).length) throw new Error(`atoms.deleteEdges: edge ${e} still has a face along it`); }
      if (!rows.length) return;
      for (const e of rows) if (born.edge.has(e)) { const [a, b] = edgePoints(e); drop(bornEdgesByPair, pairKey(a, b), e); drop(bornEdgesByPoint, a, e); drop(bornEdgesByPoint, b, e); bornEdgePts.delete(e); }
      must("edge").removeRows(pass, rows);
      for (const e of rows) dead.edge.add(e);
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows);
      for (const p of rows) if (pointUsed(p)) throw new Error(`atoms.deletePoints: point ${p} is still used by a corner or an edge`);
      if (!rows.length) return;
      must("point").removeRows(pass, rows);
      for (const p of rows) dead.point.add(p);
    },
    flipFaces(rows) {
      checkRows("flipFaces", "face", rows);
      if (!rows.length) return;
      const cRows: number[] = [], cNext: number[] = [], fFirst: number[] = [];
      for (const f of rows) {
        const rev = cornersOf(f).reverse();
        for (let j = 0; j < rev.length; j++) { cRows.push(rev[j]); cNext.push(rev[(j + 1) % rev.length]); }
        fFirst.push(rev[0]);
        cornersNow.set(f, rev);
      }
      must("corner").set(pass, "next", cRows, cNext);
      must("face").set(pass, "corner", rows, fFirst);
    },
    writeValues(domain, column, type, rows, values) {
      if (STRUCTURE[domain].includes(column)) throw new Error(`atoms.writeValues: ${domain}.${column} is one of the six columns; only the atoms write it`);
      if (domain === "corner") throw new Error("atoms.writeValues: corners are not done yet");
      checkRows("writeValues", domain, rows);
      if (values.length !== rows.length) throw new Error(`atoms.writeValues: ${values.length} values for ${rows.length} rows`);
      for (const v of values) if (v !== null && !Number.isFinite(v)) throw new Error(`atoms.writeValues: ${String(v)} is not a number or null`);
      const t = must(domain), spec = t.columns().find((c) => c.name === column);
      if (spec && !spec.optional && values.includes(null)) throw new Error(`atoms.writeValues: ${domain}.${column} cannot be empty`);
      const col = spec ? t.column(column) : null, has = spec ? t.has(column) : null;
      const setR: number[] = [], setV: number[] = [], clear: number[] = [];
      rows.forEach((r, i) => {
        const v = values[i], now = !spec || (has && has[r] === 0) ? null : col![r];   // null = 空着（列不在 = 都空着）
        if (now === v) return;
        if (v === null) clear.push(r); else { setR.push(r); setV.push(v); }
      });
      if (setR.length && !spec) t.addColumn(pass, { name: column, type, optional: true });
      if (setR.length) t.set(pass, column, setR, setV);
      if (clear.length) t.setHas(pass, column, clear, false);
    },
    ...NOT_DONE,
  };
  function addEdgeRows(want: readonly (readonly [number, number])[]): number[] {
    if (!want.length) return [];
    const pts: number[] = [];
    for (const [a, b] of want) pts.push(a, b);
    const rows = addRows("edge", want.length, { point: pts });
    rows.forEach((e, i) => {
      const [a, b] = want[i];
      birth("edge", [e]); bornEdgePts.set(e, [a, b]);
      add(bornEdgesByPair, pairKey(a, b), e); add(bornEdgesByPoint, a, e); add(bornEdgesByPoint, b, e);
    });
    return rows;
  }
  return { kind: "ok", atoms };
}
