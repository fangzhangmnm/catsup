// test/probes/probe-sealed-cover.mjs —— 图库卡片上加密模型的封面，整个 app 走一遍（headless）。created 2026-12-11 by Claude Opus 5.5
//   起因：user 12-11「0.23.7还是看不见，我旧加密文件已经重新保存过了」「记得缩略图不应该明文落盘哦」。查出拍缩略图那一下按两倍拍一直失败（渲染引擎截图口的 viewport 单位和叫的人不一致），
//   存进去的包里没有缩略图，加密时封面那一格也就空着。
//   走法：假选夹（OPFS 子目录，照 probe-gallery-menu）→ 改一笔存进图库 → ☰ 加密保护（设口令两遍）→ 再改、^S → 开图库：卡片上要有图；
//   再扫一遍文件夹和本机所有 IndexedDB：不许有明文的 JPEG（缩略图只以密文落盘）。
// 用法：python3 -m http.server 8765（仓根，先 bash scripts/build.sh）后 `node test/probes/probe-sealed-cover.mjs [url] [截图文件夹]`（≈ 30 s）。
import { createRequire } from "node:module";
const { chromium } = createRequire("/home/fangzhangmnm/jupyter/20260601 PWAProjects/20260524 WeebPaint/package.json")("playwright");
const OUT = process.argv[3] ?? (await import("node:os")).tmpdir();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const FAKE_FSA = (folder) => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
  const P = globalThis.FileSystemHandle?.prototype; if (P) { P.queryPermission = async () => "granted"; P.requestPermission = async () => "granted"; } };
const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
await ctx.addInitScript(FAKE_FSA, "enc-thumbs");
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
page.on("console", (m) => { const t = m.text(); if (/peek|thumb|cover|decrypt|encrypt|缩略图/i.test(t) || m.type() === "error") console.log("console." + m.type(), t.slice(0, 300)); });
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const menuItems = () => page.evaluate(() => [...document.querySelectorAll(".menu-item, .popup-menu .menu-item")].filter(e => e.offsetParent).map(e => e.textContent.trim().slice(0, 24)));
await page.goto((process.argv[2] ?? "http://127.0.0.1:8765/"), { waitUntil: "load" }); await page.waitForTimeout(2500);
await page.click("#btnMenu"); await page.waitForTimeout(200);
console.log("menu:", JSON.stringify(await menuItems()));
await page.click(".menu-item:has-text('图库')"); await page.waitForTimeout(600);
{ const nav = page.waitForEvent("load"); await page.click("#galleryPickFolder"); await nav; await page.waitForTimeout(2500); }
console.log("gallery open after reload:", await page.evaluate(() => !document.getElementById("galleryFull").hidden));
if (await page.evaluate(() => !document.getElementById("galleryFull").hidden)) { await page.click("#galleryClose").catch(async () => { await page.keyboard.press("Escape"); }); await page.waitForTimeout(400); }
await page.mouse.click(550, 300); await page.waitForTimeout(200); await page.keyboard.press("Delete"); await page.waitForTimeout(3000);
await shot("b-edited");
console.log("save btn:", await page.evaluate(() => document.getElementById("btnSave").title));
await page.click("#btnMenu"); await page.waitForTimeout(200);
console.log("menu:", JSON.stringify(await menuItems()));
await page.click(".menu-item:has-text('加密保护')"); await page.waitForTimeout(600);
await shot("d-encrypt-sheet");
console.log("sheet:", await page.evaluate(() => { const v = [...document.querySelectorAll("dialog[open], .sheet, #sheet, form")].filter(e => e.offsetParent || e.open); return v.map(e => (e.id || e.className) + ": " + e.innerText.slice(0, 160).replace(/\n/g, " / ")).join(" || "); }));
for (let i = 0; i < 3; i++) {
  const open = await page.evaluate(() => { const s = document.getElementById("sheet"); return !!s && !s.hidden && !!document.getElementById("sheetInput")?.offsetParent; });
  if (!open) break;
  console.log("sheet", i, await page.evaluate(() => document.getElementById("sheet").innerText.slice(0, 40).replace(/\n/g, " ")));
  await page.fill("#sheetInput", "pw-1234-abcd"); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
}
await page.waitForTimeout(2000);
await shot("e-after-encrypt");
console.log("save btn:", await page.evaluate(() => document.getElementById("btnSave").title));
await page.mouse.click(550, 600); await page.waitForTimeout(100);
await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
await page.keyboard.press("Control+s"); await page.waitForTimeout(3000);
console.log("save btn after ^S:", await page.evaluate(() => document.getElementById("btnSave").title));
await page.click("#btnMenu"); await page.waitForTimeout(200);
await page.click(".menu-item:has-text('图库')"); await page.waitForTimeout(3000);
await shot("f-gallery");
const cards = await page.evaluate(() => [...document.querySelectorAll("#galleryMount img")].map(i => i.naturalWidth));
console.log("cards:", JSON.stringify(cards));
if (!cards.some((w) => w > 0)) { console.error("✗ 加密的模型卡片上没有图"); process.exitCode = 1; } else console.log("✓ 加密的模型卡片上有图");
const disk = await page.evaluate(async () => {
  const out = { folder: [], idb: [] };
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("enc-thumbs");
  const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === "directory") await walk(h, pre + n + "/"); else { const f = await h.getFile(); const u = new Uint8Array(await f.arrayBuffer()); let jpeg = 0; for (let i = 0; i + 2 < u.length; i++) if (u[i] === 0xff && u[i + 1] === 0xd8 && u[i + 2] === 0xff) jpeg++; out.folder.push(pre + n + " " + f.size + "B plainJPEGmarkers=" + jpeg); } } };
  await walk(dir, "");
  for (const info of await indexedDB.databases()) {
    const db = await new Promise((r, j) => { const q = indexedDB.open(info.name); q.onsuccess = () => r(q.result); q.onerror = j; });
    for (const st of db.objectStoreNames) {
      const all = await new Promise((r) => { const q = db.transaction(st).objectStore(st).getAll(); q.onsuccess = () => r(q.result); q.onerror = () => r([]); });
      let blobs = 0, jpegBlobs = 0;
      for (const v of all) { const seen = []; const scan = async (x, d) => { if (d > 4 || x == null) return; if (x instanceof Blob) { blobs++; const u = new Uint8Array(await x.arrayBuffer()); for (let i = 0; i + 2 < Math.min(u.length, 1 << 22); i++) if (u[i] === 0xff && u[i + 1] === 0xd8 && u[i + 2] === 0xff) { jpegBlobs++; break; } } else if (x instanceof Uint8Array || x instanceof ArrayBuffer) { const u = new Uint8Array(x); blobs++; for (let i = 0; i + 2 < Math.min(u.length, 1 << 22); i++) if (u[i] === 0xff && u[i + 1] === 0xd8 && u[i + 2] === 0xff) { jpegBlobs++; break; } } else if (typeof x === "object") for (const k of Object.keys(x)) await scan(x[k], d + 1); }; await scan(v, 0); }
      out.idb.push(info.name + "/" + st + " rows=" + all.length + " binaries=" + blobs + " withPlainJPEG=" + jpegBlobs);
    }
    db.close();
  }
  return out;
});
console.log("disk:", JSON.stringify(disk, null, 1));
if ([...disk.folder, ...disk.idb].some((l) => /(plainJPEGmarkers|withPlainJPEG)=[1-9]/.test(l))) { console.error("✗ 有明文的 JPEG 落盘"); process.exitCode = 1; } else console.log("✓ 没有明文的 JPEG 落盘");
await b.close();
