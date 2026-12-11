// src/user-space/input-abstraction/hardware-driver/wheel.ts —— 滚轮那一半的核心（纯状态，不认识 DOM）：一下滚轮报的 CSS px → 这一下凑够了几格。
// created 2026-12-02 by Claude Opus 5.5（手势里滚轮改几刀 / 段数，照 Blender 环切、倒角；整理稿 ai-docs/20261202-wheel-in-gestures.md）。
// 为什么要折成格：鼠标滚一格报一大下（Windows 上 100 px），触控板、平滑滚动报一串小的（几 px）。缩放照每一下的方向走（原样），
//   「几刀」「段数」这种整数要按格走，不然触控板轻轻一划就跳几十刀。怎么分两种设备只在这里一处判，收的那一方只看 notches。
// 规则（数值住手感表 src/controller/feel.ts）：
//   · 一下报到半格（WHEEL_NOTCH_PX / 2）以上 = 鼠标的格子：按 |dyPx| / WHEEL_NOTCH_PX 四舍五入算格数，至少一格；攒着的清零。
//   · 比半格少 = 平滑的：往同一个方向攒，攒够 WHEEL_SMOOTH_NOTCH_PX 算一格；方向反过来时攒的清零。
//   · 往上滚（远离自己，dyPx < 0）= 正的格数（Blender：WheelUp = 多一刀）。
import { WHEEL_NOTCH_PX, WHEEL_SMOOTH_NOTCH_PX } from "../../../controller/feel.ts";

export class WheelNotches {
  private acc = 0;
  /** 喂一下（往下滚为正的 CSS px），交回这一下凑够了几格（往上为正；可以是 0）。 */
  feed(dyPx: number): number {
    if (!Number.isFinite(dyPx) || dyPx === 0) return 0;
    const up = -dyPx;
    if (Math.abs(up) >= WHEEL_NOTCH_PX / 2) { this.acc = 0; return Math.sign(up) * Math.max(1, Math.round(Math.abs(up) / WHEEL_NOTCH_PX)); }
    if (this.acc !== 0 && Math.sign(this.acc) !== Math.sign(up)) this.acc = 0;
    this.acc += up;
    const n = Math.trunc(this.acc / WHEEL_SMOOTH_NOTCH_PX);
    this.acc -= n * WHEEL_SMOOTH_NOTCH_PX;
    return n || 0;   // 不交 -0
  }
}
