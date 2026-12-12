// 输入模块施工单第 24 刀：长按 → 右键（硬件驱动层 input-devices/long-press.ts）。
// created 2026-12-11 by Claude Opus 5.5。笔：轻贴着停多久都不算，重按之后停住才算（user 12-11：「笔的长按需要重按」）；手指：按下就算、不分工具；手势开着时不起算。
// 笔走真的接线：构造的压力样本 → 笔的驱动（pen.ts）经 openToolChannel 判到重按 → onHard 交给长按计时（和 attachInput 里接的一样）。闹钟是假的，两边共用一个钟。
import { describe, it, eq, assert } from "./runner.mjs";
import { openToolChannel, LongPressTimer, type LongPressCount, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { LONG_PRESS_MS, GESTURE_TAP_MAX_MOVE } from "../src/controller/feel.ts";

type S = { x: number; y: number; t: number; device: "mouse" | "pen" | "touch"; pressure: number; vp: { h: number } };
const ID = 7;

function rig(opts: { gestureAtHard?: boolean; penLight?: "press" | "hover" } = {}) {
  let now = 1000, tid = 0, gesture = false;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  const timer = { set: (ms: number, fn: () => void) => { timers.push({ at: now + ms, fn, id: ++tid }); return tid; }, clear: (h: unknown) => { const i = timers.findIndex((x) => x.id === h); if (i >= 0) timers.splice(i, 1); }, now: () => now };
  const run = (to: number): void => { for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > to) break; timers.shift(); now = t.at; t.fn(); } now = to; };
  const fired: { x: number; y: number }[] = [], counts: LongPressCount["kind"][] = [];
  const lp = new LongPressTimer({ ms: LONG_PRESS_MS, slop: GESTURE_TAP_MAX_MOVE, timer, gestureInProgress: () => gesture,
    fire: (_id, at) => fired.push({ x: at.x, y: at.y }), onCount: (e) => counts.push(e.kind) });
  const ch = openToolChannel<S>({
    phonology: () => ({ penLight: opts.penLight ?? "press" }),
    // 手势里重按 = 落定：分点和拖之后手势收掉（落定的那一下在重按报过之后才到底座）
    sink: (e) => { if (opts.gestureAtHard && e.kind === "repress") gesture = false; },
    onHard: (at) => lp.hard({ x: at.x, y: at.y, cx: at.x, cy: at.y }),
    timer,
  });
  const pen = (kind: RawKind, x: number, pressure: number, dt = 8): void => {
    run(now + dt);
    if (kind === "down") lp.down(ID, "pen", { x, y: 100, cx: x, cy: 100 }, true);
    if (kind === "move") lp.move(ID, x, 100);
    ch.feed(kind, { x, y: 100, t: now, device: "pen", pressure, vp: { h: 800 } });
    if (kind === "up") lp.up(ID);
  };
  return { lp, fired, counts, pen, wait: (dt: number) => run(now + dt), setGesture: (g: boolean) => { gesture = g; } };
}
/** 轻按着停一会儿，然后几个样本里压力猛地变重（重按）。 */
const lightThenHard = (r: ReturnType<typeof rig>, x = 100): void => {
  r.pen("down", x, 0.15);
  for (let i = 0; i < 16; i++) r.pen("move", x, 0.15 + (i % 2) * 0.005);
  r.pen("move", x, 0.4); r.pen("move", x, 0.7); r.pen("move", x, 0.8);
};

describe("长按 → 右键（输入模块施工单第 24 刀）", () => {
  it("笔轻贴着停 2 秒：不报右键、不数", () => {
    const r = rig();
    r.pen("down", 100, 0.15);
    for (let i = 0; i < 250; i++) r.pen("move", 100, 0.15 + (i % 2) * 0.005);
    eq(r.fired.length, 0, "没报右键"); eq(r.counts.join(","), "", "没起算");
  });
  it("笔重按之后停住：从重按那一点报右键；特效 = 起算 → 到点", () => {
    const r = rig();
    lightThenHard(r);
    assert(r.lp.counting, "重按之后在数");
    r.wait(LONG_PRESS_MS + 10);
    eq(r.fired.length, 1, "报了一次右键");
    eq(r.counts.join(","), "start,fire");
  });
  it("笔重按之后挪开：不报；特效 = 起算 → 作废", () => {
    const r = rig();
    lightThenHard(r);
    r.pen("move", 100 + GESTURE_TAP_MAX_MOVE + 4, 0.8);
    r.wait(LONG_PRESS_MS + 10);
    eq(r.fired.length, 0, "没报"); eq(r.counts.join(","), "start,cancel");
  });
  it("笔重按之后停住、没到点就抬起：不报", () => {
    const r = rig();
    lightThenHard(r);
    r.pen("up", 100, 0, LONG_PRESS_MS / 2);
    r.wait(LONG_PRESS_MS);
    eq(r.fired.length, 0); eq(r.counts.join(","), "start,cancel");
  });
  it("手势里笔重按落定之后停住：不报右键（重按那一刻手势还开着，不起算）", () => {
    const r = rig({ gestureAtHard: true, penLight: "hover" });   // 轻按是悬停的工具：按住当中的又一下重按交 repress
    r.setGesture(true);
    lightThenHard(r);
    for (let i = 0; i < 4; i++) r.pen("move", 100, 0.8 - (i + 1) * 0.15);
    for (let i = 0; i < 14; i++) r.pen("move", 100, 0.2);
    r.pen("move", 100, 0.5); r.pen("move", 100, 0.8);   // 按住当中的又一下重按 = 落定
    r.wait(LONG_PRESS_MS * 3);
    eq(r.fired.length, 0, "没报"); eq(r.counts.join(","), "", "没起算");
    assert(!r.lp.counting, "落定之后也没在数");
  });
  it("手势等着时笔一碰就落定、之后重按停住：不报右键（落笔那一刻手势开着，这一下不等重按）", () => {
    const r = rig();
    r.setGesture(true);
    r.pen("down", 100, 0.15);
    r.setGesture(false);   // 底座：等着的时候按下 = 落定
    for (let i = 0; i < 16; i++) r.pen("move", 100, 0.15 + (i % 2) * 0.005);
    r.pen("move", 100, 0.4); r.pen("move", 100, 0.7); r.pen("move", 100, 0.8);
    r.wait(LONG_PRESS_MS * 3);
    eq(r.fired.length, 0, "没报"); eq(r.counts.join(","), "", "没起算");
  });
  it("手指：按下就起算，停够了报右键（不分工具，没有音系这一格了）；手指不交特效", () => {
    const r = rig();
    r.lp.down(3, "touch", { x: 50, y: 50, cx: 50, cy: 50 }, true);
    r.wait(LONG_PRESS_MS + 10);
    eq(r.fired.length, 1, "报了右键"); eq(r.counts.join(","), "", "手指没有特效");
  });
  it("手指在手势开着时按下：不起算；鼠标：不算", () => {
    const r = rig();
    r.setGesture(true);
    r.lp.down(3, "touch", { x: 50, y: 50, cx: 50, cy: 50 }, true);
    r.setGesture(false);
    r.lp.down(4, "mouse", { x: 50, y: 50, cx: 50, cy: 50 }, true);
    r.wait(LONG_PRESS_MS * 2);
    eq(r.fired.length, 0);
  });
});
