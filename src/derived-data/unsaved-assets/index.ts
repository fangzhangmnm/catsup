// src/derived-data/unsaved-assets/index.ts —— 和检查点不一样的东西的清单 UnsavedAssets。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 93 件；user 11-29：「partgraph, dependencygraph, instancedobjects unsavedassets接DerivedData进derived data文件夹」）。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：建它、喂它的从文件库换成元婴的检查点（src/document-model/checkpoint）；它自己没变。
// 它不认识戳、检查点：「一样不一样」「有哪些东西」两个问法由检查点递进来（same / everyone）。
// 听谁：检查点告诉它「这几样可能变了」（touched）——每次发布之后这次碰过的东西、检查点挪了的东西。
//   为什么不直接订阅文档模型的账（subscribeChanges）：戳是落定那一下才换的，而那本账不列戳的写；一步当中被问过一次之后，落定时就没有新的一笔，会停在「没改过」。
//   发布之后才记的这一笔，戳已经换好了。所以它在一步当中交的是上一次发布时的样子。
// 照账补 = 把记着的那几样重新比一遍；从头算 = 每样东西比一遍。记账的那几行在 ../unkeyed.ts（UnkeyedDerivedData）。
import type { Json } from "../../document-model/undo/index.ts";
import type { DerivedDataList } from "../base.ts";
import { UnkeyedDerivedData } from "../unkeyed.ts";

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 检查点递进来的两个问法：这样东西和检查点一样吗；检查点上的和现在在的每样东西（不重）。 */
export interface UnsavedAssetsSource { same(guid: string): boolean; everyone(): Iterable<string> }

export class UnsavedAssets extends UnkeyedDerivedData<Set<string>, ReadonlySet<string>> {
  readonly #src: UnsavedAssetsSource;
  /** 检查点说过「可能变了」、还没交出去的东西。 */
  #told = new Set<string>();

  constructor(list: DerivedDataList, src: UnsavedAssetsSource) {
    if (!src || typeof src.same !== "function" || typeof src.everyone !== "function") throw new Error("UnsavedAssets: src is { same(guid), everyone() }");
    // 输入 = 检查点说的那几样：取一次交一批、清掉
    super("UnsavedAssets", list, { subscribe: () => ({ take: () => { if (!this.#told.size) return null; const t = this.#told; this.#told = new Set(); return t; }, close: () => {} }) });
    this.#src = src;
  }

  /** 检查点叫：这几样可能和检查点不一样了 / 又一样了（发布之后、检查点挪了之后）。只记，不比。 */
  touched(guids: Iterable<string>): void { for (const g of guids) this.#told.add(g); }
  /** 现在和检查点不一样的东西（活的那一份：拿到就用，不留着）。 */
  now(): ReadonlySet<string> { return this.whole(); }

  protected build(): Set<string> {
    const out = new Set<string>();
    for (const g of this.#src.everyone()) if (!this.#src.same(g)) out.add(g);
    return out;
  }
  protected apply(v: Set<string>, guids: ReadonlySet<string>): void {
    for (const g of guids) { if (this.#src.same(g)) v.delete(g); else v.add(g); }
  }
  protected photo(v: Set<string>): Json { return [...v].sort(byStr); }
}
