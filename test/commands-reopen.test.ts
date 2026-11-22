// test/commands-reopen.test.ts —— 第七刀第四段：重新打开、会话、重放（施工单第四节第 23–29 条、3.5、3.6）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandMisuseError, Gestures, PANEL } from "../lib/commands/index.ts";
import { RuleRefusedError, encode, freeze, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { MAT, MESH, P, ROOT, bench, bytes, etags, examples, freshWp, hist, posOf } from "./commands-examples.ts";

const dec = new TextDecoder();
/** 字节，去掉戳和时刻（重新打开再落定会多铸戳：撤销不把戳的计数退回去；3.5 第 2 条「戳和时刻除外」）。 */
async function bytesNoStamps(wp: Workpiece): Promise<string> {
  const m = await encode(freeze(wp, { writtenBy: "test" }));
  return [...m.keys()].sort().map((k) => {
    const v = m.get(k)!;
    if (!k.endsWith(".json")) return `${k}:${Array.from(v).join(",")}`;
    return `${k}:${dec.decode(v).replace(/"_etag":\s*"[^"]*"/g, "").replace(/"_timestamp":\s*"[^"]*"/g, "")}`;
  }).join("|");
}
const setup = () => {
  const wp = freshWp(), t = examples();
  t.define("placeOf", { run: (_wp, s, a) => { const x = a as { guid: Guid; of: Guid }; return s.addPart(ROOT, { guid: x.guid, of: x.of }); } });
  return { wp, t, g: new Gestures(wp, t) };
};
const cmds = (wp: Workpiece, n: number) => JSON.stringify(wp.history.slice(-n).map((h) => h.commands));
const sess = (wp: Workpiece, n: number) => wp.history.slice(-n).map((h) => h.session ?? "-").join(",");

describe("第七刀第四段：重新打开（第 23–27 条）", () => {
  it("第 23 条：重新打开一条 = 当初就用新参数做", async () => {
    const A = setup(), B = setup();
    A.g.do({ name: "moveTo", args: { guid: P(1), to: [1, 0, 0] } });
    const x = A.g.reopen()!;
    assert(x !== null); eq(JSON.stringify(x.reopened), JSON.stringify([[{ name: "moveTo", args: { guid: P(1), to: [1, 0, 0] } }]]));
    eq(x.marks, 1); eq(posOf(A.wp, P(1)).join(","), "1,0,0", "打开之后数据和打开之前一样");
    x.backTo(0); x.run({ name: "moveTo", args: { guid: P(1), to: [2, 0, 0] } });
    eq(x.commit(), "committed");
    B.g.do({ name: "moveTo", args: { guid: P(1), to: [2, 0, 0] } });
    eq(await bytesNoStamps(A.wp), await bytesNoStamps(B.wp)); eq(A.wp.history.length, B.wp.history.length); eq(cmds(A.wp, 1), cmds(B.wp, 1));
  });
  it("第 24 条：不改就落定 = restored、取消 = 一样；字节、戳、history 逐条都和打开之前一样；重做那一头原来的还在", async () => {
    for (const how of ["commit", "cancel", "leaving", "interrupt"] as const) {
      const { wp, g } = setup();
      g.do({ name: "moveTo", args: { guid: P(1), to: [1, 0, 0] } }, { session: "s1" });
      g.do({ name: "select", args: { rows: [1] } }, { session: "s1" });
      g.do({ name: "setProp", args: { guid: MAT, name: "z", value: 3 } });
      wp.undo();   // 重做那一头有一条
      const b0 = await bytes(wp), e0 = etags(wp), h0 = hist(wp), w0 = bench(wp);
      const x = g.reopen(2)!;
      assert(x !== null, how); eq(x.session, "s1"); eq(x.marks, 2);
      if (how === "commit") eq(x.commit(), "restored");
      else if (how === "cancel") x.cancel();
      else if (how === "leaving") eq(g.beforeSave("leaving"), "go");
      else eq(g.interrupt(), "cancel");
      assert(g.open === null, how);
      eq(await bytes(wp), b0, how); eq(etags(wp), e0, how); eq(hist(wp), h0, how); eq(bench(wp), w0, how);
      assert(wp.redo() !== null, `${how}：重做那一头原来的那条还在`); eq(wp.asset(MAT)!.property("z"), 3);
    }
  });
  it("第 25 条：重新打开三条、改第一条 = 从头用新参数做三次；历史还是三条、记号还在；条数对不上 = 抛、手势还开着", async () => {
    const A = setup(), B = setup();
    const three = (g: Gestures, x: number) => {
      g.do({ name: "place", args: { guid: P(2), x } }, { session: "knife" });
      g.do({ name: "moveBy", args: { guid: P(2), d: [1, 0, 0] } }, { session: "knife" });
      g.do({ name: "setProp", args: { guid: MAT, name: "n", value: 1 } }, { session: "knife" });
    };
    three(A.g, 1); three(B.g, 5);
    const n0 = A.wp.history.length;
    const x = A.g.reopen(3)!;
    eq(x.calls.length, 3); eq(x.marks, 3);
    x.backTo(0);
    x.run({ name: "place", args: { guid: P(2), x: 5 } }); x.mark();
    x.run({ name: "moveBy", args: { guid: P(2), d: [1, 0, 0] } }); x.mark();
    // 先试一次条数对不上
    x.run({ name: "select", args: { rows: [] } }); x.run({ name: "select", args: { rows: [1] } });   // 四条 ≠ 原来的 1 + 1 + 1
    let e: unknown = null; try { x.commit(); } catch (y) { e = y; }
    assert(e instanceof Error && !x.closed, "条数对不上 = 抛、手势还开着");
    x.backTo(2); x.run({ name: "setProp", args: { guid: MAT, name: "n", value: 1 } });
    eq(x.commit(), "committed");
    eq(posOf(A.wp, P(2)).join(","), "6,0,0");
    eq(await bytesNoStamps(A.wp), await bytesNoStamps(B.wp)); eq(A.wp.history.length, n0, "还是三条");
    eq(cmds(A.wp, 3), cmds(B.wp, 3)); eq(sess(A.wp, 3), "knife,knife,knife");
  });
  it("第 26 条：重新打开三条、第二条照新参数会被规矩拒 = RuleRefusedError、手势还开着、样子没变；cancel 之后和打开之前逐样一样", async () => {
    const { wp, g } = setup();
    g.do({ name: "place", args: { guid: P(2), x: 1 } }, { session: "k" });
    g.do({ name: "placeOf", args: { guid: P(3), of: MESH } }, { session: "k" });
    g.do({ name: "setProp", args: { guid: MAT, name: "n", value: 1 } }, { session: "k" });
    const b0 = await bytes(wp), e0 = etags(wp), h0 = hist(wp);
    const x = g.reopen(3)!;
    x.backTo(1); x.run({ name: "placeOf", args: { guid: P(3), of: ROOT } }); x.mark(); x.run({ name: "setProp", args: { guid: MAT, name: "n", value: 1 } }); x.mark();
    const calls0 = JSON.stringify(x.calls);
    let e: unknown = null; try { x.commit(); } catch (y) { e = y; }
    assert(e instanceof RuleRefusedError, `RuleRefusedError：${e}`); assert(!x.closed && g.open === x);
    eq(JSON.stringify(x.calls), calls0); eq(x.marks, 3); eq(wp.parts.of(wp.parts.rowOf(ROOT, P(3))!), ROOT, "样子没变");
    x.backTo(2); eq(wp.parts.of(wp.parts.rowOf(ROOT, P(3))!), ROOT, "保存点也还在");
    x.cancel();
    eq(await bytes(wp), b0); eq(etags(wp), e0); eq(hist(wp), h0);
  });
  it("第 27 条：打不开的五种都交 null、什么都没动", async () => {
    const { wp, g, t } = setup();
    const snap = async () => `${await bytes(wp)}#${hist(wp)}#${bench(wp)}`;
    // 不认识的名字：最早那条（搭）是工件自己的，命令表里没有
    eq(g.reopen(wp.history.length), null, "名字不认识");
    g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    g.do({ name: "select", args: { rows: [2] } });
    const s0 = await snap();
    eq(g.reopen(0), null); eq(g.reopen(1.5), null); eq(g.reopen(-1), null, "n 不是 ≥ 1 的整数");
    eq(g.reopen(99), null, "没有那么多条");
    const x = g.begin({ label: "开着" }); eq(g.reopen(), null, "已经有手势开着"); x.cancel();
    eq(await snap(), s0);
    const N = setup();
    N.t.define("strokeX", { replay: "none", run: (_wp, s) => { s.setProperty(MAT, "q", 1); } });
    N.g.do({ name: "strokeX" }); const n0 = hist(N.wp); eq(N.g.reopen(), null, "none 的命令"); eq(hist(N.wp), n0); void t;
    // 撤到一半撤不动：锁着时只写工作台的那条撤得动，改了 asset 的那条撤不动
    wp.setLocked(true);
    eq(g.reopen(2), null, "撤不动");
    eq(await snap(), s0, "撤掉的重做回去了"); wp.setLocked(false);
  });
  it("重新打开一条带记号的、改了再落定 = 记号照旧（3.5：用最上面那条的记号）", () => {
    const { wp, g } = setup();
    g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } }, { session: "s9" });
    const x = g.reopen()!; eq(x.session, "s9"); x.backTo(0); x.run({ name: "setProp", args: { guid: MAT, name: "k", value: 2 } });
    eq(x.commit(), "committed"); eq(sess(wp, 1), "s9"); eq(JSON.stringify(g.topSession()), `{"session":"s9","count":1}`);
  });
  it("重新打开一条、改成一条命令都没有 = nothing，原来那条留在重做那一头", () => {
    const { wp, g } = setup();
    g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    const n0 = wp.history.length;
    const x = g.reopen()!; x.backTo(0); eq(x.commit(), "nothing");
    eq(wp.peekUndo()!.commands[0].name, "搭", "撤销那一头少了它"); eq(wp.history.length, n0, "history 连重做那一头一起算"); eq(wp.asset(MAT)!.property("k"), undefined);
    wp.redo(); eq(wp.asset(MAT)!.property("k"), 1);
  });
  it("PANEL 小表开重新打开：撤销键取消 = 重做回来", async () => {
    const { wp, g } = setup();
    g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    const h0 = hist(wp);
    const x = g.reopen(1, PANEL)!; x.backTo(0); x.run({ name: "setProp", args: { guid: MAT, name: "k", value: 5 } });
    eq(JSON.stringify(g.undo()), `{"closed":"cancel","undone":false}`); eq(hist(wp), h0); eq(wp.asset(MAT)!.property("k"), 1);
  });
});

describe("第七刀第四段：topSession、重放（第 28、29 条）", () => {
  it("第 28 条：三条同一个记号、上面再做一条没有记号的 = null；撤销它之后 = 记号和 3", () => {
    const { wp, g } = setup();
    eq(g.topSession(), null);
    g.do({ name: "setProp", args: { guid: MAT, name: "a", value: 0 } }, { session: "other" });
    for (let i = 0; i < 3; i++) g.do({ name: "setProp", args: { guid: MAT, name: "a", value: i + 1 } }, { session: "k" });
    eq(JSON.stringify(g.topSession()), `{"session":"k","count":3}`);
    g.do({ name: "select", args: { rows: [1] } });
    eq(g.topSession(), null);
    wp.undo(); eq(JSON.stringify(g.topSession()), `{"session":"k","count":3}`);
  });
  it("第 29 条：拿做出来的历史的命令在起点一样的另一份上 replay = 字节一样；不认识的 / none 的 = 动手之前抛", async () => {
    const A = setup(), B = setup();
    const x = A.g.begin({ label: "加行再挪" });
    const rows = x.run({ name: "addRows", args: { count: 100 } }) as number[]; x.mark();
    x.preview({ name: "moveRows", args: { rows: rows.slice(0, 3), x: 7 } }); x.commit();
    A.g.do({ name: "place", args: { guid: P(2), x: 1 } }, { session: "k" });
    A.g.do({ name: "moveBy", args: { guid: P(2), d: [1, 0, 0] } }, { session: "k" });
    const y = A.g.reopen(2)!; y.backTo(0); y.run({ name: "place", args: { guid: P(2), x: 4 } }); y.mark(); y.run({ name: "moveBy", args: { guid: P(2), d: [1, 0, 0] } }); y.commit();
    const entries = A.wp.history.slice(1).map((h) => h.commands);
    B.g.replay(entries);
    eq(await bytesNoStamps(A.wp), await bytesNoStamps(B.wp)); eq(cmds(A.wp, 3), cmds(B.wp, 3)); eq(A.wp.history.length, B.wp.history.length);
    const C = setup(), h0 = hist(C.wp);
    for (const bad of [[[{ name: "nope" }]], [[{ name: "setProp", args: { guid: MAT, name: "k", value: 1 } }], [{ name: "stroke", args: { n: 1 } }]]]) {
      let e: unknown = null; try { C.g.replay(bad); } catch (z) { e = z; }
      assert(e instanceof Error, JSON.stringify(bad)); eq(hist(C.wp), h0, "什么都没动");
    }
    // 中间一条抛：前面落成的留着，错里说是第几条
    let e: unknown = null; try { C.g.replay([[{ name: "setProp", args: { guid: MAT, name: "k", value: 1 } }], [{ name: "throwHalf" }]]); } catch (z) { e = z; }
    assert(/entry 2/.test(String(e)), String(e)); eq(C.wp.asset(MAT)!.property("k"), 1); eq(C.g.open, null);
    const D = setup(); const o = D.g.begin({ label: "开着" }); let f: unknown = null; try { D.g.replay([]); } catch (z) { f = z; } assert(f instanceof Error, "开着 = 抛"); o.cancel();
    void CommandMisuseError;
  });
});
