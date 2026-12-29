// scripts/probe-xray-points-shot.mjs —— 无头看 X 光开着时被挡住的点：起始场景关 / 开 X 光各一张，点被挡住的那个点选中它再一张，几种画风各一张。
// created 2026-12-28 by Claude Code。用法：node scripts/probe-xray-points-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-xray-points-shot.mjs <输出文件夹>");
const { page, check, st, click, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const WIN = '.float-win[data-win="viewSettings"]';
try {
  await shot("xp-1-off.png");
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Alt+z");
  await page.waitForTimeout(300);
  check(await page.locator(".gizmo-xray.on").count() === 1, `Alt+Z 开了 X 光：${(await st()).line}`);
  await shot("xp-2-on.png");
  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1；起始视角下 (−0.5, 0.5, 0) 被挡住
  await click({ x: -0.5, y: 0.5, z: 0 });
  await page.waitForTimeout(200);
  await shot("xp-3-picked.png");
  await page.click(".gizmo-menu");
  await page.waitForTimeout(400);
  for (const [tab, look, name] of [["像素", "像素描边", "outline"], ["retro", "CRT Tron", "tron"], ["retro", "GB", "gb"]]) {
    if (name === "outline") await page.locator(`${WIN} button`).filter({ hasText: /^线稿/ }).first().click();   // 菜单选完不关
    await page.waitForTimeout(200);
    await page.getByText(tab, { exact: true }).last().click();
    await page.waitForTimeout(200);
    if (name === "tron") { await page.getByText("游戏机和掌机", { exact: true }).last().click(); await page.waitForTimeout(200); }   // 收着的小节
    const leaf = page.getByText(look, { exact: true }).last();
    if (!(await leaf.isVisible().catch(() => false))) { await shot(`xp-4-${name}-missing.png`); check(false, `「${tab}」那一页没有「${look}」`); break; }
    await leaf.click();
    await page.waitForTimeout(400);
    await shot(`xp-4-${name}.png`);
  }
} catch (e) { check(false, String(e)); }
await close();
