// scripts/pack-local.mjs —— 备用版：下载的文件夹，双击 index.html 就能用。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书第 3.5 节；共用的那一段 = scripts/pack-site.mjs；样板 = 写歌仓 scripts/pack-local.mjs。
//   · 主程序内联进 index.html（双击打开的页面载不了旁边的 module 文件，内联的可以）；同一个包，不做少功能的另一份。
//   · 页面安全策略留着：给内联的主程序加一条它自己的哈希（script-src 'sha256-…'），别的照旧。
//   · 烤 <meta name="deployment" content="local">（双击打开时协议就是 file:，标记是给「把这个文件夹放到别的服务器上」的情况）。
//   · 运行时才读的 wasm 做成旁边的 <路径>.data.js，用到才载、核哈希（src/resources.ts）：双击打开的页面 fetch 不了旁边的文件。（2026-12-28 Claude Code，首发工单第 2 刀）
//   · 去掉 manifest 那一行（双击打开用不上）。
// 用法：node scripts/pack-local.mjs [输出目录，默认 .local-build/CatsUp] [--fresh]     → 文件夹 + 同名 .zip（解开是一个 CatsUp 文件夹）
import { createHash } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { ROOT, MAIN_RE, RUNTIME_FILES, copySite, bakeMarker, selfCheck, writeFile, zipDir, die } from "./pack-site.mjs";

const args = process.argv.slice(2), fresh = args.includes("--fresh");
const out = resolve(args.find((a) => !a.startsWith("--")) ?? join(ROOT, ".local-build/CatsUp"));
const { html, main } = copySite(out, { fresh });
rmSync(join(out, "dist"), { recursive: true, force: true });   // 主程序内联了，dist/ 不带
rmSync(join(out, "manifest.webmanifest"), { force: true });
for (const f of RUNTIME_FILES.filter((x) => x.endsWith(".wasm"))) {
  const from = join(out, f), bytes = readFileSync(from), line = `(self.__pwaData ??= {})[${JSON.stringify(f)}] = "${bytes.toString("base64")}";\n`;
  writeFile(`${from}.data.js`, line); rmSync(from);
}

const mainJs = main.js.replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n");
if (/\bimport\s*\(\s*["'`]\.\.?\//.test(mainJs)) die("主程序里有 import() 旁边的文件：备用版里载不到");
const inline = mainJs.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");   // 内联进 <script> 时不许提前收尾
const hash = createHash("sha256").update(inline, "utf8").digest("base64");
const CSP_RE = /(<meta http-equiv="Content-Security-Policy" content="[^"]*script-src 'self')/;
if (!CSP_RE.test(html)) die("index.html 里找不到页面安全策略的 script-src 'self'");
const local = bakeMarker(html, "local")
  .replace(CSP_RE, `$1 'sha256-${hash}'`)
  .replace(/\s*<link rel="manifest"[^>]*>/, "")
  .replace(MAIN_RE, () => `<script type="module">${inline}</script>`);
if (MAIN_RE.test(local) || !local.includes(`'sha256-${hash}'`)) die("index.html 没改成（主程序没内联，或者哈希没写进页面安全策略）");
writeFile(join(out, "index.html"), local);
console.log(`[pack] 主程序内联 ${(mainJs.length / 1e6).toFixed(2)} MB`);
selfCheck(out, "备用版");
zipDir(resolve(out, ".."), basename(out), `${out}.zip`);
console.log(`[pack] ✓ ${out}\n[pack] ✓ ${out}.zip`);
