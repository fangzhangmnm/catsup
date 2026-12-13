// src/app/ui/fader-scale.ts —— 一根推子的刻度：值 ↔ 位置（0 = 最下、1 = 最上），拖到的值落在「好看的数」上（quantize）。纯函数，node 能测。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀：模式工具的推子组；user 12-12「然后我们的推子也可以quantize，现在先按照weebpaint来」）。
// 照 WeebPaint 的笔粗（src/ui/brush-size.ts：1..20 步 1 · 20..50 步 2 · 50..100 步 5 · 100..200 步 10 · 200..500 步 20 · 500..1000 步 50）：
//   那张表就是每一个十倍里按 1、2、5 走（一个十倍 = [10^k, 10^(k+1))，前一段步长 = 10^(k-1)，2 倍以上翻倍，5 倍以上再 2.5 倍）。这里照同一条规矩推广到任意范围：
//   · 范围跨两个十倍以上、下限大于 0（软半径 0.001..10000 米、笔粗 1..400 像素）= 对数刻度（小的时候好调），值落在 1-2-5 的档上；
//   · 别的（浓度 0.05..1）= 线性刻度，值落在声明的 step 上。
//   两种都不比声明的 step 细，最后夹在 [min, max]。
import { exp, log, log10 } from "../../utilities/exact-math/index.ts";

export interface FaderRange { readonly min: number; readonly max: number; readonly step: number }
export interface FaderScale {
  toPos(v: number): number;
  fromPos(p: number): number;
  /** 键盘 ↑ ↓ 一下走一档（dir = +1 / −1）。 */
  step(v: number, dir: 1 | -1): number;
}

const pow10 = (k: number): number => { let d = 1; for (let i = 0; i < Math.abs(k); i++) d *= 10; return k < 0 ? 1 / d : d; };
/** 这个值所在那一段的步长（1-2-5）：[10^k, 2·10^k) 走 10^(k−1)，[2·10^k, 5·10^k) 走 2·10^(k−1)，[5·10^k, 10^(k+1)) 走 5·10^(k−1)。 */
export function bandStep(v: number): number {
  const k = Math.floor(log10(v) + 1e-9), decade = pow10(k), m = v / decade;
  return (decade / 10) * (m < 2 - 1e-9 ? 1 : m < 5 - 1e-9 ? 2 : 5);
}
const roundTo = (v: number, s: number): number => { const dp = Math.max(0, -Math.floor(log10(s) + 1e-9)) + 2; return Number((Math.round(v / s) * s).toFixed(dp)); };

export function faderScale(r: FaderRange): FaderScale {
  const clamp = (v: number): number => Math.min(r.max, Math.max(r.min, v));
  const logScale = r.min > 0 && r.max / r.min >= 100;
  if (logScale) {
    const lo = log(r.min), span = log(r.max) - lo;
    const nice = (v: number): number => { const c = clamp(v); return clamp(roundTo(c, Math.max(r.step, bandStep(c)))); };
    return {
      toPos: (v) => (log(clamp(v)) - lo) / span,
      fromPos: (p) => nice(exp(lo + Math.min(1, Math.max(0, p)) * span)),
      step: (v, dir) => { const c = nice(v); let n = nice(c + dir * Math.max(r.step, bandStep(dir > 0 ? c : c * 0.999))); if (n === c) n = clamp(c + dir * r.step); return n; },
    };
  }
  const span = r.max - r.min || 1;
  const nice = (v: number): number => clamp(roundTo(clamp(v) - r.min, r.step) + r.min);
  return {
    toPos: (v) => (clamp(v) - r.min) / span,
    fromPos: (p) => nice(r.min + Math.min(1, Math.max(0, p)) * span),
    step: (v, dir) => nice(v + dir * r.step),
  };
}
