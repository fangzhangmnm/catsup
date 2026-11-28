// scripts/probe-extrude-shot.mjs —— 无头拍新页面的「挤出」：点工具栏那一格 → 鼠标在一张面上往外拖（沿法向）→ 落定后的小窗 → 选一张面按 E 键盘起手 → E 起手后右键原地留下。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件；照 probe-inset-shot.mjs）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-extrude-shot.mjs <输出文件夹>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-extrude-shot.mjs <输出文件夹>");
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
  check(buttons.some(([t]) => t === "pp"), `工具栏有挤出那一格：${JSON.stringify(buttons)}`);
  await page.click('#toolbar .tb-btn[data-tool="pp"]');
  await page.waitForTimeout(150);
  check((await st()).tool === "pp", "手上的工具 = 挤出");

  // 鼠标：+X 那张面上按下，往 +X 拖（没选区，直接在面上按下 = 挤它；沿法向）
  const from = await scr({ x: 0.5, y: 0.35, z: 0.85 }), to = await scr({ x: 0.9, y: 0.35, z: 0.85 });
  await fire("pointermove", from.x, from.y, { ...M, buttons: 0 });
  await fire("pointerdown", from.x, from.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 8; i++) { await fire("pointermove", from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  const mid = await st();
  check(mid.gesture !== null && /挤出 1 张面 .*沿法向拖/.test(mid.hint), `拖着时提示行：${mid.hint}`);
  await page.screenshot({ path: path.join(out, "extrude-1-dragging.png") });
  await fire("pointerup", to.x, to.y, { ...M, button: 0, buttons: 0 });
  await shot("extrude-2-done.png");
  const s2 = await st();
  check(s2.gesture === null && s2.canUndo && /挤出了 1 张面/.test(s2.line ?? ""), `落定：${s2.line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field, #afterStrip .strip-toggle")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("挤出")), "落定后的小窗出来了");

  // 键盘起手：选择工具点一下挤出来的顶面 → 挤出工具里按 E → 往外挪 → 点一下落定
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);   // 跟着上一下太快的那一下算连击（底座的老规矩）
  const dx = Number((after.find((x) => x.startsWith("X")) ?? "").match(/[0-9.]+/)?.[0] ?? 0) / 100;   // 刚才挤出去多远（小窗里的 X，厘米）
  const top = await scr({ x: 0.5 + dx * 0.98, y: 0.35, z: 0.85 });
  await fire("pointermove", top.x, top.y, { ...M, buttons: 0 });
  await fire("pointerdown", top.x, top.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", top.x, top.y, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, "extrude-2b-selected.png") });
  console.log("  点选之后：", JSON.stringify(await st()), JSON.stringify(top));
  await page.keyboard.press("e");
  await page.waitForTimeout(50);
  const k1 = await scr({ x: 0.5 + dx + 0.3, y: 0.35, z: 0.85 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", top.x + (k1.x - top.x) * i / 6, top.y + (k1.y - top.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); }
  const kk = await st();
  check(kk.tool === "pp" && kk.gesture !== null && /挤出 1 张面/.test(kk.hint), `E 起手：${kk.tool} ${kk.hint}`);
  await fire("pointerdown", k1.x, k1.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", k1.x, k1.y, { ...M, button: 0, buttons: 0 });
  await shot("extrude-3-keyboard-e.png");
  check(/挤出了 1 张面/.test((await st()).line ?? ""), "E 起手落定");
  const after2 = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .strip-field")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  const dx2 = Number((after2.find((x) => x.startsWith("X")) ?? "").match(/[0-9.]+/)?.[0] ?? 0) / 100;

  // E 起手后右键 = 原地留下（新长的在选区里）
  await page.keyboard.press("e");
  await page.waitForTimeout(50);
  await fire("pointermove", k1.x + 10, k1.y, { ...M, buttons: 0 });
  await fire("pointerdown", k1.x + 10, k1.y, { ...M, button: 2, buttons: 2 });
  await fire("pointerup", k1.x + 10, k1.y, { ...M, button: 2, buttons: 0 });
  await page.evaluate(([x, y]) => { const c = document.getElementById("board"), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: r.left + x, clientY: r.top + y })); }, [k1.x + 10, k1.y]);   // 真浏览器右键松开后来一个 contextmenu
  await shot("extrude-4-in-place.png");
  check(/原地挤出了 1 张面/.test((await st()).line ?? ""), `右键原地留下：${(await st()).line}`);

  // 操纵手柄：选中的是原地留下的那张顶面；隔 700 ms 点它一下 = 出手柄（pull 那一家）；从中心拖 = 换一种拖法（面 = 随手拖）
  await page.waitForTimeout(700);
  const fc = await scr({ x: 0.5 + dx + dx2, y: 0, z: 0.5 });
  await fire("pointermove", fc.x, fc.y, { ...M, buttons: 0 });
  await fire("pointerdown", fc.x, fc.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", fc.x, fc.y, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(700);
  await shot("extrude-5-handles.png");
  check(/手柄：拖箭头 = 沿那根轴挤/.test((await st()).hint), `点选中的面 = 出手柄：${(await st()).hint}`);
  await fire("pointerdown", fc.x, fc.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", fc.x + 6 * i, fc.y - 10 * i, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  const hh = await st();
  check(hh.gesture !== null && /手柄：中心 = 换一种拖法/.test(hh.hint), `拖手柄中心：${hh.hint}`);
  await page.screenshot({ path: path.join(out, "extrude-6-handle-drag.png") });
  await fire("pointerup", fc.x + 36, fc.y - 60, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(100);
  check(/挤出了 1 张面/.test((await st()).line ?? ""), "手柄拖完落定");

  // Ctrl+B：倒角
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(80);
  console.log("  Ctrl+B：", JSON.stringify(await st()));
} finally {
  await browser.close(); server.close();
}
console.log(errors.length ? `页面报错 ${errors.length} 条：\n${errors.join("\n")}` : "页面没报错");
if (fails.length || errors.length) process.exitCode = 1;
