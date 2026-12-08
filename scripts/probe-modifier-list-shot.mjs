// scripts/probe-modifier-list-shot.mjs —— 无头看物件设置窗口的「修改器」那一页：换页、加对称、换轴、关掉、撤销、拿掉；回到「物体」那一页还是原来的几节。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 7 刀）。用法：node scripts/probe-modifier-list-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-modifier-list-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const WIN = '.float-win[data-win="object"]';
const sections = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .object-section`)].map((s) => s.dataset.section.replace(/-[0-9a-f-]{36}$/, "-*")).join(), WIN);
const titles = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .object-section-title`)].map((s) => s.textContent).join(), WIN);
const wait = () => page.waitForTimeout(300);
try {
  await page.click(".gizmo-object"); await wait();
  check((await sections()) === "definition", `「物体」那一页：${await sections()}`);
  // 标题的下拉里换到「修改器」
  await page.click(`${WIN} .float-win-title, ${WIN} [class*="title"]`); await wait();
  await shot("modifier-0-title-menu.png");
  await page.getByText("修改器", { exact: true }).last().click(); await wait();
  check((await sections()) === "modifier-add", `「修改器」那一页，清单是空的：${await sections()}`);
  await shot("modifier-1-empty.png");
  await page.click(`${WIN} .object-item:has-text("加对称")`); await wait();
  check((await sections()) === "modifier-*,modifier-add" && (await titles()).startsWith("对称"), `加了对称：${await sections()}；${await titles()}；${(await st()).line}`);
  await shot("modifier-2-mirror.png");
  await page.locator(WIN).screenshot({ path: path.join(out, "modifier-2-window.png") });
  // 换轴
  await page.click(`${WIN} .object-section .strip-select`); await wait();
  await page.getByText("Y", { exact: true }).last().click(); await wait();
  check((await page.textContent(`${WIN} .object-section .strip-select`))?.includes("Y") === true, `镜像面换成垂直于 Y：${(await st()).line}`);
  await shot("modifier-3-axis-y.png");
  // 关掉
  await page.click(`${WIN} .strip-toggle:has-text("开着")`); await wait();
  check(!(await page.locator(`${WIN} .strip-toggle:has-text("开着")`).getAttribute("class")).includes(" on"), `关掉了：${(await st()).line}`);
  await shot("modifier-4-off.png");
  await page.keyboard.press("Control+z"); await wait();
  check((await page.locator(`${WIN} .strip-toggle:has-text("开着")`).getAttribute("class")).includes(" on"), `撤销 = 又开着：${(await st()).line}`);
  // 拿掉
  await page.click(`${WIN} .object-item:has-text("拿掉")`); await wait();
  check((await sections()) === "modifier-add", `拿掉了：${await sections()}；${(await st()).line}`);
} finally { await close(); }
