// scripts/shot-kit.mjs —— 无头拍新页面的截图脚本共用的那一段：打包 src/app/boot.ts、起一个本地小服务、开无头浏览器、开页面，外加读页面、点页面的几个小函数。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 15 件「只给截图脚本用的口拿掉」；user 11-28「清理掉，做彻底」）。
// 以前页面在全局上挂着一个只给这些脚本用的 __boot（读底座的状态、读整份文档、把三维点换成屏幕位置），产品页面上开着一个只给测试用的后门。拿掉之后：
//   · 状态只从页面上人看得见的地方读：提示行（#hint）、工具栏亮着的那一格（.tb-btn.active 的 data-tool）、撤销钮能不能按（#btnUndo）。
//   · 三维点 → 屏幕位置：脚本这边用产品同一个相机类（src/view/camera.ts OrbitCamera）和工作台相机的起始值（src/user-space/workbench/keys.ts EDITOR_CAMERA）算，
//     画布大小从页面量。页面上的相机不会被这些脚本动（谁转了视角，谁之后就不能再用 scr）。
//   · 数据对不对（选中了几个、点挪到哪）归单元测试，截图脚本不核。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCH, reportRenderer } from "./headless-launch.mjs";
import { OrbitCamera } from "../src/view/camera.ts";
import { EDITOR_CAMERA } from "../src/user-space/workbench/keys.ts";

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadPlaywright() {
  try { return createRequire(path.join(repo, "package.json"))("playwright"); } catch { /* 往下找兄弟仓 */ }
  for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) {
    const wp = path.join(d, "20260524 WeebPaint", "package.json");
    if (existsSync(wp)) return createRequire(wp)("playwright");
  }
  throw new Error("找不到 playwright（本仓和往上各层的 20260524 WeebPaint 都没有）");
}

/** 打包、起服务、开页面。out = 截图放哪（打出来的包也放这里）。交回 page 和一套小函数；用完 close()。 */
export async function openShot(out, { viewport = { width: 800, height: 600 }, deviceScaleFactor = 1 } = {}) {   // deviceScaleFactor：给人看的截图写 2（2026-12-12 加）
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
  // edited 2026-11-28 by Claude Opus 5.5（验收）：原来写死往上四层找 WeebPaint，只在 worktree 里对，主目录里找到 /home 去了。
  // 改成先照常 require；找不到再从仓往上一层一层找兄弟仓 WeebPaint 借。
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(LAUNCH);
  const errors = [], fails = [];
  const page = await browser.newPage({ locale: "zh-CN", viewport, deviceScaleFactor });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (c) => { if (c.type() === "error") errors.push(`console.error: ${c.text()}`); });
  page.setDefaultTimeout(8000);   // Playwright 默认 30 秒：等一个不在的元件、又被 catch 吞掉，就是每张图悄悄多 30 秒（2026-12-16 查出来的）
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: "load" });
  await page.waitForSelector("#toolbar .tb-btn.active", { timeout: 8000 });   // 工具栏亮了一格 = 页面起来了
  await page.waitForTimeout(300);
  const renderer = await reportRenderer(page);

  const check = (ok, what) => { console.log(ok ? "  ✓" : "  ✗", what); if (!ok) fails.push(what); };
  /** 页面上看得见的状态：手上的工具（工具栏亮着的那格）、提示行、撤销 / 重做钮能不能按。 */
  const st = () => page.evaluate(() => ({
    tool: document.querySelector("#toolbar .tb-btn.active")?.getAttribute("data-tool") ?? null,
    line: document.getElementById("hint")?.textContent ?? "",
    canUndo: !(document.getElementById("btnUndo")?.disabled ?? true),
    canRedo: !(document.getElementById("btnRedo")?.disabled ?? true),
  }));
  const cam = new OrbitCamera(), c0 = EDITOR_CAMERA.initial;
  cam.target = { x: c0.target[0], y: c0.target[1], z: c0.target[2] }; cam.yaw = c0.yaw; cam.pitch = c0.pitch; cam.halfH = c0.half_h; cam.projection = c0.projection; cam.fovY = c0.fov_y;
  /** 三维点（米）在画布上的位置（像素）：起始相机 + 画布现在的大小。 */
  const scr = async (p) => {
    const r = await page.evaluate(() => { const b = document.getElementById("board").getBoundingClientRect(); return { w: Math.max(1, Math.round(b.width)), h: Math.max(1, Math.round(b.height)) }; });
    const s = cam.project(p, r); if (!s) throw new Error(`scr: ${JSON.stringify(p)} 在相机后面`); return s;
  };
  const fire = (type, x, y, o) => page.evaluate(([type, x, y, o]) => {
    const c = document.getElementById("board"), r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, clientX: r.left + x, clientY: r.top + y, ...o }));
  }, [type, x, y, o]);
  const M = { pointerId: 1, pointerType: "mouse", pressure: 0.5 };
  /** 鼠标在三维点 p 上点一下。 */
  const click = async (p, mods = {}) => {
    const s = await scr(p);
    await fire("pointermove", s.x, s.y, { ...M, ...mods, buttons: 0 });
    await fire("pointerdown", s.x, s.y, { ...M, ...mods, button: 0, buttons: 1 });
    await fire("pointerup", s.x, s.y, { ...M, ...mods, button: 0, buttons: 0 });
    await page.waitForTimeout(120);
  };
  /** 拍一张，顺手打印提示行。 */
  const shot = async (name) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify((await st()).line)); };
  /** 换工具：点工具栏那一格，等界面同步递给底座。 */
  const pickTool = async (id) => { await page.click(`#toolbar .tb-btn[data-tool="${id}"]`); await page.waitForTimeout(300); };
  const close = async () => {
    await browser.close(); server.close();
    console.log(errors.length ? `页面报错 ${errors.length} 条：\n${errors.join("\n")}` : "页面没报错");
    if (fails.length || errors.length) process.exitCode = 1;
  };
  return { page, out, check, st, scr, cam, fire, click, shot, pickTool, M, close, errors, fails, renderer };
}
