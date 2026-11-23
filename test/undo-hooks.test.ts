// test/undo-hooks.test.ts —— 大刀第四刀第 3 节：核心的「落定时补写的口」beforeSeal。（JSON 的 onPut → 第七刀的 onWrite，大刀第十五刀第 3 节整个拿掉，那几条测试跟着删了。）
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
