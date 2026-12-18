// test/open-command-guard.test.ts —— 元婴返工工单第 3 刀，三层强制的第二层：用开着的命令的代码里，不许把读出来的整列强转成可写的。
// created 2026-12-18 by Claude Opus 5.5。user 2026-12-18：「3层安全强制同意了」（类型、守卫、开发时拍照对账；工单第十一节第 4 条）。
// 第一层 = 类型（OpenColumn.data 是 ReadonlyNumbers，写只经 set / setRow / setMany）；第三层 = 开发检查开着时关的时候对账（test/open-command.test.ts 里有红线）。
// 这一层扫源码：src 里（撤销库自己除外）凡是碰开着的命令的文件（写了 openCommand、runOpen、OpenTables、OpenTable、OpenColumn 之一），
//   不许有「as 某种可写的类型化数组」、不许有「as unknown as」「as any」、不许往 .data[...] 上赋值。
//   这几样在别的文件里有正经的用处（扫出来 12 处，和开着的命令无关），所以只圈碰开着的命令的文件；只转手的三处（PASS_THROUGH）不圈。
import { describe, it, eq, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { recursive: true }): string[]; readFileSync(u: URL, enc: string): string };
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const SRC = new URL("../src/", import.meta.url);
const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith(".ts") && !f.startsWith("document-model/undo/")).map((f) => ({ f, src: strip(fs.readFileSync(new URL(f, SRC), "utf8")) }));
const USES = /\b(openCommand|runOpen|OpenTables|OpenTable|OpenColumn)\b/;
/** 只转手、不用把手的三处（元婴里把它接到文档、文档的票、APIRegistry 的命令上下文）：里面别的地方另有正经的强转。 */
const PASS_THROUGH = new Set(["document-model/asset-workpiece/index.ts", "document-model/document/index.ts", "systems/api/registry.ts"]);
const BAD: readonly [RegExp, string][] = [
  [/\bas\s+(?:unknown\s+as\s+)?(?:Float64Array|Float32Array|Int32Array|Int16Array|Int8Array|Uint32Array|Uint16Array|Uint8Array|Uint8ClampedArray)\b/, "强转成可写的类型化数组"],
  [/\bas\s+unknown\s+as\b/, "as unknown as"],
  [/\bas\s+any\b/, "as any"],
  [/\bas\s+(?:\w+\.)?(?:ArrayTable|ArrayTableWriter)\b/, "强转成表那一层的表（读的面交什么就用什么；第 11 刀缺口 4）"],
  [/\.data\s*\[[^\]]*\]\s*(?:[-+*/%|&^]|<<|>>>?)?=(?!=)/, "往读出来的整列里赋值"],
];

describe("开着的命令：读出来的整列不许强转成可写的（三层强制的第二层）", () => {
  it("碰开着的命令的文件里没有强转、没有往 .data 里赋值", () => {
    const bad: string[] = [];
    for (const { f, src } of files) if (USES.test(src) && !PASS_THROUGH.has(f)) for (const [re, what] of BAD) { const m = src.match(re); if (m) bad.push(`src/${f}: ${what}（${m[0]}）`); }
    eq(bad.join("\n"), "");
  });
  it("守卫自己抓得到（拿一段写坏的代码试）", () => {
    const sample = strip(`function f(ctx) { ctx.openCommand([g], (t) => { const p = t.table(g, "point").column("position"); (p.data as Float64Array)[0] = 1; p.data[1] = 2; const q = r.table(g, "edge") as ArrayTable; }); }`);
    assert(USES.test(sample), "认得出碰了开着的命令");
    eq(BAD.filter(([re]) => re.test(sample)).map(([, what]) => what).join(" | "), "强转成可写的类型化数组 | 强转成表那一层的表（读的面交什么就用什么；第 11 刀缺口 4） | 往读出来的整列里赋值");
  });
});
