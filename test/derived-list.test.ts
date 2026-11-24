// test/derived-list.test.ts —— 大刀第十七刀第 1、2 节：算出来的表的名单（被动的）；load 记进账，图建好之后再 load 一问就对（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十七刀第 1 段）。只经 lib/derived、lib/asset-workpiece 的出口和测试的工具文件。
import { describe, it, eq, assert } from "./runner.mjs";
import { DerivedList } from "../lib/derived/index.ts";
import type { AssetWorkpiece, Guid } from "../lib/asset-workpiece/index.ts";
import type { PlaceEdge } from "../lib/expansion/index.ts";
import { gid } from "./asset-workpiece-kit.ts";
import { compareDep, compareParts, P, wired } from "./ref-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
const plain = (aw: AssetWorkpiece, g: Guid, body: Record<string, unknown>) => aw.load.asset(g, { _type: "plain", _etag: null, _timestamp: null, ...body } as never);

describe("大刀第十七刀第 1 节：DerivedList（被动的名单）", () => {
  it("登记、照名字排、各自坏没坏过跟着表走；名字重了 / 不是表 = 抛；名单不叫表做事", () => {
    const L = new DerivedList();
    let rebuilds = 0, fault: { readonly error: unknown } | null = null;
    const a = { rebuild() { rebuilds++; }, get fault() { return fault; } };
    L.add("Zeta", a); L.add("Alpha", { rebuild() { rebuilds++; }, fault: null });
    eq(J(L.list().map((x) => x.name)), J(["Alpha", "Zeta"]), "照名字排");
    eq(J(L.list().map((x) => x.fault)), J([null, null]), "都没坏过");
    fault = Object.freeze({ error: new Error("boom") });
    assert(L.list()[1].fault === fault, "坏没坏过是现问表的");
    eq(rebuilds, 0, "列名单不叫 rebuild");
    throwsRe(() => L.add("Zeta", a), /already listed/, "名字重了");
    throwsRe(() => L.add("", a), /non-empty/, "空名字");
    throwsRe(() => L.add("X", {} as never), /rebuild\(\) and fault/, "不是表");
    eq(Object.isFrozen(L.list()), true, "交出去的是冻住的");
  });
  it("建一个工件、接上两张图：derived.list() 里正好这两张，都没坏过；同一个工件再接一张同名的 = 抛", () => {
    const { k, dep } = wired();
    eq(J(k.aw.derived.list()), J([{ name: "DependencyGraph", fault: null }, { name: "PartGraph", fault: null }]), "正好两张");
    throwsRe(() => new (dep.constructor as new (s: unknown) => unknown)(k.aw), /already listed/, "第二张依赖图");
  });
});

describe("大刀第十七刀第 2 节：load 记进账，图建好之后再 load", () => {
  it("建好图之后再 load：不叫 rebuild()，一问就对；部件图在下一次发布时把 load 带来的边交出去", () => {
    const { k, dep, parts } = wired();
    const A = gid(1), B = gid(2), C = gid(3), r = k.aw.reader;
    const heard: (readonly PlaceEdge[] | null)[] = [];
    parts.onSettled((_c, e) => { heard.push(e); });
    plain(k.aw, A, { parts: [{ guid: P(1), asset: { ref: B } }, { guid: P(2), asset: { ref: B } }], m: { ref: C } });
    plain(k.aw, B, {}); plain(k.aw, C, { n: { ref: B } });
    compareDep(dep, r, [], "load 之后一问");
    compareParts(parts, r, [], "load 之后一问");
    eq(dep.userCount(B), 2, "B 被 A、C 指着"); eq(parts.placeCount(A, B), 2, "A 摆两次 B");
    eq(heard.length, 0, "load 不发布");
    // 再建一份、这一回先 load 不问，直接发布一下别的：部件图把 load 带来的边一起交出去
    const w = wired(), D = gid(4), E = gid(5);
    const heard2: (readonly PlaceEdge[] | null)[] = [];
    w.parts.onSettled((_c, e) => { heard2.push(e); });
    plain(w.k.aw, D, { parts: [{ guid: P(3), asset: { ref: E } }] }); plain(w.k.aw, E, {});
    w.k.aw.gestures.do({ name: "setProp", args: { guid: E, name: "x", value: 1 } });
    eq(heard2.length, 1, "发布了一次");
    eq(J(heard2[0]), J([{ owner: D, asset: E }]), "load 带来的边在这一次交出去");
    compareParts(w.parts, w.k.aw.reader, [], "发布之后");
    compareDep(w.dep, w.k.aw.reader, [], "发布之后");
  });
});
