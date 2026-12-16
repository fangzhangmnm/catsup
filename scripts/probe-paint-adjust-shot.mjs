// scripts/probe-paint-adjust-shot.mjs —— 无头看图层行「…」里的调色（绘制工单第 63 刀）：油漆桶填一张面 → 图层页「…」→ 色相弹窗改一格 → 确定；再开色彩平衡。
// created 2026-12-15 by Claude Opus 5.5。用法：node scripts/probe-paint-adjust-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-adjust-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="hierarchy"]', DLG = '.float-win[data-win="dialog"]';
try {
  await page.click(".mode-select"); await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(300);
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  const cv = await page.locator("#board").boundingBox(), x = cv.x + cv.width / 2, y = cv.y + cv.height / 2;
  const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); };
  await click();
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await click(); console.log((await st()).line);
  await page.click(".gizmo-hier"); await page.waitForTimeout(250);
  await page.locator(WIN).getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
  const menu = async (label, name) => { await page.locator(`${WIN} .wbe-tree-row`).nth(1).hover(); await page.locator(`${WIN} .wbe-tree-menu`).last().click(); await page.waitForTimeout(250); if (name) await shot(name); await page.getByText(label).last().click(); await page.waitForTimeout(400); };
  const type = async (key, v) => { await page.locator(`${DLG} [data-field="${key}"] .strip-value`).click(); await page.keyboard.type(String(v)); await page.keyboard.press("Enter"); await page.waitForTimeout(400); };
  await menu("色相 / 饱和度", "adjust-1-menu.png");
  check(await page.locator(DLG).isVisible(), "弹窗开了");
  await shot("adjust-2-before.png");
  const drag = async (sel, to, name) => {   // 按住钮拖到 to（0..1），松手之前先拍一张
    const b = await page.locator(sel).boundingBox(), yy = b.y + b.height / 2;
    await page.mouse.move(b.x + b.width / 2, yy); await page.mouse.down();
    await page.mouse.move(b.x + b.width * (0.5 + to) / 2, yy, { steps: 6 }); await page.mouse.move(b.x + b.width * to, yy, { steps: 6 });
    await page.waitForTimeout(300); if (name) await shot(name); await page.mouse.up(); await page.waitForTimeout(300);
  };
  await drag(`${DLG} [data-field="saturation"] .hslider`, 0.8);
  await drag(`${DLG} [data-field="contrast"] .hslider`, 0.2, "adjust-2b-dragging.png");
  check(/^-\d+/.test(await page.locator(`${DLG} [data-field="contrast"] .strip-value`).textContent()), "拖着的值写在旁边");
  await type("hue", 120); await type("brightness", 30);
  await shot("adjust-3-hue.png");
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(400);
  console.log((await st()).line);
  await menu("色彩平衡");
  await type("highlights.0", 100); await type("midtones.2", -100);
  await shot("adjust-4-balance.png");
  await page.click('.dialog-actions [data-item="cancel"]'); await page.waitForTimeout(400);
  console.log((await st()).line);
  await shot("adjust-5-cancelled.png");
  await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-name`).click(); await page.waitForTimeout(300);   // 抽屉
  await drag(`${WIN} .wbe-tree-drawer .hslider`, 0.3, "adjust-6-opacity.png");
  console.log((await st()).line);
  const now = async () => page.locator(`${WIN} .wbe-tree-drawer .strip-value`).textContent();
  const dragged = await now();
  await page.locator(`${WIN} .outliner-head`).click({ position: { x: 100, y: 5 } }).catch(() => {}); await page.keyboard.press("Control+z"); await page.waitForTimeout(400);
  check(Number(dragged) < 0.5 && (await now()) === "1", `拖一次 = 撤一下：${dragged} → ${await now()}`);
  await shot("adjust-7-undone.png");
} finally { await close(); }
