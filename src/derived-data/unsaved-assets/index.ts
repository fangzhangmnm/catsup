// src/derived-data/unsaved-assets/index.ts —— 没存的 asset 的清单 UnsavedAssets：现在和存档点不一样的那些东西。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 93 件；user 11-29：「partgraph, dependencygraph, instancedobjects unsavedassets接DerivedData进derived data文件夹」）。
// 原来是文件库（src/document-model/catsup-file/file.ts，2026-11-22 Claude Opus 5.5）里手写的一份名单加名单上手拼的一行；现在继承派生数据的基类，整份只有一份。
// 它不认识文件、戳、存档点：「一样不一样」「有哪些东西」两个问法由文件库递进来（same / everyone）。
// 听谁：文件库告诉它「这几样可能变了」（touched）——每次发布之后这次碰过的东西、存档点挪了的东西。
//   为什么不直接订阅文档模型的账（subscribeChanges）：戳是落定那一下才换的，而那本账不列戳的写；一步当中被问过一次之后，落定时就没有新的一笔，会停在「没改过」。
//   发布之后才记的这一笔，戳已经换好了。所以它在一步当中交的是上一次发布时的样子——和原来一样。
// 照账补 = 把记着的那几样重新比一遍；从头算 = 每样东西比一遍。
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataInput, type DerivedDataList, type DerivedDataSubscription } from "../base.ts";

const ALL = "all";
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 文件库递进来的两个问法：这样东西和存档点一样吗；存档点上的和现在在的每样东西（不重）。 */
export interface UnsavedAssetsSource { same(guid: string): boolean; everyone(): Iterable<string> }

export class UnsavedAssets extends DerivedData<typeof ALL, Set<string>> {
  readonly #src: UnsavedAssetsSource;
  /** 上一次补之后被说「可能变了」的东西。 */
  readonly #pending = new Set<string>();
  #told = false;

  constructor(list: DerivedDataList, src: UnsavedAssetsSource) {
    if (!src || typeof src.same !== "function" || typeof src.everyone !== "function") throw new Error("UnsavedAssets: src is { same(guid), everyone() }");
    super("UnsavedAssets", list);
    this.#src = src;
    const input: DerivedDataInput<true> = { subscribe: (): DerivedDataSubscription<true> => ({ take: () => { if (!this.#told) return null; this.#told = false; return true; }, close: () => {} }) };
    this.listen(input, (_c, mark) => { if (!mark.kept(ALL)) this.#pending.clear(); mark(ALL, "patch"); });
  }

  /** 文件库叫：这几样可能和存档点不一样了 / 又一样了（发布之后、存档点挪了之后）。只记，不比。 */
  touched(guids: Iterable<string>): void { for (const g of guids) this.#pending.add(g); this.#told = true; }
  /** 现在和存档点不一样的东西（活的那一份：拿到就用，不留着）。 */
  now(): ReadonlySet<string> { return this.get(ALL); }

  protected compute(): Set<string> {
    const out = new Set<string>();
    for (const g of this.#src.everyone()) if (!this.#src.same(g)) out.add(g);
    return out;
  }
  protected patch(_key: typeof ALL, v: Set<string>): boolean {
    for (const g of this.#pending) { if (this.#src.same(g)) v.delete(g); else v.add(g); }
    this.#pending.clear();
    return true;
  }
  protected photo(v: Set<string>): Json { return [...v].sort(byStr); }
}
