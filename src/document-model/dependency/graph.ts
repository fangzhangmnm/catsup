// src/document-model/dependency/graph.ts —— 依赖图：谁直接指着谁、各几次（大刀第十三刀（改）第 2 节；第十四刀第 2.1 节；第十六刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段）；第十六刀改成一本账、问到才补；第十七刀不再分「可能改了引用」、建的时候登记进工件的名单（edited 2026-11-24）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 1 段）：上名单的五样——不承重；拍照 = 每样指着别人的东西指着谁、各几次（成对的数组、照字符串排好）。
// 只有这一刻：工件上开一本账（subscribeChanges()），写的时候账上记一笔「写过哪里」；有人问的时候（每个读先 fresh()）才把账上的东西一行一行重数。
// 它认识：一样东西、指着、次数。行 = 一样东西。
// 重数一行：账上有这样东西 = 减掉表里它那一行，照 eachRefIn(它现在的 JSON) 加回去；它不在了 = 只减。
// 存：src/document-model/derived 的 PairCounts（正着反着两张按次数的表）。坏了：src/document-model/derived 的 Derived（记 fault、从头重算、重算也坏 = 读就抛）。
// 代价（指导意见）：没人问 = 不花（写的时候只记账）；问一次 = 账上每样东西的 JSON 各翻一遍；uses / usedBy 随那一行的长度（排一次序）；
//   closure 随走到的东西；rebuild 随整份文件。在一样很大的东西里来回写、每次都有人问 = 每次都翻它一遍（行细到清单的一项 = 记着的，不在这一刀）。
import type { AssetDoc, DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { Derived, PairCounts, type DerivedList } from "../derived/index.ts";
import { eachRefIn } from "./refs.ts";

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
}
/** 依赖图读的源：工件就是一个（reader + 开一本账）。 */
export interface DepSource {
  readonly reader: AssetReader;
  /** 只要 JSON 那一栏（第二十三刀第 2 节）。 */
  subscribeChanges(want: { readonly json: true }): DocumentChangeSubscription;
  /** 算出来的表的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
  readonly derived: DerivedList;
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

/** 依赖图。建的时候在工件上开一本账、从头数一遍；之后每个读先把账上的补进来。 */
export class DependencyGraph implements DepReads {
  readonly #src: DepSource;
  readonly #cur: DocumentChangeSubscription;
  readonly #t = new PairCounts<Guid, Guid>("DependencyGraph");
  readonly #d: Derived<ReadonlyMap<Guid, AssetTouched>>;

  constructor(src: DepSource) {
    needDepSource(src, "DependencyGraph");
    this.#src = src;
    this.#cur = src.subscribeChanges({ json: true });
    this.#d = new Derived("DependencyGraph", () => this.#cur.take(), (t) => this.#apply(t), () => this.#rebuild());
    this.#d.rebuild();
    src.derived.add("DependencyGraph", this);
  }

  /** 补账时出过的第一个错（null = 没出过）。出错之后这张表已经从头重算过。 */
  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头数（load 进来东西之后叫；load 不记账）。抛了 = 读就抛，直到下一次数成。 */
  rebuild(): void { this.#d.rebuild(); }
  /** 不承重：规矩和写之前都不问它（第二十二刀第 1 节）。 */
  get loadBearing(): boolean { return false; }
  get discard(): "never" { return "never"; }
  /** 拍照：先补账，交这张表现在的样子。 */
  snapshot(): Json { this.#d.fresh(); return photoOf(this.#t); }
  /** 照工件现在的样子从头数一份（不动这张表）。 */
  scratch(): Json {
    const t = new PairCounts<Guid, Guid>("DependencyGraph.scratch"), r = this.#src.reader;
    for (const g of r.guids()) eachRefIn((r.find(g, []) as AssetDoc | undefined), (b) => t.bump(g, b, 1));
    return photoOf(t);
  }

  uses(guid: Guid): readonly RefCount[] { this.#d.fresh(); return counts(this.#t.from(guid)); }
  usedBy(guid: Guid): readonly RefCount[] { this.#d.fresh(); return counts(this.#t.to(guid)); }
  closure(guid: Guid): readonly Guid[] {
    this.#d.fresh();
    const seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
    while (stack.length) {
      const m = this.#t.from(stack.pop()!);
      if (m) for (const x of m.keys()) if (!seen.has(x)) { seen.add(x); out.push(x); stack.push(x); }
    }
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  userCount(guid: Guid): number { this.#d.fresh(); const m = this.#t.to(guid); return m ? m.size - (m.has(guid) ? 1 : 0) : 0; }

  // ---- 里面 ----
  #rebuild(): void {
    this.#t.clear();
    const r = this.#src.reader;
    for (const g of r.guids()) eachRefIn((r.find(g, []) as AssetDoc | undefined), (b) => this.#t.bump(g, b, 1));
  }
  #apply(t: ReadonlyMap<Guid, AssetTouched>): void {
    const r = this.#src.reader;
    for (const g of t.keys()) {
      const old = this.#t.from(g);
      if (old) for (const [b, n] of [...old]) this.#t.bump(g, b, -n);
      eachRefIn((r.find(g, []) as AssetDoc | undefined), (b) => this.#t.bump(g, b, 1));
    }
  }
}
