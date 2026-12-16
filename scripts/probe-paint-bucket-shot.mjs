// scripts/probe-paint-bucket-shot.mjs —— 无头看油漆桶（绘制工单第 65 刀）：进绘制模式、左栏拿油漆桶、点模型 → 「创建画布…」、点一张面 = 填连着的一片（停在棱上）；换「连着的全部」再点一下；撤销。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-paint-bucket-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-bucket-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn[data-tool="tool:paint_bucket"], .tb-btn[data-tool="paint_bucket"], .tb-btn:has(use[href="#paint-bucket"])').first().click({ timeout: 4000 }).catch(async (e) => { await shot("fail.png"); console.log(await page.evaluate(() => document.querySelector("#toolbar, .tool-rail, .toolbar")?.outerHTML.slice(0, 1500))); throw e; }); await page.waitForTimeout(200);
  const cv = await page.locator("#board").boundingBox(), x = cv.x + cv.width / 2, y = cv.y + cv.height / 2;
  const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  await click();
  check(await page.locator(".tool-guard-consent").isVisible(), `没有画布 = 工具护栏：${(await st()).line}`);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await click();
  check(/填了 1 张面/.test((await st()).line), `连着的一片 = 方块的一张面：${(await st()).line}`);
  await shot("bucket-1-bounded.png");
  console.log(await page.evaluate(() => [...document.querySelectorAll("select, [role=combobox], button")].map((b) => b.textContent.trim()).filter((t) => /范围|停在/.test(t)).join(" | ")));
  await page.keyboard.press("Control+z"); await page.waitForTimeout(500);
  await shot("bucket-2-undone.png");
} finally { await close(); }
