// scripts/probe-paint-display.mts —— 无头看：手写一份带 UV 列、图、image_mapping 的文件，拖进新页面，画不画得出图（绘制工单第 4 刀的「做完看得到什么」）。
// created 2026-12-09 by Claude Fable 5.2。用法：node scripts/probe-paint-display.mts <输出文件夹>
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
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { MESH_DISPLAY_REGISTRATION } from "../src/derived-data/display-geometry/from-mesh.ts";
import { MODIFIERS_REGISTRATION } from "../src/systems/modifiers/index.ts";
import { PAINT_REGISTRATION } from "../src/systems/paint/index.ts";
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
  const build = documentBuild({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => new Date().toISOString() }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration, EDITOR_SCENE_REGISTRATION, MESH_DISPLAY_REGISTRATION, MODIFIERS_REGISTRATION, PAINT_REGISTRATION, painting], unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  d.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "probe.painting", args: { guid: IMAGE } },
  ] as never, { label: "scene" });
  // 每个角的 UV：它的点的位置（米）斜着投到图上
  const r = d.reader, corner = r.table(ROOT, "corner")!, cp = corner.column("point"), pos = r.table(ROOT, "point")!.column("position"), per = unitEntry(POINT_POSITION_UNIT)!.perSI, values: number[] = [];
  for (let c = 0; c < corner.end; c++) { const p = 3 * cp[c], x = pos[p] / per, y = pos[p + 1] / per, z = pos[p + 2] / per; values.push(4 + 40 * x + 16 * z, 4 + 40 * y + 16 * z); }
  d.runGesture([
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "empty", differ: "quiet" } }, values } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ] as never, { label: "uv" });
  return packageBytes(file.copy(), streamZipCodec);
}

const bytes = await packageOf();
writeFileSync(path.join(out.replace(/\/$/, ""), "..", "paint-display-probe.catsup"), bytes);
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 900, height: 650 } });
try {
  await shot("paint-0-before.png");
  // 拖进页面
  await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin], "paint-display-probe.catsup"));
    window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, Buffer.from(bytes).toString("base64"));
  await page.waitForTimeout(1500);
  const line = (await st()).line;
  check(!/读不懂|打不开|不认识/.test(line), `开起来了，提示行：${line}`);
  // 包里方块的面都选着（选中色盖住面的颜色）：点一下空处清掉选区再拍
  const cv = await page.locator("#board").boundingBox();
  await page.mouse.click(cv!.x + cv!.width - 140, cv!.y + cv!.height - 170);
  await page.waitForTimeout(300);
  await shot("paint-1-opened.png");
  // 转个视角再拍一张（中键拖）
  await page.mouse.move(cv!.x + cv!.width / 2, cv!.y + cv!.height / 2);
  await page.mouse.down({ button: "middle" }); await page.mouse.move(cv!.x + cv!.width / 2 + 220, cv!.y + cv!.height / 2 - 60, { steps: 8 }); await page.mouse.up({ button: "middle" });
  await page.waitForTimeout(400);
  await shot("paint-2-turned.png");
} finally { await close(); }
