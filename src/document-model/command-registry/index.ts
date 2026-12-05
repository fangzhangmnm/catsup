// src/document-model/command-registry/index.ts —— 命令的登记（大刀第十八刀第 1 节；施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 1 段）。只 import src/document-model/undo/index.ts（值：CommandTable）和工件的 isGuid。
// 一条命令登记四样：名字（「组.动作」）、一句英文说明、参数的样子（数据）、照参数写的程序。查参数的样子只在这里：
//   参数不是字典、多出来的键、少了必有的键、样子不对 = 说一句 comment { code: "badArgs", why: "<名字>: …" }、不叫 run、什么都没写（第四十九刀；以前是抛）；查过了才叫各家的 run。样子之外的检查归各家的 run。
//   各家的 run 自己查参数不过 = 抛 CommandCanceled（带一整句 comment）；一格没写（问通行证的 editVersionCounter）= 原样说那一句，写过了 = 照旧往外抛（第五十一刀⑤，edited 2026-11-26 by Claude Opus 5.5）。
// 它认识的词只有：名字、组、级、说明、参数的样子。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，写紧一刀）：查「数的数组」时，数组的种类本来就保证合的整段不查、Float64Array 对 f64 内联查有限。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 2 段）：命令分两级（设计 ai-docs/20261124-command-tiers-design.md，user 1.572）——
//   登记时必给级 tier："low"（底层：照工件写的面一一对应）或 "high"（上层：各部门打包的）；list() 里每条带着。
//   样子加第十种 union（几种里合上一种就算对）；list 加可省的 allowEmpty（默认还是非空）。
import { CommandTable, isNumbers, type Arg, type CommandComment, type WritePass } from "../undo/index.ts";
import { isGuid } from "../asset-workpiece/index.ts";

/** 命令自己查出来做不了（参数和眼前的东西对不上；第五十一刀⑤；类名 user 1.779 批的，曾叫 BadArgs）：构造时带一整句 comment（代号 + 字段，照 CommandComment）。
 *  登记那一层接住：这条命令到这时一格没写（通行证的 editVersionCounter 没变）= 原样说这一句、交回 undefined；写过了 = 原样往外抛。
 *  代号写当时是什么情况，不写想做什么没做成（user 1.778）。 */
export class CommandCanceled extends Error {
  readonly comment: CommandComment;
  constructor(comment: CommandComment) {
    super(`${comment.code}${typeof comment.why === "string" ? `: ${comment.why}` : ""}`);
    this.name = "CommandCanceled"; this.comment = comment;
  }
}

/** 参数的样子：数据，能列出来给人和脚本看。十一种（统筹 11-24：第九种 record 是定义漏写、后补的；第十种 union 是第二十刀加的；第十一种 numbers 是第二十八刀加的）。 */
export type Shape =
  | { readonly kind: "guid" }                                                                  // 小写 8-4-4-4-12
  | { readonly kind: "string" }                                                                // 非空的字符串
  | { readonly kind: "number" } | { readonly kind: "boolean" }
  | { readonly kind: "json" }                                                                  // 任何 JSON
  | { readonly kind: "list"; readonly of: Shape; readonly unique?: true; readonly allowEmpty?: true }   // 清单（默认非空）；unique = 里面不许重
  | { readonly kind: "map"; readonly keys: "guid" | "string"; readonly of: Shape; readonly allowEmpty?: true }   // 字典（默认非空）
  | { readonly kind: "tuple"; readonly of: readonly Shape[] }                                  // 定长
  | { readonly kind: "record"; readonly fields: { readonly [key: string]: Param } }            // 固定键的字典：多出来的、少了必有的 = 不对
  | { readonly kind: "union"; readonly of: readonly Shape[] }                                 // 几种里合上一种就算对
  | { readonly kind: "numbers"; readonly of?: "f64" | "i32" | "u8"; readonly allowEmpty?: true };   // 数的数组（Float64Array / Int32Array / Uint8Array 或普通的数的清单；默认非空）；of 管每个数（不写 = f64），不管是哪种数组
export interface Param { readonly shape: Shape; readonly optional?: true; readonly doc?: string }
export type Args = { readonly [key: string]: Arg };
/** 级：low = 底层命令（照工件写的面一一对应）；high = 上层命令（各部门打包的，里面直接叫写的面，不另过登记册叫底层命令）。 */
export type Tier = "low" | "high";
export interface CommandSpec<W> {
  /** "<组>.<动作>"：正好两段，字母开头。 */
  readonly name: string;
  /** 一句说明，英文，给开发的人和脚本看（界面上的叫法以后归 i18n，照名字查，不在这里）。 */
  readonly doc: string;
  /** 级：必给。 */
  readonly tier: Tier;
  readonly params: { readonly [key: string]: Param };
  /** comment(c) = 说一句（src/document-model/undo 的 CommandDef.run 原样递过来的；第四十九刀）。 */
  run(w: W, pass: WritePass, args: Args, comment: (c: CommandComment) => void): unknown;
}
export interface CommandInfo { readonly name: string; readonly group: string; readonly tier: Tier; readonly doc: string; readonly params: { readonly [key: string]: Param } }

const NAME_RE = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)+$/;
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isDict = (v: unknown): v is { [k: string]: unknown } => v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const isDictJson = (v: unknown): v is { readonly [k: string]: Arg } => v !== null && typeof v === "object" && !Array.isArray(v) && !isNumbers(v);
/** 里面任何一层夹着数的数组（"json" 样子不收）。 */
const hasNumbers = (v: unknown): boolean => isNumbers(v) || (v !== null && typeof v === "object" && Object.values(v as object).some(hasNumbers));
const NUMBER_OK = { f64: Number.isFinite, i32: (x: number) => Number.isInteger(x) && x >= -2147483648 && x <= 2147483647, u8: (x: number) => Number.isInteger(x) && x >= 0 && x <= 255 } as const;
const NUMBER_SAYS = { f64: "a finite number", i32: "a 32-bit integer", u8: "an integer from 0 to 255" } as const;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 照着交来的样子抄一份冻住的（只收认识的键；写错 = 抛，at 说是哪一处）。 */
function shapeOf(s: unknown, at: string): Shape {
  if (!isDict(s)) throw new Error(`${at}: a shape is { kind, … }`);
  const only = (...ks: string[]) => { for (const k of Object.keys(s)) if (k !== "kind" && !ks.includes(k)) throw new Error(`${at}: ${String(s.kind)} has no ${JSON.stringify(k)}`); };
  switch (s.kind) {
    case "guid": case "string": case "number": case "boolean": case "json": only(); return Object.freeze({ kind: s.kind });
    case "numbers": {
      only("of", "allowEmpty");
      if (has(s, "of") && s.of !== "f64" && s.of !== "i32" && s.of !== "u8") throw new Error(`${at}: numbers.of is "f64", "i32", "u8" or left out`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: numbers.allowEmpty is true or left out`);
      return Object.freeze({ kind: "numbers", ...(has(s, "of") ? { of: s.of as "f64" | "i32" | "u8" } : {}), ...(s.allowEmpty ? { allowEmpty: true as const } : {}) });
    }
    case "list": {
      only("of", "unique", "allowEmpty");
      if (has(s, "unique") && s.unique !== true) throw new Error(`${at}: list.unique is true or left out`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: list.allowEmpty is true or left out`);
      const of = shapeOf(s.of, `${at}.of`);
      return Object.freeze({ kind: "list", of, ...(s.unique ? { unique: true as const } : {}), ...(s.allowEmpty ? { allowEmpty: true as const } : {}) });
    }
    case "map": {
      only("keys", "of", "allowEmpty");
      if (s.keys !== "guid" && s.keys !== "string") throw new Error(`${at}: map.keys is "guid" or "string"`);
      if (has(s, "allowEmpty") && s.allowEmpty !== true) throw new Error(`${at}: map.allowEmpty is true or left out`);
      const of = shapeOf(s.of, `${at}.of`);
      return Object.freeze(s.allowEmpty ? { kind: "map", keys: s.keys, of, allowEmpty: true } : { kind: "map", keys: s.keys, of });
    }
    case "tuple": {
      only("of");
      if (!Array.isArray(s.of) || s.of.length === 0) throw new Error(`${at}: tuple.of is a non-empty list of shapes`);
      return Object.freeze({ kind: "tuple", of: Object.freeze(s.of.map((x, i) => shapeOf(x, `${at}.of[${i}]`))) });
    }
    case "record": {
      only("fields");
      return Object.freeze({ kind: "record", fields: paramsOf(s.fields, `${at}.fields`, false) });
    }
    case "union": {
      only("of");
      if (!Array.isArray(s.of) || s.of.length < 2) throw new Error(`${at}: union.of is a list of at least two shapes`);
      return Object.freeze({ kind: "union", of: Object.freeze(s.of.map((x, i) => shapeOf(x, `${at}.of[${i}]`))) });
    }
    default: throw new Error(`${at}: unknown shape kind ${JSON.stringify(s.kind)}`);
  }
}
function paramOf(p: unknown, at: string): Param {
  if (!isDict(p)) throw new Error(`${at}: a param is { shape, optional?, doc? }`);
  for (const k of Object.keys(p)) if (k !== "shape" && k !== "optional" && k !== "doc") throw new Error(`${at}: a param has no ${JSON.stringify(k)}`);
  if (has(p, "optional") && p.optional !== true) throw new Error(`${at}: optional is true or left out`);
  if (has(p, "doc") && (typeof p.doc !== "string" || !p.doc.trim())) throw new Error(`${at}: doc is a non-empty string or left out`);
  const shape = shapeOf(p.shape, `${at}.shape`);
  return Object.freeze({ shape, ...(p.optional ? { optional: true as const } : {}), ...(has(p, "doc") ? { doc: p.doc as string } : {}) });
}
/** 参数表 / record 的 fields：键非空；record 至少一个键。 */
function paramsOf(ps: unknown, at: string, allowNone: boolean): { readonly [key: string]: Param } {
  if (!isDict(ps)) throw new Error(`${at}: a dictionary from name to { shape, optional?, doc? }`);
  const keys = Object.keys(ps);
  if (!allowNone && keys.length === 0) throw new Error(`${at}: a record has at least one field`);
  const out: { [key: string]: Param } = {};
  for (const k of keys) { if (!k) throw new Error(`${at}: a name is a non-empty string`); out[k] = paramOf(ps[k], `${at}.${k}`); }
  return Object.freeze(out);
}

/** 查一个值合不合样子：合 = null；不合 = 一句话（at 说是哪一处）。 */
function mismatch(s: Shape, v: Arg | undefined, at: string): string | null {
  switch (s.kind) {
    case "guid": return isGuid(v) ? null : `${at} ${JSON.stringify(v)} is not a lowercase 8-4-4-4-12 GUID`;
    case "string": return typeof v === "string" && v.length > 0 ? null : `${at} ${JSON.stringify(v)} is not a non-empty string`;
    case "number": return typeof v === "number" && Number.isFinite(v) ? null : `${at} ${JSON.stringify(v)} is not a number`;
    case "boolean": return typeof v === "boolean" ? null : `${at} ${JSON.stringify(v)} is not true or false`;
    case "json": return v === undefined ? `${at} is missing` : hasNumbers(v) ? `${at} is JSON (a number array is not)` : null;
    case "numbers": {
      const of = s.of ?? "f64", ok = NUMBER_OK[of];
      if (!isNumbers(v) && !Array.isArray(v)) return `${at} is ${s.allowEmpty ? "" : "a non-empty "}array of numbers`;
      if (v.length === 0 && !s.allowEmpty) return `${at} is a non-empty array of numbers`;
      // 写紧一刀：数组的种类本来就保证合的，整段不查（Int32Array 对 f64 / i32、Uint8Array 对三种都合）；Float64Array 对 f64 内联查有限
      //   （x - x 只有 NaN / ±Infinity 不是 0，和 Number.isFinite 一样）。查出来不合的那一处、那句话和一个一个查的一样。
      if ((v instanceof Int32Array && of !== "u8") || v instanceof Uint8Array) return null;
      if (v instanceof Float64Array && of === "f64") {
        for (let i = 0; i < v.length; i++) { const x = v[i]; if (x - x !== 0) return `${at}[${i}] ${JSON.stringify(x)} is not ${NUMBER_SAYS[of]}`; }
        return null;
      }
      for (let i = 0; i < v.length; i++) { const x = (v as ArrayLike<unknown>)[i]; if (typeof x !== "number" || !ok(x)) return `${at}[${i}] ${JSON.stringify(x)} is not ${NUMBER_SAYS[of]}`; }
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
      return `${at} fits none of its ${s.of.length} shapes (${why.join("; ")})`;
    }
  }
}
/** 一张参数表对一个字典：多出来的键、少了必有的键、各自的样子。at = "" 时是整份参数。 */
function fieldsMismatch(fields: { readonly [key: string]: Param }, v: { readonly [k: string]: Arg }, at: string): string | null {
  const where = (k: string) => (at ? `${at}.${k}` : k);
  for (const k of Object.keys(v)) if (!has(fields, k)) return at ? `${at} has an unknown key ${JSON.stringify(k)}` : `unknown arg ${JSON.stringify(k)}`;
  for (const k of Object.keys(fields)) {
    if (!has(v, k)) { if (fields[k].optional) continue; return at ? `${at} is missing ${k}` : `missing arg ${k}`; }
    const m = mismatch(fields[k].shape, v[k], where(k));
    if (m) return m;
  }
  return null;
}

/** 命令的登记册：带着底层那张命令表（交给工件）。 */
export class CommandRegistry<W> {
  /** 底层的那张表（交给工件）。只有登记册往里登记。 */
  readonly table = new CommandTable<W>();
  readonly #infos = new Map<string, CommandInfo>();

  /** 名字不合规矩、重名、说明空、样子写错、没有 run = 抛。 */
  define(spec: CommandSpec<W>): void {
    if (!spec || typeof spec !== "object") throw new Error("define: a command is { name, doc, params, run }");
    const name = spec.name;
    if (typeof name !== "string" || !NAME_RE.test(name)) throw new Error(`define: name ${JSON.stringify(name)} is not "<group>.<action>" (two or more dot-separated parts, each starting with a letter; the group is everything before the last dot)`);
    if (this.#infos.has(name)) throw new Error(`define: ${name} is already defined`);
    if (typeof spec.doc !== "string" || !spec.doc.trim()) throw new Error(`define ${name}: doc is a non-empty sentence`);
    const tier = spec.tier;
    if (tier !== "low" && tier !== "high") throw new Error(`define ${name}: tier is "low" or "high"`);
    if (typeof spec.run !== "function") throw new Error(`define ${name}: no run`);
    const params = paramsOf(spec.params, `define ${name}: params`, true);
    const run = spec.run.bind(spec);
    this.table.define(name, {
      run(w: W, pass: WritePass, x: Arg | undefined, comment: (c: CommandComment) => void): unknown {
        // 第四十九刀（user：「检查参数应该是 comment」）：参数的样子不对 = 说一句 badArgs、不叫 run、一格不写，交回 undefined
        if (!isDictJson(x)) { comment({ code: "badArgs", why: `${name}: args is a dictionary` }); return undefined; }
        const m = fieldsMismatch(params, x, "");
        if (m) { comment({ code: "badArgs", why: `${name}: ${m}` }); return undefined; }
        const before = pass.editVersionCounter;
        try { return run(w, pass, x, comment); }
        catch (e) {
          if (e instanceof CommandCanceled && pass.editVersionCounter === before) { comment(e.comment); return undefined; }   // 一格没写：原样说它带的那一句
          throw e;   // 写过了（写了又写回去也算）= 照旧往外抛，手势那一层退回去
        }
      },
    });
    this.#infos.set(name, Object.freeze({ name, group: name.slice(0, name.lastIndexOf(".")), tier, doc: spec.doc, params }));
  }
  /** 全部命令，照名字排；冻住的。 */
  list(): readonly CommandInfo[] { return Object.freeze([...this.#infos.keys()].sort(byStr).map((n) => this.#infos.get(n)!)); }
  get(name: string): CommandInfo | undefined { return this.#infos.get(name); }
}
