// 绘制返工工单第 11 刀的核对：调色的预览走伪图层，和现在这样落进图层，合成出来一样不一样。created 2026-12-16 by Claude Opus 5.5。
// 用法：node experiments/20261216-adjust-through-pseudo-layer/run.mts
// 做法：伪图层的图 = 调过的颜色、alpha 处处 1（空白的格 0），合成时照「锁透明度」盖（_overlays 在这里临时改，产品里没有这一格）；再真的跑一遍 paint.* 命令，两张合成好的图逐字节比。软件的显卡接口。
import { installDomParserShim } from "../../src/paint/kernel/test/xml-shim.mjs";
import { APIRegistry } from "../../src/systems/api/index.ts";
import type { ApiCall } from "../../src/systems/api/registry.ts";
import { paintLayers } from "../../src/systems/paint/index.ts";
import type { Painting } from "../../src/paint-blob/painting.ts";
import { getFilterKernel } from "../../src/paint/kernel/src/backend/filters/index.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";
import { gid } from "../../test/document-walk-kit.ts";
import { softPaintingGraphics } from "../../test/painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), graphics = softPaintingGraphics();
const d = withGeometryReadings(productDocument([], () => graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
api.runGesture([
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
  { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
]);
api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 150 } }]);
const p = d.reader.blob(IMAGE) as Painting;
const bottom = paintLayers(d.reader, ROOT)![0]!.id;
api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer: bottom, faces: Int32Array.of(0, 1, 2), color: [0.8, 0.3, 0.2] } }]);
const top = (api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "top" } }])[0] as { layer: number }).layer;
api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer: top, faces: Int32Array.of(0), color: [0.2, 0.5, 0.7] } }]);
// 半透明的格：直接往图层里写一块随机的颜色和 alpha（含 1、2 这种很淡的，含 0）
const raw = p as unknown as { _leaf(id: number): { applyRegionDiff(x: number, y: number, w: number, h: number, px: Uint8ClampedArray): unknown }; _allow: boolean; _picDirty: string; _overlays(): { lockAlpha: boolean }[] };
{ const N = 200, px = new Uint8ClampedArray(4 * N * N);
  let s = 7; const r = (): number => (s = (s * 48271) % 2147483647) & 255;
  for (let i = 0; i < px.length; i += 4) { const a = i % 12 === 0 ? r() % 4 : r(); if (a) { px[i] = r(); px[i + 1] = r(); px[i + 2] = r(); px[i + 3] = a; } }
  raw._allow = true; const t = p.kernel!.begin("noise"); raw._allow = false;
  raw._leaf(top).applyRegionDiff(10, 10, N, N, px); t.commit(); raw._picDirty = "all";
  api.runGesture([{ name: "paint.set_layer", args: { asset: ROOT, layer: top, name: "noise" } }]); }   // 绕过命令写的那一下并进这一步，后面的撤销退不到它

const was = raw._overlays.bind(p);
raw._overlays = () => was().map((o) => ({ ...o, lockAlpha: true }));
const picture = (): Uint8Array => p.picture()!.rgba.slice();
const worst = (a: Uint8Array, b: Uint8Array): [number, number] => { let n = 0, m = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; m = Math.max(m, Math.abs(a[i]! - b[i]!)); } return [n, m]; };
const cases: [string, Record<string, unknown>, ApiCall][] = [
  ["hsb", { hue: 40, saturation: -30, brightness: 10, contrast: 50 }, { name: "paint.hue_saturation", args: { asset: ROOT, layer: top, hue: 40, saturation: -30, brightness: 10, contrast: 50 } }],
  ["colorBalance", { mR: 60, mB: -40 }, { name: "paint.color_balance", args: { asset: ROOT, layer: top, midtones: [60, 0, -40] } }],
];
for (const set of [{}, { opacity: 0.6 }] as const) {
  if (Object.keys(set).length) api.runGesture([{ name: "paint.set_layer", args: { asset: ROOT, layer: top, ...set } }]);
  for (const [filter, params, call] of cases) {
    const { width: W, height: H } = p.size()!, k = p.kernel!, src = k.layerTiles.tilesetPixels(k.layerTree!.leafById(top)!.pixelsRef)!.getRegion(0, 0, W, H);
    const out = new Uint8ClampedArray(src.length), f = getFilterKernel(filter), mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = src[4 * i + 3] ? 255 : 0;
    f.bake(src, out, { ...f.defaults(), ...params }, mask, W, H);
    for (let i = 0; i < mask.length; i++) if (mask[i]) out[4 * i + 3] = 255; else out.fill(0, 4 * i, 4 * i + 4);
    const plain = picture(), box = { x: 0, y: 0, w: W, h: H };
    const cut = (r: { x: number; y: number; w: number; h: number }): Uint8Array => { const o = new Uint8Array(4 * r.w * r.h); for (let y = 0; y < r.h; y++) o.set(out.subarray(4 * ((r.y + y) * W + r.x), 4 * ((r.y + y) * W + r.x + r.w)), 4 * y * r.w); return o; };
    p.pseudoLayer(top).show({ erase: false, box, pixels: cut }, box);
    const preview = picture(); p.pseudoLayer(top).clear();
    const back = worst(picture(), plain);
    api.runGesture([call]); const landed = picture(); d.undo();
    console.log(filter, JSON.stringify(set), `画布 ${W}x${H}`, "调色改了", worst(plain, landed)[0], "个字节；预览和落层差", ...worst(preview, landed).map((x, i) => (i ? `（最大 ${x} 级）` : `${x} 个字节`)), "；清掉之后和原来差", back[0]);
  }
}
