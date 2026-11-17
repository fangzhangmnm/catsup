// test/tables-random.ts —— 底座表和令牌的随机那一段（第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第八节：单独的一段，不算标准测试；每次只花几秒，种子每次新抽一个并打印，
// 靠很多次运行攒覆盖率；种子不从本机的钟来（这台机器的钟会被往回拨）。每次跑完标准测试、要提交之前顺手跑一次。
// 红了：拿打印出来的种子重放，把种子和缩到最短的那串操作报统筹（由统筹决定加不加进攻击清单；小弟不自己加、不先修）。
//
//   node test/tables-random.ts                      新抽种子，跑约 3 秒
//   node test/tables-random.ts --seconds=10
//   node test/tables-random.ts --seed=123456789 --case=17   重放那一个案子（再缩一次）
//
// 每一个案子：攻击清单的准备（SETUP）→ 随机一串操作（按现在的样子挑：加行、删行、改格、成批改、加列删列、退回、落定、取消、撤销、重做，
// 也故意给不合的值、指没活着的行）→ 没关的那一步取消 → 全部撤销、全部重做逐格比。每一步之后查：
//   ① 自检干净（开着的那一步里允许 dangling-ref / nan：那是落定时会被拒的样子；没有一步开着时必须干净）
//   ② 抛了的操作表一格没变；抛的不许是 TypeError / RangeError / ReferenceError（那是程序自己的毛病，不是拒绝）
//   ③ 新行用最靠前的空位（死了 ∧ 没人指着）
//   ④ 退回、取消之后 = 这一步开始时；落定没进栈 = 这一步开始时；撤销 / 重做之后 = 时间线上那个位置记下的样子

import { CommitRefusedError, type ColumnDecl, type Table } from "../lib/tables/index.ts";
import { Ctx, RunnerError, describeIssue, firstDiff, snapshot, undoRedoAll, type AttackOp } from "./tables/attack-runner.ts";
import { G, SETUP } from "./tables/attacks.ts";

type RandOp = AttackOp | { do: "bulkAdd"; table: string; n: number } | { do: "bulkDelete"; table: string; every: number; from: number };

// ───────────── 种子和随机数 ─────────────

function freshSeed(): number { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
function mix32(x: number): number { x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return (x ^ (x >>> 16)) >>> 0; }
function caseSeed(master: number, k: number): number { return mix32((master ^ Math.imul(k + 1, 0x9e3779b9)) >>> 0); }
class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(xs: readonly T[]): T { return xs[this.int(xs.length)]; }
  weighted<T extends string>(w: Record<T, number>): T {
    const ks = Object.keys(w) as T[];
    let sum = 0; for (const k of ks) sum += w[k];
    let x = this.next() * sum;
    for (const k of ks) { x -= w[k]; if (x < 0) return k; }
    return ks[ks.length - 1];
  }
}

// ───────────── 按现在的样子挑一步 ─────────────

const P = "points", E = "entities";
const TEXTS = ["", "a", "点", "🐱 猫", "一段长一点的文字", "é"];
const EXTRA_COLS: readonly ColumnDecl[] = [
  { name: "x1", type: "f64", fill: 0.5 }, { name: "x2", type: "i32", optional: true }, { name: "x3", type: "text" },
  { name: "x4", type: "f64", width: 2, optional: true }, { name: "x5", type: "u8", fill: 9 }, { name: "x6", type: "ints" },
  { name: "x7", type: "bool" }, { name: "r1", type: "i32", ref: "points", optional: true },
];

interface GenState { guid: number; views: string[]; viewN: number }

function aliveRows(t: Table): number[] { const out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; }
function someRow(rng: Rng, t: Table): number {
  const a = aliveRows(t);
  if (a.length && rng.chance(0.85)) return rng.pick(a);
  return rng.int(t.end + 3) - (rng.chance(0.05) ? 5 : 0);
}
function num(rng: Rng, d: ColumnDecl, bad: boolean, target: Table | null): number {
  if (d.ref) {
    if (bad || !target) return rng.pick([-1, 9999, target ? target.end + 1 : 7]);
    const a = aliveRows(target);
    return a.length ? rng.pick(a) : 0;
  }
  switch (d.type) {
    case "f64": return bad ? rng.pick([NaN, Infinity, -Infinity]) : rng.pick([0, -0, 1, -2.5, 0.1, 1e-300, 123456.789, rng.next() * 10]);
    case "i32": return bad ? rng.pick([2 ** 31, -(2 ** 31) - 1, 1.5, NaN]) : rng.pick([0, 1, -1, 7, 2147483647, -2147483648, rng.int(100) - 50]);
    case "u8": return bad ? rng.pick([256, -1, 2.5]) : rng.int(256);
    case "bool": return bad ? rng.pick([2, -1, 0.5]) : rng.int(2);
    default: return 0;
  }
}
function value(rng: Rng, d: ColumnDecl, target: Table | null): unknown {
  const bad = rng.chance(0.06);
  if (d.optional && rng.chance(0.15)) return null;
  switch (d.type) {
    case "text": return bad ? rng.pick(["ab\uD800", "\uDC00x"]) : rng.pick(TEXTS);
    case "ints": { if (bad) return [1.5]; const n = rng.int(5); const out: number[] = []; for (let i = 0; i < n; i++) out.push(rng.int(20) - 5); return out; }
    case "guid": return bad ? "not-a-guid" : null;   // 由调用的一方换成新的 GUID
    default: {
      const w = d.width ?? 1;
      if (w === 1) return num(rng, d, bad, target);
      const out: number[] = []; for (let k = 0; k < w; k++) out.push(num(rng, d, bad && k === 0, target)); return out;
    }
  }
}

function genOp(ctx: Ctx, rng: Rng, st: GenState, refused: boolean, pos0: number): RandOp {
  const d = ctx.doc;
  if (!d.openStep) {
    const k = rng.weighted({ begin: 70, undo: d.timeline.position > pos0 ? 18 : 0, redo: d.timeline.canRedo() ? 12 : 0 });
    if (k === "begin") { st.views = []; return { do: "begin", command: "rand" }; }
    return { do: k };
  }
  if (refused && rng.chance(0.75)) return { do: "cancel" };
  const tName = rng.chance(0.65) ? P : E;
  const t = ctx.table({ table: tName });
  const decls = t.columns;
  const k = rng.weighted({
    add: 18, set: 26, setMany: 6, del: 10, touch: 6, write: st.views.length ? 10 : 0, addColumn: 3, removeColumn: 2,
    rewind: 4, commit: 9, cancel: 3, bulkAdd: 0.8, bulkDelete: 0.6,
  });
  switch (k) {
    case "add": {
      const values: Record<string, unknown> = {};
      for (const c of decls) {
        if (c.name === "absent") { if (rng.chance(0.05)) values.absent = 1; continue; }
        if (c.type === "guid") { const v = value(rng, c, null); values[c.name] = v === null ? G(st.guid++) : v; continue; }
        if (rng.chance(0.4)) values[c.name] = value(rng, c, c.ref ? ctx.table({ table: c.ref }) : null);
      }
      if (rng.chance(0.03)) values.nope = 1;
      return { do: "add", table: tName, as: "_last", values: values as Record<string, never> };
    }
    case "set": {
      const c = rng.pick(decls);
      if (c.type === "guid" && rng.chance(0.7)) return { do: "set", table: tName, column: c.name, row: someRow(rng, t), value: G(st.guid++) };
      const v = c.name === "absent" ? rng.int(2) : value(rng, c, c.ref ? ctx.table({ table: c.ref }) : null);
      return { do: "set", table: tName, column: c.name, row: someRow(rng, t), value: v as never };
    }
    case "setMany": {
      const nums = decls.filter((c) => ["f64", "i32", "u8", "bool"].includes(c.type) && c.name !== "absent");
      if (!nums.length) return { do: "rewind" };
      const c = rng.pick(nums), n = 1 + rng.int(4), rows: number[] = [], values: number[] = [];
      const tgt = c.ref ? ctx.table({ table: c.ref }) : null;
      for (let i = 0; i < n; i++) { rows.push(someRow(rng, t)); for (let kk = 0; kk < (c.width ?? 1); kk++) values.push(num(rng, c, rng.chance(0.05), tgt)); }
      return { do: "setMany", table: tName, column: c.name, rows, values };
    }
    case "del": return { do: "delete", table: tName, row: someRow(rng, t) };
    case "touch": {
      const f64 = decls.filter((c) => c.type === "f64");
      const c = f64.length && rng.chance(0.95) ? rng.pick(f64) : rng.pick(decls);
      const n = 1 + rng.int(4), rows: number[] = [];
      for (let i = 0; i < n; i++) rows.push(someRow(rng, t));
      const as = `v${st.viewN++}`;
      st.views.push(as);
      return { do: "touch", table: tName, column: c.name, rows, as };
    }
    case "write": {
      const as = rng.pick(st.views), x = ctx.views.get(as);
      if (!x) return { do: "write", view: as, row: 0, values: [0] };
      const w = x.v.width;
      const row = x.v.rows.length && rng.chance(0.9) ? rng.pick([...x.v.rows]) : rng.int(t.end + 2);
      const values: number[] = [];
      for (let kk = 0; kk < w; kk++) values.push(rng.chance(0.04) ? NaN : rng.pick([0, -0, 1, 2.5, -7, rng.next()]));
      return { do: "write", view: as, row, values };
    }
    case "addColumn": return { do: "addColumn", table: tName, decl: rng.pick(EXTRA_COLS) };
    case "removeColumn": return { do: "removeColumn", table: tName, column: rng.pick(decls).name };
    case "bulkAdd": return { do: "bulkAdd", table: tName, n: 20 + rng.int(rng.chance(0.3) ? 1500 : 80) };
    case "bulkDelete": return { do: "bulkDelete", table: tName, every: 1 + rng.int(4), from: rng.int(3) };
    default: return { do: k };
  }
}

// ───────────── 跑一步 + 查 ─────────────

interface Model { pos0: number; s0: string[]; states: Map<number, string[]>; stepStart: string[] | null; refused: boolean; guid: number }

function lowestFree(t: Table): number { let r = 0; while (t.alive(r) || t.refCount(r) > 0) r++; return r; }
const BUILTIN = (e: unknown): boolean => e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError || e instanceof SyntaxError;

function execRand(ctx: Ctx, op: RandOp, m: Model): void {
  if (op.do === "bulkAdd") {
    const t = ctx.table({ table: op.table }), isE = op.table === E;
    for (let i = 0; i < op.n; i++) {
      const want = lowestFree(t);
      const r = t.addRow(ctx.step, isE ? { guid: G(1_000_000 + m.guid++), name: "" } : {});
      if (r !== want) throw new OracleError("lowest-free", `bulk add #${i} got row ${r}, the lowest free slot is ${want}`);
    }
    return;
  }
  if (op.do === "bulkDelete") {
    const t = ctx.table({ table: op.table });
    const rows = aliveRows(t);
    for (let i = op.from; i < rows.length; i += op.every) t.deleteRow(ctx.step, rows[i]);
    return;
  }
  ctx.exec(op);
}

class OracleError extends Error { readonly tag: string; constructor(tag: string, m: string) { super(m); this.tag = tag; } }
interface Red { tag: string; at: number; msg: string }

/** 跑一个案子的一串操作，每一步之后查。红 = 第一处不对；全对 = null。 */
function runCase(ops: readonly RandOp[], gen?: { rng: Rng; n: number; out: RandOp[] }): Red | null {
  const ctx = new Ctx();
  for (const op of SETUP) ctx.exec(op);
  const st: GenState = { guid: 100, views: [], viewN: 0 };
  const m: Model = { pos0: ctx.doc.timeline.position, s0: snapshot(ctx.doc), states: new Map(), stepStart: null, refused: false, guid: 0 };
  m.states.set(m.pos0, m.s0);
  const total = gen ? gen.n : ops.length;
  for (let i = 0; i < total; i++) {
    const op = gen ? genOp(ctx, gen.rng, st, m.refused, m.pos0) : ops[i];
    if (gen) gen.out.push(op);
    const red = applyOne(ctx, op, m, i);
    if (red) return red;
  }
  // 收尾：没关的那一步取消；全部撤销、全部重做
  if (ctx.doc.openStep) {
    const red = applyOne(ctx, { do: "cancel" }, m, total);
    if (red) return red;
    if (ctx.doc.openStep) return { tag: "cancel", at: total, msg: "the step is still open after cancel" };
  }
  const u = undoRedoAll(ctx, m.pos0, m.s0, "end");
  if (u) return { tag: "undo-all", at: total, msg: u };
  return null;
}

function applyOne(ctx: Ctx, op: RandOp, m: Model, i: number): Red | null {
  const d = ctx.doc, tl = d.timeline;
  if (op.do === "undo" && tl.position <= m.pos0) return null;   // 缩短时删掉前面几步，撤销可能够到准备那一步：跳过（准备不撤）
  const before = snapshot(d), posBefore = tl.position;
  const want = op.do === "add" ? lowestFree(ctx.table({ table: op.table })) : -1;
  let threw: unknown = null;
  try { execRand(ctx, op, m); } catch (e) { threw = e; }
  if (threw) {
    if (threw instanceof OracleError) return { tag: threw.tag, at: i, msg: threw.message };
    if (BUILTIN(threw)) return { tag: "builtin", at: i, msg: `${(threw as Error).name}: ${(threw as Error).message}` };
    const msg = threw instanceof Error ? threw.message : String(threw);
    if (msg.includes("unrecorded write")) return { tag: "unrecorded", at: i, msg };
    if (op.do === "bulkDelete" || op.do === "bulkAdd") {
      // 成批里第几个抛了：前面的写留在开着的那一步里（它们是一个一个的写），不要求表不变；只要那一步还能取消回去。
    } else if (!(threw instanceof RunnerError)) {
      const diff = firstDiff(before, snapshot(d));
      if (diff) return { tag: "untouched", at: i, msg: `threw "${msg}" but the tables changed: ${diff}` };
    }
    if (threw instanceof CommitRefusedError) m.refused = true;
  } else {
    switch (op.do) {
      case "begin": m.stepStart = before; m.refused = false; break;
      case "add": {
        const got = ctx.rows.get("_last");
        if (got !== want) return { tag: "lowest-free", at: i, msg: `new row ${got}, the lowest free slot was ${want}` };
        break;
      }
      case "rewind": { const diff = firstDiff(m.stepStart!, snapshot(d)); if (diff) return { tag: "rewind", at: i, msg: `after rewind, not the step's start: ${diff}` }; break; }
      case "cancel": {
        const diff = firstDiff(m.stepStart!, snapshot(d)); if (diff) return { tag: "cancel", at: i, msg: `after cancel, not the step's start: ${diff}` };
        m.stepStart = null; m.refused = false; break;
      }
      case "commit": {
        const now = snapshot(d);
        if (tl.position === posBefore) {
          const diff = firstDiff(m.stepStart!, now);
          if (diff) return { tag: "commit-noop", at: i, msg: `commit pushed no step but the tables differ from the step's start: ${diff}` };
        } else {
          for (const k of [...m.states.keys()]) if (k >= tl.position) m.states.delete(k);
          m.states.set(tl.position, now);
        }
        m.stepStart = null; break;
      }
      case "undo": case "redo": {
        const s = m.states.get(tl.position);
        if (s) { const diff = firstDiff(s, snapshot(d)); if (diff) return { tag: op.do, at: i, msg: `after ${op.do} to position ${tl.position}: ${diff}` }; }
        break;
      }
    }
  }
  const issues = d.selfCheck();
  const allowed = d.openStep ? issues.filter((x) => x.code !== "dangling-ref" && x.code !== "nan") : issues;
  if (allowed.length) return { tag: "selfcheck", at: i, msg: allowed.slice(0, 4).map(describeIssue).join("; ") };
  return null;
}

// ───────────── 缩短 ─────────────

function shrink(ops: RandOp[], tag: string, budgetMs: number): RandOp[] {
  const t0 = performance.now();
  const stillRed = (xs: RandOp[]) => { const r = runCase(xs); return !!r && r.tag === tag; };
  let cur = ops.slice(0, (runCase(ops)?.at ?? ops.length) + 1);
  let n = 2;
  while (cur.length >= 2 && performance.now() - t0 < budgetMs) {
    const size = Math.ceil(cur.length / n);
    let cut = false;
    for (let s = 0; s < cur.length; s += size) {
      const cand = cur.slice(0, s).concat(cur.slice(s + size));
      if (stillRed(cand)) { cur = cand; n = Math.max(n - 1, 2); cut = true; break; }
    }
    if (!cut) { if (size === 1) break; n = Math.min(cur.length, n * 2); }
  }
  return cur;
}

function show(op: RandOp): string {
  return JSON.stringify(op, (_k, v) => (typeof v === "number" && (!Number.isFinite(v) || Object.is(v, -0)) ? `#${Object.is(v, -0) ? "-0" : String(v)}#` : v)).replace(/"#(.*?)#"/g, "$1");
}

// ───────────── 主程序 ─────────────

const argv = (globalThis as unknown as { process: { argv: string[]; exitCode?: number } }).process;
const opt = (n: string): string | undefined => argv.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const master = opt("seed") !== undefined ? Number(opt("seed")) >>> 0 : freshSeed();
const only = opt("case") !== undefined ? Number(opt("case")) : null;
const seconds = Number(opt("seconds") ?? 3);

console.log(`tables-random: seed ${master}${only !== null ? ` case ${only}` : ""}（重放：node test/tables-random.ts --seed=${master} --case=<案子号>）`);
const t0 = performance.now();
let cases = 0, opsRun = 0;
let red: { k: number; r: Red; ops: RandOp[] } | null = null;
for (let k = only ?? 0; ; k++) {
  if (only === null && performance.now() - t0 > seconds * 1000) break;
  if (only !== null && k > only) break;
  const rng = new Rng(caseSeed(master, k));
  const n = 20 + rng.int(rng.chance(0.2) ? 600 : 180);
  const out: RandOp[] = [];
  const r = runCase([], { rng, n, out });
  cases++; opsRun += out.length;
  if (r) { red = { k, r, ops: out }; break; }
}
const secs = ((performance.now() - t0) / 1000).toFixed(1);
if (!red) {
  console.log(`tables-random: 绿 · ${cases} 个案子 · ${opsRun} 步 · ${secs} 秒`);
} else {
  console.log(`tables-random: 红 · seed ${master} case ${red.k} · 第 ${red.r.at} 步 · [${red.r.tag}] ${red.r.msg}`);
  const short = shrink(red.ops, red.r.tag, 20000);
  const again = runCase(short);
  console.log(`缩到 ${short.length} 步（准备 = 攻击清单的 SETUP）：[${again?.tag}] ${again?.msg}`);
  for (const op of short) console.log(`  ${show(op)},`);
  argv.exitCode = 1;
}
