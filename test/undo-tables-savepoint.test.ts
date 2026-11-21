// test/undo-tables-savepoint.test.ts —— 撤销库一步里的保存点（第六刀之三第一段）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261121-knife6c-savepoint-workorder.md 第一节、第三节第一段。只用撤销库公开的面（经攻击清单那套跑法：每次发布的清单自动和前后逐格比的对）：
//   ① 随机：一步里随机地写、立保存点、退到随机的某一个（含 0），最后落定或取消。每立一个记一份底（内容 + openChanges），每次退到第 k 个之后和第 k 份底比；
//      落定之后，把「最后留下来的那些写」不立保存点在另一份一样的文档上做一遍：比内容、落定的清单、历史的条数和字节；再各撤销、重做一次比内容。
//   ② 写一格、立、写回原值、落定：不进栈、没改过。  ③ 保存点之前拿的视图之后写 = 抛。  ④ k 不对 = 抛、什么都没动；落定之后立 = 抛。
//   ⑤ 挂着没有保存点口的容器：立 = 抛、什么都没动。  ⑥ 保存点之前删、之后加的行号。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Changes, Doc, Table, WorkpieceComponent } from "../lib/undo-tables/index.ts";
import { Ctx, runOps, snapshot, type AttackOp } from "./undo-tables/attack-runner.ts";
import { SETUP, SETUP_Q } from "./undo-tables/attacks.ts";

class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(xs: readonly T[]): T { return xs[this.int(xs.length)]; }
}

function aliveRows(t: Table): number[] { const out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; }
function tableOf(ctx: Ctx, block: string, table: string): Table | null { const p = ctx.doc.block(block); return p ? p.tables.get(table) ?? null : null; }

/** 清单的样子（比「一样」用；行号、列名、块 id）。 */
function canon(c: Changes | null): string {
  if (!c) return "null";
  const ts = [...c.tables].map(([t, tc]) => `${t.block.id}/${t.name} rows=${[...tc.rows]} +${[...tc.added]} -${[...tc.removed]} cols=${tc.columns} +c=${tc.columnsAdded} -c=${tc.columnsRemoved}`).sort();
  return [`+b=${c.blocksAdded.map((b) => b.id).sort()}`, `-b=${c.blocksRemoved.map((b) => b.id).sort()}`, ...ts].join(" | ");
}

let viewN = 0;
/** 按现在的样子挑一步写（不保证合法：抛了的不算进「留下来的」）。 */
function pickWrite(ctx: Ctx, rng: Rng): AttackOp {
  const blocks = ["p", "q"].filter((b) => ctx.doc.block(b));
  const block = rng.pick(blocks.length ? blocks : ["p"]);
  const P = tableOf(ctx, block, "points");
  const rows = P ? aliveRows(P) : [];
  const k = rng.int(100);
  if (!P || k < 4) return ctx.doc.block("q") ? { do: "removeBlock", id: "q" } : { do: "block", id: "q", tables: [SETUP_Q_DECL()] };
  if (k < 22 || !rows.length) return { do: "add", block, table: "points", values: { position: [rng.int(9), rng.int(9), rng.int(9)], weight: rng.int(5) / 4, tag: rng.int(50), label: rng.pick(["", "a", "点", "🐱"]) } };
  if (k < 32) return { do: "delete", block, table: "points", row: rng.pick(rows) };
  if (k < 52) return { do: "set", block, table: "points", column: "weight", row: rng.pick(rows), value: rng.int(5) / 4 };
  if (k < 60) return { do: "set", block, table: "points", column: "label", row: rng.pick(rows), value: rng.pick(["", "x", "点 y"]) };
  if (k < 66) return { do: "set", block, table: "points", column: "lift", row: rng.pick(rows), value: rng.chance(0.4) ? null : rng.int(3) };
  if (k < 72) return { do: "setMany", block, table: "points", column: "tag", rows: rows.slice(0, 1 + rng.int(rows.length)), values: rows.slice(0, 1 + rng.int(rows.length)).map(() => rng.int(9)) };
  if (k < 78) {
    const has = P.columns.some((c) => c.name === "x1");
    return has ? { do: "removeColumn", block, table: "points", column: "x1" } : { do: "addColumn", block, table: "points", decl: { name: "x1", type: "f64", fill: 0.5 } };
  }
  if (k < 84 && block === "p") {
    const E = tableOf(ctx, "p", "entities")!, er = aliveRows(E);
    if (er.length) return { do: "set", table: "entities", column: "anchor", row: rng.pick(er), value: rng.chance(0.3) || !rows.length ? null : rng.pick(rows) };
  }
  if (k < 92) { const as = `v${++viewN}`; return { do: "touch", block, table: "points", column: "weight", rows: rows.slice(0, 1 + rng.int(Math.min(4, rows.length))), as }; }
  const views = [...ctx.views.keys()];
  if (views.length) return { do: "write", view: rng.pick(views), row: 0, values: [rng.int(7) / 2] };
  return { do: "set", block, table: "points", column: "weight", row: rng.pick(rows), value: 3 };
}
function SETUP_Q_DECL() { return (SETUP_Q.find((o) => o.do === "block" && (o as { id?: string }).id === "q") as { tables: readonly import("../lib/undo-tables/index.ts").TableDecl[] }).tables[0]; }

/** 一个案子：准备 → 一步（随机写、立、退）→ 落定或取消；交回留下来的写和最后怎么收。 */
function runCase(seed: number, steps: number): { ctx: Ctx; kept: AttackOp[]; end: "commit" | "cancel"; commitCh: string; savepoints: number; rewinds: number } {
  const rng = new Rng(seed);
  const ctx = new Ctx();
  const r0 = runOps(ctx, SETUP, "setup"); if (r0) throw new Error(r0);
  ctx.exec({ do: "begin", command: "sp" });
  const kept: AttackOp[] = [], marks: number[] = [], snaps: string[][] = [], opens: string[] = [];
  let savepoints = 0, rewinds = 0;
  for (let i = 0; i < steps; i++) {
    const x = rng.int(100);
    if (x < 12) {
      ctx.exec({ do: "savepoint" }); savepoints++;
      marks.push(kept.length); snaps.push(snapshot(ctx.doc)); opens.push(canon(ctx.doc.openChanges()));
      eq(ctx.step!.savepoints, marks.length, `seed ${seed} step ${i}: savepoints`);
    } else if (x < 20 && marks.length) {
      const k = rng.int(marks.length + 1);
      ctx.exec({ do: "rewindTo", to: k }); rewinds++;
      if (k === 0) { kept.length = 0; marks.length = 0; snaps.length = 0; opens.length = 0; }
      else {
        kept.length = marks[k - 1]; marks.length = k; snaps.length = k; opens.length = k;
        eq(snapshot(ctx.doc).join("\n"), snaps[k - 1].join("\n"), `seed ${seed} step ${i}: rewind(${k}) = the moment savepoint ${k} was set`);
        eq(canon(ctx.doc.openChanges()), opens[k - 1], `seed ${seed} step ${i}: openChanges after rewind(${k})`);
      }
      eq(ctx.step!.savepoints, k, `seed ${seed} step ${i}: savepoints after rewind(${k})`);
    } else {
      const op = pickWrite(ctx, rng);
      const before = snapshot(ctx.doc).join("\n");
      try { ctx.exec(op); kept.push(op); }
      catch (e) {
        if (e instanceof Error && /CheckFailed/.test(e.name)) throw e;
        eq(snapshot(ctx.doc).join("\n"), before, `seed ${seed} step ${i}: a refused ${op.do} left the tables as they were`);
      }
    }
  }
  let end: "commit" | "cancel" = rng.chance(0.75) ? "commit" : "cancel";
  let commitCh = "";
  if (end === "commit") {
    try { ctx.exec({ do: "commit" }); commitCh = canon(ctx.lastChanges); }
    catch { ctx.exec({ do: "cancel" }); end = "cancel"; }
  } else ctx.exec({ do: "cancel" });
  return { ctx, kept, end, commitCh, savepoints, rewinds };
}

/** 同一串留下来的写，不立保存点。 */
function replay(kept: readonly AttackOp[], end: "commit" | "cancel"): { ctx: Ctx; commitCh: string } {
  const ctx = new Ctx();
  const r0 = runOps(ctx, SETUP, "setup"); if (r0) throw new Error(r0);
  ctx.exec({ do: "begin", command: "sp" });
  for (const op of kept) ctx.exec(op);
  let commitCh = "";
  if (end === "commit") { ctx.exec({ do: "commit" }); commitCh = canon(ctx.lastChanges); } else ctx.exec({ do: "cancel" });
  return { ctx, commitCh };
}

function sameAfterUndoRedo(a: Doc, b: Doc, where: string): void {
  eq(a.timeline.depth, b.timeline.depth, `${where}: history steps`);
  eq(a.timeline.usageBytes(), b.timeline.usageBytes(), `${where}: history bytes`);
  if (a.timeline.canUndo()) {
    a.timeline.undo(); b.timeline.undo();
    eq(snapshot(a).join("\n"), snapshot(b).join("\n"), `${where}: after undo`);
    a.timeline.redo(); b.timeline.redo();
    eq(snapshot(a).join("\n"), snapshot(b).join("\n"), `${where}: after redo`);
  }
}

describe("撤销库的保存点（第六刀之三第一段）", () => {
  it("① 随机：退到第 k 个 = 它刚立好时；留下来的写不立保存点重做一遍，结果一样（三个种子各 40 个案子）", () => {
    let sps = 0, rws = 0, cases = 0;
    for (const master of [0x5a17, 0xbeef01, 0x1c2d3e]) for (let c = 0; c < 40; c++) {
      const seed = (master * 1000 + c * 7919) >>> 0;
      const a = runCase(seed, 25 + (c % 4) * 10);
      const b = replay(a.kept, a.end);
      const where = `seed ${seed}`;
      eq(snapshot(a.ctx.doc).join("\n"), snapshot(b.ctx.doc).join("\n"), `${where}: contents`);
      eq(a.commitCh, b.commitCh, `${where}: commit change list`);
      eq(a.ctx.doc.selfCheck().length, 0, `${where}: self-check`);
      sameAfterUndoRedo(a.ctx.doc, b.ctx.doc, where);
      sps += a.savepoints; rws += a.rewinds; cases++;
    }
    assert(sps > 200 && rws > 100, `coverage: ${cases} cases, ${sps} savepoints, ${rws} rewinds`);
  });

  it("② 写一格、立、写回原值、落定：不进栈、没改过；跨好几个保存点也一样", () => {
    const ctx = new Ctx();
    runOps(ctx, SETUP, "setup");
    const d = ctx.doc, depth = d.timeline.depth;
    ctx.exec({ do: "save" });
    const ops: AttackOp[] = [
      { do: "begin" },
      { do: "set", table: "points", column: "weight", row: "a", value: 9 },
      { do: "savepoint" },
      { do: "set", table: "points", column: "weight", row: "a", value: 7 },
      { do: "savepoint" },
      { do: "set", table: "points", column: "weight", row: "a", value: 0.5 },
      { do: "commit" },
    ];
    const r = runOps(ctx, ops, "write back"); eq(r, null, "ran");
    eq(d.timeline.depth, depth, "no step on the stack");
    eq(d.isDirty(), false, "not dirty");
  });

  it("③ 立保存点之前拿的成批改的视图，立了之后再写：抛", () => {
    const ctx = new Ctx();
    runOps(ctx, SETUP, "setup");
    const r = runOps(ctx, [
      { do: "begin" },
      { do: "touch", table: "points", column: "weight", rows: ["a", "b"], as: "v" },
      { do: "write", view: "v", row: 0, values: [3] },
      { do: "savepoint" },
      { do: "expectThrow", op: { do: "write", view: "v", row: 0, values: [4] }, match: "no longer valid", untouched: true },
      { do: "touch", table: "points", column: "weight", rows: ["a"], as: "w" },
      { do: "write", view: "w", row: 0, values: [5] },
      { do: "rewindTo", to: 1 },
      { do: "expectValue", table: "points", column: "weight", row: "a", value: 3 },
      { do: "expectThrow", op: { do: "write", view: "w", row: 0, values: [6] }, match: "no longer valid", untouched: true },
      { do: "commit" },
      { do: "expectValue", table: "points", column: "weight", row: "a", value: 3 },
    ], "views");
    eq(r, null, "ran");
  });

  it("④ k 不对 = 抛、什么都没动；保存点不加 openSeq 那一类的数（writeCount）；落定之后立 = 抛", () => {
    const ctx = new Ctx();
    runOps(ctx, SETUP, "setup");
    const d = ctx.doc;
    ctx.exec({ do: "begin" });
    ctx.exec({ do: "set", table: "points", column: "weight", row: "a", value: 2 });
    const w0 = d.writeCount;
    ctx.exec({ do: "savepoint" });
    ctx.exec({ do: "savepoint" });
    eq(d.writeCount, w0, "savepoint is not a write");
    const s0 = snapshot(d).join("\n");
    for (const bad of [3, -1, 1.5, NaN]) {
      let threw = false;
      try { ctx.step!.rewind(bad); } catch { threw = true; }
      assert(threw, `rewind(${bad}) throws`);
      eq(snapshot(d).join("\n"), s0, `rewind(${bad}) left everything`);
      eq(ctx.step!.savepoints, 2, `rewind(${bad}) left the savepoints`);
    }
    const step = ctx.step!;
    ctx.exec({ do: "commit" });
    let threw = false;
    try { step.savepoint(); } catch { threw = true; }
    assert(threw, "savepoint after commit throws");
    eq(step.savepoints, 0, "no savepoints after commit");
  });

  it("⑤ 挂着没有保存点口的容器：立 = 抛、什么都没动", () => {
    const ctx = new Ctx();
    runOps(ctx, SETUP, "setup");
    const c: WorkpieceComponent = { kind: "dummy", workpiece: true, sealRecord: () => null, rollback: () => {}, swapRecord: (r) => r, recordBytes: () => 0, disposeRecord: () => {} };
    ctx.doc.attach(c);
    ctx.exec({ do: "begin" });
    let msg = "";
    try { ctx.step!.savepoint(); } catch (e) { msg = (e as Error).message; }
    assert(/no savepoint ports/.test(msg), `throws: ${msg}`);
    eq(ctx.step!.savepoints, 0, "nothing set");
    ctx.exec({ do: "cancel" });
  });

  it("⑥ 行号：保存点之前加的行之后删掉、退回 = 行还在；之后加的行退回就没了，再加拿到一样的行号", () => {
    const ctx = new Ctx();
    runOps(ctx, SETUP, "setup");
    const r = runOps(ctx, [
      { do: "begin" },
      { do: "add", table: "points", as: "n1", values: { position: [1, 1, 1] } },
      { do: "savepoint" },
      { do: "delete", table: "points", row: "n1" },
      { do: "rewindTo", to: 1 },
      { do: "expectAlive", table: "points", row: "n1", alive: true },
      { do: "add", table: "points", as: "n2", values: { position: [2, 2, 2] } },
      { do: "rewindTo", to: 1 },
      { do: "expectAlive", table: "points", row: "n2", alive: false },
      { do: "add", table: "points", as: "n3", values: { position: [3, 3, 3] } },
      { do: "expectRow", table: "points", row: "n3", equals: "n2" },
      { do: "commit" },
    ], "rows");
    eq(r, null, "ran");
  });
});
