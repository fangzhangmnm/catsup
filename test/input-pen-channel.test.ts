// 输入模块：笔从硬件驱动层（input-devices/pen.ts）经接线（index.ts openToolChannel）到中心化抽象层（input-abstraction/press.ts）交出的音位。
// created 2026-12-11 by Claude Opus 5.5（施工单 ai-docs/20261211-input-module-workorder.md 第 2 刀：笔的硬件模型拆出来以后，轻按是悬停的那条路原来没有测试）。
// 拆之前拿老的 press.ts 和新的对拍过两万串随机的笔事件（构造的压力曲线，含重按、按住当中的重按、抬笔宽限里又落下），交出的一个不差；这里留几条走得到每个岔的。
import { describe, it, eq } from "./runner.mjs";
import { openToolChannel, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { LIFT_GRACE_MS } from "../src/controller/feel.ts";

type S = { x: number; y: number; t: number; device: "mouse" | "pen" | "touch"; pressure: number; vp: { h: number } };

function rig(penLight: "press" | "hover") {
  let now = 1000;
  const out: string[] = [];
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let id = 0;
  const ch = openToolChannel<S>({
    phonology: () => ({ penLight }),
    sink: (e) => out.push(e.kind),
    timer: { set: (ms, fn) => { timers.push({ at: now + ms, fn, id: ++id }); return id; }, clear: (h) => { const i = timers.findIndex((x) => x.id === h); if (i >= 0) timers.splice(i, 1); }, now: () => now },
  });
  const run = (to: number): void => { for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > to) break; timers.shift(); now = t.at; t.fn(); } now = to; };
  const f = (kind: RawKind, x: number, pressure: number, dt = 8, device: S["device"] = "pen"): void => { run(now + dt); ch.feed(kind, { x, y: 100, t: now, device, pressure, vp: { h: 800 } }); };
  return { out, f, run: (dt: number) => run(now + dt) };
}
/** 轻按着停一会儿，然后几个样本里压力猛地变重（重按）。 */
const lightThenHard = (f: ReturnType<typeof rig>["f"], x = 100): void => {
  f("down", x, 0.15);
  for (let i = 0; i < 16; i++) f("move", x, 0.15 + (i % 2) * 0.005);
  f("move", x, 0.4); f("move", x, 0.7); f("move", x, 0.8);
};

describe("输入模块：笔的硬件模型 → 中心化抽象层", () => {
  it("默认音系（轻重并成一个）：笔尖碰到就算点选，和鼠标一样", () => {
    const r = rig("press");
    r.f("down", 100, 0.15); r.f("up", 100, 0);
    eq(r.out.join(","), "press,tap");
  });
  it("轻按是悬停：轻按交悬停，重按那一刻才算点选；抬笔等过宽限才交", () => {
    const r = rig("hover");
    lightThenHard(r.f);
    eq(r.out.filter((k) => k !== "hover").join(","), "press", "重按之前全是悬停，重按那一下交点选");
    r.f("up", 100, 0);
    eq(r.out.at(-1), "press", "抬笔先不交（宽限里）");
    r.run(LIFT_GRACE_MS + 1);
    eq(r.out.at(-1), "tap", "宽限过了交出这一下");
  });
  it("按住当中压力退下去又猛地变重 = 重按（repress）", () => {
    const r = rig("hover");
    lightThenHard(r.f);
    for (let i = 0; i < 4; i++) r.f("move", 100, 0.8 - (i + 1) * 0.15);
    for (let i = 0; i < 14; i++) r.f("move", 100, 0.2);
    r.f("move", 100, 0.5); r.f("move", 100, 0.8);
    eq(r.out.filter((k) => k !== "hover").join(","), "press,repress");
  });
  it("抬笔宽限里笔又落下 = 接着这一下（不交松开、不重新点选，重按判定不重来）", () => {
    const r = rig("hover");
    lightThenHard(r.f);
    r.f("up", 100, 0); r.f("down", 100, 0.8, 10);
    for (let i = 0; i < 4; i++) r.f("move", 140 + i * 10, 0.8);
    eq(r.out.filter((k) => k !== "hover").join(","), "press,dragStart,drag,drag,drag,drag");
  });
  it("宽限里换鼠标按下：笔那一下结束；之后笔再落下是新的一下（落笔就够重 = 当场点选，不接着上一下判）", () => {
    const r = rig("hover");
    lightThenHard(r.f);
    r.f("up", 100, 0);
    r.f("down", 300, 0.5, 5, "mouse");   // 鼠标按着没抬
    r.out.length = 0;
    r.f("down", 100, 0.7, 10);
    eq(r.out.join(","), "press", "新的一下：落笔那一下压力够重，当场判成重按");
  });
  it("不报压感的笔（恒报 0.5）：轻按是悬停的工具里也退回碰到就算点选", () => {
    const r = rig("hover");
    r.f("down", 100, 0.5); r.f("up", 100, 0.5);
    eq(r.out.join(","), "press,tap");
  });
});
