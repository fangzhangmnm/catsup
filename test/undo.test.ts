// test/undo.test.ts —— 新的撤销库 lib/undo（大刀第一刀「底盘」）：合同测试 + 核心的几条定点。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 lib/undo/index.ts；随机的种子写死在这里。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { walk, counterSubject, Counter } from "./undo-contract.ts";
import { jsonSubject } from "./undo-json-kit.ts";

const throws = (f: () => unknown, re?: RegExp): unknown => { let e: unknown = null; try { f(); } catch (y) { e = y; } assert(e instanceof Error, "应该抛"); if (re) assert(re.test(String(e)), String(e)); return e; };

describe("lib/undo 合同测试：JSON（整份换）", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) it(`种子 ${seed}：随机走 600 下，每一下对着笨办法`, () => {
    const r = walk([jsonSubject("j")], seed, 600);
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 10 && (r.moves.rewind ?? 0) > 10, JSON.stringify(r.moves));
  });
  it("看法的组件：变了照报，content 是 false；历史那一条的 content 也是 false", () => { walk([jsonSubject("v", { view: true })], 11, 600); });
  it("带一个会抛的组件（数得出活着的记录）：对调到一半出错全部回去；丢掉的历史每条都 dispose", () => {
    let flips = 0;
    for (const seed of [21, 22, 23, 24]) flips += walk([jsonSubject("j"), counterSubject("n")], seed, 800).flipErrors;
    assert(flips > 5, `对调出错只出了 ${flips} 次，这一条没测到`);
  });
  it("额度很小：驱逐过；驱逐掉的每条 dispose 了（计数组件数得出来）", () => {
    let ev = 0;
    for (const seed of [31, 32, 33]) ev += walk([jsonSubject("j"), counterSubject("n")], seed, 800, { quotaBytes: 1500 }).evicted;
    assert(ev > 10, `只驱逐了 ${ev} 条，这一条没测到`);
  });
});

describe("lib/undo 核心：门、通行证、挂组件", () => {
  it("门只问内容：不让 = RefusedError、什么都没动；看法的写照做；撤销一条动过内容的也问", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), v = new U.JsonStore(wp, "v", { view: true });
    let s = wp.begin(); j.set(s.pass, "a", 1); s.commit();
    const asked: string[] = [];
    wp.gate = (what) => { asked.push(what); return "锁着"; };
    s = wp.begin();
    const e = throws(() => j.set(s.pass, "a", 2));
    assert(e instanceof U.RefusedError && (e as U.RefusedError).reason === "锁着", String(e));
    eq(j.get("a"), 1, "没动");
    v.set(s.pass, "cam", [1, 2, 3]);
    const c = s.commit();
    eq(c.content, false); eq(wp.history.entries().at(-1)!.content, false, "只有看法的一条");
    eq(wp.history.undo()!.entry.content, false, "只有看法的那条撤得动、不问门");
    wp.history.redo();
    wp.history.undo(); // 看法那条
    const n = asked.length;
    throws(() => wp.history.undo(), /refused: undo: 锁着/);
    eq(asked.length, n + 1, "问了一次"); eq(j.get("a"), 1); eq(wp.history.position, 1, "游标不动");
    wp.gate = null;
    eq(wp.history.undo()!.entry.content, true); eq(j.get("a"), undefined);
  });
  it("通行证：没有一步、旧的一步、别的工件的一步 = 抛，什么都没动", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), other = new U.Workpiece();
    const s = wp.begin(); j.set(s.pass, "a", 1); s.commit();
    throws(() => j.set(s.pass, "a", 2), /no step is open/);
    const t = wp.begin();
    throws(() => j.set(s.pass, "a", 2), /not the open step/);
    const o = other.begin();
    throws(() => j.set(o.pass, "a", 2), /not the open step/);
    eq(j.get("a"), 1);
    t.cancel(); o.cancel();
    throws(() => new (U.WritePass as unknown as new (k: symbol) => unknown)(Symbol("pass")), /only a Step/);
  });
  it("挂组件：名字重了、一步开着、历史不空 = 抛", () => {
    const wp = new U.Workpiece();
    new U.JsonStore(wp, "j");
    throws(() => new U.JsonStore(wp, "j"), /already a component named j/);
    const s = wp.begin();
    throws(() => new U.JsonStore(wp, "k"), /a step is open/);
    (wp.component("j") as U.JsonStore).set(s.pass, "a", 1); s.commit();
    throws(() => new Counter(wp, "n"), /history is not empty/);
    eq(wp.component("j")?.name, "j"); eq(wp.component("k"), undefined);
  });
  it("立记号：有组件说不能立 = 抛、什么都没动", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), n = new Counter(wp, "n");
    const s = wp.begin(); j.set(s.pass, "a", 1);
    eq(s.mark(), 1);
    n.markRefusal = () => "正在拖";
    throws(() => s.mark(), /component n refuses: 正在拖/);
    eq(s.marks, 1, "记号没多");
    j.set(s.pass, "a", 2); s.rewindTo(1); eq(j.get("a"), 1, "第 1 个记号还在、回得去");
    s.cancel(); eq(j.get("a"), undefined);
  });
  it("额度：不给 = 128 MB；setQuotaBytes 调小当场挤，最新的一条一直在；不是正数 = 抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    eq(wp.history.quotaBytes, 128 * 1024 * 1024);
    for (let i = 0; i < 20; i++) { const s = wp.begin(); j.set(s.pass, "a", "x".repeat(100) + i); s.commit(); }
    eq(wp.history.entries().length, 20);
    wp.history.setQuotaBytes(1);
    eq(wp.history.entries().length, 1, "只剩最新的一条"); eq(wp.history.evicted, 19);
    throws(() => wp.history.setQuotaBytes(0)); throws(() => wp.history.setQuotaBytes(Number.NaN)); throws(() => new U.Workpiece({ quotaBytes: -1 }));
    eq(wp.history.undo()!.entry.id, 20);
  });
  it("落定时游标上面等着重做的丢掉；没真变的一步不进历史、也不截掉重做", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    for (const x of [1, 2, 3]) { const s = wp.begin(); j.set(s.pass, "a", x); s.commit(); }
    wp.history.undo(); wp.history.undo();
    let s = wp.begin(); j.set(s.pass, "a", 9); j.set(s.pass, "a", 1); s.commit();
    eq(wp.history.entries().length, 3, "写了又写回原值 = 没变"); assert(wp.history.canRedo(), "重做还在");
    s = wp.begin(); j.set(s.pass, "a", 7); s.commit();
    eq(wp.history.entries().map((e) => e.id).join(","), "1,4"); eq(wp.history.canRedo(), false);
  });
});

describe("lib/undo JSON：值是冻住的", () => {
  it("交进来就深冻住；load 和 set 都是；不是 JSON 的抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const v = { x: [1, { y: 2 }] };
    j.load("a", v);
    assert(Object.isFrozen(v) && Object.isFrozen(v.x) && Object.isFrozen(v.x[1]), "深冻住");
    throws(() => j.load("a", 1), /already there/);
    const s = wp.begin();
    throws(() => j.set(s.pass, "b", { z: Number.NaN }), /not a finite number/);
    throws(() => j.set(s.pass, "b", { z: new Uint8Array(2) } as unknown as U.Json), /not a plain object/);
    const cyc: Record<string, unknown> = {}; cyc.me = cyc;
    throws(() => j.set(s.pass, "b", cyc as U.Json), /cycle/);
    throws(() => j.load("c", 1), /step is open/);
    eq(j.has("b"), false); s.cancel();
  });
});
