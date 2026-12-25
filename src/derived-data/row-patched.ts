// src/derived-data/row-patched.ts —— 直接听元婴存着的表、照报来的行补的派生数据，一个定义一份：点边的空间索引、面包围盒共用的那一半。
// created 2026-12-25 by Claude Code（BRep 工单第 34 刀）。原来写在 ./spatial-index/index.ts 里（第 33 刀），面包围盒要用同样的一份，提出来，行为没变。
//
// 子类说：看哪几张表的哪几列（watched），和拿到要重看的行怎么补（patchRows）。这里管：订行级的账、把几次取账攒在一起、说不出是哪几行 = 整份重建、东西不在了 = 放掉。
// 一张表报来的行 = 点名的列里写过的，加上死活可能变过的。拿到一行就照现在的表整行重看：行号可能已经不活、可能在表末尾之外，前后可以是两个元素。
// 看着的表上加删任何一列也是整份重建（元婴的账这时不给行号）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../document-model/asset-workpiece/index.ts";
import { DerivedData, type DerivedDataList } from "./base.ts";
import { unionRows } from "./touched-rows.ts";

export type RowPatchedSource = { readonly reader: AssetReader; subscribeChanges(want: { readonly tables: true; readonly rows: true }): DocumentChangeSubscription; readonly derived: DerivedDataList };
/** 每张看着的表里要重看的行：升序、不重。 */
export type RowsToRevisit<Domain extends string> = Readonly<Record<Domain, Int32Array>>;

const NO_ROWS = new Int32Array(0);

export abstract class RowPatchedDerivedData<V, Domain extends string> extends DerivedData<Guid, V> {
  protected readonly reader: AssetReader;
  readonly #watched: readonly (readonly [Domain, readonly string[]])[];
  /** 记成 patch、还没补的：要重看哪几行。取一次账到真的补之间可能又取过几次，在这里攒着；重算了没取走的留着只是多看几行。 */
  readonly #pending = new Map<Guid, RowsToRevisit<Domain>>();
  /** watched = 表名 → 列名。 */
  protected constructor(name: string, src: RowPatchedSource, watched: Readonly<Record<Domain, readonly string[]>>) {
    super(name, src.derived);
    const r = this.reader = src.reader;
    this.#watched = Object.entries(watched) as [Domain, readonly string[]][];
    this.listen({ subscribe: () => src.subscribeChanges({ tables: true, rows: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) { this.#pending.delete(g); continue; }
        if (!r.has(g)) { this.#pending.delete(g); mark(g, "gone"); continue; }
        const now = this.#rowsOf(a);
        if (!now) { this.#pending.delete(g); mark(g, "rebuild"); continue; }
        if (this.#watched.every(([d]) => !now[d].length)) continue;
        const had = this.#pending.get(g);
        this.#pending.set(g, had ? this.#each((d) => unionRows(had[d], now[d])!) : now);
        mark(g, "patch");
      }
    });
  }
  /** 照现在的表重看这些行，原地补 value。补完要和从头算的一样；抛 = 整份重建。 */
  protected abstract patchRows(value: V, rows: RowsToRevisit<Domain>): void;
  protected patch(g: Guid, value: V): boolean {
    const rows = this.#pending.get(g);
    this.#pending.delete(g);
    if (!rows) return false;
    this.patchRows(value, rows);
    return true;
  }
  #each(rows: (domain: Domain) => Int32Array): RowsToRevisit<Domain> { return Object.fromEntries(this.#watched.map(([d]) => [d, rows(d)])) as Record<Domain, Int32Array>; }
  /** 账上这样东西写过的，要重看的行；null = 说不出，整份重建。和看着的列都没关系 = 每张都空。 */
  #rowsOf(a: AssetTouched): RowsToRevisit<Domain> | null {
    let known = true;
    const rows = this.#each((domain) => {
      const t = a.tables.get(domain), columns = this.#watched.find(([d]) => d === domain)![1];
      if (!t) return NO_ROWS;
      const at = t.rowsTouched, all = at ? columns.reduce<Int32Array | null>((sum, c) => unionRows(sum, at.cells(c)), at.alive) : null;
      if (!all) known = false;
      return all ?? NO_ROWS;
    });
    return known ? rows : null;
  }
}
