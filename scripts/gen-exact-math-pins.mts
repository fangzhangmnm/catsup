// scripts/gen-exact-math-pins.mts —— 生成 test/fixtures/exact-math/pins.json（弥补刀第三段第 18 条：钉住每个做了的函数的输入、结果的二进制位）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。先过第 17 条（和原生比、差不超过一个最小刻度）再跑这个；只在有意改算法时重跑，并在施工记录里写为什么。
import { writeFileSync } from "node:fs";
import * as EM from "../lib/exact-math/index.ts";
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
// atan2：两个输入 [y, x, 结果]。特殊值两两配 + 象限边上 + 写死种子的随机
const SP = [0, -0, 5e-324, -5e-324, 1e-300, -1e-300, 1, -1, 2, -2, 1e300, -1e300, Infinity, -Infinity, NaN, 0.5, -0.5];
const pairs: [number, number][] = [];
for (const y of SP) for (const x of SP) pairs.push([y, x]);
for (let k = 0; k < 120; k++) pairs.push([(r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20), (r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20)]);
out.atan2 = pairs.map(([y, x]) => [bits(y), bits(x), bits(EM.atan2(y, x))]);
writeFileSync("test/fixtures/exact-math/pins.json", JSON.stringify({ about: "弥补刀第三段第 18 条：输入、结果的二进制位（十六进制，大端写法）。由 scripts/gen-exact-math-pins.mts 生成；有意改算法才重生成。", pins: out }, null, 1) + "\n");
console.log(Object.keys(out).map((n) => `${n} ${out[n].length}`).join(", "));
