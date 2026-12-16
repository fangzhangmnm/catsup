// scripts/probe-paint-62-shot.mts —— 无头看洞的边、chart 的边、笔画的边有没有白边（绘制工单第 62 刀）。
// created 2026-12-15 by Claude Opus 5.5（照 probe-paint-61-shot.mts 改的场景）。用法（先 bash scripts/build.sh）：node scripts/probe-paint-62-shot.mts <输出文件夹> [画风名=文件名 ...]
//   三个方块：边长正好是整格的、边长不是整格的（六张面都填满深色），和每张面正中一笔软边深色的（别处是洞）。
//   填满的两个方块该是实心的：里面、边上出现浅色的点或者细缝 = chart 的边漏了；第三个的笔画外圈发白 = 半透明的 texel 混进了底色。
//   BACKGROUND=on 留着白背景（这时第三个是白方块，前两个的边上照样不该有白点）。拍出来的图由人或者叫这个脚本的会话看。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { softPaintingGraphics } from "../test/painting-kit.ts";
installDomParserShim();

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-62-shot.mts <输出文件夹> [画风名=文件名 ...]");
const ROOT = "00000000-0000-4000-8000-000000000001" as Guid, SCENE = "00000000-0000-4000-8000-000000000002" as Guid, IMAGE = "00000000-0000-4000-8000-000000000003" as Guid;
const GRAPHICS = softPaintingGraphics();

async function packageOf(): Promise<Uint8Array> {
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION], () => GRAPHICS), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  const api = new APIRegistry(d, PRODUCT_API_MODULES);
  const box = (o: [number, number, number], s: number) => ({ name: "mesh.add_primitive" as const, args: { asset: ROOT, kind: "box" as const, frame: { o, x: [1, 0, 0] as [number, number, number], y: [0, 1, 0] as [number, number, number], z: [0, 0, 1] as [number, number, number] }, size: [s, s, s] as [number, number, number] } });
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    box([0, 0, 0], 1), box([1.4, 0, 0], 0.83), box([2.6, 0, 0], 1),
  ], { label: "scene" });
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }], { label: "canvas" });
  const all = (from: number): Int32Array => Int32Array.from([0, 1, 2, 3, 4, 5].map((k) => from + k));
  api.runGesture([
    { name: "paint.fill", args: { asset: ROOT, faces: all(0), color: [0.1, 0.2, 0.5] } },
    { name: "paint.fill", args: { asset: ROOT, faces: all(6), color: [0.5, 0.1, 0.1] } },
  ], { label: "fill" });
  // 第三个方块：六张面的正中各一笔软边的深色（半透明的边），别处是洞
  const tips: number[] = [];
  for (const p of [[2.6, 0.5, 0.5], [3.6, 0.5, 0.5], [3.1, 0, 0.5], [3.1, 1, 0.5], [3.1, 0.5, 0], [3.1, 0.5, 1]]) tips.push(p[0]!, p[1]!, p[2]!, 0.4, 1);
  api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.from(tips), brush: { color: [0.1, 0.35, 0.15], hardness: 0.3, accumulate: "max" } } }], { label: "stroke" });
  if (process.env.BACKGROUND !== "on") api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: false } }], { label: "background off" });
  return packageBytes(file.copy(), streamZipCodec);
}

const bytes = await packageOf();
const W = 1000, H = 700;
const { page, check, st, close } = await openShot(out, { viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const WIN = '.float-win[data-win="viewSettings"]';
const pick = async (label: string): Promise<void> => {
  await page.click(`${WIN} [data-field="look"] button`); await page.waitForTimeout(200);
  const item = page.locator(".wbe-tree-select-leaf", { has: page.getByText(label, { exact: true }) });
  const tabs = page.locator(".wbe-tree-select--tabs .wbe-tab"), pages = Math.max(1, await tabs.count());
  for (let t = 0; t < pages && (await item.count()) === 0; t++) {
    if (t > 0 || pages > 1) { await tabs.nth(t).click(); await page.waitForTimeout(120); }
    for (let i = 0; (await item.count()) === 0 && i < 20; i++) {
      const closed = page.locator('.wbe-tree-select-category[aria-expanded="false"]');
      if (!(await closed.count())) break;
      await closed.first().click(); await page.waitForTimeout(120);
    }
  }
  check((await item.count()) > 0, `画风「${label}」找到了`);
  await item.first().click(); await page.waitForTimeout(600);
};
try {
  await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin], "paint-62.catsup"));
    window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, Buffer.from(bytes).toString("base64"));
  await page.waitForTimeout(1500);
  check(!/读不懂|打不开|不认识/.test((await st()).line), `开起来了：${(await st()).line}`);
  await page.click(".gizmo-fit"); await page.waitForTimeout(150); await page.click(".gizmo-fit"); await page.waitForTimeout(500);
  await page.getByText("自由建模", { exact: false }).first().click(); await page.waitForTimeout(300);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(500);
  await page.keyboard.press("w"); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, "default.png") }); console.log("shot default");
  if (process.env.LAYERS) {   // LAYERS=1 = 打开大纲窗的图层页、点开「背景」那一行的抽屉再拍一张
    await page.click(".gizmo-hier"); await page.waitForTimeout(300);
    await page.locator('.float-win[data-win="hierarchy"]').getByText("图层", { exact: true }).first().click(); await page.waitForTimeout(300);
    await page.locator('.float-win[data-win="hierarchy"]').getByText("背景", { exact: true }).first().click(); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, "layers.png") }); console.log("shot layers");
  }
  for (const arg of process.argv.slice(3)) {
    const [label, file0] = arg.split("="), file = file0 ?? label;
    await page.click(".gizmo-menu"); await page.waitForTimeout(300);
    await pick(label!); await page.waitForTimeout(600);
    await page.click(".gizmo-menu"); await page.waitForTimeout(200);
    await page.mouse.move(W * 0.97, H * 0.5); await page.waitForTimeout(1200);   // 遮蔽停手之后才重烘
    await page.screenshot({ path: path.join(out, `${file}.png`) });
    console.log("shot", file);
  }
} finally { await close(); }
