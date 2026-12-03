// scripts/deploy-fixture-kit.mjs —— itch 夹具和备用版烟测共用的小函数：借无头浏览器、记结果、读页面上看得见的东西。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。浏览器一律无头（家规）。playwright 借兄弟仓画画的那一份。
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function loadPlaywright() {
  try { return createRequire(path.join(repo, "package.json"))("playwright"); } catch { /* 往上找兄弟仓 */ }
  for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) { const wp = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(wp)) return createRequire(wp)("playwright"); }
  throw new Error("找不到 playwright");
}
export const LAUNCH = { headless: true, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };
export const PREFIX = "catsup-7c1f0d2e9a4b6c58";

export function tally(name) {
  const results = [];
  return {
    check(what, ok, detail = "") { results.push(ok); console.log(`  ${ok ? "✓" : "✗"} ${what}${detail ? ` —— ${detail}` : ""}`); },
    note(what, detail) { results.push(null); console.log(`  · ${what} —— ${detail}`); },
    done() { const bad = results.filter((r) => r === false).length; console.log(`\n[${name}] ${results.filter((r) => r === true).length} 过 · ${bad} 红 · ${results.filter((r) => r === null).length} 条如实记`); process.exit(bad ? 1 : 0); },
  };
}
/** 页面（或者框）起来了 = 工具栏亮了一格。 */
export const ready = (f) => f.waitForSelector("#toolbar .tb-btn.active", { timeout: 20000 });
export const notices = (f) => f.evaluate(() => [...document.querySelectorAll("#noticeStack .toast")].map((e) => ({ text: e.querySelector(".toast-text")?.textContent ?? "", buttons: [...e.querySelectorAll(".toast-btn")].map((b) => b.textContent) })));
/** 这一页的浏览器存储里有哪些名字（本机键值的键、IndexedDB 的库、拿着的锁）。 */
export const storageNames = (f) => f.evaluate(async () => ({
  keys: (() => { try { return Object.keys(localStorage); } catch { return ["<读不了>"]; } })(),
  dbs: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [],
  locks: navigator.locks ? ((await navigator.locks.query()).held ?? []).map((l) => l.name) : [],
  caches: self.caches ? await caches.keys().catch(() => []) : [],
  sw: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations().catch(() => [])).length : 0,
}));
/** 改一笔：全选、删掉（新文档里放着一个方块）。键盘事件发给 page（落在有焦点的那个框里）。 */
export async function editOnce(page, f) {
  const box = await f.locator("#board").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.press("a"); await page.keyboard.press("Delete"); await page.waitForTimeout(300);
}
export const saveState = (f) => f.evaluate(() => document.getElementById("btnSave")?.dataset.state ?? null);
/** 让页面以为自己到后台了（崩溃影子这时不等空闲就拍）。 */
export const hide = (f) => f.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
