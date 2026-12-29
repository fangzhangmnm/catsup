// scripts/itch-fixture.mjs —— itch 版的无头夹具：本机两个端口装成「被 itch 的页面跨站套着」。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书第 4 节第 9 项；样板 = 写歌仓 tools/itch-fixture.mjs。
//   外页 http://localhost:P1/ 用 iframe 套 http://127.0.0.1:P2/index.html（= scripts/pack-itch.mjs 打出来的 .itch-build/site）。
//   核：部署标记、被套着、开局说官网在哪、改一笔、存 = 下载（文件是 .catsup）、存了之后不算改过、浏览器里存的名字全带自家前缀、没注册离线壳、没往外网发请求；
//   加密的一份：导出、换空白浏览器在框里打开、口令错、内容一样（首发工单第 2 刀）；
//   改过没存关页时浏览器的挽留框弹不弹，如实记（对照：同一个包不套着直接开）。
// 用法：node scripts/pack-itch.mjs [--fresh] && node scripts/itch-fixture.mjs [--site=.itch-build/site]
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { loadPlaywright, LAUNCH, PREFIX, tally, ready, notices, storageNames, editOnce, saveState, hide, repo, sealedRoundTrip } from "./deploy-fixture-kit.mjs";

const SITE = resolve(repo, process.argv.find((a) => a.startsWith("--site="))?.slice(7) ?? ".itch-build/site");
const MIME = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const inner = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname), file = join(SITE, p.endsWith("/") ? `${p}index.html` : p);
  try { if (!file.startsWith(SITE) || !(await stat(file)).isFile()) throw 0; res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" }); res.end(await readFile(file)); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => inner.listen(0, "127.0.0.1", ok));
const P2 = inner.address().port;
const outer = http.createServer((_q, res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset="utf-8"><title>itch 外页（夹具）</title><body style="margin:0"><iframe id="game" src="http://127.0.0.1:${P2}/index.html" style="width:1200px;height:800px;border:0" allow="fullscreen *; web-share"></iframe></body>`); });
await new Promise((ok) => outer.listen(0, "localhost", ok));
const P1 = outer.address().port;

const { chromium } = loadPlaywright();
const t = tally("itch-fixture");
const browser = await chromium.launch(LAUNCH);
try {
  const ctx = await browser.newContext({ locale: "zh-CN", acceptDownloads: true, viewport: { width: 1240, height: 840 } });
  const net = []; ctx.on("request", (r) => net.push(r.url()));
  await ctx.route((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u.href) && !/^(data|blob):/.test(u.href), (r) => r.abort());
  const frameOf = async (page) => { for (let i = 0; i < 100; i++) { const f = page.frames().find((x) => x.url().includes(`127.0.0.1:${P2}`)); if (f) return f; await page.waitForTimeout(100); } throw new Error("框没出来"); };
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`http://localhost:${P1}/`);
  const f = await frameOf(page); await ready(f);
  console.log(`[itch-fixture] 外页 localhost:${P1} 套 127.0.0.1:${P2}（${SITE}）`);

  const env = await f.evaluate(() => ({ marker: document.querySelector('meta[name="deployment"]')?.getAttribute("content"), embedded: (() => { try { return window.self !== window.top; } catch { return true; } })() }));
  t.check("index.html 烤了 itch 标记", env.marker === "itch", String(env.marker));
  t.check("被跨站套着", env.embedded === true);

  const n = await notices(f), hint = n.find((x) => x.text.includes("itch"));
  t.check("开局说一句官网在哪，带「去官网」", !!hint && hint.text.includes("catsup.weebpaint.com") && hint.buttons.includes("去官网"), hint?.text ?? "没找到");
  t.check("没说「存不住东西」", !n.some((x) => x.text.includes("存不住")));

  await editOnce(page, f);
  t.check("改了一笔，保存钮显示改过没存", (await saveState(f)) === "dirty", String(await saveState(f)));

  // 存 = 下载（被套着 = 没有系统的保存框）
  const dl = page.waitForEvent("download", { timeout: 15000 }).then((d) => d.suggestedFilename(), () => null);
  await page.keyboard.press("Control+s");
  await f.locator("button", { hasText: /^下载$/ }).first().click({ timeout: 10000 }).catch((e) => errs.push(`下载的面板没出来：${e.message.split("\n")[0]}`));
  const fname = await dl;
  t.check("存 = 下载一份 .catsup", !!fname && fname.endsWith(".catsup"), fname ?? "没下载");
  await page.waitForTimeout(400);
  t.check("下载之后不算改过没存", (await saveState(f)) !== "dirty", String(await saveState(f)));

  // 再改一笔、让崩溃影子拍一帧，看浏览器里存的名字
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await hide(f); await page.waitForTimeout(1500);
  const s = await storageNames(f);
  const foreign = [...s.keys, ...s.dbs, ...s.locks, ...s.caches].filter((x) => !String(x).startsWith(PREFIX));
  t.check("浏览器里存的名字全带自家前缀（本机键值、IndexedDB、锁、缓存）", foreign.length === 0, `键 ${s.keys.length} · 库 ${JSON.stringify(s.dbs)} · 锁 ${s.locks.length} · 缓存 ${s.caches.length}${foreign.length ? ` · 不带前缀的：${foreign.join("、")}` : ""}`);
  t.check("崩溃影子的库在（被套着也存得住）", s.dbs.includes(`${PREFIX}.crash`));
  t.check("没注册离线壳", s.sw === 0, `${s.sw} 个`);

  // 加密的一份（7-Zip 是包里自带的）
  await sealedRoundTrip(t, async () => { const c = await browser.newContext({ locale: "zh-CN", acceptDownloads: true, viewport: { width: 1240, height: 840 } });
    c.on("request", (r) => net.push(r.url())); const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.goto(`http://localhost:${P1}/`); const fr = await frameOf(p); await ready(fr); await p.waitForTimeout(500); return { page: p, f: fr, close: () => c.close() }; });

  // 改过没存关页：挽留框弹不弹（如实记）
  const dirty = (await saveState(f)) === "dirty";
  const dialogs = []; page.on("dialog", (d) => { dialogs.push(d.type()); void d.dismiss(); });
  await page.close({ runBeforeUnload: true }); await new Promise((r) => setTimeout(r, 1500));
  t.note(`改过没存（${dirty ? "是" : "否"}）时关外页：浏览器的挽留框（跨站的框里）`, dialogs.includes("beforeunload") ? "弹了" : "没弹");
  const top = await ctx.newPage(); const topDialogs = []; top.on("dialog", (d) => { topDialogs.push(d.type()); void d.dismiss(); });
  await top.goto(`http://127.0.0.1:${P2}/index.html`); await ready(top); await editOnce(top, top);
  await top.close({ runBeforeUnload: true }); await new Promise((r) => setTimeout(r, 1500));
  t.note("对照：同一个包不套着直接开、改过没存时关页", topDialogs.includes("beforeunload") ? "弹了" : "没弹");

  const external = [...new Set(net.filter((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u) && !/^(data|blob):/.test(u)).map((u) => new URL(u).host))];
  t.check("没往外网发请求", external.length === 0, external.join("、"));
  t.check("页面没报错", errs.length === 0, errs.slice(0, 3).join(" | "));
} finally { await browser.close(); inner.close(); outer.close(); }
t.done();
