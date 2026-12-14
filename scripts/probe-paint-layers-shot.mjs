// scripts/probe-paint-layers-shot.mjs —— 无头看大纲窗的图层页（绘制工单第 33 刀）：进绘制模式、在模型上起笔 → 「创建画布…」、开大纲窗换到图层页、新建两个图层、藏起一个、再点一次点着的那一层展开抽屉（不透明度）、点「−」。
// created 2026-12-14 by Claude Opus 5.5。用法：node scripts/probe-paint-layers-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-layers-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="hierarchy"]';
const rows = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .wbe-tree-row`)].map((r) => `${r.dataset.key}|${r.textContent.trim()}|${r.className}`), WIN);
try {
  await page.click(".mode-select");
  await page.waitForTimeout(200);
  await page.getByText("绘制", { exact: true }).last().click();
  await page.waitForTimeout(300);
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(300);
  check(await page.locator(".tool-guard-consent").isVisible(), `工具护栏有「创建画布…」：${(await st()).line}`);
  await page.click(".tool-guard-consent");
  await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]');
  await page.waitForTimeout(800);
  await page.click(".gizmo-hier");
  await page.waitForTimeout(250);
  await page.locator(`${WIN}`).getByText("图层", { exact: true }).first().click();
  await page.waitForTimeout(300);
  check((await rows()).length >= 2, `图层页：${(await rows()).join(" / ")}`);
  await shot("layers-1-one.png");
  for (let i = 0; i < 2; i++) { await page.click(`${WIN} [data-command="paint_layers.add"]`); await page.waitForTimeout(300); }
  console.log((await rows()).join("\n"));
  await shot("layers-2-three.png");
  await page.locator(`${WIN} .wbe-tree-row`).nth(3).locator("button").last().click();   // 最底下那一层的眼睛
  await page.waitForTimeout(300);
  console.log((await rows()).join("\n"));
  await shot("layers-3-hidden.png");
  const tops = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .wbe-tree-row`)].map((r) => r.style.top).join(" "), WIN);
  const before = await tops();
  await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-name`).click();   // 再点一次点着的那一层 = 展开抽屉
  await page.waitForTimeout(300);
  const drawer = page.locator(`${WIN} .wbe-tree-drawer`);
  check(await drawer.count() === 1, `抽屉展开：${await drawer.count()} 个`);
  const h = await drawer.evaluate((el) => el.offsetHeight);
  check(h > 0 && before !== await tops(), `下面的行被推下去：抽屉高 ${h}；行的顶 ${before} → ${await tops()}`);
  await shot("layers-4-drawer.png");
  await drawer.locator("button").first().click();   // 「−」
  await page.waitForTimeout(300);
  console.log((await st()).line);
  await shot("layers-5-drawer-minus.png");
  await page.locator(`${WIN} .wbe-tree-row.is-selected .wbe-tree-name`).click();
  await page.waitForTimeout(300);
  check(await page.locator(`${WIN} .wbe-tree-drawer`).count() === 0, "再点收起");
  // 2026-12-14：按住第一个眼睛往下划过另外两个 = 都藏起（一步）；Alt+点 = solo
  const eyes = page.locator(`${WIN} .wbe-tree-status`);
  check(await eyes.count() === 3, `三个图层各一个状态：${await eyes.count()}`);
  const box = async (i) => { const b = await eyes.nth(i).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const a0 = await box(0), a2 = await box(2);
  await page.mouse.move(a0.x, a0.y); await page.mouse.down();
  await page.mouse.move(a0.x, (a0.y + a2.y) / 2, { steps: 4 }); await page.mouse.move(a2.x, a2.y, { steps: 4 });
  await shot("layers-6-sweeping.png");
  await page.mouse.up(); await page.waitForTimeout(300);
  console.log("划完：", (await st()).line);
  await shot("layers-7-swept.png");
  await page.keyboard.down("Alt"); await eyes.nth(1).click(); await page.keyboard.up("Alt"); await page.waitForTimeout(300);
  console.log("Alt+点：", (await st()).line);
  await shot("layers-8-solo.png");
  await page.locator(`${WIN} .wbe-tree-menu`).click(); await page.waitForTimeout(250);
  await shot("layers-9-menu.png");
  await page.keyboard.press("Escape");
} finally { await close(); }
