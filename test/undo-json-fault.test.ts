// test/undo-json-fault.test.ts —— 大刀第八刀第 5 节「通知这条缝」：onWrite 抛了，JSON 组件的七条路都不因为它抛；asset 那一层的 rebuildRefs()（测试第 4、11 条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第八刀）。只经 lib/undo/index.ts 和 lib/asset-workpiece/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";

const J = (v: unknown) => JSON.stringify(v);

/** 一份工件：j 带一个会抛的 onWrite（boom 开着时每一下都抛，错里带着第几下），o 是同一份工件里另一个组件。 */
function rig() {
  const wp = new U.Workpiece();
  const st = { boom: false, heard: 0, thrown: 0 };
  const j = new U.JsonStore(wp, "j", { onWrite: () => { st.heard++; if (st.boom) throw new Error(`boom#${++st.thrown}`); } });
  const o = new U.JsonStore(wp, "o");
  return { wp, j, o, st };
}
/** 这一下不抛；fault 是这一下里第一个抛的（boom#1）；清掉；之后的写照样叫它。 */
function after(r: ReturnType<typeof rig>, what: string) {
  assert(r.j.fault !== null, `${what}：fault 记上了`);
  eq(String((r.j.fault!.error as Error).message), "boom#1", `${what}：记的是第一个`);
  assert(r.st.thrown >= 1, `${what}：它真抛过`);
  r.st.boom = false; r.st.thrown = 0;
  r.j.clearFault(); eq(r.j.fault, null, `${what}：clearFault 之后是 null`);
  const h = r.st.heard, s = r.wp.begin();
  r.j.put(s.pass, [], ["probe"], [1]);
  assert(r.st.heard > h, `${what}：之后的写照样叫它`);
  s.cancel();
}

describe("第八刀第 5 节：onWrite 抛了，七条路都不因为它抛，第一个错记在 fault 上（第 4 条）", () => {
  it("load：照样放进去", () => {
    const r = rig(); eq(r.j.fault, null, "没抛过 = null");
    r.st.boom = true;
    r.j.load("a", { x: { y: 1 } });
    eq(J(r.j.get("a")), '{"x":{"y":1}}', "放进去了");
    after(r, "load");
  });
  it("put / insert / delete：一条指令好几个目标都做完", () => {
    const r = rig();
    r.j.load("a", { d: { p: 1, q: 2 }, L: [{ id: 1, v: 0 }, { id: 2, v: 0 }] });
    let s = r.wp.begin(); r.st.boom = true;
    r.j.put(s.pass, ["a", "d"], ["p", "q", "r"], [10, 20, 30]);
    eq(J(r.j.get("a")), '{"d":{"p":10,"q":20,"r":30},"L":[{"id":1,"v":0},{"id":2,"v":0}]}', "put 三个目标都做完");
    eq(r.st.thrown, 3, "每一下照样叫到（三下都抛了）");
    s.commit(); after(r, "put");
    s = r.wp.begin(); r.st.boom = true;
    r.j.insert(s.pass, ["a", "L"], [{ id: 3, v: 0 }, { id: 4, v: 0 }], { by: "id", before: 2 });
    eq(J((r.j.get("a") as { L: unknown }).L), '[{"id":1,"v":0},{"id":3,"v":0},{"id":4,"v":0},{"id":2,"v":0}]', "insert 做完");
    s.commit(); after(r, "insert");
    s = r.wp.begin(); r.st.boom = true;
    r.j.delete(s.pass, ["a", "L"], [1, 4], { by: "id" });
    r.j.delete(s.pass, ["a", "d"], ["p", "r"]);
    eq(J(r.j.get("a")), '{"d":{"q":20},"L":[{"id":3,"v":0},{"id":2,"v":0}]}', "delete 做完");
    s.commit(); after(r, "delete");
  });
  it("rewindTo：回到记号做完", () => {
    const r = rig();
    r.j.load("a", { x: 1 });
    const s = r.wp.begin(); s.mark();
    r.j.put(s.pass, ["a"], ["x", "y"], [2, 3]); r.o.put(s.pass, [], ["k"], [1]);
    r.st.boom = true;
    s.rewindTo(0);
    eq(J(r.j.get("a")), '{"x":1}', "j 回去了"); eq(r.o.get("k"), undefined, "同一份工件的 o 也回去了");
    s.cancel(); after(r, "rewindTo");
  });
  it("seal：落定时把没变的名字倒回去，照样做完、照样进历史", () => {
    const r = rig();
    r.j.load("a", { x: 1 });
    const s = r.wp.begin();
    const was = r.j.get("a");
    r.j.put(s.pass, [], ["a"], [{ x: 1 }]);   // 整份换成长得一样的新对象 = 没变：落定时倒回去（树上放回原来那个对象，这一下叫 onWrite）
    r.o.put(s.pass, [], ["k"], [1]);
    r.st.boom = true;
    s.commit("one");
    eq(r.wp.history.entries().length, 1, "这一条进了历史"); eq(r.o.get("k"), 1, "o 落定了"); eq(J(r.j.get("a")), '{"x":1}', "a 是原样"); assert(r.j.get("a") === was, "树上是原来那个对象");
    after(r, "seal");
  });
  it("swap：撤销、重做照样做完，游标动了，同一步里别的组件也对调了", () => {
    const r = rig();
    r.j.load("a", { x: 1, L: [{ id: 1 }] });
    const s = r.wp.begin();
    r.j.put(s.pass, ["a"], ["x"], [2]); r.j.insert(s.pass, ["a", "L"], [{ id: 2 }], { by: "id" });
    r.o.put(s.pass, [], ["k"], [1]);
    s.commit();
    r.st.boom = true;
    const u = r.wp.history.undo();
    assert(u !== null, "撤销交回了那一条"); eq(r.wp.history.position, 0, "游标退了");
    eq(J(r.j.get("a")), '{"x":1,"L":[{"id":1}]}', "j 撤回去了"); eq(r.o.get("k"), undefined, "o 也撤回去了");
    after(r, "undo");
    r.st.boom = true;
    const d = r.wp.history.redo();
    assert(d !== null, "重做交回了那一条"); eq(r.wp.history.position, 1, "游标进了");
    eq(J(r.j.get("a")), '{"x":2,"L":[{"id":1},{"id":2}]}', "j 重做回来了"); eq(r.o.get("k"), 1, "o 也重做回来了");
    after(r, "redo");
  });
  it("fault 只记第一个：清掉之前再抛的不盖它", () => {
    const r = rig(); r.st.boom = true;
    r.j.load("a", 1); r.j.load("b", 2);
    eq(String((r.j.fault!.error as Error).message), "boom#1", "第二次 load 抛的 boom#2 不盖");
  });
});

describe("第八刀第 5 节：asset 那一层的 rebuildRefs()（第 11 条）", () => {
  it("没坏时交回 undefined，引用关系逐样没变；一步开着也能叫", () => {
    const g = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
    const aw = new AssetWorkpiece({ sources: { mintEtag: () => "e", now: () => "t" }, types: { thing: { geometry: false, blob: false } }, commands: new U.CommandTable<AssetWriter>() });
    aw.load.asset(g(1), { _type: "thing", _etag: null, _timestamp: null, a: { ref: g(2) }, L: [{ ref: g(2) }, { ref: g(3) }, { deep: { ref: g(1) } }] });
    aw.load.asset(g(2), { _type: "thing", _etag: null, _timestamp: null, b: { ref: g(3) } });
    aw.load.asset(g(3), { _type: "thing", _etag: null, _timestamp: null });
    const snap = () => J([1, 2, 3].map((n) => [aw.reader.refs.from(g(n)), aw.reader.refs.to(g(n))]));
    const before = snap();
    eq(aw.rebuildRefs(), undefined, "没坏 = undefined");
    eq(snap(), before, "数出来一样");
    const s = aw.gestures.begin({ label: "x", direct: true });
    aw.writer.put(s.pass, g(2), [], ["c"], [{ ref: g(1) }]);
    const mid = snap();
    eq(aw.rebuildRefs(), undefined, "一步开着也能叫");
    eq(snap(), mid, "开着的一步里写的也数进去了");
    s.commit();
    eq(snap(), mid, "落定之后一样");
  });
});
