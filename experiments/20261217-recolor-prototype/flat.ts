// experiments/20261217-recolor-prototype/flat.ts —— 平涂的画（赛璐璐、描线）：取平涂色，算每个 texel 是哪两种颜色、各占多少。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// 和贴图那一种（palette.ts：照颜色远近软归属）的区别：平涂的边是抗锯齿，边上的颜色是两侧颜色混出来的，照颜色远近会归到不相干的色块（头发和黑线混出来的灰紫 → 裙子）。
//   所以边上的 texel 只在旁边几格真有的颜色里挑两种来解。
import { lab, type V3, type Swatch } from "./palette.ts";
export const MAX_TONES = 24;
/** 认颜色的三个数（页面上能调）：noise = 和上下左右差几级以内算平整；near = OKLab 里多近算同一种颜色；least = 占平整处的百分之几以下就不要了。 */
export interface FlatParams { noise: number; near: number; least: number }
export const FLAT_DEFAULTS: FlatParams = { noise: 5, near: 0.018, least: 0.06 };
export interface Flat { readonly swatches: Swatch[]; /** 每个 texel 四个字节：色块 a、色块 b、a 占多少（0–255）、255。 */ readonly own: Uint8Array; /** 两种色块直接混在一起（中间没有线）的 texel 有几个，n × n。 */ readonly contact: Float64Array }
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function flatTones(px: Uint8ClampedArray, w: number, h: number, q: FlatParams = FLAT_DEFAULTS): Flat {
  const n = w * h, inside = new Uint8Array(n), bins = new Map<number, number[]>();   // 格 → [几个, r, g, b 的和]
  let total = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (px[i * 4 + 3]! < 250) continue; let flat = true;
    for (const k of [i - 1, i + 1, i - w, i + w]) for (let c = 0; c < 4; c++) if (Math.abs(px[k * 4 + c]! - px[i * 4 + c]!) > q.noise) flat = false;
    if (!flat) continue; inside[i] = 1; total++;
    const key = (px[i * 4]! >> 2 << 12) | (px[i * 4 + 1]! >> 2 << 6) | (px[i * 4 + 2]! >> 2), b = bins.get(key) ?? [0, 0, 0, 0]; b[0]!++; for (let c = 0; c < 3; c++) b[c + 1]! += px[i * 4 + c]!; bins.set(key, b);
  }
  // 从最多的颜色开始拿，近的并进来；占得太少的不算平涂色
  let rest = [...bins.values()].map((b) => ({ n: b[0]!, rgb: [b[1]! / b[0]!, b[2]! / b[0]!, b[3]! / b[0]!] as V3 })).map((b) => ({ ...b, lab: lab(...b.rgb) }));
  const tones: { rgb: V3; lab: V3; n: number }[] = [];
  while (rest.length && tones.length < MAX_TONES) {
    const top = rest.reduce((a, b) => { const near = (q: typeof a) => q.n; return near(b) > near(a) ? b : a; }), body = rest.filter((b) => dist(b.lab, top.lab) < q.near).reduce((a, b) => a + b.n, 0),
      mine = rest.filter((b) => { const d = dist(b.lab, top.lab); return d < q.near || d < q.near * 2.2 && b.n < body * 0.01; }), sum = mine.reduce((a, b) => a + b.n, 0);
    const gone = new Set(mine); rest = rest.filter((b) => !gone.has(b));   // 很近又很少的 = 同一种颜色的零头；很近但自己就有一大片的（白和肤色）各算各的
    if (sum < total * q.least / 100) { if (top.n < total * q.least / 300) break; continue; }
    tones.push({ rgb: top.rgb, lab: top.lab, n: sum });
  }
  const black = tones.findIndex((t) => t.lab[0] < 0.2); if (black < 0) tones.push({ rgb: [0, 0, 0], lab: [0, 0, 0], n: 1 });
  const ink = black < 0 ? tones.length - 1 : black, T = tones.length, near = (i: number) => { const l = lab(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!); let m = 0, best = 9; for (let k = 0; k < T; k++) { const d = dist(l, tones[k]!.lab); if (d < best) { best = d; m = k; } } return best < 0.04 ? m : -1; };
  const sure = new Int8Array(n).fill(-1); for (let i = 0; i < n; i++) if (inside[i]) sure[i] = near(i);
  // 没有线、又不是同一种色相的两种颜色混在一起，要比有线的难（不然头发的过渡色会被解成「火焰和深紫各一半」）
  const kin = (a: number, b: number) => { if (a === ink || b === ink) return true; const p = tones[a]!.lab, q = tones[b]!.lab, d = Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1]); return Math.min(Math.hypot(p[1], p[2]), Math.hypot(q[1], q[2])) < 0.015 || Math.cos(d) > 0.9; };
  const ring = new Uint8Array(T), own = new Uint8Array(n * 4), contact = new Float64Array(T * T), seen = new Int32Array(T);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!px[i * 4 + 3]) { own.set([ink, ink, 255, 255], i * 4); continue; }
    if (sure[i]! >= 0) { own.set([sure[i]!, sure[i]!, 255, 255], i * 4); continue; }
    const cand = [ink]; seen[ink] = i + 1; ring[ink] = 1;
    for (let r = 1; r <= 5 && cand.length < (r > 3 ? 2 : 6); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = sure[Y * w + X]!; if (k >= 0 && seen[k] !== i + 1) { seen[k] = i + 1; ring[k] = r; cand.push(k); } }
    { const k = near(i); if (k >= 0 && seen[k] !== i + 1) { ring[k] = 4; cand.push(k); } }   // 很细的一缕：旁边没有一格确定是它，照颜色最近的也算一个候选
    const c = [px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!]; let best = Infinity, A = ink, B = ink, tt = 1;
    for (let p = 0; p < cand.length; p++) for (let q = p; q < cand.length; q++) {
      const a = tones[cand[p]!]!.rgb, b = tones[cand[q]!]!.rgb; let up = 0, dn = 0; for (let k = 0; k < 3; k++) { up += (c[k]! - b[k]!) * (a[k]! - b[k]!); dn += (a[k]! - b[k]!) ** 2; }
      const t = dn ? Math.min(1, Math.max(0, up / dn)) : 1; let e = (p === q ? 0 : kin(cand[p]!, cand[q]!) ? 6 : 90) + 6 * (ring[cand[p]!]! + ring[cand[q]!]! - 2); for (let k = 0; k < 3; k++) e += (c[k]! - a[k]! * t - b[k]! * (1 - t)) ** 2;
      if (e < best) { best = e; A = cand[p]!; B = cand[q]!; tt = t; }
    }
    own.set([A, B, Math.round(tt * 255), 255], i * 4); if (A !== B && tt > 0.15 && tt < 0.85) { contact[A * T + B]!++; contact[B * T + A]!++; }
  }
  return { swatches: tones.map((t) => ({ feat: t.lab, center: t.lab, share: t.n / total })), own, contact };
}
