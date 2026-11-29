// scripts/probe-knife-shot.mjs —— 无头拍新页面的「切割」和环切：切割工具在方块上点四个刀点（顶面的边 → 面里 → 侧面 → 竖边）→ 回车落刀 → 撤销 → Ctrl+R 环切 → 小窗改成三刀 → Esc 取消一串。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 13 件；照 probe-bevel-shot.mjs）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-knife-shot.mjs <输出文件夹>
// edited 2026-11-28 by Claude Opus 5.5（上岸表第 15 件）：页面上的 __boot 拿掉了，开头那一段换成 scripts/shot-kit.mjs；状态只读页面上看得见的（提示行、工具栏、撤销钮）。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-knife-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {

  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(700); };
  const glide = async (a, b) => { for (let i = 1; i <= 6; i++) { await fire("pointermove", a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); } };
  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1
  await page.click('#toolbar .tb-btn[data-tool="knife"]');
  await page.waitForTimeout(500);
  check((await st()).tool === "knife", `左柱有切割：${(await st()).tool}`);
  const pts = [{ x: 0, y: -0.5, z: 1 }, { x: 0.3, y: 0.1, z: 1 }, { x: 0.5, y: 0.2, z: 0.5 }, { x: 0.5, y: 0.5, z: 0.4 }];
  const Q = []; for (const p of pts) Q.push(await scr(p));
  await fire("pointermove", Q[0].x, Q[0].y, { ...M, buttons: 0 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, "knife-0-hover.png") });
  for (let i = 0; i < Q.length; i++) {
    if (i) await glide(Q[i - 1], Q[i]);
    await fire("pointerdown", Q[i].x, Q[i].y, { ...M, button: 0, buttons: 1 });
    await fire("pointerup", Q[i].x, Q[i].y, { ...M, button: 0, buttons: 0 });
    await page.waitForTimeout(150);
    const s = await st();
    check(new RegExp(`${i + 1} 个刀点`).test(s.line), `第 ${i + 1} 个刀点：${s.line}`);
  }
  await page.screenshot({ path: path.join(out, "knife-1-preview.png") });
  await page.keyboard.press("Enter");
  await shot("knife-2-done.png");
  check(/切了 \d+ 段刀线/.test((await st()).line ?? "") && (await st()).canUndo, `回车落刀：${(await st()).line}`);

  // 撤销；Esc 取消一串
  await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
  await fire("pointermove", Q[0].x, Q[0].y, { ...M, buttons: 0 });
  await fire("pointerdown", Q[0].x, Q[0].y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", Q[0].x, Q[0].y, { ...M, button: 0, buttons: 0 });
  await glide(Q[0], Q[1]);
  await fire("pointerdown", Q[1].x, Q[1].y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", Q[1].x, Q[1].y, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(100);
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  check(!/刀点/.test((await st()).line), `Esc 取消（提示行不再说刀点）：${(await st()).line}`);

  // Ctrl+R：光标放在顶面 +X 那条边上
  const e = await scr({ x: 0.5, y: 0, z: 1 });
  await glide(Q[1], e);
  await page.keyboard.press("Control+r");
  await page.waitForTimeout(50);
  await fire("pointermove", e.x, e.y, { ...M, buttons: 0 });
  await page.waitForTimeout(150);
  const lc = await st();
  check(lc.tool === "knife" && /环切/.test(lc.line), `Ctrl+R 起手：${lc.tool} ${lc.line}`);
  await page.screenshot({ path: path.join(out, "loopcut-1-preview.png") });
  await fire("pointerdown", e.x, e.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", e.x, e.y, { ...M, button: 0, buttons: 0 });
  await shot("loopcut-2-done.png");
  check(/环切了一圈/.test((await st()).line ?? ""), `点一下 = 切：${(await st()).line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field")].map((x) => x.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("几刀")) && after.some((x) => x.includes("滑")), "小窗有几刀、滑");
  const plus = page.locator("#afterStrip .strip-field", { hasText: "几刀" }).locator("button", { hasText: "+" });
  if (await plus.count()) { await plus.first().click(); await page.waitForTimeout(100); await plus.first().click(); await page.waitForTimeout(150); }
  await shot("loopcut-3-three.png");
  check(!/没改成|拒|读不懂/.test((await st()).line ?? ""), `改成三刀：${(await st()).line}`);
} finally {
  await close();
}
