// test/import-1-layer-pixels.test.ts —— 导入工单第一期第 1 刀（= 绘制工单第 93 刀）的验收：paint.add_layer 带 pixels、rect = 新图层的像素照给的位图。
// created 2026-12-18 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 一块不透明的像素放在矩形里，别的图层空白、背景关着：合成好的图 = 矩形里逐字节是给的、外面全是 0。
//   · 一步：撤销 = 图层的单子和像素回到开头；重做 = 回到做完那一刻（逐字节）。
//   · 普通的数的清单和 Uint8ClampedArray 进去一样；above 照常管插在哪。
//   · 存了再开：像素都在。
//   · 做不了的说一句，文档不变：只给了一样、矩形伸出画布、不是整数、字节数不对。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall, ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { paintLayers, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), DENSITY = 48;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Scene = { d: Document; api: APIRegistry };
/** 根 = 一个 1 米见方的方块，已经开始画（一张 image、一个空白的图层），背景关着。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
  return { d, api };
}
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document) => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
const layersOf = (d: Document) => { const l = paintLayers(d.reader, ROOT); if (!l) throw new Error("no layers"); return l; };
const listOf = (d: Document): string => JSON.stringify(layersOf(d).map((l) => [l.id, l.name]));
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i >> 2} 个 texel 通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};
/** 一块不透明的像素（颜色各不一样）。 */
function block(w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < w * h; i++) px.set([(i * 37 + 5) & 255, (i * 11 + 90) & 255, (i * 53) & 255, 255], 4 * i);
  return px;
}
/** 整张画布：矩形里是 px，外面全是 0。 */
function expected(width: number, height: number, rect: { x: number; y: number; w: number; h: number }, px: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(4 * width * height);
  for (let y = 0; y < rect.h; y++) out.set(px.subarray(4 * y * rect.w, 4 * (y + 1) * rect.w), 4 * ((rect.y + y) * width + rect.x));
  return out;
}

describe("导入工单第一期第 1 刀：拿一批像素新建图层", () => {
  it("像素逐字节照给的，矩形外空白；一步，撤销、重做逐字节", () => {
    const s = scene(), size = paintingOf(s.d).size()!, list0 = listOf(s.d), pic0 = pictureOf(s.d);
    const rect = { x: 3, y: 5, w: 17, h: 9 }, px = block(rect.w, rect.h);
    assert(rect.x + rect.w <= size.width && rect.y + rect.h <= size.height, "矩形在画布里");
    const out = run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "照片", pixels: px, rect } }) as { layer: number };
    eq(layersOf(s.d).at(-1)!.id, out.layer, "不给 above = 最上面"); eq(layersOf(s.d).at(-1)!.name, "照片");
    const want = expected(size.width, size.height, rect, px), list1 = listOf(s.d);
    same(pictureOf(s.d).rgba, want, "合成好的图");
    assert(s.api.undo()); eq(listOf(s.d), list0, "撤销：图层的单子"); same(pictureOf(s.d).rgba, pic0.rgba, "撤销：像素");
    assert(s.api.redo()); eq(listOf(s.d), list1, "重做：图层的单子"); same(pictureOf(s.d).rgba, want, "重做：像素");
  });
  it("普通的数的清单和 Uint8ClampedArray 进去一样；above 管插在哪", () => {
    const a = scene(), b = scene(), rect = { x: 0, y: 0, w: 4, h: 3 }, px = block(rect.w, rect.h), bottom = layersOf(a.d)[0].id;
    run(a, { name: "paint.add_layer", args: { asset: ROOT, name: "上", pixels: px, rect } });
    run(b, { name: "paint.add_layer", args: { asset: ROOT, name: "上", pixels: Array.from(px), rect } });
    same(pictureOf(a.d).rgba, pictureOf(b.d).rgba, "两种数组");
    const mid = run(a, { name: "paint.add_layer", args: { asset: ROOT, name: "中", pixels: px, rect, above: bottom } }) as { layer: number };
    eq(layersOf(a.d).map((l) => l.name).join(), `${layersOf(a.d)[0].name},中,上`); eq(layersOf(a.d)[1].id, mid.layer);
  });
  it("存了再开：像素都在", async () => {
    const s = scene(), rect = { x: 2, y: 1, w: 6, h: 5 };
    run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "照片", pixels: block(rect.w, rect.h), rect } });
    const before = pictureOf(s.d), files = await savedFiles(s.d);
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (bytes: Uint8Array) => new Painting(bytes, scriptPaintingOpts(graphics)) } });
    eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
    const d = withGeometryReadings((await door.open()).document as Document);
    await readyPaintImage(d.reader, IMAGE as Guid);
    same(pictureOf(d).rgba, before.rgba, "再开回来的像素");
  });
  it("做不了的说一句，文档不变", () => {
    const s = scene(), size = paintingOf(s.d).size()!, list = listOf(s.d), pic = pictureOf(s.d), px = block(4, 3);
    const tryAdd = (args: Partial<ApiCommandMap["paint.add_layer"]>, code: string) => {
      eq(run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "x", ...args } }), undefined); eq(said(s), code);
      eq(listOf(s.d), list); same(pictureOf(s.d).rgba, pic.rgba, code);
    };
    tryAdd({ pixels: px }, "pixelsNeedRect");
    tryAdd({ rect: { x: 0, y: 0, w: 4, h: 3 } }, "pixelsNeedRect");
    tryAdd({ pixels: px, rect: { x: size.width - 3, y: 0, w: 4, h: 3 } }, "rectOutsideImage");
    tryAdd({ pixels: px, rect: { x: 0, y: -1, w: 4, h: 3 } }, "rectOutsideImage");
    tryAdd({ pixels: px, rect: { x: 0.5, y: 0, w: 4, h: 3 } }, "rectOutsideImage");
    tryAdd({ pixels: px, rect: { x: 0, y: 0, w: 5, h: 3 } }, "pixelsNotRect");
    tryAdd({ pixels: [1, 2, 300, 4], rect: { x: 0, y: 0, w: 1, h: 1 } }, "badArgs");   // 255 以上的数在 API 登记处查参数时就被拒
  });
});
