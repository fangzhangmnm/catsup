// test/command-registry.test.ts —— 大刀第十八刀测试第 1、2 条：define 拒什么；九种样子各自对的、错的，多的键 / 少的键 / 可省的键，查不过 = 什么都没写、历史不多一条。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」第 1 节。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 1 段）。只经 src/document-model/command-registry/index.ts 和测试的工具文件。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：测试第 3 条（清单 = 底下那张表的名字、组对）、第 6 条（lib、src 里只有登记册叫底下那张表的 define）；
//   第 3 条经 src/document-model/expansion、src/document-model/dependency 的出口登记十一条命令（第 3 段：asset.removeOrphans 删了、两条改名；第 4 段：part.move、part.setOverride 各拆成两条）。
//   第二十刀第 3 段：再经 src/document-model/asset-commands 登记底层四条（asset.remove 也搬到那边），共十五条。
//   第二十一刀第 1 段（edited 2026-11-25 by Claude Opus 5.5，Catsup小弟）：改名 + 多 document.asset.copy，共十六条（底层六、上层十）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十九刀 ②）：查参数不过不再抛，改查 lastComments 里那一句 badArgs（saysBad）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 2 段）：级 tier 必给、list() 带着；第十种样子 union、list 的 allowEmpty（对的、错的、写错的样子）。
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandRegistry, type CommandSpec, type Shape } from "../src/document-model/command-registry/index.ts";
import { registerPartCommands } from "../src/document-model/expansion/index.ts";
import { registerDependencyCommands } from "../src/document-model/dependency/index.ts";
import { registerAssetCommands } from "../src/document-model/asset-commands/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { doCall } from "./gesture-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
/** 第四十九刀：参数的样子不对 = 不抛，这一下的 lastComments 里正好一句 badArgs，why 对得上 re。 */
const saysBad = (k: { aw: { gestures: { readonly lastComments: readonly { readonly code: string; readonly [x: string]: string | number }[] } } }, f: () => unknown, re: RegExp, what: string) => {
  let m = ""; try { f(); } catch (e) { m = String((e as Error).message); }
  eq(m, "", `${what}：不该抛`);
  const cs = k.aw.gestures.lastComments;
  assert(cs.length === 1 && cs[0].code === "badArgs" && re.test(String(cs[0].why)), `${what}：该说一句 badArgs ${re}，实得 ${J(cs)}`);
};
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
const spec = (name: string, more: Partial<CommandSpec<AssetWriter>> = {}): CommandSpec<AssetWriter> => ({ name, doc: "Does a thing.", tier: "high", params: {}, run() {}, ...more });

describe("大刀第十八刀测试第 1 条：define 拒", () => {
  it("名字不是「组.动作」、重名、说明空、没有 run、参数表不是字典 = 抛；拒了的不进清单也不进底下那张表", () => {
    const reg = new CommandRegistry<AssetWriter>();
    for (const n of ["part", "a..b", "a.b.", "a.b.1c", "1a.b", "a.1b", ".b", "a.", "", "a b.c", "a-b.c", "a._b"]) throwsRe(() => reg.define(spec(n)), /is not "<group>\.<action>"/, `名字 ${J(n)}`);
    throwsRe(() => reg.define(spec(3 as never)), /is not "<group>\.<action>"/, "名字不是字符串");
    reg.define(spec("document.part.add"));
    eq(reg.list().find((c) => c.name === "document.part.add")?.group, "document.part", "三段的名字：组 = 最后一个点之前");
    throwsRe(() => reg.define(spec("document.part.add")), /already defined/, "重名");
    throwsRe(() => reg.define(spec("part.x", { doc: "" })), /doc is a non-empty sentence/, "说明空");
    throwsRe(() => reg.define(spec("part.x", { doc: "  " })), /doc is a non-empty sentence/, "说明只有空白");
    throwsRe(() => reg.define(spec("part.x", { run: undefined as never })), /no run/, "没有 run");
    throwsRe(() => reg.define(spec("part.x", { params: [] as never })), /a dictionary from name/, "参数表是清单");
    throwsRe(() => reg.define(null as never), /a command is/, "不是对象");
    throwsRe(() => reg.define(spec("part.x", { tier: undefined as never })), /tier is "low" or "high"/, "没给级");
    throwsRe(() => reg.define(spec("part.x", { tier: "mid" as never })), /tier is "low" or "high"/, "级不认识");
    throwsRe(() => reg.define(spec("part.x", { tier: "HIGH" as never })), /tier is "low" or "high"/, "级大写");
    eq(J(reg.list().map((c) => c.name)), J(["document.part.add"]), "清单里只有登记成了的");
    eq(J(reg.table.names()), J(["document.part.add"]), "底下那张表也只有它");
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
      [{ kind: "list", of: { kind: "string" }, allowEmpty: false }, /list\.allowEmpty is true or left out/, "list 的 allowEmpty: false"],
      [{ kind: "union", of: [] }, /union\.of is a list of at least two shapes/, "空的 union"],
      [{ kind: "union", of: [{ kind: "string" }] }, /union\.of is a list of at least two shapes/, "只有一种的 union"],
      [{ kind: "union", of: { kind: "string" } }, /union\.of is a list of at least two shapes/, "union.of 不是清单"],
      [{ kind: "union", of: [{ kind: "string" }, { kind: "x" }] }, /\.of\[1\]: unknown shape kind/, "union 第二个写错"],
      [{ kind: "union", of: [{ kind: "string" }, { kind: "number" }], unique: true }, /union has no "unique"/, "union 多一个键"],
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
  k.reg.define({ name: "t.probe", doc: "Records its args and writes one asset.", tier: "high", params: { v: optional ? { shape, optional: true } : { shape } },
    run(w, p, a) { seen.push(a as Json); w.add(p, gid(0x99 + seen.length), "plain"); } });
  return { k, seen, go: (args: Json | undefined) => doCall(k.aw.gestures, args === undefined ? { name: "t.probe" } : { name: "t.probe", args }) };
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
  { what: "list（可以空）", shape: { kind: "list", of: { kind: "number" }, allowEmpty: true }, good: [[], [1, 2]],
    bad: [["x", /v is a list$/], [{}, /v is a list$/], [null, /v is a list$/], [["1"], /v\[0\] "1" is not a number/]] },
  { what: "list（不许重、可以空）", shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true, allowEmpty: true }, good: [[], ["1", 1]],
    bad: [[["a", "a"], /v names "a" twice/], [[2, 2], /v names 2 twice/]] },
  { what: "union（字符串或者数）", shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, good: ["a", 0, -2.5],
    bad: [["", /v fits none of its 2 shapes \(v "" is not a non-empty string; v "" is not a number\)/], [null, /fits none of its 2 shapes/], [true, /fits none/], [[], /fits none/]] },
  { what: "union（里面有 record）", shape: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] },
    good: ["a", { by: "guid", is: "x" }, { by: "guid", is: 3 }],
    bad: [[{ by: "guid" }, /fits none of its 2 shapes \(.*v is missing is\)/], [{ by: "guid", is: "x", z: 1 }, /v has an unknown key "z"/], [{ by: "guid", is: true }, /v\.is fits none of its 2 shapes \(v\.is true is not a non-empty string; v\.is true is not a number\)/]] },
  { what: "record", shape: { kind: "record", fields: { a: { shape: { kind: "string" } }, b: { shape: { kind: "number" }, optional: true } } }, good: [{ a: "x" }, { a: "x", b: 1 }],
    bad: [[{}, /v is missing a/], [{ b: 1 }, /v is missing a/], [{ a: "x", c: 1 }, /v has an unknown key "c"/], [{ a: "", b: 1 }, /v\.a "" is not a non-empty string/], [{ a: "x", b: "1" }, /v\.b "1" is not a number/], [[], /v is \{ a, b \}/], [null, /v is \{ a, b \}/]] },
];

describe("大刀第十八刀测试第 2 条（第二十刀：十种）：样子；多的键、少的键、可省的键；查不过 = 说一句 badArgs、什么都没写、历史不多一条", () => {
  for (const c of CASES) it(c.what, () => {
    const { k, seen, go } = probe(c.shape), h = k.aw.history;
    for (const v of c.good) { go({ v }); eq(J(seen[seen.length - 1]), J({ v }), `对的 ${J(v)}：run 拿到的就是它`); }
    eq(h.entries().length, c.good.length, "对的每一下一条历史");
    for (const [v, re] of c.bad) {
      const before = k.look(true), n = h.entries().length, runs = seen.length;
      saysBad(k, () => go({ v }), new RegExp(`^t\\.probe: .*${re.source}`), `错的 ${J(v)}`);
      eq(k.look(true), before, `错的 ${J(v)}：什么都没写`); eq(h.entries().length, n, `错的 ${J(v)}：历史没多`); eq(seen.length, runs, `错的 ${J(v)}：run 没跑`);
    }
  });
  it("整份参数：不是字典、多出来的键、少了必有的键 = 说一句 badArgs（第四十九刀；以前是抛）；可省的没给 = args 里没有这个键", () => {
    const { k, seen, go } = probe({ kind: "string" }), h = k.aw.history, before = k.look(true);
    saysBad(k, () => go(undefined), /^t\.probe: args is a dictionary$/, "没给参数");
    saysBad(k, () => go([]), /^t\.probe: args is a dictionary$/, "参数是清单");
    saysBad(k, () => go("v"), /^t\.probe: args is a dictionary$/, "参数是字符串");
    saysBad(k, () => go({ v: "a", w: 1 }), /^t\.probe: unknown arg "w"$/, "多一个键");
    saysBad(k, () => go({}), /^t\.probe: missing arg v$/, "少了必有的");
    eq(k.look(true), before, "都没写"); eq(h.entries().length, 0, "历史没多"); eq(seen.length, 0, "run 没跑");
    const o = probe({ kind: "string" }, true);
    o.go({}); o.go({ v: "a" });
    eq(J(o.seen), J([{}, { v: "a" }]), "可省的没给 = 没有这个键");
    assert(!("v" in (o.seen[0] as object)), "不是 undefined，是没有");
    saysBad(o.k, () => o.go({ v: "" }), /^t\.probe: v "" is not a non-empty string$/, "可省的给了也照样查");
  });
  it("样子之外的检查归 run：run 抛 = 照样什么都没写", () => {
    const k = fresh(), h = k.aw.history, before = k.look(true);
    k.reg.define({ name: "t.half", doc: "Writes, then throws.", tier: "high", params: { g: { shape: { kind: "guid" } } }, run(w, p, a) { w.add(p, a.g as string, "plain"); throw new Error("t.half: not now"); } });
    throwsRe(() => doCall(k.aw.gestures, { name: "t.half", args: { g: G1 } }), /^t\.half: not now$/, "run 自己的检查");
    eq(k.look(true), before, "没写"); eq(h.entries().length, 0, "历史没多");
  });
});

const SIXTEEN = ["document.asset.add", "document.asset.copy", "document.asset.delete", "document.asset.deletePropertyValues", "document.asset.insertPropertyItems", "document.asset.remapUsers", "document.asset.setPropertyValues", "document.asset.shallowCopy", "document.part.add", "document.part.delete", "part.makeUnique", "document.part.reorder", "document.part.revertProperty", "document.part.setAsset", "document.part.setOwner", "document.part.setProperty"];
/** 第二十刀：底层的命令照工件写的面一一对应，住 src/document-model/asset-commands；第二十一刀改名、多 document.asset.copy：底层六条，其余十条上层。 */
/** 第二十八刀乙：几何和字节的十二条（名字 user 批的），都是底层。上岸表第 127 件：asset.deleteAttributeValues 退役，剩十一条。 */
const GEOM12: readonly string[] = ["document.asset.addElements", "document.asset.deleteElements", "document.asset.addAttribute", "document.asset.deleteAttribute", "document.asset.setAttributeValues", "document.asset.setGeometryNote", "document.asset.deleteGeometryNote", "document.asset.setBlob", "document.asset.deleteBlob", "document.asset.setBlobRange", "document.asset.setBlobLength",
  "document.asset.deleteNotReadProperties"];   // 文件协议收尾工单第 5 刀（2026-12-04）：清掉拒读的 property
const LOW = new Set(["document.asset.add", "document.asset.copy", "document.asset.delete", "document.asset.deletePropertyValues", "document.asset.insertPropertyItems", "document.asset.setPropertyValues", ...GEOM12]);
const ALL = [...SIXTEEN, ...GEOM12].sort();

describe("大刀第十八刀测试第 3 条：list() 的名字 = 底下那张表的名字；组 = 最后一个点前面那一段", () => {
  it("二十七条命令登记进一个空的登记册（第二十刀多了底层四条；第二十一刀多 document.asset.copy；第二十八刀多几何和字节十二条；上岸表第 127 件少一条 asset.deleteAttributeValues）", () => {
    const reg = new CommandRegistry<AssetWriter>();
    registerPartCommands(reg); registerDependencyCommands(reg); registerAssetCommands(reg);
    const L = reg.list();
    eq(J(L.map((c) => c.name)), J(ALL), "正好这二十七条，照名字排");
    eq(J([...reg.table.names()].sort()), J(ALL), "底下那张表里也正好这二十七条");
    eq(L.filter((c) => c.tier === "low").length, 18, "底层十八条");
    for (const c of L) {
      eq(c.group, c.name.slice(0, c.name.lastIndexOf(".")), `${c.name} 的组`);
      eq(c.tier, LOW.has(c.name) ? "low" : "high", `${c.name} 的级（底层十九条：document.asset.add / copy / delete / deletePropertyValues / insertPropertyItems / setPropertyValues + 几何和字节十二条 + packRows，其余十条上层）`);
      assert(c.doc.trim().length > 0 && /^[\x20-\x7e]+$/.test(c.doc), `${c.name} 的说明是一句英文`);
      assert(reg.get(c.name) === c, `${c.name}：get 和 list 是同一份`);
    }
    eq(J([...new Set(L.map((c) => c.group))]), J(["document.asset", "document.part", "part"]), "三个组（part.makeUnique 不改名，留在 part）");
    eq(reg.get("part.nope"), undefined, "没有的 = undefined");
    assert(Object.isFrozen(L) && L.every((c) => Object.isFrozen(c)), "交出去的是冻住的");
  });
});

// ---- 测试第 6 条：守卫 ----
const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string; existsSync(p: string): boolean };
/** 上一代那一半（有它自己的命令表，不动）；src/vendor 是别人的代码。 */
const EXEMPT = ["src/vendor/"];
function* walk(dir: string): Generator<string> {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${d.name}`;
    if (d.isDirectory()) { if (d.name !== "node_modules") yield* walk(p); }
    else if (/\.(ts|mts|mjs|js)$/.test(d.name) && !d.name.endsWith(".test.ts")) yield p;
  }
}
/** 一份源码里叫底下那张表的 define 的地方：x.define( 后面第一个参数不是一个对象（登记册的 define 只收一个对象；customElements.define 不算）。 */
function tableDefines(f: string, src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\b([\w$]+)\s*\.\s*define\s*\(\s*([^\s])/g)) if (m[1] !== "customElements" && m[2] !== "{") out.push(`${f}: ${m[0]}`);
  return out;
}

describe("大刀第十八刀测试第 6 条：守卫——lib、src 里只有 src/document-model/command-registry 叫底下那张表的 define（带对照）", () => {
  it("扫 lib、src 里不是 .test.ts 的文件（上一代三个库、src/vendor 除外）", () => {
    const files = [...walk("lib"), ...walk("src")];
    assert(files.includes("src/document-model/command-registry/index.ts") && files.includes("src/document-model/expansion/part-commands.ts") && files.includes("src/document-model/dependency/commands.ts"), "扫到了");
    for (const d of EXEMPT) assert(files.some((f) => f.startsWith(d)), `例外名单里的 ${d} 还在（不在了就从名单上删掉）`);
    const bad = files.filter((f) => !EXEMPT.some((d) => f.startsWith(d)) && !f.startsWith("src/document-model/command-registry/")).flatMap((f) => tableDefines(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "各家只经登记册");
    eq(tableDefines("src/document-model/command-registry/index.ts", fs.readFileSync("src/document-model/command-registry/index.ts", "utf8")).length, 1, "登记册自己那一处点得出来");
    eq(tableDefines("x.ts", 'table.define("document.part.add", { run() {} });\nreg.table.define(name, def);\nt.define(N, d);').length, 3, "对照：三种写法都点得出来");
    eq(tableDefines("x.ts", 'reg.define({ name: "document.part.add", doc: "d", params: {}, run() {} });\ncustomElements.define("x-y", C);\nObject.defineProperty(o, "k", {});').length, 0, "对照：登记册的 define、customElements、defineProperty 不算");
  });
});
