// scripts/probe-paint-adjust-shot.mjs —— 无头看图层行「…」里的调色（绘制工单第 63 刀）：油漆桶填一张面 → 图层页「…」→ 色相弹窗改一格 → 确定；再开色彩平衡。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-paint-adjust-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-adjust-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="hierarchy"]', DLG = '.float-win[data-win="dialog"]';
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), x = cv.x + cv.width / 2, y = cv.y + cv.height / 2;
  const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  await click();
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await click(); console.log((await st()).line);
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
  const menu = async (label, name) => { await page.locator(`${WIN} .wbe-tree-row`).nth(1).hover(); await page.locator(`${WIN} .wbe-tree-menu`).last().click(); await page.waitForTimeout(250); if (name) await shot(name); await page.getByText(label).last().click(); await page.waitForTimeout(400); };
  const type = async (key, v) => { await page.locator(`${DLG} [data-field="${key}"] .strip-value`).click(); await page.keyboard.type(String(v)); await page.keyboard.press("Enter"); await page.waitForTimeout(400); };
  await menu("色相 / 饱和度", "adjust-1-menu.png");
  check(await page.locator(DLG).isVisible(), "弹窗开了");
  await shot("adjust-2-before.png");
  await type("hue", 120); await type("brightness", 30);
  await shot("adjust-3-hue.png");
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(400);
  console.log((await st()).line);
  await menu("色彩平衡");
  await type("highlights.0", 100); await type("midtones.2", -100);
  await shot("adjust-4-balance.png");
  await page.click('.dialog-actions [data-item="cancel"]'); await page.waitForTimeout(400);
  console.log((await st()).line);
  await shot("adjust-5-cancelled.png");
} finally { await close(); }
