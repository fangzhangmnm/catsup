// lib/undo-tables/changes.ts —— 每一次发布的变动清单（数据层，第 2 集刀 2）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单第六节：每一步结束时给出一份「这一步在哪张表动了哪些行、哪些列」，给一点点跟着维护的索引用；第 23 条拿它和逐格比的对。
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.4 / 第七节。
//
// 清单说的是「这一下发布前后的样子差在哪」，只看有意义的格（死掉的行里的值没有意义）：
//   · rows    = 前后都活着、而且有一格变了的行（升序）；columns = 有这种格的列（前后都在的列，按名字）。
//     一格前后都是「没有」= 没变（不看数组里是什么）。
//   · added   = 这一下之后活了的行；removed = 这一下之后死了的行（它们的格不进 rows / columns）。
//   · columnsAdded / columnsRemoved = 列表换了的（按列本身认：删了又加回一个同名的新列 = 两边都有这个名字）。
//   · 整块进来 / 出去的，它的表不进 tables，只在 blocksAdded / blocksRemoved。
// 「前」和「后」：落定 = 这一段开始时（开一步，或者上一次退回之后）对落定时；退回、取消 = 退回前对退回后；撤销、重做 = 翻之前对翻之后。
// 一段里写过又写回原值的格不算变了。代价只随这一段碰过的格涨。
// 第二段乙（提案第九节）：每份单子再带上「哪个记号从什么变成什么」（tokens）和整份工件的记号（docToken）。
//   from / to 从上一次发布接到这一次发布：一段当中有人要记号时铸的新记号不进单子（要的人当场就拿到了）。
//   所以退回、取消的单子里 tokens 是空的（记号回到这一段开始时的，和上一次发布时一样）；整块进出的块和它的表不列（只在 blocksAdded / blocksRemoved）；
//   这一下加上、拿掉的列不列（只在 columnsAdded / columnsRemoved）。
// 第 3 集刀 2 第二步第 1 段（施工单第三十二节、提案 9.5；edited by Claude Opus 5.5 2026-11-18）：每份单子再带上 referrers——这一段里引用格换了指着谁，
//   旧的、新的两头各一条，按被指着的那张表分。来源是索引这一段的记录（Table 上的 _ixLog），发布那一刻收成数组交出去；
//   写了又写回的也在里面（不去重，用的人要的是「真变了的」的超集）。整块进出的块的表不列（和 tables 一样）。
// 本文件只 import table.ts、token.ts 的类型。

import type { Column, Block, Table } from "./table.ts";
import type { Token } from "./token.ts";
import type { NumberArray } from "./decl.ts";

type Store = NumberArray;

export interface TableChanges {
  readonly rows: Int32Array;
  readonly added: Int32Array;
  readonly removed: Int32Array;
  readonly columns: readonly string[];
  readonly columnsAdded: readonly string[];
  readonly columnsRemoved: readonly string[];
}

/** 一个记号从什么变成什么。table = null：整块的记号；table 有、column = null：这张表「有哪些行」的记号。 */
export interface TokenChange {
  readonly block: Block;
  readonly table: string | null;
  readonly column: string | null;
  readonly from: Token;
  readonly to: Token;
}

/** 一张表这一段里「谁指着它」变过的：第 i 条 = 本表第 rows[i] 行，指着它的是 sources[source[i]] 那一栏（旧的、新的两头各一条，同一行可以出现几次）。 */
export interface ReferrerChanges {
  readonly rows: Int32Array;
  readonly source: Int32Array;
  readonly sources: readonly { readonly table: string; readonly column: string }[];
}
/** 一次发布（落定 / 取消 / 退回 / 撤销 / 重做）动了什么。 */
export interface Changes {
  /** "open" 只从 Doc.openChanges() 来：一步开着时这一段到现在的样子，不发布（提案 9.4 末；9.12 第 3 段，edited by Claude Opus 5.5 2026-11-18）。 */
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo" | "open";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly blocksAdded: readonly Block[];
  readonly blocksRemoved: readonly Block[];
  /** 引用格换了指着谁（写、加行、删行、对调；旧的、新的两头各一条），按被指着的那张表分。代价 = 这一段碰过的引用格。整块进出的不列。 */
  readonly referrers: ReadonlyMap<Table, ReferrerChanges>;
  /** 碰过的记号从哪个变成哪个（从上一次发布到这一次）。 */
  readonly tokens: readonly TokenChange[];
  /** 整份工件的记号变了（只有碰了工件的步落定、撤销、重做它才会变）。没变 = null。 */
  readonly docToken: { readonly from: Token; readonly to: Token } | null;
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
  if (c.type === "json") return sameJsonCell(a, b);
  if (c.type === "bytes") {
    const x = a as Uint8Array, y = b as Uint8Array;
    if (x.length !== y.length) return false;
    for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return false;
    return true;
  }
  return false;
}

/** json 列：先看是不是同一个，不是才逐样比（键的先后算数）。 */
export function sameJsonCell(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return Object.is(a, b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i] || !sameJsonCell((a as Record<string, unknown>)[ka[i]], (b as Record<string, unknown>)[kb[i]])) return false;
  return true;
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

/** @internal 什么都没动的清单。 */
export function emptyChanges(why: Changes["why"]): Changes {
  return { why, tables: new Map(), blocksAdded: [], blocksRemoved: [], referrers: new Map(), tokens: [], docToken: null };
}
