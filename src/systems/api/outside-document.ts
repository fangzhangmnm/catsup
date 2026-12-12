// src/systems/api/outside-document.ts —— API 里在文档外面的那一类条目，和它们的登记处。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 168 件；提案 ai-docs/20261209-document-lifecycle-system-proposal.md）。
// user 2026-12-04：文档的生命周期立成系统层的一家、doc.* 进 API（「同意」）；2026-12-09：API 登记册加这一类条目（「可以」）。
//
// 和 APIRegistry（./registry.ts）里的命令不是一种：
//   · 命令在一份文档里面：一份文档一个 APIRegistry，命令在一步里跑、进撤销。
//   · 这一类在文档外面：管的是文档本身的生死（新建、打开、保存……）。要等（交回 Promise）；不在一步里跑、不进撤销；一份文档的 APIRegistry 里叫不到。
// 整页（或者一个不开浏览器的进程）一个登记处。它只知道名字的规矩、参数的 schema怎么查、照名字叫；不知道哪一家登记了什么。
// 「同一时间只做一件」、要不要人点头，归登记的那一家自己管。
// 文件名、类型名是工作叫法（user 没定名）。
import type { Version } from "../../backward-compatibility/index.ts";
import { compileParams, type Args, type Param } from "./parameter-schema.ts";

/** 一条的对外的样子（命令清单、升号时的对照读这一半）。N = 名字的字面量类型（总接线的静态检查用，见 OutsideModulesMatchCommandMap）；不写 = 只知道是字符串。 */
export interface ApiOutsideInfo<N extends string = string> {
  readonly name: N;
  /** 一句说明，英文，给开发的人和脚本看。交回什么写在这里。 */
  readonly doc: string;
  readonly params: { readonly [key: string]: Param };
}
/** 一条的登记：对外的样子 + 做法。交回的是普通数据。 */
export interface ApiOutsideSpec<N extends string = string> extends ApiOutsideInfo<N> { run(args: Args): Promise<unknown> }
/** 一个模块对外的样子（一个前缀一个）：号是它自己的三个数，意思同 ApiModule.version。N 同 ApiOutsideInfo。 */
export interface ApiOutsideSurface<N extends string = string> { readonly prefix: string; readonly version: Version; readonly entries: readonly ApiOutsideInfo<N>[] }
export interface ApiOutsideModule<N extends string = string> extends ApiOutsideSurface<N> { readonly entries: readonly ApiOutsideSpec<N>[] }
/** 名字 → 参数类型（这一类的；给 API 加类型的工单第 3 刀，2026-12-12 Claude Opus 5.5）。这里是空的：每个模块在自己的文件里用 declaration merging 往里登记
 *  （`declare module "../api/outside-document.ts" { interface ApiOutsideCommandMap extends CommandMapOf<typeof 自己的声明> {} }`）。
 *  和 APIRegistry 的 ApiCommandMap 分开两张：叫的门不一样（这里的 call 要等、不在一步里、不进撤销，一份文档的 APIRegistry 里叫不到）；
 *  并成一张，appendCommand("doc.save") 就编译得过、到运行时才抛「没有这条命令」。 */
export interface ApiOutsideCommandMap {}
type OutsideNames<M> = M extends ApiOutsideSurface<infer N> ? N : never;
/** 总接线的静态检查（同 ./registry.ts 的 ModulesMatchCommandMap；给 API 加类型的工单第 6 刀，2026-12-12 Claude Opus 5.5）：
 *  名单里各模块的条目名并起来 = keyof ApiOutsideCommandMap，一字不差 = true；差了 = 一个写着差在哪的类型（true 赋不进去，编译不过）。
 *  用法：`const X: OutsideModulesMatchCommandMap<typeof 名单> = true;`。名单里有一个模块没带着名字的字面量类型（标成了光的 ApiOutsideSurface）= 也不过。 */
export type OutsideModulesMatchCommandMap<L extends readonly ApiOutsideSurface[]> =
  [keyof ApiOutsideCommandMap] extends [OutsideNames<L[number]>] ? [OutsideNames<L[number]>] extends [keyof ApiOutsideCommandMap] ? true
    : { readonly registeredButNotInApiOutsideCommandMap: Exclude<OutsideNames<L[number]>, keyof ApiOutsideCommandMap> }
    : { readonly inApiOutsideCommandMapButNotRegistered: Exclude<keyof ApiOutsideCommandMap, OutsideNames<L[number]>> };

const NAME_RE = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;   // 2026-12-11 改名施工：命令名一律 snake_case（用语规范 E38）
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Entry { readonly info: ApiOutsideInfo & { readonly module: string }; mismatch(args: unknown): string | null; run(args: Args): Promise<unknown> }

export class OutsideDocumentRegistry {
  readonly #entries = new Map<string, Entry>();
  readonly #modules: { readonly prefix: string; readonly version: Version }[] = [];

  /** 名字不合规矩、不在自己的前缀下面、重了，参数的 schema写错 = 当场抛。 */
  constructor(modules: readonly ApiOutsideModule[]) {
    for (const m of modules) {
      if (this.#modules.some((x) => x.prefix === m.prefix)) throw new Error(`outside-document: module "${m.prefix}" is registered twice`);
      this.#modules.push(Object.freeze({ prefix: m.prefix, version: m.version }));
      for (const e of m.entries) {
        if (!NAME_RE.test(e.name) || e.name.slice(0, e.name.lastIndexOf(".")) !== m.prefix) throw new Error(`outside-document: "${e.name}" is not "<${m.prefix}>.<action>"`);
        if (this.#entries.has(e.name)) throw new Error(`outside-document: "${e.name}" is registered twice`);
        if (typeof e.doc !== "string" || e.doc === "") throw new Error(`outside-document: "${e.name}" has no doc`);
        const { params, mismatch } = compileParams(e.params, e.name);
        this.#entries.set(e.name, { info: Object.freeze({ name: e.name, module: m.prefix, doc: e.doc, params }), mismatch, run: (args) => e.run(args) });
      }
    }
  }
  /** 有没有这一条。有 = 这个名字可以拿去 call（登记的条目和 ApiOutsideCommandMap 是同一批声明）。 */
  has(name: string): name is keyof ApiOutsideCommandMap { return this.#entries.has(name); }
  /** 照名字叫一条。没有这一条、参数对不上 = 抛，什么都没做。
   *  名字只收表里的（ApiOutsideCommandMap），参数照名字取类型，参数全都可以省的那几条才可以不写（给 API 加类型的工单第 4 刀，2026-12-12）；
   *  运行时照旧：不给参数 = 空的一份，照参数表查。 */
  async call<N extends keyof ApiOutsideCommandMap>(name: N, ...rest: {} extends ApiOutsideCommandMap[N] ? [args?: ApiOutsideCommandMap[N]] : [args: ApiOutsideCommandMap[N]]): Promise<unknown> {
    const args: unknown = rest[0] ?? {};
    const e = this.#entries.get(name);
    if (!e) throw new Error(`outside-document: no entry "${name}"`);
    const bad = e.mismatch(args);
    if (bad !== null) throw new Error(`outside-document: ${name}: ${bad}`);
    return e.run(args as Args);
  }
  entries(): readonly (ApiOutsideInfo & { readonly module: string })[] { return Object.freeze([...this.#entries.keys()].sort(byStr).map((n) => this.#entries.get(n)!.info)); }
  modules(): readonly { readonly prefix: string; readonly version: Version }[] { return Object.freeze([...this.#modules].sort((a, b) => byStr(a.prefix, b.prefix))); }
}
