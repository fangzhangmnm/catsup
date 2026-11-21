// scripts/exact-math-measure.mts —— 数学小库量一遍：每次调用开了多少字节的堆、对原生同名函数慢几倍（第六刀之四一之三第 2 条、一之四第 3 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀之四）。不进 npm test；数只写进施工记录，不当判据。
// 跑法（约一两分钟）：node --expose-gc --max-semi-space-size=64 --min-semi-space-size=64 scripts/exact-math-measure.mts
// 堆：热身之后在循环里直接叫（每个函数各自一个循环 = 调用处只见过它一个，引擎能把它嵌进去），一千万次，分十段、每段前 gc 一次；堆用量的差加起来除以次数。
// 快慢：同一批输入，热身后各叫一百万次，取三轮里最快的一轮；常见范围和很大的输入分开。堆只在常见范围量（很大的输入那一列不量）。
import * as EM from "../lib/exact-math/index.ts";

const gc = (globalThis as { gc?: () => void }).gc;
if (!gc) throw new Error("run with --expose-gc");
const N = 4096;
let seed = 2026;
const r = (): number => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
const pm = (a: number): number => (r() * 2 - 1) * a;
type U = (x: number) => number;
type B = (x: number, y: number) => number;
const mag = (lo: number, hi: number): number => 10 ** (lo + r() * (hi - lo));
/** 每个函数：常见范围、很大的输入（没有「很大」这一说的写同一个）。二元的交回一对。 */
const UN: Record<string, [() => number, () => number]> = {
  sin: [() => pm(10), () => pm(1e300)], cos: [() => pm(10), () => pm(1e300)], tan: [() => pm(10), () => pm(1e300)],
  asin: [() => pm(1), () => (r() < 0.5 ? -1 : 1) * (1 - mag(-16, -2))], acos: [() => pm(1), () => (r() < 0.5 ? -1 : 1) * (1 - mag(-16, -2))],
  atan: [() => pm(10), () => pm(1e300)],
  exp: [() => pm(10), () => pm(700)], expm1: [() => pm(10), () => pm(700)],
  log: [() => r() * 10, () => mag(100, 308)], log2: [() => r() * 10, () => mag(100, 308)], log10: [() => r() * 10, () => mag(100, 308)], log1p: [() => r() * 10, () => mag(100, 308)],
  cbrt: [() => pm(1000), () => pm(1e300)],
  sinh: [() => pm(5), () => pm(700)], cosh: [() => pm(5), () => pm(700)], tanh: [() => pm(5), () => pm(30)],
  asinh: [() => pm(10), () => pm(1e300)], acosh: [() => 1 + r() * 9, () => mag(100, 308)], atanh: [() => pm(1), () => (r() < 0.5 ? -1 : 1) * (1 - mag(-16, -2))],
};
const BI: Record<string, [() => [number, number], () => [number, number]]> = {
  atan2: [() => [pm(10), pm(10)], () => [pm(1e300), pm(1e300)]],
  hypot: [() => [pm(10), pm(10)], () => [pm(1e300), pm(1e300)]],
  pow: [() => [r() * 10, pm(10)], () => [1 + pm(2 ** -30), pm(2 ** 40)]],
};
// 每个（函数, 哪一份）各开一个循环，调用处单态
const loopU = (): ((f: U, xs: Float64Array, n: number) => number) => new Function("f", "xs", "n", "let a = 0; for (let i = 0; i < n; i++) a += f(xs[i & 4095]); return a;") as (f: U, xs: Float64Array, n: number) => number;
const loopB = (): ((f: B, xs: Float64Array, ys: Float64Array, n: number) => number) => new Function("f", "xs", "ys", "n", "let a = 0; for (let i = 0; i < n; i++) { const j = i & 4095; a += f(xs[j], ys[j]); } return a;") as (f: B, xs: Float64Array, ys: Float64Array, n: number) => number;

function heapPerCall(run: (n: number) => number): number {
  run(1_000_000);   // 热身
  let total = 0, sink = 0;
  for (let k = 0; k < 10; k++) { gc(); const h0 = process.memoryUsage().heapUsed; sink += run(1_000_000); total += process.memoryUsage().heapUsed - h0; }
  if (sink === 12345.678) console.log("");
  return total / 10_000_000;
}
function nsPerCall(run: (n: number) => number): number {
  run(200_000);
  let best = Infinity;
  for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); run(1_000_000); best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6); }
  return best;
}
const rows: string[] = [];
const fmt = (x: number): string => (x !== x ? "没量" : Math.abs(x) < 0.05 ? "0" : x.toFixed(1));
for (const [name, gens] of Object.entries(UN)) {
  const ours = (EM as unknown as Record<string, U>)[name], nat = (Math as unknown as Record<string, U>)[name];
  const cells: string[] = [];
  for (const g of gens) {
    const xs = new Float64Array(N); for (let i = 0; i < N; i++) xs[i] = g();
    const lo = loopU(), ln = loopU(), lh = loopU();
    const bytes = cells.length ? NaN : heapPerCall((n) => lh(ours, xs, n));
    const a = nsPerCall((n) => lo(ours, xs, n)), b = nsPerCall((n) => ln(nat, xs, n));
    cells.push(`${a.toFixed(1)} / ${b.toFixed(1)} ns = ${(a / b).toFixed(2)}×，堆 ${fmt(bytes)} 字节/次`);
  }
  rows.push(`${name.padEnd(6)} 常见：${cells[0]} | 很大：${cells[1]}`); console.log(rows[rows.length - 1]);
}
for (const [name, gens] of Object.entries(BI)) {
  const ours = (EM as unknown as Record<string, B>)[name], nat = (Math as unknown as Record<string, B>)[name];
  const cells: string[] = [];
  for (const g of gens) {
    const xs = new Float64Array(N), ys = new Float64Array(N); for (let i = 0; i < N; i++) { const [x, y] = g(); xs[i] = x; ys[i] = y; }
    const lo = loopB(), ln = loopB(), lh = loopB();
    const bytes = cells.length ? NaN : heapPerCall((n) => lh(ours, xs, ys, n));
    const a = nsPerCall((n) => lo(ours, xs, ys, n)), b = nsPerCall((n) => ln(nat, xs, ys, n));
    cells.push(`${a.toFixed(1)} / ${b.toFixed(1)} ns = ${(a / b).toFixed(2)}×，堆 ${fmt(bytes)} 字节/次`);
  }
  rows.push(`${name.padEnd(6)} 常见：${cells[0]} | 很大：${cells[1]}`); console.log(rows[rows.length - 1]);
}
console.log(`Node ${process.version}；我们 / 原生；三轮最快的一轮`);
