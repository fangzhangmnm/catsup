// src/document-model/expansion/part-graph.ts —— 部件图：谁的部件摆着谁、各几次（大刀第十三刀（改）第 3 节；大刀第十六刀第 5.1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段）；第十六刀改成一本账、问到才补（src/document-model/derived）；第十七刀建的时候登记进工件的名单（edited 2026-11-24）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 1 段）：上名单的五样——承重；拍照 = 每个读得出东西的主人摆着谁、各几次（成对的数组、照字符串排好）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 4 段）：变回纯的——只在被问到时补账，不听发布、不攒边、不叫人；
//   「清单怎么读成每一项摆着谁」在 place-book.ts，这里拿自己的一本。（显示要的「摆变了的边」那一段 PlaceChanges 第五十四刀删了。）
// 它认识：parts 那张对着 guid 的清单、部件的 asset、摆。不认识别的引用。读法直接在图上，每个读先 fresh()。
// 坏了：照 src/document-model/derived（补账抛 = 记 fault、从头重算；重算也抛 = 读就抛）。
// 代价（指导意见）：没人问 = 不花；补一次 = 账上那几个主人（照 place-book.ts）；从头重算随整份文件。
import type { AssetDoc, DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { Derived, PairCounts, type DerivedList } from "../derived/index.ts";
import { partsIn } from "./parts-read.ts";
import { byStr, EMPTY, PlaceBook } from "./place-book.ts";

export interface PartReads {
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 父亲：直接摆着 asset 的那些东西（去过重，照 guid 排）。 */
  placedBy(asset: Guid): readonly Guid[];
  /** owner 的部件摆 asset 几次。 */
  placeCount(owner: Guid, asset: Guid): number;
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
}
/** 部件图建在什么上面：读的面、开账、名单。工件就是一个。 */
export interface PartSource {
  readonly reader: AssetReader;
  /** 只要 JSON 那一栏（第二十三刀第 2 节）。 */
  subscribeChanges(want: { readonly json: true }): DocumentChangeSubscription;
  /** 算出来的表的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
  readonly derived: DerivedList;
}
type Row = ReadonlyMap<Guid, number> | undefined;

export function needPartSource(src: PartSource, who: string): void {
  if (!src || typeof src !== "object" || typeof src.subscribeChanges !== "function" || !src.derived || typeof src.derived.add !== "function" || !src.reader || typeof src.reader.find !== "function") throw new Error(`${who}: give it the AssetWorkpiece (reader, cursor, derived)`);
}

function placesOf(row: Row, bad: boolean): readonly Guid[] { return !row || !row.size || bad ? EMPTY : Object.freeze([...row.keys()].sort(byStr)); }
function reachesBy(places: (g: Guid) => readonly Guid[], from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), stack: Guid[] = [...places(from)];
  while (stack.length) {
    const g = stack.pop()!;
    if (g === to) return true;
    if (seen.has(g)) continue;
    seen.add(g);
    for (const x of places(g)) stack.push(x);
  }
  return false;
}

/** 部件图。只在一处被喂：建的时候自己开一本工件的账，问到才补。 */
export class PartGraph implements PartReads {
  readonly #src: PartSource;
  readonly #cur: DocumentChangeSubscription;
  readonly #b = new PlaceBook("PartGraph");
  readonly #d: Derived<ReadonlyMap<Guid, AssetTouched>>;

  /** 建的时候照现在的样子从头数一遍，之后问到才把账上的补进来。 */
  constructor(src: PartSource) {
    needPartSource(src, "PartGraph");
    this.#src = src;
    this.#cur = src.subscribeChanges({ json: true });
    this.#d = new Derived("PartGraph", () => this.#cur.take(), (t) => this.#b.apply(t, this.#src.reader), () => this.#b.rebuild(this.#src.reader));
    this.#d.rebuild();
    src.derived.add("PartGraph", this);
  }

  /** 补账出过的第一个错（null = 没出过）。 */
  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头来过。重数抛了 = 读就抛，原样往外抛。 */
  rebuild(): void { this.#d.rebuild(); }

  /** 承重：摆不出圈那条规矩要问它（第二十二刀第 1 节）。 */
  get loadBearing(): boolean { return true; }
  get discard(): "never" { return "never"; }
  /** 拍照：先补账，交这张表现在的样子。 */
  snapshot(): Json { this.#d.fresh(); return this.#b.photo(); }
  /** 照工件现在的样子从头数一份（不动这张表；认不出的主人整张不算，和读法一样）。 */
  scratch(): Json { return PlaceBook.scratch(this.#src.reader, "PartGraph.scratch"); }

  places(owner: Guid): readonly Guid[] { this.#d.fresh(); return this.#places(owner); }
  placedBy(asset: Guid): readonly Guid[] {
    this.#d.fresh();
    const m = this.#b.to(asset);
    if (!m) return EMPTY;
    const out: Guid[] = [];
    for (const a of m.keys()) if (!this.#b.bad(a)) out.push(a);
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  placeCount(owner: Guid, asset: Guid): number { this.#d.fresh(); return this.#b.bad(owner) ? 0 : this.#b.from(owner)?.get(asset) ?? 0; }
  reaches(from: Guid, to: Guid): boolean { this.#d.fresh(); return reachesBy((g) => this.#places(g), from, to); }

  /** 不接工件，照现在的样子算一份（对拍和规矩的「从头查」用）。 */
  static scan(reader: AssetReader): PartReads {
    const t = new PairCounts<Guid, Guid>("PartGraph.scan");
    for (const g of reader.guids()) {
      const ps = partsIn((reader.find(g, []) as AssetDoc | undefined));
      if (ps === "unreadable") continue;
      for (const it of ps) t.bump(g, it.asset.ref, 1);
    }
    const places = (g: Guid) => placesOf(t.from(g), false);
    return Object.freeze({
      places,
      placedBy: (asset: Guid) => { const m = t.to(asset); return m ? Object.freeze([...m.keys()].sort(byStr)) : EMPTY; },
      placeCount: (owner: Guid, asset: Guid) => t.from(owner)?.get(asset) ?? 0,
      reaches: (from: Guid, to: Guid) => reachesBy(places, from, to),
    });
  }

  #places(owner: Guid): readonly Guid[] { return placesOf(this.#b.from(owner), this.#b.bad(owner)); }
}
