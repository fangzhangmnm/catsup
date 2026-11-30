// scripts/probe-hover-modal-shot.mjs —— 无头拍：悬停预选（选 / 移动 / 推拉）；S 缩放对真的中心量、光标经过工具条照样跟着；Ctrl+B 起点压在边上往左挪也变宽。
// created 2026-11-30 by Claude Opus 5.5（user 11-30「鼠标移动到东西上面应该高亮」「ctrl B啊S啊鼠标的手势很奇怪，对齐中心不对，很多时候鼠标移动了没反应」）。
// 用法：node scripts/probe-hover-modal-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-hover-modal-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(500); };
  const hoverAt = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await page.waitForTimeout(300); };
  const top = await scr({ x: 0, y: 0, z: 1 });
  // 1. 悬停预选
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(400);
  await hoverAt(top); await page.screenshot({ path: path.join(out, "1-hover-select.png") });
  await page.click('#toolbar .tb-btn[data-tool="move"]'); await page.waitForTimeout(400);
  await hoverAt(await scr({ x: 0.5, y: 0, z: 0.5 })); await page.screenshot({ path: path.join(out, "2-hover-move.png") });
  await page.click('#toolbar .tb-btn[data-tool="pp"]'); await page.waitForTimeout(400);
  await hoverAt(top); await page.screenshot({ path: path.join(out, "3-hover-pp.png") });
  // 2. S：选顶面，光标压在顶面中心按 S，往外挪、再挪到中心另一边同样远
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(400);
  await click(top);
  const near = { x: top.x + 5, y: top.y };
  await hoverAt(near);
  await page.keyboard.press("s"); await page.waitForTimeout(100);
  await hoverAt({ x: top.x + 50, y: top.y }); const a = (await st()).line;
  await hoverAt({ x: top.x - 50, y: top.y }); const b = (await st()).line;
  console.log("  S 右 50：", a, " / 左 50：", b);
  const fa = Number(/×([\d.]+)/.exec(a)?.[1]), fb = Number(/×([\d.]+)/.exec(b)?.[1]);
  check(fa > 3 && Math.abs(fa - fb) < 0.5, `中心两边同样远倍数一样（${fa} / ${fb}）`);
  await page.screenshot({ path: path.join(out, "4-scale.png") });
  // 光标移到左边工具条上（画布上面盖着的面板）：手势照样跟着
  const tb = await page.locator("#toolbar").boundingBox(), cv = await page.locator("canvas").first().boundingBox();
  const over = { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 };
  await page.mouse.move(over.x, over.y, { steps: 3 }); await page.waitForTimeout(200);
  const c = (await st()).line;
  console.log("  光标在工具条上：", c, `（画布在 ${cv.x},${cv.y}）`);
  check(c !== b && /缩放 ×/.test(c), "光标经过工具条，缩放照样跟着变");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  // 2½. R：绕顶面中心转大半圈多（照 Blender 累加，能过 180°）
  await hoverAt({ x: top.x + 60, y: top.y });
  await page.keyboard.press("r"); await page.waitForTimeout(100);
  for (let k = 1; k <= 24; k++) { const a = (k / 24) * 1.5 * Math.PI; await fire("pointermove", top.x + 60 * Math.cos(a), top.y + 60 * Math.sin(a), { ...M, buttons: 0 }); await page.waitForTimeout(15); }
  await page.waitForTimeout(200);
  const r = (await st()).line; console.log("  R 转 3/4 圈：", r);
  check(Math.abs(Math.abs(Number(/(-?[\d.]+)°/.exec(r)?.[1])) - 270) < 2, "旋转累加过 180°（270°）");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  // 用缩放工具点一下边的正中（起点压在中心上）：不该缩成一点，撤销钮的状态看不出来，看提示行和截图
  await page.click('#toolbar .tb-btn[data-tool="scale"]'); await page.waitForTimeout(300);
  await click(await scr({ x: 0.5, y: 0, z: 1 }));
  await page.screenshot({ path: path.join(out, "4b-scale-tap.png") });
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  // 3. Ctrl+B：选 +X 顶上那条边，光标压在边的正中，往左挪
  const em = await scr({ x: 0.5, y: 0, z: 1 });
  await click(em);
  await hoverAt(em);
  await page.keyboard.press("Control+b"); await page.waitForTimeout(100);
  await hoverAt({ x: em.x - 30, y: em.y }); const d = (await st()).line;
  console.log("  Ctrl+B 往左 30：", d);
  check(/倒角 1 条边/.test(d) && !/0 mm|0 cm/.test(d.split("：")[0]), "Ctrl+B 起点在边上，往左挪也变宽");
  await page.screenshot({ path: path.join(out, "5-bevel.png") });
  await page.keyboard.press("Escape");
} finally { await close(); }
