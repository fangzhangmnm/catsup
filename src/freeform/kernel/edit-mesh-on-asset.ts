// src/freeform/kernel/edit-mesh-on-asset.ts —— 底座的实现一：写在 asset 的表上（只有它懂 asset）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀，原名 kernel/atoms.ts）；大刀第四十六刀改名、照接口收窄。
// 第六十一刀甲（edited 2026-11-27 by Claude Opus 5.5；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第四、六节）：
//   拆成三层——这里只剩底座（base.ts 的 MeshBase）：直接读写表，不拍快照（原来开的时候把环平铺一份、四列各拷一份、最多五张对照表，
//   这一条命令里新长的另记一份，「开始时的样子」也另记一份）。规则和来历归中层（edit-mesh-core.ts），算法照旧只对着 edit-mesh.ts。
// 规矩：
//   · 元婴返工工单第 6 刀（2026-12-18，Claude Opus 5.5）：写只在开着的命令给的把手上（OpenTables；系统层的命令经 ctx.openCommand 拿到），逐格记账那一条路（set 一批）；
//     不再拿元婴的写入口（AssetWriter）和通行证。读的一份（meshViewOf）照旧读元婴的读的面。两份都经下面的 BaseTable 看一张表，底座的代码不分是哪一份。
//     列的柄现拿现用（读出来的整列只保到这张表下一次加行）。
//   · 反过来查（点上的边、边上的角、点上的角、角属于哪张面）：写的一份问把手上绑在那一列上的反查（BoundReferrers），读的一份问元婴的反查（AssetReader.referrers）。
//   · 上岸表第 95 件（edited 2026-11-29 by Claude Fable 5.2）：corner.edge（这个角起头的那条边）是真相的第六列，进文件、进撤销记录；这里每个动作顺手写好。
//     读只有一条路：直接读表里的列，反查一律问元婴（原来「不在编辑态的只读 = 现算一份挂在这一次读上」那条路没有了；元婴不再有编辑态）。
//     开的时候不查：只对几何类型是 mesh 的定义开，真相六列、单位、圈、角的边、边由几何类型在每条命令之后和打开文件时查过（上岸表第 100 件，edited 2026-11-29 by Claude Opus 5.5；第 112 件之后改成每条命令之后）。
//     不建表：mesh 的定义从建出来那一条命令起真相六列就在（document.asset.add 照几何类型的登记建；上岸表第 112 件）。
//   · 前提各有一个主人（上岸表第 113 件，user 2026-11-30 定；ai-docs/talks/20261130-freeform-preconditions-one-owner-each.md）：
//       行活不活 = 外面递进来的命令层查、写和删由元婴的容器查、读不查；同一行给了两遍 = 命令层和容器（删行）；写进表的数是不是有限数 = 容器；
//       改完之后的拓扑（圈、角的边、边、一圈不少于三个点、一圈不经过同一个点两次、一对点一行边）= 每条命令之后的行号规矩和 mesh 规矩。
//     这里只留：个数对不上（每个点三个数、值和行数一样多）、列的规矩（六列只许底座写、列不在）、
//     交进来的边两头对不对得上、角是不是在这张面上 / 这条边上（叫的人给错了会把别处写乱）、防死循环。不满足就抛；命令里抛了，这一步跟着撤。
//   · 长度：接口收米，表里存微米（× 1e6）。
//   · 六列之外的列只在加行时照中层算好的值原样写（底座不解释）；胶水另有点名写列的口（glue.columns），算法拿不到。
import type { AssetReader, Guid, OpenTable, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import { cellFromNothing, type ColumnSpec } from "../../document-model/undo/index.ts";
import type { BaseDomain, Cell, Cells, MeshBase, OtherColumn, RingSlot } from "./base.ts";
import { editMeshOver, type EditMeshOptions } from "./edit-mesh-core.ts";
import type { EditMesh, JoinedFace, MeshComment, MeshView } from "./edit-mesh.ts";

import { MESH_ACTIVE_TABLE, MESH_GEOMETRY_TYPE, activeSelectionOf, geometryTypeName, type ActiveSelection } from "../../document-model/geometry-type/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格（上岸表第 97 件）
import { POINT_POSITION_UNIT, unitEntry } from "../../utilities/units/index.ts";

/** 这一列是不是真相六列里的（底座自己写，中层的规则不管、不继承、不许点名写）。有哪几列只在元婴的几何类型里说（上岸表第 99 件）：照 mesh 的登记问，这里不抄单子。 */
const GEOMETRY = ["point", "corner", "face", "edge"] as const;
const TRUTH_COLUMNS: ReadonlySet<string> = new Set(MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`));
const ownCol = (d: BaseDomain, name: string): boolean => TRUTH_COLUMNS.has(`${d}.${name}`);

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
  { name: "拆角", method: "separateCorners", done: true },
  { name: "拷贝边", method: "copyEdges", done: true },
  { name: "并点", method: "splicePoints", done: true },
  { name: "清没用的", method: "dropUnused", done: true },
].map((a) => Object.freeze(a)));

type Domain3 = "point" | "edge" | "face";
/** 胶水拿到的（算法拿不到）：写列的口、这条命令的账。 */
export interface MeshGlue {
  /** 开的是哪样东西。 */
  readonly asset: Guid;
  readonly columns: {
    /** 读值：这几行这一列现在的值；列不在 = null（上岸表第 127 件：格没有空着的，null 只剩这一种意思）。 */
    read(domain: Domain3, column: string, rows: readonly number[]): (number | null)[];
    /** 写值：点名写某一列（不走来历，照写）。六列不许走这里。
     *  spec = 这一列完整的声明（内置的列拿 lib/mesh/columns.ts 的；上岸表第 114 件），列不在、又要写的数里有不是默认值的 = 照它加（别的行填默认值）；
     *  列不在、要写的都是这一列的默认值 = 什么都不加（照 Blender：属性用到才建，没有 = 都是默认值）。 */
    write(domain: BaseDomain, spec: ColumnSpec, rows: readonly number[], values: readonly number[]): void;
  };
  /** Active Selection（上岸表第 126 件，2026-12-02；住处 = 定义上内置的表 active，声明在元婴的几何类型里）。
   *  get = 现在指着谁，没有 = null。set = 指过去（null = 清空）；表和那一行在建定义时就有，没有的这里补建；指着的行得是选中的（mesh 的规矩在这条命令之后查）。
   *  settle = 命令收尾（commands.ts 的 def 每条命令跑完叫一次，命令里不各写一遍）：指着的行这一条命令里没了、或者不再是选中的 → 清空。 */
  readonly active: { get(): ActiveSelection | null; set(to: ActiveSelection | null): void; settle(): void };
  /** 开引擎时递的夹住的面；free = 这一段里挪点不夹（命令收尾时把整块新几何翻到留的那一侧用：翻过去要穿过面）。
   *  place = 刚建出来的点第一次落位（copyRowsAcross 建的行先是默认值，也就是原点）：不是挪动，不夹；落在不留的那一侧归命令收尾（../ops/keep-side.ts）。
   *    size = 算这批位置时经手的数有多大（米；0 = 位置是照抄的、没算过）：坐标面那个坐标剩下的不到它的 ARRIVED 那么多 = 换算的舍入误差，写成恰好是 0。2026-12-30 */
  readonly clip: { readonly planes: readonly ClipPlane[]; free<T>(fn: () => T): T; place(rows: readonly number[], meters: ArrayLike<number>, size: number): void };
  /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。 */
  /** 命令做完那一下叫一次（commands.ts 的 def 叫，命令里不各写一遍）：开引擎时递了 correctFaceAttributes = 被挪过的 point 上的 corner 照位置重新取值（./edit-mesh-core.ts 的 finish）；没递 = 什么都不做。 */
  readonly faceAttributes: { correct(): void };
  readonly book: { born(domain: Domain3): number[]; /** 这条命令里几张面并成的、现在还活着的面，各是哪几块并成的（./edit-mesh.ts 的 JoinedFace）。命令做完那一下问。 */ joined(): readonly JoinedFace[]; readonly comments: readonly MeshComment[]; /** 这条命令里被夹在坐标面上的挪动有几下（ClipPlane；一个点挪两回算两下）。 */ clipped(): number };
}

/** 一条命令写一份 mesh 时手上的两样（元婴返工工单第 6 刀）：元婴的读的面、开着的命令给的把手（只绑着这条命令点名的那几样东西）。 */
export interface MeshTables { readonly reader: AssetReader; readonly tables: OpenTables }
/** 底座、胶水、抄到另一个定义看一张表的样子：读的一份（元婴的读的面）、写的一份（开着的命令的把手）照同一个样子交。
 *  有哪几列（columns）各问各的：读的一份问元婴的读的面，写的一份问把手（元婴返工工单第 10 刀）。 */
export interface BaseTable {
  readonly end: number;
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  /** 读：这一列现在的整列（只保到这张表下一次加行、加列）。没有这一列 = 抛。 */
  column(name: string): ArrayLike<number>;
  /** 写一批行：values 一行 width 个数，照 rows 的先后。读的一份 = 抛。 */
  set(name: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /** 加 count 行，交回行号（从 end 往后连着发）。 */
  addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
  removeRows(rows: ArrayLike<number>): void;
  addColumn(spec: ColumnSpec): void;
  /** 这张表的 column 那一列里指着 target 表第 row 行的那些行（照行号升序、不重），放进 out（先清空）。 */
  referrers(column: string, target: BaseDomain, row: number, out: number[]): void;
}
const sortUnique = (out: number[]): void => {
  out.sort((a, b) => a - b);
  let n = 0;
  for (let i = 0; i < out.length; i++) if (!i || out[i] !== out[i - 1]) out[n++] = out[i];
  out.length = n;
};
/** 读的一份：元婴的读的面上的一张表。写的口 = 抛。 */
function readTable(r: AssetReader, g: Guid, d: string): BaseTable | undefined {
  const t = r.table(g, d);
  if (!t) return undefined;
  const ro = (who: string): never => { throw new Error(`atoms.${who}: this mesh is read-only`); };
  return {
    get end() { return t.end; },
    alive: (x) => t.alive(x),
    columns: () => t.columns(),
    column: (name) => t.column(name),
    set: () => ro("set"), addRows: () => ro("addRows"), removeRows: () => ro("removeRows"), addColumn: () => ro("addColumn"),
    referrers(column, target, row, out) {
      out.length = 0;
      r.referrers(g, target, row, (dd, c, rr) => { if (dd === d && c === column) out.push(rr); });
      sortUnique(out);
    },
  };
}
/** 写的一份：开着的命令的把手上的一张表（逐格记账那一条路）。 */
function openTable(d: string, t: OpenTable): BaseTable {
  return {
    get end() { return t.end; },
    alive: (x) => t.alive(x),
    columns: () => t.columns(),
    column: (name) => t.column(name).data,
    set: (name, rows, values) => { t.column(name).setMany(rows, values); },
    addRows(count, values) { if (!count) return []; const first = t.addRows(count, values), out = new Array<number>(count); for (let i = 0; i < count; i++) out[i] = first + i; return out; },
    removeRows: (rows) => { t.removeRows(rows); },
    addColumn: (spec) => { t.addColumn(spec); },
    referrers(column, _target, row, out) {
      out.length = 0;
      const rv = t.column(column).referrers;
      if (!rv) throw new Error(`atoms: ${d}.${column} is not an index column`);
      for (let c = rv.first(row); c !== 0; c = rv.next(c)) out.push(rv.row(c));
      sortUnique(out);
    },
  };
}
/** 这样东西的这张表（没有 = undefined）：S 给了 = 写的一份，没给 = 读的一份。 */
export function meshTable(r: AssetReader, S: MeshTables | null, g: Guid, d: string): BaseTable | undefined {
  if (!S) return readTable(r, g, d);
  const t = S.tables.table(g, d);
  return t ? openTable(d, t) : undefined;
}

/** 开写在表上的底座（几何类型是 mesh 的定义）。S 不给 = 只读（写的口调了抛）。 */
function openTableBase(r: AssetReader, g: Guid, S: MeshTables | null): { readonly base: MeshBase; readonly tab: (d: BaseDomain) => BaseTable | undefined } {
  const tabs = new Map<BaseDomain, BaseTable | undefined>();
  const tab = (d: BaseDomain): BaseTable | undefined => {
    if (!tabs.has(d)) tabs.set(d, meshTable(r, S, g, d));
    return tabs.get(d);
  };
  /** 一米是多少格：照点的位置那一列自己写的单位查登记册（上岸表第 97 件；是登记过的长度由几何类型保证）；点表还没有 = 新建时会写的那个单位。 */
  let perMeter: number | null = null;
  const MICRO = (): number => (perMeter ??= tab("point") ? pointPositionPerMeterOf(r, g) : unitEntry(POINT_POSITION_UNIT)!.perSI);
  const must = (d: BaseDomain): BaseTable => { const t = tab(d); if (!t) throw new Error(`atoms: ${g} has no ${d} table`); return t; };
  const W = (who: string): void => { if (!S) throw new Error(`atoms.${who}: this mesh is read-only`); };
  /** 活不活：给叫的人问（pointAlive 一类）和「不是活的面 = 0」那一口用；底座自己读、写之前不拿它查（上岸表第 113 件）。 */
  const live = (d: BaseDomain, x: number): boolean => { const t = tab(d); return !!t && Number.isInteger(x) && x >= 0 && x < t.end && t.alive(x); };

  // 反查：from 表的 col 列里，指着 target 表第 row 行的那些行（照行号升序、不重）。写的一份问绑在那一列上的反查，读的一份问元婴（都在写的路上维护，写过之后马上问就是对的）。
  const who = (target: BaseDomain, row: number, from: BaseDomain, col: "point" | "edge" | "corner"): number[] => {
    const out: number[] = [];
    must(from).referrers(col, target, row, out);
    return out;
  };

  // 第 65 刀（加二，照 BMesh 最底下那一层）：建面、换圈时边一起交进来，底座不找、不等。
  //   一条命令当中可以暂时对不上的两种（不记单子，开发时名单每一下比）：角的那对点和它挂的边的两头不一致（挪了边的一头、还没换圈）；一对点两行边（点并完、边还没并）。
  const ED = () => must("edge"), CO = () => must("corner");
  /** 行号列的一格：−1（不指着任何一行）= null。 */
  const opt = (t: BaseTable, name: string, x: number): number | null => { const v = t.column(name)[x]; return v === -1 ? null : v; };
  const put = (t: BaseTable, name: string, x: number, v: number | null): void => { W("loops"); t.set(name, [x], [v ?? -1]); };
  const ends = (e: number): [number, number] => { const q = ED().column("point"); return [q[2 * e], q[2 * e + 1]]; };
  /** 和 e 走同一对点的别的活着的边行（except 里的不算）。 */
  const partners = (e: number, except?: ReadonlySet<number>): number[] => {
    const [a, b] = ends(e);
    return disk(a).filter((x) => x !== e && !except?.has(x) && (ends(x)[0] === a ? ends(x)[1] : ends(x)[0]) === b);
  };
  /** 交进来的边（加二）：两头正是 a、b（不分先后）；不对 = 抛（抛之前一格不写）。活不活不查（第 113 件：叫的人顺着表走出来的）。 */
  const checkEdge = (who: string, e: number, a: number, b: number): void => {
    const [u, v] = ends(e);
    if (!((u === a && v === b) || (u === b && v === a))) throw new Error(`atoms.${who}: edge ${e} goes between points ${u} and ${v}, not ${a} and ${b}`);
  };
  const slot = (e: number, p: number): number => { const [a, b] = ends(e); if (a === p) return 0; if (b === p) return 1; throw new Error(`atoms.loops: edge ${e} does not touch point ${p}`); };
  /** 点上的边 = 谁的 edge.point 指着这个点。 */
  const disk = (p: number): number[] => who("point", p, "edge", "point");
  /** 边上的角 = 谁的 corner.edge 指着这条边。 */
  const radial = (e: number): number[] => who("edge", e, "corner", "edge");
  const radialLink = (c: number, e: number): void => put(CO(), "edge", c, e);
  /** 角从它的边上摘下来。 */
  const detach = (c: number): void => { if (opt(CO(), "edge", c) !== null) put(CO(), "edge", c, null); };
  const cornerPointCol = (): ArrayLike<number> => CO().column("point");
  // 「缺的表当场建」（ensureTables）拿掉了（上岸表第 112 件，2026-11-30）：规矩挂在每条指令之后，mesh 的定义从建出来那一条命令起真相六列就在（document.asset.add 照几何类型的登记建）。
  // 读不查活不活（第 113 件，user 11-30「读死行不查 同意」）：体内的行号是命令层查过的、顺着表走出来的、这条命令自己加的；读错了写不坏文件（写的时候容器查、写完规矩查）。
  const col = (d: BaseDomain, name: string, x: number): number => must(d).column(name)[x];
  const cornerPoint = (c: number) => col("corner", "point", c);
  const cornerNext = (c: number) => col("corner", "next", c);
  const edgePoints = (e: number): readonly [number, number] => { const p = must("edge").column("point"); return [p[2 * e], p[2 * e + 1]]; };
  /** 点上的角 = 谁的 corner.point 指着这个点（照角自己的点算）。 */
  const cornersOfPoint = (p: number): number[] => who("point", p, "corner", "point");
  const edgesOfPoint = (p: number): number[] => disk(p).sort((a, b) => a - b);
  const ringOf = (f: number): number[] => { const first = col("face", "corner", f), nx = must("corner").column("next"), out = [first]; for (let c = nx[first]; c !== first; c = nx[c]) out.push(c); return out; };
  // 写的口不自己查行号（2026-11-28，user「元婴才是免疫系统的边界，然后命令层是边境」；edited by Claude Fable 5.2）：
  //   外面递来的行号命令那一层查过了；往死行里写、同一行删两遍由元婴的容器拦（先查后写）。在这里被拦 = 算法有毛病，照旧抛，这一步跟着撤。
  //   有限数也归容器（小数列只收有限数；第 113 件）。这里只查个数。
  const micro = (who: string, meters: ArrayLike<number>, n: number): number[] => {
    if (meters.length !== 3 * n) throw new Error(`atoms.${who}: ${meters.length} numbers for ${n} points`);
    const out = new Array<number>(3 * n);
    for (let i = 0; i < 3 * n; i++) out[i] = meters[i] * MICRO();
    return out;
  };
  // 继承规则读这一列自己的声明（上岸表第 114 件）；没带 = 这一列是这条命令里刚加、还没过规矩的（mesh 的规矩会拒），这里先抛。
  const others = (d: BaseDomain): OtherColumn[] => { const t = tab(d); return t ? t.columns().filter((c) => !ownCol(d, c.name)).map((c) => {
    if (!c.inheritance) throw new Error(`atoms: ${d}.${c.name} has no inheritance, so nothing says how its values are inherited`);
    return { name: c.name, width: c.tuple_size ?? 1, default: cellFromNothing(c), inheritance: c.inheritance };
  }) : []; };
  /** 加行：六列由底座给（没给的行号列 = −1），别的列照中层给的值，没给的列 = 默认值。先查完再写。 */
  const addRows = (d: BaseDomain, count: number, structural: Record<string, number[]>, cells: Cells | undefined, who: string): number[] => {
    if (!count) return [];
    W(who);
    const t = must(d), values: Record<string, number[]> = {};
    for (const c of t.columns()) {
      if (ownCol(d, c.name)) { const v = structural[c.name]; if (v) values[c.name] = v; continue; }
      const given = cells?.[c.name], w = c.tuple_size ?? 1;
      if (!given) continue;
      if (given.length !== count) throw new Error(`atoms.${who}: ${given.length} values of ${d}.${c.name} for ${count} new rows`);
      const flat = new Array<number>(count * w);
      given.forEach((v, i) => { for (let k = 0; k < w; k++) flat[i * w + k] = v[k]; });
      values[c.name] = flat;
    }
    for (const name of Object.keys(cells ?? {})) { if (!t.columns().some((c) => c.name === name)) throw new Error(`atoms.${who}: ${d} has no column ${name}`); if (ownCol(d, name)) throw new Error(`atoms.${who}: ${d}.${name} is written by the base itself`); }
    return t.addRows(count, values);
  };

  const base: MeshBase = {
    pointAlive: (p) => live("point", p), edgeAlive: (e) => live("edge", e), faceAlive: (f) => live("face", f), cornerAlive: (c) => live("corner", c),
    allPoints() { const t = tab("point"), out: number[] = []; if (t) for (let x = 0; x < t.end; x++) if (t.alive(x)) out.push(x); return out; },
    pointAt(p) { const pos = must("point").column("position"); return [pos[3 * p] / MICRO(), pos[3 * p + 1] / MICRO(), pos[3 * p + 2] / MICRO()]; },
    pointsAt(rows, out) {
      if (out.length < 3 * rows.length) throw new Error(`atoms.pointsAt: out has ${out.length} numbers for ${rows.length} points`);
      if (!rows.length) return;
      const pos = must("point").column("position");
      for (let i = 0; i < rows.length; i++) { const p = rows[i]; out[3 * i] = pos[3 * p] / MICRO(); out[3 * i + 1] = pos[3 * p + 1] / MICRO(); out[3 * i + 2] = pos[3 * p + 2] / MICRO(); }
    },
    edgePoints, cornerPoint, cornerNext,
    cornerFace(c) {   // 顺着圈走，走到某张面的第一个角（面表里有一格指着它）
      const nx = must("corner").column("next"), cap = must("corner").end;
      for (let x = c, k = 0; k <= cap; x = nx[x], k++) { const fs = who("corner", x, "face", "corner"); if (fs.length) return fs[0]; }
      throw new Error(`atoms.cornerFace: the ring of corner ${c} reaches no face`);
    },
    faceCorner: (f) => col("face", "corner", f),
    ringPointsInto(f, out) {   // 直接拿角表的几列走圈（第六十一刀丙）：不逐个角查活不活、不开数组；圈比角表还长 = 表坏了，抛
      if (!live("face", f)) return 0;
      const C = must("corner"), nx = C.column("next"), cp = C.column("point"), first = must("face").column("corner")[f], cap = C.end;
      let m = 0;
      for (let c = first; ; ) { if (m < out.length) out[m] = cp[c]; m++; c = nx[c]; if (c === first) break; if (m > cap) throw new Error(`atoms.ringPointsInto: face ${f} does not close`); }
      return m;
    },
    cornersOfPoint, edgesOfPoint,
    cornerEdge(c) { return opt(CO(), "edge", c) ?? -1; },
    edgeCorners(e) { return radial(e).sort((a, b) => a - b); },

    addPoints(meters, cells) {
      const n = meters.length / 3;
      if (!Number.isInteger(n)) throw new Error(`atoms.addPoints: ${meters.length} numbers is not x y z groups`);
      const pos = micro("addPoints", meters, n);
      if (!n) return [];
      return addRows("point", n, { position: pos }, cells, "addPoints");
    },
    movePoints(rows, meters) {
      const pos = micro("movePoints", meters, rows.length);
      if (rows.length) { W("movePoints"); must("point").set("position", rows, pos); }
    },
    addEdges(pairs, cells) {   // 自己连自己、一对点两行边归 mesh 规矩（每条命令之后查；第 113 件）
      if (!pairs.length) return [];
      const pts: number[] = [];
      for (const [a, b] of pairs) pts.push(a, b);
      return addRows("edge", pairs.length, { point: pts }, cells, "addEdges");
    },
    setEdgeEnd(e, end, to) {
      const q = edgePoints(e), now: [number, number] = [q[0], q[1]];
      now[end] = to;   // 换成自己连自己归 mesh 规矩（第 113 件）
      // 加二：只改这一头，不碰走它的角（角挂在哪条边上不变；叫的人接着换圈）。换过去的那对点上已经有边行 = 一条命令当中暂时两行，不记单子
      W("setEdgeEnd"); must("edge").set("point", [e], now);
    },
    addFaces(rings, edgeRows, faceCells, cornerCells) {
      if (edgeRows.length !== rings.length) throw new Error(`atoms.buildFaces: ${edgeRows.length} edge lists for ${rings.length} rings`);
      rings.forEach((ring, i) => {
        // 一圈少于三个点、经过同一个点两次归 mesh 规矩（第 113 件，照 Blender 的 mesh_validate）
        if (edgeRows[i].length !== ring.length) throw new Error(`atoms.buildFaces: ${edgeRows[i].length} edges for a ring of ${ring.length} points`);
        ring.forEach((p, j) => checkEdge("buildFaces", edgeRows[i][j], p, ring[(j + 1) % ring.length]));
      });
      if (!rings.length) return { faces: [], corners: [] };
      const faces = addRows("face", rings.length, {}, faceCells, "buildFaces");
      const cp: number[] = [];
      rings.forEach((ring) => { for (const p of ring) cp.push(p); });
      const corners = addRows("corner", cp.length, { point: cp }, cornerCells, "buildFaces");
      const next: number[] = [], first: number[] = [], perFace: number[][] = [];
      let at = 0;
      rings.forEach((ring) => {
        const cs = corners.slice(at, at + ring.length); at += ring.length;
        perFace.push(cs);
        cs.forEach((c, j) => next.push(cs[(j + 1) % cs.length]));
        first.push(cs[0]);
      });
      W("buildFaces");
      must("corner").set("next", corners, next);
      must("face").set("corner", faces, first);
      perFace.forEach((cs, i) => cs.forEach((c, j) => radialLink(c, edgeRows[i][j])));
      return { faces, corners: perFace };
    },
    setRing(f, slots, edgeRows, cells, absorb = []) {
      // 少于三个角、经过同一个点两次、点不是活的归 mesh 规矩和行号规矩；吞掉的面给两遍、同一个角用两遍由容器（删行）和规矩（圈）拦（第 113 件）
      const old = [...ringOf(f), ...absorb.flatMap((g) => ringOf(g))], mine = new Set(old), used = new Set<number>(), pts: number[] = [];
      const cp = must("corner").column("point");
      for (const s of slots) {
        const c = "keep" in s ? s.keep : "move" in s ? s.move : -1;
        if (c >= 0) { if (!mine.has(c)) throw new Error(`atoms.setRing: corner ${c} is not on face ${f}`); used.add(c); }
        pts.push("keep" in s ? cp[s.keep] : "move" in s ? s.to : s.add);
      }
      if (edgeRows.length !== slots.length) throw new Error(`atoms.setRing: ${edgeRows.length} edges for a ring of ${slots.length} corners`);
      pts.forEach((p, j) => checkEdge("setRing", edgeRows[j], p, pts[(j + 1) % pts.length]));
      const adds = slots.filter((s): s is { readonly add: number } => "add" in s);
      if (cells) for (const v of Object.values(cells)) if (v.length !== adds.length) throw new Error(`atoms.setRing: ${v.length} values for ${adds.length} new corners`);
      W("setRing"); const gone = old.filter((c) => !used.has(c));
      for (const c of old) detach(c);   // 这几张面上的角先都从圈里拿出来，环写好了再挂
      const fresh = addRows("corner", adds.length, { point: adds.map((s) => s.add) }, cells, "setRing");
      let k = 0;
      const ring = slots.map((s) => ("keep" in s ? s.keep : "move" in s ? s.move : fresh[k++]));
      const moved = slots.filter((s): s is { readonly move: number; readonly to: number } => "move" in s);
      if (moved.length) must("corner").set("point", moved.map((s) => s.move), moved.map((s) => s.to));
      if (gone.length) must("corner").removeRows(gone);
      if (absorb.length) must("face").removeRows(absorb);
      const nx = ring.map((_, j) => ring[(j + 1) % ring.length]);
      must("corner").set("next", ring, nx);
      must("face").set("corner", [f], [ring[0]]);
      ring.forEach((c, j) => radialLink(c, edgeRows[j]));
      return ring;
    },
    deleteFaces(rows) {
      if (!rows.length) return;
      const cs: number[] = [];
      for (const f of rows) cs.push(...ringOf(f));
      W("deleteFaces");
      for (const c of cs) detach(c);
      must("face").removeRows(rows);
      if (cs.length) must("corner").removeRows(cs);
    },
    deleteEdges(rows) {
      if (!rows.length) return;
      const gone = new Set(rows), moved: [number, number][] = [];
      W("deleteEdges");
      // 走要删的边的角挪到同一对点上剩下的那行边；没有剩下的 = 角留着没有边，归 mesh 规矩拒（「还有面走这对点」；第 113 件）
      for (const e of rows) { const keep = partners(e, gone)[0]; for (const c of radial(e)) { detach(c); if (keep !== undefined) moved.push([c, keep]); } }
      must("edge").removeRows(rows);
      for (const [c, keep] of moved) radialLink(c, keep);
    },
    deletePoints(rows) {   // 还有角或边指着它归行号规矩（第 113 件）
      if (rows.length) { W("deletePoints"); must("point").removeRows(rows); }
    },
    splicePoints(from, into) {   // 第 65 刀（加二）：BMesh 的 BM_vert_splice（Blender 那边 from 当场删掉；这里留给叫的人删，照定义稿）
      if (from === into) throw new Error(`atoms.splicePoints: point ${from} into itself`);
      // 两点之间有边（并完成了自己连自己）归 mesh 规矩（第 113 件）
      W("splicePoints"); const cs = cornersOfPoint(from), es = disk(from);
      for (const e of es) { const k = slot(e, from), q = ends(e); q[k] = into; must("edge").set("point", [e], q); }
      if (cs.length) must("corner").set("point", cs, cs.map(() => into));
    },
    copyEdge(e, cells) {   // 2026-11-28（Claude Opus 5.5，区域插入）：BM_edge_create(e->v1, e->v2, e, NOP)——同一对点再加一行，一个角都不挪（命令当中允许两行）
      const [a, b] = ends(e);
      return addRows("edge", 1, { point: [a, b] }, cells, "copyEdges")[0];
    },
    separateEdge(e, c, cells) {   // 第 65 刀：bmesh_kernel_edge_separate（新边、把这个角摘过去；末尾两句断言照抄成检查）
      const rs = radial(e);
      if (!rs.includes(c)) throw new Error(`atoms.separateEdges: corner ${c} is not on edge ${e}`);
      if (rs.length < 2) throw new Error(`atoms.separateEdges: edge ${e} has only one corner; nothing to separate it from`);
      const [a, b] = ends(e);
      const [ne] = addRows("edge", 1, { point: [a, b] }, cells, "separateEdges");
      detach(c); radialLink(c, ne);
      if (radial(e).length !== rs.length - 1 || radial(ne).length !== 1) throw new Error(`atoms.separateEdges: edge ${e} / ${ne} did not end up with ${rs.length - 1} / 1 corners`);
      return ne;
    },
    separatePoint(p, edges, corners, cells) {   // 第 65 刀：bmesh_kernel_vert_separate 里一把扇子挪到新点那一段
      const cp = cornerPointCol();
      for (const e of edges) { if (!ends(e).includes(p)) throw new Error(`atoms.separatePoints: edge ${e} does not touch point ${p}`); }
      for (const c of corners) { if (cp[c] !== p) throw new Error(`atoms.separatePoints: corner ${c} is not on point ${p}`); }
      const pos = must("point").column("position");
      const [q] = addRows("point", 1, { position: [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]] }, cells, "separatePoints");
      W("separatePoints");
      for (const e of edges) { const k = slot(e, p), now = ends(e); now[k] = q; must("edge").set("point", [e], now); }
      if (corners.length) must("corner").set("point", corners, corners.map(() => q));
      return q;
    },
    spliceEdges(from, into) {   // 第 65 刀（加二）：BMesh 的 BM_edge_splice
      if (from === into) throw new Error(`atoms.spliceEdges: edge ${from} into itself`);
      const [a, b] = ends(from);
      checkEdge("spliceEdges", into, a, b);
      W("spliceEdges");
      for (const c of radial(from)) { detach(c); radialLink(c, into); }
      must("edge").removeRows([from]);
    },

    columnsOf: others,
    readCells(d, column, rows) {
      const t = tab(d), spec = t?.columns().find((c) => c.name === column);
      if (!t || !spec) throw new Error(`atoms.readCells: ${d} has no column ${column}`);
      const w = spec.tuple_size ?? 1, data = t.column(column), dflt = cellFromNothing(spec);
      return rows.map((r): Cell => Array.from({ length: w }, (_, k) => (Number.isInteger(r) && r >= 0 && r < t.end ? data[r * w + k] : dflt[k])));
    },
    writeCells(d, column, rows, cells) {
      if (ownCol(d, column)) throw new Error(`atoms.writeCells: ${d}.${column} is one of the six columns`);
      if (cells.length !== rows.length) throw new Error(`atoms.writeCells: ${cells.length} values for ${rows.length} rows`);
      const t = must(d), spec = t.columns().find((c) => c.name === column);
      if (!spec) throw new Error(`atoms.writeCells: ${d} has no column ${column}`);
      const w = spec.tuple_size ?? 1, setR: number[] = [], setV: number[] = [];
      cells.forEach((v, i) => {
        if (v.length !== w) throw new Error(`atoms.writeCells: ${v.length} numbers for a column ${w} wide`);
        setR.push(rows[i]); setV.push(...v);
      });
      W("writeCells");
      if (setR.length) t.set(column, setR, setV);
    },
  };
  return { base, tab };
}

/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；几何类型不是 mesh = null。 */
export function meshViewOf(r: AssetReader, g: Guid): MeshView | null {
  if (geometryTypeName(r, g) !== MESH_GEOMETRY_TYPE.name) return null;
  return editMeshOver(openTableBase(r, g, null).base, "meshView").mesh;
}

/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
/** 夹住（Blender 镜像修改器的 Clipping；2026-12-08，考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第三节的 R1、R3）：这样东西自己坐标架的一个坐标面（第 axis 个坐标是 0）。
 *  开引擎时递了几个面，这一条命令里每一下挪点（movePoints：算法直接挪的、焊点落位的）照两条办，别的原样：
 *    · 挪之前就在面上的点（那个坐标恰好是 0）留在面上（那个坐标还是 0，沿着面照常滑）；
 *    · 挪完到了面的另一侧的点停在面上（那个坐标写成 0）；
 *    · 挪完落在面上、只差这一下挪动自己的舍入误差的点（那个坐标剩下的不到挪之前的十亿分之一：吸附到面上的点、边时，世界和这一层的坐标来回换算留下的 1e-17 这种数）写成恰好是 0。
 *      这一条是比例，不是距离：从一米外挪到离面一微米的点照样不算在面上；它只认「这一下是照着面上去的」。
 *  在不在面上 = 恰好是 0，没有容差。新加的点（addPoints）、抄进来的点第一次落位（MeshGlue 的 clip.place）不管；拷贝出来的点落在原来的位置上，之后再挪就照上面两条。
 *  这几个面从哪来引擎不知道（总接线递给登记命令的那一层）。 */
export interface ClipPlane {
  readonly axis: 0 | 1 | 2;
  /** 留哪一侧（2026-12-09，修改器收尾，试行）：1 = 这个坐标是正的那一侧，−1 = 负的那一侧；没有 = 不分。
   *  给了的：这一条命令新造的几何落到另一侧，命令收尾时照 ../ops/keep-side.ts 办（整块在另一侧 = 翻过来；跨着面 = 沿面切开、清掉另一侧）。 */
  readonly keep?: 1 | -1;
}
/** 「这一下是照着面上去的」：挪完那个坐标剩下的不到挪之前的这么多分之一（没有单位的比例；双精度来回换算的误差在 1e-15 上下，人手拖出来的在 1e-4 以上）。 */
const ARRIVED = 1e-9;
function clipping(b: MeshBase, planes: readonly ClipPlane[], count: { n: number; off: boolean }): MeshBase {
  const movePoints: MeshBase["movePoints"] = (rows, meters) => {
    if (!rows.length || count.off) { b.movePoints(rows, meters); return; }
    const before = new Float64Array(3 * rows.length), to = Array.from(meters);
    b.pointsAt(rows, before);
    for (let i = 0; i < rows.length; i++) {
      let hit = false;
      for (const { axis } of planes) {
        const o = 3 * i + axis, was = before[o], now = to[o];
        if (now !== 0 && (was === 0 || (was > 0 ? now < 0 : now > 0) || Math.abs(now) <= ARRIVED * Math.abs(was))) { to[o] = 0; hit = true; }
      }
      if (hit) count.n++;
    }
    b.movePoints(rows, to);
  };
  return Object.assign(Object.create(b) as MeshBase, { movePoints });
}

/** 开一份写的（开着的命令里，S = 那一段的读的面和把手；g 得是点名的那几样之一）。 */
export function openEditMesh(S: MeshTables, g: Guid, clip: readonly ClipPlane[] = [], options: EditMeshOptions = {}): { readonly kind: "ok"; readonly mesh: EditMesh; readonly glue: MeshGlue } | { readonly kind: "unreadable"; readonly detail: string } {
  const w = S.reader;
  // 上岸表第 99 件：只改几何类型是 mesh 的定义（问元婴里的几何类型）；别的类型、unknown_type = 不开
  const type = geometryTypeName(w, g);
  if (type !== MESH_GEOMETRY_TYPE.name) return { kind: "unreadable", detail: `its geometry type is ${JSON.stringify(type)}, not ${MESH_GEOMETRY_TYPE.name}` };
  const o = openTableBase(w, g, S);
  const startEnd = { point: o.tab("point")?.end ?? 0, edge: o.tab("edge")?.end ?? 0, face: o.tab("face")?.end ?? 0 };
  const clipped = { n: 0, off: false };
  const { mesh, comments, finish, joinedFaces } = editMeshOver(clip.length ? clipping(o.base, clip, clipped) : o.base, "atoms", options);
  const t = (d: BaseDomain) => o.tab(d);
  // 胶水的读、写不查活不活（第 113 件）：行号是命令层查过的、或者这条命令的账（book.born）给的；写到容器的格由容器查。有限数也归容器。
  const write: MeshGlue["columns"]["write"] = (domain, declared, rows, values) => {
    const column = declared.name;
    if (ownCol(domain, column)) throw new Error(`atoms.writeValues: ${domain}.${column} is one of the six columns; only the atoms write it`);
    if (domain === "corner") throw new Error("atoms.writeValues: corners are not done yet");
    if (values.length !== rows.length) throw new Error(`atoms.writeValues: ${values.length} values for ${rows.length} rows`);
    const tb = t(domain)!, spec = tb.columns().find((c) => c.name === column);
    const col = spec ? tb.column(column) : null, dflt = cellFromNothing(declared)[0];
    const setR: number[] = [], setV: number[] = [];
    rows.forEach((r, i) => {
      const v = values[i], now = col ? col[r] : dflt;   // 列不在 = 都是默认值
      if (now === v) return;
      setR.push(r); setV.push(v);
    });
    if (setR.length && !spec) tb.addColumn(declared);
    if (setR.length) tb.set(column, setR, setV);
  };
  const read: MeshGlue["columns"]["read"] = (domain, column, rows) => {
    const tb = t(domain)!, spec = tb.columns().find((c) => c.name === column);
    if (!spec) return rows.map(() => null);
    const col = tb.column(column);
    return rows.map((r) => col[r]);
  };
  const ACTIVE = MESH_ACTIVE_TABLE.domain;
  const activeTable = (): BaseTable | undefined => meshTable(w, S, g, ACTIVE);
  const activeRow = (): { readonly tb: BaseTable; readonly row: number } | null => {
    const tb = activeTable();
    if (tb) for (let r = 0; r < tb.end; r++) if (tb.alive(r)) return { tb, row: r };
    return null;
  };
  const setActive = (to: ActiveSelection | null): void => {
    const now = activeSelectionOf(w, g);
    if (to === null) { if (now) { const a = activeRow()!; a.tb.set(now.domain, [a.row], [-1]); } return; }
    if (now && now.domain === to.domain && now.row === to.row) return;
    let tb = activeTable();
    if (!tb) { S.tables.addTable(g, ACTIVE, MESH_ACTIVE_TABLE.columns); tb = activeTable()!; }
    else for (const spec of MESH_ACTIVE_TABLE.columns) if (!tb.columns().some((c) => c.name === spec.name)) tb.addColumn(spec);
    const a = activeRow() ?? { tb, row: tb.addRows(1)[0] };
    if (now && now.domain !== to.domain) a.tb.set(now.domain, [a.row], [-1]);
    a.tb.set(to.domain, [a.row], [to.row]);
  };
  const settleActive = (): void => {
    const now = activeSelectionOf(w, g);
    if (!now) return;
    const tb = t(now.domain), alive = !!tb && now.row >= 0 && now.row < tb.end && tb.alive(now.row);
    if (!alive || read(now.domain, "selected", [now.row])[0] !== 1) setActive(null);
  };
  const glue: MeshGlue = {
    asset: g,
    columns: { read, write },
    active: { get: () => activeSelectionOf(w, g), set: setActive, settle: settleActive },
    book: { born: (d) => { const tb = t(d), out: number[] = []; if (tb) for (let x = startEnd[d]; x < tb.end; x++) if (tb.alive(x)) out.push(x); return out; }, comments, clipped: () => clipped.n, joined: joinedFaces },
    faceAttributes: { correct: finish },
    clip: { planes: clip, free<T>(fn: () => T): T { const was = clipped.off; clipped.off = true; try { return fn(); } finally { clipped.off = was; } },
      place(rows, meters, size) {
        const to = Float64Array.from(meters);
        for (const { axis } of clip) for (let i = 0; i < rows.length; i++) if (Math.abs(to[3 * i + axis]) <= ARRIVED * size) to[3 * i + axis] = 0;
        glue.clip.free(() => mesh.movePoints(rows, to));
      } },
  };
  return { kind: "ok", mesh, glue };
}

// ---- 抄到另一个定义（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2；mesh.duplicate 的 dest，对着 Blender 的 bmo_duplicate 的 dest）----
// 两份 mesh 的表之间照数抄，不经中层的来历和继承规则：抄过去的是原样的一份，不是「照着长出来的」。规矩：
//   · 行：给的点、边、面（哪些跟着走由叫的人算好，ops/duplicate.ts 的 duplicateClosure），加上这些面的一圈角。新行接在目标的表的末尾，先后 = 给的先后（角照面的先后、一圈的先后）。
//   · 行号列（type = index）：指着点 / 边 / 面 / 角的，照「老行 → 新行」改；指着没有一起抄过去的行、指着别的东西的 = −1。真相六列里五列都是行号列，走的是同一条。
//   · 别的列照数抄。源有、目标没有的列：目标加上这一列，声明照抄（连继承规则和带着的键），目标原来的行是默认值。目标有、源没有的列：新行是默认值。
//   · 同一张表上同名、声明对不上（种类、宽度、存法、指着谁、单位、枚举的名字）= 一格不写，交回是哪一列（不替人换算）。
//   · 点的位置这里不写（新行先是默认值）：位置有单位、还要乘两层之间的矩阵，由叫的人经目标那一份的 clip.place 写（米）。
//   · 选区、Active Selection 不在这里管（select 列照数抄过去，叫的人接着改）。
// 源和目标是同一个定义也行（同一个定义摆了两份，从一份抄到另一份）：先全读、再写。
const sameColumn = (a: ColumnSpec, b: ColumnSpec, unit: boolean): boolean =>
  a.type === b.type && (a.tuple_size ?? 1) === (b.tuple_size ?? 1) && a.store === b.store && a.of === b.of && (!unit || a.unit === b.unit) && JSON.stringify(a.names ?? null) === JSON.stringify(b.names ?? null);
export type CopiedAcross = { readonly kind: "ok"; readonly points: number[]; readonly edges: number[]; readonly faces: number[] } | { readonly kind: "columnMismatch"; readonly table: BaseDomain; readonly column: string };
export function copyRowsAcross(M: MeshTables, src: Guid, dst: Guid, picked: { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] }): CopiedAcross {
  const DOMAINS: readonly BaseDomain[] = ["point", "edge", "face", "corner"];
  const tableOf = (g: Guid, d: BaseDomain): BaseTable => { const t = meshTable(M.reader, M, g, d); if (!t) throw new Error(`copyRowsAcross: ${g} has no ${d} table`); return t; };
  const S = Object.fromEntries(DOMAINS.map((d) => [d, tableOf(src, d)])) as Record<BaseDomain, BaseTable>;
  const D = Object.fromEntries(DOMAINS.map((d) => [d, tableOf(dst, d)])) as Record<BaseDomain, BaseTable>;
  // 这些面的一圈角
  const corners: number[] = [], first = S.face.column("corner"), next = S.corner.column("next"), cap = S.corner.end;
  for (const f of picked.faces) { let k = 0; for (let c = first[f]; ; ) { corners.push(c); c = next[c]; if (c === first[f]) break; if (++k > cap) throw new Error(`copyRowsAcross: face ${f} of ${src} does not close`); } }
  const rows: Record<BaseDomain, readonly number[]> = { point: picked.points, edge: picked.edges, face: picked.faces, corner: corners };
  // 先查、先读（一格都还没写）
  const plan: { d: BaseDomain; spec: ColumnSpec; add: boolean; values: number[] }[] = [];
  for (const d of DOMAINS) {
    if (!rows[d].length) continue;
    const have = new Map(D[d].columns().map((c) => [c.name, c] as const));
    for (const spec of S[d].columns()) {
      const position = d === "point" && spec.name === "position", there = have.get(spec.name);
      if (there && !sameColumn(spec, there, !position)) return { kind: "columnMismatch", table: d, column: spec.name };
      if (position) continue;
      const wd = spec.tuple_size ?? 1, data = S[d].column(spec.name), values = new Array<number>(rows[d].length * wd);
      rows[d].forEach((r, i) => { for (let k = 0; k < wd; k++) values[i * wd + k] = data[r * wd + k]; });
      plan.push({ d, spec, add: !there, values });
    }
  }
  // 写：加列、加行、照对照改行号、写值
  for (const x of plan) if (x.add) D[x.d].addColumn(x.spec);
  const born = {} as Record<BaseDomain, number[]>, map = {} as Record<BaseDomain, Map<number, number>>;
  for (const d of DOMAINS) { born[d] = rows[d].length ? D[d].addRows(rows[d].length) : []; map[d] = new Map(rows[d].map((r, i) => [r, born[d][i]] as const)); }
  for (const x of plan) {
    if (x.spec.type === "index") { const m = (DOMAINS as readonly string[]).includes(x.spec.of!) ? map[x.spec.of as BaseDomain] : null; for (let i = 0; i < x.values.length; i++) x.values[i] = m?.get(x.values[i]) ?? -1; }
    D[x.d].set(x.spec.name, born[x.d], x.values);
  }
  return { kind: "ok", points: born.point, edges: born.edge, faces: born.face };
}
