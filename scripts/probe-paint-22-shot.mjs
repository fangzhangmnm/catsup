// scripts/probe-paint-22-shot.mjs —— 无头看绘制工单第 22 刀：顶栏的模式下拉（换到绘制，左栏跟着换）、paint target 那一格和它点开的一层、物件设置窗口「绘制」那一页。
// created 2026-12-12 by Claude Opus 5.5。用法：node scripts/probe-paint-22-shot.mjs <输出文件夹>
// 新文档里根定义没有 image_mapping：paint target 那一格说「没有这一项」，「绘制」那一页说还没开始画（有项的样子在 test/paint-22-mode.test.ts 里对着文档测）。
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-22-shot.mjs <输出文件夹>");
const { page, check, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const railTools = () => page.evaluate(() => [...document.querySelectorAll("#toolbar .tb-btn")].map((b) => b.textContent.trim()).filter(Boolean));
try {
  check(!(await page.locator("#modeSelect").isDisabled()), "模式下拉不再灰着");
  check((await text("#modeSelect"))?.includes("自由建模") === true, `模式下拉 = 自由建模：${await text("#modeSelect")}`);
  check(await page.locator(".paint-target").isHidden(), "不在绘制模式：paint target 那一格藏着");
  const before = await railTools();
  await page.click("#modeSelect");
  await page.waitForTimeout(150);
  await shot("p22-1-mode-menu.png");
  await page.locator(".nav-menu-pop .menu-item", { hasText: "绘制" }).click();
  await page.waitForTimeout(250);
  check((await text("#modeSelect"))?.includes("绘制") === true, `换到绘制：${await text("#modeSelect")}`);
  check(await page.locator(".paint-target").isVisible(), "绘制模式：paint target 那一格露出来");
  const after = await railTools();
  check(after.includes("笔") && JSON.stringify(after) !== JSON.stringify(before), `左栏换成绘制的一组：${after.join(",")}`);
  check((await text(".paint-target"))?.includes("color") === true, `paint target = color：${await text(".paint-target")}`);
  await shot("p22-2-paint-mode.png");
  await page.click(".paint-target");
  await page.waitForTimeout(150);
  await shot("p22-3-paint-target-menu.png");
  await page.keyboard.press("Escape");
  await page.click(".gizmo-object");
  await page.waitForTimeout(250);
  await page.locator('.float-win[data-win="object"] .float-tab', { hasText: "绘制" }).click();
  await page.waitForTimeout(250);
  const body = await text('.float-win[data-win="object"]');
  check(body?.includes("image_mapping") === true, `「绘制」那一页：${body?.slice(0, 120)}`);
  await shot("p22-4-object-paint-page.png");
} finally { await close(); }
