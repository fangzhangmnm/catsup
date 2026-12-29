// scripts/pack-site.mjs —— itch 版和备用版的打包脚本共用的那一段：把官网那一份照 index.html 用到的文件拷出来、烤部署标记、自检。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书 = 家族根 ai-docs/20261103-three-shapes-rulebook.md 第 3.5 节、第 4 节第 11、12 项；样板 = 写歌仓 scripts/pack-site.mjs。
// 同一个包、三种装法，不做少功能的另一份：itch 版 = 整站 + 标记（scripts/pack-itch.mjs）；备用版 = 主程序内联进 index.html（scripts/pack-local.mjs）。
// 运行时才读的文件（index.html 里看不出来的）列在 RUNTIME_FILES；备用版里 wasm 另做成 .data.js（scripts/pack-local.mjs，规则书第 3.5 节）。不起后台线程，线程那一半没有。（2026-12-28 Claude Code，首发工单第 2 刀）
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const die = (msg) => { console.error(`[pack] 停：${msg}`); process.exit(1); };
export const writeFile = (p, data) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
/** index.html 里主程序的那一行。 */
export const MAIN_RE = /<script type="module" src="\.\/dist\/(catsup-[a-z0-9]+\.mjs)"[^>]*><\/script>/;

/** 主程序的字节：默认 = index.html 指着的那个包（发出去的那一份）；fresh = 从 src 现打一份（验还没构建的改动用）。 */
export function mainBundle(fresh) {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const m = MAIN_RE.exec(html); if (!m) die("index.html 里找不到主程序的 <script type=module src>");
  if (!fresh) { const p = join(ROOT, "dist", m[1]); if (!existsSync(p)) die(`index.html 指着 dist/${m[1]}，仓里没有：先 bash scripts/build.sh`); return { name: m[1], js: readFileSync(p, "utf8") }; }
  const tmp = join(ROOT, ".pack-fresh.mjs");
  execFileSync(join(ROOT, "tools/esbuild/esbuild"), [join(ROOT, "src/app/boot.ts"), "--bundle", "--format=esm", "--target=es2020", "--minify", "--keep-names", `--outfile=${tmp}`,
    `--alias:three=${join(ROOT, "src/vendor/three/three.module.js")}`, "--log-level=warning"], { stdio: "inherit" });
  const js = readFileSync(tmp, "utf8"); rmSync(tmp, { force: true });
  return { name: m[1], js };
}

/** 用到时才载的文件（7-Zip：加密、解密时载，src/crypto/sevenzip.ts）和它的许可证。网盘登录的 msal 不带：itch 版和备用版没有网盘。守卫 test/deployment-guard.test.ts。 */
export const RUNTIME_FILES = ["vendor/7z-wasm/7zz.umd.js", "vendor/7z-wasm/7zz.wasm", "vendor/7z-wasm/License.txt"];

/** 包里要有的本地文件：index.html 引用的、manifest 和它的图标、运行时才读的。 */
export function siteFiles(html) {
  const refs = new Set(["manifest.webmanifest", ...RUNTIME_FILES]);
  for (const m of html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/\b(?:src|href)="\.\/([^"?#]+)(?:\?[^"]*)?"/g)) refs.add(m[1]);
  for (const icon of JSON.parse(readFileSync(join(ROOT, "manifest.webmanifest"), "utf8")).icons ?? []) refs.add(String(icon.src).replace(/^\.\//, ""));
  return [...refs];
}

/** 把 index.html 和它用到的本地文件拷进 out（清空重来）。交回 index.html 的字和主程序。 */
export function copySite(out, { fresh = false } = {}) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const html = readFileSync(join(ROOT, "index.html"), "utf8"), main = mainBundle(fresh);
  const refs = siteFiles(html);
  for (const r of refs) {
    if (r === `dist/${main.name}`) { writeFile(join(out, r), main.js.replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n")); continue; }
    const from = join(ROOT, r); if (!existsSync(from) || !statSync(from).isFile()) die(`包里要有 ${r}，仓里没有`);
    mkdirSync(dirname(join(out, r)), { recursive: true }); copyFileSync(from, join(out, r));
  }
  writeFile(join(out, "index.html"), html);
  return { html, main, files: refs };
}

/** 烤部署标记（src/deployment.ts 认的那一串），放在 charset 那一行后面。 */
export function bakeMarker(html, kind) {
  if (/<meta name="deployment"/.test(html)) die("index.html 里已经有部署标记");
  const out = html.replace(/(<meta charset="UTF-8" \/>)/, `$1\n    <meta name="deployment" content="${kind}" />`);
  if (out === html) die("index.html 里找不到 <meta charset> 那一行，标记没处放");
  return out;
}

/** 自检：itch 的上限（一共 ≤ 500 MB、≤ 1000 个文件、单个 ≤ 200 MB）；index.html 在根上。 */
export function selfCheck(out, what) {
  const all = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else all.push([p, statSync(p).size]); } };
  walk(out);
  const total = all.reduce((s, [, n]) => s + n, 0), big = all.filter(([, n]) => n > 200 * 1024 * 1024);
  if (!existsSync(join(out, "index.html"))) die(`${what}：根上没有 index.html`);
  if (all.length > 1000 || total > 500 * 1024 * 1024 || big.length) die(`${what}：超了 itch 的上限（${all.length} 个文件、一共 ${(total / 1e6).toFixed(1)} MB、超 200 MB 的 ${big.length} 个）`);
  console.log(`[pack] ${what}：${all.length} 个文件，一共 ${(total / 1e6).toFixed(2)} MB`);
}

export function zipDir(cwd, what, zip) {
  rmSync(zip, { force: true });
  try { execFileSync("zip", ["-qrX", zip, what], { cwd }); } catch (e) { die(`zip 没打成：${e.message}`); }
}
