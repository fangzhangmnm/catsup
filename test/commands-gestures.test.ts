// test/commands-gestures.test.ts —— 第七刀第二段：命令表和手势（施工单第四节第 11–18 条）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
// 只用 lib/commands、lib/workpiece 出口上的东西。
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandMisuseError, CommandTable, Gestures } from "../lib/commands/index.ts";
import { freeze } from "../lib/workpiece/index.ts";
import { MAT, P, ROOT, abusers, bench, bytes, etags, examples, freshWp, hist, posOf } from "./commands-examples.ts";

const setup = () => { const wp = freshWp(), t = examples(); abusers(t); return { wp, t, g: new Gestures(wp, t) }; };
const throwsLike = (f: () => unknown, ok: (e: unknown) => boolean, what: string): void => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && ok(e), `${what}：${e === null ? "没抛" : String(e)}`); };

describe("第七刀第二段：命令表", () => {
  it("同名第二次 = 抛；names 照定义的先后；没有 run / replay 不对 = 抛", () => {
    const t = new CommandTable();
    t.define("a", { run: () => 1 });
    throwsLike(() => t.define("a", { run: () => 2 }), (e) => /already/.test(String(e)), "同名");
    throwsLike(() => t.define("b", {} as never), () => true, "没有 run");
    throwsLike(() => t.define("c", { run: () => 0, replay: "maybe" as never }), () => true, "replay 不对");
    eq(t.names().join(","), "a"); eq(t.get("a")!.run(null as never, null as never, undefined), 1);
  });
});

describe("第七刀第二段：手势（第四节第 11–18 条）", () => {
  it("第 11 条：预演看到的就是落定的——加一万行、mark、预演 a、预演 b、落定 = 另一份上 do 那两条（第二条用 b）", async () => {
    const A = setup(), B = setup();
    const g = A.g.begin({ label: "加行再挪" });
    const rows = g.run({ name: "addRows", args: { count: 10000 } }) as number[];
    eq(rows.length, 10000); eq(g.mark(), 1);
    const three = rows.slice(5000, 5003);
    g.preview({ name: "moveRows", args: { rows: three, x: 7 } });
    g.preview({ name: "moveRows", args: { rows: three, x: 9 } });
    eq(g.calls.length, 2, "只留最后一次预演");
    eq(g.commit(), "committed");
    // 另一份：一个手势里直接跑那两条（两次 do 会铸两个戳，字节里的 _etag 必然不同；施工记录第 5 项）
    const gb = B.g.begin({ label: "加行再挪" });
    gb.run({ name: "addRows", args: { count: 10000 } }); gb.run({ name: "moveRows", args: { rows: three, x: 9 } }); gb.commit();
    eq(await bytes(A.wp), await bytes(B.wp), "字节一样");
    eq(JSON.stringify(A.wp.peekUndo()!.commands), JSON.stringify(B.wp.peekUndo()!.commands), "历史那一条的命令一样");
  });
  it("第 12 条：每一帧不依赖上一帧——预演甲再预演乙 = 直接预演乙（读现在的位置再加一段）", async () => {
    const A = setup(), B = setup();
    const ga = A.g.begin({ label: "挪" });
    ga.preview({ name: "moveBy", args: { guid: P(1), d: [5, 0, 0] } });
    const ra = ga.preview({ name: "moveBy", args: { guid: P(1), d: [2, 0, 0] } });
    eq(posOf(A.wp, P(1)).join(","), "2,0,0", "乙是从起点量的，不是从甲");
    ga.commit();
    const gb = B.g.begin({ label: "挪" });
    const rb = gb.preview({ name: "moveBy", args: { guid: P(1), d: [2, 0, 0] } });
    gb.commit();
    eq(ra, rb, "行号一样"); eq(await bytes(A.wp), await bytes(B.wp));
  });
  it("第 14 条：取消无痕——跑几条、立保存点、预演，cancel()；字节、戳、历史条数、工作台、isDirty 都和开手势之前一样", async () => {
    const { wp, g } = setup();
    await bytes(wp);
    const b0 = await bytes(wp), e0 = etags(wp), n0 = wp.history.length, w0 = bench(wp), d0 = wp.isDirty();
    const x = g.begin({ label: "试" });
    x.run({ name: "place", args: { guid: P(2), x: 3 } }); x.run({ name: "select", args: { rows: [1] } }); x.mark();
    x.run({ name: "setProp", args: { guid: MAT, name: "c", value: [1, 2] } }); x.mark();
    x.preview({ name: "moveBy", args: { guid: P(2), d: [1, 1, 1] } });
    x.cancel();
    assert(x.closed && g.open === null, "关了");
    eq(await bytes(wp), b0); eq(etags(wp), e0); eq(wp.history.length, n0); eq(bench(wp), w0); eq(wp.isDirty(), d0);
  });
  it("第 15 条：净变化是零 = nothing，历史没多、戳没变；一条都没跑就落定 = nothing", () => {
    const { wp, g } = setup();
    const e0 = etags(wp), n0 = wp.history.length, seq = wp.historySeq;
    let x = g.begin({ label: "挪出去再挪回来" });
    x.run({ name: "moveTo", args: { guid: P(1), to: [4, 4, 4] } }); x.mark();
    x.preview({ name: "moveTo", args: { guid: P(1), to: [0, 0, 0] } });
    eq(x.commit(), "nothing"); eq(wp.history.length, n0); eq(etags(wp), e0); eq(wp.historySeq, seq);
    x = g.begin({ label: "空的" });
    eq(x.commit(), "nothing"); eq(wp.history.length, n0); assert(g.open === null);
  });
  it("第 16 条：命令抛了——原来的错；工件、calls、marks 和调之前一样（乙还在）；接着落定成", () => {
    const { wp, g } = setup();
    const x = g.begin({ label: "抛" });
    x.run({ name: "place", args: { guid: P(2), x: 1 } }); x.mark();
    x.preview({ name: "moveBy", args: { guid: P(2), d: [0, 5, 0] } });
    const calls0 = JSON.stringify(x.calls), pos0 = posOf(wp, P(2)).join(",");
    throwsLike(() => x.preview({ name: "throwHalf" }), (e) => (e as Error).message === "half done", "原来的错");
    eq(JSON.stringify(x.calls), calls0); eq(x.marks, 1); eq(posOf(wp, P(2)).join(","), pos0, "乙还在");
    eq(wp.asset(MAT)!.property("half"), undefined, "写的那一半没了"); eq(wp.workbench("half"), undefined);
    throwsLike(() => x.run({ name: "throwHalf" }), (e) => (e as Error).message === "half done", "run 抛");
    eq(JSON.stringify(x.calls), calls0); eq(posOf(wp, P(2)).join(","), pos0);
    eq(x.commit(), "committed");
    eq(posOf(wp, P(2)).join(","), "1,5,0"); eq(wp.peekUndo()!.commands.length, 2);
  });
  it("第 16 条之二：退到保存点之后再抛——还算数的只剩保存点之前的，抛了也一样", () => {
    const { wp, g } = setup();
    const x = g.begin({ label: "抛" });
    x.run({ name: "place", args: { guid: P(2), x: 1 } }); x.mark(); x.run({ name: "place", args: { guid: P(3), x: 2 } });
    x.backTo(1);
    eq(x.calls.length, 1); eq(wp.parts.rowOf(ROOT, P(3)), undefined, "P(3) 没了");
    throwsLike(() => x.run({ name: "throwHalf" }), () => true, "抛");
    eq(x.calls.length, 1); assert(wp.parts.rowOf(ROOT, P(2)) !== undefined);
    throwsLike(() => x.backTo(2), () => true, "backTo 超了"); throwsLike(() => x.backTo(0.5), () => true, "backTo 不是整数");
    eq(x.marks, 1); x.cancel();
  });
  it("第 17 条：3.7 的表——已经开着又 begin / do 抛、什么都没动；关了还调抛", () => {
    const { wp, g } = setup();
    const x = g.begin({ label: "开着" }); x.run({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    throwsLike(() => g.begin({ label: "又一个" }), () => true, "begin");
    throwsLike(() => g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 2 } }), () => true, "do");
    eq(wp.asset(MAT)!.property("k"), 1); assert(g.open === x && !x.closed);
    x.commit();
    for (const [n, f] of [["run", () => x.run({ name: "select", args: { rows: [] } })], ["mark", () => x.mark()], ["backTo", () => x.backTo(0)], ["preview", () => x.preview({ name: "select", args: { rows: [] } })], ["commit", () => x.commit()], ["cancel", () => x.cancel()]] as const)
      throwsLike(f, (e) => /closed/.test(String(e)), `关了还调 ${n}`);
  });
  it("第 17 条：命令越权（落定 / 取消 / 立保存点 / 退回 / 试查 / 撤销 / 吞掉了也算）= CommandMisuseError，这一步取消、手势关掉", async () => {
    for (const what of ["commit", "cancel", "savepoint", "rewind", "check", "undo", "swallow"]) {
      const { wp, g } = setup();
      const b0 = await bytes(wp), n0 = wp.history.length;
      const x = g.begin({ label: "越权" }); x.run({ name: "place", args: { guid: P(2), x: 1 } });
      throwsLike(() => x.run({ name: `abuse-${what}` }), (e) => e instanceof CommandMisuseError, what);
      assert(x.closed && g.open === null, `${what}：手势关了`);
      eq(await bytes(wp), b0, `${what}：这一步取消了`); eq(wp.history.length, n0, what);
    }
  });
  it("第 17 条：名字不认识、参数写不成 JSON = 抛，什么都没动；do 的也一样；调的人之后改手上那份不影响", () => {
    const { wp, g } = setup();
    const n0 = wp.history.length;
    throwsLike(() => g.do({ name: "nope" }), () => true, "do 不认识"); eq(wp.history.length, n0); assert(g.open === null);
    throwsLike(() => g.do({ name: "setProp", args: { guid: MAT, name: "v", value: NaN } }), () => true, "do NaN"); eq(wp.history.length, n0);
    const x = g.begin({ label: "x" });
    throwsLike(() => x.run({ name: "nope" }), () => true, "run 不认识");
    throwsLike(() => x.preview({ name: "setProp", args: { guid: MAT, name: "v", value: { a: undefined } as never } }), () => true, "preview undefined");
    eq(x.calls.length, 0);
    const mine = { guid: MAT, name: "v", value: [1] }; x.run({ name: "setProp", args: mine }); (mine.value as number[]).push(2);
    eq(JSON.stringify(x.calls[0].args), `{"guid":"${MAT}","name":"v","value":[1]}`); eq(JSON.stringify(wp.asset(MAT)!.property("v")), "[1]");
    assert(Object.isFrozen(x.calls[0]) && Object.isFrozen((x.calls[0].args as { value: number[] }).value), "冻住");
    x.cancel();
  });
  it("第 17 条：手势开着时绕开底座开一步、撤销、重做、freeze = 工件抛；忘了关 = 下一次 begin 抛，beforeSave(leaving) 关得掉", () => {
    const { wp, g } = setup();
    const x = g.begin({ label: "开着" }); x.run({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    throwsLike(() => wp.begin({ name: "直接" }), () => true, "直接 begin");
    throwsLike(() => wp.undo(), () => true, "直接 undo");
    throwsLike(() => wp.redo(), () => true, "直接 redo");
    throwsLike(() => freeze(wp), () => true, "freeze");
    assert(!x.closed); eq(wp.asset(MAT)!.property("k"), 1);
    throwsLike(() => g.begin({ label: "忘了关" }), () => true, "下一次 begin");
    eq(g.beforeSave("leaving"), "go"); assert(g.open === null && x.closed); freeze(wp);
  });
  it("第 18 条：底座手上的不跟着帧数涨——预演一千帧之后，手势上数得出的和预演一帧一样", () => {
    const { wp, g } = setup();
    const x = g.begin({ label: "拖" });
    x.run({ name: "place", args: { guid: P(2), x: 0 } }); x.mark();
    x.preview({ name: "moveBy", args: { guid: P(2), d: [0, 0, 0] } });
    const one = JSON.stringify([x.calls.length, x.marks, x.deferred, wp.history.length]);
    for (let i = 1; i <= 1000; i++) x.preview({ name: "moveBy", args: { guid: P(2), d: [i, 0, 0] } });
    eq(JSON.stringify([x.calls.length, x.marks, x.deferred, wp.history.length]), one);
    eq(posOf(wp, P(2)).join(","), "1000,0,0");
    x.commit();
  });
  it("do：交回命令的返回值；抛了 = 什么都没变（工件、历史）", async () => {
    const { wp, g } = setup();
    const r = g.do({ name: "place", args: { guid: P(2), x: 1 } });
    assert(typeof r === "number"); eq(wp.peekUndo()!.commands[0].name, "place");
    const b0 = await bytes(wp), n0 = wp.history.length;
    throwsLike(() => g.do({ name: "throwHalf" }), () => true, "do 抛");
    eq(await bytes(wp), b0); eq(wp.history.length, n0); assert(g.open === null);
    eq(g.do({ name: "select", args: { rows: [3] } }), undefined); eq(bench(wp), "selection=[3]");
    eq(hist(wp).length > 0, true);
  });
});

describe("第七刀第二段：lib/commands 只 import lib/workpiece 的出口（第三节开头）", () => {
  it("每个文件的 import 只有 ../workpiece/index.ts 和自己目录里的", () => {
    const fs = require_fs();
    const bad: string[] = [];
    for (const f of fs.readdirSync("lib/commands")) {
      if (!/\.ts$/.test(f)) continue;
      for (const m of fs.readFileSync(`lib/commands/${f}`, "utf8").matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)) if (m[1] !== "../workpiece/index.ts" && !m[1].startsWith("./")) bad.push(`${f} → ${m[1]}`);
    }
    eq(bad.join(" | "), "");
  });
});
function require_fs(): { readdirSync(p: string): string[]; readFileSync(p: string, e: string): string } { return FS; }
const FS = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: string): string };
