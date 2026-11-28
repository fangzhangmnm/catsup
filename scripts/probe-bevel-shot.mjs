// scripts/probe-bevel-shot.mjs —— 无头拍新页面的「倒角」：选择工具点一条边 → Ctrl+B 往外挪 → 点一下落定 → 落定后的小窗（宽、段数）→ 撤销 → 点一个角 → Ctrl+Shift+B → 插入那一格里选着边直接拖。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件；照 probe-extrude-shot.mjs）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-bevel-shot.mjs <输出文件夹>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-bevel-shot.mjs <输出文件夹>");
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

  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(700); };
  const glide = async (a, b) => { for (let i = 1; i <= 6; i++) { await fire("pointermove", a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); } };
  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1。选择工具点 +X 面顶上那条边的正中
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  const em = await scr({ x: 0.5, y: 0, z: 1 });
  await click(em);
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(50);
  const away = { x: em.x + 30, y: em.y - 40 };
  await glide(em, away);
  const mid = await st();
  check(mid.tool === "offset" && mid.gesture !== null && /倒角 1 条边/.test(mid.hint), `Ctrl+B 起手：${mid.tool} ${mid.hint}`);
  await page.screenshot({ path: path.join(out, "bevel-1-dragging.png") });
  await fire("pointerdown", away.x, away.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", away.x, away.y, { ...M, button: 0, buttons: 0 });
  await shot("bevel-2-done.png");
  check(/倒角了 1 条边/.test((await st()).line ?? ""), `落定：${(await st()).line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("宽")) && after.some((x) => x.includes("段数")), "小窗有宽和段数");
  // 段数点「+」两下 = 三段圆角
  const plus = page.locator("#afterStrip .strip-field", { hasText: "段数" }).locator("button", { hasText: "+" });
  if (await plus.count()) { await plus.first().click(); await page.waitForTimeout(100); await plus.first().click(); await page.waitForTimeout(150); }
  await shot("bevel-3-segments.png");
  check(!/拒|不行|读不懂/.test((await st()).line ?? ""), `改段数：${(await st()).line}`);

  // 撤销，点 +X+Y 顶上那个角，Ctrl+Shift+B
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  const corner = await scr({ x: 0.5, y: 0.5, z: 1 });
  await click(corner);
  await page.keyboard.press("Control+Shift+b");
  await page.waitForTimeout(50);
  const away2 = { x: corner.x + 45, y: corner.y - 10 };
  await glide(corner, away2);
  const k = await st();
  check(k.gesture !== null && /倒点 1 个点/.test(k.hint), `Ctrl+Shift+B 起手：${k.hint}`);
  await fire("pointerdown", away2.x, away2.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", away2.x, away2.y, { ...M, button: 0, buttons: 0 });
  await shot("bevel-4-point.png");
  check(/倒点了 1 个点/.test((await st()).line ?? ""), `倒点落定：${(await st()).line}`);

  // 插入那一格里：撤销，选边，直接拖 = 倒角
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  await click(em);
  // 2026-11-28（user「让工具条跟着这一下要做的事换」）：插入那一格、选着一条边 = 工具条露倒角的选项、不露插入的开关；选一张面 = 反过来
  const strip = () => page.evaluate(() => { const r = document.getElementById("toolStrip"); return r && !r.hidden ? r.textContent : ""; });
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/量法/.test(t) && /段数/.test(t) && /外斜接/.test(t) && !/各自/.test(t), `选着边：工具条 = 倒角的选项（${t}）`); }
  await page.screenshot({ path: path.join(out, "bevel-6-strip-edge.png") });
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(await scr({ x: 0, y: 0, z: 1 }));
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/各自/.test(t) && !/量法/.test(t), `选着面：工具条 = 插入的开关（${t}）`); }
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(await scr({ x: 0.5, y: 0.5, z: 1 }));
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/量法/.test(t) && !/外斜接/.test(t) && !/各自/.test(t), `只选着点：工具条 = 倒点的选项、没有斜接（${t}）`); }
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(em);
  await page.click('#toolbar .tb-btn[data-tool="offset"]');
  await page.waitForTimeout(700);
  await fire("pointermove", em.x, em.y, { ...M, buttons: 0 });   // 按在选中的那条边上（按在别的面上 = 插那张面，三分法）
  await fire("pointerdown", em.x, em.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", em.x + 6 * i, em.y - 8 * i, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  check(/倒角 1 条边/.test((await st()).hint), `插入那一格里拖选中的边：${(await st()).hint}`);
  await fire("pointerup", em.x + 36, em.y - 48, { ...M, button: 0, buttons: 0 });
  await shot("bevel-5-drag-in-inset-slot.png");
  check(/倒角了 1 条边/.test((await st()).line ?? ""), `拖完落定：${(await st()).line}`);
} finally {
  await browser.close(); server.close();
}
console.log(errors.length ? `页面报错 ${errors.length} 条：\n${errors.join("\n")}` : "页面没报错");
if (fails.length || errors.length) process.exitCode = 1;
