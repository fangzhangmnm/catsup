// lib/definition-graph 的边界（第 3 集刀 2；施工单第三十二节、提案 9.7）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// > as-of 2026-11-18 · foundation-1 9.12 第 2 段
// ① 只 import 自己目录里的文件，和 lib/file-format、lib/undo-tables、lib/binary-layout 的 index.ts（import type、export … from 都算）；不 import 包（node: 也不行）。
//    所以碰不到 src/、three。
// ② 不碰 DOM（document / window / navigator / HTMLElement / requestAnimationFrame / globalThis）。
// ③ 不用会变的东西：Math.random、Date.now、new Date、crypto、performance.now（同一份表展开两次答得一样）。
// ④ 「visible」（层的那一栏）只在 layer-switch.ts 里出现（提案 9.7：以后层的眼睛挪到桌面状态，只换这一个实现）。大写的 VISIBLE 旗子不算。
// ⑤ 不读几何的字节：不出现 bytesOf / bytesAt / openGeometry / readGeometry，不从 lib/binary-layout 拿值（只许 import type）。
import { describe, it, eq } from "./runner.mjs";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
const LIB = new URL("lib/definition-graph/", ROOT);
// lib/expansion/placement.ts：第四刀施工单第四节第 6 条把摆放的式子从这里搬过去、这里改成从新位置 import（2026-11-20 Opus，第四刀第三段）
const ALLOWED = ["lib/file-format/index.ts", "lib/undo-tables/index.ts", "lib/binary-layout/index.ts", "lib/expansion/placement.ts"].map((p) => new URL(p, ROOT).href);
const LAYOUT_INDEX = new URL("lib/binary-layout/index.ts", ROOT).href;
function* walk(dir: URL): Generator<URL> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) yield* walk(u); else if (/\.(m?[jt]s)$/.test(d.name)) yield u;
  }
}
/** 去掉注释（字符串里的不管：这里的规矩只看代码）。 */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const files = (): [string, string][] => [...walk(LIB)].map((u) => [u.href.slice(ROOT.href.length), code(fs.readFileSync(u, "utf8"))]);
/** 每一处 import / export … from：[文件, 写的路径, 是不是 import type]。 */
function imports(): [string, string, string, boolean][] {
  const out: [string, string, string, boolean][] = [];
  for (const u of walk(LIB)) {
    const rel = u.href.slice(ROOT.href.length), src = code(fs.readFileSync(u, "utf8"));
    // import … from "x"、export … from "x"、import("x")、只为副作用的 import "x"（后两样都算拿值）
    for (const m of src.matchAll(/\b(import|export)\s+(type\s+)?[^;"'`]*?\bfrom\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']/g)) {
      const spec = m[3] ?? m[4] ?? m[5];
      out.push([rel, spec, spec.startsWith(".") ? new URL(spec, u).href : spec, !!m[2]]);
    }
  }
  return out;
}

describe("lib/definition-graph 的边界", () => {
  it("① 只 import 自己和数据层的三个 index.ts；不 import 包", () => {
    const bad: string[] = [];
    for (const [rel, spec, target] of imports()) {
      if (!spec.startsWith(".")) { bad.push(`${rel} → ${spec}（不许 import 包）`); continue; }
      if (target.startsWith(LIB.href) || ALLOWED.includes(target)) continue;
      bad.push(`${rel} → ${spec}`);
    }
    eq(bad.join("\n"), "");
    eq(imports().length > 0, true, "the scan sees the imports");
  });
  it("② 不碰 DOM", () => {
    const bad: string[] = [];
    for (const [rel, src] of files()) for (const m of src.matchAll(/\b(document|window|navigator|HTMLElement|requestAnimationFrame|globalThis)\b/g)) bad.push(`${rel}: ${m[1]}`);
    eq(bad.join("\n"), "");
  });
  it("③ 不用会变的东西（随机、钟、crypto）", () => {
    const bad: string[] = [];
    for (const [rel, src] of files()) for (const m of src.matchAll(/Math\.random|Date\.now|new\s+Date\b|\bcrypto\b|performance\.now/g)) bad.push(`${rel}: ${m[0]}`);
    eq(bad.join("\n"), "");
  });
  it("④ 「visible」只在 layer-switch.ts 里", () => {
    const bad: string[] = [];
    let inSwitch = 0;
    for (const [rel, src] of files()) {
      const n = [...src.matchAll(/\bvisible\b/g)].length;
      if (rel.endsWith("/layer-switch.ts")) inSwitch += n; else if (n) bad.push(`${rel}: ${n}`);
    }
    eq(bad.join("\n"), "");
    eq(inSwitch > 0, true, "the layer switch reads the column");
  });
  it("⑤ 不读几何的字节", () => {
    const bad: string[] = [];
    for (const [rel, src] of files()) for (const m of src.matchAll(/\b(bytesOf|bytesAt|openGeometry|readGeometry|decodeGeometry)\b/g)) bad.push(`${rel}: ${m[1]}`);
    for (const [rel, spec, target, isType] of imports()) if (target === LAYOUT_INDEX && !isType) bad.push(`${rel} → ${spec}（只许 import type）`);
    eq(bad.join("\n"), "");
  });
});
