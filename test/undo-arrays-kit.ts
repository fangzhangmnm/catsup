// test/undo-arrays-kit.ts —— 稠密数组组件给合同测试用的 subject（大刀第一刀第三小段；不叫 .test.ts 的工具文件）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 src/document-model/undo/index.ts。
// 影子 = 每张表：一个编号（认身份）、活着的行、每列（编号、spec、每个活行的值和有没有）。死行的值不存（没有意义）。
// 第五十七刀（edited 2026-11-27 by Claude Opus 5.5）：行号只增——影子记 end（最后一个发过的号之后），加行从 end 往后发，删行不让号；
//   撤销 / 回到记号时 end 跟着照片退。原来那本「这一步里删过的行号」和三个钩子都没了。
// 落定时填洞（2026-11-28 Claude Fable 5.2）：落定之前影子照同一条规矩填——每张表的洞（号小于活行数的死行，从小到大）拿末尾的活行（从大到小）填上，
//   指着被搬行的格（行号列的 of 就是表名）改成新号，end 收到活行数。一步之内照旧：加行从 end 往后发，删行不让号。
// 组件那边的身份：表对象、列的 spec 对象各配一个编号（WeakMap），整张换、删了又加回同名的 = 新编号。
import * as U from "../src/document-model/undo/index.ts";
import type { Subject } from "./undo-contract.ts";

interface SCol { uid: number; spec: U.ColumnSpec; vals: Map<number, number[]>; has: Map<number, number> }
interface STab { uid: number; alive: Set<number>; end: number; cols: SCol[] }
export interface ArraysH { readonly a: U.Arrays; shadow: Map<string, STab>; readonly tabUid: WeakMap<object, number>; readonly colUid: WeakMap<object, number>; next: number }
type Snap = [string, number, number, number, number[], [number, U.ColumnSpec, (number[] | string)[]][]][];
const NONE = "∅";
const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];
const W = (s: U.ColumnSpec) => s.width ?? 1;
const TYPES = ["bool", "enum", "index", "floatWithUnit", "intWithUnit", "genericFloat", "genericInt"] as const;   // 列的种类七种（上岸表第 97 件）
const isFloat = (t: U.ColumnSpec["type"]) => t === "floatWithUnit" || t === "genericFloat";
const ENUM_NAMES = ["a", "b", "c", "d"];

function randVal(t: U.ColumnSpec["type"], rnd: () => number): number {
  switch (t) {
    case "floatWithUnit": case "genericFloat": return Math.round((rnd() * 20 - 10) * 4) / 4 || 0;
    case "intWithUnit": case "genericInt": return Math.floor(rnd() * 7) - 3;
    case "enum": return Math.floor(rnd() * 4);
    case "bool": return rnd() < 0.5 ? 0 : 1;
    case "index": return Math.floor(rnd() * 7);
  }
}
const BAD: Record<U.ColumnSpec["type"], number[]> = { floatWithUnit: [Number.NaN, Infinity], genericFloat: [Number.NaN, Infinity], intWithUnit: [1.5, 2 ** 31], genericInt: [1.5, 2 ** 31], enum: [4, -1], bool: [2, 0.5], index: [-1, 1.5] };
function randSpec(name: string, rnd: () => number): U.ColumnSpec {
  const type = pick(TYPES, rnd), w = type === "bool" ? 1 : 1 + Math.floor(rnd() * 3);
  return { name, type, ...(type === "index" ? { of: pick(["t1", "t2", "t3"], rnd) } : {}), ...(type === "floatWithUnit" || type === "intWithUnit" ? { unit: pick(["1e-6 m", "1"], rnd) } : {}), ...(type === "enum" ? { names: ENUM_NAMES } : {}), ...(w !== 1 ? { width: w } : {}), ...(type === "index" || rnd() < 0.3 ? { optional: true } : {}) };   // 第二十六刀：行号列必须 optional
}
const endOf = (t: STab) => t.end;

function photoA(h: ArraysH): string {
  const out: Snap = [];
  for (const name of h.a.names()) {
    const t = h.a.table(name)!;
    const rows: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) rows.push(r);
    const cols = t.columns().map((spec): [number, U.ColumnSpec, (number[] | string)[]] => {
      const d = t.column(spec.name), hs = t.has(spec.name), w = W(spec);
      return [h.colUid.get(spec) ?? -1, spec, rows.map((r) => (hs && !hs[r] ? NONE : Array.from({ length: w }, (_, j) => d[r * w + j])))];
    });
    out.push([name, h.tabUid.get(t) ?? -1, t.end, t.count, rows, cols]);
  }
  return JSON.stringify(out);
}
function photoS(h: ArraysH): string {
  const out: Snap = [];
  for (const [name, t] of h.shadow) {
    const rows = [...t.alive].sort((x, y) => x - y);
    out.push([name, t.uid, endOf(t), t.alive.size, rows, t.cols.map((c): [number, U.ColumnSpec, (number[] | string)[]] => [c.uid, c.spec, rows.map((r) => (c.spec.optional && !c.has.get(r) ? NONE : c.vals.get(r)!))])]);
  }
  return JSON.stringify(out);
}
function restoreS(h: ArraysH, s: string): void {
  const m = new Map<string, STab>();
  for (const [name, uid, end, , rows, cols] of JSON.parse(s) as Snap) {
    m.set(name, { uid, alive: new Set(rows), end, cols: cols.map(([cu, spec, cells]) => {
      const vals = new Map<number, number[]>(), has = new Map<number, number>();
      rows.forEach((r, i) => { const c = cells[i]; if (c === NONE) { vals.set(r, new Array(W(spec)).fill(0)); has.set(r, 0); } else { vals.set(r, c as number[]); has.set(r, 1); } });
      return { uid: cu, spec, vals, has };
    }) });
  }
  h.shadow = m;
}

function expected(a: string, b: string): { key: string } | null {
  const A = new Map((JSON.parse(a) as Snap).map((x) => [x[0], x])), B = new Map((JSON.parse(b) as Snap).map((x) => [x[0], x]));
  const tablesAdded: string[] = [], tablesRemoved: string[] = [], tables: unknown[] = [];
  for (const name of [...new Set([...A.keys(), ...B.keys()])].sort()) {
    const ta = A.get(name), tb = B.get(name);
    if (!ta || !tb || ta[1] !== tb[1]) { if (ta) tablesRemoved.push(name); if (tb) tablesAdded.push(name); continue; }
    const aa = new Set(ta[4]), ab = new Set(tb[4]);
    const added = tb[4].filter((r) => !aa.has(r)), removed = ta[4].filter((r) => !ab.has(r));
    const ca = new Map(ta[5].map((c) => [c[1].name, c])), cb = new Map(tb[5].map((c) => [c[1].name, c]));
    const colsAdded: string[] = [], colsRemoved: string[] = [], cols = new Set<string>(), rows = new Set<number>();
    for (const cn of [...new Set([...ca.keys(), ...cb.keys()])].sort()) {
      const x = ca.get(cn), y = cb.get(cn);
      if (!x || !y || x[0] !== y[0]) { if (x) colsRemoved.push(cn); if (y) colsAdded.push(cn); continue; }
      ta[4].forEach((r, i) => {
        const j = tb[4].indexOf(r); if (j < 0) return;
        if (JSON.stringify(x[2][i]) !== JSON.stringify(y[2][j])) { rows.add(r); cols.add(cn); }
      });
    }
    if (!added.length && !removed.length && !colsAdded.length && !colsRemoved.length && !rows.size) continue;
    tables.push([name, [...rows].sort((p, q) => p - q), added.sort((p, q) => p - q), removed.sort((p, q) => p - q), [...cols].sort(), colsAdded, colsRemoved]);
  }
  if (!tables.length && !tablesAdded.length && !tablesRemoved.length) return null;
  return { key: JSON.stringify([tablesAdded, tablesRemoved, tables]) };
}
function normA(r: object): { key: string } {
  const x = r as U.ArraysChanges;
  const tables = [...x.tables].sort(([p], [q]) => (p < q ? -1 : 1)).map(([n, t]) => [n, [...t.rows], [...t.added], [...t.removed], [...t.columns], [...t.columnsAdded], [...t.columnsRemoved]]);
  return { key: JSON.stringify([[...x.tablesAdded], [...x.tablesRemoved], tables]) };
}

/** 照影子造一张表的初始数据（loadTable / addTable 用），同时登记影子。 */
function makeTable(h: ArraysH, name: string, rnd: () => number): { rows: number; cols: U.ColumnInit[]; st: STab } {
  const rows = Math.floor(rnd() * 5), cols: U.ColumnInit[] = [], st: STab = { uid: ++h.next, alive: new Set(Array.from({ length: rows }, (_, i) => i)), end: rows, cols: [] };
  const names = ["p", "q", "r", "s"].filter(() => rnd() < 0.6);
  for (const cn of names) {
    const spec = randSpec(cn, rnd), w = W(spec);
    const data = Array.from({ length: rows * w }, () => randVal(spec.type, rnd));
    const has = spec.optional && rnd() < 0.7 ? Array.from({ length: rows }, () => (rnd() < 0.6 ? 1 : 0)) : undefined;
    if (has) for (let r = 0; r < rows; r++) if (!has[r]) data.fill(0, r * w, r * w + w);   // 「没有」的格是 0
    cols.push({ spec, data, ...(has ? { has } : {}) });
    const vals = new Map<number, number[]>(), hm = new Map<number, number>();
    for (let r = 0; r < rows; r++) { vals.set(r, data.slice(r * w, r * w + w)); hm.set(r, has ? has[r] : 1); }
    st.cols.push({ uid: -1, spec, vals, has: hm });
  }
  return { rows, cols, st };
}
function register(h: ArraysH, name: string, st: STab): void {
  const t = h.a.table(name)!;
  h.tabUid.set(t, st.uid);
  for (const spec of t.columns()) { const c = st.cols.find((x) => x.spec.name === spec.name)!; c.uid = ++h.next; h.colUid.set(spec, c.uid); c.spec = spec; }
  h.shadow.set(name, st);
}

export function arraysSubject(name: string): Subject<ArraysH> {
  return {
    name,
    make: (wp, rnd) => {
      const h: ArraysH = { a: new U.Arrays(wp, name, { devChecks: true }), shadow: new Map(), tabUid: new WeakMap(), colUid: new WeakMap(), next: 0 };
      const { rows, cols, st } = makeTable(h, "t1", rnd);
      h.a.loadTable("t1", rows, cols);
      register(h, "t1", st);
      return h;
    },
    write: (h, pass, rnd) => writeOne(h, pass, rnd),
    snap: photoA,
    shadow: photoS,
    restore: restoreS,
    beforeCommit: compactShadow,
    diff: expected,
    norm: normA,
  };
}

function compactShadow(h: ArraysH): void {
  for (const [name, t] of h.shadow) {
    const L = t.alive.size, holes: number[] = [];
    for (let r = 0; r < L; r++) if (!t.alive.has(r)) holes.push(r);
    const movers = [...t.alive].filter((r) => r >= L).sort((x, y) => y - x);
    holes.forEach((hole, i) => {
      const m = movers[i];
      for (const c of t.cols) { c.vals.set(hole, c.vals.get(m)!); c.has.set(hole, c.has.get(m)!); c.vals.delete(m); c.has.delete(m); }
      t.alive.add(hole); t.alive.delete(m);
      for (const u of h.shadow.values()) for (const c of u.cols) if (c.spec.type === "index" && c.spec.of === name) for (const r of u.alive) if (c.has.get(r) === 1) c.vals.set(r, c.vals.get(r)!.map((v) => (v === m ? hole : v)));
    });
    t.end = L;
  }
}

function expectThrow(f: () => void, what: string): "threw" {
  try { f(); } catch { return "threw"; }
  throw new Error(`${what} should have thrown`);
}

function writeOne(h: ArraysH, pass: U.WritePass, rnd: () => number): "ok" | "threw" {
  const r = rnd();
  const names = [...h.shadow.keys()];
  if (r < 0.06 && names.length < 3) {
    const name = pick(["t1", "t2", "t3"].filter((n) => !h.shadow.has(n)), rnd);
    const { rows, cols, st } = makeTable(h, name, rnd);
    h.a.addTable(pass, name, rows, cols);
    register(h, name, st);
    // 影子的表次序跟着组件：加的接在最后
    return "ok";
  }
  if (r < 0.09 && names.length) { const name = pick(names, rnd); h.a.removeTable(pass, name); h.shadow.delete(name); return "ok"; }
  if (!names.length) return expectThrow(() => h.a.removeTable(pass, "t1"), "removeTable of a missing table");
  const name = pick(names, rnd), t = h.a.table(name)!, st = h.shadow.get(name)!;
  const alive = [...st.alive].sort((x, y) => x - y);
  const q = rnd();
  if (q < 0.2) {
    const k = Math.floor(rnd() * 4);
    // 先照影子算给哪几行：从 end 往后发，不找洞（第五十七刀）
    const want = Array.from({ length: k }, (_, i) => st.end + i);
    // 第二十六刀：不可空的列一律跟着新行给值；可空的列随机给（给 = 有值）或不给（= 空着）；偶尔故意漏一列不可空的 = 当场抛、什么都没变
    const values: Record<string, number[]> = {};
    for (const c of st.cols) if (!c.spec.optional || rnd() < 0.5) values[c.spec.name] = Array.from({ length: k * W(c.spec) }, () => randVal(c.spec.type, rnd));
    const must = st.cols.filter((c) => !c.spec.optional);
    if (k > 0 && must.length && rnd() < 0.08) { const drop = pick(must, rnd).spec.name; const v2 = { ...values }; delete v2[drop]; return expectThrow(() => t.addRows(pass, k, v2), "addRows without a column that is not optional"); }
    const got = t.addRows(pass, k, values);
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`addRows(${k}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    st.end += got.length;
    got.forEach((x, i) => { st.alive.add(x); for (const c of st.cols) { const w = W(c.spec), v = values[c.spec.name]; c.vals.set(x, v ? v.slice(i * w, i * w + w) : new Array(w).fill(0)); c.has.set(x, v ? 1 : 0); } });
    return "ok";
  }
  if (q < 0.32) {
    if (rnd() < 0.15) return expectThrow(() => t.removeRows(pass, alive.length ? [alive[0], alive[0]] : [99]), "removeRows twice / dead");
    const rs = alive.filter(() => rnd() < 0.35);
    t.removeRows(pass, rs);
    for (const x of rs) st.alive.delete(x);   // 号不让出来，end 不动
    return "ok";
  }
  if (q < 0.4) {
    if (st.cols.length >= 4) { const c = pick(st.cols, rnd); t.removeColumn(pass, c.spec.name); st.cols = st.cols.filter((x) => x !== c); return "ok"; }
    const cn = pick(["p", "q", "r", "s"].filter((n) => !st.cols.some((c) => c.spec.name === n)), rnd);
    if (rnd() < 0.1) return expectThrow(() => t.addColumn(pass, { name: cn, type: "bool", width: 2 }), "bool width 2");
    const spec = randSpec(cn, rnd), w = W(spec), end = t.end;
    const data = rnd() < 0.5 ? Array.from({ length: end * w }, () => randVal(spec.type, rnd)) : undefined;
    if (!data && !spec.optional && end > 0) return expectThrow(() => t.addColumn(pass, spec), "addColumn without data on a table with rows");   // 第二十六刀：没有默认数
    t.addColumn(pass, spec, data);
    const real = t.columns().find((s) => s.name === cn)!;
    const c: SCol = { uid: ++h.next, spec: real, vals: new Map(), has: new Map() };
    h.colUid.set(real, c.uid);
    for (const x of st.alive) { c.vals.set(x, data ? data.slice(x * w, x * w + w) : new Array(w).fill(0)); c.has.set(x, spec.optional ? (data ? 1 : 0) : 1); }
    st.cols.push(c);
    return "ok";
  }
  if (q < 0.48 && st.cols.length) { const c = pick(st.cols, rnd); t.removeColumn(pass, c.spec.name); st.cols = st.cols.filter((x) => x !== c); return "ok"; }
  if (!st.cols.length || !alive.length) return expectThrow(() => t.set(pass, "nope", [0], [0]), "set on a missing column");
  const c = pick(st.cols, rnd), w = W(c.spec);
  // 成批直接改（大刀第四刀第 1 节）：声明几行、直接写进整列；有时声明了不改，有时写回原值
  if (q < 0.54 && isFloat(c.spec.type)) {
    const ok = alive.filter((x) => c.has.get(x) === 1);
    if (!ok.length || rnd() < 0.1) return expectThrow(() => t.touch(pass, c.spec.name, alive.length ? [alive.find((x) => c.has.get(x) !== 1) ?? endOf(st) + 3] : [0]), "touch a dead / none row");
    const rs = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(ok, rnd));
    const v = t.touch(pass, c.spec.name, rs);
    for (const x of v.rows) {
      if (rnd() < 0.3) continue;
      const nv = rnd() < 0.2 ? c.vals.get(x)!.slice() : Array.from({ length: w }, () => randVal("genericFloat", rnd));
      for (let j = 0; j < w; j++) v.data[x * w + j] = nv[j];
      c.vals.set(x, nv);
    }
    return "ok";
  }
  if (q < 0.54 && !isFloat(c.spec.type)) return expectThrow(() => t.touch(pass, c.spec.name, [alive[0]]), "touch a column that is not f64");
  if (q < 0.6 && c.spec.optional) {
    const rs = alive.filter(() => rnd() < 0.5), on = rnd() < 0.5;
    // 第二十六刀：setHas 只许 false；从「没有」变成「有」只有 set 写值这一条路（这里照影子写回原来的数：没有的是 0、有的不动）
    if (on && rnd() < 0.2) return expectThrow(() => t.setHas(pass, c.spec.name, rs, true), "setHas true");
    if (on) t.set(pass, c.spec.name, rs, rs.flatMap((x) => c.vals.get(x)!));
    else t.setHas(pass, c.spec.name, rs, false);
    for (const x of rs) { c.has.set(x, on ? 1 : 0); if (!on) c.vals.set(x, new Array(w).fill(0)); }
    return "ok";
  }
  if (q < 0.64) {
    const pickBad = rnd();
    if (pickBad < 0.3) return expectThrow(() => t.set(pass, c.spec.name, [endOf(st) + 2], new Array(w).fill(0)), "set on a dead row");
    if (pickBad < 0.6) return expectThrow(() => t.set(pass, c.spec.name, [alive[0]], [pick(BAD[c.spec.type], rnd), ...new Array(w - 1).fill(0)]), "set a bad value");
    if (!c.spec.optional) return expectThrow(() => t.setHas(pass, c.spec.name, [alive[0]], false), "setHas on a column that is not optional");
    return expectThrow(() => t.set(pass, c.spec.name, [alive[0]], new Array(w + 1).fill(0)), "set with the wrong number of values");
  }
  // 换一批格子（同一行可以出现两次，后面的算数）
  const rs = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(alive, rnd));
  const vals = rs.flatMap(() => Array.from({ length: w }, () => randVal(c.spec.type, rnd)));
  t.set(pass, c.spec.name, rs, vals);
  rs.forEach((x, i) => { c.vals.set(x, vals.slice(i * w, i * w + w)); c.has.set(x, 1); });
  return "ok";
}
