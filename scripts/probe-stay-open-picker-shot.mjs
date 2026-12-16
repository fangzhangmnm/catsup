// scripts/probe-stay-open-picker-shot.mjs —— 无头走一遍视图设置里「选了不关」的选择器（UI 预制件工单第 7 刀）：连点几个画风、上下键走、屏幕和环境的弹层、点画布只收弹层不清选区、Esc 只收弹层。
// created 2026-12-16 by Claude Opus 5.5。用法：node scripts/probe-stay-open-picker-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-stay-open-picker-shot.mjs <输出文件夹>");
const { page, check, shot, close, errors } = await openShot(out, { viewport: { width: 1100, height: 900 } });
const WIN = '.float-win[data-win="viewSettings"]', POP = ".wbe-tree-select.popup-menu", wait = (ms = 250) => page.waitForTimeout(ms);
const face = (id) => page.locator(`${WIN} [data-section="${id}"] .view-settings-picker .select-field-label`).textContent();
const popAt = () => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? `${Math.round(r.left)},${Math.round(r.top)}` : "没开"; }, POP);
const row = (n) => page.locator(`${POP} .wbe-tree-select-leaf:not([disabled])`).nth(n);
const checked = () => page.locator(`${POP} .wbe-tree-select-leaf.on .menu-item-label`).allTextContents();
const open = async (id) => { await page.click(`${WIN} [data-section="${id}"] .view-settings-picker`); await wait(); };
/** 画布左半边（弹层和窗都在右边，盖不到）。 */
const board = async () => Buffer.from(await page.screenshot({ clip: { x: 80, y: 120, width: 600, height: 640 } })).toString("base64");
try {
  const cv = await page.locator("#board").boundingBox(), empty = [cv.x + 180, cv.y + cv.height - 160];
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2); await page.keyboard.press("Control+a"); await wait();
  await page.click(".gizmo-menu"); await wait();
  await open("look"); const at = await popAt(); await shot("1-look-open.png");
  await page.locator(`${POP} .wbe-tab`).nth(1).click(); await wait(); const at2 = await popAt();
  const seen = [];
  for (const n of [0, 1, 2]) { const before = await board(); await row(n).click(); await wait(400); seen.push(await face("look")); check((await popAt()) === at2 && (await checked()).join() === seen.at(-1), `点第 ${n + 1} 个画风「${seen.at(-1)}」：弹层没关、没挪、勾跟着`); check(n === 0 || (await board()) !== before, "画面变了"); }
  await shot("2-look-third.png");
  const f0 = await face("look"); await page.keyboard.press("ArrowUp"); await wait(400);
  check((await face("look")) === seen[1] && (await checked()).join() === seen[1], `上键：${f0} → ${await face("look")}`);
  await page.keyboard.press("Escape"); await wait(); check((await popAt()) === "没开", "Esc 收弹层"); check(await page.locator(WIN).isVisible(), "窗还在");
  console.log("弹层位置：", at, at2);
  // 平铺的一列：环境、渲染、主题色；带分类的：屏幕
  for (const id of ["environment", "render", "theme", "screen"]) {
    await open(id); const p0 = await popAt(), names = [];
    const tabs = await page.locator(`${POP} .wbe-tab`).count(); if (tabs > 1) { await page.locator(`${POP} .wbe-tab`).nth(1).click(); await wait(); }
    const n = Math.min(3, await page.locator(`${POP} .wbe-tree-select-leaf:not([disabled])`).count());
    for (let i = 0; i < n; i++) { await row(i).click(); await wait(350); names.push(await face(id)); }
    check((await popAt()) !== "没开" && new Set(names).size === n, `${id}：连点 ${names.join(" / ")}，弹层开着（${p0} → ${await popAt()}）`);
    await shot(`3-${id}.png`);
    // 选了自己的环境 = 画风那一节多一行「都跟…」，钮往下挪了，弹层不跟着挪、会盖住钮：这一格用 Esc 收
    if (id === "environment") await page.keyboard.press("Escape"); else await page.click(`${WIN} [data-section="${id}"] .view-settings-picker`);
    await wait(); check((await popAt()) === "没开", `${id}：${id === "environment" ? "Esc" : "再点一次钮"} = 收`);
  }
  // 点画布：只收弹层
  await page.click(`${WIN} [data-section="look"] .view-settings-picker`); await wait(); await page.locator(`${POP} .wbe-tab`).nth(0).click(); await wait(); await row(0).click(); await wait(400);
  const undo0 = await page.locator("#btnUndo").isDisabled(), b0 = await board();
  await page.mouse.click(...empty); await wait(400);
  check((await popAt()) === "没开", "点画布：弹层收了"); check((await board()) === b0 && (await page.locator("#btnUndo").isDisabled()) === undo0, "选区没动");
  // 弹层开着时关窗：弹层跟着收
  await open("look"); await page.keyboard.press("Escape"); await wait(); await open("screen"); await page.click(".gizmo-menu"); await wait(); check((await popAt()) === "没开", "关窗：弹层也收");
  check(errors.length === 0, `没有报错：${errors.join(" | ")}`);
} finally { await close(); }
