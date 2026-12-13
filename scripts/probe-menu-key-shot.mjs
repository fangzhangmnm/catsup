// scripts/probe-menu-key-shot.mjs —— 无头核左上的快捷按键面板、顶栏的右键钮、推子组（绘制工单第 19 刀，2026-12-12，Claude Opus 5.5；
//   原来核的是 ☰ 下面那一行屏幕上的键，2026-12-11）。
//   没有触屏 = 右键钮不摆、快捷按键面板藏着（还没有 pinned 是 quick 的选项）；有触屏 = 右键钮在顶栏「层级 · 物体 · 模式」后面、Shift 钮在 ☰ 下面的快捷按键面板里，
//   左栏从面板下面开始；点画布上一张面再点右键钮 = 在那一点弹右键菜单；拿变换、按 O 开软选择 = 推子组露出软半径、不透明度，关掉 = 推子组收起。
//   用法：node scripts/probe-menu-key-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-menu-key-shot.mjs <输出文件夹>");
const { page, check, shot, fire, close, errors, fails } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
try {
  const keys = () => page.evaluate(() => {
    const box = (q) => { const e = document.querySelector(q); if (!e || e.hidden || e.closest("[hidden]")) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; };
    return { panel: box("#quickPanel"), rail: box(".hud-rail-tools"), menu: box("#btnMenu"), mode: box("#modeSelect"), shift: box("#quickPanel .osk-latch"), tap: box(".hud-menu-key .osk-tap"),
      faders: [...document.querySelectorAll(".fader-bank .fader:not([hidden]) .fader-label")].map((e) => e.textContent), bank: box(".fader-bank") };
  });
  const k0 = await keys();
  check(!k0.tap && !k0.shift && !k0.panel, `没有触屏：右键钮、Shift 钮都不露，快捷按键面板藏着 ${JSON.stringify(k0)}`);
  check(k0.rail.y < 60, `没有触屏：左栏照旧不让（顶边 ${k0.rail.y}）`);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 }));
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#toolbar .tb-btn.active", { timeout: 8000 });
  await page.waitForTimeout(300);
  const k1 = await keys();
  console.log("  位置", JSON.stringify(k1));
  check(!!k1.tap && !!k1.shift, "有触屏、选择工具：右键钮、Shift 钮都露");
  if (k1.tap && k1.shift) {
    check(k1.tap.x >= k1.mode.r && Math.abs(k1.tap.y - k1.mode.y) < 2, "右键钮在顶栏工作台下拉的右边、同一行");
    check(k1.shift.y >= k1.menu.b && Math.abs(k1.shift.x - k1.menu.x) < 6, `Shift 钮在 ☰ 下面、左对齐（${k1.shift.x} / ${k1.menu.x}）`);
    check(k1.rail.y >= k1.panel.b, `左栏顶边在快捷按键面板下面（左栏 ${k1.rail.y}，面板底 ${k1.panel.b}）`);
  }
  await shot("p19-1-touch-top-left.png");
  const face = await page.evaluate(() => { const b = document.getElementById("board").getBoundingClientRect(); return { x: b.width * 0.45, y: b.height * 0.45 }; });   // 起始场景的方块正面
  const T = { pointerId: 3, pointerType: "touch", pressure: 0.5, isPrimary: true };
  await fire("pointerdown", face.x, face.y, { ...T, button: 0, buttons: 1 });
  await fire("pointerup", face.x, face.y, { ...T, button: 0, buttons: 0 });
  await page.waitForTimeout(700);
  const before = await page.evaluate(() => document.body.querySelectorAll("*").length);
  await page.click(".hud-menu-key .osk-tap");
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => document.body.querySelectorAll("*").length);
  check(after > before, `点右键钮之后弹出了菜单（页面元素 ${before} → ${after}）`);
  await shot("p19-2-menu-key-tapped.png");
  await page.keyboard.press("Escape");
  await page.click(`#toolbar .tb-btn:has-text("变换")`); await page.waitForTimeout(300);   // 新的工具栏上没有 data-tool，照钮上的字点
  check((await keys()).faders.length === 0, "变换、软选择关着：推子组收着");
  await page.keyboard.press("o");
  await page.waitForTimeout(300);
  const k2 = await keys();
  check(k2.faders.join(",") === "软半径,不透明度" && !!k2.bank, `开了软选择：推子组露出软半径、不透明度 ${JSON.stringify(k2.faders)}`);
  if (k2.bank) check(k2.bank.x >= k2.rail.r, `推子组在左栏右边（推子组 ${k2.bank.x}，左栏右边 ${k2.rail.r}）`);
  await shot("p19-3-soft-selection-fader.png");
  if (k2.bank) {   // 拖一下推子：值跟着变（读数气泡露出来）
    const s = await page.evaluate(() => { const r = document.querySelector(".fader-bank .vslider").getBoundingClientRect(); return { x: r.left + r.width / 2, top: r.top, b: r.bottom }; });
    await page.mouse.move(s.x, s.b - 10); await page.mouse.down(); await page.mouse.move(s.x, s.top + 30, { steps: 6 });
    const bubble = await page.evaluate(() => document.querySelector(".fader-bank .vslider-bubble")?.textContent ?? "");
    check(/软半径/.test(bubble), `拖推子时读数气泡：${bubble}`);
    await shot("p19-4-fader-drag.png");
    await page.mouse.up();
  }
  await page.keyboard.press("o");
  await page.waitForTimeout(300);
  check((await keys()).faders.length === 0, "关掉软选择：推子组收起");
} finally {
  console.log(errors.length ? errors.join("\n") : "  （页面没有报错）");
  await close();
  if (fails.length) process.exitCode = 1;
}
