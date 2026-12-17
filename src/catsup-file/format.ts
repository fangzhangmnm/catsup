// src/catsup-file/format.ts —— 包里单个文件的写法：JSON 的排版、几何（safetensors）的读和写。（一样东西那份 JSON 的读和写 2026-12-03 搬到 kernel.ts：上岸表第 165 件。）
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段；定义 = 施工单 ai-docs/20261121-big-knife-workorder.md 第五刀第 4 节）。
// 只 import src/utilities/binary-layout/index.ts 和文件库自己的 shapes.ts（上岸表第 116 件：不 import 元婴）。
// 实现照着老的 lib/workpiece/codec.ts 搬了一份（不 import 它）；对不对看施工单那一页，不看老的写出来什么。
// JSON：两格缩进；一个值连着它前面的缩进、键、后面的逗号，放得进 160 个 UTF-16 码元就写成一行（对象 `{ "k": v }`、数组 `[a, b]`，
//   空的是 `{}`、`[]`），放不下就一项一行；数用 JS 的最短写法；没有结尾换行。
// 几何（契约 18，上岸表第 127 件，edited 2026-12-02 by Claude Fable 5.2：每一格永远有值，一列只有一个数组，原来「可以空着的列多一栏 has」拿掉了；
//   契约 17，上岸表第 117 件，edited 2026-11-30 by Claude Fable 5.2；user 11-30：列名要放得进 Blender 的全量命名，「读的时候只照声明认，不从数组的名字里拆任何东西 同意」）：
//   文件头里保留的键 attributes = JSON 清单，一列一条声明（照图元种类、列名排好）：
//     { "domain": 图元种类, "name": 列名, "type": 列的种类, 这一种带的那一栏（index 带 "of"、float_with_unit / int_with_unit 带 "unit"、enum 带 "names"）,
//       可以有 "inheritance": { "merge", "grown", "differ", "interpolation" }（上岸表第 114 件；第四栏 = 绘制工单第 3 刀；文件库只查是一本三栏或者四栏都是字符串的字典，各栏许哪几个词由元婴放进去的时候查）,
//       "default_value": 一格凭空来时填什么，一个分量一个数或者 null（= NaN）（列的默认值工单第 1 刀，2026-12-17：写的时候每一列都写；没有 = 之前写的文件，进门时由元婴照类型补）,
//       "array": 这一列的数在哪个数组 }
//   数组的名字只是标签：读的时候只照声明认，不从名字里拆任何东西；列名可以是任何不空的字符串。写的时候数组照声明的先后叫 "0"、"1"……。
//   每个数组都得被正好一条声明点到，没被点到 = 读不懂；同一种图元里列名不许重。一种图元在不在只看有没有它的声明（元婴的规矩：一张表至少有一列）。
//   一维 = 没有 tuple_size；二维 [n, w] = tuple_size: w（w 是 1 也照写）。数组的类型由种类定（bool = BOOL，enum = U8，index / int_with_unit / generic_int = I32，float_with_unit / generic_float = F64），对不上 = 读不懂。
//   写：每一列都写（不算改过的列也照写）；说明原样进文件头；说明的键不许叫 attributes（写的时候拒）。文件头里别的键都是说明。
//   行号列（声明是 index 的列）：of 说的那种图元必须是这份文件里的；一格 = −1（不指着任何一行）或者一个行号，小于 −1 = 读不懂；写的时候查每个不是 −1 的号都指着活着的行。
// 文件协议收尾（2026-12-04，Claude Fable 5.2；user 12-04：「你有不认识的列的时候，一定是必须得通过的」「程序对不认识的列应该是不做检查的」「元婴开口可以」）：
//   声明的骨架 = domain、name、array 三个键，加数组自己写着的类型和形状；骨架读不懂 = 这份几何读不懂。别的都照「认识的读、不认识的带着」：
//   · 声明里这个程序不认识的键：原样放进这一列的 unknown_fields，写的时候原样写回。认识的种类用不上的键（bool 上的 unit）也算不认识的键。
//   · type 不是认识的七个词 = 不认识的种类（type "unknown"）：照那个数组自己写的类型定存法（F64 / I32 / U8 / BOOL → store），数不查意思；
//     那个词和这一条声明里别的键都进 unknown_fields。写的时候 type 写回原来那个词，数组的类型照 store。
//   · inheritance 不是「三栏或者四栏都是字符串的字典」：原样进 unknown_fields.inheritance（三栏各许哪几个词由 app 壳照元婴的说法再筛一遍）。写的时候 unknown_fields 里有 inheritance 就写它，不写程序自己的那一份。
//   · default_value 不是「一张清单，每个是有限的数或者 null」：原样进 unknown_fields.default_value，写的时候先写它（和 inheritance 同一个做法）。
//   认识的种类照旧查类型（数组的类型对不对、bool 是 0 / 1、enum 在名字表里、行号列不小于 −1）。
import type { AssetSource, ColumnDeclaration, ColumnStore, ColumnType, Json, ReadColumn } from "./shapes.ts";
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

const isObj = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);

// ───────────── 几何 ─────────────

type ColType = ColumnType;
type KnownType = Exclude<ColType, "unknown">;
interface Layout { readonly dtype: Dtype; readonly maxWidth: number; make(n: number): Float64Array | Int32Array | Uint8Array }
/** 认识的列的种类 → 文件里那个数组的类型（一格多大由种类定）。 */
const DT: Record<KnownType, Layout> = {
  bool: { dtype: "BOOL", maxWidth: 1, make: (n) => new Uint8Array(n) },
  enum: { dtype: "U8", maxWidth: 64, make: (n) => new Uint8Array(n) },
  index: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
  float_with_unit: { dtype: "F64", maxWidth: 64, make: (n) => new Float64Array(n) },
  generic_float: { dtype: "F64", maxWidth: 64, make: (n) => new Float64Array(n) },
  int_with_unit: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
  generic_int: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
};
const READ_DTYPES: ReadonlySet<string> = new Set(["F64", "I32", "U8", "BOOL"]);
/** 不认识的种类：存法 ↔ 数组的类型（宽照骨架：1..64）。 */
const BY_STORE: Record<ColumnStore, Layout> = {
  f64: { dtype: "F64", maxWidth: 64, make: (n) => new Float64Array(n) },
  i32: { dtype: "I32", maxWidth: 64, make: (n) => new Int32Array(n) },
  u8: { dtype: "U8", maxWidth: 64, make: (n) => new Uint8Array(n) },
  bool: { dtype: "BOOL", maxWidth: 64, make: (n) => new Uint8Array(n) },
};
const STORE_OF_DTYPE: Readonly<Record<string, ColumnStore>> = { F64: "f64", I32: "i32", U8: "u8", BOOL: "bool" };
const isKnown = (type: string): type is KnownType => Object.prototype.hasOwnProperty.call(DT, type);
const layoutOf = (spec: { readonly type: ColType; readonly store?: ColumnStore }): Layout => (spec.type === "unknown" ? BY_STORE[spec.store!] : DT[spec.type]);
const goodDomain = (k: string) => k.length > 0 && !k.includes("/");
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 文件头里保留的键（上岸表第 97 件，契约 15）：每一列的声明。契约 17 起是一张清单（一列一条，图元种类和列名各一栏）。 */
export const ATTRIBUTES_KEY = "attributes";
/** 文件头里一列的声明：图元种类、列名、种类和这一种带的那几栏、数在哪个数组；unknown_fields = 这一条里没读懂的键和值。 */
interface Declared { readonly domain: string; readonly name: string; readonly type: ColType; readonly of?: string; readonly unit?: string; readonly names?: readonly string[]; readonly inheritance?: ColumnDeclaration["inheritance"]; readonly default_value?: ColumnDeclaration["default_value"]; readonly unknown_fields?: { readonly [key: string]: Json }; readonly array: string }
/** 声明的骨架的三个键：不进 unknown_fields。 */
const SKELETON_KEYS: ReadonlySet<string> = new Set(["domain", "name", "array"]);
/** 文件头里的 attributes → 一列一条声明（照文件里的先后）。没有这个键 = 空的；骨架不对、认识的种类自己那一栏不对 = 原因。
 *  这个程序不认识的键、不认识的种类的词、样子不认识的 inheritance 进这一列的 unknown_fields；单位登记没登记过这里不查。 */
function parseAttributes(meta: Readonly<Record<string, string>>): Declared[] | string {
  const out: Declared[] = [];
  if (!Object.prototype.hasOwnProperty.call(meta, ATTRIBUTES_KEY)) return out;
  let v: unknown;
  try { v = JSON.parse(meta[ATTRIBUTES_KEY]); } catch { return `the header key ${ATTRIBUTES_KEY} is not JSON`; }
  if (!Array.isArray(v)) return `the header key ${ATTRIBUTES_KEY} is not a list`;
  const seen = new Set<string>();
  for (let n = 0; n < v.length; n++) {
    const x: unknown = v[n];
    let at = `the header key ${ATTRIBUTES_KEY}: [${n}]`;
    if (!isObj(x)) return `${at} is not a dictionary`;
    const domain = x.domain, name = x.name;
    if (typeof domain !== "string" || !goodDomain(domain)) return `${at}: domain ${JSON.stringify(domain)} is not a non-empty string without "/"`;
    if (typeof name !== "string" || !name) return `${at}: name ${JSON.stringify(name)} is not a non-empty string`;
    at = `the header key ${ATTRIBUTES_KEY}: ${fullName(domain, name)}`;
    const id = JSON.stringify([domain, name]);
    if (seen.has(id)) return `${at} is declared twice`;
    seen.add(id);
    if (typeof x.array !== "string" || !x.array) return `${at}: array ${JSON.stringify(x.array ?? null)} is not the name of an array`;
    const word = x.type;
    if (typeof word !== "string" || !word) return `${at}: type ${JSON.stringify(word ?? null)} is not a non-empty string`;
    const type: ColType = isKnown(word) ? word : "unknown";
    const want = type === "index" ? "of" : type === "float_with_unit" || type === "int_with_unit" ? "unit" : type === "enum" ? "names" : null;
    const unknown_fields: Record<string, Json> = {};
    if (type === "unknown") unknown_fields.type = word;
    let inheritance: ColumnDeclaration["inheritance"] | undefined, default_value: ColumnDeclaration["default_value"] | undefined;
    for (const [f, val] of Object.entries(x)) {
      if (SKELETON_KEYS.has(f) || f === "type" || f === want) continue;
      // inheritance：文件库只认「一本三栏都是字符串的字典」；别的样子原样带着
      //   四栏（绘制工单第 3 刀，2026-12-09）：三栏加 interpolation；只有三栏的（这一栏出来之前写的）照样认，缺的那一栏由 app 壳照元婴的默认表补。
      if (f === "inheritance" && isObj(val) && ["merge", "grown", "differ"].every((k) => typeof val[k] === "string") && (Object.keys(val).length === 3 || (Object.keys(val).length === 4 && typeof val.interpolation === "string"))) {
        inheritance = { merge: val.merge as string, grown: val.grown as string, differ: val.differ as string, ...(typeof val.interpolation === "string" ? { interpolation: val.interpolation } : {}) };
        continue;
      }
      if (f === "default_value" && Array.isArray(val) && val.every((n) => n === null || (typeof n === "number" && Number.isFinite(n)))) { default_value = val as (number | null)[]; continue; }
      unknown_fields[f] = val;
    }
    const more = { ...(inheritance ? { inheritance } : {}), ...(default_value ? { default_value } : {}), ...(Object.keys(unknown_fields).length ? { unknown_fields } : {}), array: x.array };
    if (want === null) { out.push({ domain, name, type, ...more }); continue; }
    const w = x[want];
    if (want === "names") {
      if (!Array.isArray(w) || w.length < 1 || w.length > 256 || w.some((n) => typeof n !== "string" || !n) || new Set(w).size !== w.length) return `${at}: names is not 1..256 non-empty strings, no two the same`;
      out.push({ domain, name, type: "enum", names: w as string[], ...more });
    } else {
      if (typeof w !== "string" || !w) return `${at}: a ${type} column needs ${want} (a non-empty string)`;
      out.push({ domain, name, type, [want]: w, ...more });
    }
  }
  return out;
}
/** 一列在报错里的叫法（只给人看，不拿来拆）。 */
const fullName = (domain: string, name: string): string => `${domain}.${name}`;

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
  // 先看头：类型不认识的不去解它的字节
  for (const [n, a] of header.arrays) if (!READ_DTYPES.has(a.dtype)) return `array ${n} is ${a.dtype}; F64 / I32 / U8 / BOOL are read`;
  let tensors: ReadonlyMap<string, Tensor>;
  try { tensors = readSafetensors(bytes).tensors; } catch (e) { return e instanceof Error ? e.message : String(e); }
  const declared = parseAttributes(header.meta);
  if (typeof declared === "string") return declared;
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries(header.meta)) if (k !== ATTRIBUTES_KEY) notes[k] = v;
  // 每个数组被正好一条声明点到
  const used = new Set<string>(), kinds = new Set(declared.map((d) => d.domain));
  for (const dec of declared) {
    const full = fullName(dec.domain, dec.name);
    const a = dec.array;
    if (!tensors.has(a)) return `the header key ${ATTRIBUTES_KEY}: column ${full} names array ${JSON.stringify(a)}, which is not in this geometry`;
    if (used.has(a)) return `the header key ${ATTRIBUTES_KEY}: array ${JSON.stringify(a)} is named more than once`;
    used.add(a);
    if (dec.type === "index" && !kinds.has(dec.of!)) return `column ${full}: of ${JSON.stringify(dec.of)} is not a domain in this geometry`;
  }
  for (const n of tensors.keys()) if (!used.has(n)) return `array ${JSON.stringify(n)} is not named by any declaration in the header key ${ATTRIBUTES_KEY} (every column says which array holds it)`;
  const domains = new Map<string, { rows: number; columns: ReadColumn[] }>();
  for (const dec of declared) {
    const full = fullName(dec.domain, dec.name), type = dec.type, t = tensors.get(dec.array)!;
    let e = domains.get(dec.domain);
    if (!e) domains.set(dec.domain, (e = { rows: -1, columns: [] }));
    // 不认识的种类：存法照这个数组自己写的类型（头里查过是读得了的四种之一）
    const store = type === "unknown" ? STORE_OF_DTYPE[t.dtype] : undefined, lay = layoutOf({ type, store });
    if (t.dtype !== lay.dtype) return `column ${full} is declared ${type} (${ATTRIBUTES_KEY}) but is ${t.dtype}, not ${lay.dtype}`;
    if (t.shape.length < 1 || t.shape.length > 2) return `column ${full} has rank ${t.shape.length}`;
    if (type === "bool" && t.shape.length === 2) return `column ${full} is BOOL with two dimensions`;
    const n = t.shape[0], w = t.shape.length === 2 ? t.shape[1] : 1;
    if (w < 1 || w > lay.maxWidth) return `column ${full}: tuple_size ${w} is not 1..${lay.maxWidth} for ${type}`;
    if (e.rows >= 0 && n !== e.rows) return `${dec.domain} columns differ in length (${e.rows} vs ${n} at ${dec.name})`;
    e.rows = n;
    const d = t.data as ArrayLike<number>;
    // 认识的种类查数；不认识的种类不查数的意思（BOOL 的数组本身只许 0 / 1）
    //   default_value 里有 null 的列，NaN = 「没有」，放行（列的默认值工单第 3 刀；容器同一条）；无穷大照旧拒。
    const nan = dec.default_value?.includes(null) === true;
    if (t.dtype === "F64" && type !== "unknown") for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i]) && !(nan && d[i] !== d[i])) return `column ${full}: [${i}] ${d[i]} is not a finite number`;
    if (t.dtype === "BOOL") for (let i = 0; i < d.length; i++) if (d[i] !== 0 && d[i] !== 1) return `column ${full}: [${i}] ${d[i]} is not 0 or 1`;
    if (type === "enum") { const m = dec.names!.length; for (let i = 0; i < d.length; i++) if (d[i] >= m) return `column ${full}: [${i}] ${d[i]} is not one of its ${m} enum values`; }
    if (type === "index") for (let i = 0; i < d.length; i++) if (d[i] < -1) return `column ${full}: [${i}] ${d[i]} is not a row number (or -1 for none)`;
    const spec: ColumnDeclaration = { name: dec.name, type, ...(store !== undefined ? { store } : {}), ...(dec.of !== undefined ? { of: dec.of } : {}), ...(dec.unit !== undefined ? { unit: dec.unit } : {}), ...(dec.names !== undefined ? { names: dec.names } : {}), ...(dec.inheritance !== undefined ? { inheritance: dec.inheritance } : {}), ...(t.shape.length === 2 ? { tuple_size: w } : {}), ...(dec.default_value !== undefined ? { default_value: dec.default_value } : {}), ...(dec.unknown_fields !== undefined ? { unknown_fields: dec.unknown_fields } : {}) };
    e.columns.push({ spec, data: d });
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
  const domains = r.domains(guid), declared: Json[] = [];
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
  // 列照图元种类、列名排好；数组照这个先后叫 "0"、"1"……（名字只是标签，读的时候照声明认）
  const cols: { domain: string; spec: ReturnType<NonNullable<ReturnType<AssetSource["table"]>>["columns"]>[number] }[] = [];
  for (const k of domains) for (const spec of r.table(guid, k)!.columns()) cols.push({ domain: k, spec });
  cols.sort((a, b) => byStr(a.domain, b.domain) || byStr(a.spec.name, b.spec.name));
  const out = new Map<string, Tensor>();
  cols.forEach(({ domain: k, spec }, i) => {
    const t = r.table(guid, k)!, n = t.end;
    const full = fullName(k, spec.name), w = spec.tuple_size ?? 1, array = String(i);
    let limit = -1;
    const of = spec.type === "index" ? spec.of! : null;
    if (of !== null) {
      const e = ends.get(of);
      if (e === undefined) throw new CannotWriteError(`${guid}: column ${full}: of ${JSON.stringify(of)} is not a domain it has`);
      limit = e;
    }
    const src = t.column(spec.name);
    // 带着的键原样写回：不认识的种类的词写回 type；unknown_fields 里有 inheritance 就写它（程序自己的那一份不写）；别的键照原来的先后接在后面。骨架的三个键不许在 unknown_fields 里。
    const unknown_fields = spec.unknown_fields ?? {}, own = (key: string) => Object.prototype.hasOwnProperty.call(unknown_fields, key);
    for (const key of SKELETON_KEYS) if (own(key)) throw new CannotWriteError(`${guid}: column ${full} carries the key ${JSON.stringify(key)}, which the declaration keeps for itself`);
    if ((spec.type === "unknown") !== own("type")) throw new CannotWriteError(`${guid}: column ${full}: unknown_fields.type goes with an unknown-type column, and only with it`);
    if (spec.default_value === undefined) throw new CannotWriteError(`${guid}: column ${full} does not say its default_value`);
    const rest: Record<string, Json> = {};
    for (const [key, val] of Object.entries(unknown_fields)) if (key !== "type") rest[key] = val;
    declared.push({ domain: k, name: spec.name, type: spec.type === "unknown" ? unknown_fields.type : spec.type, ...(spec.of !== undefined ? { of: spec.of } : {}), ...(spec.unit !== undefined ? { unit: spec.unit } : {}), ...(spec.names !== undefined ? { names: spec.names.slice() } : {}), ...(spec.inheritance !== undefined ? { inheritance: { merge: spec.inheritance.merge, grown: spec.inheritance.grown, differ: spec.inheritance.differ, ...(spec.inheritance.interpolation !== undefined ? { interpolation: spec.inheritance.interpolation } : {}) } } : {}), default_value: spec.default_value.slice(), ...rest, array });
    const data = layoutOf(spec).make(n * w);
    for (let row = 0; row < n; row++) {
      for (let j = 0; j < w; j++) {
        const v = src[row * w + j];
        if (limit >= 0 && v !== -1 && !(v >= 0 && v < limit)) throw new CannotWriteError(`${guid}: column ${full} row ${row}: ${v} is not a live row of ${spec.of}`);
        data[row * w + j] = v;
      }
    }
    out.set(array, { dtype: layoutOf(spec).dtype, shape: spec.tuple_size === undefined ? [n] : [n, w], data });
  });
  const meta: Record<string, string> = { ...(notes ?? {}) };
  if (declared.length) meta[ATTRIBUTES_KEY] = JSON.stringify(declared);
  return writeSafetensors(out, meta);
}
