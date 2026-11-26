// test/derived-list.test.ts —— 大刀第十七刀第 1、2 节：算出来的表的名单（被动的）；load 记进账，图建好之后再 load 一问就对（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十七刀第 1 段）。只经 lib/derived、lib/asset-workpiece 的出口和测试的工具文件。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 1 段）：名单的合同五样、list() 带承重、photos()（施工单第二十二刀第 5 节测试第 1 条）。
import { describe, it, eq, assert } from "./runner.mjs";
import { DerivedList } from "../lib/derived/index.ts";
import type { AssetWorkpiece, Guid } from "../lib/asset-workpiece/index.ts";
import type { PlaceEdge } from "../lib/expansion/index.ts";
import { gid } from "./asset-workpiece-kit.ts";
import { compareDep, compareParts, P, wired } from "./ref-walk-kit.ts";
import { create } from "../lib/catsup-file/index.ts";
import { CommandRegistry } from "../lib/command-registry/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import type { AssetWriter } from "../lib/asset-workpiece/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
const plain = (aw: AssetWorkpiece, g: Guid, body: Record<string, unknown>) => aw.load.asset(g, { _type: "plain", _etag: null, _timestamp: null, ...body } as never);

describe("大刀第十七刀第 1 节：DerivedList（被动的名单）", () => {
  it("登记、照名字排、各自坏没坏过跟着表走；名字重了 / 不是表 = 抛；名单不叫表做事", () => {
    const L = new DerivedList();
    let rebuilds = 0, fault: { readonly error: unknown } | null = null;
    const a = { rebuild() { rebuilds++; }, get fault() { return fault; }, loadBearing: true, snapshot: () => 1, scratch: () => 1 };
    L.add("Zeta", a); L.add("Alpha", { rebuild() { rebuilds++; }, fault: null, loadBearing: false, snapshot: () => 2, scratch: () => 2 });
    eq(J(L.list().map((x) => x.name)), J(["Alpha", "Zeta"]), "照名字排");
    eq(J(L.list().map((x) => x.fault)), J([null, null]), "都没坏过");
    fault = Object.freeze({ error: new Error("boom") });
    assert(L.list()[1].fault === fault, "坏没坏过是现问表的");
    eq(rebuilds, 0, "列名单不叫 rebuild");
    throwsRe(() => L.add("Zeta", a), /already listed/, "名字重了");
    throwsRe(() => L.add("", a), /non-empty/, "空名字");
    throwsRe(() => L.add("X", null as never), /is an object with rebuild\(\), fault, loadBearing, snapshot\(\) and scratch\(\)/, "不是表");
    eq(J(L.list().map((x) => x.loadBearing)), J([false, true]), "list() 每行带承重");
    eq(Object.isFrozen(L.list()), true, "交出去的是冻住的");
  });
  it("名单的合同：五样缺一样、类型不对 = 抛，错里点得出缺的是哪一样；一样不缺的照登记", () => {
    const full = () => ({ rebuild() {}, fault: null, loadBearing: true, snapshot: () => null, scratch: () => null } as Record<string, unknown>);
    const cases: [string, (t: Record<string, unknown>) => void, RegExp][] = [
      ["没有 rebuild", (t) => { delete t.rebuild; }, /rebuild\(\) is not a function/],
      ["没有 fault", (t) => { delete t.fault; }, /it has no fault/],
      ["没有 loadBearing", (t) => { delete t.loadBearing; }, /loadBearing is not a boolean/],
      ["loadBearing 是字符串", (t) => { t.loadBearing = "yes"; }, /loadBearing is not a boolean/],
      ["没有 snapshot", (t) => { delete t.snapshot; }, /snapshot\(\) is not a function/],
      ["snapshot 不是函数", (t) => { t.snapshot = {}; }, /snapshot\(\) is not a function/],
      ["没有 scratch", (t) => { delete t.scratch; }, /scratch\(\) is not a function/],
    ];
    for (const [what, spoil, re] of cases) {
      const L = new DerivedList(), t = full();
      spoil(t);
      throwsRe(() => L.add("T", t as never), re, what);
      eq(L.list().length, 0, `${what}：没登记上`);
    }
    const L = new DerivedList();
    L.add("T", full() as never);
    eq(L.list().length, 1, "一样不缺的照登记");
  });
  it("photos()：照名字的先后每张拍两张；一张拍的时候抛了 = 记下错、两张给 undefined，别的照拍；名单自己不比", () => {
    const L = new DerivedList(), boom = new Error("test: snapshot boom");
    let scratched = 0;
    L.add("C", { rebuild() {}, fault: null, loadBearing: true, snapshot: () => ["c", 1], scratch: () => ["c", 2] });   // 两张不一样：名单不管
    L.add("A", { rebuild() {}, fault: null, loadBearing: false, snapshot: () => { throw boom; }, scratch: () => { scratched++; return 0; } });
    L.add("B", { rebuild() {}, fault: null, loadBearing: true, snapshot: () => ({ b: [1, 2] }), scratch: () => ({ b: [1, 2] }) });
    L.add("D", { rebuild() {}, fault: null, loadBearing: false, snapshot: () => 1, scratch: () => { throw undefined; } });
    const ph = L.photos();
    eq(J(ph.map((x) => x.name)), J(["A", "B", "C", "D"]), "照名字的先后");
    eq(J(ph.map((x) => x.loadBearing)), J([false, true, true, false]), "每行带承重");
    assert(ph[0].error === boom && ph[0].snapshot === undefined && ph[0].scratch === undefined, "A 抛了：错记下、两张都是 undefined");
    eq(scratched, 0, "A 的 snapshot 抛了就不再拍它的 scratch");
    eq(J([ph[1].snapshot, ph[1].scratch, ph[1].error]), J([{ b: [1, 2] }, { b: [1, 2] }, null]), "B 照拍");
    eq(J([ph[2].snapshot, ph[2].scratch, ph[2].error]), J([["c", 1], ["c", 2], null]), "C 两张不一样，名单照交、不报错");
    assert(ph[3].error instanceof Error && /D: taking its photos threw undefined/.test((ph[3].error as Error).message) && ph[3].snapshot === undefined, "D 抛的是 undefined：换成一个说明的错，snapshot 那张也给 undefined");
    eq(Object.isFrozen(ph) && ph.every((x) => Object.isFrozen(x)), true, "交出去的是冻住的");
  });
  it("建一个工件、接上两张图：derived.list() 里正好这两张，都没坏过；同一个工件再接一张同名的 = 抛", () => {
    const { k, dep } = wired();
    eq(J(k.aw.derived.list()), J([{ name: "DependencyGraph", loadBearing: false, fault: null }, { name: "PartGraph", loadBearing: true, fault: null }, { name: "PlaceChanges", loadBearing: false, fault: null }]), "正好两张：依赖图不承重、部件图承重");
    throwsRe(() => new (dep.constructor as new (s: unknown) => unknown)(k.aw), /already listed/, "第二张依赖图");
  });
});

describe("大刀第十七刀第 2 节：load 记进账，图建好之后再 load", () => {
  it("建好图之后再 load：不叫 rebuild()，一问就对；部件图在下一次发布时把 load 带来的边交出去", () => {
    const { k, dep, parts, places } = wired();
    const A = gid(1), B = gid(2), C = gid(3), r = k.aw.reader;
    const heard: (readonly PlaceEdge[] | null)[] = [];
    places.onSettled((_c, e) => { heard.push(e); });
    plain(k.aw, A, { parts: [{ guid: P(1), asset: { ref: B } }, { guid: P(2), asset: { ref: B } }], m: { ref: C } });
    plain(k.aw, B, {}); plain(k.aw, C, { n: { ref: B } });
    compareDep(dep, r, [], "load 之后一问");
    compareParts(parts, r, [], "load 之后一问");
    eq(dep.userCount(B), 2, "B 被 A、C 指着"); eq(parts.placeCount(A, B), 2, "A 摆两次 B");
    eq(heard.length, 0, "load 不发布");
    // 再建一份、这一回先 load 不问，直接发布一下别的：部件图把 load 带来的边一起交出去
    const w = wired(), D = gid(4), E = gid(5);
    const heard2: (readonly PlaceEdge[] | null)[] = [];
    w.places.onSettled((_c, e) => { heard2.push(e); });
    plain(w.k.aw, D, { parts: [{ guid: P(3), asset: { ref: E } }] }); plain(w.k.aw, E, {});
    w.k.aw.gestures.do({ name: "setProp", args: { guid: E, name: "x", value: 1 } });
    eq(heard2.length, 1, "发布了一次");
    eq(J(heard2[0]), J([{ owner: D, asset: E }]), "load 带来的边在这一次交出去");
    compareParts(w.parts, w.k.aw.reader, [], "发布之后");
    compareDep(w.dep, w.k.aw.reader, [], "发布之后");
  });
});

describe("大刀第二十二刀第 1 节：三张表上名单的五样（测试第 7 条前一半：UnsavedAssets）", () => {
  const photoOf = (aw: AssetWorkpiece, name: string) => { const p = aw.derived.photos().find((x) => x.name === name)!; return p; };
  const same = (aw: AssetWorkpiece, what: string) => {
    for (const p of aw.derived.photos()) { eq(p.error, null, `${what}：${p.name} 拍得出来`); eq(J(p.snapshot), J(p.scratch), `${what}：${p.name} 两张一样`); }
  };
  function file() {
    const reg = new CommandRegistry<AssetWriter>(); registerAssetCommands(reg);
    let n = 0;
    return create({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, commands: reg.table }, { conventions: {}, writtenBy: "derived-list.test" });
  }
  it("UnsavedAssets：文件建的时候登记、承重；改、存档点、撤销、删每一下两张照片都一样，照片 = 和存档点不一样的 GUID 照字符串排好；关了之后两张都是 null、rebuild 不做事", () => {
    const f = file(), aw = f.workpiece;
    const row = aw.derived.list().find((x) => x.name === "UnsavedAssets");
    assert(row !== undefined && row.loadBearing === true && row.fault === null, "在名单上、承重、没坏过");
    const A = gid(0x31), B = gid(0x32), C = gid(0x33);
    const add = (g: Guid, v: number) => aw.gestures.do({ name: "asset.add", args: { guid: g, type: "definitions", properties: { v } } });
    eq(J(photoOf(aw, "UnsavedAssets").snapshot), J([]), "新建的：没有不一样的");
    add(C, 1); add(A, 1); add(B, 1);
    same(aw, "加了三样");
    eq(J(photoOf(aw, "UnsavedAssets").snapshot), J([A, B, C].sort()), "三样都不一样、照字符串排好");
    const snap = f.freeze(); f.confirm(snap);
    same(aw, "存档点之后");
    eq(J(photoOf(aw, "UnsavedAssets").snapshot), J([]), "存档点之后都一样了");
    aw.gestures.do({ name: "asset.setPropertyValues", args: { guid: B, at: [], ids: ["v"], values: [2] } });
    aw.gestures.do({ name: "asset.delete", args: { guids: [C] } });
    same(aw, "改一样、删一样");
    eq(J(photoOf(aw, "UnsavedAssets").snapshot), J([B, C].sort()), "改的、删的都算不一样");
    aw.history.undo(); aw.history.undo();
    same(aw, "撤回到存档点");
    eq(J(photoOf(aw, "UnsavedAssets").snapshot), J([]), "撤回到存档点 = 都一样");
    aw.derived.rebuildAll();
    same(aw, "从头重算之后");
    add(gid(0x34), 1);
    f.close();
    const p = photoOf(aw, "UnsavedAssets");
    eq(J([p.snapshot, p.scratch, p.error]), J([null, null, null]), "关了：两张都是 null，不报错");
    eq(J(aw.derived.rebuildAll().find((x) => x.name === "UnsavedAssets")), J({ name: "UnsavedAssets", error: null }), "关了：rebuild 不做事、不抛");
  });
  it("部件图、依赖图上名单：照片是成对的数组照字符串排好；删掉的东西留下的行拍得出来（scratch 没有它 = 两张不一样）", () => {
    const { k, dep, parts } = wired();
    const A = gid(1), B = gid(2), C = gid(3), r = k.aw.reader;
    plain(k.aw, B, { n: { ref: C } }); plain(k.aw, C, {});
    plain(k.aw, A, { parts: [{ guid: P(2), asset: { ref: C } }, { guid: P(1), asset: { ref: B } }, { guid: P(3), asset: { ref: B } }], m: { ref: C } });
    eq(J(parts.snapshot()), J([[A, [[B, 2], [C, 1]]]]), "部件图：主人 → [[被摆的, 次数]]，照字符串排好");
    eq(J(dep.snapshot()), J([[A, [[B, 2], [C, 2]]], [B, [[C, 1]]]]), "依赖图：谁 → [[指着谁, 次数]]（部件里的 ref 也算指着）");
    eq(J(parts.scratch()), J(parts.snapshot()), "部件图两张一样"); eq(J(dep.scratch()), J(dep.snapshot()), "依赖图两张一样");
    plain(k.aw, gid(4), { parts: "not a list", z: { ref: A } });
    plain(k.aw, gid(5), { parts: [{ guid: P(9), asset: { ref: B } }, "junk"] });   // 有一项读得出、一项认不出：表里有它那一行（次数记着），读法和照片都不列它
    eq(J(parts.snapshot()), J(parts.scratch()), "认不出的主人：两张都不列它");
    assert(!J(parts.snapshot()).includes(gid(4)) && !J(parts.snapshot()).includes(gid(5)), "认不出的主人不在部件图的照片里");
    eq(J(parts.places(gid(5))), "[]", "对照：读法里它也什么都不摆");
    eq(J(k.aw.derived.photos().map((x) => [x.name, x.loadBearing, x.error])), J([["DependencyGraph", false, null], ["PartGraph", true, null], ["PlaceChanges", false, null]]), "名单上两张，依赖图不承重、部件图承重");
    void r;
  });
});
