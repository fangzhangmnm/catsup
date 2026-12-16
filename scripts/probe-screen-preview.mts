// scripts/probe-screen-preview.mts —— 屏幕效果的预览场景：带贴图的方块 + 侧面软边、顶盖硬边的圆柱 + 一个没画过的小圆柱（露出画风自己的表面；修改器「按角度平滑」30°；平滑工单第 3 刀之前是 default_smooth_mode），拖进页面，
//   切到绘制模式（编辑用的线关着），按给的画风一张一张拍。created 2026-12-14 by Claude Opus 5.5（模型照 scripts/probe-paint-49-shot.mts 抄）。
//   MODEL=<文件> 换成现成的模型；用法：node scripts/probe-screen-preview.mts <输出文件夹> <画风名>[#模拟屏幕名][@full][=文件名] ...（#模拟屏幕名 = 选了画风之后再换一台模拟屏幕；@full = 打开全屏；环境变量 FREEFORM=1 = 留在自由建模，看编辑叠加层；LINE_EDGES=<画哪些边的一档> = 换那一格；RENDER_STRATEGY=<渲染策略的名字>、ENVIRONMENT=<环境预设的名字> = 选了画风之后再换那一节的预设）
//   前后并排（2026-12-16，画风的数据工单第 103 件；画风写进文件、不点界面）：node scripts/probe-screen-preview.mts --compare <输出文件夹> [--with=<提交>] [画风 ...]，说明在 look-shots.mts 文件头。
//   场景怎么建 = preview-scene.mts。拍出来的图由人（或者叫这个脚本的会话）看；这里只核「页面没报错、提示行没说读不懂」。
import { readFileSync } from "node:fs";
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
import { packageOf } from "./preview-scene.mts";

if (process.argv[2] === "--compare" || process.argv[2] === "--leaves") {   // 前后并排（第 103 件）：一条路自己走完，不往下走
  const m = await import("./look-shots.mts");
  await (process.argv[2] === "--compare" ? m.compareShots(process.argv.slice(3)) : m.shootLeaves(process.argv[3]!, process.argv.slice(4)));
  process.exit();
}
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-screen-preview.mts <输出文件夹> <画风名>[#模拟屏幕名][@full][=文件名] ...");
const bytes = process.env.MODEL ? new Uint8Array(readFileSync(process.env.MODEL)) : await packageOf();   // MODEL=<一个 .catsup 文件> = 拿现成的模型当预览场景（user 12-14：小红帽）
const W = 1280, H = 800;
const { page, check, st, close } = await openShot(out, { viewport: { width: W, height: H }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]';
const pick = async (label: string, field = "look"): Promise<void> => {   // 画风是一棵带分类的树（界面零件库的分类下拉；0.9.3 起第一级是页签）：点开，一页一页找，收着的分类一个个展开，直到看见这一项
  await page.click(`${WIN} [data-field="${field}"] button`); await page.waitForTimeout(200);
  const item = field === "look" || field === "device" || field === "environment_preset" ? page.locator(".wbe-tree-select-leaf", { has: page.getByText(label, { exact: true }) })
    : page.getByText(label, { exact: true });   // 平铺的一列（渲染策略）= 普通下拉
  const tabs = page.locator(".wbe-tree-select--tabs .wbe-tab"), pages = Math.max(1, await tabs.count());
  for (let t = 0; t < pages && (await item.count()) === 0; t++) {
    if (t > 0 || pages > 1) { await tabs.nth(t).click(); await page.waitForTimeout(120); }
    for (let i = 0; (await item.count()) === 0 && i < 20; i++) {
      const closed = page.locator('.wbe-tree-select-category[aria-expanded="false"]');
      if (!(await closed.count())) break;
      await closed.first().click(); await page.waitForTimeout(120);
    }
  }
  check((await item.count()) > 0, `${({ look: "画风", device: "模拟屏幕", render_strategy: "渲染策略", environment_preset: "环境预设" } as Record<string, string>)[field] ?? field}「${label}」找到了`);
  await item.first().click(); await page.waitForTimeout(600);
  if (await page.locator(".popup-menu").filter({ visible: true }).count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }   // 2026-12-16 起这几个下拉选了不关，不收会盖住后面的钮
};
try {
  await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin], "screen-preview.catsup"));
    window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, Buffer.from(bytes).toString("base64"));
  await page.waitForTimeout(1500);
  check(!/读不懂|打不开|不认识/.test((await st()).line), `开起来了：${(await st()).line}`);
  await page.click(".gizmo-fit"); await page.waitForTimeout(150); await page.click(".gizmo-fit"); await page.waitForTimeout(500);   // 点两下 = 缩放到整个场景
  if (!process.env.FREEFORM) {   // FREEFORM=1 = 留在自由建模（编辑叠加层开着：编辑线、点、软边淡线都画）
    await page.getByText("自由建模", { exact: false }).first().click(); await page.waitForTimeout(300);
    await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(500);
  }
  await page.keyboard.press("w"); await page.waitForTimeout(300);   // 拿选择（画笔那排滑杆收起来）
  for (const arg of process.argv.slice(3)) {
    const [spec, file0] = arg.split("="), [lookPart, flag] = spec!.split("@"), [label, screen] = lookPart!.split("#"), file = file0 ?? lookPart;   // 「画风名#模拟屏幕名」= 再换一台模拟屏幕（2026-12-14，屏幕和画风工单第 27 件）   // 「画风名@full=文件名」= 选了画风之后打开全屏
    await page.click(".gizmo-menu"); await page.waitForTimeout(300);
    await pick(label!); await page.waitForTimeout(600);
    if (screen) { await pick(screen, "device"); await page.waitForTimeout(600); }
    if (process.env.ENVIRONMENT) { await pick(process.env.ENVIRONMENT, "environment_preset"); await page.waitForTimeout(600); }
    if (process.env.RENDER_STRATEGY) { await pick(process.env.RENDER_STRATEGY, "render_strategy"); await page.waitForTimeout(600); }
    const fill = page.locator(`${WIN} [data-field="screenFill"]`), fillOn = (await fill.count()) > 0 && (await fill.getAttribute("aria-pressed")) === "true";   // 先数再读：这颗钮常常不在，直接 getAttribute 会干等 Playwright 默认的 30 秒（2026-12-16 之前每拍一张都等，一直当成是软件渲染慢）
    if (process.env.NO_OVERLAYS) {   // NO_OVERLAYS=1 = 关掉叠加层（在编辑视图页，2026-12-16）；关完回到画风页
      const overlays = page.locator(`${WIN} [data-field="overlays"] button`);
      await page.click(`${WIN} [role="tab"]:has-text("编辑视图")`); await page.waitForTimeout(300);
      if ((await overlays.getAttribute("aria-checked")) === "true") { await overlays.click(); await page.waitForTimeout(400); }
      await page.click(`${WIN} [role="tab"]:has-text("画风")`); await page.waitForTimeout(300);
    }
    if (process.env.LINE_EDGES) {   // LINE_EDGES=轮廓 / 轮廓 + 结构线 / 线框 / 不画 = 选了画风之后换「画哪些边」那一格（绘制工单第 53 刀）
      if (!(await page.locator(`${WIN} .strip-field:has(.strip-label:text-is("画哪些边"))`).count())) { await page.click(`${WIN} button.view-fold:has-text("渲染")`); await page.waitForTimeout(300); }
      const f = page.locator(`${WIN} .strip-field:has(.strip-label:text-is("画哪些边"))`).first();
      check((await f.count()) > 0, "「画哪些边」那一格找到了");
      await f.locator("button").first().click(); await page.waitForTimeout(250);
      await page.locator(".menu-item", { has: page.getByText(process.env.LINE_EDGES, { exact: true }) }).filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    }
    if ((flag === "full") !== fillOn && await page.locator(`${WIN} [data-field="screenFill"]`).count()) { await page.click(`${WIN} [data-field="screenFill"]`); await page.waitForTimeout(500); }
    if (process.env.FOV) {   // FOV=<视场角的一档，照界面上的字，比如「广角 60°」>（屏幕和画风工单第 100 件）；面板上「摄像机」那一节留着展开
      await pick(process.env.FOV, "camera"); await page.waitForTimeout(400);
      if (!(await page.locator(`${WIN} .strip-field:has(.strip-label:text-is("视场角"))`).count())) { await page.click(`${WIN} button.view-fold:has-text("摄像机")`); await page.waitForTimeout(300); }
    }
    if (process.env.CURVE) {   // CURVE=<色阶量化曲线的一档，照界面上的字，比如「0.55（提亮暗部）」>（屏幕和画风工单第 85 件）
      const at = `${WIN} .strip-field:has(.strip-label:text-is("色阶量化曲线"))`;
      if (!(await page.locator(at).count())) { await page.click(`${WIN} button.view-fold:has-text("显示变换")`); await page.waitForTimeout(300); }
      const f = page.locator(at).first();
      check((await f.count()) > 0, "「色阶量化曲线」那一格找到了");
      await f.locator("button").first().click(); await page.waitForTimeout(300);
      await page.locator(".menu-item", { has: page.getByText(process.env.CURVE, { exact: true }) }).filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    }
    if (process.env.KEEP_PANEL) {   // KEEP_PANEL=1 = 面板留着、展开「渲染」再拍（看面板上的格子）
      if (!(await page.locator(`${WIN} .strip-field:has(.strip-label:text-is("画哪些边"))`).count())) { await page.click(`${WIN} button.view-fold:has-text("渲染")`); await page.waitForTimeout(400); }
    } else { await page.click(".gizmo-menu"); await page.waitForTimeout(200); }
    if (process.env.ORBIT_DY) {   // ORBIT_DY=<像素> = 拍之前中键竖着拖这么多（转镜头：看地平线、看天；2026-12-15 拍像素天加的）
      const dy = Number(process.env.ORBIT_DY);
      await page.mouse.move(W * 0.5, H * 0.5); await page.mouse.down({ button: "middle" });
      for (let i = 1; i <= 10; i++) await page.mouse.move(W * 0.5, H * 0.5 + dy * i / 10);
      await page.mouse.up({ button: "middle" }); await page.waitForTimeout(400);
    }
    await page.mouse.move(W * 0.97, H * 0.5); await page.waitForTimeout(500);
    if (process.env.PANEL) {   // PANEL=1 = 画风窗开着、屏幕那一节展开着一起拍（看面板上的字）
      await page.click(".gizmo-menu"); await page.waitForTimeout(300);
      if (await page.locator(`${WIN} button.view-fold:has-text("屏幕")`).count()) { await page.click(`${WIN} button.view-fold:has-text("屏幕")`); await page.waitForTimeout(400); }
    }
    await page.screenshot({ path: path.join(out, `${file}.png`) });
    if (process.env.PANEL) { await page.click(".gizmo-menu"); await page.waitForTimeout(200); }
    console.log("shot", file);
  }
} finally { await close(); }
