// scripts/exact-math-measure.mts —— 数学小库量一遍：每次调用开了多少字节的堆、对原生同名函数慢几倍（第六刀之四一之三第 2 条、一之四第 3 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀之四）。不进 npm test；数只写进施工记录，不当判据。
// 跑法（约两分钟）：node --expose-gc --max-semi-space-size=64 --min-semi-space-size=64 scripts/exact-math-measure.mts [exact|native|direct]
//   exact / native = 走口 src/utilities/exact-math/index.ts，加载前把 globalThis.EXACT_MATH_SOURCE 设成它；direct = 直接叫 exact.ts（核对走口和不走口一样）。不给 = exact。
// 第六刀之五改的量法：热身改成把整个循环函数叫四百次（以前只叫一次长循环，循环要到量的那一段里才换到最高一档，前后两种代码混在一起，量出 cos 6 这种比一个盒子还小的数）；
//   量的时候一段十万次、一百段，每段前 gc 一次，同时数小收垃圾的次数（不是 0 就说明这一段里引擎自己收过、少算了，列里会写出来）。
// 堆：热身之后在循环里直接叫（每个函数各自一个循环 = 调用处只见过它一个，引擎能把它嵌进去），一千万次，分十段、每段前 gc 一次；堆用量的差加起来除以次数。
// 快慢：同一批输入，热身后各叫一百万次，取三轮里最快的一轮；常见范围和很大的输入分开。堆只在常见范围量（很大的输入那一列不量）。
const which = process.argv[2] ?? "exact";
if (!["exact", "native", "direct"].includes(which)) throw new Error(`exact | native | direct, got ${which}`);
if (which !== "direct") (globalThis as { EXACT_MATH_SOURCE?: string }).EXACT_MATH_SOURCE = which;
const EM = (which === "direct" ? await import("../src/utilities/exact-math/exact.ts") : await import("../src/utilities/exact-math/index.ts")) as unknown as Record<string, unknown>;
const { PerformanceObserver } = await import("node:perf_hooks");
const minorAt: number[] = [];   // 每次小收垃圾的开始时刻（观察者是异步交来的，所以先记下来，印那一行之前再数）
new PerformanceObserver((l) => { for (const e of l.getEntries()) if ((e as { detail?: { kind?: number } }).detail?.kind === 1) minorAt.push(e.startTime); }).observe({ entryTypes: ["gc"] });
let win: [number, number] = [0, 0];
async function minorsInWindow(): Promise<number> { await new Promise((r) => setTimeout(r, 20)); return minorAt.filter((t) => t >= win[0] && t <= win[1]).length; }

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
// 每个（函数, 哪一份）各开一个循环，调用处单态。源码末尾带一句各不相同的注释：源码一样的话引擎的编译缓存会让这些循环共用一份函数信息，
//   调用 f 的那一处就见过好几个函数、不再单态、不嵌了（第六刀之五查出来的：以前同一跑里排第一个的函数最省，后面的原生 cos 也装盒 32 字节）。
let loopNo = 0;
const loopU = (): ((f: U, xs: Float64Array, n: number) => number) => new Function("f", "xs", "n", `let a = 0; for (let i = 0; i < n; i++) a += f(xs[i & 4095]); return a; // ${++loopNo}`) as (f: U, xs: Float64Array, n: number) => number;
const loopB = (): ((f: B, xs: Float64Array, ys: Float64Array, n: number) => number) => new Function("f", "xs", "ys", "n", `let a = 0; for (let i = 0; i < n; i++) { const j = i & 4095; a += f(xs[j], ys[j]); } return a; // ${++loopNo}`) as (f: B, xs: Float64Array, ys: Float64Array, n: number) => number;

function heapPerCall(run: (n: number) => number): number {
  for (let w = 0; w < 400; w++) run(10_000);   // 热身：整个循环函数叫很多次，让它整个进最高一档
  let total = 0, sink = 0;
  const t0 = performance.now();
  for (let k = 0; k < 100; k++) { gc(); const h0 = process.memoryUsage().heapUsed; sink += run(100_000); total += process.memoryUsage().heapUsed - h0; }
  win = [t0, performance.now()];
  if (sink === 12345.678) console.log("");
  return total / 10_000_000;
}
function nsPerCall(run: (n: number) => number): number {
  for (let w = 0; w < 100; w++) run(10_000);
  let best = Infinity;
  for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); run(1_000_000); best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6); }
  return best;
}
const rows: string[] = [];
const fmt = (x: number): string => (x !== x ? "没量" : Math.abs(x) < 0.05 ? "0" : x.toFixed(1));
for (const [name, gens] of Object.entries(UN)) {
  const ours = (EM as Record<string, U>)[name], nat = (Math as unknown as Record<string, U>)[name];
  const cells: string[] = [];
  for (const g of gens) {
    const xs = new Float64Array(N); for (let i = 0; i < N; i++) xs[i] = g();
    const lo = loopU(), ln = loopU(), lh = loopU();
    const bytes = cells.length ? NaN : heapPerCall((n) => lh(ours, xs, n));
    const minor = cells.length ? 0 : await minorsInWindow();
    const a = nsPerCall((n) => lo(ours, xs, n)), b = nsPerCall((n) => ln(nat, xs, n));
    cells.push(`${a.toFixed(1)} / ${b.toFixed(1)} ns = ${(a / b).toFixed(2)}×，堆 ${fmt(bytes)} 字节/次${minor ? `（小收垃圾 ${minor} 次，少算了）` : ""}`);
  }
  rows.push(`${name.padEnd(6)} 常见：${cells[0]} | 很大：${cells[1]}`); console.log(rows[rows.length - 1]);
}
for (const [name, gens] of Object.entries(BI)) {
  const ours = (EM as Record<string, B>)[name], nat = (Math as unknown as Record<string, B>)[name];
  const cells: string[] = [];
  for (const g of gens) {
    const xs = new Float64Array(N), ys = new Float64Array(N); for (let i = 0; i < N; i++) { const [x, y] = g(); xs[i] = x; ys[i] = y; }
    const lo = loopB(), ln = loopB(), lh = loopB();
    const bytes = cells.length ? NaN : heapPerCall((n) => lh(ours, xs, ys, n));
    const minor = cells.length ? 0 : await minorsInWindow();
    const a = nsPerCall((n) => lo(ours, xs, ys, n)), b = nsPerCall((n) => ln(nat, xs, ys, n));
    cells.push(`${a.toFixed(1)} / ${b.toFixed(1)} ns = ${(a / b).toFixed(2)}×，堆 ${fmt(bytes)} 字节/次${minor ? `（小收垃圾 ${minor} 次，少算了）` : ""}`);
  }
  rows.push(`${name.padEnd(6)} 常见：${cells[0]} | 很大：${cells[1]}`); console.log(rows[rows.length - 1]);
}
console.log(`Node ${process.version}；${which} / 原生 Math；三轮最快的一轮`);
