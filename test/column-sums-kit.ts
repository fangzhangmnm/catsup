// test/column-sums-kit.ts —— 大刀第二十三刀第 3 节：一张跟着表和字节走的假表 TestColumnSums + 几条只在测试里用的底层命令 + 掺进公共随机走的动作。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十三刀」第 3 节。created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 3 段）。
// 只经 document 的口和工件的读写面。不承重；命令的名字（testCols.*）是测试自己的，不进 api/commands.md。
// 假表记：每样东西每张表——活着几行、每一列在活着的行上加起来是多少（optional 的列只加有值的、另记有值的行数）；每样东西的字节——格式、多长、加起来是多少。
// 照账补：cursor({ tables: true, blob: true })，只重算账上报到的：表报到整张 / 行 / 列变了 = 那张整张重算；只报到几列 = 只重算那几列（所以漏报一列就对不上）。
// scratch 从读的面从头算。字节只认 RangedBytes（read）和 RawBytes（bytes）这两种当场读得出来的；别的记 [格式, "?"]。
import { Derived } from "../lib/derived/index.ts";
import { RangedBytes, RawBytes, type ArrayTable, type Call, type ColumnSpec, type Json, type WorkpieceBlob } from "../lib/undo/index.ts";
import type { AssetTouched } from "../lib/asset-workpiece/index.ts";
import type { Document, Registration, TableSource } from "../lib/document/index.ts";
import type { WalkAction } from "./document-walk-kit.ts";

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
type ColSum = readonly [number, number];   // [活着的行上的和, 有值的行数]
interface TabSum { rows: number; cols: Map<string, ColSum> }
interface Own { tables: Map<string, TabSum>; blob: Json | null }

function colSum(t: ArrayTable, spec: ColumnSpec): ColSum {
  const w = spec.width ?? 1, data = t.column(spec.name), has = t.has(spec.name);
  let sum = 0, n = 0;
  for (let r = 0; r < t.end; r++) {
    if (!t.alive(r) || (has && !has[r])) continue;
    n++;
    for (let k = 0; k < w; k++) sum += data[r * w + k];
  }
  return [sum, n];
}
function tabSum(t: ArrayTable): TabSum {
  const cols = new Map<string, ColSum>();
  for (const s of t.columns()) cols.set(s.name, colSum(t, s));
  return { rows: t.count, cols };
}
function blobSum(b: WorkpieceBlob | undefined): Json | null {
  if (b === undefined) return null;
  const bytes = b instanceof RangedBytes ? b.read(0, b.length) : b instanceof RawBytes ? b.bytes : null;
  if (!bytes) return [b.format, "?"];
  let s = 0;
  for (const x of bytes) s += x;
  return [b.format, bytes.length, s];
}
function ownOf(src: TableSource, g: string): Own {
  const r = src.reader, tables = new Map<string, TabSum>();
  for (const k of r.kinds(g)) { const t = r.table(g, k); if (t) tables.set(k, tabSum(t)); }
  return { tables, blob: blobSum(r.blob(g)) };
}
function photo(m: ReadonlyMap<string, Own>): Json {
  const out: Json[] = [];
  for (const g of [...m.keys()].sort(byStr)) {
    const o = m.get(g)!;
    if (!o.tables.size && o.blob === null) continue;
    const ts = [...o.tables].sort((a, b) => byStr(a[0], b[0])).map(([k, t]) => [k, t.rows, [...t.cols].sort((a, b) => byStr(a[0], b[0])).map(([c, s]) => [c, s[0], s[1]])]);
    out.push([g, ts as Json, o.blob]);
  }
  return out;
}

/** 写错的样子（对照用）：columns = 只报到几列时不重算；blob = 字节报到了也不重算。 */
export type ColumnSumsBug = "columns" | "blob";

/** 一张登记单：假表 + 测试用的底层命令。每份文档一张（命令和表共用一个「现在补一次账」）。 */
export function columnSums(opts: { readonly name?: string; readonly bug?: ColumnSumsBug } = {}): Registration {
  const name = opts.name ?? "TestColumnSums", bug = opts.bug;
  let freshNow: () => void = () => {};
  return {
    name: `test-${name}`,
    commands: (reg) => { for (const c of lowCommands(() => freshNow())) reg.define(c); },
    tables: (src: TableSource) => {
      const cur = src.cursor({ tables: true, blob: true }), own = new Map<string, Own>();
      const apply = (t: ReadonlyMap<string, AssetTouched>) => {
        for (const [g, x] of t) {
          if (!src.reader.has(g)) { own.delete(g); continue; }
          const o = own.get(g) ?? { tables: new Map<string, TabSum>(), blob: null };
          for (const [k, tt] of x.tables) {
            const tab = src.reader.table(g, k), was = o.tables.get(k);
            if (!tab) { o.tables.delete(k); continue; }
            if (tt.whole || tt.rows || tt.columnsChanged || !was) { o.tables.set(k, tabSum(tab)); continue; }
            if (bug === "columns") continue;
            for (const c of tt.columns) {
              const spec = tab.columns().find((s) => s.name === c);
              if (spec) was.cols.set(c, colSum(tab, spec)); else was.cols.delete(c);
            }
          }
          if (x.blob && bug !== "blob") o.blob = blobSum(src.reader.blob(g));
          own.set(g, o);
        }
      };
      const d = new Derived<ReadonlyMap<string, AssetTouched>>(name, () => cur.take(), apply, () => {
        own.clear();
        for (const g of src.reader.guids()) own.set(g, ownOf(src, g));
      });
      d.rebuild();
      freshNow = () => d.fresh();
      src.derived.add(name, Object.freeze({
        get fault() { return d.fault; }, loadBearing: false,
        rebuild: () => d.rebuild(),
        snapshot: (): Json => { d.fresh(); return photo(own); },
        scratch: (): Json => { const m = new Map<string, Own>(); for (const g of src.reader.guids()) m.set(g, ownOf(src, g)); return photo(m); },
      }));
      return {};
    },
  };
}

type A = Record<string, Json>;
const J_ = { shape: { kind: "json" } } as const;
const G_ = { shape: { kind: "guid" } } as const;
const nums = (v: Json | undefined): number[] => (Array.isArray(v) ? v.map((x) => Number(x)) : []);
/** 新表的三列：p（f64 宽 2）、o（optional f64）、i（i32）。 */
function initCols(rows: number) {
  return [
    { spec: { name: "p", type: "f64" as const, width: 2 }, data: new Array<number>(rows * 2).fill(1) },
    { spec: { name: "o", type: "f64" as const, optional: true as const }, data: new Array<number>(rows).fill(2), has: new Array<number>(rows).fill(1) },
    { spec: { name: "i", type: "i32" as const }, data: new Array<number>(rows).fill(3) },
  ];
}
/** 只在测试里用的底层命令：直接叫写的面。参数乱写 = 底下抛。 */
function lowCommands(freshNow: () => void) {
  type W = Parameters<NonNullable<Registration["commands"]>>[0] extends { define(c: infer C): unknown } ? C : never;
  const tab = (w: { table(g: string, k: string): ArrayTable | undefined }, a: A) => {
    const t = w.table(a.guid as string, a.kind as string);
    if (!t) throw new Error(`testCols: ${String(a.guid)} has no table ${String(a.kind)}`);
    return t;
  };
  const blob = (w: { blob(g: string): WorkpieceBlob | undefined }, a: A) => {
    const b = w.blob(a.guid as string);
    if (!(b instanceof RangedBytes)) throw new Error(`testCols: ${String(a.guid)} has no ranged bytes`);
    return b;
  };
  const cs: W[] = [
    { name: "testCols.addTable", tier: "low", doc: "Test only: adds a table (p f64×2, o optional f64, i i32).", params: { guid: G_, kind: J_, rows: J_ },
      run(w, p, a) { w.addTable(p, a.guid as string, a.kind as string, Number(a.rows), initCols(Number(a.rows))); } },
    { name: "testCols.removeTable", tier: "low", doc: "Test only: removes a table.", params: { guid: G_, kind: J_ },
      run(w, p, a) { w.removeTable(p, a.guid as string, a.kind as string); } },
    { name: "testCols.addRows", tier: "low", doc: "Test only: adds rows.", params: { guid: G_, kind: J_, n: J_ },
      run(w, p, a) { tab(w, a as A).addRows(p, Number(a.n)); } },
    { name: "testCols.removeRows", tier: "low", doc: "Test only: removes rows.", params: { guid: G_, kind: J_, rows: J_ },
      run(w, p, a) { tab(w, a as A).removeRows(p, nums(a.rows)); } },
    { name: "testCols.set", tier: "low", doc: "Test only: sets cells.", params: { guid: G_, kind: J_, column: J_, rows: J_, values: J_ },
      run(w, p, a) { tab(w, a as A).set(p, a.column as string, nums(a.rows), nums(a.values)); } },
    { name: "testCols.setHas", tier: "low", doc: "Test only: sets has on an optional column.", params: { guid: G_, kind: J_, column: J_, rows: J_, has: J_ },
      run(w, p, a) { tab(w, a as A).setHas(p, a.column as string, nums(a.rows), a.has === true); } },
    { name: "testCols.touch", tier: "low", doc: "Test only: touches a column, lets the tables catch up, then writes through the view.", params: { guid: G_, kind: J_, column: J_, rows: J_, value: J_ },
      run(w, p, a) {
        const v = tab(w, a as A).touch(p, a.column as string, nums(a.rows));
        v.data[v.rows[0] * v.width] += 1;   // 写一点
        freshNow();                           // 隔着别的读（假表补一次账）
        for (const r of v.rows) for (let k = 0; k < v.width; k++) v.data[r * v.width + k] = Number(a.value) + k;   // 再写
      } },
    { name: "testCols.addColumn", tier: "low", doc: "Test only: adds a column.", params: { guid: G_, kind: J_, column: J_ },
      run(w, p, a) { const t = tab(w, a as A); t.addColumn(p, { name: a.column as string, type: "f64" }, new Array<number>(t.end).fill(5)); } },
    { name: "testCols.removeColumn", tier: "low", doc: "Test only: removes a column.", params: { guid: G_, kind: J_, column: J_ },
      run(w, p, a) { tab(w, a as A).removeColumn(p, a.column as string); } },
    { name: "testCols.putBytes", tier: "low", doc: "Test only: puts a ranged-bytes blob.", params: { guid: G_, length: J_ },
      run(w, p, a) { const n = Number(a.length); w.setBlob(p, a.guid as string, new RangedBytes(Uint8Array.from({ length: n }, (_, i) => (i * 7 + 1) & 255), "bin", { maxLength: 4096 })); } },
    { name: "testCols.writeBytes", tier: "low", doc: "Test only: writes a few pieces into the ranged bytes.", params: { guid: G_, offsets: J_, pieces: J_ },
      run(w, p, a) { blob(w, a as A).write(p, nums(a.offsets), (Array.isArray(a.pieces) ? a.pieces : []).map((x) => Uint8Array.from(nums(x)))); } },
    { name: "testCols.setLength", tier: "low", doc: "Test only: changes the ranged bytes' length.", params: { guid: G_, length: J_ },
      run(w, p, a) { blob(w, a as A).setLength(p, Number(a.length)); } },
    { name: "testCols.removeBytes", tier: "low", doc: "Test only: takes the blob away.", params: { guid: G_ },
      run(w, p, a) { w.setBlob(p, a.guid as string, undefined); } },
    { name: "testCols.copy", tier: "low", doc: "Test only: copies an asset (properties, tables, blob).", params: { from: G_, to: G_ },
      run(w, p, a) { w.copy(p, a.from as string, a.to as string); } },
  ];
  return cs;
}

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
/** 一条随机的测试命令。多半挑现在真有的东西（真有的表、真有的分段字节、长度以内的位置）；一成左右故意乱写（不在的东西、越界、重了）。和底座同一批东西（gid 1–6）。 */
export function lowCall(d: Document, rnd: () => number): Call {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const wild = rnd() < 0.1, any = gid(1 + Math.floor(rnd() * 6));
  const have = [...d.reader.guids()];
  const tabs: [string, string, ArrayTable][] = [];
  for (const g of have) for (const k of d.reader.kinds(g)) { const t = d.reader.table(g, k); if (t) tabs.push([g, k, t]); }
  const bytes = have.filter((g) => d.reader.blob(g) instanceof RangedBytes);
  const g = wild || !have.length ? any : pick(have);
  const free = [1, 2, 3, 4, 5, 6].map(gid).filter((x) => !d.reader.has(x)), to = () => (wild || !free.length ? any : pick(free));   // 抄去空着的地方
  // 表上的命令：挑一张真有的表
  const onTable = (): Call => {
    if (!tabs.length || wild) return { name: "testCols.addTable", args: { guid: g, kind: pick(["pt", "ed"]), rows: 1 + Math.floor(rnd() * 4) } };
    const [tg, kind, t] = pick(tabs);
    const live: number[] = [];
    for (let r = 0; r < t.end; r++) if (t.alive(r)) live.push(r);
    const row = () => (live.length ? pick(live) : 0), cols = t.columns().map((c) => c.name);
    const f64 = t.columns().filter((c) => c.type === "f64").map((c) => c.name);
    switch (Math.floor(rnd() * 10)) {
      case 0: return { name: "testCols.removeTable", args: { guid: tg, kind } };
      case 1: return { name: "testCols.addRows", args: { guid: tg, kind, n: 1 + Math.floor(rnd() * 3) } };
      case 2: return { name: "testCols.removeRows", args: { guid: tg, kind, rows: [row()] } };
      case 3: { const c = pick(cols.length ? cols : ["p"]), w = t.columns().find((x) => x.name === c)?.width ?? 1;
        return { name: "testCols.set", args: { guid: tg, kind, column: c, rows: [row()], values: Array.from({ length: w }, () => Math.floor(rnd() * 100)) } }; }
      case 4: return { name: "testCols.setHas", args: { guid: tg, kind, column: "o", rows: [row(), row()], has: rnd() < 0.5 } };
      case 5: case 6: return { name: "testCols.touch", args: { guid: tg, kind, column: pick(f64.length ? f64 : ["p"]), rows: [row(), row()], value: Math.floor(rnd() * 50) } };
      case 7: return { name: "testCols.addColumn", args: { guid: tg, kind, column: "q" } };
      case 8: return { name: "testCols.removeColumn", args: { guid: tg, kind, column: pick(["q", "o"]) } };
      default: return { name: "testCols.copy", args: { from: tg, to: to() } };
    }
  };
  // 字节上的命令：挑一份真有的分段字节
  const onBytes = (): Call => {
    if (!bytes.length || wild) return { name: "testCols.putBytes", args: { guid: g, length: Math.floor(rnd() * 40) } };
    const bg = pick(bytes), len = (d.reader.blob(bg) as RangedBytes).length;
    const at = () => Math.max(0, Math.floor(rnd() * (len - 1)));
    switch (Math.floor(rnd() * 5)) {
      case 0: case 1: return { name: "testCols.writeBytes", args: { guid: bg, offsets: len >= 2 ? [at(), at()] : [], pieces: len >= 2 ? [[9, 8], [Math.floor(rnd() * 256)]] : [] } };   // 位置最大 len − 2：两个字节放得下
      case 2: return { name: "testCols.setLength", args: { guid: bg, length: Math.floor(rnd() * 60) } };
      case 3: return { name: "testCols.removeBytes", args: { guid: bg } };
      default: return { name: "testCols.copy", args: { from: bg, to: to() } };
    }
  };
  if (rnd() < 0.15) return { name: "testCols.putBytes", args: { guid: g, length: Math.floor(rnd() * 40) } };
  if (rnd() < 0.15) return { name: "testCols.addTable", args: { guid: g, kind: pick(["pt", "ed"]), rows: 1 + Math.floor(rnd() * 4) } };
  return rnd() < 0.7 ? onTable() : onBytes();
}
/** 掺进随机走的动作：手势开着就往里加一条，关着就 runGesture 一到三条。放三十份 = 随机走挑「所有动作」时多半挑到它（底座自己有十二个）。 */
const ONE: WalkAction = Object.freeze({ name: "testCols", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) { const c = lowCall(d, rnd); d.appendCommand(c.name, c.args); return; }
  const n = 1 + Math.floor(rnd() * 3), cs = [];
  for (let k = 0; k < n; k++) cs.push(lowCall(d, rnd));
  d.runGesture(cs);
} });
export const COLUMN_SUMS_ACTIONS: readonly WalkAction[] = Object.freeze(new Array<WalkAction>(30).fill(ONE));
