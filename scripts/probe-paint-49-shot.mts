// scripts/probe-paint-49-shot.mts —— 无头看绘制工单第 49 刀：铸铜这类覆盖的表面也显示画（画是一层漆）、全量光照下的倒角、从实验室抄过来的三种画风。
// created 2026-12-14 by Claude Opus 5.5（照 scripts/probe-paint-34-shot.mts 抄，只换了拍哪几张）。用法：node scripts/probe-paint-49-shot.mts <输出文件夹>
//   文件在 node 里照产品的登记单建：根 = 一个 mesh 的方块；角上一列 UVMap（每个角 = 它的点的位置斜着投到一张 64 × 64 的图上）；
//   一张图（一层的画：四个色块加一条透明的斜带）；根上写 image_mapping。存成包，拖进页面，转两个视角各拍一张。
//   拍出来的图由人（或者叫这个脚本的会话）看；这里只核「页面没报错、提示行没说读不懂」。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { MESH_DISPLAY_REGISTRATION } from "../src/derived-data/display-geometry/from-mesh.ts";
import { productDocumentOptions } from "./gen-commands.mts";   // 产品的注册单照脚本的公共口拿（2026-12-11：以前自己抄一份、直接 import 自由建模，撞自由建模这个模块的边那条守卫，还少了 UV 那张）
import { Painting } from "../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { POINT_POSITION_UNIT, unitEntry } from "../src/utilities/units/index.ts";
installDomParserShim();

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-display.mts <输出文件夹>");
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000002", IMAGE = "00000000-0000-4000-8000-000000000003";
const S = 64, OPTS = { wroteWith: "catsup paint-display probe", warn: (m: string) => console.warn(m) };

/** 四个色块（红、绿、蓝、黄），每块里一格一格深浅相间；一条斜带全透明（露出面自己的灰）。 */
function pixels(): Uint8ClampedArray {
  const p = new Uint8ClampedArray(S * S * 4), base = [[220, 60, 50], [60, 180, 80], [60, 100, 220], [235, 200, 60]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = base[(x < S / 2 ? 0 : 1) + (y < S / 2 ? 0 : 2)], k = ((x >> 2) + (y >> 2)) % 2 ? 1 : 0.8, i = 4 * (y * S + x);
    p[i] = c[0] * k; p[i + 1] = c[1] * k; p[i + 2] = c[2] * k; p[i + 3] = Math.abs(x - y) < 5 ? 0 : 255;
  }
  return p;
}
async function packageOf(): Promise<Uint8Array> {
  const enc: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: S, height: S, nodes: [{ id: 1, name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: S, h: S }, bytes: pixels() } }] }), OPTS as never);
  const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
  const painting = { name: "probe-painting", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "probe.painting", run: (w, p, a) => { w.setBlob(p, (a as { guid: Guid }).guid, new Painting(ora, OPTS)); return null; } } as never); } };
  let n = 0;
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, MESH_DISPLAY_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  d.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "probe.painting", args: { guid: IMAGE } },
  ], { label: "scene" });
  // 每个角的 UV：它的点的位置（米）斜着投到图上
  const r = d.reader, corner = r.table(ROOT, "corner")!, cp = corner.column("point"), pos = r.table(ROOT, "point")!.column("position"), per = unitEntry(POINT_POSITION_UNIT)!.perSI, values: number[] = [];
  for (let c = 0; c < corner.end; c++) { const p = 3 * cp[c], x = pos[p] / per, y = pos[p + 1] / per, z = pos[p + 2] / per; values.push(4 + 40 * x + 16 * z, 4 + 40 * y + 16 * z); }
  d.runGesture([
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "empty", differ: "quiet" } }, values } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ], { label: "uv" });
  return packageBytes(file.copy(), streamZipCodec);
}

const bytes = await packageOf();
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 900, height: 650 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]';
/** 画风选择器（带分页的菜单）：点开，一页一页找这个名字，找到就点。 */
const pick = async (label: string): Promise<void> => {
  await page.click(`${WIN} .view-settings-picker`); await page.waitForTimeout(200);
  const item = page.locator(".menu-item", { has: page.getByText(label, { exact: true }) }).filter({ visible: true });
  const tabs = page.locator(".menu-tab");
  for (let i = 0; (await item.count()) === 0 && i < (await tabs.count()); i++) { await tabs.nth(i).click(); await page.waitForTimeout(150); }
  check((await item.count()) > 0, `画风「${label}」找到了`);
  await item.first().click(); await page.waitForTimeout(600);
};
try {
  { const b = (await page.locator("#board").boundingBox())!; await page.mouse.click(b.x + b.width - 140, b.y + b.height - 170); await page.waitForTimeout(300); }   // 不选着
  await page.click(".gizmo-menu"); await page.waitForTimeout(300);
  await pick("铸铜"); await page.waitForTimeout(900);
  await page.click(".gizmo-menu"); await page.waitForTimeout(200);
  await shot("p49-0-bronze-plain-box.png");   // 没画过的方块：铸铜本色 + 倒角
  await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin], "paint-34-probe.catsup"));
    window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, Buffer.from(bytes).toString("base64"));
  await page.waitForTimeout(1500);
  const line = (await st()).line;
  check(!/读不懂|打不开|不认识/.test(line), `开起来了，提示行：${line}`);
  const cv = (await page.locator("#board").boundingBox())!;
  await page.mouse.click(cv.x + cv.width - 140, cv.y + cv.height - 170);   // 点空处，不选着
  await page.waitForTimeout(300);
  await page.click(".gizmo-menu"); await page.waitForTimeout(300);
  check(await page.locator(WIN).isVisible(), "视图设置开了");
  const looks: readonly (readonly [string, string])[] = [["铸铜", "bronze"], ["铸铁", "cast-iron"], ["钢铁雕塑", "steel"], ["写实白模", "white-model"], ["写实", "realistic"], ["剪纸 · 色纸", "papercut"], ["1-bit 线稿", "one-bit"]];
  for (const [label, file] of looks) {
    await pick(label); await page.waitForTimeout(900);   // 全量光照的遮蔽停手约 0.25 秒后烘
    await page.click(".gizmo-menu"); await page.waitForTimeout(200);   // 收起视图设置，拍干净的画面
    await shot(`p49-${file}.png`);
    await page.click(".gizmo-menu"); await page.waitForTimeout(200);
  }
} finally { await close(); }
