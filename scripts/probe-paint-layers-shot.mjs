// scripts/probe-paint-layers-shot.mjs —— 无头看大纲窗的图层页（绘制工单第 33 刀）：进绘制模式、在模型上起笔 → 「创建画布…」、开大纲窗换到图层页、新建两个图层、藏起一个。
// created 2026-12-14 by Claude Opus 5.5。用法：node scripts/probe-paint-layers-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-layers-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
const rows = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .wbe-tree-row`)].map((r) => `${r.dataset.key}|${r.textContent.trim()}|${r.className}`), WIN);
try {
  await page.click(".mode-select");
  await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click();
  await page.waitForTimeout(300);
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(300);
  check(await page.locator(".tool-guard-consent").isVisible(), `工具护栏有「创建画布…」：${(await st()).line}`);
  await page.click(".tool-guard-consent");
  await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]');
  await page.waitForTimeout(800);
  await page.click(".gizmo-hier");
  await page.waitForTimeout(250);
  await page.locator(`${WIN}`).getByText("图层", { exact: true }).first().click();
  await page.waitForTimeout(300);
  check((await rows()).length >= 2, `图层页：${(await rows()).join(" / ")}`);
  await shot("layers-1-one.png");
  for (let i = 0; i < 2; i++) { await page.click(`${WIN} [data-command="paint_layers.add"]`); await page.waitForTimeout(300); }
  console.log((await rows()).join("\n"));
  await shot("layers-2-three.png");
  await page.locator(`${WIN} .wbe-tree-row`).nth(3).locator("button").last().click();   // 最底下那一层的眼睛
  await page.waitForTimeout(300);
  console.log((await rows()).join("\n"));
  await shot("layers-3-hidden.png");
} finally { await close(); }
