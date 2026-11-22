// test/workpiece-view-imports-guard.test.ts —— 翻译层的户口（机器看的那一份；给人看的 = ai-docs/20261121-translation-registry.md，两边对不上以这里为准）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀第五段：三个文件夹往外的名单）；
// edited 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀之三第一段：扩到整条新的线的七个文件夹、往外往里两个方向，名单按「谁和谁之间」分组，
//   施工单 ai-docs/20261121-knife7c-registry-guard-workorder.md 1.1）。
// 七个文件夹之间互相 import 的不登记（它们是一个世界）。往外的按「文件 → 目标」一行一条；往里的按文件一行一条。条数钉住，只许降；名单上有、代码里没有的也红。
// 红了怎么办：新的跨世界 import = 新的一处翻译层。不许自己往名单上加——先去登记册加一行，并且先报统筹（统筹转给 user）。
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string; existsSync(p: string): boolean };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string };

/** 新的线。 */
const LINE = ["lib/workpiece", "lib/undo-tables", "lib/commands", "lib/expansion", "lib/exact-math", "lib/binary-layout", "src/workpiece-view"];
/** 往里查的地方：仓里别的非测试代码（定义 1.1 第 3 条：src、tools、lib 其余的）。 */
const ELSEWHERE = ["src", "tools", "lib"];

/** 往外的：新的线里的文件 → 线外的目标。组名 = 登记册的那一行：是什么 · 两头 · 去向。 */
const OUT: Record<string, readonly string[]> = {
  "#1 嵌着的画 · 工件 ↔ 画画内核的拷贝（它的工件、封步、撤销栈）· 去向：user 11-21 技术债，能画之后再做设计": [
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/hosted-steps.ts",
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/undo-stack.ts",
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/workpiece.ts",
  ],
  "#2 撤销库踩着画画内核 · 撤销库 ↔ 画画内核的令牌、封步、撤销栈 · 去向：和画画软件抽成公共的库": [
    "lib/undo-tables/doc.ts → src/paint/kernel/src/backend/workpiece/hosted-steps.ts",
    "lib/undo-tables/doc.ts → src/paint/kernel/src/backend/workpiece/workpiece.ts",
    "lib/undo-tables/timeline.ts → src/paint/kernel/src/backend/workpiece/hosted-steps.ts",
    "lib/undo-tables/timeline.ts → src/paint/kernel/src/backend/workpiece/undo-stack.ts",
  ],
  "#3 喂引擎的那一头 · 工件 ↔ 引擎的接口（src/minccino/contract/scene-source.ts）· 去向：正经的接缝，留着": [
    "src/workpiece-view/display-geometry.ts → src/minccino/contract/scene-source.ts",
    "src/workpiece-view/mirror.ts → src/minccino/contract/scene-source.ts",
    "src/workpiece-view/scene-source.ts → src/minccino/contract/scene-source.ts",
  ],
  "#4 老的切三角 · 显示几何 → src/format/triangulate.ts（纯数学）· 去向：两个建模内核那两集搬进库里": [
    "src/workpiece-view/display-geometry.ts → src/format/triangulate.ts",
  ],
};
const PIN_OUT = 11;

/** 往里的：线外 import 新的线的文件。 */
const IN: Record<string, readonly string[]> = {
  "#5 转换工具 · 老的文件格式 ↔ 新格式 · 去向：过河的桥，上岸时定去留": [
    "tools/convert-legacy/convert.ts",
    "tools/convert-legacy/node-zip-codec.ts",
    "tools/convert-legacy/run-workpiece.ts",
    "tools/convert-legacy/run.ts",
    "tools/convert-legacy/selftest-mutations.ts",
    "tools/convert-legacy/to-workpiece.ts",
    "tools/convert-legacy/verify.ts",
  ],
  "（登记册上还没有，第七刀之三报统筹）lib/file-format：第 2 集的存盘格式层，现在只有转换工具用 · 存盘格式层 → 字节库、撤销库 · 去向：统筹定": [
    "lib/file-format/block-codec.ts",
    "lib/file-format/custom.ts",
    "lib/file-format/geometry-check.ts",
    "lib/file-format/head.ts",
    "lib/file-format/omitted.ts",
    "lib/file-format/project-file.ts",
    "lib/file-format/reader.ts",
    "lib/file-format/stamps.ts",
    "lib/file-format/table-arrays.ts",
  ],
};
const PIN_IN = 16;

const onLine = (t: string) => LINE.some((x) => t === x || t.startsWith(x + "/"));
function* files(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") yield* files(p); }
    else if (/\.(ts|mts|js|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) yield p;
  }
}
/** 一个文件 import 的东西（相对路径解开成仓里的路径；包名照原样）。from 的、import() 的、只为副作用的 import "x"。 */
function targets(f: string): string[] {
  const re = /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']|(?:^|[;\s])import\s*["']([^"']+)["']/g;
  const out: string[] = [];
  for (const m of fs.readFileSync(f, "utf8").matchAll(re)) {
    const spec = m[1] ?? m[2] ?? m[3];
    out.push(spec.startsWith(".") ? path.normalize(path.join(path.dirname(f), spec)) : spec);
  }
  return out;
}
function actualOut(): string[] {
  const out = new Set<string>();
  for (const d of LINE) for (const f of files(d)) for (const t of targets(f)) if (!onLine(t)) out.add(`${f} → ${t}`);
  return [...out].sort();
}
function actualIn(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const d of ELSEWHERE) for (const f of files(d)) {
    if (onLine(f)) continue;
    const hit = targets(f).filter(onLine);
    if (hit.length) out.set(f, [...new Set(hit)].sort());
  }
  return out;
}
const HOW = "这是新的一处翻译层：不许自己往名单上加，先去 ai-docs/20261121-translation-registry.md 加一行、先报统筹";

describe("第七刀之三第一段：翻译层的户口（施工单 1.1）", () => {
  it(`往外：新的线里往线外 import 的每一条都在名单上；名单上的每一条代码里都还有；一共 ${PIN_OUT} 条，只许降`, () => {
    const list = Object.values(OUT).flat().sort();
    eq(list.length <= PIN_OUT, true, `往外的名单 ${list.length} 条，钉的是 ${PIN_OUT}：只许降（降了把 PIN_OUT 一起改小）`);
    const got = actualOut();
    eq(got.filter((x) => !list.includes(x)).map((x) => `新的 import（往外）：${x}\n  ${HOW}`).join("\n"), "", "名单外的往外 import");
    eq(list.filter((x) => !got.includes(x)).join("\n"), "", "名单上有、代码里已经没有了：把这一条删掉、PIN_OUT 改小，登记册跟着改");
    eq(got.length, PIN_OUT);
  });
  it(`往里：线外 import 新的线的每个文件都在名单上；名单上的每个文件都还在 import；一共 ${PIN_IN} 个，只许降`, () => {
    const list = Object.values(IN).flat().sort();
    eq(list.length <= PIN_IN, true, `往里的名单 ${list.length} 个，钉的是 ${PIN_IN}：只许降（降了把 PIN_IN 一起改小）`);
    const got = actualIn();
    eq([...got].filter(([f]) => !list.includes(f)).map(([f, t]) => `新的 import（往里）：${f} → ${t.join("、")}\n  ${HOW}`).join("\n"), "", "名单外的往里 import");
    eq(list.filter((f) => !got.has(f)).join("\n"), "", "名单上有、已经不 import 新的线了：把这个文件删掉、PIN_IN 改小，登记册跟着改");
    eq(got.size, PIN_IN);
  });
  it("组名都照登记册的格式（是什么 · 两头 · 去向），一组至少一条", () => {
    for (const [k, v] of [...Object.entries(OUT), ...Object.entries(IN)]) { eq(k.split("·").length >= 3, true, k); eq(v.length > 0, true, k); }
  });
});
