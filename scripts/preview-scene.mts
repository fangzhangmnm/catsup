// scripts/preview-scene.mts —— 看画风用的那个预览场景，在 node 里照产品的登记单建好、存成一个包：带贴图的方块 + 侧面软边、顶盖硬边的圆柱 + 一个没画过的小圆柱（露出画风自己的表面）。
// created 2026-12-14 by Claude Opus 5.5（原来在 probe-screen-preview.mts 里）；2026-12-16 拆出来（画风的数据工单第 103 件），多了可以顺手写进包里的工作台。FLOOR=1 = 加一块地板。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/registry.ts";   // 产品的注册单照脚本的公共口拿（2026-12-11：以前自己抄一份、直接 import 自由建模，撞自由建模这个模块的边那条守卫，还少了 UV 那张）
import { Painting } from "../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, newDocumentFile, packageBytes, type WriteExtras } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { POINT_POSITION_UNIT, unitEntry } from "../src/utilities/units/index.ts";
import { openWorkbench, type Workbench } from "../src/user-space/workbench/index.ts";
import { WORKBENCH_PLACE, exportWorkbench, workbenchClient } from "../src/user-space/workbench/files.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
installDomParserShim();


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
/** 场景存成一个包。workbench = 顺手写进包里的工作台（画风、模式、相机……，scope = 交给它的那个编辑器场景）；不给 = 不写，打开照默认。 */
export async function packageOf(workbench?: (wb: Workbench, scene: Guid) => void): Promise<Uint8Array> {
  const enc: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: S, height: S, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: S, h: S }, bytes: pixels() } }] }), { ...OPTS, whenNoMergedImage: "write-transparent-placeholder" } as never);
  const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
  const painting = { name: "probe-painting", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "probe.painting", run: (w, p, a) => { w.setBlob(p, (a as { guid: Guid }).guid, new Painting(ora, OPTS)); return null; } } as never); } };
  let n = 0;
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)), tenants: [{ place: WORKBENCH_PLACE, client: workbenchClient(WORKBENCH_KEYS) }] }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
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
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet" }, default_value: [null, null] }, values } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ], { label: "uv" });
  // 没画过的小圆柱：UV 那一列之后才加，新的角照 default_value 的 null 填 = 在图上没有位置 = 露出画风自己的表面（颜色、金属、粗糙）。2026-12-16 加（屏幕和画风工单第 67 件）：
  //   透明的斜带从绘制工单第 61 刀起是洞，不露底色了；没有这一个，写实、白模、铸铜、铸铁、钢铁几片拍出来几乎一样，表面改坏了对图也看不出来。
  d.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "cylinder", frame: { o: [0.1, -0.9, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [0.6, 0.6, 0.7], segments: 24 } }], { label: "unpainted" });
  const extras: WriteExtras = {};
  if (workbench) { const wb = openWorkbench(WORKBENCH_KEYS); workbench(wb, SCENE as Guid); Object.assign(extras, { tenants: { catsup_workbench: exportWorkbench(wb) } }); }
  return packageBytes(file.copy(extras), streamZipCodec);
}
