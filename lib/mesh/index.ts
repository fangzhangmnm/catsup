// lib/mesh/index.ts —— 大刀第二十七刀甲：认得出的网格，一处说（施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」甲第 1、2 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十七刀）。
// 「这几张表认不认得出是一份网格、每张面的角照先后是哪几个」只在这里说；显示和以后的拾取、内核都问它。
// 只引 lib/asset-workpiece 的类型；lib/asset-workpiece、lib/undo、lib/catsup-file 不许引这里（守卫在 test/workpiece-view-imports-guard.test.ts）。肉身，不是元婴：这里错了，文档还是对的。
// 一份自由建模的几何里，行和行之间的关系全部是行号列：corner.point → point、corner.face → face、corner.next → corner、face.corner → corner（这张面的第一个角）、
// edge.point → point（宽 2）。没有「一段到哪为止」的列。不抛：坏数据交回 unreadable；顺着 next 走的步数有上限 = 那张面的角数，一趟随点、角、面的个数走。
import type { AssetReader, Guid } from "../asset-workpiece/index.ts";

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

/** 一份网格必须有的六列（"<domain>.<列名>"），冻住。读这几列的地方从这里拿名字，不自己写。 */
export const MESH_COLUMNS: readonly string[] = Object.freeze(["point.position", "corner.point", "corner.face", "corner.next", "face.corner", "edge.point"]);

const POINT_UNIT = "1e-6 m";
/** 六列的样子：domain、列名、类型、宽、行号指着谁（不是行号列 = null）。顺序同 MESH_COLUMNS。 */
const SHAPE = [
  ["point", "position", "f64", 3, null], ["corner", "point", "index", 1, "point"], ["corner", "face", "index", 1, "face"],
  ["corner", "next", "index", 1, "corner"], ["face", "corner", "index", 1, "corner"], ["edge", "point", "index", 2, "point"],
] as const;

const bad = (detail: string): MeshRead => ({ kind: "unreadable", detail });
const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

/** 不抛。认不出（整份）= 六列缺了或样子不对、单位的说明不对、活着的角三格有空着的或指着不在的、面的第一个角不在这张面上、
 *  一个角的 next 在别的面上、一张面的角连不成正好一圈。不到三个角、面积是零、两个角同一个点、没人用的点 = 照样交回（不算认不出）。 */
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
  if (!isObj(note) || note["unit.point.position"] !== POINT_UNIT) return bad(`point.position unit is not ${POINT_UNIT}`);

  const nP = t.rows("point"), nC = t.rows("corner"), nF = t.rows("face");
  const cp = t.column("corner", "point"), cf = t.column("corner", "face"), cn = t.column("corner", "next"), fc = t.column("face", "corner");
  const cph = t.has("corner", "point"), cfh = t.has("corner", "face"), cnh = t.has("corner", "next"), fch = t.has("face", "corner");
  const inRange = (n: number, r: number): boolean => Number.isInteger(r) && r >= 0 && r < n;
  const live = (domain: string, n: number, r: number): boolean => inRange(n, r) && t.alive(domain, r);

  // ---- 每个活着的角：三格都有、都指着活着的行、next 在同一张面上；顺手数每张面几个角
  const count = new Int32Array(nF);
  let total = 0;
  for (let c = 0; c < nC; c++) {
    if (!t.alive("corner", c)) continue;
    if (cph && cph[c] === 0) return bad(`corner ${c} has no point`);
    if (cfh && cfh[c] === 0) return bad(`corner ${c} has no face`);
    if (cnh && cnh[c] === 0) return bad(`corner ${c} has no next`);
    const p = cp[c], f = cf[c], n = cn[c];
    if (!live("face", nF, f)) return bad(`corner ${c} is on face ${f}, which is not a live face`);
    if (!inRange(nP, p)) return bad(`corner ${c} points at point ${p}, which does not exist`);
    if (!t.alive("point", p)) return bad(`face ${f} uses dead point ${p}`);
    if (!inRange(nC, n)) return bad(`corner ${c}: its next ${n} does not exist`);
    if (!t.alive("corner", n)) return bad(`face ${f} uses dead corner ${n}`);
    if (cf[n] !== f) return bad(`corner ${c}: its next ${n} is on another face`);
    count[f]++; total++;
  }

  // ---- 每张活着的面：从第一个角起照 next 走正好一圈（走到第 m 步回到起点，中间不重复）
  const start = new Int32Array(nF + 1), corners = new Int32Array(total), stamp = new Int32Array(nC).fill(-1);
  for (let f = 0; f < nF; f++) start[f + 1] = start[f] + count[f];
  for (let f = 0; f < nF; f++) {
    if (!t.alive("face", f)) continue;
    const m = count[f], hasFirst = !fch || fch[f] !== 0;
    if (m === 0) { if (hasFirst) return bad(`face ${f} has no corners, but its first corner is ${fc[f]}`); continue; }
    if (!hasFirst) return bad(`face ${f} has corners but no first corner`);
    const c0 = fc[f];
    if (inRange(nC, c0) && !t.alive("corner", c0)) return bad(`face ${f} uses dead corner ${c0}`);
    if (!live("corner", nC, c0) || cf[c0] !== f) return bad(`face ${f}: its first corner ${c0} is not on it`);
    let cur = c0, at = start[f];
    for (let i = 0; i < m; i++) {
      if (stamp[cur] === f) return bad(`face ${f}: its corners do not make one ring`);
      stamp[cur] = f; corners[at++] = cur; cur = cn[cur];
    }
    if (cur !== c0) return bad(`face ${f}: its corners do not make one ring`);
  }
  return { kind: "mesh", rings: { start, corners } };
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
