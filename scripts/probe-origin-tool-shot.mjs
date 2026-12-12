// scripts/probe-origin-tool-shot.mjs —— 无头看原点工具和右键「原点 ›」：做成组件（点边面默认不动原点）、右键原点到中间、拿起原点工具（把手、小页）、小页上 Z 归零、撤销。
// created 2026-12-11 by Claude Opus 5.5。用法：node scripts/probe-origin-tool-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-origin-tool-shot.mjs <输出文件夹>");
const { page, check, st, shot, fire, M, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const texts = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent?.trim() ?? ""), sel);
try {
  const rail = page.locator("#toolbar").getByText("原点", { exact: true });
  check(await rail.count() === 1, "左栏有原点工具那一格");
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  await shot("origin-1-made-component.png");
  // 右键方块 → 原点 › → 原点到中间（方块 z 从 0 到 1，中间 = 往上 0.5）
  await page.mouse.click(cv.x + cv.width / 2, cv.y + cv.height / 2, { button: "right" });
  await page.waitForTimeout(300);
  await shot("origin-2-context.png");
  const menu = page.locator("body");
  const o = page.getByText(/^原点\s*›$/);
  check(await o.count() > 0, "右键里有「原点」");
  await o.last().click();
  await page.waitForTimeout(300);
  await shot("origin-3-submenu.png");
  const bottom = menu.getByText("原点到中间", { exact: true });
  check(await bottom.count() > 0, `下一层有「原点到中间」；看得到的字：${(await texts(".nav-menu *")).filter(Boolean).slice(0, 20).join("｜")}`);
  if (await bottom.count()) { await bottom.last().click(); await page.waitForTimeout(300); }
  check((await st()).canUndo, `做了（能撤销）：${(await st()).line}`);
  // 拿起原点工具：选着那一份部件 = 把手摆在它的原点（方块正中），小页上有「Z 归零」
  await rail.click(); await page.waitForTimeout(300);
  const body = await page.evaluate(() => document.body.innerText);
  check(body.includes("挪原点 / 转轴"), "手上是原点工具（底下的键提示说拖手柄挪原点 / 转轴）");
  await shot("origin-4-tool.png");
  const z = page.getByRole("button", { name: "Z 归零" });
  check(await z.count() > 0, "小页上有「Z 归零」");
  if (await z.count()) { await z.last().click(); await page.waitForTimeout(300); }
  await shot("origin-5-z-zero.png");
  check(await page.getByRole("button", { name: "Z 归零" }).count() === 0, "归零之后小页上的「Z 归零」不再出");
  // 拖向上的箭头（原点在世界原点，箭头在它正上方几十像素）往上拖：原点跟着上去，方块不动
  const o0 = { x: cv.width / 2, y: cv.height / 2 };   // 起始相机正对着世界原点（截图里把手的中心就在画布正中）
  await fire("pointermove", o0.x, o0.y - 60, { ...M, buttons: 0 });
  await fire("pointerdown", o0.x, o0.y - 60, { ...M, button: 0, buttons: 1 });
  for (let k = 1; k <= 6; k++) await fire("pointermove", o0.x, o0.y - 60 - 10 * k, { ...M, buttons: 1 });
  await page.waitForTimeout(100);
  await shot("origin-6-dragging.png");
  const during = (await st()).line;
  await fire("pointerup", o0.x, o0.y - 120, { ...M, button: 0, buttons: 0 });
  await page.waitForTimeout(300);
  await shot("origin-7-dragged.png");
  check(/挪原点/.test(during), `拖箭头 = 挪原点：${during}`);
  check(await page.getByRole("button", { name: "Z 归零" }).count() === 1, "拖上去之后小页上又有「Z 归零」");
} finally { await close(); }
