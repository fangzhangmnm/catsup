// scripts/probe-inset-shot.mjs —— 无头拍新页面的「插入」：点工具栏那一格 → 鼠标在一张面上往中心拖（区域插入）→ 落定后的小窗 → 选中的面上按 I 键盘起手再插一圈 → 工具条换「各自」。
// created 2026-11-28 by Claude Opus 5.5（user「为新页面做，都接上」）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-inset-shot.mjs <输出文件夹>
// edited 2026-11-28 by Claude Opus 5.5（上岸表第 15 件）：页面上的 __boot 拿掉了，开头那一段换成 scripts/shot-kit.mjs；状态只读页面上看得见的（提示行、工具栏、撤销钮）。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-inset-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {

  const buttons = await page.evaluate(() => [...document.querySelectorAll("#toolbar .tb-btn")].map((b) => [b.dataset.tool, b.title]));
  check(buttons.some(([t]) => t === "offset"), `工具栏有插入那一格：${JSON.stringify(buttons)}`);
  await page.click('#toolbar .tb-btn[data-tool="offset"]');
  await page.waitForTimeout(150);
  await shot("inset-1-tool.png");
  check((await st()).tool === "offset", "手上的工具 = 插入");
  const strip = await page.evaluate(() => [...document.querySelectorAll("#toolStrip .strip-field, #toolStrip .strip-toggle")].map((e) => e.textContent.trim()));
  console.log("  工具条：", JSON.stringify(strip));
  check(strip.some((x) => x.includes("各自")) && strip.some((x) => x.includes("等宽")), "工具条露出 Blender 的那几个开关");

  // 鼠标：+X 那张大面上，靠角的一点按下，往面中心拖（区域插入）
  const from = await scr({ x: 0.5, y: 0.35, z: 0.85 }), to = await scr({ x: 0.5, y: 0.15, z: 0.65 });
  await fire("pointermove", from.x, from.y, { ...M, buttons: 0 });
  await fire("pointerdown", from.x, from.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 8; i++) { await fire("pointermove", from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  const mid = await st();
  check(/插入 1 张面（区域）/.test(mid.line), `拖着时提示行：${mid.line}`);
  await page.screenshot({ path: path.join(out, "inset-2-dragging.png") });
  await fire("pointerup", to.x, to.y, { ...M, button: 0, buttons: 0 });
  await shot("inset-3-done.png");
  const s3 = await st();
  check(s3.canUndo && /插入了 1 张面/.test(s3.line ?? ""), `落定：${s3.line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field, #afterStrip .strip-toggle")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("宽")) && after.some((x) => x.includes("抬高")), "落定后的小窗有宽和抬高");

  // 键盘起手：落定时选区换成了那张面；光标挪到面上、按 I、往中心挪、点一下落定
  const k0 = await scr({ x: 0.5, y: 0.25, z: 0.75 }), k1 = await scr({ x: 0.5, y: 0.12, z: 0.62 });
  await fire("pointermove", k0.x, k0.y, { ...M, buttons: 0 });
  await page.keyboard.press("i");
  await page.waitForTimeout(50);
  for (let i = 1; i <= 6; i++) { await fire("pointermove", k0.x + (k1.x - k0.x) * i / 6, k0.y + (k1.y - k0.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); }
  const kk = await st();
  check(/插入 1 张面/.test(kk.line), `I 起手：${kk.line}`);
  await fire("pointerdown", k1.x, k1.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", k1.x, k1.y, { ...M, button: 0, buttons: 0 });
  await shot("inset-4-keyboard-i.png");
  check(/插入了 1 张面/.test((await st()).line ?? ""), "I 起手落定");

  // Ctrl+B：倒角还没接，起不了、说一句
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(80);
  console.log("  Ctrl+B：", JSON.stringify(await st()));

  // 工具条换「各自」
  await page.locator("#toolStrip .strip-toggle", { hasText: "各自" }).first().click();
  await page.waitForTimeout(150);
  await shot("inset-5-individual.png");
  check(!(await page.evaluate(() => [...document.querySelectorAll("#toolStrip .strip-toggle")].map((e) => e.textContent.trim()))).some((x) => x.includes("破口")), "选「各自」后「破口也插」「沿边滑」收起来");
} finally {
  await close();
}
