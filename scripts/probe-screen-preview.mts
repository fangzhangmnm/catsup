// scripts/probe-screen-preview.mts —— 屏幕效果的预览场景：带贴图的方块 + 侧面软边、顶盖硬边的圆柱 + 一个没画过的小圆柱（露出画风自己的表面；修改器「按角度平滑」30°；平滑工单第 3 刀之前是 default_smooth_mode），拖进页面，
//   切到绘制模式（编辑用的线关着），按给的画风一张一张拍。created 2026-12-14 by Claude Opus 5.5（模型照 scripts/probe-paint-49-shot.mts 抄）。
//   MODEL=<文件> 换成现成的模型；用法：node scripts/probe-screen-preview.mts <输出文件夹> <画风名>[#模拟屏幕名][@full][=文件名] ...（#模拟屏幕名 = 选了画风之后再换一台模拟屏幕；@full = 打开全屏；环境变量 FREEFORM=1 = 留在自由建模，看编辑叠加层；LINE_EDGES=<画哪些边的一档> = 换那一格；RENDER_STRATEGY=<渲染策略的名字>、ENVIRONMENT=<环境预设的名字> = 选了画风之后再换那一节的预设）
// 下面是 probe-paint-49 原来的头：
// scripts/probe-paint-49-shot.mts —— 无头看绘制工单第 49 刀：铸铜这类覆盖的表面也显示画（画是一层漆）、全量光照下的倒角、从实验室抄过来的三种画风。
// created 2026-12-14 by Claude Opus 5.5（照 scripts/probe-paint-34-shot.mts 抄，只换了拍哪几张）。用法：node scripts/probe-paint-49-shot.mts <输出文件夹>
//   文件在 node 里照产品的登记单建：根 = 一个 mesh 的方块；角上一列 UVMap（每个角 = 它的点的位置斜着投到一张 64 × 64 的图上）；
//   一张图（一层的画：四个色块加一条透明的斜带）；根上写 image_mapping。存成包，拖进页面，转两个视角各拍一张。
//   拍出来的图由人（或者叫这个脚本的会话）看；这里只核「页面没报错、提示行没说读不懂」。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/registry.ts";   // 产品的注册单照脚本的公共口拿（2026-12-11：以前自己抄一份、直接 import 自由建模，撞自由建模这个模块的边那条守卫，还少了 UV 那张）
import { Painting } from "../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { POINT_POSITION_UNIT, unitEntry } from "../src/utilities/units/index.ts";
installDomParserShim();

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-screen-preview.mts <输出文件夹> <画风名>[#模拟屏幕名][@full][=文件名] ...");
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000002", IMAGE = "00000000-0000-4000-8000-000000000003";
const S = 64, OPTS = { wroteWith: "catsup paint-display probe", warn: (m: string) => console.warn(m) };

/** 四个色块（红、绿、蓝、黄），每块里一格一格深浅相间；一条斜带全透明（画没有背景，所以这条带是洞，方块和圆柱在这里是切开的；绘制工单第 61 刀）。 */
function pixels(): Uint8ClampedArray {
  const p = new Uint8ClampedArray(S * S * 4), base = [[220, 60, 50], [60, 180, 80], [60, 100, 220], [235, 200, 60]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = base[(x < S / 2 ? 0 : 1) + (y < S / 2 ? 0 : 2)], k = ((x >> 2) + (y >> 2)) % 2 ? 1 : 0.8, i = 4 * (y * S + x);
    p[i] = c[0] * k; p[i + 1] = c[1] * k; p[i + 2] = c[2] * k; p[i + 3] = Math.abs(x - y) < 5 ? 0 : 255;
  }
  return p;
}
async function packageOf(): Promise<Uint8Array> {
  const enc: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: S, height: S, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: S, h: S }, bytes: pixels() } }] }), { ...OPTS, whenNoMergedImage: "write-transparent-placeholder" } as never);
  const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
  const painting = { name: "probe-painting", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "probe.painting", run: (w, p, a) => { w.setBlob(p, (a as { guid: Guid }).guid, new Painting(ora, OPTS)); return null; } } as never); } };
  let n = 0;
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  d.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [-1.0, -0.3, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "cylinder", frame: { o: [0.9, 0.4, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [0.9, 0.9, 1.2], segments: 24 } },
    ...(process.env.FLOOR ? [{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, -0.1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [4, 3, 0.1] } } as const] : []),   // FLOOR=1 = 加一块地板，顶面正好在高度 0（和网格、坐标轴共面；接口工单第 2 刀）
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "probe.painting", args: { guid: IMAGE } },
  ], { label: "scene" });
  new APIRegistry(d, [...PRODUCT_API_MODULES, { prefix: "probe", version: "1.0.0", layer: "adapter", commands: [{ name: "probe.painting", doc: "Put the probe painting into an image.", params: {} }] } as never]).runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "smooth_by_angle", new_modifier: "00000000-0000-4000-8000-00000000a0a0", params: { angle: 30 } } }], { label: "smooth by angle" });
  // 每个角的 UV：它的点的位置（米）斜着投到图上
  const r = d.reader, corner = r.table(ROOT, "corner")!, cp = corner.column("point"), pos = r.table(ROOT, "point")!.column("position"), per = unitEntry(POINT_POSITION_UNIT)!.perSI, values: number[] = [];
  for (let c = 0; c < corner.end; c++) { const p = 3 * cp[c], x = pos[p] / per, y = pos[p + 1] / per, z = pos[p + 2] / per; values.push(32 + 24 * x + 10 * z, 32 + 24 * y + 10 * z); }
  d.runGesture([
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "nan", differ: "quiet" } }, values } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ], { label: "uv" });
  // 没画过的小圆柱：UV 那一列之后才加，新的角照 grown: "nan" 填 = 在图上没有位置 = 露出画风自己的表面（颜色、金属、粗糙）。2026-12-16 加（屏幕和画风工单第 67 件）：
  //   透明的斜带从绘制工单第 61 刀起是洞，不露底色了；没有这一个，写实、白模、铸铜、铸铁、钢铁几片拍出来几乎一样，表面改坏了对图也看不出来。
  d.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "cylinder", frame: { o: [0.1, -0.9, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [0.6, 0.6, 0.7], segments: 24 } }], { label: "unpainted" });
  return packageBytes(file.copy(), streamZipCodec);
}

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
