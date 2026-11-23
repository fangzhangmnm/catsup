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
  it("它经通行证写的照样问修改锁的门", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), st = new U.JsonStore(wp, "st"), v = new U.JsonStore(wp, "v", { view: true });
    wp.beforeSeal = (pass) => { st.put(pass, [], ["x"], [1]); };
    const s = wp.begin(); v.put(s.pass, [], ["sel"], [1]);
    wp.gate = () => "locked";
    throwsLike(() => s.commit(), /refused/, "门拒了补写"); eq(s.state, "open");
    wp.gate = null; s.cancel(); eq(j.get("a"), undefined);
  });
});

describe("第四刀第 3 节：JSON 的 onPut", () => {
  it("写、回到记号、取消、撤销、重做、load 每一下都叫到，前后的值对；同一个对象换同一个对象不叫", () => {
    const wp = new U.Workpiece(), log: string[] = [];
    const j = new U.JsonStore(wp, "j", { onPut: (k, b, a) => log.push(`${k}:${JSON.stringify(b) ?? "∅"}→${JSON.stringify(a) ?? "∅"}`) });
    j.load("a", 1); eq(log.splice(0).join(" "), "a:∅→1", "load");
    let s = wp.begin();
    j.put(s.pass, [], ["a"], [2]); j.put(s.pass, [], ["b"], [{ x: 1 }]); eq(log.splice(0).join(" "), "a:1→2 b:∅→{\"x\":1}", "写");
    const same = j.get("b")!; j.put(s.pass, [], ["b"], [same]); eq(log.length, 0, "同一个对象换同一个对象不叫");
    s.mark(); j.put(s.pass, [], ["a"], [3]); s.rewindTo(1); eq(log.splice(0).join(" "), "a:2→3 a:3→2", "回到记号");
    s.cancel(); eq(log.splice(0).join(" "), "b:{\"x\":1}→∅ a:2→1", "取消");
    s = wp.begin(); j.put(s.pass, [], ["a"], [5]); s.commit(); log.length = 0;
    wp.history.undo(); eq(log.splice(0).join(" "), "a:5→1", "撤销");
    wp.history.redo(); eq(log.splice(0).join(" "), "a:1→5", "重做");
  });
  it("它里面写这个 JsonStore = 抛；不是函数 = 构造时抛", () => {
    const wp = new U.Workpiece();
    let pass: U.WritePass | null = null;
    const j: U.JsonStore = new U.JsonStore(wp, "j", { onPut: (k) => { if (k === "a" && pass) j.put(pass, [], ["z"], [1]); } });
    const s = wp.begin(); pass = s.pass;
    throwsLike(() => j.put(s.pass, [], ["a"], [1]), /inside onPut/, "onPut 里写");
    eq(j.get("z"), undefined, "里面那一下没写进去");
    pass = null; s.cancel();
    throwsLike(() => new U.JsonStore(new U.Workpiece(), "k", { onPut: 3 as never }), /onPut is a function/, "不是函数");
  });
  for (const seed of [1, 2, 3, 4, 5]) it(`种子 ${seed}：拿 onPut 维护「值里有几个 "x"」的计数，随机走每一步都等于从头数的`, () => {
    let r = seed * 2654435761 % 4294967296;
    const rnd = () => { r = (r * 1664525 + 1013904223) % 4294967296; return r / 4294967296; };
    const count = (v: U.Json | undefined): number => (v === "x" ? 1 : Array.isArray(v) ? v.reduce((n: number, e) => n + count(e), 0) : v && typeof v === "object" ? Object.values(v).reduce((n: number, e) => n + count(e as U.Json), 0) : 0);
    const wp = new U.Workpiece({ quotaBytes: 4000 });
    let idx = 0;
    const j = new U.JsonStore(wp, "j", { onPut: (_k, b, a) => { idx += count(a) - count(b); } });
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
      } catch (e) { if (!/is not there|key b is not there/.test(String(e))) throw e; }
      const truth = [...j.keys()].reduce((n, k) => n + count(j.get(k)), 0);
      eq(idx, truth, `第 ${i} 步：计数 ${idx}，从头数 ${truth}`);
    }
    assert(moves > 30 && wp.history.evicted >= 0, `走了 ${moves} 下写`);
  });
});
