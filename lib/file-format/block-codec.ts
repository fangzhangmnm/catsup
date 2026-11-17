// lib/file-format/block-codec.ts —— 一块（common、一棵树）⇄ 一份 .safetensors 的字节（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约第三稿第三节 + 第一稿第三节的写法；施工单第十二节第 7 条（省列）、第十六节「写」、第十九节第 5 条（ref. / range. 写进说明）。
//
// 写（encodeTablesBlock）：只读表，不改表（第 62 条）。
// · 去掉空位、行号按原来的先后排紧，本块里的引用跟着换（第 25 条）。
// · 没人指着的占位行不写（第 56 条）。零行的表一个数组都不写（第 26 条）。
// · 一列 = 一个或几个数组，名字 `<表>.<列>`：数 / 真假 = 一个数组（width > 1 → [行, width]）；文字 = `.bytes` + `.end`；
//   一串整数 = `.data` + `.end`；GUID = [行, 16] 的 U8；可以没有的另有 `.has`（[行]）。
// · 说明：`unit.<数组>`（声明了单位的）、`ref.<数组>` = 指着的表（引用列）、`omitted.<数组>` = 省掉的数组的类型、每行的形状、那个值（写法见 omitted.ts）。
// · 数组的先后：名单用的那几个（NAMES_FIRST：entity.guid、entity.absent、place_tree.tree）排最前面，别的照官方库的排法接在后面
//   （契约第三稿第三节、施工单第二十节第 1 条）。取名单只解开头。
// · 省列（我定的写法，报统筹）：只省「定长的数 / 真假」数组（含 `.has`），而且整列每个数都等于登记的缺省（fill，没有就是 0；
//   `.has` 的缺省是 0）。引用列不省（它的 ref. 说明要指着一个真有的数组）；文字、一串整数、GUID 不省。
//   读的时候以文件里写的值为准（第 47 条），不看登记的缺省。
// · 整数格的列（位置；声明里带 grid，第二段乙取代 fileAs）照这一列自己的格子写：bits 32 = I32、64 = I64，unit.<数组> = 这一格多少米。
//   不是整数、超出 32 位（I32）/ 超出 ±2^53（I64）= 存不了，点名哪一块哪张表哪一列哪一行（第 38 条）。
//   −0 在整数格里就是 0（整数没有负零）：存成 0，读回来是 0。
// 读（decodeTablesBlock）：
// · 每个声明了的数组要么在、要么说明里写了 omitted；一张表一个都没有 = 零行（第 26 条）；只缺几个 = 报错（第 43 条）。
// · 数的种类、形状、行数逐个核；unit. / ref. 和声明不一样 = 报错（文件就是语义，不替人换算）。
// · 整数格的列照文件（提案 7.2）：I32 / I64 都收，unit.<数组> 只要是「一个正的有限数 + 空格 + m」就收，不和声明里的比；
//   装进去的列带着这个格子（LoadColumn.grid）。I64 的值绝对值超过 2^53 = 整块拒装，点名哪一行。这张表一行都没有 = 用声明里新建时的格子。
// · 记号（第二段乙）：每一列、每张表的行照文件的戳给（stamps.ts；调的人递进这一块的戳）。
// · 不认识的数组、不认识的说明 = 不理，进「没理的东西」的名单（第 27 条）。哪些算不认识只在 ignoredInHeader 一处判，存盘看头时用同一个。
// · 引用的范围、「没有」的格里有没有值，由 lib/undo-tables 装载时的自检查（Doc.loadBlock）。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import { gridStep, type LoadColumn, type LoadTable, type Block, type Grid, type Table, type TableDecl, type ColumnDecl, type Token } from "../undo-tables/index.ts";
import { readSafetensors, writeSafetensors, type Dtype, type SafeHeader, type Tensor, type TensorData } from "../binary-layout/index.ts";
import { columnStamp, rowsStamp } from "./stamps.ts";
import { BLOCK_TABLES, NAMES_FIRST } from "./decls.ts";
import { omittedText, parseOmitted } from "./omitted.ts";

/** 这一块读不了 / 存不了：明说哪一块、哪个数组、为什么。 */
export class BlockFormatError extends Error {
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

type Part = "value" | "has" | "bytes" | "end" | "data";
interface ArraySpec { readonly table: string; readonly col: ColumnDecl; readonly part: Part; readonly dtype: Tensor["dtype"]; readonly width: number }

const widthOf = (c: ColumnDecl): number => c.width ?? 1;
const gridDtype = (bits: 32 | 64): Dtype => (bits === 64 ? "I64" : "I32");
/** 这一列的数在文件里的种类（整数格的列 = 声明里新建时的格子；文件里实际是哪种照文件，见 isGridValue）。 */
const valueDtype = (c: ColumnDecl): Tensor["dtype"] =>
  c.type === "f64" ? (c.grid ? gridDtype(c.grid.bits) : "F64") : c.type === "i32" ? "I32" : c.type === "u8" || c.type === "guid" ? "U8" : "BOOL";
/** 整数格的列的数那个数组：种类、单位照文件。 */
const isGridValue = (s: ArraySpec): boolean => s.part === "value" && s.col.grid !== undefined;
const allCols = (t: TableDecl): readonly ColumnDecl[] => (t.guid ? [{ name: "guid", type: "guid" } as ColumnDecl, ...t.columns] : t.columns);

/** 一张表的声明在文件里展开成哪些数组（名字 → 怎么读）。 */
function arraysOf(t: TableDecl): Map<string, ArraySpec> {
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
const SPECS: Map<string, Map<string, ArraySpec>> = new Map(BLOCK_TABLES.map((t) => [t.name, arraysOf(t)]));
const ALL_SPECS: Map<string, ArraySpec> = new Map([...SPECS.values()].flatMap((m) => [...m]));
/** 能省的数组：定长的数 / 真假、不是引用、不是 GUID。 */
const omittable = (s: ArraySpec): boolean => (s.part === "value" || s.part === "has") && s.col.type !== "guid" && s.col.type !== "text" && s.col.type !== "ints" && !(s.part === "value" && s.col.ref !== undefined);
/** 登记的缺省（省列只省这个值）。 */
const defaultOf = (s: ArraySpec): number => (s.part === "has" ? 0 : typeof s.col.fill === "number" ? s.col.fill : 0);
/** 决定行数的数组：定长的、`.end`。`.bytes` / `.data` 的长度是别的。 */
const rowShaped = (s: ArraySpec): boolean => s.part !== "bytes" && s.part !== "data";

/** 一块里所有声明了的数组名（目录、点名取用）。 */
export function knownBlockArray(name: string): boolean { return ALL_SPECS.has(name); }

// ───────────── 写 ─────────────

export interface EncodeOptions { readonly what: string }

/** 内存里的一块 → .safetensors 的字节。只读，不改表。 */
export function encodeTablesBlock(p: Block, opts: EncodeOptions): Uint8Array {
  const what = opts.what;
  const et = p.tables.get("entity");
  if (!et) throw new BlockFormatError(`${what}: block ${p.id} has no entity table`);
  // 每张表的行号 → 文件里第几行（-1 = 不写）
  const remap = new Map<string, Int32Array>();
  const rows = new Map<string, number[]>();
  for (const t of p.tables.values()) {
    const keep: number[] = [];
    const absent = t.name === "entity" ? t.col("absent") : null;
    for (let r = 0; r < t.end; r++) {
      if (!t.alive(r)) continue;
      if (absent && absent[r] === 1 && t.refCount(r) === 0) continue;   // 没人指着的占位行不写（第 56 条）
      keep.push(r);
    }
    const m = new Int32Array(Math.max(1, t.end)).fill(-1);
    keep.forEach((r, i) => { m[r] = i; });
    remap.set(t.name, m);
    rows.set(t.name, keep);
  }
  const tensors = new Map<string, Tensor>();
  const meta: Record<string, string> = {};
  for (const t of p.tables.values()) {
    const keep = rows.get(t.name)!;
    const n = keep.length;
    if (n === 0) continue;   // 零行的表不写（第 26 条）
    const specs = SPECS.get(t.name);
    if (!specs) throw new BlockFormatError(`${what}: table ${t.name} is not in the contract`);
    for (const c of t.columns) {
      const base = `${t.name}.${c.name}`;
      const at = (k: number) => `${what} table ${t.name} column ${c.name} row ${keep[k]}`;
      if (c.type === "guid") {
        const d = new Uint8Array(n * 16);
        for (let k = 0; k < n; k++) d.set(guidBytes(t.guid(keep[k])), k * 16);
        tensors.set(base, { dtype: "U8", shape: [n, 16], data: d });
        continue;
      }
      if (c.type === "text") {
        const enc = new TextEncoder(), parts: Uint8Array[] = [], ends = new Int32Array(n);
        let len = 0;
        for (let k = 0; k < n; k++) { const b = enc.encode(t.text(c.name, keep[k])); parts.push(b); len += b.length; ends[k] = len; }
        const bytes = new Uint8Array(len);
        let o = 0;
        for (const b of parts) { bytes.set(b, o); o += b.length; }
        tensors.set(`${base}.bytes`, { dtype: "U8", shape: [len], data: bytes });
        tensors.set(`${base}.end`, { dtype: "I32", shape: [n], data: ends });
      } else if (c.type === "ints") {
        const ends = new Int32Array(n), flat: number[] = [];
        for (let k = 0; k < n; k++) {
          for (const x of t.ints(c.name, keep[k])) { if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) throw new BlockFormatError(`${at(k)}: ${x} is not a 32-bit integer`); flat.push(x); }
          ends[k] = flat.length;
        }
        tensors.set(`${base}.data`, { dtype: "I32", shape: [flat.length], data: Int32Array.from(flat) });
        tensors.set(`${base}.end`, { dtype: "I32", shape: [n], data: ends });
        if (c.unit) meta[`unit.${base}.data`] = c.unit;
      } else {
        const w = widthOf(c), src = t.col(c.name), has = c.optional ? t.has(c.name) : null;
        const grid = c.grid ? t.grid(c.name)! : null;   // 这一列自己的格子（装进来的 = 文件里的）
        const spec0 = specs.get(base)!;
        const spec: ArraySpec = grid ? { ...spec0, dtype: gridDtype(grid.bits) } : spec0;
        const target = c.ref !== undefined ? remap.get(c.ref)! : null;
        const vals = new Float64Array(n * w);
        for (let k = 0; k < n; k++) {
          const r = keep[k];
          if (has && has[r] === 0) continue;   // 没有的格写 0
          for (let j = 0; j < w; j++) {
            let x = src[r * w + j];
            if (target) {
              const y = x >= 0 && x < target.length ? target[x] : -1;
              if (y < 0) throw new BlockFormatError(`${at(k)}: points at row ${x} of ${c.ref}, which is not written (dead row)`);
              x = y;
            } else if (grid) {
              const ok = Number.isInteger(x) && (grid.bits === 32 ? x >= -2147483648 && x <= 2147483647 : Math.abs(x) <= 2 ** 53);
              if (!ok) throw new BlockFormatError(`${at(k)}: ${x} is not ${grid.bits === 32 ? "a 32-bit integer" : "an integer within ±2^53"}; this column is written as integer cells of ${grid.unit}`);
              if (Object.is(x, -0)) x = 0;
            }
            vals[k * w + j] = x;
          }
        }
        const out: TensorData = spec.dtype === "F64" ? vals : spec.dtype === "I64" ? BigInt64Array.from(vals, (x) => BigInt(x)) : spec.dtype === "I32" ? Int32Array.from(vals) : Uint8Array.from(vals);
        putFixed(tensors, meta, base, spec, out, n, w);
        if (has) {
          const h = new Uint8Array(n);
          for (let k = 0; k < n; k++) h[k] = has[keep[k]];
          putFixed(tensors, meta, `${base}.has`, specs.get(`${base}.has`)!, h, n, 1);
        }
        if (c.ref !== undefined) meta[`ref.${base}`] = c.ref;
        if (grid) meta[`unit.${base}`] = grid.unit;
        else if (c.unit) meta[`unit.${base}`] = c.unit;
      }
    }
  }
  return writeSafetensors(tensors, meta, { first: NAMES_FIRST });
}

function putFixed(tensors: Map<string, Tensor>, meta: Record<string, string>, name: string, spec: ArraySpec, data: TensorData, n: number, w: number): void {
  if (omittable(spec)) {
    const d = defaultOf(spec);
    let all = true;
    if (data instanceof BigInt64Array) { const b = BigInt(d); for (let i = 0; i < data.length; i++) if (data[i] !== b) { all = false; break; } }
    else for (let i = 0; i < data.length; i++) if (!Object.is(data[i], d)) { all = false; break; }
    if (all) { meta[`omitted.${name}`] = omittedText({ dtype: spec.dtype, rowShape: w === 1 ? [] : [w], value: d }); return; }
  }
  tensors.set(name, { dtype: spec.dtype, shape: w === 1 ? [n] : [n, w], data });
}

// ───────────── 读 ─────────────

export interface DecodedBlock {
  /** 交给 Doc.loadBlock 的：每张声明了的表都在（零行的也在）。 */
  readonly tables: ReadonlyMap<string, LoadTable>;
  /** 不认识的数组、说明（`<数组名>` / `meta:<键>`）。 */
  readonly ignored: readonly string[];
}

/**
 * .safetensors 的字节 → 每张表的数组。结构不对 = BlockFormatError（说是哪一块、哪个数组）。
 * stamp = 这一块的戳（stamps.ts stampOf；zip 目录里的 crc 和长度）：每一列、每张表的行的记号由它来（第二段乙）。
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
      if (gridStep(v) === null) throw new BlockFormatError(`${where}: the file's cell size "${v}" is not "<positive number> m"`);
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
  const tables = new Map<string, LoadTable>();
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
    const columns = new Map<string, LoadColumn>();
    for (const c of allCols(td)) {
      const base = `${td.name}.${c.name}`;
      const token = columnStamp(stamp, td.name, c.name);
      const has = c.optional ? fixedOf(`${base}.has`, specs, present, omitted, n) as Uint8Array : undefined;
      if (c.type === "guid") {
        const d = n ? present.get(base)!.data as Uint8Array : new Uint8Array(0);
        columns.set(c.name, { vals: Array.from({ length: n }, (_, i) => guidText(d, i * 16)), token });
      } else if (c.type === "text") {
        const b = n ? present.get(`${base}.bytes`)!.data as Uint8Array : new Uint8Array(0), e = n ? present.get(`${base}.end`)!.data as Int32Array : new Int32Array(0);
        const dec = new TextDecoder("utf-8", { fatal: true }), vals: string[] = [];
        let at = 0;
        for (let i = 0; i < n; i++) {
          if (e[i] < at || e[i] > b.length) throw new BlockFormatError(`${what}: ${base}.end goes backwards or past the bytes at row ${i}`);
          try { vals.push(dec.decode(b.subarray(at, e[i]))); } catch { throw new BlockFormatError(`${what}: ${base} row ${i} is not UTF-8`); }
          at = e[i];
        }
        if (at !== b.length) throw new BlockFormatError(`${what}: ${base}.bytes has ${b.length - at} bytes after the last row`);
        columns.set(c.name, { vals, has, token });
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
  // 引用的行号在不在范围里（自检和装载都假定在；这里先拦，说是哪个数组）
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

/** 一块里一个声明了的数组的种类和每行几个数（只读地取被省掉的列时要它）。不是声明了的 = null。 */
export function arraySpec(name: string): { readonly dtype: Tensor["dtype"]; readonly width: number; readonly table: string; readonly rowShaped: boolean } | null {
  const s = ALL_SPECS.get(name);
  return s ? { dtype: s.dtype, width: s.width, table: s.table, rowShaped: rowShaped(s) } : null;
}

const META_KINDS = ["unit", "ref", "range", "omitted"];
/** 说明的一个键：认识的（种类认识、说的是一个声明了的数组）= { kind, arr }；不认识 = null。 */
function knownMeta(k: string): { kind: string; arr: string } | null {
  const dot = k.indexOf(".");
  if (dot < 0) return null;
  const kind = k.slice(0, dot), arr = k.slice(dot + 1);
  return META_KINDS.includes(kind) && ALL_SPECS.has(arr) ? { kind, arr } : null;
}

/**
 * 一块的头里有哪些不认识的东西（第 27 条、施工单第二十节第 2 条）：契约里没有的数组（`<数组名>`），不认识的说明（`meta:<键>`；
 * 说的是一个不认识的数组的，那个数组已经点了名，不再另列）。读的时候、存盘前看没装的块的头，都用这一个，两边说法一样。只看头，不读数据。
 */
export function ignoredInHeader(h: SafeHeader): string[] {
  const out: string[] = [];
  const unknownArrays = new Set<string>();
  for (const name of h.arrays.keys()) if (!ALL_SPECS.has(name)) { out.push(name); unknownArrays.add(name); }
  for (const k of Object.keys(h.meta)) {
    if (knownMeta(k)) continue;
    const dot = k.indexOf(".");
    if (dot >= 0 && unknownArrays.has(k.slice(dot + 1))) continue;
    out.push(`meta:${k}`);
  }
  return out;
}

// ───────────── 几何的块 ─────────────

/** 几何的块里名单用的数组：每个 `<表>.guid`（这份几何指着外面的 GUID），按名字排。 */
export function geometryNamesFirst(names: Iterable<string>): string[] {
  return [...names].filter((n) => n.endsWith(".guid") && n.split(".").length === 2).sort();
}

/**
 * 写一份几何的块（整块字节；数组由调的人直接算出来，第十九节第 1 条）。这里只管排法：每个 `<表>.guid` 排最前面，
 * 别的照官方库的排法接在后面（施工单第二十节第 1 条）。省不省列、写什么说明由调的人定，结构由 checkGeometryPackage 查。
 */
export function encodeGeometryBlock(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array {
  return writeSafetensors(tensors, meta, { first: geometryNamesFirst(tensors.keys()) });
}

/** 一个定长的数组：文件里的（拷一份），或者照 omitted 铺满。 */
/** 整数格的列：格子照文件（种类 I32 / I64、unit.<数组>），值放成 f64 的整数格数。I64 超出 ±2^53 = 拒，点名哪一行。 */
function gridOf(name: string, c: ColumnDecl, s: ArraySpec, present: Map<string, Tensor>, omitted: Map<string, number>, omittedDtype: Map<string, Dtype>, gridUnit: Map<string, string>, n: number, what: string): { num: Float64Array; grid: Grid } {
  const t = present.get(name);
  const dtype = t ? t.dtype : omittedDtype.get(name);
  if (dtype === undefined) {
    // 这张表一个数组都没写（零行）：用声明里新建时的格子
    const g = c.grid!;
    return { num: new Float64Array(0), grid: { unit: g.unit, step: gridStep(g.unit)!, bits: g.bits } };
  }
  const unit = gridUnit.get(name);
  if (unit === undefined) throw new BlockFormatError(`${what}: ${name} holds integer cells but the file gives no unit.${name} (the cell size)`);
  const grid: Grid = { unit, step: gridStep(unit)!, bits: dtype === "I64" ? 64 : 32 };
  const len = n * s.width, num = new Float64Array(len);
  if (!t) { if (len) num.fill(omitted.get(name) ?? 0); return { num, grid }; }
  if (t.data instanceof BigInt64Array) {
    for (let i = 0; i < len; i++) {
      const v = t.data[i];
      if (v > 9007199254740992n || v < -9007199254740992n) throw new BlockFormatError(`${what}: ${name} row ${Math.floor(i / s.width)} is ${v}, beyond ±2^53 (an f64 cannot hold it exactly); the block is not loaded`);
      num[i] = Number(v);
    }
  } else num.set(t.data as ArrayLike<number>);
  return { num, grid };
}

function fixedOf(name: string, specs: Map<string, ArraySpec>, present: Map<string, Tensor>, omitted: Map<string, number>, n: number): Float64Array | Int32Array | Uint8Array {
  const s = specs.get(name)!;
  const len = n * s.width;
  const mk = (): Float64Array | Int32Array | Uint8Array => (s.dtype === "F64" ? new Float64Array(len) : s.dtype === "I32" ? new Int32Array(len) : new Uint8Array(len));
  const t = present.get(name);
  if (t) { const out = mk(); out.set(t.data as ArrayLike<number>); return out; }
  const out = mk();
  if (n) out.fill(omitted.get(name) ?? 0);
  return out;
}

// ───────────── 读出整张表（只读地看一块，不建表）─────────────

/** 一张表在一块里的活行（按行号）。 */
export function liveRows(t: Table): number[] {
  const out: number[] = [];
  for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r);
  return out;
}
