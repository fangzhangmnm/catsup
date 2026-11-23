// test/undo-hooks.test.ts —— 大刀第四刀第 3 节：核心的「落定时补写的口」beforeSeal、JSON 的 onPut。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 lib/undo/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };

/** 数自己的 changes("step") 被问了几次的空组件（量「清单只算一次」）。 */
class Asked implements U.WorkpieceComponent<null> {
  readonly name = "asked"; n = 0;
  markRefusal() { return null; } mark() {} rewindTo() {} seal() { return null; }
  swap(r: null) { return r; } bytes() { return 0; } dispose() {}
  changes(since: "step" | "publish") { if (since === "step") this.n++; return null; }
}

describe("第四刀第 3 节：beforeSeal（落定时补写的口）", () => {
  it("它写的进了那一条历史、撤销一起回去、重做一起回来；交给它的通行证就是这一步的、清单和交给门的是同一份、只算一次", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), stamp = new U.JsonStore(wp, "stamp"), asked = new Asked(); wp.attach(asked);
    let gateSaw: U.Changes | null = null, sealSaw: U.Changes | null = null, n = 0;
    wp.commitGate = (c) => { gateSaw = c; };
    wp.beforeSeal = (pass, c) => { sealSaw = c; stamp.put(pass, [], ["s"], [++n]); };
    const s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    assert(gateSaw !== null && gateSaw === sealSaw, "门和口拿到的是同一份"); eq(asked.n, 1, "清单只算一次");
    eq(stamp.get("s"), 1); eq(wp.history.entries().length, 1);
    wp.history.undo(); eq(j.get("a"), undefined); eq(stamp.get("s"), undefined, "撤销一起回去");
    wp.history.redo(); eq(j.get("a"), 1); eq(stamp.get("s"), 1, "重做一起回来");
    eq(n, 1, "撤销、重做不叫它");
  });
  it("门拒了它不被叫；空的一步、取消不叫；没装门只装它也照样叫", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    let n = 0;
    wp.beforeSeal = () => { n++; };
    wp.commitGate = () => { throw new Error("no"); };
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]);
    throwsLike(() => s.commit(), /no/, "门拒"); eq(n, 0, "门拒了不叫"); eq(s.state, "open"); s.cancel(); eq(n, 0, "取消不叫");
    wp.commitGate = null;
    s = wp.begin(); s.commit(); eq(n, 0, "空的一步不叫");
    s = wp.begin(); j.put(s.pass, [], ["a"], [1]); j.delete(s.pass, [], ["a"]); s.commit(); eq(n, 0, "写了又写回去 = 没变，不叫");
    s = wp.begin(); j.put(s.pass, [], ["a"], [2]); s.commit(); eq(n, 1, "没装门也叫");
  });
  it("它抛 = 原样抛出去，这一步照旧开着，它已经写了的留在这一步里", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), st = new U.JsonStore(wp, "st");
    wp.beforeSeal = (pass) => { st.put(pass, [], ["half"], [true]); throw new Error("boom"); };
    const s = wp.begin(); j.put(s.pass, [], ["a"], [1]);
    throwsLike(() => s.commit(), /boom/, "它抛");
    eq(s.state, "open"); eq(st.get("half"), true, "它写的留在这一步里"); eq(wp.history.entries().length, 0);
    s.cancel(); eq(st.get("half"), undefined); eq(j.get("a"), undefined);
  });
  it("它经通行证写的照样过写之前的口（第八刀第 1 节：原来问门，现在问 writeHook）", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), st = new U.JsonStore(wp, "st"), v = new U.JsonStore(wp, "v");
    wp.beforeSeal = (pass) => { st.put(pass, [], ["x"], [1]); };
    const s = wp.begin(); v.put(s.pass, [], ["sel"], [1]);
    wp.writeHook = (name, _w, what) => { if (name === "st") throw new U.RefusedError(what, "locked"); };
    throwsLike(() => s.commit(), /refused/, "口拒了补写"); eq(s.state, "open");
    wp.writeHook = null; s.cancel(); eq(j.get("a"), undefined);
  });
});

describe("第七刀第 2 节：JSON 的 onWrite（当场的订阅，逐下叫；第四刀的 onPut 换成它；第 7 条）", () => {
  const J = (v: unknown) => JSON.stringify(v) ?? "∅";
  const logOf = (log: string[]) => (name: string, node: U.Json | null, key: U.JsonId, before: U.Json | undefined, after: U.Json | undefined) => {
    log.push(`${name}{${node === null ? "" : "·"}${key}:${J(before)}→${J(after)}}`);
  };
  it("写、回到记号、取消、撤销、重做、load 每一下都叫；一条指令写 n 个目标 = 叫 n 次；同一处写第二次照样叫；原始值换成同一个值不叫；放同一份对象 = 抄进去，照样叫", () => {
    const wp = new U.Workpiece(), log: string[] = [];
    const j = new U.JsonStore(wp, "j", { onWrite: logOf(log) });
    j.load("a", 1); eq(log.splice(0).join(" "), "a{a:∅→1}", "load");
    let s = wp.begin();
    j.put(s.pass, [], ["a", "c"], [2, 7]); j.put(s.pass, [], ["b"], [{ x: 1 }]); eq(log.splice(0).join(" "), 'a{a:1→2} c{c:∅→7} b{b:∅→{"x":1}}', "写：一个目标一次");
    j.put(s.pass, [], ["a"], [2]); eq(log.splice(0).join(" "), "", "原始值换成同一个值：不叫");
    const same = j.get("b")!; j.put(s.pass, [], ["b"], [same]); eq(log.splice(0).join(" "), 'b{b:{"x":1}→{"x":1}}', "放同一份 = 抄进去、换了对象，照样叫");
    s.mark(); j.put(s.pass, [], ["a"], [3]); j.put(s.pass, [], ["a"], [4]); eq(log.splice(0).join(" "), "a{a:2→3} a{a:3→4}", "同一格在一段里写第二次也叫");
    s.rewindTo(1); eq(log.splice(0).join(" "), "a{a:4→2}", "回到记号：放回一格叫一次（账只记了第一次，倒回去一下就到）");
    s.cancel(); eq(log.splice(0).join(" "), 'b{b:{"x":1}→∅} c{c:7→∅} a{a:2→1}', "取消：每放回一格一次");
    s = wp.begin(); j.put(s.pass, [], ["a"], [5]); s.commit(); log.length = 0;
    wp.history.undo(); eq(log.splice(0).join(" "), "a{a:5→1}", "撤销");
    wp.history.redo(); eq(log.splice(0).join(" "), "a{a:1→5}", "重做");
  });
  it("三种动作各一个例子：交的五样对得上；叫的那一刻照地址读到的是这一下刚做完的样子（后面的目标还没写）；容器是真的对象", () => {
    const wp = new U.Workpiece(), log: string[] = [], seen: string[] = [];
    let j!: U.JsonStore;
    j = new U.JsonStore(wp, "j", { onWrite: (name, node, key, before, after) => {
      logOf(log)(name, node, key, before, after); seen.push(J(j.find(["d"])));
      if (node !== null) assert(node === j.find(["d"]) || node === j.find(["d", "L"]) || (j.find(["d", "L"]) as U.Json[]).includes(node), "容器是组件里那个真的对象");
    } });
    j.load("d", { p: 1, q: 2, L: [{ id: "a", v: 1 }, { id: "b", v: 2 }] }); log.length = 0; seen.length = 0;
    const s = wp.begin();
    j.put(s.pass, ["d"], ["p", "q"], [10, 20]);
    eq(log.splice(0).join(" "), "d{·p:1→10} d{·q:2→20}", "放：一个字典里两格，叫两次");
    eq(seen.splice(0).join(" | "), '{"p":10,"q":2,"L":[{"id":"a","v":1},{"id":"b","v":2}]} | {"p":10,"q":20,"L":[{"id":"a","v":1},{"id":"b","v":2}]}', "第一下叫的时候第二格还没写");
    j.insert(s.pass, ["d", "L"], [{ id: "c", v: 3 }, { id: "e", v: 4 }], { by: "id", before: "b" });
    eq(log.splice(0).join(" "), 'd{·c:∅→{"id":"c","v":3}} d{·e:∅→{"id":"e","v":4}}', "插：一项一次，key 是身份、after 是那一项");
    eq(seen.splice(0)[0], '{"p":10,"q":20,"L":[{"id":"a","v":1},{"id":"c","v":3},{"id":"e","v":4},{"id":"b","v":2}]}', "插是一下：叫的时候几项都插好了");
    j.delete(s.pass, ["d", "L"], ["a", "e"], { by: "id" });
    eq(log.splice(0).join(" "), 'd{·a:{"id":"a","v":1}→∅} d{·e:{"id":"e","v":4}→∅}', "删：一项一次，before 是那一项");
    j.put(s.pass, ["d", "L"], ["b"], [5], { by: "id", sub: ["v"] });
    eq(log.splice(0).join(" "), "d{·v:2→5}", "放进一项的里面：容器是那一项（字典）");
    s.commit(); log.length = 0;
    wp.history.undo();
    eq(log.join(" "), 'd{·v:5→2} d{·a:∅→{"id":"a","v":1}} d{·e:∅→{"id":"e","v":4}} d{·c:{"id":"c","v":3}→∅} d{·e:{"id":"e","v":4}→∅} d{·q:20→2} d{·p:10→1}', "撤销：倒着每放回一格一次（插回 = 一项一次）"); eq(J(j.find(["d"])), '{"p":1,"q":2,"L":[{"id":"a","v":1},{"id":"b","v":2}]}', "撤回去了");
  });
  it("一步里先改一块的里面、再把这一块整份换掉：撤销时先放回那一块（这时里面还是改过的样子），再放回里面那一格——每一下的 before / after 都是那一刻的", () => {
    const wp = new U.Workpiece(), log: string[] = [];
    const j = new U.JsonStore(wp, "j", { onWrite: logOf(log) });
    j.load("k", { b: { c: 1 } });
    const s = wp.begin();
    j.put(s.pass, ["k", "b"], ["c"], [2]);   // 先改旧的那一块里面
    j.put(s.pass, [], ["k"], [{ z: 0 }]);    // 再整块换掉
    s.commit(); log.length = 0;
    wp.history.undo();
    eq(log.join(" "), 'k{k:{"z":0}→{"b":{"c":2}}} k{·c:2→1}', "两下，各是那一刻的样子");
    eq(J(j.get("k")), '{"b":{"c":1}}', "最后撤干净了");
  });
  it("它里面写这个 JsonStore = 抛（算它抛的）；它抛 = 接住、这条指令照样做完叫完、第一个记在 fault 上（第八刀第 5 节）；不是函数 = 构造时抛", () => {
    const wp = new U.Workpiece();
    let pass: U.WritePass | null = null;
    const j: U.JsonStore = new U.JsonStore(wp, "j", { onWrite: (k) => { if (k === "a" && pass) j.put(pass, [], ["z"], [1]); } });
    const s = wp.begin(); pass = s.pass;
    j.put(s.pass, [], ["a"], [1]);   // 第八刀第 5 节：收的人抛的不往外抛，记在 fault 上
    assert(j.fault !== null && /inside onWrite/.test(String(j.fault.error)), `onWrite 里写 = 它抛的记在 fault 上：${String(j.fault?.error)}`);
    eq(j.get("z"), undefined, "里面那一下没写进去"); eq(j.get("a"), 1, "外面那一下做完了");
    j.clearFault(); eq(j.fault, null, "clearFault 之后是 null");
    pass = null; s.cancel();
    const heard: string[] = [];
    let boom = true;
    const wp2 = new U.Workpiece(), k = new U.JsonStore(wp2, "k", { onWrite: (n) => { heard.push(n); if (boom && n === "x") throw new Error("boom-x"); if (boom && n === "y") throw new Error("boom-y"); } });
    const s2 = wp2.begin();
    k.put(s2.pass, [], ["x", "y", "w"], [1, 2, 3]);
    assert(k.fault !== null && /boom-x/.test(String(k.fault.error)), "记下的是第一个");
    eq(heard.join(","), "x,y,w", "别的名字照样叫完"); eq(k.get("w"), 3);
    boom = false; s2.cancel();
    throwsLike(() => new U.JsonStore(new U.Workpiece(), "k", { onWrite: 3 as never }), /onWrite is a function/, "不是函数");
  });
  for (const seed of [1, 2, 3, 4, 5]) it(`种子 ${seed}：拿 onWrite 维护「值里有几个 "x"」的计数，随机走每一步都等于从头数的`, () => {
    let r = seed * 2654435761 % 4294967296;
    const rnd = () => { r = (r * 1664525 + 1013904223) % 4294967296; return r / 4294967296; };
    const count = (v: U.Json | undefined): number => (v === "x" ? 1 : Array.isArray(v) ? v.reduce((n: number, e) => n + count(e), 0) : v && typeof v === "object" ? Object.values(v).reduce((n: number, e) => n + count(e as U.Json), 0) : 0);
    const wp = new U.Workpiece({ quotaBytes: 4000 });
    let idx = 0;
    const j = new U.JsonStore(wp, "j", { onWrite: (_k, _node, _key, before, after) => { idx += count(after) - count(before); } });
    const vals = (): U.Json => { const q = rnd(); return q < 0.3 ? "x" : q < 0.5 ? ["x", rnd() < 0.5 ? "x" : 1] : q < 0.7 ? { a: "x", b: { c: rnd() < 0.5 ? "x" : null } } : Math.floor(rnd() * 5); };
    j.load("k0", vals());
    const keys = ["k0", "k1", "k2", "k3"];
    let s: U.Step | null = null, moves = 0;
    for (let i = 0; i < 300; i++) {
      const q = rnd();
      try {
        if (!s) {
          if (q < 0.15) wp.history.undo(); else if (q < 0.25) wp.history.redo(); else s = wp.begin();
        } else if (q < 0.45) { const k = keys[Math.floor(rnd() * 4)]; const v = rnd() < 0.15 ? undefined : vals(); if (v === undefined) j.delete(s.pass, [], j.has(k) ? [k] : []); else j.put(s.pass, [], [k], [v]); moves++; }
        else if (q < 0.55) { const k = keys[Math.floor(rnd() * 4)], v = j.get(k); if (v && typeof v === "object" && !Array.isArray(v)) j.put(s.pass, [k, "b"], ["c"], [rnd() < 0.5 ? "x" : 2]); }
        else if (q < 0.65) s.mark();
        else if (q < 0.75) s.rewindTo(Math.floor(rnd() * (s.marks + 1)));
        else if (q < 0.9) { s.commit(); s = null; }
        else { s.cancel(); s = null; }
      } catch (e) { if (!/is not there|does not go through/.test(String(e))) throw e; }
      const truth = [...j.keys()].reduce((n, k) => n + count(j.get(k)), 0);
      eq(idx, truth, `第 ${i} 步：计数 ${idx}，从头数 ${truth}`);
    }
    assert(moves > 30 && wp.history.evicted >= 0, `走了 ${moves} 下写`);
  });
});
