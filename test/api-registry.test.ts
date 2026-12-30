// test/api-registry.test.ts —— APIRegistry（src/systems/api）：参数的 schema、登记、系统层的命令、手势的口、adapter 的守卫。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。替掉 test/command-registry.test.ts：查参数的 schema从元婴搬到了 API，
//   那个文件里各种样子的用例（CASES）和「只有登记册叫底下那张表的 define」的守卫原样搬过来。
// 产品的登记从 scripts/gen-commands.mts 拿（文件模型 API + 自由建模）；系统层的命令现在产品里一条都没有，这里用一个测试的模块 test.* 验。
import { apiHandOf, type ApiHand } from "./step-hand.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, CommandCanceled, commandsThroughApi, compileParams, defineCommand, type ApiCommandMap, type ApiModule, type CallResult, type CommandContext, type InferArgs, type ParameterSchema } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import { PRODUCT_API_MODULES, commandsPage, productDocument } from "../scripts/gen-commands.mts";
import { apiProblems, surfaceOf } from "../scripts/api-out-the-door.mts";
import { gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = "<没抛>"; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };

const G1 = gid(1), G2 = gid(2);
/** 每种样子：对的值、错的值（错的那句话）。 */
const CASES: readonly { what: string; schema: ParameterSchema; good: readonly Json[]; bad: readonly (readonly [Json, RegExp])[] }[] = [
  { what: "guid", schema: { kind: "guid" }, good: [G1], bad: [["ABC", /not a lowercase 8-4-4-4-12 GUID/], ["0000000A-0000-4000-8000-00000000000B", /GUID/], [3, /GUID/], [null, /GUID/], ["", /GUID/]] },
  { what: "string", schema: { kind: "string" }, good: ["a", " "], bad: [["", /not a non-empty string/], [3, /string/], [null, /string/], [[], /string/]] },
  { what: "number", schema: { kind: "number" }, good: [0, -1.5], bad: [["1", /not a number/], [true, /number/], [null, /number/]] },
  { what: "boolean", schema: { kind: "boolean" }, good: [true, false], bad: [[0, /not true or false/], ["true", /true or false/], [null, /true or false/]] },
  { what: "json", schema: { kind: "json" }, good: [null, {}, [], 0, "x", { a: [1, { b: null }] }], bad: [] },
  { what: "list（不许重）", schema: { kind: "list", of: { kind: "string" }, unique: true }, good: [["a", "b"]],
    bad: [[[], /v is a non-empty list/], ["a", /non-empty list/], [["a", "a"], /v names "a" twice/], [["a", 1], /v\[1\] 1 is not a non-empty string/]] },
  { what: "list（许重）", schema: { kind: "list", of: { kind: "guid" } }, good: [[G1, G1]], bad: [[[G1, "x"], /v\[1\] "x" is not a lowercase/]] },
  { what: "map（键 guid）", schema: { kind: "map", keys: "guid", of: { kind: "guid" } }, good: [{ [G1]: G2 }],
    bad: [[{}, /v is a non-empty dictionary/], [{ x: G2 }, /v key "x" is not a lowercase/], [{ [G1]: "x" }, new RegExp(`v\\[${G1}\\] "x" is not`)], [[], /v is a dictionary/], [null, /v is a dictionary/]] },
  { what: "map（键 string，可以空）", schema: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, good: [{}, { a: null }],
    bad: [[[], /v is a dictionary/], ["x", /v is a dictionary/], [{ "": 1 }, /v has an empty key/]] },
  { what: "tuple", schema: { kind: "tuple", of: [{ kind: "guid" }, { kind: "number" }] }, good: [[G1, 1]],
    bad: [[[G1], /v is a list of 2/], [[G1, 1, 2], /list of 2/], [[1, G1], /v\[0\] 1 is not a lowercase/], [{}, /list of 2/]] },
  { what: "list（可以空）", schema: { kind: "list", of: { kind: "number" }, allowEmpty: true }, good: [[], [1, 2]],
    bad: [["x", /v is a list$/], [{}, /v is a list$/], [null, /v is a list$/], [["1"], /v\[0\] "1" is not a number/]] },
  { what: "list（不许重、可以空）", schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true, allowEmpty: true }, good: [[], ["1", 1]],
    bad: [[["a", "a"], /v names "a" twice/], [[2, 2], /v names 2 twice/]] },
  { what: "union（字符串或者数）", schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, good: ["a", 0, -2.5],
    bad: [["", /v fits none of its 2 schemas \(v "" is not a non-empty string; v "" is not a number\)/], [null, /fits none of its 2 schemas/], [true, /fits none/], [[], /fits none/]] },
  { what: "union（里面有 record）", schema: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] },
    good: ["a", { by: "guid", is: "x" }, { by: "guid", is: 3 }],
    bad: [[{ by: "guid" }, /fits none of its 2 schemas \(.*v is missing is\)/], [{ by: "guid", is: "x", z: 1 }, /v has an unknown key "z"/], [{ by: "guid", is: true }, /v\.is fits none of its 2 schemas \(v\.is true is not a non-empty string; v\.is true is not a number\)/]] },
  { what: "record", schema: { kind: "record", fields: { a: { schema: { kind: "string" } }, b: { schema: { kind: "number" }, optional: true } } }, good: [{ a: "x" }, { a: "x", b: 1 }],
    bad: [[{}, /v is missing a/], [{ b: 1 }, /v is missing a/], [{ a: "x", c: 1 }, /v has an unknown key "c"/], [{ a: "", b: 1 }, /v\.a "" is not a non-empty string/], [{ a: "x", b: "1" }, /v\.b "1" is not a number/], [[], /v is \{ a, b \}/], [null, /v is \{ a, b \}/]] },
];


describe("参数的 schema（API 的；十一种里的十种 + 整份参数）", () => {
  for (const c of CASES) it(c.what, () => {
    const { mismatch } = compileParams({ v: { schema: c.schema } }, "t");
    for (const v of c.good) eq(mismatch({ v }), null, `对的 ${J(v)}`);
    for (const [v, re] of c.bad) { const m = mismatch({ v }); assert(m !== null && re.test(m), `错的 ${J(v)}：该说 ${re}，实得 ${J(m)}`); }
  });
  it("整份参数：不是字典、多出来的键、少了必有的键；可省的没给不算错、给了照样查；样子写错 = 登记时抛", () => {
    const { mismatch } = compileParams({ v: { schema: { kind: "string" } }, o: { schema: { kind: "number" }, optional: true } }, "t");
    eq(mismatch([]), "args is a dictionary"); eq(mismatch("v"), "args is a dictionary"); eq(mismatch(undefined), "args is a dictionary");
    eq(mismatch({ v: "a", w: 1 }), 'unknown arg "w"'); eq(mismatch({}), "missing arg v"); eq(mismatch({ v: "a" }), null);
    assert(/o "1" is not a number/.test(String(mismatch({ v: "a", o: "1" }))), "可省的给了也照样查");
    throwsRe(() => compileParams({ v: { schema: { kind: "nope" } } }, "t"), /unknown schema kind/, "不认识的 schema");
    throwsRe(() => compileParams({ v: { schema: { kind: "list" } } }, "t"), /a schema is/, "list 没写 of");
  });
});

// ---- 一个测试的系统层模块 ----
// 给 API 加类型的工单第 5 刀（2026-12-12，Claude Fable 5.2）：test.* 不进 ApiCommandMap（进了，总接线「登记的命令 = 表」那一句断言就红）。
//   这个文件自己立一张表 TestCommandMap = 产品的表 + test.*，登记处和命令的上下文各照这张表看一眼（TestRegistry、testContext）：
//   整个文件里只有 fresh() 和 testContext() 两处把登记处、上下文换成照这张表的样子；叫命令的名字和参数不强转。
const LAYER = (g: string) => ({ asset: g, type: "layers", properties: { name: { value: "x" } } });
const GUIDP = { schema: { kind: "guid" } } as const;
const P_A = { a: GUIDP } as const, P_AB = { a: GUIDP, b: GUIDP } as const, P_NONE = {} as const;
/** test.* 的命令名 → 参数类型（先写类型、声明照它用同一份参数表：声明里的 run 要叫 test.*，表从声明推会绕回自己）。 */
type TestCommandMap = ApiCommandMap & { "test.add_two": InferArgs<typeof P_AB>; "test.add_then_throw": InferArgs<typeof P_A>; "test.add_then_refused": InferArgs<typeof P_A>; "test.add_then_cancel": InferArgs<typeof P_A>; "test.nest": InferArgs<typeof P_AB>; "test.nothing": InferArgs<typeof P_NONE>; "test.results": InferArgs<typeof P_AB> };
const TEST_COMMANDS = [
  defineCommand({ name: "test.add_two", doc: "Adds two layers.", params: P_AB, run(ctx, x) { ctx.call("document.asset.add", LAYER(x.a)); ctx.call("document.asset.add", LAYER(x.b)); return 2; } }),
  defineCommand({ name: "test.add_then_throw", doc: "Adds a layer, then throws.", params: P_A, run(ctx, x) { ctx.call("document.asset.add", LAYER(x.a)); throw new Error("test.addThenThrow: not now"); } }),
  defineCommand({ name: "test.add_then_refused", doc: "Adds a layer, then adds it again (the document refuses).", params: P_A, run(ctx, x) { ctx.call("document.asset.add", LAYER(x.a)); ctx.call("document.asset.add", LAYER(x.a)); } }),
  defineCommand({ name: "test.add_then_cancel", doc: "Adds a layer, then says it cannot go on.", params: P_A, run(ctx, x, comment) { comment({ code: "early" }); ctx.call("document.asset.add", LAYER(x.a)); throw new CommandCanceled({ code: "cannotGoOn", guid: x.a }); } }),
  defineCommand({ name: "test.nest", doc: "Calls test.addTwo, a command with bad args, and says a word itself.", params: P_AB, run(ctx, x, comment) {
    testContext(ctx).call("test.add_two", { a: x.a, b: x.b });
    // @ts-expect-error 故意给 schema 不对的参数：编译器拦，运行时说 badArgs
    ctx.call("document.asset.add", { asset: 3 });
    comment({ code: "nested", count: 2 }); return ctx.reader.has(x.a);
  } }),
  defineCommand({ name: "test.nothing", doc: "Does nothing.", params: P_NONE, run() { /* 什么都不做 */ } }),
  // call 交回做没做成（2026-12-05）：加一样 → 删一个不在的主人的部件（元婴说做不了）→ 样子不对的参数 → 叫一条自己说做不了的系统层的命令；把四次交回的原样交出去
  defineCommand({ name: "test.results", doc: "Gives back what four calls gave back.", params: P_AB, run(ctx, x) {
    return [
      ctx.call("document.asset.add", LAYER(x.a)),
      ctx.call("document.part.delete", { owner: x.b, parts: ["p"] }),
      // @ts-expect-error 故意给 schema 不对的参数
      ctx.call("document.asset.add", { asset: 3 }),
      testContext(ctx).call("test.add_then_cancel", { a: x.b }),
    ];
  } }),
] as const;
const TEST: ApiModule = { prefix: "test", version: version(1, 0, 0), layer: "system", commands: TEST_COMMANDS };
type TestCall = { [N in keyof TestCommandMap]: { readonly name: N; readonly args?: TestCommandMap[N] } }[keyof TestCommandMap];
/** 装着 test.* 的登记处：叫命令的四个入口照 TestCommandMap 收，别的口原样。 */
interface TestRegistry extends Omit<APIRegistry, "runGesture" | "adjustLastGesture"> {
  runGesture(commands: readonly TestCall[]): unknown[];
  adjustLastGesture(step: number, commands: readonly TestCall[]): number | null;
}
/** 拿着票的手（step-hand.ts），叫命令照 TestCommandMap 收。 */
interface TestHand extends Omit<ApiHand, "appendCommand"> { appendCommand<N extends keyof TestCommandMap>(name: N, args: TestCommandMap[N]): unknown }
function testContext(ctx: CommandContext): { call<N extends keyof TestCommandMap>(name: N, args: TestCommandMap[N]): CallResult } { return ctx as unknown as ReturnType<typeof testContext>; }
const A = gid(0xa1), B = gid(0xa2), C = gid(0xa3), D = gid(0xa4);
function fresh(): { doc: ReturnType<typeof productDocument>; api: TestRegistry; raw: APIRegistry; hand: TestHand } { const doc = productDocument(), raw = new APIRegistry(doc, [...PRODUCT_API_MODULES, TEST]); return { doc, raw, api: raw as unknown as TestRegistry, hand: apiHandOf(raw) as unknown as TestHand }; }
const there = (doc: { reader: { has(g: string): boolean } }, ...gs: string[]) => gs.map((g) => (doc.reader.has(g) ? "1" : "0")).join("");

describe("APIRegistry：登记", () => {
  it("产品的登记装得起来：每条叫得到的命令都有说明和参数的 schema；模块从 1.0.0 起（part、mesh、selection 各加过命令或者可以省的参数）", () => {
    const { api } = fresh(), list = api.commands();
    assert(list.length >= 75, `命令 ${list.length} 条`);
    for (const c of list) { assert(c.doc.trim().length > 0, `${c.name} 有说明`); eq(c.name.slice(0, c.name.lastIndexOf(".")), c.module, `${c.name} 在它的模块里`); }
    eq(J(api.modules().map((m) => [m.prefix, m.layer, J(m.version)])), J([["document.asset", "document-model", J(version(2, 4, 0))], ["document.part", "document-model", J(version(2, 0, 0))], ["history", "document-model", J(version(1, 0, 0))], ["mesh", "system", J(version(2, 1, 4))], ["modifier", "system", J(version(2, 3, 0))], ["paint", "system", J(version(3, 15, 0))], ["part", "system", J(version(2, 3, 0))], ["selection", "system", J(version(2, 5, 0))], ["test", "system", J(version(1, 0, 0))], ["uv", "system", J(version(2, 3, 0))]].concat([["auto_uv", "system", J(version(1, 6, 0))], ["asset", "system", J(version(1, 0, 0))]]).sort((a, b) => (a[0] < b[0] ? -1 : 1))));   // auto_uv 1.0.0 = 绘制第 26 刀（uv 照旧 2.0.0）、1.1.0 = 第 29 刀加 auto_uv.receive；paint 2.3.0 = 第 29 刀加 paint.repack（2026-12-13）   // part：部件引擎（工单第 3 刀）搬来 makeUnique、加三条 = 1.1.0；paint：绘制第 16 刀加三条 = 2.1.0；selection 2.2.0 = selection.transform 加 correct_face_attributes（绘制第 25 刀）   // document.asset 2.1.0 = 绘制第 28 刀：edit_blob 多可以省的 read（2026-12-13）   // modifier 2.3.0 = 平滑工单第 2 刀：多一种修改器 smooth_by_angle（2026-12-15）
    eq(J(api.version), J(version(2, 3, 0)), "API 总的号（多了 asset 这个模块 = 2.3.0；开一步交回票 = 2.2.0，绘制返工工单第 6 刀；多了 auto_uv 这个模块 = 2.1.0，绘制工单第 26 刀；多了 paint 这个模块 = 1.5.0，绘制工单第 11 刀；多了 selection 这个模块 = 1.1.0，工单第 5 刀；多了 modifier 这个模块 = 1.2.0，修改器工单第 2 刀；多了在文档外面的那一类和 doc 模块 = 1.3.0，上岸表第 168 件；多了 uv 这个模块 = 1.4.0，绘制工单第 5 刀）");
    eq(list.filter((c) => c.module === "mesh").every((c) => c.layer === "system"), true, "mesh 是系统层的命令（元婴返工工单第 6 刀起；之前是 adapter）");
  });
  it("拒：文档里有的命令没人登记；登记了文档里没有的；系统层的和文档的重名；不在自己的模块里；前缀重了；系统层的没有 run", () => {
    const doc = productDocument();
    throwsRe(() => new APIRegistry(doc, PRODUCT_API_MODULES.filter((m) => m.prefix !== "document.part")), /commands no module registers: document\.part\./, "少一个模块");
    const one = (m: Partial<ApiModule>): ApiModule => ({ prefix: "t", version: version(1, 0, 0), layer: "system", commands: [], ...m });
    const cmd = (name: string, run = true) => ({ name, doc: "d.", params: {}, ...(run ? { run() { /* */ } } : {}) });
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES, one({ layer: "document-model", commands: [cmd("t.x", false)] })]), /t\.x is not a command of the document/, "文档里没有");
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES, one({ prefix: "u", commands: [cmd("t.x")] })]), /t\.x is not in its module u/, "不在自己的模块里");
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES, one({ prefix: "mesh" })]), /two modules with the prefix mesh/, "前缀重了");
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES, one({ commands: [cmd("t.x", false)] })]), /a system-layer command has a run/, "没有 run");
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES, one({ commands: [cmd("x")] })]), /is not "<module>\.<action>"/, "名字不合规矩");
    throwsRe(() => new APIRegistry(doc, [...PRODUCT_API_MODULES.map((m) => (m.prefix === "document.part" ? { ...m, layer: "system" as const, commands: m.commands.map((c) => ({ ...c, run() { /* */ } })) } : m))]), /document\.part\.add is already a command of the document/, "和文档的重名");
  });
});

describe("APIRegistry：查参数的 schema，交给该跑的那一家", () => {
  it("每条命令：参数多一个不认识的键 = 说一句 badArgs、什么都没写、不抛", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    const before = [...doc.reader.guids()].length;
    for (const c of api.commands()) {
      // @ts-expect-error 名字是变量、参数故意多一个不认识的键：每条命令都要在运行时说 badArgs
      eq(hand.appendCommand(c.name, { zzzNotAParam: 1 }), undefined, `${c.name} 交回 undefined`);
      const said = api.lastComments();
      assert(said.length === 1 && said[0].code === "badArgs" && String(said[0].why).startsWith(`${c.name}: `), `${c.name} 说一句 badArgs，实得 ${J(said)}`);
    }
    eq([...doc.reader.guids()].length, before, "什么都没写");
    eq(hand.commitGesture(), "nothing", "落定 = 什么都没变");
  });
  it("没登记的名字 = 抛，什么都没变；元婴拒了（同一个 GUID 加两次）= 抛，这一条之前的还在", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    hand.appendCommand("document.asset.add", LAYER(A));
    // @ts-expect-error 故意叫没登记的名字：编译器拦，运行时抛
    throwsRe(() => hand.appendCommand("nope.nope", {}), /no command named nope\.nope/, "没登记的名字");
    throwsRe(() => hand.appendCommand("document.asset.add", LAYER(A)), /./, "元婴拒了");
    eq(J(api.lastComments()), "[]", "抛了 = 没说话");
    eq(there(doc, A), "1"); eq(hand.insertMark(), 1, "人叫成了 1 条");
    hand.commitGesture();
  });
});

describe("APIRegistry：系统层的命令", () => {
  it("一条系统层的命令算一条：记号数的是人叫的那一条；退回、撤销整条走", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    eq(hand.appendCommand("test.add_two", { a: A, b: B }), 2, "交回程序交回的");
    eq(hand.insertMark(), 1, "叫了 1 条（元婴里是 2 条）");
    hand.appendCommand("document.asset.add", LAYER(C));
    eq(hand.insertMark(), 2); eq(there(doc, A, B, C), "111");
    hand.rollbackToMark(1); eq(there(doc, A, B, C), "110", "退回到第 2 条之前");
    hand.appendCommand("document.asset.add", LAYER(D));
    hand.rollbackToMark(0); eq(there(doc, A, B, C, D), "0000", "退回到开头");
    throwsRe(() => hand.rollbackToMark(1), /there is no mark 1/, "没有这个记号");
    eq(hand.commitGesture(), "nothing");
    eq(J(api.runGesture([{ name: "test.add_two", args: { a: A, b: B } }])), "[2]");
    eq(there(doc, A, B), "11"); api.undo(); eq(there(doc, A, B), "00", "撤销一次整条走"); api.redo(); eq(there(doc, A, B), "11");
  });
  it("程序抛了、它叫的命令被元婴拒了 = 文档回到这一条之前，原样往外抛，这一步照旧开着", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    hand.appendCommand("document.asset.add", LAYER(C));
    throwsRe(() => hand.appendCommand("test.add_then_throw", { a: A }), /^test\.addThenThrow: not now$/, "程序抛了");
    eq(there(doc, A, C), "01"); eq(api.gestureOpen, true); eq(hand.insertMark(), 1);
    throwsRe(() => hand.appendCommand("test.add_then_refused", { a: B }), /./, "元婴拒了里面那一条");
    eq(there(doc, B, C), "01"); eq(api.gestureOpen, true); eq(hand.insertMark(), 1);
    eq(hand.commitGesture(), "committed");
  });
  it("call 交回做没做成：做成了 = { done: true, out }；那一条没做（元婴说做不了、参数的 schema不对、系统层的命令自己说做不了）= { done: false, said }，文档和叫之前一样", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    const r = hand.appendCommand("test.results", { a: A, b: B }) as { done: boolean; out?: unknown; said?: { code: string; outcome?: string } }[];
    eq(J(r.map((x) => x.done)), "[true,false,false,false]");
    eq(J(r.map((x) => x.said?.code ?? null)), J([null, "assetNotFound", "badArgs", "cannotGoOn"]), "各自说的那一句");
    eq(r.slice(1).every((x) => x.said?.outcome === "canceled"), true, "没做的那一句都带着记号");
    eq(there(doc, A, B), "10", "做成的那一条留着；没做的三条什么都没留下");
    eq(api.lastComments().filter((c) => c.outcome === "canceled").length, 3, "说的话都算进外面那一条");
    hand.cancelGesture();
  });
  it("自己说做不了（CommandCanceled）= 这一条退掉、说那一句、交回 undefined、不抛（试行）", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    eq(hand.appendCommand("test.add_then_cancel", { a: A }), undefined);
    eq(J(api.lastComments()), J([{ code: "cannotGoOn", guid: A, outcome: "canceled" }]), "只说它带的那一句（退掉的那一段里说的不算），带着「没做」的记号");
    eq(there(doc, A), "0"); eq(api.gestureOpen, true);
    eq(hand.commitGesture(), "nothing");
  });
  it("被叫的命令说的话算进外面那一条说的话里（试行）；系统层的命令可以叫系统层的命令、可以读", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    eq(hand.appendCommand("test.nest", { a: A, b: B }), true, "读得到自己刚写的");
    const said = api.lastComments();
    eq(J(said.map((c) => c.code)), J(["badArgs", "nested"]), "里面那条的 badArgs + 它自己的");
    eq(there(doc, A, B), "11"); eq(hand.insertMark(), 1);
    hand.commitGesture();
  });
  it("马后炮（adjustLastGesture）：同样的一串 = 照做一遍、新的号、样子一样（元婴不留命令，没有东西可比）；换一串 = 顶替、历史不多一步；跑出来没变 = null、原来那一步留着；中间抛了 = 原样回来", () => {
    const { doc, api } = fresh();
    api.runGesture([{ name: "test.add_two", args: { a: A, b: B } }]);
    const s0 = api.topHistoryStep()!;
    const s = api.adjustLastGesture(s0, [{ name: "test.add_two", args: { a: A, b: B } }])!;
    assert(s !== null && s !== s0, "同样的一串 = 新的号");
    eq(there(doc, A, B), "11"); eq(api.topHistoryStep(), s);
    const s2 = api.adjustLastGesture(s, [{ name: "test.add_two", args: { a: C, b: D } }]);
    assert(s2 !== null && s2 !== s, "换了一串 = 新的号"); eq(there(doc, A, B, C, D), "0011"); eq(api.topHistoryStep(), s2);
    eq(api.adjustLastGesture(s2!, [{ name: "test.nothing" }]), null, "跑出来什么都没变");
    eq(there(doc, C, D), "11", "原来那一步留着"); eq(api.topHistoryStep(), s2);
    throwsRe(() => api.adjustLastGesture(s2!, [{ name: "test.add_then_throw", args: { a: A } }]), /not now/, "中间抛了");
    eq(there(doc, A, C, D), "011"); eq(api.topHistoryStep(), s2); eq(api.gestureOpen, false);
    throwsRe(() => api.adjustLastGesture(s0, [{ name: "test.nothing" }]), /is not the top of the history/, "不是最上面那一步");
    api.undo(); eq(there(doc, A, B, C, D), "0000", "历史里只有一步"); eq(api.canUndo(), false);
  });
});

describe("叫命令经 APIRegistry 的包装（commandsThroughApi）", () => {
  it("手势和历史的口走 APIRegistry；APIRegistry 上没有的叫命令的口碰了就抛；读照旧是文档的", () => {
    const { doc, raw } = fresh(), d = commandsThroughApi(doc, raw);
    // 系统层的命令用产品里的一条（part.add_child）：包装照 ApiCommandMap 收，test.* 不在那张表里
    d.runGesture([{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { geometry_type: { value: "empty" } } } }, { name: "part.add_child", args: { owner: A, geometry_type: "empty", new_asset: B, new_part: C } }]);
    eq(there(d, A, B), "11", "系统层的命令叫得到（直接对着文档叫不到）");
    throwsRe(() => doc.runGesture([{ name: "part.add_child", args: { owner: A, geometry_type: "empty", new_asset: D, new_part: C } }]), /./, "对照：文档不认识系统层的命令");
    for (const k of ["commandNames"] as const) throwsRe(() => (d as unknown as Record<string, unknown>)[k], /commands go through the APIRegistry/, k);
    eq(d.canUndo(), true); eq(typeof d.checkRules, "function");
  });
});

describe("API 的号：升 app 的版本号时拿两页命令清单比（scripts/api-out-the-door.mts）", () => {
  const page = commandsPage();
  const TICK = String.fromCharCode(96);
  /** 把一个模块在页首那一行的号换掉。 */
  const bumped = (p: string, prefix: string, to: string) => { const head = "- " + TICK + prefix + TICK + " ", at = p.indexOf(head), end = p.indexOf("（", at); assert(at >= 0 && end > at, "对照：模块那一行在"); return p.slice(0, at) + head + to + p.slice(end); };
  const without = (p: string, name: string) => { const a = p.indexOf(`\n### ${name}\n`), b = p.indexOf("\n### ", a + 5); return p.slice(0, a) + p.slice(b); };
  it("读得出对外的样子：总的号、每个模块的号、每条命令和它的参数", () => {
    const s = surfaceOf(page);
    eq(J(s.api), J(version(2, 3, 0))); eq(s.modules.size, 12); eq(s.commands.size, 171, "2026-12-28 多了 paint.faces_changed、paint.delete_uv_map、auto_uv.delete_policy；2026-12-17 绘制第 72、94 刀多了 paint.flood_fill、paint.set_reference_layer；2026-12-17 多了 asset.delete_orphans；2026-12-17 层次控件第 5 刀多了 paint.add_group、paint.ungroup、paint.merge_group、paint.move_into_group、paint.move_out_of_group；2026-12-17 顶替父物体第 1 刀多了 part.replace_parent、selection.replace_parent；2026-12-17 绘制第 66 刀多了 paint.set_texel_density_scale、auto_uv.set_texel_density_scale、auto_uv.faces_arrived；2026-12-17 绘制第 89 刀多了 uv.scale、paint.resample、paint.scale_atlas；2026-12-17 绘制第 88 刀多了 paint.duplicate_layer、paint.clear_layer、paint.merge_layer_down、paint.merge_all_to_new_layer；2026-12-16 绘制返工第 10 刀多了 uv.delete_uvs、auto_uv.delete_uvs；2026-12-15 绘制第 76 刀多了 paint.curves、paint.gradient_map；2026-12-15 绘制第 64 刀多了 paint.split_layer_by_color；2026-12-15 绘制第 61 刀多了 paint.set_background；2026-12-15 绘制第 63 刀多了 paint.hue_saturation、paint.color_balance；2026-12-15 绘制第 65 刀多了 paint.fill；2026-12-14 绘制第 32 刀多了 paint.add_layer、paint.remove_layer、paint.set_layer、paint.move_layer；2026-12-13 绘制第 30 刀多了 paint.faces_arrived、modifier.faces_arrived；2026-12-13 绘制第 29 刀多了 auto_uv.receive、paint.repack；2026-12-13 绘制第 26 刀多了 auto_uv.unwrap_pack、auto_uv.pack；126 条命令 + 在文档外面的 14 条（doc.*）；历史的两个动作不算（2026-12-11 多了 modifier.copy_all、part.align_axes；2026-12-12 uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack；2026-12-12 绘制第 16 刀多了 paint.remap、paint.pack_remap、paint.unwrap_pack_remap）");
    eq(J([...s.commands.get("document.asset.add")!.params].map(([k, v]) => [k, v.optional])), J([["asset", false], ["type", false], ["properties", true]]));
    assert(s.commands.get("document.asset.add_attribute")!.params.get("spec")!.sig.includes("`inheritance`"), "record 的键算进参数的 schema");
  });
  it("一样的两页 = 没问题；上一页还没有号 = 起点，什么都不比", () => {
    eq(J(apiProblems(page, page)), "[]");
    eq(J(apiProblems("# 命令清单\n\n### a.b\n", without(page, "mesh.flip_faces"))), "[]");
  });
  it("删了一条命令 = 这个模块要升 major，而且表里要有去向；加了一条 = 升 minor；升够了就过", () => {
    const less = without(page, "mesh.flip_faces");
    assert(/module mesh needs a major bump \(mesh\.flip_faces is gone\)/.test(apiProblems(page, less).join("\n")), J(apiProblems(page, less)));
    assert(/mesh\.flip_faces need a row in API_NAME_CHANGES/.test(apiProblems(page, bumped(less, "mesh", "3.0.0")).join("\n")), "升了 major 还要表里有去向");
    assert(/module mesh needs a minor bump \(mesh\.flip_faces is new\)/.test(apiProblems(less, page).join("\n")), "加了一条");
    eq(J(apiProblems(less, bumped(page, "mesh", "2.2.0"))), "[]", "升了 minor 就过");
    eq(J(apiProblems(less, bumped(page, "mesh", "2.1.4"))).includes("needs a minor bump"), true, "只升 patch 不够");
  });
  it("参数：必有的没了 / 样子变了 = major；多一个可省的 = minor；多一个必有的 = major；说明变了不算", () => {
    const line = "  - `type`（必有）：string — The asset type (one of the registered types).";
    assert(page.includes(line), "对照：那一行在");
    assert(/param type is gone/.test(apiProblems(page, page.replace(line + "\n", "")).join()), "没了");
    assert(/param type changed/.test(apiProblems(page, page.replace(line, line.replace("：string", "：number"))).join()), "样子变了");
    eq(J(apiProblems(page, page.replace(line, line.replace("The asset type", "Its type")))), "[]", "说明变了不算");
    assert(/needs a minor bump \(document\.asset\.add: new optional param zz\)/.test(apiProblems(page, page.replace(line, line + "\n  - `zz`（可省）：string")).join()), "多一个可省的");
    assert(/needs a major bump \(document\.asset\.add: new required param zz\)/.test(apiProblems(page, page.replace(line, line + "\n  - `zz`（必有）：string")).join()), "多一个必有的");
    // 参数是 record：只多了可以省的键 = minor（user 2026-12-09）；多了必有的键、少了一个键 = major
    const key = "      - `differ`（必有）：string — When the merged values differ: say or quiet.", summary = "record { merge, grown, differ, interpolation? }";
    assert(page.includes(key) && page.includes(summary), "对照：record 的那一行在");
    const plus = (mark: string, q: string) => page.replace(key, key + "\n      - `zz`（" + mark + "）：string").replace(summary, summary.replace(" }", ", zz" + q + " }"));
    assert(/needs a minor bump \(document\.asset\.add_attribute: param spec has new optional fields\)/.test(apiProblems(page, plus("可省", "?")).join()), "record 里多一个可省的键");
    assert(/needs a major bump \(document\.asset\.add_attribute: param spec changed\)/.test(apiProblems(page, plus("必有", "")).join()), "record 里多一个必有的键");
    assert(/needs a major bump \(document\.asset\.add_attribute: param spec changed\)/.test(apiProblems(plus("可省", "?"), page).join()), "record 里少了一个键");
  });
  it("少了一个模块 = API 总的号升 major；多了一个 = 升 minor", () => {
    const noMesh = page.replace("- `mesh` 2.1.4（系统层）\n", "");
    assert(noMesh !== page, "对照：模块那一行在");
    assert(/module mesh is gone: the API version must go up a major/.test(apiProblems(page, noMesh).join()), J(apiProblems(page, noMesh)));
    assert(/module mesh is new: the API version must go up a minor/.test(apiProblems(noMesh, page).join()), "多了一个");
    assert(page.includes("API 总的号：2.3.0"), "对照：总的号那一行在（号升了这里跟着改）");
    eq(J(apiProblems(noMesh, page.replace("API 总的号：2.3.0", "API 总的号：2.4.0")).filter((l) => /API version/.test(l))), "[]", "总的号升了就过");
  });
});

// ---- 守卫 ----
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

describe("守卫：lib、src 里只有 src/document-model/command-registry 叫底下那张表的 define（带对照；大刀第十八刀测试第 6 条）", () => {
  it("扫 lib、src 里不是 .test.ts 的文件（上一代三个库、src/vendor 除外）", () => {
    const files = [...walk("lib"), ...walk("src")];
    assert(files.includes("src/document-model/command-registry/index.ts") && files.includes("src/document-model/expansion/part-commands.ts") && files.includes("src/document-model/dependency/commands.ts"), "扫到了");
    for (const d of EXEMPT) assert(files.some((f) => f.startsWith(d)), `例外名单里的 ${d} 还在（不在了就从名单上删掉）`);
    const bad = files.filter((f) => !EXEMPT.some((d) => f.startsWith(d)) && !f.startsWith("src/document-model/command-registry/")).flatMap((f) => tableDefines(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "各家只经登记册");
    eq(tableDefines("src/document-model/command-registry/index.ts", fs.readFileSync("src/document-model/command-registry/index.ts", "utf8")).length, 1, "登记册自己那一处点得出来");
    eq(tableDefines("x.ts", 'table.define("document.part.add", { run() {} });\nreg.table.define(name, def);\nt.define(N, d);').length, 3, "对照：三种写法都点得出来");
    eq(tableDefines("x.ts", 'reg.define({ name: "document.part.add", run() {} });\ncustomElements.define("x-y", C);\nObject.defineProperty(o, "k", {});').length, 0, "对照：登记册的 define、customElements、defineProperty 不算");
  });
});

/** 元婴的写入口只在元婴里（部件引擎工单第 2 刀立的 adapter 的圈；元婴返工工单第 6 刀清空，2026-12-18）：元婴外面 import 元婴的写入口（AssetWriter）、元婴的命令登记（CommandRegistry）的一个都没有。
 *  写的通行证（WritePass）不在这条里：自己实现一种字节内容（WorkpieceBlob）的人也要它（src/paint-blob/painting.ts），光有通行证、没有写入口写不了工件。
 *  系统层要写表 = ctx.openCommand 拿把手；例外名单是空的，往里加 = 先报 user。 */
const ADAPTER = new Set<string>([]);
/** 老程序（不进编译）和别人的代码不看。 */
const NOT_LOOKED = ["src/vendor/", "src/editor/", "src/kernel/", "src/mesh/", "src/scene/", "src/format/", "src/paint/", "src/player/", "src/document-model/"];
function writerImports(f: string, src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\bimport\b[^;]*?\bfrom\s*"([^"]*)"/g)) if (/document-model\//.test(m[1]) && /\b(AssetWriter|CommandRegistry)\b/.test(m[0])) out.push(f);
  return out;
}
describe("守卫：元婴外面没有人拿元婴的写入口（adapter 的圈清空了；带对照）", () => {
  it("扫 lib、src 里不是 .test.ts 的文件", () => {
    const files = [...walk("lib"), ...walk("src")].filter((f) => !NOT_LOOKED.some((d) => f.startsWith(d)));
    const hit = new Set(files.flatMap((f) => writerImports(f, fs.readFileSync(f, "utf8"))));
    eq(J([...hit].filter((f) => !ADAPTER.has(f)).sort()), "[]", "圈外面没有人拿写入口");
    eq(J([...hit].sort()), J([...ADAPTER].sort()), "例外名单和真拿着的一样（是空的）");
    eq(writerImports("x.ts", 'import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";').length, 1, "对照：点得出来");
    eq(writerImports("x.ts", 'import type { AssetReader } from "../document-model/asset-workpiece/index.ts";\nimport { CommandRegistry } from "./mine.ts";').length, 0, "对照：读的面、别处的同名不算");
    eq(files.filter((f) => f.startsWith("src/systems/")).some((f) => hit.has(f)), false, "src/systems/ 里一个都没有");
  });
});

/** 部件引擎（工单第 3 刀）：系统层，无头骑士——不碰浏览器的全局、不 import 用户态和 app 壳；写只经 APIRegistry 的 call（拿写入口的守卫在上面那一组）。 */
const HEADLESS_NOT = ["src/user-space/", "src/app/", "src/controller/", "src/view/", "src/look/", "src/workpiece-view/"];
function partEngineBad(f: string, src: string): string[] {
  const code = src.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const out: string[] = [];
  for (const m of code.matchAll(/\bfrom\s*"([^"]*)"/g)) { const to = m[1].replace(/^(\.\.\/)+/, "src/"); if (HEADLESS_NOT.some((d) => to.startsWith(d))) out.push(`${f} → ${m[1]}`); }
  for (const m of code.matchAll(/\b(window|document\.(?:body|createElement|querySelector)|navigator|localStorage|indexedDB|globalThis)\b/g)) out.push(`${f}: ${m[1]}`);
  return out;
}
describe("守卫：部件引擎（src/systems/parts）不碰浏览器、不 import 用户态（带对照）", () => {
  it("扫 src/systems/parts", () => {
    const files = [...walk("src/systems/parts")];
    assert(files.includes("src/systems/parts/commands.ts"), "扫到了");
    eq(files.flatMap((f) => partEngineBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "无头");
    eq(partEngineBad("src/systems/parts/x.ts", 'import { a } from "../../user-space/tools/base.ts";\nconst w = window.innerWidth;').length, 2, "对照：点得出来");
    eq(partEngineBad("src/systems/parts/x.ts", 'import { a } from "../api/registry.ts";\n// window').length, 0, "对照：别的系统、注释不算");
  });
});

/** UV 系统（绘制工单第 5 刀，2026-12-09 Claude Fable 5.2）：系统层，无头——同一条规矩；另外不 import 绘制系统（它不认识像素、图、image_mapping）。 */
describe("守卫：UV 系统（src/systems/uv）不碰浏览器、不 import 用户态、不 import 绘制系统", () => {
  it("扫 src/systems/uv", () => {
    const files = [...walk("src/systems/uv")];
    assert(files.includes("src/systems/uv/commands.ts"), "扫到了");
    eq(files.flatMap((f) => partEngineBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "无头");
    eq(files.filter((f) => /\bfrom\s*"[^"]*\/paint(-blob)?\//.test(fs.readFileSync(f, "utf8"))).join("\n"), "", "不 import 绘制系统、画的包装");
  });
});

/** 绘制这一摊（绘制返工工单第 14 刀，2026-12-16 Claude Opus 5.5；ai-docs/20261216-paint-rework-workorder.md 25.1、25.3）：
 *  ① 在显卡上算的东西住系统这一侧（显卡画面递进来），照旧无头：不碰浏览器的全局、不听事件、运行时不认 WebGL2RenderingContext 这个类（当类型用可以）。
 *  ② app 壳里不写 shader、不写怎么在显卡上算、怎么传。
 *  ③ 绘制对修改器无知：只认识 derived attributes 交的东西，不 import 修改器系统，代码里不出现哪一种修改器的名字（注释、命令给人看的说明不算）。 */
const PAINT_DIRS = ["src/systems/paint", "src/paint-blob", "src/derived-data/texel-owners", "src/derived-data/final-surface-hit", "src/user-space/tools/paint"];
const paintCode = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1").replace(/\bdoc: "(?:[^"\\]|\\.)*"/g, 'doc: ""');
function graphicsHeadlessBad(f: string, src: string): string[] {
  return [...partEngineBad(f, src), ...[...paintCode(src).matchAll(/\binstanceof\s+WebGL\w*|\btypeof\s+WebGL\w*|\baddEventListener\b|\bOffscreenCanvas\b/g)].map((m) => `${f}: ${m[0]}`)];
}
function shellGraphicsBad(f: string, src: string): string[] {
  return [...paintCode(src).matchAll(/#version\s+300|\bgl_(?:Position|FragCoord|FragColor)\b|\.(?:createProgram|createShader|shaderSource|linkProgram|drawArrays|drawElements|drawArraysInstanced|drawElementsInstanced|texImage2D|texSubImage2D|texStorage2D|readPixels)\s*\(/g)].map((m) => `${f}: ${m[0]}`);
}
function modifierNamesBad(f: string, src: string, names: readonly string[]): string[] {
  const code = paintCode(src), out = [...code.matchAll(/\bfrom\s*"([^"]*\/modifiers\/[^"]*)"/g)].map((m) => `${f} → ${m[1]}`);
  for (const n of names) if (new RegExp(`(?<![A-Za-z])${n}`, "i").test(code)) out.push(`${f}: ${n}`);
  return out;
}
describe("守卫：绘制这一摊无头；app 壳里不写在显卡上怎么算；绘制不认识哪一种修改器（带对照）", () => {
  const read = (f: string): string => fs.readFileSync(f, "utf8");
  it("绘制系统和画的底座（在显卡上算的也在里面）不碰浏览器、不 import 用户态和 app 壳", () => {
    const files = [...walk("src/systems/paint"), ...walk("src/paint-blob")];
    for (const f of ["src/systems/paint/base/stroke-coverage-graphics.ts", "src/paint-blob/painting-graphics.ts"]) assert(files.includes(f), `${f} 扫到了`);
    eq(files.flatMap((f) => graphicsHeadlessBad(f, read(f))).join("\n"), "", "显卡画面由渲染引擎交、总接线递进来");
    eq(graphicsHeadlessBad("x.ts", 'const a = gl instanceof WebGL2RenderingContext; canvas.addEventListener("webglcontextlost", f);').length, 2, "对照：点得出来");
    eq(graphicsHeadlessBad("x.ts", "let gl: WebGL2RenderingContext; // gl instanceof WebGL2RenderingContext").length, 0, "对照：当类型用、注释不算");
  });
  it("src/app 里没有 shader，不直接建程序、画、传像素", () => {
    eq([...walk("src/app")].filter((f) => f !== "src/app/main.ts" /* 老程序的总接线，不进编译 */).flatMap((f) => shellGraphicsBad(f, read(f))).join("\n"), "", "算法和知识住它那一家系统（或者系统的底座）");
    eq(shellGraphicsBad("x.ts", "const V = `#version 300 es\nvoid main() { gl_Position = p; }`; gl.drawArrays(gl.TRIANGLES, 0, 3);").length, 3, "对照：点得出来");
  });
  it("绘制这一摊不 import 修改器系统、代码里没有修改器的名字", () => {
    const names = [...walk("src/systems/modifiers")].flatMap((f) => [...read(f).matchAll(/^\s*readonly type = "(\w+)"/gm)].map((m) => m[1]));
    for (const n of ["mirror", "subdivision"]) assert(names.includes(n), `修改器的名单里有 ${n}`);
    eq(PAINT_DIRS.flatMap((d) => [...walk(d)]).flatMap((f) => modifierNamesBad(f, read(f), names)).join("\n"), "", "只认识 derived attributes 交的表和来历");
    eq(modifierNamesBad("x.ts", 'import { mirror } from "../modifiers/mirror.ts";\nif (type === "mirror") {}', ["mirror"]).length, 2, "对照：点得出来");
    eq(modifierNamesBad("x.ts", '// mirror 的两半\nconst c = { doc: "mirrored faces included" };', ["mirror"]).length, 0, "对照：注释、命令的说明不算");
  });
});

/** auto uv（绘制工单第 26 刀，2026-12-13 Claude Fable 5.2）：系统层，无头——同一条规矩；不 import 绘制系统、画的包装（它不认识像素、图），也不 import UV 系统（照名字叫）。
 *  UV 系统不 import auto uv、源码里不出现 uv_policy 这个名字的读写（参数都是叫的人明写的）。 */
describe("守卫：auto uv（src/systems/auto-uv）不碰浏览器、不 import 用户态、绘制系统、UV 系统；UV 系统不读 uv_policy", () => {
  it("扫 src/systems/auto-uv、src/systems/uv", () => {
    const files = [...walk("src/systems/auto-uv")];
    assert(files.includes("src/systems/auto-uv/commands.ts"), "扫到了");
    eq(files.flatMap((f) => partEngineBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "无头");
    eq(files.filter((f) => /\bfrom\s*"[^"]*\/(paint(-blob)?|uv)\//.test(fs.readFileSync(f, "utf8"))).join("\n"), "", "不 import 绘制系统、画的包装、UV 系统");
    const uv = [...walk("src/systems/uv")];
    eq(uv.filter((f) => /\bfrom\s*"[^"]*\/auto-uv\//.test(fs.readFileSync(f, "utf8")) || /^(?!\s*(\/\/|\*|\/\*)).*uv_policy/m.test(fs.readFileSync(f, "utf8").replace(/doc: "[^"]*"/g, ""))).join("\n"), "", "UV 系统不 import auto uv、代码里不碰 uv_policy");
  });
});

/** asset 系统（2026-12-17 Claude Opus 5.5）：系统层，无头——同一条规矩；只认识元婴和 API 的登记，别的系统一家都不 import。 */
describe("守卫：asset 系统（src/systems/assets）不碰浏览器、不 import 用户态和别的系统", () => {
  it("扫 src/systems/assets", () => {
    const files = [...walk("src/systems/assets")];
    assert(files.includes("src/systems/assets/orphans.ts"), "扫到了");
    eq(files.flatMap((f) => partEngineBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "无头");
    eq(files.filter((f) => /\bfrom\s*"\.\.\/(?!api\/|\.\.\/)/.test(fs.readFileSync(f, "utf8"))).join("\n"), "", "不 import 别的系统");
  });
});

/** 修改器系统（修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）：系统层，无头——同一条规矩；一个修改器的文件（mirror.ts 这一类）另外不 import 元婴的命令登记、撤销之外的元婴、文件库、别的修改器。 */
describe("守卫：修改器系统（src/systems/modifiers）不碰浏览器、不 import 用户态；一个修改器只认识基类和小库", () => {
  it("扫 src/systems/modifiers", () => {
    const files = [...walk("src/systems/modifiers")];
    assert(files.includes("src/systems/modifiers/mirror.ts"), "扫到了");
    eq(files.flatMap((f) => partEngineBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "无头");
    const OK = ["./modifier.ts", "../../backward-compatibility/index.ts", "../../utilities/"];
    for (const one of ["mirror.ts", "subdivision.ts"]) {   // subdivision = 工单第 6 刀（2026-12-08）
      const bad = [...fs.readFileSync(`src/systems/modifiers/${one}`, "utf8").matchAll(/\bfrom\s*"([^"]*)"/g)].map((m) => m[1]).filter((to) => !OK.some((ok) => to.startsWith(ok)));
      eq(bad.join("\n"), "", `${one} 只 import 基类、号、小库`);
    }
  });
});

/** 修改器工单第 4 刀（2026-12-07，Claude Fable 5.2）：「在修改器算出来的那一行上起手」怎么换回存着的，只在 src/systems/to-stored；
 *  用户态里叫它的只有工具的底座。各把工具里不出现位移换算（PickHit.motion、吸附对象的 motion）、不 import 那个模块：工具只经 ctx.activeMatrix() 换坐标。 */
describe("守卫：位移换算只经「回到存着的」（src/systems/to-stored）；各把工具里不读它", () => {
  it("to-stored 什么都不 import；用户态里只有工具的底座 import 它；工具的文件里没有 .motion", () => {
    const strip = (src: string): string => src.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const own = [...walk("src/systems/to-stored")];
    assert(own.includes("src/systems/to-stored/index.ts"), "扫到了");
    eq(own.flatMap((f) => [...strip(fs.readFileSync(f, "utf8")).matchAll(/\bfrom\s*"([^"]*)"/g)].map((m) => `${f} → ${m[1]}`)).join("\n"), "", "to-stored 不 import 任何东西");
    const tools = [...walk("src/user-space"), ...walk("src/freeform/tools")].filter((f) => f.endsWith(".ts"));
    const importers = tools.filter((f) => /systems\/to-stored/.test(strip(fs.readFileSync(f, "utf8"))));
    eq(importers.join("\n"), "src/user-space/tools/base.ts", "只有工具的底座 import 它");
    const readers = tools.filter((f) => f !== "src/user-space/tools/base.ts" && /\.motion\b(?!\s*===\s*"(tap|drag)")/.test(strip(fs.readFileSync(f, "utf8")).replace(/\b(at|s|e|a|at0|sample|raw|press|down|up|ev|last|p)\.motion\b/g, "")));
    eq(readers.join("\n"), "", "工具里不读位移换算（指针样本的 motion = 点还是拖，不算）");
  });
});

/** selection-broadcasting（工单第 5 刀）：系统层，无头；对别家只照名字叫命令——它 import 的系统只有 API 的登记和「选」（提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。 */
function selectionBroadcastingBad(f: string, src: string): string[] {
  const code = src.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const out = partEngineBad(f, src);
  for (const m of code.matchAll(/\bfrom\s*"([^"]*)"/g)) {
    const to = m[1].startsWith("./") ? "src/systems/selection-broadcasting/" : m[1].replace(/^\.\.\/\.\.\//, "src/").replace(/^\.\.\//, "src/systems/");
    const ok = ["src/systems/selection-broadcasting/", "src/systems/api/", "src/systems/select/", "src/document-model/", "src/backward-compatibility/"].some((d) => to.startsWith(d));
    if (!ok) out.push(`${f} → ${m[1]}`);
  }
  return out;
}
describe("守卫：selection-broadcasting 无头；import 的系统只有 API 的登记和「选」（带对照）", () => {
  it("扫 src/systems/selection-broadcasting", () => {
    const files = [...walk("src/systems/selection-broadcasting")];
    assert(files.includes("src/systems/selection-broadcasting/commands.ts"), "扫到了");
    eq(files.flatMap((f) => selectionBroadcastingBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "只照名字叫别家的命令");
    eq(selectionBroadcastingBad("src/systems/selection-broadcasting/x.ts", 'import { PARTS_API } from "../parts/index.ts";').length, 1, "对照：import 部件引擎点得出来");
    eq(selectionBroadcastingBad("src/systems/selection-broadcasting/x.ts", 'import { FREEFORM } from "../../freeform/index.ts";').length, 1, "对照：import 自由建模点得出来");
    eq(selectionBroadcastingBad("src/systems/selection-broadcasting/x.ts", 'import { selectionAt } from "../select/index.ts";\nimport type { ApiModule } from "../api/registry.ts";').length, 0, "对照：「选」和 API 的登记放得过");
  });
});
