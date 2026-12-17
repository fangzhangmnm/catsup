// experiments/20261217-recolor-prototype/run.mjs —— 打成一个自带模型的 html，再用无头浏览器拖一次、和 recolor.py 对一次。created 2026-12-17 by Claude Opus 5.5
// 用法：node experiments/20261217-recolor-prototype/run.mjs <模型文件夹> <输出文件夹> [平涂的画 [AI 试调的一版.json]]
//   模型 = user 的（~/jupyter/third-party/catsup-user-models），不进仓，所以打出来的 html 也不进仓。
import { execFileSync } from "node:child_process"; import { createRequire } from "node:module"; import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { LAUNCH, reportRenderer } from "../../scripts/headless-launch.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../.."), [, , models, out, image, tries] = process.argv; if (!out) throw new Error("用法：run.mjs <模型文件夹> <输出文件夹>");
mkdirSync(out, { recursive: true });
const main = path.dirname(execFileSync("git", ["-C", repo, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim());   // worktree 里没有 tools/，用主目录的
const js = execFileSync(path.join(main, "tools/esbuild/esbuild"), [path.join(here, "page.ts"), "--bundle", "--minify", "--format=esm", "--target=es2022"], { encoding: "utf8", maxBuffer: 1e8 });
const LIST = [{ id: "littlered", name: "小红帽", swatches: 7, file: "littlered-tpose.glb" }, { id: "bear", name: "熊", swatches: 5, file: "cursedbear-tpose.glb" }].map(({ file, ...m }) => ({ ...m, glb: readFileSync(path.join(models, file)).toString("base64") }));
if (image) LIST.unshift({ id: "drawing", name: "平涂", swatches: 0, image: readFileSync(image).toString("base64"), ...(tries ? { try: JSON.parse(readFileSync(tries, "utf8")) } : {}) });
const html = readFileSync(path.join(here, "page.html"), "utf8").replace("/*LIB*/", () => readFileSync(path.join(repo, "vendor/internal-css/workbench-elements.css"), "utf8")).replace("<!--ICONS-->", () => ["new", "trash-can"].map((i) => readFileSync(path.join(repo, "index.html"), "utf8").match(new RegExp(`<symbol id="${i}"[^]*?</symbol>`))[0]).join(""))
  .replace("/*JS*/", () => `const MODELS=${JSON.stringify(LIST)};\n${js.replaceAll("</script", "<\\/script")}`);
const file = path.join(out, "recolor.html"); writeFileSync(file, html); console.log(file, Math.round(html.length / 1024) + " KB");

{ // 公式自己的对账，不开浏览器：老公式 = 内核那一份；新公式的三份权重加起来是 1、没出界时明度不动
  const B = await import("./balance.ts"), { lab } = await import("./palette.ts"), { toLin, enc, inGamut } = await import("./gamut.ts"), { ColorBalanceKernel: K } = await import("../../src/paint/kernel/src/backend/filters/color-balance-kernel.ts"); let off = 0, sum = 0, drift = 0;
  const rnd = (n) => Math.floor(Math.random() * n); for (let i = 0; i < 4000; i++) { const c = [rnd(256), rnd(256), rnd(256)], v = Array.from({ length: 9 }, () => rnd(201) - 100), at = [.3, .6, .9], out = new Uint8ClampedArray(4);
    K.bake(new Uint8ClampedArray([...c, 255]), out, Object.fromEntries(["shR", "shG", "shB", "mR", "mG", "mB", "hiR", "hiG", "hiB"].map((k, j) => [k, v[j]])), null); toLin(...B.balancer({ v, at: null, old: true }, at)(lab(...c))).forEach((x, k) => { off = Math.max(off, Math.abs(enc(x) * 255 - out[k])); });
    sum = Math.max(sum, Math.abs(B.weights(Math.random(), at).reduce((a, x) => a + x) - 1)); const small = v.map((x) => x / 20), l = lab(...c), n = B.balancer({ v: small, at: null, old: false }, at)(l); if (c.every((x) => x > 60 && x < 190)) drift = Math.max(drift, Math.abs(n[0] - l[0])); }
  if (off > 1.5 || sum > 1e-9 || drift > 1e-9) { console.log("红 公式对账", { off, sum, drift }); process.exitCode = 1; } else console.log("过 公式对账：老公式和内核最多差", off.toFixed(2), "级；新公式权重和 = 1、明度不动"); }
let pw; for (let d = repo; !pw && d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(p)) pw = createRequire(p)("playwright"); } pw ??= createRequire(path.join(repo, "package.json"))("playwright");
const browser = await pw.chromium.launch(LAUNCH), page = await browser.newPage({ viewport: { width: 1180, height: 820 } }), errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const ok = (c, s) => { console.log(c ? "过" : "红", s); if (!c) process.exitCode = 1; }, state = () => page.evaluate(() => window.__probe.state()), shot = (n) => page.screenshot({ path: path.join(out, n + ".png") });
try {
  await page.goto("file://" + file); await page.waitForSelector(".group"); await reportRenderer(page);
  for (const { id, name } of LIST) {
    await page.click(`#models button[data-id=${id}]`); await page.waitForFunction((i) => window.__probe.state().id === i, id); const s = await state(); console.log(name, s.groups.map((g) => g.source.join("+")).join("  "));
    const t = await page.evaluate(() => { const r = window.__probe.texture(); return r.worst; }); ok(t === 0, `${name}：什么都没改 = 和原图一个字节不差`); await page.waitForTimeout(200); await shot(id + "-before");
    const g = s.groups.findIndex((x) => x.source.length > 1 && x.source.every((c) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)); return Math.max(...v) - Math.min(...v) > 20; })); if (g >= 0) { await page.locator(".group").nth(g).click();
      const box = await page.locator(".wbe-cw-hue").boundingBox(); await page.mouse.move(box.x + 4, box.y + 9); await page.mouse.down(); const seen = new Set(); for (let i = 1; i <= 8; i++) { await page.mouse.move(box.x + box.width * .06 * i, box.y + 9); await page.waitForTimeout(40); seen.add((await state()).groups[g].now.join()); } await page.mouse.up();
      const now = (await state()).groups[g]; ok(seen.size >= 7 && now.now.every((c, i) => c !== now.source[i]), `${name}：拖一个色标，整组 ${now.source.length} 个颜色一起跟着变`); await page.waitForTimeout(150); await shot(id + "-drag"); }
    if (g >= 0) { await page.click("#reset-all"); for (const d of await page.locator("details").all()) await d.evaluate((x) => { x.open = true; });
      const worst = () => page.evaluate(() => window.__probe.texture().worst); await page.locator("#axes input").first().evaluate((x) => { x.value = "80"; x.dispatchEvent(new Event("input")); }); ok(await worst() > 25, `${name}：色彩平衡的暗部拉到 80，最多动了 ${await worst()} 级`);
      await page.click("#formula [data-id=old]"); await page.click("#formula [data-id=new]"); await page.locator("#hist").scrollIntoViewIfNeeded(); await page.waitForTimeout(100); await shot(id + "-balance");
      const at = (await state()).at, hb = await page.locator("#hist").boundingBox(), hx = (x) => hb.x + 9 + x * (hb.width - 18); await page.mouse.move(hx(at[1]), hb.y + 120); await page.mouse.down(); await page.mouse.move(hx(at[1] + .04), hb.y + 120, { steps: 3 }); await page.mouse.up(); const at2 = (await state()).at; ok(at2[1] > at[1] + .02 && at2[0] === at[0] && at2[2] === at[2], `${name}：拖中间的把手 ${at.map((x) => x.toFixed(2))} → ${at2.map((x) => x.toFixed(2))}`);
      await page.click("#scope [data-id=whole]"); await page.locator("#axes input").nth(2).evaluate((x) => { x.value = "60"; x.dispatchEvent(new Event("input")); }); await page.waitForTimeout(100); await shot(id + "-whole"); await page.click("#scope [data-id=group]"); await page.click("#reset-all");
      const plot = page.locator("#curve svg, #curve canvas").first(); await page.locator("#curve [data-act=add]").click(); await page.keyboard.press("Tab"); await plot.scrollIntoViewIfNeeded(); await shot(id + "-editors");
      const key = await page.locator("#curve .wbe-ce-key").nth(1).boundingBox(); await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2); await page.mouse.down(); await page.mouse.move(key.x + key.width / 2, key.y - 30, { steps: 4 }); await page.mouse.up(); ok(await worst() > 5, `${name}：明度曲线有作用`);
      await page.click("#reset-all"); for (const d of await page.locator("details").all()) await d.evaluate((x) => { x.open = false; }); ok(await worst() === 0, `${name}：还原之后又和原图一个字节不差`); } const r = await state(); ok(r.groups.every((x) => x.now.join() === x.source.join()), `${name}：全部还原`);
    if (await page.locator("#try").isVisible()) { await page.click("#try"); await page.waitForTimeout(200); await shot(id + "-try"); const x = await page.evaluate(() => window.__probe.texture()); writeFileSync(path.join(out, id + "-try.json"), JSON.stringify({ w: x.w, h: x.h })); writeFileSync(path.join(out, id + "-try.rgba"), Buffer.from(x.rgba, "base64")); }
  }
  await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(200); await shot("portrait");
  ok(!errors.length, "页面没有报错 " + errors.join("\n"));
} finally { await browser.close(); }
