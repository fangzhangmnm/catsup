// scripts/probe-paint-bucket-shot.mjs —— 无头看油漆桶（绘制工单第 65 刀）：进绘制模式、左栏拿油漆桶、点模型 → 「创建画布…」、画笔横着画一条线、点线下面 = 只填那一半（停在棱上）；马后炮关掉「停在棱」、开容隙；清空；撤销。（2026-12-17 第 73 刀改）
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
  // 画笔横着一条线
  await page.keyboard.press("b"); await page.waitForTimeout(200);
  await page.mouse.move(x - 260, y - 20); await page.mouse.down(); for (let k = 1; k <= 26; k++) await page.mouse.move(x - 260 + 20 * k, y - 20); await page.mouse.up(); await page.waitForTimeout(500);
  await shot("bucket-0-line.png");
  await page.locator('.tb-btn[data-tool="tool:paint_bucket"], .tb-btn[data-tool="paint_bucket"], .tb-btn:has(use[href="#paint-bucket"])').first().click(); await page.waitForTimeout(200);
  const below = async () => { await page.mouse.move(x, y + 40); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(600); };
  await below();
  check(/填了颜色连着的一片/.test((await st()).line), `填：${(await st()).line}`);
  await shot("bucket-1-half.png");
  const strip = page.locator(".fstrip-last-step");
  check(await strip.isVisible(), `马后炮出着：${(await strip.innerText()).replace(/\s+/g, " ")}`);
  await strip.getByText("容隙").first().click(); await page.waitForTimeout(500);
  check(/缺口宽/.test(await strip.innerText()) , `容隙开着 = 多一格缺口宽：${(await strip.innerText()).replace(/\s+/g, " ")}`);
  await shot("bucket-2-gap.png");
  await strip.getByText("自动扩张").first().click(); await page.waitForTimeout(500);
  check(/扩张\s*−/.test((await strip.innerText()).replace(/\s+/g, " ")), `自动扩张开着：${(await strip.innerText()).replace(/\s+/g, " ")}`);
  await shot("bucket-2b-expand.png");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(500);
  check(!(await strip.isVisible()), "撤销 = 马后炮收起");
  await shot("bucket-3-undone.png");
} finally { await close(); }
