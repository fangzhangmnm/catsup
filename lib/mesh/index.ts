// lib/mesh/index.ts —— 大刀第二十七刀甲：认得出的网格，一处说（施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」甲第 1、2 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十七刀）。
// 「每张面的角照先后是哪几个」只在这里说；三角形的缓存问它。
// 只引 src/document-model/asset-workpiece 的类型；src/document-model/asset-workpiece、src/document-model/undo、src/document-model/catsup-file 不许引这里（守卫在 test/workpiece-view-imports-guard.test.ts）。肉身，不是元婴：这里错了，文档还是对的。
// 一份自由建模的几何里，行和行之间的关系全部是行号列：corner.point → point、corner.next → corner、corner.edge → edge、face.corner → corner（这张面的第一个角）、
// edge.point → point（宽 2）。角属于哪张面不是一列：从 face.corner 起顺着 next 走圈（BMesh 的 BMLoop.f）。
// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5；user 11-29：「都拿掉」）：这里不再查。真相六列在不在、样子对不对、点的单位、圈、角的边、边，
//   都由元婴里的几何类型（src/document-model/geometry-type）在落定前和打开文件时查过；这里信它，只把圈读出来。
//   真相六列的单子（原来的 MESH_COLUMNS）也不在这里：要这几列的名字问几何类型的登记（MESH_GEOMETRY_TYPE.truthColumns）。
//   只留一样：照 next 走一圈的步数不超过角的行数，超了抛（规矩现在只在落定前查，手势当中的样子没查过；这一条只防死循环，不是检查。
//   规矩改成每条指令之后查时拿掉——上岸表第 112 件）。
import type { AssetReader, Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { unitEntry } from "../../src/utilities/units/index.ts";   // 单位的登记册（上岸表第 62、97 件）

/** 读出来的一列：行号 × 宽 + 分量。只读。 */
export interface MeshNumbers { readonly length: number; readonly [i: number]: number }
/** 读表用的那几样。domain = 图元的种类（point、corner、face、edge）。 */
export interface MeshTables {
  domains(): readonly string[];
  /** 这种表有几行（含死的）。 */
  rows(domain: string): number;
  alive(domain: string, row: number): boolean;
  /** unit = 带量纲的列写的单位那句话，别的列 = 没有。 */
  columns(domain: string): readonly { readonly name: string; readonly width: number; readonly unit?: string }[];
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
/** 点的位置那一列：一米是多少格（列里的数 ÷ 它 = 米）。照这一列自己写的单位查度量衡小库的登记册（上岸表第 97 件）。
 *  这一列在、单位是登记过的长度，由几何类型和 attribute-unit 保证；查不到 = 抛（只会是程序的毛病）。读点的位置要换成米的地方都问它，不自己写常数。 */
export function pointPositionPerMeter(t: MeshTables): number {
  const unit = t.columns("point").find((x) => x.name === "position")?.unit;
  const u = unitEntry(unit);
  if (!u) throw new Error(`point.position unit ${JSON.stringify(unit)} is not registered`);
  return u.perSI;
}
/** 同上，直接从 asset 那一层问。 */
export function pointPositionPerMeterOf(r: AssetReader, g: Guid): number { return pointPositionPerMeter(meshTablesOf(r, g)); }

/** 每张面的角，照圈的先后。几何必须是几何类型 mesh 落定过的样子（见文件头）。没有第一个角的面 = 没有角的面（空的一段）。 */
export function readMesh(t: MeshTables): FaceRings {
  const nC = t.rows("corner"), nF = t.rows("face");
  const cn = t.column("corner", "next"), fc = t.column("face", "corner"), fch = t.has("face", "corner");
  const start = new Int32Array(nF + 1), ring: number[] = [];
  for (let f = 0; f < nF; f++) {
    start[f] = ring.length;
    if (!t.alive("face", f) || (fch && fch[f] === 0)) continue;
    const c0 = fc[f];
    for (let cur = c0, steps = 0; ; ) {
      if (++steps > nC) throw new Error(`face ${f}: following next from corner ${c0} does not come back`);
      ring.push(cur); cur = cn[cur];
      if (cur === c0) break;
    }
  }
  start[nF] = ring.length;
  return { start, corners: Int32Array.from(ring) };
}

/** 从 asset 那一层读的面和一个 GUID 拼出 MeshTables（原来显示里的 tablesOf 搬过来）。拼出来的东西只在这一次现算里用（表在这期间不许变），用完就扔。 */
export function meshTablesOf(r: AssetReader, g: Guid): MeshTables {
  const got = new Map<string, ReturnType<AssetReader["table"]>>();
  const tab = (k: string) => { let t = got.get(k); if (t === undefined && !got.has(k)) { t = r.table(g, k); got.set(k, t); } return t; };
  return {
    domains: () => r.domains(g),
    rows: (k) => tab(k)?.end ?? 0,
    alive: (k, row) => tab(k)?.alive(row) ?? false,
    columns: (k) => (tab(k)?.columns() ?? []).map((c) => ({ name: c.name, width: c.width ?? 1, ...(c.unit !== undefined ? { unit: c.unit } : {}) })),
    column: (k, n) => { const t = tab(k); if (!t) throw new Error(`meshTablesOf: ${g} has no ${k} table`); return t.column(n); },
    has: (k, n) => tab(k)?.has(n) ?? null,
  };
}

/** 标记列（bool 这类）标没标（显示、吸附对象都用：藏着的面 / 边、锐边……；上岸表第 64 件从显示搬来，edited 2026-11-28 by Claude Fable 5.2）：
 *  不是零就算标着；可以没有值的列，没有值当没标；表里没有这一列 = 都没标；行号 ≥ rows 什么都没标。 */
export function markerOf(geo: MeshTables, domain: string, name: string, rows: number): (r: number) => boolean {
  if (!geo.domains().includes(domain) || !geo.columns(domain).some((c) => c.name === name)) return () => false;
  const v = geo.column(domain, name), h = geo.has(domain, name);
  return (r) => r < rows && (!h || h[r] !== 0) && v[r] !== 0;
}
