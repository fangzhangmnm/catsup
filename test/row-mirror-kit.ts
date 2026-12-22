// test/row-mirror-kit.ts —— 只凭账上报来的行号维护的一份抄本：每张表每一行活不活、每一格是什么（BRep 工单第 23 刀的对拍用）。
// created 2026-12-22 by Claude Code。设计 = ai-docs/20261221-yuanying-row-level-subscription-design.md 第七节第 5 条 (a)。
// 抄本自己从不整张去看有没有变：报到整张 / 列加删 = 整张重抄；报到 null = 那一列（死活）整个重抄；报到行号 = 只重抄那几行。漏报一行就和表对不上。
import { TestTable } from "./derived-kit.ts";
import type { ArrayTable, Json, TableTouched } from "../src/document-model/undo/index.ts";
import type { AssetTouched } from "../src/document-model/asset-workpiece/index.ts";
import type { DerivedSource, Registration } from "../src/document-model/document/index.ts";

type Row = readonly string[];
interface Tab { alive: Set<number>; cols: Map<string, { readonly width: number; cells: Map<number, Row> }> }
/** 抄本自己写错的样子（对照用）：cells = 报来的格子漏看最后一行；alive = 报来的死活不看。 */
export type RowMirrorBug = "cells" | "alive";
/** 走到过几次（对拍不许是空的：真的只抄过几行，也真的退成过 null）。 */
export interface RowMirrorSeen { rows: number; aliveRows: number; nullCells: number; nullAlive: number; whole: number }
export const newSeen = (): RowMirrorSeen => ({ rows: 0, aliveRows: 0, nullCells: 0, nullAlive: 0, whole: 0 });

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const cell = (d: ArrayLike<number>, w: number, r: number): Row => Array.from({ length: w }, (_, j) => (Object.is(d[r * w + j], -0) ? "-0" : String(d[r * w + j])));
const ascending = (xs: Int32Array): boolean => xs.every((x, i) => x >= 0 && (i === 0 || xs[i - 1] < x));

export class RowMirror {
  readonly #tabs = new Map<string, Tab>();
  readonly #bug: RowMirrorBug | undefined;
  readonly seen: RowMirrorSeen;
  constructor(seen: RowMirrorSeen = newSeen(), bug?: RowMirrorBug) { this.seen = seen; this.#bug = bug; }

  clear(): void { this.#tabs.clear(); }
  copy(key: string, t: ArrayTable): void {
    const alive = new Set<number>(), cols: Tab["cols"] = new Map();
    for (let r = 0; r < t.end; r++) if (t.alive(r)) alive.add(r);
    for (const c of t.columns()) {
      const width = c.tuple_size ?? 1, data = t.column(c.name), cells = new Map<number, Row>();
      for (const r of alive) cells.set(r, cell(data, width, r));
      cols.set(c.name, { width, cells });
    }
    this.#tabs.set(key, { alive, cols });
  }
  /** 照一张表的账补。 */
  apply(key: string, t: ArrayTable | undefined, a: TableTouched): void {
    if (!t) { this.#tabs.delete(key); return; }
    const m = this.#tabs.get(key);
    if (a.whole || a.columnsChanged) {
      if (a.rowsTouched !== undefined) throw new Error(`${key}: the whole table changed, there should be no row numbers`);
      this.seen.whole++; this.copy(key, t); return;
    }
    if (!a.rowsTouched) throw new Error(`${key}: a row-level account must say which rows`);
    if (!m) throw new Error(`${key}: the account never said this table is new`);
    const alive = a.rowsTouched.alive;
    if (!a.rows && alive?.length !== 0) throw new Error(`${key}: no row came or went, but alive is not empty`);
    if (alive === null) { this.seen.nullAlive++; this.copy(key, t); return; }
    if (!ascending(alive)) throw new Error(`${key}: alive is not ascending`);
    for (const [name, c] of m.cols) {
      const rows = a.rowsTouched.cells(name), data = t.column(name);
      if (!a.columns.includes(name) && rows?.length !== 0) throw new Error(`${key}.${name}: not written, but its rows are not empty`);
      if (rows === null) { this.seen.nullCells++; c.cells.clear(); for (const r of m.alive) c.cells.set(r, cell(data, c.width, r)); continue; }
      if (!ascending(rows)) throw new Error(`${key}.${name}: rows are not ascending`);
      this.seen.rows += rows.length;
      for (const r of this.#bug === "cells" ? rows.subarray(0, -1) : rows) if (m.alive.has(r)) c.cells.set(r, cell(data, c.width, r));
    }
    if (this.#bug === "alive") return;
    this.seen.aliveRows += alive.length;
    for (const r of alive) {
      const now = r < t.end && t.alive(r);
      if (now) m.alive.add(r); else m.alive.delete(r);
      for (const [name, c] of m.cols) if (now) c.cells.set(r, cell(t.column(name), c.width, r)); else c.cells.delete(r);
    }
  }
  look(): Json {
    return [...this.#tabs].sort((a, b) => byStr(a[0], b[0])).map(([k, m]) => {
      const rows = [...m.alive].sort((a, b) => a - b);
      return [k, rows, [...m.cols].sort((a, b) => byStr(a[0], b[0])).map(([n, c]) => [n, rows.map((r) => [...(c.cells.get(r) ?? ["missing"])])])];
    }) as Json;
  }
}

/** 挂进文档的登记单：一张名单上的表，照行级的账补，名单两张照片对账。freshNow = 现在就取一次账。 */
export function rowMirrorRegistration(seen: RowMirrorSeen, bug?: RowMirrorBug): { readonly registration: Registration; freshNow(): void } {
  let fresh: () => void = () => {};
  const registration: Registration = {
    name: "test-TestRowMirror",
    derived: (src: DerivedSource) => {
      const mirror = new RowMirror(seen, bug), r = src.reader, keyOf = (g: string, k: string) => `${g}/${k}`;
      const all = (m: RowMirror) => { m.clear(); for (const g of r.guids()) for (const k of r.domains(g)) m.copy(keyOf(g, k), r.table(g, k)!); };
      const sub = src.subscribeChanges({ tables: true, rows: true });
      const d = new TestTable<ReadonlyMap<string, AssetTouched>>("TestRowMirror", src.derived, {
        subscribe: () => sub,
        apply: (m) => { for (const [g, x] of m) for (const [k, t] of x.tables) mirror.apply(keyOf(g, k), r.has(g) ? r.table(g, k) : undefined, t); },
        rebuild: () => all(mirror),
        photo: () => mirror.look(),
        scratch: () => { const m = new RowMirror(); all(m); return m.look(); },
      });
      fresh = () => d.fresh();
      return {};
    },
  };
  return { registration, freshNow: () => fresh() };
}
