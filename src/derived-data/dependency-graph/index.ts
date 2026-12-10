// src/derived-data/dependency-graph/index.ts —— 依赖图：谁直接指着谁、各几次（大刀第十三刀（改）第 2 节；第十四刀第 2.1 节；第十六刀第 4 节）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段）；之后的改动见 git 历史。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 93 件）：继承派生数据的基类（../base.ts），从 src/document-model/dependency/graph.ts 搬到这里；
//   整张图只有一份（一个固定的键）；老的辅助类 Derived 不再用；建的时候不再当场数一遍，第一次问到才数；自己的 rebuild()、fault 两个口拿掉了。
// 它认识：一样东西、指着、次数。行 = 一样东西。什么算引用只在 src/document-model/dependency/refs.ts 说。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 9 刀）：多一张表只记归属的引用（引用的两种写法都记在原来那张里，归属的另记一份），
//   多两个读法 ownedBy（谁用归属的引用指着它）、ownClosure（它沿归属的引用走到的全部）。它不知道归属的引用有什么规矩。
// 重数一行：账上有这样东西 = 减掉表里它那一行，照 eachRefIn(它现在的 JSON) 加回去；它不在了 = 只减。
// 整份只有一份、照账补：记账的那几行在 ../unkeyed.ts（UnkeyedDerivedData），这里只说怎么从头数、一笔账怎么补（每一笔都是照现在的真相重数那几行，先后、重复都不要紧）。
// 代价（指导意见）：没人问 = 不花（写的时候只记账）；问一次 = 账上每样东西的 JSON 各翻一遍；uses / usedBy 随那一行的长度（排一次序）；
//   closure 随走到的东西；从头数随整份文件。在一样很大的东西里来回写、每次都有人问 = 每次都翻它一遍（行细到清单的一项 = 记着的，不在这一刀）。
import type { AssetDoc, DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { PairCounts } from "../pair-counts.ts";
import { eachRefIn } from "../../document-model/dependency/refs.ts";
import type { DerivedDataList } from "../base.ts";
import { UnkeyedDerivedData } from "../unkeyed.ts";

export interface RefCount { readonly guid: Guid; readonly count: number }
export interface DepReads {
  /** 它直接指着谁、各几次（照 guid 排）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly RefCount[];
  /** 谁直接指着它、各几次（照 guid 排）。 */
  usedBy(guid: Guid): readonly RefCount[];
  /** 它用到的全部：一层一层走到底，不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 几样别的东西直接指着它（自己指自己不算）。 */
  userCount(guid: Guid): number;
  /** 谁用归属的引用直接指着它、各几次（照 guid 排）。 */
  ownedBy(guid: Guid): readonly RefCount[];
  /** 它沿归属的引用一层一层走到的全部：不含它自己，绕回来不死循环，只列在的（不在的到它为止、不列）。照 guid 排。 */
  ownClosure(guid: Guid): readonly Guid[];
}
/** 依赖图读的源：工件就是一个（reader + 开一本账）。 */
export interface DepSource {
  readonly reader: AssetReader;
  /** 只要 JSON 那一栏（第二十三刀第 2 节）。 */
  subscribeChanges(want: { readonly json: true }): DocumentChangeSubscription;
  /** 派生数据的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
  readonly derived: DerivedDataList;
}
export function needDepSource(src: DepSource, who: string): void {
  if (!src || typeof src !== "object" || typeof src.subscribeChanges !== "function" || !src.derived || typeof src.derived.add !== "function" || !src.reader || typeof src.reader.find !== "function" || typeof src.reader.guids !== "function") throw new Error(`${who}: give it the AssetWorkpiece (reader, cursor)`);
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
function counts(m: ReadonlyMap<Guid, number> | undefined): readonly RefCount[] {
  if (!m || !m.size) return EMPTY;
  const out: RefCount[] = [];
  for (const [guid, count] of m) out.push(Object.freeze({ guid, count }));
  return Object.freeze(out.sort((x, y) => byStr(x.guid, y.guid)));
}

/** 照片：[[谁, [[指着谁, 次数], …]], …]，两层都照字符串排好（对象的键像数字会被挪到前面，所以用成对的数组）。 */
function photoOf(t: PairCounts<Guid, Guid>): Json {
  const out: [Guid, [Guid, number][]][] = [];
  for (const [a, row] of t.rows()) out.push([a, [...row].sort((x, y) => byStr(x[0], y[0]))]);
  return out.sort((x, y) => byStr(x[0], y[0]));
}

type Account = ReadonlyMap<Guid, AssetTouched>;
/** all = 两种写法的引用都记；own = 只记归属的引用。 */
interface Table { readonly all: PairCounts<Guid, Guid>; readonly own: PairCounts<Guid, Guid> }
function drop(t: PairCounts<Guid, Guid>, g: Guid): void { const old = t.from(g); if (old) for (const [b, n] of [...old]) t.bump(g, b, -n); }
/** 依赖图：一样派生数据（整份只有一份）。建的时候订阅文档模型的 JSON 那一栏，问到才数、才补。 */
export class DependencyGraph extends UnkeyedDerivedData<Table, Account> implements DepReads {
  readonly #reader: AssetReader;

  constructor(src: DepSource) {
    needDepSource(src, "DependencyGraph");
    super("DependencyGraph", src.derived, { subscribe: () => src.subscribeChanges({ json: true }) });
    this.#reader = src.reader;
  }

  protected build(): Table {
    const t: Table = { all: new PairCounts<Guid, Guid>("DependencyGraph"), own: new PairCounts<Guid, Guid>("DependencyGraph (own)") }, r = this.#reader;
    for (const g of r.guids()) this.#count(t, g);
    return t;
  }
  protected apply(t: Table, account: Account): void {
    for (const g of account.keys()) { drop(t.all, g); drop(t.own, g); this.#count(t, g); }
  }
  #count(t: Table, g: Guid): void {
    eachRefIn((this.#reader.find(g, []) as AssetDoc | undefined), (b, owned) => { t.all.bump(g, b, 1); if (owned) t.own.bump(g, b, 1); });
  }
  protected photo(t: Table): Json { return [photoOf(t.all), photoOf(t.own)]; }

  uses(guid: Guid): readonly RefCount[] { return counts(this.whole().all.from(guid)); }
  usedBy(guid: Guid): readonly RefCount[] { return counts(this.whole().all.to(guid)); }
  ownedBy(guid: Guid): readonly RefCount[] { return counts(this.whole().own.to(guid)); }
  ownClosure(guid: Guid): readonly Guid[] {
    const t = this.whole().own, r = this.#reader;
    const seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
    while (stack.length) {
      const m = t.from(stack.pop()!);
      if (m) for (const x of m.keys()) if (!seen.has(x) && r.has(x)) { seen.add(x); out.push(x); stack.push(x); }
    }
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  closure(guid: Guid): readonly Guid[] {
    const t = this.whole().all;
    const seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
    while (stack.length) {
      const m = t.from(stack.pop()!);
      if (m) for (const x of m.keys()) if (!seen.has(x)) { seen.add(x); out.push(x); stack.push(x); }
    }
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  userCount(guid: Guid): number { const m = this.whole().all.to(guid); return m ? m.size - (m.has(guid) ? 1 : 0) : 0; }
}
