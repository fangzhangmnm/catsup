// src/catsup-file/format.ts —— 包里单个文件的写法：JSON 的排版、一样东西那份 JSON 的读和写、几何（safetensors）的读和写。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段；定义 = 施工单 ai-docs/20261121-big-knife-workorder.md 第五刀第 4 节）。
// 只 import src/utilities/binary-layout/index.ts 和文件库自己的 shapes.ts（上岸表第 116 件：不 import 元婴）。
// 实现照着老的 lib/workpiece/codec.ts 搬了一份（不 import 它）；对不对看施工单那一页，不看老的写出来什么。
// JSON：两格缩进；一个值连着它前面的缩进、键、后面的逗号，放得进 160 个 UTF-16 码元就写成一行（对象 `{ "k": v }`、数组 `[a, b]`，
//   空的是 `{}`、`[]`），放不下就一项一行；数用 JS 的最短写法；没有结尾换行。
// 几何：数组的名字 <domain>.<列名>；<domain>.<列名>.has（BOOL、一维、和那一列一样长）是那一列的「有没有」。一维 = 没有 width；二维 [n, w] = width: w（w 是 1 也照写）。
//   写：只写活着的行、重新编号；每一列都写（大刀第三十五刀起不算改过的列也照写；第八刀到第三十四刀按 aw.unstamped 跳过）；说明原样进文件头。
//   每一列的声明（上岸表第 97 件 attribute-unit，契约 15，edited 2026-11-29 by Claude Fable 5.2）：文件头里保留的键 attributes = JSON 字典
//   "<domain>.<列名>" → { "type": 列的种类, 外加这一种带的那一栏：index 带 "of"、floatWithUnit / intWithUnit 带 "unit"、enum 带 "names" }（照键排好）。
//   （上岸表第 114 件，契约 16，2026-11-30）带继承规则的列多一栏 "inherit": { "merge", "grown", "differ" }，哪种列都可以带；文件库只查是一本三栏都是字符串的字典、三栏各许哪几个词由元婴放进去的时候查，必须带不带由几何类型的规矩查。
//   每一列都要有声明，没有 = 读不懂；数组的类型由种类定（bool = BOOL，enum = U8，index / intWithUnit / genericInt = I32，floatWithUnit / genericFloat = F64），对不上 = 读不懂。
//   说明的键不许叫 attributes（写的时候拒）。文件头里别的键都是说明。
//   行号列（声明是 index 的列）：写成 I32；of 说的那种图元必须是这份文件里的 domain；一律可以空着，所以必须带 .has，没有 = 读不懂；写的时候查每个号都指着活着的行。
import type { AssetSource, ColumnDeclaration, ColumnType, Json, MainDoc, ReadColumn } from "./shapes.ts";
import { parseHeader, readSafetensors, writeSafetensors, type Dtype, type Tensor } from "../utilities/binary-layout/index.ts";

export const WIDTH = 160;

function inline(v: Json): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(inline).join(", ")}]`;
  return inlineEntries(Object.entries(v));
}
function inlineEntries(es: readonly (readonly [string, Json])[]): string {
  return es.length ? `{ ${es.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")} }` : "{}";
}
function fmt(v: Json, indent: number, pre: number, post: number): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) {
    const s = inline(v);
    if (!v.length || indent + pre + s.length + post <= WIDTH) return s;
    const pad = " ".repeat(indent + 2);
    return "[\n" + v.map((x, i) => pad + fmt(x, indent + 2, 0, i < v.length - 1 ? 1 : 0)).join(",\n") + "\n" + " ".repeat(indent) + "]";
  }
  return fmtEntries(Object.entries(v), indent, pre, post);
}
function fmtEntries(es: readonly (readonly [string, Json])[], indent: number, pre: number, post: number): string {
  const s = inlineEntries(es);
  if (!es.length || indent + pre + s.length + post <= WIDTH) return s;
  const pad = " ".repeat(indent + 2);
  return "{\n" + es.map(([k, x], i) => { const kp = JSON.stringify(k) + ": "; return pad + kp + fmt(x, indent + 2, kp.length, i < es.length - 1 ? 1 : 0); }).join(",\n") + "\n" + " ".repeat(indent) + "}";
}
/** 一个顶层对象（键的先后就是 entries 的先后）。 */
export function formatObject(entries: readonly (readonly [string, Json])[]): string { return fmtEntries(entries, 0, 0, 0); }

const utf8 = new TextEncoder();
const isObj = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);

/** 一样东西那份 JSON → 字节：没有 _type；_etag、_timestamp 不是 null 才写、写在最前面；别的键照内存里的先后。 */
export function writeMain(doc: MainDoc): Uint8Array {
  const es: [string, Json][] = [];
  if (doc._etag !== null) es.push(["_etag", doc._etag]);
  if (doc._timestamp !== null) es.push(["_timestamp", doc._timestamp]);
  for (const k of Object.keys(doc)) if (k !== "_type" && k !== "_etag" && k !== "_timestamp") es.push([k, doc[k]]);
  return utf8.encode(formatObject(es));
}
/** 字节 → 交给 load.asset 的那份。读不懂 = 交回原因（不抛）。 */
export function readMain(bytes: Uint8Array, type: string): MainDoc | string {
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return "not UTF-8"; }
  let v: unknown;
  try { v = JSON.parse(text); } catch (e) { return `not JSON (${e instanceof Error ? e.message : String(e)})`; }
  if (!isObj(v)) return "not a JSON object";
  if (Object.prototype.hasOwnProperty.call(v, "_type")) return "has a _type key (the type is the folder)";
  for (const k of ["_etag", "_timestamp"]) if (Object.prototype.hasOwnProperty.call(v, k) && typeof v[k] !== "string") return `${k} is not a string`;
  const doc: Record<string, Json> = { _type: type, _etag: (v._etag as string | undefined) ?? null, _timestamp: (v._timestamp as string | undefined) ?? null };
  for (const k of Object.keys(v)) if (k !== "_etag" && k !== "_timestamp") Object.defineProperty(doc, k, { value: v[k], enumerable: true, writable: true, configurable: true });
  return doc as MainDoc;
}

// ───────────── 几何 ─────────────

type ColType = ColumnType;
/** 列的种类 → 文件里那个数组的类型（一格多大由种类定）。 */
const DT: Record<ColType, { readonly dtype: Dtype; readonly maxWidth: number; make(n: number): Float64Array | Int32Array | Uint8Array }> = {
  bool: { dtype: "BOOL", maxWidth: 1, make: (n) => new Uint8Array(n) },
  enum: { dtype: "U8", maxWidth: 64, make: (n) => new Uint8Array(n) },
  index: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
  floatWithUnit: { dtype: "F64", maxWidth: 64, make: (n) => new Float64Array(n) },
  genericFloat: { dtype: "F64", maxWidth: 64, make: (n) => new Float64Array(n) },
  intWithUnit: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
  genericInt: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
};
const READ_DTYPES: ReadonlySet<string> = new Set(["F64", "I32", "U8", "BOOL"]);
const goodDomain = (k: string) => k.length > 0 && !k.includes("/");

/** 文件头里保留的键（上岸表第 97 件，契约 15）：每一列的声明。原来只管行号列的 index_of 并进来了。 */
export const ATTRIBUTES_KEY = "attributes";
/** 文件头里一列的声明：种类，和这一种带的那几栏。 */
interface Declared { readonly type: ColType; readonly of?: string; readonly unit?: string; readonly names?: readonly string[]; readonly inherit?: ColumnDeclaration["inherit"] }
/** 文件头里的 attributes → 列 → 声明。没有这个键 = 空的；样子不对 = 原因。哪种带哪几栏在这里查（多了、少了 = 读不懂）；单位登记没登记过由 attribute-unit 的规矩查。 */
function parseAttributes(meta: Readonly<Record<string, string>>): Map<string, Declared> | string {
  const out = new Map<string, Declared>();
  if (!Object.prototype.hasOwnProperty.call(meta, ATTRIBUTES_KEY)) return out;
  let v: unknown;
  try { v = JSON.parse(meta[ATTRIBUTES_KEY]); } catch { return `the header key ${ATTRIBUTES_KEY} is not JSON`; }
  if (!isObj(v)) return `the header key ${ATTRIBUTES_KEY} is not a dictionary`;
  for (const [k, x] of Object.entries(v)) {
    const at = `the header key ${ATTRIBUTES_KEY}: ${JSON.stringify(k)}`;
    if (!isObj(x)) return `${at} is not a dictionary`;
    const type = x.type;
    if (typeof type !== "string" || !Object.prototype.hasOwnProperty.call(DT, type)) return `${at}: type ${JSON.stringify(type)} is not one of ${Object.keys(DT).join(", ")}`;
    const want = type === "index" ? "of" : type === "floatWithUnit" || type === "intWithUnit" ? "unit" : type === "enum" ? "names" : null;
    for (const f of Object.keys(x)) if (f !== "type" && f !== want && f !== "inherit") return `${at}: a ${type} column has no ${JSON.stringify(f)}`;
    // inherit：文件库只查「是一本字典、三栏都是字符串」，原样带着；三栏各许哪几个词由元婴放进去的时候查
    let inherit: { inherit?: ColumnDeclaration["inherit"] } = {};
    if (Object.prototype.hasOwnProperty.call(x, "inherit")) {
      const h = x.inherit;
      if (!isObj(h)) return `${at}: inherit is not a dictionary`;
      for (const f of Object.keys(h)) if (f !== "merge" && f !== "grown" && f !== "differ") return `${at}: inherit has no "${f}" (it has merge, grown, differ)`;
      for (const f of ["merge", "grown", "differ"]) if (typeof h[f] !== "string") return `${at}: inherit.${f} is not a string`;
      inherit = { inherit: { merge: h.merge as string, grown: h.grown as string, differ: h.differ as string } };
    }
    if (want === null) { out.set(k, { type: type as ColType, ...inherit }); continue; }
    const w = x[want];
    if (want === "names") {
      if (!Array.isArray(w) || w.length < 1 || w.length > 256 || w.some((n) => typeof n !== "string" || !n) || new Set(w).size !== w.length) return `${at}: names is not 1..256 non-empty strings, no two the same`;
      out.set(k, { type: "enum", names: w as string[], ...inherit });
    } else {
      if (typeof w !== "string" || !w) return `${at}: a ${type} column needs ${want} (a non-empty string)`;
      out.set(k, { type: type as ColType, [want]: w, ...inherit });
    }
  }
  return out;
}

export interface ReadGeometry {
  /** 文件头里的说明，原样（空的 = null）。 */
  readonly notes: Readonly<Record<string, string>> | null;
  /** 一种图元一张表（每一行都活着）。 */
  readonly domains: ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ReadColumn[] }>;
}

/** 字节 → 几何。读不懂 = 交回原因（不抛）。 */
export function readGeometry(bytes: Uint8Array): ReadGeometry | string {
  let header: ReturnType<typeof parseHeader>;
  try { header = parseHeader(bytes, bytes.length); } catch (e) { return e instanceof Error ? e.message : String(e); }
  // 先看头：domain 不在四种里的不去解它的字节
  for (const [n, a] of header.arrays) if (!READ_DTYPES.has(a.dtype)) return `array ${n} is ${a.dtype}; F64 / I32 / U8 / BOOL are read`;
  let tensors: ReadonlyMap<string, Tensor>;
  try { tensors = readSafetensors(bytes).tensors; } catch (e) { return e instanceof Error ? e.message : String(e); }
  const cols = new Map<string, Map<string, { t: Tensor; has: Tensor | null }>>();
  for (const [n, t] of tensors) {
    const seg = n.split(".");
    if (seg.length === 3 && seg[2] === "has") {
      const base = `${seg[0]}.${seg[1]}`;
      if (tensors.has(base)) continue;
      return `${n} has no column ${base}`;
    }
    if (seg.length !== 2 || !seg[1]) return `array ${n} is not named <domain>.<column>`;
    if (!goodDomain(seg[0])) return `array ${n}: domain ${JSON.stringify(seg[0])} is empty or has "/"`;
    let m = cols.get(seg[0]);
    if (!m) cols.set(seg[0], (m = new Map()));
    m.set(seg[1], { t, has: tensors.get(`${n}.has`) ?? null });
  }
  const declared = parseAttributes(header.meta);
  if (typeof declared === "string") return declared;
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries(header.meta)) if (k !== ATTRIBUTES_KEY) notes[k] = v;
  for (const [full, dec] of declared) {
    const i = full.indexOf("."), m = i > 0 ? cols.get(full.slice(0, i)) : undefined, c = m?.get(full.slice(i + 1));
    if (!c) return `the header key ${ATTRIBUTES_KEY} names column ${full}, which is not in this geometry`;
    if (c.t.dtype !== DT[dec.type].dtype) return `column ${full} is declared ${dec.type} (${ATTRIBUTES_KEY}) but is ${c.t.dtype}, not ${DT[dec.type].dtype}`;
    if (dec.type === "index" && !cols.has(dec.of!)) return `column ${full}: of ${JSON.stringify(dec.of)} is not a domain in this geometry`;
  }
  const domains = new Map<string, { rows: number; columns: ReadColumn[] }>();
  for (const [domain, m] of cols) {
    let rows = -1;
    const columns: ReadColumn[] = [];
    for (const [col, { t, has }] of m) {
      const full = `${domain}.${col}`, dec = declared.get(full);
      if (!dec) return `column ${full} has no declaration in the header key ${ATTRIBUTES_KEY} (every column says which type it is)`;
      const type = dec.type;
      if (t.shape.length < 1 || t.shape.length > 2) return `column ${full} has rank ${t.shape.length}`;
      if (type === "bool" && t.shape.length === 2) return `column ${full} is BOOL with two dimensions`;
      const n = t.shape[0], w = t.shape.length === 2 ? t.shape[1] : 1;
      if (w < 1 || w > DT[type].maxWidth) return `column ${full}: width ${w} is not 1..${DT[type].maxWidth} for ${type}`;
      if (rows >= 0 && n !== rows) return `${domain} columns differ in length (${rows} vs ${n} at ${col})`;
      rows = n;
      if (has && (has.dtype !== "BOOL" || has.shape.length !== 1 || has.shape[0] !== n)) return `${full}.has does not match ${full} (it must be BOOL [${n}], is ${has.dtype} [${has.shape.join(", ")}])`;
      const d = t.data as ArrayLike<number>;
      if (t.dtype === "F64") for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) return `column ${full}: [${i}] ${d[i]} is not a finite number`;
      if (type === "bool") for (let i = 0; i < d.length; i++) if (d[i] !== 0 && d[i] !== 1) return `column ${full}: [${i}] ${d[i]} is not 0 or 1`;
      if (type === "enum") { const m = dec.names!.length; for (let i = 0; i < d.length; i++) if (d[i] >= m) return `column ${full}: [${i}] ${d[i]} is not one of its ${m} enum values`; }
      if (has) {
        const h = has.data as Uint8Array;
        for (let r = 0; r < n; r++) {
          if (h[r] !== 0 && h[r] !== 1) return `${full}.has: [${r}] ${h[r]} is not 0 or 1`;
          if (h[r] === 0) for (let j = 0; j < w; j++) if (d[r * w + j] !== 0) return `column ${full} row ${r}: marked none but holds ${d[r * w + j]} (a none cell is 0)`;
        }
      }
      if (type === "index" && !has) return `column ${full}: it is a row-number column, so it must come with ${full}.has (row-number columns can be empty; there is no default row)`;
      if (type === "index") for (let i = 0; i < d.length; i++) if (d[i] < 0) return `column ${full}: [${i}] ${d[i]} is not a row number`;
      const spec: ColumnDeclaration = { name: col, type, ...(dec.of !== undefined ? { of: dec.of } : {}), ...(dec.unit !== undefined ? { unit: dec.unit } : {}), ...(dec.names !== undefined ? { names: dec.names } : {}), ...(dec.inherit !== undefined ? { inherit: dec.inherit } : {}), ...(t.shape.length === 2 ? { width: w } : {}), ...(has ? { optional: true } : {}) };
      columns.push(has ? { spec, data: d, has: has.data as Uint8Array } : { spec, data: d });
    }
    domains.set(domain, { rows: Math.max(rows, 0), columns });
  }
  return { notes: Object.keys(notes).length ? notes : null, domains };
}

/** 写不出来（钉的时候抛的那一种）。 */
export class CannotWriteError extends Error { constructor(m: string) { super(m); this.name = "CannotWriteError"; } }

/** 这样东西要不要写 geometry.safetensors：有至少一张表、或者有说明。 */
export function hasGeometry(r: AssetSource, guid: string): boolean { return r.domains(guid).length > 0 || r.tableNotes(guid) !== undefined; }

/** 内存里一样东西的几何 → 字节。每一列都写（上岸表第 95 件：原来按类型跳过 derivedEditTime 列的 skip 没有了），不算改过的列也照写（大刀第三十五刀：选区进文件；以前按 aw.unstamped 跳过）。
 *  写不出来 = 抛 CannotWriteError（点名哪样东西、哪一列、哪一行）。 */
export function writeGeometry(r: AssetSource, guid: string): Uint8Array {
  const notes = r.tableNotes(guid);
  if (notes && Object.prototype.hasOwnProperty.call(notes, ATTRIBUTES_KEY)) throw new CannotWriteError(`${guid}: a table note is keyed ${ATTRIBUTES_KEY}, which the file header keeps for the declarations of the columns`);
  const domains = r.domains(guid), declared: [string, Json][] = [];
  // 步与步之间表里没有死行（容器落定时填洞，src/document-model/undo/arrays.ts）：内存里的行号就是文件里的行号，原样写，不重新编号。
  // 有死行 = 一步还开着（或者容器的不变量破了）：不写。
  const ends = new Map<string, number>();
  for (const k of domains) {
    const t = r.table(guid, k)!;
    if (t.dead !== 0 || t.count !== t.end) throw new CannotWriteError(`${guid}: domain ${k} has ${t.end - t.count} dead rows (rows are only packed when a step settles; it cannot be written while a step is open)`);
    // 大刀第二十八刀（统筹 11-26）：文件里只有列，行数没地方写；有活着的行却一列都没有 = 存了再开行就没了，不许悄悄丢。
    if (t.end > 0 && !t.columns().length) throw new CannotWriteError(`${guid}: domain ${k} has ${t.end} live rows but no columns, which the file cannot hold`);
    ends.set(k, t.end);
  }
  const out = new Map<string, Tensor>();
  for (const k of domains) {
    const t = r.table(guid, k)!, n = t.end;
    for (const spec of t.columns()) {
      const full = `${k}.${spec.name}`, w = spec.width ?? 1;
      let limit = -1;
      const of = spec.type === "index" ? spec.of! : null;
      if (of !== null) {
        const e = ends.get(of);
        if (e === undefined) throw new CannotWriteError(`${guid}: column ${full}: of ${JSON.stringify(of)} is not a domain it has`);
        limit = e;
      }
      declared.push([full, { type: spec.type, ...(spec.of !== undefined ? { of: spec.of } : {}), ...(spec.unit !== undefined ? { unit: spec.unit } : {}), ...(spec.names !== undefined ? { names: spec.names.slice() } : {}), ...(spec.inherit !== undefined ? { inherit: { merge: spec.inherit.merge, grown: spec.inherit.grown, differ: spec.inherit.differ } } : {}) }]);
      const src = t.column(spec.name), has = t.has(spec.name);
      const data = DT[spec.type].make(n * w);
      for (let row = 0; row < n; row++) {
        const on = !has || has[row] === 1;
        for (let j = 0; j < w; j++) {
          const v = src[row * w + j];
          if (limit >= 0 && on && !(v >= 0 && v < limit)) throw new CannotWriteError(`${guid}: column ${full} row ${row}: ${v} is not a live row of ${spec.of}`);
          data[row * w + j] = v;
        }
      }
      out.set(full, { dtype: DT[spec.type].dtype, shape: spec.width === undefined ? [n] : [n, w], data });
      if (has) { const h = new Uint8Array(n); for (let i = 0; i < n; i++) h[i] = has[i]; out.set(`${full}.has`, { dtype: "BOOL", shape: [n], data: h }); }
    }
  }
  const meta: Record<string, string> = { ...(notes ?? {}) };
  if (declared.length) meta[ATTRIBUTES_KEY] = JSON.stringify(Object.fromEntries(declared.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))));
  return writeSafetensors(out, meta);
}
