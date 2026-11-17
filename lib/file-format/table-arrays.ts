// lib/file-format/table-arrays.ts —— 一块（common、一棵树）的表在 .safetensors 里是哪些数组；整块解成普通的数组（第 2 集刀 3；第二段乙从 block-codec.ts 拆出来）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 为什么拆出来（施工单第二十八节）：只读的路也要整块解开、查规矩，它不许碰 lib/undo-tables（连 import type 也不许）。
// 解出来的样子（PlainTable / PlainColumn）和 lib/undo-tables 的 LoadTable / LoadColumn 结构上一样：能改的那条路直接递给 Doc.loadBlock。
// 写（encodeTablesBlock）要内存里的表，留在 block-codec.ts；两边用同一张「每一列是哪几个数组」的表（SPECS），不写两份。
//
// · 一列 = 一个或几个数组，名字 `<表>.<列>`：数 / 真假 = 一个数组（width > 1 → [行, width]）；文字 = `.bytes` + `.end`；
//   一串整数 = `.data` + `.end`；GUID = [行, 16] 的 U8；可以没有的另有 `.has`（[行]）。
// · 说明：`unit.<数组>`、`ref.<数组>` = 指着的表、`omitted.<数组>` = 省掉的数组（omitted.ts）。
// 读（decodeTablesBlock）：
// · 每个声明了的数组要么在、要么说明里写了 omitted；一张表一个都没有 = 零行（第 26 条）；只缺几个 = 报错（第 43 条）。
// · 数的种类、形状、行数逐个核；unit. / ref. 和声明不一样 = 报错（文件就是语义，不替人换算）。
// · 整数格的列照文件（提案 7.2）：I32 / I64 都收，unit.<数组> 只要 cellSize 认得就收，不和声明里的比；
//   解出来的列带着这个格子。I64 的值绝对值超过 2^53 = 整块拒，点名哪一行。这张表一行都没有 = 用声明里新建时的格子。
// · 记号：每一列、每张表的行照文件的戳给（stamps.ts；调的人递进这一块的戳）。
// · 不认识的数组、不认识的说明 = 不理，进「没理的东西」的名单（第 27 条）。哪些算不认识只在 ignoredInHeader 一处判。
//   填充数组 padding 不理，也不算不认识（第二十七节第 12 条）。
// · 引用的行号在不在范围里这里先拦（说是哪个数组）；角色、摆放、父亲链这些规矩归 rules.ts。
// 本文件只 import lib/binary-layout 和本目录的 schema.ts、paths.ts、omitted.ts、stamps.ts、errors.ts。

import { readSafetensors, type Dtype, type SafeHeader, type Tensor } from "../binary-layout/index.ts";
import { BLOCK_TABLES, cellSize, type SchemaColumn, type SchemaGrid, type SchemaTable } from "./schema.ts";
import { PADDING } from "./paths.ts";
import { parseOmitted } from "./omitted.ts";
import { columnStamp, rowsStamp, type Token } from "./stamps.ts";
import { FileFormatError } from "./errors.ts";

/** 这一块的数组读不了 / 存不了：明说哪一块、哪个数组、为什么。是一种 FileFormatError。 */
export class BlockFormatError extends FileFormatError {
  constructor(message: string) { super(message); this.name = "BlockFormatError"; }
}

// ───────────── GUID ─────────────

export function guidBytes(g: string): Uint8Array {
  const h = g.replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/.test(h)) throw new BlockFormatError(`not a GUID: ${g}`);
  const b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) b[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return b;
}
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
export function guidText(b: Uint8Array, at = 0): string {
  let h = "";
  for (let i = 0; i < 16; i++) { h += HEX[b[at + i]]; if (i === 3 || i === 5 || i === 7 || i === 9) h += "-"; }
  return h;
}

// ───────────── 每一列在文件里是哪几个数组 ─────────────

export type Part = "value" | "has" | "bytes" | "end" | "data";
export interface ArraySpec { readonly table: string; readonly col: SchemaColumn; readonly part: Part; readonly dtype: Tensor["dtype"]; readonly width: number }

export const widthOf = (c: SchemaColumn): number => c.width ?? 1;
export const gridDtype = (bits: 32 | 64): Dtype => (bits === 64 ? "I64" : "I32");
/** 这一列的数在文件里的种类（整数格的列 = 声明里新建时的格子；文件里实际是哪种照文件，见 isGridValue）。 */
const valueDtype = (c: SchemaColumn): Tensor["dtype"] =>
  c.type === "f64" ? (c.grid ? gridDtype(c.grid.bits) : "F64") : c.type === "i32" ? "I32" : c.type === "u8" || c.type === "guid" ? "U8" : "BOOL";
/** 整数格的列的数那个数组：种类、单位照文件。 */
export const isGridValue = (s: ArraySpec): boolean => s.part === "value" && s.col.grid !== undefined;
export const allCols = (t: SchemaTable): readonly SchemaColumn[] => (t.guid ? [{ name: "guid", type: "guid" } as SchemaColumn, ...t.columns] : t.columns);

/** 一张表的声明在文件里展开成哪些数组（名字 → 怎么读）。 */
function arraysOf(t: SchemaTable): Map<string, ArraySpec> {
  const m = new Map<string, ArraySpec>();
  for (const c of allCols(t)) {
    const base = `${t.name}.${c.name}`;
    if (c.type === "text") { m.set(`${base}.bytes`, { table: t.name, col: c, part: "bytes", dtype: "U8", width: 1 }); m.set(`${base}.end`, { table: t.name, col: c, part: "end", dtype: "I32", width: 1 }); }
    else if (c.type === "ints") { m.set(`${base}.data`, { table: t.name, col: c, part: "data", dtype: "I32", width: 1 }); m.set(`${base}.end`, { table: t.name, col: c, part: "end", dtype: "I32", width: 1 }); }
    else m.set(base, { table: t.name, col: c, part: "value", dtype: valueDtype(c), width: c.type === "guid" ? 16 : widthOf(c) });
    if (c.optional) m.set(`${base}.has`, { table: t.name, col: c, part: "has", dtype: "BOOL", width: 1 });
  }
  return m;
}
/** 表名 → 这张表的数组。 */
export const SPECS: ReadonlyMap<string, ReadonlyMap<string, ArraySpec>> = new Map(BLOCK_TABLES.map((t) => [t.name, arraysOf(t)]));
/** 数组名 → 怎么读（一块里所有声明了的数组）。 */
export const ALL_SPECS: ReadonlyMap<string, ArraySpec> = new Map([...SPECS.values()].flatMap((m) => [...m]));
/** 能省的数组：定长的数 / 真假、不是引用、不是 GUID。 */
export const omittable = (s: ArraySpec): boolean => (s.part === "value" || s.part === "has") && s.col.type !== "guid" && s.col.type !== "text" && s.col.type !== "ints" && !(s.part === "value" && s.col.ref !== undefined);
/** 登记的缺省（省列只省这个值）。 */
export const defaultOf = (s: ArraySpec): number => (s.part === "has" ? 0 : typeof s.col.fill === "number" ? s.col.fill : 0);
/** 决定行数的数组：定长的、`.end`。`.bytes` / `.data` 的长度是别的。 */
export const rowShaped = (s: ArraySpec): boolean => s.part !== "bytes" && s.part !== "data";

/** 一块里一个声明了的数组：哪张表、哪一列、在文件里的种类、每行几个。不是声明了的 = null。 */
export function arraySpec(name: string): ArraySpec | null { return ALL_SPECS.get(name) ?? null; }

const META_KINDS = ["unit", "ref", "range", "omitted"];
/** 说明的一个键：认识的（种类认识、说的是一个声明了的数组）= { kind, arr }；不认识 = null。 */
export function knownMeta(k: string): { kind: string; arr: string } | null {
  const dot = k.indexOf(".");
  if (dot < 0) return null;
  const kind = k.slice(0, dot), arr = k.slice(dot + 1);
  return META_KINDS.includes(kind) && ALL_SPECS.has(arr) ? { kind, arr } : null;
}

/**
 * 一块的头里有哪些不认识的东西（第 27 条、施工单第二十节第 2 条）：契约里没有的数组（`<数组名>`），不认识的说明（`meta:<键>`；
 * 说的是一个不认识的数组的，那个数组已经点了名，不再另列）。padding 不算。读的时候、存盘前看没装的块的头，都用这一个。只看头，不读数据。
 */
export function ignoredInHeader(h: SafeHeader): string[] {
  const out: string[] = [];
  const unknownArrays = new Set<string>();
  for (const name of h.arrays.keys()) if (name !== PADDING && !ALL_SPECS.has(name)) { out.push(name); unknownArrays.add(name); }
  for (const k of Object.keys(h.meta)) {
    if (knownMeta(k)) continue;
    const dot = k.indexOf(".");
    if (dot >= 0 && unknownArrays.has(k.slice(dot + 1))) continue;
    out.push(`meta:${k}`);
  }
  return out;
}

// ───────────── 解出来的样子（和 lib/undo-tables 的 LoadTable / LoadColumn 结构上一样）─────────────

export interface PlainColumn {
  /** 数值列：按行连着 width 个（整数格的列 = f64 的整数格数）。 */
  readonly num?: Float64Array | Int32Array | Uint8Array;
  /** 文字 / GUID / 一串数。 */
  readonly vals?: readonly unknown[];
  /** 可以没有的列：每行有没有。 */
  readonly has?: Uint8Array;
  readonly token: Token;
  /** 整数格的列：文件里的格子。 */
  readonly grid?: SchemaGrid;
}
export interface PlainTable { readonly rows: number; readonly columns: ReadonlyMap<string, PlainColumn>; readonly rowsToken: Token }
export interface DecodedBlock {
  /** 每张声明了的表都在（零行的也在）。 */
  readonly tables: ReadonlyMap<string, PlainTable>;
  /** 不认识的数组、说明（`<数组名>` / `meta:<键>`）。 */
  readonly ignored: readonly string[];
}

// ───────────── 读 ─────────────

/**
 * .safetensors 的字节 → 每张表的数组。结构不对 = BlockFormatError（说是哪一块、哪个数组）。
 * stamp = 这一块的戳（stamps.ts stampOf；zip 目录里的 crc 和长度）：每一列、每张表的行的记号由它来。
 */
export function decodeTablesBlock(bytes: Uint8Array, what: string, stamp: Token): DecodedBlock {
  let f: ReturnType<typeof readSafetensors>;
  try { f = readSafetensors(bytes); } catch (e) { throw new BlockFormatError(`${what}: ${e instanceof Error ? e.message : String(e)}`); }
  const ignored = ignoredInHeader(f.header);
  const present = new Map<string, Tensor>();
  for (const [name, t] of f.tensors) if (ALL_SPECS.has(name)) present.set(name, t);
  const omitted = new Map<string, number>();
  const omittedDtype = new Map<string, Dtype>();
  const gridUnit = new Map<string, string>();
  for (const [k, v] of Object.entries(f.header.meta)) {
    const m = knownMeta(k);
    if (!m) continue;
    const { kind, arr } = m;
    const s = ALL_SPECS.get(arr)!;
    const where = `${what} ${k}`;
    if (kind === "omitted") {
      if (!omittable(s)) throw new BlockFormatError(`${where}: this array cannot be omitted (only fixed-width numbers and booleans that are not references)`);
      if (present.has(arr)) throw new BlockFormatError(`${where}: the array is written and also omitted`);
      let o;
      try { o = parseOmitted(v, where); } catch (e) { throw new BlockFormatError(e instanceof Error ? e.message : String(e)); }
      const shapeWant = s.width === 1 ? "[]" : `[${s.width}]`;
      const dtypeOk = isGridValue(s) ? o.dtype === "I32" || o.dtype === "I64" : o.dtype === s.dtype;
      if (!dtypeOk || JSON.stringify(o.rowShape) !== shapeWant) throw new BlockFormatError(`${where}: the file says ${o.dtype} ${JSON.stringify(o.rowShape)} per row, the contract says ${isGridValue(s) ? "I32 or I64" : s.dtype} ${shapeWant}`);
      omitted.set(arr, o.value);
      omittedDtype.set(arr, o.dtype);
    } else if (kind === "unit" && isGridValue(s)) {
      if (cellSize(v) === null) throw new BlockFormatError(`${where}: the file's cell size "${v}" is not "<positive number> m"`);
      gridUnit.set(arr, v);
    } else if (kind === "unit") {
      const want = s.col.unit;
      const carrier = s.col.type === "ints" ? s.part === "data" : s.part === "value" && s.col.type !== "text" && s.col.type !== "guid";
      if (!want || !carrier) throw new BlockFormatError(`${where}: the contract gives this array no unit, the file says "${v}"`);
      if (v !== want) throw new BlockFormatError(`${where}: the file says "${v}", the contract says "${want}" (no conversion is made)`);
    } else if (kind === "ref") {
      if (s.part !== "value" || s.col.ref === undefined) throw new BlockFormatError(`${where}: this array is not a reference`);
      if (v !== s.col.ref) throw new BlockFormatError(`${where}: the file says it points into "${v}", the contract says "${s.col.ref}"`);
    } else throw new BlockFormatError(`${where}: no array of a block is split into runs`);
  }
  const tables = new Map<string, PlainTable>();
  for (const td of BLOCK_TABLES) {
    const specs = SPECS.get(td.name)!;
    const names = [...specs.keys()];
    const here = names.filter((n) => present.has(n) || omitted.has(n));
    let n = 0;
    if (here.length) {
      const sized = names.filter((nm) => present.has(nm) && rowShaped(specs.get(nm)!));
      if (!sized.length) throw new BlockFormatError(`${what}: table ${td.name} has only omitted arrays, its row count is unknown`);
      n = present.get(sized[0])!.shape[0] ?? 0;
      const missing = names.filter((nm) => !present.has(nm) && !omitted.has(nm));
      if (missing.length) throw new BlockFormatError(`${what}: table ${td.name} is missing ${missing.join(", ")} (and the metadata does not mark them omitted)`);
      for (const nm of names) {
        const t = present.get(nm);
        if (!t) continue;
        const s = specs.get(nm)!;
        if (isGridValue(s)) { if (t.dtype !== "I32" && t.dtype !== "I64") throw new BlockFormatError(`${what}: ${nm} is ${t.dtype}, integer cells are I32 or I64`); }
        else if (t.dtype !== s.dtype) throw new BlockFormatError(`${what}: ${nm} is ${t.dtype}, the contract says ${s.dtype}`);
        if (s.part === "bytes" || s.part === "data") { if (t.shape.length !== 1) throw new BlockFormatError(`${what}: ${nm} shape ${JSON.stringify(t.shape)} should be one list`); continue; }
        const shapeOk = s.width === 1 ? t.shape.length === 1 : t.shape.length === 2 && t.shape[1] === s.width;
        if (!shapeOk) throw new BlockFormatError(`${what}: ${nm} shape ${JSON.stringify(t.shape)}, the contract wants ${s.width === 1 ? "[rows]" : `[rows, ${s.width}]`}`);
        if (t.shape[0] !== n) throw new BlockFormatError(`${what}: ${nm} has ${t.shape[0]} rows, ${sized[0]} has ${n}`);
      }
    }
    const columns = new Map<string, PlainColumn>();
    for (const c of allCols(td)) {
      const base = `${td.name}.${c.name}`;
      const token = columnStamp(stamp, td.name, c.name);
      const has = c.optional ? fixedOf(`${base}.has`, specs, present, omitted, n) as Uint8Array : undefined;
      if (c.type === "guid") {
        const d = n ? present.get(base)!.data as Uint8Array : new Uint8Array(0);
        columns.set(c.name, { vals: Array.from({ length: n }, (_, i) => guidText(d, i * 16)), token });
      } else if (c.type === "text") {
        const b = n ? present.get(`${base}.bytes`)!.data as Uint8Array : new Uint8Array(0), e = n ? present.get(`${base}.end`)!.data as Int32Array : new Int32Array(0);
        columns.set(c.name, { vals: textRows(b, e, n, `${what}: ${base}`), has, token });
      } else if (c.type === "ints") {
        const d = n ? present.get(`${base}.data`)!.data as Int32Array : new Int32Array(0), e = n ? present.get(`${base}.end`)!.data as Int32Array : new Int32Array(0);
        const vals: number[][] = [];
        let at = 0;
        for (let i = 0; i < n; i++) {
          if (e[i] < at || e[i] > d.length) throw new BlockFormatError(`${what}: ${base}.end goes backwards or past the data at row ${i}`);
          vals.push(Array.from(d.subarray(at, e[i])));
          at = e[i];
        }
        if (at !== d.length) throw new BlockFormatError(`${what}: ${base}.data has ${d.length - at} numbers after the last row`);
        columns.set(c.name, { vals, has, token });
      } else if (c.grid) {
        columns.set(c.name, { ...gridOf(base, c, specs.get(base)!, present, omitted, omittedDtype, gridUnit, n, what), has, token });
      } else {
        const raw = fixedOf(base, specs, present, omitted, n);
        const num = c.type === "f64" ? (raw instanceof Float64Array ? raw : Float64Array.from(raw)) : raw;
        columns.set(c.name, { num, has, token });
      }
    }
    tables.set(td.name, { rows: n, columns, rowsToken: rowsStamp(stamp, td.name) });
  }
  // 引用的行号在不在范围里（规矩的检查和装载都假定在；这里先拦，说是哪个数组）
  for (const td of BLOCK_TABLES) {
    const t = tables.get(td.name)!;
    for (const c of td.columns) {
      if (c.ref === undefined) continue;
      const lim = tables.get(c.ref)!.rows, col = t.columns.get(c.name)!, v = col.num!, has = col.has;
      for (let i = 0; i < t.rows; i++) {
        if (has && has[i] === 0) continue;
        if (v[i] < 0 || v[i] >= lim) throw new BlockFormatError(`${what}: ${td.name}.${c.name} row ${i} points at row ${v[i]} of ${c.ref}, which has ${lim} rows`);
      }
    }
  }
  return { tables, ignored };
}

/** 文字的一列：`.bytes` 按 `.end` 切成每行一段 UTF-8。不对 = BlockFormatError（what = 说是哪一个）。 */
export function textRows(b: Uint8Array, e: Int32Array, n: number, what: string): string[] {
  const dec = new TextDecoder("utf-8", { fatal: true }), vals: string[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    if (e[i] < at || e[i] > b.length) throw new BlockFormatError(`${what}.end goes backwards or past the bytes at row ${i}`);
    try { vals.push(dec.decode(b.subarray(at, e[i]))); } catch { throw new BlockFormatError(`${what} row ${i} is not UTF-8`); }
    at = e[i];
  }
  if (at !== b.length) throw new BlockFormatError(`${what}.bytes has ${b.length - at} bytes after the last row`);
  return vals;
}

/** 整数格的列：格子照文件（种类 I32 / I64、unit.<数组>），值放成 f64 的整数格数。I64 超出 ±2^53 = 拒，点名哪一行。 */
function gridOf(name: string, c: SchemaColumn, s: ArraySpec, present: Map<string, Tensor>, omitted: Map<string, number>, omittedDtype: Map<string, Dtype>, gridUnit: Map<string, string>, n: number, what: string): { num: Float64Array; grid: SchemaGrid } {
  const t = present.get(name);
  const dtype = t ? t.dtype : omittedDtype.get(name);
  if (dtype === undefined) return { num: new Float64Array(0), grid: c.grid! };   // 这张表一个数组都没写（零行）：用声明里新建时的格子
  const unit = gridUnit.get(name);
  if (unit === undefined) throw new BlockFormatError(`${what}: ${name} holds integer cells but the file gives no unit.${name} (the cell size)`);
  const grid: SchemaGrid = { unit, step: cellSize(unit)!, bits: dtype === "I64" ? 64 : 32 };
  const len = n * s.width, num = new Float64Array(len);
  if (!t) { if (len) num.fill(omitted.get(name) ?? 0); return { num, grid }; }
  if (t.data instanceof BigInt64Array) num.set(exactI64(t.data, `${what}: ${name}`, s.width));
  else num.set(t.data as ArrayLike<number>);
  return { num, grid };
}

/** I64 → f64，一个不差：绝对值超过 2^53 = 拒（f64 放不精确），点名哪一行。 */
export function exactI64(d: BigInt64Array, what: string, width = 1): Float64Array {
  const out = new Float64Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (v > 9007199254740992n || v < -9007199254740992n) throw new BlockFormatError(`${what} row ${Math.floor(i / width)} is ${v}, beyond ±2^53 (an f64 cannot hold it exactly); the block is not loaded`);
    out[i] = Number(v);
  }
  return out;
}

function fixedOf(name: string, specs: ReadonlyMap<string, ArraySpec>, present: Map<string, Tensor>, omitted: Map<string, number>, n: number): Float64Array | Int32Array | Uint8Array {
  const s = specs.get(name)!;
  const len = n * s.width;
  const mk = (): Float64Array | Int32Array | Uint8Array => (s.dtype === "F64" ? new Float64Array(len) : s.dtype === "I32" ? new Int32Array(len) : new Uint8Array(len));
  const t = present.get(name);
  if (t) { const out = mk(); out.set(t.data as ArrayLike<number>); return out; }
  const out = mk();
  if (n) out.fill(omitted.get(name) ?? 0);
  return out;
}

/** 几何的块里名单用的数组：每个 `<表>.guid`（这份几何指着外面的 GUID），按名字排。 */
export function geometryNamesFirst(names: Iterable<string>): string[] {
  return [...names].filter((n) => n.endsWith(".guid") && n.split(".").length === 2).sort();
}
