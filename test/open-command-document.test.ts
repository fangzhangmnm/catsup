// test/open-command-document.test.ts —— 元婴返工工单第 3 刀：开着的命令在文档、APIRegistry 那一层（test/open-command.test.ts 是撤销库那一层）。
// created 2026-12-18 by Claude Opus 5.5。
// 经产品的文档和一个测试的系统层模块（命令的程序用 ctx.openCommand）：把手只绑着点名的东西；程序里叫命令、开第二段、读派生数据的账 = 抛；
//   跑完照常查规矩（规矩拒了 = 整段退回）；修改门在第一下写时拦；命令跑完留着的 ctx.openCommand = 抛；撤销、重做照常。
import { describe, it, eq, assert } from "./runner.mjs";
import { apiHandOf } from "./step-hand.ts";
import { gid } from "./asset-workpiece-kit.ts";
import { APIRegistry, defineCommand, type ApiCommandMap, type ApiModule, type CommandContext } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "../scripts/gen-commands.mts";
import { createDocument, type Document } from "../src/document-model/document/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import type { OpenTables } from "../src/document-model/document/index.ts";
import type { LoadedAsset } from "../src/document-model/document/index.ts";

const G = gid(0xb1), OTHER = gid(0xb2);
const W_SPEC = { name: "w", type: "generic_float", inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" } } as const;
/** 这一次测试的命令要做什么：程序放在这里递（命令的参数只走 JSON）。 */
let PROGRAM: (ctx: CommandContext) => unknown = () => null;
let KEPT: CommandContext | null = null;
const TEST: ApiModule = {
  prefix: "opentest", version: version(1, 0, 0), layer: "system",
  commands: [defineCommand({ name: "opentest.run", doc: "Test only: runs the program the test put in PROGRAM.", params: {}, run(ctx) { KEPT = ctx; return PROGRAM(ctx); } })],
};
// opentest.* 不进产品的 ApiCommandMap（照 test/api-registry.test.ts）：这个文件自己立一张表，登记处和手照这张表看一眼（只在 fresh() 里换）。
type TestCommandMap = ApiCommandMap & { "opentest.run": Record<string, never> };
type TestCall = { [N in keyof TestCommandMap]: { readonly name: N; readonly args?: TestCommandMap[N] } }[keyof TestCommandMap];
interface TestRegistry extends Omit<APIRegistry, "runGesture"> { runGesture(commands: readonly TestCall[]): unknown[] }
interface TestHand { beginGesture(label: string): void; appendCommand<N extends keyof TestCommandMap>(name: N, args: TestCommandMap[N]): unknown; insertMark(): number; cancelGesture(): void }
function fresh(contents: readonly LoadedAsset[] = []) {
  const doc = createDocument(productDocumentOptions(), contents), raw = new APIRegistry(doc, [...PRODUCT_API_MODULES, TEST]), api = raw as unknown as TestRegistry;
  api.runGesture([...emptyMeshCalls(G), ...emptyMeshCalls(OTHER)]);
  const run = (program: (ctx: CommandContext) => unknown): unknown => { PROGRAM = program; return api.runGesture([{ name: "opentest.run", args: {} }]); };
  return { doc, api, run, hand: apiHandOf(raw) as unknown as TestHand };
}
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
const points = (doc: Document, g: string) => { const t = doc.reader.table(g, "point")!; return JSON.stringify({ end: t.end, cols: t.columns().map((c) => [c.name, Array.from(t.column(c.name)).slice(0, t.end * (c.tuple_size ?? 1))]) }); };
/** 加三个点、一列 w，写 w。 */
const threePoints = (tables: OpenTables): void => {
  const t = tables.table(G, "point")!;
  t.reserve(3);
  const first = t.addRows(3, { position: [0, 0, 0, 1e6, 0, 0, 0, 1e6, 0] });
  const w = t.addColumn(W_SPEC);
  for (let k = 0; k < 1000; k++) for (let r = first; r < first + 3; r++) w.set(r, k + r);
};

describe("元婴返工工单第 3 刀：开着的命令经文档和 APIRegistry（ctx.openCommand）", () => {
  it("系统层的命令里开一段：加行、加列、逐格写；落定成一步，撤销、重做照常", () => {
    const { doc, run } = fresh();
    const empty = points(doc, G);
    run((ctx) => ctx.openCommand([G], threePoints));
    const t = doc.reader.table(G, "point")!;
    eq(t.end, 3, "三个点");
    eq(Array.from(t.column("w")).slice(0, 3).join(","), "999,1000,1001", "写了一千遍，留下最后一遍");
    const done = points(doc, G);
    assert(doc.undo(), "撤得了"); eq(points(doc, G), empty, "撤销 = 回到开头");
    assert(doc.redo(), "重做得了"); eq(points(doc, G), done, "重做 = 回来");
  });

  it("把手上的 columns() 和读的面上那张表的同一份；这一段里加的列当场就在（第 10 刀）", () => {
    const { doc, run } = fresh();
    run((ctx) => ctx.openCommand([G], (tables) => {
      const t = tables.table(G, "point")!;
      eq(JSON.stringify(t.columns()), JSON.stringify(doc.reader.table(G, "point")!.columns()), "开头一样");
      t.addColumn(W_SPEC);
      assert(t.columns().some((c) => c.name === "w"), "加的列在里面");
      eq(JSON.stringify(t.columns()), JSON.stringify(doc.reader.table(G, "point")!.columns()), "加了之后也一样");
    }));
  });

  it("把手只绑着点名的东西：拿没点名的 = 抛、整条命令不做", () => {
    const { doc, run } = fresh();
    const before = points(doc, OTHER);
    const e = threw(() => run((ctx) => ctx.openCommand([G], (tables) => tables.table(OTHER, "point"))));
    assert(/not one of the assets this open command was opened on/.test(e?.message ?? ""), `要抛：${e?.message}`);
    eq(points(doc, OTHER), before, "没动");
  });

  it("程序里叫命令、再开一段、读派生数据的账 = 抛；接住了也不影响这一段", () => {
    const { doc, run } = fresh();
    const sub = doc.subscribeChanges({ tables: true });
    run((ctx) => ctx.openCommand([G], (tables) => {
      assert(/a command is running/.test(threw(() => ctx.call("document.asset.add", { asset: gid(0xc1), type: "layers", properties: { name: { value: "x" } } }))?.message ?? ""), "叫命令");
      assert(/a command is running/.test(threw(() => ctx.openCommand([G], () => null))?.message ?? ""), "再开一段");
      assert(/derived data cannot be read inside an open command/.test(threw(() => sub.take())?.message ?? ""), "派生数据的账");
      tables.table(G, "point")!.addRows(1);
      return null;
    }));
    eq(doc.reader.table(G, "point")!.end, 1, "这一段照常做完");
    assert(!doc.reader.has(gid(0xc1)), "里面叫的命令没做");
    assert(sub.take() !== null, "关了之后账照常取");
    sub.close();
  });

  it("跑完照常查规矩：行号指着不在的行 = 规矩拒、整段退回", () => {
    const { doc, run } = fresh();
    const before = doc.reader.table(G, "corner")!.end;
    const e = threw(() => run((ctx) => ctx.openCommand([G], (tables) => {
      const c = tables.table(G, "corner")!, r = c.addRows(1);
      c.column("point").set(r, 7);   // 一个点都没有
      return null;
    })));
    assert(e?.name === "RuleRefusedError", `规矩拒：${e?.name} ${e?.message}`);
    eq(doc.reader.table(G, "corner")!.end, before, "退回");
  });

  it("修改门在第一下写时拦（门的放行清单照旧）", () => {
    const { doc, run } = fresh();
    run((ctx) => ctx.openCommand([G], (tables) => { tables.table(G, "point")!.addRows(1); return null; }));
    doc.setWriteLock(() => "locked for the test");
    const e = threw(() => run((ctx) => ctx.openCommand([G], (tables) => { tables.table(G, "point")!.column("position").setRow(0, [1, 2, 3]); return null; })));
    assert(/refused/.test(e?.message ?? ""), `门拦：${e?.message}`);
    doc.setWriteLock(null);
    eq(Array.from(doc.reader.table(G, "point")!.column("position")).slice(0, 3).join(","), "0,0,0", "没写进去");
  });

  it("命令跑完留着的 ctx.openCommand = 抛；手上的票照常往下", () => {
    const { run, hand } = fresh();
    run(() => null);
    const kept = KEPT!;
    assert(/after the command returned/.test(threw(() => kept.openCommand([G], () => null))?.message ?? ""), "留着的 ctx");
    hand.beginGesture("x");
    hand.appendCommand("opentest.run", {});
    eq(hand.insertMark(), 1, "票照常");
    hand.cancelGesture();
  });
});

// 第 11 刀（元婴返工工单第二十三节缺口 3、5），2026-12-18 Claude Opus 5.5。
const FUTURE = gid(0xb3);
const UNREAD = { guid: FUTURE, doc: { _type: "definitions", _etag: "e", _timestamp: "t", _not_read: { asset: { version: "9.0.0" } } }, domains: new Map(), blob: null, notes: null } as unknown as LoadedAsset;
const stamp = (doc: Document, g: string): string => JSON.stringify([doc.reader.find(g, ["_etag"]), doc.reader.find(g, ["_timestamp"])]);
describe("元婴返工工单第 11 刀：开着的命令经文档的几条红线", () => {
  it("经把手写之后这样东西换了戳、检查点说改过；写了又写回原值 = 不换戳、不算改过", () => {
    const { doc, run } = fresh();
    run((ctx) => ctx.openCommand([G], (tables) => { tables.table(G, "point")!.addRows(1); return null; }));
    const pin = doc.checkpoint.pin(); doc.checkpoint.confirm(pin);
    const s0 = stamp(doc, G), o0 = stamp(doc, OTHER);
    run((ctx) => ctx.openCommand([G], (tables) => { tables.table(G, "point")!.column("position").setRow(0, [1, 2, 3]); return null; }));
    assert(stamp(doc, G) !== s0, "写过的换了戳"); eq(stamp(doc, OTHER), o0, "没写的不换"); assert(doc.checkpoint.dirty, "改过");
    const s1 = stamp(doc, G); doc.checkpoint.confirm(doc.checkpoint.pin());
    for (const whole of [false, true]) {
      run((ctx) => ctx.openCommand([G], (tables) => {
        const c = tables.table(G, "point")!.column("position");
        if (whole) { const d = c.writable(); d[0] = 9; d[0] = 1; } else { c.setRow(0, [9, 9, 9]); c.setRow(0, [1, 2, 3]); }
        return null;
      }));
      eq(stamp(doc, G), s1, `${whole ? "整列" : "逐格"}写了又写回：不换戳`); assert(!doc.checkpoint.dirty, `${whole ? "整列" : "逐格"}写了又写回：不算改过`);
    }
  });

  it("在版本不对拒读的东西上开把手：拿不到表、加不了表，整条命令不做", () => {
    const { doc, run } = fresh([UNREAD]);
    run((ctx) => ctx.openCommand([FUTURE], (tables) => { eq(tables.table(FUTURE, "point"), undefined, "拿不到表"); return null; }));
    const e = threw(() => run((ctx) => ctx.openCommand([FUTURE], (tables) => tables.addTable(FUTURE, "point", [{ name: "w", type: "generic_float" }]))));
    assert(/does not read|cannot be written|does not carry tables/.test(e?.message ?? ""), `加表要抛：${e?.message}`);
    eq(doc.reader.domains(FUTURE).length, 0, "没有表");
  });

  it("整列写交出去的数组留到命令跑完之后再写：写不进文档，撤销重做照常", () => {
    const { doc, run } = fresh();
    run((ctx) => ctx.openCommand([G], (tables) => { tables.table(G, "point")!.addRows(2); return null; }));
    let kept: Float64Array | null = null;
    run((ctx) => ctx.openCommand([G], (tables) => { const d = tables.table(G, "point")!.column("position").writable() as Float64Array; d[0] = 5; kept = d; return null; }));
    const done = points(doc, G);
    kept![1] = 77; kept![3] = 88;
    eq(points(doc, G), done, "写不进文档");
    run(() => null);   // 下一条命令照常（开发检查开着也不抛）
    assert(doc.undo(), "撤得了"); assert(doc.redo(), "重做得了");
    eq(points(doc, G), done, "重做回来");
  });
});
