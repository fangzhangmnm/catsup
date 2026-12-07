// scripts/probe-object-window-shot.mjs —— 无头看新页面的物件设置窗口：开窗（盯着现在在的这一层）、层级窗口里右键一行点「物件设置」（换成盯着那一份部件）、
//   改名、锁定、藏起（选区空了窗口还盯着它）、改位置、撤销。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件）。用法：node scripts/probe-object-window-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-object-window-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const WIN = '.float-win[data-win="object"]';
const who = () => page.evaluate((w) => document.querySelector(`${w} .object-who`)?.textContent ?? null, WIN);
const sections = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .object-section`)].map((s) => s.dataset.section), WIN);
const toggles = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .object-toggles .strip-toggle`)].map((b) => `${b.textContent}${b.classList.contains("on") ? "✓" : ""}`).join(" "), WIN);
const rows = () => page.evaluate(() => [...document.querySelectorAll('.float-win[data-win="hierarchy"] .wbe-tree-row')].map((r) => ({ key: r.dataset.key, cls: r.className })));
try {
  // 开场站在根这一层（根自己带着方块）：点左上的钮 = 盯着现在在的这一层；根没有摆放，只有定义那一节
  await page.click(".gizmo-object");
  await page.waitForTimeout(250);
  check((await who())?.startsWith("最外面一层") === true, `开窗盯着现在在的这一层：${await who()}`);
  check((await sections()).join() === "definition", `根只有定义那一节：${(await sections()).join()}`);
  await shot("object-1-this-layer.png");
  // 全选、做成组件（Ctrl+G）：根底下有了一份部件
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  await page.click(".gizmo-hier");
  await page.waitForTimeout(250);
  let rs = await rows();
  check(rs.length >= 2, `层级里有根和一份部件：${rs.length} 行；${(await st()).line}`);
  // 层级窗口里右键方块那一行 → 「物件设置」
  await page.click(`.wbe-tree-row[data-key="${rs[1].key}"] .wbe-tree-name`, { button: "right" });
  await page.waitForTimeout(300);
  await shot("object-2-context.png");
  const item = page.getByText("物件设置", { exact: true });
  check(await item.count() > 0, "右键弹出里有「物件设置」");
  await item.last().click();
  await page.waitForTimeout(300);
  check((await who())?.startsWith("部件") === true, `换成盯着那一份部件：${await who()}`);
  await shot("object-3-part.png");
  await page.locator(WIN).screenshot({ path: path.join(out, "object-3-window.png") });
  // 改名
  await page.fill(`${WIN} .strip-text`, "方块甲");
  await page.press(`${WIN} .strip-text`, "Enter");
  await page.waitForTimeout(250);
  check((await who()) === "部件「方块甲」", `改了名：${await who()}；${(await st()).line}`);
  // 锁定
  await page.click(`${WIN} .object-toggles .strip-toggle:has-text("锁定"):not(:has-text("选择"))`);
  await page.waitForTimeout(250);
  check((await toggles()).includes("锁定✓"), `锁上了：${await toggles()}；${(await st()).line}`);
  // 藏起：选区里没有它了，窗口还盯着它，能在这里显示回来
  await page.click(`${WIN} .object-toggles .strip-toggle:has-text("藏起")`);
  await page.waitForTimeout(250);
  check((await toggles()).includes("藏起✓") && (await who()) === "部件「方块甲」", `藏起来了，窗口还盯着它：${await toggles()}；${(await st()).line}`);
  await shot("object-4-hidden.png");
  await page.click(`${WIN} .object-toggles .strip-toggle:has-text("藏起")`);
  await page.waitForTimeout(250);
  check(!(await toggles()).includes("藏起✓"), `在窗口里显示回来了：${await toggles()}`);
  // 位置 X：点 +
  const x0 = await page.textContent(`${WIN} [data-field="px"] .strip-value`);
  await page.click(`${WIN} [data-field="px"] .strip-step:has-text("+")`);
  await page.waitForTimeout(250);
  const x1 = await page.textContent(`${WIN} [data-field="px"] .strip-value`);
  check(x0 !== x1, `位置 X 变了：${x0} → ${x1}；${(await st()).line}`);
  // 角度：打 45
  await page.click(`${WIN} [data-field="angle"] .strip-value`);
  await page.fill(`${WIN} [data-field="angle"] .strip-input`, "45");
  await page.press(`${WIN} [data-field="angle"] .strip-input`, "Enter");
  await page.waitForTimeout(250);
  check((await page.textContent(`${WIN} [data-field="angle"] .strip-value`)) === "45°", `角度 = ${await page.textContent(`${WIN} [data-field="angle"] .strip-value`)}；${(await st()).line}`);
  await shot("object-5-moved.png");
  await page.locator(WIN).screenshot({ path: path.join(out, "object-5-window.png") });
  // 撤销一步：角度回去
  await page.click("#btnUndo");
  await page.waitForTimeout(250);
  check((await page.textContent(`${WIN} [data-field="angle"] .strip-value`)) === "0°", `撤销 = 角度回去：${await page.textContent(`${WIN} [data-field="angle"] .strip-value`)}`);
  // 关窗
  await page.click(`${WIN} .float-close`);
  await page.waitForTimeout(250);
  check(await page.evaluate((w) => document.querySelector(w)?.hidden === true, WIN), "点 × 关了窗");
} finally { await close(); }
