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
});
