// test/step-participants.test.ts —— 开着的一步上的参与者（绘制返工工单第 1 刀；工单 ai-docs/20261216-paint-rework-workorder.md）。
// created 2026-12-16 by Claude Fable 5.2。
// 两层：撤销核心（src/document-model/undo：名册、四个回调、落定前问收尾、发布的两栏）；API 登记处（命令的上下文登记、照名字查；碰过参与者之后在元婴里立记号）。
// 对照都是算出来的：参与者是一张单子，记号时记下单子的长度；笨办法 = 测试自己另记一份「每个记号时单子是什么」。
import { apiHandOf, type ApiHand } from "./step-hand.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { APIRegistry, CommandCanceled, commandsThroughApi, defineCommand, type ApiCommandMap, type ApiModule, type InferArgs } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const caught = (f: () => unknown): unknown => { try { f(); } catch (e) { return e; } return null; };

/** 测试的参与者：一张单子。记号时记下单子的长度，回到记号 = 截短（和工单里「笔尖的单子」同一个做法）。 */
class ListParticipant implements U.StepParticipant {
  readonly records = false as const;
  readonly name: string;
  items: number[] = [];
  finished = false;
  readonly calls: string[] = [];
  #lengths = new Map<number, number>();
  #dirty = false;
  constructor(name: string) { this.name = name; }
  push(n: number): void { this.items.push(n); this.#dirty = true; }
  marked(k: number): void { this.calls.push(`marked ${k}`); this.#lengths.set(k, this.items.length); }
  rewound(k: number): void {
    this.calls.push(`rewound ${k}`);
    const n = this.#lengths.get(k);
    if (n === undefined) throw new Error(`${this.name}: no snapshot at mark ${k}`);
    if (n !== this.items.length) { this.items.length = n; this.#dirty = true; }
    for (const m of [...this.#lengths.keys()]) if (m > k) this.#lengths.delete(m);
  }
  unfinished(): string | null { return this.finished ? null : "the list is still open"; }
  left(why: "commit" | "cancel" | "rewind"): void { this.calls.push(`left ${why}`); this.items = []; this.#dirty = true; }
  visibleChanges(): object | null { if (!this.#dirty) return null; this.#dirty = false; return { length: this.items.length }; }
}

describe("撤销核心：开着的一步上登记参与者", () => {
  it("登记、照名字查；立记号、回到记号时跟着走；回到登记它之前的记号 = 离开名册", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const s = wp.begin();
    j.put(s.pass, [], ["a"], [1]); eq(s.mark(), 1);
    const p = new ListParticipant("stroke");
    s.register(p); eq(s.participant("stroke"), p); eq(s.participant("nope"), undefined);
    p.push(10); eq(s.mark(), 2);
    p.push(20); p.push(30); eq(s.mark(), 3);
    p.push(40);
    s.rewindTo(3); eq(J(p.items), "[10,20,30]", "回到第 3 个记号");
    s.rewindTo(2); eq(J(p.items), "[10]", "回到第 2 个记号"); eq(s.participant("stroke"), p);
    p.push(50); eq(s.mark(), 3); s.rewindTo(3); eq(J(p.items), "[10,50]", "退过之后接着走，记号重新数");
    s.rewindTo(1);
    eq(s.participant("stroke"), undefined, "第 1 个记号时它还没登记"); eq(p.calls[p.calls.length - 1], "left rewind");
    eq(J(j.get("a")), "1", "组件照旧回到那个记号");
    s.cancel();
  });
  it("拒：名字空、重名、没声明不交记录、缺回调、这一步关了", () => {
    const wp = new U.Workpiece(); new U.JsonStore(wp, "j");
    const s = wp.begin(), p = new ListParticipant("a");
    s.register(p);
    assert(/already on this step/.test(String(caught(() => s.register(new ListParticipant("a"))))), "重名");
    assert(/non-empty name/.test(String(caught(() => s.register(new ListParticipant(""))))), "名字空");
    assert(/declares records: false/.test(String(caught(() => s.register({ ...shape("b"), records: true } as unknown as U.StepParticipant)))), "交记录的不在这里登记");
    assert(/has no unfinished/.test(String(caught(() => s.register({ ...shape("c"), unfinished: undefined } as unknown as U.StepParticipant)))), "缺回调");
    s.cancel();
    assert(/the step is closed/.test(String(caught(() => s.register(new ListParticipant("d"))))), "关了");
    eq(s.participant("a"), undefined, "这一步关了，名册空了");
  });
  it("落定：有参与者没收尾 = 整步取消、历史没动、说出是谁；收尾了 = 照常落定，参与者离开名册", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    let s = wp.begin();
    j.put(s.pass, [], ["a"], [1]); s.mark();
    const p = new ListParticipant("stroke"), q = new ListParticipant("other");
    s.register(p); s.register(q); q.finished = true; p.push(1); s.mark();
    const heard: string[] = [];
    wp.onChanges((c) => heard.push(c.why));
    const e = caught(() => s.commit());
    assert(e instanceof U.UnfinishedParticipantError, String(e));
    eq(J((e as U.UnfinishedParticipantError).who), J([{ name: "stroke", why: "the list is still open" }]));
    eq(s.state, "closed"); eq(wp.open, null); eq(wp.history.canUndo(), false, "历史没动"); eq(j.has("a"), false, "这一步写的退掉了");
    eq(p.calls[p.calls.length - 1], "left cancel"); eq(q.calls[q.calls.length - 1], "left cancel");
    eq(J(heard), "[]", "真相写了又退掉 = 没变，听真相的人没被叫");

    s = wp.begin();
    j.put(s.pass, [], ["a"], [2]); s.mark();
    const r = new ListParticipant("stroke");
    s.register(r); r.push(1); s.mark(); r.finished = true;
    const c = s.commit();
    eq(c.why, "commit"); eq(wp.history.canUndo(), true); eq(r.calls[r.calls.length - 1], "left commit");
    wp.history.undo(); eq(j.has("a"), false, "撤销只看到真相");
    eq(J(heard), J(["commit", "undo"]));
  });
  it("发布分两栏：只有参与者变了 = 不叫听真相的，叫听「看得见的变了」的；离开名册时最后报的跟着下一次发布出去", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const truth: U.Changes[] = [], visible: U.Changes[] = [];
    wp.onChanges((c) => truth.push(c)); wp.onVisibleChanges((c) => visible.push(c));
    const s = wp.begin(), p = new ListParticipant("stroke");
    s.register(p); p.push(1); s.mark();
    let c = s.flush();
    eq(truth.length, 0); eq(visible.length, 1); eq(visible[0], c); eq(c.reports.size, 0); eq(J([...c.participants]), J([["stroke", { length: 1 }]]));
    c = s.flush(); eq(visible.length, 1, "没变 = 不叫"); eq(c.participants.size, 0);
    j.put(s.pass, [], ["a"], [1]); s.mark();
    s.flush(); eq(truth.length, 1); eq(visible.length, 2, "真相变了也叫听「看得见的变了」的"); eq(visible[1], truth[0]); eq(visible[1].participants.size, 0);
    eq(s.changed().participants.size, 0, "「这一步开头到现在」那一种问法里没有第二栏");
    p.push(2); s.mark();
    s.cancel();
    eq(truth.length, 2); eq(truth[1].why, "cancel"); eq(visible.length, 3); eq(J([...visible[2].participants]), J([["stroke", { length: 0 }]]), "离开名册时最后报的");
    // 没有一步开着时的发布（撤销、重做）：第二栏是空的
    const s2 = wp.begin(); j.put(s2.pass, [], ["a"], [1]); s2.commit();
    eq(wp.history.undo()!.changes.participants.size, 0);
  });
  it("随机走：登记、往单子里加、立记号、回到记号，每一下对着笨办法", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let x = seed * 2654435761 >>> 0;
      const rnd = (n: number) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x % n; };
      const wp = new U.Workpiece(); new U.JsonStore(wp, "j");
      const s = wp.begin();
      /** 笨办法：snaps[k] = 第 k 个记号时每个参与者的单子（不在名册里的没有）。 */
      const snaps: Map<string, number[]>[] = [new Map()];
      const live = new Map<string, ListParticipant>();
      let next = 0, rewinds = 0, leaves = 0;
      for (let i = 0; i < 400; i++) {
        const what = rnd(10);
        if (what === 0 && live.size < 4) { const p = new ListParticipant(`p${next++}`); s.register(p); live.set(p.name, p); }
        else if (what <= 4 && live.size) { [...live.values()][rnd(live.size)].push(i); }
        else if (what <= 7) { s.mark(); snaps.push(new Map([...live].map(([n, p]) => [n, p.items.slice()]))); }
        else {
          const k = rnd(snaps.length); s.rewindTo(k); snaps.length = k + 1; rewinds++;
          for (const n of [...live.keys()]) if (!snaps[k].has(n)) { live.delete(n); leaves++; }
        }
        eq(s.marks, snaps.length - 1);
        const at = snaps[snaps.length - 1];
        for (const [n, p] of live) { eq(s.participant(n), p, `种子 ${seed} 第 ${i} 下：${n} 在名册里`); if (what > 7) eq(J(p.items), J(at.get(n)), `种子 ${seed} 第 ${i} 下：${n} 回到那个记号的样子`); }
        for (let n = 0; n < next; n++) if (!live.has(`p${n}`)) eq(s.participant(`p${n}`), undefined);
      }
      assert(rewinds > 20 && leaves > 3, `种子 ${seed}：回到记号 ${rewinds} 次、离开名册 ${leaves} 次，没走到`);
      s.cancel();
    }
  });
});
function shape(name: string) { const p = new ListParticipant(name); return { name, records: false, marked: p.marked.bind(p), rewound: p.rewound.bind(p), unfinished: p.unfinished.bind(p), left: p.left.bind(p), visibleChanges: p.visibleChanges.bind(p) }; }

// ---- API 登记处：系统层的命令经命令的上下文登记、照名字查 ----
const LAYER = (g: string) => ({ asset: g, type: "layers", properties: { name: { value: "x" } } });
const P_NAME = { name: { schema: { kind: "string" } } } as const, P_PUSH = { name: { schema: { kind: "string" } }, n: { schema: { kind: "number" } } } as const;
const P_BOTH = { name: { schema: { kind: "string" } }, n: { schema: { kind: "number" } }, asset: { schema: { kind: "guid" } } } as const;
type TpMap = ApiCommandMap & { "tp.open": InferArgs<typeof P_NAME>; "tp.push": InferArgs<typeof P_PUSH>; "tp.push_then_throw": InferArgs<typeof P_PUSH>; "tp.push_then_cancel": InferArgs<typeof P_PUSH>; "tp.finish": InferArgs<typeof P_NAME>; "tp.push_add_push": InferArgs<typeof P_BOTH>; "tp.nested_cancel": InferArgs<typeof P_PUSH> };
const listOf = (ctx: { participants: { get(name: string): U.StepParticipant | undefined } }, name: string): ListParticipant => {
  const p = ctx.participants.get(name);
  if (!(p instanceof ListParticipant)) throw new CommandCanceled({ code: "notOpen", name });
  return p;
};
const TP_COMMANDS = [
  defineCommand({ name: "tp.open", doc: "Registers a list on the open step.", params: P_NAME, run(ctx, a) { ctx.participants.register(new ListParticipant(a.name)); } }),
  defineCommand({ name: "tp.push", doc: "Adds a number to the list.", params: P_PUSH, run(ctx, a) { listOf(ctx, a.name).push(a.n); } }),
  defineCommand({ name: "tp.push_then_throw", doc: "Adds a number, then throws.", params: P_PUSH, run(ctx, a) { listOf(ctx, a.name).push(a.n); throw new Error("tp: not now"); } }),
  defineCommand({ name: "tp.push_then_cancel", doc: "Adds a number, then says it cannot go on.", params: P_PUSH, run(ctx, a) { listOf(ctx, a.name).push(a.n); throw new CommandCanceled({ code: "cannotGoOn" }); } }),
  defineCommand({ name: "tp.finish", doc: "Marks the list as finished.", params: P_NAME, run(ctx, a) { listOf(ctx, a.name).finished = true; } }),
  // 先加到单子里，再写一样真相，再加到单子里：一条命令里两样都动
  defineCommand({ name: "tp.push_add_push", doc: "Adds to the list, adds a layer, adds to the list again.", params: P_BOTH, run(ctx, a) { listOf(ctx, a.name).push(a.n); ctx.call("document.asset.add", LAYER(a.asset)); listOf(ctx, a.name).push(a.n + 1); } }),
  // 自己先加一个，再叫一条说做不了的：里面那一条加的退掉，自己加的留着
  defineCommand({ name: "tp.nested_cancel", doc: "Adds a number, then calls a command that cancels.", params: P_PUSH, run(ctx, a) { listOf(ctx, a.name).push(a.n); return (ctx as unknown as { call(name: "tp.push_then_cancel", args: TpMap["tp.push_then_cancel"]): unknown }).call("tp.push_then_cancel", { name: a.name, n: a.n + 1 }); } }),
] as const;
const TP: ApiModule = { prefix: "tp", version: version(1, 0, 0), layer: "system", commands: TP_COMMANDS };
type TpCall = { [N in keyof TpMap]: { readonly name: N; readonly args?: TpMap[N] } }[keyof TpMap];
interface TpRegistry extends Omit<APIRegistry, "runGesture"> {
  runGesture(commands: readonly TpCall[]): unknown[];
}
/** 拿着票的手（step-hand.ts），叫命令照 TpMap 收。 */
interface TpHand extends Omit<ApiHand, "appendCommand"> { appendCommand<N extends keyof TpMap>(name: N, args: TpMap[N]): unknown }
function fresh(): { doc: ReturnType<typeof productDocument>; api: TpRegistry; raw: APIRegistry; hand: TpHand } { const doc = productDocument(), raw = new APIRegistry(doc, [...PRODUCT_API_MODULES, TP]); return { doc, raw, api: raw as unknown as TpRegistry, hand: apiHandOf(raw) as unknown as TpHand }; }
const A = gid(0xb1), B = gid(0xb2);
const items = (doc: ReturnType<typeof productDocument>, name: string): string => { const p = doc.stepParticipant(name); return p instanceof ListParticipant ? J(p.items) : "gone"; };

describe("APIRegistry：命令的上下文登记参与者、照名字查", () => {
  it("几条命令之间照名字接着用；一条没做成（抛了、说做不了）= 参与者回到这一条之前；回到人叫的第 k 条 = 回到那一刻", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    hand.appendCommand("tp.open", { name: "s" }); hand.appendCommand("tp.push", { name: "s", n: 1 }); hand.appendCommand("tp.push", { name: "s", n: 2 });
    eq(items(doc, "s"), "[1,2]"); eq(hand.insertMark(), 3, "人叫了 3 条");
    assert(/tp: not now/.test(String(caught(() => hand.appendCommand("tp.push_then_throw", { name: "s", n: 9 })))), "抛了原样出来");
    eq(items(doc, "s"), "[1,2]", "抛了的那一条加的退掉了");
    eq(hand.appendCommand("tp.push_then_cancel", { name: "s", n: 9 }), undefined); eq(api.lastComments()[0]?.code, "cannotGoOn");
    eq(items(doc, "s"), "[1,2]", "说做不了的那一条加的退掉了");
    hand.appendCommand("tp.nested_cancel", { name: "s", n: 5 });
    eq(items(doc, "s"), "[1,2,5]", "里面那一条说做不了：它加的退掉，外面那一条自己加的留着");
    hand.appendCommand("tp.push_add_push", { name: "s", n: 7, asset: A });
    eq(items(doc, "s"), "[1,2,5,7,8]"); eq(doc.reader.has(A), true);
    eq(hand.insertMark(), 6, "没做成的那一条（说做不了）也算人叫的一条；抛了的不算"); hand.rollbackToMark(5); eq(items(doc, "s"), "[1,2,5]"); eq(doc.reader.has(A), false, "真相和参与者一起回到那一刻");
    hand.rollbackToMark(2); eq(items(doc, "s"), "[1]");
    hand.appendCommand("tp.push", { name: "s", n: 3 }); eq(items(doc, "s"), "[1,3]", "退过之后接着走");
    hand.rollbackToMark(0); eq(items(doc, "s"), "gone", "回到登记它之前 = 不在名册里了");
    eq(hand.appendCommand("tp.push", { name: "s", n: 1 }), undefined); eq(api.lastComments()[0]?.code, "notOpen");
    hand.cancelGesture();
  });
  it("没收尾就落定 = 整步取消并说出来，同一步里写的真相一起退掉，之后照常能开新的一步；收尾了 = 一步，撤销一次退干净", () => {
    const { doc, api, hand } = fresh();
    hand.beginGesture("t");
    hand.appendCommand("tp.open", { name: "s" }); hand.appendCommand("document.asset.add", LAYER(A)); hand.appendCommand("tp.push", { name: "s", n: 1 });
    const e = caught(() => hand.commitGesture());
    assert(e instanceof U.UnfinishedParticipantError && /s is not finished/.test(String(e)), String(e));
    eq(api.gestureOpen, false); eq(doc.reader.has(A), false); eq(api.canUndo(), false); eq(items(doc, "s"), "gone");

    hand.beginGesture("t"); eq(hand.insertMark(), 0, "新的一步从头数");
    hand.appendCommand("tp.open", { name: "s" }); hand.appendCommand("document.asset.add", LAYER(B)); hand.appendCommand("tp.push", { name: "s", n: 1 }); hand.appendCommand("tp.finish", { name: "s" });
    eq(hand.commitGesture(), "committed"); eq(items(doc, "s"), "gone", "一步结束名册清空");
    eq(doc.reader.has(B), true); api.undo(); eq(doc.reader.has(B), false); eq(api.canUndo(), false, "是一步");

    // 整步跑的入口同样：只动了参与者、收尾了 = 什么都没变，不进历史
    api.runGesture([{ name: "tp.open", args: { name: "s" } }, { name: "tp.push", args: { name: "s", n: 1 } }, { name: "tp.finish", args: { name: "s" } }]);
    eq(api.canUndo(), false); eq(api.gestureOpen, false);
    assert(caught(() => api.runGesture([{ name: "tp.open", args: { name: "s" } }])) instanceof U.UnfinishedParticipantError, "整步跑的没收尾 = 抛");
    eq(api.gestureOpen, false);
  });
  it("文档的「看得见的变了」：只动了参与者的一帧 = truth 是 false、带着参与者报的；用户态拿到的文档上登记和立记号的口是关着的", () => {
    const { doc, raw, api, hand } = fresh();
    const truth: string[] = [], visible: string[] = [];
    doc.onChanges((c) => truth.push(c.why)); doc.onVisibleChanges((c) => visible.push(`${c.why} ${c.truth} ${J([...c.participants])}`));
    hand.beginGesture("t");
    hand.appendCommand("tp.open", { name: "s" }); hand.appendCommand("tp.push", { name: "s", n: 1 }); hand.publishFrame();
    hand.appendCommand("document.asset.add", LAYER(A)); hand.publishFrame();
    hand.cancelGesture();
    eq(J(truth), J(["frame", "cancel"]));
    eq(J(visible), J([`frame false [["s",{"length":1}]]`, "frame true []", `cancel true [["s",{"length":0}]]`]));
    const through = commandsThroughApi(doc, raw) as unknown as Record<string, unknown> & { stepParticipant(name: string): unknown };
    const t = through as unknown as Pick<APIRegistry, "beginGesture">, step = t.beginGesture("t") as unknown as Record<string, unknown>;
    for (const k of ["registerParticipant", "registerStepParticipant", "mark", "markGesture"]) { eq(step[k], undefined, `用户态拿到的票上没有 ${k}（登记只经命令的上下文，立记号是 APIRegistry 的事）`); eq(through[k], undefined, `文档上没有 ${k}`); }
    (step.cancel as () => void)();
    eq(through.stepParticipant("s"), undefined, "照名字查是读，照旧问文档");
  });
});
