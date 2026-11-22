// test/gesture-policy.test.ts —— 大刀第三刀第 4 段：小表 lib/gesture-policy（施工单第三刀第 5 节）+ 老的第 19–22、33 条的对应 + 新定点 2。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只经 lib/undo/index.ts、lib/gesture-policy/index.ts。
// 每条标了对着老的哪一条（老的 = test/commands-policy.test.ts 的 P、commands-reopen.test.ts 的 R、commands-check.test.ts 的 C；编号照施工记录第三刀那张表）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { GesturePolicies, HELD, HOVER, MICRO, PANEL, type GesturePolicy } from "../lib/gesture-policy/index.ts";
import { fresh, key, look, posOf, type Kit } from "./undo-gestures-kit.ts";

const throwsLike = (f: () => unknown, ok: (e: unknown) => boolean, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && ok(e), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const kOf = (K: Kit) => JSON.stringify((K.w.doc.get("mat") as { k?: number }).k ?? null);
const hist = (wp: U.Workpiece) => JSON.stringify([wp.history.position, wp.history.entries().map((e) => [e.id, U.gestureMeta(e)?.calls ?? null, U.gestureMeta(e)?.session ?? null])]);
const setK = (v: number) => ({ name: "setProp", args: { name: "k", value: v } });
/** 历史上有 k=1 一条、k=2 撤销掉在重做那一头；手势开着、跑了 k=9（老的 scene）。 */
function scene(policy: GesturePolicy) {
  const K = fresh(), p = new GesturePolicies(K.g);
  K.g.do(setK(1)); K.g.do(setK(2)); K.wp.history.undo();
  const x = p.begin({ label: "手势", policy });
  x.run(setK(9));
  return { ...K, p, x };
}

describe("第三刀第 4 段：四种预设（老 P1 第 19 条，逐格）", () => {
  const P4 = { HELD, HOVER, PANEL, MICRO } as const;
  // 每格：交回的、手势开没开、k 是多少（1 = 取消了；9 = 还开着或落定了；null = 再往下撤了一条；2 = 重做了一条）——照老的表一格不改
  const EXPECT: Record<string, Record<string, string>> = {
    HELD: { undo: `{"closed":"cancel","undone":false} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"cancel" closed 1`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 1`, leaving: `"go" closed 1` },
    HOVER: { undo: `{"closed":"cancel","undone":true} closed null`, redo: `{"closed":"cancel","redone":true} closed 2`, interrupt: `"cancel" closed 1`, idle: `"go" closed 1`, idle2: `"go" closed 1`, explicit: `"go" closed 1`, leaving: `"go" closed 1` },
    PANEL: { undo: `{"closed":"cancel","undone":false} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"stay" open 9`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 9`, leaving: `"go" closed 1` },
    MICRO: { undo: `{"closed":"commit","undone":true} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"commit" closed 9`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 9`, leaving: `"go" closed 1` },
  };
  for (const [name, pol] of Object.entries(P4)) it(name, () => {
    const got: Record<string, string> = {};
    const cell = (s: ReturnType<typeof scene>, r: unknown, extra = "") => `${JSON.stringify(r)} ${s.x.closed ? "closed" : "open"} ${kOf(s)}${extra}`;
    let s = scene(pol); got.undo = cell(s, s.p.undo());
    s = scene(pol); got.redo = cell(s, s.p.redo());
    s = scene(pol); got.interrupt = cell(s, s.p.interrupt());
    s = scene(pol); let r = s.p.beforeSave("idle"); got.idle = cell(s, r, s.x.closed ? "" : ` deferred=${s.p.deferredOf(s.x)}`);
    r = s.p.beforeSave("idle"); got.idle2 = cell(s, r, s.x.closed ? "" : ` deferred=${s.p.deferredOf(s.x)}`);
    s = scene(pol); got.explicit = cell(s, s.p.beforeSave("explicit"));
    s = scene(pol); got.leaving = cell(s, s.p.beforeSave("leaving"));
    for (const k of Object.keys(EXPECT[name])) eq(got[k], EXPECT[name][k], `${name} ${k}`);
  });
  it("老 P2：预设本身冻住；没有手势开着：撤销 / 重做 = 历史的，closed null；interrupt = null；beforeSave = go；beforeSave 的种类不对 = 抛", () => {
    for (const p of [HELD, HOVER, PANEL, MICRO]) assert(Object.isFrozen(p) && Object.isFrozen(p.undo), "冻住");
    const K = fresh(), p = new GesturePolicies(K.g);
    K.g.do(setK(1));
    eq(JSON.stringify(p.undo()), `{"closed":null,"undone":true}`); eq(kOf(K), "null");
    eq(JSON.stringify(p.redo()), `{"closed":null,"redone":true}`); eq(kOf(K), "1");
    eq(JSON.stringify(p.redo()), `{"closed":null,"redone":false}`, "重做那一头空的");
    eq(p.interrupt(), null); eq(p.beforeSave("idle"), "go"); eq(p.beforeSave("explicit"), "go"); eq(p.beforeSave("leaving"), "go");
    throwsLike(() => p.beforeSave("later" as never), () => true, "种类不对");
  });
  it("老 P3 + 老 R2 之二第 2 条：小表有一格不是类型里的值、close none 配 thenUndo true = begin / reopen 抛，什么都没动；close none 配 false 照开", () => {
    const K = fresh(), p = new GesturePolicies(K.g);
    K.g.do(setK(1));
    const l0 = K.look(), h0 = hist(K.wp);
    const bad: unknown[] = [{ ...HELD, redo: "maybe" }, { ...HELD, undo: { close: "none", thenUndo: true } }, { ...HELD, undo: { close: "x", thenUndo: false } }, { ...HELD, interrupted: undefined }, { ...HELD, idleSave: "commit" }, { ...HELD, explicitSave: "wait" }, null, 3];
    for (const b of bad) {
      throwsLike(() => p.begin({ label: "x", policy: b as GesturePolicy }), () => true, `begin ${JSON.stringify(b)}`);
      if (b !== null) throwsLike(() => p.reopen(b as GesturePolicy), () => true, `reopen ${JSON.stringify(b)}`);
    }
    assert(K.g.open === null && K.wp.open === null); eq(K.look(), l0); eq(hist(K.wp), h0);
    p.begin({ label: "x", policy: { ...HELD, undo: { close: "none", thenUndo: false } } }).cancel();
  });
  it("老 P4：close none——撤销键什么都不做", () => {
    const s = scene({ ...HELD, undo: { close: "none", thenUndo: false } });
    eq(JSON.stringify(s.p.undo()), `{"closed":null,"undone":false}`); assert(!s.x.closed); eq(kOf(s), "9");
  });
  it("记下的小表：不是经这里开的手势 = HELD；调的人之后改手上那份不影响；预设照原样记（policyOf 交回的就是那一张）；direct / session 照传", () => {
    const K = fresh(), p = new GesturePolicies(K.g);
    const outside = K.g.begin({ label: "外面开的" }); eq(p.policyOf(outside), HELD); eq(p.deferredOf(outside), 0); outside.cancel();
    const mine = { ...PANEL, undo: { close: "cancel" as const, thenUndo: false } };
    const x = p.begin({ label: "x", policy: mine, session: "s", direct: true });
    mine.undo.close = "commit" as never; (mine as { interrupted: string }).interrupted = "cancel";
    eq(p.policyOf(x).undo.close, "cancel"); eq(p.policyOf(x).interrupted, "stay"); assert(Object.isFrozen(p.policyOf(x)));
    eq(x.session, "s"); eq(x.direct, true); x.cancel();
    const y = p.begin({ label: "y", policy: MICRO }); assert(p.policyOf(y) === MICRO); y.cancel();
  });
});

describe("第三刀第 4 段：退一级、离开、落定被拒（老 P5–P7 第 20–22 条，新定点 2）", () => {
  it("老 P5 第 20 条：三次 run + mark 之后正预演第四下，按撤销 = 回到第二下刚留下的样子、marks 2；按到 0 再按 = 取消", () => {
    const K = fresh(), p = new GesturePolicies(K.g);
    const x = p.begin({ label: "连点", policy: { ...PANEL, undo: { close: "back", thenUndo: false } } });
    for (let i = 1; i <= 3; i++) { x.run({ name: "place", args: { id: 10 + i, x: i } }); x.mark(); }
    x.preview({ name: "moveBy", args: { id: 13, d: [0, 9, 0] } });
    eq(JSON.stringify(p.undo()), `{"closed":"back","undone":false}`);
    eq(x.marks, 2); assert(!x.closed); eq(x.calls.length, 2);
    eq(K.w.doc.has(key(13)), false, "第三下没了"); eq(posOf(K.w, 12).join(","), "2,0,0");
    p.undo(); p.undo(); eq(x.marks, 0); eq(x.calls.length, 0); assert(!x.closed);
    eq(JSON.stringify(p.undo()), `{"closed":"cancel","undone":false}`); assert(x.closed && K.g.open === null);
  });
  it("老 P6 第 21 条：任何一种预设开着时 beforeSave(leaving) 之后什么都没开着、样子里不含这半下；HOVER 开着 idle = go（老的 freeze 不抛 = 现在的「核心没有一步开着」）", () => {
    for (const pol of [HELD, HOVER, PANEL, MICRO]) { const s = scene(pol); eq(s.p.beforeSave("leaving"), "go"); assert(s.g.open === null && s.wp.open === null); eq(kOf(s), "1", "不含这半下"); }
    const s = scene(HOVER); eq(s.p.beforeSave("idle"), "go"); assert(s.g.open === null && s.wp.open === null);
  });
  it("老 P7 第 22 条 / 新定点 2：落定之前的门不让——PANEL 明着存 = ask、手势还开着、calls 和样子没变；MICRO 被打断 = stay；MICRO 撤销键 = 抛（门抛的那个）、没有撤销；离开 = go", () => {
    const refuse = (K: Kit) => { const no = new Error("规矩不让"); K.wp.commitGate = () => { throw no; }; return no; };
    let s = scene(PANEL); s.x.run({ name: "place", args: { id: 7, x: 0 } });
    refuse(s);
    const l0 = look(s.w), c0 = JSON.stringify(s.x.calls);
    eq(s.p.beforeSave("explicit"), "ask"); assert(!s.x.closed); eq(JSON.stringify(s.x.calls), c0); eq(look(s.w), l0); eq(kOf(s), "9");
    s = scene(MICRO); s.x.run({ name: "place", args: { id: 7, x: 0 } });
    const no = refuse(s), h0 = hist(s.wp);
    eq(s.p.interrupt(), "stay"); assert(!s.x.closed);
    throwsLike(() => s.p.undo(), (e) => e === no, "撤销键：落定被拒 = 抛门抛的那个");
    assert(!s.x.closed); eq(kOf(s), "9", "没有撤销"); eq(hist(s.wp), h0);
    eq(s.p.beforeSave("explicit"), "ask");
    eq(s.p.beforeSave("leaving"), "go"); assert(s.g.open === null && s.wp.open === null); eq(kOf(s), "1");
  });
});

describe("第三刀第 4 段：小表下的重新打开（老 R4 第 24 条的离开 / 打断两种、老 R8）", () => {
  it("老 R4 第 24 条：重新打开之后离开 / 被打断（HELD）= 和打开之前一模一样，重做那一头原来的还在", () => {
    for (const how of ["leaving", "interrupt"] as const) {
      const K = fresh(), p = new GesturePolicies(K.g);
      K.g.do({ name: "moveTo", args: { id: 1, to: [1, 0, 0] } }, { session: "s1" });
      K.g.do(setK(3)); K.g.do(setK(4)); K.wp.history.undo();
      const l0 = K.look(), h0 = hist(K.wp);
      const x = p.reopen()!;
      assert(x !== null && p.policyOf(x) === HELD, how);
      if (how === "leaving") eq(p.beforeSave("leaving"), "go"); else eq(p.interrupt(), "cancel");
      assert(K.g.open === null && K.wp.open === null, how);
      eq(K.look(), l0, how); eq(hist(K.wp), h0, how);
      K.wp.history.redo(); eq(kOf(K), "4", `${how}：重做那一头原来的那条还在`);
    }
  });
  it("老 R8：PANEL 小表开重新打开：撤销键取消 = 重做回来", () => {
    const K = fresh(), p = new GesturePolicies(K.g);
    K.g.do(setK(1));
    const h0 = hist(K.wp);
    const x = p.reopen(PANEL)!; x.backTo(0); x.run(setK(5));
    eq(JSON.stringify(p.undo()), `{"closed":"cancel","undone":false}`); eq(hist(K.wp), h0); eq(kOf(K), "1");
  });
});

describe("第三刀第 4 段：两个例子照着走一遍（老 C33a–c 第 33 条）", () => {
  it("老 C33a：挤出再拉高——点一下 = 历史一条、两条命令；中途右键 = 退回第一个记号再落定 = 一条命令；Esc = 什么都没有", () => {
    for (const how of ["click", "right", "esc"] as const) {
      const K = fresh(), p = new GesturePolicies(K.g), l0 = K.look();
      const x = p.begin({ label: "挤出" });
      const rows = x.run({ name: "addRows", args: { count: 4 } }) as number[]; x.mark();
      for (const z of [0.1, 0.5, 0.25, 0.7]) x.preview({ name: "moveRows", args: { rows, x: z } });
      const names = () => JSON.stringify(U.gestureMeta(K.wp.history.peek("undo"))!.calls.map((c) => c.name));
      if (how === "click") { eq(x.commit(), "committed"); eq(K.wp.history.entries().length, 1); eq(names(), `["addRows","moveRows"]`); }
      else if (how === "right") { x.backTo(1); eq(x.commit(), "committed"); eq(K.wp.history.entries().length, 1); eq(names(), `["addRows"]`); }
      else { x.cancel(); eq(K.wp.history.entries().length, 0); eq(K.look(), l0); }
      if (how !== "esc") { const B = fresh(); B.g.replay([U.gestureMeta(K.wp.history.peek("undo"))!.calls]); eq(K.look(), B.look(), how); }
    }
  });
  const knifeOn = (p: GesturePolicies<never>) => (k: number, xs: number[], down: boolean) => {
    const x = p.begin({ label: `刀 ${k}`, policy: HOVER, session: "knife" });
    for (const v of xs) x.preview({ name: "place", args: { id: 20 + k, x: v } });
    if (down) eq(x.commit(), "committed");
    return x;
  };
  const policiesOf = (K: Kit) => new GesturePolicies(K.g) as unknown as GesturePolicies<never>;
  it("老 C33b：刀连切三刀——悬着 = HOVER 每帧预演，下点 = 落定带同一个记号；第三刀悬着时按撤销 = 悬着的取消、再退一刀", () => {
    const K = fresh(), p = policiesOf(K), knife = knifeOn(p);
    knife(1, [1, 2, 3], true); knife(2, [4, 5], true);
    const h = knife(3, [6, 7], false);
    eq(JSON.stringify(p.undo()), `{"closed":"cancel","undone":true}`); assert(h.closed);
    eq(JSON.stringify(K.g.topSession()), `{"session":"knife","count":1}`, "只剩第一刀");
    eq(K.w.doc.has(key(22)), false, "第二刀退掉了"); eq(K.w.doc.has(key(23)), false, "第三刀没留下");
    knife(2, [5], true); knife(3, [7], true);
    eq(JSON.stringify(K.g.topSession()), `{"session":"knife","count":3}`);
  });
  it("老 C33c 之二第 4 条：调上一刀 = 悬着的作废、重新打开第二刀改落点、再照现在的落点悬第三刀；落定之后撤销一刀一刀退回最开始", () => {
    const K = fresh(), p = policiesOf(K), knife = knifeOn(p), l0 = K.look();
    knife(1, [1], true); knife(2, [4], true);
    const hover = knife(3, [6, 7], false);
    hover.cancel();
    const y = p.reopen()!; eq(y.session, "knife"); eq(JSON.stringify(y.reopened), `[{"name":"place","args":{"id":22,"x":4}}]`);
    y.backTo(0); y.run({ name: "place", args: { id: 22, x: 9 } }); eq(y.commit(), "committed");
    const again = knife(3, [7], false);
    eq(K.wp.history.entries().length, 2, "历史还是两刀"); eq(JSON.stringify(K.g.topSession()), `{"session":"knife","count":2}`, "记号还在");
    eq(posOf(K.w, 22).join(","), "9,0,0", "第二刀是新落点");
    const B = fresh(), pb = policiesOf(B), kb = knifeOn(pb);
    kb(1, [1], true); kb(2, [9], true); const bh = kb(3, [7], false);
    eq(K.look(), B.look(), "悬着第三刀时样子一样"); eq(hist(K.wp).replace(/\[\d+,/g, "["), hist(B.wp).replace(/\[\d+,/g, "["), "历史的命令和记号一样（id 不比）");
    eq(again.commit(), "committed"); eq(bh.commit(), "committed");
    eq(K.look(), B.look(), "落定第三刀之后一样");
    for (const left of [2, 1]) { p.undo(); eq(JSON.stringify(K.g.topSession()), `{"session":"knife","count":${left}}`); }
    p.undo(); eq(K.g.topSession(), null); eq(K.look(), l0, "退回最开始");
  });
});
