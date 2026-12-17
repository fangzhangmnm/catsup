// src/systems/api/parameter-schema.ts —— 参数的 schema：一条命令对外怎么叫（每个参数长什么样、可不可省、一句说明），和照它查一份参数的程序。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。这些从元婴的命令登记（src/document-model/command-registry）原样搬过来：
//   user 2026-12-05：「我觉得元婴的正确性是对api系统无知的。api的正确性翻译元婴的panic」「参数的 schema搬到 APIRegistry 一起做」。
//   参数的 schema回答的是「这条命令对外怎么叫」，是 API 的东西；元婴不认识它，元婴的正确性靠写的面和每条命令之后的规矩。
// 查的结果只有一句话或者 null；说给谁、拒不拒归 APIRegistry（./registry.ts）。
import { isNumbers, NUMBERS_SAY, type Arg, type Json, type Numbers } from "../../document-model/undo/index.ts";
import { isGuid, type Guid } from "../../document-model/asset-workpiece/index.ts";

/** 参数的 schema：数据，能列出来给人和脚本看。十二种（第十二种 buffers 是绘制工单第 82 刀加的；统筹 11-24：第九种 record 是定义漏写、后补的；第十种 union 是第二十刀加的；第十一种 numbers 是第二十八刀加的）。 */
export type ParameterSchema =
  | { readonly kind: "guid" }                                                                  // 小写 8-4-4-4-12
  | { readonly kind: "string" }                                                                // 非空的字符串
  | { readonly kind: "number" } | { readonly kind: "boolean" }
  | { readonly kind: "json" }                                                                  // 任何 JSON
  | { readonly kind: "list"; readonly of: ParameterSchema; readonly unique?: true; readonly allowEmpty?: true }   // 清单（默认非空）；unique = 里面不许重
  | { readonly kind: "map"; readonly keys: "guid" | "string"; readonly of: ParameterSchema; readonly allowEmpty?: true }   // 字典（默认非空）
  | { readonly kind: "tuple"; readonly of: readonly ParameterSchema[] }                                  // 定长
  | { readonly kind: "record"; readonly fields: { readonly [key: string]: Param } }            // 固定键的字典：多出来的、少了必有的 = 不对
  | { readonly kind: "union"; readonly of: readonly ParameterSchema[] }                                 // 几种里合上一种就算对
  | { readonly kind: "numbers"; readonly of?: "f64" | "f32" | "i32" | "u8"; readonly allowEmpty?: true; readonly allowNaN?: true }   // 数的数组（撤销库的 NUMBERS_KINDS 里的一种，或者普通的数的清单；默认非空）；of 管每个数（不写 = f64），不管是哪种数组；allowNaN = NaN 放行，能不能写进去由收它的命令判（绘制返工工单第 10 刀，2026-12-16，user 批；无穷大照旧不收）
  | { readonly kind: "buffers" };   // 名字 → 类型化数组的字典（可以空；绘制工单第 82 刀，2026-12-15）：只看每个值是不是 NUMBERS_KINDS 里的一种类型化数组，不看里面的数（里面的数归收它的那一家查）；普通的数的清单不收
export interface Param { readonly schema: ParameterSchema; readonly optional?: true; readonly doc?: string }
/** 一张参数表（一条命令的 params、record 的 fields）。 */
export type Params = { readonly [key: string]: Param };
export type Args = { readonly [key: string]: Arg };

// ---- 从参数的 schema 推出 TS 类型（给 API 加类型的工单第 1 刀，2026-12-12 Claude Fable 5.2；工单 ai-docs/20261212-typed-api-workorder.md）----
// 「一种 schema 对应哪种 TS 类型」和 schema 是同一样知识，所以住在这里。只有类型，运行时照 schema 查参数的程序（下面）不动。
// 要推得出来，schema 得带着字面量类型：直接写在 defineCommand（./registry.ts）里的自动带着；写成常量公用的要 `as const satisfies Param`
//   （或者 `as const satisfies ParameterSchema`），不标成 `: Param`。类型已经被抹成 ParameterSchema 的 = 推出来是 unknown（处理函数里用不了，编译器会报）。
/** 一个 schema → 合这个 schema 的值的类型。
 *  guid → Guid；string → string；number → number；boolean → boolean；json → Json；numbers → 数的数组或者普通的数的清单；
 *  list → 只读的清单；map → 只读的字典；tuple → 定长；union → 几种之一；record → InferArgs<fields>。 */
export type InferSchema<S> =
  [ParameterSchema] extends [S] ? unknown
  : S extends { readonly kind: "guid" } ? Guid
  : S extends { readonly kind: "string" } ? string
  : S extends { readonly kind: "number" } ? number
  : S extends { readonly kind: "boolean" } ? boolean
  : S extends { readonly kind: "json" } ? Json
  : S extends { readonly kind: "numbers" } ? Numbers | readonly number[]
  : S extends { readonly kind: "buffers" } ? { readonly [name: string]: Numbers }
  : S extends { readonly kind: "list"; readonly of: infer O } ? readonly InferSchema<O>[]
  : S extends { readonly kind: "map"; readonly of: infer O } ? { readonly [key: string]: InferSchema<O> }
  : S extends { readonly kind: "tuple"; readonly of: infer T extends readonly unknown[] } ? { readonly [I in keyof T]: InferSchema<T[I]> }
  : S extends { readonly kind: "union"; readonly of: infer T extends readonly unknown[] } ? InferSchema<T[number]>
  : S extends { readonly kind: "record"; readonly fields: infer F } ? InferArgs<F>
  : never;
/** 一张参数表 → 一份参数的类型：optional 的键可以省。 */
export type InferArgs<P> =
  { readonly [K in keyof P as P[K] extends { readonly optional: true } ? never : K]: P[K] extends { readonly schema: infer S } ? InferSchema<S> : never } &
  { readonly [K in keyof P as P[K] extends { readonly optional: true } ? K : never]?: P[K] extends { readonly schema: infer S } ? InferSchema<S> : never };

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isDict = (v: unknown): v is { [k: string]: unknown } => v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const isDictJson = (v: unknown): v is { readonly [k: string]: Arg } => v !== null && typeof v === "object" && !Array.isArray(v) && !isNumbers(v);
/** 里面任何一层夹着数的数组（"json" schema 不收）。 */
const hasNumbers = (v: unknown): boolean => isNumbers(v) || (v !== null && typeof v === "object" && Object.values(v as object).some(hasNumbers));
const NUMBER_OK = { f64: Number.isFinite, f32: Number.isFinite, i32: (x: number) => Number.isInteger(x) && x >= -2147483648 && x <= 2147483647, u8: (x: number) => Number.isInteger(x) && x >= 0 && x <= 255 } as const;
const NUMBER_SAYS = { f64: "a finite number", f32: "a finite number", i32: "a 32-bit integer", u8: "an integer from 0 to 255" } as const;
/** 每一种 of 下，哪几种数组里放不进不合的数。 */
const INTS_32: readonly unknown[] = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array], INTS: ReadonlySet<unknown> = new Set([...INTS_32, Uint32Array]);
const FITS: Readonly<Record<keyof typeof NUMBER_OK, ReadonlySet<unknown>>> = { f64: INTS, f32: INTS, i32: new Set(INTS_32), u8: new Set([Uint8Array, Uint8ClampedArray]) };
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 照着交来的 schema 抄一份冻住的（只收认识的键；写错 = 抛，at 说是哪一处）。 */
function schemaOf(s: unknown, at: string): ParameterSchema {
  if (!isDict(s)) throw new Error(`${at}: a schema is { kind, … }`);
  const only = (...ks: string[]) => { for (const k of Object.keys(s)) if (k !== "kind" && !ks.includes(k)) throw new Error(`${at}: ${String(s.kind)} has no ${JSON.stringify(k)}`); };
  switch (s.kind) {
    case "guid": case "string": case "number": case "boolean": case "json": case "buffers": only(); return Object.freeze({ kind: s.kind });
    case "numbers": {
      only("of", "allowEmpty", "allowNaN");
      if (has(s, "of") && s.of !== "f64" && s.of !== "f32" && s.of !== "i32" && s.of !== "u8") throw new Error(`${at}: numbers.of is "f64", "f32", "i32", "u8" or left out`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: numbers.allowEmpty is true or left out`);
      if (has(s, "allowNaN") && s.allowNaN !== true) throw new Error(`${at}: numbers.allowNaN is true or left out`);
      return Object.freeze({ kind: "numbers", ...(has(s, "of") ? { of: s.of as "f64" | "f32" | "i32" | "u8" } : {}), ...(s.allowEmpty ? { allowEmpty: true as const } : {}), ...(s.allowNaN ? { allowNaN: true as const } : {}) });
    }
    case "list": {
      only("of", "unique", "allowEmpty");
      if (has(s, "unique") && s.unique !== true) throw new Error(`${at}: list.unique is true or left out`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: list.allowEmpty is true or left out`);
      const of = schemaOf(s.of, `${at}.of`);
      return Object.freeze({ kind: "list", of, ...(s.unique ? { unique: true as const } : {}), ...(s.allowEmpty ? { allowEmpty: true as const } : {}) });
    }
    case "map": {
      only("keys", "of", "allowEmpty");
      if (s.keys !== "guid" && s.keys !== "string") throw new Error(`${at}: map.keys is "guid" or "string"`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: map.allowEmpty is true or left out`);
      const of = schemaOf(s.of, `${at}.of`);
      return Object.freeze(s.allowEmpty ? { kind: "map", keys: s.keys, of, allowEmpty: true } : { kind: "map", keys: s.keys, of });
    }
    case "tuple": {
      only("of");
      if (!Array.isArray(s.of) || s.of.length === 0) throw new Error(`${at}: tuple.of is a non-empty list of schemas`);
      return Object.freeze({ kind: "tuple", of: Object.freeze(s.of.map((x, i) => schemaOf(x, `${at}.of[${i}]`))) });
    }
    case "record": {
      only("fields");
      return Object.freeze({ kind: "record", fields: paramsOf(s.fields, `${at}.fields`, false) });
    }
    case "union": {
      only("of");
      if (!Array.isArray(s.of) || s.of.length < 2) throw new Error(`${at}: union.of is a list of at least two schemas`);
      return Object.freeze({ kind: "union", of: Object.freeze(s.of.map((x, i) => schemaOf(x, `${at}.of[${i}]`))) });
    }
    default: throw new Error(`${at}: unknown schema kind ${JSON.stringify(s.kind)}`);
  }
}
function paramOf(p: unknown, at: string): Param {
  if (!isDict(p)) throw new Error(`${at}: a param is { schema, optional?, doc? }`);
  for (const k of Object.keys(p)) if (k !== "schema" && k !== "optional" && k !== "doc") throw new Error(`${at}: a param has no ${JSON.stringify(k)}`);
  if (has(p, "optional") && p.optional !== true) throw new Error(`${at}: optional is true or left out`);
  if (has(p, "doc") && (typeof p.doc !== "string" || !p.doc.trim())) throw new Error(`${at}: doc is a non-empty string or left out`);
  const schema = schemaOf(p.schema, `${at}.schema`);
  return Object.freeze({ schema, ...(p.optional ? { optional: true as const } : {}), ...(has(p, "doc") ? { doc: p.doc as string } : {}) });
}
/** 参数表 / record 的 fields：键非空；record 至少一个键。 */
function paramsOf(ps: unknown, at: string, allowNone: boolean): { readonly [key: string]: Param } {
  if (!isDict(ps)) throw new Error(`${at}: a dictionary from name to { schema, optional?, doc? }`);
  const keys = Object.keys(ps);
  if (!allowNone && keys.length === 0) throw new Error(`${at}: a record has at least one field`);
  const out: { [key: string]: Param } = {};
  for (const k of keys) { if (!k) throw new Error(`${at}: a name is a non-empty string`); out[k] = paramOf(ps[k], `${at}.${k}`); }
  return Object.freeze(out);
}

/** 查一个值合不合 schema：合 = null；不合 = 一句话（at 说是哪一处）。 */
function mismatch(s: ParameterSchema, v: Arg | undefined, at: string): string | null {
  switch (s.kind) {
    case "guid": return isGuid(v) ? null : `${at} ${JSON.stringify(v)} is not a lowercase 8-4-4-4-12 GUID`;
    case "string": return typeof v === "string" && v.length > 0 ? null : `${at} ${JSON.stringify(v)} is not a non-empty string`;
    case "number": return typeof v === "number" && Number.isFinite(v) ? null : `${at} ${JSON.stringify(v)} is not a number`;
    case "boolean": return typeof v === "boolean" ? null : `${at} ${JSON.stringify(v)} is not true or false`;
    case "json": return v === undefined ? `${at} is missing` : hasNumbers(v) ? `${at} is JSON (a number array is not)` : null;
    case "buffers": {
      if (!isDictJson(v)) return `${at} is a dictionary from name to a typed array`;
      for (const k of Object.keys(v)) if (!isNumbers(v[k])) return `${at}.${k} is ${NUMBERS_SAY}`;
      return null;
    }
    case "numbers": {
      const of = s.of ?? "f64", ok = NUMBER_OK[of];
      if (!isNumbers(v) && !Array.isArray(v)) return `${at} is ${s.allowEmpty ? "" : "a non-empty "}array of numbers`;
      if (v.length === 0 && !s.allowEmpty) return `${at} is a non-empty array of numbers`;
      // 写紧一刀：数组的种类本来就保证合的，整段不查（FITS）；小数的数组对 f64 / f32 内联查有限
      //   （x - x 只有 NaN / ±Infinity 不是 0，和 Number.isFinite 一样）。查出来不合的那一处、那句话和一个一个查的一样。
      if (ArrayBuffer.isView(v) && FITS[of].has(v.constructor)) return null;
      if ((v instanceof Float64Array || v instanceof Float32Array) && (of === "f64" || of === "f32")) {
        for (let i = 0; i < v.length; i++) { const x = v[i]; if (x - x !== 0 && !(s.allowNaN && x !== x)) return `${at}[${i}] ${JSON.stringify(x)} is not ${NUMBER_SAYS[of]}`; }
        return null;
      }
      for (let i = 0; i < v.length; i++) { const x = (v as ArrayLike<unknown>)[i]; if (typeof x !== "number" || (!ok(x) && !(s.allowNaN && x !== x))) return `${at}[${i}] ${JSON.stringify(x)} is not ${NUMBER_SAYS[of]}`; }
      return null;
    }
    case "list": {
      if (!Array.isArray(v)) return s.allowEmpty ? `${at} is a list` : `${at} is a non-empty list`;
      if (v.length === 0 && !s.allowEmpty) return `${at} is a non-empty list`;
      const seen = s.unique ? new Set<string>() : null;
      for (let i = 0; i < v.length; i++) {
        const x = v[i] as Arg, m = mismatch(s.of, x, `${at}[${i}]`);
        if (m) return m;
        if (seen) { const key = typeof x === "string" ? x : `\u0000${JSON.stringify(x)}`; if (seen.has(key)) return `${at} names ${JSON.stringify(x)} twice`; seen.add(key); }
      }
      return null;
    }
    case "map": {
      if (!isDictJson(v)) return `${at} is a dictionary`;
      const ks = Object.keys(v);
      if (!ks.length && !s.allowEmpty) return `${at} is a non-empty dictionary`;
      for (const k of ks) {
        const km = s.keys === "guid" ? (isGuid(k) ? null : `${at} key ${JSON.stringify(k)} is not a lowercase 8-4-4-4-12 GUID`) : (k ? null : `${at} has an empty key`);
        if (km) return km;
        const m = mismatch(s.of, v[k], `${at}[${k}]`);
        if (m) return m;
      }
      return null;
    }
    case "tuple": {
      if (!Array.isArray(v) || v.length !== s.of.length) return `${at} is a list of ${s.of.length}`;
      for (let i = 0; i < s.of.length; i++) { const m = mismatch(s.of[i], v[i] as Arg, `${at}[${i}]`); if (m) return m; }
      return null;
    }
    case "record": {
      if (!isDictJson(v)) return `${at} is { ${Object.keys(s.fields).join(", ")} }`;
      return fieldsMismatch(s.fields, v, at);
    }
    case "union": {
      const why: string[] = [];
      for (const o of s.of) { const m = mismatch(o, v, at); if (!m) return null; why.push(m); }
      return `${at} fits none of its ${s.of.length} schemas (${why.join("; ")})`;
    }
  }
}
/** 一张参数表对一个字典：多出来的键、少了必有的键、各自的 schema。at = "" 时是整份参数。 */
function fieldsMismatch(fields: { readonly [key: string]: Param }, v: { readonly [k: string]: Arg }, at: string): string | null {
  const where = (k: string) => (at ? `${at}.${k}` : k);
  for (const k of Object.keys(v)) if (!has(fields, k)) return at ? `${at} has an unknown key ${JSON.stringify(k)}` : `unknown arg ${JSON.stringify(k)}`;
  for (const k of Object.keys(fields)) {
    if (!has(v, k)) { if (fields[k].optional) continue; return at ? `${at} is missing ${k}` : `missing arg ${k}`; }
    const m = mismatch(fields[k].schema, v[k], where(k));
    if (m) return m;
  }
  return null;
}

/** 一张参数表收下来：抄一份冻住的（写错 = 抛，at 说是哪一处），交回它和照它查一份参数的函数（合 = null；不合 = 一句话）。 */
export function compileParams(params: unknown, at: string): { readonly params: { readonly [key: string]: Param }; mismatch(args: unknown): string | null } {
  const ps = paramsOf(params, at, true);
  return Object.freeze({ params: ps, mismatch: (args: unknown): string | null => (isDictJson(args) ? fieldsMismatch(ps, args, "") : "args is a dictionary") });
}
