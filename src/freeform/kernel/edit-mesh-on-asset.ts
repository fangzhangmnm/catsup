// src/freeform/kernel/edit-mesh-on-asset.ts —— 几何引擎接口（edit-mesh.ts）的实现一：写在 asset 的表上（只有它懂 asset）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀，原名 kernel/atoms.ts）；大刀第四十六刀「几何引擎收窄·上」改名、照接口收窄（edited 同日）：
//   接口上拿掉了「点名写某一列」（writeValues → 胶水的写列的口 glue.columns）、「搬进来」（那是懂 asset 的事，不归几何）；加了成批的 pointsAt、comment；
//   start 从「开的时候的邻接」换成接口的 MeshView（开的时候的样子，不跟着改）。行为（每个原子写什么、什么时候抛）一个字没改。
// 规矩（第四十刀的，照旧）：
//   · 算法只调接口，不直接写六列（点的位置、角的点 / 面 / 下一个、面的第一个角、边的两个点）。这里直接经工件的写的面（AssetWriter）写表。
//   · 只申报来历（provenance.ts）；六列之外的列填什么由 provenance.ts 算，这里不认识任何一列的名字。写值是例外，只给胶水：胶水点名写某一列，照写、不问为什么。
//   · 一条命令开一份（openEditMesh），命令结束就扔：开的时候读环、拷几列（adjacency.ts），别的邻接头一回有人要用时才从拷的那份建（统筹 11-26 审地基 B）；
//     这一条命令里做过的改动记在这一份自己的账上；不跨命令留任何东西。
//   · 每个原子做完，lib/mesh 认得出、行号列的规矩过：原子先查自己的前提（点活着、删边时没有面走它、删点时没有角和边指着它……），不满足就抛，
//     抛之前一格不写；命令里先抛的原子之前做过的写，跟着整条命令的这一步一起撤（document 的一步）。
//   · 长度：接口收米，表里存微米（× 1e6，和转接一样）。pointAt 交米（规矩在米上算，和老内核的容差一样）。
// 第 7.1 节的原子：加点、挪点、建面（给一圈点，缺的边补上）、删面、删边、删点、翻面这一刀做了；另有「补边」（7.1 的表里没有单独一行——报过统筹）。
//   分边、分面、并面、并边、焊点、拷贝点、设环留了名字，调了抛「还没做」。
import type { AssetReader, AssetWriter, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { ArrayTable, WritePass } from "../../../lib/undo/index.ts";
import { adjacencyOf, pairKey } from "./adjacency.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
import { newRowValues, NEW_GROWN, STRUCTURE, type Domain, type Provenance } from "./provenance.ts";

export const MICRO = 1e6;
const GEOMETRY = ["point", "corner", "face", "edge"] as const;

/** 第 7.1 节的原子 → 接口（edit-mesh.ts EditMesh）上的方法名；done = 做了没有。没做的那几个方法就从这张表生出来（调了抛「还没做」），做没做只记这一处。
 *  「写值」不在这里：它是胶水的口（glue.columns.write），不是几何的原子。「搬进来」（第四十刀留过名字）拿掉了：懂 asset 的事，不归几何引擎。 */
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
  { name: "拷贝点", method: "copyPoints", done: false },
  { name: "设环", method: "setRing", done: false },
  { name: "翻面", method: "flipFaces", done: true },
].map((a) => Object.freeze(a)));

type NotDone = "copyPoints" | "splitEdge" | "splitFace" | "joinFaces" | "joinEdges" | "weldPoints" | "setRing";
type Domain3 = "point" | "edge" | "face";

/** 胶水拿到的（算法拿不到）：写列的口、这条命令的账。 */
export interface MeshGlue {
  readonly columns: {
    /** 读值：这几行这一列现在的值；空着（列不在 / 「有没有」说没有）= null。不是活的行 = 抛。 */
    read(domain: Domain3, column: string, rows: readonly number[]): (number | null)[];
    /** 写值：点名写某一列（不走来历，照写）。六列不许走这里。null = 空着（「没有」；不可以空着的列 = 抛）。
     *  type = 这一列不在、又要写数时加的那种（可以空着）；列不在时写 null = 本来就空着，什么都不加。 */
    write(domain: Domain, column: string, type: "bool" | "i32" | "u8" | "f64", rows: readonly number[], values: readonly (number | null)[]): void;
  };
  /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。谁是谁的一份（拷贝点）这一刀还没有原子，没有这一栏。 */
  readonly book: { born(domain: Domain3): number[]; readonly comments: readonly MeshComment[] };
}

const notYet = (name: string) => (): never => { throw new Error(`editMesh: ${name} is not done yet (big knife 46)`); };
/** ATOMS 里 done = false 的那几个：调了抛。表和接口对不上（表里没做的不在接口的 never 里，或者反过来）= 开模块就抛。 */
const NOT_DONE: Pick<EditMesh, NotDone> = (() => {
  const out: Record<string, () => never> = {};
  for (const a of ATOMS) if (!a.done) out[a.method] = notYet(a.name);
  const want: readonly NotDone[] = ["copyPoints", "splitEdge", "splitFace", "joinFaces", "joinEdges", "weldPoints", "setRing"];
  if (Object.keys(out).sort().join() !== [...want].sort().join()) throw new Error(`editMesh: ATOMS says not done ${Object.keys(out).join()}, the interface says ${want.join()}`);
  return out as unknown as Pick<EditMesh, NotDone>;
})();


/** 只读的一份（工具读几何的口 ToolCtx.meshView；第四十六刀先开好、还没有工具接）：照读的这一刻算邻接、读位置；读不懂 = null。不跟着文档改：要新的再拿一份。 */
export function meshViewOf(r: AssetReader, g: Guid): MeshView | null {
  const a = adjacencyOf(r, g);
  if (a.kind !== "ok") return null;
  const adj = a.adj, P = r.table(g, "point"), E = r.table(g, "edge"), F = r.table(g, "face"), C = r.table(g, "corner");
  const live = (t: typeof P, x: number): boolean => !!t && Number.isInteger(x) && x >= 0 && x < t.end && t.alive(x);
  const pos = P?.column("position");
  const at = (p: number, who: string): readonly [number, number, number] => {
    if (!live(P, p)) throw new Error(`meshView.${who}: ${p} is not a live point`);
    return [pos![3 * p] / MICRO, pos![3 * p + 1] / MICRO, pos![3 * p + 2] / MICRO];
  };
  const cornerCol = (c: number, col: "point" | "face", who: string): number => { if (!live(C, c)) throw new Error(`meshView.${who}: ${c} is not a live corner`); return C!.column(col)[c]; };
  return {
    pointAlive: (p) => live(P, p), edgeAlive: (e) => live(E, e), faceAlive: (f) => live(F, f), cornerAlive: (c) => live(C, c),
    pointAt: (p) => at(p, "pointAt"),
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!live(P, rows[i])) throw new Error(`meshView.pointsAt: ${rows[i]} is not a live point`);
      for (let i = 0; i < rows.length; i++) { const q = at(rows[i], "pointsAt"); out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    },
    ringPoints: (f) => adj.ringPoints(f).slice(), edgePoints: (e) => adj.edgePoints(e),
    ringCorners: (f) => (live(F, f) ? adj.ring(f).slice() : []), cornerPoint: (c) => cornerCol(c, "point", "cornerPoint"), cornerFace: (c) => cornerCol(c, "face", "cornerFace"),
    edgeRowsOfPair: (x, y) => adj.edgeRows(x, y).slice(), facesOnPair: (x, y) => adj.facesOfPair(x, y).slice(),
    edgesOfPoint: (p) => adj.edgesOfPoint(p).slice(), facesOfPoint: (p) => adj.facesOfPoint(p).slice(), cornersOfPoint: (p) => adj.cornersOfPoint(p).slice(),
    pointUsed: (p) => adj.facesOfPoint(p).length > 0 || adj.edgesOfPoint(p).length > 0,
  };
}
/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
export function openEditMesh(w: AssetWriter, pass: WritePass, g: Guid): { readonly kind: "ok"; readonly mesh: EditMesh; readonly glue: MeshGlue } | { readonly kind: "unreadable"; readonly detail: string } {
  const r = adjacencyOf(w, g);
  if (r.kind === "unreadable") return r;
  const start = r.adj;
  // 表的柄：一条命令里拿一次留着（每问一个点都去工件那里按名字找 = 接口这一层写啰嗦了，第四十六刀量出来的）；建表之后重拿
  const tabs = new Map<Domain, ArrayTable | undefined>();
  const tab = (d: Domain): ArrayTable | undefined => { if (!tabs.has(d)) tabs.set(d, w.table(g, d)); return tabs.get(d); };
  const must = (d: Domain): ArrayTable => { const t = tab(d); if (!t) throw new Error(`atoms: ${g} has no ${d} table`); return t; };
  const ensureTables = (): void => {
    if (!GEOMETRY.every((d) => !tab(d))) return;   // 一张几何的表都没有 = 空网格：第一次加东西时建六列 + 单位注记（和转接一样）
    const ix = (name: string, of: string, width = 1) => ({ spec: { name, type: "index" as const, of, width, optional: true as const }, data: new Int32Array(0), has: new Uint8Array(0) });
    w.addTable(pass, g, "point", 0, [{ spec: { name: "position", type: "f64", width: 3 }, data: new Float64Array(0) }]);
    w.addTable(pass, g, "corner", 0, [ix("point", "point"), ix("face", "face"), ix("next", "corner")]);
    w.addTable(pass, g, "face", 0, [ix("corner", "corner")]);
    w.addTable(pass, g, "edge", 0, [ix("point", "point", 2)]);
    w.setTableNote(pass, g, "unit.point.position", "1e-6 m");
    tabs.clear();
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
  // 角的账（大刀第四十八刀）：和面、边、点一样记生死；开始时活着、这一条命令里删掉的角，删之前记下它的点和面（start 照它答）
  const bornC = new Set<number>(), deadC = new Set<number>(), killedAtStartC = new Map<number, readonly [number, number]>();
  const bornCornersByPoint = new Map<number, number[]>();
  const atLoadC = (c: number): boolean => { const t = tab("corner"); return !!t && c >= 0 && c < t.end && t.alive(c) && !bornC.has(c); };
  const cornerAlive = (c: number): boolean => Number.isInteger(c) && !deadC.has(c) && (bornC.has(c) || atLoadC(c));
  const cornerCol = (c: number, col: "point" | "face", who: string): number => { if (!cornerAlive(c)) throw new Error(`atoms.${who}: ${c} is not a live corner`); return must("corner").column(col)[c]; };
  const cornersOfPoint = (p: number): number[] => {
    const out = start.cornersOfPoint(p).filter((c) => !deadC.has(c) && !bornC.has(c));
    for (const c of bornCornersByPoint.get(p) ?? []) if (cornerAlive(c)) out.push(c);
    return out;
  };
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
  const posNow = (p: number): readonly [number, number, number] => {
    const pos = must("point").column("position");   // 现拿现用（有效期见上）
    return [pos[3 * p] / MICRO, pos[3 * p + 1] / MICRO, pos[3 * p + 2] / MICRO];
  };

  // ---- 开始时的样子（start）：开的时候就活着、这一条命令里删掉的行；挪之前的位置（头一回挪时记下）。不跟着改。
  const killedAtStart = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>() };
  const kill = (d: Domain3, rows: readonly number[]) => { for (const x of rows) { if (!born[d].has(x)) killedAtStart[d].add(x); dead[d].add(x); } };
  const startPos = new Map<number, readonly [number, number, number]>();
  const aliveAtStart = (d: Domain3, x: number): boolean => Number.isInteger(x) && (killedAtStart[d].has(x) || atLoad(d, x));
  const aliveAtStartC = (c: number): boolean => Number.isInteger(c) && (killedAtStartC.has(c) || atLoadC(c));
  const startCornerCol = (c: number, i: 0 | 1, who: string): number => {
    if (!aliveAtStartC(c)) throw new Error(`atoms.start.${who}: ${c} was not a live corner at the start`);
    return killedAtStartC.get(c)?.[i] ?? must("corner").column(i === 0 ? "point" : "face")[c];
  };
  const startView: MeshView = {
    pointAlive: (p) => aliveAtStart("point", p), edgeAlive: (e) => aliveAtStart("edge", e), faceAlive: (f) => aliveAtStart("face", f), cornerAlive: aliveAtStartC,
    pointAt(p) {
      if (!aliveAtStart("point", p)) throw new Error(`atoms.start.pointAt: ${p} was not a live point at the start`);
      return startPos.get(p) ?? posNow(p);
    },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!aliveAtStart("point", rows[i])) throw new Error(`atoms.start.pointsAt: ${rows[i]} was not a live point at the start`);
      for (let i = 0; i < rows.length; i++) { const q = startPos.get(rows[i]) ?? posNow(rows[i]); out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    },
    ringPoints: (f) => start.ringPoints(f).slice(), edgePoints: (e) => start.edgePoints(e),
    ringCorners: (f) => start.ring(f).slice(), cornerPoint: (c) => startCornerCol(c, 0, "cornerPoint"), cornerFace: (c) => startCornerCol(c, 1, "cornerFace"),
    edgeRowsOfPair: (a, b) => start.edgeRows(a, b).slice(), facesOnPair: (a, b) => start.facesOfPair(a, b).slice(),
    edgesOfPoint: (p) => start.edgesOfPoint(p).slice(), facesOfPoint: (p) => start.facesOfPoint(p).slice(), cornersOfPoint: (p) => start.cornersOfPoint(p).slice(),
    pointUsed: (p) => start.facesOfPoint(p).length > 0 || start.edgesOfPoint(p).length > 0,
  };
  const comments: MeshComment[] = [];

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

  const mesh: EditMesh = {
    start: startView, pointAlive: (p) => alive("point", p), edgeAlive: (e) => alive("edge", e), faceAlive: (f) => alive("face", f),
    facesOnPair, edgeRowsOfPair, edgesOfPoint, facesOfPoint, ringPoints, edgePoints, pointUsed,
    cornerAlive, cornersOfPoint, ringCorners: (f) => (alive("face", f) ? cornersOf(f).slice() : []),
    cornerPoint: (c) => cornerCol(c, "point", "cornerPoint"), cornerFace: (c) => cornerCol(c, "face", "cornerFace"),
    pointAt(p) {
      if (!alive("point", p)) throw new Error(`atoms.pointAt: ${p} is not a live point`);
      return posNow(p);
    },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!alive("point", rows[i])) throw new Error(`atoms.pointsAt: ${rows[i]} is not a live point`);
      if (out.length < 3 * rows.length) throw new Error(`atoms.pointsAt: out has ${out.length} numbers for ${rows.length} points`);
      if (!rows.length) return;
      const pos = must("point").column("position");   // 现拿现用：一次拿、整批读
      for (let i = 0; i < rows.length; i++) { const p = rows[i]; out[3 * i] = pos[3 * p] / MICRO; out[3 * i + 1] = pos[3 * p + 1] / MICRO; out[3 * i + 2] = pos[3 * p + 2] / MICRO; }
    },
    comment(c) {
      if (!c || typeof c !== "object" || typeof c.code !== "string" || !c.code) throw new Error("atoms.comment: a comment is { code: string, ...numbers or strings }");
      for (const [k, v] of Object.entries(c)) if (typeof v !== "string" && !(typeof v === "number" && Number.isFinite(v))) throw new Error(`atoms.comment: ${k} is ${String(v)}, not a string or a finite number`);
      comments.push(Object.freeze({ ...c }));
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
      for (const r of rows) if (!startPos.has(r) && !born.point.has(r)) startPos.set(r, posNow(r));   // 开始时的样子：头一回挪之前记下
      if (rows.length) must("point").set(pass, "position", rows, pos);
    },
    buildFaces(rings) {
      for (const ring of rings) {
        if (ring.length < 3) throw new Error(`atoms.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("atoms.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!alive("point", p)) throw new Error(`atoms.buildFaces: point ${p} is not alive`);
      }
      if (!rings.length) return { faces: [], edges: [], corners: [] };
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
      const next: number[] = [], first: number[] = [], perFace: number[][] = [];
      let at = 0;
      rings.forEach((ring, i) => {
        const cs = corners.slice(at, at + ring.length); at += ring.length;
        perFace.push(cs.slice());
        cs.forEach((c, j) => { bornC.add(c); deadC.delete(c); add(bornCornersByPoint, ring[j], c); });
        for (let j = 0; j < cs.length; j++) next.push(cs[(j + 1) % cs.length]);
        first.push(cs[0]);
        const f = faces[i];
        birth("face", [f]); cornersNow.set(f, cs);
        for (let j = 0; j < ring.length; j++) { add(bornFacesByPair, pairKey(ring[j], ring[(j + 1) % ring.length]), f); add(bornFacesByPoint, ring[j], f); }
      });
      must("corner").set(pass, "next", corners, next);
      must("face").set(pass, "corner", faces, first);
      const edges = addEdgeRows(want);
      return { faces, edges, corners: perFace };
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
      if (cs.length) {
        const cp = must("corner").column("point"), cf = must("corner").column("face");
        for (const c of cs) {
          if (bornC.has(c)) drop(bornCornersByPoint, cp[c], c);
          else killedAtStartC.set(c, [cp[c], cf[c]]);
          deadC.add(c);
        }
      }
      must("face").removeRows(pass, rows);
      if (cs.length) must("corner").removeRows(pass, cs);
      kill("face", rows); for (const f of rows) cornersNow.delete(f);
    },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows);
      for (const e of rows) { const [a, b] = edgePoints(e); if (facesOnPair(a, b).length) throw new Error(`atoms.deleteEdges: edge ${e} still has a face along it`); }
      if (!rows.length) return;
      for (const e of rows) if (born.edge.has(e)) { const [a, b] = edgePoints(e); drop(bornEdgesByPair, pairKey(a, b), e); drop(bornEdgesByPoint, a, e); drop(bornEdgesByPoint, b, e); bornEdgePts.delete(e); }
      must("edge").removeRows(pass, rows);
      kill("edge", rows);
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows);
      for (const p of rows) if (pointUsed(p)) throw new Error(`atoms.deletePoints: point ${p} is still used by a corner or an edge`);
      if (!rows.length) return;
      must("point").removeRows(pass, rows);
      kill("point", rows);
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
  const write: MeshGlue["columns"]["write"] = (domain, column, type, rows, values) => {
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
  };
  const read: MeshGlue["columns"]["read"] = (domain, column, rows) => {
    checkRows("readValues", domain, rows);
    const t = must(domain), spec = t.columns().find((c) => c.name === column);
    if (!spec) return rows.map(() => null);
    const col = t.column(column), h = t.has(column);
    return rows.map((r) => (h && h[r] === 0 ? null : col[r]));
  };
  const glue: MeshGlue = {
    columns: { read, write },
    book: { born: (d) => [...born[d]].filter((x) => !dead[d].has(x)), comments },
  };
  return { kind: "ok", mesh, glue };
}
