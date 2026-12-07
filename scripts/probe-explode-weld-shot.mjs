// scripts/probe-explode-weld-shot.mjs —— 无头看：在一个网格里选一张面 → 分离成同级（P）/ 做成组件（Ctrl+G）→ 炸开（Ctrl+Shift+G）→ 马后炮开「自动焊接」，
//   马后炮上写出焊掉了几个点、最右边是确定的勾。created 2026-12-07 by Claude Fable 5.2。用法：node scripts/probe-explode-weld-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-explode-weld-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const strip = () => page.evaluate(() => { const e = document.querySelector(".fstrip-last-step"); return !e || e.hidden ? null : { text: e.textContent.trim(), note: e.querySelector(".fstrip-note")?.textContent ?? null, confirm: !!e.querySelector(".fstrip-dismiss.is-confirm") }; });
try {
  const cv = await page.locator("#view, canvas").first().boundingBox(), cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  // 开场人在方块里面：点画布正中 = 选中一张面
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(200);
  console.log("点了正中：", (await st()).line);
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  console.log("Ctrl+G：", (await st()).line, JSON.stringify(await strip()));
  await page.keyboard.press("Control+Shift+g");
  await page.waitForTimeout(300);
  let s = await strip();
  console.log("Ctrl+Shift+G：", (await st()).line, JSON.stringify(s));
  check(!!s && s.text.includes("炸开") && s.confirm, "炸开之后有马后炮，最右边是确定的勾");
  await shot("weld-1-exploded.png");
  await page.click(".fstrip-last-step .fstrip-bar button:not(.fstrip-dismiss):not(.fstrip-more), .fstrip-last-step .fstrip-bar input[type=checkbox]");
  await page.waitForTimeout(300);
  s = await strip();
  console.log("开了自动焊接：", (await st()).line, JSON.stringify(s));
  check(!!s && /焊掉了 \d+ 个点/.test(s.note ?? ""), `马后炮上写出焊掉了几个点：${s?.note}`);
  await shot("weld-2-welded.png");
  await page.click(".fstrip-last-step .fstrip-dismiss");
  await page.waitForTimeout(200);
  check((await strip()) === null, "点了确定：马后炮收起");
} finally { await close(); }
