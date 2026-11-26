#!/usr/bin/env node
// scripts/engine-view/shot.mjs —— 打包开发页面（scripts/engine-view/main.ts）+ 无头截图三张（大刀第三十二刀；第三张 = 第三十三刀的标记）。一律无头。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十二刀）。
// 用法：node scripts/engine-view/shot.mjs [出图的文件夹]（缺省 scripts/engine-view/out/，不进 git；里面只放截图）。打包的产物在系统临时目录，跑完删。
// ① 空的形状里 mesh.addPrimitive 一个方块；② 接着环切、把顶面挤出一块、挪顶面的几个点；③ 同一个场景，选中顶面和一条边（标记）。
// ⑦–⑫ = 大刀第三十五刀：根自己一个方块；选两张面（第二张 toggle）→ 点子部件（整个亮）→ 进去选一张面 → 退出（部件还选着）→ 再进（面还选着）→ 撤到选之前。
// ④⑤⑥ = 大刀第三十四刀：在屏幕上点一下（pickAt）——顶面的中间（面）、顶面一条边的中点（边）、顶面的一个角（点；画面上盖一个橙色小方块）。
// 依赖：esbuild = tools/esbuild/esbuild（scripts/build.sh 会自动拉）；playwright 借 WeebPaint 的（家族兄弟仓 node_modules；本仓不装）。
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, existsSync, mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const out = path.resolve(process.argv[2] ?? path.join(here, "out"));
mkdirSync(out, { recursive: true });
// 打包出来的放系统临时目录、用完删：放进仓里会被扫 scripts/ 的守卫当成源码（打包后带着 document 自己装配的那几行）。
const build = mkdtempSync(path.join(tmpdir(), "engine-view-"));
copyFileSync(path.join(here, "index.html"), path.join(build, "index.html"));
const esbuild = path.join(repo, "tools/esbuild/esbuild");
if (!existsSync(esbuild)) throw new Error(`没有 ${esbuild}：先跑一次 bash scripts/build.sh（它会拉 esbuild）`);
execFileSync(esbuild, [path.join(here, "main.ts"), "--bundle", "--format=esm", "--target=es2020", `--outfile=${path.join(build, "engine-view.mjs")}`,
  `--alias:three=${path.join(repo, "src/vendor/three/three.module.js")}`, "--log-level=warning"], { stdio: "inherit" });

const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript" };
const server = createServer((req, res) => {
  const p = path.join(build, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!p.startsWith(build) || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const wp = path.resolve(repo, "../20260524 WeebPaint");
const { chromium } = createRequire(path.join(wp, "package.json"))("playwright");
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => !!globalThis.__engineView, null, { timeout: 5000 });
  const BOX = "00000000-0000-4000-8000-000000000002";
  const step = async (name, fn, arg = BOX) => { const info = await page.evaluate(fn, arg); await page.waitForTimeout(100); await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify(info)); };
  await step("engine-view-1-box.png", (g) => {
    const v = globalThis.__engineView;
    v.run([{ name: "mesh.addPrimitive", args: { guid: g, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    v.draw(); return v.info();
  });
  await step("engine-view-2-cut-extrude-move.png", (g) => {
    const v = globalThis.__engineView;
    v.run([{ name: "mesh.cutLoop", args: { guid: g, edge: 0 } }]);
    const t = v.top(g);
    v.run([{ name: "mesh.extrudeRegion", args: { guid: g, faces: [t.face], offset: [0, 0, 0.6] } }]);
    const t2 = v.top(g);
    v.run([{ name: "mesh.transformPoints", args: { guid: g, points: t2.points.slice(0, 2), xform: [1, 0, 0, 0.25, 0, 1, 0, 0, 0, 0, 1, 0.3] } }]);
    v.draw(); return { ...v.info(), cutFace: t.face, top: t2 };
  });
  await step("engine-view-3-marks.png", (g) => {
    const v = globalThis.__engineView, t = v.top(g), e = v.edgeOf(g, t.face);
    v.mark([{ pool: g, index: 0, domain: "face", rows: [t.face], material: "faceSelected" }, { pool: g, index: 0, domain: "edge", rows: [e], material: "edgeSelected" }]);
    v.draw(); return { ...v.info(), face: t.face, edge: e };
  });
  // 在世界的一处点一下：先 draw（相机照场景摆好），换成屏幕的位置，pick，再 draw 一次把点中的画出来
  const pickStep = (name, which) => step(name, ([g, w]) => {
    const v = globalThis.__engineView, t = v.top(g), ps = t.points.map((r) => v.pointAt(g, r));
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
    const at = w === "face" ? ps.reduce((a, p) => ({ x: a.x + p.x / ps.length, y: a.y + p.y / ps.length, z: a.z + p.z / ps.length }), { x: 0, y: 0, z: 0 }) : w === "edge" ? mid(ps[0], ps[1]) : ps[0];
    v.draw(); const q = v.screenOf(at), hit = v.pick(q.x, q.y); v.draw();
    return { want: w, screen: q, hit };
  }, [BOX, which]);
  await pickStep("engine-view-4-pick-face.png", "face");
  await pickStep("engine-view-5-pick-edge.png", "edge");
  await pickStep("engine-view-6-pick-point.png", "point");
  // ⑦–⑫ = 大刀第三十五刀：选区、现在在哪一层（点一下 = pickAt → clickCalls → 一步；高亮照数据现算）。
  // 先给根自己一个方块（根带几何、下面摆着子部件 BOX），记下样子；之后每一下选 / 进 / 出都是一步，最后撤到这个样子。
  const ROOT = "00000000-0000-4000-8000-000000000001", P1 = "00000000-0000-4000-9000-000000000001";
  const clickAt = (g, dir, mode) => page.evaluate(([g, dir, mode]) => {
    const v = globalThis.__engineView, f = v.faceToward(g, dir); v.draw(); const q = v.screenOf(f.at), r = v.click(q.x, q.y, mode); v.draw();
    return { want: f.face, got: r.hit && { path: r.hit.path, asset: r.hit.asset, domain: r.hit.domain, row: r.hit.row }, calls: r.calls, scene: v.scene() };
  }, [g, dir, mode]);
  const shot = async (name, info) => { await page.waitForTimeout(100); await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify(info)); };
  const start = await page.evaluate(([g]) => {
    const v = globalThis.__engineView;
    v.run([{ name: "asset.setPropertyValues", args: { guid: g, at: [], ids: ["definition_type"], values: ["mesh"] } }]);
    v.run([{ name: "mesh.addPrimitive", args: { guid: g, kind: "box", frame: { o: [-2, -1.5, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    v.draw(); return v.snapshot();
  }, [ROOT]);
  const a = await clickAt(ROOT, { x: 0, y: 0, z: 1 }, "replace"), b = await clickAt(ROOT, { x: 0, y: -1, z: 0 }, "toggle");
  await shot("engine-view-7-root-two-faces.png", [a, b]);
  await shot("engine-view-8-child-part.png", await clickAt(BOX, { x: 0, y: 0, z: 1 }, "replace"));
  const entered = await page.evaluate(([p1]) => globalThis.__engineView.enter([p1]), [P1]);
  await shot("engine-view-9-enter-child-face.png", { entered, ...(await clickAt(BOX, { x: 0, y: -1, z: -0.6 }, "replace")) });
  await shot("engine-view-10-exit.png", await page.evaluate(() => { const v = globalThis.__engineView; const n = v.exit(); v.draw(); return { exited: n, scene: v.scene() }; }));
  await shot("engine-view-11-reenter.png", await page.evaluate(([p1]) => { const v = globalThis.__engineView; const n = v.enter([p1]); v.draw(); return { entered: n, scene: v.scene() }; }, [P1]));
  await shot("engine-view-12-undo-to-start.png", await page.evaluate(([s0]) => {
    const v = globalThis.__engineView; let n = 0;
    while (v.snapshot() !== s0 && v.undo()) n++;
    v.draw(); return { undone: n, sameAsBeforeSelecting: v.snapshot() === s0, scene: v.scene() };
  }, [start]));
} finally { await browser.close(); server.close(); rmSync(build, { recursive: true, force: true }); }
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("图在", out);
