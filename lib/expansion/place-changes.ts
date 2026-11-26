// lib/expansion/place-changes.ts —— 显示那一段：每次发布之后交「摆」变了的边（大刀第二十二刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 4 段）：从部件图里搬出来，意思和原来部件图上的一模一样。
// 一张不承重的表，名单上叫 PlaceChanges。自己开一本工件的账；自己记着每个主人上一次摆着谁（每一项 → 摆着谁），清单怎么读照 place-book.ts（和部件图同一份写法、各拿各的数据）。
// 开账（小刀「脏归算出来的表」，2026-11-26 Opus；施工单 ai-docs/20261121-big-knife-workorder.md 最后两节）：不听发布、不推给谁。
//   cursor() 开一本账；take() 那一刻才补账，比出「摆」变了的边（主人、被摆的那一样；一对只出现一次；可以多报，不许漏），
//   补账时冒出来的每条边记进每一本开着的账，交这本攒下的、清掉。null = 全部重来（开账后的第一次；从头重算过）。没变 = 空的。
//   没有开着的账：补账照做（拍照要用），边不攒。
// 坏了：照 lib/derived（补账抛 = 记 fault、从头重算；重算也抛 = 拍照抛）。take() 不往外抛表的错：从头重算过、重算也坏，都交 null，错记在 fault 上。
// 代价（指导意见）：每次 take = 账上那几个主人（照 place-book.ts）+ 交出去的边数；从头重算随整份文件。和部件图各一本，记的东西多一份。
import type { AssetCursor, AssetTouched, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { Derived } from "../derived/index.ts";
import { needPartSource, type PartSource, type PlaceEdge } from "./part-graph.ts";
import { PlaceBook } from "./place-book.ts";

/** PlaceChanges 建在什么上面：部件图那几样（不听发布）。 */
export type PlaceSource = PartSource;
/** 一本摆放变动的账：take 交上一次 take 以来「摆」变了的边（null = 全部重来；没变 = 空的），交完清掉；close 之后不再记。 */
export interface PlaceCursor { take(): readonly PlaceEdge[] | null; close(): void }
interface Book { edges: Map<string, PlaceEdge>; all: boolean; open: boolean }

export class PlaceChanges {
  readonly #src: PlaceSource;
  readonly #cur: AssetCursor;
  /** 开着的账。 */
  readonly #books = new Set<Book>();
  readonly #b = new PlaceBook("PlaceChanges", (owner, asset) => {
    if (!this.#books.size) return;
    const k = `${owner}\u0001${asset}`;
    for (const b of this.#books) if (!b.edges.has(k)) b.edges.set(k, Object.freeze({ owner, asset }));
  });
  readonly #d: Derived<ReadonlyMap<Guid, AssetTouched>>;

  constructor(src: PlaceSource) {
    needPartSource(src, "PlaceChanges");
    this.#src = src;
    this.#cur = src.cursor({ json: true });
    this.#d = new Derived("PlaceChanges", () => this.#cur.take(), (t) => this.#b.apply(t, this.#src.reader),
      () => { this.#b.rebuild(this.#src.reader); this.#allAgain(); });
    this.#d.rebuild();
    src.derived.add("PlaceChanges", this);
  }

  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头来过：每本开着的账下一次 take 交 null。重数抛了 = 原样往外抛。 */
  rebuild(): void { this.#allAgain(); this.#d.rebuild(); }
  /** 不承重：规矩不问它。 */
  get loadBearing(): boolean { return false; }
  /** 拍照：先补账（冒出来的边记进开着的账，留到它们 take），交每个读得出东西的主人摆着谁、各几次。 */
  snapshot(): Json { this.#d.fresh(); return this.#b.photo(); }
  scratch(): Json { return PlaceBook.scratch(this.#src.reader, "PlaceChanges.scratch"); }

  /** 开一本账。开账后的第一次 take 交 null。 */
  cursor(): PlaceCursor {
    const b: Book = { edges: new Map(), all: true, open: true };
    this.#books.add(b);
    return {
      take: (): readonly PlaceEdge[] | null => {
        if (!b.open) throw new Error("PlaceChanges: this cursor is closed");
        try { this.#d.fresh(); } catch { b.edges.clear(); b.all = false; return null; }   // 重算也坏：交 null，错记在 fault 上，不往画的那一头抛
        if (b.all) { b.all = false; b.edges.clear(); return null; }
        const e = Object.freeze([...b.edges.values()]);
        b.edges.clear();
        return e;
      },
      close: (): void => { b.open = false; b.edges.clear(); this.#books.delete(b); },
    };
  }

  #allAgain(): void { for (const b of this.#books) { b.all = true; b.edges.clear(); } }
}
