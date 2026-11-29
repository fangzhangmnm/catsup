// test/derived-kit.ts —— 测试自己的派生数据：一张整份只有一份、照账补的表，继承 src/derived-data/base.ts（上岸表第 93 件：名单只收 DerivedData）。
// created 2026-11-29 by Claude Fable 5.2。替掉测试里原来用的辅助类 Derived（src/document-model/derived，退役了）。
// 表的内容住在测试自己手里（闭包）：rebuild = 从头数进去；apply = 把一笔账补进去；photo = 现在的样子；scratch = 从真相从头算一份、不动表。
// 建的时候就数好留着；拍照之前先问一次（被名单扔掉之后也照样拍得到）。
import type { Json } from "../src/document-model/undo/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataSubscription } from "../src/derived-data/base.ts";

const ALL = "all";
type Kept = "kept" | { readonly scratch: Json };
export interface TestTableSpec<A> { subscribe(): DerivedDataSubscription<A>; rebuild(): void; apply(account: A): void; photo(): Json; scratch(): Json }

export class TestTable<A> extends DerivedData<typeof ALL, Kept> {
  readonly #o: TestTableSpec<A>;
  readonly #log: A[] = [];
  constructor(name: string, list: DerivedDataList, o: TestTableSpec<A>) {
    super(name, list);
    this.#o = o;
    this.listen<A>({ subscribe: () => o.subscribe() }, (t, mark) => { if (mark.kept(ALL)) this.#log.push(t); else this.#log.length = 0; mark(ALL, "patch"); });
    this.get(ALL);
  }
  /** 先把账上的补进来。 */
  fresh(): void { this.get(ALL); }
  protected compute(): Kept { this.#log.length = 0; this.#o.rebuild(); return "kept"; }
  protected patch(): boolean { try { for (const t of this.#log) this.#o.apply(t); } finally { this.#log.length = 0; } return true; }
  protected photo(v: Kept): Json { return v === "kept" ? this.#o.photo() : v.scratch; }
  override fromScratch(): Kept { return { scratch: this.#o.scratch() }; }
  override snapshot(): Json { this.get(ALL); return super.snapshot(); }
  override scratch(): Json { this.get(ALL); return super.scratch(); }
}
/** 没有内容、只为了数「名单叫了几次 rebuild」或者在 rebuild 里抛的一行。 */
export class TestRow extends DerivedData<typeof ALL, null> {
  readonly #onRebuild: () => void;
  constructor(name: string, list: DerivedDataList, onRebuild: () => void) { super(name, list); this.#onRebuild = onRebuild; }
  protected compute(): null { return null; }
  protected photo(): Json { return null; }
  override rebuild(): void { this.#onRebuild(); super.rebuild(); }
}
