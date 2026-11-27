// scripts/page-shot.mjs —— 无头拍产品页（src/app/boot.ts）几张图：开机、点工具栏、笔拖一张面、单指环绕、撤销、删一张面（拍完撤销）、拉出（选项条换成方块 → 拉出 → 转朝向 → 落定）。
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
  // 第四十一刀（底座补齐）开头那件小的：拍完就撤销，后面的图里不留着一个开着口的方块（user 1.733 看到的是方块里面，读成了朝向反了）。
  await page.click("#btnUndo");
  await page.waitForTimeout(100);
  // 拉出：先在底下那一条工具的选项上把形状换成方块（真的点下拉、点菜单里那一项，和人点的一样；小刀「改工具选项的那一条界面」）。
  //   地面上方块旁边按下拖出大小，松手进第二步（环 + 没转时的方向 + 现在的朝向那根线），不按着绕落点挪 = 转朝向，再点一下落定。
  await page.click('#toolbar .tb-btn[data-tool="create"]');
  await page.waitForTimeout(150);
  await shot("boot-7-create-strip.png");
  await page.click("#toolStrip .strip-select");
  await page.waitForTimeout(100);
  await page.locator(".menu-item", { hasText: "立方体" }).first().click();
  await page.waitForTimeout(150);   // 写进工作台 → 下一帧同步点这一条重画
  console.log("  strip after pick:", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#toolStrip .strip-field, #toolStrip .strip-toggle")].map((e) => e.textContent.trim()))));
  await shot("boot-8-create-box-picked.png");
  const R0 = 0.4, inView = (q) => q && q.x > 120 && q.x < 680 && q.y > 120 && q.y < 520;
  const scr = (p) => page.evaluate(([p]) => globalThis.__boot.screenOf(p), [p]);
  let G = null;   // 地面上方块旁边、连同一圈都在画面里的一点
  for (const c of [{ x: 1.4, y: -1.2 }, { x: -1.4, y: -1.2 }, { x: 1.4, y: 0 }, { x: -1.4, y: 0 }, { x: 0, y: -1.6 }]) {
    const q = { ...c, z: 0 }, ring = await Promise.all([0, 1, 2, 3].map((k) => scr({ x: q.x + R0 * Math.cos(k * Math.PI / 2), y: q.y + R0 * Math.sin(k * Math.PI / 2), z: 0 })));
    if (inView(await scr(q)) && ring.every(inView)) { G = q; break; }
  }
  if (!G) throw new Error("拉出：找不到画面里的一块地面");
  const on = (a) => scr({ x: G.x + R0 * Math.cos(a), y: G.y + R0 * Math.sin(a), z: G.z });
  const g0 = await scr(G), s1 = await on(Math.PI / 4);   // 斜着拖：方块边长 = 拖的距离的两倍
  console.log("create at", JSON.stringify(g0), "→", JSON.stringify(s1));
  await drag(g0, s1, { pointerId: 1, pointerType: "mouse", pressure: 0.5 }, 6);
  await page.waitForTimeout(100);
  console.log("  after lift", JSON.stringify(await page.evaluate(() => { const s = globalThis.__boot.state(); return { g: s.gesture, h: s.hint }; })));
  for (let i = 1; i <= 8; i++) { const q = await on((45 + i * 7) * Math.PI / 180); await fire("pointermove", q.x, q.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, buttons: 0 }); await page.waitForTimeout(20); }
  await shot("boot-9-create-orient.png");
  const s2 = await on((45 + 56) * Math.PI / 180);
  await fire("pointerdown", s2.x, s2.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 1 });
  await fire("pointerup", s2.x, s2.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 0 });
  await shot("boot-10-create-done.png");
  // 第四十一刀（底座补齐）落定后的小窗：形状换成圆柱，点一下 = 配置里的尺寸落定，右下出「刚才：拉出圆柱」；在小窗里把段数 16 改成 8（真的点数字、打字、回车）。
  const after = () => page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  await page.click("#toolStrip .strip-select");
  await page.waitForTimeout(100);
  await page.locator(".menu-item", { hasText: "圆柱" }).first().click();
  await page.waitForTimeout(150);
  const c0 = await scr({ x: G.x, y: G.y + 0.9, z: 0 });
  await fire("pointermove", c0.x, c0.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, buttons: 0 });
  await fire("pointerdown", c0.x, c0.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 1 });
  await fire("pointerup", c0.x, c0.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 0 });
  await shot("boot-11-after-cylinder-16.png");
  console.log("  after window:", JSON.stringify(await after()));
  const seg = page.locator("#afterStrip .strip-field", { hasText: "段数" }).locator(".strip-value");
  await seg.click();
  await page.locator("#afterStrip .strip-input").fill("8");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  await shot("boot-12-after-cylinder-8.png");
  console.log("  after window:", JSON.stringify(await after()));
  // 键盘起手：选择工具点圆柱侧面选中它，指针挪到画面上，按 G（不按着鼠标）挪一段 = 跟着走；拍一张，再 Esc。
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(150);
  const cs = await scr({ x: G.x, y: G.y + 0.9, z: 0.2 });
  await fire("pointermove", cs.x, cs.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, buttons: 0 });
  await fire("pointerdown", cs.x, cs.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 1 });
  await fire("pointerup", cs.x, cs.y, { pointerId: 1, pointerType: "mouse", pressure: 0.5, button: 0, buttons: 0 });
  await page.waitForTimeout(150);
  await page.keyboard.press("g");
  for (let i = 1; i <= 6; i++) { await fire("pointermove", cs.x + 15 * i, cs.y - 5 * i, { pointerId: 1, pointerType: "mouse", pressure: 0.5, buttons: 0 }); await page.waitForTimeout(20); }
  await shot("boot-13-g-keyboard-mid.png");
  await page.keyboard.press("Escape");
  await shot("boot-14-g-escape.png");
  // 第四十二刀：操纵手柄。选择工具点方块顶上远的那条边的正中（−0.5, 0, 1：方块朝相机的面这时被前面拉出的圆柱挡着），选中这条边 = 手柄中心就在这一点；换移动；点一下选中的面 = 出手柄；再点一下 = 换朝向（物体 → 世界）；
  //   按住世界 Z 那根箭头拖到一半拍一张、Esc；再点一下 = 换到法向（方块没转过，物体和世界两个朝向看上去一样，这张才看得出换了）。
  //   两下之间隔 700 ms：跟着上一下太快的那一下算连击，不出手柄、不换朝向（底座的老规矩）。
  const M = { pointerId: 1, pointerType: "mouse", pressure: 0.5 };
  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(700); };
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(150);
  const fc = { x: -0.5, y: 0, z: 1 }, fs = await scr(fc);
  await click(fs);
  await page.click('#toolbar .tb-btn[data-tool="move"]');
  await page.waitForTimeout(700);
  await click(fs);
  await shot("boot-15-handles-shown.png");
  await click(fs);
  await shot("boot-16-handles-orient-world.png");
  // 世界 Z 箭头：屏幕上从中心往 Z 的方向；箭头画在 64–100 像素（垂直于视线量），竖着的轴在屏幕上按俯仰缩一点，按在杆子靠外那一截。
  const zs = await scr({ x: fc.x, y: fc.y, z: fc.z + 0.01 }), zl = Math.hypot(zs.x - fs.x, zs.y - fs.y), zd = { x: (zs.x - fs.x) / zl, y: (zs.y - fs.y) / zl };
  const pitch = await page.evaluate(() => globalThis.__boot.state().camera.pitch), r = 82 * Math.cos(pitch), ax = { x: fs.x + zd.x * r, y: fs.y + zd.y * r };
  await fire("pointermove", ax.x, ax.y, { ...M, buttons: 0 });
  await fire("pointerdown", ax.x, ax.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", ax.x - zd.x * 8 * i + 8 * i, ax.y - zd.y * 8 * i, { ...M, buttons: 1 }); await page.waitForTimeout(20); }   // 往下拖（往上箭头会出画面）；横着多挪一点也照样只沿 Z
  await shot("boot-17-handle-arrow-drag-mid.png");
  await page.keyboard.press("Escape");
  await fire("pointerup", ax.x - zd.x * 48 + 48, ax.y - zd.y * 48, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(700);
  await click(fs);
  await shot("boot-18-handles-orient-normal.png");
} finally {
  await browser.close(); server.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no page errors");
}
