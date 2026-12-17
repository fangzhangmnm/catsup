// experiments/20261217-recolor-prototype/balance.ts —— 色彩平衡：暗、中、亮在哪由三个把手定。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// user 12-17：「是不是因为二次元一直都是在比较高的明度工作，所以色彩平衡它没有好好的 normalize」「给个直方图，让用户可以设置这个暗部、中间、亮部到底是什么意思」「打开的时候自动摆好，同意」。
// 只看一个颜色自己，不认识选区、图层、色组；给谁用由叫的人定。以后进画画内核要 user 批。
//
// 公式（x = 这个颜色的 OKLab 明度 L；d < m < l = 三个把手）：
//   权重  s(u) = 3u² − 2u³；x ≤ d：(1,0,0)；d…m：u = (x−d)/(m−d)，(1−s, s, 0)；m…l：u = (x−m)/(l−m)，(0, 1−s, s)；x ≥ l：(0,0,1)。三个加起来永远是 1。
//   偏移  一个区三根滑条 (r, g, b)，−100…100：o = (r·A_R + g·A_G + b·A_B) / 100，A_R = 中灰 #808080 的红通道加 64 之后 OKLab 的 (a, b) 挪了多少。所以拉满 = 和老公式在中灰上一样重。
//   结果  勾着「保留明度」：L 不动，(a, b) += 权重₁·o暗 + 权重₂·o中 + 权重₃·o亮。出了 sRGB = 朝 (L 0.5, 没颜色) 那一点收回来：饱和度和明度各让一点。不勾：直接加在 RGB 三个通道上，拉满 = 64 级，超了夹掉。
// 老公式（画画内核 color-balance-kernel.ts 现在的）：y = sRGB 的亮度；权重 = 中心钉死在 0、0.5、1 的三个高斯 exp(−(y−c)²/0.125)，加起来不是 1；直接加在 RGB 三个通道上，拉满 = 64 级。
import { lab, type V3 } from "./palette.ts";
import { enc, inGamut, toLin } from "./gamut.ts";

/** v = 暗 r g b、中 r g b、亮 r g b；at = 三个把手：挂上去那一刻照当时的颜色自动摆一次（autoAt），之后只有人动它（user 12-17：「只有挂上去的时候，你根据算出来的自动摆一下」）。 */
export interface Balance { v: number[]; at: V3; /** 保留明度（Photoshop 的 Preserve Luminosity，缺省开） */ keep: boolean; /** 用画画内核现在的老公式 */ old: boolean }
export const noBalance = (at: V3): Balance => ({ v: Array(9).fill(0), at, keep: true, old: false });
export const balanceTouched = (b: Balance) => b.v.some((x) => x !== 0);

export function weights(x: number, [d, m, l]: V3): V3 {
  const s = (u: number) => u * u * (3 - 2 * u);
  if (x <= d) return [1, 0, 0]; if (x >= l) return [0, 0, 1];
  if (x < m) { const k = s((x - d) / (m - d)); return [1 - k, k, 0]; }
  const k = s((x - m) / (l - m)); return [0, 1 - k, k];
}
export const oldWeights = (y: number): V3 => [0, 0.5, 1].map((c) => Math.exp(-((y - c) ** 2) / 0.125)) as V3;
const grey = lab(128, 128, 128), AXES = ([[192, 128, 128], [128, 192, 128], [128, 128, 192]] as V3[]).map((c) => { const p = lab(...c); return [p[1] - grey[1], p[2] - grey[2]] as const; });

function pull(l: V3): V3 {
  if (inGamut(toLin(...l))) return l; let lo = 0, hi = 1; const at = (t: number): V3 => [0.5 + (l[0] - 0.5) * t, l[1] * t, l[2] * t];
  for (let i = 0; i < 12; i++) { const t = (lo + hi) / 2; if (inGamut(toLin(...at(t)))) lo = t; else hi = t; } return at(lo);
}
/** OKLab 进、OKLab 出。 */
export function balancer(b: Balance): (l: V3) => V3 {
  if (!balanceTouched(b)) return (l) => l; const { v, at } = b;
  // 不保留明度 = 照老公式那样直接加在三个通道上，只是权重换成新的
  if (!b.keep) return (l) => { const w = weights(l[0], at), c = toLin(...l).map((x) => enc(x) * 255); return lab(...(c.map((x, k) => Math.min(255, Math.max(0, x + (v[k]! * w[0] + v[3 + k]! * w[1] + v[6 + k]! * w[2]) / 100 * 64))) as V3)); };
  const o = [0, 1, 2].map((z) => [0, 1].map((i) => AXES.reduce((sum, a, k) => sum + v[z * 3 + k]! * a[i]! / 100, 0)));
  return (l) => { const w = weights(l[0], at); return pull([l[0], l[1] + w[0] * o[0]![0]! + w[1] * o[1]![0]! + w[2] * o[2]![0]!, l[2] + w[0] * o[0]![1]! + w[1] * o[1]![1]! + w[2] * o[2]![1]!]); };
}

// ---- 颜色分级（Color Grading，名字照 Lightroom / Camera Raw）：全局、阴影、中间调、高光四个色轮（user 12-17 点头的；结构同达芬奇的调色轮、Lightroom 的颜色分级）----
// 每个轮子四个数：x、y = 往哪个颜色偏、偏多少（圆盘里的一点，−1…1，方向 = OKLab 的色相）；light、sat −100…100。w = 上面那三份权重：
//   染色  o = o全 + w₁·o暗 + w₂·o中 + w₃·o亮，o = (x, y)·WHEEL_REACH
//   饱和  k = (1 + sat全/100) · (1 + (w₁·sat暗 + w₂·sat中 + w₃·sat亮)/100)
//   明度  ΔL = (light全 + w₁·light暗 + w₂·light中 + w₃·light亮)/100 · LIGHT_REACH
//   结果  L' = L + ΔL，(a, b)' = k·(a, b) + o；出了 sRGB 照上面那样收回来。权重照吃进来的明度算，不照调完的算。
export interface Wheel { x: number; y: number; light: number; sat: number }
export interface Wheels { z: [Wheel, Wheel, Wheel, Wheel]; at: V3 }
export const WHEEL_REACH = 0.14, LIGHT_REACH = 0.35;
const still = (): Wheel => ({ x: 0, y: 0, light: 0, sat: 0 });
export const noWheels = (at: V3): Wheels => ({ z: [still(), still(), still(), still()], at });
export const wheelsTouched = (w: Wheels) => w.z.some((q) => q.x !== 0 || q.y !== 0 || q.light !== 0 || q.sat !== 0);
export function wheeler(q: Wheels): (l: V3) => V3 {
  const { at } = q, [all, ...z] = q.z; return (l) => { const w = weights(l[0], at), mix = (f: (x: Wheel) => number) => z.reduce((s, x, i) => s + w[i]! * f(x), 0), k = (1 + all.sat / 100) * (1 + mix((x) => x.sat) / 100);
    return pull([Math.min(1, Math.max(0, l[0] + (all.light + mix((x) => x.light)) / 100 * LIGHT_REACH)), l[1] * k + (all.x + mix((x) => x.x)) * WHEEL_REACH, l[2] * k + (all.y + mix((x) => x.y)) * WHEEL_REACH]); };
}

/** 一堆颜色，各有多少个。 */
export interface Cell { readonly tone: number; readonly n: number; readonly rgb: V3 }
/** 把手自动摆在哪：照这堆颜色真有的明暗。最暗的 5%、一半、最亮的 5%；中间那个不贴着两头；几乎只有一种明暗 = 两边各留一段。 */
export function autoAt(cells: readonly { n: number; lab: V3 }[]): V3 {
  const s = [...cells].sort((a, b) => a.lab[0] - b.lab[0]), all = s.reduce((a, c) => a + c.n, 0); if (!all) return [0.25, 0.5, 0.75];
  const q = (p: number) => { let k = 0; for (const c of s) { k += c.n; if (k >= all * p) return c.lab[0]; } return s.at(-1)!.lab[0]; };
  let d = q(0.05), l = q(0.95); const mid = q(0.5); if (l - d < 0.08) { d = Math.max(0, mid - 0.1); l = Math.min(1, mid + 0.1); }
  return [d, Math.min(l - (l - d) * 0.25, Math.max(d + (l - d) * 0.25, mid)), l];
}
