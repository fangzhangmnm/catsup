// 笔尖闪一圈（2026-12-11，user「这个圆应该是一个ui的东西，不归3d」）：输入抽象层只在判到的重按上带 hard，界面（src/app/ui/press-pulse.ts）照它画圈。created 2026-12-11 by Claude Opus 5.5
import { describe, it, assert, eq } from "./runner.mjs";
import { openToolChannel, type RawSample } from "../src/user-space/input-abstraction/index.ts";

/** 笔的压力曲线：[毫秒, 压力] 一段一段线性走，120 Hz 采样；时间从 1000 起。 */
function pen(segs: readonly [number, number][], p0 = 0.02): { t: number; p: number }[] {
  const out: { t: number; p: number }[] = [], dt = 1000 / 120;
  let t = 1000, p = p0;
  for (const [ms, to] of segs) { const n = Math.max(1, Math.round(ms / dt)); for (let i = 1; i <= n; i++) { out.push({ t, p: p + (to - p) * (i / n) }); t += dt; } p = to; }
  return out;
}
// 2026-12-11（Claude Opus 5.5，输入模块分两层）：笔的样本要先过笔的硬件模型，所以经接线（openToolChannel）喂，不直接喂中心化抽象层。
const feedAll = (samples: readonly { t: number; p: number }[], penPress: "hard" | "contact") => {
  const out: { kind: string; hard?: true }[] = [];
  const ch = openToolChannel<RawSample>({ phonology: () => ({ penLight: penPress === "hard" ? "hover" : "press" }), sink: (e) => out.push(e), timer: { set: () => 0, clear: () => {}, now: () => 0 } });
  samples.forEach((s, i) => ch.feed(i === 0 ? "down" : "move", { x: 100, y: 200, t: s.t, device: "pen", pressure: s.p, vp: { h: 800 } }));
  return out;
};
// 轻轻落笔、轻按一会儿、猛按、退回轻按、再猛按
const TWICE = pen([[60, 0.15], [200, 0.16], [30, 0.7], [150, 0.7], [80, 0.15], [200, 0.16], [30, 0.7], [60, 0.7]]);

describe("重按：分好的事件上带 hard（界面在笔尖闪一圈）", () => {
  it("要重按的工具：重按那一下的「按下」和按住当中的「重按」带 hard；轻按找位置的悬停不带", () => {
    const ev = feedAll(TWICE, "hard");
    eq(ev.filter((e) => e.hard).map((e) => e.kind).join(","), "press,repress");
    assert(ev.some((e) => e.kind === "hover" && !e.hard), "轻按时发悬停、不带 hard");
  });
  it("碰到就算按下的工具：按得再重也不带 hard（不该闪）", () => {
    assert(!feedAll(TWICE, "contact").some((e) => e.hard), "没有 hard");
  });
});
