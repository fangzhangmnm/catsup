// scripts/probe-paint-split-shot.mjs —— 无头看图层行「…」里的「按颜色拆开…」（绘制工单第 64 刀）：油漆桶给三张面填三种颜色 → 图层页「…」→ 弹窗看色块 → 改拆几个 → 确定 → 撤销。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-paint-split-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-split-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="hierarchy"]', DLG = '.float-win[data-win="dialog"]';
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  const click = async (dx, dy) => { await page.mouse.move(cx + dx, cy + dy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  await click(0, 0);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  // 颜色从取色面板打字改
  const color = async (hex) => {
    const inp = page.locator(".wbe-cw-input");
    if (!(await inp.isVisible())) { await page.locator(".strip-color-swatch").first().click(); await page.waitForTimeout(300); }
    await inp.fill(hex); await inp.press("Enter"); await page.waitForTimeout(300);
  };
  for (const [hex, dx, dy] of [["#c83c32", -30, -190], ["#2a5caa", -50, 40], ["#e8c468", 50, 40]]) { await color(hex); await click(dx, dy); console.log(hex, (await st()).line); }
  await shot("split-0-painted.png");
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
  await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-menu`).click(); await page.waitForTimeout(250);
  await page.getByText("按颜色拆开…").last().click(); await page.waitForTimeout(500);
  check(await page.locator(DLG).isVisible(), "弹窗开了");
  const sw = async () => page.locator(`${DLG} .color-chip`).evaluateAll((a) => a.map((x) => x.title).join(" | "));
  console.log(await sw()); await shot("split-1-dialog.png");
  await page.locator(`${DLG} [data-field="count"] .strip-value`).click(); await page.keyboard.type("2"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  check((await page.locator(`${DLG} .color-chip`).count()) === 2, `拆成两个：${await sw()}`); await shot("split-2-two.png");
  await page.locator(`${DLG} [data-field="count"] .strip-value`).click(); await page.keyboard.type("8"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  console.log(await sw());
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(400);
  const rows = async () => page.locator(`${WIN} .wbe-tree-name`).allTextContents();
  console.log((await st()).line, await rows()); await shot("split-3-done.png");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(400);
  console.log(await rows());
} finally { await close(); }
