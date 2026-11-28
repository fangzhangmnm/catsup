// scripts/probe-select-shot.mjs —— 无头拍新页面的选成环、扩选 / 缩选、软选择（上岸表第 14 件剩下的）。
// created 2026-11-28 by Claude Opus 5.5（照 probe-dissolve-shot.mjs）。
// 用法：node scripts/probe-select-shot.mjs <输出文件夹>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-select-shot.mjs <输出文件夹>");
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
  const st = () => page.evaluate(() => { const s = globalThis.__boot.state(); return { tool: s.tool, gesture: s.gesture, hint: s.hint, line: document.getElementById("hint")?.textContent }; });
  /** 这一层三张表里选着的行数、点的位置（米）。 */
  const sel = () => page.evaluate(() => {
    const b = globalThis.__boot, r = b.reader, g = b.layer(), out = {};
    for (const d of ["point", "edge", "face"]) {
      const t = r.table(g, d); let n = 0;
      if (t && t.columns().some((c) => c.name === "select")) { const col = t.column("select"), has = t.has("select"); for (let i = 0; i < t.end; i++) if (t.alive(i) && (!has || has[i]) && col[i] === 1) n++; }
      out[d] = n;
    }
    return out;
  });
  const pos = () => page.evaluate(() => {
    const b = globalThis.__boot, t = b.reader.table(b.layer(), "point"), P = t.column("position"), o = [];
    for (let i = 0; i < t.end; i++) if (t.alive(i)) o.push([P[3 * i] / 1e6, P[3 * i + 1] / 1e6, P[3 * i + 2] / 1e6].map((x) => Math.round(x * 1e4) / 1e4));
    return o;
  });
  const shot = async (name) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify(await sel()), JSON.stringify((await st()).line)); };
  const fire = (type, x, y, o) => page.evaluate(([type, x, y, o]) => {
    const c = document.getElementById("board"), r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, clientX: r.left + x, clientY: r.top + y, ...o }));
  }, [type, x, y, o]);
  const M = { pointerId: 1, pointerType: "mouse", pressure: 0.5 };
  const scr = (p) => page.evaluate(([p]) => globalThis.__boot.screenOf(p), [p]);
  const click = async (p, mods = {}) => {
    const s = await scr(p);
    await fire("pointermove", s.x, s.y, { ...M, ...mods, buttons: 0 });
    await fire("pointerdown", s.x, s.y, { ...M, ...mods, button: 0, buttons: 1 });
    await fire("pointerup", s.x, s.y, { ...M, ...mods, button: 0, buttons: 0 });
    await page.waitForTimeout(120);
  };

  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1（每个点三条边：边环走不下去，只有点中的那一条；边圈 / 面环 = 绕一圈四个）
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(300);
  check((await st()).tool === "select", `拿着选择：${(await st()).tool}`);
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true });   // 顶面和 +X 侧面共着的那条边
  await shot("select-1-alt-edge.png");
  let s = await sel();
  check(s.edge === 1 && s.point === 0 && s.face === 0, `Alt 点方块的边 = 边环只有它一条（每个点三条边，Blender 一样）：${JSON.stringify(s)}`);
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true, ctrlKey: true });
  await shot("select-2-ctrl-alt-ring.png");
  s = await sel();
  check(s.edge === 4, `Ctrl+Alt 点同一条边 = 边圈四条：${JSON.stringify(s)}`);
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true, ctrlKey: true, shiftKey: true });
  s = await sel();
  check(s.edge === 0, `Ctrl+Shift+Alt 点选着的那条 = 边圈整圈取消：${JSON.stringify(s)}`);
  await click({ x: 0.2, y: 0, z: 0.9 }, { altKey: true });   // +X 侧面里面、离顶边最近：面环绕方块一圈 4 张
  await shot("select-3-alt-face.png");
  s = await sel();
  check(s.face === 4 && s.edge === 0, `Alt 点侧面里面 = 面环四张（替换掉之前的）：${JSON.stringify(s)}`);
  // 扩选 / 缩选
  await click({ x: 0, y: 0, z: 1 });   // 选顶面
  check((await sel()).face === 1, `点顶面 = 选一张`);
  await page.keyboard.press("Control+Equal");
  await page.waitForTimeout(150);
  s = await sel();
  check(s.face === 5, `Ctrl+= 扩选：顶面 → 共点的五张（底面不和顶面共点）：${JSON.stringify(s)} ${(await st()).line}`);
  await page.keyboard.press("Control+Minus");
  await page.waitForTimeout(150);
  s = await sel();
  check(s.face === 1, `Ctrl+- 缩回顶面一张：${JSON.stringify(s)} ${(await st()).line}`);
  await shot("select-4-more-less.png");
  // 软选择：选顶面一个角上的点，开软选择（O），半径默认 1 m；G 键盘起手、Z 锁轴、打 0.5、回车
  await click({ x: 0.5, y: 0.5, z: 1 });
  check((await sel()).point === 1, `点一个角上的点 = 选一个`);
  const before = await pos();
  await page.keyboard.press("o");
  await page.waitForTimeout(100);
  check(/软选择 开/.test((await st()).line ?? ""), `O = 软选择开：${(await st()).line}`);
  await page.keyboard.press("g");
  await page.waitForTimeout(150);
  check((await st()).gesture !== null, `G 起手：${JSON.stringify((await st()).gesture)}`);
  await page.keyboard.press("z");
  for (const k of ["0", ".", "5"]) await page.keyboard.press(k);
  await page.waitForTimeout(150);
  await shot("select-5-soft-moving.png");
  check(/软选择 1 m/.test((await st()).hint ?? ""), `提示行说软选择半径：${(await st()).hint}`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const after = await pos();
  const moved = after.map((p, i) => Math.round((p[2] - before[i][2]) * 1e4) / 1e4);
  console.log("  每个点抬了多少 z：", JSON.stringify(moved));
  // 选中的角 = 0.5；离它 1 m 的三个邻点（平滑衰减 d = R → 0）不动；√2、√3 远的更不动。半径放到 1.5 再试一次
  check(moved.filter((x) => x === 0.5).length === 1 && moved.filter((x) => x !== 0 && x !== 0.5).length === 0, `半径 1 m：只有选中的抬 0.5（邻点正好 1 m，Blender 平滑衰减在半径上 = 0）`);
  for (let i = 0; i < 5; i++) await page.keyboard.press("BracketRight");
  await page.waitForTimeout(100);
  const line = (await st()).line ?? "";
  check(/软选择半径 1\.61/.test(line), `] 五下：1 × 1.1⁵ ≈ 1.61 m：${line}`);
  const b2 = await pos();
  await page.keyboard.press("g"); await page.keyboard.press("z");
  for (const k of ["0", ".", "5"]) await page.keyboard.press(k);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const a2 = await pos(), m2 = a2.map((p, i) => Math.round((p[2] - b2[i][2]) * 1e4) / 1e4);
  console.log("  半径 1.61 时每个点抬了多少 z：", JSON.stringify(m2));
  // 期望照按下那一刻的位置算（第一次抬过之后角点在 z = 1.5，邻点离它不再是 1 m）：直线距离 → 平滑衰减 3x² − 2x³，x = (R − d) / R
  const R = 1.61051, iSel = b2.findIndex((p, i) => m2[i] === 0.5), c = b2[iSel];
  const want = b2.map((p, i) => { if (i === iSel) return 0.5; const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); if (d > R) return 0; const x = (R - d) / R; return Math.round(0.5 * (3 * x * x - 2 * x * x * x) * 1e4) / 1e4; });
  check(iSel >= 0 && m2.every((v, i) => Math.abs(v - want[i]) < 2e-4), `半径 1.61：每个点抬的 = 0.5 × 平滑衰减（按距离手算 ${JSON.stringify(want)}）：${JSON.stringify(m2)}`);
  await shot("select-6-soft-wider.png");
  // 撤销：软选择那一步一步撤回
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  check(JSON.stringify(await pos()) === JSON.stringify(b2), `撤销一步 = 回到软选择那一下之前`);
} finally {
  await browser.close(); server.close();
}
if (errors.length) { console.log("页面报错："); for (const e of errors) console.log("  " + e); }
console.log(fails.length || errors.length ? `红 ${fails.length} 处、报错 ${errors.length} 条` : "全绿");
process.exit(fails.length || errors.length ? 1 : 0);
