// scripts/look-shots.mts —— 拍图：点了名的几片画风，改之前、改之后各拍一张，并排成一张图。created 2026-12-16 by Claude Opus 5.5（画风的数据工单第 103 件）
// 从 scripts/probe-screen-preview.mts 叫（--compare、--leaves）。只出图给人看，不做逐像素判红；开发时用，不进常驻的测试。
// 用法：node scripts/probe-screen-preview.mts --compare <输出文件夹> [--with=<提交>] [画风的 id 或者名字 ...]
//   画风不写 = 比值说变了的那几片（scripts/look-values.mts；一片没变 = 不拍）；写 all = 每一片。--with 不写 = 上一个提交（规矩同比值）。
//   交回 <输出文件夹>/<画风的 id>.png：左 = 那个提交，右 = 现在。单张在 before/、after/ 里。
// 场景（preview-scene.mts）、绘制模式、叠加层关着、相机、画风全写进拖进去的那个文件，不点界面；拍的时候把画布以外的界面藏起来。两遍用同一种渲染（不是同一种 = 停）。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { atCommit, pickCommit, runScriptAt } from "./at-commit.mjs";
import { compareValues, report, valuesAt, valuesNow, type LookValues } from "./look-values.mts";
import { loadPlaywright, openShot } from "./shot-kit.mjs";

const SIZE = { width: 900, height: 600 }, SCALE = 2;
const FILES = ["probe-screen-preview.mts", "look-shots.mts", "look-values.mts", "at-commit.mjs", "preview-scene.mts", "shot-kit.mjs", "headless-launch.mjs"];
const SUMMARY = "shots.json";   // 一遍拍完留的一页：用的哪块显卡、拍了哪几片

/** 拍这一份源码里的几片叶子（id），每片一个文件、一张图。 */
export async function shootLeaves(out: string, ids: readonly string[]): Promise<void> {
  const { packageOf } = await import("./preview-scene.mts"), { lookLeaves } = await import("../src/look/tree.ts"), { resolveLook } = await import("../src/look/stored.ts");
  const { EDITOR_CAMERA, LOOK, MODE, SHOW_OVERLAYS } = await import("../src/user-space/workbench/keys.ts");
  const { page, check, st, close, renderer } = await openShot(out, { viewport: SIZE, deviceScaleFactor: SCALE }), shot: string[] = [];
  try {
    await page.addStyleTag({ content: "body * { visibility: hidden !important } #board { visibility: visible !important }" });
    for (const leaf of lookLeaves().filter((l) => ids.includes(l.id))) {
      const bytes = await packageOf((wb, scene) => {
        wb.view.set(LOOK, leaf.look, scene); wb.view.set(SHOW_OVERLAYS, false, scene); wb.appState.set(MODE, "paint", scene);
        wb.view.set(EDITOR_CAMERA, { ...EDITOR_CAMERA.initial, target: [0, 0, 0.35], half_h: 1.7 }, scene);   // 视场角打开时照画风写（look-camera.ts）
      });
      await page.evaluate(async ([b64, name]: [string, string]) => {
        const dt = new DataTransfer();
        dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name));
        for (const type of ["dragover", "drop"]) window.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
      }, [Buffer.from(bytes).toString("base64"), `${leaf.id}.catsup`] as [string, string]);
      await page.waitForTimeout(1500 + 5000 * resolveLook(leaf.look).look.screen.ghost_seconds);   // 打开、遮蔽跟上（停手约 0.25 秒后）、残影淡完（5 个时间常数）
      const line = (await st()).line;
      check(!/读不懂|打不开|不认识|没读/.test(line), `${leaf.name}：${line}`);
      await page.screenshot({ path: path.join(out, `${leaf.id}.png`) }); shot.push(leaf.id);
    }
  } finally { await close(); }
  writeFileSync(path.join(out, SUMMARY), JSON.stringify({ renderer, shot }));
}

export async function compareShots(args: readonly string[]): Promise<void> {
  const rev = args.find((a) => a.startsWith("--with="))?.slice(7), [out0, ...names] = args.filter((a) => !a.startsWith("--with="));
  if (!out0 || out0.startsWith("-")) throw new Error("用法：node scripts/probe-screen-preview.mts --compare <输出文件夹> [--with=<提交>] [画风的 id 或者名字 ...]");
  const out = path.resolve(out0), before = path.join(out, "before"), after = path.join(out, "after"), at = pickCommit(rev), now = await valuesNow();
  const ids = await atCommit(at.sha, async (dir: string) => {
    const was = valuesAt(dir), ids = pickLeaves(names, was, now);
    console.log(`和 ${at.says} 比`); console.log(report(was, now));
    if (!ids.length) { console.log("没有值变了的画风，不拍。引擎里面、shader 的改动比值看不见：点名要拍哪几片"); return ids; }
    for (const d of [before, after]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
    runScriptAt(dir, FILES, ["--leaves", before, ...ids]);
    return ids;
  });
  if (!ids.length) return;
  await shootLeaves(after, ids);
  const [a, b] = [before, after].map((d) => JSON.parse(readFileSync(path.join(d, SUMMARY), "utf8")) as { renderer: string; shot: string[] });
  if (a!.renderer !== b!.renderer) throw new Error(`前后两遍用的不是同一种渲染，图没法比：${a!.renderer} ／ ${b!.renderer}`);
  await sideBySide(out, before, after, ids, now, at.says);
}
function pickLeaves(names: readonly string[], was: LookValues, now: LookValues): string[] {
  if (!names.length) { const r = compareValues(was, now); return [...r.changed, ...r.added, ...r.removed]; }
  const all = { ...was, ...now };
  if (names.includes("all")) return Object.keys(all);
  return [...new Set(names.map((n) => {
    const id = n in all ? n : Object.keys(all).find((k) => all[k]!.name === n);
    if (!id) throw new Error(`没有叫「${n}」的画风。有的：${Object.entries(all).map(([k, v]) => `${k}（${v.name}）`).join("、")}`);
    return id;
  }))];
}
/** 前后并排，一个画面像素对一个图像素，不缩放（缩了像素屏会起花纹）。 */
async function sideBySide(out: string, before: string, after: string, ids: readonly string[], now: LookValues, says: string): Promise<void> {
  const browser = await loadPlaywright().chromium.launch({ headless: true });
  const esc = (s: string): string => s.replace(/[&<]/g, (c) => (c === "&" ? "&amp;" : "&lt;"));
  try {
    const page = await browser.newPage({ viewport: { width: 2 * SIZE.width + 12, height: SIZE.height + 28 }, deviceScaleFactor: SCALE });
    for (const id of ids) {
      const side = (dir: string, title: string): string => {
        const f = path.join(dir, `${id}.png`);
        return `<figure><figcaption>${esc(title)}</figcaption>${existsSync(f) ? `<img src="data:image/png;base64,${readFileSync(f).toString("base64")}">` : "<p>这一边没有这片画风</p>"}</figure>`;
      };
      await page.setContent(`<style>body{margin:0;display:flex;gap:12px;background:#fff;font:14px/28px sans-serif}figure{margin:0;width:${SIZE.width}px}figcaption{height:28px;overflow:hidden;white-space:nowrap}img{display:block;width:100%}</style>`
        + side(before, `之前：${now[id]?.name ?? id}　${says}`) + side(after, `现在：${now[id]?.name ?? id}`), { waitUntil: "load" });
      await page.screenshot({ path: path.join(out, `${id}.png`) });
      console.log("并排图", path.join(out, `${id}.png`));
    }
  } finally { await browser.close(); }
}
