// scripts/probe-outliner-status-shot.mjs —— 无头看大纲窗层级页行尾的「状态」和「…」（2026-12-14 tentative）：做成一个组件，页头换成锁 / 锁定选择点状态看角标，「…」里改名。
// created 2026-12-14 by Claude Opus 5.5。用法：node scripts/probe-outliner-status-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-outliner-status-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
try {
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a"); await page.keyboard.press("Control+g"); await page.waitForTimeout(300);
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  const status = page.locator(`${WIN} .wbe-tree-status`);
  check(await status.count() === 1, `一份部件一个状态：${await status.count()}`);
  await shot("outliner-1.png");
  await page.click(`${WIN} [data-status-mode="lock"]`); await page.waitForTimeout(150);
  await status.first().click(); await page.waitForTimeout(250);
  await page.click(`${WIN} [data-status-mode="selectLock"]`); await page.waitForTimeout(150);
  await status.first().click(); await page.waitForTimeout(250);
  check(await page.locator(`${WIN} .wbe-tree-badge`).count() === 2, `锁、锁定选择两个角标：${await page.locator(`${WIN} .wbe-tree-badge`).count()}；${(await st()).line}`);
  await page.click(`${WIN} [data-status-mode="eye"]`); await page.waitForTimeout(150);
  await status.first().click(); await page.waitForTimeout(250);
  await shot("outliner-2-badges.png");
  await page.locator(`${WIN} .wbe-tree-row`).first().click(); await page.waitForTimeout(200);   // 选中根那一行 = 「…」露出来（根 = 现在在的这一层）
  const menu = page.locator(`${WIN} .wbe-tree-menu`);
  check(await menu.count() >= 1, `「…」：${await menu.count()}`);
  await menu.first().click(); await page.waitForTimeout(250);
  await shot("outliner-3-menu.png");
  await page.getByText("改名", { exact: true }).last().click(); await page.waitForTimeout(200);
  check(await page.locator(`${WIN} .wbe-tree-rename`).count() === 1, "「…」里的改名 = 行上开了输入框");
  await page.keyboard.type("房子"); await page.keyboard.press("Enter"); await page.waitForTimeout(250);
  console.log((await st()).line);
  await shot("outliner-4-renamed.png");
} finally { await close(); }
