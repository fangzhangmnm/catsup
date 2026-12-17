// src/document-model/geometry-type/mesh.ts —— 几何类型 mesh（多边形网格）：真相六列，和「表和表之间怎么连」的三条规矩（上岸表第 99 件）。
// created 2026-11-29 by Claude Fable 5.2。设计稿 ai-docs/20261129-geometry-type-layer-proposal.md 第三节。
// 真相六列：point.position（长度）、corner.point → point、corner.next → corner、corner.edge → edge、face.corner → corner（这张面的第一个角）、edge.point → point（宽 2）。
// 规矩（user 11-29 定的；一条命令当中暂时不成立没关系，查的是每条命令之后和打开文件时——挂在每条指令之后是 user 2026-11-30 定的，上岸表第 112 件）：
//   圈：每张面从第一个角顺着 next 走回起点；每个活着的角正好在一张面的圈上。（没有第一个角的面 = 没有角的面，许。）
//   角的边：每个活着的角指着一条活着的边，边的两头正是这个角的点和下一个角的点。
//   边：每条活着的边有两头，两头是两个不同的活着的点；一对点最多一行边。
//   一圈的点（上岸表第 113 件，user 2026-11-30「所以照 Blender，这两条加进 mesh 规矩 可以」）：一圈至少三个角；一圈不经过同一个点两次。
//     出处 = Blender source/blender/blenkernel/intern/mesh_validate.cc（「Face {} has invalid size {}」、find_faces_duplicate_verts「Face {} has duplicate vertex {}」）。
//     「一张面里同一条边出现两次」不另立：有了「同一个点不出现两次」和「一对点只有一行边」就不可能。
//   列的继承规则（上岸表第 114 件，user 2026-11-30：「只对自由建模」）：四张表上除了真相六列，每一列的声明都带 inheritance（并成一行、凭空长出来时怎么取）；
//     没带 = 毛病。整份查过一遍四张表的列；只查碰过的行时只看这一步新加的列（列的声明建了就不改）。别的几何类型不要求。
//   Active Selection（上岸表第 126 件，user 2026-12-02 定的住处：「定义上加一张只有一行的表，三列行号列（各指着点、边、面），最多一格有值」）：
//     表 active，三列 point / edge / face（行号列）。没有这张表、有一行而三格都是 −1 = 没有 Active Selection。
//     建定义时就带着这张表和那一行（格都是 −1）：之后设、清都只是写格，不算改过、修改锁放行得了；加表、加行做不到这两样（tool-base 测试 ③「锁着时能选」照出来的）。
//     三条：这张表最多一行活着；那一行最多一格有值；有值的那一格指着的行是选中的（照 Blender：BKE_mesh_mselect_validate，选择清单里的每一项都是选中的）。
//     「指着活着的行」归工件自带的规矩 index。只在 active 表动过、或者点、边、面三张表的 selected 列动过时查；查的是一行一格。
// 不管：面积是零、没人用的点、点的位置合不合理、流形不流形（归自由建模）。
// 两种查法：
//   整份查（change = null）：过一遍四张表，不问行号反查。
//   只查碰过的行：从这一步写过、加过的边、角、面的行出发；「谁指着这一行」问元婴的行号反查（AssetReader.referrers）。四张表里有整张加上、拿掉的 = 整份查。
//     圈的那一条怎么只看碰过的行就够：next 在活着的角上是「每个角正好一个下一个」；只要这一步写过、加过的角的下一个没有第二个角也指着，
//     活着的角就各自落在一个圈上（有限个角上的单射）。圈变了的一定含这一步写过或者加过的角；面这一头，加的面、删的面（删掉的行号到落定填洞之前留着，数也留着）从它的第一个角查那一圈。
//     （上岸表第 112 件之后）已有的一张面的「第一个角」被改写到别的圈上、原来那一圈还活着：规矩的口给旧值（before），从原来的第一个角再查那一圈；没给 before 才整份查。下面一句是之前的做法：
//     查不到的只有一种：已有的一张面的「第一个角」被改写到别的圈上，原来那一圈还活着——规矩的口不给旧值，找不到原来那一圈。所以这一步只要可能改写了已有的面的第一个角，就整份查。
// 不抛（数不对、行号指着不在的行都当毛病说）；不写。只 import 类型。
import type { AssetChange, AssetReader, CellsBefore, Guid } from "../asset-workpiece/index.ts";
import { version } from "../../backward-compatibility/index.ts";
import type { ArrayTable, ColumnInheritance, ColumnSpec, ColumnType, ReadonlyNumbers, TableChanges } from "../undo/index.ts";
import type { GeometryTypeEntry, TruthColumn } from "./index.ts";
import { POINT_POSITION_UNIT } from "../../utilities/units/index.ts";

export type MeshDomain = "point" | "corner" | "face" | "edge";
const DOMAINS: readonly MeshDomain[] = Object.freeze(["point", "corner", "face", "edge"] as const);

/** 角的 edge 照别的真相列恢复（user 2026-12-04：这一列丢了由程序恢复）。规矩「角的边」= 角指着的边的两头正是这个角的点和下一个角的点，规矩「边」= 一对点最多一行边，
 *  所以有了角的 point、next 和边的 point，每个角的边只有一个答案。找不到那条边的角填 −1（进门之后「角的边」那条规矩照旧查，会点出来）。
 *  反过来不行：不在任何面上的边，两头从角推不回来，所以边的 point 是必须有的那一列。数还没有人查过：行号不在范围里的当成找不到。 */
function restoreCornerEdge(read: (domain: string, column: string) => ArrayLike<number> | null, rows: (domain: string) => number): number[] | null {
  const cp = read("corner", "point"), cn = read("corner", "next"), ep = read("edge", "point");
  const nC = rows("corner"), nE = rows("edge"), nP = rows("point");
  if (!cp || !cn || !ep || cp.length !== nC || cn.length !== nC || ep.length !== 2 * nE) return null;
  const point = (p: number): boolean => Number.isInteger(p) && p >= 0 && p < nP;
  const key = (a: number, b: number): number => (a < b ? a * nP + b : b * nP + a);
  const edgeOf = new Map<number, number>();
  for (let e = 0; e < nE; e++) {
    const a = ep[2 * e], b = ep[2 * e + 1];
    if (point(a) && point(b) && !edgeOf.has(key(a, b))) edgeOf.set(key(a, b), e);
  }
  const out = new Array<number>(nC).fill(-1);
  for (let c = 0; c < nC; c++) {
    const n = cn[c];
    if (!Number.isInteger(n) || n < 0 || n >= nC) continue;
    const p = cp[c], q = cp[n];
    if (point(p) && point(q)) out[c] = edgeOf.get(key(p, q)) ?? -1;
  }
  return out;
}
// 六列都是内核（在的时候元婴照规矩查）。必须有的是五列；角的 edge 推得回来，不是必须有的（restore）。user 2026-12-04：「可以没有，但是有了一定得对，算内核」「内核和必须有是两个正交的概念」。
const TRUTH: readonly TruthColumn[] = Object.freeze([
  Object.freeze({ domain: "point", column: "position", type: "float_with_unit", tuple_size: 3, quantity: "length", newUnit: POINT_POSITION_UNIT, default_value: [0, 0, 0] } as const),
  Object.freeze({ domain: "corner", column: "point", type: "index", tuple_size: 1, of: "point", default_value: [-1] } as const),
  Object.freeze({ domain: "corner", column: "next", type: "index", tuple_size: 1, of: "corner", default_value: [-1] } as const),
  Object.freeze({ domain: "corner", column: "edge", type: "index", tuple_size: 1, of: "edge", default_value: [-1], restore: restoreCornerEdge } as const),
  Object.freeze({ domain: "face", column: "corner", type: "index", tuple_size: 1, of: "corner", default_value: [-1] } as const),
  Object.freeze({ domain: "edge", column: "point", type: "index", tuple_size: 2, of: "point", default_value: [-1, -1] } as const),
]);

// 内置列（上岸表第 114 件，user 2026-11-30：声明放进几何类型的登记）。继承规则和原来 src/freeform/kernel/provenance.ts 那张表一样
//   （第 115 件 user 同日选了不简化）：并成一条时和 Blender 4.5 焊点、溶解点一致——BM_elem_flag_merge_ex：选中、接缝、平滑「有一个就算」，藏「都有才算」；
//   Blender 的棱 = 不平滑，所以棱「都有才算」。平滑、auxiliary 是本仓自己的列（2026-12-14 平滑工单第 1 刀：soft 拿掉、意思并进平滑，老文件里的 soft 列当成不认识的列原样带着）。材质槽凭空挨着长出来时跟旁边。选中并的时候不一样不说（统筹 11-27）。
const builtin = (name: string, type: "bool" | "generic_int", merge: "all" | "any" | "first", grown: "default_value" | "neighbour", differ: "say" | "quiet"): ColumnSpec =>
  Object.freeze({ name, type, inheritance: Object.freeze({ merge, grown, differ, interpolation: "nearest" as const }), default_value: Object.freeze([0]) });   // 内置列都是离散的：夹在几个之间 = 取占得最多的（绘制工单第 3 刀）
/** 内置列的声明，按名字（自由建模照名字拿；别的系统经 builtinColumnOf 按几何类型问）。 */
export const MESH_BUILTIN_COLUMNS = Object.freeze({
  selected: builtin("selected", "bool", "any", "default_value", "quiet"),                     // 选中（点、边、面）
  sharp_edge: builtin("sharp_edge", "bool", "all", "default_value", "say"),         // 硬边（Blender sharp_edge；2026-12-15 由 sharp 改回，user：「还是和blender对齐吧，叫sharp_edge」）
  smooth: builtin("smooth", "bool", "all", "default_value", "say"),                           // 平滑：曲面在这条边上没有断、也没有结束（挨着两张面 = 光滑接过去；只挨着一张 = 后面省略、不画轮廓线；用语规范 D07，user 12-15）
  auxiliary: builtin("auxiliary", "bool", "all", "default_value", "say"),                     // 只为定义洞而存在的边（刀补的桥）；带标记的普通边，只是转回 brep 的提示（平滑工单第 1 刀，user 12-14）
  uv_seam: builtin("uv_seam", "bool", "any", "default_value", "say"),                         // 接缝
  hidden: builtin("hidden", "bool", "all", "default_value", "say"),                           // 隐藏（边、面；attribute 名不写 domain，2026-12-11 改名施工：原来是 hide_edge、hide_poly）
  material_slot: builtin("material_slot", "generic_int", "first", "neighbour", "say"), // 材质槽
} satisfies Record<string, ColumnSpec>);
export type MeshBuiltinName = keyof typeof MESH_BUILTIN_COLUMNS;
const B = MESH_BUILTIN_COLUMNS;
const BUILTIN = Object.freeze([
  { domains: ["point", "edge", "face"], spec: B.selected },
  ...[B.sharp_edge, B.smooth, B.auxiliary, B.uv_seam].map((spec) => ({ domains: ["edge"], spec })),
  { domains: ["edge", "face"], spec: B.hidden },
  { domains: ["face"], spec: B.material_slot },
].map((c) => Object.freeze({ domains: Object.freeze(c.domains), spec: c.spec })));

// 默认的继承规则（文件协议收尾，2026-12-04，Claude Fable 5.2；user 12-04：「我们需要设计不同图元的默认继承规则，定义继承规则的文件里写好。以及可以根据数据类型智能判断」「披露」）。
//   用处：一列进门时没写继承规则（打开文件、命令加列），照这张表补上，写进这一列自己的声明，并且说一声；之后文件里这一列自己写着怎么继承，
//   这张表以后改了，已经补过的列不跟着变。上面那条规矩（四张表上真相列之外每一列都带继承规则）照旧成立，自由建模照旧只照声明办。
//   两维：图元 × 列的种类。
//   · 并成一行（merge）只看种类：布尔 = 有一个就算（Blender 并旗标是「或」）；别的 = 取第一个（离散的值不能混；小数 Blender 是取平均，现在的词里没有「平均」）。
//   · 凭空挨着长出来（grown）：面上的值跟旁边（Blender 建新面时照着旁边那张面抄它的属性；挤出的侧面就是这样）；行号列和不认识的种类不猜，填默认值。
//     角上的值也跟旁边：从老面的一条边上长出来的面（挤出的侧面、内插的那一圈），它的角照抄老角（列的默认值工单第二节第 7 条，2026-12-17；以前词写的是「填默认值」、做的也是照抄）。
//     点、边填默认值（中层现在不给它们递「挨着谁」）。
//   · 值不一样（differ）：一律说一声。
//   · 夹在几个之间（interpolation；绘制工单第 3 刀，2026-12-09，user 批）：只看种类，图元四种都一样——存小数的两种 = 按各占多少混，别的 = 取占得最多的那一个。
const DEFAULT_MERGE: Readonly<Record<ColumnType, ColumnInheritance["merge"]>> = Object.freeze({ bool: "any", enum: "first", index: "first", float_with_unit: "first", int_with_unit: "first", generic_float: "first", generic_int: "first", unknown: "first" });
const DEFAULT_INTERPOLATION: Readonly<Record<ColumnType, ColumnInheritance["interpolation"]>> = Object.freeze({ bool: "nearest", enum: "nearest", index: "nearest", float_with_unit: "linear", int_with_unit: "nearest", generic_float: "linear", generic_int: "nearest", unknown: "nearest" });
const defaultGrown = (domain: MeshDomain, type: ColumnType): ColumnInheritance["grown"] => ((domain === "face" || domain === "corner") && type !== "index" && type !== "unknown" ? "neighbour" : "default_value");
/** mesh 的四张表上一列没写继承规则时补什么；不是这四张表（active、用户自己的表）= null（规矩不要求，不补）。 */
export function meshDefaultInheritance(domain: string, spec: ColumnSpec): ColumnInheritance | null {
  const d = DOMAINS.find((x) => x === domain);
  return d === undefined ? null : Object.freeze({ merge: DEFAULT_MERGE[spec.type], grown: defaultGrown(d, spec.type), differ: "say", interpolation: DEFAULT_INTERPOLATION[spec.type] });
}

/** Active Selection 的住处（上岸表第 126 件）：内置的表 active，三列各指着点、边、面。声明只在这里；建表的人（选择系统、自由建模的胶水）来拿。 */
const activeColumn = (of: "point" | "edge" | "face"): ColumnSpec => Object.freeze({ name: of, type: "index", of, default_value: Object.freeze([-1]) });
export const MESH_ACTIVE_TABLE = Object.freeze({ domain: "active", columns: Object.freeze([activeColumn("point"), activeColumn("edge"), activeColumn("face")]), rows: 1 });
const ACTIVE = MESH_ACTIVE_TABLE.domain, ACTIVE_KINDS = ["point", "edge", "face"] as const;
/** Active Selection 指着的那一个：哪一种图元、哪一行。 */
export interface ActiveSelection { readonly domain: "point" | "edge" | "face"; readonly row: number }
/** 读这个定义的 Active Selection；没有（没有这张表、没有行、三格都是 −1）= null。不查规矩（规矩在每条命令之后查过）；一条命令当中两格有值时交回头一格。 */
export function activeSelectionOf(r: AssetReader, g: Guid): ActiveSelection | null {
  const t = r.table(g, ACTIVE);
  if (!t) return null;
  for (let row = 0; row < t.end; row++) {
    if (!t.alive(row)) continue;
    for (const spec of t.columns()) {
      const d = ACTIVE_KINDS.find((k) => k === spec.name);
      if (!d) continue;
      const x = t.column(d)[row];
      if (x !== -1) return { domain: d, row: x };
    }
    return null;
  }
  return null;
}
/** 这一步动没动过会让 Active Selection 的三条不成立的地方：active 表、点 / 边 / 面的 selected 列。 */
function activeTouched(a: AssetChange): boolean {
  if (a.tables.has(ACTIVE) || a.tablesAdded.includes(ACTIVE)) return true;
  for (const d of ACTIVE_KINDS) {
    if (a.tablesAdded.includes(d)) return true;
    const tc = a.tables.get(d);
    if (tc && (tc.columns.includes("selected") || tc.columnsAdded.includes("selected") || tc.columnsRemoved.includes("selected"))) return true;
  }
  return false;
}
/** Active Selection 的三条。a = null 整份查（也只是一行一格）。 */
function activeProblem(r: AssetReader, g: Guid, a: AssetChange | null): string | null {
  const t = r.table(g, ACTIVE);
  if (!t || (a !== null && !activeTouched(a))) return null;
  for (const spec of t.columns()) {
    const d = ACTIVE_KINDS.find((k) => k === spec.name);
    if (d && (spec.type !== "index" || spec.of !== d || (spec.tuple_size ?? 1) !== 1)) return `${ACTIVE}.${d} is not a row-number column of ${d}`;
  }
  if (t.count > 1) return `${ACTIVE} has ${t.count} rows, it holds at most one`;
  let at: string | null = null;
  for (let row = 0; row < t.end; row++) {
    if (!t.alive(row)) continue;
    for (const d of ACTIVE_KINDS) {
      if (!t.columns().some((c) => c.name === d)) continue;
      const x = t.column(d)[row], T = r.table(g, d);
      if (x === -1) continue;
      if (at !== null) return `${ACTIVE} points at ${at} and at a ${d}, it points at one element at most`;
      at = `${d} ${x}`;
      if (!T || !live(T, T.end, x)) continue;   // 指着不在的行归工件自带的规矩 index
      if (!T.columns().some((c) => c.name === "selected") || T.column("selected")[x] !== 1) return `${ACTIVE} points at ${d} ${x}, which is not selected`;
    }
  }
  return null;
}

/** 四张表和要读的几列，读一次。 */
interface M {
  readonly P: ArrayTable; readonly C: ArrayTable; readonly F: ArrayTable; readonly E: ArrayTable;
  readonly nP: number; readonly nC: number; readonly nF: number; readonly nE: number;
  readonly cp: ReadonlyNumbers; readonly cn: ReadonlyNumbers; readonly ce: ReadonlyNumbers; readonly fc: ReadonlyNumbers; readonly ep: ReadonlyNumbers;
}
function open(r: AssetReader, g: Guid): M {
  const P = r.table(g, "point")!, C = r.table(g, "corner")!, F = r.table(g, "face")!, E = r.table(g, "edge")!;
  return {
    P, C, F, E, nP: P.end, nC: C.end, nF: F.end, nE: E.end,
    cp: C.column("point"), cn: C.column("next"), ce: C.column("edge"), fc: F.column("corner"), ep: E.column("point"),
  };
}
const live = (t: ArrayTable, n: number, row: number): boolean => Number.isInteger(row) && row >= 0 && row < n && t.alive(row);

/** 一条活着的边自己：有两头、两头是两个不同的活着的点（−1 不是活着的点）。 */
function edgeProblem(m: M, e: number): string | null {
  const a = m.ep[2 * e], b = m.ep[2 * e + 1];
  if (!live(m.P, m.nP, a) || !live(m.P, m.nP, b)) return `edge ${e} has an endpoint that is not a live point`;
  if (a === b) return `edge ${e} goes from point ${a} to itself`;
  return null;
}
/** 一个活着的角自己：三格都有，点、下一个角、边都活着；边的两头正是这个角的点和下一个角的点。 */
function cornerProblem(m: M, c: number): string | null {
  const p = m.cp[c], n = m.cn[c], e = m.ce[c];
  if (!live(m.P, m.nP, p)) return `corner ${c} points at point ${p}, which is not a live point`;
  if (!live(m.C, m.nC, n)) return `corner ${c}: its next ${n} is not a live corner`;
  if (!live(m.E, m.nE, e)) return `corner ${c}: its edge ${e} is not a live edge`;
  const q = m.cp[n], a = m.ep[2 * e], b = m.ep[2 * e + 1];
  if (!((a === p && b === q) || (a === q && b === p))) return `corner ${c}: its edge ${e} goes between points ${a} and ${b}, not ${p} and ${q}`;
  return null;
}

/** 一圈走完之后：至少三个角。 */
const ringSizeProblem = (f: number, n: number): string | null => (n >= 3 ? null : `face ${f} has ${n} corners, a face needs at least 3`);

/** 整份查。一趟随点、角、面、边的个数。 */
function checkAll(m: M): string | null {
  // 边：每条有两头、两头不同且活着；一对点最多一行
  const pair = new Map<number, number>();
  for (let e = 0; e < m.nE; e++) {
    if (!m.E.alive(e)) continue;
    const d = edgeProblem(m, e);
    if (d) return d;
    const a = m.ep[2 * e], b = m.ep[2 * e + 1], key = a < b ? a * m.nP + b : b * m.nP + a, was = pair.get(key);
    if (was !== undefined) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${was} and ${e})`;
    pair.set(key, e);
  }
  // 圈：每张活着的面从第一个角照 next 走回起点；一个角只许一张面走到；圈上每个角自己对
  const onFace = new Int32Array(m.nC).fill(-1), pointOnFace = new Int32Array(m.nP).fill(-1);
  for (let f = 0; f < m.nF; f++) {
    if (!m.F.alive(f) || m.fc[f] === -1) continue;   // 第一个角是 −1 = 没有角的面
    const c0 = m.fc[f];
    if (!live(m.C, m.nC, c0)) return `face ${f}: its first corner ${c0} is not a live corner`;
    let n = 0;
    for (let cur = c0; ; ) {
      if (onFace[cur] === f) return `face ${f}: its corners do not make one ring`;
      if (onFace[cur] >= 0) return `corner ${cur} is on face ${onFace[cur]} and on face ${f}`;
      const d = cornerProblem(m, cur);
      if (d) return d;
      const p = m.cp[cur];
      if (pointOnFace[p] === f) return `face ${f} goes through point ${p} twice`;
      pointOnFace[p] = f; onFace[cur] = f; n++; cur = m.cn[cur];
      if (cur === c0) break;
    }
    const z = ringSizeProblem(f, n);
    if (z) return z;
  }
  for (let c = 0; c < m.nC; c++) if (m.C.alive(c) && onFace[c] < 0) return `corner ${c} is on no face`;
  return null;
}

/** 这一步里这张表写过、加过的活着的行（cols = 只在这几列里有写过的、或者加过行时才算；都没有 = 空）。 */
function touchedRows(t: ArrayTable, n: number, tc: TableChanges | undefined, cols: readonly string[]): number[] {
  if (!tc || (!tc.added.length && !cols.some((c) => tc.columns.includes(c)))) return [];
  const s = new Set<number>();
  for (const r of tc.rows) if (live(t, n, r)) s.add(r);
  for (const r of tc.added) if (live(t, n, r)) s.add(r);
  return [...s].sort((a, b) => a - b);
}

/** 只查碰过的行。 */
function checkTouched(r: AssetReader, g: Guid, m: M, a: AssetChange, before: ((domain: string, column: string) => CellsBefore | null) | undefined): string | null {
  const tcC = a.tables.get("corner"), tcF = a.tables.get("face"), tcE = a.tables.get("edge");
  // 已有的面的「第一个角」可能被改写了：原来那一圈从旧值找（下面 oldFirst）；没给读旧值的口 = 整份查
  let oldFirst: CellsBefore | null = null;
  if (tcF && tcF.columns.includes("corner")) {
    const added = new Set<number>(tcF.added);
    let rewritten = false;
    for (const f of tcF.rows) if (!added.has(f)) { rewritten = true; break; }
    if (rewritten) { if (!before) return checkAll(m); oldFirst = before("face", "corner"); }
  }
  const edges = touchedRows(m.E, m.nE, tcE, ["point"]);
  const corners = touchedRows(m.C, m.nC, tcC, ["point", "next", "edge"]);
  const faces = touchedRows(m.F, m.nF, tcF, ["corner"]);
  const removedFaces = tcF ? tcF.removed : [];
  if (!edges.length && !corners.length && !faces.length && !removedFaces.length) return null;   // 只挪了点、只写了别的列：不用看

  const refs = (domain: MeshDomain, row: number, fromDomain: MeshDomain, fromColumn: string): number[] => {
    const out: number[] = [];
    r.referrers(g, domain, row, (d, c, from) => { if (d === fromDomain && c === fromColumn) out.push(from); });
    return out;
  };
  const cornerCheck = new Set<number>(corners);   // 要查「自己对不对」的角
  const ringStart = new Set<number>(corners);     // 要查「在不在正好一张面的圈上」的起点

  // 边：自己对；一对点最多一行；用着它的角跟着查
  for (const e of edges) {
    const d = edgeProblem(m, e);
    if (d) return d;
    const p = m.ep[2 * e], q = m.ep[2 * e + 1];
    for (const other of refs("point", p, "edge", "point")) {
      if (other === e || !m.E.alive(other)) continue;
      const x = m.ep[2 * other], y = m.ep[2 * other + 1];
      if ((x === p && y === q) || (x === q && y === p)) return `points ${Math.min(p, q)} and ${Math.max(p, q)} have two edge rows (${Math.min(e, other)} and ${Math.max(e, other)})`;
    }
    for (const c of refs("edge", e, "corner", "edge")) if (m.C.alive(c)) cornerCheck.add(c);
  }
  // 角：下一个角只有它一个角指着；它的点可能换了，前一个角跟着查
  for (const c of corners) {
    const d = cornerProblem(m, c);
    if (d) return d;
    const n = m.cn[c], prev = refs("corner", n, "corner", "next").filter((x) => m.C.alive(x));
    if (prev.length !== 1) return `corner ${n} is the next of ${prev.length} corners (${prev.sort((x, y) => x - y).slice(0, 4).join(", ")})`;
    for (const x of refs("corner", c, "corner", "next")) if (m.C.alive(x)) cornerCheck.add(x);
  }
  for (const c of [...cornerCheck].sort((x, y) => x - y)) { const d = cornerProblem(m, c); if (d) return d; }
  // 面：加的、写过的面从第一个角查那一圈；删掉的面原来的第一个角还活着 = 那一圈也要查
  for (const f of faces) {
    const c0 = m.fc[f];
    if (c0 === -1) continue;
    if (!live(m.C, m.nC, c0)) return `face ${f}: its first corner ${c0} is not a live corner`;
    ringStart.add(c0);
  }
  for (const f of removedFaces) {
    if (!(f >= 0 && f < m.nF) || m.F.alive(f)) continue;
    const c0 = m.fc[f];
    if (live(m.C, m.nC, c0)) ringStart.add(c0);
  }
  // 已有的面原来的第一个角还活着 = 原来那一圈也要查（它可能成了没有面的圈）
  if (oldFirst) for (let i = 0; i < oldFirst.rows.length; i++) {
    const c0 = oldFirst.values[i];
    if (live(m.C, m.nC, c0)) ringStart.add(c0);
  }
  // 圈：从起点照 next 走回起点，圈上正好一张面的第一个角
  const done = new Set<number>();
  for (const s of [...ringStart].sort((x, y) => x - y)) {
    if (done.has(s)) continue;
    const ring: number[] = [], seen = new Set<number>(), points = new Set<number>();
    let twice = -1;
    for (let cur = s; ; ) {
      if (seen.has(cur)) return `corner ${s}: following next from it does not come back to it`;
      const d = cornerProblem(m, cur);
      if (d) return d;
      const p = m.cp[cur];
      if (points.has(p) && twice < 0) twice = p;
      points.add(p); seen.add(cur); ring.push(cur); cur = m.cn[cur];
      if (cur === s) break;
    }
    const owners: number[] = [];
    for (const c of ring) { done.add(c); for (const f of refs("corner", c, "face", "corner")) if (m.F.alive(f)) owners.push(f); }
    if (owners.length === 0) return `corner ${Math.min(...ring)} is on no face`;
    if (owners.length > 1) { owners.sort((x, y) => x - y); return `corner ${Math.min(...ring)} is on face ${owners[0]} and on face ${owners[1]}`; }
    if (twice >= 0) return `face ${owners[0]} goes through point ${twice} twice`;
    const z = ringSizeProblem(owners[0], ring.length);
    if (z) return z;
  }
  return null;
}

/** 列的继承规则：a = null 查四张表全部的列；不是 = 只查这一步新加的表和列。 */
function inheritProblem(r: AssetReader, g: Guid, a: AssetChange | null): string | null {
  for (const d of DOMAINS) {
    const t = r.table(g, d);
    if (!t) continue;
    const all = a === null || a.tablesAdded.includes(d), added = all ? null : a.tables.get(d)?.columnsAdded;
    if (!all && !added?.length) continue;
    for (const spec of t.columns()) {
      if (!all && !added!.includes(spec.name)) continue;
      if (spec.inheritance === undefined && !TRUTH.some((c) => c.domain === d && c.column === spec.name)) return `column ${d}.${spec.name} has no inheritance (on a mesh every column but the truth columns says how it is inherited)`;
    }
  }
  return null;
}

/** 几何类型 mesh 的登记。 */
export const MESH_GEOMETRY_TYPE: GeometryTypeEntry = Object.freeze({
  name: "mesh",
  version: version(3, 0, 0),   // 3.0.0（2026-12-17，列的默认值工单第 3 刀；user 12-17 批的 major）：每一列的声明都写 default_value；inheritance.grown 剩 default_value、neighbour 两个词。第 2 版的文件有转换（src/backward-compatibility/mesh/from-2.ts）
  //   2.0.0（2026-12-11，改名施工）：里面的名字照用语规范换过，没有转换（user 12-11 批的 major）：内置 attribute selected、sharp、hidden；attribute 定义的键 tuple_size、inheritance；类型 float_with_unit……
  truthColumns: TRUTH,
  builtinColumns: BUILTIN,
  builtinTables: Object.freeze([MESH_ACTIVE_TABLE]),
  defaultInheritance: meshDefaultInheritance,
  check(r: AssetReader, g: Guid, a: AssetChange | null, before?: (domain: string, column: string) => CellsBefore | null): string | null {
    const inh = inheritProblem(r, g, a);
    if (inh) return inh;
    const act = activeProblem(r, g, a);
    if (act) return act;
    const m = open(r, g);
    if (a === null || DOMAINS.some((d) => a.tablesAdded.includes(d) || a.tablesRemoved.includes(d))) return checkAll(m);
    return checkTouched(r, g, m, a, before);
  },
});
