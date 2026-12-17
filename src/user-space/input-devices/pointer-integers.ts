// src/user-space/input-devices/pointer-integers.ts —— 遥测：每种设备送来的指针坐标是不是整数。
// created 2026-12-17 by Claude Opus 5.5（ai-docs/20261216-render-correctness-and-precision.md 第七节第 3 件；user 12-17：「写一个每次开机只会打一次的遥测看一下是不是整数，输出一个bool之类的，可以多测一段」）。
// 看的是页面的 CSS 像素（事件的 clientX / clientY，换成屏上的手感像素之前）。每种设备看头 ENOUGH 下指针事件（按下、挪动），全是整数 = true；不够 ENOUGH 下的不下结论。
// 只数、只留一个 bool，不留坐标。整页一份（输入模块跟着文档重装，这一份不换）；什么时候写、写到哪由总接线定，这里不认识黑匣子。
import type { Device } from "./device-model.ts";

export class PointerIntegers {
  static readonly ENOUGH = 200;
  private readonly seen = new Map<Device, { count: number; integer: boolean }>();
  /** 一下指针事件的坐标。 */
  note(device: Device, x: number, y: number): void {
    let s = this.seen.get(device);
    if (!s) this.seen.set(device, s = { count: 0, integer: true });
    if (s.count >= PointerIntegers.ENOUGH) return;
    s.count++;
    if (!Number.isInteger(x) || !Number.isInteger(y)) s.integer = false;
  }
  /** 一行：看够了的设备各一个 bool，带上设备像素比；一种都没看够 = null。 */
  line(devicePixelRatio: number): string | null {
    const done = [...this.seen].filter(([, s]) => s.count >= PointerIntegers.ENOUGH);
    return done.length ? `pointer coords integer (first ${PointerIntegers.ENOUGH} each): ${done.map(([d, s]) => `${d}=${s.integer}`).join(" ")} dpr=${devicePixelRatio}` : null;
  }
}
