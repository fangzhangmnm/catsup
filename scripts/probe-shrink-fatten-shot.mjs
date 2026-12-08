// scripts/probe-shrink-fatten-shot.mjs —— 无头拍「膨胀」（Blender 的 Shrink / Fatten）：选择工具点一下 +X 那张面 → Alt+S 起手 → 往外挪 → 点一下落定；再拿起左栏的「膨胀」直接在面上拖。
// created 2026-12-08 by Claude Opus 5.5（照 probe-extrude-shot.mjs）。用法：node scripts/probe-shrink-fatten-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-shrink-fatten-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  // 选择工具点一下 +X 那张面
  console.log("  开局：", JSON.stringify(await st()), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#toolbar .tb-btn")].map((b) => [b.dataset.tool, b.title, b.offsetParent !== null]))));
  const face = await scr({ x: 0.5, y: 0.35, z: 0.85 });
  await fire("pointermove", face.x, face.y, { ...M, buttons: 0 });
  await fire("pointerdown", face.x, face.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", face.x, face.y, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(100);
  // Alt+S 起手，往外挪（+X），点一下落定
  await page.keyboard.press("Alt+s");
  await page.waitForTimeout(50);
  const far = await scr({ x: 0.8, y: 0.35, z: 0.85 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", face.x + (far.x - face.x) * i / 6, face.y + (far.y - face.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); }
  const mid = await st();
  check(/膨胀 1 张面/.test(mid.line ?? ""), `Alt+S 起手：${mid.tool} ${mid.line}`);
  await page.keyboard.press("Alt");   // 拖着时按一下 Alt = 这一下切等厚
  await fire("pointermove", far.x + 2, far.y, { ...M, buttons: 0 }); await page.waitForTimeout(50);
  const ev = await st();
  check(/等厚/.test(ev.line ?? ""), `按一下 Alt = 等厚：${ev.line}`);
  await page.screenshot({ path: path.join(out, "shrink-1-alt-s-moving.png") });
  await page.keyboard.press("Alt"); await fire("pointermove", far.x + 1, far.y, { ...M, buttons: 0 }); await page.waitForTimeout(50);
  check(!/等厚/.test((await st()).line ?? ""), `再按一下 Alt = 不等厚：${(await st()).line}`);
  await page.keyboard.press("Alt"); await fire("pointermove", far.x, far.y, { ...M, buttons: 0 }); await page.waitForTimeout(50);
  await fire("pointerdown", far.x, far.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", far.x, far.y, { ...M, button: 0, buttons: 0 });
  await shot("shrink-2-alt-s-done.png");
  const s2 = await st();
  check(s2.canUndo && /膨胀了 1 张面/.test(s2.line ?? ""), `Alt+S 落定：${s2.line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field, #afterStrip .strip-toggle")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  马后炮：", JSON.stringify(after));
  check(/等厚/.test(s2.line ?? "") || after.some((x) => x.includes("等厚")), "落定的那一下带着等厚");
  await page.keyboard.press("Backquote"); await page.waitForTimeout(80); await page.keyboard.type("0.3"); await page.waitForTimeout(80);
  check(/等厚/.test((await st()).line ?? ""), `反引号打数时等厚还在：${(await st()).line}`);
  await page.keyboard.press("Enter"); await page.waitForTimeout(120);
  console.log("  打数之后：", (await st()).line);
  // 左栏：「膨胀」在第二组的候补里（用过才长出来）；没露在栏上就从末尾的「…」里拿
  const rail = await page.evaluate(() => [...document.querySelectorAll("#toolbar button")].map((b) => [b.className, b.title]));
  console.log("  左栏：", JSON.stringify(rail));
  if (!rail.some(([, t]) => t.startsWith("膨胀"))) { await page.locator("#toolbar button").last().click(); await page.waitForTimeout(200); await shot("shrink-2b-more.png"); }
  const cell = page.locator('[title^="膨胀"]').first();
  check(await cell.count() > 0, "左栏（或「…」里）有「膨胀」那一格");
  await cell.click();
  await page.waitForTimeout(700);
  await shot("shrink-3-rail-tool-with-handle.png");
  console.log("  拿起之后的左栏：", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#toolbar button")].map((b) => b.title))));
  // 直接在 +Y 那张面上按下往里拖（收缩它）
  const fy = await scr({ x: 0.2, y: 0.6, z: 0.5 }), toward = await scr({ x: 0.2, y: 0.3, z: 0.5 });
  await fire("pointermove", fy.x, fy.y, { ...M, buttons: 0 });
  await fire("pointerdown", fy.x, fy.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 8; i++) { await fire("pointermove", fy.x + (toward.x - fy.x) * i / 8, fy.y + (toward.y - fy.y) * i / 8, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  console.log("  拖着：", (await st()).line);
  await fire("pointerup", toward.x, toward.y, { ...M, button: 0, buttons: 0 });
  await shot("shrink-4-rail-drag-done.png");
  console.log("  落定：", (await st()).line);
} finally { await close(); }
