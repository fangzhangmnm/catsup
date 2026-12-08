// scripts/probe-modifier-shot.mjs —— 无头看新页面的修改器最小的入口：方块挪到镜像面一侧、右键「加对称」、在镜出来的那一半上点一下、马后炮里换轴、右键「拿掉修改器」、撤销。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。用法：node scripts/probe-modifier-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-modifier-shot.mjs <输出文件夹>");
const { page, check, st, shot, click, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const menuItem = async (label) => {
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.click(cv.x + cv.width - 60, cv.y + cv.height - 200, { button: "right" });   // 空处
  await page.waitForTimeout(300);
  const item = page.getByText(label, { exact: true });
  return (await item.count()) > 0 ? item.last() : null;
};
try {
  // 开局的方块以原点为中心（x 从 −0.5 到 0.5）：全选、沿 X 挪 0.5，x = 0 那一圈落在镜像面上
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("g"); await page.keyboard.press("x");
  await page.keyboard.type("0.5"); await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  await page.keyboard.press("Alt+a");
  await shot("modifier-1-moved.png");
  let item = await menuItem("加对称");
  check(item !== null, "右键空处有「加对称」");
  await shot("modifier-2-context.png");
  await item?.click();
  await page.waitForTimeout(350);
  await shot("modifier-3-mirror-x.png");
  // 在镜出来的那一半的顶面上点一下：点中的是存着的那一张面，两边一起亮
  await click({ x: -0.5, y: 0, z: 0.5 });
  await shot("modifier-4-click-mirrored-half.png");
  await page.keyboard.press("Alt+a");
  item = await menuItem("加对称");
  check(item === null, "有修改器之后不再出「加对称」");
  const rm = page.getByText("拿掉修改器", { exact: true });
  check((await rm.count()) > 0, "右键空处有「拿掉修改器」");
  await rm.last().click();
  await page.waitForTimeout(350);
  await shot("modifier-5-removed.png");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(350);
  await shot("modifier-6-undo.png");
  check((await st()).canRedo, "撤销之后能重做");
} finally { await close(); }
