// scripts/probe-view-settings-shot.mjs —— 无头看视图设置那扇窗：开窗、点几片画风的叶子、改像素和屏幕、存成我的、删掉、选中色、X 光、单位页。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀）。用法：node scripts/probe-view-settings-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-view-settings-shot.mjs <输出文件夹>");
const { page, check, st, shot, close, errors } = await openShot(out, { viewport: { width: 1100, height: 760 } });
const WIN = '.float-win[data-win="viewSettings"]';
const on = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .view-settings-pick.is-on`)].map((b) => b.textContent), WIN);
const sections = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .object-section`)].map((s) => s.dataset.section), WIN);
const winShot = (name) => page.locator(WIN).screenshot({ path: path.join(out, name) });
const pick = async (label) => { await page.click(`${WIN} .view-settings-pick:has-text("${label}")`); await page.waitForTimeout(300); };
const choose = async (field, label) => {
  await page.click(`${WIN} [data-field="${field}"] button, ${WIN} [data-field="${field}"] select`);
  await page.waitForTimeout(150);
  const opt = page.getByText(label, { exact: true });
  await opt.last().click();
  await page.waitForTimeout(300);
};
try {
  check(await page.locator(".gizmo-menu").isEnabled(), "视图设置钮能点");
  await page.click(".gizmo-menu");
  await page.waitForTimeout(300);
  check(await page.locator(WIN).isVisible(), "窗开了");
  check((await on()).join() === "线稿", `开场亮的是线稿：${(await on()).join()}`);
  check(!(await sections()).includes("gaps"), `线稿没有没照着画的：${(await sections()).join()}`);
  await shot("vs-1-open.png"); await winShot("vs-1-window.png");
  await pick("像素描边");
  check((await on()).join() === "像素描边", `换成像素描边：${(await on()).join()}；${(await st()).line}`);
  await shot("vs-2-pixel-outline.png");
  await pick("CRT Tron");
  check((await on()).join() === "CRT Tron", `换成 Tron：${(await on()).join()}`);
  const keepNote = await page.evaluate((w) => document.querySelector(`${w} [data-section="accent"] .object-note`)?.textContent ?? null, WIN);
  check(keepNote !== null, `Tron 写着选中色不换它：${keepNote}`);
  await shot("vs-3-tron.png"); await winShot("vs-3-window.png");
  await pick("写实");
  await choose("pixel", "像素 ×3");
  check((await on()).length === 0, `改了像素之后哪一片叶子都不亮：${(await on()).join()}；${(await st()).line}`);
  await shot("vs-4-realistic-x3.png");
  await choose("screen", "CRT 电视");
  const gaps = await page.evaluate((w) => document.querySelector(`${w} [data-section="gaps"] .object-note`)?.textContent ?? null, WIN);
  console.log("    没照着画的：", gaps);
  await winShot("vs-5-window-custom.png");
  // 存成我的
  await page.fill(`${WIN} [data-field="presetName"] .strip-text`, "写实像素");
  await page.press(`${WIN} [data-field="presetName"] .strip-text`, "Enter");
  await page.click(`${WIN} .object-item:has-text("存成我的")`);
  await page.waitForTimeout(300);
  check((await on()).join() === "写实像素", `存成了我的、亮着：${(await on()).join()}；${(await st()).line}`);
  await winShot("vs-6-saved.png");
  await pick("线稿");
  await pick("写实像素");
  check((await on()).join() === "写实像素", `点我存的那一份：${(await on()).join()}`);
  await page.click(`${WIN} .view-settings-aside`);
  await page.waitForTimeout(300);
  const left = await page.evaluate((w) => document.querySelectorAll(`${w} .view-settings-aside`).length, WIN);
  check(left === 0, `删掉了：${left}；${(await st()).line}`);
  // 选中色：线稿 + 全选 + 橙
  await pick("线稿");
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a");
  await page.waitForTimeout(200);
  await choose("selection_color", "橙");
  await shot("vs-7-orange.png");
  // X 光
  await page.click(".gizmo-xray");
  await page.waitForTimeout(300);
  check(await page.locator(".gizmo-xray.on").count() === 1, `X 光开着：${(await st()).line}`);
  await shot("vs-8-xray.png");
  await page.keyboard.press("Alt+z");
  await page.waitForTimeout(300);
  check(await page.locator(".gizmo-xray.on").count() === 0, `Alt+Z 关了：${(await st()).line}`);
  // 单位页
  await page.click(`${WIN} .float-title-menu`);
  await page.waitForTimeout(200);
  await page.getByText("单位", { exact: true }).last().click();
  await page.waitForTimeout(300);
  check((await sections()).join() === "units", `换到单位页：${(await sections()).join()}`);
  await winShot("vs-9-units.png");
  check(errors.length === 0, `没有报错：${errors.join(" | ")}`);
} finally {
  await close();
}
