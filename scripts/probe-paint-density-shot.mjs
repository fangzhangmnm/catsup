// scripts/probe-paint-density-shot.mjs —— 无头看右键「密度倍数」和 yes / no 的小窗（绘制工单第 66 刀）。
// created 2026-12-17 by Claude Opus 5.5。用法：node scripts/probe-paint-density-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-density-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 760 }, deviceScaleFactor: 1 });
try {
  const mode = async (t) => { await page.click(".mode-select"); await page.waitForTimeout(200); await page.getByText(t, { exact: true }).last().click(); await page.waitForTimeout(300); };
  const cv = await page.locator("#board").boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  await mode("绘制");
  await page.locator('.tb-btn:has(use[href="#paint-bucket"])').first().click();
  await page.mouse.click(cx, cy); await page.waitForTimeout(400);
  await page.click(".tool-guard-consent"); await page.waitForTimeout(300);
  await page.click('.dialog-actions [data-item="confirm"]'); await page.waitForTimeout(800);
  await page.locator('.tb-btn', { hasText: "画笔" }).first().click(); await page.waitForTimeout(300);
  const stroke = async (...pts) => { await page.mouse.move(cx + pts[0][0], cy + pts[0][1]); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(cx + x, cy + y, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(400); };
  await stroke([-70, 10], [-20, 60], [30, 20], [70, 60]);
  await mode("自由建模"); await page.locator(".tb-btn", { hasText: "选择" }).first().click(); await page.waitForTimeout(200);
  await page.mouse.click(cx - 40, cy + 30); await page.waitForTimeout(300);
  const right = async () => { await page.mouse.click(cx - 40, cy + 30, { button: "right" }); await page.waitForTimeout(400); };
  const pick = async (t) => { await page.locator("button", { hasText: /贴图密度/ }).last().click(); await page.waitForTimeout(250); if (t === "times2") await shot("2-sub.png"); await page.locator("button", { hasText: t === "times2" ? "×2" : t }).last().click(); await page.waitForTimeout(700); };
  await right(); await shot("1-menu.png");
  await pick("times2"); console.log((await st()).line); await shot("3-after2.png");
  await right(); check((await page.locator("button", { hasText: /贴图密度[\s\S]*×2|×2[\s\S]*贴图密度/ }).count()) > 0, "第二次右键写着 ×2"); await pick("÷2"); console.log((await st()).line); await shot("4-half.png");
  for (let i = 0; i < 9 && !(await page.locator(".dialog-actions").isVisible().catch(() => false)); i++) { await right(); await pick("×2"); }
  console.log((await st()).line); check(await page.locator(".dialog-actions").isVisible(), "画布太大 = 弹 yes / no"); await shot("5-ask.png");
  const t0 = performance.now(); await page.click('.dialog-actions [data-item="confirm"]', { timeout: 60000 }); await page.waitForTimeout(600); console.log(`继续用了 ${Math.round(performance.now() - t0)} 毫秒`, (await st()).line); await shot("6-went.png");
} catch (e) { await shot("error.png"); throw e; } finally { await close(); }
