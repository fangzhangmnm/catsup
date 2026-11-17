// 数据层 lib/undo-tables 的守卫（第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// ① lib/undo-tables 只 import 自己目录里的文件和画画内核那三份（workpiece.ts / undo-stack.ts / hosted-steps.ts）——统筹 11-17 收窄的边界。
// ② 画画内核那三份照旧不许改（哈希守卫在 paint-kernel-guard.test.ts，这里不重复）。
// ③ 读出去的整列是只读的类型：仓里（lib/、src/、test/）不许把 col() / has() 的结果当成可写的数组用（as Float64Array 之类）。
//    这是答 4「忘了记账」第 2 层的那一道；第 4 层（开发模式比对）在 doc.ts。
import { describe, it, eq } from "./runner.mjs";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
const LIB = new URL("lib/undo-tables/", ROOT);
const KERNEL_OK = ["workpiece.ts", "undo-stack.ts", "hosted-steps.ts"].map((f) => new URL(`src/paint/kernel/src/backend/workpiece/${f}`, ROOT).href);
function* walk(dir: URL): Generator<URL> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) { if (d.name !== "node_modules") yield* walk(u); } else if (/\.(m?[jt]s)$/.test(d.name)) yield u;
  }
}
/** 去掉注释（行注释、块注释），免得注释里的例子触发守卫。字符串里的 // 不在意：import 路径里不会有。 */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("数据层 lib/undo-tables 的边界", () => {
  it("只 import 自己目录里的文件和画画内核那三份", () => {
    const bad: string[] = [];
    for (const u of walk(LIB)) {
      const rel = u.href.slice(ROOT.href.length);
      for (const m of code(fs.readFileSync(u, "utf8")).matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
        const spec = m[1];
        if (!spec.startsWith(".")) { bad.push(`${rel} → ${spec}（不许 import 包）`); continue; }
        const target = new URL(spec, u).href;
        if (target.startsWith(LIB.href) || KERNEL_OK.includes(target)) continue;
        bad.push(`${rel} → ${spec}`);
      }
    }
    eq(bad.join("；"), "");
  });
  it("仓里不把 col() / has() 读出来的整列强转成可写的数组", () => {
    const bad: string[] = [];
    const re = /\.(?:col|has)\([^)]*\)\s*as\s+(?:unknown\s+as\s+)?(?:Float64Array|Int32Array|Uint8Array|Uint32Array|Float32Array|number\[\])/;
    for (const dir of ["lib/", "src/", "test/"]) for (const u of walk(new URL(dir, ROOT))) {
      const rel = u.href.slice(ROOT.href.length);
      if (rel === "test/undo-tables-guard.test.ts") continue;
      code(fs.readFileSync(u, "utf8")).split("\n").forEach((line, i) => { if (re.test(line)) bad.push(`${rel}:${i + 1}`); });
    }
    eq(bad.join("、"), "");
  });
});
