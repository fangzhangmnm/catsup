// experiments/20261217-recolor-prototype/run.mjs —— 打成一个自带模型的 html，再用无头浏览器拖一次、和 recolor.py 对一次。created 2026-12-17 by Claude Opus 5.5
// 用法：node experiments/20261217-recolor-prototype/run.mjs <模型文件夹> <输出文件夹> [--build-only]
//   模型 = user 的（~/jupyter/third-party/catsup-user-models），不进仓，所以打出来的 html 也不进仓。
import { execFileSync } from "node:child_process"; import { createRequire } from "node:module"; import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { LAUNCH, reportRenderer } from "../../scripts/headless-launch.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../.."), [, , models, out, only] = process.argv; if (!out) throw new Error("用法：run.mjs <模型文件夹> <输出文件夹>");
mkdirSync(out, { recursive: true });
const main = path.dirname(execFileSync("git", ["-C", repo, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim());   // worktree 里没有 tools/，用主目录的
const js = execFileSync(path.join(main, "tools/esbuild/esbuild"), [path.join(here, "page.ts"), "--bundle", "--minify", "--format=esm", "--target=es2022"], { encoding: "utf8", maxBuffer: 1e8 });
const LIST = [{ id: "littlered", name: "小红帽", swatches: 7, file: "littlered-tpose.glb" }, { id: "bear", name: "熊", swatches: 5, file: "cursedbear-tpose.glb" }].map(({ file, ...m }) => ({ ...m, glb: readFileSync(path.join(models, file)).toString("base64") }));
const html = readFileSync(path.join(here, "page.html"), "utf8").replace("/*LIB*/", () => readFileSync(path.join(repo, "vendor/internal-css/workbench-elements.css"), "utf8")).replace("/*JS*/", () => `const MODELS=${JSON.stringify(LIST)};\n${js.replaceAll("</script", "<\\/script")}`);
const file = path.join(out, "recolor.html"); writeFileSync(file, html); console.log(file, Math.round(html.length / 1024) + " KB"); if (only) process.exit(0);

let pw; for (let d = repo; !pw && d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(p)) pw = createRequire(p)("playwright"); } pw ??= createRequire(path.join(repo, "package.json"))("playwright");
const browser = await pw.chromium.launch(LAUNCH), page = await browser.newPage({ viewport: { width: 1180, height: 820 } }), errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const ok = (c, s) => { console.log(c ? "过" : "红", s); if (!c) process.exitCode = 1; }, state = () => page.evaluate(() => window.__probe.state()), shot = (n) => page.screenshot({ path: path.join(out, n + ".png") });
try {
  await page.goto("file://" + file); await page.waitForSelector(".swatch"); await reportRenderer(page);
  for (const [name, id, edit] of [["小红帽", "littlered", { 2: "#3f6fc4" }], ["熊", "bear", { 0: "#9a4a25" }]]) {
    await page.click(`#models button[data-id=${id}]`); await page.waitForFunction((i) => window.__probe.state().id === i, id); const s = await state(); console.log(name, s.from.join(" "));
    const t = await page.evaluate((e) => window.__probe.texture(e), edit); writeFileSync(path.join(out, id + ".json"), JSON.stringify({ ...t, edit, from: s.from }));
    await page.waitForTimeout(200); await shot(id + "-before");
    const box = await page.locator(".wbe-cw-hue").boundingBox(); await page.locator(".swatch").nth(id === "bear" ? 0 : 2).click(); const before = await state();
    await page.mouse.move(box.x + 4, box.y + 9); await page.mouse.down(); const seen = new Set(); for (let i = 1; i <= 10; i++) { await page.mouse.move(box.x + box.width * .06 * i, box.y + 9); await page.waitForTimeout(40); seen.add((await state()).colors[before.picked]); } await page.mouse.up();
    ok(seen.size >= 9, `${name}：拖色相条，手没松颜色就在变（${seen.size} 个不同的颜色）`); await page.waitForTimeout(150); await shot(id + "-lit"); await page.click("#shading button[data-id=flat]"); await page.waitForTimeout(150); await shot(id + "-flat"); await page.click("#shading button[data-id=lit]");
    const a = (await state()).picked; await page.mouse.click(440, 300); console.log("  点模型：色块", a, "→", (await state()).picked);
    await page.click("#reset-all"); const r = await state(); ok(r.colors.join() === r.from.join(), `${name}：全部还原`);
  }
  await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(200); await shot("portrait");
  ok(!errors.length, "页面没有报错 " + errors.join("\n"));
} finally { await browser.close(); }
// 对拍：同一张图、同一种改法，recolor.py 算一遍，和网页显卡上换出来的逐个 texel 比
console.log(execFileSync("python3", ["-c", `
import sys,json,numpy as np
sys.argv=[sys.argv[0],".",*sys.argv[1:]]; sys.path.insert(0,sys.argv[2]); import recolor as R
for n in ("littlered","bear"):
    d=json.load(open(f"{sys.argv[3]}/{n}.json")); im=np.array(d["src"],float).reshape(d["h"],d["w"],4); m=im[...,3]>0; g=R.groups(R.lab(im[m,:3]),len(d["from"]))
    o=np.array(R.recolor(im,m,g,{int(k):v[1:] for k,v in d["edit"].items()})).astype(int)[m,:3]; w=np.array(d["out"]).reshape(d["h"],d["w"],4)[m,:3]; e=abs(o-w)
    print(n,"python",["#"+h for h in R.hexs(g[0])],"差：最大",e.max(),"平均",round(float(e.mean()),4))
`, path.join(repo, "experiments/20261215-recolor"), out], { encoding: "utf8" }));
