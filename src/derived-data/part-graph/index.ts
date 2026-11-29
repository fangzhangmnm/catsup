// src/derived-data/part-graph/index.ts —— 部件图：谁的部件摆着谁、各几次（大刀第十三刀（改）第 3 节；大刀第十六刀第 5.1 节）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段）；之后的改动见 git 历史。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 93 件；user 11-29：「partgraph, dependencygraph, instancedobjects unsavedassets接DerivedData进derived data文件夹」）：
//   继承派生数据的基类（../base.ts），从 src/document-model/expansion/part-graph.ts 搬到这里。取账、记脏、补坏了从头算、登名单、两张照片归基类；
//   这里只说两件事：听文档模型的 JSON 那一栏；怎么派生（从头数一本 / 照账补）。整张图只有一份（一个固定的键）。
//   老的辅助类 Derived 不再用。建的时候不再当场数一遍：第一次问到才数。自己的 rebuild()、fault 两个口拿掉了（名单那一行上有）。
// 它认识：parts 那张对着 guid 的清单、部件的 asset、摆。不认识别的引用。「清单怎么读成每一项摆着谁」在 ./place-book.ts。
// 照账补要用账本身，基类的 patch 不递账：这里把两次补之间收到的账记着（#log），补的时候照先后补进去（每一笔都是照现在的真相重数那几处，先后、重复都不要紧）。
// 坏了：照基类（补的时候抛 = 记在名单那一行的 fault 上、从头数；从头数也抛 = 原样抛给问的人，下一次问再试）。
// 代价（指导意见）：没人问 = 不花；补一次 = 账上那几个主人（照 place-book.ts）；从头数随整份文件。
import type { AssetDoc, DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { PairCounts } from "../../document-model/derived/index.ts";
import { partsIn } from "../../document-model/expansion/parts-read.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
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
  /** 派生数据的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
  readonly derived: DerivedDataList;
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

type Account = ReadonlyMap<Guid, AssetTouched>;
/** 整张图只有一份：这一个键。 */
const ALL = "all";
/** 留着的一份：那一本，和 #log 里已经补进它的笔数。 */
interface Kept { readonly book: PlaceBook; seen: number }

/** 部件图：一样派生数据。建的时候订阅文档模型的 JSON 那一栏，问到才数、才补。 */
export class PartGraph extends DerivedData<typeof ALL, Kept> implements PartReads {
  readonly #reader: AssetReader;
  /** 上一次补之后收到的账，照先后。没留着那一份的时候不记。 */
  readonly #log: Account[] = [];

  constructor(src: PartSource) {
    needPartSource(src, "PartGraph");
    super("PartGraph", src.derived, { discard: "never" });
    this.#reader = src.reader;
    this.listen<Account>({ subscribe: () => src.subscribeChanges({ json: true }) }, (t, mark) => {
      if (mark.kept(ALL)) this.#log.push(t); else this.#log.length = 0;
      mark(ALL, "patch");
    });
  }

  protected compute(): Kept {
    const book = new PlaceBook("PartGraph");
    book.rebuild(this.#reader);
    return { book, seen: this.#log.length };   // 现在的真相里已经有账上的全部
  }
  protected patch(_key: typeof ALL, v: Kept): boolean {
    const log = this.#log;
    for (let i = v.seen; i < log.length; i++) v.book.apply(log[i], this.#reader);
    log.length = 0; v.seen = 0;
    return true;
  }
  protected photo(v: Kept): Json { return v.book.photo(); }

  places(owner: Guid): readonly Guid[] { return placesIn(this.get(ALL).book, owner); }
  placedBy(asset: Guid): readonly Guid[] {
    const b = this.get(ALL).book, m = b.to(asset);
    if (!m) return EMPTY;
    const out: Guid[] = [];
    for (const a of m.keys()) if (!b.bad(a)) out.push(a);
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  placeCount(owner: Guid, asset: Guid): number { const b = this.get(ALL).book; return b.bad(owner) ? 0 : b.from(owner)?.get(asset) ?? 0; }
  reaches(from: Guid, to: Guid): boolean { const b = this.get(ALL).book; return reachesBy((g) => placesIn(b, g), from, to); }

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
}
function placesIn(b: PlaceBook, owner: Guid): readonly Guid[] { return placesOf(b.from(owner), b.bad(owner)); }
