// test/exact-math-switch.test.ts —— 数学小库的开关（第六刀之五，施工单 ai-docs/20261121-knife6e-math-switch-boxing-workorder.md 第五节第 20–24 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀之五）。
// 同一个进程里要加载好几次口：每次 import 带一个不一样的查询串，引擎当成新的模块重新跑一遍口；./exact.ts 不带查询串，始终是同一份。
import { describe, it, eq, assert } from "./runner.mjs";
import * as EX from "../lib/exact-math/exact.ts";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };

const NAMES = ["sin", "cos", "atan2", "asin", "acos", "atan", "tan", "exp", "log", "hypot", "log2", "log10", "cbrt", "expm1", "log1p", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "pow"];
type Mod = Record<string, unknown>;
const G = globalThis as { EXACT_MATH_SOURCE?: unknown };
let n = 0;
/** seededRandom(0x5eed) 的前三个数 × 2^32（第 26 条钉的位；算出来的那一刻写死，2026-11-28）。 */
const PIN_5EED = "3049564378,1229806541,4088390650";
/** 设好那个名字（undefined = 不设），新加载一次口，再把名字还原。 */
async function load(v: unknown, keep = false): Promise<Mod> {
  const had = "EXACT_MATH_SOURCE" in G, old = G.EXACT_MATH_SOURCE;
  if (v === undefined) delete G.EXACT_MATH_SOURCE; else G.EXACT_MATH_SOURCE = v;
  try { return (await import(`../lib/exact-math/index.ts?switch=${++n}`)) as Mod; }
  finally { if (!keep) { if (had) G.EXACT_MATH_SOURCE = old; else delete G.EXACT_MATH_SOURCE; } }
}

describe("第六刀之五：数学小库的开关", () => {
  it("第 20 条：不设那个名字加载 = exact，口上二十二个名字就是 exact.ts 里的那个函数对象，没有别的名字", async () => {
    const m = await load(undefined);
    eq(m.mathSource, "exact");
    eq(NAMES.length, 22);
    for (const k of NAMES) assert(m[k] === (EX as Mod)[k], `${k} 不是 exact.ts 里的那一个`);
    eq(Object.keys(m).sort().join(","), [...NAMES, "mathSource"].sort().join(","));
    eq(Object.keys(EX).filter((k) => typeof (EX as Mod)[k] === "function").sort().join(","), [...NAMES].sort().join(","), "exact.ts 导出的函数和口上的名字一一对上");
  });
  it("第 20 条之二：明着设成 \"exact\" 一样", async () => {
    const m = await load("exact");
    eq(m.mathSource, "exact");
    for (const k of NAMES) assert(m[k] === (EX as Mod)[k], k);
  });
  it("第 21 条：设成 \"native\" 加载 = 口上每个名字就是 Math 上同名的那个函数对象", async () => {
    const m = await load("native");
    eq(m.mathSource, "native");
    for (const k of NAMES) assert(m[k] === (Math as unknown as Mod)[k], `${k} 不是 Math.${k}`);
  });
  it("第 22 条：设成别的值加载就抛，话里带着那个值", async () => {
    for (const [v, shown] of [["Native", '"Native"'], [1, "1"], ["", '""'], [null, "null"]] as [unknown, string][]) {
      let msg = "";
      try { await load(v); } catch (e) { msg = (e as Error).message; }
      assert(msg !== "", `${String(v)} 没抛`);
      assert(msg.includes(shown), `话里没带 ${shown}：${msg}`);
    }
  });
  it("第 23 条：加载之后再改那个名字，mathSource 和口上的函数都不变", async () => {
    const m = await load("native", true);
    try {
      G.EXACT_MATH_SOURCE = "exact";
      eq(m.mathSource, "native");
      assert(m.sin === Math.sin && m.pow === Math.pow, "改名字之后口变了");
      delete G.EXACT_MATH_SOURCE;
      eq(m.mathSource, "native");
      assert(m.cos === Math.cos, "删名字之后口变了");
    } finally { delete G.EXACT_MATH_SOURCE; }
  });
  it("第 24 条：读源码——口里没有 function、没有箭头；lib/、src/workpiece-view/ 里除了 lib/exact-math/ 自己没人直接 import exact.ts", () => {
    const src = fs.readFileSync("lib/exact-math/index.ts", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert(!/\bfunction\b/.test(src), "口里有 function");
    assert(!/=>/.test(src), "口里有箭头");
    const walk = (d: string): string[] => fs.readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return fs.statSync(p).isDirectory() ? walk(p) : /\.(ts|mts|mjs|js)$/.test(f) ? [p] : []; });
    const bad = [...walk("lib"), ...walk("src/workpiece-view")].filter((p) => !p.startsWith("lib/exact-math/") && /exact-math\/exact(\.ts)?["']/.test(fs.readFileSync(p, "utf8")));
    eq(bad.join(","), "");
  });
  // 上岸表第 52 件（2026-11-28 Claude Opus 5.5；user 11-28「这些写法以后做一个守卫」）：新的线里不许用引擎近似的数学。
  //   范围 = tsconfig 的 include 收进来的 src / lib 文件，再顺着运行时 import 走到的（新的线借老程序的文件，借来的自动进来）。
  //   豁免（只这几块，理由写在 EXEMPT 旁边）；豁免之外一处都不许有，不设例外名单。
  //   换法：sin / cos / hypot / pow …… 从 lib/exact-math/index.ts 拿；平方写成乘法；10 的整数次幂可以写 Number(`1e${e}`)（字符串转数按规范正确舍入）。
  //   sqrt / abs / floor / round / min / max / sign / fround 规范要求每一位都对，原生的照用。
  it("第 25 条：读源码——新的线（tsconfig 收的 + 它 import 到的）里没有引擎近似的 Math 函数、没有 **、没有 Math.random", () => {
    const APPROX = /\bMath\.(sin|cos|tan|atan2|asin|acos|atan|exp|log|hypot|log2|log10|cbrt|expm1|log1p|sinh|cosh|tanh|asinh|acosh|atanh|pow|random)\b|\*\*/;   // random：随机数从 lib/exact-math/random.ts 的 seededRandom 拿（user 11-28「随机也……统一」）；GUID、盐用 crypto，不拦
    const EXEMPT = [
      "lib/exact-math/",    // 数学小库自己
      "src/minccino/",      // 渲染引擎：算出来的东西交给显卡画，显卡本来就各家不一样；不进文件、不进命令
      "src/paint/kernel/",  // 画画内核的拷贝：正本在画画仓，这里不许手改（test/paint-kernel-guard.test.ts）
      "src/mesh/",          // 老的自由建模内核：新的线 11-28 起不再 import 它，等上岸表第 19 件删掉
      "src/vendor/",        // 第三方
      // 老内核里被新的线借去切三角的两份（经 src/format/triangulate.ts，翻译层登记册 #4）：它们改引数学小库 = 老程序往新的线多两条 import，
      // 那条守卫不许自己加。切出来的三角形只进显示和吸附用的形状、不进文件不进命令；#4 搬进库里时一起换掉、从这里删。（2026-11-28 Claude Opus 5.5）
      "src/kernel/geom.ts",
      "src/kernel/cdt.ts",
    ];
    const exempt = (p: string): boolean => EXEMPT.some((e) => p.startsWith(e));
    const isFile = (p: string): boolean => { try { return !fs.statSync(p).isDirectory(); } catch { return false; } };
    const isDir = (p: string): boolean => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
    const walk = (d: string): string[] => fs.readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return isDir(p) ? walk(p) : /\.(ts|mts)$/.test(f) && !/\.d\.ts$/.test(f) ? [p] : []; });
    const tsconfig = fs.readFileSync("tsconfig.json", "utf8").replace(/\/\/.*$/gm, "");
    const include = (JSON.parse(tsconfig) as { include: string[] }).include.filter((g) => /^(src|lib)\//.test(g));
    const start = include.flatMap((g) => g.endsWith("/**/*.ts") ? (isDir(g.slice(0, -8)) ? walk(g.slice(0, -8)) : []) : isFile(g) ? [g] : []);
    const norm = (p: string): string => { const out: string[] = []; for (const s of p.split("/")) { if (s === "..") out.pop(); else if (s !== ".") out.push(s); } return out.join("/"); };
    const seen = new Set<string>(), todo = start.filter((p) => !exempt(p));
    while (todo.length) {
      const p = todo.pop()!;
      if (seen.has(p)) continue;
      seen.add(p);
      for (const m of fs.readFileSync(p, "utf8").matchAll(/^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["'](\.[^"']+)["']/gm)) {
        const q = norm(`${p.slice(0, p.lastIndexOf("/"))}/${m[1]}`);
        if (/\.(ts|mts)$/.test(q) && isFile(q) && !exempt(q) && !seen.has(q)) todo.push(q);
      }
    }
    assert(seen.has("src/freeform/ops/bevel.ts") && seen.has("src/format/triangulate.ts") && seen.has("src/view/camera.ts"), "范围没收到该收的文件（tsconfig 读法坏了？）");
    const bad: string[] = [];
    for (const p of [...seen].sort()) {
      const code = fs.readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, "")).replace(/\/\/.*$/gm, "").replace(/`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
      code.split("\n").forEach((l, i) => { const m = APPROX.exec(l); if (m) bad.push(`${p}:${i + 1} ${m[0]}`); });
    }
    eq(bad.join("\n"), "");
  });
  it("第 26 条：seededRandom 同一个种子交同一串数（钉住前几个数的位）、都在 [0, 1)", async () => {
    const { seededRandom } = await import("../lib/exact-math/random.ts");
    const a = seededRandom(0x5eed), b = seededRandom(0x5eed), xs: number[] = [];
    for (let i = 0; i < 1000; i++) { const x = a(); eq(x, b()); assert(x >= 0 && x < 1, `第 ${i} 个出界：${x}`); xs.push(x); }
    eq(xs.slice(0, 3).map((x) => Math.round(x * 4294967296)).join(","), PIN_5EED);
    const ref = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    const r = ref(12345), c = seededRandom(12345);
    for (let i = 0; i < 100; i++) eq(c(), r());   // 和测试里各抄的那份 mulberry32 逐位一样
  });
});
