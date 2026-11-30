// scripts/probe-select-window-shot.mjs —— 无头拍新页面「选」的预选和选择小窗：悬停一张面（预选）→ 点它（选上）→ 再点它（选区不变、弹小窗）→ 点「扩一圈」（小窗留着）→ 按在面上拖（框选）。
// created 2026-11-30 by Claude Opus 5.5（照 scripts/probe-extrude-shot.mjs；开发时用，不进常驻）。用法：node scripts/probe-select-window-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-select-window-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(150);
  const f = await scr({ x: 0.5, y: 0.35, z: 0.85 });
  await fire("pointermove", f.x, f.y, { ...M, buttons: 0 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, "1-preselect.png") });
  const tap = async (x, y) => { await fire("pointerdown", x, y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", x, y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(150); };
  await tap(f.x, f.y);
  const s1 = await st();
  check(s1.canUndo, `点一下选上了：${s1.line}`);
  await page.waitForTimeout(700);
  await tap(f.x, f.y);
  check(!(await page.evaluate(() => !!document.querySelector(".sel-capsule"))), "隔一会儿再单击已选的 = 不弹");
  await page.waitForTimeout(700);
  const rclick = async (x, y) => {
    await fire("pointerdown", x, y, { ...M, button: 2, buttons: 2 }); await fire("pointerup", x, y, { ...M, button: 2, buttons: 0 });
    await page.evaluate(([x, y]) => { const c = document.getElementById("board"), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, button: 2 })); }, [x, y]);
    await page.waitForTimeout(150);
  };
  const selBefore = (await st()).canUndo;
  await rclick(f.x, f.y);
  const items = await page.evaluate(() => [...document.querySelectorAll(".sel-capsule button")].map((b) => b.title + (b.disabled ? "（灰）" : "")));
  const menu = await page.evaluate(() => [...document.querySelectorAll(".ctx-menu > .menu-item")].map((b) => b.textContent.trim()));
  console.log("  胶囊：", JSON.stringify(items));
  console.log("  菜单：", JSON.stringify(menu));
  check(items.length === 5 && menu.length >= 5, "右键点在面上 = 上面胶囊五颗 + 下面菜单");
  const cap = await page.evaluate(() => { const r = document.querySelector(".ctx-pop").getBoundingClientRect(); return { top: r.top, left: r.left }; });
  const cv = await page.evaluate(() => { const r = document.getElementById("board").getBoundingClientRect(); return { left: r.left, top: r.top }; });
  check(cap.left > cv.left + f.x && cap.top > cv.top + f.y, `弹出的东西在光标右下、不盖住光标：${JSON.stringify(cap)}`);
  await page.screenshot({ path: path.join(out, "2-window.png") });
  await page.evaluate(() => [...document.querySelectorAll(".sel-capsule button")].find((b) => b.title.startsWith("扩一圈")).click());
  await page.waitForTimeout(150);
  const still = await page.evaluate(() => !!document.querySelector(".sel-capsule"));
  check(still, "扩一圈之后胶囊还在");
  await page.evaluate(() => [...document.querySelectorAll(".ctx-menu .menu-item")].find((b) => b.textContent.includes("选相似")).click());
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, "2b-similar-open.png") });
  console.log("  提示行：", (await st()).line);
  await page.screenshot({ path: path.join(out, "3-more.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  check(!(await page.evaluate(() => !!document.querySelector(".ctx-pop"))), "Esc 关掉");
  await rclick(30, 30);
  const blank = await page.evaluate(() => ({ cap: document.querySelectorAll(".sel-capsule button").length, menu: [...document.querySelectorAll(".ctx-menu > .menu-item")].map((b) => b.textContent.trim()) }));
  console.log("  空处右键：", JSON.stringify(blank));
  check(blank.cap === 0 && blank.menu.some((t) => t.includes("全选")), "右键点在空处 = 只有菜单");
  await page.screenshot({ path: path.join(out, "3b-blank.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  // 按在面上拖 = 框选
  const g = await scr({ x: 0.5, y: 0.0, z: 0.5 });
  await fire("pointerdown", g.x, g.y, { ...M, button: 0, buttons: 1 });
  for (let i = 1; i <= 8; i++) { await fire("pointermove", g.x + i * 15, g.y + i * 10, { ...M, buttons: 1 }); await page.waitForTimeout(20); }
  const mid = await st();
  check(/框选/.test(mid.line ?? ""), `按在面上拖 = 框选：${mid.line}`);
  await fire("pointerup", g.x + 120, g.y + 80, { ...M, button: 0, buttons: 0 });
  await shot("4-box.png");
  // Ctrl+点 = 最短路径：先点一张面，再 Ctrl 点对面那张
  await page.waitForTimeout(700);
  await tap(f.x, f.y);
  await page.waitForTimeout(700);
  const top = await scr({ x: 0, y: 0, z: 1.0 });   // 顶面中心（方块 x、y 从 -0.5 到 0.5，z 从 0 到 1）
  await fire("pointerdown", top.x, top.y, { ...M, ctrlKey: true, button: 0, buttons: 1 }); await fire("pointerup", top.x, top.y, { ...M, ctrlKey: true, button: 0, buttons: 0 }); await page.waitForTimeout(150);
  await shot("5-path.png");
  // Shift+G：光标处弹选相似
  await fire("pointermove", f.x, f.y, { ...M, buttons: 0 });
  await page.keyboard.press("Shift+G");
  await page.waitForTimeout(150);
  const sim = await page.evaluate(() => [...document.querySelectorAll(".popup-menu button, .popup-menu [role=menuitem]")].map((b) => b.textContent.trim()));
  console.log("  Shift+G：", JSON.stringify(sim));
  check(sim.some((t) => t.includes("面积")), "Shift+G 弹选相似");
  await page.evaluate(() => [...document.querySelectorAll(".popup-menu button, .popup-menu [role=menuitem]")].find((b) => b.textContent.includes("法线")).click());
  await page.waitForTimeout(150);
  await shot("6-similar.png");
} finally { await close(); }
