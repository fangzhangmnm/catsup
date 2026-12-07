// scripts/probe-merge-into-weld-shot.mjs —— 无头看：方块的正面做成组件 A、右面做成组件 B → Shift 点 A 加选 → 光标在 A 上按 Ctrl+J（合并进这个）
//   → 马后炮开「自动焊接」（和炸开同一份 src/user-space/tools/auto-weld.ts），写出焊掉了几个点（两张面共一条边 = 2 个点）。
// created 2026-12-07 by Claude Opus 5.5。用法：node scripts/probe-merge-into-weld-shot.mjs <输出文件夹>
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-merge-into-weld-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const strip = () => page.evaluate(() => { const e = document.querySelector(".fstrip-last-step"); return !e || e.hidden ? null : { text: e.textContent.trim(), note: e.querySelector(".fstrip-note")?.textContent ?? null }; });
const wait = () => page.waitForTimeout(300);
try {
  const front = [440, 300], right = [600, 270];
  await page.mouse.click(...front); await wait();
  await page.keyboard.press("Control+g"); await wait();
  console.log("正面 Ctrl+G：", (await st()).line);
  await page.mouse.click(...right); await wait();
  await page.keyboard.press("Control+g"); await wait();
  console.log("右面 Ctrl+G：", (await st()).line);
  await page.keyboard.down("Shift"); await page.mouse.click(...front); await page.keyboard.up("Shift"); await wait();
  console.log("Shift 点正面：", (await st()).line);
  await page.keyboard.press("Control+j"); await wait();
  let s = await strip();
  console.log("Ctrl+J：", (await st()).line, JSON.stringify(s));
  check(!!s && s.text.includes("合并进这个") && s.text.includes("自动焊接"), "合并进这个之后有马后炮，上面有自动焊接");
  await shot("merge-1-merged.png");
  await page.click(".fstrip-last-step .fstrip-bar button:not(.fstrip-dismiss):not(.fstrip-more), .fstrip-last-step .fstrip-bar input[type=checkbox]"); await wait();
  s = await strip();
  console.log("开了自动焊接：", (await st()).line, JSON.stringify(s));
  check(s?.note === "焊掉了 2 个点", `马后炮上写出焊掉了几个点：${s?.note}`);
  await shot("merge-2-welded.png");
} finally { await close(); }
