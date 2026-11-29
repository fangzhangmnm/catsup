// scripts/probe-dissolve-shot.mjs —— 无头拍新页面的溶解：删除工具按住 Shift 刮方块的一条边、一个角上的点（mesh.dissolve），撤销两步。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半；照 probe-knife-shot.mjs）。
// 用法：node scripts/probe-dissolve-shot.mjs <输出文件夹>
// edited 2026-11-28 by Claude Opus 5.5（上岸表第 15 件）：页面上的 __boot 拿掉了，开头那一段换成 scripts/shot-kit.mjs；状态只读页面上看得见的（提示行、工具栏、撤销钮）。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-dissolve-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {

  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1。删除工具按住 Shift 刮 = 溶解（交出去的命令 = mesh.dissolve）
  await page.click('#toolbar .tb-btn[data-tool="erase"]');
  await page.waitForTimeout(400);
  check((await st()).tool === "erase", `左柱有删除：${(await st()).tool}`);
  await page.screenshot({ path: path.join(out, "dissolve-0-before.png") });
  const S = { ...M, shiftKey: true };
  // ① 溶一条边：顶面和 +X 侧面共着的那条（x = 0.5、z = 1）
  const e = await scr({ x: 0.5, y: 0, z: 1 });
  await fire("pointermove", e.x, e.y, { ...S, buttons: 0 });
  await fire("pointerdown", e.x, e.y, { ...S, button: 0, buttons: 1 });
  await page.waitForTimeout(120);
  check(/溶解 1 处/.test((await st()).line ?? ""), `按住 Shift 刮到一条边：${(await st()).line}`);
  await fire("pointerup", e.x, e.y, { ...S, button: 0, buttons: 0 });
  await shot("dissolve-1-edge.png");
  check((await st()).canUndo && !/拒|没|读不懂/.test((await st()).line ?? ""), `溶解边落定：${(await st()).line}`);
  // ② 再溶一个角上的点（顶面的 −X −Y 角）
  const v = await scr({ x: -0.5, y: -0.5, z: 1 });
  await fire("pointermove", v.x, v.y, { ...S, buttons: 0 });
  await fire("pointerdown", v.x, v.y, { ...S, button: 0, buttons: 1 });
  await page.waitForTimeout(120);
  await fire("pointerup", v.x, v.y, { ...S, button: 0, buttons: 0 });
  await shot("dissolve-2-vert.png");
  check(!/拒|读不懂/.test((await st()).line ?? ""), `溶解点落定：${(await st()).line}`);
  // ③ 撤销两步回到方块
  await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
  await shot("dissolve-3-undone.png");
} finally {
  await close();
}
