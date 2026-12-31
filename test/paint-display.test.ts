// test/paint-display.test.ts —— 绘制工单第 4 刀的验收：带 UV 列、图、image_mapping 的文档，经显示入口交给渲染引擎的是什么。
// created 2026-12-09 by Claude Fable 5.2。
//   一份文档：根 = 一个 mesh 的方块；角上加一列 UVMap（每个角的值 = 它的点的位置照一条固定的式子算的）；一张图（画的包装，从 ora 的字节建，收着）；根上写 image_mapping。
//   对照都是算出来的：UV 属性的每一格 = 同一个三角形顶点的位置照同一条式子算的；像素 = 造那张画时写进去的字节。
//   常驻的是「存了再开」那一条（包里的文件夹叫 images、主 JSON 叫 image.json，再开回来显示入口交的一样）；别的是开发时用的。
//   有角是 NaN 的面：「存了再开」那一条里倒角一条边（绘制工单第 3 刀合了之后补的）。没测的：渲染引擎画出来的样子（无头浏览器的截图探针 scripts/probe-paint-display.mjs）。
import type { Call, Json } from "../src/document-model/undo/index.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { defineChecked } from "./checked-command-kit.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { PAINT_REGISTRATION, openPaintImagePixels, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, inspectPackage, newDocumentFile } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { gid, runAny } from "./document-walk-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), W = 4, H = 2;
const GRAPHICS = softPaintingGraphics();   // 合成是画画内核的事（绘制工单第 11 刀）：Node 里 = 内核自带的软件的显卡接口
const OPTS = { wroteWith: "catsup paint-display test", warn: (m: string) => { throw new Error(`painting warned: ${m}`); }, graphics: () => GRAPHICS };
/** 造那张画时写进去的像素：每一格都不一样，有不透明的、半透明的、全透明的。 */
const PIXELS = ((): Uint8ClampedArray => { const p = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { p[4 * i] = 10 + 20 * i; p[4 * i + 1] = 200 - 15 * i; p[4 * i + 2] = 7 * i; p[4 * i + 3] = i === 3 ? 0 : i === 5 ? 128 : 255; } return p; })();
async function oraBytes(): Promise<Uint8Array> {
  const x: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: W, height: H, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: PIXELS.slice() } }] }), { ...OPTS, whenNoMergedImage: "write-transparent-placeholder" } as never);
  return x instanceof Uint8Array ? x : new Uint8Array(await x.arrayBuffer());
}
/** 写一个 property（整个值）。 */
const setProperty = (guid: Guid, name: string, value: Json): Call => ({ name: "document.asset.set_property_values", args: { asset: guid, at: [], ids: [name], values: [value] } });
/** 一个角的 UV = 它的点的位置照这一条算的（只为了有一个算得出来的对照）。 */
const uvOf = (x: number, y: number, z: number): [number, number] => [Math.fround(1 + 2 * x + 0.5 * z), Math.fround(3 * y + 0.25 * z)];

/** 测试命令：往一样东西上放一张画（放 blob 的底层命令只会放一段字节）。 */
const blobRegistration = (ora: Uint8Array) => Object.freeze({
  name: "testkit-painting",
  commands(reg: CommandRegistry<AssetWriter>): void {
    defineChecked(reg, { name: "testkit.painting", tier: "high", doc: "Test only: puts a painting (folded, from ora bytes) on an asset.", params: { guid: { schema: { kind: "guid" }, doc: "the image" } },
      run(w, p, a) { w.setBlob(p, a.guid as Guid, new Painting(ora, OPTS)); return null; } });
  },
});
const options = (ora: Uint8Array): DocumentOptions => { let n = 0; return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, PAINT_REGISTRATION, blobRegistration(ora)], unstamped: STANDARD_UNSTAMPED, devChecks: true }; };

function scene(ora: Uint8Array, mapping: Json | undefined): Document {
  const d = withGeometryReadings(createDocument(options(ora)));
  runAny(d, [
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "testkit.painting", args: { guid: IMAGE } },
  ], { label: "scene" });
  // 角上的 UV 列（值由 writeUvs 另写）
  runAny(d, [
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
    ...(mapping === undefined ? [] : [setProperty(ROOT, "image_mapping", mapping)]),
  ], { label: "uv" });
  return d;
}
/** 把每个角的 UV 写成它的点的位置照 uvOf 算的：位置从显示交出来的三角形读（米），角从「三角形顶点的位置 = 哪个点」对回去。 */
function writeUvs(d: Document, src: AssetSceneSource): void {
  const r = d.reader, corner = r.table(ROOT, "corner")!, cp = corner.column("point"), g = src.geometry(ROOT)!;
  // 点的行号 → 位置（米）：从显示的点那一批读
  const pts = g.points!, at = new Map<number, [number, number, number]>();
  for (let i = 0; i < pts.count; i++) at.set(pts.point[i], [pts.attributes.position.array[3 * i], pts.attributes.position.array[3 * i + 1], pts.attributes.position.array[3 * i + 2]]);
  const rows: number[] = [], values: number[] = [];
  for (let c = 0; c < corner.end; c++) { if (!corner.alive(c)) continue; const p = at.get(cp[c])!; rows.push(c); values.push(...uvOf(p[0], p[1], p[2])); }
  runAny(d, [{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: "UVMap", indices: rows, values } }], { label: "uv values" });
}
const MAPPING = { items: { color: { image: { own: IMAGE }, uv: "UVMap" }, tile_uv: { uv: "UVMap" } } };
/** 等摊开的那一下（它是异步的）。 */
const settle = (): Promise<void> => new Promise((ok) => setTimeout(ok, 30));

describe("绘制工单第 4 刀：image_mapping 的每一行、UV 列、图的像素经显示入口交给渲染引擎", () => {
  it("每一行照名字交；UV 属性的每一格 = 那个三角形顶点的角上的值；不带图的行没有 texture", async () => {
    const d = scene(await oraBytes(), MAPPING), images = openPaintImagePixels(d, (m) => { throw new Error(m); }), src = new AssetSceneSource(d, ROOT, images);
    writeUvs(d, src);
    const g = src.geometry(ROOT)!;
    eq(JSON.stringify(g.imageMapping), JSON.stringify([{ name: "color", texture: IMAGE, uv: "uv:UVMap", texels: "texels:UVMap" }, { name: "tile_uv", uv: "uv:UVMap", texels: "texels:UVMap" }]), "两行照名字排好；写同一列 = 同一个属性");
    const uv = g.tris.attributes["uv:UVMap"], P = g.tris.attributes.position.array;
    assert(uv !== undefined && uv.size === 2 && uv.array.length === 2 * g.tris.count, "UV 属性：每个三角形顶点两格");
    let bad = 0;
    for (let i = 0; i < g.tris.count; i++) { const want = uvOf(P[3 * i], P[3 * i + 1], P[3 * i + 2]); if (uv.array[2 * i] !== want[0] || uv.array[2 * i + 1] !== want[1]) bad++; }
    eq(bad, 0, "每一格都是那个顶点的角上的值");
    eq(src.geometry(ROOT) === g, true, "没动的时候两次问是同一份");
    src.dispose(); images.close();
  });
  it("图的像素：收着时 = null、这一下叫它摊开；摊开好了记进账，再问 = 造画时写进去的字节", async () => {
    const d = scene(await oraBytes(), MAPPING), images = openPaintImagePixels(d, (m) => { throw new Error(m); }), src = new AssetSceneSource(d, ROOT, images), cur = src.cursor();
    eq(cur.take(), null, "开账后的第一次 = 全部重拿");
    eq(src.texture(IMAGE), null, "还收着");
    eq(JSON.stringify(cur.take()!.textures), "[]", "摊开还没好");
    await settle();
    eq(JSON.stringify(cur.take()!.textures), JSON.stringify([IMAGE]), "摊开好了：这张图记进账");
    const px = src.texture(IMAGE)!;
    if ("onGraphics" in px) throw new Error("expected pixels as bytes (Node: the paint kernel does not share a graphics context)");
    eq(`${px.width}x${px.height}`, `${W}x${H}`);
    // 交出来的是画画内核合成的那一份（绘制工单第 11 刀）：完全透明的格合成出来是 0 0 0 0（造画时写在那一格上的颜色看不见，合成不带着）
    const composed = Array.from(PIXELS); for (let i = 0; i < W * H; i++) if (composed[4 * i + 3] === 0) composed[4 * i] = composed[4 * i + 1] = composed[4 * i + 2] = 0;
    eq(Array.from(px.rgba).join(","), composed.join(","), "sRGB、不预乘、行从上到下，逐字节（完全透明的格 = 0 0 0 0）");
    eq(JSON.stringify(cur.take()!.textures), "[]", "没再变");
    eq(src.texture(gid(9)), null, "不在的图 = null");
    eq(src.texture(ROOT), null, "不是图的东西 = null");
    src.dispose(); images.close();
  });
  it("别人先叫它解开的（开局交互内核先叫，2026-12-30）：显示来问时正在解开，解开好了照样记进账、拿得到像素", async () => {
    const d = scene(await oraBytes(), MAPPING), images = openPaintImagePixels(d, (m) => { throw new Error(m); }), src = new AssetSceneSource(d, ROOT, images), cur = src.cursor();
    cur.take();
    const first = readyPaintImage(d.reader, IMAGE);   // 没经过显示
    eq((d.reader.blob(IMAGE) as Painting).state, "unfolding");
    eq(src.texture(IMAGE), null, "正在解开"); eq(src.texture(IMAGE), null, "再问一次也一样");
    eq(JSON.stringify(cur.take()!.textures), "[]", "还没好");
    await images.ready();   // 导出一份副本拍封面之前等的就是它
    await first;
    eq(JSON.stringify(cur.take()!.textures), JSON.stringify([IMAGE]), "解开好了：记进账，一次");
    assert(src.texture(IMAGE) !== null, "拿得到像素");
    eq(JSON.stringify(cur.take()!.textures), "[]", "没再变");
    src.dispose(); images.close();
    // 解不开的：ready 照样等得到头，说一句
    const said: string[] = [], bad = scene(new Uint8Array([1, 2, 3, 4]), MAPPING), broken = openPaintImagePixels(bad, (m) => { said.push(m); });
    readyPaintImage(bad.reader, IMAGE).catch(() => { /* 叫的那一头自己说 */ });
    eq(broken.pixels(IMAGE), null); await broken.ready();
    eq(said.length, 1, "说一句"); eq(broken.pixels(IMAGE), null); await broken.ready(); eq(said.length, 1, "不再试");
    broken.close();
  });
  it("读到不对劲的不替人修：uv 写的列不在 = 这一行不交；读不懂的行不交、别的行照交；color_settings 读不了的图 = 没有像素", async () => {
    const ora = await oraBytes();
    const d = scene(ora, { items: { color: { image: { own: IMAGE }, uv: "NoSuchColumn" }, a: { uv: "UVMap" }, b: { image: "not a reference", uv: "UVMap" }, c: {}, d: 3 } });
    const images = openPaintImagePixels(d, (m) => { throw new Error(m); }), src = new AssetSceneSource(d, ROOT, images);
    eq(JSON.stringify(src.geometry(ROOT)!.imageMapping), JSON.stringify([{ name: "a", uv: "uv:UVMap", texels: "texels:UVMap" }]), "只有读得懂、列在的那一行");
    eq(Object.keys(src.geometry(ROOT)!.tris.attributes).filter((k) => k.startsWith("uv:")).join(" "), "uv:UVMap");
    runAny(d, [setProperty(ROOT, "image_mapping", { items: [] })], { label: "bad" });
    eq((src.geometry(ROOT)!.imageMapping ?? []).length, 0, "items 不是字典 = 一行都不交");
    runAny(d, [setProperty(IMAGE, "color_settings", { data: "label", colorspace: "sRGB", alpha_mode: "STRAIGHT" })], { label: "label" });
    eq(src.texture(IMAGE), null, "不认识的 data：这张图的像素这个程序读不了");
    await settle();
    eq(src.texture(IMAGE), null, "等多久都一样（没有去摊开它）");
    src.dispose(); images.close();
  });
  it("image_mapping 只住定义：部件的覆盖里写它，命令拒", async () => {
    const d = scene(await oraBytes(), MAPPING), PART = gid(40), HOST = gid(41);
    runAny(d, [{ name: "document.asset.add", args: { asset: HOST, type: "definitions", properties: {} } }], { label: "host" });
    let threw = "";
    try { runAny(d, [{ name: "document.part.add", args: { owner: HOST, entry: { guid: PART, asset: ROOT, override: { image_mapping: MAPPING } } } }], { label: "part" }); } catch (e) { threw = String(e); }
    const items = d.reader.find(HOST, ["parts", "items"]);
    assert(threw !== "" || items === undefined || (Array.isArray(items) && items.length === 0), `写不进覆盖里（${threw || "没有抛、也没有加上"}）`);
  });
});

describe("绘制工单第 4 刀：存了再开", () => {
  it("包里图的文件夹叫 images、主 JSON 叫 image.json、两个 property 带着号；再开回来，显示入口交的行、UV、像素和存之前一样", async () => {
    const ora = await oraBytes(), blobs = { ora: (bytes: Uint8Array) => new Painting(bytes, OPTS) };
    const build = (): ReturnType<typeof documentBuild> => { const b = documentBuild(options(ora)); return (contents) => withGeometryReadings(b(contents)); };
    const file = newDocumentFile({ build: build(), blobs }, { conventions: {}, writtenBy: "test" }), d = file.document;
    // 和上面同一份场景，建在这份文件的文档里
    runAny(d, [
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
      { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
      { name: "testkit.painting", args: { guid: IMAGE } },
      { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
      setProperty(ROOT, "image_mapping", MAPPING),
    ], { label: "scene" });
    let wrote = false;
    const look = async (doc: Document): Promise<string> => {
      const images = openPaintImagePixels(doc, (m) => { throw new Error(m); }), src = new AssetSceneSource(doc, ROOT, images);
      if (doc === d && !wrote) { writeUvs(doc, src); wrote = true; }
      src.texture(IMAGE); await settle();
      const g = src.geometry(ROOT)!, px = src.texture(IMAGE)!;
      if ("onGraphics" in px) throw new Error("expected pixels as bytes");
      const out = JSON.stringify({ rows: g.imageMapping, uv: Array.from(g.tris.attributes["uv:UVMap"].array), px: [px.width, px.height, Array.from(px.rgba)] });
      src.dispose(); images.close();
      return out;
    };
    await look(d);   // 这一下把 UV 写上
    // 有角是 NaN 的面（绘制工单第 3 刀合了之后补的，2026-12-09）：倒角带是凭空长出来的面，UV 列的 default_value 是 null，它的角没有位置
    runAny(d, [{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.2 } }], { label: "bevel" });
    const before = await look(d);
    assert(before.includes("null"), "倒角带的顶点的 UV 是 NaN（拍成 JSON 是 null），原样交给渲染引擎");
    const files = await file.copy().files();
    const paths = [...files.keys()];
    assert(paths.includes(`workpiece/images/${IMAGE}/image.json`) && paths.includes(`workpiece/images/${IMAGE}/image.ora`), `图在 workpiece/images/ 里：${paths.filter((p) => p.includes(IMAGE)).join(" ")}`);
    const main = JSON.parse(new TextDecoder().decode(files.get(`workpiece/images/${IMAGE}/image.json`)!)) as Record<string, { _version?: string }>;
    eq(main.color_settings._version, "1.0.0", "color_settings 是有定义的 property：号写在它的值里");
    const rootJson = JSON.parse(new TextDecoder().decode(files.get(`workpiece/definitions/${ROOT}/properties.json`)!)) as Record<string, { _version?: string }>;
    eq(rootJson.image_mapping._version, "1.1.0", "image_mapping 同样");
    const door = await inspectPackage(memoryFiles(files), { build: build(), blobs });
    eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
    const again = await door.open();
    assert(again.document.reader.blob(IMAGE) instanceof Painting, "格式是 ora 的内容照工厂建回一张画");
    eq(await look(again.document), before, "显示入口交的和存之前一样");
  });
});
