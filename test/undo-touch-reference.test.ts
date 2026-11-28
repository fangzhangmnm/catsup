// test/undo-touch-reference.test.ts —— 大刀第二十五刀：成批直接改（touch）写紧之后，交出去的东西和最笨的参照逐样一样。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十五刀第 1 段）。只经 lib/undo/index.ts。
// 参照 = 纯 JS 的影子：每张表每一行活不活、每一列每一格的数和「有没有」，整份拍照。
//   视图的 rows = 照给的先后、留第一次出现的；changes() = 两张照片逐格比（两边都活着、有一格不一样 = rows；活不活换了 = added / removed）；
//   回到记号 / 取消 / 撤销 / 重做 = 换回那一张照片。不经表的账、不经 diff，所以表那边怎么写紧都不会两边一起错。
// 随机写：touch 的行号有升序的、乱序的、带重复的、稀疏的、整张活行（连着的段被死行隔开）、空的；夹着 set、setHas、加行、删行、
//   立记号、回到记号、发布、落定、取消、撤销、重做；拿着的视图在 set / 删行之后接着写。每一下之后整张表的样子也和影子比。
// 第五十七刀（edited 2026-11-27 by Claude Opus 5.5）：影子的活不活改成三种值（0 没发过 / 1 活 / 2 死），end = 最后一个不是 0 的之后；
//   删行 = 2、号不让；这一步什么都没留下就落定 = 这一步发的号收回（开头 0、现在 2 的回到 0）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

const J = (v: unknown) => JSON.stringify(v);
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface MCol { w: number; opt: boolean; i32: boolean; d: number[]; h: number[] }
interface MTab { alive: number[]; cols: Record<string, MCol> }
type MS = Record<string, MTab>;
const clone = (s: MS): MS => structuredClone(s);
const aliveRows = (t: MTab) => t.alive.flatMap((x, r) => (x === 1 ? [r] : []));
const endOf = (t: MTab) => { for (let r = t.alive.length - 1; r >= 0; r--) if (t.alive[r]) return r + 1; return 0; };
function grow(t: MTab, r: number): void {
  while (t.alive.length <= r) t.alive.push(0);
  for (const c of Object.values(t.cols)) { while (c.d.length < (r + 1) * c.w) c.d.push(0); while (c.h.length <= r) c.h.push(0); }
}
/** 落定时的填洞：洞（号小于活行数的死行，从小到大）拿末尾的活行（从大到小）填上；活行数之后的号都回到没发过。 */
function compactModel(s: MS): void {
  for (const t of Object.values(s)) {
    const L = t.alive.filter((x) => x === 1).length, holes: number[] = [], movers: number[] = [];
    for (let r = 0; r < L; r++) if (t.alive[r] !== 1) holes.push(r);
    for (let r = t.alive.length - 1; r >= L; r--) if (t.alive[r] === 1) movers.push(r);
    holes.forEach((h, i) => {
      const m = movers[i];
      for (const c of Object.values(t.cols)) { for (let j = 0; j < c.w; j++) { c.d[h * c.w + j] = c.d[m * c.w + j]; c.d[m * c.w + j] = 0; } c.h[h] = c.h[m]; c.h[m] = 0; }
      t.alive[h] = 1;
    });
    for (let r = L; r < t.alive.length; r++) t.alive[r] = 0;
  }
}
const hasOf = (c: MCol, r: number) => (c.opt ? (c.h[r] ?? 0) : 1);
function cellDiffers(cb: MCol, cn: MCol, r: number): boolean {
  const hb = hasOf(cb, r), hn = hasOf(cn, r);
  if (hb === 0 && hn === 0) return false;
  if (hb !== hn) return true;
  for (let j = 0; j < cb.w; j++) if ((cb.d[r * cb.w + j] ?? 0) !== (cn.d[r * cn.w + j] ?? 0)) return true;
  return false;
}
/** 参照的 changes：两张照片逐格比。没有不一样 = null。 */
function modelDiff(before: MS, now: MS): unknown {
  const tables: [string, unknown][] = [];
  for (const name of Object.keys(now).sort()) {
    const b = before[name], n = now[name], rows: number[] = [], added: number[] = [], removed: number[] = [], cols = new Set<string>();
    const len = Math.max(b.alive.length, n.alive.length);
    for (let r = 0; r < len; r++) {
      const ab = (b.alive[r] ?? 0) === 1, an = (n.alive[r] ?? 0) === 1;
      if (ab && !an) removed.push(r);
      else if (!ab && an) added.push(r);
      else if (ab && an) {
        let any = false;
        for (const cn of Object.keys(n.cols)) if (cellDiffers(b.cols[cn], n.cols[cn], r)) { cols.add(cn); any = true; }
        if (any) rows.push(r);
      }
    }
    if (rows.length || added.length || removed.length) tables.push([name, { rows, added, removed, columns: [...cols].sort(), columnsAdded: [], columnsRemoved: [] }]);
  }
  return tables.length ? { tables, tablesAdded: [], tablesRemoved: [] } : null;
}
/** 表那边交出来的 changes 摆成同样的样子（表按名字排）。 */
function norm(c: U.ArraysChanges | null | undefined): unknown {
  if (!c) return null;
  const tables = [...c.tables].sort(([x], [y]) => (x < y ? -1 : 1)).map(([name, t]) => [name, { rows: [...t.rows], added: [...t.added], removed: [...t.removed], columns: [...t.columns], columnsAdded: [...t.columnsAdded], columnsRemoved: [...t.columnsRemoved] }]);
  return { tables, tablesAdded: [...c.tablesAdded], tablesRemoved: [...c.tablesRemoved] };
}
const rep = (c: U.Changes) => norm(c.reports.get("a") as U.ArraysChanges | undefined);
/** 整张表的样子：end、活着的行、每一列每个活行的数和「有没有」（死行里的数没有意义，不比）。 */
function lookModel(s: MS): string {
  return J(Object.keys(s).sort().map((name) => {
    const t = s[name], rows = aliveRows(t);
    return [name, endOf(t), rows, Object.keys(t.cols).sort().map((cn) => { const c = t.cols[cn]; return [cn, rows.map((r) => [hasOf(c, r), ...c.d.slice(r * c.w, (r + 1) * c.w).map((x) => x ?? 0)])]; })];
  }));
}
function lookReal(a: U.Arrays): string {
  return J([...a.names()].sort().map((name) => {
    const t = a.table(name)!, rows: number[] = [];
    for (let r = 0; r < t.end; r++) if (t.alive(r)) rows.push(r);
    return [name, t.end, rows, [...t.columns()].map((s) => s.name).sort().map((cn) => {
      const spec = t.columns().find((s) => s.name === cn)!, w = spec.width ?? 1, d = t.column(cn), h = t.has(cn);
      return [cn, rows.map((r) => [h ? h[r] : 1, ...Array.from({ length: w }, (_, j) => d[r * w + j])])];
    })];
  }));
}
const dedupe = (xs: readonly number[]) => { const seen = new Set<number>(), out: number[] = []; for (const x of xs) if (!seen.has(x)) { seen.add(x); out.push(x); } return out; };
const quarter = (rnd: () => number) => Math.round((rnd() * 20 - 10) * 4) / 4 || 0;

interface Stats { touch: Record<string, number>; held: number; compares: number; nonNull: number; undo: number; redo: number; commits: number }

function walk(seed: number, steps: number, st: Stats): void {
  const rnd = rng(seed), pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
  // t：p = f64 宽 3（touch），o = f64 optional（touch 有值的行），q = i32 宽 2（只 set）；u：p = f64
  const T0 = 30 + Math.floor(rnd() * 30), U0 = 8 + Math.floor(rnd() * 8);
  const model: MS = {
    t: { alive: Array(T0).fill(1), cols: {
      p: { w: 3, opt: false, i32: false, d: Array.from({ length: T0 * 3 }, () => quarter(rnd)), h: Array(T0).fill(1) },
      o: { w: 1, opt: true, i32: false, d: [], h: [] },
      q: { w: 2, opt: false, i32: true, d: Array.from({ length: T0 * 2 }, () => Math.floor(rnd() * 9) - 4), h: Array(T0).fill(1) },
    } },
    u: { alive: Array(U0).fill(1), cols: { p: { w: 1, opt: false, i32: false, d: Array.from({ length: U0 }, () => quarter(rnd)), h: Array(U0).fill(1) } } },
  };
  const o = model.t.cols.o;
  for (let r = 0; r < T0; r++) { o.h.push(rnd() < 0.7 ? 1 : 0); o.d.push(o.h[r] ? quarter(rnd) : 0); }
  a.loadTable("t", T0, [
    { spec: { name: "p", type: "f64", width: 3 }, data: model.t.cols.p.d },
    { spec: { name: "o", type: "f64", optional: true }, data: o.d, has: o.h },
    { spec: { name: "q", type: "i32", width: 2 }, data: model.t.cols.q.d },
  ]);
  a.loadTable("u", U0, [{ spec: { name: "p", type: "f64" }, data: model.u.cols.p.d }]);
  let cur = clone(model);
  const hist: MS[] = [clone(cur)];
  let cursor = 0;
  let stepStart = clone(cur), pubSnap = clone(cur), marks: MS[] = [];
  let s = wp.begin();
  let held: { view: U.TouchView; tab: string; col: string } | null = null;
  const check = (what: string, got: unknown, want: unknown) => { st.compares++; if (want !== null) st.nonNull++; eq(J(got), J(want), `种子 ${seed}：${what}`); };
  const same = (what: string) => eq(lookReal(a), lookModel(cur), `种子 ${seed}：${what} 之后表的样子`);
  const drop = () => { if (held) assert(!held.view.valid, `种子 ${seed}：视图该失效了`); held = null; };
  const writeView = (h: { view: U.TouchView; tab: string; col: string }) => {
    const c = cur[h.tab].cols[h.col], d = h.view.data, w = c.w;
    for (const r of h.view.rows) {
      if (!cur[h.tab].alive[r] || rnd() < 0.3) continue;   // 删掉了的行不写；有的行声明了不改
      for (let j = 0; j < w; j++) { const x = rnd() < 0.2 ? c.d[r * w + j] : quarter(rnd); d[r * w + j] = x; c.d[r * w + j] = x; }
    }
  };
  for (let k = 0; k < steps; k++) {
    const q = rnd();
    if (q < 0.3) {
      // touch
      const tab = rnd() < 0.8 ? "t" : "u", mt = cur[tab], col = tab === "u" ? "p" : rnd() < 0.7 ? "p" : "o";
      const ok = aliveRows(mt).filter((r) => hasOf(mt.cols[col], r));
      const kind = pick(["up", "shuffled", "dups", "sparse", "all", "empty"] as const);
      let rows: number[];
      if (kind === "empty" || !ok.length) rows = [];
      else if (kind === "all") rows = ok;
      else if (kind === "up") rows = ok.filter(() => rnd() < 0.5);
      else if (kind === "sparse") rows = ok.filter(() => rnd() < 0.12);
      else if (kind === "shuffled") { rows = ok.filter(() => rnd() < 0.6); for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; } }
      else rows = Array.from({ length: 1 + Math.floor(rnd() * ok.length * 1.5) }, () => pick(ok));
      st.touch[kind] = (st.touch[kind] ?? 0) + 1;
      const v = a.table(tab)!.touch(s.pass, col, rows);
      eq(J([...v.rows]), J(dedupe(rows)), `种子 ${seed}：视图的 rows（${kind}）`);
      assert(v.rows === v.rows, "每次读交回同一个数组");
      const h = { view: v, tab, col };
      writeView(h);
      if (held && held.tab !== tab) { /* 别的表的视图照旧有效 */ }
      held = rnd() < 0.5 ? h : held;
    } else if (q < 0.36 && held) {
      // 拿着的视图接着写（中间夹着 set / setHas / 删行都不让它失效）
      assert(held.view.valid, `种子 ${seed}：拿着的视图该还有效`);
      st.held++;
      writeView(held);
    } else if (q < 0.48) {
      // set
      const tab = rnd() < 0.8 ? "t" : "u", mt = cur[tab], col = tab === "u" ? "p" : pick(["p", "o", "q"]), c = mt.cols[col], al = aliveRows(mt);
      if (!al.length) continue;
      const rows = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => pick(al)), vals: number[] = [];
      for (const r of rows) for (let j = 0; j < c.w; j++) { const x = c.i32 ? Math.floor(rnd() * 9) - 4 : quarter(rnd); vals.push(x); c.d[r * c.w + j] = x; }
      for (const r of rows) c.h[r] = 1;
      a.table(tab)!.set(s.pass, col, rows, vals);
    } else if (q < 0.53) {
      // setHas
      const c = cur.t.cols.o, al = aliveRows(cur.t);
      if (!al.length) continue;
      const rows = al.filter(() => rnd() < 0.2), on = rnd() < 0.5;
      if (held && held.tab === "t" && held.col === "o" && !on) held = null;   // 关掉了还拿着的那几行不再写
      for (const r of rows) { if (!on) c.d[r] = 0; c.h[r] = on ? 1 : 0; }
      // 第二十六刀：setHas 只许 false；打开 = set 当前的数（「没有」的格是 0，和以前打开之后是 0 一样）
      if (on) a.table("t")!.set(s.pass, "o", rows, rows.map((r) => c.d[r]));
      else a.table("t")!.setHas(s.pass, "o", rows, false);
    } else if (q < 0.59) {
      // 加行
      const tab = rnd() < 0.8 ? "t" : "u", n = 1 + Math.floor(rnd() * 3), mt = cur[tab], vals: Record<string, number[]> = {};
      for (const [name, c] of Object.entries(mt.cols)) if (!c.opt) vals[name] = new Array(n * c.w).fill(0);   // 第二十六刀：不可空的列跟着新行给值
      const got = a.table(tab)!.addRows(s.pass, n, vals);
      for (const r of got) { grow(mt, r); mt.alive[r] = 1; for (const c of Object.values(mt.cols)) { for (let j = 0; j < c.w; j++) c.d[r * c.w + j] = 0; c.h[r] = c.opt ? 0 : 1; } }
      if (held && held.tab === tab) drop();
    } else if (q < 0.65) {
      // 删行
      const tab = rnd() < 0.8 ? "t" : "u", mt = cur[tab], rows = aliveRows(mt).filter(() => rnd() < 0.08);
      a.table(tab)!.removeRows(s.pass, rows);
      for (const r of rows) mt.alive[r] = 2;   // 号不让出来
    } else if (q < 0.7) {
      s.mark(); marks.push(clone(cur)); drop();
    } else if (q < 0.75) {
      const m = Math.floor(rnd() * (marks.length + 1));
      s.rewindTo(m);
      cur = clone(m === 0 ? stepStart : marks[m - 1]); marks = marks.slice(0, m); drop();
    } else if (q < 0.84) {
      check("flush 发布的", rep(s.flush()), modelDiff(pubSnap, cur));
      pubSnap = clone(cur); drop();
    } else if (q < 0.89) {
      check("这一步开头到现在（changed）", rep(s.changed()), modelDiff(stepStart, cur));
    } else if (q < 0.97) {
      // 落定（或取消），再撤销 / 重做几下，开新的一步
      if (rnd() < 0.8) {
        check("落定前的 changed", rep(s.changed()), modelDiff(stepStart, cur));
        compactModel(cur);   // 落定时表自己填洞（2026-11-28）：参照照同一条规矩先填
        const stepCh = modelDiff(stepStart, cur);
        check("落定发布的", rep(s.commit()), modelDiff(pubSnap, cur));
        st.commits++;
        if (stepCh !== null) { hist.length = cursor + 1; hist.push(clone(cur)); cursor++; }
        else for (const name of Object.keys(cur)) { const t = cur[name], b = stepStart[name]; t.alive.forEach((x, r) => { if (x === 2 && !(b?.alive[r] ?? 0)) t.alive[r] = 0; }); }
      } else {
        check("取消发布的", rep(s.cancel()), modelDiff(pubSnap, stepStart));
        cur = clone(stepStart);
      }
      pubSnap = clone(cur); drop(); marks = [];
      same("落定 / 取消");
      for (let n = Math.floor(rnd() * 3); n > 0; n--) {
        const dir = rnd() < 0.6 ? "undo" : "redo";
        eq(dir === "undo" ? wp.history.canUndo() : wp.history.canRedo(), dir === "undo" ? cursor > 0 : cursor < hist.length - 1, `种子 ${seed}：能不能${dir}`);
        const r = dir === "undo" ? wp.history.undo() : wp.history.redo();
        if (!r) continue;
        cursor += dir === "undo" ? -1 : 1;
        cur = clone(hist[cursor]);
        check(`${dir} 发布的`, rep(r.changes), modelDiff(pubSnap, cur));
        pubSnap = clone(cur);
        st[dir]++;
        same(dir);
      }
      s = wp.begin(); stepStart = clone(cur);
    }
    same(`第 ${k} 下`);
  }
  s.cancel();
}

describe("第二十五刀：成批直接改写紧之后和最笨的参照逐样一样", () => {
  it("随机写 24 组 × 300 下：视图的 rows、每次 changes()、撤销重做之后的值，全一样", () => {
    const st: Stats = { touch: {}, held: 0, compares: 0, nonNull: 0, undo: 0, redo: 0, commits: 0 };
    for (let seed = 1; seed <= 24; seed++) walk(seed, 300, st);
    for (const k of ["up", "shuffled", "dups", "sparse", "all", "empty"]) assert((st.touch[k] ?? 0) > 100, `${k} 的 touch 走到了 ${st.touch[k] ?? 0} 次`);
    assert(st.held > 100, `拿着的视图接着写 ${st.held} 次`);
    assert(st.nonNull > 1000 && st.compares > 1500, `比了 ${st.compares} 次 changes、其中有变的 ${st.nonNull} 次`);
    assert(st.undo > 50 && st.redo > 20 && st.commits > 200, `落定 ${st.commits}、撤销 ${st.undo}、重做 ${st.redo}`);
  });
});
