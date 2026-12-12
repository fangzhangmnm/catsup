// scripts/probe-menu-key-shot.mjs —— 无头核 ☰ 下面屏幕上的键（2026-12-11，Claude Opus 5.5）：没有触屏 = Shift、「…」都不露；有触屏 = 「…」常露、
//   Shift 露的时候在它左边、同一行，整行挂在 ☰ 下面；点画布上一张面再点「…」= 在那一点弹右键菜单；换到刀 = Shift 藏、「…」还在。
//   用法：node scripts/probe-menu-key-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-menu-key-shot.mjs <输出文件夹>");
const { page, check, shot, fire, close, errors, fails } = await openShot(out);
try {
  const keys = () => page.evaluate(() => {
    const box = (q) => { const e = document.querySelector(q); if (!e || e.hidden || e.closest("[hidden]")) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; };
    return { row: box("#onScreenKeys"), rail: box(".hud-rail-tools"), menu: box("#btnMenu"), hold: box(".osk-hold"), tap: box(".osk-tap"), inRail: !!document.querySelector("#toolbar .osk-hold, #toolbar .osk-tap, #toolbar .rail-hold") };
  });
  const k0 = await keys();
  check(!k0.hold && !k0.tap, `没有触屏：两颗钮都不露 ${JSON.stringify(k0)}`);
  check(k0.rail.y < 60, `没有触屏：左栏照旧不让（顶边 ${k0.rail.y}）`);
  await shot("menu-key-1-no-touch.png");
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 }));
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#toolbar .tb-btn.active", { timeout: 8000 });
  await page.waitForTimeout(300);
  const k1 = await keys();
  console.log("  位置", JSON.stringify(k1));
  check(!!k1.tap && !!k1.hold, "有触屏、选工具：Shift、「…」都露");
  check(!k1.inRail, "两颗都不在工具栏里");
  if (k1.hold && k1.tap) {
    check(k1.tap.x >= k1.hold.r && Math.abs(k1.tap.y - k1.hold.y) < 2, "「…」在 Shift 右边、同一行");
    check(k1.hold.y >= k1.menu.b, "整行在 ☰ 下面");
    check(Math.abs(k1.hold.x - k1.menu.x) < 6, `左对齐：Shift 和 ☰ 左边对齐（${k1.hold.x} / ${k1.menu.x}）`);
    check(k1.rail.y >= k1.row.b, `左栏顶边在这一行下面（左栏 ${k1.rail.y}，这一行底 ${k1.row.b}）`);
  }
  await shot("menu-key-2-touch.png");
  const face = await page.evaluate(() => { const b = document.getElementById("board").getBoundingClientRect(); return { x: b.width * 0.45, y: b.height * 0.45 }; });   // 起始场景的方块正面
  const T = { pointerId: 3, pointerType: "touch", pressure: 0.5, isPrimary: true };
  await fire("pointerdown", face.x, face.y, { ...T, button: 0, buttons: 1 });
  await fire("pointerup", face.x, face.y, { ...T, button: 0, buttons: 0 });
  await page.waitForTimeout(700);
  const before = await page.evaluate(() => document.body.querySelectorAll("*").length);
  await page.click(".osk-tap");
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => document.body.querySelectorAll("*").length);
  check(after > before, `点「…」之后弹出了菜单（页面元素 ${before} → ${after}）`);
  await shot("menu-key-3-tapped.png");
  await page.keyboard.press("Escape");
  await page.keyboard.press("k");
  await page.waitForTimeout(200);
  const k2 = await keys();
  check(!k2.hold && !!k2.tap, `刀：Shift 不露、「…」还在 ${JSON.stringify(k2)}`);
  await shot("menu-key-4-knife.png");
} finally {
  console.log(errors.length ? errors.join("\n") : "  （页面没有报错）");
  await close();
  if (fails.length) process.exitCode = 1;
}
