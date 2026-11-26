// scripts/page-shot.mjs —— 无头拍产品页（src/app/boot.ts）几张图：开机、点工具栏、笔拖一张面、单指环绕、撤销。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。第三十九刀写在临时目录，第四十刀开头照统筹定的进仓。
// 用法：node scripts/page-shot.mjs <输出文件夹>。现打一个 boot.ts 的包顶替 index.html 引的那个（不用先跑 build），借 WeebPaint 的 playwright，只走无头。
// 踩过的两处（都是老规矩，不是毛病）：笔压力一直 0.5 = 找位置，要压力猛地变重才下点；笔刚动过 600 ms 内落下的手指算手掌。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/page-shot.mjs <输出文件夹>");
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
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (c) => { if (c.type() === "error" || c.type() === "warning") errors.push(`console.${c.type()}: ${c.text()}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: "load" });
  await page.waitForFunction(() => !!globalThis.__boot, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const shot = async (name) => {
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, name) });
    const st = await page.evaluate(() => { const s = globalThis.__boot.state(); return { tool: s.tool, gesture: s.gesture, hint: s.hint, canUndo: s.canUndo, canRedo: s.canRedo,
      yaw: +s.camera.yaw.toFixed(3), pitch: +s.camera.pitch.toFixed(3), hintLine: document.getElementById("hint")?.textContent, active: [...document.querySelectorAll("#toolbar .tb-btn.active")].map((b) => b.dataset.tool),
      buttons: [...document.querySelectorAll("#toolbar .tb-btn")].map((b) => b.dataset.tool), undoDisabled: document.getElementById("btnUndo").disabled }; });
    console.log(name, JSON.stringify(st));
  };
  const fire = (type, x, y, o) => page.evaluate(([type, x, y, o]) => {
    const c = document.getElementById("board"), r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, clientX: r.left + x, clientY: r.top + y, ...o }));
  }, [type, x, y, o]);
  const drag = async (from, to, o, steps = 8) => {
    await fire("pointermove", from.x, from.y, { ...o, buttons: 0 });
    await fire("pointerdown", from.x, from.y, { ...o, button: 0, buttons: 1 });
    console.log("  after down", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint }; })));
    for (let i = 1; i <= steps; i++) { await fire("pointermove", from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps, { ...o, buttons: 1 }); await page.waitForTimeout(20); }
    console.log("  before up", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint }; })));
    await fire("pointerup", to.x, to.y, { ...o, button: 0, buttons: 0 });
  };
  await shot("boot-1-start.png");
  await page.click('#toolbar .tb-btn[data-tool="move"]');
  await shot("boot-2-move-tool.png");
  const face = await page.evaluate(() => globalThis.__boot.screenOf({ x: 0, y: 0, z: 0.5 }));
  console.log("face at", JSON.stringify(face));
  // 笔：轻按 = 找位置，压力猛地变重 = 下点（user 定的笔的规矩，底座照它）。先轻按、原地重压、再拖。
  await fire("pointermove", face.x, face.y, { pointerId: 7, pointerType: "pen", pressure: 0, buttons: 0 });
  await fire("pointerdown", face.x, face.y, { pointerId: 7, pointerType: "pen", pressure: 0.1, button: 0, buttons: 1 });
  for (const p of [0.12, 0.5, 0.9]) { await fire("pointermove", face.x, face.y, { pointerId: 7, pointerType: "pen", pressure: p, buttons: 1 }); await page.waitForTimeout(16); }
  console.log("  after hard press", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint }; })));
  for (let i = 1; i <= 8; i++) { await fire("pointermove", face.x + 70 * i / 8, face.y - 30 * i / 8, { pointerId: 7, pointerType: "pen", pressure: 0.9, buttons: 1 }); await page.waitForTimeout(20); }
  await page.screenshot({ path: path.join(out, "boot-3a-pen-drag-mid.png") });
  await page.keyboard.press("x");
  await fire("pointermove", face.x + 72, face.y - 30, { pointerId: 7, pointerType: "pen", pressure: 0.9, buttons: 1 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, "boot-3b-lock-x.png") });
  console.log("  lock x", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint, hintLine: document.getElementById("hint")?.textContent }; })));
  console.log("  mid drag", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint, hintLine: document.getElementById("hint")?.textContent }; })));
  await fire("pointerup", face.x + 70, face.y - 30, { pointerId: 7, pointerType: "pen", pressure: 0, button: 0, buttons: 0 });
  await shot("boot-3-pen-drag-face.png");
  await page.waitForTimeout(1500);   // 笔刚动过时落下的手指算手掌（路由的老规矩），等过这一段
  await drag({ x: 650, y: 450 }, { x: 520, y: 420 }, { pointerId: 11, pointerType: "touch", pressure: 0.5 });
  await shot("boot-4-one-finger-orbit.png");
  await page.click("#btnUndo");
  await shot("boot-5-undo.png");
  // 第四十刀：删除——鼠标按在朝相机的那张面（+X 面）正中拖一小段（刮过的都算），松手删掉。
  //   顶面这时只剩十来像素高的一条，刮一下会碰到棱边（刮到边 = 连着的两张面都走，老规矩），所以挑大面。
  await page.click('#toolbar .tb-btn[data-tool="erase"]');
  await page.waitForTimeout(150);   // 点工具栏 → 下一帧界面同步才递给底座
  const side = await page.evaluate(() => globalThis.__boot.screenOf({ x: 0.5, y: 0, z: 0.5 }));
  await drag(side, { x: side.x + 20, y: side.y + 10 }, { pointerId: 1, pointerType: "mouse", pressure: 0.5 }, 4);
  await shot("boot-6-erase-face.png");
} finally {
  await browser.close(); server.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no page errors");
}
