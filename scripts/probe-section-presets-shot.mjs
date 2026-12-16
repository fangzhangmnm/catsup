// scripts/probe-section-presets-shot.mjs —— 无头看视图设置窗各节标题行上的预设（屏幕和画风工单第 74 件）：开窗、展开屏幕、换成 1-bit、编辑视图页。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-section-presets-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-section-presets-shot.mjs <输出文件夹>");
const { page, check, shot, close, errors } = await openShot(out, { viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]';
const winShot = (name) => page.locator(WIN).screenshot({ path: path.join(out, name) });
const fold = async (id) => { await page.click(`${WIN} [data-section="${id}"] .view-fold`); await page.waitForTimeout(250); };
const heads = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .view-fold-head`)].map((h) => h.textContent.replace(/\s+/g, " ").trim()), WIN);
try {
  await page.click(".gizmo-menu"); await page.waitForTimeout(300);
  check(await page.locator(WIN).isVisible(), "窗开了");
  console.log("标题行：", await heads());
  await winShot("1-closed.png");
  await fold("screen");
  await winShot("2-screen-open.png");
  await page.click(`${WIN} [role="tab"]:has-text("编辑视图")`); await page.waitForTimeout(250); await winShot("2-edit-view.png");
  await page.click(`${WIN} [role="tab"]:has-text("画风")`); await page.waitForTimeout(250);
  // 画风换成 1-bit：点画风那一格的选择器、选「1-bit 线稿」
  await page.click(`${WIN} [data-section="look"] .view-settings-picker`); await page.waitForTimeout(200);
  await page.getByText("像素", { exact: true }).last().click(); await page.waitForTimeout(200);   // 弹层第一级是页签
  await page.getByText("1-bit 线稿", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);   // 选了不关（UI 预制件工单第 7 刀）
  console.log("1-bit 标题行：", await heads());
  await winShot("3-onebit.png");
  await fold("display-transform");   // 1-bit 在量化：显示变换里多一格色阶量化曲线
  await winShot("4-onebit-grade.png");
} finally { if (errors.length) console.log("页面报错：", errors); await close(); }
