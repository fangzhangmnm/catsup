// lib/expansion/place-changes.ts —— 显示那一段：每次发布之后交「摆」变了的边（大刀第二十二刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 4 段）：从部件图里搬出来，意思和原来部件图上的一模一样。
// 一张不承重的表，名单上叫 PlaceChanges。自己开一本工件的账；自己记着每个主人上一次摆着谁（每一项 → 摆着谁），清单怎么读照 place-book.ts（和部件图同一份写法、各拿各的数据）。
// 听发布：把账上的补进来，比出「摆」变了的边（主人、被摆的那一样；一对只出现一次；可以多报，不许漏），叫 onSettled 的人 (c, edges)。
//   边在每次补账里攒（发布之间有人拍过照也不丢），发布时补完把攒下的交出去、清掉。从头重算过 = 下一次发布（或 rebuild() 当场）交两个 null。
// 坏了：照 lib/derived（补账抛 = 记 fault、从头重算；重算也抛 = 拍照抛、发布时交两个 null）。发布的口里不往外抛表的错；
//   onSettled 的听的人抛了不算它坏：别的照叫，叫完把第一个往外抛（工件照它的规矩记成听的人的错）。
// 代价（指导意见）：每次发布 = 账上那几个主人（照 place-book.ts）+ 交出去的边数；从头重算随整份文件。和部件图各一本，记的东西多一份。
import type { AssetChanges, AssetCursor, AssetTouched, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { Derived } from "../derived/index.ts";
import { needPartSource, type PartSource, type PlaceEdge } from "./part-graph.ts";
import { PlaceBook } from "./place-book.ts";

/** PlaceChanges 建在什么上面：部件图那几样 + 听发布。 */
export interface PlaceSource extends PartSource { onChanges(fn: (c: AssetChanges) => void): () => void }
export type Settled = (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void;

export class PlaceChanges {
  readonly #src: PlaceSource;
  readonly #cur: AssetCursor;
  readonly #fns: Settled[] = [];
  /** 上一次发布以来「摆」变了的边（一对只记一次）。 */
  readonly #edges = new Map<string, PlaceEdge>();
  readonly #b = new PlaceBook("PlaceChanges", (owner, asset) => {
    const k = `${owner}\u0001${asset}`;
    if (!this.#edges.has(k)) this.#edges.set(k, Object.freeze({ owner, asset }));
  });
  #rebuilt = false;
  readonly #d: Derived<ReadonlyMap<Guid, AssetTouched>>;

  constructor(src: PlaceSource) {
    needPartSource(src, "PlaceChanges");
    if (typeof src.onChanges !== "function") throw new Error("PlaceChanges: give it the AssetWorkpiece (reader, cursor, derived, onChanges)");
    this.#src = src;
    this.#cur = src.cursor({ json: true });
    this.#d = new Derived("PlaceChanges", () => this.#cur.take(), (t) => this.#b.apply(t, this.#src.reader),
      () => { this.#b.rebuild(this.#src.reader); this.#edges.clear(); this.#rebuilt = true; });
    this.#d.rebuild();
    src.derived.add("PlaceChanges", this);
    this.#rebuilt = false;
    src.onChanges((c) => this.#published(c));
  }

  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头来过，当场叫一遍听的人两个 null。重数抛了 = 原样往外抛（不叫听的人）。 */
  rebuild(): void { this.#d.rebuild(); this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); }
  /** 不承重：规矩不问它。 */
  get loadBearing(): boolean { return false; }
  /** 拍照：先补账（攒下的边留到下一次发布交），交每个读得出东西的主人摆着谁、各几次。 */
  snapshot(): Json { this.#d.fresh(); return this.#b.photo(); }
  scratch(): Json { return PlaceBook.scratch(this.#src.reader, "PlaceChanges.scratch"); }

  /** 每次发布之后叫。c = 那一次的清单；edges = 上一次发布到这一次「摆」变了的边。两个 null = 从头来过。交回退订的函数。 */
  onSettled(fn: Settled): () => void {
    if (typeof fn !== "function") throw new Error("PlaceChanges.onSettled: fn is a function");
    const box: Settled = (c, e) => fn(c, e);
    this.#fns.push(box);
    return () => { const i = this.#fns.indexOf(box); if (i >= 0) this.#fns.splice(i, 1); };
  }

  #published(c: AssetChanges): void {
    try { this.#d.fresh(); } catch { this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); return; }   // 重算也坏；发布的口里不往外抛
    if (this.#rebuilt) { this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); return; }
    const e = Object.freeze([...this.#edges.values()]);
    this.#edges.clear();
    this.#tell(c, e);
  }
  #tell(c: AssetChanges | null, e: readonly PlaceEdge[] | null): void {
    let first: { error: unknown } | null = null;
    for (const fn of [...this.#fns]) { try { fn(c, e); } catch (x) { first ??= { error: x }; } }
    if (first) throw first.error;
  }
}
