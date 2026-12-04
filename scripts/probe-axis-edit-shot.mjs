// scripts/probe-axis-edit-shot.mjs —— 无头拍「改轴」（UX 表第 76 件）：变换工具点顶面 → 仪表盘上的改轴钮 → Ctrl + . → 点一个角 = 中心挪过去、朝向那两格显示「自定义」→ Esc 丢掉。
// created 2026-12-03 by Claude Opus 5.5。照 scripts/probe-bevel-shot.mjs 的做法（shot-kit.mjs，只走无头）。
// 用法：node scripts/probe-axis-edit-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-axis-edit-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(700); };
  await page.locator('#toolbar .tb-btn', { hasText: "变换" }).first().click();
  await page.waitForTimeout(700);
  await click(await scr({ x: 0, y: 0, z: 1 }));   // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1：点顶面 = 选上它
  await shot("axis-1-selected.png");
  await page.keyboard.press("Control+.");
  await page.waitForTimeout(150);
  check(/改轴/.test((await st()).line ?? ""), `Ctrl + . 进改轴：${(await st()).line}`);
  await shot("axis-2-editing.png");
  await click(await scr({ x: 0.5, y: 0.5, z: 1 }));   // 点一个角
  check(/变换中心挪过去了/.test((await st()).line ?? ""), `点角：${(await st()).line}`);
  await shot("axis-3-custom.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  check(/改过的轴丢掉了/.test((await st()).line ?? ""), `Esc：${(await st()).line}`);
  await shot("axis-4-dropped.png");
} finally {
  await close();
}
