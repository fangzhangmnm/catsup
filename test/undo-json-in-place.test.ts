// test/undo-json-in-place.test.ts —— 大刀第七刀第 2 段：JSON 组件原地改（施工单第七刀第 7 节第 1–6、8 条；第 7 条在 undo-hooks.test.ts）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第七刀）。只经 lib/undo/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { walk } from "./undo-contract.ts";
import { jsonSubject, type JsonH } from "./undo-json-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const fresh = (init: Record<string, U.Json>) => {
  const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
  for (const [k, v] of Object.entries(init)) j.load(k, v);
  return { wp, j };
};
const list = (n: number) => ({ parts: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, at: [i, i, i], look: { c: i % 3 } })) });

describe("第七刀第 1 条：一份值是一棵树", () => {
  it("同一个对象放到两处，改一处另一处不变；读出来的一块放到别处，两处互不影响；load 之后改交进去的那份，里面不变", () => {
    const { wp, j } = fresh({});
    const s = wp.begin();
    const o = { a: 1, in: { b: 2 } };
    j.put(s.pass, [], ["x", "y"], [o, o]);
    j.put(s.pass, ["x", "in"], ["b"], [9]);
    eq(J(j.get("y")), '{"a":1,"in":{"b":2}}', "y 没跟着 x 变");
    o.a = 5; eq(J(j.get("x")), '{"a":1,"in":{"b":9}}', "交进去之后改交的那份，里面不变");
    const chunk = j.find(["x", "in"])!;
    j.put(s.pass, [], ["z"], [chunk]);
    j.put(s.pass, ["z"], ["b"], [3]);
    eq(J(j.find(["x", "in"])), '{"b":9}', "从 x 读出来放进 z 的那一块，改 z 不动 x");
    s.commit();
    const v = { q: [1, { r: 2 }] };
    j.load("w", v); (v.q[1] as { r: number }).r = 7;
    eq(J(j.get("w")), '{"q":[1,{"r":2}]}');
  });
});

describe("第七刀第 2 条：读出来的是活的", () => {
  it("读出来一块，再放进它里面一格，手里那一块跟着变；带身份的清单里那一项也一样", () => {
    const { wp, j } = fresh({ k: { d: { x: 1 }, ...list(3) } });
    const d = j.find(["k", "d"]) as { x: number }, item = j.find(["k", "parts", { by: "id", is: "p1" }]) as { look: { c: number } };
    const s = wp.begin();
    j.put(s.pass, ["k", "d"], ["x"], [5]);
    j.put(s.pass, ["k", "parts"], ["p1"], [7], { by: "id", sub: ["look", "c"] });
    eq(d.x, 5, "手里的字典跟着变"); eq(item.look.c, 7, "手里的那一项跟着变");
    s.commit();
    wp.history.undo(); eq(d.x, 1, "撤销也改在原地"); eq(item.look.c, 1);
  });
});

describe("第七刀第 3 条：撤销原样放回", () => {
  it("删掉一项、落定、撤销：放回来的和删之前逐样一样（键的先后也一样）；字典删中间的键、撤销，先后照原来", () => {
    const { wp, j } = fresh({ k: { a: 1, b: 2, c: 3, ...list(5) } });
    const before = J(j.get("k")), p2 = j.find(["k", "parts", { by: "id", is: "p2" }]);
    let s = wp.begin(); j.delete(s.pass, ["k", "parts"], ["p2", "p0"], { by: "id" }); s.commit();
    wp.history.undo();
    eq(J(j.get("k")), before, "清单逐样回来"); assert(j.find(["k", "parts", { by: "id", is: "p2" }]) === p2, "放回来的是同一个对象");
    s = wp.begin(); j.delete(s.pass, ["k"], ["b"]); s.commit();
    eq(Object.keys(j.get("k") as object).join(","), "a,c,parts");
    wp.history.undo();
    assert(U.sameJson(j.get("k"), JSON.parse(before) as U.Json), "sameJson 算先后：一样"); eq(Object.keys(j.get("k") as object).join(","), "a,b,c,parts");
    wp.history.redo(); eq(Object.keys(j.get("k") as object).join(","), "a,c,parts", "重做");
    s = wp.begin(); j.delete(s.pass, ["k"], ["a"]); j.put(s.pass, ["k"], ["a"], [1]); s.commit();
    eq(Object.keys(j.get("k") as object).join(","), "c,parts,a", "删了再放回 = 排到最后（真变了）");
    wp.history.undo(); eq(Object.keys(j.get("k") as object).join(","), "a,c,parts", "撤销排回原来的先后");
  });
});

describe("第七刀第 4、5 条：记录只有变动、账不随写的次数涨", () => {
  const cost = (n: number, f: (j: U.JsonStore, p: U.WritePass) => void) => {
    const { wp, j } = fresh({ k: list(n) });
    const u0 = wp.history.usageBytes(), s = wp.begin(); f(j, s.pass); s.commit();
    return wp.history.usageBytes() - u0;
  };
  it("一万项的清单里改一项 / 删一项：额度和清单长度无关（放大十倍差不多）", () => {
    const put = (j: U.JsonStore, p: U.WritePass) => j.put(p, ["k", "parts"], ["p77"], [9], { by: "id", sub: ["look", "c"] });
    const del = (j: U.JsonStore, p: U.WritePass) => j.delete(p, ["k", "parts"], ["p77"], { by: "id" });
    const a = cost(10000, put), b = cost(100000, put), c = cost(10000, del), d = cost(100000, del);
    assert(a > 0 && b < a * 1.5 && b < 2000, `改一项：一万 ${a} / 十万 ${b}`);
    assert(c > 0 && d < c * 1.5 && d < 2000, `删一项：一万 ${c} / 十万 ${d}`);
  });
  it("一万个键的字典里删一个键：这一条占的额度和键数无关（第 2c 段：账里不带字典全部的键，只带被删的那个和它排第几）；撤销回到原来那一位", () => {
    const dict = (n: number) => { const o: Record<string, U.Json> = {}; for (let i = 0; i < n; i++) o[`key${i}`] = i; return o; };
    const one = (n: number) => {
      const { wp, j } = fresh({ d: dict(n) });
      const u0 = wp.history.usageBytes(), s = wp.begin(); j.delete(s.pass, ["d"], ["key5"]); s.commit();
      const used = wp.history.usageBytes() - u0;
      wp.history.undo(); eq(Object.keys(j.get("d") as object).slice(4, 7).join(","), "key4,key5,key6", "撤销放回原来那一位");
      wp.history.redo(); eq(hasKey(j.get("d"), "key5"), false); wp.history.undo();
      return used;
    };
    const hasKey = (v: U.Json | undefined, k: string) => !!v && typeof v === "object" && Object.prototype.hasOwnProperty.call(v, k);
    const a = one(10), b = one(10000);
    assert(a > 0 && b === a, `十个键 ${a} / 一万个键 ${b}`);
  });
  it("一步里对同一批目标写一百次 = 写一次的额度；预演一百帧（每帧回到记号再写）落定也一样", () => {
    const ids = ["p1", "p2", "p3"];
    const once = cost(1000, (j, p) => j.put(p, ["k", "parts"], ids, [1, 2, 3], { by: "id", sub: ["at"] }));
    const many = cost(1000, (j, p) => { for (let i = 0; i < 100; i++) j.put(p, ["k", "parts"], ids, [i, i, i], { by: "id", sub: ["at"] }); });
    eq(many, once, `一百次 ${many} / 一次 ${once}`);
    const { wp, j } = fresh({ k: list(1000) });
    const u0 = wp.history.usageBytes(), s = wp.begin(); s.mark();
    for (let f = 0; f < 100; f++) { s.rewindTo(1); j.put(s.pass, ["k", "parts"], ids, [f, f, f], { by: "id", sub: ["at"] }); s.flush(); }
    s.commit();
    eq(wp.history.usageBytes() - u0, once, "预演一百帧之后落定");
  });
});

describe("第七刀第 6 条：真没变", () => {
  it("放回原值不进历史；插进去又删掉同一项不进历史；删掉又插回一模一样的一项（原位）也不进历史；插回别的位置进历史", () => {
    const { wp, j } = fresh({ k: { a: 1, ...list(3) } });
    const n0 = () => wp.history.entries().length;
    let s = wp.begin(); j.put(s.pass, ["k"], ["a"], [2]); j.put(s.pass, ["k"], ["a"], [1]); s.commit(); eq(n0(), 0, "放回原值");
    s = wp.begin(); j.insert(s.pass, ["k", "parts"], [{ id: "n" }], { by: "id" }); j.delete(s.pass, ["k", "parts"], ["n"], { by: "id" }); s.commit(); eq(n0(), 0, "插了又删");
    s = wp.begin(); j.delete(s.pass, ["k", "parts"], ["p1"], { by: "id" }); j.insert(s.pass, ["k", "parts"], [{ id: "p1", at: [1, 1, 1], look: { c: 1 } }], { by: "id", before: "p2" }); s.commit();
    eq(n0(), 0, "删了又插回一模一样的一项、原位 = 没变（逐样比；比施工单写的放宽更严）");
    s = wp.begin(); j.delete(s.pass, ["k", "parts"], ["p1"], { by: "id" }); j.insert(s.pass, ["k", "parts"], [{ id: "p1", at: [1, 1, 1], look: { c: 1 } }], { by: "id" }); s.commit();
    eq(n0(), 1, "插回到最后 = 先后变了，进历史");
  });
});

describe("第七刀第 2 节：一张清单两个身份字段，身份 → 位置的对照跟着作废", () => {
  const two = () => fresh({ k: { parts: [{ id: "a", k: "ka" }, { id: "b", k: "kb" }, { id: "c", k: "kc" }] } });
  it("对着 k 找过一次，再对着 id 换掉一项（k 变了）：再对着 k 找 = 新的", () => {
    const { wp, j } = two(), s = wp.begin();
    eq(J(j.find(["k", "parts", { by: "k", is: "kb" }])), '{"id":"b","k":"kb"}');
    j.put(s.pass, ["k", "parts"], ["b"], [{ id: "b", k: "kz" }], { by: "id" });
    eq(j.find(["k", "parts", { by: "k", is: "kb" }]), undefined, "kb 没了"); eq(J(j.find(["k", "parts", { by: "k", is: "kz" }])), '{"id":"b","k":"kz"}');
    j.put(s.pass, ["k", "parts"], ["c"], [{ id: "c" }], { by: "id" });
    eq(j.find(["k", "parts", { by: "k", is: "ka" }]), undefined, "有一项没有 k = 不再是对着 k 的清单");
    s.cancel(); eq(J(j.find(["k", "parts", { by: "k", is: "kc" }])), '{"id":"c","k":"kc"}', "取消之后又是");
  });
  it("对着 k 找过一次，再对着 id 改一项里的 k：再对着 k 找 = 新的；撤销之后又是旧的", () => {
    const { wp, j } = two(), s = wp.begin();
    eq(J(j.find(["k", "parts", { by: "k", is: "ka" }])), '{"id":"a","k":"ka"}');
    j.put(s.pass, ["k", "parts"], ["a"], ["kq"], { by: "id", sub: ["k"] });
    eq(j.find(["k", "parts", { by: "k", is: "ka" }]), undefined); eq(J(j.find(["k", "parts", { by: "k", is: "kq" }])), '{"id":"a","k":"kq"}');
    s.commit(); wp.history.undo();
    eq(j.find(["k", "parts", { by: "k", is: "kq" }]), undefined); eq(J(j.find(["k", "parts", { by: "k", is: "ka" }])), '{"id":"a","k":"ka"}', "撤销");
  });
});

describe("第七刀第 8 条：只靠订阅维护影子（接进 JSON 的随机走）", () => {
  for (const seed of [701, 702, 703, 704, 705, 706]) it(`种子 ${seed}：带记号、回到记号、取消、撤销、重做，每次发布影子都和真的逐样对；清单轮着对两个身份字段`, () => {
    const made: JsonH[] = [], sub = jsonSubject("j", { ports: true });
    const r = walk([{ ...sub, make: (wp, rnd) => { const h = sub.make(wp, rnd); made.push(h); return h; } }], seed, 500, seed % 2 ? { quotaBytes: 30000 } : {});
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 5 && (r.moves.rewind ?? 0) > 5, JSON.stringify(r.moves));
    assert(made[0].pubs > 40, `跟过的发布 ${made[0].pubs}`);
    eq(made[0].bad, null);
  });
});

describe("第七刀第 9 条：开发模式的壳", () => {
  const dev = (on: boolean, init: Record<string, U.Json>, onWrite?: U.JsonWriteListener) => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j", { devChecks: on, ...(onWrite ? { onWrite } : {}) });
    for (const [k, v] of Object.entries(init)) j.load(k, v);
    return { wp, j };
  };
  const throwsRe = (f: () => unknown, re: RegExp, msg: string) => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e instanceof Error && re.test(e.message), `${msg}：${String(e)}`); };
  const init = () => ({ k: { a: 1, in: { b: [1, 2, 3] }, parts: [{ id: "p1", at: [0, 0, 0] }, { id: "p2", at: [1, 1, 1] }] } });
  it("改读出来的值的每种写法都当场抛，说清是哪个组件；里面什么都没变", () => {
    const { j } = dev(true, init());
    const k = j.get("k") as Record<string, any>, b = j.find(["k", "in", "b"]) as any[];
    const ways: [string, () => unknown][] = [
      ["设", () => { k.a = 2; }], ["设新键", () => { k.z = 2; }], ["删", () => { delete k.a; }],
      ["定义属性", () => Object.defineProperty(k, "a", { value: 3 })], ["Object.assign", () => Object.assign(k, { a: 4 })],
      ["往下读到的也是壳", () => { k.in.c = 1; }], ["清单里一项", () => { k.parts[0].at[0] = 9; }],
      ["push", () => b.push(4)], ["sort", () => b.sort((x, y) => y - x)], ["splice", () => b.splice(0, 1)], ["设长度", () => { b.length = 0; }],
      ["reverse", () => b.reverse()], ["fill", () => b.fill(0)], ["setPrototypeOf", () => Object.setPrototypeOf(k, null)],
      ["preventExtensions", () => Object.preventExtensions(k)], ["freeze", () => Object.freeze(k)],
    ];
    for (const [what, f] of ways) throwsRe(f, /json j: .*read-only/, what);
    eq(J(j.get("k")), J(init().k), "什么都没变");
  });
  it("读被拿掉的那一块 = 抛；撤销放回去之后又能读；删清单的一项、换掉整份同样", () => {
    const { wp, j } = dev(true, init());
    const inner = j.find(["k", "in"]) as Record<string, any>, deep = inner.b as any[], p1 = j.find(["k", "parts", { by: "id", is: "p1" }]) as Record<string, any>, whole = j.get("k") as Record<string, any>;
    let s = wp.begin(); j.delete(s.pass, ["k"], ["in"]); s.commit();
    throwsRe(() => inner.b, /taken out/, "读被拿掉的那一块");
    throwsRe(() => deep[0], /taken out/, "它下面的也算");
    throwsRe(() => Object.keys(inner), /taken out/, "列键也算");
    eq(whole.a, 1, "没拿掉的照读");
    wp.history.undo();
    eq(J(inner), '{"b":[1,2,3]}', "撤销之后又能读"); eq(deep[2], 3);
    s = wp.begin(); j.delete(s.pass, ["k", "parts"], ["p1"], { by: "id" }); s.commit();
    throwsRe(() => p1.at, /taken out/, "删掉的那一项");
    wp.history.undo(); eq(J(p1.at), "[0,0,0]", "撤销之后又能读");
    s = wp.begin(); j.put(s.pass, [], ["k"], [{ fresh: true }]); s.commit();
    throwsRe(() => whole.a, /taken out/, "整份换掉"); throwsRe(() => deep.length, /taken out/, "整份换掉，下面的也算");
    eq(J(j.get("k")), '{"fresh":true}');
    wp.history.undo(); eq(whole.a, 1); eq(deep.length, 3);
  });
  it("两次读出来是同一个壳；Array.isArray、Object.keys、JSON.stringify、sameJson、再 put 进去都照常", () => {
    const { wp, j } = dev(true, init());
    eq(j.get("k") === j.get("k"), true, "get 两次同一个");
    eq(j.find(["k", "in", "b"]) === j.find(["k", "in", "b"]), true, "find 两次同一个");
    eq((j.get("k") as any).in === j.find(["k", "in"]), true, "往下读和 find 是同一个");
    eq(j.find(["k", "parts", { by: "id", is: "p2" }]) === (j.get("k") as any).parts[1], true, "按身份找和按下标读是同一个");
    const b = j.find(["k", "in", "b"]) as any[];
    eq(Array.isArray(b), true); eq(Object.keys(j.get("k") as object).join(","), "a,in,parts"); eq(J(j.get("k")), J(init().k));
    eq(U.sameJson(j.get("k")!, init().k), true, "sameJson");
    eq([...b].join(","), "1,2,3", "展开"); eq(b.map((x) => x * 2).join(","), "2,4,6", "map 交新的普通数组");
    const s = wp.begin(); j.put(s.pass, [], ["copy"], [j.get("k")!]); j.put(s.pass, ["copy", "in"], ["b"], [[7]]); s.commit();
    eq(J(j.find(["k", "in", "b"])), "[1,2,3]", "把读出来的再 put 进去 = 抄了一份，改它不动原来的");
    eq(J(j.find(["copy", "in", "b"])), "[7]");
  });
  it("关着时不包（改得动 = 真的对象）；当场的订阅拿到的永远是真的对象（不是交出去的那个壳）", () => {
    const off = dev(false, init());
    (off.j.get("k") as any).a = 99; (off.j.find(["k", "in", "b"]) as any[]).push(4);
    eq((off.j.get("k") as any).a, 99, "关着：get 交的就是里面那个对象"); eq(J(off.j.find(["k", "in", "b"])), "[1,2,3,4]", "关着：find 也是");
    const got: { node: unknown; before: unknown; after: unknown }[] = [];
    const on = dev(true, init(), (_n, node, _k, before, after) => { got.push({ node, before, after }); });
    got.length = 0;   // load 那一下也报过
    const kShell = on.j.get("k"), inShell = on.j.find(["k", "in"]);
    const s = on.wp.begin(); on.j.put(s.pass, ["k"], ["in"], [{ b: [] }]); s.commit();
    eq(got.length, 1); eq(got[0].node === kShell, false, "订阅拿到的容器不是壳"); eq(got[0].before === inShell, false, "旧值不是壳");
    eq(got[0].after === on.j.find(["k", "in"]), false, "新值不是壳");
    eq(J(got[0].before), '{"b":[1,2,3]}', "但内容一样");
    on.wp.history.undo(); eq(got.length, 2); eq(got[1].after === inShell, false, "撤销时也不是壳"); eq(on.j.find(["k", "in"]) === inShell, true, "撤销放回去后读出来还是原来那个壳");
  });
});

describe("第七刀第 5½ 节：字典删键只扫一遍（倒着做不扫，位置照抄）", () => {
  const order = (j: U.JsonStore, k = "d") => Object.keys(j.get(k) as object).join(",");
  it("一步里往一个字典加三个键、落定、撤销、重做、再撤销，每次键的先后都对", () => {
    const { wp, j } = fresh({ d: { a: 1, b: 2, c: 3 } });
    const s = wp.begin(); j.put(s.pass, ["d"], ["x", "y", "z"], [7, 8, 9]); s.commit();
    eq(order(j), "a,b,c,x,y,z", "加在最后");
    wp.history.undo(); eq(order(j), "a,b,c", "撤销");
    wp.history.redo(); eq(order(j), "a,b,c,x,y,z", "重做（照着「最后」放回去）");
    wp.history.undo(); eq(order(j), "a,b,c", "再撤销");
    eq(J(j.get("d")), '{"a":1,"b":2,"c":3}');
  });
  it("一条指令删中间隔开的三个键（名字的先后打乱给）、撤销，先后和原来一样；重做、再撤销也一样", () => {
    const init = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6 };
    const { wp, j } = fresh({ d: { ...init } });
    const s = wp.begin(); j.delete(s.pass, ["d"], ["f", "b", "d"]); s.commit();
    eq(order(j), "a,c,e,g");
    wp.history.undo(); eq(order(j), "a,b,c,d,e,f,g", "撤销"); eq(U.sameJson(j.get("d")!, init), true);
    wp.history.redo(); eq(order(j), "a,c,e,g", "重做");
    wp.history.undo(); eq(order(j), "a,b,c,d,e,f,g", "再撤销");
  });
  it("数字样子的键混着（引擎自己排它们）：加、删、撤销、重做，先后和普通对象一样；放回原样不进历史", () => {
    const { wp, j } = fresh({ d: { b: 1, "2": 2, a: 3, "10": 4 } });
    const was = order(j);
    let s = wp.begin(); j.put(s.pass, ["d"], ["5", "z"], [5, 6]); j.delete(s.pass, ["d"], ["a", "10", "2"]); s.commit();
    const ref: Record<string, number> = { b: 1, "2": 2, a: 3, "10": 4 }; ref["5"] = 5; ref.z = 6; delete ref.a; delete ref["10"]; delete ref["2"];
    eq(order(j), Object.keys(ref).join(","), "和普通对象做同样的事一样");
    wp.history.undo(); eq(order(j), was, "撤销");
    wp.history.redo(); eq(order(j), Object.keys(ref).join(","), "重做");
    wp.history.undo();
    const h0 = wp.history.entries().length;
    s = wp.begin(); j.put(s.pass, ["d"], ["7"], [1]); j.delete(s.pass, ["d"], ["7"]); j.delete(s.pass, ["d"], ["2"]); j.put(s.pass, ["d"], ["2"], [2]); s.commit();
    eq(order(j), was, "数字键删了再放回，引擎排回原位");
    eq(wp.history.entries().length, h0, "真没变 = 不进历史");
  });  it("第 5½ 节后半：一步里删一个字典中间隔开的三个键、再加一个新键、再删一个原来的键；落定、撤销、重做、再撤销，每次键的先后都对；先立记号再做同样的事、回到记号，先后对", () => {
    const init: Record<string, number> = {}; for (let i = 0; i < 12; i++) init[`k${i}`] = i;
    const want0 = Object.keys(init).join(",");
    const ref = { ...init }; delete ref.k2; delete ref.k5; delete ref.k8; ref.nw = 99; delete ref.k10;
    const want1 = Object.keys(ref).join(",");
    const run = (j: U.JsonStore, pass: U.WritePass) => { j.delete(pass, ["d"], ["k8", "k2", "k5"]); j.put(pass, ["d"], ["nw"], [99]); j.delete(pass, ["d"], ["k10"]); };
    let { wp, j } = fresh({ d: { ...init } });
    let s = wp.begin(); run(j, s.pass); s.commit();
    eq(order(j), want1, "落定");
    wp.history.undo(); eq(order(j), want0, "撤销"); eq(U.sameJson(j.get("d")!, init), true);
    wp.history.redo(); eq(order(j), want1, "重做");
    wp.history.undo(); eq(order(j), want0, "再撤销");
    ({ wp, j } = fresh({ d: { ...init } }));
    s = wp.begin(); s.mark(); run(j, s.pass); eq(order(j), want1);
    s.rewindTo(1); eq(order(j), want0, "回到记号");
    run(j, s.pass); s.rewindTo(1); eq(order(j), want0, "再做一遍、再回到记号");
    s.cancel(); eq(order(j), want0, "取消");
  });
  it("发布之后回到记号拿掉数字样子的键、再放回同一个值：发布出去的报「没变」（照着「最后」倒推时数字键由引擎排）", () => {
    const { wp, j } = fresh({ d: { b: 1 } });
    const s = wp.begin(); s.mark();
    j.put(s.pass, ["d"], ["5"], [5]);
    eq(s.flush().reports.has("j"), true, "加了 = 变了");
    s.rewindTo(1);
    j.put(s.pass, ["d"], ["5"], [5]);
    eq(order(j), "5,b");
    eq(s.flush().reports.get("j") ?? null, null, "上一次发布到现在：拿掉又放回同一个值 = 没变");
    s.commit();
  });
});

describe("第七刀的补第二步第 6 处：倒着放时，一个字典从第一次「放回第几位」才开始记键的先后", () => {
  const keys = (j: U.JsonStore) => Object.keys(j.get("k") as object).join(",");
  it("一步里往字典加一个键：落定、撤销、重做，键的先后都对", () => {
    const { wp, j } = fresh({ k: { a: 1, b: 2, c: 3 } });
    const s = wp.begin(); j.put(s.pass, ["k"], ["d"], [4]); s.commit();
    eq(keys(j), "a,b,c,d");
    wp.history.undo(); eq(keys(j), "a,b,c", "撤销");
    wp.history.redo(); eq(keys(j), "a,b,c,d", "重做");
  });
  it("同一步里加在最后、删前面的、加数字样子的键混着来：撤销、重做都回到当时的先后（倒着放中途才开始记的那个字典也对）", () => {
    const { wp, j } = fresh({ k: { a: 1, b: 2, c: 3, d: 4 } });
    const s = wp.begin();
    j.put(s.pass, ["k"], ["e"], [5]); j.delete(s.pass, ["k"], ["a"]); j.put(s.pass, ["k"], ["7"], [7]); j.delete(s.pass, ["k"], ["c"]); j.put(s.pass, ["k"], ["a"], [9]);
    s.commit();
    eq(keys(j), "7,b,d,e,a");
    wp.history.undo(); eq(keys(j), "a,b,c,d", "撤销：删掉的放回原来那一位，加的拿掉");
    wp.history.redo(); eq(keys(j), "7,b,d,e,a", "重做");
    wp.history.undo(); eq(keys(j), "a,b,c,d");
  });
  it("预演：每帧回到记号再加键、删键，落定之后先后对；取消回到最开始", () => {
    const { wp, j } = fresh({ k: { a: 1, b: 2, c: 3 } });
    let s = wp.begin(); s.mark();
    for (let f = 0; f < 5; f++) {
      s.rewindTo(1); eq(keys(j), "a,b,c", `第 ${f} 帧回到记号`);
      j.put(s.pass, ["k"], [`n${f}`], [f]); if (f % 2) j.delete(s.pass, ["k"], ["b"]); s.flush();
    }
    s.commit(); eq(keys(j), "a,b,c,n4", "最后一帧只加了 n4");
    wp.history.undo(); eq(keys(j), "a,b,c");
    s = wp.begin(); s.mark(); j.delete(s.pass, ["k"], ["a"]); j.put(s.pass, ["k"], ["z"], [0]); s.rewindTo(1); eq(keys(j), "a,b,c", "回到记号"); s.cancel(); eq(keys(j), "a,b,c");
  });
});
