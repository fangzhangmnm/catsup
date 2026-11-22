// test/commands-policy.test.ts —— 第七刀第三段：小表（施工单第四节第 19–22 条、3.4）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { Gestures, HELD, HOVER, MICRO, PANEL, type GesturePolicy } from "../lib/commands/index.ts";
import { RuleRefusedError, freeze } from "../lib/workpiece/index.ts";
import { MAT, P, ROOT, examples, freshWp, posOf } from "./commands-examples.ts";

/** 历史上有 k=1 一条、k=2 撤销掉在重做那一头；手势开着、跑了 k=9。 */
function scene(policy: GesturePolicy) {
  const wp = freshWp(), t = examples();
  t.define("selfPlace", { run: (_wp, s) => s.addPart(ROOT, { guid: P(7), of: ROOT }) });
  const g = new Gestures(wp, t);
  g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
  g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 2 } });
  wp.undo();
  const x = g.begin({ label: "手势", policy });
  x.run({ name: "setProp", args: { guid: MAT, name: "k", value: 9 } });
  return { wp, g, x, t };
}
const k = (wp: ReturnType<typeof freshWp>) => JSON.stringify(wp.asset(MAT)!.property("k") ?? null);

describe("第七刀第三段：四种预设（第四节第 19 条，3.4 的表逐格）", () => {
  const P4 = { HELD, HOVER, PANEL, MICRO } as const;
  // 每格：交回的、手势开没开、k 是多少（1 = 取消了；9 = 还开着或落定了；null = 再往下撤了一条；2 = 重做了一条）
  const EXPECT: Record<string, Record<string, string>> = {
    HELD: { undo: `{"closed":"cancel","undone":false} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"cancel" closed 1`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 1`, leaving: `"go" closed 1` },
    HOVER: { undo: `{"closed":"cancel","undone":true} closed null`, redo: `{"closed":"cancel","redone":true} closed 2`, interrupt: `"cancel" closed 1`, idle: `"go" closed 1`, idle2: `"go" closed 1`, explicit: `"go" closed 1`, leaving: `"go" closed 1` },
    PANEL: { undo: `{"closed":"cancel","undone":false} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"stay" open 9`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 9`, leaving: `"go" closed 1` },
    MICRO: { undo: `{"closed":"commit","undone":true} closed 1`, redo: `{"closed":null,"redone":false} open 9`, interrupt: `"commit" closed 9`, idle: `"wait" open 9 deferred=1`, idle2: `"wait" open 9 deferred=2`, explicit: `"go" closed 9`, leaving: `"go" closed 1` },
  };
  for (const [name, pol] of Object.entries(P4)) it(`${name}`, () => {
    const got: Record<string, string> = {};
    const cell = (s: ReturnType<typeof scene>, r: unknown, extra = "") => `${JSON.stringify(r)} ${s.x.closed ? "closed" : "open"} ${k(s.wp)}${extra}`;
    let s = scene(pol); got.undo = cell(s, s.g.undo());
    s = scene(pol); got.redo = cell(s, s.g.redo());
    s = scene(pol); got.interrupt = cell(s, s.g.interrupt());
    s = scene(pol); let r = s.g.beforeSave("idle"); got.idle = cell(s, r, s.x.closed ? "" : ` deferred=${s.x.deferred}`);
    r = s.g.beforeSave("idle"); got.idle2 = cell(s, r, s.x.closed ? "" : ` deferred=${s.x.deferred}`);
    s = scene(pol); got.explicit = cell(s, s.g.beforeSave("explicit"));
    s = scene(pol); got.leaving = cell(s, s.g.beforeSave("leaving"));
    for (const key of Object.keys(EXPECT[name])) eq(got[key], EXPECT[name][key], `${name} ${key}`);
  });
  it("预设本身冻住；没有手势开着：撤销 / 重做 = 工件的，closed null；interrupt = null；beforeSave = go", () => {
    for (const p of [HELD, HOVER, PANEL, MICRO]) assert(Object.isFrozen(p) && Object.isFrozen(p.undo), "冻住");
    const wp = freshWp(), g = new Gestures(wp, examples());
    g.do({ name: "setProp", args: { guid: MAT, name: "k", value: 1 } });
    eq(JSON.stringify(g.undo()), `{"closed":null,"undone":true}`); eq(k(wp), "null");
    eq(JSON.stringify(g.redo()), `{"closed":null,"redone":true}`); eq(k(wp), "1");
    eq(g.interrupt(), null); eq(g.beforeSave("idle"), "go"); eq(g.beforeSave("explicit"), "go");
  });
  it("3.4 第 1 条：小表有一格不是类型里的值、close none 配 thenUndo true = begin 抛，什么都没动", () => {
    const wp = freshWp(), g = new Gestures(wp, examples());
    const bad: unknown[] = [{ ...HELD, redo: "maybe" }, { ...HELD, undo: { close: "none", thenUndo: true } }, { ...HELD, undo: { close: "x", thenUndo: false } }, { ...HELD, interrupted: undefined }, { ...HELD, idleSave: "commit" }, { ...HELD, explicitSave: "wait" }, null];
    for (const p of bad) { let e: unknown = null; try { g.begin({ label: "x", policy: p as GesturePolicy }); } catch (x) { e = x; } assert(e !== null, `${JSON.stringify(p)} 没抛`); }
    assert(g.open === null); g.begin({ label: "x", policy: { ...HELD, undo: { close: "none", thenUndo: false } } }).cancel();
  });
  it("close none：撤销键什么都不做", () => {
    const s = scene({ ...HELD, undo: { close: "none", thenUndo: false } });
    eq(JSON.stringify(s.g.undo()), `{"closed":null,"undone":false}`); assert(!s.x.closed); eq(k(s.wp), "9");
  });
});

describe("第七刀第三段：退一级（第 20 条）", () => {
  it("三次 run + mark 之后正预演第四下，按撤销 = 回到第二下刚留下的样子、marks 2；按到 0 再按 = 取消", () => {
    const wp = freshWp(), g = new Gestures(wp, examples());
    const x = g.begin({ label: "连点", policy: { ...PANEL, undo: { close: "back", thenUndo: false } } });
    for (let i = 1; i <= 3; i++) { x.run({ name: "place", args: { guid: P(10 + i), x: i } }); x.mark(); }
    x.preview({ name: "moveBy", args: { guid: P(13), d: [0, 9, 0] } });
    eq(JSON.stringify(g.undo()), `{"closed":"back","undone":false}`);
    eq(x.marks, 2); assert(!x.closed); eq(x.calls.length, 2);
    eq(wp.parts.rowOf(ROOT, P(13)), undefined, "第三下没了"); eq(posOf(wp, P(12)).join(","), "2,0,0");
    g.undo(); g.undo(); eq(x.marks, 0); eq(x.calls.length, 0); assert(!x.closed);
    eq(JSON.stringify(g.undo()), `{"closed":"cancel","undone":false}`); assert(x.closed && g.open === null);
  });
});

describe("第七刀第三段：自动保存饿不死、落定被拒（第 21、22 条）", () => {
  it("第 21 条：任何一种预设开着时 beforeSave(leaving) 之后 open = null、freeze 不抛；HOVER 开着 idle = go", () => {
    for (const p of [HELD, HOVER, PANEL, MICRO]) { const s = scene(p); eq(s.g.beforeSave("leaving"), "go"); assert(s.g.open === null); freeze(s.wp); eq(k(s.wp), "1", "存下来的不含这半下"); }
    const s = scene(HOVER); eq(s.g.beforeSave("idle"), "go"); assert(s.g.open === null); freeze(s.wp);
  });
  it("第 22 条：PANEL 开着、现在的样子规矩会拒，explicit = ask、手势还开着、样子没变；MICRO 被打断 = stay；MICRO 撤销键 = 抛", () => {
    let s = scene(PANEL); s.x.run({ name: "selfPlace" });
    eq(s.g.beforeSave("explicit"), "ask"); assert(!s.x.closed); eq(s.x.calls.length, 2); eq(k(s.wp), "9");
    assert(s.wp.parts.rowOf(ROOT, P(7)) !== undefined, "自己摆自己那一行还在");
    s = scene(MICRO); s.x.run({ name: "selfPlace" });
    eq(s.g.interrupt(), "stay"); assert(!s.x.closed);
    let e: unknown = null; try { s.g.undo(); } catch (x) { e = x; }
    assert(e instanceof RuleRefusedError, "撤销键：落定被拒 = 抛"); assert(!s.x.closed); eq(k(s.wp), "9", "没有撤销");
    eq(s.g.beforeSave("explicit"), "ask");
    eq(s.g.beforeSave("leaving"), "go"); assert(s.g.open === null);
  });
});
