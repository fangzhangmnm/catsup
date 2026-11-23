// test/derived.test.ts —— 大刀第十六刀第 3 节：算出来的表的公共零件 lib/derived（次数表、看护）；测试第 6 条在零件这一层（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 2 段）。只经 lib/derived/index.ts 的出口。
import { describe, it, eq, assert } from "./runner.mjs";
import { Derived, PairCounts } from "../lib/derived/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const row = (m: ReadonlyMap<string, number> | undefined) => J(m ? [...m].sort() : null);
const throws = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };

describe("大刀第十六刀第 3 节：PairCounts", () => {
  it("加减、两头查、到零拿掉、掉到零以下抛（表不动）、clear", () => {
    const t = new PairCounts<string, string>("T");
    t.bump("a", "x", 2); t.bump("a", "y", 1); t.bump("b", "x", 1); t.bump("a", "z", 0);
    eq(row(t.from("a")), J([["x", 2], ["y", 1]]), "正着"); eq(row(t.to("x")), J([["a", 2], ["b", 1]]), "反着");
    eq(t.from("z"), undefined, "加 0 不生行"); eq(t.to("z"), undefined, "加 0 不生行（反着）");
    t.bump("a", "x", -2);
    eq(row(t.from("a")), J([["y", 1]]), "到零拿掉那一对"); eq(row(t.to("x")), J([["b", 1]]), "反着也拿掉");
    throws(() => t.bump("a", "y", -2), /T: a → y would go below zero/, "掉到零以下");
    eq(row(t.from("a")), J([["y", 1]]), "抛了之后表不动");
    throws(() => t.bump("q", "y", -1), /below zero/, "没有的一对减");
    t.bump("a", "y", -1);
    eq(t.from("a"), undefined, "一行空了 = 拿掉那一行"); eq(row(t.to("y")), "null", "反着那一行也拿掉");
    t.clear(); eq(t.from("b"), undefined, "clear");
  });
});

describe("大刀第十六刀第 3 节：Derived（测试第 6 条，零件这一层）", () => {
  it("问到才补；补的时候抛 = 记第一个错、从头重算、照常读；重算也抛 = fresh() 抛、直到重算成；rebuild() 清账、抛了往外抛", () => {
    let pending: number[] | null = null, applyFails = 0, rebuildFails = false, applied: number[] = [], rebuilds = 0;
    const d = new Derived<number[]>("D", () => { const t = pending; pending = null; return t; },
      (t) => { if (applyFails > 0) { applyFails--; throw new Error("apply"); } applied.push(...t); },
      () => { rebuilds++; if (rebuildFails) throw new Error("rebuild"); applied = []; });
    d.rebuild(); eq(rebuilds, 1, "建的时候重算一次");
    d.fresh(); eq(J(applied), "[]", "账上没有 = 不补"); eq(rebuilds, 1, "也不重算");
    pending = [1, 2]; d.fresh(); eq(J(applied), "[1,2]", "补进来"); eq(pending, null, "账交了");
    pending = [3]; applyFails = 1; d.fresh();
    eq(rebuilds, 2, "补的时候抛 = 从头重算"); eq(J(applied), "[]", "重算之后的样子");
    assert(/apply/.test(String((d.fault?.error as Error)?.message)), "fault 记下补的时候那个错");
    const first = d.fault!.error;
    pending = [4]; applyFails = 1; rebuildFails = true;
    throws(() => d.fresh(), /D: recomputing it from the data failed.*rebuild/, "重算也抛 = fresh() 抛");
    assert(d.fault?.error === first, "fault 还是第一个");
    throws(() => d.fresh(), /cannot be read/, "一直读不了（每次 fresh 都再试一次重算）");
    rebuildFails = false; pending = [5];
    d.fresh(); eq(J(applied), "[]", "重算成了：账上的跟着清掉（重算就是现在的样子）");
    pending = [6]; d.fresh(); eq(J(applied), "[6]", "之后照常补");
    pending = [7]; rebuildFails = true;
    throws(() => d.rebuild(), /^rebuild$/, "rebuild() 抛了原样往外抛");
    throws(() => d.fresh(), /cannot be read/, "之后读不了");
    rebuildFails = false; d.rebuild(); d.fresh(); eq(J(applied), "[]", "rebuild() 成了、账也清了");
    throws(() => new Derived("X", null as never, () => {}, () => {}), /X: take, apply and rebuild are functions/, "交的不是函数");
  });
});
