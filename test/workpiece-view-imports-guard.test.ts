// test/workpiece-view-imports-guard.test.ts —— 第六刀第五段：名单守卫（施工单 ai-docs/20261121-knife6-display-rewrite-workorder.md 第七节第 17 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）
// lib/workpiece、lib/expansion、src/workpiece-view 三个文件夹里的非测试文件，往这三个文件夹外面 import 的，每一行都必须在下面写死的名单上；
// 名单分三组。行数钉住，只许降：多了一行 = 红；名单上有、代码里已经没有的 = 也红（逼着把名单删短）。
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string };

const DIRS = ["lib/workpiece", "lib/expansion", "src/workpiece-view"];
const ALLOWED: Record<string, readonly string[]> = {
  "数据库（lib/undo-tables、lib/binary-layout）": [
    "lib/workpiece/attributes.ts → lib/undo-tables/index.ts",
    "lib/workpiece/blobs.ts → lib/undo-tables/index.ts",
    "lib/workpiece/codec.ts → lib/binary-layout/safetensors.ts",
    "lib/workpiece/codec.ts → lib/undo-tables/index.ts",
    "lib/workpiece/embedded.ts → lib/undo-tables/index.ts",
    "lib/workpiece/index.ts → lib/undo-tables/index.ts",
    "lib/workpiece/keyed.ts → lib/undo-tables/index.ts",
    "lib/workpiece/meta.ts → lib/undo-tables/index.ts",
    "lib/workpiece/parts.ts → lib/undo-tables/index.ts",
    "lib/workpiece/properties.ts → lib/undo-tables/index.ts",
    "lib/workpiece/report.ts → lib/undo-tables/decl.ts",
    "lib/workpiece/types.ts → lib/undo-tables/index.ts",
    "lib/workpiece/workpiece.ts → lib/undo-tables/index.ts",
  ],
  "画画内核的拷贝（三个文件）": [
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/hosted-steps.ts",
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/undo-stack.ts",
    "lib/workpiece/embedded.ts → src/paint/kernel/src/backend/workpiece/workpiece.ts",
  ],
  "纯数学 + 接口": [
    "src/workpiece-view/display-geometry.ts → src/format/triangulate.ts",
    "src/workpiece-view/display-geometry.ts → src/minccino/contract/scene-source.ts",
    "src/workpiece-view/mirror.ts → src/minccino/contract/scene-source.ts",
    "src/workpiece-view/scene-source.ts → src/minccino/contract/scene-source.ts",
  ],
};
const PIN = 20;

function* files(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(ts|mts|js|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) yield p;
  }
}
function actual(): string[] {
  const out = new Set<string>();
  const re = /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']|(?:^|[;\s])import\s*["']([^"']+)["']/g;   // from 的、import() 的、只为副作用的 import "x"
  for (const d of DIRS) for (const f of files(d)) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(re)) {
      const spec = m[1] ?? m[2] ?? m[3];
      const t = spec.startsWith(".") ? path.normalize(path.join(path.dirname(f), spec)) : spec;   // 不是相对路径的（包名）照原样当成「出去了」
      if (!DIRS.some((x) => t === x || t.startsWith(x + "/"))) out.add(`${f} → ${t}`);
    }
  }
  return [...out].sort();
}

describe("第六刀第五段：三个文件夹往外 import 的名单（第七节第 17 条）", () => {
  it("往外 import 的每一行都在名单上，名单上的每一行代码里都还有；名单一共 20 行，只许降", () => {
    const list = Object.values(ALLOWED).flat().sort();
    eq(list.length <= PIN, true, `名单 ${list.length} 行，钉的是 ${PIN}：只许降（降了把 PIN 一起改小）`);
    const got = actual();
    eq(got.filter((x) => !list.includes(x)).join("\n"), "", "名单外的 import");
    eq(list.filter((x) => !got.includes(x)).join("\n"), "", "名单上有、代码里已经没有了：把这一行删掉、PIN 改小");
    eq(got.length, PIN);
  });
});
