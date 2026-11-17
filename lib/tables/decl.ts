// lib/tables/decl.ts —— 表和列的声明（底座，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.1；施工单 ai-docs/20261117-episode2-base-workorder.md 第四节、第十二节。
// · 类型照契约：f64 / i32 / u8 / bool 每行 width 个数；guid / text / ints 每行一个。
// · ref = 指着同一个加工件里的哪张表（行号），只许 i32、width 1；被指着的表每行记「被几处指着」（第十二节第 1 条）。
// · fileAs "i32" 只给 f64：内存里放整数格数，存盘时查（刀 3）。
// · guid、absent 是 GUID 表自带的两列（占位的行），声明里不许再写。
// 本文件不 import 任何东西。

export type ColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints";

export interface ColumnDecl {
  readonly name: string;
  readonly type: ColumnType;
  readonly width?: number;
  readonly optional?: boolean;
  readonly ref?: string;
  readonly unit?: string;
  readonly fill?: number | string | null;
  readonly fileAs?: "i32";
  readonly meta?: Readonly<Record<string, unknown>>;
}

export interface TableDecl {
  readonly name: string;
  readonly guid: boolean;
  readonly columns: readonly ColumnDecl[];
}

/** 一格的值：数 / 一小串数（width > 1 或 ints）/ 文字 / GUID / null（optional 的「没有」）。 */
export type CellValue = number | readonly number[] | string | null;

export const NUMERIC_TYPES: readonly ColumnType[] = Object.freeze(["f64", "i32", "u8", "bool"]);
export const isNumeric = (t: ColumnType): boolean => t === "f64" || t === "i32" || t === "u8" || t === "bool";
/** GUID 表自带的两列。 */
export const GUID_COLUMN: ColumnDecl = Object.freeze({ name: "guid", type: "guid" });
export const ABSENT_COLUMN: ColumnDecl = Object.freeze({ name: "absent", type: "bool" });
const AUTO_NAMES = new Set(["guid", "absent"]);

export const widthOf = (d: ColumnDecl): number => d.width ?? 1;

const NAME = /^[a-z][a-z0-9_]*$/;
const GUID_TEXT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export const isGuidText = (s: unknown): s is string => typeof s === "string" && GUID_TEXT.test(s);
export const hasLoneSurrogate = (s: string): boolean => LONE_SURROGATE.test(s);

/** 一个数在这种类型里合不合法；合法 = null，不合 = 人话（英文，给开发看）。 */
export function numberProblem(t: ColumnType, x: unknown): string | null {
  if (typeof x !== "number") return `${String(x)} is not a number`;
  if (t === "f64") return Number.isFinite(x) ? null : `${x} is not a finite number`;
  if (!Number.isInteger(x)) return `${x} is not an integer`;
  if (t === "i32") return x >= -2147483648 && x <= 2147483647 ? null : `${x} is out of range for i32`;
  if (t === "u8") return x >= 0 && x <= 255 ? null : `${x} is out of range for u8`;
  if (t === "bool") return x === 0 || x === 1 ? null : `${x} is not 0 or 1 (bool)`;
  return `a number does not fit a ${t} column`;
}

/** 列的声明不合 → 抛（说清哪张表哪一列哪一条）。不查 ref 指着的表在不在（那是加工件一级的事，checkPieceDecls）。 */
export function checkColumnDecl(d: ColumnDecl, table: string): void {
  const where = `table ${table} column ${String(d?.name)}`;
  if (typeof d?.name !== "string" || !NAME.test(d.name)) throw new Error(`${where}: name must match ${NAME} (no dots: .has / .bytes / .end are file suffixes)`);
  if (AUTO_NAMES.has(d.name)) throw new Error(`${where}: guid and absent come with guid tables, do not declare them`);
  if (!["f64", "i32", "u8", "bool", "guid", "text", "ints"].includes(d.type)) throw new Error(`${where}: unknown type ${String(d.type)}`);
  const w = widthOf(d);
  if (!Number.isInteger(w) || w < 1 || w > 64) throw new Error(`${where}: width must be an integer 1–64`);
  if (w !== 1 && !(d.type === "f64" || d.type === "i32" || d.type === "u8")) throw new Error(`${where}: only f64 / i32 / u8 columns have a width`);
  if (d.ref !== undefined) {
    if (typeof d.ref !== "string" || !NAME.test(d.ref)) throw new Error(`${where}: ref must name a table`);
    if (d.type !== "i32" || w !== 1) throw new Error(`${where}: a ref column must be i32 with width 1`);
    if (d.fill !== undefined && d.fill !== null) throw new Error(`${where}: a ref column has no fill (give the row, or make it optional)`);
  }
  if (d.fileAs !== undefined && (d.fileAs !== "i32" || d.type !== "f64")) throw new Error(`${where}: fileAs "i32" is only for f64 columns`);
  if (d.unit !== undefined && (typeof d.unit !== "string" || !d.unit)) throw new Error(`${where}: unit must be a non-empty string`);
  if (d.type === "guid" && d.fill !== undefined) throw new Error(`${where}: a guid column has no fill`);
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
  if (typeof t?.name !== "string" || !NAME.test(t.name)) throw new Error(`table ${String(t?.name)}: name must match ${NAME}`);
  if (typeof t.guid !== "boolean") throw new Error(`table ${t.name}: guid must be true or false`);
  const seen = new Set<string>();
  for (const c of t.columns) {
    checkColumnDecl(c, t.name);
    if (seen.has(c.name)) throw new Error(`table ${t.name}: column ${c.name} declared twice`);
    seen.add(c.name);
  }
}

/** 一个加工件里的几张表：表名不重复、ref 指着的表在同一个加工件里（跨加工件一律用 GUID，施工单第十二节）。 */
export function checkPieceDecls(tables: readonly TableDecl[]): void {
  const names = new Set<string>();
  for (const t of tables) { checkTableDecl(t); if (names.has(t.name)) throw new Error(`table ${t.name} declared twice in one piece`); names.add(t.name); }
  for (const t of tables) for (const c of t.columns) if (c.ref !== undefined && !names.has(c.ref)) throw new Error(`table ${t.name} column ${c.name}: ref ${c.ref} is not a table of this piece (rows are only referenced inside a piece; across pieces use GUIDs)`);
}

/** 声明的完整列表（GUID 表把 guid、absent 放在最前）。 */
export function allColumns(t: TableDecl): readonly ColumnDecl[] {
  return t.guid ? [GUID_COLUMN, ABSENT_COLUMN, ...t.columns] : t.columns;
}
