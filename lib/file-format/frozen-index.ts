// lib/file-format/frozen-index.ts —— 只读的路的三问（第 3 集刀 2 第 ② 段；施工单第二十六节 QI-1；提案 ai-docs/20261118-definition-graph-proposal.md 8.6）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 2 第 ② 段 / 2026-11-18
// 解出来的块不会变：第一次问时建一次，跟着解出来的那几张表存着（WeakMap，键 = 那一块的表），不再变。
// · 只建 entity 那一张（BlockView 的问法只问它：程序的引用列全指着它，人的引用只许指着它，带 GUID 的也只有它）。
// · 反查 = 被指着的行每行一段（段起点数组，行数 + 1）+ 所有引用格两个数组（哪一栏、哪一行）；段里按表的声明、栏的先后、行号从小到大
//   （按这个次序数一遍、填一遍，填进去就是排好的）。只跟行和引用格走，不按栏开数组。
// · 「指着」的口径和能改的那边（lib/undo-tables Table._contrib）一样：可以没有的列没有值不算；行号不在 [0, 行数) 里不算（那是断了的引用，检查报）。
//   解出来的块每一行都活着（decodedView 也这么说）。
// · GUID → 行：Map；同一个 GUID 写在两行 = 那个 GUID 记进另一份，rowOf 问到抛（施工单第二十六节 QI-2；文件本身的毛病由 checkBlock 报 duplicate-guid）。
// · lib/undo-tables 的自检不用这一份（QI-1：它用自己的笨办法从头数）；两条路答得一样由 test/file-format-index.test.ts 拿同一份字节对拍。
// 第 ③ 段（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：重了的身份建的时候就列好（duplicates，两处把关问它、不各自扫）；
//   「只问一栏」的栏建的时候就做成查表（不再每问一次线性找表名、栏名）；段里按栏排好的，过了那一栏就停。
// 补二（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：只问一栏二分到那一栏的起点（被几千行指着的行，从段头走 = 每问几千步）；
//   没有 = 共用的空数组。身份（GUID 表）和反查两半各自问到才建：checkBlock 开头只问重了的身份，不为它建反查。
// 9.12 第 3 段（施工单第三十三节 QE-9；edited by Claude Opus 5.5 2026-11-18）：加 referrerIn（只要行号最小的那一行，不新开数组）。
// 本文件不 import lib/undo-tables（只读的路，守卫 test/file-format-guard.test.ts ⑤）。

import type { PlainTable } from "./table-arrays.ts";
import type { SchemaTable } from "./schema.ts";
import { DuplicateGuidError, type RefGroup } from "./rules.ts";

const TARGET = "entity";
/** 「没有」的答案共用这一个（冻住的；调的人只读）。 */
const NONE: readonly number[] = Object.freeze([]);

/** 解出来的一块里三问要用的那两样（custom.ts DecodedBlock 满足它）。 */
export interface DecodedTables {
  readonly tables: ReadonlyMap<string, PlainTable>;
  readonly decls: readonly SchemaTable[];
}

/** 冻住的三问（只问 entity 那一张）。 */
export interface FrozenIndex {
  rowOf(guid: string): number;
  /** 写在两行以上的 GUID 和那几行（文件本身的毛病；建的时候就列好，照第一行排）。没有 = 空。 */
  readonly duplicates: readonly { readonly guid: string; readonly rows: readonly number[] }[];
  referrers(row: number): readonly RefGroup[];
  referrersIn(row: number, table: string, column: string): readonly number[];
  /** 只问一栏、只要一行：指着这一行的、行号最小的那一行；没有 = -1（施工单第三十三节 QE-9；和 lib/undo-tables Table.referrerIn 答得一样）。 */
  referrerIn(row: number, table: string, column: string): number;
  /** 规模：反查的两个数组 + 段起点占多少字节、GUID 表多少条（量内存用）。 */
  readonly stats: { readonly refCells: number; readonly refBytes: number; readonly guids: number };
}

const built = new WeakMap<ReadonlyMap<string, PlainTable>, FrozenIndex>();

/** 这一块的冻结索引：第一次问时建，以后同一份表拿到的是同一个。 */
export function frozenIndexOf(dec: DecodedTables): FrozenIndex {
  let ix = built.get(dec.tables);
  if (!ix) { ix = build(dec); built.set(dec.tables, ix); }
  return ix;
}

interface Src { readonly table: string; readonly column: string; readonly num: ArrayLike<number>; readonly has: ArrayLike<number> | null; readonly rows: number }

function build(dec: DecodedTables): FrozenIndex {
  const ent = dec.tables.get(TARGET);
  const n = ent ? ent.rows : 0;
  // 两半各自问到才建（补二）：只问身份（rowOf、duplicates）不建反查；只问反查不建 GUID 表
  let G: Guids | null = null, X: Refs | null = null;
  const guids = (): Guids => (G ??= buildGuids(ent, n));
  const refs = (): Refs => (X ??= buildRefs(dec, n));
  return {
    rowOf(guid) {
      const { gmap, gdup } = guids(), d = gdup.get(guid);
      if (d) throw new DuplicateGuidError(TARGET, guid, d);
      return gmap.get(guid) ?? -1;
    },
    get duplicates() { return guids().duplicates; },
    referrers(row) {
      if (!(row >= 0 && row < n)) return [];
      const { srcs, start, colOf, rowOf } = refs();
      const out: { table: string; column: string; rows: number[] }[] = [];
      for (let i = start[row]; i < start[row + 1]; i++) {
        const s = srcs[colOf[i]], last = out[out.length - 1];
        if (last && last.table === s.table && last.column === s.column) last.rows.push(rowOf[i]);
        else out.push({ table: s.table, column: s.column, rows: [rowOf[i]] });
      }
      return out;
    },
    referrersIn(row, table, column) {
      const { srcIndex, start, colOf, rowOf } = refs();
      const si = srcIndex(table, column);
      if (si < 0 || !(row >= 0 && row < n)) return NONE;
      // 段里按栏的先后排好（填的时候就是这个次序）：二分到这一栏的起点，取到这一栏完为止（补二：被几千行指着的行，问哪一栏都不从段头走）
      let lo = start[row], hi = start[row + 1];
      const end = hi;
      while (lo < hi) { const m = (lo + hi) >>> 1; if (colOf[m] < si) lo = m + 1; else hi = m; }
      if (lo === end || colOf[lo] !== si) return NONE;   // 大多数问「在不在」答的是不在：回共用的空数组，不新开
      let j = lo + 1;
      while (j < end && colOf[j] === si) j++;
      const out = new Array<number>(j - lo);
      for (let i = lo; i < j; i++) out[i - lo] = rowOf[i];
      return out;
    },
    referrerIn(row, table, column) {
      const { srcIndex, start, colOf, rowOf } = refs();
      const si = srcIndex(table, column);
      if (si < 0 || !(row >= 0 && row < n)) return -1;
      // 段里同一栏的行从小到大填进去：这一栏的第一个就是最小的
      let lo = start[row], hi = start[row + 1];
      const end = hi;
      while (lo < hi) { const m = (lo + hi) >>> 1; if (colOf[m] < si) lo = m + 1; else hi = m; }
      return lo < end && colOf[lo] === si ? rowOf[lo] : -1;
    },
    get stats() {
      const { start, colOf, rowOf } = refs(), { gmap, gdup } = guids();
      return { refCells: colOf.length, refBytes: start.byteLength + colOf.byteLength + rowOf.byteLength, guids: gmap.size + [...gdup.values()].reduce((a, d) => a + d.length - 1, 0) };
    },
  };
}

interface Guids { readonly gmap: Map<string, number>; readonly gdup: Map<string, number[]>; readonly duplicates: readonly { readonly guid: string; readonly rows: readonly number[] }[] }
/** GUID → 行：Map；写在两行的记进 gdup（rowOf 问到抛）。 */
function buildGuids(ent: PlainTable | undefined, n: number): Guids {
  const gmap = new Map<string, number>(), gdup = new Map<string, number[]>();
  const gv = ent?.columns.get("guid")?.vals;
  if (gv) for (let r = 0; r < n; r++) {
    const g = gv[r] as string, was = gmap.get(g);
    if (was === undefined) gmap.set(g, r);
    else { const d = gdup.get(g); if (d) d.push(r); else gdup.set(g, [was, r]); }
  }
  const duplicates = [...gdup].map(([guid, rows]) => ({ guid, rows })).sort((a, b) => a.rows[0] - b.rows[0]);
  return { gmap, gdup, duplicates };
}

interface Refs { readonly srcs: readonly Src[]; readonly start: Int32Array; readonly colOf: Int32Array; readonly rowOf: Int32Array; srcIndex(table: string, column: string): number }
/** 反查：被指着的行每行一段 + 所有引用格（哪一栏、哪一行）；「只问一栏」的查表。 */
function buildRefs(dec: DecodedTables, n: number): Refs {
  // 指着 entity 的栏，照声明的先后（表照块里的声明、栏照表里的列）
  const srcs: Src[] = [];
  for (const td of dec.decls) {
    const t = dec.tables.get(td.name);
    if (!t) continue;
    for (const c of td.columns) {
      if (c.ref !== TARGET) continue;
      const col = t.columns.get(c.name);
      if (!col || !col.num) continue;
      srcs.push({ table: td.name, column: c.name, num: col.num, has: c.optional ? (col.has ?? null) : null, rows: t.rows });
    }
  }
  const points = (s: Src, r: number): number => {
    if (s.has && s.has[r] !== 1) return -1;
    const x = s.num[r];
    return Number.isInteger(x) && x >= 0 && x < n ? x : -1;
  };
  const start = new Int32Array(n + 1);
  for (const s of srcs) for (let r = 0; r < s.rows; r++) { const x = points(s, r); if (x >= 0) start[x + 1]++; }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const total = start[n], colOf = new Int32Array(total), rowOf = new Int32Array(total), at = start.slice(0, n);
  srcs.forEach((s, si) => { for (let r = 0; r < s.rows; r++) { const x = points(s, r); if (x >= 0) { colOf[at[x]] = si; rowOf[at[x]++] = r; } } });

  // 「只问一栏」的查表：表 → 栏 → 第几个源（-1 = 声明了、指着 entity，但解出来没有值：谁也不指）；不指着 entity 的栏记成 -2
  const bySrc = new Map<string, Map<string, number>>();
  for (const td of dec.decls) {
    if (!dec.tables.has(td.name)) continue;
    const m = new Map<string, number>();
    for (const c of td.columns) m.set(c.name, c.ref === TARGET ? -1 : -2);
    bySrc.set(td.name, m);
  }
  srcs.forEach((s, si) => bySrc.get(s.table)!.set(s.column, si));
  const srcIndex = (table: string, column: string): number => {
    const m = bySrc.get(table);
    if (!m) throw new Error(`block has no table ${table}`);
    const si = m.get(column);
    if (si === undefined) throw new Error(`table ${table} has no column ${column}`);
    if (si === -2) throw new Error(`${table}.${column} does not point at ${TARGET}`);
    return si;
  };
  return { srcs, start, colOf, rowOf, srcIndex };
}
