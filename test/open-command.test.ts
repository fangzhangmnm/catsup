// test/open-command.test.ts —— 元婴返工工单第 3 刀：开着的命令（手势的 runOpen + 表的把手，逐格记账那一条路）。
// created 2026-12-18 by Claude Opus 5.5。设计 = ai-docs/20261218-yuanying-rework-workorder.md 第十一节；提案的接口 = 同目录 20261218-yuanying-open-command-proposal.d.ts。
// 只经 src/document-model/undo/index.ts（文档那一层的在 test/open-command-document.test.ts）。
// 三样：① 每条把关一条红线（写一格当场查、开着时动不了这一步、里面立不了记号、关不上整段退回、同一次同步的调用、不套、关了之后失效、开发时对账）；
//   ② 写一千遍和写一遍一样大（账、记录）；③ 随机对拍：同一串写，一份经把手、一份经表的 set（现成的、早就对拍过的那一条），
//   每一下之后两份的表、发布出去的变动、历史的字节、撤销重做之后的样子都一样。都是算出来的对照，没有手抄的期望值。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";

const N = 12;
type Writes = readonly (readonly [col: string, row: number, values: readonly number[]])[];
const COLS: readonly U.ColumnSpec[] = [
  { name: "p", type: "generic_float", tuple_size: 3 },
  { name: "i", type: "index", of: "t" },
  { name: "e", type: "enum", names: ["a", "b", "c"] },
  { name: "b", type: "bool" },
  { name: "n", type: "generic_float", default_value: [null] },
];
const PENDING: { ws: Writes } = { ws: [] };
const viaSet = (ws: Writes): U.Call => { PENDING.ws = ws; return { name: "writes" }; };
function mk(devChecks = true) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks });
  a.loadTable("t", N, [
    { spec: COLS[0], data: Array.from({ length: N * 3 }, (_, k) => k / 4) },
    { spec: COLS[1], data: Array.from({ length: N }, (_, r) => (r + 1) % N) },
    { spec: COLS[2], data: Array.from({ length: N }, (_, r) => r % 3) },
    { spec: COLS[3], data: Array.from({ length: N }, (_, r) => r % 2) },
    { spec: COLS[4], data: Array.from({ length: N }, () => 0) },
  ]);
  const table = new U.CommandTable<null>();
  // 参照：同一串写经表的 set（一行一下）
  // 写什么放在 PENDING 里递（参数走 JSON，装不下 NaN）
  table.define("writes", { run(_w, pass) { const t = a.table("t")!; for (const [c, r, v] of PENDING.ws) t.set(pass, c, [r], v); return null; } });
  table.define("noop", { run() { return null; } });
  const gs = new U.Gestures(wp, table, null);
  return { wp, a, gs, t: a.table("t")! };
}
/** 跑一段经把手的程序：照文档那一层的做法开、关（程序抛了 = 不对账、照抛）。 */
function opened<T>(a: U.Arrays, program: (s: U.OpenArrays) => T): (w: null, pass: U.WritePass) => T {
  return (_w, pass) => {
    const s = a.open(pass);
    let out: T;
    try { out = program(s); } catch (e) { s.close(false); throw e; }
    s.close(true);
    return out;
  };
}
const viaHandle = (a: U.Arrays, ws: Writes) => opened(a, (s) => { const t = s.table("t")!; for (const [c, r, v] of ws) { const col = t.column(c); if (v.length === 1) col.set(r, v[0]); else col.setRow(r, v); } return null; });
const snap = (t: U.ArrayTable) => JSON.stringify({ end: t.end, alive: Array.from({ length: t.end }, (_, r) => t.alive(r)), cols: t.columns().map((c) => [c.name, Array.from(t.column(c.name)).slice(0, t.end * (c.tuple_size ?? 1)).map((x) => (Number.isNaN(x) ? "NaN" : x))]) });
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
const said = (c: U.Changes | null): string => (c ? JSON.stringify([...c.reports].map(([k, v]) => [k, JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Int32Array ? Array.from(x) : x instanceof Map ? [...x] : x)))])) : "null");

describe("元婴返工工单第 3 刀：开着的命令（逐格记账）", () => {
  it("经把手写 = 经 set 写：表、发布的变动、记录的字节、撤销重做都一样", () => {
    const ws: Writes = [["p", 2, [9, 8, 7]], ["i", 5, [-1]], ["e", 1, [2]], ["b", 0, [1]], ["n", 3, [NaN]], ["p", 2, [1, 1, 1]]];
    const A = mk(), B = mk();
    const ga = A.gs.begin({ label: "x" }), gb = B.gs.begin({ label: "x" });
    ga.runOpen(viaHandle(A.a, ws)); gb.run(viaSet(ws));
    eq(ga.count, 1, "开着的命令算一条命令（立了一个记号）");
    eq(snap(A.t), snap(B.t), "开着时的表");
    eq(said(ga.flush()), said(gb.flush()), "发布一帧");
    ga.commit(); gb.commit();
    eq(A.wp.history.usageBytes(), B.wp.history.usageBytes(), "记录一样大");
    A.wp.history.undo(); B.wp.history.undo(); eq(snap(A.t), snap(B.t), "撤销");
    A.wp.history.redo(); B.wp.history.redo(); eq(snap(A.t), snap(B.t), "重做");
  });

  it("写一千遍和写一遍一样大：账、记录都不随写的次数涨（user 12-18 的底线）", () => {
    const run = (times: number) => {
      const { wp, a, gs } = mk(false), g = gs.begin({ label: "x" });
      let booked = 0;
      g.runOpen(opened(a, (s) => {
        const p = s.table("t")!.column("p");
        for (let k = 0; k < times; k++) for (let r = 0; r < N; r++) p.setRow(r, [k, r, k + r]);
        booked = a._bookedRowsForTest();
        return null;
      }));
      g.commit();
      return { booked, bytes: wp.history.usageBytes() };
    };
    const one = run(1), many = run(1000);
    eq(many.booked, one.booked, "一段开着时三本账记的格数");
    eq(many.bytes, one.bytes, "落定的记录的字节");
    eq(one.booked, 3 * N, "三本账各记 N 行（并成一本是第 5 刀）");
  });

  it("把关 1：每一下写当场查（行死了、种类装不下、非有限数、part 越界、长度不对），不过 = 抛，这一格没动；程序抛了 = 整段退回", () => {
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" });
    const before = snap(t);
    const bad: [string, (s: U.OpenArrays) => void][] = [
      ["死行", (s) => s.table("t")!.column("p").setRow(N + 3, [1, 2, 3])],
      ["非有限", (s) => s.table("t")!.column("p").set(0, Infinity)],
      ["NaN 进不放 NaN 的列", (s) => s.table("t")!.column("p").set(0, NaN, 1)],
      ["part 越界", (s) => s.table("t")!.column("p").set(0, 1, 3)],
      ["行号列小于 −1", (s) => s.table("t")!.column("i").set(0, -2)],
      ["行号列不是整数", (s) => s.table("t")!.column("i").set(0, 1.5)],
      ["enum 超出名字表", (s) => s.table("t")!.column("e").set(0, 3)],
      ["bool 不是 0 / 1", (s) => s.table("t")!.column("b").set(0, 2)],
      ["setRow 长度不对", (s) => s.table("t")!.column("p").setRow(0, [1, 2])],
      ["setMany 有一行死了：一格都不写", (s) => s.table("t")!.column("p").setMany([0, N + 1], [1, 1, 1, 2, 2, 2])],
      ["没有这一列", (s) => s.table("t")!.column("zz")],
    ];
    for (const [what, f] of bad) {
      let partial = "";
      const e = threw(() => g.runOpen(opened(a, (s) => { s.table("t")!.column("p").setRow(4, [5, 5, 5]); try { f(s); } finally { partial = snap(t); } return null; })));
      assert(e !== null, `${what}：要抛`);
      assert(partial !== before, `${what}：抛之前那一行写进去了（看整段退回）`);
      eq(snap(t), before, `${what}：整段退回`);
      eq(g.count, 0, `${what}：没立记号`);
    }
    // 单看「这一格没动」：在程序里接住，再看那一格
    g.runOpen(opened(a, (s) => { const p = s.table("t")!.column("p"); const x = p.data[0]; assert(threw(() => p.set(0, Infinity)) !== null, "抛"); eq(p.data[0], x, "那一格没动"); return null; }));
    eq(snap(t), before, "接住了：什么都没写");
  });

  it("把关 2、6：程序跑着时手势的每个口都抛（不套、动不了这一步），程序接住了也什么都没动", () => {
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" });
    const p0 = { name: "p0", records: false as const, marked() {}, rewound() {}, unfinished: () => null, left() {}, visibleChanges: () => null };
    const ops: [string, () => unknown][] = [
      ["run", () => g.run({ name: "noop" })],
      ["runOpen", () => g.runOpen(opened(a, () => null))],
      ["mark", () => g.mark()],
      ["backTo", () => g.backTo(0)],
      ["flush", () => g.flush()],
      ["register", () => g.register(p0)],
      ["commit", () => g.commit()],
      ["cancel", () => g.cancel()],
    ];
    g.runOpen((w, pass) => {
      const s = a.open(pass);
      s.table("t")!.column("p").set(1, 42);
      for (const [what, f] of ops) assert(/a command is running|nest/.test(threw(f)?.message ?? ""), `${what} 在程序里要抛`);
      s.close(true);
      return null;
    });
    eq(g.count, 1, "程序做完照常算一条");
    eq(t.column("p")[3], 42, "写的还在（第 1 行第 0 个数）");
    assert(!g.closed, "手势照旧开着");
    // 同一张表的第二段不能在一段里开
    g.runOpen((w, pass) => { const s = a.open(pass); assert(/already running/.test(threw(() => a.open(pass))?.message ?? ""), "表那一层也不套"); s.close(true); return null; });
    g.commit();
  });

  it("把关 4：一段开着时立不了记号；程序抛了 = 回到这一条之前（前面几条命令的样子留着）", () => {
    const { wp, a, gs, t } = mk(), g = gs.begin({ label: "x" });
    g.runOpen(viaHandle(a, [["p", 0, [1, 2, 3]]]));
    const mid = snap(t);
    assert(/refuses/.test(threw(() => g.runOpen(opened(a, (s) => { s.table("t")!.column("p").set(0, 9); wp.open!.mark(); return null; })))?.message ?? ""), "核心立记号被表拒");
    eq(snap(t), mid, "退回到第 1 条之后");
    assert(/boom/.test(threw(() => g.runOpen(opened(a, (s) => { s.table("t")!.column("p").setRow(0, [7, 7, 7]); throw new Error("boom"); })))?.message ?? ""), "原样抛");
    eq(snap(t), mid, "抛了：回到这一条之前");
    eq(g.count, 1, "记号数没变");
  });

  it("把关 5：程序交回 thenable = 抛、整段退回（开和关在同一次同步的调用里）", () => {
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" });
    const before = snap(t);
    const e = threw(() => g.runOpen(opened(a, (s) => { s.table("t")!.column("p").set(0, 5); return Promise.resolve(1); })));
    assert(/thenable/.test(e?.message ?? ""), `要抛：${e?.message}`);
    eq(snap(t), before, "退回");
    eq(g.count, 0, "不算一条");
  });

  it("关了之后把手、表、列、反查都失效（再用 = 抛）", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" });
    let kept: { s: U.OpenArrays; t: U.OpenTable; c: U.OpenColumn; r: U.BoundReferrers } | null = null;
    g.runOpen(opened(a, (s) => { const t = s.table("t")!, c = t.column("i"); kept = { s, t, c, r: c.referrers! }; return null; }));
    const k = kept!;
    for (const [what, f] of [["table", () => k.s.table("t")], ["end", () => k.t.end], ["column", () => k.t.column("p")], ["addRows", () => k.t.addRows(1)], ["set", () => k.c.set(0, 1)], ["setRow", () => k.c.setRow(0, [1])], ["setMany", () => k.c.setMany([0], [1])], ["data", () => k.c.data], ["referrers.first", () => k.r.first(0)]] as [string, () => unknown][])
      assert(/ended/.test(threw(f)?.message ?? ""), `${what} 关了之后要抛`);
  });

  it("三层强制的第三层：开发检查开着时，绕过把手往读出来的整列里写 = 关的时候抛、这一段不算", () => {
    const { a, gs, t } = mk(true), g = gs.begin({ label: "x" });
    const before = snap(t);
    const e = threw(() => g.runOpen(opened(a, (s) => { const p = s.table("t")!.column("p"); p.set(0, 3); (p.data as unknown as Float64Array)[7] = 99; return null; })));
    assert(/without going through its handle/.test(e?.message ?? ""), `要抛：${e?.message}`);
    eq(snap(t), before, "整段退回");
  });

  it("绑定的反查 = 表那一层的反查（写过、加过行、删过行之后，每一行都一样）", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" }), rnd = seededRandom(7);
    g.runOpen(opened(a, (s) => {
      const t = s.table("t")!;
      t.reserve(8);
      const i = t.column("i"), ref = i.referrers!;
      const compare = (when: string) => {
        for (let target = 0; target < t.end + 2; target++) {
          const mine: string[] = [], theirs: string[] = [];
          for (let c = ref.first(target); c !== 0; c = ref.next(c)) mine.push(`${ref.row(c)}.${ref.part(c)}`);
          a.referrers("t", target, (_t, col, r, j) => { if (col === "i") theirs.push(`${r}.${j}`); });
          eq(mine.sort().join(" "), theirs.sort().join(" "), `${when}：指着第 ${target} 行的`);
        }
      };
      compare("开头");
      for (let k = 0; k < 40; k++) { const r = Math.floor(rnd() * t.end); if (t.alive(r)) i.set(r, Math.floor(rnd() * (t.end + 1)) - 1); }
      compare("写过");
      const first = t.addRows(4, { i: [0, 1, 2, 3] });
      eq(first, N, "交回第一行的号");
      compare("加过行");
      t.removeRows([1, 3]);
      compare("删过行");
      assert(t.column("p").referrers === undefined, "不是行号列 = 没有反查");
      return null;
    }));
    g.commit();
  });

  it("随机对拍：同一串写经把手和经 set，每一下之后两份一样（表、发布、字节、撤销重做）", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const rnd = seededRandom(seed), A = mk(), B = mk();
      let ga: U.Gesture<null> | null = null, gb: U.Gesture<null> | null = null;
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
      const value = (c: string): number => {
        const bad = rnd() < 0.04;
        if (c === "p") return bad ? Infinity : Math.round(rnd() * 100) / 8;
        if (c === "i") return bad ? -2 : Math.floor(rnd() * (N + 1)) - 1;
        if (c === "e") return bad ? 3 : Math.floor(rnd() * 3);
        if (c === "b") return bad ? 2 : Math.floor(rnd() * 2);
        return rnd() < 0.3 ? NaN : bad ? -Infinity : rnd();
      };
      for (let step = 0; step < 300; step++) {
        const at = `seed ${seed} step ${step}`;
        const x = rnd();
        if (!ga) {
          if (x < 0.15 && A.wp.history.canUndo()) { A.wp.history.undo(); B.wp.history.undo(); }
          else if (x < 0.25 && A.wp.history.canRedo()) { A.wp.history.redo(); B.wp.history.redo(); }
          else { ga = A.gs.begin({ label: "x" }); gb = B.gs.begin({ label: "x" }); }
        } else if (x < 0.55) {
          // 一串写：同一行常常写好几遍；偶尔掺一个坏数、一个死行
          const ws: [string, number, number[]][] = [];
          const n = 1 + Math.floor(rnd() * 12);
          for (let k = 0; k < n; k++) {
            const c = pick(["p", "i", "e", "b", "n"]), r = rnd() < 0.03 ? N + 5 : Math.floor(rnd() * N);
            ws.push([c, r, c === "p" ? [value(c), value(c), value(c)] : [value(c)]]);
          }
          const ea = threw(() => ga!.runOpen(viaHandle(A.a, ws))), eb = threw(() => gb!.run(viaSet(ws)));
          eq(ea === null, eb === null, `${at}：两份要么都做成、要么都抛（${ea?.message} / ${eb?.message}）`);
        } else if (x < 0.65) { const k = Math.floor(rnd() * (ga.count + 1)); ga.backTo(k); gb!.backTo(k); }
        else if (x < 0.75) eq(said(ga.flush()), said(gb!.flush()), `${at}：发布一帧`);
        else if (x < 0.9) { ga.commit(); gb!.commit(); ga = gb = null; }
        else { ga.cancel(); gb!.cancel(); ga = gb = null; }
        eq(snap(A.t), snap(B.t), `${at}：表`);
        eq(ga?.count ?? -1, gb?.count ?? -1, `${at}：记号数`);
        eq(A.wp.history.usageBytes(), B.wp.history.usageBytes(), `${at}：历史的字节`);
      }
    }
  });
});
