// test/undo-tables-random.ts —— 数据层 lib/undo-tables 的表和令牌：随机那一段（第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第八节：单独的一段，不算标准测试；每次只花几秒，种子每次新抽一个并打印，
// 靠很多次运行攒覆盖率；种子不从本机的钟来（这台机器的钟会被往回拨）。每次跑完标准测试、要提交之前顺手跑一次。
// 红了：拿打印出来的种子重放，把种子和缩到最短的那串操作报统筹（由统筹决定加不加进攻击清单；小弟不自己加、不先修）。
//
//   node test/undo-tables-random.ts                      新抽种子，跑约 3 秒
//   node test/undo-tables-random.ts --seconds=10
//   node test/undo-tables-random.ts --seed=123456789 --case=17   重放那一个案子（再缩一次）
//
// 每一个案子：攻击清单的准备（SETUP）→ 随机一串操作（按现在的样子挑：加行、删行、改格、成批改、加列删列、退回、落定、取消、撤销、重做，
// 也故意给不合的值、指没活着的行）→ 没关的那一步取消 → 全部撤销、全部重做逐格比。每一步之后查：
//   ① 自检干净（开着的那一步里允许 dangling-ref / nan：那是落定时会被拒的样子；没有一步开着时必须干净）
//   ② 抛了的操作表一格没变；抛的不许是 TypeError / RangeError / ReferenceError（那是程序自己的毛病，不是拒绝）
//   ③ 新行用最靠前的空位（死了 ∧ 没人指着）
//   ④ 退回、取消之后 = 这一步开始时；落定没进栈 = 这一步开始时；撤销 / 重做之后 = 时间线上那个位置记下的样子
// 刀 2 加（施工单第十四节第 4 条）：操作里多了撤销、重做、存盘点（记内容号）、「上层说这一步算数」的落定、翻到一半出错的撤销 / 重做；
// 四分之一的案子撤销栈配额很小（会丢步）。每一步之后还查：
//   ⑤ 跑法自动查的：每次发布的变动清单 = 前后逐格比的；变了的列计数变大；计数不倒退；说没改过 = 和存盘时逐格相等
//   ⑥ 改过了没有两头都对：模型记着每个位置的内容（进栈的步清单不空 = 新内容，空 = 和下面那一格一样），存盘记下那一格，现在的那一格 ≠ 存盘的 = 改过
//   ⑦ 翻到一半出错：表一格没变、游标没动、改过没有没变
// 第 3 集刀 2 第 ① 段（施工单第二十六节）加：自检里本来就整份比索引（笨办法从头数）；这里另外只用公开的读法对一遍三问：
//   ⑧ 每张被指着的表的每一行：referrers / referrersIn = 用 col / has / alive 从头算的（表照声明、栏照列的先后、行号从小到大），各组加起来 = refCount；
//      每一栏的 referrerIn = 那一组最小的一行，没有 = -1（第三十三节 QE-9）；
//      带 GUID 的表：活着的每一行 rowOf(它的 GUID) = 它自己，表里没有的 GUID = -1。edited by Claude Opus 5.5 2026-11-18

import { CommitRefusedError, DuplicateGuidError, StepFlipError, type ColumnDecl, type Doc, type Table } from "../lib/undo-tables/index.ts";
import { CheckFailed, Ctx, RunnerError, describeIssue, firstDiff, snapshot, undoRedoAll, type AttackOp } from "./undo-tables/attack-runner.ts";
import { G, SETUP } from "./undo-tables/attacks.ts";

type RandOp = AttackOp | { do: "bulkAdd"; table: string; n: number } | { do: "bulkDelete"; table: string; every: number; from: number }
  | { do: "faulty"; dir: "undo" | "redo"; nth: number };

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

function genOp(ctx: Ctx, rng: Rng, st: GenState, refused: boolean, floor: number): RandOp {
  const d = ctx.doc;
  if (!d.openStep) {
    const canU = d.timeline.position > floor, canR = d.timeline.canRedo();
    const k = rng.weighted({ begin: 70, undo: canU ? 18 : 0, redo: canR ? 12 : 0, save: 6, faultyUndo: canU ? 2 : 0, faultyRedo: canR ? 1.5 : 0 });
    if (k === "begin") { st.views = []; return { do: "begin", command: "rand" }; }
    if (k === "faultyUndo" || k === "faultyRedo") return { do: "faulty", dir: k === "faultyUndo" ? "undo" : "redo", nth: rng.int(3) };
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
        if (c.type === "guid") { const v = value(rng, c, null); values[c.name] = v === null ? G(st.guid++) : v; continue; }
        if (rng.chance(0.4)) values[c.name] = value(rng, c, c.ref ? ctx.table({ table: c.ref }) : null);
      }
      if (rng.chance(0.03)) values.nope = 1;
      return { do: "add", table: tName, as: "_last", values: values as Record<string, never> };
    }
    case "set": {
      const c = rng.pick(decls);
      if (c.type === "guid" && rng.chance(0.7)) return { do: "set", table: tName, column: c.name, row: someRow(rng, t), value: G(st.guid++) };
      const v = value(rng, c, c.ref ? ctx.table({ table: c.ref }) : null);
      return { do: "set", table: tName, column: c.name, row: someRow(rng, t), value: v as never };
    }
    case "setMany": {
      const nums = decls.filter((c) => ["f64", "i32", "u8", "bool"].includes(c.type));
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
    case "commit": return rng.chance(0.06) ? { do: "commit", counts: true } : { do: "commit" };
    default: return { do: k };
  }
}

// ───────────── 跑一步 + 查 ─────────────

/**
 * 模型。位置一律用「绝对位置」= 游标 + 被配额丢掉的步数（丢步不改绝对位置）。
 * keys = 每个绝对位置上的内容（模型自己的编号）；savedKey = 存盘时那一格的（没存过 = -1，永远对不上）。
 */
interface Model { pos0: number; s0: string[]; states: Map<number, string[]>; stepStart: string[] | null; refused: boolean; guid: number; keys: Map<number, number>; keySeq: number; savedKey: number }
const absPos = (ctx: Ctx): number => ctx.doc.timeline.position + ctx.doc.timeline.evictedSteps;
/** 撤销不许撤到准备那一步以下（准备不撤）：相对的下限。 */
const floorOf = (ctx: Ctx, m: Model): number => Math.max(0, m.pos0 - ctx.doc.timeline.evictedSteps);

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
  if (op.do === "faulty") {
    ctx.fault = { kind: op.dir, nth: op.nth };
    try { ctx.exec({ do: op.dir }); } finally { ctx.fault = null; }
    return;
  }
  ctx.exec(op);
}

/** 这一轮真的走到了几次（绿的时候打出来，看覆盖到了没有）。 */
const seen = { undo: 0, redo: 0, save: 0, flipRolledBack: 0, pushed: 0, notPushed: 0, evicted: 0, clean: 0, cleanAfterSave: 0, changesChecked: 0 };

class OracleError extends Error { readonly tag: string; constructor(tag: string, m: string) { super(m); this.tag = tag; } }
interface Red { tag: string; at: number; msg: string }
let lastEvicted = 0;

/** 跑一个案子的一串操作，每一步之后查。红 = 第一处不对；全对 = null。quota = 撤销栈配额（字节；不给 = 默认）。 */
function runCase(ops: readonly RandOp[], quota: number | undefined, probe: boolean, gen?: { rng: Rng; n: number; out: RandOp[] }): Red | null {
  const ctx = new Ctx({ quotaBytes: quota });
  ctx.probeMidStep = probe;                       // 一半的案子一步当中也问记号（第二段乙：问会铸新的，落定时要认得出来）
  for (const op of SETUP) ctx.exec(op);
  const st: GenState = { guid: 100, views: [], viewN: 0 };
  const m: Model = { pos0: absPos(ctx), s0: snapshot(ctx.doc), states: new Map(), stepStart: null, refused: false, guid: 0, keys: new Map(), keySeq: 1, savedKey: -1 };
  m.states.set(m.pos0, m.s0);
  m.keys.set(m.pos0, 0);
  const total = gen ? gen.n : ops.length;
  for (let i = 0; i < total; i++) {
    const op = gen ? genOp(ctx, gen.rng, st, m.refused, floorOf(ctx, m)) : ops[i];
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
  lastEvicted = ctx.doc.timeline.evictedSteps;
  const rel0 = m.pos0 - ctx.doc.timeline.evictedSteps;
  const u = rel0 >= 0 ? undoRedoAll(ctx, rel0, m.s0, "end") : undoRedoAll(ctx, 0, null, "end");
  if (u) return { tag: "undo-all", at: total, msg: u };
  return null;
}

function applyOne(ctx: Ctx, op: RandOp, m: Model, i: number): Red | null {
  const d = ctx.doc, tl = d.timeline;
  // 缩短时删掉前面几步，撤销可能够到准备那一步：跳过（准备不撤）
  if ((op.do === "undo" || (op.do === "faulty" && op.dir === "undo")) && tl.position <= floorOf(ctx, m)) return null;
  const before = snapshot(d), absBefore = absPos(ctx), posBefore = tl.position, dirtyBefore = d.isDirty();
  const want = op.do === "add" ? lowestFree(ctx.table({ table: op.table })) : -1;
  let threw: unknown = null;
  try { execRand(ctx, op, m); } catch (e) { threw = e; }
  if (threw) {
    if (threw instanceof OracleError || threw instanceof CheckFailed) return { tag: threw.tag, at: i, msg: threw.message };
    if (threw instanceof StepFlipError) {
      seen.flipRolledBack++;
      if (tl.position !== posBefore) return { tag: "flip-fault", at: i, msg: `${op.do} failed part way but the timeline moved ${posBefore} → ${tl.position}` };
      if (d.isDirty() !== dirtyBefore) return { tag: "flip-fault", at: i, msg: `${op.do} failed part way but isDirty changed` };
    }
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
        const now = snapshot(d), abs = absPos(ctx);
        if (abs === absBefore) {
          const diff = firstDiff(m.stepStart!, now);
          if (diff) return { tag: "commit-noop", at: i, msg: `commit pushed no step but the tables differ from the step's start: ${diff}` };
          seen.notPushed++;
        } else {
          seen.pushed++;
          if (abs !== absBefore + 1) return { tag: "timeline", at: i, msg: `commit moved the absolute position ${absBefore} → ${abs}` };
          for (const k of [...m.states.keys()]) if (k >= abs) m.states.delete(k);
          for (const k of [...m.keys.keys()]) if (k >= abs) m.keys.delete(k);
          m.states.set(abs, now);
          const ch = ctx.lastChanges!;
          const touched = ch.tables.size > 0 || ch.blocksAdded.length > 0 || ch.blocksRemoved.length > 0;
          m.keys.set(abs, touched ? m.keySeq++ : m.keys.get(abs - 1)!);
        }
        m.stepStart = null; break;
      }
      case "undo": case "redo": case "faulty": {
        if (op.do === "faulty") seen[op.dir]++; else seen[op.do]++;
        const abs = absPos(ctx);
        const s = m.states.get(abs);
        if (s) { const diff = firstDiff(s, snapshot(d)); if (diff) return { tag: op.do, at: i, msg: `after ${op.do} to position ${abs}: ${diff}` }; }
        break;
      }
      case "save": m.savedKey = m.keys.get(absPos(ctx))!; seen.save++; break;
    }
  }
  const inv = ctx.invariants();
  if (inv) return { tag: "invariant", at: i, msg: inv };
  if (!d.openStep) {
    const want = m.keys.get(absPos(ctx)) !== m.savedKey;
    if (d.isDirty() !== want) return { tag: "dirty", at: i, msg: `isDirty() = ${d.isDirty()}, the model says ${want} (position ${absPos(ctx)}, saved ${m.savedKey}, here ${m.keys.get(absPos(ctx))})` };
    if (!want) { seen.clean++; if (op.do !== "save") seen.cleanAfterSave++; }
  }
  if (["commit", "cancel", "rewind", "undo", "redo", "faulty"].includes(op.do) && !threw) seen.changesChecked++;
  const issues = d.selfCheck();
  const allowed = d.openStep ? issues.filter((x) => x.code !== "dangling-ref" && x.code !== "nan") : issues;
  if (allowed.length) return { tag: "selfcheck", at: i, msg: allowed.slice(0, 4).map(describeIssue).join("; ") };
  const ix = indexOracle(d);
  if (ix) return { tag: "index", at: i, msg: ix };
  return null;
}

/** ⑧ 三问对公开读法从头算的。不对 = 第一处的说明；对 = null。 */
function indexOracle(d: Doc): string | null {
  const ABSENT = "ffffffff-ffff-4fff-bfff-fffffffffffd";
  for (const p of d.blocks.values()) {
    for (const t of p.tables.values()) {
      // 从头算：谁指着 t 的哪一行（表照声明、栏照列的先后、行号从小到大——照这个次序走就是排好的）
      const want = new Map<number, { table: string; column: string; rows: number[] }[]>();
      const srcCols: [string, string][] = [];
      let top = t.end;
      for (const s of p.tables.values()) for (const c of s.columns) {
        if (c.ref !== t.name) continue;
        srcCols.push([s.name, c.name]);
        const v = s.col(c.name), has = c.optional ? s.has(c.name) : null;
        for (let r = 0; r < s.end; r++) {
          if (!s.alive(r) || (has && has[r] !== 1)) continue;
          const x = v[r];
          top = Math.max(top, x + 1);
          let gs = want.get(x);
          if (!gs) want.set(x, (gs = []));
          const last = gs[gs.length - 1];
          if (last && last.table === s.name && last.column === c.name) last.rows.push(r);
          else gs.push({ table: s.name, column: c.name, rows: [r] });
        }
      }
      for (let r = 0; r < top + 2; r++) {
        const got = t.referrers(r), w = want.get(r) ?? [];
        const a = JSON.stringify(got), b = JSON.stringify(w);
        if (a !== b) return `${p.id}/${t.name} row ${r}: referrers = ${a.slice(0, 200)}, from scratch = ${b.slice(0, 200)}`;
        let sum = 0;
        for (const g of got) {
          sum += g.rows.length;
          const one = JSON.stringify(t.referrersIn(r, g.table, g.column));
          if (one !== JSON.stringify(g.rows)) return `${p.id}/${t.name} row ${r}: referrersIn(${g.table}.${g.column}) = ${one}, referrers says ${JSON.stringify(g.rows)}`;
        }
        if (sum !== t.refCount(r)) return `${p.id}/${t.name} row ${r}: referrers add up to ${sum}, refCount = ${t.refCount(r)}`;
        // 只要一行（第三十三节 QE-9）：每一栏都问，没人指着 = -1（edited by Claude Opus 5.5 2026-11-18）
        for (const [st, sc] of srcCols) {
          const g = got.find((x) => x.table === st && x.column === sc), one = t.referrerIn(r, st, sc), w1 = g ? g.rows[0] : -1;
          if (one !== w1) return `${p.id}/${t.name} row ${r}: referrerIn(${st}.${sc}) = ${one}, smallest from referrers = ${w1}`;
          // 第三刀之二第七节第 7 条：有几行 = referrersIn 的长度（edited by Claude Opus 5.5 2026-11-20）
          const nIn = t.referrerCountIn(r, st, sc), wn = t.referrersIn(r, st, sc).length;
          if (nIn !== wn) return `${p.id}/${t.name} row ${r}: referrerCountIn(${st}.${sc}) = ${nIn}, referrersIn has ${wn}`;
        }
      }
      if (t.decl.guid) {
        const seen = new Map<string, number>();
        for (let r = 0; r < t.end; r++) if (t.alive(r)) seen.set(t.guid(r), (seen.get(t.guid(r)) ?? 0) + 1);
        for (let r = 0; r < t.end; r++) {
          if (!t.alive(r)) continue;
          const g = t.guid(r);
          try {
            const got = t.rowOf(g);
            if (seen.get(g)! > 1) return `${p.id}/${t.name}: GUID ${g} is on ${seen.get(g)} live rows but rowOf answered ${got} without throwing`;
            if (got !== r) return `${p.id}/${t.name}: rowOf(${g}) = ${got}, the GUID is on row ${r}`;
          } catch (e) {
            if (!(e instanceof DuplicateGuidError) || seen.get(g)! < 2) return `${p.id}/${t.name}: rowOf(${g}) threw ${(e as Error).message}`;
          }
        }
        if (!seen.has(ABSENT) && t.rowOf(ABSENT) !== -1) return `${p.id}/${t.name}: rowOf(a GUID in no row) = ${t.rowOf(ABSENT)}`;
      }
    }
  }
  return null;
}

// ───────────── 缩短 ─────────────

function shrink(ops: RandOp[], quota: number | undefined, probe: boolean, tag: string, budgetMs: number): RandOp[] {
  const t0 = performance.now();
  const stillRed = (xs: RandOp[]) => { const r = runCase(xs, quota, probe); return !!r && r.tag === tag; };
  let cur = ops.slice(0, (runCase(ops, quota, probe)?.at ?? ops.length) + 1);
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

console.log(`undo-tables-random: seed ${master}${only !== null ? ` case ${only}` : ""}（重放：node test/undo-tables-random.ts --seed=${master} --case=<案子号>）`);
const t0 = performance.now();
let cases = 0, opsRun = 0;
let red: { k: number; r: Red; ops: RandOp[]; quota: number | undefined; probe: boolean } | null = null;
let evictedTotal = 0;
for (let k = only ?? 0; ; k++) {
  if (only === null && performance.now() - t0 > seconds * 1000) break;
  if (only !== null && k > only) break;
  const rng = new Rng(caseSeed(master, k));
  const n = 20 + rng.int(rng.chance(0.2) ? 600 : 180);
  const quota = rng.chance(0.25) ? 500 + rng.int(rng.chance(0.5) ? 4000 : 60000) : undefined;
  const probe = rng.chance(0.5);
  const out: RandOp[] = [];
  const r = runCase([], quota, probe, { rng, n, out });
  cases++; opsRun += out.length;
  // 这个案子结束时丢过几步（配额小的案子）
  evictedTotal += lastEvicted;
  if (r) { red = { k, r, ops: out, quota, probe }; break; }
}
const secs = ((performance.now() - t0) / 1000).toFixed(1);
if (!red) {
  console.log(`undo-tables-random: 绿 · ${cases} 个案子 · ${opsRun} 步 · ${secs} 秒`);
  console.log(`  走到的：进栈 ${seen.pushed} · 落定没进栈 ${seen.notPushed} · 撤销 ${seen.undo} · 重做 ${seen.redo} · 翻到一半出错翻回去 ${seen.flipRolledBack} · 存盘 ${seen.save} · 没改过的时刻 ${seen.cleanAfterSave}（存盘那一下以外）· 配额丢步 ${evictedTotal} · 比过的变动清单 ${seen.changesChecked}`);
} else {
  console.log(`undo-tables-random: 红 · seed ${master} case ${red.k} · 第 ${red.r.at} 步 · [${red.r.tag}] ${red.r.msg}`);
  const short = shrink(red.ops, red.quota, red.probe, red.r.tag, 20000);
  const again = runCase(short, red.quota, red.probe);
  console.log(`缩到 ${short.length} 步（准备 = 攻击清单的 SETUP；撤销栈配额 ${red.quota ?? "默认"}；一步当中问记号 ${red.probe ? "开" : "关"}）：[${again?.tag}] ${again?.msg}`);
  for (const op of short) console.log(`  ${show(op)},`);
  argv.exitCode = 1;
}
