// test/paint-32-layers.test.ts —— 绘制工单第 32 刀的验收：一张 image 里可以有几个图层，一笔落在点了名的那一层。
// created 2026-12-14 by Claude Fable 5.2。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 两个图层各画一笔，藏起一层 = 只画了另一笔的那张图（逐字节）；不透明度 0 同样；删掉一层同样。
//   · paint.stroke 不给 layer = 落在最上面的一层。
//   · 换先后：两层在同一处各画一笔不透明的，中间那个 texel 的颜色 = 上面那一层的；换回去 = 逐字节一样。
//   · 每条命令 = 历史里一步；撤到头 = 开头，重做到头 = 做完那一刻（逐字节、图层的单子一样，id 不变）。
//   · 同一步里先后落在两个图层的两条 paint.stroke = 两笔，各落各的。
//   · 存了再开：图层的 GUID、名字、先后、看不看得见、不透明度、像素都在。
//   · 做不了的说一句：只剩一层时删、不是这张 image 的图层、名字是空的。
import { apiHandOf } from "./step-hand.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall, ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { paintLayers, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { TIP_STRIDE } from "../src/utilities/tip-coverage/index.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", DENSITY = 48;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Brush = ApiCommandMap["paint.stroke"]["brush"];
const RED: Brush = { color: [0.9, 0.1, 0.1], hardness: 1, accumulate: "max" };
const BLUE: Brush = { color: [0.1, 0.2, 0.9], hardness: 1, accumulate: "max" };

type Scene = { d: Document; api: APIRegistry };
/** 根 = 一个 1 米见方的方块，已经开始画（一张 image、一个图层）。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } }]);   // 背景关掉（绘制工单第 61 刀：新建的画带白色的背景）：这份测试看的是图层的像素，没画的地方要是透明的
  return { d, api };
}
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document): { width: number; height: number; rgba: Uint8Array } => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i >> 2} 个 texel 通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};
const differs = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true; return a.length !== b.length; };
const owners = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
/** 画布上第 k 块多边形中间那一点：画布上的位置和它在头一个主人面上的空间位置。 */
function middleOf(d: Document, k: number): { readonly u: number; readonly v: number; readonly at: [number, number, number] } {
  const o = owners(d), poly = o.polygonOn(o.blockFaces[k][0])!;
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  u /= poly.length / 2; v /= poly.length / 2;
  const at = o.positionOn(o.blockFaces[k][0], u, v);
  if (!at) throw new Error("no position");
  return { u, v, at: [at[0], at[1], at[2]] };
}
const tipsAt = (p: readonly number[], radius: number): Float64Array => { const t = new Float64Array(TIP_STRIDE); t.set([p[0], p[1], p[2], radius, 1]); return t; };
const stroke = (tips: Float64Array, brush: Brush, layer?: number): ApiCall => ({ name: "paint.stroke", args: { asset: ROOT, tips, brush, ...(layer !== undefined ? { layer } : {}) } });
const addLayer = (s: Scene, name: string, above?: number): number => (run(s, { name: "paint.add_layer", args: { asset: ROOT, name, ...(above !== undefined ? { above } : {}) } }) as { layer: number }).layer;
const layersOf = (d: Document) => { const l = paintLayers(d.reader, ROOT); if (!l) throw new Error("no layers"); return l; };
const namesOf = (d: Document): string => layersOf(d).map((l) => l.name).join(",");
const listOf = (d: Document): string => JSON.stringify(layersOf(d));
const texelAt = (pic: { width: number; rgba: Uint8Array }, u: number, v: number): number[] => { const i = 4 * (Math.floor(v) * pic.width + Math.floor(u)); return [...pic.rgba.subarray(i, i + 4)]; };
const historyLength = (d: Document): number => { let n = 0; while (d.undo()) n++; for (let i = 0; i < n; i++) d.redo(); return n; };

/** 两个图层：底下「线稿」上画红的一笔（第 0 块），上面「上色」上画蓝的一笔（第 2 块）。交回两层的 id 和只画了其中一笔的两张对照图。 */
function twoLayers(): { s: Scene; line: number; color: number; onlyRed: Uint8Array; onlyBlue: Uint8Array; red: Float64Array; blue: Float64Array } {
  const s = scene(), red = tipsAt(middleOf(s.d, 0).at, 0.2), blue = tipsAt(middleOf(s.d, 2).at, 0.2);
  const line = layersOf(s.d)[0].id;
  run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: line, name: "线稿" } });
  const color = addLayer(s, "上色");
  run(s, stroke(red, RED, line));
  run(s, stroke(blue, BLUE, color));
  const a = scene(); run(a, stroke(red, RED));
  const b = scene(); run(b, stroke(blue, BLUE));
  return { s, line, color, onlyRed: pictureOf(a.d).rgba, onlyBlue: pictureOf(b.d).rgba, red, blue };
}

describe("绘制工单第 32 刀：一张 image 里的图层", () => {
  it("新建的图层在最上面；一笔落在点了名的那一层：藏起一层 = 只画了另一笔的那张图", () => {
    const { s, line, color, onlyRed, onlyBlue } = twoLayers();
    eq(namesOf(s.d), "线稿,上色");
    eq(layersOf(s.d)[1].id, color);
    const both = pictureOf(s.d).rgba;
    assert(differs(both, onlyRed) && differs(both, onlyBlue), "两笔都看得见");
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: color, visible: false } });
    same(pictureOf(s.d).rgba, onlyRed, "藏起「上色」");
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: color, visible: true } });
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: line, visible: false } });
    same(pictureOf(s.d).rgba, onlyBlue, "藏起「线稿」");
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: line, visible: true } });
    same(pictureOf(s.d).rgba, both, "都露出来");
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: color, opacity: 0 } });
    same(pictureOf(s.d).rgba, onlyRed, "「上色」的不透明度 0");
    eq(layersOf(s.d)[1].opacity, 0);
  });
  it("paint.stroke 不给 layer = 落在最上面的一层", () => {
    const s = scene(), red = tipsAt(middleOf(s.d, 0).at, 0.2), bottom = layersOf(s.d)[0].id;
    const top = addLayer(s, "上色");
    run(s, stroke(red, RED));
    const painted = pictureOf(s.d).rgba;
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: bottom, visible: false } });
    same(pictureOf(s.d).rgba, painted, "藏起底下那一层：画还在");
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: top, visible: false } });
    assert(pictureOf(s.d).rgba.every((v) => v === 0), "藏起最上面那一层：空白");
  });
  it("删一个图层 = 它上面画的没了；above = 排在那一层的正上面", () => {
    const { s, line, color, onlyRed } = twoLayers();
    const mid = addLayer(s, "草稿", line);
    eq(namesOf(s.d), "线稿,草稿,上色");
    run(s, { name: "paint.remove_layer", args: { asset: ROOT, layer: color } });
    eq(namesOf(s.d), "线稿,草稿");
    same(pictureOf(s.d).rgba, onlyRed, "删掉「上色」");
    eq(layersOf(s.d).some((l) => l.id === mid), true);
  });
  it("换先后：同一处两层各画一笔，看到的是上面那一层的；换回去逐字节一样", () => {
    const s = scene(), m = middleOf(s.d, 0), tips = tipsAt(m.at, 0.2), bottom = layersOf(s.d)[0].id, top = addLayer(s, "上色");
    run(s, stroke(tips, RED, bottom));
    run(s, stroke(tips, BLUE, top));
    const first = pictureOf(s.d);
    eq(JSON.stringify(texelAt(first, m.u, m.v)), JSON.stringify([Math.round(0.1 * 255), Math.round(0.2 * 255), Math.round(0.9 * 255), 255]), "上面是蓝的");
    run(s, { name: "paint.move_layer", args: { asset: ROOT, layer: top, to: 0 } });
    eq(layersOf(s.d)[0].id, top);
    eq(JSON.stringify(texelAt(pictureOf(s.d), m.u, m.v)), JSON.stringify([Math.round(0.9 * 255), Math.round(0.1 * 255), Math.round(0.1 * 255), 255]), "换了先后：上面是红的");
    run(s, { name: "paint.move_layer", args: { asset: ROOT, layer: top, to: 1 } });
    same(pictureOf(s.d).rgba, first.rgba, "换回去");
  });
  it("每条命令 = 历史里一步；撤到头 = 开头，重做到头 = 做完那一刻（图层的 id 不变）", () => {
    const s = scene(), before = pictureOf(s.d).rgba, listBefore = listOf(s.d), steps = historyLength(s.d);
    const m = middleOf(s.d, 1), bottom = layersOf(s.d)[0].id, top = addLayer(s, "上色");
    run(s, stroke(tipsAt(m.at, 0.2), RED, bottom));
    run(s, stroke(tipsAt(m.at, 0.15), BLUE, top));
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: top, name: "颜色", opacity: 0.5 } });
    run(s, { name: "paint.move_layer", args: { asset: ROOT, layer: bottom, to: 1 } });
    const third = addLayer(s, "高光");
    run(s, { name: "paint.remove_layer", args: { asset: ROOT, layer: third } });
    eq(historyLength(s.d), steps + 7, "七条命令 = 七步");
    const after = pictureOf(s.d).rgba, listAfter = listOf(s.d);
    for (let i = 0; i < 7; i++) eq(s.d.undo(), true);
    same(pictureOf(s.d).rgba, before, "撤到头");
    eq(listOf(s.d), listBefore, "撤到头：图层的单子");
    for (let i = 0; i < 7; i++) eq(s.d.redo(), true);
    same(pictureOf(s.d).rgba, after, "重做到头");
    eq(listOf(s.d), listAfter, "重做到头：图层的单子");
  });
  it("同一步里先后落在两个图层的两条 paint.stroke = 两笔，各落各的；取消 = 回到开头", () => {
    const { s: want } = twoLayers();
    const s = scene(), red = tipsAt(middleOf(s.d, 0).at, 0.2), blue = tipsAt(middleOf(s.d, 2).at, 0.2), line = layersOf(s.d)[0].id;
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: line, name: "线稿" } });
    const color = addLayer(s, "上色"), steps = historyLength(s.d), blank = pictureOf(s.d).rgba;
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(stroke(red, RED, line)); apiHandOf(s.api).publishFrame();
    apiHandOf(s.api).appendCall(stroke(blue, BLUE, color)); apiHandOf(s.api).publishFrame();
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "手势当中");
    apiHandOf(s.api).cancelGesture();
    same(pictureOf(s.d).rgba, blank, "取消");
    eq(historyLength(s.d), steps);
    s.api.runGesture([stroke(red, RED, line), stroke(blue, BLUE, color)]);
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "落定");
    eq(historyLength(s.d), steps + 1);
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: color, visible: false } });
    const onlyRed = scene(); run(onlyRed, stroke(red, RED));
    same(pictureOf(s.d).rgba, pictureOf(onlyRed.d).rgba, "红的那一笔落在「线稿」上");
  });
  it("同一步里新建图层、在它上面画：一步；撤一次都没了", () => {
    const s = scene(), tips = tipsAt(middleOf(s.d, 3).at, 0.2), steps = historyLength(s.d), before = listOf(s.d);
    apiHandOf(s.api).beginGesture("新建图层并画");
    const made = (apiHandOf(s.api).appendCall({ name: "paint.add_layer", args: { asset: ROOT, name: "上色" } }) as { layer: number }).layer;
    apiHandOf(s.api).appendCall(stroke(tips, RED, made));
    eq(apiHandOf(s.api).commitGesture(), "committed");
    eq(historyLength(s.d), steps + 1);
    assert(!pictureOf(s.d).rgba.every((v) => v === 0), "画到了");
    eq(s.d.undo(), true);
    eq(listOf(s.d), before);
    assert(pictureOf(s.d).rgba.every((v) => v === 0), "撤一次 = 空白、一个图层");
  });
  it("存了再开：图层的 GUID、名字、先后、看不看得见、不透明度、像素都在", async () => {
    const { s, line, color } = twoLayers();
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: line, opacity: 0.5 } });
    const hidden = addLayer(s, "草稿", line);
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: hidden, visible: false } });
    void color;
    const before = pictureOf(s.d), want = layersOf(s.d).map((l) => ({ guid: l.guid, name: l.name, opacity: l.opacity, visible: l.visible, mode: l.mode }));
    const files = await savedFiles(s.d);
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (bytes: Uint8Array) => new Painting(bytes, scriptPaintingOpts(graphics)) } });
    eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
    const d = withGeometryReadings((await door.open()).document as Document);
    await readyPaintImage(d.reader, IMAGE as Guid);
    eq(JSON.stringify(layersOf(d).map((l) => ({ guid: l.guid, name: l.name, opacity: l.opacity, visible: l.visible, mode: l.mode }))), JSON.stringify(want), "图层的单子");
    same(pictureOf(d).rgba, before.rgba, "再开回来的像素");
    const again: Scene = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) }, top = layersOf(d)[2].id;
    run(again, { name: "paint.set_layer", args: { asset: ROOT, layer: top, visible: false } });
    assert(differs(pictureOf(d).rgba, before.rgba), "再开之后图层还是分开的");
  });
  it("做不了的说一句，文档不变", () => {
    const s = scene(), only = layersOf(s.d)[0].id, list = listOf(s.d), steps = historyLength(s.d);
    eq(run(s, { name: "paint.remove_layer", args: { asset: ROOT, layer: only } }), undefined); eq(said(s), "lastLayer");
    eq(run(s, { name: "paint.remove_layer", args: { asset: ROOT, layer: 9999 } }), undefined); eq(said(s), "layerNotFound");
    eq(run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: only } }), undefined); eq(said(s), "nothingToSet");
    eq(run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: only, opacity: 2 } }), undefined); eq(said(s), "opacityNotRight");
    eq(run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "" } }), undefined); eq(said(s), "badArgs");   // 空的名字在 API 登记处查参数时就被拒
    eq(run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "x", above: 9999 } }), undefined); eq(said(s), "layerNotFound");
    eq(run(s, { name: "paint.move_layer", args: { asset: ROOT, layer: only, to: 1 } }), undefined); eq(said(s), "placeNotRight");
    eq(run(s, stroke(tipsAt(middleOf(s.d, 0).at, 0.2), RED, 9999)), undefined); eq(said(s), "layerNotFound");
    eq(run(s, { name: "paint.add_layer", args: { asset: ROOT, semantic: "roughness", name: "x" } }), undefined); eq(said(s), "semanticNotPainted");
    eq(listOf(s.d), list); eq(historyLength(s.d), steps);
  });
});
