// 数据层 lib/binary-layout、lib/file-format 的边界（第 2 集刀 3；施工单第十六节验收第 4 条）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// ① lib/binary-layout 只 import 自己目录里的文件（不认识表，也不认识契约）。
// ② lib/file-format 只 import 自己目录里的文件、lib/undo-tables 和 lib/binary-layout（只经它们的 index.ts）。
// ③ 两个库都不 import 包（node: 也不行）：压缩、解压由调的人递进来（第十九节第 4 条）。
// ④ lib/binary-layout 里没有手写的解压（第十九节第 4 条：「只解开开头」写进递进来的接口）。
// ⑤ 只读的路（lib/file-format/read-only.ts 顺着 import 走到的每一个文件，import type、export … from 都算）碰不到 lib/undo-tables（第 83 条；第二十七节第 2 条）。
//    edited by Claude Opus 5.5 2026-11-17（第二段乙后一半）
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

/** 从 entry 顺着相对 import 走（import type、export … from 都算），走到 forbidden 下面的文件 = 一条链。 */
function chainsInto(entry: URL, forbidden: URL): string[] {
  const rel = (u: string): string => u.slice(ROOT.href.length);
  const seen = new Set<string>([entry.href]);
  const from = new Map<string, string>();
  const queue = [entry.href];
  const out: string[] = [];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const m of code(fs.readFileSync(new URL(cur), "utf8")).matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
      if (!m[1].startsWith(".")) continue;
      const t = new URL(m[1], cur).href;
      if (t.startsWith(forbidden.href)) {
        const chain = [rel(t), rel(cur)];
        for (let k = cur; from.has(k); ) { k = from.get(k)!; chain.push(rel(k)); }
        out.push(chain.reverse().join(" → "));
        continue;
      }
      if (seen.has(t)) continue;
      seen.add(t); from.set(t, cur); queue.push(t);
    }
  }
  return out;
}

describe("数据层 lib/binary-layout、lib/file-format 的边界", () => {
  it("#83 只读的路（read-only.ts 走到的全部文件，连 import type）碰不到 lib/undo-tables", () => {
    eq(chainsInto(new URL("read-only.ts", FORMAT), new URL("lib/undo-tables/", ROOT)).join("；"), "");
  });
  it("#83 对照：从 project-file.ts 走，守卫看得见那条路（能改的那一边本来就用 lib/undo-tables）", () => {
    const c = chainsInto(new URL("project-file.ts", FORMAT), new URL("lib/undo-tables/", ROOT));
    eq(c.length > 0 && c[0].startsWith("lib/file-format/project-file.ts → "), true, c.join("；"));
  });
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
