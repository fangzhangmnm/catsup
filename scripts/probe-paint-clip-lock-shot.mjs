// scripts/probe-paint-clip-lock-shot.mjs —— 无头看剪贴蒙版、锁定不透明度和图层行上的小标（绘制工单第 90、91 刀）：在真的显卡接口上走一遍抽屉里的两个开关。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-paint-clip-lock-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-clip-lock-shot.mjs <输出文件夹>");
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
  const sw = async (key) => { await page.locator(`${WIN} [data-field="${key}"] input, ${WIN} [data-field="${key}"] button`).first().click(); await page.waitForTimeout(500); };
  await sw("clipping_mask"); console.log((await st()).line); await shot("5-clip.png");
  await sw("lock_alpha"); console.log((await st()).line); await shot("6-clip-lock.png");
  await page.locator(WIN).screenshot({ path: `${out}/7-window.png` });
  const p0 = await px(); await color("#30a050"); await click(50, 40); console.log((await st()).line); check((await px()) === p0, "锁着：填在空白的面上画面不变");
  await click(-50, 40); check((await px()) !== p0, "锁着：有画的面改色"); await shot("8-recolor.png");
  await menu("清空内容"); await page.mouse.move(cx - 50, cy + 40); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400); await shot("9-guard.png");
} finally { await close(); }
