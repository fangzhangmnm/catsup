// src/freeform/kernel/edit-mesh-on-asset.ts —— 底座的实现一：写在 asset 的表上（只有它懂 asset）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀，原名 kernel/atoms.ts）；大刀第四十六刀改名、照接口收窄。
// 第六十一刀甲（edited 2026-11-27 by Claude Opus 5.5；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第四、六节）：
//   拆成三层——这里只剩底座（base.ts 的 MeshBase）：直接读写表，不拍快照（原来开的时候把环平铺一份、四列各拷一份、最多五张对照表，
//   这一条命令里新长的另记一份，「开始时的样子」也另记一份）。规则和来历归中层（edit-mesh-core.ts），算法照旧只对着 edit-mesh.ts。
// 规矩：
//   · 直接经工件的写的面（AssetWriter）读写表；列的柄现拿现用（表的 column() / has() 只保到这张表下一次加行）。
//   · 反过来查走表里的三圈（第 62 刀）；开的时候不整份查：认不认得出在打开时问过（buildAdjacency → lib/mesh）；之后不拦落定，只在开发时由名单那一行比「表里的 = 从头建的」（第 64 刀）。
//   · 每一下先查前提，不满足就抛，抛之前一格不写；命令里先抛的之前做过的写，跟着整条命令的这一步一起撤（document 的一步）。
//   · 长度：接口收米，表里存微米（× 1e6，和转接一样）。
//   · 六列之外的列只在加行时照中层算好的值原样写（底座不解释）；胶水另有点名写列的口（glue.columns），算法拿不到。
import type { AssetReader, AssetWriter, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { ArrayTable, ColumnInit, WritePass } from "../../../lib/undo/index.ts";
import type { BaseDomain, Cell, Cells, MeshBase, OtherColumn, RingSlot } from "./base.ts";
import { editMeshOver } from "./edit-mesh-core.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
import { ADJACENCY_SPECS, buildAdjacency } from "../adjacency.ts";

export const MICRO = 1e6;
const GEOMETRY = ["point", "corner", "face", "edge"] as const;
/** 真相五列：底座自己写，中层的规则不管。（第 63 刀：corner.face 搬进三圈那一类，edited 2026-11-27 by Claude Opus 5.5） */
export const STRUCTURE: Readonly<Record<BaseDomain, readonly string[]>> = Object.freeze({
  point: Object.freeze(["position"]), corner: Object.freeze(["point", "next"]), face: Object.freeze(["corner"]), edge: Object.freeze(["point"]),
});
/** 三圈（第 62 刀，derivedEditTime 列，见 ../adjacency.ts）：也是底座自己写，中层的规则不管、不继承、不许点名写。 */
export const LOOPS: Readonly<Record<BaseDomain, readonly string[]>> = Object.freeze({
  point: Object.freeze(ADJACENCY_SPECS.point.map((c) => c.name)), edge: Object.freeze(ADJACENCY_SPECS.edge.map((c) => c.name)),
  corner: Object.freeze(ADJACENCY_SPECS.corner.map((c) => c.name)), face: Object.freeze([] as string[]),
});
const ownCol = (d: BaseDomain, name: string): boolean => STRUCTURE[d].includes(name) || LOOPS[d].includes(name);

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
  { name: "翻面", method: "flipFaces", done: true },
  { name: "拆边", method: "separateEdges", done: true },
  { name: "拆点", method: "separatePoints", done: true },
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
function openTableBase(r: AssetReader, g: Guid, write: { readonly w: AssetWriter; readonly pass: WritePass } | null): { readonly kind: "ok"; readonly base: MeshBase; readonly tab: (d: BaseDomain) => ArrayTable | undefined } | { readonly kind: "unreadable"; readonly detail: string } {
  const tabs = new Map<BaseDomain, ArrayTable | undefined>();
  // 第 66 刀②：只读、不在编辑态（表里没有派生列）= 从真相现算一份三圈，只挂在这一次读上（不放进表、读完就扔）；在编辑态的照旧读表里的列。两条路是同一个 build，读出来一样
  let temp: Readonly<Record<string, readonly ColumnInit[]>> | null = null;
  const withTemp = (d: BaseDomain, t: ArrayTable): ArrayTable => {
    const extra = new Map((temp?.[d] ?? []).map((c) => [c.spec.name, c] as const));
    if (!extra.size) return t;
    const hasOf = (c: ColumnInit): ArrayLike<number> | null => c.has ?? (c.spec.optional ? new Uint8Array(t.end).fill(1) : null);
    return new Proxy(t, { get(target, prop) {
      if (prop === "column") return (n: string) => { const c = extra.get(n); return c ? c.data : target.column(n); };
      if (prop === "has") return (n: string) => { const c = extra.get(n); return c ? hasOf(c) : target.has(n); };
      if (prop === "columns") return () => [...target.columns(), ...[...extra.values()].map((c) => c.spec)];
      const v = Reflect.get(target, prop, target) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    } }) as ArrayTable;
  };
  const tab = (d: BaseDomain): ArrayTable | undefined => {
    if (!tabs.has(d)) { const t = (write ? write.w : r).table(g, d) as ArrayTable | undefined; tabs.set(d, t && temp ? withTemp(d, t) : t); }
    return tabs.get(d);
  };
  const must = (d: BaseDomain): ArrayTable => { const t = tab(d); if (!t) throw new Error(`atoms: ${g} has no ${d} table`); return t; };
  // 开的时候不再整份查（第 62 刀第 5 步，退场）：三圈在 = 打开时从真相建出来过（buildAdjacency 问过 lib/mesh 的 readMesh、查过两条新规矩）；之后不拦落定，开发时名单那一行每次发布后比一遍（第 64 刀）。
  // 三圈不在（打开时从真相建不出来 = 读不懂；统筹 11-27 c）：原因现问 build，不留
  // 缺的表 = 那一种零行（统筹 11-27）：只看在的表上三圈的第一列在不在（build 读不懂 = 哪张表都没有这几列）
  const loopsMissing = (d: "point" | "edge" | "corner"): boolean => { const t = tab(d); return !!t && !t.columns().some((c) => c.name === ADJACENCY_SPECS[d][0].name); };
  if (loopsMissing("point") || loopsMissing("edge") || loopsMissing("corner")) {
    const b = buildAdjacency(r, g);
    if (write || typeof b === "string" || b === null) return { kind: "unreadable", detail: typeof b === "string" ? b : write ? `${g} is not in edit time (the adjacency columns are not there)` : "the adjacency columns are not there" };
    temp = b; tabs.clear();   // 只读：现算的那一份挂上，之后 tab() 交的是带着它的表
  }
  const W = (who: string) => { if (!write) throw new Error(`atoms.${who}: this mesh is read-only`); return write; };
  const live = (d: BaseDomain, x: number): boolean => { const t = tab(d); return !!t && Number.isInteger(x) && x >= 0 && x < t.end && t.alive(x); };
  const edgeHas = (e: number): boolean => { const h = must("edge").has("point"); return !h || h[e] !== 0; };   // 「有没有」说没有的边不算一头连着谁（老文件里有过）

  // 三圈（第 62 刀）：读的时候走圈，写口自己维护。第 65 刀（加二，照 BMesh 最底下那一层）：建面、换圈时边一起交进来，底座不找、不等；
  //   「等边的角」「暂时重了的边」两张单子拿掉了。一条命令当中可以暂时对不上的只剩两种（不记单子，开发时名单每一下比）：
  //   角的那对点和它挂的边的两头不一致（挪了边的一头、还没换圈）；一对点两行边（点并完、边还没并）。
  const PT = () => must("point"), ED = () => must("edge"), CO = () => must("corner");
  const opt = (t: ArrayTable, name: string, x: number): number | null => { const h = t.has(name); return h && h[x] === 0 ? null : t.column(name)[x]; };
  const put = (t: ArrayTable, name: string, x: number, v: number | null): void => { const { pass } = W("loops"); if (v === null) t.setHas(pass, name, [x], false); else t.set(pass, name, [x], [v]); };
  const ends = (e: number): [number, number] => { const q = ED().column("point"); return [q[2 * e], q[2 * e + 1]]; };
  /** 和 e 走同一对点的别的活着的边行（except 里的不算）。 */
  const partners = (e: number, except?: ReadonlySet<number>): number[] => {
    const [a, b] = ends(e);
    return disk(a).filter((x) => x !== e && !except?.has(x) && (ends(x)[0] === a ? ends(x)[1] : ends(x)[0]) === b);
  };
  /** 交进来的边（加二）：要活着、两头正是 a、b（不分先后）；不对 = 抛（抛之前一格不写）。 */
  const checkEdge = (who: string, e: number, a: number, b: number): void => {
    if (!live("edge", e)) throw new Error(`atoms.${who}: edge ${e} is not alive`);
    const [u, v] = ends(e);
    if (!((u === a && v === b) || (u === b && v === a))) throw new Error(`atoms.${who}: edge ${e} goes between points ${u} and ${v}, not ${a} and ${b}`);
  };
  const slot = (e: number, p: number): number => { const [a, b] = ends(e); if (a === p) return 0; if (b === p) return 1; throw new Error(`atoms.loops: edge ${e} does not touch point ${p}`); };
  const dget = (name: string, e: number, k: number): number => ED().column(name)[2 * e + k];
  const dset = (name: string, e: number, k: number, v: number): void => { const c = ED().column(name), row = [c[2 * e], c[2 * e + 1]]; row[k] = v; ED().set(W("loops").pass, name, [e], row); };
  const diskLink = (e: number, p: number): void => {
    const k = slot(e, p), f = opt(PT(), "edge", p);
    if (f === null) { put(PT(), "edge", p, e); dset("disk_next", e, k, e); dset("disk_prev", e, k, e); return; }
    const kf = slot(f, p), l = dget("disk_prev", f, kf), kl = slot(l, p);
    dset("disk_next", l, kl, e); dset("disk_prev", e, k, l); dset("disk_next", e, k, f); dset("disk_prev", f, kf, e);
  };
  const diskUnlink = (e: number, p: number): void => {
    const k = slot(e, p), n = dget("disk_next", e, k), pr = dget("disk_prev", e, k);
    if (n === e) { put(PT(), "edge", p, null); return; }
    dset("disk_next", pr, slot(pr, p), n); dset("disk_prev", n, slot(n, p), pr);
    if (opt(PT(), "edge", p) === e) put(PT(), "edge", p, n);
  };
  const disk = (p: number): number[] => {
    const out: number[] = [], f = opt(PT(), "edge", p);
    if (f === null) return out;
    const cap = ED().end;
    for (let e = f; ; ) { out.push(e); e = dget("disk_next", e, slot(e, p)); if (e === f) break; if (out.length > cap) throw new Error(`atoms.loops: the edges around point ${p} do not close`); }
    return out;
  };
  const findEdge = (a: number, b: number): number => { for (const e of disk(a)) { const [u, v] = ends(e); if ((u === a ? v : u) === b) return e; } return -1; };
  const radial = (e: number): number[] => {
    const out: number[] = [], f = opt(ED(), "corner", e);
    if (f === null) return out;
    const rn = CO().column("radial_next"), cap = CO().end;
    for (let c = f; ; ) { out.push(c); c = rn[c]; if (c === f) break; if (out.length > cap) throw new Error(`atoms.loops: the corners along edge ${e} do not close`); }
    return out;
  };
  const radialLink = (c: number, e: number): void => {
    put(CO(), "edge", c, e);
    const f = opt(ED(), "corner", e);
    if (f === null) { put(ED(), "corner", e, c); put(CO(), "radial_next", c, c); put(CO(), "radial_prev", c, c); return; }
    const l = CO().column("radial_prev")[f];
    put(CO(), "radial_next", l, c); put(CO(), "radial_prev", c, l); put(CO(), "radial_next", c, f); put(CO(), "radial_prev", f, c);
  };
  /** 角从它的 radial 圈里拿出来。 */
  const detach = (c: number): void => {
    const e = opt(CO(), "edge", c);
    if (e === null) return;
    const n = CO().column("radial_next")[c], pr = CO().column("radial_prev")[c];
    if (n === c) put(ED(), "corner", e, null);
    else { put(CO(), "radial_next", pr, n); put(CO(), "radial_prev", n, pr); if (opt(ED(), "corner", e) === c) put(ED(), "corner", e, n); }
    put(CO(), "edge", c, null); put(CO(), "radial_next", c, null); put(CO(), "radial_prev", c, null);
  };
  const cornerPointCol = (): ArrayLike<number> => CO().column("point");
  /** 往缺的表里写之前当场建它（带三圈的列；统筹 11-27：缺的表 = 那一种零行，不是读不懂）。点表是新建的、单位注记不对 = 顺手写上（和转接一样）。 */
  const ensureTables = (who: string): void => {
    const missing = GEOMETRY.filter((d) => !tab(d));
    if (!missing.length) return;
    const { w, pass } = W(who);
    const ix = (name: string, of: string, width = 1) => ({ spec: { name, type: "index" as const, of, width, optional: true as const }, data: new Int32Array(0), has: new Uint8Array(0) });
    const loops = (d: "point" | "edge" | "corner") => ADJACENCY_SPECS[d].map((spec) => ({ spec, data: new Int32Array(0), has: new Uint8Array(0) }));
    for (const d of missing) {
      if (d === "point") w.addTable(pass, g, "point", 0, [{ spec: { name: "position", type: "f64", width: 3 }, data: new Float64Array(0) }, ...loops("point")]);
      else if (d === "corner") w.addTable(pass, g, "corner", 0, [ix("point", "point"), ix("next", "corner"), ...loops("corner")]);
      else if (d === "face") w.addTable(pass, g, "face", 0, [ix("corner", "corner")]);
      else w.addTable(pass, g, "edge", 0, [ix("point", "point", 2), ...loops("edge")]);
    }
    if (missing.includes("point") && w.tableNotes(g)?.["unit.point.position"] !== "1e-6 m") w.setTableNote(pass, g, "unit.point.position", "1e-6 m");
    tabs.clear();
  };
  const col = (d: BaseDomain, name: string, x: number, who: string): number => { if (!live(d, x)) throw new Error(`atoms.${who}: ${x} is not a live ${d}`); return must(d).column(name)[x]; };
  const cornerPoint = (c: number) => col("corner", "point", c, "cornerPoint");
  const cornerNext = (c: number) => col("corner", "next", c, "cornerNext");
  const edgePoints = (e: number): readonly [number, number] => { if (!live("edge", e)) throw new Error(`atoms.edgePoints: ${e} is not a live edge`); const p = must("edge").column("point"); return [p[2 * e], p[2 * e + 1]]; };
  /** 点上的角 = 绕这个点的每条边上、从这个点起头的角。照行号升序（和改之前的反查一样）。点刚并进来、还没换圈时角的点可能和边对不上：照角自己的点算。 */
  const cornersOfPoint = (p: number): number[] => {
    if (!live("point", p)) return [];
    const cp = cornerPointCol(), out = new Set<number>();
    for (const e of disk(p)) for (const c of radial(e)) { if (cp[c] === p) out.add(c); const n = CO().column("next")[c]; if (cp[n] === p) out.add(n); }
    return [...out].sort((a, b) => a - b);
  };
  const edgesOfPoint = (p: number): number[] => (live("point", p) ? disk(p).sort((a, b) => a - b) : []);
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
  const others = (d: BaseDomain): OtherColumn[] => { const t = tab(d); return t ? t.columns().filter((c) => !ownCol(d, c.name)).map((c) => ({ name: c.name, width: c.width ?? 1, optional: !!c.optional })) : []; };
  /** 加行：六列由底座给，别的列照中层给的值；值里空着的格在可以空着的列上标成空着。先查完再写。 */
  const addRows = (d: BaseDomain, count: number, structural: Record<string, number[]>, cells: Cells | undefined, who: string): number[] => {
    if (!count) return [];
    const { pass } = W(who), t = must(d), values: Record<string, number[]> = {}, clear: [string, number[]][] = [];
    for (const c of t.columns()) {
      if (LOOPS[d].includes(c.name)) continue;   // 三圈：先空着，加完由写口挂上
      if (STRUCTURE[d].includes(c.name)) { const v = structural[c.name]; if (v) values[c.name] = v; else if (!c.optional) values[c.name] = new Array<number>(count * (c.width ?? 1)).fill(0); continue; }
      const given = cells?.[c.name], w = c.width ?? 1;
      if (!given) { if (!c.optional) throw new Error(`atoms.${who}: ${d}.${c.name} cannot be empty, and no value came for the new rows`); continue; }
      if (given.length !== count) throw new Error(`atoms.${who}: ${given.length} values of ${d}.${c.name} for ${count} new rows`);
      const flat = new Array<number>(count * w).fill(0), empty: number[] = [];
      given.forEach((v, i) => { if (v === null) { if (!c.optional) throw new Error(`atoms.${who}: ${d}.${c.name} cannot be empty`); empty.push(i); } else for (let k = 0; k < w; k++) flat[i * w + k] = v[k]; });
      values[c.name] = flat;
      if (empty.length) clear.push([c.name, empty]);
    }
    for (const name of Object.keys(cells ?? {})) { if (!t.columns().some((c) => c.name === name)) throw new Error(`atoms.${who}: ${d} has no column ${name}`); if (ownCol(d, name)) throw new Error(`atoms.${who}: ${d}.${name} is written by the base itself`); }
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
    cornerEdge(c) { if (!live("corner", c)) throw new Error(`atoms.cornerEdge: ${c} is not a live corner`); return opt(CO(), "edge", c) ?? -1; },
    edgeCorners(e) { if (!live("edge", e)) throw new Error(`atoms.edgeCorners: ${e} is not a live edge`); return radial(e).sort((a, b) => a - b); },

    addPoints(meters, cells) {
      const n = meters.length / 3;
      if (!Number.isInteger(n)) throw new Error(`atoms.addPoints: ${meters.length} numbers is not x y z groups`);
      const pos = micro("addPoints", meters, n);
      if (!n) return [];
      ensureTables("addPoints");
      return addRows("point", n, { position: pos }, cells, "addPoints");
    },
    movePoints(rows, meters) {
      checkRows("movePoints", "point", rows);
      const pos = micro("movePoints", meters, rows.length);
      if (rows.length) must("point").set(W("movePoints").pass, "position", rows, pos);
    },
    addEdges(pairs, cells) {
      const seen = new Set<string>();
      for (const [a, b] of pairs) {
        if (a === b) throw new Error(`atoms.addEdges: point ${a} to itself is not an edge`);
        for (const p of [a, b]) if (!live("point", p)) throw new Error(`atoms.addEdges: point ${p} is not alive`);
        const key = a < b ? `${a},${b}` : `${b},${a}`;   // 一对点最多一行边（第 62 刀）
        if (seen.has(key)) throw new Error(`atoms.addEdges: points ${a} and ${b} are given twice`);
        seen.add(key);
        const was = findEdge(a, b);
        if (was >= 0) throw new Error(`atoms.addEdges: points ${a} and ${b} already have edge ${was}`);
      }
      if (!pairs.length) return [];
      const pts: number[] = [];
      for (const [a, b] of pairs) pts.push(a, b);
      ensureTables("addEdges");
      const rows = addRows("edge", pairs.length, { point: pts }, cells, "addEdges");
      rows.forEach((e, i) => { diskLink(e, pairs[i][0]); diskLink(e, pairs[i][1]); });
      return rows;
    },
    setEdgeEnd(e, end, to) {
      if (!live("edge", e)) throw new Error(`atoms.setEdgeEnd: edge ${e} is not alive`);
      if (end !== 0 && end !== 1) throw new Error(`atoms.setEdgeEnd: end ${String(end)} is not 0 or 1`);
      if (!live("point", to)) throw new Error(`atoms.setEdgeEnd: point ${to} is not alive`);
      const q = edgePoints(e), now: [number, number] = [q[0], q[1]], old = q[end];
      now[end] = to;
      if (now[0] === now[1]) throw new Error(`atoms.setEdgeEnd: edge ${e} would go from point ${to} to itself`);
      // 加二：只改这一头和两头的边圈，不碰走它的角（角挂在哪条边上不变；叫的人接着换圈）。换过去的那对点上已经有边行 = 一条命令当中暂时两行，不记单子
      const { pass } = W("setEdgeEnd");
      diskUnlink(e, old);
      must("edge").set(pass, "point", [e], now);
      diskLink(e, to);
    },
    addFaces(rings, edgeRows, faceCells, cornerCells) {
      if (edgeRows.length !== rings.length) throw new Error(`atoms.buildFaces: ${edgeRows.length} edge lists for ${rings.length} rings`);
      rings.forEach((ring, i) => {
        if (ring.length < 3) throw new Error(`atoms.buildFaces: a ring of ${ring.length} points is not a face`);
        if (new Set(ring).size !== ring.length) throw new Error("atoms.buildFaces: a ring goes through one point twice");
        for (const p of ring) if (!live("point", p)) throw new Error(`atoms.buildFaces: point ${p} is not alive`);
        if (edgeRows[i].length !== ring.length) throw new Error(`atoms.buildFaces: ${edgeRows[i].length} edges for a ring of ${ring.length} points`);
        ring.forEach((p, j) => checkEdge("buildFaces", edgeRows[i][j], p, ring[(j + 1) % ring.length]));
      });
      if (!rings.length) return { faces: [], corners: [] };
      ensureTables("addFaces");   // 缺的表当场建（统筹 11-27）
      const faces = addRows("face", rings.length, {}, faceCells, "buildFaces");
      const cp: number[] = [], cf: number[] = [];
      rings.forEach((ring, i) => { for (const p of ring) { cp.push(p); cf.push(faces[i]); } });
      const corners = addRows("corner", cp.length, { point: cp }, cornerCells, "buildFaces");
      const next: number[] = [], first: number[] = [], perFace: number[][] = [];
      let at = 0;
      rings.forEach((ring) => {
        const cs = corners.slice(at, at + ring.length); at += ring.length;
        perFace.push(cs);
        cs.forEach((c, j) => next.push(cs[(j + 1) % cs.length]));
        first.push(cs[0]);
      });
      const { pass } = W("buildFaces");
      must("corner").set(pass, "next", corners, next);
      must("corner").set(pass, "prev", next, corners);
      must("corner").set(pass, "face", corners, cf);
      must("face").set(pass, "corner", faces, first);
      perFace.forEach((cs, i) => cs.forEach((c, j) => radialLink(c, edgeRows[i][j])));
      return { faces, corners: perFace };
    },
    setRing(f, slots, edgeRows, cells, absorb = []) {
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
      if (edgeRows.length !== slots.length) throw new Error(`atoms.setRing: ${edgeRows.length} edges for a ring of ${slots.length} corners`);
      pts.forEach((p, j) => checkEdge("setRing", edgeRows[j], p, pts[(j + 1) % pts.length]));
      const adds = slots.filter((s): s is { readonly add: number } => "add" in s);
      if (cells) for (const v of Object.values(cells)) if (v.length !== adds.length) throw new Error(`atoms.setRing: ${v.length} values for ${adds.length} new corners`);
      const { pass } = W("setRing"), gone = old.filter((c) => !used.has(c));
      for (const c of old) detach(c);   // 这几张面上的角先都从圈里拿出来，环写好了再挂
      const fresh = addRows("corner", adds.length, { point: adds.map((s) => s.add) }, cells, "setRing");
      if (fresh.length) must("corner").set(pass, "face", fresh, fresh.map(() => f));
      let k = 0;
      const ring = slots.map((s) => ("keep" in s ? s.keep : "move" in s ? s.move : fresh[k++]));
      const moved = slots.filter((s): s is { readonly move: number; readonly to: number } => "move" in s);
      if (moved.length) must("corner").set(pass, "point", moved.map((s) => s.move), moved.map((s) => s.to));
      if (gone.length) must("corner").removeRows(pass, gone);
      if (absorb.length) { must("corner").set(pass, "face", ring, ring.map(() => f)); must("face").removeRows(pass, absorb); }
      const nx = ring.map((_, j) => ring[(j + 1) % ring.length]);
      must("corner").set(pass, "next", ring, nx);
      must("corner").set(pass, "prev", nx, ring);
      must("face").set(pass, "corner", [f], [ring[0]]);
      ring.forEach((c, j) => radialLink(c, edgeRows[j]));
      return ring;
    },
    deleteFaces(rows) {
      checkRows("deleteFaces", "face", rows);
      if (!rows.length) return;
      const cs: number[] = [];
      for (const f of rows) cs.push(...ringOf(f));
      const { pass } = W("deleteFaces");
      for (const c of cs) detach(c);
      must("face").removeRows(pass, rows);
      if (cs.length) must("corner").removeRows(pass, cs);
    },
    deleteEdges(rows) {
      checkRows("deleteEdges", "edge", rows);
      const gone = new Set(rows), moved: number[] = [];
      for (const e of rows) if (opt(ED(), "corner", e) !== null) {
        const [a, b] = ends(e);
        if (!disk(a).some((x) => !gone.has(x) && (ends(x)[0] === a ? ends(x)[1] : ends(x)[0]) === b)) throw new Error(`atoms.deleteEdges: edge ${e} still has a face along it`);
      }
      if (!rows.length) return;
      const { pass } = W("deleteEdges");
      const to = new Map<number, number>();   // 走要删的边的角 → 同一对点上剩下的那行边（上面查过有）
      for (const e of rows) { const keep = partners(e, gone)[0]; for (const c of radial(e)) { detach(c); moved.push(c); if (keep !== undefined) to.set(c, keep); } const [a, b] = ends(e); diskUnlink(e, a); diskUnlink(e, b); }
      must("edge").removeRows(pass, rows);
      for (const c of moved) radialLink(c, to.get(c)!);
    },
    deletePoints(rows) {
      checkRows("deletePoints", "point", rows);
      for (const p of rows) if (opt(PT(), "edge", p) !== null || cornersOfPoint(p).length) throw new Error(`atoms.deletePoints: point ${p} is still used by a corner or an edge`);
      if (rows.length) must("point").removeRows(W("deletePoints").pass, rows);
    },
    splicePoints(from, into) {   // 第 65 刀（加二）：BMesh 的 BM_vert_splice（Blender 那边 from 当场删掉；这里留给叫的人删，照定义稿）
      if (!live("point", from) || !live("point", into)) throw new Error(`atoms.splicePoints: point ${live("point", from) ? into : from} is not alive`);
      if (from === into) throw new Error(`atoms.splicePoints: point ${from} into itself`);
      const between = findEdge(from, into);
      if (between >= 0) throw new Error(`atoms.splicePoints: points ${from} and ${into} have edge ${between} between them; deal with it first`);
      const cs = cornersOfPoint(from), es = disk(from), { pass } = W("splicePoints");
      for (const e of es) { const k = slot(e, from), q = ends(e); q[k] = into; diskUnlink(e, from); must("edge").set(pass, "point", [e], q); diskLink(e, into); }
      if (cs.length) must("corner").set(pass, "point", cs, cs.map(() => into));
    },
    separateEdge(e, c, cells) {   // 第 65 刀：bmesh_kernel_edge_separate（新边、把这个角摘过去；末尾两句断言照抄成检查）
      if (!live("edge", e)) throw new Error(`atoms.separateEdges: edge ${e} is not alive`);
      if (!live("corner", c)) throw new Error(`atoms.separateEdges: corner ${c} is not alive`);
      const rs = radial(e);
      if (!rs.includes(c)) throw new Error(`atoms.separateEdges: corner ${c} is not on edge ${e}`);
      if (rs.length < 2) throw new Error(`atoms.separateEdges: edge ${e} has only one corner; nothing to separate it from`);
      const [a, b] = ends(e);
      const [ne] = addRows("edge", 1, { point: [a, b] }, cells, "separateEdges");
      diskLink(ne, a); diskLink(ne, b);
      detach(c); radialLink(c, ne);
      if (radial(e).length !== rs.length - 1 || radial(ne).length !== 1) throw new Error(`atoms.separateEdges: edge ${e} / ${ne} did not end up with ${rs.length - 1} / 1 corners`);
      return ne;
    },
    separatePoint(p, edges, corners, cells) {   // 第 65 刀：bmesh_kernel_vert_separate 里一把扇子挪到新点那一段
      if (!live("point", p)) throw new Error(`atoms.separatePoints: point ${p} is not alive`);
      const cp = cornerPointCol();
      for (const e of edges) { if (!live("edge", e) || !ends(e).includes(p)) throw new Error(`atoms.separatePoints: edge ${e} does not touch point ${p}`); }
      for (const c of corners) { if (!live("corner", c) || cp[c] !== p) throw new Error(`atoms.separatePoints: corner ${c} is not on point ${p}`); }
      const pos = must("point").column("position");
      const [q] = addRows("point", 1, { position: [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]] }, cells, "separatePoints");
      const { pass } = W("separatePoints");
      for (const e of edges) { const k = slot(e, p), now = ends(e); now[k] = q; diskUnlink(e, p); must("edge").set(pass, "point", [e], now); diskLink(e, q); }
      if (corners.length) must("corner").set(pass, "point", corners, corners.map(() => q));
      return q;
    },
    spliceEdges(from, into) {   // 第 65 刀（加二）：BMesh 的 BM_edge_splice
      if (!live("edge", from) || !live("edge", into)) throw new Error(`atoms.spliceEdges: edge ${live("edge", from) ? into : from} is not alive`);
      if (from === into) throw new Error(`atoms.spliceEdges: edge ${from} into itself`);
      const [a, b] = ends(from);
      checkEdge("spliceEdges", into, a, b);
      const { pass } = W("spliceEdges");
      for (const c of radial(from)) { detach(c); radialLink(c, into); }
      diskUnlink(from, a); diskUnlink(from, b);
      must("edge").removeRows(pass, [from]);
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
      if (LOOPS[d].includes(column)) throw new Error(`atoms.writeCells: ${d}.${column} is worked out by the base (adjacency)`);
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

/** 只读的读，交回读不懂的原因（显示、能吸的样子用；第 62 刀第 5 步，退场）：读不懂 = 原因那一句（三圈不在时现问 buildAdjacency）。 */
export function meshViewOrWhy(r: AssetReader, g: Guid): MeshView | string {
  const o = openTableBase(r, g, null);
  return o.kind === "ok" ? editMeshOver(o.base, "meshView").mesh : o.detail;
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
    if (LOOPS[domain].includes(column)) throw new Error(`atoms.writeValues: ${domain}.${column} is worked out by the base (adjacency)`);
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
