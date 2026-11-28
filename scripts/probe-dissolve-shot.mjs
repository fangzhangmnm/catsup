// scripts/probe-dissolve-shot.mjs —— 无头拍新页面的溶解：删除工具按住 Shift 刮方块的一条边、一个角上的点（mesh.dissolve），撤销两步。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半；照 probe-knife-shot.mjs）。
// 用法：node scripts/probe-dissolve-shot.mjs <输出文件夹>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-dissolve-shot.mjs <输出文件夹>");
mkdirSync(out, { recursive: true });
const bundle = path.join(out, "boot.mjs");
execFileSync(path.join(repo, "tools/esbuild/esbuild"), [path.join(repo, "src/app/boot.ts"), "--bundle", "--format=esm", "--target=es2020", `--outfile=${bundle}`,
  `--alias:three=${path.join(repo, "src/vendor/three/three.module.js")}`, "--log-level=warning"], { stdio: "inherit" });
const html = readFileSync(path.join(repo, "index.html"), "utf8");
const m = html.match(/\.\/dist\/(catsup-[0-9a-f]+\.mjs)/); if (!m) throw new Error("index.html 里找不到包");
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const p = u === `/dist/${m[1]}` ? bundle : path.join(repo, u === "/" ? "/index.html" : u);
  if (!p.startsWith(repo) && p !== bundle || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const wp = path.resolve(repo, "../../../../20260524 WeebPaint");
const { chromium } = createRequire(path.join(wp, "package.json"))("playwright");
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [], fails = [];
const check = (ok, what) => { console.log(ok ? "  ✓" : "  ✗", what); if (!ok) fails.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (c) => { if (c.type() === "error") errors.push(`console.error: ${c.text()}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: "load" });
  await page.waitForFunction(() => !!globalThis.__boot, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const st = () => page.evaluate(() => { const s = globalThis.__boot.state(); return { tool: s.tool, gesture: s.gesture, hint: s.hint, canUndo: s.canUndo, line: document.getElementById("hint")?.textContent }; });
  const shot = async (name) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify(await st())); };
  const fire = (type, x, y, o) => page.evaluate(([type, x, y, o]) => {
    const c = document.getElementById("board"), r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, clientX: r.left + x, clientY: r.top + y, ...o }));
  }, [type, x, y, o]);
  const M = { pointerId: 1, pointerType: "mouse", pressure: 0.5 };
  const scr = (p) => page.evaluate(([p]) => globalThis.__boot.screenOf(p), [p]);

  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1。删除工具按住 Shift 刮 = 溶解（交出去的命令 = mesh.dissolve）
  await page.click('#toolbar .tb-btn[data-tool="erase"]');
  await page.waitForTimeout(400);
  check((await st()).tool === "erase", `左柱有删除：${(await st()).tool}`);
  await page.screenshot({ path: path.join(out, "dissolve-0-before.png") });
  const S = { ...M, shiftKey: true };
  // ① 溶一条边：顶面和 +X 侧面共着的那条（x = 0.5、z = 1）
  const e = await scr({ x: 0.5, y: 0, z: 1 });
  await fire("pointermove", e.x, e.y, { ...S, buttons: 0 });
  await fire("pointerdown", e.x, e.y, { ...S, button: 0, buttons: 1 });
  await page.waitForTimeout(120);
  check(/溶解 1 处/.test((await st()).hint ?? ""), `按住 Shift 刮到一条边：${(await st()).hint}`);
  await fire("pointerup", e.x, e.y, { ...S, button: 0, buttons: 0 });
  await shot("dissolve-1-edge.png");
  check((await st()).canUndo && !/拒|没|读不懂/.test((await st()).line ?? ""), `溶解边落定：${(await st()).line}`);
  // ② 再溶一个角上的点（顶面的 −X −Y 角）
  const v = await scr({ x: -0.5, y: -0.5, z: 1 });
  await fire("pointermove", v.x, v.y, { ...S, buttons: 0 });
  await fire("pointerdown", v.x, v.y, { ...S, button: 0, buttons: 1 });
  await page.waitForTimeout(120);
  await fire("pointerup", v.x, v.y, { ...S, button: 0, buttons: 0 });
  await shot("dissolve-2-vert.png");
  check(!/拒|读不懂/.test((await st()).line ?? ""), `溶解点落定：${(await st()).line}`);
  // ③ 撤销两步回到方块
  await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
  await shot("dissolve-3-undone.png");
} finally {
  await browser.close(); server.close();
}
console.log(errors.length ? `页面报错 ${errors.length} 条：\n${errors.join("\n")}` : "页面没报错");
if (fails.length || errors.length) process.exitCode = 1;
