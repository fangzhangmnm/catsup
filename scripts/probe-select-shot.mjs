// scripts/probe-select-shot.mjs —— 无头拍新页面的选成环、扩选 / 缩选、软选择（上岸表第 14 件剩下的）。
// created 2026-11-28 by Claude Opus 5.5（照 probe-dissolve-shot.mjs）。
// 用法：node scripts/probe-select-shot.mjs <输出文件夹>
// edited 2026-11-28 by Claude Opus 5.5（上岸表第 15 件）：页面上的 __boot 拿掉了，开头那一段换成 scripts/shot-kit.mjs；状态只读页面上看得见的（提示行、工具栏、撤销钮）。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-select-shot.mjs <输出文件夹>");
const { page, check, st, scr, fire, shot, M, close } = await openShot(out);
try {
  // 选中了几个、点挪了多少归单元测试（test/freeform-select.test.ts 手算的那几条）；这里只拍图、看提示行。
  const click = async (p, mods = {}) => {
    const s = await scr(p);
    await fire("pointermove", s.x, s.y, { ...M, ...mods, buttons: 0 });
    await fire("pointerdown", s.x, s.y, { ...M, ...mods, button: 0, buttons: 1 });
    await fire("pointerup", s.x, s.y, { ...M, ...mods, button: 0, buttons: 0 });
    await page.waitForTimeout(120);
  };

  // 方块 = x、y 从 −0.5 到 0.5，z 从 0 到 1（每个点三条边：边环走不下去，只有点中的那一条；边圈 / 面环 = 绕一圈四个）
  await page.click('#toolbar .tb-btn[data-tool="select"]');
  await page.waitForTimeout(300);
  check((await st()).tool === "select", `拿着选择：${(await st()).tool}`);
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true });   // 顶面和 +X 侧面共着的那条边
  await shot("select-1-alt-edge.png");
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true, ctrlKey: true });
  await shot("select-2-ctrl-alt-ring.png");
  await click({ x: 0.5, y: 0, z: 1 }, { altKey: true, ctrlKey: true, shiftKey: true });
  await click({ x: 0.2, y: 0, z: 0.9 }, { altKey: true });   // +X 侧面里面、离顶边最近：面环绕方块一圈 4 张
  await shot("select-3-alt-face.png");
  // 扩选 / 缩选
  await click({ x: 0, y: 0, z: 1 });   // 选顶面
  await page.keyboard.press("Control+Equal");
  await page.waitForTimeout(150);
  await page.keyboard.press("Control+Minus");
  await page.waitForTimeout(150);
  await shot("select-4-more-less.png");
  // 软选择：选顶面一个角上的点，开软选择（O），半径默认 1 m；G 键盘起手、Z 锁轴、打 0.5、回车
  await click({ x: 0.5, y: 0.5, z: 1 });
  await page.keyboard.press("o");
  await page.waitForTimeout(100);
  check(/软选择 开/.test((await st()).line ?? ""), `O = 软选择开：${(await st()).line}`);
  await page.keyboard.press("g");
  await page.waitForTimeout(150);
  await page.keyboard.press("z");
  for (const k of ["0", ".", "5"]) await page.keyboard.press(k);
  await page.waitForTimeout(150);
  await shot("select-5-soft-moving.png");
  check(/软选择 1 m/.test((await st()).line ?? ""), `提示行说软选择半径：${(await st()).line}`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  for (let i = 0; i < 5; i++) await page.keyboard.press("BracketRight");
  await page.waitForTimeout(100);
  const line = (await st()).line ?? "";
  check(/软选择半径 1\.61/.test(line), `] 五下：1 × 1.1⁵ ≈ 1.61 m：${line}`);
  await page.keyboard.press("g"); await page.keyboard.press("z");
  for (const k of ["0", ".", "5"]) await page.keyboard.press(k);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  await shot("select-6-soft-wider.png");
  // 撤销：软选择那一步撤回
  await page.keyboard.press("Control+z");
  await shot("select-7-undone.png");
} finally {
  await close();
}
