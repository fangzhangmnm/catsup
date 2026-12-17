// scripts/probe-paint-curves-shot.mjs —— 无头走一遍图层行「…」里的曲线、渐变映射（绘制工单第 76 刀）：加点、拖点、拖把手、方向键、换通道、确定、撤销；点色标、取色面板改色标、拖色标、翻转、取消。
// 2026-12-16 加（UI 预制件工单第 3 刀）：点别的色标、拖着越过邻居、删掉、取消再开，取色面板指着谁。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-paint-curves-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-curves-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="hierarchy"]', DLG = '.float-win[data-win="dialog"]', COL = '.float-win[data-win="color"]', CE = `${DLG} .wbe-curve-editor`, RE = `${DLG} .wbe-ramp-editor`;
const wait = (ms = 300) => page.waitForTimeout(ms), count = (s) => page.locator(s).count(), attr = (s, a) => page.locator(s).first().getAttribute(a);
const drag = async (sel, dx, dy, name) => {
  const b = await page.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 }); await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await wait(); if (name) await shot(name); await page.mouse.up(); await wait();
};
try {
  await page.click(".mode-select"); await wait(200);
  await page.getByText("绘制", { exact: true }).last().click(); await wait();
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), x = cv.x + cv.width / 2, y = cv.y + cv.height / 2;
  const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await wait(500); };
  await click(); await page.click(".tool-guard-consent"); await wait(); await page.click('.dialog-actions [data-item="confirm"]'); await wait(800); await click();
  await page.click(".gizmo-hier"); await wait(); await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await wait();
  const menu = async (label, name) => { await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-menu`).click(); await wait(); if (name) await shot(name); await page.getByText(label).last().click(); await wait(400); };

  await menu("曲线…", "curves-1-menu.png"); check(await page.locator(CE).isVisible(), "曲线编辑器在弹窗里"); await shot("curves-2-open.png");
  await page.hover(`${CE} .wbe-ce-plot`); await page.click(`${CE} [data-act="add"]`); await wait();
  check((await count(`${CE} .wbe-ce-key`)) === 3 && (await count(`${CE} .wbe-ce-key.selected`)) === 1, "加了一个点、点着它");
  await drag(`${CE} .wbe-ce-key.selected`, -20, -50, "curves-3-dragging.png");
  const v0 = Number(await attr(`${CE} .wbe-ce-key.selected`, "data-v")); check(v0 > 0.7 && v0 < 0.8, `拖点：v = ${v0}`);
  await drag(`${CE} .wbe-ce-knob[data-side="out"]`, 0, 40); check((await attr(`${CE} .wbe-ce-key.selected`, "data-out-mode")) === "free", "拖把手 = 自由");
  check((await count(`${DLG} .has-keys .wbe-curve-editor`)) === 1, "按过它 = 键先归它（第 30 刀）"); for (let i = 0; i < 3; i++) { await page.keyboard.press("Shift+ArrowDown"); await wait(100); }
  const v1 = Number(await attr(`${CE} .wbe-ce-key.selected`, "data-v")); check(Math.abs(v0 - v1 - 30 / 255) < 1e-3, `方向键连按三下都收到：${v0} → ${v1}`);
  await page.click(`${CE} [data-act="weighted"]`); await wait(); check((await count(`${CE} .wbe-ce-knob.weighted`)) === 2, "加权");
  await page.click(`${CE} .wbe-ce-mode`); await wait(); await shot("curves-4-modes.png"); await page.getByText("阶跃").last().click(); await wait();
  check((await attr(`${CE} .wbe-ce-key.selected`, "data-out-mode")) === "constant", "切线改成阶跃"); await shot("curves-5-constant.png");
  await page.click(`${DLG} [data-field="channel"] .strip-select`); await wait(); await page.getByText("红", { exact: true }).last().click(); await wait();
  check((await count(`${CE} .wbe-ce-key`)) === 2, "红的那一条还没动"); await drag(`${CE} .wbe-ce-key[data-i="1"]`, 0, 120); await shot("curves-6-red.png");
  await page.click('.dialog-actions [data-item="confirm"]'); await wait(400); console.log((await st()).line); await shot("curves-7-done.png");

  await menu("渐变映射…"); check(await page.locator(RE).isVisible(), "色带编辑器在弹窗里"); await shot("ramp-1-open.png");
  await page.click(`${DLG} .strip-color-swatch`); await wait(400); check(await page.locator(COL).isVisible(), "弹窗开着时取色面板开得了");
  await page.locator(`${COL} .wbe-cw-input`).fill("#402080"); await page.keyboard.press("Enter"); await wait();
  check((await attr(`${RE} .wbe-re-stop[data-i="0"]`, "data-rgba")) === "64,32,128,255", "色标换了颜色");
  await page.click(`${RE} [data-act="add"]`); await wait(); check((await count(`${RE} .wbe-re-stop`)) === 3, "加了一个色标");
  await page.locator(`${COL} .wbe-cw-input`).fill("#ff8040"); await page.keyboard.press("Enter"); await wait();
  check((await attr(`${RE} .wbe-re-stop.selected`, "data-rgba")) === "255,128,64,255", "取色面板跟着换到新的那一个");
  await drag(`${RE} .wbe-re-stop.selected`, 60, 0, "ramp-2-dragging.png"); check(Number(await attr(`${RE} .wbe-re-stop.selected`, "data-t")) > 0.6, "拖色标");
  const hex = () => page.locator(`${COL} .wbe-cw-input`).inputValue().then((v) => v.toLowerCase().replace("#", ""));
  check((await hex()) === "ff8040", "拖完还指着它");
  await page.locator(`${RE} .wbe-re-stop[data-i="2"]`).click(); await wait(); check((await hex()) === "ffffff", `点别的色标，取色面板跟着：${await hex()}`);
  await page.locator(`${RE} .wbe-re-stop[data-i="0"]`).click(); await wait(); check((await hex()) === "402080", "再点回头一个");
  await drag(`${RE} .wbe-re-stop.selected`, 225, 0); check((await attr(`${RE} .wbe-re-stop.selected`, "data-i")) !== "0" && (await hex()) === "402080", `拖着越过邻居：还是它（第 ${await attr(`${RE} .wbe-re-stop.selected`, "data-i")} 个，${await hex()}）`);
  await page.locator(`${COL} .wbe-cw-input`).fill("#20a060"); await page.keyboard.press("Enter"); await wait(); check((await attr(`${RE} .wbe-re-stop.selected`, "data-rgba")) === "32,160,96,255", "改的还是它");
  await page.click(`${RE} [data-act="flip"]`); await wait(); await shot("ramp-3-flipped.png"); check((await hex()) === "20a060", "翻转：还是它");
  await page.click(`${RE} [data-act="del"]`); await wait(); check((await count(`${RE} .wbe-re-stop`)) === 2 && !(await page.locator(COL).isVisible()), "删了 = 没有点着的，取色面板收起");
  check(await page.locator(`${DLG} .strip-color-swatch`).isDisabled(), "色块点不动"); await page.locator(`${RE} .wbe-re-stop[data-i="1"]`).click(); await wait(); check(await page.locator(COL).isVisible(), "又点着一个 = 回来");
  await page.click('.dialog-actions [data-item="cancel"]'); await wait(400); await menu("渐变映射…"); check((await attr(`${RE} .wbe-re-stop.selected`, "data-i")) === "0" && (await hex()) === "000000", `重新打开：点着头一个，取色面板指着它（${await hex()}）`);
  await page.click('.dialog-actions [data-item="cancel"]'); await wait(400); console.log((await st()).line); await shot("ramp-4-cancelled.png");
} finally { await close(); }
