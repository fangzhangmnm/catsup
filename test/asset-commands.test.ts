// test/asset-commands.test.ts —— 大刀第二十刀测试第 1–4 条和第 5 条「保留的键」那一半：底层命令（lib/asset-commands）。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十刀」第 2、3、5 节；设计 ai-docs/20261124-command-tiers-design.md。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 1 段）：命令改名；asset.copy 进第 1 条的对照（一对 + 两种错参数）。
// 只经 lib/asset-commands、lib/expansion、lib/asset-workpiece、lib/undo 的出口（夹具 asset-workpiece-kit.ts、ref-walk-kit.ts）。样本全是这里手写的新的。
// 一、每条底层命令 = 直接叫写的面（同样的参数、同样的结果；写的面抛什么就是什么）；values / value 正好给一个；part.setProperty 也收 value。
// 二、撤销、重做；历史里记的是调的那一条（三条规矩第 3 条）。
// 三、规矩照旧拦得住底层命令（摆出圈、整张换 parts 换出重号）：落定时拒，什么都没变。
// 四、底层命令把 parts 写成认不出的样子（坏的值、身份是空字符串、身份是数、拿掉 asset）：不崩，那个主人照「认不出」待，别的照常。
// 五、头三个保留的键经底层命令写不了。
import { describe, it, eq, assert } from "./runner.mjs";
import { gestureMeta, type Json } from "../lib/undo/index.ts";
import type { AssetDoc, AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import { partRules, partsOf, registerPartCommands, walkAll, NO_PLACE_LOOP, PART_GUID_UNIQUE } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { graphs } from "./ref-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
const X = gid(0x10);
const item = (p: number, asset: number): Doc => ({ guid: P(p), asset: { ref: gid(asset) } });

/** 一份工件：部件的规矩、部件命令、底层命令都装上；另在底下那张表里放几条测试用的「直接叫写的面」（raw.*，参数和底层命令同名）。
 *  样本：X = 一样普通的东西（字典 box、按 id 找的清单 list、按 key 找的清单 named）；1 摆 2（P1）；2 摆 3（P2）；3 空的。 */
function kit() {
  const gs = graphs();
  const k = fresh({ rules: partRules(() => gs.parts) });
  registerPartCommands(k.reg); registerAssetCommands(k.reg);
  const t = k.reg.table, A = (x: unknown) => x as { [k: string]: never };
  t.define("raw.add", { run: (w: AssetWriter, p, x) => { const o = A(x); w.add(p, o.guid, o.type, o.properties); } });
  t.define("raw.put", { run: (w: AssetWriter, p, x) => { const o = A(x); w.put(p, o.guid, o.at, o.ids, o.values, o.opts); } });
  t.define("raw.insert", { run: (w: AssetWriter, p, x) => { const o = A(x); w.insert(p, o.guid, o.at, o.items, o.opts); } });
  t.define("raw.delete", { run: (w: AssetWriter, p, x) => { const o = A(x); w.delete(p, o.guid, o.at, o.ids, o.opts); } });
  t.define("raw.remove", { run: (w: AssetWriter, p, x) => { for (const g of A(x).guids as Guid[]) w.remove(p, g); } });
  t.define("raw.copy", { run: (w: AssetWriter, p, x) => { const o = A(x); w.copy(p, o.from, o.to); } });
  const L = (g: Guid, d: Doc) => k.aw.load.asset(g, { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
  L(X, { name: "x", box: { a: 1, b: { c: 2 } }, list: [{ id: 1, v: 1 }, { id: 2, v: 2 }, { id: 3, v: 3 }], named: [{ key: "p", v: 0 }, { key: "q", v: 0 }] });
  L(gid(1), { parts: [item(1, 2)] });
  L(gid(2), { parts: [item(2, 3)] });
  L(gid(3), { name: "leaf" });
  gs.attach(k.aw);
  return { ...k, parts: () => gs.parts, r: k.aw.reader, run: (name: string, args: Json) => k.aw.gestures.do({ name, args }) };
}
type Kit = ReturnType<typeof kit>;
/** 跑一下：成了 = "ok"，抛了 = 那句话。 */
function tryRun(k: Kit, name: string, args: Json): string {
  try { k.run(name, args); return "ok"; } catch (e) { return String((e as Error).message ?? e); }
}
const docOf = (k: Kit, g: Guid) => (k.r.find(g, []) as AssetDoc | undefined) as Doc | undefined;

/** 每一对：底层命令一下、直接叫写的面一下（参数照搬）。 */
const PAIRS: readonly (readonly [string, string, Json, Json])[] = [
  ["加一样，带 properties", "asset.add", { guid: gid(0x20), type: "plain", properties: { name: "new", list: [1, { ref: gid(3) }] } }, { guid: gid(0x20), type: "plain", properties: { name: "new", list: [1, { ref: gid(3) }] } }],
  ["加一样，不带 properties", "asset.add", { guid: gid(0x21), type: "geo" }, { guid: gid(0x21), type: "geo" }],
  ["加一样，properties 是空的", "asset.add", { guid: gid(0x22), type: "pic", properties: {} }, { guid: gid(0x22), type: "pic", properties: {} }],
  ["路指到 property 里的一格", "asset.setPropertyValues", { guid: X, at: ["box", "b"], ids: ["c"], values: [5] }, { guid: X, at: ["box", "b"], ids: ["c"], values: [5] }],
  ["最上面一批（改一个、加一个）", "asset.setPropertyValues", { guid: X, at: [], ids: ["name", "fresh"], values: ["y", { deep: [true] }] }, { guid: X, at: [], ids: ["name", "fresh"], values: ["y", { deep: [true] }] }],
  ["清单里按身份找的几项，一个值给全部", "asset.setPropertyValues", { guid: X, at: ["list"], ids: [1, 3], by: "id", sub: ["v"], value: 9 }, { guid: X, at: ["list"], ids: [1, 3], values: [9, 9], opts: { by: "id", sub: ["v"] } }],
  ["路的一步按身份找清单里的一项", "asset.setPropertyValues", { guid: X, at: ["list", { by: "id", is: 2 }], ids: ["v", "w"], values: [7, null] }, { guid: X, at: ["list", { by: "id", is: 2 }], ids: ["v", "w"], values: [7, null] }],
  ["身份是字符串的清单，整项换掉", "asset.setPropertyValues", { guid: X, at: ["named"], ids: ["q"], by: "key", values: [{ key: "q", v: 1 }] }, { guid: X, at: ["named"], ids: ["q"], values: [{ key: "q", v: 1 }], opts: { by: "key" } }],
  ["插在某一项前面", "asset.insertPropertyItems", { guid: X, at: ["list"], by: "id", items: [{ id: 4, v: 4 }, { id: 5 }], before: 2 }, { guid: X, at: ["list"], items: [{ id: 4, v: 4 }, { id: 5 }], opts: { by: "id", before: 2 } }],
  ["插在最后", "asset.insertPropertyItems", { guid: X, at: ["named"], by: "key", items: [{ key: "r" }] }, { guid: X, at: ["named"], items: [{ key: "r" }], opts: { by: "key" } }],
  ["拿掉字典里的键", "asset.deletePropertyValues", { guid: X, at: ["box"], ids: ["a", "b"] }, { guid: X, at: ["box"], ids: ["a", "b"] }],
  ["拿掉清单里按身份找的项", "asset.deletePropertyValues", { guid: X, at: ["list"], ids: [3, 1], by: "id" }, { guid: X, at: ["list"], ids: [3, 1], opts: { by: "id" } }],
  ["拿掉每项里的一格（sub）", "asset.deletePropertyValues", { guid: X, at: ["list"], ids: [2], by: "id", sub: ["v"] }, { guid: X, at: ["list"], ids: [2], opts: { by: "id", sub: ["v"] } }],
  ["删几样东西", "asset.delete", { guids: [X, gid(3)] }, { guids: [X, gid(3)] }],
  ["抄一样（第二十一刀）", "asset.copy", { from: X, to: gid(0x23) }, { from: X, to: gid(0x23) }],
];
const RAW: Record<string, string> = { "asset.add": "raw.add", "asset.setPropertyValues": "raw.put", "asset.insertPropertyItems": "raw.insert", "asset.deletePropertyValues": "raw.delete", "asset.delete": "raw.remove", "asset.copy": "raw.copy" };

describe("第二十刀测试第 1 条：底层命令 = 直接叫写的面", () => {
  it("每一对各在一份新的上跑：存出来的样子一样，而且真改了东西", () => {
    const start = kit().look(true);
    for (const [what, name, a, raw] of PAIRS) {
      const A = kit(), B = kit();
      A.run(name, a); B.run(RAW[name], raw);
      eq(A.look(true), B.look(true), `${what}（${name}）`);
      assert(A.look(true) !== start, `${what}：真改了东西`);
    }
    eq(new Set(PAIRS.map((p) => p[1])).size, 6, "六条底层命令都对过");
  });
  it("写的面抛什么就是什么：同样的错参数，两边是同一句话，什么都没写", () => {
    const BAD: readonly (readonly [string, Json, Json])[] = [
      ["asset.add", { guid: gid(1), type: "plain" }, { guid: gid(1), type: "plain" }],                                   // 已经有了
      ["asset.add", { guid: gid(0x20), type: "nope" }, { guid: gid(0x20), type: "nope" }],                               // 没登记的种类
      ["asset.setPropertyValues", { guid: gid(0x30), at: [], ids: ["a"], values: [1] }, { guid: gid(0x30), at: [], ids: ["a"], values: [1] }],   // 没有这样东西
      ["asset.setPropertyValues", { guid: X, at: [], ids: ["a", "b"], values: [1] }, { guid: X, at: [], ids: ["a", "b"], values: [1] }],         // 长短对不上
      ["asset.setPropertyValues", { guid: X, at: ["list"], ids: [9], by: "id", values: [1] }, { guid: X, at: ["list"], ids: [9], values: [1], opts: { by: "id" } }],   // 没有这一项
      ["asset.insertPropertyItems", { guid: X, at: ["list"], by: "id", items: [{ id: 2 }] }, { guid: X, at: ["list"], items: [{ id: 2 }], opts: { by: "id" } }],       // 身份占了
      ["asset.deletePropertyValues", { guid: X, at: ["box"], ids: ["zz"] }, { guid: X, at: ["box"], ids: ["zz"] }],             // 键不在
      ["asset.copy", { from: gid(0x30), to: gid(0x23) }, { from: gid(0x30), to: gid(0x23) }],                                   // 抄的那一样不在
      ["asset.copy", { from: X, to: gid(1) }, { from: X, to: gid(1) }],                                                         // 新的已经有了
    ];
    for (const [name, a, raw] of BAD) {
      const A = kit(), B = kit(), before = A.look(true);
      const ma = tryRun(A, name, a), mb = tryRun(B, RAW[name], raw);
      assert(ma !== "ok", `${name} ${J(a)} 抛了`);
      eq(ma, mb, `${name}：同一句话`);
      eq(A.look(true), before, `${name}：什么都没写`);
    }
  });
  it("asset.delete 有一样不在 = 什么都没删（这是它自己多查的）", () => {
    const k = kit(), before = k.look(true);
    assert(/asset\.delete: guids: .* is not in this file/.test(tryRun(k, "asset.delete", { guids: [X, gid(0x30)] })), "抛");
    eq(k.look(true), before, "X 也还在");
  });
  it("asset.setPropertyValues：values 和 value 都给、都不给 = 拒，什么都没写；value 给 null 也算给了", () => {
    const k = kit(), before = k.look(true);
    eq(tryRun(k, "asset.setPropertyValues", { guid: X, at: [], ids: ["name"], values: ["a"], value: "b" }), "asset.setPropertyValues: give values or value, not both", "都给");
    eq(tryRun(k, "asset.setPropertyValues", { guid: X, at: [], ids: ["name"] }), "asset.setPropertyValues: give values or value", "都不给");
    eq(k.look(true), before, "什么都没写");
    k.run("asset.setPropertyValues", { guid: X, at: [], ids: ["name", "box"], value: null });
    eq(J([docOf(k, X)!.name, docOf(k, X)!.box]), J([null, null]), "value: null = 两格都写成 null");
  });
  it("登记册先查样子：路的一步不是 string 也不是 { by, is }、身份是 true、ids 空的或者重了 = 拒，什么都没写", () => {
    const k = kit(), before = k.look(true);
    assert(/at\[0\] fits none of its 2 shapes/.test(tryRun(k, "asset.setPropertyValues", { guid: X, at: [3], ids: ["a"], values: [1] })), "路的一步是数");
    assert(/at\[0\] fits none of its 2 shapes/.test(tryRun(k, "asset.setPropertyValues", { guid: X, at: [{ by: "id" }], ids: ["a"], values: [1] })), "少了 is");
    assert(/ids\[0\] fits none of its 2 shapes/.test(tryRun(k, "asset.deletePropertyValues", { guid: X, at: [], ids: [true] })), "身份是 true");
    assert(/ids is a non-empty list/.test(tryRun(k, "asset.deletePropertyValues", { guid: X, at: [], ids: [] })), "ids 空的");
    assert(/ids/.test(tryRun(k, "asset.deletePropertyValues", { guid: X, at: ["box"], ids: ["a", "a"] })), "ids 重了");
    eq(k.look(true), before, "什么都没写");
  });
  it("part.setProperty 也收 value：和 values 每项同一个值结果一样；都给、都不给 = 拒", () => {
    const A = kit(), B = kit(), v = { position: [1, 2, 3] };
    A.run("part.add", { owner: gid(1), part: { guid: P(5), asset: gid(3) } }); B.run("part.add", { owner: gid(1), part: { guid: P(5), asset: gid(3) } });
    A.run("part.setProperty", { owner: gid(1), parts: [P(1), P(5)], name: "transform", value: v });
    B.run("part.setProperty", { owner: gid(1), parts: [P(1), P(5)], name: "transform", values: [v, v] });
    eq(A.look(true), B.look(true), "value = 每项同一个值");
    const before = A.look(true);
    eq(tryRun(A, "part.setProperty", { owner: gid(1), parts: [P(1)], name: "t", values: [1], value: 1 }), "part.setProperty: give values or value, not both", "都给");
    eq(tryRun(A, "part.setProperty", { owner: gid(1), parts: [P(1)], name: "t" }), "part.setProperty: give values or value", "都不给");
    eq(tryRun(A, "part.setProperty", { owner: gid(1), parts: [P(1), P(5)], name: "t", values: [1] }), "part.setProperty: values is a list as long as parts", "values 长短照旧查");
    eq(A.look(true), before, "什么都没写");
  });
});

describe("第二十刀测试第 2 条：撤销、重做；历史记调的那一条", () => {
  it("一串底层命令在一份上接着跑：每一下都成；撤到头每一步回到那一步之前，重做到底每一步回到做完；历史里一步一条，名字就是调的那条", () => {
    const k = kit(), h = k.aw.history, looks = [k.look(true)];
    const calls: [string, Json][] = [["asset.add", PAIRS[0][2]], ...PAIRS.filter((p) => p[1] === "asset.setPropertyValues" || p[1] === "asset.insertPropertyItems" || p[1] === "asset.deletePropertyValues").map((p): [string, Json] => [p[1], p[2]]), ["asset.delete", { guids: [gid(0x20)] }]];
    for (const [name, a] of calls) { eq(tryRun(k, name, a), "ok", `${name} ${J(a)}`); looks.push(k.look(true)); }
    eq(J(h.entries().map((e) => gestureMeta(e)?.calls.map((c) => c.name))), J(calls.map((c) => [c[0]])), "历史里一步一条，名字是调的那条");
    eq(J(h.entries().map((e) => gestureMeta(e)?.calls[0].args)), J(calls.map((c) => c[1])), "参数原样记着");
    for (let i = looks.length - 1; i > 0; i--) { h.undo(); eq(k.look(true), looks[i - 1], `撤到第 ${i - 1} 步`); }
    for (let i = 1; i < looks.length; i++) { h.redo(); eq(k.look(true), looks[i], `重做到第 ${i} 步`); }
  });
});

describe("第二十刀测试第 3 条：规矩照旧拦得住底层命令", () => {
  const refusedBy = (f: () => unknown): string[] => {
    try { f(); } catch (e) { if (e instanceof Error && e.name === "RuleRefusedError") return (e as unknown as { problems: { rule: string; guid: string }[] }).problems.map((p) => `${p.rule}@${p.guid.slice(-2)}`); throw e; }
    return [];
  };
  it("用 asset.setPropertyValues 把部件摆出圈：改一项的 asset.ref、整张换 parts，都在落定时被拒，什么都没变", () => {
    const k = kit(), before = k.look(true);
    eq(J(refusedBy(() => k.run("asset.setPropertyValues", { guid: gid(2), at: ["parts"], ids: [P(2)], by: "guid", sub: ["asset", "ref"], value: gid(1) }))), J([`${NO_PLACE_LOOP}@02`]), "1 → 2 → 1（改一格）");
    eq(J(refusedBy(() => k.run("asset.setPropertyValues", { guid: gid(3), at: [], ids: ["parts"], values: [[item(7, 1)]] }))), J([`${NO_PLACE_LOOP}@03`]), "1 → 2 → 3 → 1（整张换）");
    eq(J(refusedBy(() => k.run("asset.insertPropertyItems", { guid: gid(2), at: ["parts"], by: "guid", items: [item(8, 2)] }))), J([`${NO_PLACE_LOOP}@02`]), "摆自己（插一项）");
    eq(k.look(true), before, "什么都没变");
    eq(k.parts().placeCount(gid(2), gid(1)), 0, "部件图也没变");
  });
  it("用 asset.setPropertyValues 整张换 parts 换出重号：落定时被拒，什么都没变；对照：不重的照写", () => {
    const k = kit(), before = k.look(true);
    eq(J(refusedBy(() => k.run("asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(9, 3), item(9, 3)]] }))), J([`${PART_GUID_UNIQUE}@01`]), "重号被拒");
    eq(k.look(true), before, "什么都没变");
    k.run("asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(9, 3), item(10, 3)]] });
    eq(k.parts().placeCount(gid(1), gid(3)), 2, "对照：不重的照写，部件图跟上");
  });
});

describe("第二十刀测试第 4 条：底层命令把 parts 写成认不出的样子", () => {
  /** 每一种写法：跑在主人 1 上（1 原来摆着 P1 → 2）。self = 坏的是 P1 自己或者整张；sibling = 坏的是 P1 旁边新写的一项（P1 自己好好的）。 */
  const WAYS: readonly (readonly [string, "self" | "sibling", string, Json])[] = [
    ["整张换成一个字符串", "self", "asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: ["坏的"] }],
    ["拿掉 P1 的 asset", "self", "asset.deletePropertyValues", { guid: gid(1), at: ["parts"], ids: [P(1)], by: "guid", sub: ["asset"] }],
    ["P1 的 asset 里多写一个键", "self", "asset.setPropertyValues", { guid: gid(1), at: ["parts", { by: "guid", is: P(1) }, "asset"], ids: ["extra"], values: [1] }],
    ["整张换出旁边一项身份是空字符串", "sibling", "asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2), { guid: "", asset: { ref: gid(3) } }]] }],
    ["整张换出旁边一项身份是数", "sibling", "asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2), { guid: 5, asset: { ref: gid(3) } }]] }],
    ["对照：整张换出旁边一项 asset 里多一个键（原来就认不出的那种）", "sibling", "asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2), { guid: P(6), asset: { ref: gid(3), extra: 1 } }]] }],
  ];
  it("不崩；1 读清单 = unreadable、走法只有根、部件图里什么都不摆；部件命令点坏的那一项 = can't be read，点旁边好的那一项照改（第十刀：命令只查要改的那一项）；2 照常；撤销回来又认得出", () => {
    const sib: string[] = [];
    for (const [what, whose, name, a] of WAYS) {
      const k = kit(), before = k.look(true);
      k.run(name, a);
      let done = 1;
      eq(partsOf(k.r, gid(1)), "unreadable", `${what}：读清单`);
      eq(J(walkAll(k.r, gid(1)).map((o) => o.asset)), J([gid(1)]), `${what}：走法只有根`);
      eq(k.parts().placeCount(gid(1), gid(2)) + k.parts().placeCount(gid(1), gid(3)), 0, `${what}：部件图里 1 什么都不摆`);
      const m = tryRun(k, "part.setProperty", { owner: gid(1), parts: [P(1)], name: "t", value: 1 });
      if (whose === "self") assert(/can't be read/.test(m), `${what}：部件命令点 P1 = ${m}`);
      else { eq(m, "ok", `${what}：部件命令点旁边好的 P1 照改`); done++; sib.push(m); eq(k.parts().placeCount(gid(1), gid(2)), 0, `${what}：改完 1 还是认不出、照旧什么都不摆`); }
      eq(k.parts().placeCount(gid(2), gid(3)), 1, `${what}：2 照常摆 3`);
      eq(J(walkAll(k.r, gid(2)).map((o) => o.asset)), J([gid(2), gid(3)]), `${what}：2 照常往下走`);
      eq(tryRun(k, "part.add", { owner: gid(2), part: { guid: P(11), asset: gid(3) } }), "ok", `${what}：2 的部件命令照常`); done++;
      for (let i = 0; i < done; i++) k.aw.history.undo();
      eq(k.look(true), before, `${what}：撤销到头 = 原样`);
      eq(k.parts().placeCount(gid(1), gid(2)), 1, `${what}：撤销回来 1 又摆 2`);
    }
    eq(sib.length, 3, "旁边一项坏了的三种，点 P1 都照改——空字符串、数和原来就认不出的那种同一个待遇");
  });
  it("命令点不着身份是空字符串、是数的那一项：登记册先拒（部件的身份要非空字符串），什么都没写", () => {
    const k = kit();
    k.run("asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2), { guid: "", asset: { ref: gid(3) } }, { guid: 5, asset: { ref: gid(3) } }]] });
    const before = k.look(true);
    assert(/parts\[0\]/.test(tryRun(k, "part.delete", { owner: gid(1), parts: [""] })), "空字符串");
    assert(/parts\[0\]/.test(tryRun(k, "part.delete", { owner: gid(1), parts: [5] })), "数");
    eq(k.look(true), before, "什么都没写");
    k.run("asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2)]] });
    eq(k.parts().placeCount(gid(1), gid(2)), 1, "要修只能整张换回去（或者用底层命令点着那一项）——换回去就认得出");
  });
  it("对照：身份是非空字符串的一项认得出（这一刀收紧的只是空字符串）", () => {
    const k = kit();
    k.run("asset.setPropertyValues", { guid: gid(1), at: [], ids: ["parts"], values: [[item(1, 2), { guid: "x", asset: { ref: gid(3) } }]] });
    const ps = partsOf(k.r, gid(1));
    assert(ps !== "unreadable" && ps.length === 2, "认得出");
    eq(k.parts().placeCount(gid(1), gid(3)), 1, "摆 3");
  });
});

describe("第二十刀测试第 5 条（保留的键那一半）：头三个保留的键经底层命令写不了", () => {
  it("asset.setPropertyValues / asset.deletePropertyValues 点最上面的 _type、_etag、_timestamp，asset.add 的 properties 里写它们 = 抛，什么都没写；对照：深一层同名的键照写", () => {
    for (const key of ["_type", "_etag", "_timestamp"]) {
      const k = kit(), before = k.look(true);
      assert(/is reserved/.test(tryRun(k, "asset.setPropertyValues", { guid: X, at: [], ids: [key], values: ["x"] })), `setPropertyValues ${key}`);
      assert(/is reserved/.test(tryRun(k, "asset.setPropertyValues", { guid: X, at: [key], ids: ["a"], values: ["x"] })), `setPropertyValues 路从 ${key} 起`);
      assert(/is reserved/.test(tryRun(k, "asset.deletePropertyValues", { guid: X, at: [], ids: [key] })), `deletePropertyValues ${key}`);
      assert(/is reserved/.test(tryRun(k, "asset.add", { guid: gid(0x20), type: "plain", properties: { [key]: "x" } })), `add ${key}`);
      eq(k.look(true), before, `${key}：什么都没写`);
      k.run("asset.setPropertyValues", { guid: X, at: ["box"], ids: [key], values: ["deep"] });
      eq((docOf(k, X)!.box as Doc)[key], "deep", `${key}：深一层同名的照写`);
    }
  });
});
