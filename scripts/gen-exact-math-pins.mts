// scripts/gen-exact-math-pins.mts —— 生成 test/fixtures/exact-math/pins.json（弥补刀第三段第 18 条：钉住每个做了的函数的输入、结果的二进制位）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。先过第 17 条（和原生比、差不超过一个最小刻度）再跑这个；只在有意改算法时重跑，并在施工记录里写为什么。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as EM from "../src/utilities/exact-math/exact.ts";   // 钉位、和原生比：直接对着实现（口在 index.ts）
const b = new Float64Array(1), u = new BigUint64Array(b.buffer);
const bits = (x: number): string => { b[0] = x; return u[0].toString(16).padStart(16, "0"); };
const fromBits = (h: bigint): number => { u[0] = h; return b[0]; };
const next = (x: number, k: number): number => { b[0] = x; u[0] = u[0] + BigInt(k); return b[0]; };
const inputs: number[] = [0, -0, 5e-324, -5e-324, 1e-300, -1e-300, 2 ** -27, -(2 ** -27), next(2 ** -27, -1), next(2 ** -27, 1), 1e-8, 0.3, -0.3, 0.78125, 0.5, 1, -1, 2, 3, 10, -10, 100, 1e5, -1e5, 823550, 1e6, -1e6, 1.6e6, 1.7e6, -1.7e6, 1e7, 1e10, 1e15, 2 ** 52, 2 ** 53, 1e100, 1e300, -1e300, Number.MAX_VALUE, -Number.MAX_VALUE, fromBits(0x3fe921fb54442d18n)];
for (let k = -40; k <= 40; k++) { const x = (k * Math.PI) / 2; inputs.push(x, next(x, 1), next(x, -1)); }
for (let k = 1; k <= 8; k++) { const x = (k * Math.PI) / 4; inputs.push(x, -x); }
let s = 20261121; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
for (let k = 0; k < 60; k++) inputs.push((r() * 2 - 1) * 10 ** Math.floor(r() * 7));
const DONE = ["sin", "cos"] as const;
const out: Record<string, string[][]> = {};
for (const name of DONE) out[name] = inputs.map((x) => [bits(x), bits((EM as Record<string, (x: number) => number>)[name](x))]);
// asin：定义域里的一批（边上、0.5、0.975 两边、很小的、写死种子的随机）+ 定义域外几个
const ain: number[] = [0, -0, 5e-324, -5e-324, 1e-300, 2 ** -27, next(2 ** -27, -1), 1e-8, 0.25, 0.5, next(0.5, -1), -0.5, 0.75, 0.975, next(0.975, 1), -0.975, 0.99, 0.999999, next(1, -1), next(-1, 1), 1, -1, next(1, 1), 2, -2, Infinity, -Infinity, NaN];
for (let k = 0; k < 200; k++) ain.push(k % 2 ? r() * 2 - 1 : (1 - r() * 0.05) * (k % 4 ? 1 : -1));
out.asin = ain.map((x) => [bits(x), bits(EM.asin(x))]);
out.acos = [...ain, 1e-17, -1e-17, 2 ** -57].map((x) => [bits(x), bits(EM.acos(x))]);
// atan：分段的边两侧 + 很小 / 很大 / 特殊值 + 写死种子的随机
const tin: number[] = [0, -0, 5e-324, 2 ** -29, next(2 ** -29, -1), 1e-8, 0.4375, next(0.4375, -1), 0.6875, next(0.6875, -1), 1, -1, 1.1875, next(1.1875, -1), 2.4375, next(2.4375, -1), 10, -10, 2 ** 66, next(2 ** 66, -1), 1e300, -1e300, Infinity, -Infinity, NaN];
for (let k = 0; k < 200; k++) tin.push(k % 2 ? (r() * 2 - 1) * 3 : (r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20));
out.atan = tin.map((x) => [bits(x), bits(EM.atan(x))]);
// atan2：两个输入 [y, x, 结果]。特殊值两两配 + 象限边上 + 写死种子的随机
const SP = [0, -0, 5e-324, -5e-324, 1e-300, -1e-300, 1, -1, 2, -2, 1e300, -1e300, Infinity, -Infinity, NaN, 0.5, -0.5];
const pairs: [number, number][] = [];
for (const y of SP) for (const x of SP) pairs.push([y, x]);
for (let k = 0; k < 120; k++) pairs.push([(r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20), (r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20)]);
out.atan2 = pairs.map(([y, x]) => [bits(y), bits(x), bits(EM.atan2(y, x))]);
// tan（第六刀之四）：同 sin、cos 那一批（含四分之一圈整数倍两侧）
out.tan = inputs.map((x) => [bits(x), bits(EM.tan(x))]);
// exp（第六刀之四）：分段的边（ln2/2、1.5·ln2、2^-28）两侧 + 上溢 / 下溢门槛两侧 + 次正规的结果 + 特殊值 + 写死种子的随机
const ein: number[] = [0, -0, 5e-324, -5e-324, 1e-300, 2 ** -28, next(2 ** -28, -1), -(2 ** -28), 1e-9, 0.34657359027997264, next(0.34657359027997264, 1), -0.34657359027997264, 1.0397207708399179, next(1.0397207708399179, 1), -1.0397207708399179, 0.5, 1, -1, 2, 10, -10, 100, -100, 700, -700, 708, -708, -708.5, -710, -720, -740, -745, 709.782712893384, next(709.782712893384, 1), next(709.782712893384, -1), -745.1332191019411, next(-745.1332191019411, 1), -745.1332191019412, 1e300, -1e300, Infinity, -Infinity, NaN];
for (let k = 0; k < 200; k++) ein.push((r() * 2 - 1) * [1, 10, 100, 750][k % 4]);
out.exp = ein.map((x) => [bits(x), bits(EM.exp(x))]);
// log（第六刀之四）：1 两侧、贴近 1 的分支边（±2^-20）、归一的边 sqrt(2)、2 的整数次幂、次正规、定义域外 + 写死种子的随机
const lin: number[] = [0, -0, 5e-324, 1e-310, 2 ** -1022, next(2 ** -1022, -1), 1e-300, 1e-8, 0.5, 1, next(1, 1), next(1, -1), 1 + 2 ** -20, 1 - 2 ** -20, 1 + 2 ** -21, Math.SQRT2, next(Math.SQRT2, 1), next(Math.SQRT2, -1), Math.SQRT1_2, 2, 3, 4, 10, 100, 1e10, 1e100, 1e300, Number.MAX_VALUE, 2.718281828459045, -1, -1e-300, -Infinity, Infinity, NaN];
for (let k = -1074; k <= 1023; k += 37) lin.push(2 ** k);
for (let k = 0; k < 200; k++) lin.push(k % 2 ? r() * 4 : r() * 10 ** (Math.floor(r() * 628) - 320));
out.log = lin.map((x) => [bits(x), bits(EM.log(x))]);
// hypot（第六刀之四）：两个参数 [x, y, 结果] + 三个参数 [x, y, z, 结果]。特殊值两两配 + 很大 / 很小（不许提前溢出、下溢）+ 写死种子的随机
const HS = [0, -0, 5e-324, 1e-310, 1e-300, 1, -1, 3, 4, 1e300, -1e300, Number.MAX_VALUE, Infinity, -Infinity, NaN];
const hyp: string[][] = [];
for (const x of HS) for (const y of HS) hyp.push([bits(x), bits(y), bits(EM.hypot(x, y))]);
for (const [x, y] of [[3e200, 4e200], [3e-200, 4e-200], [3e-310, 4e-310], [1e308, 1e308], [1e-320, 1e300], [1, 2 ** -60], [1, 2 ** -27]]) hyp.push([bits(x), bits(y), bits(EM.hypot(x, y))]);
for (let k = 0; k < 120; k++) { const x = (r() * 2 - 1) * 10 ** (Math.floor(r() * 640) - 320), y = (r() * 2 - 1) * 10 ** (Math.floor(r() * 640) - 320); hyp.push([bits(x), bits(y), bits(EM.hypot(x, y))]); }
for (const [x, y, z] of [[3, 4, 12], [1e308, 1e308, 1e308], [1e-310, 1e-310, 1e-310], [1, 1, 1], [Infinity, NaN, 1], [NaN, 0, 0], [0, -0, -0]]) hyp.push([bits(x), bits(y), bits(z), bits(EM.hypot(x, y, z))]);
for (let k = 0; k < 120; k++) { const m = 10 ** (Math.floor(r() * 600) - 300); const x = (r() * 2 - 1) * m, y = (r() * 2 - 1) * m, z = (r() * 2 - 1) * m; hyp.push([bits(x), bits(y), bits(z), bits(EM.hypot(x, y, z))]); }
out.hypot = hyp;
{ // 第六刀之四：log2（自己的随机数序列，不挤动别人）
  let w = 40000; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 4 === 0 ? 1 + (q() * 2 - 1) * 1e-6 : k % 4 === 1 ? q() * 4 : q() * 10 ** (Math.floor(q() * 628) - 320));
  const xs = [...SP, 2 ** -1074, 2 ** -1022, next(2 ** -1022, -1), 0.25, 8, 1024, 2 ** 1023, next(1, 1), next(1, -1), 1 + 2 ** -20, 3, 10, Math.SQRT2, next(Math.SQRT2, 1), Number.MAX_VALUE, -8]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.log2 = xs.map((x) => [bits(x), bits(EM.log2(x))]);
}
{ // 第六刀之四：log10（自己的随机数序列，不挤动别人）
  let w = 40001; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 4 === 0 ? 1 + (q() * 2 - 1) * 1e-6 : k % 4 === 1 ? q() * 20 : q() * 10 ** (Math.floor(q() * 628) - 320));
  const xs = [...SP, 1e-310, 1e-300, 1e-5, 0.1, 10, 100, 1e5, 1e15, 1e22, 1e23, 1e300, next(1, 1), next(1, -1), 3, 7, Number.MAX_VALUE, -10]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.log10 = xs.map((x) => [bits(x), bits(EM.log10(x))]);
}
{ // 第六刀之四：cbrt（自己的随机数序列，不挤动别人）
  let w = 40002; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q) => (q() * 2 - 1) * 10 ** (Math.floor(q() * 628) - 320);
  const xs = [...SP, 8, -8, 27, -27, 64, 1e-310, -1e-310, 2 ** -1074, 1e-300, 3, 0.001, 1e300, Number.MAX_VALUE, -Number.MAX_VALUE, 1728, 9.261e18]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.cbrt = xs.map((x) => [bits(x), bits(EM.cbrt(x))]);
}
{ // 第六刀之四：expm1（自己的随机数序列，不挤动别人）
  let w = 40003; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : (q() * 2 - 1) * [1, 10, 50, 750][k % 4]);
  const xs = [...SP, 1e-17, 2 ** -54, 0.34657359027997264, next(0.34657359027997264, 1), 1.0397207708399179, -0.25, -0.26, 56 * Math.LN2, -56 * Math.LN2, -38, 20, 40, 709.78, 709.7827128933840, 709.79, -745]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.expm1 = xs.map((x) => [bits(x), bits(EM.expm1(x))]);
}
{ // 第六刀之四：log1p（自己的随机数序列，不挤动别人）
  let w = 40004; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : k % 3 === 1 ? q() * 2 - 1 : q() * 10 ** (Math.floor(q() * 311) - 3));
  const xs = [...SP, 1e-17, 2 ** -29, -(2 ** -29), 0.41422, 0.4142, -0.2929, -0.29289, 2 ** -20, -0.999999, next(-1, 1), 1e10, 2 ** 53, 9.007199254740992e15, 1e300, Number.MAX_VALUE, -1.5]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.log1p = xs.map((x) => [bits(x), bits(EM.log1p(x))]);
}
{ // 第六刀之四：sinh（自己的随机数序列，不挤动别人）
  let w = 40005; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : (q() * 2 - 1) * [1, 5, 25, 715][k % 4]);
  const xs = [...SP, 2 ** -28, next(2 ** -28, -1), 0.9999, 1, 21.99, 22, 709.78, 709.7822265625, 710, 710.4758600739439, next(710.4758600739439, 1), -710.4758600739439, 711, 1e-20, -5, 0.3]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.sinh = xs.map((x) => [bits(x), bits(EM.sinh(x))]);
}
{ // 第六刀之四：cosh（自己的随机数序列，不挤动别人）
  let w = 40006; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : (q() * 2 - 1) * [1, 5, 25, 715][k % 4]);
  const xs = [...SP, 2 ** -55, 0.3465, 0.3466, 0.34657359027997264, 21.99, 22, 709.78, 709.7822265625, 710, 710.4758600739439, next(710.4758600739439, 1), -710.4758600739439, 711, 1e-20, -5, 0.3]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.cosh = xs.map((x) => [bits(x), bits(EM.cosh(x))]);
}
{ // 第六刀之四：tanh（自己的随机数序列，不挤动别人）
  let w = 40007; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : (q() * 2 - 1) * [0.5, 2, 10, 25][k % 4]);
  const xs = [...SP, 2 ** -28, next(2 ** -28, -1), 0.5, 0.9999, 1, next(1, -1), 21.99, 22, 1e-20, -3, 19.06, 1e10, -1e10, 0.3, 2 ** -55, 5]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.tanh = xs.map((x) => [bits(x), bits(EM.tanh(x))]);
}
{ // 第六刀之四：asinh（自己的随机数序列，不挤动别人）
  let w = 40008; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q) => (q() * 2 - 1) * 10 ** (Math.floor(q() * 328) - 20);
  const xs = [...SP, 2 ** -28, next(2 ** -28, -1), 2, next(2, 1), 2 ** 28, next(2 ** 28, 1), 1e-20, 0.5, -0.5, 3, -3, 1e10, 1e308, Number.MAX_VALUE, -Number.MAX_VALUE, 1e-310]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.asinh = xs.map((x) => [bits(x), bits(EM.asinh(x))]);
}
{ // 第六刀之四：acosh（自己的随机数序列，不挤动别人）
  let w = 40009; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? 1 + q() * 10 ** (Math.floor(q() * 15) - 15) : 1 + q() * 10 ** (Math.floor(q() * 310) - 2));
  const xs = [...SP, next(1, 1), 1 + 2 ** -40, 1.5, 2, next(2, 1), 3, 10, 2 ** 28, next(2 ** 28, 1), 1e10, 1e300, Number.MAX_VALUE, 0.9999, next(1, -1), -2, 0.5]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.acosh = xs.map((x) => [bits(x), bits(EM.acosh(x))]);
}
{ // 第六刀之四：atanh（自己的随机数序列，不挤动别人）
  let w = 40010; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32); const g = (q, k) => (k % 3 === 0 ? (q() * 2 - 1) * 10 ** (Math.floor(q() * 20) - 20) : k % 3 === 1 ? q() * 2 - 1 : (q() < 0.5 ? -1 : 1) * (1 - q() * 10 ** (Math.floor(q() * 15) - 16)));
  const xs = [...SP, 2 ** -28, next(2 ** -28, -1), 0.25, 0.4999, 0.5, next(0.5, -1), 0.9, 0.99, next(1, -1), next(-1, 1), -0.5, 1e-20, 1.0000001, -1.5, 1e-310, 0.3]; for (let k = 0; k < 150; k++) xs.push(g(q, k));
  out.atanh = xs.map((x) => [bits(x), bits(EM.atanh(x))]);
}
{ // 第六刀之四：pow（自己的随机数序列，不挤动别人）
  let w = 40011; const q = () => ((w = (w * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const pw: string[][] = [];
  const PS = [...SP, 3, -3, 1.5, 0.25, 10, 2 ** 31 + 0.5, 2 ** 62, 2 ** 65, 1.0000000000000002, 0.9999999999999999];
  for (const x of PS) for (const y of PS) pw.push([bits(x), bits(y), bits(EM.pow(x, y))]);
  for (const [x, y] of [[1.000000207324505, -2334103584.289551], [0.9999998818745613, -4169268608.0932617], [1.0000000000012639, 277561728740.5236], [2, 1023], [2, -1074], [2, 1024], [10, 308], [10, -323], [-2, 3], [-2, 0.5], [-8, 1 / 3]]) pw.push([bits(x), bits(y), bits(EM.pow(x, y))]);
  for (let k = 0; k < 150; k++) { const m = k % 3; const x = m === 0 ? q() * 10 ** (Math.floor(q() * 40) - 20) : m === 1 ? 1 + (q() * 2 - 1) * 2 ** -(20 + q() * 32) : -Math.floor(q() * 30); const y = m === 0 ? (q() * 2 - 1) * 20 : m === 1 ? (q() * 2 - 1) * 2 ** (31 + q() * 20) : Math.floor((q() * 2 - 1) * 30); pw.push([bits(x), bits(y), bits(EM.pow(x, y))]); }
  out.pow = pw;
}
// 已经钉过的函数原样留着，只给新函数加：所有函数共用一个随机数序列，前面加了函数会挤动后面的随机输入（弥补刀第三段查出 atan2 被这样重写过一次）。
// 有意改了某个函数的算法、要重钉它：带 --repin=<函数名>。
const PATH = "test/fixtures/exact-math/pins.json";
const repin = new Set(process.argv.filter((a) => a.startsWith("--repin=")).map((a) => a.slice(8)));
const kept: Record<string, string[][]> = existsSync(PATH) ? JSON.parse(readFileSync(PATH, "utf8")).pins : {};
const pins: Record<string, string[][]> = {};
for (const k of Object.keys(out)) pins[k] = k in kept && !repin.has(k) ? kept[k] : out[k];
writeFileSync(PATH, JSON.stringify({ about: "弥补刀第三段第 18 条：输入、结果的二进制位（十六进制，大端写法）。由 scripts/gen-exact-math-pins.mts 生成；已钉的不重写，有意改算法才用 --repin 重钉。", pins }, null, 1) + "\n");
console.log(Object.keys(pins).map((n) => `${n} ${pins[n].length}${n in kept && !repin.has(n) ? "（留着）" : "（新钉）"}`).join(", "));
