// src/document-model/checkpoint/index.ts —— 检查点（checkpoint）：记下某一刻每样东西的戳，之后回答「和那一刻比，改过没有、哪些东西不一样」。
// created 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）。名字 user 11-30 定（「检查点」）；放在元婴里、紧挨着工件，也是 user 定的：
//   「改没改过 我希望是元婴啊，这个是正确性相关的东西，而且应该是元婴的很底层」。
// 做法从原来文件库的 CatsupFile（src/catsup-file/file.ts，2026-11-22 Claude Opus 5.5；11-29 Claude Fable 5.2 改过）搬来，比法没变。
// 它只认识工件：读戳、订阅变动。不认识文件、保存、网盘——谁让它记、为什么记，它不知道。只 import 工件那一层和派生数据里的那份清单。
//
// 四个口：
//   dirty —— 现在和检查点比，有没有东西不一样。只看戳：只动了「不算改过的地方」不换戳，所以不算。
//   differences() —— 哪些东西不一样（多了、改了、没了），带类型。
//   pin() —— 钉：把这一刻的戳记成「等回话的一份」，交回这一刻要带走的东西的清单。一步开着、上一份还没回话 = 抛。
//   confirm(pin) / discard(pin) —— 回话：成了 = 检查点挪到钉的那一刻；没成 = 检查点不动。钉和回话之间又改的，回话之后照旧算不一样。
// 「只动了不算改过的地方的东西」另记一笔（touched）：不算不一样、不让 dirty 变；钉的时候列在清单里，叫的人顺手带走。
//   回话成了才划掉；钉了之后又动过的留着。
// 和检查点不一样的东西的名单 = 派生数据 UnsavedAssets（src/derived-data/unsaved-assets）：两个问法由这里递，每次发布之后告诉它碰过哪几样。
import type { AssetDoc, AssetWorkpiece, Guid } from "../asset-workpiece/index.ts";
import { UnsavedAssets } from "../../derived-data/unsaved-assets/index.ts";

/** 一样和检查点不一样的东西。type：多了、改了 = 现在的类型；没了 = 检查点上的类型。 */
export interface CheckpointDifference { readonly guid: Guid; readonly how: "added" | "changed" | "removed"; readonly type: string }
/** 钉出来的一份（等回话）。冻住的。 */
export interface CheckpointPin {
  /** 和检查点不一样的东西：was = 检查点上的类型（那时没有 = null），now = 现在的类型（现在没有 = null）。照 GUID 排。 */
  readonly changed: readonly { readonly guid: Guid; readonly was: string | null; readonly now: string | null }[];
  /** 没有不一样、只动过不算改过的地方、现在还在的东西，和它的类型。照 GUID 排。 */
  readonly touched: readonly { readonly guid: Guid; readonly type: string }[];
}

interface Stamp { readonly stamp: string | null; readonly type: string }
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 钉的那一下顺带记下的（只在这个文件里）。 */
const META = new WeakMap<CheckpointPin, { readonly delta: ReadonlyMap<Guid, Stamp | null>; readonly touched: ReadonlyMap<Guid, number> }>();

export class Checkpoint {
  readonly #aw: AssetWorkpiece;
  /** 检查点：GUID → 那一刻的戳和类型。 */
  readonly #at = new Map<Guid, Stamp>();
  readonly #unsaved: UnsavedAssets;
  /** 另记的一笔：和检查点比戳没变、可是动过的（只动了不算改过的地方）。值 = 第几次动它（钉了之后回话时，那之后又动过的留着）。 */
  readonly #touched = new Map<Guid, number>();
  #tick = 0;
  #pending: CheckpointPin | null = null;

  /** 建的这一刻就是第一个检查点（工件里现在有什么，检查点上就是什么）。一份文档一个；文档的口建。 */
  constructor(aw: AssetWorkpiece) {
    this.#aw = aw;
    for (const g of aw.reader.guids()) { const d = aw.reader.find(g, []) as AssetDoc; this.#at.set(g, { stamp: d._etag, type: d._type }); }
    this.#unsaved = new UnsavedAssets(aw.derived, { same: (g) => this.#same(g), everyone: () => this.#everyone() });
    this.#unsaved.now();   // 建的时候就算好留着：从这一刻起跟
    aw.onChanges((c) => {
      this.#unsaved.touched(c.assets.keys());
      const diff = this.#unsaved.now();
      for (const g of c.assets.keys()) if (!diff.has(g) && aw.reader.has(g)) this.#touched.set(g, ++this.#tick);
    });
  }

  /** 和检查点比一样不一样（只读检查点和工件，不读名单）。 */
  #same(g: Guid): boolean {
    const s = this.#at.get(g), d = this.#aw.reader.find(g, []) as AssetDoc | undefined;
    return s === undefined ? d === undefined : d !== undefined && d._etag === s.stamp && d._type === s.type;
  }
  /** 检查点上的和现在在的每样东西（不重）。 */
  #everyone(): Set<Guid> { const out = new Set<Guid>(this.#at.keys()); for (const g of this.#aw.reader.guids()) out.add(g); return out; }

  get dirty(): boolean { return this.#unsaved.now().size > 0; }
  get pending(): CheckpointPin | null { return this.#pending; }

  differences(): readonly CheckpointDifference[] {
    const out: CheckpointDifference[] = [];
    for (const g of this.#unsaved.now()) {
      const s = this.#at.get(g), d = this.#aw.reader.find(g, []) as AssetDoc | undefined;
      if (d === undefined) out.push({ guid: g, how: "removed", type: s!.type });
      else out.push({ guid: g, how: s === undefined ? "added" : "changed", type: d._type });
    }
    return Object.freeze(out.sort((a, b) => byStr(a.guid, b.guid)).map((x) => Object.freeze(x)));
  }

  pin(): CheckpointPin {
    if (this.#aw.busy) throw new Error("checkpoint.pin: a step is open");
    if (this.#pending !== null) throw new Error("checkpoint.pin: the last pin has not been answered (confirm or discard it first)");
    const r = this.#aw.reader, diff = this.#unsaved.now();
    const changed: { guid: Guid; was: string | null; now: string | null }[] = [], delta = new Map<Guid, Stamp | null>();
    for (const g of [...diff].sort(byStr)) {
      const s = this.#at.get(g), d = r.find(g, []) as AssetDoc | undefined;
      changed.push(Object.freeze({ guid: g, was: s ? s.type : null, now: d ? d._type : null }));
      delta.set(g, d ? { stamp: d._etag, type: d._type } : null);
    }
    const touched: { guid: Guid; type: string }[] = [];
    for (const g of [...this.#touched.keys()].sort(byStr)) { const d = r.find(g, []) as AssetDoc | undefined; if (d && !diff.has(g)) touched.push(Object.freeze({ guid: g, type: d._type })); }
    const pin: CheckpointPin = Object.freeze({ changed: Object.freeze(changed), touched: Object.freeze(touched) });
    META.set(pin, { delta, touched: new Map(this.#touched) });
    this.#pending = pin;
    return pin;
  }

  confirm(pin: CheckpointPin): void {
    if (pin !== this.#pending || this.#pending === null) throw new Error("checkpoint.confirm: that is not the pending pin");
    const m = META.get(pin)!;
    for (const [g, s] of m.delta) { if (s) this.#at.set(g, s); else this.#at.delete(g); }
    this.#unsaved.touched(m.delta.keys());   // 检查点挪了：这几样重新比
    for (const [g, k] of m.touched) if (this.#touched.get(g) === k) this.#touched.delete(g);   // 钉的那一刻之后又动过的留着
    this.#pending = null;
  }

  discard(pin: CheckpointPin): void {
    if (pin !== this.#pending || this.#pending === null) throw new Error("checkpoint.discard: that is not the pending pin");
    this.#pending = null;
  }
}
