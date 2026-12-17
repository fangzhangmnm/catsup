// test/paint-33-layers-page.test.ts —— 绘制工单第 33 刀：大纲窗的「图层」页；点着哪一层就画哪一层。
// created 2026-12-14 by Claude Opus 5.5。开发时用的测试；对照都从文档、工作台里读（paintLayers、视图的两格），不抄期望的整份值。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, PAINT_LAYER_GUID, PAINT_LAYERS_COLLAPSED, PAINT_TARGET, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { exportWorkbench, importWorkbench } from "../src/user-space/workbench/files.ts";
import { pointedLayer } from "../src/user-space/interaction/pointed-layer.ts";
import { DIALOG_CONFIRM, HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, MODE_ITEM, PAINT_LAYERS_LIST, type ListAction } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 根 = 一个方块，已经开始画（一张 image、一个图层）；现在在根这一层。大纲窗开在图层页。 */
function rig(o: { readonly noCanvas?: boolean } = {}) {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  if (!o.noCanvas) api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }]);
  const doc = commandsThroughApi(d, api);
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [], SCENE);
  const cam = new OrbitCamera();
  const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
  k.ui.act(MODE_ITEM + "paint");   // 图层页只在绘制模式露
  k.ui.act(HIERARCHY_WINDOW);
  k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
  const page = () => k.ui.display.lists[PAINT_LAYERS_LIST]!;
  const act = (a: ListAction) => k.ui.list(PAINT_LAYERS_LIST, a);
  const layers = () => paintLayers(d.reader, ROOT)!;
  const pointed = () => pointedLayer(d.reader, ROOT, wb.view.get(PAINT_TARGET, SCENE), wb.view.get(PAINT_LAYER_GUID, SCENE))!;
  const rowOf = (layer: number) => page().rows.find((r) => r.id.startsWith(`l:${layer}:`))!;
  const tap = (row: string) => act({ kind: "tap", row, clicks: 1, shift: false, ctrl: false });
  return { d, api, wb, k, page, act, layers, pointed, rowOf, tap };
}

describe("绘制工单第 33 刀：图层页", () => {
  it("列出这一层的定义的每张画和它的图层，最上面的图层排在最前；点着的那一个带 selected", () => {
    const r = rig();
    const rows = r.page().rows;
    eq(rows[0].id, "i:color"); eq(rows[0].depth, 0);
    eq(rows.filter((x) => x.depth === 1).map((x) => x.label).join(","), [...[...r.layers()].reverse().map((l) => l.name), "背景"].join(","));   // 最后一行 = 这张画的背景（绘制工单第 61 刀）
    assert(r.rowOf(r.pointed().layer.id).marks.includes("selected"), "点着的 = 没写过 = 最上面那一个");
  });
  it("新建图层 = 一步，点着新的那一个；点一行 = 写视图的 GUID，不进撤销", () => {
    const r = rig();
    const had = r.layers().map((l) => l.id);
    r.act({ kind: "command", command: "paint_layers.add" });
    eq(r.layers().length, had.length + 1);
    const fresh = r.layers().find((l) => !had.includes(l.id))!;
    eq(r.pointed().layer.id, fresh.id, "点着新的");
    r.d.undo(); eq(r.layers().length, had.length, "新建 = 一步，撤销一次回去"); r.d.redo();
    const bottom = r.layers()[0];
    const undoBefore = r.d.canUndo();
    r.tap(r.rowOf(bottom.id).id);
    eq(r.wb.view.get(PAINT_LAYER_GUID, SCENE), bottom.guid);
    eq(r.pointed().layer.id, bottom.id);
    eq(r.d.canUndo(), undoBefore, "点一行不是命令");
  });
  it("划过几行的眼睛 = 一步都改成和第一行一样；Alt+点 = 只显示这一层，再 Alt+点 = 都显示；「…」上移下移", () => {
    const r = rig();
    r.act({ kind: "command", command: "paint_layers.add" });
    r.act({ kind: "command", command: "paint_layers.add" });
    const ids = r.layers().map((l) => l.id);
    r.act({ kind: "status", rows: ids.map((id) => r.rowOf(id).id), alt: false });
    assert(r.layers().every((l) => !l.visible), "划过的都藏起");
    r.d.undo();
    assert(r.layers().every((l) => l.visible), "一步：撤销一次都回来");
    r.act({ kind: "status", rows: [r.rowOf(ids[1]).id], alt: true });
    eq(r.layers().map((l) => l.visible).join(), "false,true,false", "solo");
    r.act({ kind: "status", rows: [r.rowOf(ids[1]).id], alt: true });
    assert(r.layers().every((l) => l.visible), "再 Alt+点 = 都显示");
    const top = r.pointed().layer.id;
    assert(r.rowOf(top).menu !== undefined, "点着的那一行带「…」");
    r.act({ kind: "menu", row: r.rowOf(top).id, item: "down" });
    eq(r.layers()[r.layers().length - 2].id, top, "下移一格");
    eq(r.pointed().layer.id, top, "点着的跟着");
    r.act({ kind: "menu", row: r.rowOf(top).id, item: "bottom" });
    eq(r.layers()[0].id, top, "移到最下");
  });
  it("「…」每一行都有、对着那一行：没点着的那一行「删掉」= 删它、点着的不变；「设置」= 先点着它再展开抽屉", () => {
    const r = rig();
    r.act({ kind: "command", command: "paint_layers.add" });
    r.act({ kind: "command", command: "paint_layers.add" });
    const [a, b, c] = r.layers();
    eq(r.pointed().layer.id, c.id);
    assert(r.rowOf(a.id).menu !== undefined, "没点着的行也有「…」");
    r.act({ kind: "menu", row: r.rowOf(a.id).id, item: "remove" });
    eq(r.layers().map((l) => l.id).join(), [b.id, c.id].join(), "删的是那一行");
    eq(r.pointed().layer.id, c.id, "点着的不变");
    r.act({ kind: "menu", row: r.rowOf(b.id).id, item: "drawer" });
    eq(r.pointed().layer.id, b.id, "点着了它");
    assert(r.rowOf(b.id).drawer !== undefined, "抽屉展开");
  });
  it("眼睛 = paint.set_layer 的 visible，一步，撤销回去；改名同样", () => {
    const r = rig();
    const l = r.layers()[0];
    r.act({ kind: "status", rows: [r.rowOf(l.id).id], alt: false });
    eq(r.layers()[0].visible, false);
    assert(r.rowOf(l.id).marks.includes("hidden"), "藏着的行带 hidden");
    r.d.undo();
    eq(r.layers()[0].visible, true);
    r.act({ kind: "rename", row: r.rowOf(l.id).id, name: "  线稿 " });
    eq(r.layers()[0].name, "线稿");
    const before = r.layers()[0].name;
    r.act({ kind: "rename", row: r.rowOf(l.id).id, name: "   " });
    eq(r.layers()[0].name, before, "空名字不改");
  });
  it("拖着换先后：把最上面的拖到最下面 = paint.move_layer 到 0；点着的跟着那一层走", () => {
    const r = rig();
    r.act({ kind: "command", command: "paint_layers.add" });
    r.act({ kind: "command", command: "paint_layers.add" });
    const top = r.layers()[r.layers().length - 1];
    eq(r.pointed().layer.id, top.id);
    r.act({ kind: "drop", row: r.rowOf(top.id).id, parent: "i:color", before: null });   // 排最后 = 显示里最下面 = 最底下
    eq(r.layers()[0].id, top.id, "到了最底下");
    eq(r.pointed().layer.id, top.id, "点着的跟过去");
    eq(r.wb.view.get(PAINT_LAYER_GUID, SCENE), top.guid);
  });
  it("抽屉：再点一次点着的那一行 = 展开（里面一格不透明度），改了 = 改那一层；再点收起；点别的图层 = 收起", () => {
    const r = rig();
    r.act({ kind: "command", command: "paint_layers.add" });
    const [low, high] = r.layers();
    eq(r.rowOf(high.id).drawer, undefined, "开头收着");
    r.tap(r.rowOf(high.id).id);   // high 本来就点着 = 展开
    const f = r.rowOf(high.id).drawer?.find((x) => x.key === "opacity");
    assert(f !== undefined, "展开了，里面有不透明度");
    eq(f!.value, high.opacity);
    r.k.ui.set(LIST_GROUP, "opacity", 0.5);
    eq(r.pointed().layer.opacity, 0.5);
    eq(r.rowOf(high.id).drawer?.find((x) => x.key === "opacity")?.value, 0.5, "抽屉里的值跟着");
    r.act({ kind: "tap", row: r.rowOf(high.id).id, clicks: 2, shift: false, ctrl: false });
    assert(r.rowOf(high.id).drawer !== undefined, "连点的第二下不算");
    r.tap(r.rowOf(high.id).id);
    eq(r.rowOf(high.id).drawer, undefined, "再点收起");
    r.tap(r.rowOf(high.id).id);
    r.tap(r.rowOf(low.id).id);
    eq(r.pointed().layer.id, low.id);
    eq(r.rowOf(high.id).drawer, undefined, "点别的图层：原来的抽屉收起");
    eq(r.rowOf(low.id).drawer, undefined, "新点着的也是收着");
  });
  it("删掉 = 点着它下面那一个；只剩一层时删掉灰着", () => {
    const r = rig();
    const removeCmd = () => r.page().commands.find((c) => c.id === "paint_layers.remove")!;
    assert(removeCmd().disabled !== undefined, "只有一层：灰着");
    r.act({ kind: "command", command: "paint_layers.add" });
    const [low, high] = r.layers();
    eq(r.pointed().layer.id, high.id);
    r.act({ kind: "command", command: "paint_layers.remove" });
    eq(r.layers().map((l) => l.id).join(), String(low.id));
    eq(r.pointed().layer.id, low.id);
  });
  it("工具仪表盘：绘制模式里一格只读的 UV 读数；自由建模里没有", () => {
    const r = rig();
    r.k.ui.act(MODE_ITEM + "freeform");
    assert(r.k.ui.display.toolConfig.bar.every((f) => f.key !== "paintUv"), "自由建模：没有");
    r.k.ui.act(MODE_ITEM + "paint");
    const f = r.k.ui.display.toolConfig.bar.find((x) => x.key === "paintUv");
    assert(f !== undefined && f.readOnly === true, "绘制模式：有、只读");
  });
  it("没有画布 = 一颗「创建画布…」，点了开画笔的那个弹窗；确定 = 这一层有了画，页上列出来", () => {
    const r = rig({ noCanvas: true });
    const c = r.page().commands.find((x) => x.id === "paint_layers.create_canvas");
    assert(c !== undefined && c.label === "创建画布…" && !c.disabled, "有那一颗钮");
    eq(r.page().rows.length, 0);
    r.act({ kind: "command", command: "paint_layers.create_canvas" });
    assert(r.k.ui.display.dialog !== null, "开了弹窗");
    r.k.ui.act(DIALOG_CONFIRM);
    assert(r.page().rows.some((x) => x.depth === 1), "有了图层");
    assert(r.page().commands.every((x) => x.id !== "paint_layers.create_canvas"), "钮没了");
  });
  it("页签只在绘制模式露：换回自由建模 = 图层页签没了、开着的换回层级；再进绘制模式页签回来", () => {
    const r = rig();
    const tabs = () => (r.k.ui.display.lists[HIERARCHY_LIST] ?? r.k.ui.display.lists[PAINT_LAYERS_LIST])!.pages.map((p) => p.id);
    assert(tabs().includes(PAINT_LAYERS_LIST), "绘制模式：有图层页签");
    r.k.ui.act(MODE_ITEM + "freeform");
    eq(r.k.ui.display.lists[PAINT_LAYERS_LIST], null, "图层页关了");
    assert(r.k.ui.display.lists[HIERARCHY_LIST] !== null, "换回层级");
    assert(!tabs().includes(PAINT_LAYERS_LIST), "页签没了");
    r.k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    eq(r.k.ui.display.lists[PAINT_LAYERS_LIST], null, "点不到藏着的页");
    r.k.ui.act(MODE_ITEM + "paint");
    assert(tabs().includes(PAINT_LAYERS_LIST), "回来了");
  });
  it("点着的图层存进工作台、存了再开还在（视图的 paint_layer_guid）", () => {
    const r = rig();
    r.act({ kind: "command", command: "paint_layers.add" });
    r.tap(r.rowOf(r.layers()[0].id).id);
    const wb2 = openWorkbench(WORKBENCH_KEYS);
    eq(importWorkbench(wb2, JSON.parse(JSON.stringify(exportWorkbench(r.wb)))).length, 0, "都读得懂");
    eq(wb2.view.get(PAINT_LAYER_GUID, SCENE), r.layers()[0].guid);
  });
  it("撤销、脚本挪了图层，点着的还是原来那一层；它没了 = 照最上面的，回来了又是它（层次控件工单第 3 刀）", () => {
    const r = rig(), remove = (layer: number) => r.api.runGesture([{ name: "paint.remove_layer", args: { asset: ROOT, semantic: "color", layer } }]);
    r.act({ kind: "command", command: "paint_layers.add" }); r.act({ kind: "command", command: "paint_layers.add" });
    const [a, b, c] = r.layers();
    r.tap(r.rowOf(b.id).id);
    r.api.runGesture([{ name: "paint.move_layer", args: { asset: ROOT, semantic: "color", layer: b.id, to: 2 } }]); eq(r.pointed().layer.id, b.id, "脚本挪了它"); eq(r.layers()[2].id, b.id);
    r.d.undo(); eq(r.pointed().layer.id, b.id, "撤销"); eq(r.layers()[1].id, b.id);
    remove(a.id); eq(r.pointed().layer.id, b.id, "删了下面的"); r.d.undo(); eq(r.pointed().layer.id, b.id);
    remove(b.id); eq(r.pointed().layer.id, c.id, "它没了 = 最上面的"); r.d.undo(); eq(r.pointed().layer.id, b.id, "回来了又是它");
  });
  it("没点过（照最上面的）时把最上面那一个往下挪：点着的跟着它", () => {
    const r = rig();
    r.api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, semantic: "color", name: "上" } }]);
    eq(r.wb.view.get(PAINT_LAYER_GUID, SCENE), null);
    const top = r.pointed().layer.id;
    r.act({ kind: "menu", row: r.rowOf(top).id, item: "down" });
    eq(r.pointed().layer.id, top); eq(r.layers()[0].id, top);
  });
  it("画那一行能折，收着的住视图、跟着文件走；收着时新出来的图层 = 展开、闪；开窗那一次不闪（层次控件工单第 2 刀）", () => {
    const r = rig(), fresh = () => r.page().rows.filter((x) => x.marks.includes("fresh")).map((x) => x.id).join();
    eq(r.page().rows[0].caret, "open"); eq(fresh(), "");
    r.act({ kind: "expand", row: "i:color", open: false });
    eq(r.page().rows.length, 1); eq(r.page().rows[0].caret, "closed");
    eq(r.wb.view.get(PAINT_LAYERS_COLLAPSED, SCENE).join(), IMAGE);
    const wb2 = openWorkbench(WORKBENCH_KEYS); importWorkbench(wb2, JSON.parse(JSON.stringify(exportWorkbench(r.wb)))); eq(wb2.view.get(PAINT_LAYERS_COLLAPSED, SCENE).join(), IMAGE);
    r.act({ kind: "command", command: "paint_layers.add" });
    eq(fresh(), r.rowOf(r.pointed().layer.id).id); eq(r.wb.view.get(PAINT_LAYERS_COLLAPSED, SCENE).length, 0);
  });
  it("右键一行 = 界面照 contextMenu 弹那一行的「…」；层级页照旧交回交互", () => {
    const r = rig();
    eq(r.page().contextMenu, true);
    r.k.ui.list(PAINT_LAYERS_LIST, { kind: "page", page: HIERARCHY_LIST });
    eq(r.k.ui.display.lists[HIERARCHY_LIST]!.contextMenu, undefined);
  });
  it("从背景那一行的眼睛起手往上划 = 只开关背景；从图层起手划到背景 = 背景不跟", () => {
    const r = rig(), bg = () => r.page().rows.find((x) => x.id === "b:color")!.marks.includes("hidden"), l = r.rowOf(r.layers()[0].id).id, was = bg();
    r.act({ kind: "status", rows: ["b:color", l], alt: false }); eq(bg(), !was); eq(r.layers()[0].visible, true);
    r.act({ kind: "status", rows: [l, "b:color"], alt: false }); eq(bg(), !was); eq(r.layers()[0].visible, false);
  });
  it("老文件里的 paint_layer（位置）不读：点着最上面一层，别的照读，存的时候原样写回", () => {
    const r = rig(); r.act({ kind: "command", command: "paint_layers.add" });
    const files = JSON.parse(JSON.stringify(exportWorkbench(r.wb))), text = JSON.stringify(files);
    const old = JSON.parse(text.replace(/"paint_layer_guid":\{[^}]*\}/, `"paint_layer":{"${SCENE}":0}`).replace(/("paint_target":\{"version":)"1\.2\.0"/, '$1"1.1.0"'));
    assert(JSON.stringify(old).includes('"paint_layer":') && !JSON.stringify(old).includes("paint_layer_guid"), "造出来的是老样子");
    const wb2 = openWorkbench(WORKBENCH_KEYS); importWorkbench(wb2, old);
    eq(wb2.view.get(PAINT_LAYER_GUID, SCENE), null); eq(wb2.view.get(PAINT_TARGET, SCENE), "color");
  });
});
