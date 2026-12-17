// src/utilities/attribute-tables/index.ts —— 一份只读的图元表长什么样：有哪几种表、每种哪几列、哪些行活着。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀；user 12-07：整改「读几何的三份做法改成吃递进来的表」）。
// 这个形状原来叫 MeshTables、住网格小库 lib/mesh。它不是多边形网格独有的：任何几何类型的表都是这个形状，
//   派生数据 derived attributes（src/derived-data/derived-attributes）交出来的、以后修改器每一步吃进去吐出来的也是它。所以搬出来，名字里不带 mesh。
//   lib/mesh 里的 MeshTables / meshTablesOf 现在是这里两样的别名（自由建模那边还用老名字，账 = ai-docs/20261123-v2-debt-ledger.md）。
// 这里不认识任何一种几何类型，不认识列的意思，不知道这份表是存着的还是算出来的。
// 只 import 元婴读的面的类型（attributeTablesOf 把读的面拼成这个形状）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ColumnInheritance, DefaultValue } from "../../document-model/undo/index.ts";

/** 读出来的一列：行号 × 宽 + 分量。只读。 */
export interface AttributeNumbers { readonly length: number; readonly [i: number]: number }
/** 一份只读的图元表。domain = 图元的种类（多边形网格 = point、corner、face、edge；别的几何类型有自己的几种）。 */
export interface AttributeTables {
  domains(): readonly string[];
  /** 这种表有几行（含死的）。 */
  rows(domain: string): number;
  alive(domain: string, row: number): boolean;
  /** unit = 带量纲的列写的单位那句话，别的列 = 没有。of = 这一列的数是行号：指着哪一种图元的行（不指着任何一行 = −1）；别的列 = 没有
   *  （2026-12-08 加的，修改器工单第 6 刀：凭空长出来的行在行号列里要填 −1，不是 0）。
   *  inheritance = 这一列自己声明的继承规则，原样（2026-12-09 加的，绘制工单第 3 刀：照来历带列的人读它）；没声明的列、不是存着的表 = 没有。
   *  default_value = 这一列自己声明的「一格凭空来时填什么」，原样（null = NaN；2026-12-17 加的，列的默认值工单第 1 刀）；不是存着的表 = 没有。 */
  columns(domain: string): readonly { readonly name: string; readonly tuple_size: number; readonly unit?: string; readonly of?: string; readonly inheritance?: ColumnInheritance; readonly default_value?: DefaultValue }[];
  /** 整列（行号 × 宽 + 分量）；长度可能比行数 × 宽长，多出来的没有意义。 */
  column(domain: string, name: string): AttributeNumbers;
}

/** 从 asset 那一层读的面和一个 GUID 拼出一份只读的图元表：读到的就是元婴里存着的。
 *  拼出来的东西只在表没被写过的这一段里用（写过之后重新拼）。 */
export function attributeTablesOf(r: AssetReader, g: Guid): AttributeTables {
  const got = new Map<string, ReturnType<AssetReader["table"]>>();
  const tab = (k: string) => { let t = got.get(k); if (t === undefined && !got.has(k)) { t = r.table(g, k); got.set(k, t); } return t; };
  return {
    domains: () => r.domains(g),
    rows: (k) => tab(k)?.end ?? 0,
    alive: (k, row) => tab(k)?.alive(row) ?? false,
    columns: (k) => (tab(k)?.columns() ?? []).map((c) => ({ name: c.name, tuple_size: c.tuple_size ?? 1, ...(c.unit !== undefined ? { unit: c.unit } : {}), ...(c.type === "index" && c.of !== undefined ? { of: c.of } : {}), ...(c.inheritance !== undefined ? { inheritance: c.inheritance } : {}), ...(c.default_value !== undefined ? { default_value: c.default_value } : {}) })),
    column: (k, n) => { const t = tab(k); if (!t) throw new Error(`attributeTablesOf: ${g} has no ${k} table`); return t.column(n); },
  };
}

// ---- 一份表整份换成另一份（修改器工单第 5 刀「应用」，2026-12-08 Claude Opus 5.5）
// 两样，都不认识任何一种几何类型、任何一列的意思：
//   · 一份表和普通 JSON 来回（命令的参数里传整份表用）。
//   · 「存着的那一份要怎么改才成为给的那一份」：照行号一行一行对，算出加几行、加哪几列、哪几格要写、删哪几行。
//     给的那一份的行号列已经指着它自己的行，照原来的行号写回去就还对；所以只认「存着的行在前、加的在末尾」这一种（表加行从末尾往后发）。

/** 一份表的 JSON：每种图元的行数、死的行号、每一列的宽和数（行数 × 宽，死的行也占位）。
 *  数里的 NaN 写成 null（JSON 里没有 NaN；JSON.stringify 自己也是这么写的），读回来是 NaN（绘制工单第 3 刀，2026-12-09：default_value 里有 null 的列里 NaN = 「没有」）。 */
export type AttributeTablesJson = { readonly [domain: string]: { readonly rows: number; readonly dead: readonly number[]; readonly columns: { readonly [name: string]: { readonly tuple_size: number; readonly values: readonly (number | null)[] } } } };

export function tablesToJson(t: AttributeTables): AttributeTablesJson {
  const out: Record<string, AttributeTablesJson[string]> = {};
  for (const d of t.domains()) {
    const rows = t.rows(d), dead: number[] = [], columns: Record<string, { tuple_size: number; values: (number | null)[] }> = {};
    for (let r = 0; r < rows; r++) if (!t.alive(d, r)) dead.push(r);
    for (const c of t.columns(d)) { const v = t.column(d, c.name), n = rows * c.tuple_size, a = new Array<number | null>(n); for (let i = 0; i < n; i++) { const x = v[i]; a[i] = x !== x ? null : x; } columns[c.name] = { tuple_size: c.tuple_size, values: a }; }
    out[d] = { rows, dead, columns };
  }
  return out;
}

/** JSON 读回成一份只读的表；样子不对 = 一句英文。 */
export function tablesFromJson(j: unknown): AttributeTables | string {
  if (!j || typeof j !== "object" || Array.isArray(j)) return "tables is a dictionary of domain to { rows, dead, columns }";
  const J = j as Record<string, { rows?: unknown; dead?: unknown; columns?: unknown }>;
  for (const [d, t] of Object.entries(J)) {
    if (!t || typeof t !== "object" || !Number.isInteger(t.rows) || (t.rows as number) < 0) return `${d}: rows is a whole number`;
    if (!Array.isArray(t.dead) || !t.dead.every((r) => Number.isInteger(r) && r >= 0 && r < (t.rows as number))) return `${d}: dead is a list of row numbers`;
    if (!t.columns || typeof t.columns !== "object" || Array.isArray(t.columns)) return `${d}: columns is a dictionary`;
    for (const [n, c] of Object.entries(t.columns as Record<string, { tuple_size?: unknown; values?: unknown }>)) {
      if (!c || !Number.isInteger(c.tuple_size) || (c.tuple_size as number) < 1 || !Array.isArray(c.values) || c.values.length !== (t.rows as number) * (c.tuple_size as number) || !c.values.every((x) => typeof x === "number" || x === null)) return `${d}.${n}: { tuple_size, values } with rows × tuple_size numbers (null = NaN)`;
    }
  }
  const T = J as unknown as AttributeTablesJson, dead = new Map(Object.entries(T).map(([d, t]) => [d, new Set(t.dead)]));
  const read = new Map<string, readonly number[]>();   // 有 null 的列换成 NaN 的那一份（用到才换）
  return {
    domains: () => Object.keys(T),
    rows: (d) => T[d]?.rows ?? 0,
    alive: (d, r) => !!T[d] && r >= 0 && r < T[d].rows && !dead.get(d)!.has(r),
    columns: (d) => Object.entries(T[d]?.columns ?? {}).map(([name, c]) => ({ name, tuple_size: c.tuple_size })),
    column: (d, n) => {
      const c = T[d]?.columns[n];
      if (!c) throw new Error(`tablesFromJson: no column ${d}.${n}`);
      if (!c.values.includes(null)) return c.values as readonly number[];
      const key = `${d}\u0000${n}`;
      let v = read.get(key);
      if (!v) read.set(key, (v = c.values.map((x) => (x === null ? NaN : x))));
      return v;
    },
  };
}

/** 一种图元要怎么改：先加列（声明由改的人定）、再加行、再写格子、最后删行。 */
export interface TableEdits {
  readonly domain: string;
  readonly addColumns: readonly string[];
  readonly addRows: number;
  readonly set: readonly { readonly name: string; readonly rows: readonly number[]; readonly values: readonly number[] }[];
  readonly removeRows: readonly number[];
}

const sameNumber = (a: number, b: number): boolean => a === b || (a !== a && b !== b);

/** 存着的那一份（stored）要怎么改才成为给的那一份（to）。
 *  · 行：to 多出来的在末尾加；to 里死的、stored 里活着的 = 删；stored 多出来的活着的 = 删；stored 里死、to 里活 = 改不成（一句英文）。
 *  · 列：to 有、stored 没有 = 加；宽不一样 = 改不成。stored 有、to 没有 = 改不成（不替人删列）。
 *  · 格子：只写和 stored 不一样的、新加的行；死的行不写。
 *  · to 有、stored 没有的图元种类 = 改不成。没有要改的种类不出现在结果里。 */
export function tableEdits(stored: AttributeTables, to: AttributeTables): readonly TableEdits[] | string {
  const out: TableEdits[] = [], has = stored.domains();
  for (const d of to.domains()) {
    if (!has.includes(d)) return `there is no ${d} table to write into`;
    const nS = stored.rows(d), nT = to.rows(d), removeRows: number[] = [];
    for (let r = 0; r < Math.max(nS, nT); r++) {
      const was = r < nS && stored.alive(d, r), now = r < nT && to.alive(d, r);
      if (now && !was && r < nS) return `${d} row ${r} is dead in the stored tables and alive in the given ones`;
      if ((was && !now) || (r >= nS && !now)) removeRows.push(r);   // 末尾加了又是死的 = 加了再删，行号照给的那一份排
    }
    const mine = stored.columns(d), theirs = to.columns(d);
    for (const c of mine) if (!theirs.some((x) => x.name === c.name)) return `the given ${d} table has no column ${c.name}`;
    const addColumns: string[] = [], set: { name: string; rows: number[]; values: number[] }[] = [];
    for (const c of theirs) {
      const old = mine.find((x) => x.name === c.name);
      if (old && old.tuple_size !== c.tuple_size) return `${d}.${c.name} is ${old.tuple_size} wide in the stored tables and ${c.tuple_size} in the given ones`;
      if (!old) addColumns.push(c.name);
      const v = to.column(d, c.name), s = old ? stored.column(d, c.name) : null, w = c.tuple_size, rows: number[] = [], values: number[] = [];
      for (let r = 0; r < nT; r++) {
        if (!to.alive(d, r)) continue;
        let differs = !s || r >= nS;
        for (let k = 0; !differs && k < w; k++) differs = !sameNumber(v[r * w + k], s![r * w + k]);
        if (!differs) continue;
        rows.push(r);
        for (let k = 0; k < w; k++) values.push(v[r * w + k]);
      }
      if (rows.length) set.push({ name: c.name, rows, values });
    }
    const addRows = Math.max(0, nT - nS);
    if (addColumns.length || addRows || set.length || removeRows.length) out.push({ domain: d, addColumns, addRows, set, removeRows });
  }
  return out;
}
