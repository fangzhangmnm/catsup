// test/exact-math.test.ts —— 弥补刀第三段：处处一样的数学小库。施工单 ai-docs/20261121-knife6b-fixup-workorder.md 第六节第 17–19 条。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。这一刀做了 sin、cos、atan2、asin、acos、atan；没做的函数不导出（第 19 条一并查）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as EM from "../lib/exact-math/index.ts";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[] };

const b = new Float64Array(1), i64 = new BigInt64Array(b.buffer), u64 = new BigUint64Array(b.buffer);
const ord = (x: number): bigint => { b[0] = x; const v = i64[0]; return v < 0n ? -(v & 0x7fffffffffffffffn) : v; };
const ulp = (a: number, c: number): number => (Number.isNaN(a) || Number.isNaN(c) ? (Number.isNaN(a) && Number.isNaN(c) ? 0 : Infinity) : Number(ord(a) > ord(c) ? ord(a) - ord(c) : ord(c) - ord(a)));
const bits = (x: number): string => { b[0] = x; return u64[0].toString(16).padStart(16, "0"); };
const fromBits = (h: string): number => { u64[0] = BigInt("0x" + h); return b[0]; };
const same = (a: number, c: number): boolean => Object.is(a, c) || (Number.isNaN(a) && Number.isNaN(c));

const DONE: Record<string, [(x: number) => number, (x: number) => number]> = { sin: [EM.sin, Math.sin], cos: [EM.cos, Math.cos], asin: [EM.asin, Math.asin], acos: [EM.acos, Math.acos], atan: [EM.atan, Math.atan], tan: [EM.tan, Math.tan], exp: [EM.exp, Math.exp], log: [EM.log, Math.log] };
const NOT_YET = ["pow", "hypot"];
/** 随机输入的范围：三角 = ±1 到 ±100 万；asin、acos = 定义域 [-1, 1]（整段、很小的、贴近 ±1 的各三分之一）。 */
const SAMPLE: Record<string, (r: () => number, k: number) => number> = {
  sin: (r) => (r() * 2 - 1) * [1, 10, 1e3, 1e6][Math.floor(r() * 4)],
  cos: (r) => (r() * 2 - 1) * [1, 10, 1e3, 1e6][Math.floor(r() * 4)],
  asin: (r, k) => (k % 3 === 0 ? r() * 2 - 1 : k % 3 === 1 ? (r() * 2 - 1) * 1e-6 : (1 - r() * 0.05) * (r() < 0.5 ? -1 : 1)),
};
SAMPLE.acos = SAMPLE.asin;
SAMPLE.tan = SAMPLE.sin;   // 第六刀之四：和 sin、cos 同一个范围
/** exp：±1、±10、±100、±750（盖住上溢、下溢和次正规的结果）+ 很小的。 */
/** log：1e-320 到 1e308 各量级（含次正规）+ 贴近 1 的 + 负数（定义域外）。 */
SAMPLE.log = (r, k) => (k % 5 === 0 ? 1 + (r() * 2 - 1) * 1e-6 : k % 5 === 1 ? r() * 4 : k % 50 === 2 ? -r() * 10 : r() * 10 ** (Math.floor(r() * 628) - 320));
SAMPLE.exp = (r, k) => (k % 5 === 4 ? (r() * 2 - 1) * 1e-9 : (r() * 2 - 1) * [1, 10, 100, 750][k % 4]);
/** atan：分段的几个边（7/16、11/16、19/16、39/16）附近 + 1e-20 到 1e20 各量级。 */
SAMPLE.atan = (r, k) => (k % 2 ? (r() * 2 - 1) * 3 : (r() * 2 - 1) * 10 ** (Math.floor(r() * 40) - 20));
const BINARY: Record<string, [(y: number, x: number) => number, (y: number, x: number) => number]> = { atan2: [EM.atan2, Math.atan2] };

describe("弥补刀第三段：处处一样的数学小库", () => {
  it("导出的只有做了的那几个（没做的不留转调原生的假的）", () => {
    eq(Object.keys(EM).sort().join(","), [...Object.keys(DONE), ...Object.keys(BINARY)].sort().join(","));
    for (const n of NOT_YET) eq((EM as Record<string, unknown>)[n], undefined, n);
  });

  it("第 17 条：每个做了的函数十万个随机输入（±1、±10、±1000、±100 万，写死种子）和原生的比，差不超过一个最小刻度；特殊输入逐个对", () => {
    for (const [name, [f, g]] of Object.entries(DONE)) {
      let s = 17, max = 0;
      const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
      for (let k = 0; k < 100_000; k++) {
        const x = SAMPLE[name](r, k);
        const d = ulp(f(x), g(x));
        if (d > max) max = d;
        assert(d <= 1, `${name}(${x}) = ${f(x)}，原生 ${g(x)}，差 ${d} 个最小刻度`);
      }
      for (const x of [NaN, Infinity, -Infinity, 0, -0, 5e-324, -5e-324, 2 ** -30, -(2 ** -30), 1e-300, 1, -1, 1.0000000000000002, -1.0000000000000002, 0.5, -0.5, 0.975, 2]) assert(same(f(x), g(x)), `${name}(${x})：${f(x)} ≠ 原生 ${g(x)}`);
      console.log(`    [第 17 条] ${name}：十万个随机输入最多差 ${max} 个最小刻度`);
    }
    for (const [name, [f, g]] of Object.entries(BINARY)) {
      let s = 18, max = 0;
      const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
      const mag = () => 10 ** (Math.floor(r() * 40) - 20);
      for (let k = 0; k < 100_000; k++) {
        const y = (r() * 2 - 1) * mag(), x = (r() * 2 - 1) * mag(), d = ulp(f(y, x), g(y, x));
        if (d > max) max = d;
        assert(d <= 1, `${name}(${y}, ${x}) = ${f(y, x)}，原生 ${g(y, x)}，差 ${d}`);
      }
      const SP = [NaN, Infinity, -Infinity, 0, -0, 1, -1, 5e-324, -5e-324, 1e300, -1e300, 2, -2];
      for (const y of SP) for (const x of SP) assert(same(f(y, x), g(y, x)), `${name}(${y}, ${x})：${f(y, x)} ≠ 原生 ${g(y, x)}`);
      console.log(`    [第 17 条] ${name}：十万个随机输入最多差 ${max} 个最小刻度`);
    }
    assert(Object.is(EM.sin(-0), -0) && Object.is(EM.sin(0), 0), "sin 保住正负零");
    eq(EM.cos(-0), 1);
    // 很大的角：不保证准，但处处一样、结果在 [-1, 1]
    for (const x of [1e7, 1e15, 1e300, -1e300, Number.MAX_VALUE]) for (const f of [EM.sin, EM.cos]) { const v = f(x); assert(v >= -1 && v <= 1, `${x} → ${v}`); eq(bits(f(x)), bits(v)); }
  });

  it("第 18 条：写死的输入和结果的二进制位逐位比（合起来不少于四百个）", () => {
    const pins = JSON.parse(fs.readFileSync("test/fixtures/exact-math/pins.json", "utf8")).pins as Record<string, string[][]>;
    eq(Object.keys(pins).sort().join(","), [...Object.keys(DONE), ...Object.keys(BINARY)].sort().join(","), "钉住的函数 = 做了的函数");
    let n = 0;
    for (const [name, list] of Object.entries(pins)) for (const e of list) {
      n++;
      if (e.length === 2) eq(bits(DONE[name][0](fromBits(e[0]))), e[1], `${name}(${fromBits(e[0])})`);
      else eq(bits(BINARY[name][0](fromBits(e[0]), fromBits(e[1]))), e[2], `${name}(${fromBits(e[0])}, ${fromBits(e[1])})`);
    }
    assert(n >= 400, `只有 ${n} 个`);
  });

  it("第 19 条：读源码——库里除了 sqrt / abs / floor / trunc 没有别的 Math.；不 import 任何东西", () => {
    for (const f of fs.readdirSync("lib/exact-math").filter((x) => x.endsWith(".ts"))) {
      const src = fs.readFileSync(`lib/exact-math/${f}`, "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
      const bad = [...src.matchAll(/\bMath\s*\.\s*([A-Za-z0-9_$]+)/g)].map((m) => m[1]).filter((m) => !["sqrt", "abs", "floor", "trunc"].includes(m));
      eq(bad.join(","), "", f);
      assert(!/\bMath\s*\[/.test(src), `${f}：不许用 Math[...] 绕`);
      assert(!/^\s*import\b|\brequire\s*\(|\bimport\s*\(/m.test(src), `${f}：不许 import`);
    }
  });
});
