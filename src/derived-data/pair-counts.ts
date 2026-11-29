// src/derived-data/pair-counts.ts —— 两头都能查的次数表：a → { b: 次数 }，b → { a: 次数 }。只记，不知道意思。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀；原来在 src/document-model/derived/index.ts）。
// moved 2026-11-29 by Claude Fable 5.2（上岸表第 93 件）：用它的只有部件图、依赖图，跟着它们搬进派生数据；内容没动。不 import 任何东西。

/** 两头都能查的次数表：a → { b: 次数 }，b → { a: 次数 }。只记，不知道意思。 */
export class PairCounts<A, B> {
  readonly #who: string;
  readonly #fwd = new Map<A, Map<B, number>>();
  readonly #rev = new Map<B, Map<A, number>>();
  constructor(who: string) { this.#who = who; }
  /** a → b 的次数加 d。掉到零以下 = 抛（表的毛病）；到零 = 那一对拿掉。 */
  bump(a: A, b: B, d: number): void {
    if (!d) return;
    const n = (this.#fwd.get(a)?.get(b) ?? 0) + d;
    if (n < 0) throw new Error(`${this.#who}: ${String(a)} → ${String(b)} would go below zero (a bug in the table)`);
    put(this.#fwd, a, b, n); put(this.#rev, b, a, n);
  }
  /** a 那一行（没有 = undefined）。交的是表里那一份：只读，下一次改表之后跟着变。 */
  from(a: A): ReadonlyMap<B, number> | undefined { return this.#fwd.get(a); }
  /** 反着：谁 → b。 */
  to(b: B): ReadonlyMap<A, number> | undefined { return this.#rev.get(b); }
  /** 照 a 交出每一行 [a, 那一行]（拍照用；第二十二刀补第 1 件）。只读、不排序。空的行、次数是零的格不交——到零就拿掉了，「减到零了」和「从来没有过」一样。 */
  *rows(): IterableIterator<readonly [A, ReadonlyMap<B, number>]> { for (const [a, row] of this.#fwd) yield [a, row]; }
  clear(): void { this.#fwd.clear(); this.#rev.clear(); }
}
function put<X, Y>(m: Map<X, Map<Y, number>>, x: X, y: Y, n: number): void {
  let row = m.get(x);
  if (n) { if (!row) m.set(x, (row = new Map())); row.set(y, n); }
  else if (row) { row.delete(y); if (!row.size) m.delete(x); }
}
