// lib/file-format/custom.ts —— 一块里人的东西（自定义属性块）怎么认、怎么带；整块解开的入口 decodeTablesBlock（第 2 集刀 3 第三段）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单第三十六节（做的时候）、第三十七节（十五条裁定）、第三十八节（人的列的「没有值」照契约的 .has）。
//
// 名字归谁只问 names.ts。归程序的照旧解开、查规矩（table-arrays.ts decodeReserved）；人的不解开、不查，分成这几种：
// · 程序的表上的人的列（table-column）：`<表>.<列>`，第一维 = 那张表的行数。跟着那张表增删行、排紧。
//   - 定长：一个数组；内存里是 u8，每行 = 那一行的字节（不解释）。旁边有 `<表>.<列>.has`（BOOL、每行一个）= 它的「有没有」，新行没有值；
//     没有 .has 的新行补零（第三十八节）。
//   - 变长：`.end`（一维 I32，累计的项数）+ `.data` 或 `.bytes`（只能有一个）；内存里是 bytes，每格 = 那一行的那几项的字节，新行是空的。
//   - 说明里有 `ref.<表>.<列>` = 本块的一张表、这一列是一维 I32、有值的格都在那张表的行数以内：照契约的办法声明的引用，行号跟着改、
//     算进「被几处指着」；内存里可以没有值（程序加的行没有值，第三十八节）。写错了 = 不跟着、照定长的带着，名单注明，不算毛病（第 7 条）。
// · 人的表（person-table）：表名不是程序的表、有 `<表>.entity`（一维 I32，值在实体的行数以内）= 挂在实体上的表（第三十七节）。
//   它的别的列照上面认。entity 那一列写错了 = 整张表降成别的数组，名单写原因，不算毛病（第 5 条）。
// · 别的数组（other-array）、说明（metadata）：一个字节不动，原样带着。内存里是一张没有列的表（carry），一行 = 一样；删 = 删那一行。
//   说明里只解释「种类认识、说的是程序的数组」的那些；说的是人的数组、种类不认识的（含 custom.*）都原样带着，不解释。
//   说的是一个跟着行号走的人的列的 ref.、人的表的 ref.<表>.entity 由列自己写回，不进 carry。
// · 零行照写：人的表、程序的表上的人的列，一行都没有也写（第 6 条）；程序自己的表照旧零行不写。
// · 写回的先后：人的数组照来源文件里原来的先后（第 14 条），排在程序的数组后面（block-codec.ts）。
// 这里的名字规矩和 lib/undo-tables decl.ts 的 nameProblem 是同一条（内存表收得下的名字）；只读的路不许碰 lib/undo-tables，所以抄一份（测试比两边）。
// 本文件只 import lib/binary-layout 和本目录。

import { dtypeSize, parseHeader, rawAt, type AnyDtype, type ArrayInfo, type SafeHeader } from "../binary-layout/index.ts";
import { BLOCK_TABLES, type SchemaColumn, type SchemaTable } from "./schema.ts";
import { ALL_SPECS, BlockFormatError, META_KINDS, SPECS, allCols, decodeReserved, splitMeta, type PlainColumn, type PlainTable } from "./table-arrays.ts";
import { CUSTOM_META, ENTITY_HOOK, declaredCustom, isDeclaredCustom, isReservedGeometryArray } from "./names.ts";
import { PADDING, type BlockId } from "./paths.ts";
import { columnStamp, rowsStamp, type Token } from "./stamps.ts";
import type { BlockView } from "./rules.ts";

// ───────────── 对外的样子 ─────────────

export type CustomKind = "table-column" | "person-table" | "other-array" | "metadata" | "manifest-key" | "entry";
/** 名单里的一样。 */
export interface CustomItem {
  /** 块的身份（paths.ts）；清单的键、条目 = null。 */
  readonly block: BlockId | null;
  readonly kind: CustomKind;
  /** 数组名 / 说明的键 / 清单的键 / 条目路径；人的列 = `<表>.<列>`；人的表 = 表名。 */
  readonly name: string;
  /** table-column / person-table：哪张表（内存里的名字 = 文件里的名字）。 */
  readonly table?: string;
  /** table-column：哪一列。 */
  readonly column?: string;
  /** 这一样在文件里是哪几个数组（说明、清单的键、条目 = 空）。 */
  readonly arrays: readonly string[];
  /** 大概多少字节（数组 = 数据的字节；说明 = 键和值的字；条目 = 压过的大小）。 */
  readonly bytes: number;
  /** 一句英文：是什么、怎么带着；降级的原因；撞名。 */
  readonly note: string;
  /** other-array / metadata：carry 表里的哪一行（删它用）。 */
  readonly carryRow?: number;
  /**
   * table-column 里跟着行号走、指着实体的引用：有几行指着已经不在的实体（本块里占位的一行，GUID 在 common 里也找不到）= 断的引用。
   * 0 不写。程序删一个只剩人的引用指着的实体时，那一行变成占位的，人的引用就断在这里（施工单第三十九节第 4 处）。没读过的块不数。
   */
  readonly broken?: number;
}

/** 原样带着的一样。 */
export type CarryItem =
  | { readonly kind: "array"; readonly name: string; readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly raw: Uint8Array; readonly order: number; readonly note: string }
  | { readonly kind: "meta"; readonly key: string; readonly value: string; readonly note: string };

/** 人的列在文件里原来怎么写（放在 SchemaColumn.meta.custom 里，写回时照它还原）。 */
export interface CustomColumnMeta {
  /** fixed = 定长不解释；ref = 跟着行号走的引用；var = 变长；hook = 人的表的 entity 那一列。 */
  readonly form: "fixed" | "ref" | "var" | "hook";
  /** 文件里的名字 `<表>.<列>`。 */
  readonly file: string;
  /** 数的种类（定长 = 那个数组的；变长 = .data / .bytes 的；ref / hook = I32）。 */
  readonly dtype: AnyDtype;
  /** 每行（定长）/ 每项（变长）的形状。 */
  readonly rowShape: readonly number[];
  /** 变长：数据那个数组叫 .data 还是 .bytes。 */
  readonly varPart?: "data" | "bytes";
  /** 来源文件里有没有 .has（有 = 照写；没有 = 只在有行没有值时才写）。 */
  readonly hadHas: boolean;
  /** hook：来源文件里有没有 ref.<表>.entity（有才写回）。 */
  readonly refMeta?: boolean;
  /** 来源文件里这一列每个数组的位置，按后缀（"" = 本身、"has"、"end"、"data" / "bytes"）。写回的先后照它；新长出来的 .has 跟在本身后面。 */
  readonly orders: Readonly<Record<string, number>>;
}

/** 一块里人的东西在内存里的另一半（表和列在 Doc 里，这里是 carry 的那几样和表名）。 */
export interface BlockCustom {
  /** 内存里放原样带着的东西的那张表的名字（不和程序的表、人的表重）。 */
  readonly carryTable: string;
  /** carry 表第 i 行 = 第 i 样。 */
  readonly carry: readonly CarryItem[];
  /** 人的表（内存里的表名 = 文件里的表名）。 */
  readonly personTables: readonly string[];
}

/** 整块解开：程序的表（带着人的列）+ 人的表 + carry 表；decls = 照着装进 Doc 的声明。 */
export interface DecodedBlock {
  readonly tables: ReadonlyMap<string, PlainTable>;
  readonly decls: readonly SchemaTable[];
  readonly custom: BlockCustom;
  /** 读的时候的名单（这一块的人的东西）。 */
  readonly items: readonly CustomItem[];
}

/** 一样也没有（新建的块）。 */
export const NO_CUSTOM: BlockCustom = Object.freeze({ carryTable: "carry", carry: Object.freeze([]) as readonly CarryItem[], personTables: Object.freeze([]) as readonly string[] });
/** 这一块的声明里有没有人的东西（有 = 声明不是 BLOCK_TABLES 那一份）。 */
export const customColumnMeta = (c: SchemaColumn): CustomColumnMeta | null => ((c.meta?.custom as CustomColumnMeta | undefined) ?? null);

// ───────────── 名字 ─────────────

/** 内存表收得下的名字（和 lib/undo-tables decl.ts nameProblem 同一条）：不空、没有控制字符、没有点、没有落单的代理。 */
const NAME_BAD = /[\u0000-\u001f\u007f-\u009f.]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
export const namePartOk = (n: string): boolean => n.length > 0 && !NAME_BAD.test(n);
/** 内存表里 GUID 表自带的那一列的名字：人的列叫这个收不下。 */
const AUTO_COLUMN = "guid";
const MAX_ROW_BYTES = 65536;

// ───────────── 读 ─────────────

/**
 * .safetensors 的字节 → 程序的表（照旧查结构）+ 人的东西（照上面分好）。程序的数组结构不对 = BlockFormatError；人的东西不对 = 降级、名单写原因，不抛。
 * block = 块的 id（名单里写它）；stamp = 这一块的戳。
 */
export function decodeTablesBlock(bytes: Uint8Array, what: string, stamp: Token, block: BlockId): DecodedBlock {
  let h: SafeHeader;
  try { h = parseHeader(bytes, bytes.length); } catch (e) { throw new BlockFormatError(`${what}: ${e instanceof Error ? e.message : String(e)}`); }
  const declared = declaredCustom(h.meta);
  const mine = (n: string): boolean => ALL_SPECS.has(n) && !isDeclaredCustom(declared, n);
  const program = decodeReserved(h, bytes, what, stamp, mine);
  return classifyTables(h, bytes, stamp, block, declared, mine, program);
}

interface Group { readonly t: string; readonly c: string; readonly parts: Map<string, ArrayInfo> }
interface Col {
  readonly t: string; readonly c: string; readonly form: "fixed" | "var"; readonly rows: number;
  readonly value?: ArrayInfo; readonly has?: ArrayInfo; readonly end?: ArrayInfo; readonly data?: ArrayInfo; readonly varPart?: "data" | "bytes";
  readonly rowBytes: number;   // 定长每行 / 变长每项几个字节
  readonly hasVals?: Uint8Array; readonly endVals?: Int32Array;
  ref?: string;
}
const prod = (xs: readonly number[]): number => xs.reduce((p, q) => p * q, 1);
const SUFFIXES = new Set(["", "has", "end", "data", "bytes"]);
const groupArrays = (g: Group): string[] => [...g.parts.values()].map((a) => a.name);
/**
 * 一个数组在来源里的先后（写回照它排，第 14 条）：数据段里的起点；零长度的和后面那个起点一样，排在它前面（+0.5 = 有字节的）。
 * 起点一样的几个零长度的数组谁先谁后文件里说不出来，写回按名字。
 */
export const sourceOrder = (a: ArrayInfo): number => a.begin + (a.end > a.begin ? 0.5 : 0);
/** 一维 I32 的字节 → 数（拷一份，对齐）。 */
const i32s = (raw: Uint8Array): Int32Array => new Int32Array(raw.slice().buffer);

function classifyTables(h: SafeHeader, bytes: Uint8Array, stamp: Token, block: BlockId, declared: readonly string[], mine: (n: string) => boolean, program: Map<string, PlainTable>): DecodedBlock {
  const raw = (a: ArrayInfo): Uint8Array => rawAt(bytes, h, a.name);
  const others: { a: ArrayInfo; note: string }[] = [];
  const toOther = (arrs: Iterable<ArrayInfo>, note: string) => { for (const a of arrs) others.push({ a, note }); };
  const groups = new Map<string, Group>();
  for (const [name, a] of h.arrays) {
    if (name === PADDING || mine(name)) continue;
    if (ALL_SPECS.has(name)) { toOther([a], "the program has an array of this name too; the file declares it the person's (custom.), so it is the person's and carried as written (the program reads the file as if it were not there)"); continue; }
    const segs = name.split(".");
    if (segs.length < 2) { toOther([a], "the name has no dot, so it belongs to no table; carried as written"); continue; }
    const [t, c] = segs, suffix = segs.slice(2).join(".");
    if (!namePartOk(t) || !namePartOk(c)) { toOther([a], "the table or column part of the name is empty, has a control character or a lone surrogate; carried as written"); continue; }
    if (!SUFFIXES.has(suffix)) { toOther([a], `".${suffix}" after the column is not one of the contract's suffixes (.has, .end, .data, .bytes); carried as written`); continue; }
    const key = `${t}\u0000${c}`;
    let g = groups.get(key);
    if (!g) { g = { t, c, parts: new Map() }; groups.set(key, g); }
    g.parts.set(suffix, a);
  }
  // 一组 → 一列（结构对得上的）
  const cols: Col[] = [];
  for (const g of groups.values()) {
    const bad = (note: string) => toOther(g.parts.values(), note);
    const p = g.parts;
    if (g.c === AUTO_COLUMN) { bad(`a column named "${AUTO_COLUMN}" cannot be held (in memory it is the GUID that guid tables come with); carried as written`); continue; }
    if (p.has("end")) {
      const dataPart = p.has("data") ? "data" : "bytes";
      if (p.has("") || p.has("has") || (p.has("data") === p.has("bytes"))) { bad("the arrays of this column fit no one layout (a list per row is .end plus exactly one of .data / .bytes, nothing else); carried as written"); continue; }
      const end = p.get("end")!, data = p.get(dataPart)!;
      const size = dtypeSize(data.dtype)!;
      if (end.dtype !== "I32" || end.shape.length !== 1) { bad(".end must be a one-dimensional I32 array; carried as written"); continue; }
      if (data.shape.length < 1) { bad(`.${dataPart} must have at least one dimension; carried as written`); continue; }
      const itemBytes = prod(data.shape.slice(1)) * size;
      if (itemBytes === 0) { bad(`one item of .${dataPart} has no bytes; carried as written`); continue; }
      const e = i32s(raw(end));
      let at = 0, ok = true;
      for (let i = 0; i < e.length; i++) { if (e[i] < at) { ok = false; break; } at = e[i]; }
      if (!ok || at !== data.shape[0]) { bad(`.end goes backwards or does not end at the ${data.shape[0]} items of .${dataPart}; carried as written`); continue; }
      cols.push({ t: g.t, c: g.c, form: "var", rows: end.shape[0], end, data, varPart: dataPart, rowBytes: itemBytes, endVals: e });
      continue;
    }
    if (!p.has("")) { bad(`there is no array ${g.t}.${g.c} itself (only ${[...p.keys()].map((k) => `.${k}`).join(", ")}); carried as written`); continue; }
    const value = p.get("")!;
    if (p.has("data") || p.has("bytes")) { bad("the arrays of this column fit no one layout (.data / .bytes come with .end); carried as written"); continue; }
    if (value.shape.length < 1) { bad("a scalar is not a column; carried as written"); continue; }
    const rows = value.shape[0], rowBytes = prod(value.shape.slice(1)) * dtypeSize(value.dtype)!;
    if (rowBytes === 0) { bad("one row has no bytes; carried as written"); continue; }
    if (rowBytes > MAX_ROW_BYTES) { bad(`one row has ${rowBytes} bytes, more than the ${MAX_ROW_BYTES} a column holds; carried as written`); continue; }
    let hasVals: Uint8Array | undefined;
    const has = p.get("has");
    if (has) {
      if (has.dtype !== "BOOL" || has.shape.length !== 1 || has.shape[0] !== rows) { bad(".has must be a BOOL array with one value per row; carried as written"); continue; }
      hasVals = raw(has).slice();
      const vb = raw(value);
      let why: string | null = null;
      for (let i = 0; i < rows && !why; i++) {
        if (hasVals[i] > 1) why = `.has row ${i} is ${hasVals[i]}, not 0 or 1`;
        else if (hasVals[i] === 0) for (let k = i * rowBytes; k < (i + 1) * rowBytes; k++) if (vb[k] !== 0) { why = `row ${i} has no value but stores bytes (the contract writes 0 there)`; break; }
      }
      if (why) { bad(`${why}; carried as written`); continue; }
    }
    cols.push({ t: g.t, c: g.c, form: "fixed", rows, value, has, rowBytes, hasVals });
  }
  // 挂到表上：程序的表 / 人的表
  const entityRows = program.get("entity")!.rows;
  const onProgram: Col[] = [];
  const personCols = new Map<string, Col[]>();
  const colArrays = (c: Col): ArrayInfo[] => [c.value, c.has, c.end, c.data].filter((x): x is ArrayInfo => !!x);
  for (const c of cols) {
    const td = SPECS.has(c.t) ? BLOCK_TABLES.find((x) => x.name === c.t)! : null;
    if (td) {
      if (allCols(td).some((x) => x.name === c.c)) { toOther(colArrays(c), `the program's table ${c.t} has a column ${c.c} too; carried as written`); continue; }
      const n = program.get(c.t)!.rows;
      if (c.rows !== n) { toOther(colArrays(c), `${c.rows} rows, the program's table ${c.t} has ${n}; carried as written`); continue; }
      onProgram.push(c);
    } else {
      let l = personCols.get(c.t);
      if (!l) { l = []; personCols.set(c.t, l); }
      l.push(c);
    }
  }
  const consumedMeta = new Set<string>();
  const persons = new Map<string, { hook: Col; cols: Col[]; refMeta: boolean }>();
  for (const [t, l] of personCols) {
    const hook = l.find((c) => c.c === ENTITY_HOOK);
    const all = () => l.flatMap(colArrays);
    if (!hook) { toOther(all(), `table ${t} is not the program's and has no ${t}.${ENTITY_HOOK} column, so it hangs on no entity; carried as written`); continue; }
    const rk = `ref.${t}.${ENTITY_HOOK}`, rv = h.meta[rk];
    let why: string | null = null;
    if (hook.form !== "fixed" || hook.value!.dtype !== "I32" || hook.value!.shape.length !== 1) why = `${t}.${ENTITY_HOOK} must be a one-dimensional I32 array`;
    else if (hook.has) why = `${t}.${ENTITY_HOOK} must have a value in every row (no .has)`;
    else if (rv !== undefined && rv !== "entity") why = `${rk} says "${rv}", it must be "entity"`;
    else { const v = i32s(raw(hook.value!)); for (let i = 0; i < v.length; i++) if (v[i] < 0 || v[i] >= entityRows) { why = `${t}.${ENTITY_HOOK} row ${i} is ${v[i]}, the block has ${entityRows} entities`; break; } }
    if (why) { toOther(all(), `the person's table ${t} is downgraded: ${why}; carried as written (not a problem)`); continue; }
    if (rv !== undefined) consumedMeta.add(rk);
    const keep: Col[] = [];
    for (const c of l) {
      if (c === hook) continue;
      if (c.rows !== hook.rows) { toOther(colArrays(c), `${c.rows} rows, the person's table ${t} has ${hook.rows}; carried as written`); continue; }
      keep.push(c);
    }
    persons.set(t, { hook, cols: keep, refMeta: rv !== undefined });
  }
  // 照契约的办法声明的引用（第 7 条）。只认指着身份那张表（entity）的（施工单第四十节，刀 5 乙，edited by Claude Opus 5.5 2026-11-17）：
  // 引用只指着有 GUID 的那一行；指着别的表（程序的别的表、人的表）的行号不算引用，原样带着、名单里写明。
  const refNotes = new Map<Col, string>();
  const rowsOfTable = (x: string): number | null => (x === ENTITY_HOOK ? program.get(ENTITY_HOOK)!.rows : null);
  for (const c of [...onProgram, ...[...persons.values()].flatMap((p) => p.cols)]) {
    const k = `ref.${c.t}.${c.c}`, x = h.meta[k];
    if (x === undefined) continue;
    let why: string | null = null;
    const lim = rowsOfTable(x);
    if (c.form !== "fixed") why = "a list per row is not followed as a reference";
    else if (lim === null) why = SPECS.has(x) || persons.has(x) ? `${x} is not the table of identities (${ENTITY_HOOK}); a reference only points at a row with a GUID` : `${x} is not a table of this block`;
    else if (c.value!.dtype !== "I32" || c.value!.shape.length !== 1) why = "a reference must be a one-dimensional I32 array";
    else { const v = i32s(raw(c.value!)); for (let i = 0; i < v.length; i++) { if (c.hasVals && c.hasVals[i] === 0) continue; if (v[i] < 0 || v[i] >= lim) { why = `row ${i} points at row ${v[i]} of ${x}, which has ${lim} rows`; break; } } }
    if (why) { refNotes.set(c, `${k} says it points into ${x}, but ${why}; not followed (row numbers are not rewritten), carried as written`); continue; }
    c.ref = x;
    consumedMeta.add(k);
  }
  // 说明
  const carryMeta: CarryItem[] = [];
  for (const [k, v] of Object.entries(h.meta)) {
    const m = splitMeta(k);
    if (m && META_KINDS.includes(m.kind) && ALL_SPECS.has(m.arr) && mine(m.arr)) continue;   // 程序的，decodeReserved 解释过了
    if (consumedMeta.has(k)) continue;
    const note = m?.kind === CUSTOM_META ? "declares what the person added; carried as written"
      : m && META_KINDS.includes(m.kind) ? (h.arrays.has(m.arr) ? `about the person's array ${m.arr}; not interpreted, carried as written` : `about ${m.arr}, which is not written in the file; not interpreted, carried as written`)
      : "metadata of a kind the contract does not know; carried as written";
    carryMeta.push({ kind: "meta", key: k, value: v, note });
  }
  for (const [c, note] of refNotes) { const i = carryMeta.findIndex((x) => x.kind === "meta" && x.key === `ref.${c.t}.${c.c}`); if (i >= 0) carryMeta[i] = { ...carryMeta[i], note }; }
  // carry：别的数组照来源的先后，然后说明
  const carryArrays: CarryItem[] = others.sort((x, y) => sourceOrder(x.a) - sourceOrder(y.a) || (x.a.name < y.a.name ? -1 : 1)).map(({ a, note }) => ({ kind: "array", name: a.name, dtype: a.dtype, shape: a.shape, raw: raw(a).slice(), order: sourceOrder(a), note }));
  const carry = [...carryArrays, ...carryMeta];
  const taken = new Set<string>([...SPECS.keys(), ...persons.keys()]);
  let carryTable = "carry";
  for (let i = 1; taken.has(carryTable); i++) carryTable = `carry~${i}`;
  // 内存里的声明和数据
  const items: CustomItem[] = [];
  const declOf = (c: Col): { decl: SchemaColumn; col: PlainColumn; note: string } => {
    const file = `${c.t}.${c.c}`;
    const orders: Record<string, number> = {};
    for (const [k, a] of [["", c.value], ["has", c.has], ["end", c.end], [c.varPart ?? "data", c.data]] as const) if (a) orders[k] = sourceOrder(a);
    const token = columnStamp(stamp, c.t, c.c);
    const undeclared = isDeclaredCustom(declared, file) ? "" : ` (the file does not declare it with ${CUSTOM_META}.)`;
    if (c.form === "var") {
      const meta: CustomColumnMeta = { form: "var", file, dtype: c.data!.dtype, rowShape: c.data!.shape.slice(1), varPart: c.varPart, hadHas: false, orders };
      const d = raw(c.data!), e = c.endVals!, vals: Uint8Array[] = [];
      let at = 0;
      for (let i = 0; i < c.rows; i++) { vals.push(d.slice(at * c.rowBytes, e[i] * c.rowBytes)); at = e[i]; }
      return { decl: { name: c.c, type: "bytes", meta: { custom: meta } }, col: { vals, token }, note: `a list per row (.end + .${c.varPart}); follows the rows of ${c.t}, a new row is empty${undeclared}` };
    }
    if (c.ref !== undefined) {
      const meta: CustomColumnMeta = { form: "ref", file, dtype: "I32", rowShape: [], hadHas: !!c.has, orders };
      const has = c.hasVals ?? new Uint8Array(c.rows).fill(1);
      return { decl: { name: c.c, type: "i32", ref: c.ref, optional: true, meta: { custom: meta } }, col: { num: i32s(raw(c.value!)), has, token }, note: `a reference into ${c.ref}: row numbers are rewritten with it and it counts as pointing at those rows; a new row has no value${undeclared}` };
    }
    const meta: CustomColumnMeta = { form: "fixed", file, dtype: c.value!.dtype, rowShape: c.value!.shape.slice(1), hadHas: !!c.has, orders };
    const refNote = refNotes.get(c);
    return {
      decl: { name: c.c, type: "u8", width: c.rowBytes, ...(c.has ? { optional: true } : {}), meta: { custom: meta } },
      col: { num: raw(c.value!).slice(), ...(c.hasVals ? { has: c.hasVals } : {}), token },
      note: `${refNote ? `${refNote}; ` : ""}${c.value!.dtype} ${JSON.stringify(c.value!.shape.slice(1))} per row, not interpreted; follows the rows of ${c.t}, a new row ${c.has ? "has no value" : "is zero"}${undeclared}`,
    };
  };
  const bytesOf = (c: Col): number => colArrays(c).reduce((s, a) => s + (a.end - a.begin), 0);
  const tables = new Map<string, PlainTable>();
  const decls: SchemaTable[] = [];
  for (const td of BLOCK_TABLES) {
    const mineCols = onProgram.filter((c) => c.t === td.name);
    const pt = program.get(td.name)!;
    if (!mineCols.length) { decls.push(td); tables.set(td.name, pt); continue; }
    const columns = new Map(pt.columns), extra: SchemaColumn[] = [];
    for (const c of mineCols) {
      const d = declOf(c);
      extra.push(d.decl);
      columns.set(c.c, d.col);
      items.push({ block, kind: "table-column", name: `${c.t}.${c.c}`, table: c.t, column: c.c, arrays: colArrays(c).map((a) => a.name), bytes: bytesOf(c), note: d.note });
    }
    decls.push({ ...td, columns: [...td.columns, ...extra] });   // 明细的开关（listing）跟着声明走（edited by Claude Opus 5.5 2026-11-18）
    tables.set(td.name, { rows: pt.rows, columns, rowsToken: pt.rowsToken });
  }
  for (const [t, p] of persons) {
    const hookMeta: CustomColumnMeta = { form: "hook", file: `${t}.${ENTITY_HOOK}`, dtype: "I32", rowShape: [], hadHas: false, refMeta: p.refMeta, orders: { "": p.hook.value!.begin } };
    const columns = new Map<string, PlainColumn>([[ENTITY_HOOK, { num: i32s(raw(p.hook.value!)), token: columnStamp(stamp, t, ENTITY_HOOK) }]]);
    const cs: SchemaColumn[] = [{ name: ENTITY_HOOK, type: "i32", ref: "entity", meta: { custom: hookMeta } }];
    const undeclared = isDeclaredCustom(declared, t) ? "" : ` (the file does not declare it with ${CUSTOM_META}.)`;
    items.push({ block, kind: "person-table", name: t, table: t, arrays: [p.hook.value!.name], bytes: bytesOf(p.hook), note: `the person's table: ${p.hook.rows} rows, each hangs on an entity; ${p.cols.length} more column(s) listed on their own${undeclared}` });
    for (const c of p.cols) {
      const d = declOf(c);
      cs.push(d.decl);
      columns.set(c.c, d.col);
      items.push({ block, kind: "table-column", name: `${c.t}.${c.c}`, table: t, column: c.c, arrays: colArrays(c).map((a) => a.name), bytes: bytesOf(c), note: d.note });
    }
    decls.push({ name: t, guid: false, columns: cs });
    tables.set(t, { rows: p.hook.rows, columns, rowsToken: rowsStamp(stamp, t) });
  }
  decls.push({ name: carryTable, guid: false, columns: [] });
  tables.set(carryTable, { rows: carry.length, columns: new Map(), rowsToken: rowsStamp(stamp, carryTable) });
  carry.forEach((x, i) => items.push(carryItemOf(block, x, i)));
  return { tables, decls, custom: { carryTable, carry, personTables: [...persons.keys()] }, items };
}

/** carry 的一样 → 名单的一样。 */
export function carryItemOf(block: BlockId, x: CarryItem, row: number): CustomItem {
  return x.kind === "array"
    ? { block, kind: "other-array", name: x.name, arrays: [x.name], bytes: x.raw.length, note: x.note, carryRow: row }
    : { block, kind: "metadata", name: x.key, arrays: [], bytes: new TextEncoder().encode(x.key + x.value).length, note: x.note, carryRow: row };
}

// ───────────── 几何的块：只列（第三十七节第 12 条） ─────────────

/**
 * 几何的块里人的东西：不在这种几何的保留名单上的数组（或文件写明是人的）、不是说程序的数组的说明。只看头。
 * kind = common 里这份几何的 definition.kind（不认识 = 只有 padding 是保留的）。这一段只列、不删；换几何时带不带归以后的几何内核。
 */
export function geometryCustomItems(h: SafeHeader, kind: string | null, block: BlockId): CustomItem[] {
  const declared = declaredCustom(h.meta);
  const mine = (n: string) => isReservedGeometryArray(kind, n) && !isDeclaredCustom(declared, n);
  const out: CustomItem[] = [];
  const note = "in a geometry block: listed only (this segment does not delete it; whether a rewrite of the geometry keeps it is the geometry kernel's job)";
  for (const [name, a] of h.arrays) if (!mine(name)) out.push({ block, kind: "other-array", name, arrays: [name], bytes: a.end - a.begin, note: `${a.dtype} ${JSON.stringify(a.shape)} ${note}${isReservedGeometryArray(kind, name) ? "; the program has an array of this name too, the file declares it the person's" : ""}` });
  for (const [k, v] of Object.entries(h.meta)) {
    const m = splitMeta(k);
    if (m && META_KINDS.includes(m.kind) && mine(m.arr)) continue;
    out.push({ block, kind: "metadata", name: k, arrays: [], bytes: new TextEncoder().encode(k + v).length, note });
  }
  return out;
}
/** 几何的块里归程序的名字（geometry-check.ts、reader 的 GUID 名单用）。 */
export function geometryMine(h: SafeHeader, kind: string | null): (name: string) => boolean {
  const declared = declaredCustom(h.meta);
  return (n) => isReservedGeometryArray(kind, n) && !isDeclaredCustom(declared, n);
}

// ───────────── 断了的人的引用（第三十九节第 4 处）─────────────

/** 一块里人的、跟着行号走、指着实体的一列（人的表的 entity 那一列不算：挂着的行跟实体一起删）。 */
export interface PersonEntityRef { readonly table: string; readonly column: string }
/** 从列的声明里挑出来（装着的表、解开时的声明都给得出：名字、ref、meta.custom）。 */
export function personEntityRefs(tables: Iterable<{ readonly name: string; readonly columns: readonly { readonly name: string; readonly ref?: string; readonly meta?: Readonly<Record<string, unknown>> }[] }>): PersonEntityRef[] {
  const out: PersonEntityRef[] = [];
  for (const t of tables) for (const c of t.columns) {
    const cm = c.meta?.custom as CustomColumnMeta | undefined;
    if (cm?.form === "ref" && c.ref === "entity") out.push({ table: t.name, column: c.name });
  }
  return out;
}
/** 名单里的人的引用列标上有几行断了（指着本块占位的一行、GUID 在 common 里找不到）。没有断的原样返回。 */
export function brokenPersonRefs(items: readonly CustomItem[], v: BlockView, refs: readonly PersonEntityRef[], resolve: (guid: string) => string | null): CustomItem[] {
  if (!refs.length) return items.slice();
  const per = new Map<string, number>();
  for (const x of refs) {
    const vals = v.num(x.table, x.column), has = v.has(x.table, x.column);
    let n = 0;
    for (const r of v.rows(x.table)) {
      if (has[r] !== 1) continue;
      const e = vals[r];
      if (v.absent(e) && resolve(v.guid(e)) === null) n++;
    }
    if (n) per.set(`${x.table}.${x.column}`, n);
  }
  if (!per.size) return items.slice();
  return items.map((it) => { const n = it.kind === "table-column" ? per.get(it.name) : undefined; return n ? { ...it, broken: n } : it; });
}
