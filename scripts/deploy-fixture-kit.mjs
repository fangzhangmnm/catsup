// scripts/deploy-fixture-kit.mjs —— itch 夹具和备用版烟测共用的小函数：借无头浏览器、记结果、读页面上看得见的东西。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。浏览器一律无头（家规）。playwright 借兄弟仓画画的那一份。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function loadPlaywright() {
  try { return createRequire(path.join(repo, "package.json"))("playwright"); } catch { /* 往上找兄弟仓 */ }
  for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) { const wp = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(wp)) return createRequire(wp)("playwright"); }
  throw new Error("找不到 playwright");
}
export { LAUNCH } from "./headless-launch.mjs";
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

// ---- 加密的一份（首发工单第 2 刀，2026-12-28 Claude Code）：全走界面，不碰内部 ----
const sheet = (f) => f.locator("#sheet:not([hidden])");
async function answer(f, pw) { await sheet(f).locator("#sheetInput").fill(pw); await sheet(f).locator("#sheetConfirm").click(); }
/** ☰ 里点一项（child = 它展开的子菜单里的一项）。 */
export async function menuPick(f, label, child) {
  await f.locator("#btnMenu").click();
  await f.locator(".popup-menu .menu-label", { hasText: label }).first().click({ timeout: 5000 });
  if (child) await f.locator(".popup-menu .menu-label", { hasText: child }).last().click({ timeout: 5000 });
}
/** 把方块全选、按 G 挪一段：方块还在，和新文档不一样（删光的一份看不出内容对不对）。 */
export async function moveCube(page, f) {
  const box = await f.locator("#board").boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.click(x, y); await page.keyboard.press("a"); await page.keyboard.press("g");
  await page.mouse.move(x + 40, y + 10); await page.mouse.move(x + 120, y + 30); await page.mouse.click(x + 120, y + 30); await page.waitForTimeout(300);
}
/** 导出一份副本。form = 开着的是加密的一份时面板上选哪个（"加密的副本"、"明文的副本"）。交回 { name, bytes }。 */
export async function exportCopy(page, f, form = null) {
  const dl = page.waitForEvent("download", { timeout: 30000 });
  await menuPick(f, "导出…", "一份副本");
  if (form) await sheet(f).locator("button", { hasText: form }).click({ timeout: 10000 });
  const d = await dl, chunks = []; for await (const c of await d.createReadStream()) chunks.push(c);
  return { name: d.suggestedFilename(), bytes: Buffer.concat(chunks) };
}
/** 开着的这一份加密（设新口令、再输一遍）。 */
export async function seal(f, pw) {
  await menuPick(f, "加密保护");
  await sheet(f).waitFor({ timeout: 10000 }); await answer(f, pw);
  await f.waitForFunction(() => document.getElementById("sheetTitle").textContent === "再输一遍"); await answer(f, pw);
  await f.waitForFunction(() => /加密了/.test(document.body.innerText), null, { timeout: 15000 });
}
/** 选文件打开一份加密的，依次输 pws。交回每次输完之后：面板还在 = 面板上的话；没了 = 界面上「打开了 / 没做成」的那一句。 */
export async function openSealed(page, f, file, pws) {
  const fc = page.waitForEvent("filechooser", { timeout: 10000 });
  await menuPick(f, "打开…"); await (await fc).setFiles({ name: file.name, mimeType: "application/zip", buffer: file.bytes });
  const after = [];
  for (const pw of pws) {
    await sheet(f).waitFor({ timeout: 15000 }); await answer(f, pw);
    after.push(await (await f.waitForFunction(() => {
      if (!document.getElementById("sheet").hidden) return document.getElementById("sheetMessage").textContent;
      return document.body.innerText.split("\n").find((l) => /打开了 |没做成|没打开/.test(l)) ?? null;
    }, null, { timeout: 30000 })).jsonValue());
  }
  return after;
}
/** 一个 .catsup 包里每个条目的内容哈希（清单里带时间的那一份不算），排好的一串：两份内容一样 = 两串一样。 */
export function packageContents(bytes) {
  const dir = mkdtempSync(path.join(tmpdir(), "catsup-pack-")), out = [];
  try {
    writeFileSync(path.join(dir, "x.zip"), bytes); execFileSync("unzip", ["-qq", "x.zip", "-d", "x"], { cwd: dir });
    const walk = (d) => { for (const n of readdirSync(path.join(dir, d))) { const r = path.join(d, n); if (statSync(path.join(dir, r)).isDirectory()) walk(r); else out.push(`${r.slice(2)} ${createHash("sha256").update(readFileSync(path.join(dir, r))).digest("hex")}`); } };
    walk("x");
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return out.sort();
}
/** 加密那一整段：fresh() = 开一个空白浏览器、交回 { page, f, close }。交回加密的那一份和它的口令。 */
export async function sealedRoundTrip(t, fresh) {
  const pw = "猫猫 口令 1";
  const a = await fresh(); await moveCube(a.page, a.f);
  const plain = await exportCopy(a.page, a.f);
  await seal(a.f, pw); const sealed = await exportCopy(a.page, a.f, "加密的副本"); await a.close();
  t.check("加密之后导出的副本是 .catsup.zip，里面没有明文", sealed.name.endsWith(".catsup.zip") && !packageContents(sealed.bytes).some((x) => x.includes("json")), `${sealed.name} · ${sealed.bytes.length} 字节`);
  const b = await fresh(), said = await openSealed(b.page, b.f, sealed, ["不对的口令", pw]);
  t.check("换空白浏览器打开：口令错时说口令不对、接着问", /口令不对/.test(said[0]), said[0]);
  t.check("口令对了就打开", /打开了 /.test(said[1]), said[1]);
  const back = await exportCopy(b.page, b.f, "明文的副本"); await b.close();
  const want = packageContents(plain.bytes), got = packageContents(back.bytes), diff = want.filter((x) => !got.includes(x)).map((x) => x.split(" ")[0]);
  t.check("打开之后导出明文的副本，内容和加密之前一样", want.length === got.length && diff.length === 0, diff.length ? `不一样的：${diff.join("、")}` : `${want.length} 个条目`);
  return { sealed, pw };
}
