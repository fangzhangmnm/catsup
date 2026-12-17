// test/gesture-ticket.test.ts —— 票：一步开着时，只有拿着票的人（开这一步的人）插得进来（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 6 刀）。
// created 2026-12-16 by Claude Opus 5.5。文档（DocumentGesture）和 API 登记处（ApiGesture）同一份用例各跑一遍；登记处另有「命令跑完，留下来的 ctx 作废」。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi, defineCommand, type ApiModule, type CommandContext } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { UnfinishedParticipantError, type StepParticipant } from "../src/document-model/undo/index.ts";

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const A = gid(0xa1), B = gid(0xa2), C = gid(0xa3);
const add = (asset: string) => ({ asset, type: "layers", properties: { name: { value: "x" } } });
const caught = (f: () => unknown): string => { try { f(); } catch (e) { return String(e); } return ""; };
const closed = (f: () => unknown, what: string): void => { const m = caught(f); assert(/this gesture is closed/.test(m), `${what}：该说这一步关了，实得 ${JSON.stringify(m)}`); };
/** 留着 ctx 不放的命令、登记一个不收尾的参与者的命令。 */
let kept: CommandContext | null = null;
const LOOSE: StepParticipant = { name: "loose", records: false, marked() {}, rewound() {}, unfinished: () => "still open", left() {}, visibleChanges: () => null };
const TEST: ApiModule = { prefix: "ticket", version: version(1, 0, 0), layer: "system", commands: [
  defineCommand({ name: "ticket.keep", doc: "Keeps its context.", params: {}, run(ctx) { kept = ctx; ctx.call("document.asset.add", add(A)); } }),
  defineCommand({ name: "ticket.keep_then_throw", doc: "Keeps its context, then throws.", params: {}, run(ctx) { kept = ctx; throw new Error("not now"); } }),
  defineCommand({ name: "ticket.loose", doc: "Registers a participant that never finishes.", params: {}, run(ctx) { ctx.participants.register(LOOSE); } }),
] };
const fresh = () => { const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, [...PRODUCT_API_MODULES, TEST]); return { doc, api }; };
/** 叫一条 ticket.*（不在产品的命令表里）：经整步跑的口的运行时检查，类型照测试自己的写。 */
interface TicketStep { readonly open: boolean; appendCommand(name: string, args: object): unknown; insertMark(): number; rollbackToMark(m: number): void; publishFrame(): void; commit(): string; cancel(): void }
interface TicketOpener { beginGesture(label: string): TicketStep; reopenGesture(): TicketStep | null }

for (const which of ["document", "API"] as const) describe(`票（${which}）`, () => {
  const make = () => { const { doc, api } = fresh(); return { doc, x: (which === "document" ? doc : api) as unknown as TicketOpener }; };
  const dead = (t: TicketStep, why: string): void => {
    eq(t.open, false, `${why}：关了`);
    closed(() => t.appendCommand("document.asset.add", add(C)), `${why}：加命令`); closed(() => t.insertMark(), `${why}：立记号`); closed(() => t.rollbackToMark(0), `${why}：退回`);
    closed(() => t.publishFrame(), `${why}：发布一帧`); closed(() => t.commit(), `${why}：落定`); closed(() => t.cancel(), `${why}：取消`);
  };
  it("没有票就没有口：文档、登记处、用户态拿到的文档上都没有往开着的一步里插的口", () => {
    const { doc, api } = fresh(), t = doc.beginGesture("t");
    for (const o of [doc, api, commandsThroughApi(doc, api)] as unknown as Record<string, unknown>[])
      for (const k of ["appendCommand", "appendCall", "insertMark", "rollbackToMark", "publishFrame", "commitGesture", "cancelGesture", "markGesture", "registerStepParticipant"]) eq(o[k], undefined, k);
    assert(/still open/.test(caught(() => doc.beginGesture("other"))), "别人再开一步 = 抛");
    assert(/still open/.test(caught(() => api.runGesture([{ name: "document.asset.add", args: add(A) }]))), "别人整步跑 = 抛");
    eq(doc.reopenGesture(), null, "别人重新打开 = 打不开"); eq(t.open, true, "开着的那一步没被碰"); t.cancel();
  });
  it("旧票：落定、取消之后再用 = 抛，后来开的那一步一个字不动", () => {
    const { doc, x } = make(), t1 = x.beginGesture("1");
    t1.appendCommand("document.asset.add", add(A)); eq(t1.commit(), "committed"); dead(t1, "落定了");
    const t2 = x.beginGesture("2"); t2.appendCommand("document.asset.add", add(B));
    dead(t1, "别人又开了一步");
    eq(t2.open, true); eq(t2.insertMark(), 1); eq(doc.reader.has(B), true); eq(doc.reader.has(C), false);
    t2.cancel(); dead(t2, "取消了"); eq(doc.reader.has(B), false);
  });
  it("重新打开上一步：交回新的票，原来那张还是旧的；取消 = 原来那一步原样回来；打不开 = null", () => {
    const { doc, x } = make(); eq(x.reopenGesture(), null, "没有历史");
    const t1 = x.beginGesture("1"); t1.appendCommand("document.asset.add", add(A)); t1.commit();
    const top = doc.topHistoryStep(), t2 = x.reopenGesture()!;
    eq(t2.insertMark(), 0); eq(doc.reader.has(A), false); dead(t1, "重新打开的不是它");
    t2.cancel(); dead(t2, "取消了"); eq(doc.reader.has(A), true); eq(doc.topHistoryStep(), top);
  });
  it("重新打开时听的人抛了：票交不出去，所以不留一步没有主人的；原来那一步还在", () => {
    const { doc, x } = make(); const t1 = x.beginGesture("1"); t1.appendCommand("document.asset.add", add(A)); t1.commit();
    const top = doc.topHistoryStep(), stop = doc.onChanges((c) => { if (c.why === "undo") throw new Error("listener"); });
    assert(caught(() => x.reopenGesture()) !== "", "抛了"); stop();
    eq(doc.gestureOpen, false); eq(doc.reader.has(A), true); eq(doc.topHistoryStep(), top);
  });
});
describe("票（API）：落定没成、命令的上下文", () => {
  it("有参与者没收尾就落定 = 整步取消，票跟着作废", () => {
    const { doc, api } = fresh(), t = api.beginGesture("t") as unknown as TicketStep;
    t.appendCommand("ticket.loose", {}); t.appendCommand("document.asset.add", add(A));
    let e: unknown; try { t.commit(); } catch (x) { e = x; }
    assert(e instanceof UnfinishedParticipantError, "说是谁没收尾"); eq(t.open, false); eq(doc.reader.has(A), false); closed(() => t.cancel(), "取消");
  });
  it("命令跑完（做成了、抛了），留下来的 ctx 的 call、participants 再用 = 抛，什么都没写", () => {
    for (const name of ["ticket.keep", "ticket.keep_then_throw"]) {
      const { doc, api } = fresh(), t = api.beginGesture("t") as unknown as TicketStep;
      caught(() => t.appendCommand(name, {}));
      const ctx = kept!, n = t.insertMark();
      for (const f of [() => ctx.call("document.asset.add", add(B)), () => ctx.participants.register(LOOSE), () => ctx.participants.get("loose")]) assert(/after the command returned/.test(caught(f)), `${name}：${f}`);
      eq(doc.reader.has(B), false); eq(t.insertMark(), n); eq(doc.stepParticipant("loose"), undefined);
      t.appendCommand("document.asset.add", add(C)); eq(doc.reader.has(C), true, "开这一步的人照常"); t.cancel();
    }
  });
});
