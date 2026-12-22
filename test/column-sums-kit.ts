// test/column-sums-kit.ts —— 大刀第二十三刀第 3 节：一张跟着表和字节走的假表 TestColumnSums + 几条只在测试里用的底层命令 + 掺进公共随机走的动作。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十三刀」第 3 节。created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 3 段）。
// 只经 document 的口和工件的读写面。不承重；命令的名字（testCols.*）是测试自己的，不进 api/commands.md。
// 假表记：每样东西每张表——活着几行、每一列在活着的行上加起来是多少（另记活着的行数）；每样东西的字节——格式、多长、加起来是多少。
// 照账补：subscribeChanges({ tables: true, blob: true })，只重算账上报到的：表报到整张 / 行 / 列变了 = 那张整张重算；只报到几列 = 只重算那几列（所以漏报一列就对不上）。
// scratch 从读的面从头算。字节只认 RangedBytes（read）和 RawBytes（bytes）这两种当场读得出来的；别的记 [格式, "?"]。
import { handOf } from "./step-hand.ts";
import { defineChecked, type CheckedSpec } from "./checked-command-kit.ts";
import { TestTable } from "./derived-kit.ts";
import { RangedBytes, RawBytes, type ArrayTable, type Call, type ColumnSpec, type Json, type WorkpieceBlob } from "../src/document-model/undo/index.ts";
import type { AssetTouched } from "../src/document-model/asset-workpiece/index.ts";
import type { Document, Registration, DerivedSource } from "../src/document-model/document/index.ts";
import { look, type WalkAction } from "./document-walk-kit.ts";

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
type ColSum = readonly [number, number];   // [活着的行上的和, 活着的行数]
interface TabSum { rows: number; cols: Map<string, ColSum> }
interface Own { tables: Map<string, TabSum>; blob: Json | null }

function colSum(t: ArrayTable, spec: ColumnSpec): ColSum {
  const w = spec.tuple_size ?? 1, data = t.column(spec.name);
  let sum = 0, n = 0;
  for (let r = 0; r < t.end; r++) {
    if (!t.alive(r)) continue;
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
function ownOf(src: DerivedSource, g: string): Own {
  const r = src.reader, tables = new Map<string, TabSum>();
  for (const k of r.domains(g)) { const t = r.table(g, k); if (t) tables.set(k, tabSum(t)); }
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
export function columnSums(opts: { readonly name?: string; readonly bug?: ColumnSumsBug; readonly alsoFresh?: () => void } = {}): Registration {
  const name = opts.name ?? "TestColumnSums", bug = opts.bug;
  let freshNow: () => void = () => {};
  return {
    name: `test-${name}`,
    commands: (reg) => { for (const c of lowCommands(() => freshNow())) defineChecked(reg, c); },
    derived: (src: DerivedSource) => {
      const cur = src.subscribeChanges({ tables: true, blob: true }), own = new Map<string, Own>();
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
      const d = new TestTable<ReadonlyMap<string, AssetTouched>>(name, src.derived, {
        subscribe: () => cur,
        apply,
        rebuild: () => { own.clear(); for (const g of src.reader.guids()) own.set(g, ownOf(src, g)); },
        photo: (): Json => photo(own),
        scratch: (): Json => { const m = new Map<string, Own>(); for (const g of src.reader.guids()) m.set(g, ownOf(src, g)); return photo(m); },
      });
      freshNow = () => { d.fresh(); opts.alsoFresh?.(); };   // alsoFresh：别的假表也在这时补一次账（BRep 工单第 23 刀，2026-12-22 Claude Code）
      return {};
    },
  };
}

type A = Record<string, Json>;
const J_ = { schema: { kind: "json" } } as const;
const G_ = { schema: { kind: "guid" } } as const;
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map((x) => Number(x)) : []);
/** 新表的三列：p（f64 宽 2）、o（f64）、i（i32）。 */
function initCols(rows: number) {
  return [
    { spec: { name: "p", type: "generic_float" as const, tuple_size: 2 }, data: new Array<number>(rows * 2).fill(1) },
    { spec: { name: "o", type: "generic_float" as const }, data: new Array<number>(rows).fill(2) },
    { spec: { name: "i", type: "generic_int" as const }, data: new Array<number>(rows).fill(3) },
  ];
}
/** 加 n 行时递的值：行号列不递（= −1，不指着任何一行），别的列递 0。 */
function mustValues(t: ArrayTable, n: number): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const c of t.columns()) if (c.type !== "index") out[c.name] = new Array<number>(n * (c.tuple_size ?? 1)).fill(0);
  return out;
}
/** 原来的 setHas 那一格（上岸表第 127 件之后都是普通的写）：off = 那几格写成默认值（行号列 −1，别的 0）；on = 把那几格现在的数照原样 set 回去。列不在 = 底下抛。 */
function hasOnOff(t: ArrayTable, p: Parameters<ArrayTable["set"]>[0], column: string, rows: number[], on: boolean): void {
  const c = t.columns().find((x) => x.name === column);
  const w = c?.tuple_size ?? 1, d = c ? t.column(column) : [], z = c?.type === "index" ? -1 : 0;
  t.set(p, column, rows, rows.flatMap((r) => (r >= 0 && r < t.end ? Array.from({ length: w }, (_, j) => (on ? d[r * w + j] : z)) : [Number.NaN])));
}
/** 只在测试里用的底层命令：直接叫写的面。参数乱写 = 底下抛。 */
function lowCommands(freshNow: () => void) {
  type W = CheckedSpec<Parameters<NonNullable<Registration["commands"]>>[0] extends { define(c: { run(w: infer X, ...r: never[]): unknown }): unknown } ? X : never>;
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
    { name: "test_cols.add_table", tier: "low", doc: "Test only: adds a table (p f64×2, o f64, i i32).", params: { guid: G_, kind: J_, rows: J_ },
      run(w, p, a) { w.addTable(p, a.guid as string, a.kind as string, Number(a.rows), initCols(Number(a.rows))); } },
    { name: "test_cols.remove_table", tier: "low", doc: "Test only: removes a table.", params: { guid: G_, kind: J_ },
      run(w, p, a) { w.removeTable(p, a.guid as string, a.kind as string); } },
    { name: "test_cols.add_rows", tier: "low", doc: "Test only: adds rows.", params: { guid: G_, kind: J_, n: J_ },
      run(w, p, a) { const t = tab(w, a as A), n = Number(a.n); t.addRows(p, n, Number.isInteger(n) && n > 0 ? mustValues(t, n) : undefined); } },
    { name: "test_cols.remove_rows", tier: "low", doc: "Test only: removes rows.", params: { guid: G_, kind: J_, rows: J_ },
      run(w, p, a) { tab(w, a as A).removeRows(p, nums(a.rows)); } },
    { name: "test_cols.set", tier: "low", doc: "Test only: sets cells.", params: { guid: G_, kind: J_, column: J_, rows: J_, values: J_ },
      run(w, p, a) { tab(w, a as A).set(p, a.column as string, nums(a.rows), nums(a.values)); } },
    { name: "test_cols.set_has", tier: "low", doc: "Test only: writes cells back to the default (has false), or writes back the value they hold (has true).", params: { guid: G_, kind: J_, column: J_, rows: J_, has: J_ },
      run(w, p, a) { hasOnOff(tab(w, a as A), p, a.column as string, nums(a.rows), a.has === true); } },
    { name: "test_cols.touch", tier: "low", doc: "Test only: touches a column, lets the tables catch up, then writes through the view.", params: { guid: G_, kind: J_, column: J_, rows: J_, value: J_ },
      run(w, p, a) {
        const v = tab(w, a as A).touch(p, a.column as string, nums(a.rows));
        v.data[v.rows[0] * v.width] += 1;   // 写一点
        freshNow();                           // 隔着别的读（假表补一次账）
        for (const r of v.rows) for (let k = 0; k < v.width; k++) v.data[r * v.width + k] = Number(a.value) + k;   // 再写
      } },
    { name: "test_cols.add_column", tier: "low", doc: "Test only: adds a column.", params: { guid: G_, kind: J_, column: J_ },
      run(w, p, a) { const t = tab(w, a as A); t.addColumn(p, { name: a.column as string, type: "generic_float", inheritance: { merge: "same", grown: "default_value", differ: "say", interpolation: "nearest" } }, new Array<number>(t.end).fill(5)); } },
    { name: "test_cols.remove_column", tier: "low", doc: "Test only: removes a column.", params: { guid: G_, kind: J_, column: J_ },
      run(w, p, a) { tab(w, a as A).removeColumn(p, a.column as string); } },
    { name: "test_cols.put_bytes", tier: "low", doc: "Test only: puts a ranged-bytes blob.", params: { guid: G_, length: J_ },
      run(w, p, a) { const n = Number(a.length); w.setBlob(p, a.guid as string, new RangedBytes(Uint8Array.from({ length: n }, (_, i) => (i * 7 + 1) & 255), "bin", { maxLength: 4096 })); } },
    { name: "test_cols.write_bytes", tier: "low", doc: "Test only: writes a few pieces into the ranged bytes.", params: { guid: G_, offsets: J_, pieces: J_ },
      run(w, p, a) { blob(w, a as A).write(p, nums(a.offsets), (Array.isArray(a.pieces) ? a.pieces : []).map((x) => Uint8Array.from(nums(x)))); } },
    { name: "test_cols.set_length", tier: "low", doc: "Test only: changes the ranged bytes' length.", params: { guid: G_, length: J_ },
      run(w, p, a) { blob(w, a as A).setLength(p, Number(a.length)); } },
    { name: "test_cols.remove_bytes", tier: "low", doc: "Test only: takes the blob away.", params: { guid: G_ },
      run(w, p, a) { w.setBlob(p, a.guid as string, undefined); } },
    { name: "test_cols.copy", tier: "low", doc: "Test only: copies an asset (properties, tables, blob).", params: { from: G_, to: G_ },
      run(w, p, a) { w.copy(p, a.from as string, a.to as string); } },
    // 第二十四刀第 3 节：行号（写 = 照给的写，对不对交给工件自带的规矩 index 落定时拦）
    { name: "test_cols.add_index", tier: "low", doc: "Test only: adds a row-number column (width 1) pointing at a kind.", params: { guid: G_, kind: J_, column: J_, of: J_, values: J_ },
      run(w, p, a) { tab(w, a as A).addColumn(p, { name: a.column as string, type: "index", of: a.of as string }, nums(a.values)); } },
    { name: "test_cols.delete_then_add", tier: "low", doc: "Test only: removes a row and adds one in the same step; point = [kind, column, row, stale] writes the dead row (stale) or the new row into a row-number cell.", params: { guid: G_, kind: J_, row: J_, point: J_ },
      run(w, p, a) {
        const t = tab(w, a as A), dead = Number(a.row);
        t.removeRows(p, [dead]);
        const [born] = t.addRows(p, 1, mustValues(t, 1));
        if (Array.isArray(a.point)) {
          const [k2, col, r2, stale] = a.point as [string, string, number, boolean];
          tab(w, { guid: a.guid, kind: k2 } as A).set(p, col, [r2], [stale ? dead : born]);
        }
      } },
    { name: "test_cols.replace_table", tier: "low", doc: "Test only: removes a table and adds a new one by the same name; follow = also replace every row-number column pointing at it (new values = row mod rows).", params: { guid: G_, kind: J_, rows: J_, follow: J_ },
      run(w, p, a) {
        const g = a.guid as string, kind = a.kind as string, n = Number(a.rows);
        w.removeTable(p, g, kind); w.addTable(p, g, kind, n, initCols(n));
        if (a.follow !== true) return;
        for (const k2 of w.domains(g)) {
          const t2 = w.table(g, k2)!;
          for (const s of t2.columns()) {
            if (s.type !== "index" || s.of !== kind) continue;
            t2.removeColumn(p, s.name);
            t2.addColumn(p, s, Array.from({ length: t2.end * (s.tuple_size ?? 1) }, (_, i) => (n ? Math.floor(i / (s.tuple_size ?? 1)) % n : 0)));
          }
        }
      } },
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
  for (const g of have) for (const k of d.reader.domains(g)) { const t = d.reader.table(g, k); if (t) tabs.push([g, k, t]); }
  const bytes = have.filter((g) => d.reader.blob(g) instanceof RangedBytes);
  const g = wild || !have.length ? any : pick(have);
  const free = [1, 2, 3, 4, 5, 6].map(gid).filter((x) => !d.reader.has(x)), to = () => (wild || !free.length ? any : pick(free));   // 抄去空着的地方
  // 表上的命令：挑一张真有的表
  const onTable = (): Call => {
    if (!tabs.length || wild) return { name: "test_cols.add_table", args: { guid: g, kind: pick(["pt", "ed"]), rows: 1 + Math.floor(rnd() * 4) } };
    const [tg, kind, t] = pick(tabs);
    const live: number[] = [];
    for (let r = 0; r < t.end; r++) if (t.alive(r)) live.push(r);
    const row = () => (live.length ? pick(live) : 0), cols = t.columns().map((c) => c.name);
    const f64 = t.columns().filter((c) => c.type === "generic_float" || c.type === "float_with_unit").map((c) => c.name);
    switch (Math.floor(rnd() * 10)) {
      case 0: return { name: "test_cols.remove_table", args: { guid: tg, kind } };
      // 第三十刀：能换成正式的 asset.* 命令的都换了；testCols.* 只留一条命令造不出来的（一下造三列带行的表、删还有行的表、经视图写、同一步删加再指）
      case 1: { const n = 1 + Math.floor(rnd() * 3); return { name: "document.asset.add_elements", args: { asset: tg, domain: kind, count: n, values: mustValues(t, n) } }; }
      case 2: return { name: "document.asset.delete_elements", args: { asset: tg, domain: kind, indices: [row()] } };
      case 3: { const c = pick(cols.length ? cols : ["p"]), w = t.columns().find((x) => x.name === c)?.tuple_size ?? 1;
        return { name: "document.asset.set_attribute_values", args: { asset: tg, domain: kind, attribute: c, indices: [row()], values: Array.from({ length: w }, () => Math.floor(rnd() * 100)) } }; }
      case 4: { const rs = [row(), row()];
        if (rnd() < 0.5) return { name: "document.asset.set_attribute_values", args: { asset: tg, domain: kind, attribute: "o", indices: rs, values: rs.map(() => 0) } };
        const d0 = t.columns().some((c) => c.name === "o") ? t.column("o") : null;   // 打开 = 把那几格现在的数照原样写回去
        return { name: "document.asset.set_attribute_values", args: { asset: tg, domain: kind, attribute: "o", indices: rs, values: rs.map((r) => (d0 && r < t.end ? d0[r] : 0)) } }; }
      case 5: case 6: return { name: "test_cols.touch", args: { guid: tg, kind, column: pick(f64.length ? f64 : ["p"]), rows: [row(), row()], value: Math.floor(rnd() * 50) } };
      case 7: return { name: "document.asset.add_attribute", args: { asset: tg, domain: kind, spec: { name: "q", type: "generic_float", inheritance: { merge: "same", grown: "default_value", differ: "say" } }, values: new Array<number>(t.end).fill(5) } };
      case 8: return { name: "document.asset.delete_attribute", args: { asset: tg, domain: kind, attribute: pick(["q", "o"]) } };
      default: {
        if (rnd() >= 0.3) return { name: "document.asset.copy", args: { from: tg, new_asset: to() } };
        const have = Object.keys(d.reader.tableNotes(tg) ?? {});   // 删的多半挑真有的那条
        return have.length && rnd() < 0.5 ? { name: "document.asset.delete_geometry_metadata", args: { asset: tg, key: rnd() < 0.85 ? pick(have) : "nope" } }
          : { name: "document.asset.set_geometry_metadata", args: { asset: tg, key: pick(["unit.pt.p", "author"]), value: pick(["1e-6 m", "hand"]) } };
      }
    }
  };
  // 上岸表第 117 件：内容只有能带内容的类型收，所以落到一张贴图上（没有贴图、或者乱来的那一成 = 照旧对着 g，多半被拒）
  const textures = have.filter((x) => d.reader.find(x, ["_type"]) === "images").sort();
  const putBytes = (): Call => { const n = Math.floor(rnd() * 40); return { name: "document.asset.set_blob", args: { asset: wild || !textures.length ? g : textures[0], format: "bin", bytes: Array.from({ length: n }, (_, i) => (i * 7 + 1) & 255) } }; };
  // 字节上的命令：挑一份真有的分段字节
  const onBytes = (): Call => {
    if (!bytes.length || wild) return putBytes();
    const bg = pick(bytes), len = (d.reader.blob(bg) as RangedBytes).length;
    const at = () => Math.max(0, Math.floor(rnd() * (len - 1)));
    switch (Math.floor(rnd() * 5)) {
      case 0: case 1: return rnd() < 0.5 ? { name: "document.asset.set_blob_range", args: { asset: bg, offset: at(), bytes: len >= 2 ? [9, 8] : [] } }
        : { name: "test_cols.write_bytes", args: { guid: bg, offsets: len >= 2 ? [at(), at()] : [], pieces: len >= 2 ? [[9, 8], [Math.floor(rnd() * 256)]] : [] } };   // 一步写两段只有直接写得出   // 位置最大 len − 2：两个字节放得下
      case 2: return { name: "document.asset.set_blob_length", args: { asset: bg, length: Math.floor(rnd() * 60) } };
      case 3: return { name: "document.asset.delete_blob", args: { asset: bg } };
      default: return { name: "document.asset.copy", args: { from: bg, new_asset: to() } };
    }
  };
  if (rnd() < 0.15) return putBytes();
  if (rnd() < 0.15) return { name: "test_cols.add_table", args: { guid: g, kind: pick(["pt", "ed"]), rows: 1 + Math.floor(rnd() * 4) } };
  return rnd() < 0.7 ? onTable() : onBytes();
}
/** 掺进随机走的动作：手势开着就往里加一条，关着就 runGesture 一到三条。放三十份 = 随机走挑「所有动作」时多半挑到它（底座自己有十二个）。 */
const ONE: WalkAction = Object.freeze({ name: "testCols", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) { const c = lowCall(d, rnd); handOf(d).appendCommand(c.name, c.args); return; }
  const n = 1 + Math.floor(rnd() * 3), cs = [];
  for (let k = 0; k < n; k++) cs.push(lowCall(d, rnd));
  d.runGesture(cs);
} });
/** 字节的样子（锁着拒了之后要比的那一份）。 */
function blobsLook(d: Document): string {
  return JSON.stringify([...d.reader.guids()].sort(byStr).map((g) => { const b = d.reader.blob(g); return b instanceof RangedBytes ? [g, b.format, Array.from(b.read(0, b.length))] : [g, b === undefined ? null : "other"]; }));
}
/** 红线：修改锁的门锁着时，改内容的命令一条都写不进去（第三十刀之前收测试时从删掉的工件测试里搬上来，改走 document 的口）。
 *  没有手势开着时：锁上 → 随机一到三条命令（多半是 asset.*）runGesture → 样子（东西和戳、表、字节）和锁上之前逐字一样 → 解锁。 */
const LOCKED: WalkAction = Object.freeze({ name: "writeLocked", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) return;
  const n = 1 + Math.floor(rnd() * 3), cs: Call[] = [];
  for (let k = 0; k < n; k++) cs.push(lowCall(d, rnd));
  const before = look(d) + tablesLook(d) + blobsLook(d);
  d.setWriteLock(() => "locked by the walk");
  try { try { d.runGesture(cs); } catch { /* 拒了 = 对的 */ } }
  finally { d.setWriteLock(null); }
  const after = look(d) + tablesLook(d) + blobsLook(d);
  if (after !== before) throw new LockLeak(`write lock let ${cs.map((c) => c.name).join(" + ")} change the document`);
} });
/** 锁漏了：走的人不吞（底座吞动作抛的错，所以这一种另记在 lockLeaks 里由测试查）。 */
class LockLeak extends Error {}
export const lockLeaks: string[] = [];
const LOCKED_LOGGED: WalkAction = Object.freeze({ name: LOCKED.name, run: (d: Document, rnd: () => number) => {
  try { LOCKED.run(d, rnd); } catch (e) { if (e instanceof LockLeak) lockLeaks.push(e.message); else throw e; }
} });
export const COLUMN_SUMS_ACTIONS: readonly WalkAction[] = Object.freeze([...new Array<WalkAction>(30).fill(ONE), ...new Array<WalkAction>(4).fill(LOCKED_LOGGED)]);

// ——— 第二十四刀第 3 节：掺进随机走的行号命令 ———
/** 一条随机的行号命令（四成照旧交 lowCall）：加一列行号（多半指着真有的那种、多半写活着的号；一成多指着不在的种类 zz）、
 *  写行号（对的 / 指着死行的 / 越界的）、同一步删一行再加一行（再往一格里写死的那一行或新的那一行）、换掉整张表（行号列跟着换 / 不跟着换）、
 *  删一行正被指着的。写错的落定时被工件自带的规矩 index 拦。 */
export function indexCall(d: Document, rnd: () => number): Call {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const tabs: [string, string, ArrayTable][] = [];
  for (const g of d.reader.guids()) for (const k of d.reader.domains(g)) { const t = d.reader.table(g, k); if (t) tabs.push([g, k, t]); }
  if (!tabs.length || rnd() < 0.4) return lowCall(d, rnd);
  const [g, kind, t] = pick(tabs);
  const liveOf = (x: ArrayTable) => { const o: number[] = []; for (let r = 0; r < x.end; r++) if (x.alive(r)) o.push(r); return o; };
  const deadOf = (x: ArrayTable) => { const o: number[] = []; for (let r = 0; r < x.end; r++) if (!x.alive(r)) o.push(r); return o; };
  const value = (of: string, honest: boolean): number => {
    const x = d.reader.table(g, of);
    if (!x) return Math.floor(rnd() * 4);
    const l = liveOf(x), dd = deadOf(x), u = honest ? 0 : rnd();
    if (u < 0.6 && l.length) return pick(l);
    if (u < 0.8 && dd.length) return pick(dd);
    return x.end + Math.floor(rnd() * 3);
  };
  const kinds = d.reader.domains(g), live = liveOf(t);
  const ixHere: [string, string, string][] = [];   // [种类, 列, of]：这样东西里所有的行号列
  for (const k of kinds) for (const c of d.reader.table(g, k)!.columns()) if (c.type === "index") ixHere.push([k, c.name, c.of!]);
  switch (Math.floor(rnd() * 7)) {
    case 0: case 1: {
      const of = rnd() < 0.85 ? pick(kinds) : "zz", honest = rnd() < 0.85;
      return { name: "document.asset.add_attribute", args: { asset: g, domain: kind, spec: { name: pick(["x", "y"]), type: "index", of, inheritance: { merge: "same", grown: "default_value", differ: "say" } }, values: Array.from({ length: t.end }, (_, r) => (t.alive(r) ? value(of, honest) : 0)) } };
    }
    case 2: {
      const mine = ixHere.filter((x) => x[0] === kind);
      if (!mine.length || !live.length) return lowCall(d, rnd);
      const [, col, of] = pick(mine);
      return { name: "document.asset.set_attribute_values", args: { asset: g, domain: kind, attribute: col, indices: [pick(live)], values: [value(of, rnd() < 0.5)] } };
    }
    case 3: {
      if (!live.length) return lowCall(d, rnd);
      const at = ixHere.filter((x) => x[2] === kind), p = at.length ? pick(at) : null;
      const r2 = p ? liveOf(d.reader.table(g, p[0])!) : [];
      return { name: "test_cols.delete_then_add", args: { guid: g, kind, row: pick(live), point: p && r2.length ? [p[0], p[1], pick(r2), rnd() < 0.5] : null } };
    }
    case 4: return { name: "test_cols.replace_table", args: { guid: g, kind, rows: Math.floor(rnd() * 4), follow: rnd() < 0.6 } };
    default: {
      if (!ixHere.length) return lowCall(d, rnd);
      const [k2, col, of] = pick(ixHere), x = d.reader.table(g, k2)!, src = liveOf(x);
      if (!src.length || !d.reader.table(g, of)) return lowCall(d, rnd);
      return { name: "document.asset.delete_elements", args: { asset: g, domain: of, indices: [x.column(col)[pick(src)]] } };
    }
  }
}
/** 表的样子（拒了之后和之前一样要比的那一份）：每样东西每种表的列（spec）、活着的行、活着的行上每一列的值和有没有、说明。 */
export function tablesLook(d: Document): string {
  const out: unknown[] = [];
  for (const g of [...d.reader.guids()].sort(byStr)) {
    const ts: unknown[] = [];
    for (const k of [...d.reader.domains(g)].sort(byStr)) {
      const t = d.reader.table(g, k)!, live: number[] = [];
      for (let r = 0; r < t.end; r++) if (t.alive(r)) live.push(r);
      ts.push([k, live, t.columns().map((c) => { const w = c.tuple_size ?? 1, data = t.column(c.name); return [c, live.map((r) => Array.from({ length: w }, (_, j) => data[r * w + j]))]; })]);
    }
    out.push([g, ts, d.reader.tableNotes(g) ?? null]);
  }
  return JSON.stringify(out);
}
/** 笨办法（不经规矩）：落定的样子里每个行号格（活着的行、有值的）都指着同一样东西里那种的一行活着的行。交回第一处不对的，都对 = null。 */
export function deadIndexCell(d: Document): string | null {
  for (const g of d.reader.guids()) for (const k of d.reader.domains(g)) {
    const t = d.reader.table(g, k)!;
    for (const c of t.columns()) {
      if (c.type !== "index") continue;
      const to = d.reader.table(g, c.of!), w = c.tuple_size ?? 1, data = t.column(c.name);
      for (let r = 0; r < t.end; r++) {
        if (!t.alive(r)) continue;
        for (let j = 0; j < w; j++) { const x = data[r * w + j]; if (x !== -1 && (!to || !to.alive(x))) return `${g} ${k}.${c.name} row ${r}: ${x} (${c.of} ${to ? "has no such live row" : "is not there"})`; }
      }
    }
  }
  return null;
}
/** 掺进随机走的行号动作 + 一本账：被规矩 index 拒了几次、带行号命令的手势落定了几次、拒了之后样子和之前不一样的、
 *  笨办法查出来的死号（后两样应该一条都没有）。每次轮到它、没有手势开着时先用笨办法查一遍（底座的口落定的也查得到）。 */
export function indexActions(): { actions: readonly WalkAction[]; stats: { refusedByIndex: number; committedWithIndex: number; changedAfterRefusal: string[]; deadCells: string[] } } {
  const stats = { refusedByIndex: 0, committedWithIndex: 0, changedAfterRefusal: [] as string[], deadCells: [] as string[] };
  const IDX = new Set(["test_cols.delete_then_add", "test_cols.replace_table"]);
  const withIndex = (c: Call) => IDX.has(c.name) || (c.name === "document.asset.add_attribute" && (c.args as { spec?: { type?: string } }).spec?.type === "index");
  const one: WalkAction = Object.freeze({ name: "testIdx", run: (d: Document, rnd: () => number) => {
    if (d.gestureOpen) { const c = indexCall(d, rnd); handOf(d).appendCommand(c.name, c.args); return; }
    const dead = deadIndexCell(d);
    if (dead) stats.deadCells.push(dead);
    const n = 1 + Math.floor(rnd() * 3), cs: Call[] = [];
    for (let k = 0; k < n; k++) cs.push(indexCall(d, rnd));
    const before = tablesLook(d);
    try { d.runGesture(cs); if (cs.some(withIndex)) stats.committedWithIndex++; } catch (e) {
      const problems = (e as { problems?: readonly { rule: string }[] }).problems;
      if (Array.isArray(problems) && problems.some((p) => p.rule === "index")) stats.refusedByIndex++;
      const after = tablesLook(d);
      if (after !== before) stats.changedAfterRefusal.push(`${cs.map((c) => c.name).join(" + ")} threw ${String((e as Error).message).slice(0, 120)}`);
      throw e;
    }
  } });
  return { actions: Object.freeze(new Array<WalkAction>(30).fill(one)), stats };
}
