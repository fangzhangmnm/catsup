// test/paint-37-ora-merged.test.ts —— 绘制工单第 37 刀的验收：存进 ORA 的合成图（mergedimage.png）是真的字节，不是全透明的占位。
// created 2026-12-14 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照是算出来的：
//   · 画一笔、存包，解开那张图的 ORA：mergedimage.png = 存之前 picture() 的字节（逐字节），不是全 0；缩略图也不是全透明。
//   · 抄一份（clone）再存：抄的那一刻的合成图跟着走（折回、抄一份走的是同一个 _foldMerged）。
//   没测的：折回那一处（文档的历史里有这张画的步时折不回去，Node 里不好造）；浏览器里显卡丢了时的占位（第 38 刀）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { TIP_STRIDE } from "../src/utilities/tip-coverage/index.ts";
import { zipUnpack } from "../src/paint/kernel/src/backend/zip.ts";
import { decodePngToBytes } from "../src/paint/kernel/src/backend/png-codec.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap";
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
const RED: ApiCommandMap["paint.stroke"]["brush"] = { color: [0.9, 0.1, 0.1], hardness: 1, accumulate: "max" };

/** 根 = 一个 1 米见方的方块，开始画，在第 0 块的中间画一笔红的。 */
function painted(): Document {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 48 } }]);
  const o = texelOwnersOf(d).of(ROOT, COL)!, poly = o.polygonOn(o.blockFaces[0][0])!;
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(o.blockFaces[0][0], u / (poly.length / 2), v / (poly.length / 2))!;
  const tips = new Float64Array(TIP_STRIDE); tips.set([at[0], at[1], at[2], 0.2, 1]);
  api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips, brush: RED } }]);
  return d;
}
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
/** 存进去的合成图 a 对 picture() 的 b：alpha 逐字节一样；alpha 不是 0 的 texel 的 RGB 逐字节一样。
 *  alpha 是 0 的 texel 的 RGB 不比：画画内核的编码器写之前 defringe（绘制工单第 58 刀收的内核 v0.14.98 起），那里填的是最近的不透明颜色。 */
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] !== b[i + 3]) { assert(false, `${what}：第 ${i >> 2} 个 texel 的 alpha：${a[i + 3]} ≠ ${b[i + 3]}`); return; }
    if (b[i + 3] === 0) continue;
    for (let c = 0; c < 3; c++) if (a[i + c] !== b[i + c]) { assert(false, `${what}：第 ${i >> 2} 个 texel 通道 ${c}：${a[i + c]} ≠ ${b[i + c]}`); return; }
  }
};
/** 一份 ORA 字节里的合成图和缩略图。 */
async function previewsOf(ora: Uint8Array): Promise<{ merged: { data: Uint8ClampedArray; w: number; h: number }; thumb: Uint8ClampedArray }> {
  const files = await zipUnpack(new Blob([ora as BlobPart]));
  assert(files["mergedimage.png"] !== undefined && files["Thumbnails/thumbnail.png"] !== undefined, "ORA 里有合成图和缩略图");
  return { merged: await decodePngToBytes(files["mergedimage.png"]), thumb: (await decodePngToBytes(files["Thumbnails/thumbnail.png"])).data };
}

describe("绘制工单第 37 刀：存进 ORA 的合成图交真的字节", () => {
  it("存包：mergedimage.png = 存之前的 picture()，逐字节；缩略图不是全透明", async () => {
    const d = painted(), pic = paintingOf(d).picture()!, want = pic.rgba.slice();
    assert(want.some((x) => x !== 0), "画到了");
    const files = await savedFiles(d), ora = [...files].filter(([path]) => path.includes(IMAGE) && path.endsWith(".ora"));
    eq(ora.length, 1, `包里这张图的 ORA（包里的文件：${[...files.keys()].join(", ")}）`);
    const { merged, thumb } = await previewsOf(ora[0][1]);
    eq(merged.w, pic.width); eq(merged.h, pic.height);
    same(merged.data, want, "合成图");
    assert(thumb.some((x, i) => (i & 3) === 3 && x !== 0), "缩略图有不透明的像素");
  });
  it("抄一份再存：抄的那一刻的合成图跟着走", async () => {
    const d = painted(), want = paintingOf(d).picture()!.rgba.slice();
    const copy = paintingOf(d).clone();
    const { merged } = await previewsOf(await copy.toBytes());
    same(merged.data, want, "抄的那一份的合成图");
    copy.release();
  });
});
