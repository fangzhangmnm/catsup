// test/undo-gestures.test.ts —— 大刀第三刀：命令表、手势、直接写的手势、重新打开、会话记号、重放（施工单第三刀第 2–4、7 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只经 lib/undo/index.ts；写明的例外一处：定点 4 用画（src/paint-blob/painting.ts，和 test/undo.test.ts 一样）。
// 每条标了对着老的哪一条（老的 = test/commands-gestures.test.ts 的 G、commands-reopen.test.ts 的 R；编号照施工记录第三刀那张表）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { fresh, hist, key, look, posOf, strokeDirect, PT, type W } from "./undo-gestures-kit.ts";
import { OPTS, W as PW, H as PH, printOf } from "./undo-painting-kit.ts";
import { Counter } from "./undo-contract.ts";
import { Painting } from "../src/paint-blob/painting.ts";

const throwsLike = (f: () => unknown, ok: (e: unknown) => boolean, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && ok(e), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const top = (wp: U.Workpiece) => U.gestureMeta(wp.history.peek("undo"));
const at = (wp: U.Workpiece) => `${wp.history.entries().length}@${wp.history.position}`;

describe("第三刀第 2 段：命令表（老 G0）", () => {
  it("同名第二次 = 抛；名字空、没有 run = 抛；names 照定义的先后", () => {
    const t = new U.CommandTable<null>();
    t.define("b", { run: () => 1 }); t.define("a", { run: () => 2 });
    throwsLike(() => t.define("a", { run: () => 3 }), (e) => /already/.test(String(e)), "同名");
    throwsLike(() => t.define("c", {} as never), (e) => /no run/.test(String(e)), "没有 run");
    throwsLike(() => t.define("", { run: () => 0 }), (e) => /non-empty/.test(String(e)), "名字空");
    eq(t.names().join(","), "b,a"); eq(t.get("a")!.run(null, null as never, undefined), 2); eq(t.get("z"), undefined);
  });
});

describe("第三刀第 2 段：手势（老的第 11–18 条）", () => {
  it("老 G1 第 11 条：预演看到的就是落定的——加一万行、mark、预演甲、预演乙、落定 = 另一份上跑那两条（第二条用乙）", () => {
    const A = fresh(), B = fresh();
    const g = A.g.begin({ label: "加行再挪" });
    const rows = g.run({ name: "addRows", args: { count: 10000 } }) as number[];
    eq(rows.length, 10000); eq(g.mark(), 1);
    const three = rows.slice(5000, 5003);
    g.preview({ name: "moveRows", args: { rows: three, x: 7 } });
    g.preview({ name: "moveRows", args: { rows: three, x: 9 } });
    eq(g.calls.length, 2, "只留最后一次预演");
    eq(g.commit(), "committed");
    const gb = B.g.begin({ label: "加行再挪" });
    gb.run({ name: "addRows", args: { count: 10000 } }); gb.run({ name: "moveRows", args: { rows: three, x: 9 } }); gb.commit();
    eq(A.look(), B.look(), "样子一样");
    eq(JSON.stringify(top(A.wp)!.calls), JSON.stringify(top(B.wp)!.calls), "历史那一条的命令一样");
  });
  it("老 G2 第 12 条：每一帧不依赖上一帧——预演甲再预演乙 = 直接预演乙（读现在的位置再加一段）", () => {
    const A = fresh(), B = fresh();
    const ga = A.g.begin({ label: "挪" });
    ga.preview({ name: "moveBy", args: { id: 1, d: [5, 0, 0] } });
    const ra = ga.preview({ name: "moveBy", args: { id: 1, d: [2, 0, 0] } });
    eq(posOf(A.w, 1).join(","), "2,0,0", "乙是从起点量的，不是从甲");
    ga.commit();
    const gb = B.g.begin({ label: "挪" });
    const rb = gb.preview({ name: "moveBy", args: { id: 1, d: [2, 0, 0] } });
    gb.commit();
    eq(ra, rb); eq(A.look(), B.look());
  });
  it("老 G3 第 14 条：取消无痕——跑几条、立记号、预演，cancel()；样子、历史的条数和游标都和开手势之前一样", () => {
    const { wp, g, look: lk } = fresh();
    g.do({ name: "setProp", args: { name: "k", value: 1 } }); g.do({ name: "setProp", args: { name: "k", value: 2 } }); wp.history.undo();
    const l0 = lk(), h0 = hist(wp), a0 = at(wp);
    const x = g.begin({ label: "试" });
    x.run({ name: "place", args: { id: 2, x: 3 } }); x.run({ name: "select", args: { rows: [1] } }); x.mark();
    x.run({ name: "setProp", args: { name: "c", value: [1, 2] } }); x.mark();
    x.preview({ name: "moveBy", args: { id: 2, d: [1, 1, 1] } });
    x.cancel();
    assert(x.closed && g.open === null, "关了");
    eq(lk(), l0); eq(hist(wp), h0); eq(at(wp), a0); assert(wp.history.canRedo(), "重做那一头没被截掉");
  });
  it("老 G4 第 15 条：净变化是零 = nothing，历史没多；一条都没跑就落定 = nothing", () => {
    const { wp, g } = fresh();
    const a0 = at(wp);
    let x = g.begin({ label: "挪出去再挪回来" });
    x.run({ name: "moveTo", args: { id: 1, to: [4, 4, 4] } }); x.mark();
    x.preview({ name: "moveTo", args: { id: 1, to: [0, 0, 0] } });
    eq(x.commit(), "nothing"); eq(at(wp), a0);
    x = g.begin({ label: "空的" });
    eq(x.commit(), "nothing"); eq(at(wp), a0); assert(g.open === null && wp.open === null);
  });
  it("老 G5 第 16 条：命令抛了——原来的错；样子、calls、marks 和调之前一样（乙还在）；接着落定成", () => {
    const { wp, w, g } = fresh();
    const x = g.begin({ label: "抛" });
    x.run({ name: "place", args: { id: 2, x: 1 } }); x.mark();
    x.preview({ name: "moveBy", args: { id: 2, d: [0, 5, 0] } });
    const calls0 = JSON.stringify(x.calls), l0 = look(w);
    throwsLike(() => x.preview({ name: "throwHalf" }), (e) => (e as Error).message === "half done", "原来的错");
    eq(JSON.stringify(x.calls), calls0); eq(x.marks, 1); eq(look(w), l0, "乙还在、写的那一半没了");
    throwsLike(() => x.run({ name: "throwHalf" }), (e) => (e as Error).message === "half done", "run 抛");
    eq(JSON.stringify(x.calls), calls0); eq(look(w), l0);
    eq(x.commit(), "committed");
    eq(posOf(w, 2).join(","), "1,5,0"); eq(top(wp)!.calls.length, 2);
  });
  it("老 G6 第 16 条之二：回到记号之后再抛——还算数的只剩记号之前的，抛了也一样；backTo 不对 = 抛、什么都没动", () => {
    const { w, g } = fresh();
    const x = g.begin({ label: "抛" });
    x.run({ name: "place", args: { id: 2, x: 1 } }); x.mark(); x.run({ name: "place", args: { id: 3, x: 2 } });
    x.backTo(1);
    eq(x.calls.length, 1); eq(w.doc.has(key(3)), false, "p:3 没了");
    throwsLike(() => x.run({ name: "throwHalf" }), () => true, "抛");
    eq(x.calls.length, 1); eq(w.doc.has(key(2)), true);
    const l0 = look(w);
    throwsLike(() => x.backTo(2), () => true, "backTo 超了"); throwsLike(() => x.backTo(0.5), () => true, "backTo 不是整数");
    eq(x.marks, 1); eq(look(w), l0); x.cancel();
  });
  it("老 G7 第 17 条：已经开着又 begin / do / replay 抛、什么都没动（核心有一步开着也一样）；关了还调抛；label、session 不对 = 抛", () => {
    const { wp, w, g } = fresh();
    const x = g.begin({ label: "开着" }); x.run({ name: "setProp", args: { name: "k", value: 1 } });
    throwsLike(() => g.begin({ label: "又一个" }), (e) => /still open/.test(String(e)), "begin");
    throwsLike(() => g.do({ name: "setProp", args: { name: "k", value: 2 } }), () => true, "do");
    throwsLike(() => g.replay([]), () => true, "replay");
    eq((w.doc.get("mat") as { k: number }).k, 1); assert(g.open === x && !x.closed);
    x.commit();
    for (const [n, f] of [["run", () => x.run({ name: "select", args: { rows: [] } })], ["mark", () => x.mark()], ["backTo", () => x.backTo(0)], ["preview", () => x.preview({ name: "select", args: { rows: [] } })], ["changed", () => x.changed()], ["flush", () => x.flush()], ["commit", () => x.commit()], ["cancel", () => x.cancel()]] as const)
      throwsLike(f, (e) => /closed/.test(String(e)), `关了还调 ${n}`);
    const s = wp.begin();
    throwsLike(() => g.begin({ label: "核心开着" }), (e) => /step is open/.test(String(e)), "核心有一步开着");
    throwsLike(() => g.do({ name: "select", args: { rows: [] } }), (e) => /step is open/.test(String(e)), "do");
    s.cancel();
    for (const bad of [{ label: "" }, { label: 3 }, { label: "x", session: "" }, { label: "x", session: 1 }, { label: "x", direct: "yes" }, null])
      throwsLike(() => g.begin(bad as never), () => true, `begin ${JSON.stringify(bad)}`);
    assert(g.open === null && wp.open === null, "什么都没开");
  });
  it("老 G8 第 17 条 / 新定点 6：命令经 w 把这一步取消、立了记号（还有回到记号让个数变了）= CommandMisuseError、手势关了、这一步没留下东西", () => {
    for (const what of ["cancel", "mark", "rewind"]) {
      const { wp, g, look: lk } = fresh({ leak: true });
      g.do({ name: "setProp", args: { name: "k", value: 1 } }); g.do({ name: "setProp", args: { name: "k", value: 2 } }); wp.history.undo();
      const l0 = lk(), h0 = hist(wp), a0 = at(wp);
      const x = g.begin({ label: "越权" }); x.run({ name: "place", args: { id: 2, x: 1 } });
      if (what === "rewind") x.mark();
      throwsLike(() => x.run({ name: `abuse-${what}` }), (e) => e instanceof U.CommandMisuseError, what);
      assert(x.closed && g.open === null && wp.open === null, `${what}：手势关了、这一步关了`);
      eq(lk(), l0, `${what}：这一步没留下东西`); eq(hist(wp), h0, what); eq(at(wp), a0, what); assert(wp.history.canRedo(), `${what}：重做那一头还在`);
    }
  });
  it("第四刀第 4 节（改了意思）：命令经 w 把这一步落定 = CommandMisuseError、手势关了，但历史里多出半截的一条（不是手势落定的，重做那一头没了）；撤它回到手势开头之前", () => {
    // 拿掉临时换门之后，手势防不住「命令真落定了」：防它靠的是第 5 节写的面上摸不到核心。这里把会发生什么写清楚。
    for (const what of ["commit", "commit-empty", "swallow-commit"]) {
      const { wp, g, look: lk } = fresh({ leak: true });
      g.do({ name: "setProp", args: { name: "k", value: 1 } }); g.do({ name: "setProp", args: { name: "k", value: 2 } }); wp.history.undo();
      const l0 = lk(), n0 = wp.history.entries().length;
      const x = g.begin({ label: "越权" }); x.run({ name: "place", args: { id: 2, x: 1 } });
      throwsLike(() => x.run({ name: `abuse-${what}` }), (e) => e instanceof U.CommandMisuseError && /closed the step/.test(String(e)), what);
      assert(x.closed && g.open === null && wp.open === null, `${what}：手势关了、这一步关了`);
      eq(wp.history.entries().length, n0, `${what}：重做那一头那条被顶掉、多出半截的一条（条数一样）`);
      eq(U.gestureMeta(wp.history.peek("undo")), null, `${what}：半截那条不是手势落定的`);
      assert(!wp.history.canRedo(), `${what}：重做那一头没了`);
      assert(lk() !== l0, `${what}：样子 = 半截落定的`);
      wp.history.undo(); eq(lk(), l0, `${what}：撤半截那条 = 回到手势开头之前`);
    }
  });
  it("老 G8 的另两种：命令里叫撤销 = 核心自己抛，照「命令抛了」走、不算越权；命令吞掉核心抛的撤销 = 什么都没发生、不算越权（吞掉落定的那条第四刀改了意思，见上一条）", () => {
    const { w, g } = fresh({ leak: true });
    const x = g.begin({ label: "x" }); x.run({ name: "place", args: { id: 2, x: 1 } });
    const l0 = look(w);
    throwsLike(() => x.run({ name: "abuse-undo" }), (e) => !(e instanceof U.CommandMisuseError) && /step is open/.test(String(e)), "撤销");
    assert(!x.closed); eq(look(w), l0); eq(x.calls.length, 1);
    x.run({ name: "abuse-swallow-undo" });
    assert(!x.closed, "吞掉了 = 手势照旧开着"); eq(x.calls.length, 2); eq((w.doc.get("mat") as { x: number }).x, 1, "命令自己写的那一下照常算");
    eq(x.commit(), "committed");
  });
  it("老 G9 第 17 条：名字不认识、参数不是 JSON = 抛，什么都没动；do 的也一样；记下的是冻住的一份，调的人之后改手上那份不影响", () => {
    const { wp, w, g } = fresh();
    const a0 = at(wp);
    throwsLike(() => g.do({ name: "nope" }), () => true, "do 不认识"); eq(at(wp), a0); assert(g.open === null && wp.open === null);
    throwsLike(() => g.do({ name: "setProp", args: { name: "v", value: NaN } }), () => true, "do NaN"); eq(at(wp), a0); assert(g.open === null);
    const x = g.begin({ label: "x" });
    throwsLike(() => x.run({ name: "nope" }), () => true, "run 不认识");
    throwsLike(() => x.preview({ name: "setProp", args: { name: "v", value: { a: undefined } as never } }), () => true, "preview undefined");
    throwsLike(() => x.run({ name: "setProp", args: { name: "v", value: new Date(0) as never } }), () => true, "不是平的对象");
    throwsLike(() => x.run(null as never), () => true, "不是 call");
    eq(x.calls.length, 0);
    const mine = { name: "v", value: [1] }; x.run({ name: "setProp", args: mine }); (mine.value as number[]).push(2);
    eq(JSON.stringify(x.calls[0].args), `{"name":"v","value":[1]}`); eq(JSON.stringify((w.doc.get("mat") as { v: number[] }).v), "[1]");
    assert(Object.isFrozen(x.calls[0]) && Object.isFrozen((x.calls[0].args as { value: number[] }).value), "冻住"); assert(!Object.isFrozen(mine), "调的人那份没被冻");
    x.cancel();
  });
  it("老 G10 第 17 条：手势开着时绕开手势开一步、撤销、重做 = 核心抛；忘了关 = 下一次 begin 抛，取消关得掉（老的 freeze 那一下：新的撤销库不认识文件，没有这一样）", () => {
    const { wp, w, g } = fresh();
    g.do({ name: "setProp", args: { name: "k", value: 0 } });
    const x = g.begin({ label: "开着" }); x.run({ name: "setProp", args: { name: "k", value: 1 } });
    throwsLike(() => wp.begin(), () => true, "直接 begin");
    throwsLike(() => wp.history.undo(), () => true, "直接 undo");
    throwsLike(() => wp.history.redo(), () => true, "直接 redo");
    assert(!x.closed); eq((w.doc.get("mat") as { k: number }).k, 1);
    throwsLike(() => g.begin({ label: "忘了关" }), () => true, "下一次 begin");
    x.cancel(); assert(g.open === null && x.closed); eq((w.doc.get("mat") as { k: number }).k, 0);
  });
  it("老 G11 第 18 条 / 新定点 11：手势手上的东西不跟着帧数涨——预演一千帧之后，calls 的条数和 marks 和预演一帧一样", () => {
    const { wp, w, g } = fresh();
    const x = g.begin({ label: "拖" });
    x.run({ name: "place", args: { id: 2, x: 0 } }); x.mark();
    x.preview({ name: "moveBy", args: { id: 2, d: [0, 0, 0] } });
    const one = JSON.stringify([x.calls.length, x.marks, at(wp)]);
    for (let i = 1; i <= 1000; i++) x.preview({ name: "moveBy", args: { id: 2, d: [i, 0, 0] } });
    eq(JSON.stringify([x.calls.length, x.marks, at(wp)]), one);
    eq(posOf(w, 2).join(","), "1000,0,0");
    x.commit();
  });
  it("老 G12：do 交回命令的返回值、label 是命令的名字；抛了 = 什么都没变（样子、历史）；只写看法的也进历史", () => {
    const { wp, w, g } = fresh();
    eq(g.do({ name: "place", args: { id: 2, x: 1 } }), key(2)); eq(top(wp)!.label, "place"); eq(top(wp)!.calls[0].name, "place");
    eq(g.do({ name: "setProp", args: { name: "s", value: 1 } }, { session: "s1" }), undefined); eq(top(wp)!.session, "s1");
    const l0 = look(w), h0 = hist(wp);
    throwsLike(() => g.do({ name: "throwHalf" }), () => true, "do 抛");
    eq(look(w), l0); eq(hist(wp), h0); assert(g.open === null && wp.open === null);
    throwsLike(() => g.do({ name: "select", args: { rows: [] } }, { session: "" }), () => true, "session 空");
    eq(hist(wp), h0);
    g.do({ name: "select", args: { rows: [3] } }); eq(JSON.stringify(w.view.get("selection")), "[3]"); eq(wp.history.peek("undo")!.note, undefined, "没装 beforeSeal = undefined");
  });
});

describe("第三刀第 2 段：新的定点 3、4、5、10", () => {
  it("定点 3：直接写的手势——拿 pass 写 JSON 和数组；mark、backTo；取消无痕；落定的那一条 direct、calls 空；run、preview 抛；走命令的读 pass 抛；reopen 交 null；replay 放不出来", () => {
    const { wp, w, g, look: lk } = fresh();
    const l0 = lk(), h0 = hist(wp);
    let x = g.begin({ label: "笔", direct: true });
    eq(x.direct, true); strokeDirect(x, w, 3); eq(x.mark(), 1); strokeDirect(x, w, 4);
    eq((w.doc.get("mat") as { stroke: number }).stroke, 4);
    x.backTo(1); eq((w.doc.get("mat") as { stroke: number }).stroke, 3); eq(w.arr.table(PT)!.column("pos")[0], 3);
    assert(x.changed().reports.has("doc"), "变的里有 doc");
    throwsLike(() => x.run({ name: "select", args: { rows: [] } }), (e) => /direct/.test(String(e)), "run");
    throwsLike(() => x.preview({ name: "select", args: { rows: [] } }), (e) => /direct/.test(String(e)), "preview");
    eq(x.calls.length, 0);
    x.cancel(); eq(lk(), l0, "取消无痕"); eq(hist(wp), h0);
    x = g.begin({ label: "笔", direct: true, session: "s" }); strokeDirect(x, w, 5); x.flush();
    eq(x.commit(), "committed");
    const m = top(wp)!;
    eq(m.direct, true); eq(m.calls.length, 0); eq(m.label, "笔"); eq(m.session, "s"); assert(Object.isFrozen(m) && Object.isFrozen(m.calls), "冻住");
    throwsLike(() => x.pass, (e) => /closed/.test(String(e)), "关了读 pass");
    x = g.begin({ label: "没写", direct: true }); eq(x.commit(), "nothing", "没有组件真变了");
    const y = g.begin({ label: "走命令" });
    throwsLike(() => y.pass, (e) => /direct/.test(String(e)), "走命令的读 pass"); y.cancel();
    const l1 = lk(), h1 = hist(wp);
    eq(g.reopen(), null, "直接写的那一条打不开"); eq(lk(), l1); eq(hist(wp), h1);
    const B = fresh();
    B.g.replay([m.calls]); eq(B.wp.history.entries().length, 0, "照它的 calls 重放 = 什么都放不出来"); assert(B.look() !== lk(), "另一份没变成这样");
  });
  it("定点 4：直接写的手势加画——开手势、painting.begin(pass) 画几下、令牌不封、每一下 flush、commit = 一条历史、撤销回得去；令牌开着时 cancel 无痕；令牌开着时 mark 抛、什么都没动", () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), p = Painting.blank(PW, PH, OPTS); bl.load("a", p);
    const g = new U.Gestures(wp, new U.CommandTable<null>(), null), k = p.kernel!, leaf = () => k.layerTree!.view().activeId!;
    const before = JSON.stringify(printOf(p));
    const frames: U.Changes[] = [];
    wp.onChanges((c) => { frames.push(c); });
    let x = g.begin({ label: "画", direct: true });
    const t = p.begin(x.pass, "pixels");
    // 每一下 flush：笔没抬也报（大刀第四刀第 2 节「不许漏报」；第三刀这里只测了 flush().why，换成下面几条）
    const blobIn = (c: U.Changes) => (c.reports.get("bl") as U.BlobsChanges | undefined)?.changed.find((b) => b.key === "a");
    for (let i = 0; i < 3; i++) {
      k.layerTiles.putRegion(leaf(), i, i, 1, 1, Uint8ClampedArray.of(9, 9, 9, 255));
      const f = x.flush();
      eq(f.why, "frame"); eq(frames.length, i + 1, `第 ${i + 1} 帧订阅的人被叫到`);
      assert(blobIn(f)?.inside?.areas.includes("picture") === true, `第 ${i + 1} 帧报告里有这张画、报的块里有画面`);
      assert(blobIn(x.changed())?.inside?.areas.includes("picture") === true, "changed() 里有它");
    }
    const mid = JSON.stringify(printOf(p));
    throwsLike(() => x.mark(), (e) => /stroke is still open/.test(String(e)), "令牌开着时 mark");
    eq(x.marks, 0); eq(t.open, true); eq(JSON.stringify(printOf(p)), mid, "什么都没动");
    eq(x.commit(), "committed"); eq(t.open, false);
    eq(frames.length, 4); assert(blobIn(frames[3])?.inside?.areas.includes("picture") === true, "落定那一次发布也有这张画");
    eq(wp.history.entries().length, 1); eq(top(wp)!.direct, true);
    wp.history.undo(); eq(JSON.stringify(printOf(p)), before, "撤销回得去"); wp.history.redo(); eq(JSON.stringify(printOf(p)), mid);
    x = g.begin({ label: "画", direct: true });
    const t2 = p.begin(x.pass, "pixels"); k.layerTiles.putRegion(leaf(), 5, 5, 1, 1, Uint8ClampedArray.of(1, 2, 3, 255)); x.flush();
    x.cancel(); eq(t2.open, false); eq(JSON.stringify(printOf(p)), mid, "取消无痕"); eq(wp.history.entries().length, 1);
  });
  it("第四刀第 2 节：画不许漏报——只画一笔就落定，落定之前的门被叫到、看得见这张画；抬笔落定之后不再叫；看法的令牌只报选区那一块（第八刀第 2 节）", () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), p = Painting.blank(PW, PH, OPTS); bl.load("a", p);
    const g = new U.Gestures(wp, new U.CommandTable<null>(), null), k = p.kernel!, leaf = () => k.layerTree!.view().activeId!;
    const seen: U.Changes[] = [], frames: U.Changes[] = [];
    wp.commitGate = (c) => { seen.push(c); };
    wp.onChanges((c) => { frames.push(c); });
    const blobIn = (c: U.Changes) => (c.reports.get("bl") as U.BlobsChanges | undefined)?.changed.find((b) => b.key === "a");
    const x = g.begin({ label: "一笔", direct: true });
    p.begin(x.pass, "pixels"); k.layerTiles.putRegion(leaf(), 1, 1, 1, 1, Uint8ClampedArray.of(1, 1, 1, 255));
    eq(x.commit(), "committed");
    eq(seen.length, 1, "门被叫到"); assert(blobIn(seen[0])?.inside?.areas.includes("picture") === true, "门看得见这张画");
    eq(frames.length, 1); assert(blobIn(frames[0]) !== undefined, "落定那一次发布有这张画");
    // 抬笔落定之后再没有东西变：别的手势开着、什么都不写，flush 不叫订阅的人，落定什么都不落
    const y = g.begin({ label: "空", direct: true }); y.flush(); eq(frames.length, 1, "不再叫"); eq(y.commit(), "nothing"); eq(seen.length, 1);
    // 看法的令牌：改选区，报的块只有选区
    const z = g.begin({ label: "选", direct: true });
    p.begin(z.pass, "sel", { view: true });
    const f = z.flush(); const r = blobIn(f);
    assert(r !== undefined && r.inside?.areas.join(",") === "selection", `看法的令牌：${JSON.stringify(r?.inside)}`);
    z.cancel();
  });
  it("定点 5：命令抛了回得去——前面跑过几条、中间有记号和没有记号两种；样子、calls、marks 和调之前一样，接着还能落定（落定的 = 另一份上照 calls 跑）", () => {
    for (const withMark of [false, true]) {
      const A = fresh();
      const x = A.g.begin({ label: "抛" });
      x.run({ name: "place", args: { id: 2, x: 1 } }); x.run({ name: "addRows", args: { count: 3 } });
      if (withMark) x.mark();
      x.run({ name: "moveRows", args: { rows: [4, 5], x: 8 } }); x.run({ name: "select", args: { rows: [4] } });
      const l0 = A.look(), c0 = JSON.stringify(x.calls), m0 = x.marks;
      for (const bad of [{ name: "throwHalf" }, { name: "place", args: { id: 2, x: 9 } }, { name: "removeItem", args: { id: 7 } }] as U.Call[]) {
        throwsLike(() => x.run(bad), () => true, `run ${bad.name}`); eq(A.look(), l0, `${withMark} run ${bad.name}`); eq(JSON.stringify(x.calls), c0); eq(x.marks, m0);
      }
      throwsLike(() => x.preview({ name: "throwHalf" }), () => true, "preview"); eq(A.look(), l0); eq(JSON.stringify(x.calls), c0); eq(x.marks, m0);
      eq(x.commit(), "committed");
      const B = fresh(); B.g.replay([top(A.wp)!.calls]); eq(A.look(), B.look(), `${withMark}：落定的 = 照 calls 跑`);
    }
  });
  it("定点 10：gestureMeta——核心直接落定的一条 = null；别人手写一个长得一样的 = null；手势落定的 = 冻住的那一份；没有那一条 = null", () => {
    const { wp, w, g } = fresh();
    eq(U.gestureMeta(undefined), null);
    let s = wp.begin(); w.doc.put(s.pass, [], ["a"], [1]); s.commit();
    eq(U.gestureMeta(wp.history.peek("undo")), null, "核心直接落定（meta 没给）");
    s = wp.begin(); w.doc.put(s.pass, [], ["a"], [2]); s.commit({ label: "x", calls: [], direct: false });
    eq(U.gestureMeta(wp.history.peek("undo")), null, "手写一个长得一样的");
    g.do({ name: "setProp", args: { name: "k", value: [1] } });
    const m = U.gestureMeta(wp.history.peek("undo"))!;
    eq(JSON.stringify(m), `{"label":"setProp","calls":[{"name":"setProp","args":{"name":"k","value":[1]}}],"direct":false}`);
    assert(Object.isFrozen(m) && Object.isFrozen(m.calls) && Object.isFrozen(m.calls[0]) && Object.isFrozen((m.calls[0].args as { value: number[] }).value), "冻住");
    assert(m === wp.history.peek("undo")!.meta, "就是历史那一条上的那一份");
  });
});

/** 只有一个计数组件的工件（对调失败、落定失败、门用）：命令 count 加 d。 */
const counted = () => {
  const wp = new U.Workpiece(), c = new Counter(wp, "c"), t = new U.CommandTable<Counter>();
  t.define("count", { run: (w, p, a) => { w.add(p, (a as { d: number }).d); } });
  return { wp, c, g: new U.Gestures(wp, t, c) };
};

describe("第三刀第 3 段：重新打开（老的第 23、24、27 条）", () => {
  it("老 R1 之二第 1 条：三条历史，reopen 只打开最上面一条——撤销那一头少一条、样子和打开之前一样、label / session / reopened 是原来那条的；取消之后逐样一样", () => {
    const { wp, w, g } = fresh();
    g.do({ name: "place", args: { id: 2, x: 1 } }); g.do({ name: "moveTo", args: { id: 2, to: [3, 0, 0] } }); g.do({ name: "setProp", args: { name: "k", value: 1 } }, { session: "s" });
    const l0 = look(w), h0 = hist(wp), a0 = at(wp);
    const x = g.reopen()!;
    assert(x !== null && g.open === x); eq(wp.history.position, 2, "撤销那一头少一条"); eq(wp.history.entries().length, 3, "原来那条在重做那一头");
    eq(look(w), l0, "打开之后样子和打开之前一样"); eq(x.label, "setProp"); eq(x.session, "s"); eq(x.marks, 1);
    eq(JSON.stringify(x.reopened), `[{"name":"setProp","args":{"name":"k","value":1}}]`); eq(JSON.stringify(x.calls), JSON.stringify(x.reopened));
    x.cancel();
    eq(look(w), l0); eq(hist(wp), h0); eq(at(wp), a0); assert(g.open === null && wp.open === null);
  });
  it("老 R3 第 23 条：重新打开一条 = 当初就用新参数做（样子、历史那一条的命令一样）", () => {
    const A = fresh(), B = fresh();
    A.g.do({ name: "moveTo", args: { id: 1, to: [1, 0, 0] } });
    const x = A.g.reopen()!;
    eq(posOf(A.w, 1).join(","), "1,0,0", "打开之后数据和打开之前一样");
    x.backTo(0); x.run({ name: "moveTo", args: { id: 1, to: [2, 0, 0] } });
    eq(x.commit(), "committed");
    B.g.do({ name: "moveTo", args: { id: 1, to: [2, 0, 0] } });
    eq(A.look(), B.look()); eq(A.wp.history.entries().length, B.wp.history.entries().length); eq(JSON.stringify(top(A.wp)!.calls), JSON.stringify(top(B.wp)!.calls));
    eq(top(A.wp)!.label, "moveTo");
  });
  it("老 R4 第 24 条（落定、取消两种；离开、打断两种在第 4 段的小表里）：不改就落定 = restored、取消 = 一样；样子、历史逐条（连 id）都和打开之前一样；重做那一头原来的还在", () => {
    for (const how of ["commit", "cancel", "same-calls-again"] as const) {
      const { wp, w, g } = fresh();
      g.do({ name: "moveTo", args: { id: 1, to: [1, 0, 0] } }, { session: "s1" });
      g.do({ name: "select", args: { rows: [1] } }, { session: "s1" });
      g.do({ name: "setProp", args: { name: "z", value: 3 } });
      wp.history.undo();
      const l0 = look(w), h0 = hist(wp), a0 = at(wp);
      const x = g.reopen()!;
      eq(x.session, "s1"); eq(x.marks, 1);
      if (how === "commit") eq(x.commit(), "restored");
      else if (how === "cancel") x.cancel();
      else { x.backTo(0); x.run({ name: "select", args: { rows: [1] } }); x.mark(); eq(x.commit(), "restored", "改了又改回同样的命令（参数照 JSON 比）"); }
      assert(g.open === null && wp.open === null, how);
      eq(look(w), l0, how); eq(hist(wp), h0, how); eq(at(wp), a0, how);
      wp.history.redo(); eq((w.doc.get("mat") as { z: number }).z, 3, `${how}：重做那一头原来的那条还在`);
    }
  });
  it("老 R5 第 27 条：打不开的都交 null、什么都没动——没有历史、最上面那条是核心直接落定的 / 手写的、名字不认识、直接写的、没有命令、手势开着、核心有一步开着、门不让撤（老的「撤不动」）", () => {
    const { wp, w, g } = fresh();
    const snap = () => `${look(w)}#${hist(wp)}#${at(wp)}`;
    eq(g.reopen(), null, "一条历史都没有");
    let s = wp.begin(); w.doc.put(s.pass, [], ["a"], [1]); s.commit();
    eq(g.reopen(), null, "核心直接落定的");
    s = wp.begin(); w.doc.put(s.pass, [], ["a"], [2]); s.commit({ label: "x", calls: [{ name: "place" }], direct: false });
    eq(g.reopen(), null, "手写一个长得一样的");
    const other = new U.CommandTable<W>(); other.define("elsewhere", { run: (ww, p) => { ww.doc.put(p, [], ["a"], [3]); } });
    new U.Gestures(wp, other, w).do({ name: "elsewhere" });
    eq(g.reopen(), null, "名字这张表里不认识");
    let x = g.begin({ label: "笔", direct: true }); strokeDirect(x, w, 1); x.commit();
    eq(g.reopen(), null, "直接写的");
    const s0 = snap();
    g.do({ name: "setProp", args: { name: "k", value: 1 } });
    const s1 = snap();
    x = g.begin({ label: "开着" }); eq(g.reopen(), null, "已经有手势开着"); x.cancel();
    s = wp.begin(); eq(g.reopen(), null, "核心有一步开着"); s.cancel();
    wp.turnHook = (dir) => { throw new U.RefusedError(dir, "锁着"); }; eq(g.reopen(), null, "撤销之前的口不让撤"); wp.turnHook = null;
    eq(snap(), s1, "什么都没动"); assert(g.open === null && wp.open === null);
    void s0;
  });
  it("老 R6：重新打开一条带会话记号的、改了再落定 = 记号照旧（用原来那条的）", () => {
    const { wp, g } = fresh();
    g.do({ name: "setProp", args: { name: "k", value: 1 } }, { session: "s9" });
    const x = g.reopen()!; x.backTo(0); x.run({ name: "setProp", args: { name: "k", value: 2 } });
    eq(x.commit(), "committed"); eq(top(wp)!.session, "s9"); eq(JSON.stringify(g.topSession()), `{"session":"s9","count":1}`);
  });
  it("老 R7：重新打开一条、改成一条命令都没有 = nothing，原来那条留在重做那一头", () => {
    const { wp, w, g } = fresh();
    g.do({ name: "place", args: { id: 2, x: 0 } });
    g.do({ name: "setProp", args: { name: "k", value: 1 } });
    const x = g.reopen()!; x.backTo(0); eq(x.commit(), "nothing");
    eq(top(wp)!.label, "place", "撤销那一头少了它"); eq(wp.history.entries().length, 2, "重做那一头还在"); eq((w.doc.get("mat") as { k?: number }).k, undefined);
    wp.history.redo(); eq((w.doc.get("mat") as { k: number }).k, 1);
  });
  it("重新打开时照记下的参数重跑抛了 = CommandMisuseError（带 cause）、原来那条重做回来、什么都没开", () => {
    const { wp, w, g, table } = fresh();
    let n = 0; table.define("flaky", { run: (ww, p) => { if (++n > 1) throw new Error("second time"); ww.doc.put(p, [], ["f"], [1]); } });
    g.do({ name: "flaky" });
    const l0 = look(w), h0 = hist(wp), a0 = at(wp);
    const e = throwsLike(() => g.reopen(), (x) => x instanceof U.CommandMisuseError, "重跑抛了");
    assert(/second time/.test(String((e as Error).cause)), "cause 是原来的");
    eq(look(w), l0); eq(hist(wp), h0); eq(at(wp), a0); assert(g.open === null && wp.open === null);
  });
  it("重新打开的手势里命令越权（取消、立记号）= CommandMisuseError、原来那条重做回来；命令落定了 = 原来那条被半截的顶掉（第四刀改了意思）；落定没成（CommitError）= 原来那条重做回来、再抛", () => {
    for (const what of ["cancel", "mark"]) {
      const K = fresh({ leak: true });
      K.g.do({ name: "setProp", args: { name: "k", value: 1 } });
      const l0 = K.look(), h0 = hist(K.wp), a0 = at(K.wp);
      const x = K.g.reopen()!;
      throwsLike(() => x.run({ name: `abuse-${what}` }), (e) => e instanceof U.CommandMisuseError, what);
      eq(K.look(), l0, what); eq(hist(K.wp), h0, what); eq(at(K.wp), a0, what);
    }
    { const K = fresh({ leak: true }), l00 = K.look();
      K.g.do({ name: "setProp", args: { name: "k", value: 1 } });
      const x = K.g.reopen()!;
      throwsLike(() => x.run({ name: "abuse-commit" }), (e) => e instanceof U.CommandMisuseError, "落定");
      eq(K.wp.history.entries().length, 1); eq(U.gestureMeta(K.wp.history.peek("undo")), null, "顶上是半截的那条"); assert(!K.wp.history.canRedo(), "原来那条回不来");
      K.wp.history.undo(); eq(K.look(), l00, "撤半截那条 = 回到原来那条之前"); }
    const { wp, c, g } = counted();
    g.do({ name: "count", args: { d: 1 } });
    const c0 = c.value, h1 = hist(wp), a1 = at(wp);
    const y = g.reopen()!; y.backTo(0); y.run({ name: "count", args: { d: 2 } });
    c.sealBomb = true;
    throwsLike(() => y.commit(), (e) => e instanceof U.CommitError, "落定没成");
    assert(y.closed && g.open === null && wp.open === null);
    eq(c.value, c0, "重做回来了"); eq(hist(wp), h1); eq(at(wp), a1);
  });
});

describe("第三刀第 3 段：新的定点 7、8、9", () => {
  it("定点 7：手势开着时历史作废——手势照旧开着；取消只是取消；不改就落定 = committed（不是 restored）", () => {
    for (const how of ["cancel", "commit"] as const) {
      const { wp, w, g } = fresh();
      g.do({ name: "place", args: { id: 2, x: 1 } }); g.do({ name: "setProp", args: { name: "k", value: 1 } });
      const l0 = look(w);
      const x = g.reopen()!;
      wp.voidHistory(w.doc, "测试");
      assert(!x.closed && g.open === x, `${how}：作废之后手势照旧开着`); eq(wp.history.entries().length, 0);
      if (how === "cancel") { x.cancel(); eq(wp.history.entries().length, 0, "没有可重做回来的"); eq((w.doc.get("mat") as { k?: number }).k, undefined, "取消只是取消"); }
      else { eq(x.commit(), "committed"); eq(look(w), l0); eq(wp.history.entries().length, 1); eq(top(wp)!.label, "setProp"); }
    }
  });
  it("定点 7 的另一半（照现在的核心）：额度调小挤不到原来那一条——核心的规矩是「最新的一条一直在」，重新打开之后剩下的最新那条就是它；所以照旧 restored（和施工单这一句对不上，写进了施工记录）", () => {
    const { wp, w, g } = fresh();
    g.do({ name: "place", args: { id: 2, x: 1 } }); g.do({ name: "setProp", args: { name: "k", value: 1 } }); g.do({ name: "select", args: { rows: [2] } }); wp.history.undo();
    const x = g.reopen()!;
    const orig = wp.history.peek("redo")!.id;
    wp.history.setQuotaBytes(1);
    eq(wp.history.entries().length, 1, "挤到只剩一条"); eq(wp.history.peek("redo")!.id, orig, "剩下的就是原来那一条");
    eq(x.commit(), "restored"); eq((w.doc.get("mat") as { k: number }).k, 1);
  });
  it("定点 8：重新打开时撤销之前的口抛 RefusedError（第八刀第 1 节：原来是门不让撤）= null、什么都没动；对调抛了 = FlipError 原样抛、什么都没开", () => {
    const { wp, c, g } = counted();
    g.do({ name: "count", args: { d: 1 } });
    const h0 = hist(wp), a0 = at(wp);
    wp.turnHook = (dir) => { throw new U.RefusedError(dir, "锁着"); };
    eq(g.reopen(), null); eq(c.value, 1); eq(hist(wp), h0); eq(at(wp), a0); assert(g.open === null && wp.open === null);
    wp.turnHook = null; c.armed = true;
    throwsLike(() => g.reopen(), (e) => e instanceof U.FlipError, "对调抛了");
    assert(g.open === null && wp.open === null); eq(wp.history.entries().length, 1);
  });
  it("定点 9：落定时订阅的人抛了（ListenerError）——手势关了、历史多了一条；重新打开改了再落定、订阅的人抛了 = 不重做回来（新的那条在、原来的没了）", () => {
    const { wp, w, g } = fresh();
    g.do({ name: "setProp", args: { name: "k", value: 1 } });
    let off = wp.onChanges(() => { throw new Error("listener"); });
    const x = g.begin({ label: "x" }); x.run({ name: "setProp", args: { name: "k", value: 2 } });
    throwsLike(() => x.commit(), (e) => e instanceof U.ListenerError, "ListenerError");
    assert(x.closed && g.open === null && wp.open === null); eq(wp.history.entries().length, 2); eq((w.doc.get("mat") as { k: number }).k, 2);
    off();
    const y = g.reopen()!; y.backTo(0); y.run({ name: "setProp", args: { name: "k", value: 5 } });
    off = wp.onChanges(() => { throw new Error("listener"); });
    throwsLike(() => y.commit(), (e) => e instanceof U.ListenerError, "ListenerError");
    off();
    assert(y.closed && g.open === null && wp.open === null);
    eq(wp.history.entries().length, 2); eq(wp.history.canRedo(), false, "没重做回来"); eq((w.doc.get("mat") as { k: number }).k, 5);
    eq(JSON.stringify(top(wp)!.calls), `[{"name":"setProp","args":{"name":"k","value":5}}]`);
  });
});

describe("第三刀第 3 段：topSession、重放（老的第 28、29 条）", () => {
  it("老 R9 第 28 条：三条同一个记号、上面再做一条没有记号的 = null；撤销它之后 = 记号和 3", () => {
    const { wp, g } = fresh();
    eq(g.topSession(), null);
    g.do({ name: "setProp", args: { name: "a", value: 0 } }, { session: "other" });
    for (let i = 0; i < 3; i++) g.do({ name: "setProp", args: { name: "a", value: i + 1 } }, { session: "k" });
    eq(JSON.stringify(g.topSession()), `{"session":"k","count":3}`);
    g.do({ name: "select", args: { rows: [1] } });
    eq(g.topSession(), null);
    wp.history.undo(); eq(JSON.stringify(g.topSession()), `{"session":"k","count":3}`);
    const s = wp.begin(); s.cancel(); assert(Object.isFrozen(g.topSession()));
  });
  it("老 R10 第 29 条：拿做出来的历史的命令在起点一样的另一份上 replay = 样子、命令一样、label 一律 replay；不认识的 / 参数不是 JSON 的 = 动手之前抛；中途一条抛 = 前面的留着、错里说第几条、带 cause；开着 = 抛", () => {
    const A = fresh(), B = fresh();
    const x = A.g.begin({ label: "加行再挪" });
    const rows = x.run({ name: "addRows", args: { count: 100 } }) as number[]; x.mark();
    x.preview({ name: "moveRows", args: { rows: rows.slice(0, 3), x: 7 } }); x.commit();
    A.g.do({ name: "place", args: { id: 2, x: 1 } }, { session: "k" });
    A.g.do({ name: "moveBy", args: { id: 2, d: [1, 0, 0] } }, { session: "k" });
    const y = A.g.reopen()!; y.backTo(0); y.run({ name: "moveBy", args: { id: 2, d: [3, 0, 0] } }); y.commit();
    const entries = A.wp.history.entries().map((e) => U.gestureMeta(e)!.calls);
    B.g.replay(entries);
    eq(A.look(), B.look()); eq(A.wp.history.entries().length, B.wp.history.entries().length);
    eq(JSON.stringify(B.wp.history.entries().map((e) => U.gestureMeta(e)!.calls)), JSON.stringify(entries));
    assert(B.wp.history.entries().every((e) => U.gestureMeta(e)!.label === "replay" && !U.gestureMeta(e)!.direct));
    const C = fresh(), h0 = hist(C.wp), l0 = C.look();
    for (const bad of [[[{ name: "nope" }]], [[{ name: "setProp", args: { name: "k", value: 1 } }], [{ name: "setProp", args: { name: "k", value: NaN } }]], [[{ name: "select", args: { rows: [] } }], "x"]])
      throwsLike(() => C.g.replay(bad as never), () => true, JSON.stringify(bad)), eq(hist(C.wp), h0, "什么都没动"), eq(C.look(), l0);
    const e = throwsLike(() => C.g.replay([[{ name: "setProp", args: { name: "k", value: 1 } }], [{ name: "throwHalf" }]]), () => true, "中途抛");
    assert(/entry 2 of 2/.test(String(e)) && /half done/.test(String((e as Error).cause)), String(e));
    eq((C.w.doc.get("mat") as { k: number }).k, 1); eq(C.wp.history.entries().length, 1); assert(C.g.open === null && C.wp.open === null);
    eq(C.w.doc.has("half") || (C.w.doc.get("mat") as { half?: number }).half !== undefined, false, "抛的那一条没留下东西");
    const D = fresh(); const o = D.g.begin({ label: "开着" }); throwsLike(() => D.g.replay([]), () => true, "开着 = 抛"); o.cancel();
    const E = fresh(); E.g.replay([[]]); eq(E.wp.history.entries().length, 0, "一条命令都没有的 entry = 不落（照落定的规矩：没有命令 = nothing）");
  });
});

void (null as unknown as W);

describe("第四刀第 4 节：手势那一层露出来的面", () => {
  it("table / history / busy 公开；workpiece 不露；命令跑的时候不动 commitGate", () => {
    const wp = new U.Workpiece(), t = new U.CommandTable<null>();
    let gateSeen: unknown = "unset";
    t.define("peek", { run: () => { gateSeen = wp.commitGate; } });
    const g = new U.Gestures(wp, t, null);
    assert(g.table === t, "table 就是交进来的那张"); assert(g.history === wp.history, "history 就是核心的历史");
    assert(!("workpiece" in g) && (g as unknown as Record<string, unknown>).workpiece === undefined, "workpiece 不露");
    eq(g.busy, false);
    const x = g.begin({ label: "a" }); eq(g.busy, true, "手势开着");
    const mine = () => {}; wp.commitGate = mine;
    x.run({ name: "peek" }); assert(gateSeen === mine, "命令跑的时候门还是原来那个"); wp.commitGate = null;
    x.cancel(); eq(g.busy, false);
    const s = wp.begin(); eq(g.busy, true, "核心有一步开着"); s.cancel(); eq(g.busy, false);
  });
});

describe("第八刀之后的小修第二处：重跑时口说不让 = RefusedError，不贴「命令用错了」", () => {
  const rig = () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", 0); j.load("b", 0);
    const t = new U.CommandTable<U.JsonStore>();
    t.define("set", { run: (s, p, x) => { const { k, v } = x as { k: string; v: number }; s.put(p, [], [k], [v]); } });
    const g = new U.Gestures(wp, t, j);
    const gate = { write: true, redo: true };
    wp.writeHook = (_n, _w, what) => { if (!gate.write) throw new U.RefusedError(what, "不让"); };
    wp.turnHook = (dir) => { if (dir === "redo" && !gate.redo) throw new U.RefusedError(dir, "不让"); };
    return { wp, g, gate, look: () => `${j.get("a")},${j.get("b")}` };
  };
  const set = (k: string, v: number) => ({ name: "set", args: { k, v } });
  it("先跑一条、口从此不让、再跑一条 = 抛的是 RefusedError 本身；手势关了；样子回到手势开始之前；没进历史", () => {
    const r = rig(), x = r.g.begin({ label: "两条" });
    x.run(set("a", 1));
    r.gate.write = false;
    throwsLike(() => x.run(set("b", 2)), (e) => e instanceof U.RefusedError && !(e instanceof U.CommandMisuseError), "抛的是 RefusedError");
    assert(x.closed, "手势关了"); eq(r.g.open, null); eq(r.look(), "0,0"); eq(at(r.wp), "0@0");
  });
  it("预演也一样：上一次预演的那一条重跑被拒 = RefusedError、手势关了、样子回到开头", () => {
    const r = rig(), x = r.g.begin({ label: "预演" });
    x.preview(set("a", 1));
    r.gate.write = false;
    throwsLike(() => x.preview(set("a", 2)), (e) => e instanceof U.RefusedError, "抛的是 RefusedError");
    assert(x.closed); eq(r.look(), "0,0"); eq(at(r.wp), "0@0");
  });
  it("重新打开的那一种：重跑被拒 = RefusedError、手势关了、原来那一条回来了", () => {
    const r = rig(), x = r.g.begin({ label: "原来的" }); x.run(set("a", 1)); x.commit();
    const y = r.g.reopen()!; assert(y !== null, "打开了");
    y.run(set("b", 2));
    r.gate.write = false;
    throwsLike(() => y.run(set("a", 3)), (e) => e instanceof U.RefusedError && !(e instanceof U.CommandMisuseError), "抛的是 RefusedError");
    assert(y.closed); eq(r.look(), "1,0", "原来那一条回来了"); eq(at(r.wp), "1@1");
  });
  it("收尾的路上又有抛的（重做回来被拒）= CommandMisuseError，cause 是那个 RefusedError，路上抛的在 suppressed", () => {
    const r = rig(), x = r.g.begin({ label: "原来的" }); x.run(set("a", 1)); x.commit();
    const y = r.g.reopen()!; y.run(set("b", 2));
    r.gate.write = false; r.gate.redo = false;
    const e = throwsLike(() => y.run(set("a", 3)), (z) => z instanceof U.CommandMisuseError, "CommandMisuseError") as U.CommandMisuseError;
    assert(e.cause instanceof U.RefusedError, "cause 是 RefusedError"); eq(e.suppressed.length, 1); assert(e.suppressed[0] instanceof U.RefusedError, "路上抛的是重做被拒");
    assert(y.closed); eq(r.look(), "0,0", "重做没回来"); eq(at(r.wp), "1@0");
  });
  it("reopen() 里重跑记下来的命令被口拒 = 交回 null，原来那一条重做回来，什么都没动", () => {
    const r = rig(), x = r.g.begin({ label: "原来的" }); x.run(set("a", 1)); x.commit();
    r.gate.write = false;
    eq(r.g.reopen(), null, "打不开"); eq(r.g.open, null); eq(r.look(), "1,0"); eq(at(r.wp), "1@1");
    r.gate.redo = false;
    throwsLike(() => r.g.reopen(), (e) => e instanceof U.CommandMisuseError && (e as Error).cause instanceof U.RefusedError, "收尾又被拒 = CommandMisuseError、cause 是 RefusedError");
  });
});
