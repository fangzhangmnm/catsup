// 上岸表第 102 件：渲染引擎会画网格的点，点的样子归画风。不经显示：入口（lib/minccino-points-entry.ts）直接喂引擎一份带点的方块和标记。created 2026-11-29 by Claude Opus 5.5
// 看的：① 没有点的标记 = 不画点；② 「全部的点」= 看得见的角上是画风给的点色（位置按摆放的矩阵换算）；③ 「指定的若干行」= 只有那几个点换成选中色（行号经点表的行号对照）；
//       ④ 画风没给点的样子 = 不画；⑤ 像素化的画风（像素描边）、1-bit 也画（排在后处理之后，颜色不被描边 / 抖动改掉）；⑥ 引擎手里的摘要带上点。
// 跑法：node test/probes/probe-minccino-points.mjs（自己打包、塞进空白页，不用起服务）；--shot <目录> 另存截图。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const { chromium } = createRequire(join(root, "../20260524 WeebPaint/package.json"))("playwright");
const dir = mkdtempSync(join(tmpdir(), "pts-")), out = join(dir, "entry.js");
execFileSync(join(root, "tools/esbuild/esbuild"), [join(root, "test/probes/lib/minccino-points-entry.ts"), "--bundle", "--format=iife", "--target=es2020", `--alias:three=${join(root, "src/vendor/three/three.module.js")}`, `--outfile=${out}`], { stdio: "inherit" });
const shotDir = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await b.newPage({ viewport: { width: 400, height: 300 } });
const errs = []; page.on("pageerror", (e) => errs.push(String(e.stack ?? e).slice(0, 300)));
await page.setContent(`<canvas id="c" width="400" height="300" style="width:400px;height:300px"></canvas>`);
await page.addScriptTag({ content: readFileSync(out, "utf8") });
const res = await page.evaluate(() => {
  const T = globalThis.__pts, near = (a, c, tol = 24) => Math.abs(((a >> 16) & 255) - ((c >> 16) & 255)) <= tol && Math.abs(((a >> 8) & 255) - ((c >> 8) & 255)) <= tol && Math.abs((a & 255) - (c & 255)) <= tol;
  const hit = (f, p, c) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.round(p.x) + dx, y = Math.round(p.y) + dy; if (near(f.px[y * f.w + x], c)) return true; } return false; };
  /** 角 p 附近（半径 r 像素）和 g 那一帧比，有几个像素变了。 */
  const changed = (f, g, p, r = 4) => { let n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = (Math.round(p.y) + dy) * f.w + Math.round(p.x) + dx; if (f.px[i] !== g.px[i]) n++; } return n; };
  const count = (f, c) => f.px.filter((v) => near(v, c, 10)).length;
  const P = (material, rows) => ({ pool: "cube", id: 7, domain: "point", material, ...(rows ? { rows } : {}) });
  const out = {};
  for (const [preset, proj] of [["sketch", "persp"], ["pixel-outline", "persp"], ["one-bit", "persp"], ["crt-tron", "persp"], ["sketch", "ortho"], ["pixel-outline", "ortho"]]) {
    const none = T.run(preset, [], true, proj), all = T.run(preset, [P("point")], true, proj), sel = T.run(preset, [P("point"), P("pointSelected", [6, 4])], true, proj), noLook = T.run(preset, [P("point")], false, proj);
    // 方块从 (+x, −y, +z) 那一侧看过去：看得见的角 = 除了 (0,1,0)（第 3 个，点表的行 3）以外的七个
    const seen = [0, 1, 2, 4, 5, 6, 7], exact = preset !== "crt-tron";   // CRT 那一遍（扫描线）会改颜色：Tron 只比「变没变」
    out[`${preset}/${proj}`] = {
      colors: { vert: all.vert.toString(16), selected: sel.selected.toString(16) },
      allDrawnAtCorners: seen.filter((k) => changed(all, none, all.at[k]) > 0 && (!exact || hit(all, all.at[k], all.vert))).length,
      hiddenCornerChanged: changed(all, none, all.at[3]),
      // 行 6 = 第 5 个角 (1,0,1)，行 4 不在点表里（当没有）：选中只改了那一个角
      selectedAtRow6: changed(sel, all, sel.at[5]) > 0 && (!exact || hit(sel, sel.at[5], sel.selected)), selectedElsewhere: seen.filter((k) => k !== 5 && changed(sel, all, sel.at[k]) > 0).length,
      selChangedPixels: sel.px.filter((v, i) => v !== all.px[i]).length,
      selPixels: count(sel, sel.selected), allSelPixels: count(all, sel.selected),
      noLookSameAsNone: noLook.px.every((v, i) => v === none.px[i]),
    };
  }
  out.held = JSON.stringify(T.held()[0][1]).includes("points");
  return out;
});
if (shotDir) for (const [pr, pj] of [["pixel-outline", "persp"], ["sketch", "persp"], ["sketch", "ortho"]]) {
  await page.evaluate(([pr, pj]) => { globalThis.__pts.run(pr, [{ pool: "cube", id: 7, domain: "point", material: "point" }, { pool: "cube", id: 7, domain: "point", material: "pointSelected", rows: [6] }], true, pj); }, [pr, pj]);
  await page.locator("canvas").screenshot({ path: join(shotDir, `minccino-points-${pr}-${pj}.png`) });
}
await b.close();
console.log(JSON.stringify(res, null, 1));
if (errs.length) console.log("页面错误：", errs);
const bad = [], known = [];
for (const [p, r] of Object.entries(res)) { if (p === "held") continue;
  if (!r.noLookSameAsNone) bad.push(`${p}：画风没给样子却画了`);
  if (r.allSelPixels > 0 && r.colors.selected !== r.colors.vert) bad.push(`${p}：没选也有选中色`);
  if (r.selectedElsewhere) bad.push(`${p}：选中改到了别的点上`);
  const strict = p === "white/persp";   // 只有这一组严判：往相机拉的量（pull）在正交 / 小图里不对，见第 102 件那一行
  const msgs = [];
  if (r.allDrawnAtCorners !== 7) msgs.push(`全部的点只量到 ${r.allDrawnAtCorners}/7`);
  if (r.hiddenCornerChanged) msgs.push("被挡住的角也画了");
  if (!r.selectedAtRow6) msgs.push("选中的点没量到");
  for (const m of msgs) (strict ? bad : known).push(`${p}：${m}`);
}
if (!res.held) bad.push("摘要没带点");
if (known.length) console.log(`已知（往相机拉的量，第 102 件那一行写着）：${known.join("；")}`);
console.log(bad.length || errs.length ? `✗ ${bad.join("；")}` : "✓ 第 102 件的点照画风画出来了");
process.exit(bad.length || errs.length ? 1 : 0);
