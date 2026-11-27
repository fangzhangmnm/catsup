// src/freeform/kernel/edit-mesh-on-asset.ts —— 底座的实现一：写在 asset 的表上（只有它懂 asset）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀，原名 kernel/atoms.ts）；大刀第四十六刀改名、照接口收窄。
// 第六十一刀甲（edited 2026-11-27 by Claude Opus 5.5；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第四、六节）：
//   拆成三层——这里只剩底座（base.ts 的 MeshBase）：直接读写表，不拍快照（原来开的时候把环平铺一份、四列各拷一份、最多五张对照表，
//   这一条命令里新长的另记一份，「开始时的样子」也另记一份）。规则和来历归中层（edit-mesh-core.ts），算法照旧只对着 edit-mesh.ts。
// 规矩：
//   · 直接经工件的写的面（AssetWriter）读写表；列的柄现拿现用（表的 column() / has() 只保到这张表下一次加行）。
//   · 表答不了的只有反过来查：开的时候数两趟建一份（reverse-lookup.ts），一条命令里结构改了照那里的办法保持对。认不认得出还是只问 lib/mesh。
//   · 每一下先查前提，不满足就抛，抛之前一格不写；命令里先抛的之前做过的写，跟着整条命令的这一步一起撤（document 的一步）。
//   · 长度：接口收米，表里存微米（× 1e6，和转接一样）。
//   · 六列之外的列只在加行时照中层算好的值原样写（底座不解释）；胶水另有点名写列的口（glue.columns），算法拿不到。
import type { AssetReader, AssetWriter, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { ArrayTable, WritePass } from "../../../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../../../lib/mesh/index.ts";
import type { BaseDomain, Cell, Cells, MeshBase, OtherColumn, RingSlot } from "./base.ts";
import { editMeshOver } from "./edit-mesh-core.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
import { buildReverseLookup, lookupOver, type ReverseIndex, type ReverseLookup } from "./reverse-lookup.ts";

export const MICRO = 1e6;
const GEOMETRY = ["point", "corner", "face", "edge"] as const;
/** 六列：底座自己写，中层的规则不管。 */
export const STRUCTURE: Readonly<Record<BaseDomain, readonly string[]>> = Object.freeze({
  point: Object.freeze(["position"]), corner: Object.freeze(["point", "face", "next"]), face: Object.freeze(["corner"]), edge: Object.freeze(["point"]),
});

/** 第 7.1 节的原子 → 接口（edit-mesh.ts EditMesh）上的方法名；done = 做了没有。没做的五个是现成动作（第六十一刀乙）。 */
export const ATOMS: readonly { readonly name: string; readonly method: string; readonly done: boolean }[] = Object.freeze([
  { name: "加点", method: "addPoints", done: true },
  { name: "挪点", method: "movePoints", done: true },
  { name: "分边", method: "splitEdges", done: true },
  { name: "分面", method: "splitFaces", done: true },
  { name: "并面", method: "joinFaces", done: true },
  { name: "并边", method: "joinEdges", done: true },
  { name: "建面", method: "buildFaces", done: true },
  { name: "补边", method: "addEdges", done: true },
  { name: "删面", method: "deleteFaces", done: true },
  { name: "删边", method: "deleteEdges", done: true },
  { name: "删点", method: "deletePoints", done: true },
  { name: "焊点", method: "weldPoints", done: true },
  { name: "拷贝点", method: "copyPoints", done: true },
  { name: "设环", method: "setRing", done: true },
  { name: "翻面", method: "flipFaces", done: true },
  { name: "清没用的", method: "dropUnused", done: true },
].map((a) => Object.freeze(a)));

type Domain3 = "point" | "edge" | "face";
/** 胶水拿到的（算法拿不到）：写列的口、这条命令的账。 */
export interface MeshGlue {
  readonly columns: {
    /** 读值：这几行这一列现在的值；空着（列不在 / 「有没有」说没有）= null。不是活的行 = 抛。 */
    read(domain: Domain3, column: string, rows: readonly number[]): (number | null)[];
    /** 写值：点名写某一列（不走来历，照写）。六列不许走这里。null = 空着（「没有」；不可以空着的列 = 抛）。
     *  type = 这一列不在、又要写数时加的那种（可以空着）；列不在时写 null = 本来就空着，什么都不加。 */
    write(domain: BaseDomain, column: string, type: "bool" | "i32" | "u8" | "f64", rows: readonly number[], values: readonly (number | null)[]): void;
  };
  /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。 */
  readonly book: { born(domain: Domain3): number[]; readonly comments: readonly MeshComment[] };
}

/** 开写在表上的底座。write 不给 = 只读（写的口调了抛）。几何认不出 = unreadable。 */
function openTableBase(r: AssetReader, g: Guid, write: { readonly w: AssetWriter; readonly pass: WritePass } | null, kept?: ReverseIndex): { readonly kind: "ok"; readonly base: MeshBase; readonly tab: (d: BaseDomain) => ArrayTable | undefined } | { readonly kind: "unreadable"; readonly detail: string } {
  const mt = meshTablesOf(r, g);
  if (!kept && (mt.domains().includes("point") || mt.domains().includes("face"))) {   // kept = 名单上 MeshRead 留着的那一份：它说了读得懂、反查也建好了（第六十一刀丙）
    const m = readMesh(mt);   // 认不认得出只问 lib/mesh；它交回的环不留
    if (m.kind === "unreadable") return m;
  }
  const tabs = new Map<BaseDomain, ArrayTable | undefined>();
  const tab = (d: BaseDomain): ArrayTable | undefined => { if (!tabs.has(d)) tabs.set(d, (write ? write.w : r).table(g, d) as ArrayTable | undefined); return tabs.get(d); };
  const must = (d: BaseDomain): ArrayTable => { const t = tab(d); if (!t) throw new Error(`atoms: ${g} has no ${d} table`); return t; };
  const W = (who: string) => { if (!write) throw new Error(`atoms.${who}: this mesh is read-only`); return write; };
  const live = (d: BaseDomain, x: number): boolean => { const t = tab(d); return !!t && Number.isInteger(x) && x >= 0 && x < t.end && t.alive(x); };
  const edgeHas = (e: number): boolean => { const h = must("edge").has("point"); return !h || h[e] !== 0; };   // 「有没有」说没有的边不算一头连着谁（老文件里有过）

  // 反过来查：开的时候数两趟
  const T = { p: tab("point"), c: tab("corner"), e: tab("edge") };
  const cpCol = T.c ? T.c.column("point") : null, epCol = T.e ? T.e.column("point") : null, epHas = T.e ? T.e.has("point") : null;
  // 只读的读（write = null）：第一次问反查时才建（第六十一刀丙：工具开一份只问一圈角、法向，不付建反查的钱）；写的一侧照旧开的时候就建（不动）
  const build = (): ReverseLookup => (kept ? lookupOver(kept) : buildReverseLookup(T.p?.end ?? 0,
    T.c?.end ?? 0, (c) => (T.c!.alive(c) ? cpCol![c] : -1),
    T.e?.end ?? 0, (e) => (T.e!.alive(e) && (!epHas || epHas[e] !== 0) ? [epCol![2 * e], epCol![2 * e + 1]] : null)));
  let built: ReverseLookup | null = write ? build() : null;
  const rev = { corners: (p: number, ok: (c: number) => boolean) => (built ??= build()).corners(p, ok), edges: (p: number, ok: (e: number) => boolean) => (built ??= build()).edges(p, ok),
    noteCorner: (p: number, c: number) => built!.noteCorner(p, c), noteEdge: (p: number, e: number) => built!.noteEdge(p, e) };
  const ensureTables = (): void => {
    if (!GEOMETRY.every((d) => !tab(d))) return;   // 一张几何的表都没有 = 空网格：第一次加东西时建六列 + 单位注记（和转接一样）
    const { w, pass } = W("addPoints");
    const ix = (name: string, of: string, width = 1) => ({ spec: { name, type: "index" as const, of, width, optional: true as const }, data: new Int32Array(0), has: new Uint8Array(0) });
    w.addTable(pass, g, "point", 0, [{ spec: { name: "position", type: "f64", width: 3 }, data: new Float64Array(0) }]);
    w.addTable(pass, g, "corner", 0, [ix("point", "point"), ix("face", "face"), ix("next", "corner")]);
    w.addTable(pass, g, "face", 0, [ix("corner", "corner")]);
    w.addTable(pass, g, "edge", 0, [ix("point", "point", 2)]);
    w.setTableNote(pass, g, "unit.point.position", "1e-6 m");
    tabs.clear();
  };
  const col = (d: BaseDomain, name: string, x: number, who: string): number => { if (!live(d, x)) throw new Error(`atoms.${who}: ${x} is not a live ${d}`); return must(d).column(name)[x]; };
  const cornerPoint = (c: number) => col("corner", "point", c, "cornerPoint");
  const cornerNext = (c: number) => col("corner", "next", c, "cornerNext");
  const edgePoints = (e: number): readonly [number, number] => { if (!live("edge", e)) throw new Error(`atoms.edgePoints: ${e} is not a live edge`); const p = must("edge").column("point"); return [p[2 * e], p[2 * e + 1]]; };
  const cornersOfPoint = (p: number): number[] => rev.corners(p, (c) => live("corner", c) && must("corner").column("point")[c] === p);
  const edgesOfPoint = (p: number): number[] => rev.edges(p, (e) => { if (!live("edge", e) || !edgeHas(e)) return false; const q = must("edge").column("point"); return q[2 * e] === p || q[2 * e + 1] === p; });
  const ringOf = (f: number): number[] => { const first = col("face", "corner", f, "ring"), nx = must("corner").column("next"), out = [first]; for (let c = nx[first]; c !== first; c = nx[c]) out.push(c); return out; };
  const checkRows = (who: string, d: BaseDomain, rows: readonly number[]): void => {
    const seen = new Set<number>();
    for (const x of rows) { if (!live(d, x)) throw new Error(`atoms.${who}: ${d} ${x} is not alive`); if (seen.has(x)) throw new Error(`atoms.${who}: ${d} ${x} is given twice`); seen.add(x); }
  };
  const micro = (who: string, meters: ArrayLike<number>, n: number): number[] => {
    if (meters.length !== 3 * n) throw new Error(`atoms.${who}: ${meters.length} numbers for ${n} points`);
    const out = new Array<number>(3 * n);
    for (let i = 0; i < 3 * n; i++) { const v = meters[i] * MICRO; if (!Number.isFinite(v)) throw new Error(`atoms.${who}: ${meters[i]} is not a finite length`); out[i] = v; }
    return out;
  };
  const others = (d: BaseDomain): OtherColumn[] => { const t = tab(d); return t ? t.columns().filter((c) => !STRUCTURE[d].includes(c.name)).map((c) => ({ name: c.name, width: c.width ?? 1, optional: !!c.optional })) : []; };
  /** 加行：六列由底座给，别的列照中层给的值；值里空着的格在可以空着的列上标成空着。先查完再写。 */
  const addRows = (d: BaseDomain, count: number, structural: Record<string, number[]>, cells: Cells | undefined, who: string): number[] => {
    if (!count) return [];
    const { pass } = W(who), t = must(d), values: Record<string, number[]> = {}, clear: [string, number[]][] = [];
    for (const c of t.columns()) {
      if (STRUCTURE[d].includes(c.name)) { const v = structural[c.name]; if (v) values[c.name] = v; else if (!c.optional) values[c.name] = new Array<number>(count * (c.width ?? 1)).fill(0); continue; }
      const given = cells?.[c.name], w = c.width ?? 1;
      if (!given) { if (!c.optional) throw new Error(`atoms.${who}: ${d}.${c.name} cannot be empty, and no value came for the new rows`); continue; }
      if (given.length !== count) throw new Error(`atoms.${who}: ${given.length} values of ${d}.${c.name} for ${count} new rows`);
      const flat = new Array<number>(count * w).fill(0), empty: number[] = [];
      given.forEach((v, i) => { if (v === null) { if (!c.optional) throw new Error(`atoms.${who}: ${d}.${c.name} cannot be empty`); empty.push(i); } else for (let k = 0; k < w; k++) flat[i * w + k] = v[k]; });
      values[c.name] = flat;
      if (empty.length) clear.push([c.name, empty]);
    }
    for (const name of Object.keys(cells ?? {})) if (!t.columns().some((c) => c.name === name)) throw new Error(`atoms.${who}: ${d} has no column ${name}`);
    const rows = t.addRows(pass, count, values);
    for (const [name, idx] of clear) t.setHas(pass, name, idx.map((i) => rows[i]), false);
    return rows;
  };

  const base: MeshBase = {
    pointAlive: (p) => live("point", p), edgeAlive: (e) => live("edge", e), faceAlive: (f) => live("face", f), cornerAlive: (c) => live("corner", c),
    pointAt(p) { if (!live("point", p)) throw new Error(`atoms.pointAt: ${p} is not a live point`); const pos = must("point").column("position"); return [pos[3 * p] / MICRO, pos[3 * p + 1] / MICRO, pos[3 * p + 2] / MICRO]; },
    pointsAt(rows, out) {
      for (let i = 0; i < rows.length; i++) if (!live("point", rows[i])) throw new Error(`atoms.pointsAt: ${rows[i]} is not a live point`);
      if (out.length < 3 * rows.length) throw new Error(`atoms.pointsAt: out has ${out.length} numbers for ${rows.length} points`);
      if (!rows.length) return;
      const pos = must("point").column("position");
      for (let i = 0; i < rows.length; i++) { const p = rows[i]; out[3 * i] = pos[3 * p] / MICRO; out[3 * i + 1] = pos[3 * p + 1] / MICRO; out[3 * i + 2] = pos[3 * p + 2] / MICRO; }
    },
    edgePoints, cornerPoint, cornerNext,
    cornerFace: (c) => col("corner", "face", c, "cornerFace"),
    faceCorner: (f) => col("face", "corner", f, "faceCorner"),
    ringPointsInto(f, out) {   // 直接拿角表的几列走圈（第六十一刀丙）：不逐个角查活不活、不开数组；圈比角表还长 = 表坏了，抛
      if (!live("face", f)) return 0;
      const C = must("corner"), nx = C.column("next"), cp = C.column("point"), first = must("face").column("corner")[f], cap = C.end;
      let m = 0;
      for (let c = first; ; ) { if (m < out.length) out[m] = cp[c]; m++; c = nx[c]; if (c === first) break; if (m > cap) throw new Error(`atoms.ringPointsInto: face ${f} does not close`); }
      return m;
    },
    cornersOfPoint, edgesOfPoint,

    addPoints(meters, cells) {
      const n = meters.length / 3;
      if (!Number.isInteger(n)) throw new Error(`atoms.addPoints: ${meters.length} numbers is not x y z groups`);
      const pos = micro("addPoints", meters, n);
      if (!n) return [];
      ensureTables();
      return addRows("point", n, { position: pos }, cells, "addPoints");
    },
    movePoints(rows, meters) {
      checkRows("movePoints", "point", rows);
      const pos = micro("movePoints", meters, rows.length);
      if (rows.length) must("point").set(W("movePoints").pass, "position", rows, pos);
    },
    addEdges(pairs, cells) {
      for (const [a, b] of pairs) {
        if (a === b) throw new Error(`atoms.addEdges: point ${a} to itself is not an edge`);
        for (const p of [a, b]) if (!live("point", p)) throw new Error(`atoms.addEdges: point ${p} is not alive`);
      }
      if (!pairs.length) return [];
      const pts: number[] = [];
      for (const [a, b] of pairs) pts.push(a, b);
      const rows = addRows("edge", pairs.length, { point: pts }, cells, "addEdges");
      rows.forEach((e, i) => { rev.noteEdge(pairs[i][0], e); rev.noteEdge(pairs[i][1], e); });
      return rows;
    },
    setEdgeEnd(e, end, to) {
      if (!live("edge", e)) throw new Error(`atoms.setEdgeEnd: edge ${e} is not alive`);
      if (end !== 0 && end !== 1) throw new Error(`atoms.setEdgeEnd: end ${String(end)} is not 0 or 1`);
      if (!live("point", to)) throw new Error(`atoms.setEdgeEnd: point ${to} is not alive`);
      const q = edgePoints(e), now: [number, number] = [q[0], q[1]];
      now[end] = to;
      if (now[0] === now[1]) throw new Error(`atoms.setEdgeEnd: edge ${e} would go from point ${to} to itself`);
      must("edge").set(W("setEdgeEnd").pass, "point", [e], now);
      rev.noteEdge(to, e);
    },
    addFaces(rings, faceCells, cornerCells) {
      for (const ring of rings) {
        if (ring.length < 3) throw new Error(`atoms.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("atoms.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!live("point", p)) throw new Error(`atoms.buildFaces: point ${p} is not alive`);
      }
      if (!rings.length) return { faces: [], corners: [] };
      must("face"); must("corner"); must("edge");   // 一格写之前先看三张表都在
      const faces = addRows("face", rings.length, {}, faceCells, "buildFaces");
      const cp: number[] = [], cf: number[] = [];
      rings.forEach((ring, i) => { for (const p of ring) { cp.push(p); cf.push(faces[i]); } });
      const corners = addRows("corner", cp.length, { point: cp, face: cf }, cornerCells, "buildFaces");
      const next: number[] = [], first: number[] = [], perFace: number[][] = [];
      let at = 0;
      rings.forEach((ring) => {
        const cs = corners.slice(at, at + ring.length); at += ring.length;
        perFace.push(cs);
        cs.forEach((c, j) => { next.push(cs[(j + 1) % cs.length]); rev.noteCorner(ring[j], c); });
        first.push(cs[0]);
      });
      const { pass } = W("buildFaces");
      must("corner").set(pass, "next", corners, next);
      must("face").set(pass, "corner", faces, first);
      return { faces, corners: perFace };
    },
    setRing(f, slots, cells, absorb = []) {
      if (!live("face", f)) throw new Error(`atoms.setRing: face ${f} is not alive`);
      if (slots.length < 3) throw new Error(`atoms.setRing: a ring of ${slots.length} corners is not a face`);
      for (const g of absorb) { if (g === f || !live("face", g)) throw new Error(`atoms.setRing: face ${g} cannot be absorbed into face ${f}`); }
      if (new Set(absorb).size !== absorb.length) throw new Error("atoms.setRing: a face is absorbed twice");
      const old = [...ringOf(f), ...absorb.flatMap((g) => ringOf(g))], mine = new Set(old), used = new Set<number>(), pts: number[] = [];
      const cp = must("corner").column("point");
      for (const s of slots) {
        const c = "keep" in s ? s.keep : "move" in s ? s.move : -1;
        if (c >= 0) { if (!mine.has(c)) throw new Error(`atoms.setRing: corner ${c} is not on face ${f}`); if (used.has(c)) throw new Error(`atoms.setRing: corner ${c} is used twice`); used.add(c); }
        const p = "keep" in s ? cp[s.keep] : "move" in s ? s.to : s.add;
        if (!live("point", p)) throw new Error(`atoms.setRing: point ${p} is not alive`);
        pts.push(p);
      }
      if (new Set(pts).size !== pts.length) throw new Error("atoms.setRing: a ring goes through one point twice");
      const adds = slots.filter((s): s is { readonly add: number } => "add" in s);
      if (cells) for (const v of Object.values(cells)) if (v.length !== adds.length) throw new Error(`atoms.setRing: ${v.length} values for ${adds.length} new corners`);
      const { pass } = W("setRing"), gone = old.filter((c) => !used.has(c));
      const fresh = addRows("corner", adds.length, { point: adds.map((s) => s.add), face: adds.map(() => f) }, cells, "setRing");
      let k = 0;
      const ring = slots.map((s) => ("keep" in s ? s.keep : "move" in s ? s.move : fresh[k++]));
      const moved = slots.filter((s): s is { readonly move: number; readonly to: number } => "move" in s);
      if (moved.length) must("corner").set(pass, "point", moved.map((s) => s.move), moved.map((s) => s.to));
      if (gone.length) must("corner").removeRows(pass, gone);
      if (absorb.length) { must("corner").set(pass, "face", ring, ring.map(() => f)); must("face").removeRows(pass, absorb); }
      must("corner").set(pass, "next", ring, ring.map((_, j) => ring[(j + 1) % ring.length]));
      must("face").set(pass, "corner", [f], [ring[0]]);
      for (const s of moved) rev.noteCorner(s.to, s.move);
      fresh.forEach((c, i) => rev.noteCorner(adds[i].add, c));
      return ring;
    },
    deleteFaces(rows) {
      checkRows("deleteFaces", "face", rows);
      if (!rows.length) return;
      const cs: number[] = [];
      for (const f of rows) cs.push(...ringOf(f));
      const { pass } = W("deleteFaces");
      must("face").removeRows(pass, rows);
      if (cs.length) must("corner").removeRows(pass, cs);
    },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows);
      const going = new Set(rows);
      for (const e of rows) {
        const [a, b] = edgePoints(e), along = (x: number, y: number) => cornersOfPoint(x).some((c) => cornerPoint(cornerNext(c)) === y);
        const another = edgesOfPoint(a).some((o) => !going.has(o) && edgePoints(o).includes(b));   // 同一对点上还剩一行边（老文件、焊点并边的中途）
        if ((along(a, b) || along(b, a)) && !another) throw new Error(`atoms.deleteEdges: edge ${e} still has a face along it`);
      }
      if (rows.length) must("edge").removeRows(W("deleteEdges").pass, rows);
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows);
      for (const p of rows) if (cornersOfPoint(p).length || edgesOfPoint(p).length) throw new Error(`atoms.deletePoints: point ${p} is still used by a corner or an edge`);
      if (rows.length) must("point").removeRows(W("deletePoints").pass, rows);
    },

    columnsOf: others,
    readCells(d, column, rows) {
      const t = tab(d), spec = t?.columns().find((c) => c.name === column);
      if (!t || !spec) return rows.map(() => null);
      const w = spec.width ?? 1, data = t.column(column), h = t.has(column);
      return rows.map((r): Cell => (!Number.isInteger(r) || r < 0 || r >= t.end || (h && h[r] === 0) ? null : Array.from({ length: w }, (_, k) => data[r * w + k])));
    },
    writeCells(d, column, rows, cells) {
      if (STRUCTURE[d].includes(column)) throw new Error(`atoms.writeCells: ${d}.${column} is one of the six columns`);
      checkRows("writeCells", d, rows);
      if (cells.length !== rows.length) throw new Error(`atoms.writeCells: ${cells.length} values for ${rows.length} rows`);
      const t = must(d), spec = t.columns().find((c) => c.name === column);
      if (!spec) throw new Error(`atoms.writeCells: ${d} has no column ${column}`);
      const w = spec.width ?? 1, setR: number[] = [], setV: number[] = [], clear: number[] = [];
      cells.forEach((v, i) => {
        if (v === null) { if (!spec.optional) throw new Error(`atoms.writeCells: ${d}.${column} cannot be empty`); clear.push(rows[i]); return; }
        if (v.length !== w) throw new Error(`atoms.writeCells: ${v.length} numbers for a column ${w} wide`);
        setR.push(rows[i]); setV.push(...v);
      });
      const { pass } = W("writeCells");
      if (setR.length) t.set(pass, column, setR, setV);
      if (clear.length) t.setHas(pass, column, clear, false);
    },
  };
  return { kind: "ok", base, tab };
}

/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；读不懂 = null。反过来查是开的时候数的，文档改了结构就要再拿一份。 */
export function meshViewOf(r: AssetReader, g: Guid): MeshView | null {
  const o = openTableBase(r, g, null);
  return o.kind === "ok" ? editMeshOver(o.base, "meshView").mesh : null;
}

/** 只读的读，开在名单上照戳留着的那一份上（第六十一刀丙）：不再问 readMesh、不再建反查。rev = 同一样东西、同一个戳的 MeshRead 里的那一份。 */
export function meshViewOver(r: AssetReader, g: Guid, rev: ReverseIndex): MeshView | null {
  const o = openTableBase(r, g, null, rev);
  return o.kind === "ok" ? editMeshOver(o.base, "meshView").mesh : null;
}

/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
export function openEditMesh(w: AssetWriter, pass: WritePass, g: Guid): { readonly kind: "ok"; readonly mesh: EditMesh; readonly glue: MeshGlue } | { readonly kind: "unreadable"; readonly detail: string } {
  const startEnd = { point: w.table(g, "point")?.end ?? 0, edge: w.table(g, "edge")?.end ?? 0, face: w.table(g, "face")?.end ?? 0 };
  const o = openTableBase(w, g, { w, pass });
  if (o.kind === "unreadable") return o;
  const { mesh, comments } = editMeshOver(o.base, "atoms");
  const t = (d: BaseDomain) => w.table(g, d);
  const checkRows = (who: string, d: BaseDomain, rows: readonly number[]): void => {
    const seen = new Set<number>(), tb = t(d);
    for (const x of rows) { if (!tb || !Number.isInteger(x) || x < 0 || x >= tb.end || !tb.alive(x)) throw new Error(`atoms.${who}: ${d} ${x} is not alive`); if (seen.has(x)) throw new Error(`atoms.${who}: ${d} ${x} is given twice`); seen.add(x); }
  };
  const write: MeshGlue["columns"]["write"] = (domain, column, type, rows, values) => {
    if (STRUCTURE[domain].includes(column)) throw new Error(`atoms.writeValues: ${domain}.${column} is one of the six columns; only the atoms write it`);
    if (domain === "corner") throw new Error("atoms.writeValues: corners are not done yet");
    checkRows("writeValues", domain, rows);
    if (values.length !== rows.length) throw new Error(`atoms.writeValues: ${values.length} values for ${rows.length} rows`);
    for (const v of values) if (v !== null && !Number.isFinite(v)) throw new Error(`atoms.writeValues: ${String(v)} is not a number or null`);
    const tb = t(domain)!, spec = tb.columns().find((c) => c.name === column);
    if (spec && !spec.optional && values.includes(null)) throw new Error(`atoms.writeValues: ${domain}.${column} cannot be empty`);
    const col = spec ? tb.column(column) : null, has = spec ? tb.has(column) : null;
    const setR: number[] = [], setV: number[] = [], clear: number[] = [];
    rows.forEach((r, i) => {
      const v = values[i], now = !spec || (has && has[r] === 0) ? null : col![r];   // null = 空着（列不在 = 都空着）
      if (now === v) return;
      if (v === null) clear.push(r); else { setR.push(r); setV.push(v); }
    });
    if (setR.length && !spec) tb.addColumn(pass, { name: column, type, optional: true });
    if (setR.length) tb.set(pass, column, setR, setV);
    if (clear.length) tb.setHas(pass, column, clear, false);
  };
  const read: MeshGlue["columns"]["read"] = (domain, column, rows) => {
    checkRows("readValues", domain, rows);
    const tb = t(domain)!, spec = tb.columns().find((c) => c.name === column);
    if (!spec) return rows.map(() => null);
    const col = tb.column(column), h = tb.has(column);
    return rows.map((r) => (h && h[r] === 0 ? null : col[r]));
  };
  const glue: MeshGlue = {
    columns: { read, write },
    book: { born: (d) => { const tb = t(d), out: number[] = []; if (tb) for (let x = startEnd[d]; x < tb.end; x++) if (tb.alive(x)) out.push(x); return out; }, comments },
  };
  return { kind: "ok", mesh, glue };
}
