// scripts/probe-bevel-shot.mjs —— 无头拍新页面的「倒角」：选择工具点一条边 → Ctrl+B 往外挪 → 点一下落定 → 落定后的小窗（宽、段数）→ 撤销 → 点一个角 → Ctrl+Shift+B → 插入那一格里选着边直接拖。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件；照 probe-extrude-shot.mjs）。照 scripts/page-shot.mjs 的做法：现打 boot.ts 的包顶替 index.html 引的那个，借 WeebPaint 的 playwright，只走无头。
// 用法：node scripts/probe-bevel-shot.mjs <输出文件夹>
// edited 2026-11-28 by Claude Opus 5.5（上岸表第 15 件）：页面上的 __boot 拿掉了，开头那一段换成 scripts/shot-kit.mjs；状态只读页面上看得见的（提示行、工具栏、撤销钮）。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-bevel-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {

  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(700); };
  const glide = async (a, b) => { for (let i = 1; i <= 6; i++) { await fire("pointermove", a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, { ...M, buttons: 0 }); await page.waitForTimeout(20); } };
  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1。选择工具点 +X 面顶上那条边的正中
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  const em = await scr({ x: 0.5, y: 0, z: 1 });
  await click(em);
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(50);
  const away = { x: em.x + 30, y: em.y - 40 };
  await glide(em, away);
  const mid = await st();
  check(mid.tool === "offset" && /倒角 1 条边/.test(mid.line), `Ctrl+B 起手：${mid.tool} ${mid.line}`);
  await page.screenshot({ path: path.join(out, "bevel-1-dragging.png") });
  await fire("pointerdown", away.x, away.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", away.x, away.y, { ...M, button: 0, buttons: 0 });
  await shot("bevel-2-done.png");
  check(/倒角了 1 条边/.test((await st()).line ?? ""), `落定：${(await st()).line}`);
  const after = await page.evaluate(() => [...document.querySelectorAll("#afterStrip .vcb-params-title, #afterStrip .strip-field")].map((e) => e.textContent.trim().replace(/\s+/g, " ")));
  console.log("  落定后的小窗：", JSON.stringify(after));
  check(after.some((x) => x.includes("宽")) && after.some((x) => x.includes("段数")), "小窗有宽和段数");
  // 段数点「+」两下 = 三段圆角
  const plus = page.locator("#afterStrip .strip-field", { hasText: "段数" }).locator("button", { hasText: "+" });
  if (await plus.count()) { await plus.first().click(); await page.waitForTimeout(100); await plus.first().click(); await page.waitForTimeout(150); }
  await shot("bevel-3-segments.png");
  check(!/拒|不行|读不懂/.test((await st()).line ?? ""), `改段数：${(await st()).line}`);

  // 撤销，点 +X+Y 顶上那个角，Ctrl+Shift+B
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  const corner = await scr({ x: 0.5, y: 0.5, z: 1 });
  await click(corner);
  await page.keyboard.press("Control+Shift+b");
  await page.waitForTimeout(50);
  const away2 = { x: corner.x + 45, y: corner.y - 10 };
  await glide(corner, away2);
  const k = await st();
  check(/倒点 1 个点/.test(k.line), `Ctrl+Shift+B 起手：${k.line}`);
  await fire("pointerdown", away2.x, away2.y, { ...M, button: 0, buttons: 1 });
  await fire("pointerup", away2.x, away2.y, { ...M, button: 0, buttons: 0 });
  await shot("bevel-4-point.png");
  check(/倒点了 1 个点/.test((await st()).line ?? ""), `倒点落定：${(await st()).line}`);

  // 插入那一格里：撤销，选边，直接拖 = 倒角
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(700);
  await click(em);
  // 2026-11-28（user「让工具条跟着这一下要做的事换」）：插入那一格、选着一条边 = 工具条露倒角的选项、不露插入的开关；选一张面 = 反过来
  const strip = () => page.evaluate(() => { const r = document.getElementById("toolStrip"); return r && !r.hidden ? r.textContent : ""; });
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/量法/.test(t) && /段数/.test(t) && /外斜接/.test(t) && !/各自/.test(t), `选着边：工具条 = 倒角的选项（${t}）`); }
  await page.screenshot({ path: path.join(out, "bevel-6-strip-edge.png") });
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(await scr({ x: 0, y: 0, z: 1 }));
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/各自/.test(t) && !/量法/.test(t), `选着面：工具条 = 插入的开关（${t}）`); }
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(await scr({ x: 0.5, y: 0.5, z: 1 }));
  await page.click('#toolbar .tb-btn[data-tool="offset"]'); await page.waitForTimeout(300);
  { const t = await strip(); check(/量法/.test(t) && !/外斜接/.test(t) && !/各自/.test(t), `只选着点：工具条 = 倒点的选项、没有斜接（${t}）`); }
  await page.click('#toolbar .tb-btn[data-tool="select"]'); await page.waitForTimeout(300);
  await click(em);
  await page.click('#toolbar .tb-btn[data-tool="offset"]');
  await page.waitForTimeout(700);
  await fire("pointermove", em.x, em.y, { ...M, buttons: 0 });   // 按在选中的那条边上（按在别的面上 = 插那张面，三分法）
  await fire("pointerdown", em.x, em.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 6; i++) { await fire("pointermove", em.x + 6 * i, em.y - 8 * i, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  check(/倒角 1 条边/.test((await st()).line), `插入那一格里拖选中的边：${(await st()).line}`);
  await fire("pointerup", em.x + 36, em.y - 48, { ...M, button: 0, buttons: 0 });
  await shot("bevel-5-drag-in-inset-slot.png");
  check(/倒角了 1 条边/.test((await st()).line ?? ""), `拖完落定：${(await st()).line}`);
} finally {
  await close();
}
