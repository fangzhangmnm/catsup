// test/typed-api-guard.test.ts —— 守卫：叫命令的名字和参数不许绕过类型（给 API 加类型的工单第 5 刀）。
// created 2026-12-12 by Claude Fable 5.2。工单 = ai-docs/20261212-typed-api-workorder.md；user 2026-12-12：「好那么不要untypedcall」。
// 叫命令的入口（appendCommand / appendCall / runGesture / adjustLastGesture / ctx.call / 各家的 call(ctx, …) / OutsideDocumentRegistry.call）
//   只收 ApiCommandMap（在文档外面的那一类 = ApiOutsideCommandMap）里的名字和对应的参数。这条守卫搜两类字眼，src、test、scripts、experiments 里都不许有：
//   ① 把东西强转成 ApiCall、keyof ApiCommandMap、keyof ApiOutsideCommandMap；
//   ② 在叫命令的那一对括号里写 as any、as never（对着元婴文档直接叫的 runGesture / appendCommand 也算在里面：搜字眼分不出是哪一个，那些地方照 Call 的类型写）。
//   登记处自己（src/systems/api/）不查。故意写错名字、写错参数的测试用 // @ts-expect-error（编译器不报错它反而红）。
// 撞到这条守卫 = 先照类型把调用处写对；类型上写不对、非强转不可 = 停下来报 user，不往例外里加。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };

const ROOTS = ["src", "test", "scripts", "experiments"];
const SKIP = (f: string): boolean => f.startsWith("src/systems/api/") || f === "test/typed-api-guard.test.ts" || f.includes("node_modules/") || f.includes("/vendor");
const files = (): string[] => ROOTS.flatMap((r) => fs.readdirSync(r, { recursive: true }).map((f) => `${r}/${f.replace(/\\/g, "/")}`)).filter((f) => /\.(ts|mts)$/.test(f) && !/\.d\.ts$/.test(f) && !SKIP(f));
const lineOf = (s: string, i: number): number => s.slice(0, i).split("\n").length;

const CAST_TO_CALL = /\bas\s+(unknown\s+as\s+)?(readonly\s+)?(ApiCall\b|keyof\s+ApiCommandMap\b|keyof\s+ApiOutsideCommandMap\b)/g;
const ENTRY = /\b(appendCommand|appendCall|runGesture|adjustLastGesture|ctx\.call|callGeometry|api\.call|outsideApi\.call)\(|\bcall\(ctx,/g;
const LOOSE = /\bas\s+(any|never)\b/;
/** 从开括号后面一格起，到配对的闭括号为止的那一段。 */
function inParens(s: string, from: number): string { let i = from, d = 1; while (i < s.length && d > 0) { const c = s[i]; if (c === "(") d++; else if (c === ")") d--; i++; } return s.slice(from, i - 1); }

describe("叫命令的名字和参数不绕过类型", () => {
  it("不把东西强转成 ApiCall、keyof ApiCommandMap、keyof ApiOutsideCommandMap", () => {
    const hits: string[] = [];
    for (const f of files()) { const s = fs.readFileSync(f, "utf8"); for (const m of s.matchAll(CAST_TO_CALL)) hits.push(`${f}:${lineOf(s, m.index)} ${m[0]}`); }
    assert(hits.length === 0, `强转成了叫命令的类型：\n${hits.join("\n")}`);
  });
  it("叫命令的那一对括号里没有 as any、as never", () => {
    const hits: string[] = [];
    for (const f of files()) { const s = fs.readFileSync(f, "utf8"); for (const m of s.matchAll(ENTRY)) if (LOOSE.test(inParens(s, m.index + m[0].length))) hits.push(`${f}:${lineOf(s, m.index)} ${m[0]}`); }
    assert(hits.length === 0, `叫命令的地方写了 as any / as never：\n${hits.join("\n")}`);
  });
});
