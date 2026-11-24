// test/command-registry.test.ts —— 大刀第十八刀测试第 1、2 条：define 拒什么；九种样子各自对的、错的，多的键 / 少的键 / 可省的键，查不过 = 什么都没写、历史不多一条。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」第 1 节。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 1 段）。只经 lib/command-registry/index.ts 和测试的工具文件。
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandRegistry, type CommandSpec, type Shape } from "../lib/command-registry/index.ts";
import type { AssetWriter } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
const spec = (name: string, more: Partial<CommandSpec<AssetWriter>> = {}): CommandSpec<AssetWriter> => ({ name, doc: "Does a thing.", params: {}, run() {}, ...more });

describe("大刀第十八刀测试第 1 条：define 拒", () => {
  it("名字不是「组.动作」、重名、说明空、没有 run、参数表不是字典 = 抛；拒了的不进清单也不进底下那张表", () => {
    const reg = new CommandRegistry<AssetWriter>();
    for (const n of ["part", "a.b.c", "1a.b", "a.1b", ".b", "a.", "", "a b.c", "a-b.c", "a._b"]) throwsRe(() => reg.define(spec(n)), /is not "<group>\.<action>"/, `名字 ${J(n)}`);
    throwsRe(() => reg.define(spec(3 as never)), /is not "<group>\.<action>"/, "名字不是字符串");
    reg.define(spec("part.add"));
    throwsRe(() => reg.define(spec("part.add")), /already defined/, "重名");
    throwsRe(() => reg.define(spec("part.x", { doc: "" })), /doc is a non-empty sentence/, "说明空");
    throwsRe(() => reg.define(spec("part.x", { doc: "  " })), /doc is a non-empty sentence/, "说明只有空白");
    throwsRe(() => reg.define(spec("part.x", { run: undefined as never })), /no run/, "没有 run");
    throwsRe(() => reg.define(spec("part.x", { params: [] as never })), /a dictionary from name/, "参数表是清单");
    throwsRe(() => reg.define(null as never), /a command is/, "不是对象");
    eq(J(reg.list().map((c) => c.name)), J(["part.add"]), "清单里只有登记成了的");
    eq(J(reg.table.names()), J(["part.add"]), "底下那张表也只有它");
  });
  it("样子写错 = 抛（说是哪一处）", () => {
    const reg = new CommandRegistry<AssetWriter>();
    const bad: readonly (readonly [unknown, RegExp, string])[] = [
      [{ kind: "date" }, /unknown shape kind "date"/, "不认识的种类"],
      [{}, /unknown shape kind undefined/, "没有种类"],
      ["guid", /a shape is \{ kind/, "不是对象"],
      [{ kind: "guid", of: { kind: "string" } }, /guid has no "of"/, "多一个键"],
      [{ kind: "list" }, /\.of: a shape is/, "list 没有 of"],
      [{ kind: "list", of: { kind: "string" }, unique: false }, /list\.unique is true or left out/, "unique: false"],
      [{ kind: "list", of: { kind: "nope" } }, /p\.shape\.of: unknown shape kind/, "里面那一层写错（说路径）"],
      [{ kind: "map", keys: "number", of: { kind: "json" } }, /map\.keys is "guid" or "string"/, "map 的键"],
      [{ kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: false }, /map\.allowEmpty is true or left out/, "allowEmpty: false"],
      [{ kind: "tuple", of: [] }, /tuple\.of is a non-empty list/, "空的 tuple"],
      [{ kind: "tuple", of: [{ kind: "guid" }, { kind: "x" }] }, /\.of\[1\]: unknown shape kind/, "tuple 第二个写错"],
      [{ kind: "record", fields: {} }, /a record has at least one field/, "空的 record"],
      [{ kind: "record", fields: { a: { shape: { kind: "string" }, required: true } } }, /a param has no "required"/, "record 里的 Param 多一个键"],
      [{ kind: "record", fields: { a: { kind: "string" } } }, /a param has no "kind"/, "record 里直接写了样子（少了 shape 一层）"],
    ];
    for (const [s, re, what] of bad) throwsRe(() => reg.define(spec("t.x", { params: { p: { shape: s as Shape } } })), re, what);
    throwsRe(() => reg.define(spec("t.x", { params: { p: { shape: { kind: "string" }, optional: false as never } } })), /optional is true or left out/, "optional: false");
    throwsRe(() => reg.define(spec("t.x", { params: { p: { shape: { kind: "string" }, doc: "" } } })), /doc is a non-empty string/, "参数的说明空");
    throwsRe(() => reg.define(spec("t.x", { params: { "": { shape: { kind: "string" } } } })), /a name is a non-empty string/, "参数名空");
    eq(reg.list().length, 0, "一条都没进");
    reg.define(spec("t.x", { params: { p: { shape: { kind: "record", fields: { a: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "Some ids." } } } } } }));
    const p = reg.get("t.x")!.params;
    eq(J(p), J({ p: { shape: { kind: "record", fields: { a: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "Some ids." } } } } }), "写对了照抄");
    assert(Object.isFrozen(p) && Object.isFrozen(p.p) && Object.isFrozen(p.p.shape) && Object.isFrozen((p.p.shape as { fields: object }).fields), "一层层都冻住");
  });
});

/** 一份工件上登记一条只有一个参数 v 的命令：run 记下拿到的参数、写一样东西。交回「跑一下」。 */
function probe(shape: Shape, optional = false) {
  const k = fresh(), seen: Json[] = [];
  k.reg.define({ name: "t.probe", doc: "Records its args and writes one asset.", params: { v: optional ? { shape, optional: true } : { shape } },
    run(w, p, a) { seen.push(a as Json); w.add(p, gid(0x99 + seen.length), "plain"); } });
  return { k, seen, go: (args: Json | undefined) => k.aw.gestures.do(args === undefined ? { name: "t.probe" } : { name: "t.probe", args }) };
}
const G1 = gid(1), G2 = gid(2);
/** 每种样子：对的值、错的值（错的那句话）。 */
const CASES: readonly { what: string; shape: Shape; good: readonly Json[]; bad: readonly (readonly [Json, RegExp])[] }[] = [
  { what: "guid", shape: { kind: "guid" }, good: [G1], bad: [["ABC", /not a lowercase 8-4-4-4-12 GUID/], ["0000000A-0000-4000-8000-00000000000B", /GUID/], [3, /GUID/], [null, /GUID/], ["", /GUID/]] },
  { what: "string", shape: { kind: "string" }, good: ["a", " "], bad: [["", /not a non-empty string/], [3, /string/], [null, /string/], [[], /string/]] },
  { what: "number", shape: { kind: "number" }, good: [0, -1.5], bad: [["1", /not a number/], [true, /number/], [null, /number/]] },
  { what: "boolean", shape: { kind: "boolean" }, good: [true, false], bad: [[0, /not true or false/], ["true", /true or false/], [null, /true or false/]] },
  { what: "json", shape: { kind: "json" }, good: [null, {}, [], 0, "x", { a: [1, { b: null }] }], bad: [] },
  { what: "list（不许重）", shape: { kind: "list", of: { kind: "string" }, unique: true }, good: [["a", "b"]],
    bad: [[[], /v is a non-empty list/], ["a", /non-empty list/], [["a", "a"], /v names "a" twice/], [["a", 1], /v\[1\] 1 is not a non-empty string/]] },
  { what: "list（许重）", shape: { kind: "list", of: { kind: "guid" } }, good: [[G1, G1]], bad: [[[G1, "x"], /v\[1\] "x" is not a lowercase/]] },
  { what: "map（键 guid）", shape: { kind: "map", keys: "guid", of: { kind: "guid" } }, good: [{ [G1]: G2 }],
    bad: [[{}, /v is a non-empty dictionary/], [{ x: G2 }, /v key "x" is not a lowercase/], [{ [G1]: "x" }, new RegExp(`v\\[${G1}\\] "x" is not`)], [[], /v is a dictionary/], [null, /v is a dictionary/]] },
  { what: "map（键 string，可以空）", shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, good: [{}, { a: null }],
    bad: [[[], /v is a dictionary/], ["x", /v is a dictionary/], [{ "": 1 }, /v has an empty key/]] },
  { what: "tuple", shape: { kind: "tuple", of: [{ kind: "guid" }, { kind: "number" }] }, good: [[G1, 1]],
    bad: [[[G1], /v is a list of 2/], [[G1, 1, 2], /list of 2/], [[1, G1], /v\[0\] 1 is not a lowercase/], [{}, /list of 2/]] },
  { what: "record", shape: { kind: "record", fields: { a: { shape: { kind: "string" } }, b: { shape: { kind: "number" }, optional: true } } }, good: [{ a: "x" }, { a: "x", b: 1 }],
    bad: [[{}, /v is missing a/], [{ b: 1 }, /v is missing a/], [{ a: "x", c: 1 }, /v has an unknown key "c"/], [{ a: "", b: 1 }, /v\.a "" is not a non-empty string/], [{ a: "x", b: "1" }, /v\.b "1" is not a number/], [[], /v is \{ a, b \}/], [null, /v is \{ a, b \}/]] },
];

describe("大刀第十八刀测试第 2 条：九种样子；多的键、少的键、可省的键；查不过 = 什么都没写、历史不多一条", () => {
  for (const c of CASES) it(c.what, () => {
    const { k, seen, go } = probe(c.shape), h = k.aw.history;
    for (const v of c.good) { go({ v }); eq(J(seen[seen.length - 1]), J({ v }), `对的 ${J(v)}：run 拿到的就是它`); }
    eq(h.entries().length, c.good.length, "对的每一下一条历史");
    for (const [v, re] of c.bad) {
      const before = k.look(true), n = h.entries().length, runs = seen.length;
      throwsRe(() => go({ v }), new RegExp(`^t\\.probe: .*${re.source}`), `错的 ${J(v)}`);
      eq(k.look(true), before, `错的 ${J(v)}：什么都没写`); eq(h.entries().length, n, `错的 ${J(v)}：历史没多`); eq(seen.length, runs, `错的 ${J(v)}：run 没跑`);
    }
  });
  it("整份参数：不是字典、多出来的键、少了必有的键 = 抛；可省的没给 = args 里没有这个键", () => {
    const { k, seen, go } = probe({ kind: "string" }), h = k.aw.history, before = k.look(true);
    throwsRe(() => go(undefined), /^t\.probe: args is a dictionary$/, "没给参数");
    throwsRe(() => go([]), /^t\.probe: args is a dictionary$/, "参数是清单");
    throwsRe(() => go("v"), /^t\.probe: args is a dictionary$/, "参数是字符串");
    throwsRe(() => go({ v: "a", w: 1 }), /^t\.probe: unknown arg "w"$/, "多一个键");
    throwsRe(() => go({}), /^t\.probe: missing arg v$/, "少了必有的");
    eq(k.look(true), before, "都没写"); eq(h.entries().length, 0, "历史没多"); eq(seen.length, 0, "run 没跑");
    const o = probe({ kind: "string" }, true);
    o.go({}); o.go({ v: "a" });
    eq(J(o.seen), J([{}, { v: "a" }]), "可省的没给 = 没有这个键");
    assert(!("v" in (o.seen[0] as object)), "不是 undefined，是没有");
    throwsRe(() => o.go({ v: "" }), /^t\.probe: v "" is not a non-empty string$/, "可省的给了也照样查");
  });
  it("样子之外的检查归 run：run 抛 = 照样什么都没写", () => {
    const k = fresh(), h = k.aw.history, before = k.look(true);
    k.reg.define({ name: "t.half", doc: "Writes, then throws.", params: { g: { shape: { kind: "guid" } } }, run(w, p, a) { w.add(p, a.g as string, "plain"); throw new Error("t.half: not now"); } });
    throwsRe(() => k.aw.gestures.do({ name: "t.half", args: { g: G1 } }), /^t\.half: not now$/, "run 自己的检查");
    eq(k.look(true), before, "没写"); eq(h.entries().length, 0, "历史没多");
  });
});
