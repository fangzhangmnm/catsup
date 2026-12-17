// scripts/probe-paint-groups-shot.mjs —— 无头看图层组（层次控件工单第 5 刀）：新建组、「…」里的移入组、拖进去、组的抽屉、点着组时的护栏、组合成一层。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-paint-groups-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-groups-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  const click = async (dx, dy) => { await page.mouse.move(cx + dx, cy + dy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  await click(0, 0);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await click(-50, 40);
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
  const cmd = async (id) => { await page.locator(`${WIN} [data-command="paint_layers.${id}"]`).click(); await page.waitForTimeout(300); };
  const rows = async () => (await page.locator(`${WIN} .wbe-tree-name`).allTextContents()).join(" / ");
  const row = (name) => page.locator(`${WIN} .wbe-tree-row`, { has: page.getByText(name, { exact: true }) }).first();
  const menu = async (name) => { await row(name).locator(".wbe-tree-menu").click(); await page.waitForTimeout(250); };
  await cmd("add"); await click(50, 40); await cmd("add_group"); await cmd("add_group"); console.log(await rows());
  await menu("图层 2"); await page.getByText("移入组", { exact: true }).last().click(); await page.waitForTimeout(300); await shot("1-move-into.png");
  await page.getByText("图层组 1", { exact: true }).last().click(); await page.waitForTimeout(400); console.log(await rows());
  // 拖：图层组 1 放进图层组 2
  const a = await row("图层组 1").boundingBox(), b = await row("图层组 2").boundingBox();
  await page.mouse.move(a.x + 60, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 62, a.y - 4, { steps: 4 }); await page.mouse.move(b.x + 62, b.y + b.height / 2, { steps: 6 }); await page.waitForTimeout(150); await shot("2-drag.png");
  await page.mouse.up(); await page.waitForTimeout(400); console.log(await rows()); await page.mouse.move(5, 750);
  await row("图层组 2").locator(".wbe-tree-name").click(); await page.waitForTimeout(300); await row("图层组 2").locator(".wbe-tree-name").click(); await page.waitForTimeout(500);
  await page.locator(WIN).screenshot({ path: `${out}/3-window.png` });
  await page.mouse.move(cx, cy + 40); await page.waitForTimeout(200); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400); await shot("4-guard.png");
  await menu("图层组 2"); await shot("5-group-menu.png");
  await page.getByText("组合成一层", { exact: true }).last().click(); await page.waitForTimeout(600); console.log(await rows(), (await st()).line); await shot("6-merged.png");
  check(!(await rows()).includes("图层组 1"), "合成了一层");
} finally { await close(); }
