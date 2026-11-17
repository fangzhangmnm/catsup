// lib/tables/changes.ts —— 每一次发布的变动清单（底座，第 2 集刀 2）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单第六节：每一步结束时给出一份「这一步在哪张表动了哪些行、哪些列」，给一点点跟着维护的索引用；第 23 条拿它和逐格比的对。
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.4 / 第七节。
//
// 清单说的是「这一下发布前后的样子差在哪」，只看有意义的格（死掉的行里的值没有意义）：
//   · rows    = 前后都活着、而且有一格变了的行（升序）；columns = 有这种格的列（前后都在的列，按名字）。
//     一格前后都是「没有」= 没变（不看数组里是什么）。
//   · added   = 这一下之后活了的行；removed = 这一下之后死了的行（它们的格不进 rows / columns）。
//   · columnsAdded / columnsRemoved = 列表换了的（按列本身认：删了又加回一个同名的新列 = 两边都有这个名字）。
//   · 加工件整个进来 / 出去的，它的表不进 tables，只在 piecesAdded / piecesRemoved。
// 「前」和「后」：落定 = 这一段开始时（开一步，或者上一次退回之后）对落定时；退回、取消 = 退回前对退回后；撤销、重做 = 翻之前对翻之后。
// 一段里写过又写回原值的格不算变了。代价只随这一段碰过的格涨。
// 本文件只 import table.ts 的类型。

import type { Column, Piece, Table } from "./table.ts";

type Store = Float64Array | Int32Array | Uint8Array;

export interface TableChanges {
  readonly rows: Int32Array;
  readonly added: Int32Array;
  readonly removed: Int32Array;
  readonly columns: readonly string[];
  readonly columnsAdded: readonly string[];
  readonly columnsRemoved: readonly string[];
}

/** 一次发布（落定 / 取消 / 退回 / 撤销 / 重做）动了什么。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly piecesAdded: readonly Piece[];
  readonly piecesRemoved: readonly Piece[];
}

/** @internal 一串旧值：一列这一代的日志，或者对调过之后的记录（同形）。 */
export interface OldCells { readonly col: Column; readonly n: number; readonly rows: Int32Array; readonly num: Store | null; readonly vals: unknown[] | null; readonly has: Uint8Array | null }

/** @internal 旧值第 i 条和这一格现在的值一样不一样（数按位比：−0 ≠ 0）。 */
export function sameOld(c: Column, o: OldCells, i: number, r: number): boolean {
  if (c.has && o.has![i] !== c.has[r]) return false;
  if (c.numeric) {
    const w = c.width, d = c.data!, l = o.num!;
    for (let k = 0; k < w; k++) if (!Object.is(l[i * w + k], d[r * w + k])) return false;
    return true;
  }
  const a = o.vals![i], b = c.vals![r];
  if (a === b) return true;
  if (c.type === "ints") {
    const x = a as readonly number[], y = b as readonly number[];
    if (x.length !== y.length) return false;
    for (let k = 0; k < x.length; k++) if (!Object.is(x[k], y[k])) return false;
    return true;
  }
  return false;
}

let stampSeq = 0;

/**
 * @internal 一张表：旧值（olds，含「活着」那一列的）对现在。colsBefore = 旧的列表（没换过 = null）。
 * reverse = 这一下是从「现在」走回「旧值」（退回、取消：先算再对调）。什么都没变 = null。
 */
export function tableChanges(t: Table, olds: readonly OldCells[], colsBefore: readonly Column[] | null, reverse: boolean): TableChanges | null {
  const ac = t._aliveCol, aliveNow = ac.data!;
  const aliveOld = new Map<number, number>();
  for (const o of olds) if (o.col === ac) for (let i = 0; i < o.n; i++) aliveOld.set(o.rows[i], o.num![i]);
  const added: number[] = [], removed: number[] = [];
  for (const [r, old] of aliveOld) {
    const now = aliveNow[r];
    if (old !== 1 && now === 1) added.push(r);
    else if (old === 1 && now !== 1) removed.push(r);
  }
  const cur = new Set<Column>(t._cols), beforeList = colsBefore ?? t._cols, before = new Set<Column>(beforeList);
  const colsAdded = t._cols.filter((c) => !before.has(c)).map((c) => c.name);
  const colsRemoved = beforeList.filter((c) => !cur.has(c)).map((c) => c.name);
  const stamp = ++stampSeq;
  const rows: number[] = [];
  const names = new Set<string>();
  for (const o of olds) {
    const c = o.col;
    if (c === ac || !cur.has(c) || !before.has(c)) continue;
    let any = false;
    for (let i = 0; i < o.n; i++) {
      const r = o.rows[i];
      const now = aliveNow[r], old = aliveOld.get(r) ?? now;
      if (now !== 1 || old !== 1) continue;
      if (c.has && o.has![i] === 0 && c.has[r] === 0) continue;   // 前后都是「没有」：不管数组里是什么，都没变
      if (sameOld(c, o, i, r)) continue;
      any = true;
      if (t._markRow(r, stamp)) rows.push(r);
    }
    if (any) names.add(c.name);
  }
  if (!rows.length && !added.length && !removed.length && !colsAdded.length && !colsRemoved.length) return null;
  const sorted = (xs: number[]) => Int32Array.from(xs).sort();
  const columns = t._cols.filter((c) => names.has(c.name)).map((c) => c.name);
  return reverse
    ? { rows: sorted(rows), added: sorted(removed), removed: sorted(added), columns, columnsAdded: colsRemoved, columnsRemoved: colsAdded }
    : { rows: sorted(rows), added: sorted(added), removed: sorted(removed), columns, columnsAdded: colsAdded, columnsRemoved: colsRemoved };
}

/** @internal 两份加工件表按加工件本身比。 */
export function piecesDiff(before: ReadonlyMap<string, Piece>, after: ReadonlyMap<string, Piece>): { added: Piece[]; removed: Piece[] } {
  const b = new Set(before.values()), a = new Set(after.values());
  return { added: [...a].filter((p) => !b.has(p)), removed: [...b].filter((p) => !a.has(p)) };
}

/** @internal 什么都没动的清单。 */
export function emptyChanges(why: Changes["why"]): Changes {
  return { why, tables: new Map(), piecesAdded: [], piecesRemoved: [] };
}
