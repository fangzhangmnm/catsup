// lib/undo-tables/decl.ts —— 表和列的声明（数据层，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.1；施工单 ai-docs/20261117-episode2-base-workorder.md 第四节、第十二节。
// · 类型照契约：f64 / i32 / u8 / bool 每行 width 个数；guid / text / ints 每行一个。
// · ref = 指着同一块里的哪张表（行号），只许 i32、width 1；被指着的表每行记「被几处指着」（第十二节第 1 条）。
// · grid 只给 f64：内存里放整数格数（第二段乙取代 fileAs）。声明里写的是新建时的格子 { unit, step, bits }；
//   装进来的列带文件里的格子（LoadColumn.grid），一列一个，table.grid(列) 问。数据层不换算（两棵格子不一样的树之间挪东西归上层）。
//   unit 的字怎么读（"1e-6 m" = 一格 1e-6 米）是文件的语义，这里不认：step 由声明的人算好递进来（lib/file-format/schema.ts cellSize），
//   这里只查 unit 不空、step 是正的有限数、bits 是 32 或 64。
// · guid 是 GUID 表自带的一列，声明里不许再写。lib/undo-tables 不认识「占位」：absent 要的话由声明自己写，是普通的一列真假（施工单第十三节红二）。
// · 第三段（edited by Claude Opus 5.5 2026-11-17；施工单第三十七节第 2、3 条）：表名、列名放宽成「不空、没有控制字符、没有点、没有落单的代理」
//   （点是文件里表名和列名之间的分隔；名字照写的字照字比，不归一）；加一种 bytes = 每格一段字节（交进来就不许改，只许整格换；新行 = 空）；
//   u8 列的 width 上限放到 65536（自定义的定宽列按「每行几个字节」装进 u8，一行可以很宽）。
// 本文件不 import 任何东西。

// 第三刀（edited 2026-11-20 by Claude Opus 5.5）：加一种 json = 每格一个不可变的值（由交进来的人冻好），只许整格换；比两格先看是不是同一个，不是才逐样比。和 bytes 一个路数。
export type ColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints" | "bytes" | "json";

export interface ColumnDecl {
  readonly name: string;
  readonly type: ColumnType;
  readonly width?: number;
  readonly optional?: boolean;
  readonly ref?: string;
  readonly unit?: string;
  readonly fill?: number | string | null;
  /** 整数格的列：内存里放 f64 的整数格数。这里写的是新建时的格子；装进来的列带文件里的格子。和 unit 不同时写（格子的 unit 就是这一列的单位）。 */
  readonly grid?: Grid;
  readonly meta?: Readonly<Record<string, unknown>>;
}

/** 一列的格子：unit 原样的字（"1e-6 m"），step = 一格多少（递进来的人照 unit 算好），bits = 文件里的整数宽度。 */
export interface Grid { readonly unit: string; readonly step: number; readonly bits: 32 | 64 }

/** 格子的三样：不合 = 说哪里不合；合 = null。unit 的字不在这里读（文件的语义），只要不空。 */
export function gridProblem(g: unknown): string | null {
  if (typeof g !== "object" || g === null) return "grid must be { unit, step, bits }";
  const o = g as { unit?: unknown; step?: unknown; bits?: unknown };
  if (typeof o.unit !== "string" || !o.unit) return `grid unit ${JSON.stringify(o.unit)} is not a non-empty string`;
  if (typeof o.step !== "number" || !Number.isFinite(o.step) || o.step <= 0) return `grid step ${JSON.stringify(o.step)} is not a positive finite number`;
  if (o.bits !== 32 && o.bits !== 64) return `grid bits ${JSON.stringify(o.bits)} is not 32 or 64`;
  return null;
}

export interface TableDecl {
  readonly name: string;
  readonly guid: boolean;
  readonly columns: readonly ColumnDecl[];
}

/** 一格的值：数 / 一小串数（width > 1 或 ints）/ 文字 / GUID / 一段字节（bytes）/ null（optional 的「没有」）。 */
export type CellValue = number | readonly number[] | string | Uint8Array | null | JsonCell;
/** json 列的一格：交进来之前冻好的值。 */
export type JsonCell = boolean | readonly unknown[] | object;

// 第五刀第一段（edited 2026-11-21 by Claude Opus 5.5）：数的四种收成一张表。别处不许再写「是 f64 就这样、是 i32 就那样」——都从这张表读。
// 一行 = 名字 → 内存里的数组、文件里的 dtype、进门查什么、一行能不能有好几个数（width）、width 上限。加一种 = 加一行。
/** 数的四种：内存里用哪种数组、文件里的 dtype、进门查什么。 */
export const NUMBER_TYPES = Object.freeze({
  f64: Object.freeze({ array: Float64Array, dtype: "F64", wide: true, maxWidth: 64, problem: (x: number): string | null => (Number.isFinite(x) ? null : `${x} is not a finite number`) }),
  i32: Object.freeze({ array: Int32Array, dtype: "I32", wide: true, maxWidth: 64, problem: (x: number): string | null => (!Number.isInteger(x) ? `${x} is not an integer` : x >= -2147483648 && x <= 2147483647 ? null : `${x} is out of range for i32`) }),
  u8: Object.freeze({ array: Uint8Array, dtype: "U8", wide: true, maxWidth: 65536, problem: (x: number): string | null => (!Number.isInteger(x) ? `${x} is not an integer` : x >= 0 && x <= 255 ? null : `${x} is out of range for u8`) }),
  bool: Object.freeze({ array: Uint8Array, dtype: "BOOL", wide: false, maxWidth: 1, problem: (x: number): string | null => (x === 0 || x === 1 ? null : `${x} is not 0 or 1 (bool)`) }),
});
/** 数的四种的名字。 */
export type NumberType = keyof typeof NUMBER_TYPES;
/** 一列数在内存里的样子：表里各行的数组。 */
export type NumberArray = InstanceType<(typeof NUMBER_TYPES)[NumberType]["array"]>;
/** 文件里的 dtype（表里的那四个）。 */
export type NumberDtype = (typeof NUMBER_TYPES)[NumberType]["dtype"];
export const NUMERIC_TYPES: readonly ColumnType[] = Object.freeze(Object.keys(NUMBER_TYPES) as NumberType[]);
export const isNumeric = (t: ColumnType | string): t is NumberType => Object.prototype.hasOwnProperty.call(NUMBER_TYPES, t);
/** 一条 n 个数的新数组（这一种的）。 */
export const makeNumbers = (t: NumberType, n: number): NumberArray => new NUMBER_TYPES[t].array(n);
/** 交进来的数组是不是这一种用的数组。 */
export const isNumbersOf = (t: NumberType, a: unknown): a is NumberArray => a instanceof NUMBER_TYPES[t].array;
/** 文件里的 dtype → 这一种；表外的 = null。 */
export function typeOfDtype(d: string): NumberType | null {
  for (const t of Object.keys(NUMBER_TYPES) as NumberType[]) if (NUMBER_TYPES[t].dtype === d) return t;
  return null;
}
/** GUID 表自带的一列。 */
export const GUID_COLUMN: ColumnDecl = Object.freeze({ name: "guid", type: "guid" });
const AUTO_NAMES = new Set(["guid"]);

export const widthOf = (d: ColumnDecl): number => d.width ?? 1;

/** 名字：不空、没有控制字符（C0、DEL、C1）、没有点、没有落单的代理。 */
const NAME_BAD = /[\u0000-\u001f\u007f-\u009f.]/;
/** 一个名字（表名、列名）合不合法；合法 = null。 */
export function nameProblem(n: unknown): string | null {
  if (typeof n !== "string" || !n) return "name must be a non-empty string";
  if (NAME_BAD.test(n)) return "name must have no control characters and no dots (.has / .bytes / .end are file suffixes; a dot separates table and column)";
  if (LONE_SURROGATE.test(n)) return "name has a lone surrogate (not valid Unicode)";
  return null;
}
/** u8 列一行最多几个；别的数值列最多 64。 */
const MAX_WIDTH = 64;
const GUID_TEXT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export const isGuidText = (s: unknown): s is string => typeof s === "string" && GUID_TEXT.test(s);
export const hasLoneSurrogate = (s: string): boolean => LONE_SURROGATE.test(s);

/** 一个数在这种类型里合不合法；合法 = null，不合 = 人话（英文，给开发看）。 */
export function numberProblem(t: ColumnType, x: unknown): string | null {
  if (typeof x !== "number") return `${String(x)} is not a number`;
  if (isNumeric(t)) return NUMBER_TYPES[t].problem(x);
  if (t === "ints") return NUMBER_TYPES.i32.problem(x);
  return `a number does not fit a ${t} column`;
}

/** 列的声明不合 → 抛（说清哪张表哪一列哪一条）。不查 ref 指着的表在不在（那是块一级的事，checkBlockDecls）。 */
export function checkColumnDecl(d: ColumnDecl, table: string): void {
  const where = `table ${table} column ${String(d?.name)}`;
  const np = nameProblem(d?.name); if (np) throw new Error(`${where}: ${np}`);
  if (AUTO_NAMES.has(d.name)) throw new Error(`${where}: guid comes with guid tables, do not declare it`);
  if (!isNumeric(d.type) && !["guid", "text", "ints", "bytes", "json"].includes(d.type)) throw new Error(`${where}: unknown type ${String(d.type)}`);
  const w = widthOf(d);
  const maxW = isNumeric(d.type) ? NUMBER_TYPES[d.type].maxWidth : MAX_WIDTH;
  if (!Number.isInteger(w) || w < 1 || w > Math.max(maxW, 1)) throw new Error(`${where}: width must be an integer 1–${maxW}`);
  if (w !== 1 && !(isNumeric(d.type) && NUMBER_TYPES[d.type].wide)) throw new Error(`${where}: only ${(Object.keys(NUMBER_TYPES) as NumberType[]).filter((t) => NUMBER_TYPES[t].wide).join(" / ")} columns have a width`);
  if (d.ref !== undefined) {
    if (nameProblem(d.ref)) throw new Error(`${where}: ref must name a table`);
    if (d.type !== "i32" || w !== 1) throw new Error(`${where}: a ref column must be i32 with width 1`);
    if (d.fill !== undefined && d.fill !== null) throw new Error(`${where}: a ref column has no fill (give the row, or make it optional)`);
  }
  if ((d as { fileAs?: unknown }).fileAs !== undefined) throw new Error(`${where}: fileAs is retired; write grid: { unit, step, bits }`);
  if (d.grid !== undefined) {
    if (d.type !== "f64") throw new Error(`${where}: grid is only for f64 columns`);
    const p = gridProblem(d.grid); if (p) throw new Error(`${where}: ${p}`);
    if (d.unit !== undefined) throw new Error(`${where}: a grid column has its unit in grid, not unit`);
  }
  if (d.unit !== undefined && (typeof d.unit !== "string" || !d.unit)) throw new Error(`${where}: unit must be a non-empty string`);
  if (d.type === "guid" && d.fill !== undefined) throw new Error(`${where}: a guid column has no fill`);
  if (d.type === "bytes" && d.fill !== undefined && d.fill !== null) throw new Error(`${where}: a bytes column has no fill (a new row is empty)`);
  if (d.type === "json" && d.fill !== undefined && d.fill !== null) throw new Error(`${where}: a json column has no fill (a new row is null)`);
  const f = d.fill;
  if (f === null) { if (!d.optional) throw new Error(`${where}: fill null (no value) needs optional: true`); }
  else if (f !== undefined) {
    if (isNumeric(d.type)) { const p = numberProblem(d.type, f); if (p) throw new Error(`${where}: fill ${p}`); }
    else if (d.type === "text") { if (typeof f !== "string") throw new Error(`${where}: fill of a text column must be a string`); if (hasLoneSurrogate(f)) throw new Error(`${where}: fill has a lone surrogate`); }
    else throw new Error(`${where}: a ${d.type} column takes no fill`);
  }
}

/** 一张表的声明不合 → 抛。 */
export function checkTableDecl(t: TableDecl): void {
  const np = nameProblem(t?.name); if (np) throw new Error(`table ${String(t?.name)}: ${np}`);
  if (typeof t.guid !== "boolean") throw new Error(`table ${t.name}: guid must be true or false`);
  const seen = new Set<string>();
  for (const c of t.columns) {
    checkColumnDecl(c, t.name);
    if (seen.has(c.name)) throw new Error(`table ${t.name}: column ${c.name} declared twice`);
    seen.add(c.name);
  }
}

/** 一块里的几张表：表名不重复、ref 指着的表在同一块里（跨块一律用 GUID，施工单第十二节）。 */
export function checkBlockDecls(tables: readonly TableDecl[]): void {
  const names = new Set<string>();
  for (const t of tables) { checkTableDecl(t); if (names.has(t.name)) throw new Error(`table ${t.name} declared twice in one block`); names.add(t.name); }
  for (const t of tables) for (const c of t.columns) if (c.ref !== undefined && !names.has(c.ref)) throw new Error(`table ${t.name} column ${c.name}: ref ${c.ref} is not a table of this block (rows are only referenced inside a block; across blocks use GUIDs)`);
}

/** 声明的完整列表（GUID 表把 guid 放在最前）。 */
export function allColumns(t: TableDecl): readonly ColumnDecl[] {
  return t.guid ? [GUID_COLUMN, ...t.columns] : t.columns;
}
