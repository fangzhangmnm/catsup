// scripts/pack-test-model.mts —— 把 Blender 导出的一份多边形网格（scripts/blender-export-polys.py 写的 JSON + 贴图 PNG）包成一份 .catsup 测试文件。
// created 2026-12-14 by Claude Opus 5.5（user 12-14：「catsup 帮我包一个小红帽的测试档，tpose」「四边形。开blender。然后直接丢onedrive appfolder」）。
// 不是导入功能：程序外面的一个脚本，照产品的登记建一份文档、经 API 写进去，再由程序自己的存法写成包；app 只打开自己的格式。
//
// 用法：node scripts/pack-test-model.mts <导出的.json> <输出.catsup>
//
// 写进文档的（都经 API；一步）：
//   · 根定义 = 一份 mesh（名字 = 物体名），开局的编辑器场景指着它（和 app 新建文档的样子一样，见 src/app/boot.ts 的 seedNewDocument）；
//   · 几何 = mesh.replace_all：点（Blender 的世界坐标，本来就是 +Z 朝上、米）、多边形原样（不三角化）、边从多边形的圈里收、棱 = Blender 标的 sharp_edge；
//     全部面光滑 → default_smooth_mode = smooth（照原件：每张面 use_smooth）；
//   · 角上一列 UVMap（float_with_unit，px，两个数）= Blender 的 UV × 贴图的大小，v 上下翻（Blender 的 v 从下往上，image 的第 0 行在最上）；
//   · 一张 image（images，color_settings = 颜色 / sRGB / 不预乘），image_mapping 的 color 一行 own 它、照 UVMap 读；UV map 不交给 auto uv（没有 uv_policy 的条目 = 手动）。
// image 的像素：画的包装没有「整张放像素」的改法，所以先建一张同样大的空白画、存成包，再把包里这张 image 的 ORA 换成画画内核的编码器编的
//   （一个图层 = 贴图）；之后用产品的读法开回来、核对像素和 UV，再用产品的存法存一遍。包里没有缩略图（app 里下次存时拍）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocumentOptions, scriptPaintingOpts } from "./gen-commands.mts";
import { STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { MESH_DISPLAY_REGISTRATION } from "../src/derived-data/display-geometry/from-mesh.ts";
import { documentBuild, inspectPackage, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { memorySink, memorySource, writeZip, zipFiles } from "../src/catsup-file/index.ts";
import { softPaintingGraphics } from "../test/painting-kit.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { decodePngToBytes } from "../src/paint/kernel/src/backend/png-codec.ts";
import { attributeTablesOf, tablesToJson, type AttributeTablesJson } from "../src/utilities/attribute-tables/index.ts";
import { COLOR_SEMANTIC, COLOR_SETTINGS, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW } from "../src/systems/paint/properties.ts";
import { APP_VERSION } from "../src/version.ts";
installDomParserShim();

type Exported = { object: string; points: [number, number, number][]; polys: number[][]; uvs: [number, number][][] | null; sharp_edges: [number, number][]; smooth: boolean[]; images: { png: string; size: [number, number] }[] };
const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error("usage: node scripts/pack-test-model.mts <exported.json> <out.catsup>");
const ex = JSON.parse(readFileSync(src, "utf8")) as Exported;
if (!ex.uvs || ex.images.length !== 1) throw new Error("this script wants one UV layer and one image");
const png = await decodePngToBytes(new Uint8Array(readFileSync(join(dirname(src), ex.images[0].png))));
const W = png.w, H = png.h;

/** 和 app 一样的文档：产品的登记；etag、时间戳照 app 的样子现铸（不用脚本里的 e1、t1）。 */
//   productDocumentOptions 只带命令那一侧的登记单；编辑器场景（root、view_layer）和光滑方式（default_smooth_mode）的定义、不算改过的地方照 src/app/boot.ts 的 documentOptions 补上，
//   不补的话这几个 property 存出去不带号，app 不认（编辑器场景读成 0 个）。
const EXTRA = [EDITOR_SCENE_REGISTRATION, MESH_DISPLAY_REGISTRATION] as unknown as Parameters<typeof productDocumentOptions>[0];
function options(graphics?: () => ReturnType<typeof softPaintingGraphics>): DocumentOptions {
  return { ...productDocumentOptions(EXTRA, graphics), sources: { mintEtag: () => randomUUID(), now: () => new Date().toISOString() }, unstamped: STANDARD_UNSTAMPED };
}
const PAINTING_OPTS = scriptPaintingOpts();
const BLOBS = Object.freeze({ ora: (bytes: Uint8Array) => new Painting(bytes, PAINTING_OPTS) });
const build = (): ((c: Parameters<ReturnType<typeof documentBuild>>[0]) => Document) => { const b = documentBuild(options()); return (c) => withGeometryReadings(b(c)); };
const MANIFEST = { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: `CatsUp ${APP_VERSION} (scripts/pack-test-model.mts)` };

// ── 几何的表
const nP = ex.points.length, edges = new Map<string, number>(), edgeP: number[] = [];
const edgeOf = (a: number, b: number): number => {
  const k = a < b ? `${a},${b}` : `${b},${a}`;
  let e = edges.get(k);
  if (e === undefined) { e = edgeP.length / 2; edges.set(k, e); edgeP.push(a, b); }
  return e;
};
const cP: number[] = [], cNext: number[] = [], cEdge: number[] = [], cUv: number[] = [], fCorner: number[] = [];
ex.polys.forEach((ring, f) => {
  const first = cP.length;
  fCorner.push(first);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], [u, v] = ex.uvs![f][i];
    cP.push(p); cNext.push(first + (i + 1) % ring.length); cEdge.push(edgeOf(p, q)); cUv.push(u * W, (1 - v) * H);
  });
});
const nE = edgeP.length / 2, sharp = new Array<number>(nE).fill(0);
for (const [a, b] of ex.sharp_edges) { const e = edges.get(a < b ? `${a},${b}` : `${b},${a}`); if (e === undefined) throw new Error(`sharp edge ${a}-${b} is not an edge of any face`); sharp[e] = 1; }
if (!ex.smooth.every(Boolean)) throw new Error("not every face is smooth in Blender; this script only writes default_smooth_mode = smooth");
const col = (tuple_size: number, values: number[]) => ({ tuple_size, values });
const zeros = (n: number) => new Array<number>(n).fill(0);

// ── 建文档、写进去（一步）
const file = newDocumentFile({ build: build(), blobs: BLOBS }, MANIFEST), doc = file.document, api = new APIRegistry(doc, PRODUCT_API_MODULES);
const ROOT = randomUUID(), SCENE = randomUUID(), IMAGE = randomUUID(), UV = "UVMap";
api.runGesture([
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: ex.object }, geometry_type: { value: "mesh" }, default_smooth_mode: { mode: "smooth", angle: 30 } } } },
  { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: UV, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "nan", differ: "quiet", interpolation: "linear" } } } },
], { label: "test model" });
// 方块的表照着改：同样的列，换成这份网格（位置的数照方块那一列的样子写：方块 0.5 米 = 500000，所以是微米）
const box = tablesToJson(attributeTablesOf(doc.reader, ROOT)), scale = 500000 / 0.5;
if (box.point.columns.position.values[3] !== 500000) throw new Error("point.position is not stored the way this script expects");
const tables: AttributeTablesJson = {
  active: box.active,
  point: { rows: nP, dead: [], columns: { position: col(3, ex.points.flatMap((p) => p.map((x) => Math.round(x * scale)))), selected: col(1, zeros(nP)) } },
  edge: { rows: nE, dead: [], columns: { point: col(2, edgeP), selected: col(1, zeros(nE)), sharp: col(1, sharp) } },
  corner: { rows: cP.length, dead: [], columns: { point: col(1, cP), next: col(1, cNext), edge: col(1, cEdge), [UV]: col(2, cUv) } },
  face: { rows: fCorner.length, dead: [], columns: { corner: col(1, fCorner), selected: col(1, zeros(fCorner.length)) } },
};
api.runGesture([
  { name: "mesh.replace_all", args: { asset: ROOT, tables } },
  { name: "document.asset.add", args: { asset: IMAGE, type: IMAGE_ASSET_TYPE, properties: { name: { value: COLOR_SEMANTIC }, [COLOR_SETTINGS]: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
  { name: "document.asset.create_blob", args: { asset: IMAGE, format: "ora", spec: { width: W, height: H } } },
  { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: [IMAGE_MAPPING], values: [{ [IMAGE_MAPPING_ITEMS]: { [COLOR_SEMANTIC]: { [MAPPING_ROW.image]: { own: IMAGE }, [MAPPING_ROW.uv]: UV } } }] } },
], { label: "test model" });
const t = attributeTablesOf(doc.reader, ROOT);
if (t.rows("point") !== nP || t.rows("face") !== ex.polys.length) throw new Error("mesh.replace_all did not take the tables");
doc.clearHistory();

// ── 存成包，把这张 image 的 ORA 换成编码器编的（一个图层 = 贴图）
const files = new Map(await file.freeze().files());
const oraPath = [...files.keys()].filter((p) => p.includes(IMAGE) && p.endsWith(".ora"));
if (oraPath.length !== 1) throw new Error(`the package has ${oraPath.length} ORA files for the image`);
const data = { width: W, height: H, nodes: [{ id: 1, name: ex.images[0].png.replace(/\.png$/, ""), visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: png.data } }] };
const ora = await encodeDocToOra(paintingDataToEncodeDoc(data as never), { wroteWith: MANIFEST.writtenBy, mergedBytes: { data: png.data, w: W, h: H } });
files.set(oraPath[0], new Uint8Array(await (ora as Blob).arrayBuffer()));

// ── 用产品的读法开回来、核对（合成用画画内核自带的软件的显卡接口），再用产品的存法存一遍（合成图由程序自己出）
const GRAPHICS = softPaintingGraphics(), CHECK_OPTS = scriptPaintingOpts(() => GRAPHICS);
const CHECK_BLOBS = Object.freeze({ ora: (bytes: Uint8Array) => new Painting(bytes, CHECK_OPTS) });
const checkBuild = (): ((c: Parameters<ReturnType<typeof documentBuild>>[0]) => Document) => { const b = documentBuild(options(() => GRAPHICS)); return (c) => withGeometryReadings(b(c)); };
const sink = memorySink(); await writeZip(files, sink, streamZipCodec);
const door = await inspectPackage(await zipFiles(memorySource(sink.bytes()), streamZipCodec), { build: checkBuild(), blobs: CHECK_BLOBS });
if (door.blocking.length || door.droppable.length) throw new Error(`reopening: ${JSON.stringify([...door.blocking, ...door.droppable])}`);
const again = door.open(), back = again.document, painting = back.reader.blob(IMAGE) as Painting;
await painting.unfold();
const pic = painting.picture();
if (!pic || pic.width !== W || pic.height !== H) throw new Error("the image did not come back as a picture of the same size");
// 核对：alpha 逐格一样；alpha = 255 的格颜色逐位一样；alpha = 0 的格不比颜色（画画内核在透明处不留颜色，贴图 PNG 里那几格存着的颜色读回来是 0）；
//   半透明的格颜色差 ≤ 1（内核预乘存，来回有取整）。
let droppedRgb = 0;
for (let i = 0; i < png.data.length; i += 4) {
  const a = png.data[i + 3];
  if (pic.rgba[i + 3] !== a) throw new Error(`image texel ${i >> 2} alpha differs after reopening: ${pic.rgba[i + 3]} vs ${a}`);
  if (a === 0) { if (png.data[i] | png.data[i + 1] | png.data[i + 2]) droppedRgb++; continue; }
  for (let k = 0; k < 3; k++) if (Math.abs(pic.rgba[i + k] - png.data[i + k]) > (a === 255 ? 0 : 1)) throw new Error(`image texel ${i >> 2} channel ${k} differs after reopening: ${pic.rgba[i + k]} vs ${png.data[i + k]} (alpha ${a})`);
}
if (droppedRgb) console.log(`[pack-test-model] ${droppedRgb} fully transparent texels had a colour in the PNG; the painting keeps no colour there`);
if (!back.reader.has(SCENE) || (back.reader.find(SCENE, ["root"]) as { _version?: unknown } | undefined) === undefined) throw new Error("the editor scene did not come back");
const bt = attributeTablesOf(back.reader, ROOT), bu = bt.column("corner", UV);
for (let i = 0; i < cUv.length; i++) if (Math.abs(bu[i] - cUv[i]) > 1e-9) throw new Error(`corner ${i >> 1} UV differs after reopening`);
console.log(`[pack-test-model] ${ex.object}: ${bt.rows("point")} points, ${bt.rows("edge")} edges (${sharp.filter(Boolean).length} sharp), ${bt.rows("face")} faces (sides ${[...new Set(ex.polys.map((p) => p.length))].sort().join("/")}), ${bt.rows("corner")} corners; image ${W}×${H}, pixels (see above) and UVs the same after reopening`);
writeFileSync(out, await packageBytes(again.freeze(), streamZipCodec));
console.log(`[pack-test-model] wrote ${out}`);
