// 模型进出（模型进出工单）的无头走查（2026-12-29 Claude Code）：☰ 文件 › 导出… 的四种格式都下得下来、菜单和通知长什么样。
// 用法：node scripts/probe-model-exchange-shot.mjs <输出文件夹>。文件里的数对不对归 test/model-exchange*.test.ts。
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
await S.close();
