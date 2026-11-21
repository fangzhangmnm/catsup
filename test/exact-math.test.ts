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

const DONE: Record<string, [(x: number) => number, (x: number) => number]> = { sin: [EM.sin, Math.sin], cos: [EM.cos, Math.cos], asin: [EM.asin, Math.asin], acos: [EM.acos, Math.acos], atan: [EM.atan, Math.atan], tan: [EM.tan, Math.tan], exp: [EM.exp, Math.exp], log: [EM.log, Math.log], log2: [EM.log2, Math.log2], log10: [EM.log10, Math.log10], cbrt: [EM.cbrt, Math.cbrt], expm1: [EM.expm1, Math.expm1], log1p: [EM.log1p, Math.log1p], sinh: [EM.sinh, Math.sinh], cosh: [EM.cosh, Math.cosh], tanh: [EM.tanh, Math.tanh], asinh: [EM.asinh, Math.asinh], acosh: [EM.acosh, Math.acosh], atanh: [EM.atanh, Math.atanh] };
const NOT_YET: string[] = [];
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
SAMPLE.log2 = (r, k) => (k % 4 === 0 ? 1 + (r() * 2 - 1) * 1e-6 : k % 4 === 1 ? r() * 4 : r() * 10 ** (Math.floor(r() * 628) - 320));   // 第六刀之四
SAMPLE.log10 = (r, k) => (k % 4 === 0 ? 1 + (r() * 2 - 1) * 1e-6 : k % 4 === 1 ? r() * 20 : r() * 10 ** (Math.floor(r() * 628) - 320));   // 第六刀之四
SAMPLE.cbrt = (r) => (r() * 2 - 1) * 10 ** (Math.floor(r() * 628) - 320);   // 第六刀之四
SAMPLE.expm1 = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : (r() * 2 - 1) * [1, 10, 50, 750][k % 4]);   // 第六刀之四
SAMPLE.log1p = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : k % 3 === 1 ? r() * 2 - 1 : r() * 10 ** (Math.floor(r() * 311) - 3));   // 第六刀之四
SAMPLE.sinh = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : (r() * 2 - 1) * [1, 5, 25, 715][k % 4]);   // 第六刀之四
SAMPLE.cosh = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : (r() * 2 - 1) * [1, 5, 25, 715][k % 4]);   // 第六刀之四
SAMPLE.tanh = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : (r() * 2 - 1) * [0.5, 2, 10, 25][k % 4]);   // 第六刀之四
SAMPLE.asinh = (r) => (r() * 2 - 1) * 10 ** (Math.floor(r() * 328) - 20);   // 第六刀之四
SAMPLE.acosh = (r, k) => (k % 3 === 0 ? 1 + r() * 10 ** (Math.floor(r() * 15) - 15) : 1 + r() * 10 ** (Math.floor(r() * 310) - 2));   // 第六刀之四
SAMPLE.atanh = (r, k) => (k % 3 === 0 ? (r() * 2 - 1) * 10 ** (Math.floor(r() * 20) - 20) : k % 3 === 1 ? r() * 2 - 1 : (r() < 0.5 ? -1 : 1) * (1 - r() * 10 ** (Math.floor(r() * 15) - 16)));   // 第六刀之四
const BINARY: Record<string, [(y: number, x: number) => number, (y: number, x: number) => number]> = { atan2: [EM.atan2, Math.atan2], hypot: [EM.hypot, Math.hypot], pow: [EM.pow, Math.pow] };
/** 二元函数的随机输入（缺 = atan2 那一套：两边各 1e-20 到 1e20）；和原生比的口径（缺 = 1 个最小刻度）。hypot、pow 原生自己也只是近似，允许 2（第六刀之四施工单第 8 条）。 */
const wide = (r: () => number) => (r() * 2 - 1) * 10 ** (Math.floor(r() * 640) - 320);
const BSAMPLE: Record<string, (r: () => number, k: number) => [number, number]> = {
  hypot: (r, k) => { if (k % 3 === 0) return [wide(r), wide(r)]; const m = 10 ** (Math.floor(r() * 600) - 300); return [(r() * 2 - 1) * m, (r() * 2 - 1) * m * (k % 3 === 1 ? 1 : 1e-8)]; },
};
BSAMPLE.pow = (r, k) => {
  const m = k % 5;
  if (m === 0) return [r() * 10 ** (Math.floor(r() * 40) - 20), (r() * 2 - 1) * 20];
  if (m === 1) return [r() * 4, (r() * 2 - 1) * 50];
  if (m === 2) return [-r() * 10, Math.floor((r() * 2 - 1) * 30)];
  if (m === 3) return [1 + (r() * 2 - 1) * 1e-6, (r() * 2 - 1) * (r() < 0.2 ? 1e10 : 1e7)];
  return [Math.floor(r() * 30), Math.floor(r() * 25)];   // 整数的整数次方
};
const TOL: Record<string, number> = { hypot: 2, pow: 2 };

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
        const [y, x] = BSAMPLE[name] ? BSAMPLE[name](r, k) : [(r() * 2 - 1) * mag(), (r() * 2 - 1) * mag()];
        const d = ulp(f(y, x), g(y, x));
        if (d > max) max = d;
        assert(d <= (TOL[name] ?? 1), `${name}(${y}, ${x}) = ${f(y, x)}，原生 ${g(y, x)}，差 ${d}`);
      }
      const SP = [NaN, Infinity, -Infinity, 0, -0, 1, -1, 5e-324, -5e-324, 1e300, -1e300, 2, -2, ...(name === "pow" ? [0.5, -0.5, 3, -3, 1.5, 1.0000000000000002, 0.9999999999999999, 2 ** 31 + 0.5, 2 ** 62, 2 ** 65] : [])];
      // 特殊输入：交回 NaN、无穷大、零的逐位对；别的（有口径的函数）照口径
      const okSp = (a: number, c: number) => same(a, c) || (TOL[name] !== undefined && Number.isFinite(c) && c !== 0 && ulp(a, c) <= TOL[name]);
      for (const y of SP) for (const x of SP) assert(okSp(f(y, x), g(y, x)), `${name}(${y}, ${x})：${f(y, x)} ≠ 原生 ${g(y, x)}`);
      console.log(`    [第 17 条] ${name}：十万个随机输入最多差 ${max} 个最小刻度`);
    }
    assert(Object.is(EM.sin(-0), -0) && Object.is(EM.sin(0), 0), "sin 保住正负零");
    eq(EM.cos(-0), 1);
    // 很大的角：不保证准，但处处一样、结果在 [-1, 1]
    for (const x of [1e7, 1e15, 1e300, -1e300, Number.MAX_VALUE]) for (const f of [EM.sin, EM.cos]) { const v = f(x); assert(v >= -1 && v <= 1, `${x} → ${v}`); eq(bits(f(x)), bits(v)); }
  });

  it("第六刀之四：hypot 三个参数十万个随机输入和原生比，差不超过两个最小刻度；z 不给 = 给 ±0；中间不提前溢出、下溢", () => {
    let s = 19, max = 0;
    const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let k = 0; k < 100_000; k++) {
      let x: number, y: number, z: number;
      if (k % 3 === 0) { x = wide(r); y = wide(r); z = wide(r); }
      else { const m = 10 ** (Math.floor(r() * 600) - 300); x = (r() * 2 - 1) * m; y = (r() * 2 - 1) * m; z = (r() * 2 - 1) * m * (k % 3 === 1 ? 1 : 1e-5); }
      const d = ulp(EM.hypot(x, y, z), Math.hypot(x, y, z));
      if (d > max) max = d;
      assert(d <= 2, `hypot(${x}, ${y}, ${z}) = ${EM.hypot(x, y, z)}，原生 ${Math.hypot(x, y, z)}，差 ${d}`);
      eq(bits(EM.hypot(x, y)), bits(EM.hypot(x, y, 0)), "z 不给 = 给 0");
      eq(bits(EM.hypot(x, y)), bits(EM.hypot(x, y, -0)), "z 不给 = 给 -0");
    }
    console.log(`    [第六刀之四] hypot 三个参数：十万个随机输入最多差 ${max} 个最小刻度`);
    // 不提前溢出、下溢：3e200、4e200 不正好是 3·10^200、4·10^200，精确算的真值在 5e200 和它下面那个数的中点之下，最近的是 4.9999999999999995e200（Python 的 math.hypot 也交这个）
    eq(EM.hypot(3e200, 4e200), 4.9999999999999995e200); eq(EM.hypot(3e-200, 4e-200), 5e-200); eq(EM.hypot(3, 4, 12), 13); eq(EM.hypot(1e308, 1e308, 1e308), Math.hypot(1e308, 1e308, 1e308));
    eq(EM.hypot(5e-324, 5e-324), Math.hypot(5e-324, 5e-324)); eq(EM.hypot(Number.MAX_VALUE, Number.MAX_VALUE), Infinity);
    const SP = [NaN, Infinity, -Infinity, 0, -0, 1, -1, 5e-324, 1e300, -1e-300];
    for (const x of SP) for (const y of SP) for (const z of SP) {
      const a = EM.hypot(x, y, z), c = Math.hypot(x, y, z);
      assert(same(a, c) || (Number.isFinite(c) && c !== 0 && ulp(a, c) <= 2), `hypot(${x}, ${y}, ${z})：${a} ≠ 原生 ${c}`);
    }
    assert(Object.is(EM.hypot(-0, -0), 0) && Object.is(EM.hypot(-0, -0, -0), 0), "交 +0");
  });

  it("第 18 条：写死的输入和结果的二进制位逐位比（合起来不少于四百个）", () => {
    const pins = JSON.parse(fs.readFileSync("test/fixtures/exact-math/pins.json", "utf8")).pins as Record<string, string[][]>;
    eq(Object.keys(pins).sort().join(","), [...Object.keys(DONE), ...Object.keys(BINARY)].sort().join(","), "钉住的函数 = 做了的函数");
    let n = 0;
    for (const [name, list] of Object.entries(pins)) for (const e of list) {
      n++;
      if (e.length === 2) eq(bits(DONE[name][0](fromBits(e[0]))), e[1], `${name}(${fromBits(e[0])})`);
      else if (e.length === 3) eq(bits(BINARY[name][0](fromBits(e[0]), fromBits(e[1]))), e[2], `${name}(${fromBits(e[0])}, ${fromBits(e[1])})`);
      else eq(bits(EM.hypot(fromBits(e[0]), fromBits(e[1]), fromBits(e[2]))), e[3], `hypot(${fromBits(e[0])}, ${fromBits(e[1])}, ${fromBits(e[2])})`);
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
  it("第 19 条之二（第六刀之四一之四，不动堆）：读源码——函数体里没有 new、数组和对象的字面量、闭包、展开、字符串、arguments、try；顶层只有常数、加载时开一次的定型数组、函数，没有会变的变量", () => {
    for (const f of fs.readdirSync("lib/exact-math").filter((x) => x.endsWith(".ts"))) {
      const src = fs.readFileSync(`lib/exact-math/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      let depth = 0, body = "", top = "";
      for (const ch of src) { if (ch === "{") depth++; if (depth > 0) body += ch; else top += ch; if (ch === "}") depth--; }
      eq(depth, 0, `${f}：花括号对不上`);
      const inBody: [RegExp, string][] = [[/\bnew\b/, "new"], [/=>/, "闭包"], [/\bfunction\b/, "函数里套函数"], [/\.\.\./, "展开"], [/["'`]/, "字符串"], [/\barguments\b/, "arguments"], [/\btry\b/, "try"],
        [/(^|[=(,:?&|!]|\breturn)\s*\[/m, "数组字面量"], [/([=(,:?]|\breturn)\s*\{/, "对象字面量"]];
      for (const [re, what] of inBody) { const m = re.exec(body); assert(!m, `${f}：函数体里有${what}：…${m ? body.slice(Math.max(0, m.index - 40), m.index + 20) : ""}…`); }
      assert(!/^\s*(export\s+)?(let|var|class)\b/m.test(top), `${f}：顶层不许有 let / var / class（会变的数字变量引擎可能装盒）`);
      assert(!/=>/.test(top), `${f}：顶层不许有箭头函数`);
      const news = [...top.matchAll(/\bnew\s+([A-Za-z0-9_$]+)/g)].map((m) => m[1]).filter((n) => !["Float64Array", "Uint32Array", "Int32Array"].includes(n));
      eq(news.join(","), "", `${f}：顶层的 new 只许开定型数组`);
    }
  });
  it("第六刀之四：log2 在 2 的整数次幂上交回精确的整数（2^-1074 到 2^1023）", () => {
    for (let k = -1074; k <= 1023; k++) eq(EM.log2(2 ** k), k, `log2(2^${k})`);
  });
  it("第六刀之四：log10 在 10 的整数次幂上交回精确的整数（1e-311 到 1e308；1e-312 再往下是次正规数，那里的双精度数离 10^k 已经远了，真值不是整数，照真值交）", () => {
    for (let k = -311; k <= 308; k++) eq(EM.log10(Number("1e" + k)), k, `log10(1e${k})`);
  });
  it("第六刀之四：cbrt 在整数的立方上交回那个整数（±2^21 以内的整数，也就是立方不超过约 9.2e18）", () => {
    for (let n = -2097151; n <= 2097151; n++) if (EM.cbrt(n * n * n) !== n) eq(EM.cbrt(n * n * n), n, `cbrt(${n}^3)`);
  });
  it("第六刀之四：pow 很大的指数、底数贴近 1（|y| 在 2^31 到 2^62、|x − 1| 在 2^-52 到 2^-20）：和原生不超过 2 个最小刻度；以前差 349 的两个对真值不超过 1", () => {
    let s = 99; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let k = 0; k < 20000; k++) {
      const a = 20 + r() * 32, c = 31 + r() * 31, x = 1 + (r() < 0.5 ? -1 : 1) * 2 ** -a, y = (r() < 0.5 ? -1 : 1) * 2 ** c;
      if (c - a > 9.3 || x === 1) continue;
      assert(ulp(EM.pow(x, y), Math.pow(x, y)) <= 2, `pow(${x}, ${y}) = ${EM.pow(x, y)}，原生 ${Math.pow(x, y)}`);
    }
    // 真值是 Python 60 位十进制 exp(y·ln x) 舍到最近的双精度数（第六刀之四施工记录）
    assert(ulp(EM.pow(1.000000207324505, -2334103584.289551), 6.880111057792966e-211) <= 1, "pow 以前差 349 的那个");
    assert(ulp(EM.pow(0.9999998818745613, -4169268608.0932617), 7.737568361670627e213) <= 1, "pow 以前差 170 的那个");
  });
});
