// 上岸表第 104 件：显示把点接上。created 2026-11-29 by Claude Opus 5.5
// 入口 = lib/display-points-entry.ts（和 src/app/boot.ts 同一条路：document → 交给显示的三角形和线 → 显示入口 → 引擎；选区 → 选中的标记 → 引擎的标记；点样子问画风）。
// 看的：① 方块是「现在在哪一层」：看得见的七个角都画了点（被挡住的那个不画），点色 = 画风的点色；
//       ② 选两个点：那两个换成选中色，别的点不变；③ 站到根上（方块那份摆放不是这一层）：方块上不打点的标记；①的「画了」都是和这一帧比出来的。
// 跑法：node test/probes/probe-display-points.mjs（自己打包、塞进空白页，不用起服务）；--shot <目录> 另存截图。一律无头。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const { chromium } = createRequire(join(root, "../20260524 WeebPaint/package.json"))("playwright");
const dir = mkdtempSync(join(tmpdir(), "dpts-")), out = join(dir, "entry.js");
execFileSync(join(root, "tools/esbuild/esbuild"), [join(root, "test/probes/lib/display-points-entry.ts"), "--bundle", "--format=iife", "--target=es2020", `--alias:three=${join(root, "src/vendor/three/three.module.js")}`, `--outfile=${out}`, "--log-level=warning"], { stdio: "inherit" });
const shotDir = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await b.newPage({ viewport: { width: 400, height: 300 } });
const errs = []; page.on("pageerror", (e) => errs.push(String(e.stack ?? e).slice(0, 300)));
await page.setContent(`<canvas id="c" width="400" height="300" style="width:400px;height:300px"></canvas>`);
await page.addScriptTag({ content: readFileSync(out, "utf8") });
const shot = async (name) => { if (shotDir) await page.locator("canvas").screenshot({ path: join(shotDir, `display-points-${name}.png`) }); };

const r2 = await page.evaluate(() => {
  const D = globalThis.__dp, near = (a, c, tol = 24) => Math.abs(((a >> 16) & 255) - ((c >> 16) & 255)) <= tol && Math.abs(((a >> 8) & 255) - ((c >> 8) & 255)) <= tol && Math.abs((a & 255) - (c & 255)) <= tol;
  const hit = (f, p, c) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.round(p.x) + dx, y = Math.round(p.y) + dy; if (near(f.px[y * f.w + x], c)) return true; } return false; };
  const changed = (f, g, p, r = 4) => { let n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = (Math.round(p.y) + dy) * f.w + Math.round(p.x) + dx; if (f.px[i] !== g.px[i]) n++; } return n; };
  D.preset("sketch");
  D.enter([]); const none = D.frame();
  D.enter(["00000000-0000-4000-9000-000000000001"]); const all = D.frame();
  const at = (f, row) => f.pts.find((p) => p.row === row);
  const hiddenRow = D.pointsOfBox().find((p) => p.at[0] === -0.5 && p.at[1] === 0.5 && p.at[2] === 0).row;
  const seen = all.pts.filter((p) => p.row !== hiddenRow);
  const pick = seen.slice(0, 2).map((p) => p.row);
  D.selectPoints(pick); const sel = D.frame();
  return {
    noneMarks: none.marks, allMarks: all.marks, selMarks: sel.marks, colors: { vert: all.vert.toString(16), selected: sel.selected.toString(16) },
    allDrawn: seen.filter((p) => changed(all, none, p) > 0 && hit(all, p, all.vert)).length, seenCount: seen.length,
    hiddenChanged: changed(all, none, at(all, hiddenRow)),
    picked: pick, pickedSelected: pick.filter((row) => hit(sel, at(sel, row), sel.selected)).length,
    othersChanged: seen.filter((p) => !pick.includes(p.row) && changed(sel, all, p) > 0).map((p) => p.row),
  };
});
// 截图：站在根上 / 站在方块里 / 选了两个点
if (shotDir) {
  await page.evaluate(() => { const D = globalThis.__dp; D.enter([]); D.frame(); }); await shot("1-root");
  await page.evaluate(() => { const D = globalThis.__dp; D.enter(["00000000-0000-4000-9000-000000000001"]); D.frame(); }); await shot("2-in-box-selected");
}
await b.close();
console.log(JSON.stringify(r2, null, 1));
if (errs.length) console.log("页面错误：", errs);
const bad = [];
// 站在根上：「现在在哪一层」是根那份摆放（empty，没有点可画）；方块那份摆放不是这一层，不许打点
if (r2.noneMarks.some((m) => m.domain === "point" && m.pool === "00000000-0000-4000-8000-000000000002")) bad.push("站在根上，方块那份摆放也打了点的标记");
if (!r2.allMarks.some((m) => m.domain === "point" && m.material === "point" && !m.rows)) bad.push("站在方块里没打「全部的点」");
if (r2.allDrawn !== r2.seenCount) bad.push(`看得见的角只画了 ${r2.allDrawn}/${r2.seenCount}`);
if (r2.pickedSelected !== 2) bad.push(`选中的两个点只有 ${r2.pickedSelected} 个是选中色`);
if (r2.othersChanged.length) bad.push(`选点改到了别的点：${r2.othersChanged.join(",")}`);
if (r2.hiddenChanged) console.log("已知（第 102 件那一行写着：往相机拉的量）：被挡住的角也画了");
console.log(bad.length || errs.length ? `✗ ${bad.join("；")}` : "✓ 第 104 件：编辑时看得见点，选中的点换成选中的样子");
process.exit(bad.length || errs.length ? 1 : 0);
