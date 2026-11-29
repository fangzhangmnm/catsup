// lib/mesh/index.ts —— 大刀第二十七刀甲：认得出的网格，一处说（施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」甲第 1、2 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十七刀）。
// 「这几张表认不认得出是一份网格、每张面的角照先后是哪几个」只在这里说；显示和以后的拾取、内核都问它。
// 只引 src/document-model/asset-workpiece 的类型；src/document-model/asset-workpiece、src/document-model/undo、src/document-model/catsup-file 不许引这里（守卫在 test/workpiece-view-imports-guard.test.ts）。肉身，不是元婴：这里错了，文档还是对的。
// 一份自由建模的几何里，行和行之间的关系全部是行号列：corner.point → point、corner.next → corner、corner.edge → edge、face.corner → corner（这张面的第一个角）、
// edge.point → point（宽 2）。没有「一段到哪为止」的列。不抛：坏数据交回 unreadable；顺着 next 走的步数有上限 = 角的行数，一趟随点、角、面的个数走。
// 第 62 刀加一（edited 2026-11-27 by Claude Opus 5.5）：角属于哪张面不再是一列（算得出来的不进文件，BMesh 的 BMLoop.f）——从 face.corner 起顺着 next 走圈，
// 每个活着的角正好在一张活着的面的圈上；走不到的、被两张面走到的 = 认不出。交回的环和改之前一样。
// 上岸表第 95 件（edited 2026-11-29 by Claude Fable 5.2；user：「角的边算起来确实很累，那么跟着存吧，当真相，不小气」）：真相多一列 corner.edge
// （这个角起头的那条边，BMesh 的 BMLoop.e）。它对不对在这里查：圈上每个角都有、指着活着的边、那条边的两头正是这个角的点和下一个角的点。
//   对不上 = 认不出，不替人改。边表自己的三条（每条活着的边有两头、两头是两个不同的活着的点；一对点最多一行边）不在 readMesh 里：
//   切三角形用不到边表（user 11-28 对三角形的缓存定的：「不查」），所以单放在 edgeRowsProblem，谁要查谁叫（现在 = 显示，src/freeform/display.ts；原来在进编辑态时从真相建那一列的地方查）。
import type { AssetReader, Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { POINT_POSITION_UNIT, POINT_POSITION_UNIT_KEY } from "../../src/utilities/units/index.ts";   // 单位只在度量衡小库说一次（上岸表第 62 件）

/** 读出来的一列：行号 × 宽 + 分量。只读。 */
export interface MeshNumbers { readonly length: number; readonly [i: number]: number }
/** 读表用的那几样（显示原来自己的 DisplayTables，多了列的类型）。domain = 图元的种类（point、corner、face、edge）。 */
export interface MeshTables {
  /** 表的说明（键 → 值）；这里只看 unit.point.position。 */
  readonly note: unknown;
  domains(): readonly string[];
  /** 这种表有几行（含死的）。 */
  rows(domain: string): number;
  alive(domain: string, row: number): boolean;
  /** of = 行号列指着哪种图元；不是行号列 = 没有。 */
  columns(domain: string): readonly { readonly name: string; readonly width: number; readonly type: string; readonly of?: string }[];
  /** 整列（行号 × 宽 + 分量）；长度可能比行数 × 宽长，多出来的没有意义。 */
  column(domain: string, name: string): MeshNumbers;
  /** 可以没有值的列的「有没有」；不是这种列 = null（当全都有）。 */
  has(domain: string, name: string): MeshNumbers | null;
}
/** 每张面的角，照环的先后。 */
export interface FaceRings {
  /** 第 f 张面的角是 corners 里 start[f] 到 start[f + 1] 这一段（死的面 = 空）。长度 = 面的行数 + 1。 */
  readonly start: Int32Array;
  /** 角的行号。一张面的第一个 = face.corner 指着的那个，后面照 corner.next 走。 */
  readonly corners: Int32Array;
}
export type MeshRead =
  | { readonly kind: "mesh"; readonly rings: FaceRings }
  | { readonly kind: "unreadable"; readonly detail: string };

/** 一份网格必须有的六列（"<domain>.<列名>"；真相），冻住。读这几列的地方从这里拿名字，不自己写。 */
export const MESH_COLUMNS: readonly string[] = Object.freeze(["point.position", "corner.point", "corner.next", "corner.edge", "face.corner", "edge.point"]);

/** 六列的样子：domain、列名、类型、宽、行号指着谁（不是行号列 = null）。顺序同 MESH_COLUMNS。 */
const SHAPE = [
  ["point", "position", "f64", 3, null], ["corner", "point", "index", 1, "point"],
  ["corner", "next", "index", 1, "corner"], ["corner", "edge", "index", 1, "edge"], ["face", "corner", "index", 1, "corner"], ["edge", "point", "index", 2, "point"],
] as const;

const bad = (detail: string): MeshRead => ({ kind: "unreadable", detail });
const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

/** 不抛。认不出（整份）= 六列缺了或样子不对、单位的说明不对、圈上的角三格有空着的或指着不在的、面的第一个角不是活着的角、
 *  一张面的角连不成正好一圈、一个角被两张面走到、一个活着的角哪张面都走不到、角起头的边没有两头或者两头不是这个角的点和下一个角的点。不到三个角、面积是零、两个角同一个点、没人用的点 = 照样交回（不算认不出）。 */
export function readMesh(t: MeshTables): MeshRead {
  try { return read(t); } catch (e) {
    return bad(`internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`);
  }
}

function read(t: MeshTables): MeshRead {
  const domains = t.domains();
  for (const [k, c, type, w, of] of SHAPE) {
    const info = domains.includes(k) ? t.columns(k).find((x) => x.name === c) : undefined;
    if (!info) return bad(`no ${k}.${c}`);
    if (info.width !== w) return bad(`${k}.${c} is ${info.width} wide, not ${w}`);
    if (of !== null && info.of !== of) return bad(`${k}.${c} is not a row-number column of ${of}`);
    if (info.type !== type) return bad(`${k}.${c} is ${info.type}, not ${type}`);
  }
  const note = t.note;
  if (!isObj(note) || note[POINT_POSITION_UNIT_KEY] !== POINT_POSITION_UNIT) return bad(`point.position unit is not ${POINT_POSITION_UNIT}`);

  const nP = t.rows("point"), nC = t.rows("corner"), nF = t.rows("face"), nE = t.rows("edge");
  const cp = t.column("corner", "point"), cn = t.column("corner", "next"), ce = t.column("corner", "edge"), fc = t.column("face", "corner"), ep = t.column("edge", "point");
  const cph = t.has("corner", "point"), cnh = t.has("corner", "next"), ceh = t.has("corner", "edge"), fch = t.has("face", "corner"), eph = t.has("edge", "point");
  const inRange = (n: number, r: number): boolean => Number.isInteger(r) && r >= 0 && r < n;


  // ---- 每张活着的面：从第一个角起照 next 走，回到起点 = 一圈；圈上每个角两格都有、点活着、next 活着；一个角只许一张面走到
  const start = new Int32Array(nF + 1), onFace = new Int32Array(nC).fill(-1), ring: number[] = [];
  for (let f = 0; f < nF; f++) {
    start[f] = ring.length;
    if (!t.alive("face", f) || (fch && fch[f] === 0)) continue;   // 没有第一个角 = 没有角的面（照样交回）
    const c0 = fc[f];
    if (!inRange(nC, c0)) return bad(`face ${f}: its first corner ${c0} does not exist`);
    if (!t.alive("corner", c0)) return bad(`face ${f} uses dead corner ${c0}`);
    for (let cur = c0; ; ) {
      if (onFace[cur] === f) return bad(`face ${f}: its corners do not make one ring`);
      if (onFace[cur] >= 0) return bad(`corner ${cur} is on face ${onFace[cur]} and on face ${f}`);
      if (cph && cph[cur] === 0) return bad(`corner ${cur} has no point`);
      if (cnh && cnh[cur] === 0) return bad(`corner ${cur} has no next`);
      const p = cp[cur], n = cn[cur];
      if (!inRange(nP, p)) return bad(`corner ${cur} points at point ${p}, which does not exist`);
      if (!t.alive("point", p)) return bad(`face ${f} uses dead point ${p}`);
      if (!inRange(nC, n)) return bad(`corner ${cur}: its next ${n} does not exist`);
      if (!t.alive("corner", n)) return bad(`face ${f} uses dead corner ${n}`);
      // 角起头的边：有、活着、两头正是这个角的点和下一个角的点（下一个角的点在它自己那一轮查；这里只读它的号）
      if (ceh && ceh[cur] === 0) return bad(`corner ${cur} has no edge`);
      const e = ce[cur];
      if (!inRange(nE, e)) return bad(`corner ${cur}: its edge ${e} does not exist`);
      if (!t.alive("edge", e)) return bad(`face ${f} uses dead edge ${e}`);
      if (eph && eph[e] === 0) return bad(`edge ${e} has no endpoints`);
      const q = cp[n], a = ep[2 * e], b = ep[2 * e + 1];
      if (!((a === p && b === q) || (a === q && b === p))) return bad(`corner ${cur}: its edge ${e} goes between points ${a} and ${b}, not ${p} and ${q}`);
      onFace[cur] = f; ring.push(cur); cur = n;
      if (cur === c0) break;
    }
  }
  start[nF] = ring.length;
  // ---- 每个活着的角都得在一张面的圈上
  for (let c = 0; c < nC; c++) if (t.alive("corner", c) && onFace[c] < 0) return bad(`corner ${c} is on no face`);
  const corners = Int32Array.from(ring);
  return { kind: "mesh", rings: { start, corners } };
}

/** 边表自己的三条（上岸表第 95 件从「进编辑态时从真相建 corner.edge」的地方搬来；不在 readMesh 里，见文件头）：每条活着的边有两头、
 *  两头是两个不同的活着的点；一对点最多一行边。都过 = null；不过 = 原因。没有边表 = null。不抛。一趟随边数。 */
export function edgeRowsProblem(t: MeshTables): string | null {
  try {
    if (!t.domains().includes("edge")) return null;
    const info = t.columns("edge").find((c) => c.name === "point");
    if (!info || info.width !== 2 || info.of !== "point") return "no edge.point";
    const nP = t.rows("point"), nE = t.rows("edge"), ep = t.column("edge", "point"), eph = t.has("edge", "point");
    const ok = (p: number): boolean => Number.isInteger(p) && p >= 0 && p < nP && t.alive("point", p);
    const pair = new Map<number, number>();
    for (let e = 0; e < nE; e++) {
      if (!t.alive("edge", e)) continue;
      if (eph && eph[e] === 0) return `edge ${e} has no endpoints`;
      const a = ep[2 * e], b = ep[2 * e + 1];
      if (!ok(a) || !ok(b)) return `edge ${e} has an endpoint that is not a live point`;
      if (a === b) return `edge ${e} goes from point ${a} to itself`;
      const key = a < b ? a * nP + b : b * nP + a, was = pair.get(key);
      if (was !== undefined) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${was} and ${e})`;
      pair.set(key, e);
    }
    return null;
  } catch (e) { return `internal: ${e instanceof Error ? e.message : String(e)}`; }
}

/** 从 asset 那一层读的面和一个 GUID 拼出 MeshTables（原来显示里的 tablesOf 搬过来）。拼出来的东西只在这一次现算里用（表在这期间不许变），用完就扔。 */
export function meshTablesOf(r: AssetReader, g: Guid): MeshTables {
  const got = new Map<string, ReturnType<AssetReader["table"]>>();
  const tab = (k: string) => { let t = got.get(k); if (t === undefined && !got.has(k)) { t = r.table(g, k); got.set(k, t); } return t; };
  return {
    note: r.tableNotes(g),
    domains: () => r.domains(g),
    rows: (k) => tab(k)?.end ?? 0,
    alive: (k, row) => tab(k)?.alive(row) ?? false,
    columns: (k) => (tab(k)?.columns() ?? []).map((c) => ({ name: c.name, width: c.width ?? 1, type: c.type, ...(c.type === "index" ? { of: c.of } : {}) })),
    column: (k, n) => { const t = tab(k); if (!t) throw new Error(`meshTablesOf: ${g} has no ${k} table`); return t.column(n); },
    has: (k, n) => tab(k)?.has(n) ?? null,
  };
}

/** u8 / bool 的标记列标没标（显示、吸附对象都用：藏着的面 / 边、锐边……；上岸表第 64 件从显示搬来，edited 2026-11-28 by Claude Fable 5.2）：
 *  不是零就算标着；可以没有值的列，没有值当没标；表里没有这一列 = 都没标；行号 ≥ rows 什么都没标。 */
export function markerOf(geo: MeshTables, domain: string, name: string, rows: number): (r: number) => boolean {
  if (!geo.domains().includes(domain) || !geo.columns(domain).some((c) => c.name === name)) return () => false;
  const v = geo.column(domain, name), h = geo.has(domain, name);
  return (r) => r < rows && (!h || h[r] !== 0) && v[r] !== 0;
}
