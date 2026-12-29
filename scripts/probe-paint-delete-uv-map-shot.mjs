// scripts/probe-paint-delete-uv-map-shot.mjs —— 无头看「删除」一个 UV map：开始画、画一笔 → 物件设置窗口「绘制」那一页点「删除」→ 回到没开始画的样子 → 撤销回来。
// created 2026-12-28 by Claude Code。用法：node scripts/probe-paint-delete-uv-map-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-delete-uv-map-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.keyboard.press("b"); await page.waitForTimeout(200);
  const cv = await page.locator("#board").boundingBox(), x = cv.x + cv.width / 2, y = cv.y + cv.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await page.mouse.move(x - 200, y); await page.mouse.down(); for (let k = 1; k <= 20; k++) await page.mouse.move(x - 200 + 20 * k, y); await page.mouse.up(); await page.waitForTimeout(500);
  if (!(await page.locator('.float-win[data-win="object"]').isVisible())) await page.click(".gizmo-object");
  await page.waitForTimeout(250);
  const win = page.locator('.float-win[data-win="object"]');
  await win.locator(".wbe-tab", { hasText: "绘制" }).click(); await page.waitForTimeout(250);
  const del = win.getByText("删除", { exact: true });
  check(await del.count() === 1, `「绘制」那一页有一颗「删除」：${(await win.innerText()).replace(/\s+/g, " ").slice(0, 200)}`);
  await del.scrollIntoViewIfNeeded(); await shot("uvdel-1-before.png");
  await del.click(); await page.waitForTimeout(500);
  check(/拿掉了/.test((await st()).line), `点了：${(await st()).line}`);
  check(/还没开始画/.test(await win.innerText()), "回到没开始画的样子");
  await shot("uvdel-2-after.png");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(500);
  check(await win.getByText("删除", { exact: true }).count() === 1, "撤销 = 都回来了");
  await shot("uvdel-3-undone.png");
} finally { await close(); }
