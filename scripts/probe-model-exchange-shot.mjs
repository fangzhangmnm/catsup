// 模型进出（模型进出工单）的无头走查（2026-12-29 Claude Code）：☰ 文件 › 导出… 的四种格式都下得下来，「导入模型…」读得回来、马后炮出来、撤销干净。
// 用法：node scripts/probe-model-exchange-shot.mjs <输出文件夹> [另外要导进来看的模型…]（一个参数里几个文件用逗号隔开 = 一起选）。文件里的数对不对归 test/model-exchange*.test.ts。
import path from "node:path";
import { statSync } from "node:fs";
import { openShot } from "./shot-kit.mjs";

const out = process.argv[2] ?? "/tmp/model-exchange-shot", S = await openShot(out), { page } = S;
const openMenu = async () => { await page.click("#btnMenu"); await page.waitForTimeout(200); };
const saved = [];
for (const label of ["GLB", "FBX", "3MF", "OBJ"]) {
  await openMenu();
  await page.click('.popup-menu .menu-item:has-text("导出…")'); await page.waitForTimeout(250);
  if (label === "GLB") await S.shot("1-export-menu.png");
  const [d] = await Promise.all([page.waitForEvent("download"), page.click(`.popup-menu .menu-item:has-text("${label}")`)]);
  const f = path.join(out, d.suggestedFilename()); await d.saveAs(f); saved.push(f);
  await page.waitForTimeout(250);
  const said = await page.textContent("#noticeStack");
  S.check(statSync(f).size > 100 && said.includes(path.basename(f)), `${label} → ${path.basename(f)} ${statSync(f).size} 字节；说的是「${said}」`);
}
await S.shot("2-exported.png");
S.check(!(await S.st()).canUndo, "导出不进撤销");
const bring = async (files) => {
  await openMenu();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click('.popup-menu .menu-item:has-text("导入模型…")')]);
  await chooser.setFiles(files); await page.waitForFunction(() => document.getElementById("busyOverlay").hidden, null, { timeout: 60000 }); await page.waitForTimeout(700);
};
for (const f of [...saved, ...process.argv.slice(3)]) {
  await bring(f.split(","));
  const st = await S.st(), ext = path.basename(f).replace(/^.*\.(?=[^.]+$)/, "");
  S.check(st.canUndo && st.line.includes("导入了「"), `导入 ${path.basename(f)}：${st.line}；通知：${await page.textContent("#noticeStack")}`);
  await S.shot(`3-imported-${path.basename(f, "." + ext)}-${ext}.png`);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  S.check(!(await S.st()).canUndo, "撤销 = 像没导入过");
}
await S.close();
