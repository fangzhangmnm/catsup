// experiments/20261216-ux-tiers/shoot.mts —— 接口工单第 9 刀的截图：把手、点线面的三档画法，网格贴着面时谁在前。走产品的界面，不留后门。
// created 2026-12-16 by Claude Opus 5.5。用法：
//   node experiments/20261216-ux-tiers/shoot.mts <输出文件夹> <模型.catsup> <画风名>[#模拟屏幕名][@档] ...
//   档 = 视图设置里那一格的字（把手、点线面两格一起换）；不写 = 不碰那两格。GRID_FRONT=1 = 网格在前；XRAY=1 = 开 X 光；VW、VH = 窗口多大（CSS 像素，缺省 1000 × 700）；TOOL=<左栏那一格的 data-tool>（不写 = 变换）。
//   模型 = experiments/20261216-ux-tier-mockups/model.mts 写出来的（SELECT=1 = 存着一张面、三条边、一个点的选区）。
import { readFileSync } from "node:fs";
import path from "node:path";
import { openShot } from "../../scripts/shot-kit.mjs";
const [out, model, ...specs] = process.argv.slice(2);
const { page, check, st, close } = await openShot(out, { viewport: { width: Number(process.env.VW ?? 1000), height: Number(process.env.VH ?? 700) }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]';
const tab = async (name: string): Promise<void> => { const t = page.locator(`${WIN} .wbe-tab, ${WIN} [role="tab"]`, { hasText: name }).first(); if (await t.count()) { await t.click(); await page.waitForTimeout(200); } };   // 视图设置分两页：画风 / 编辑视图（v0.23.242）
const closeMenus = async (): Promise<void> => { if (await page.locator(".popup-menu").filter({ visible: true }).count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } };
const pickTree = async (field: string, label: string): Promise<void> => {
  await tab("画风");
  await page.click(`${WIN} [data-field="${field}"] button`); await page.waitForTimeout(200);
  const item = page.locator(".wbe-tree-select-leaf", { has: page.getByText(label, { exact: true }) }), tabs = page.locator(".wbe-tree-select--tabs .wbe-tab"), pages = Math.max(1, await tabs.count());
  for (let t = 0; t < pages && !(await item.count()); t++) {
    if (pages > 1) { await tabs.nth(t).click(); await page.waitForTimeout(100); }
    for (let i = 0; !(await item.count()) && i < 20; i++) { const c = page.locator('.wbe-tree-select-category[aria-expanded="false"]'); if (!(await c.count())) break; await c.first().click(); await page.waitForTimeout(100); }
  }
  check((await item.count()) > 0, `「${label}」找到了`);
  await item.first().click(); await page.waitForTimeout(400); await closeMenus();
};
const pickEnum = async (field: string, label: string): Promise<void> => {
  await tab("编辑视图");
  const f = page.locator(`${WIN} .strip-field:has(.strip-label:text-is("${field}"))`).first(); check((await f.count()) > 0, `「${field}」那一格在`);
  await f.locator("button").first().click(); await page.waitForTimeout(200);
  await page.locator(".menu-item").filter({ visible: true, has: page.getByText(label === "自动" ? /^自动/ : label, { exact: true }) }).first().click(); await page.waitForTimeout(300); await closeMenus();
};
try {
  await page.evaluate(async (b64: string) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bin], "tiers.catsup"));
    for (const t of ["dragover", "drop"]) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, readFileSync(model).toString("base64"));
  await page.waitForTimeout(1500); check(!/读不懂|打不开|不认识/.test((await st()).line), `开起来了：${(await st()).line}`);
  await page.click(".gizmo-fit"); await page.waitForTimeout(150); await page.click(".gizmo-fit"); await page.waitForTimeout(400);
  await page.locator("#toolbar .tb-btn", { hasText: process.env.TOOL ?? "变换" }).first().click(); await page.waitForTimeout(300);
  await page.click(".gizmo-menu"); await page.waitForTimeout(300);
  if (process.env.XRAY) { await tab("编辑视图"); await page.click(`${WIN} [data-field="xray"] button`); await page.waitForTimeout(200); }
  if (process.env.GRID_FRONT) await pickEnum("网格贴着面时", "网格在前");
  for (const spec of specs) {
    const [names, tier] = spec.split("@"), [look, screen] = names!.split("#");
    await pickTree("look", look!); if (screen) await pickTree("device", screen);
    if (tier) for (const f of ["把手", "点线面"]) await pickEnum(f, tier);
    await page.mouse.move(5, 400); await page.waitForTimeout(900);
    if (process.env.PANEL) { await page.screenshot({ path: path.join(out!, "panel.png") }); }   // PANEL=1 = 连窗一起再拍一张
    const hide = await page.addStyleTag({ content: "body *:not(:has(#board)):not(#board) { visibility: hidden !important; } #board { visibility: visible !important; }" });
    if (process.env.FRAMES) for (let i = 0; i < Number(process.env.FRAMES); i++) { await page.screenshot({ path: path.join(out!, `${spec.replace(/[#@ /·]/g, "_")}-${i}.png`) }); await page.waitForTimeout(60); }   // FRAMES=<几张> = 连着拍几张（看闪）
    await page.screenshot({ path: path.join(out!, `${spec.replace(/[#@ /·]/g, "_")}.png`) }); await hide.evaluate((e: any) => e.remove()); console.log("shot", spec);
  }
} finally { await close(); }
