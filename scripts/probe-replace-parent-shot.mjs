// scripts/probe-replace-parent-shot.mjs —— 无头拍「顶替父物体」（顶替父物体工单第 1 刀）：场景的根改指之后画面、点选、大纲窗跟不跟得上。
//   开局站在根这一层 → 顶面做成组件 → 右键它 › 顶替父物体（它成了根）→ 右键原来的根 › 顶替父物体（换回来）→ 撤销三步 → 右键空处 › 创建父物体（根外面包一层，第 2 刀）→ 再顶替回去。
// created 2026-12-17 by Claude Opus 5.5。照 scripts/probe-component-explode-shot.mjs 的做法（shot-kit.mjs，只走无头）。
// 用法：node scripts/probe-replace-parent-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-replace-parent-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  const rclick = async (q) => {
    await fire("pointermove", q.x, q.y, { ...M, buttons: 0 });
    await fire("pointerdown", q.x, q.y, { ...M, button: 2, buttons: 2 }); await fire("pointerup", q.x, q.y, { ...M, button: 2, buttons: 0 });
    await page.evaluate(([x, y]) => { const c = document.getElementById("board"), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, button: 2 })); }, [q.x, q.y]);
    await page.waitForTimeout(300);
  };
  const pick = async (label) => {
    const ok = await page.evaluate((label) => { const b = [...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && (b.textContent ?? "").trim().includes(label)); if (!b) return false; b.click(); return true; }, label);
    await page.waitForTimeout(500);
    return ok;
  };
  const top = await scr({ x: 0, y: 0, z: 1 }), front = await scr({ x: 0, y: -0.5, z: 0.4 });
  // 开局整块都选着：先点空处、再点顶面，只分出顶面，两层才都有东西可点
  const click = async (q) => { await fire("pointermove", q.x, q.y, { ...M, buttons: 0 }); await fire("pointerdown", q.x, q.y, { ...M, button: 0, buttons: 1 }); await fire("pointerup", q.x, q.y, { ...M, button: 0, buttons: 0 }); await page.waitForTimeout(500); };
  await click({ x: 620, y: 420 });
  await click(top);
  await rclick(top);
  check(await pick("做成组件"), "顶面做成组件");
  await shot("r1-1-component.png");
  await rclick(top);
  await shot("r1-2-popup.png");
  check(await pick("顶替父物体"), "点了「顶替父物体」");
  console.log("   提示行：", (await st()).line);
  await shot("r1-3-child-is-root.png");
  // 现在顶面是根自己的几何，方块剩下的是它的孩子：右键前面 = 点在孩子上
  await rclick(front);
  await shot("r1-4-popup-on-old-root.png");
  check(await pick("顶替父物体"), "原来的根现在是孩子，点得中、能顶替回去");
  console.log("   提示行：", (await st()).line);
  await shot("r1-5-back.png");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await shot("r1-6-undo-1.png");
  for (let k = 0; k < 2; k++) { await page.keyboard.press("Control+z"); await page.waitForTimeout(300); }   // 右键点中没选着的也是一步
  await rclick(top);
  check(await pick("顶替父物体"), "撤销三步之后顶面又是孩子，点得中");
  // 第 2 刀：根外面包一层（右键空处 › 创建父物体），再顶替回去。先撤销到顶面是孩子，清空选区
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  const empty = { x: 620, y: 420 };
  await click(empty);
  await rclick(empty);
  await shot("r2-1-popup-empty.png");
  check(await pick("创建父物体"), "什么都没选着，空处出「创建父物体」");
  console.log("   提示行：", (await st()).line);
  await shot("r2-2-wrapped.png");
  await rclick(front);
  await shot("r2-3-popup-on-old-root.png");
  check(await pick("顶替父物体"), "原来的根现在是孩子，点得中、能顶替回去");
  console.log("   提示行：", (await st()).line);
  await shot("r2-4-back.png");
} finally {
  await close();
}
