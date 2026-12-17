// scripts/probe-paint-layer-ops-shot.mjs —— 无头看图层的复制、合并、清空、混合模式（绘制工单第 88 刀）：在真的显卡接口上走一遍图层行的「…」和抽屉。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-paint-layer-ops-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-layer-ops-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  const click = async (dx, dy) => { await page.mouse.move(cx + dx, cy + dy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  const color = async (hex) => {
    const inp = page.locator(".wbe-cw-input");
    if (!(await inp.isVisible())) { await page.locator(".strip-color-swatch").first().click(); await page.waitForTimeout(300); }
    await inp.fill(hex); await inp.press("Enter"); await page.waitForTimeout(300);
  };
  await click(0, 0);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  for (const [hex, dx, dy] of [["#e8c468", -50, 40], ["#c83c32", 50, 40]]) { await color(hex); await click(dx, dy); }
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
  const rows = async () => (await page.locator(`${WIN} .wbe-tree-name`).allTextContents()).join(" / ");
  const menu = async (item) => { await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-menu`).click(); await page.waitForTimeout(250); if (item) { await page.getByText(item, { exact: true }).last().click(); await page.waitForTimeout(500); } };
  const px = async () => (await page.screenshot({ clip: { x: 430, y: 110, width: 220, height: 360 } })).toString("base64");   // 立方体没被窗盖着的那一块
  await page.locator(`${WIN} [data-command="paint_layers.add"]`).click(); await page.waitForTimeout(300);
  await color("#5a8fd0"); await click(-50, 40);
  await page.mouse.move(5, 750);
  await menu(); await shot("1-menu.png"); await page.keyboard.press("Escape");
  await menu("设置（混合模式、剪贴蒙版…）"); await shot("2-drawer.png");
  await page.locator(`${WIN} [data-field="mode"] button`).first().click(); await page.waitForTimeout(250); await shot("3-modes.png");
  await page.getByText("正片叠底", { exact: true }).last().click(); await page.waitForTimeout(500); await shot("4-multiply.png");
  const before = await px();
  await menu("向下合并"); console.log(await rows(), (await st()).line); await page.mouse.move(5, 750); await shot("5-merged.png");
  check((await px()) === before, "合并前后画面逐像素一样");
  await menu("复制图层"); console.log(await rows(), (await st()).line);
  await menu("清空内容"); console.log(await rows(), (await st()).line);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await menu("合并全部为新层"); console.log(await rows(), (await st()).line); await shot("6-merge-all.png");
} finally { await close(); }
