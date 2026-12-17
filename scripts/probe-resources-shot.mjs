// scripts/probe-resources-shot.mjs —— 无头看大纲窗的资源页：做成组件、删掉那一份 = 多一个没人用的定义；看行、确认框、清完。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-resources-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-resources-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
try {
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a"); await page.keyboard.press("Control+g"); await page.waitForTimeout(300);
  await page.keyboard.press("Delete"); await page.waitForTimeout(300);
  console.log((await st()).line);
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("资源", { exact: true }).click(); await page.waitForTimeout(250);
  await shot("resources-1.png");
  await page.locator(WIN).getByText(/清理没人用的/).click(); await page.waitForTimeout(250);
  await shot("resources-2-ask.png");
  await page.locator('.float-win[data-win="dialog"] [data-item="confirm"]').click(); await page.waitForTimeout(300);
  console.log((await st()).line);
  check(await page.locator(WIN).getByText("组件定义 · 1").count() === 1, "清完剩一个定义");
  await shot("resources-3-after.png");
} finally { await close(); }
