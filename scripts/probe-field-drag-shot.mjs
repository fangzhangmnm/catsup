// scripts/probe-field-drag-shot.mjs —— 无头真拖一遍：图层不透明度的滑条、取色面板指着背景色（UI 预制件工单第 2 刀）：拖一次 = 撤销一次；拖到一半按 Esc = 回到拖之前，手柄也回去。
// created 2026-12-16 by Claude Opus 5.5。用法：node scripts/probe-field-drag-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-field-drag-shot.mjs <输出文件夹>");
const { page, check, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="hierarchy"]', COL = '.float-win[data-win="color"]', SL = `${WIN} .hslider`;
const wait = (ms = 250) => page.waitForTimeout(ms);
const at = async (sel, fx, fy = 0.5) => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width * fx, b.y + b.height * fy]; };
const val = () => page.locator(SL).first().getAttribute("aria-valuenow").then(Number), hex = () => page.locator(`${COL} .wbe-cw-input`).inputValue();
const undo = async () => { await page.click("#btnUndo"); await wait(); };
try {
  await page.click(".mode-select"); await wait();
  await page.getByText("绘制", { exact: true }).last().click(); await wait();
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const [cx, cy] = await at("#board", 0.5);
  await page.mouse.click(cx, cy); await wait(500); await page.click(".tool-guard-consent"); await wait(); await page.click('.dialog-actions [data-item="confirm"]'); await wait(800);
  await page.mouse.click(cx, cy); await wait(500);
  await page.click(".gizmo-hier"); await wait(); await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await wait();
  // 抽屉：点着的那一行再点一次
  if (!(await page.locator(SL).count())) { await page.locator(`${WIN} .wbe-tree-row.is-selected`).first().click(); await wait(400); }
  check(await page.locator(SL).first().isVisible(), "不透明度的滑条在");
  const slide = async (to) => { const a = await at(SL, 0.95), b = await at(SL, to); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 12 }); await wait(); };
  const v0 = await val();
  await slide(0.4); const v1 = await val(); await shot("1-sliding.png"); await page.mouse.up(); await wait();
  check(v1 < 0.5 && (await val()) === v1, `拖到 ${v1}`);
  await undo(); check((await val()) === v0, `撤销一次回到 ${v0}`);
  await slide(0.3); await page.keyboard.press("Escape"); await wait(); await page.mouse.up(); await wait(400);
  check((await val()) === v0, "按了 Esc 再松手：滑条回到拖之前"); await shot("2-escaped.png");
  await page.focus(SL); await page.keyboard.down("ArrowLeft"); await wait(100); await page.keyboard.down("ArrowLeft"); await page.keyboard.down("ArrowLeft"); await wait(100); await page.keyboard.up("ArrowLeft"); await wait();
  check((await val()) < v0, "方向键按住"); await undo(); check((await val()) === v0, "按住一次方向键 = 撤销一次");
  // 背景色
  await page.locator(`${WIN} .wbe-tree-row`).last().click(); await wait(400);
  await page.locator(`${WIN} .strip-color-swatch`).first().click(); await wait(400);
  const h0 = await hex();
  const pad = async () => { await page.mouse.move(...(await at(`${COL} .wbe-cw-pad`, 0.2, 0.2))); await page.mouse.down(); await page.mouse.move(...(await at(`${COL} .wbe-cw-pad`, 0.9, 0.5)), { steps: 12 }); await wait(); };
  await pad(); const h1 = await hex(); await shot("3-color.png");
  await page.keyboard.down("Shift"); await page.mouse.move(...(await at(`${COL} .wbe-cw-pad`, 0.7, 0.6)), { steps: 5 }); await page.keyboard.up("Shift"); await wait();
  const h2 = await hex(); await page.mouse.up(); await wait();
  check(h1 !== h0 && h2 !== h1, `色轮：${h0} → ${h1} → Shift 细调 ${h2}`);
  await undo(); check((await hex()) === h0, "撤销一次回到拖之前");
  await pad(); await page.keyboard.press("Escape"); await wait(); await page.mouse.up(); await wait(400); check((await hex()) === h0, "按了 Esc 再松手：色轮回到拖之前");
} finally { await close(); }
