// experiments/20261216-paint-rework-4-graphics/run.mjs —— 打包 page.ts、开无头浏览器、打结果（绘制返工工单第 4 刀；照 20261210-paint-14-shared-graphics 那一份）。
// created 2026-12-16 by Claude Opus 5.5。用法：node experiments/20261216-paint-rework-4-graphics/run.mjs <输出文件夹>
import { LAUNCH, reportRenderer } from "../../scripts/headless-launch.mjs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const out = process.argv[2];
if (!out) throw new Error("用法：node run.mjs <输出文件夹>");
mkdirSync(out, { recursive: true });
function up(rel) { for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, rel); if (existsSync(p)) return p; } throw new Error(`找不到 ${rel}`); }
const esbuild = up("tools/esbuild/esbuild");   // worktree 里没有 tools/（不进 git）：往上找主仓的
function loadPlaywright() {
  try { return createRequire(path.join(repo, "package.json"))("playwright"); } catch { /* 往上找兄弟仓 */ }
  return createRequire(up("20260524 WeebPaint/package.json"))("playwright");
}
const bundle = path.join(out, "page.mjs");
execFileSync(esbuild, [path.join(here, "page.ts"), "--bundle", "--format=esm", "--target=es2022", `--outfile=${bundle}`, `--alias:three=${path.join(repo, "src/vendor/three/three.module.js")}`, "--external:node:*", "--log-level=warning"], { stdio: "inherit" });
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#111"><canvas id="view" style="width:384px;height:384px;image-rendering:pixelated"></canvas><script type="module" src="/page.mjs"></script>`;
const server = createServer((req, res) => {
  if (req.url === "/page.mjs") { res.writeHead(200, { "content-type": "text/javascript" }); res.end(readFileSync(bundle)); return; }
  res.writeHead(200, { "content-type": "text/html" }); res.end(html);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const { chromium } = loadPlaywright();
const browser = await chromium.launch(LAUNCH);
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (c) => { if (c.type() === "error" || c.type() === "warning") errors.push(`console.${c.type()}: ${c.text()}`); });
await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
await reportRenderer(page);
await page.waitForFunction(() => window.__result !== undefined, null, { timeout: 560000 });
const result = await page.evaluate(() => window.__result);
await page.screenshot({ path: path.join(out, "view.png") });
writeFileSync(path.join(out, "result.json"), JSON.stringify({ result, errors }, null, 2));
console.log(JSON.stringify({ result, errors }, null, 2));
await browser.close(); server.close();
if (result.error || errors.length) process.exitCode = 1;
