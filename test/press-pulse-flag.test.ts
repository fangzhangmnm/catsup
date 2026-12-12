// 笔尖闪一圈（2026-12-11，user「这个圆应该是一个ui的东西，不归3d」）：界面（src/app/ui/press-pulse.ts）照输入模块报的重按画圈。created 2026-12-11 by Claude Opus 5.5
// 同日施工单第 9 刀（user「重按的闪烁应该是设备驱动层的事情」）：闪不闪归硬件驱动层，接线（openToolChannel 的 onHard）照笔的驱动交的特征当场报，不问音系、不问工具。
import { describe, it, assert, eq } from "./runner.mjs";
import { openToolChannel, type DeviceSample } from "../src/user-space/input-abstraction/index.ts";

/** 笔的压力曲线：[毫秒, 压力] 一段一段线性走，120 Hz 采样；时间从 1000 起。 */
function pen(segs: readonly [number, number][], p0 = 0.02): { t: number; p: number }[] {
  const out: { t: number; p: number }[] = [], dt = 1000 / 120;
  let t = 1000, p = p0;
  for (const [ms, to] of segs) { const n = Math.max(1, Math.round(ms / dt)); for (let i = 1; i <= n; i++) { out.push({ t, p: p + (to - p) * (i / n) }); t += dt; } p = to; }
  return out;
}
/** 经接线喂一串笔的样本（第 i 个样本在 x = 100 + i × step，好认出闪在哪一点；step = 0 = 笔尖不挪）；交回分好的事件和 onHard 报的点。 */
const feedAll = (samples: readonly { t: number; p: number }[], penLight: "hover" | "press", step = 1) => {
  const ev: { kind: string; x: number }[] = [], flashes: { x: number; y: number }[] = [];
  const ch = openToolChannel<DeviceSample>({ phonology: () => ({ penLight }), sink: (e) => ev.push(e), onHard: (at) => flashes.push(at), timer: { set: () => 0, clear: () => {}, now: () => 0 } });
  const at = (i: number) => ({ x: 100 + i * step, y: 200, t: samples[i].t, device: "pen" as const, pressure: samples[i].p, vp: { h: 800 } });
  samples.forEach((_, i) => ch.feed(i === 0 ? "down" : "move", at(i)));
  ch.feed("up", { ...at(samples.length - 1), t: samples[samples.length - 1].t + 8, pressure: 0 });   // 抬笔（轻按是悬停时进抬笔宽限，假闹钟不响）
  return { ev, flashes };
};
// 轻轻落笔、轻按一会儿、猛按、退回轻按、再猛按
const TWICE = pen([[60, 0.15], [200, 0.16], [30, 0.7], [150, 0.7], [80, 0.15], [200, 0.16], [30, 0.7], [60, 0.7]]);
// 一直轻按
const LIGHT = pen([[60, 0.15], [600, 0.16]]);
// 不报压感的笔：恒 0.5
const BLANK = Array.from({ length: 80 }, (_, i) => ({ t: 1000 + i * 8, p: 0.5 }));

describe("重按：硬件驱动层当场报（界面在笔尖闪一圈）", () => {
  it("两种音系里重按都闪两次，闪的点 = 轻按是悬停时交出去的按下、重按的点", () => {
    const hover = feedAll(TWICE, "hover"), press = feedAll(TWICE, "press");
    eq(hover.flashes.length, 2); eq(press.flashes.length, 2);
    eq(hover.flashes.map((f) => f.x).join(","), press.flashes.map((f) => f.x).join(","));
    eq(hover.ev.filter((e) => e.kind === "press" || e.kind === "repress").map((e) => e.x).join(","), hover.flashes.map((f) => f.x).join(","));
    assert(hover.flashes.every((f) => f.y === 200), "y 照样本");
  });
  it("一直轻按、不报压感的笔不闪", () => {
    eq(feedAll(LIGHT, "hover").flashes.length, 0); eq(feedAll(LIGHT, "press").flashes.length, 0);
    eq(feedAll(BLANK, "hover").flashes.length, 0); eq(feedAll(BLANK, "press").flashes.length, 0);
  });
  it("交出去的音位里没有「重按过没有」：轻按算点选的音系里轻重并成一个，重按只闪一圈（2026-12-11 拿掉了 hard）", () => {
    for (const ph of ["hover", "press"] as const) assert(!feedAll(TWICE, ph, 0).ev.some((e) => "hard" in e), `${ph}：不带 hard`);
    eq(feedAll(TWICE, "press", 0).ev.filter((e) => e.kind === "tap").length, 1, "轻按算点选、笔尖不挪：还是一下点");
  });
});
