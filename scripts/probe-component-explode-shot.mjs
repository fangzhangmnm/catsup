// scripts/probe-component-explode-shot.mjs —— 无头拍「选中的面做成组件」「炸开」（部件引擎工单第 10 刀）：
//   开局站在方块那一层 → 右键点顶面（先选上它）→ 层次编辑 › 做成组件 → 右键点刚做出来的那一份 → 层次编辑 › 炸开 → 撤销两步。
// created 2026-12-06 by Claude Fable 5.2。照 scripts/probe-axis-edit-shot.mjs 的做法（shot-kit.mjs，只走无头）。
// 用法：node scripts/probe-component-explode-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-component-explode-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  const rclick = async (q) => {
    await fire("pointermove", q.x, q.y, { ...M, buttons: 0 });
    await fire("pointerdown", q.x, q.y, { ...M, button: 2, buttons: 2 }); await fire("pointerup", q.x, q.y, { ...M, button: 2, buttons: 0 });
    await page.evaluate(([x, y]) => { const c = document.getElementById("board"), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, button: 2 })); }, [q.x, q.y]);
    await page.waitForTimeout(300);
  };
  const cells = () => page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent !== null).map((b) => (b.textContent ?? "").trim()).filter((t) => t && t.length < 12));
  const pick = async (label) => {
    const ok = await page.evaluate((label) => { const b = [...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && (b.textContent ?? "").trim().includes(label)); if (!b) return false; b.click(); return true; }, label);
    await page.waitForTimeout(500);
    return ok;
  };
  const top = await scr({ x: 0, y: 0, z: 1 });
  await rclick(top);
  const c1 = await cells();
  check(c1.some((t) => t.includes("做成组件")), `右键点在面上：层次编辑里有「做成组件」：${JSON.stringify(c1)}`);
  await shot("k10-1-popup-on-face.png");
  check(await pick("做成组件"), "点了「做成组件」");
  check(/做成组件/.test((await st()).line ?? "") && (await st()).canUndo, `做成组件之后提示行：${(await st()).line}`);
  await shot("k10-2-made-component.png");
  await rclick(top);
  const c2 = await cells();
  check(c2.some((t) => t.includes("炸开")), `右键点在刚做出来的那一份上：有「炸开」：${JSON.stringify(c2)}`);
  await shot("k10-3-popup-on-part.png");
  check(await pick("炸开"), "点了「炸开」");
  check(/炸开/.test((await st()).line ?? ""), `炸开之后提示行：${(await st()).line}`);
  await shot("k10-4-exploded.png");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await shot("k10-5-undone.png");
  check((await st()).canRedo, `撤销两步之后能重做：${(await st()).line}`);
} finally {
  await close();
}
