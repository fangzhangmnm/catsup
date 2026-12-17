// test/paint-64-split.test.ts —— 绘制工单第 64 刀：把一个图层按颜色拆成几个（paint.split_layer_by_color、读法 paintLayerColors）和图层行「…」里的弹窗。
// created 2026-12-15 by Claude Opus 5.5。对照都是算出来的：拆出来的几层叠回去和拆之前逐字节比；每个 texel 归哪一种拿笨办法（逐个比距离）重算。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { paintLayerColors, paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, PAINT_LAYER_GUID, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { pointedLayer } from "../src/user-space/interaction/pointed-layer.ts";
import { DIALOG_CANCEL, DIALOG_CONFIRM, DIALOG_GROUP, HIERARCHY_LIST, HIERARCHY_WINDOW, MODE_ITEM, PAINT_LAYERS_LIST } from "../src/user-space/interaction/ui-interface.ts";
import { readPalette } from "../src/controller/palette-value.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
const RED: [number, number, number] = [1, 0, 0], DARK_RED: [number, number, number] = [0.8, 0, 0], BLUE: [number, number, number] = [0, 0, 1], GREEN: [number, number, number] = [0, 1, 0];
/** 根 = 一个方块，画布几个图块大；底下那一层：三张面红、两张暗红、一张蓝；上面一层一张面绿。 */
function scene() {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 150 } }]);
  const bottom = paintLayers(d.reader, ROOT)![0].id;
  const top = (api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "上色" } }])[0] as { layer: number }).layer;
  const fill = (layer: number, faces: number[], color: [number, number, number]): ApiCall => ({ name: "paint.fill", args: { asset: ROOT, layer, faces: Int32Array.from(faces), color } });
  for (const c of [fill(bottom, [0, 1, 2], RED), fill(bottom, [3, 5], DARK_RED), fill(bottom, [4], BLUE), fill(top, [5], GREEN)]) api.runGesture([c]);
  const blob = (): Painting => d.reader.blob(IMAGE) as Painting;
  const pixels = (layer: number): Uint8ClampedArray => { const k = blob().kernel!, v = k.layerTree!.view(); return k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height); };
  return { d, api, bottom, top, blob, pixels, run: (c: ApiCall) => api.runGesture([c])[0], names: () => paintLayers(d.reader, ROOT)!.map((l) => l.name).join() };
}
type S = ReturnType<typeof scene>;
type Out = { layers: { part: number; layer: number; texels: number }[] };
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const count = (px: Uint8ClampedArray): number => { let n = 0; for (let o = 3; o < px.length; o += 4) if (px[o]) n++; return n; };
/** 几层叠回一份；同一个 texel 两层都有 = 红。 */
function together(s: S, layers: readonly number[]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(s.pixels(layers[0]).length);
  for (const l of layers) { const px = s.pixels(l); for (let o = 0; o < px.length; o += 4) if (px[o + 3]) { eq(out[o + 3], 0, "一个 texel 只归一层"); out.set(px.subarray(o, o + 4), o); } }
  return out;
}
const split = (layer: number, parts: [string, string][]): ApiCall => ({ name: "paint.split_layer_by_color", args: { asset: ROOT, layer, parts: parts.map(([color, name]) => ({ color, name })) } });

describe("绘制工单第 64 刀：按颜色拆图层", () => {
  it("代表色：占得多的在前，texel 数加起来 = 不是空白的；空的图层 = 空；每次一样", () => {
    const s = scene(), got = paintLayerColors(s.d.reader, ROOT, "color", s.bottom, 3)!;
    eq(got.map((c) => c.color).join().slice(0, 7), "#ff0000"); eq([...got.map((c) => c.color)].sort().join(), ["#0000ff", "#cc0000", "#ff0000"].join());
    eq(got.reduce((n, c) => n + c.texels, 0), count(s.pixels(s.bottom)));
    for (let i = 1; i < got.length; i++) assert(got[i - 1].texels >= got[i].texels, "多的在前");
    eq(JSON.stringify(paintLayerColors(s.d.reader, ROOT, "color", s.bottom, 3)), JSON.stringify(got));
    eq(paintLayerColors(s.d.reader, ROOT, "color", s.bottom, 8)!.length, 3, "只有三种颜色，要八种也是三种");
    const empty = (s.run({ name: "paint.add_layer", args: { asset: ROOT, name: "空" } }) as { layer: number }).layer;
    eq(paintLayerColors(s.d.reader, ROOT, "color", empty, 4)!.length, 0); eq(paintLayerColors(s.d.reader, ROOT, "color", 9999, 4), null);
  });
  it("拆出来的几层叠回去 = 原来那一层；每个 texel 归最近的颜色；在原来的位置；属性照抄；合成的图不变；一步撤销", async () => {
    const s = scene();
    s.run({ name: "paint.set_layer", args: { asset: ROOT, layer: s.bottom, opacity: 0.5 } });
    const before = s.pixels(s.bottom), picture = s.blob().picture()!.rgba.slice(), v = s.blob().kernel!.layerTree!.view();
    assert(v.width > 256 || v.height > 256, "画布不止一个图块");
    const out = s.run(split(s.bottom, [["#ff0000", "红"], ["#0000ff", "蓝"], ["#00ff00", "没有人要"]])) as Out;
    eq(out.layers.map((l) => l.part).join(), "0,1", "没有 texel 归它的不建"); eq(s.names(), "红,蓝,上色");
    const ids = out.layers.map((l) => l.layer);
    assert(same(together(s, ids), before), "叠回去逐字节一样");
    out.layers.forEach((l) => eq(l.texels, count(s.pixels(l.layer))));
    const red = s.pixels(ids[0]);
    for (let o = 0; o < before.length; o += 4) if (before[o + 3]) eq(red[o + 3] > 0, (before[o] - 255) ** 2 + before[o + 2] ** 2 < before[o] ** 2 + (before[o + 2] - 255) ** 2, "归近的那一种");
    eq(paintLayers(s.d.reader, ROOT)!.slice(0, 2).map((l) => l.opacity).join(), "0.5,0.5");
    assert(same(new Uint8ClampedArray(s.blob().picture()!.rgba), new Uint8ClampedArray(picture)), "合成的图不变");
    s.d.undo(); assert(same(s.pixels(s.bottom), before), "撤一步回去"); eq(paintLayers(s.d.reader, ROOT)!.length, 2);
    s.d.redo(); assert(same(together(s, ids), before), "重做"); eq(s.names(), "红,蓝,上色");
  });
  it("同一步里先填再拆：刚填的也拆进去", () => {
    const s = scene();
    const out = s.api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer: s.bottom, faces: Int32Array.of(5), color: BLUE } }, split(s.bottom, [["#ff0000", "红"], ["#0000ff", "蓝"]])])[1] as Out;
    const blue = out.layers[1].texels; s.d.undo();
    assert(blue > (s.run(split(s.bottom, [["#ff0000", "红"], ["#0000ff", "蓝"]])) as Out).layers[1].texels, "多了刚填的那一张面");
  });
  it("做不了的说一句、不写", () => {
    const s = scene(), step = s.d.topHistoryStep();
    const refused = (c: ApiCall, code: string): void => { try { s.run(c); } catch { /* 说了就行 */ } assert(s.api.lastComments().some((x) => x.code === code), `${code}：${JSON.stringify(s.api.lastComments())}`); };
    refused(split(9999, [["#ff0000", "a"], ["#0000ff", "b"]]), "layerNotFound");
    refused(split(s.bottom, [["red", "a"], ["#0000ff", "b"]]), "colorNotRight");
    refused(split(s.bottom, [["#ff0000", "a"]]), "nothingToSplit");
    refused(split(s.top, [["#ff0000", "a"], ["#00ff00", "b"]]), "nothingToSplit");
    refused(split(s.bottom, Array.from({ length: 64 }, (_, i): [string, string] => [`#0000${i.toString(16).padStart(2, "0")}`, `${i}`])), "tooManyLayers");
    eq(s.names().endsWith("上色"), true); eq(paintLayers(s.d.reader, ROOT)!.length, 2); eq(s.d.topHistoryStep(), step, "历史里没有多");
  });
  it("图层行的「…」：弹窗里看色块和占比，改拆几个从原来的样子重拆；取消像没做过；确定 = 一步，点着的跟着", () => {
    const s = scene(), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
    wb.view.set(ACTIVE_PATH, [], SCENE);
    const port: DocumentPort = { state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }), cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {} };
    const colorNaming = { sets: [{ id: "a", label: "甲" }, { id: "b", label: "乙" }], initial: "a", name: (set: string, color: string) => (set === "a" ? (color === "#0000ff" ? "蓝" : "红") : color) };
    const k = assembleInteraction({ doc: commandsThroughApi(s.d, s.api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
      keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: port, colorNaming });
    k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW); k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    const open = (layer: number): void => { const row = k.ui.display.lists[PAINT_LAYERS_LIST]!.rows.find((r) => r.id.startsWith(`l:${layer}:`))!; k.ui.list(PAINT_LAYERS_LIST, { kind: "menu", row: row.id, item: row.menu!.find((m) => m.label.startsWith("按颜色拆分"))!.id }); };
    const chips = () => k.ui.display.dialog!.sections.flatMap((x) => x.fields).filter((f) => f.def.kind === "palette"), swatches = () => readPalette(chips()[0].value)!, step = s.d.topHistoryStep();
    for (const bad of ["", "{}", '[{"color":"red","label":"","note":""}]', '[{"color":"#ff0000"}]', 3]) eq(readPalette(bad), null); eq(readPalette("[]")!.length, 0);
    open(s.top); eq(k.ui.display.dialog, null, "只有一种颜色 = 不开弹窗，说一句");
    open(s.bottom);
    eq(swatches().map((w) => w.label).join(), "红,红 2,蓝", "占得多的在前，重名加序号"); eq(s.names(), "红,红 2,蓝,上色", "预演里已经拆开");
    assert(swatches().every((w) => /^(<1|\d+)%$/.test(w.note)) && chips().length === 1 && chips()[0].readOnly);
    const was = chips()[0].value; k.ui.set(chips()[0].group, chips()[0].key, "[]"); eq(chips()[0].value, was, "算出来的格改不了");
    k.ui.set(DIALOG_GROUP, "count", 2); eq(swatches().length, 2); eq(paintLayers(s.d.reader, ROOT)!.length, 3, "从原来的样子重拆，不叠加");
    k.ui.set(DIALOG_GROUP, "set", "b"); assert(swatches().every((w) => w.label === w.color), "换一套色名");
    k.ui.act(DIALOG_CANCEL); eq(paintLayers(s.d.reader, ROOT)!.length, 2); eq(s.d.topHistoryStep(), step);
    const guidAt = (i: number): string => paintLayers(s.d.reader, ROOT)![i].guid;
    wb.view.set(PAINT_LAYER_GUID, guidAt(1), SCENE);   // 点着上面那一层
    open(s.bottom); eq(swatches().length, 2, "记得上一次拆几个"); k.ui.set(DIALOG_GROUP, "count", 3); k.ui.act(DIALOG_CONFIRM);
    eq(paintLayers(s.d.reader, ROOT)!.length, 4); eq(pointedLayer(s.d.reader, ROOT, "color", wb.view.get(PAINT_LAYER_GUID, SCENE))!.layer.id, s.top, "点着的还是原来那一层");
    s.d.undo(); eq(paintLayers(s.d.reader, ROOT)!.length, 2, "一步"); eq(s.d.topHistoryStep(), step);
    wb.view.set(PAINT_LAYER_GUID, guidAt(0), SCENE); open(s.bottom); k.ui.act(DIALOG_CONFIRM);
    eq(wb.view.get(PAINT_LAYER_GUID, SCENE), guidAt(2), "拆的就是点着的 = 点着拆出来的最上面一个");
  });
});
