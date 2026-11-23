// test/undo-json-ports.test.ts —— JSON 组件的放、插、删和带身份的地址（大刀第五刀之二第 1 节；第 7 节第 1 到 10 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀之二第 1 段）。只经 lib/undo/index.ts；名字都是随手编的。
import { describe, it, eq as eqStrict, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { jsonSubject } from "./undo-json-kit.ts";
import { walk, counterSubject } from "./undo-contract.ts";

type J = U.Json;
/** 照样子比（runner 的 eq 是 ===）。 */
const eq = (a: unknown, b: unknown, msg?: string) => eqStrict(JSON.stringify(a), JSON.stringify(b), msg);
const throws = (f: () => unknown, re?: RegExp): void => { let e: unknown = null; try { f(); } catch (y) { e = y; } assert(e instanceof Error, "应该抛"); if (re) assert(re.test(String(e)), String(e)); };
function fresh(init: Record<string, J>, opts: { onWrite?: U.JsonWriteListener } = {}) {
  const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j", opts);
  for (const [k, v] of Object.entries(init)) j.load(k, v);
  return { wp, j, s: wp.begin() };
}
const parts = () => ({ name: "盒子", parts: [{ id: "a", at: [0, 0, 0], look: { color: 1 } }, { id: "b", at: [1, 0, 0], look: { color: 2 } }, { id: 3, at: [2, 0, 0], look: { color: 3 } }] });
/** 一份值的样子：键的先后也算。 */
const look = (j: U.JsonStore) => [...j.keys()].sort().map((k) => [k, j.get(k)]);
/** 叫 f 应该抛，抛完值、这一步的变动、记号的账都和没叫过一样。 */
function refused(x: ReturnType<typeof fresh>, f: () => unknown, re?: RegExp): void {
  const before = look(x.j), ch = x.s.changed().reports.size;
  throws(f, re);
  eq(look(x.j), before, "什么都没变");
  eq(x.s.changed().reports.size, ch, "这一步的变动也没变");
}

describe("第五刀之二：JSON 的放（第 1 节那张表）", () => {
  it("字典 × sub 空：键在 = 原位换、不挪先后；键不在 = 照 ids 第一次出现的先后加在最后", () => {
    const x = fresh({ k: { a: 1, b: 2, c: 3 } });
    x.j.put(x.s.pass, ["k"], ["z", "b", "y", "z"], [9, 20, 8, 10]);
    eq(Object.keys(x.j.get("k") as object), ["a", "b", "c", "z", "y"]);
    eq(x.j.get("k"), { a: 1, b: 20, c: 3, z: 10, y: 8 }, "同一个 id 两次 = 后面的赢");
    x.j.put(x.s.pass, [], ["n", "k"], [1, { q: 1 }]);
    eq(x.j.get("n"), 1); eq(x.j.get("k"), { q: 1 });
  });
  it("字典 × sub 不空：键得在、路得走得通；最后一步是键 = 在那个字典里设", () => {
    const x = fresh({ k: { a: { p: 1 }, b: { p: 2 } }, m: { stamp: 0, v: 1 } });
    x.j.put(x.s.pass, ["k"], ["a", "b"], [5, 6], { sub: ["q"] });
    eq(x.j.get("k"), { a: { p: 1, q: 5 }, b: { p: 2, q: 6 } });
    x.j.put(x.s.pass, [], ["m"], [7], { sub: ["stamp"] });
    eq(Object.keys(x.j.get("m") as object), ["stamp", "v"], "原位换");
    eq(x.j.get("m"), { stamp: 7, v: 1 });
    refused(x, () => x.j.put(x.s.pass, ["k"], ["zz"], [1], { sub: ["q"] }), /not there/);
    refused(x, () => x.j.put(x.s.pass, ["k"], ["a"], [1], { sub: ["p", "deep"] }), /not a dictionary/);
    refused(x, () => x.j.put(x.s.pass, ["k"], ["a"], [1], { sub: ["nope", "deep"] }), /does not go through/);
  });
  it("带身份的清单 × sub 空：那一项得在、新值的身份得等于 id、原位换", () => {
    const x = fresh({ k: parts() });
    x.j.put(x.s.pass, ["k", "parts"], [3, "a"], [{ id: 3, at: [9, 9, 9] }, { id: "a", at: [7, 7, 7] }], { by: "id" });
    eq((x.j.get("k") as { parts: { id: J }[] }).parts.map((p) => p.id), ["a", "b", 3]);
    eq(x.j.find(["k", "parts", { by: "id", is: 3 }, "at"]), [9, 9, 9]);
    refused(x, () => x.j.put(x.s.pass, ["k", "parts"], ["zz"], [{ id: "zz" }], { by: "id" }), /no item/);
    refused(x, () => x.j.put(x.s.pass, ["k", "parts"], ["a"], [{ id: "b" }], { by: "id" }), /must be/);
    refused(x, () => x.j.put(x.s.pass, ["k", "parts"], ["a"], [[1]], { by: "id" }), /must be/);
  });
  it("带身份的清单 × sub 不空：改五千项里每一项的同一处是一条指令；最后一步是 { by, is } = 原位换那一项", () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: `p${i}`, at: [i, 0, 0] }));
    const x = fresh({ k: { parts: many, other: { big: [1, 2, 3] } } });
    const ids = many.map((p) => p.id), at = many.map((_, i) => [i, 1, 0]);
    x.j.put(x.s.pass, ["k", "parts"], ids, at, { by: "id", sub: ["at"] });
    eq(x.j.find(["k", "parts", { by: "id", is: "p4999" }, "at"]), [4999, 1, 0]);
    assert(x.j.find(["k", "other"]) === (x.j.get("k") as { other: J }).other, "没动到的那一支还是同一个对象");
    const y = fresh({ k: { rows: [{ id: "r", cells: [{ c: 1, v: 0 }, { c: 2, v: 0 }] }] } });
    y.j.put(y.s.pass, ["k", "rows"], ["r"], [{ c: 2, v: 5 }], { by: "id", sub: ["cells", { by: "c", is: 2 }] });
    eq(y.j.find(["k", "rows", { by: "id", is: "r" }, "cells"]), [{ c: 1, v: 0 }, { c: 2, v: 5 }]);
    refused(y, () => y.j.put(y.s.pass, ["k", "rows"], ["r"], [{ c: 3, v: 5 }], { by: "id", sub: ["cells", { by: "c", is: 2 }] }), /must be/);
    refused(y, () => y.j.put(y.s.pass, ["k", "rows"], ["r"], [{ c: 9 }], { by: "id", sub: ["cells", { by: "c", is: 9 }] }), /no item/);
  });
  it("清单那一项的身份字段不许经键改掉（定义没写到，补的：改了清单就不再是带身份的清单）", () => {
    const x = fresh({ k: parts() });
    refused(x, () => x.j.put(x.s.pass, ["k", "parts"], ["a"], ["zz"], { by: "id", sub: ["id"] }), /identity field/);
    refused(x, () => x.j.put(x.s.pass, ["k", "parts", { by: "id", is: "a" }], ["id"], ["zz"]), /identity field/);
    refused(x, () => x.j.delete(x.s.pass, ["k", "parts"], ["a"], { by: "id", sub: ["id"] }), /identity field/);
    x.j.put(x.s.pass, ["k", "parts"], ["a"], ["a"], { by: "id", sub: ["id"] });   // 写回原值可以
  });
});

describe("第五刀之二：JSON 的插、删", () => {
  it("插：加在最后 / 插在 before 前面（照指令开始前的清单找）；身份重了 = 抛；空清单能插", () => {
    const x = fresh({ k: parts(), e: { parts: [] } });
    x.j.insert(x.s.pass, ["k", "parts"], [{ id: "x" }, { id: "y" }], { by: "id", before: "b" });
    eq((x.j.get("k") as { parts: { id: J }[] }).parts.map((p) => p.id), ["a", "x", "y", "b", 3]);
    x.j.insert(x.s.pass, ["k", "parts"], [{ id: 9 }], { by: "id" });
    eq((x.j.get("k") as { parts: { id: J }[] }).parts.map((p) => p.id).at(-1), 9);
    x.j.insert(x.s.pass, ["e", "parts"], [{ id: "only" }], { by: "id" });
    eq(x.j.get("e"), { parts: [{ id: "only" }] });
    refused(x, () => x.j.insert(x.s.pass, ["k", "parts"], [{ id: "n" }, { id: "n" }], { by: "id" }), /already taken/);
    refused(x, () => x.j.insert(x.s.pass, ["k", "parts"], [{ id: "a" }], { by: "id" }), /already taken/);
    refused(x, () => x.j.insert(x.s.pass, ["k", "parts"], [{ id: "q" }], { by: "id", before: "nope" }), /before/);
    refused(x, () => x.j.insert(x.s.pass, ["k", "parts"], [{ id: true }], { by: "id" }), /finite number/);
    refused(x, () => x.j.insert(x.s.pass, [], [{ id: "q" }], { by: "id" }), /not a list/);
  });
  it("删：字典的键、清单的项、孩子里 sub 那一处；每个都得在；同一个 id 两次 = 抛；目标的先后不影响结果", () => {
    const x = fresh({ k: parts(), d: { a: 1, b: 2, c: 3 }, m: { x: { y: 1, z: 2 } } });
    x.j.delete(x.s.pass, ["d"], ["c", "a"]);
    eq(x.j.get("d"), { b: 2 });
    x.j.delete(x.s.pass, ["k", "parts"], [3, "a"], { by: "id" });
    const y = fresh({ k: parts() });
    y.j.delete(y.s.pass, ["k", "parts"], ["a", 3], { by: "id" });
    eq(x.j.get("k"), y.j.get("k"), "先后不影响");
    x.j.delete(x.s.pass, ["k", "parts"], ["b"], { by: "id", sub: ["look"] });
    eq(x.j.get("k"), { name: "盒子", parts: [{ id: "b", at: [1, 0, 0] }] });
    x.j.delete(x.s.pass, [], ["m"], { sub: ["x", "y"] });
    eq(x.j.get("m"), { x: { z: 2 } });
    refused(x, () => x.j.delete(x.s.pass, ["d"], ["b", "b"]), /twice/);
    refused(x, () => x.j.delete(x.s.pass, ["d"], ["nope"]), /not there/);
    refused(x, () => x.j.delete(x.s.pass, [], ["m", "m"]), /twice/);
    x.j.delete(x.s.pass, [], ["m", "d"]);
    eq(x.j.has("m") || x.j.has("d"), false);
  });
  it("一条指令里第 k 个目标不合法 = 抛，前 k − 1 个也没做（值、changes、记号的账都和没叫过一样）", () => {
    const x = fresh({ k: parts(), d: { a: 1 } });
    const k = x.s.mark();
    refused(x, () => x.j.put(x.s.pass, ["k", "parts"], ["a", "b", "nope"], [1, 2, 3], { by: "id", sub: ["at"] }), /nope/);
    refused(x, () => x.j.put(x.s.pass, [], ["d", "zz"], [1, 2], { sub: ["q"] }), /zz/);
    refused(x, () => x.j.delete(x.s.pass, ["k", "parts"], ["a", "nope"], { by: "id" }), /nope/);
    eq(x.s.changed().reports.size, 0);
    x.s.rewindTo(k); x.s.rewindTo(0);
    eq(x.s.commit().reports.size, 0, "落定什么都没有");
    eq(x.wp.history.entries().length, 0);
  });
  it("ids 是空的 = 查完容器就回；容器不对照样抛", () => {
    const x = fresh({ k: parts() });
    x.j.put(x.s.pass, ["k"], [], []); x.j.delete(x.s.pass, ["k", "parts"], [], { by: "id" }); x.j.insert(x.s.pass, ["k", "parts"], [], { by: "id" });
    eq(x.s.changed().reports.size, 0);
    refused(x, () => x.j.put(x.s.pass, ["nope"], [], []), /not there/);
    refused(x, () => x.j.put(x.s.pass, ["k", "name"], [], []), /not a dictionary/);
    refused(x, () => x.j.delete(x.s.pass, ["k"], [], { by: "id" }), /not a list/);
    refused(x, () => x.j.put(x.s.pass, [], [], [], { by: "id" }), /big dictionary/);
  });
});

describe("第五刀之二：带身份的清单和 find", () => {
  it("每种不满足 = 走不通（读 = undefined，写 = 抛）", () => {
    const bad: Record<string, J> = {
      notDict: { l: [{ id: "a" }, 5] }, missing: { l: [{ id: "a" }, { x: 1 }] }, bool: { l: [{ id: true }] },
      dup: { l: [{ id: "a" }, { id: "a" }] }, nested: { l: [{ id: [1] }] },
    };
    const x = fresh(bad);
    for (const k of Object.keys(bad)) {
      eq(x.j.find([k, "l", { by: "id", is: "a" }]), undefined, `${k} 读`);
      refused(x, () => x.j.insert(x.s.pass, [k, "l"], [{ id: "z" }], { by: "id" }), /not a list/);
      refused(x, () => x.j.delete(x.s.pass, [k, "l"], ["a"], { by: "id" }), /not a list/);
    }
  });
  it("find：每种走不通都是 undefined；地址中间穿过清单里的一项；空的路 = 抛；数和字符串是两个身份", () => {
    const x = fresh({ k: parts() });
    for (const p of [["nope"], ["k", "nope"], ["k", "name", "x"], ["k", "parts", "0"], ["k", { by: "id", is: "a" }], ["k", "parts", { by: "id", is: "zz" }],
      ["k", "parts", { by: "nope", is: "a" }], ["k", "parts", { by: "id", is: "3" }], ["k", "parts", { by: "id", is: "a" }, "look", "nope"]] as U.JsonPath[]) eq(x.j.find(p), undefined, JSON.stringify(p));
    eq(x.j.find(["k", "parts", { by: "id", is: 3 }, "look", "color"]), 3);
    x.j.put(x.s.pass, ["k", "parts", { by: "id", is: "a" }, "look"], ["hidden"], [true]);
    eq(x.j.find(["k", "parts", { by: "id", is: "a" }, "look"]), { color: 1, hidden: true });
    throws(() => x.j.find([]), /empty/);
    throws(() => x.j.find([{ by: "id", is: "a" }]), /first step/);
  });
  it("键叫 __proto__、constructor、空串，都当普通的键", () => {
    const x = fresh({ k: {} });
    x.j.put(x.s.pass, ["k"], ["__proto__", "constructor", ""], [1, 2, 3]);
    const v = x.j.get("k") as Record<string, J>;
    eq(Object.keys(v), ["__proto__", "constructor", ""]);
    eq(Object.getPrototypeOf(v), Object.prototype, "原型没被换");
    eq(x.j.find(["k", "__proto__"]), 1); eq(x.j.find(["k", "constructor"]), 2); eq(x.j.find(["k", ""]), 3);
    eq(x.j.find(["k", "toString"]), undefined, "原型上的东西不算");
    x.j.put(x.s.pass, ["k"], ["__proto__"], [{ a: 1 }], {});
    x.j.put(x.s.pass, ["k"], ["__proto__"], [5], { sub: [] });
    x.j.delete(x.s.pass, ["k"], ["constructor"]);
    eq(Object.keys(x.j.get("k") as object), ["__proto__", ""]);
    x.j.put(x.s.pass, [], ["__proto__"], [1]);
    eq(x.j.get("__proto__"), 1);
  });
});

describe("第五刀之二：回到记号、撤销重做、onWrite、门", () => {
  it("回到记号、取消、撤销、重做之后的值逐样对；onWrite 每一下写叫一次（第七刀：逐下叫）", () => {
    const calls: string[] = [];
    const x = fresh({ k: parts(), d: { a: 1 } }, { onWrite: (k) => calls.push(k) });
    calls.length = 0;
    const v0 = x.j.get("k"), d0 = x.j.get("d");
    x.j.put(x.s.pass, ["k", "parts"], ["a", "b", "a"], [[1], [2], [3]], { by: "id", sub: ["at"] });
    eq(calls, ["k", "k", "k"], "一条指令写三个目标 = 叫三次（同一个目标写第二次也叫）");
    const m = x.s.mark(), v1 = x.j.get("k");
    x.j.delete(x.s.pass, [], ["d", "k"]);
    eq(calls, ["k", "k", "k", "d", "k"]);
    x.s.rewindTo(m); assert(U.sameJson(x.j.get("k"), v1) && U.sameJson(x.j.get("d"), d0));
    x.s.commit();
    x.wp.history.undo(); assert(U.sameJson(x.j.get("k"), v0));
    x.wp.history.redo(); assert(U.sameJson(x.j.get("k"), v1));
    const s2 = x.wp.begin(); calls.length = 0;
    const same = x.j.get("k");
    x.j.put(s2.pass, [], ["k"], [same as J]);
    eq(calls, ["k"], "放同一份进去 = 抄进去换了对象，是真的写（第七刀）");
    x.j.insert(s2.pass, ["k", "parts"], [{ id: "n" }], { by: "id" });
    s2.cancel(); assert(x.j.get("k") === same, "取消回到同一个对象");
  });
  it("写之前的口：每条指令叫一次，交的地址 = at / by / ids / sub（第八刀第 2 节）；它抛 = 什么都没做", () => {
    const x = fresh({ k: parts() });
    const seen: string[] = [];
    let why: string | null = null;
    x.wp.writeHook = (name, where, what) => {
      const w = where as U.JsonWriteSite;
      assert(Object.isFrozen(w), "地址是冻住的");
      seen.push(`${name} ${JSON.stringify([w.at, w.by ?? null, w.ids, w.sub])}`);
      if (why) throw new U.RefusedError(what, why);
    };
    x.j.put(x.s.pass, ["k", "parts"], ["a", "b"], [1, 2], { by: "id", sub: ["at"] });
    x.j.insert(x.s.pass, ["k", "parts"], [{ id: "q" }], { by: "id" });
    x.j.put(x.s.pass, ["k"], ["name"], ["x"]);
    x.j.delete(x.s.pass, [], ["k"]);
    eq(seen, [
      `j [["k","parts"],"id",["a","b"],["at"]]`,
      `j [["k","parts"],"id",[],[]]`,
      `j [["k"],null,["name"],[]]`,
      `j [[],null,["k"],[]]`,
    ], "每条指令一次，地址对");
    why = "locked";
    refused(x, () => x.j.put(x.s.pass, [], ["z"], [1]), /locked/);
    eq(seen.length, 5, "抛的那一下也问了");
    x.wp.writeHook = null;
    const other = new U.Workpiece(); other.begin();
    refused(x, () => x.j.put(other.open!.pass, [], ["z"], [1]), /pass/);
  });
});

describe("第五刀之二：touched（写过哪几处）", () => {
  const T = (c: U.Changes | null, key = "k") => ((c?.reports.get("j") as U.JsonChanges | undefined)?.changed.find((x) => x.key === key)?.touched ?? null);
  it("三种动作各自记成什么样；同一处写两次并成一条、ids 去重；set / setIn 报整份", () => {
    const x = fresh({ k: parts(), m: { stamp: 0 }, n: 1 });
    x.j.put(x.s.pass, ["k", "parts"], ["a", "b"], [[1], [2]], { by: "id", sub: ["at"] });
    x.j.put(x.s.pass, ["k", "parts"], ["b", 3], [[3], [4]], { by: "id", sub: ["at"] });
    x.j.insert(x.s.pass, ["k", "parts"], [{ id: "z" }], { by: "id" });
    x.j.delete(x.s.pass, ["k"], ["name"]);
    x.j.put(x.s.pass, [], ["m"], [1], { sub: ["stamp"] });
    x.j.put(x.s.pass, [], ["n"], [2]);
    const ch = x.s.changed();
    eq(T(ch), [
      { at: ["parts"], children: { by: "id", ids: ["a", "b", 3], sub: ["at"] }, plain: true },
      { at: ["parts"], children: { by: "id", ids: ["z"], sub: [] }, plain: false },
      { at: [], children: { by: null, ids: ["name"], sub: [] }, plain: false },
    ], "数换数 = plain（大刀第十五刀 4½）；插、删不是");
    eq(T(ch, "m"), [{ at: ["stamp"], children: null, plain: true }]);
    eq(T(ch, "n"), [{ at: [], children: null, plain: true }]);
    const t = T(ch)!;
    assert(Object.isFrozen(t) && Object.isFrozen(t[0]) && Object.isFrozen(t[0].children!.ids), "报出去的都是冻住的");
  });
  it("连写一百次同一批目标，账的长度不变；撤销、重做报的是落定时那一份", () => {
    const x = fresh({ k: parts() });
    const ids = ["a", "b"];
    for (let i = 0; i < 100; i++) x.j.put(x.s.pass, ["k", "parts"], ids, [[i], [i]], { by: "id", sub: ["at"] });
    const t = T(x.s.changed())!;
    eq(t.length, 1); eq(t[0].children!.ids, ["a", "b"]);
    assert(t[0].children!.ids !== ids, "ids 是这个库自己的一份");
    const done = T(x.s.commit())!;
    eq(done, t);
    eq(T(x.wp.history.undo()!.changes), t);
    eq(T(x.wp.history.redo()!.changes), t);
  });
  it("预演：每帧回到记号再写同一批，发布出去的不漏也不涨", () => {
    const x = fresh({ k: parts(), other: 1 });
    const m = x.s.mark();
    for (let f = 0; f < 50; f++) {
      x.s.rewindTo(m);
      x.j.put(x.s.pass, ["k", "parts"], ["a"], [[f]], { by: "id", sub: ["at"] });
      const t = T(x.s.flush());
      assert(t !== null && t.length === 1 && t[0].children!.ids.length === 1, `第 ${f} 帧：${JSON.stringify(t)}`);
    }
    x.s.rewindTo(0);
    const back = T(x.s.flush());
    eq(back, [{ at: ["parts"], children: { by: "id", ids: ["a"], sub: ["at"] }, plain: true }], "倒回去的那一处也报了");
  });
});

describe("第五刀之二：JSON 的放插删随机走（旁边一份普通的 JS 对象当模型）", () => {
  for (const seed of [101, 102, 103, 104]) it(`种子 ${seed}：放 / 插 / 删（含不合法的）+ set，带记号、回到记号、取消、撤销、重做`, () => {
    const r = walk([jsonSubject("j", { ports: true }), counterSubject("n")], seed, 800);
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 10, JSON.stringify(r.moves));
  });
  it("再一个种子、小额度", () => {
    walk([jsonSubject("v", { ports: true })], 111, 500);
    walk([jsonSubject("j", { ports: true }), counterSubject("n")], 112, 600, { quotaBytes: 3000 });
  });
});

// —— 第五刀之二第 2 段：额度不转字符串（第 7 节第 11 条）——
describe("第五刀之二第 2 段：JSON 的记录估多大（第 11 条）", () => {
  const big = (n: number): J => { const o: Record<string, J> = {}; for (let i = 0; i < n; i++) o[`k${i}`] = { id: i, at: [i, i + 1, i + 2], name: `部件 ${i}` }; return o; };
  const cost = (doc: J, edit: (j: U.JsonStore, p: U.WritePass) => void): number => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"); j.load("doc", doc);
    const u0 = wp.history.usageBytes(), s = wp.begin(); edit(j, s.pass); s.commit();
    return wp.history.usageBytes() - u0;
  };
  it("一份很大的值里改一小处：这一条占的额度不随那份值的大小涨（放大十倍差不多）", () => {
    const edit = (j: U.JsonStore, p: U.WritePass) => j.put(p, ["doc", "small"], ["x"], [1]);
    const a = cost({ big: big(1000), small: { x: 0 } }, edit), b = cost({ big: big(10000), small: { x: 0 } }, edit);
    assert(a > 0 && b > 0, `都记了（${a} / ${b}）`);
    assert(Math.abs(b - a) <= 16, `放大十倍额度差不多：${a} → ${b}`);
  });
  it("改掉的那份值有多大就算多大；清单里改一项 = 那份清单本身（每格一个）+ 改掉的那一项，不算别的项的内容", () => {
    const s1 = cost({ t: "x" }, (j, p) => j.put(p, ["doc"], ["t"], ["y".repeat(1000)]));
    const s2 = cost({ t: "x".repeat(1000) }, (j, p) => j.put(p, ["doc"], ["t"], ["y"]));
    assert(s2 - s1 >= 1900, `记录里留着的那份长字符串算进去了：${s1} vs ${s2}`);
    const list = (n: number): J => ({ parts: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, at: [i, 0, 0], look: { c: "#fff", note: "很长的说明".repeat(20) } })) });
    const edit = (j: U.JsonStore, p: U.WritePass) => j.put(p, ["doc", "parts"], ["p3"], [[9, 9, 9]], { by: "id", sub: ["at"] });
    const a = cost(list(1000), edit), b = cost(list(10000), edit);
    assert(b - a <= 8 * 9000 + 64, `只多了清单的格（${a} → ${b}）`);
    assert(b < 10000 * 50, `远小于整份值（${b}）`);
  });
  it("touched 里的 ids 也算：同样改一处，目标多的记录更大", () => {
    const doc = (n: number): J => { const o: Record<string, J> = {}; for (let i = 0; i < n; i++) o[`name-${i}`] = 0; return o; };
    const one = cost(doc(200), (j, p) => j.put(p, ["doc"], ["name-0"], [1]));
    const many = cost(doc(200), (j, p) => j.put(p, ["doc"], Array.from({ length: 200 }, (_, i) => `name-${i}`), Array(200).fill(1)));
    assert(many - one > 200 * 16, `${one} vs ${many}`);
  });
});
