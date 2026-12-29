// scripts/local-smoke.mjs —— 备用版的无头烟测：双击打开（file:）那一份 .local-build/CatsUp/index.html。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书第 3.5 节末、第 4 节第 11 项；样板 = 写歌仓 tools/local-smoke.mjs。
//   核：页面起得来（内联的主程序过得了页面安全策略）、认成备用版、开局说官网在哪、改一笔、存 = 下载、没存就关掉再开时问要不要恢复（崩溃影子存得住）、
//       浏览器里存的名字全带自家前缀、存不住的浏览器多说一句「没测过、存不住」。
//       加密的一份：导出、换空白浏览器打开、口令错、内容一样；7-Zip 的文件少了、坏了的时候说的是它，不说口令不对（首发工单第 2 刀）。
//   没核到的：系统的保存框（无头浏览器点不了系统的框，这里把它拿掉，走下载那条路）；Safari。
// 用法：node scripts/pack-local.mjs [--fresh] && node scripts/local-smoke.mjs [--dir=.local-build/CatsUp]
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadPlaywright, LAUNCH, PREFIX, tally, ready, notices, storageNames, editOnce, saveState, hide, repo, sealedRoundTrip, openSealed } from "./deploy-fixture-kit.mjs";

const DIR = resolve(repo, process.argv.find((a) => a.startsWith("--dir="))?.slice(6) ?? ".local-build/CatsUp");
const URL_ = pathToFileURL(join(DIR, "index.html")).href;
const { chromium } = loadPlaywright();
const t = tally("local-smoke");
t.check("文件夹里没有 dist/（主程序内联在 index.html 里）", !existsSync(join(DIR, "dist")));
const browser = await chromium.launch(LAUNCH);
try {
  const ctx = await browser.newContext({ locale: "zh-CN", acceptDownloads: true, viewport: { width: 1240, height: 840 } });
  await ctx.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });   // 系统的框无头里点不了
  const net = []; ctx.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
  const errs = [];
  const open = async () => { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); await p.goto(URL_); await ready(p); await p.waitForTimeout(500); return p; };
  const page = await open();
  console.log(`[local-smoke] ${URL_}`);
  t.check("双击打开的页面起得来（工具栏亮了）", true);
  t.check("认成备用版（标记 local、协议 file:）", await page.evaluate(() => location.protocol === "file:" && document.querySelector('meta[name="deployment"]')?.getAttribute("content") === "local"));
  const n = await notices(page), hint = n.find((x) => x.text.includes("备用版"));
  t.check("开局说一句官网在哪，带「去官网」", !!hint && hint.text.includes("catsup.weebpaint.com") && hint.buttons.includes("去官网"), hint?.text ?? "没找到");
  t.check("这个浏览器存得住，没说「存不住东西」", !n.some((x) => x.text.includes("存不住")));

  await editOnce(page, page);
  t.check("改了一笔，保存钮显示改过没存", (await saveState(page)) === "dirty", String(await saveState(page)));
  const dl = page.waitForEvent("download", { timeout: 15000 }).then((d) => d.suggestedFilename(), () => null);
  await page.keyboard.press("Control+s");
  await page.locator("button", { hasText: /^下载$/ }).first().click({ timeout: 10000 }).catch((e) => errs.push(`下载的面板没出来：${e.message.split("\n")[0]}`));
  const fname = await dl;
  t.check("存 = 下载一份 .catsup", !!fname && fname.endsWith(".catsup"), fname ?? "没下载");
  await page.waitForTimeout(400);
  t.check("下载之后不算改过没存", (await saveState(page)) !== "dirty", String(await saveState(page)));

  // 再改一笔（撤销刚才的删）、到后台 → 崩溃影子拍一帧；不存就关；再开 = 问要不要恢复
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await hide(page); await page.waitForTimeout(1500);
  const s = await storageNames(page);
  const foreign = [...s.keys, ...s.dbs, ...s.locks, ...s.caches].filter((x) => !String(x).startsWith(PREFIX));
  t.check("浏览器里存的名字全带自家前缀（本机键值、IndexedDB、锁、缓存）", foreign.length === 0, `键 ${s.keys.length} · 库 ${JSON.stringify(s.dbs)} · 锁 ${s.locks.length}${foreign.length ? ` · 不带前缀的：${foreign.join("、")}` : ""}`);
  await page.close({ runBeforeUnload: false });
  const again = await open();
  const left = (await notices(again)).find((x) => x.buttons.includes("恢复"));
  t.check("没存就关掉，再开时问要不要恢复（崩溃影子存得住）", !!left, left?.text ?? "没问");
  await again.close({ runBeforeUnload: false });

  // 存不住的浏览器（装成读本机键值就抛错，双击打开的 Safari 是这样）
  const ctx2 = await browser.newContext({ locale: "zh-CN", viewport: { width: 1240, height: 840 } });
  await ctx2.addInitScript(() => { Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } }); });
  const p2 = await ctx2.newPage(); p2.on("pageerror", (e) => errs.push(e.message)); await p2.goto(URL_); await ready(p2); await p2.waitForTimeout(500);
  const off = (await notices(p2)).find((x) => x.text.includes("存不住"));
  t.check("存不住的浏览器：页面照样起来，说一句「没测过、存不住」，带「报告问题」", !!off && off.text.includes("没测过") && off.buttons.includes("报告问题"), off?.text ?? "没说");
  await ctx2.close();

  // 加密的一份（7-Zip 从旁边的 .data.js 载）
  const fresh = async () => { const c = await browser.newContext({ locale: "zh-CN", acceptDownloads: true, viewport: { width: 1240, height: 840 } });
    await c.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    c.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.goto(URL_); await ready(p); await p.waitForTimeout(500); return { page: p, f: p, close: () => c.close() }; };
  const { sealed, pw } = await sealedRoundTrip(t, fresh);
  const data = join(DIR, "vendor/7z-wasm/7zz.wasm.data.js"), good = readFileSync(data, "utf8");
  try {
    renameSync(data, `${data}.away`);
    let x = await fresh(), s1 = (await openSealed(x.page, x.f, sealed, [pw]))[0]; await x.close();
    t.check("7-Zip 的文件少了：说的是 7-Zip，不说口令不对", /7-Zip/.test(s1) && !/口令不对/.test(s1), s1);
    writeFileSync(data, good.replace(/A(?=[^A]*$)/, "B"));
    x = await fresh(); const s2 = (await openSealed(x.page, x.f, sealed, [pw]))[0]; await x.close();
    t.check("7-Zip 的文件坏了一个字节：哈希对不上，不拿它解", /哈希对不上/.test(s2), s2);
  } finally { writeFileSync(data, good); rmSync(`${data}.away`, { force: true }); }

  t.check("没往外网发请求", net.length === 0, [...new Set(net)].slice(0, 3).join("、"));
  t.check("页面没报错（页面安全策略没拦主程序）", errs.length === 0, errs.slice(0, 3).join(" | "));
} finally { await browser.close(); }
t.done();
