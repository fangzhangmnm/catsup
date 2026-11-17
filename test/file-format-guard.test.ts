// 数据层 lib/binary-layout、lib/file-format 的边界（第 2 集刀 3；施工单第十六节验收第 4 条）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// ① lib/binary-layout 只 import 自己目录里的文件（不认识表，也不认识契约）。
// ② lib/file-format 只 import 自己目录里的文件、lib/undo-tables 和 lib/binary-layout（只经它们的 index.ts）。
// ③ 两个库都不 import 包（node: 也不行）：压缩、解压由调的人递进来（第十九节第 4 条）。
// ④ lib/binary-layout 里没有手写的解压（第十九节第 4 条：「只解开开头」写进递进来的接口）。
import { describe, it, eq } from "./runner.mjs";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
const LAYOUT = new URL("lib/binary-layout/", ROOT);
const FORMAT = new URL("lib/file-format/", ROOT);
function* walk(dir: URL): Generator<URL> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) yield* walk(u); else if (/\.(m?[jt]s)$/.test(d.name)) yield u;
  }
}
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
function badImports(lib: URL, allowed: readonly string[]): string[] {
  const bad: string[] = [];
  for (const u of walk(lib)) {
    const rel = u.href.slice(ROOT.href.length);
    for (const m of code(fs.readFileSync(u, "utf8")).matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
      const spec = m[1];
      if (!spec.startsWith(".")) { bad.push(`${rel} → ${spec}（不许 import 包）`); continue; }
      const target = new URL(spec, u).href;
      if (target.startsWith(lib.href) || allowed.includes(target)) continue;
      bad.push(`${rel} → ${spec}`);
    }
  }
  return bad;
}

describe("数据层 lib/binary-layout、lib/file-format 的边界", () => {
  it("lib/binary-layout 只 import 自己目录里的文件", () => {
    eq(badImports(LAYOUT, []).join("；"), "");
  });
  it("lib/file-format 只 import 自己、lib/undo-tables 和 lib/binary-layout（经 index.ts）", () => {
    eq(badImports(FORMAT, [new URL("lib/undo-tables/index.ts", ROOT).href, new URL("lib/binary-layout/index.ts", ROOT).href]).join("；"), "");
  });
  it("lib/binary-layout 里没有手写的解压（由调的人递进来）", () => {
    const bad: string[] = [];
    for (const u of walk(LAYOUT)) {
      const rel = u.href.slice(ROOT.href.length);
      const s = code(fs.readFileSync(u, "utf8"));
      if (/huffman|lengthBase|distBase|BTYPE|fixedLit/i.test(s)) bad.push(rel);
    }
    eq(bad.join("、"), "");
  });
});
