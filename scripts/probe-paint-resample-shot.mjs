// scripts/probe-paint-resample-shot.mjs —— 无头看「改分辨率…」（绘制工单第 89 刀）：物件设置窗口「绘制」页的钮、弹窗、放大缩小之后模型上的画。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-paint-resample-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-resample-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 1 });
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await page.locator('.tb-btn', { hasText: "画笔" }).first().click(); await page.waitForTimeout(300);
  const stroke = async (...pts) => { await page.mouse.move(cx + pts[0][0], cy + pts[0][1]); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(cx + x, cy + y, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(400); };
  await stroke([-70, 10], [-20, 60], [30, 20], [70, 60]); await stroke([-40, -30], [40, -40]);
  await shot("1-before.png");
  await page.locator('[data-act="window.object"], .gizmo-object').first().click(); await page.waitForTimeout(300);
  const WIN = '.float-win[data-win="object"]';
  await page.locator(WIN).getByText("绘制", { exact: true }).first().click(); await page.waitForTimeout(300);
  await shot("2-window.png");
  const open = async () => { await page.locator(WIN).getByText("改分辨率…", { exact: true }).click(); await page.waitForTimeout(700); };
  const DLG = '.float-win[data-win="dialog"]', times = async (t) => { await page.locator(`${DLG} button`).filter({ hasText: /^[×÷]\d/ }).first().click(); await page.waitForTimeout(250); await page.getByText(t, { exact: true }).last().click(); await page.waitForTimeout(900); };
  await open(); await shot("3-dialog.png");
  await times("÷4"); await shot("4-quarter.png");
  await times("×4"); await shot("5-times4.png");
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(400); console.log((await st()).line);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(500); await shot("6-undone.png");
  // 手动的
  await page.locator(WIN).getByText("自动（每张 face 一块）").first().click(); await page.waitForTimeout(250); await page.getByText("手动", { exact: true }).last().click(); await page.waitForTimeout(400);
  await open(); await shot("7-manual.png"); await times("×4"); await shot("8-manual-times4.png"); await times("÷2"); await page.locator(`${DLG} button`).filter({ hasText: "双三次" }).click(); await page.waitForTimeout(250); await shot("9-filters.png"); await page.getByText("缩小优化（清晰）", { exact: true }).last().click(); await page.waitForTimeout(500);
  check((await page.locator('.dialog-actions [data-item="confirm"].is-disabled').count()) === 0, "手动 ÷2 做得成");
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(400); console.log((await st()).line);
} catch (e) { await shot("error.png"); throw e; } finally { await close(); }
