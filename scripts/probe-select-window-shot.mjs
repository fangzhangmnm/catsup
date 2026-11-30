// scripts/probe-select-window-shot.mjs —— 无头拍新页面「选」的预选、右键弹出（胶囊 + 「…」菜单）、Ctrl+点最短路径、Shift+G。
// created 2026-11-30 by Claude Opus 5.5（照 scripts/probe-extrude-shot.mjs；开发时用，不进常驻）。用法：node scripts/probe-select-window-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-select-window-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
const marks = () => page.evaluate(() => document.getElementById("btnUndo").disabled);
const pop = () => page.evaluate(() => ({ capsule: [...document.querySelectorAll(".capsule button")].map((b) => b.title + (b.disabled ? "（灰）" : "")), open: !!document.querySelector(".ctx-pop") }));
const menuRows = () => page.evaluate(() => [...document.querySelectorAll(".popup-menu .menu-item")].map((b) => b.textContent.trim()));
try {
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(150);
  const f = await scr({ x: 0.5, y: 0.35, z: 0.85 }), top = await scr({ x: 0, y: 0, z: 1.0 });
  await fire("pointermove", f.x, f.y, { ...M, buttons: 0 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, "1-preselect.png") });
  const rclick = async (x, y) => {
    await fire("pointermove", x, y, { ...M, buttons: 0 });
    await fire("pointerdown", x, y, { ...M, button: 2, buttons: 2 }); await fire("pointerup", x, y, { ...M, button: 2, buttons: 0 });
    await page.evaluate(([x, y]) => { const c = document.getElementById("board"), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, button: 2 })); }, [x, y]);
    await page.waitForTimeout(150);
  };
  check(await marks(), "一开始没有可撤销的");
  // 右键点在没选中的面上 = 先选上它，再弹
  await rclick(f.x, f.y);
  check(!(await marks()), "右键点在没选中的面上 = 先选上了（能撤销）");
  const p1 = await pop();
  console.log("  胶囊：", JSON.stringify(p1.capsule));
  check(p1.capsule.length === 6 && p1.capsule[0].startsWith("缩一圈") && p1.capsule[5].startsWith("扩一圈") && p1.capsule[4].startsWith("更多选择"), "胶囊 = − … +，「…」在 + 前面");
  const cap = await page.evaluate(() => { const r = document.querySelector(".ctx-pop").getBoundingClientRect(); return { top: r.top, left: r.left }; });
  const cv = await page.evaluate(() => { const r = document.getElementById("board").getBoundingClientRect(); return { left: r.left, top: r.top }; });
  check(cap.left > cv.left + f.x && cap.top > cv.top + f.y, `弹出的东西在光标右下、不盖住光标：${JSON.stringify(cap)}`);
  await page.evaluate(() => [...document.querySelectorAll(".capsule button")].find((b) => b.title.startsWith("更多选择")).click());
  await page.waitForTimeout(150);
  const rows = await menuRows();
  console.log("  「…」菜单：", JSON.stringify(rows));
  check(rows.some((t) => t.includes("选相似")) && rows.some((t) => t.includes("全选")), "「…」打开选择那一类的菜单");
  await page.evaluate(() => [...document.querySelectorAll(".popup-menu .menu-item")].find((b) => b.textContent.includes("选相似")).click());
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, "2-more-similar.png") });
  const sub = await page.evaluate(() => [...document.querySelectorAll(".choice-layer .menu-item, .choice-layer button")].map((b) => b.textContent.trim()));
  console.log("  选相似子菜单：", JSON.stringify(sub));
  check(sub.some((t) => t.includes("面积")), "选相似是一层子菜单");
  // 点画布关掉：选区不变（撤销钮状态不变、没有多一步）
  const shotBefore = await page.evaluate(() => document.querySelector("#hint").textContent);
  await fire("pointerdown", 40, 300, { ...M, button: 0, buttons: 1 }); await fire("pointerup", 40, 300, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(150);
  const p2 = await pop();
  check(!p2.open && !(await page.evaluate(() => !!document.querySelector(".popup-menu"))), "点画布 = 弹出的都关了");
  await page.screenshot({ path: path.join(out, "3-dismissed.png") });
  // 再右键点在已选的面上 = 不改选区；点扩一圈 = 胶囊留着
  await page.keyboard.press("Control+z"); await page.waitForTimeout(100);
  check(await marks(), "撤销一步 = 回到开头（说明关弹出那一下没有多出一步清选区）");
  await page.keyboard.press("Control+Shift+z"); await page.waitForTimeout(100);
  await rclick(f.x, f.y);
  await page.evaluate(() => [...document.querySelectorAll(".capsule button")].find((b) => b.title.startsWith("扩一圈")).click());
  await page.waitForTimeout(150);
  check((await pop()).open, "扩一圈之后胶囊还在");
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  check(!(await pop()).open, "Esc 关掉");
  // 空处右键 = 选区不动，胶囊只剩 − … +（要点中图元的三颗不出；UX 表第 4 件按点在哪分）
  await rclick(30, 30);
  const p3 = await pop();
  console.log("  空处右键：", JSON.stringify(p3.capsule));
  check(p3.capsule.length === 3 && p3.capsule[0].startsWith("缩一圈") && p3.capsule[1].startsWith("更多选择") && p3.capsule[2].startsWith("扩一圈"), "空处右键 = 胶囊只剩 − … +");
  check((await page.evaluate(() => document.querySelector(".ctx-pop").dataset.where)) === "empty", "空处右键 = where 是 empty");
  await page.screenshot({ path: path.join(out, "3b-empty.png") });
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  // Ctrl+点 = 最短路径
  await page.waitForTimeout(700);
  await fire("pointerdown", f.x, f.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", f.x, f.y, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(700);
  await fire("pointerdown", top.x, top.y, { ...M, ctrlKey: true, button: 0, buttons: 1 }); await fire("pointerup", top.x, top.y, { ...M, ctrlKey: true, button: 0, buttons: 0 });
  await page.waitForTimeout(150);
  await shot("4-path.png");
} finally { await close(); }
