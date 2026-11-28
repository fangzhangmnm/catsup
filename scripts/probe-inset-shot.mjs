// scripts/probe-inset-shot.mjs —— 无头拍新页面的「插入」：点工具栏那一格 → 鼠标在一张面上往中心拖（区域插入）→ 落定后的小窗 → 选中的面上按 I 键盘起手再插一圈 → 工具条换「各自」。
// created 2026-11-28 by Claude Opus 5.5（user「为新页面做，都接上」）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-inset-shot.mjs <输出文件夹>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-inset-shot.mjs <输出文件夹>");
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

  const buttons = await page.evaluate(() => [...document.querySelectorAll("#toolbar .tb-btn")].map((b) => [b.dataset.tool, b.title]));
  check(buttons.some(([t]) => t === "offset"), `工具栏有插入那一格：${JSON.stringify(buttons)}`);
  await page.click('#toolbar .tb-btn[data-tool="offset"]');
  await page.waitForTimeout(150);
  await shot("inset-1-tool.png");
  check((await st()).tool === "offset", "手上的工具 = 插入");
  const strip = await page.evaluate(() => [...document.querySelectorAll("#toolStrip .strip-field, #toolStrip .strip-toggle")].map((e) => e.textContent.trim()));
  console.log("  工具条：", JSON.stringify(strip));
  check(strip.some((x) => x.includes("各自")) && strip.some((x) => x.includes("等宽")), "工具条露出 Blender 的那几个开关");

  // 鼠标：+X 那张大面上，靠角的一点按下，往面中心拖（区域插入）
  const from = await scr({ x: 0.5, y: 0.35, z: 0.85 }), to = await scr({ x: 0.5, y: 0.15, z: 0.65 });
  await fire("pointermove", from.x, from.y, { ...M, buttons: 0 });
  await fire("pointerdown", from.x, from.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 8; i++) { await fire("pointermove", from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  const mid = await st();
  check(mid.gesture !== null && /插入 1 张面（区域）/.test(mid.hint), `拖着时提示行：${mid.hint}`);
  await page.screenshot({ path: path.join(out, "inset-2-dragging.png") });
  await fire("pointerup", to.x, to.y, { ...M, button: 0, buttons: 0 });
  await shot("inset-3-done.png");
  const s3 = await st();
  check(s3.gesture === null && s3.canUndo && /插入了 1 张面/.test(s3.line ?? ""), `落定：${s3.line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field, #afterStrip .strip-toggle")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("宽")) && after.some((x) => x.includes("抬高")), "落定后的小窗有宽和抬高");

  // 键盘起手：落定时选区换成了那张面；光标挪到面上、按 I、往中心挪、点一下落定
  const k0 = await scr({ x: 0.5, y: 0.25, z: 0.75 }), k1 = await scr({ x: 0.5, y: 0.12, z: 0.62 });
  await fire("pointermove", k0.x, k0.y, { ...M, buttons: 0 });
  await page.keyboard.press("i");
  await page.waitForTimeout(50);
  for (let i = 1; i <= 6; i++) { await fire("pointermove", k0.x + (k1.x - k0.x) * i / 6, k0.y + (k1.y - k0.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); }
  const kk = await st();
  check(kk.gesture !== null && /插入 1 张面/.test(kk.hint), `I 起手：${kk.hint}`);
  await fire("pointerdown", k1.x, k1.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", k1.x, k1.y, { ...M, button: 0, buttons: 0 });
  await shot("inset-4-keyboard-i.png");
  check(/插入了 1 张面/.test((await st()).line ?? ""), "I 起手落定");

  // Ctrl+B：倒角还没接，起不了、说一句
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(80);
  console.log("  Ctrl+B：", JSON.stringify(await st()));

  // 工具条换「各自」
  await page.locator("#toolStrip .strip-toggle", { hasText: "各自" }).first().click();
  await page.waitForTimeout(150);
  await shot("inset-5-individual.png");
  check(!(await page.evaluate(() => [...document.querySelectorAll("#toolStrip .strip-toggle")].map((e) => e.textContent.trim()))).some((x) => x.includes("破口")), "选「各自」后「破口也插」「沿边滑」收起来");
} finally {
  await browser.close(); server.close();
}
console.log(errors.length ? `页面报错 ${errors.length} 条：\n${errors.join("\n")}` : "页面没报错");
if (fails.length || errors.length) process.exitCode = 1;
