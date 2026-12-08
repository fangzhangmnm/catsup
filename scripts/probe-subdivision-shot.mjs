// scripts/probe-subdivision-shot.mjs —— 无头看细分的修改器：右键「加细分」、点一下面（点中的是粗笼子的面，光滑的那一片一起亮）、再「加对称」（自己排到细分前面）、
//   物件设置窗口的「修改器」那一页（上移、下移、排在细分后面的那一句）。
// created 2026-12-08 by Claude Fable 5.2（修改器工单第 6 刀）。用法：node scripts/probe-subdivision-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-subdivision-shot.mjs <输出文件夹>");
const { page, check, shot, click, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const menuItem = async (label) => {
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.click(cv.x + cv.width - 60, cv.y + cv.height - 200, { button: "right" });   // 空处
  await page.waitForTimeout(300);
  const item = page.getByText(label, { exact: true });
  return (await item.count()) > 0 ? item.last() : null;
};
try {
  let item = await menuItem("加细分");
  check(item !== null, "右键空处有「加细分」");
  await shot("subdivision-1-context.png");
  await item?.click();
  await page.waitForTimeout(400);
  await shot("subdivision-2-level-1.png");
  await click({ x: 0, y: 0, z: 0.5 });   // 顶面中间：光滑的面在笼子里面，点中的是笼子的顶面
  await page.waitForTimeout(250);
  await shot("subdivision-3-click-top.png");
  await page.keyboard.press("Alt+a");
  item = await menuItem("加细分");
  check(item === null, "有细分之后不再出「加细分」");
  const mirror = page.getByText("加对称", { exact: true });
  check((await mirror.count()) > 0, "有细分时照样出「加对称」");
  await mirror.last().click();
  await page.waitForTimeout(400);
  await shot("subdivision-4-mirror-added.png");
} finally { await close(); }
