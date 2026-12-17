// test/paint-88-layer-ops.test.ts —— 绘制工单第 88 刀：图层的向下合并、合并全部为新层、复制、清空、混合模式；图层页「…」里的四项和抽屉里的一格。
// created 2026-12-17 by Claude Opus 5.5。对照都是算出来的：合并前后合成好的图比（8 位的合成结果再合成一次，一个通道最多差 1），撤销、重做逐字节比。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { LAYER_BLEND_MODES, paintLayers, paintLayerState } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, PAINT_LAYER_GUID, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { pointedLayer } from "../src/user-space/interaction/pointed-layer.ts";
import { HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, MODE_ITEM, PAINT_LAYERS_LIST } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
const RED: [number, number, number] = [1, 0, 0], BLUE: [number, number, number] = [0, 0, 1], GREEN: [number, number, number] = [0, 1, 0];
/** 根 = 一个方块，画布几个图块大；底下那一层：三张面红、一张蓝（两张空白）；上面一层：一张绿盖在红上、一张绿在空白上。背景关着。 */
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
  for (const c of [fill(bottom, [0, 1, 2], RED), fill(bottom, [3], BLUE), fill(top, [0, 4], GREEN)]) api.runGesture([c]);
  api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
  const blob = (): Painting => d.reader.blob(IMAGE) as Painting;
  const pixels = (layer: number): Uint8ClampedArray => { const k = blob().kernel!, v = k.layerTree!.view(); return k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height); };
  return { d, api, bottom, top, blob, pixels, run: (c: ApiCall) => api.runGesture([c])[0], names: () => paintLayers(d.reader, ROOT)!.map((l) => l.name).join() };
}
type S = ReturnType<typeof scene>;
const picture = (s: S): Uint8Array => s.blob().picture()!.rgba.slice();
const list = (s: S): string => JSON.stringify(paintLayers(s.d.reader, ROOT));
const said = (s: S): string => s.api.lastComments().map((c) => [c.code, (c as { why_not?: string }).why_not].filter(Boolean).join(":")).join();
/** 两份像素每个通道最多差多少（透明的 texel 不比颜色）。 */
function worst(a: ArrayLike<number>, b: ArrayLike<number>): number {
  eq(a.length, b.length);
  let w = 0;
  for (let o = 0; o < a.length; o += 4) { w = Math.max(w, Math.abs(a[o + 3] - b[o + 3])); if (a[o + 3] && b[o + 3]) for (let k = 0; k < 3; k++) w = Math.max(w, Math.abs(a[o + k] - b[o + k])); }
  return w;
}
const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => worst(a, b) === 0;
const C = (name: string, args: object = {}): ApiCall => ({ name, args: { asset: ROOT, ...args } }) as never;

describe("绘制工单第 88 刀：图层的合并、复制、清空、混合模式", () => {
  it("向下合并：合成好的图不变；留下的是下面那一个（id、名字），不透明度 1、正常；一步，撤销重做逐字节回来", () => {
    for (const set of [{}, { opacity: 0.5 }, { mode: "multiply" }, { mode: "screen", opacity: 0.4 }]) {
      const s = scene();
      if (Object.keys(set).length) s.run(C("paint.set_layer", { layer: s.top, ...set }));
      s.run(C("paint.set_layer", { layer: s.bottom, opacity: 0.8, name: "线稿" }));
      const before = picture(s), l0 = list(s);
      eq((s.run(C("paint.merge_layer_down", { layer: s.top })) as { layer: number }).layer, s.bottom);
      const after = picture(s), l1 = paintLayers(s.d.reader, ROOT)!;
      eq(JSON.stringify(l1), JSON.stringify([{ id: s.bottom, guid: l1[0].guid, name: "线稿", mode: "source-over", opacity: 1, visible: true, clippingMask: false, lockAlpha: false }]));
      assert(worst(before, after) <= 1, `${JSON.stringify(set)}：合成好的图差 ${worst(before, after)}`);
      s.d.undo(); eq(list(s), l0); assert(same(picture(s), before), "撤销");
      s.d.redo(); eq(list(s), JSON.stringify(l1)); assert(same(picture(s), after), "重做");
    }
  });
  it("向下合并：最底下的不做、说为什么；空白的也不做、说它是空白的（和画画软件一样）", () => {
    const s = scene(), l0 = list(s);
    eq(paintLayerState(s.d.reader, ROOT, "color", s.bottom)!.mergeDown, "bottom");
    s.run(C("paint.merge_layer_down", { layer: s.bottom })); eq(said(s), "cannotMergeDown:bottom"); eq(list(s), l0);
    const blank = (s.run(C("paint.add_layer", { name: "空" })) as { layer: number }).layer;
    eq(JSON.stringify(paintLayerState(s.d.reader, ROOT, "color", blank)), JSON.stringify({ blank: true, mergeDown: "blank" }));
    s.run(C("paint.set_layer", { layer: s.top, mode: "multiply", opacity: 0.5 }));
    const l1 = list(s), pic = picture(s);
    s.run(C("paint.merge_layer_down", { layer: blank })); eq(said(s), "cannotMergeDown:blank"); eq(list(s), l1); assert(same(pic, picture(s)), "画面不变");
    eq(paintLayerState(s.d.reader, ROOT, "color", s.top)!.mergeDown, null);
  });
  it("背景不合进去：背景显示着时合并，图层里没画的地方还是空白", () => {
    const s = scene();
    s.run(C("paint.set_background", { visible: true }));
    const blank = (): number => { const p = s.pixels(s.bottom), q = paintLayers(s.d.reader, ROOT)!.length > 1 ? s.pixels(s.top) : p; let n = 0; for (let o = 3; o < p.length; o += 4) if (!p[o] && !q[o]) n++; return n; };
    const had = blank(), pic = picture(s);
    assert(had > 0, "有没画的地方");
    s.run(C("paint.merge_layer_down", { layer: s.top }));
    eq(blank(), had); assert(worst(picture(s), pic) <= 1, "看上去不变");
  });
  it("合并全部为新层：新的在最上面、原来的都留着藏起来、像素一个字节不动；看上去不变；一步", () => {
    const s = scene();
    const mid = (s.run(C("paint.duplicate_layer", { layer: s.bottom })) as { layer: number }).layer;
    s.run(C("paint.set_layer", { layer: mid, visible: false }));
    s.run(C("paint.set_layer", { layer: s.top, opacity: 0.5, mode: "multiply" }));
    const before = picture(s), px = [s.bottom, mid, s.top].map((l) => s.pixels(l).slice()), l0 = list(s);
    const made = (s.run(C("paint.merge_all_to_new_layer", { name: "合并 4" })) as { layer: number }).layer;
    eq(paintLayers(s.d.reader, ROOT)!.map((l) => `${l.id}:${l.visible}:${l.mode}:${l.opacity}`).join(), `${s.bottom}:false:source-over:1,${mid}:false:source-over:1,${s.top}:false:multiply:0.5,${made}:true:source-over:1`);
    assert(worst(before, picture(s)) <= 1, "看上去不变");
    [s.bottom, mid, s.top].forEach((l, i) => assert(same(px[i], s.pixels(l)), "原来的不动"));
    s.d.undo(); eq(list(s), l0); assert(same(picture(s), before), "撤销一次");
  });
  it("复制：在原来那个的正上面，设置和像素一样，之后互不相干；清空：texel 没了、图层和设置还在；清过的再清 = 说一句", () => {
    const s = scene();
    s.run(C("paint.set_layer", { layer: s.bottom, opacity: 0.3, mode: "overlay" }));
    const copy = (s.run(C("paint.duplicate_layer", { layer: s.bottom })) as { layer: number }).layer, ls = paintLayers(s.d.reader, ROOT)!;
    eq(ls.map((l) => l.id).join(), [s.bottom, copy, s.top].join());
    assert(ls[1].guid !== ls[0].guid, "抄出来的是新的 GUID"); eq(JSON.stringify({ ...ls[1], id: 0, guid: "" }), JSON.stringify({ ...ls[0], id: 0, guid: "" }));
    const px = s.pixels(s.bottom).slice(); assert(same(px, s.pixels(copy)), "像素一样");
    s.run(C("paint.clear_layer", { layer: copy }));
    assert(s.pixels(copy).every((v) => v === 0), "清空了"); assert(same(px, s.pixels(s.bottom)), "原来那个不动");
    eq(paintLayers(s.d.reader, ROOT)![1].mode, "overlay");
    s.run(C("paint.clear_layer", { layer: copy })); eq(said(s), "layerBlank");
    s.d.undo(); assert(same(px, s.pixels(copy)), "撤销清空");
  });
  it("一条命令改几样 = 一步：撤销一次全退、重做一次全回", () => {
    const s = scene(), l0 = list(s), pic = picture(s);
    s.run(C("paint.set_layer", { layer: s.top, name: "新名", opacity: 0.5, mode: "multiply", clipping_mask: true, lock_alpha: true }));
    const l1 = list(s), after = picture(s); assert(l1 !== l0);
    s.d.undo(); eq(list(s), l0); assert(same(pic, picture(s)), "撤销一次");
    s.d.redo(); eq(list(s), l1); assert(same(after, picture(s)), "重做一次");
  });
  it("混合模式：名单里的每一种都收；不在名单里的说一句；存了再开还在", async () => {
    const s = scene();
    for (const mode of LAYER_BLEND_MODES) { s.run(C("paint.set_layer", { layer: s.top, mode })); eq(paintLayers(s.d.reader, ROOT)![1].mode, mode); }
    const normal = (() => { s.run(C("paint.set_layer", { layer: s.top, mode: "source-over" })); return picture(s); })();
    s.run(C("paint.set_layer", { layer: s.top, mode: "multiply" }));
    assert(!same(normal, picture(s)), "看得出变了");
    s.run(C("paint.set_layer", { layer: s.top, mode: "dissolve" })); eq(said(s), "modeNotRight");
    const again = new Painting(await s.blob().toBytes(), { wroteWith: "test", warn: () => {}, graphics: () => GRAPHICS });
    await again.unfold();
    eq(again.layers()!.map((l) => l.mode).join(), "source-over,multiply"); assert(same(again.picture()!.rgba, picture(s)), "像素一样");
  });
});

describe("绘制工单第 88 刀：图层页", () => {
  const documentPort: DocumentPort = {
    state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
    cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
  };
  function rig() {
    const s = scene(), doc = commandsThroughApi(s.d, s.api), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
    wb.view.set(ACTIVE_PATH, [], SCENE);
    const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
      keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
    k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW);
    k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    const row = (layer: number) => k.ui.display.lists[PAINT_LAYERS_LIST]!.rows.find((r) => r.id.startsWith(`l:${layer}:`))!;
    const menu = (layer: number, item: string): void => k.ui.list(PAINT_LAYERS_LIST, { kind: "menu", row: row(layer).id, item });
    const pointed = (): number => { return pointedLayer(s.d.reader, ROOT, "color", wb.view.get(PAINT_LAYER_GUID, SCENE))!.layer.id; };
    return { s, k, row, menu, pointed, why: (layer: number, item: string) => row(layer).menu!.find((m) => m.id === item)!.disabled };
  }
  it("「…」里的四项：合不了的灰着写原因；点着的跟着留下的、抄出来的那一个", () => {
    const r = rig(), { s } = r;
    eq(r.why(s.bottom, "merge_down"), "下面没有图层了"); eq(r.why(s.top, "merge_down"), undefined); eq(r.why(s.top, "merge_all"), undefined);
    r.menu(s.bottom, "duplicate");
    const copy = paintLayers(s.d.reader, ROOT)![1].id;
    eq(r.pointed(), copy, "点着抄出来的");
    r.menu(copy, "clear"); eq(r.why(copy, "clear"), "这个图层是空白的");
    s.d.undo();
    r.menu(copy, "merge_down"); eq(r.pointed(), s.bottom, "点着的合没了 = 点着留下的");
    r.menu(s.top, "merge_all"); const now = paintLayers(s.d.reader, ROOT)!;
    eq(now.map((l) => l.visible).join(), "false,false,true"); eq(now[2].name, "合并 3"); eq(r.pointed(), now[2].id, "点着新的");
  });
  it("合并的不是点着的那一个 = 点着的还是原来那一层", () => {
    const r = rig(), { s } = r;
    r.menu(s.top, "duplicate"); const copy = r.pointed();
    r.menu(s.top, "merge_down");
    eq(r.pointed(), copy);
  });
  it("页头和 Ctrl+E：向下合并点着的那一个；只剩一个图层时「删掉」变成「清空」", () => {
    const r = rig(), { s } = r, head = () => r.k.ui.display.lists[PAINT_LAYERS_LIST]!.commands.map((c) => c.label).join();
    eq(head(), "新建图层,新建组,向下合并,删掉");
    r.k.ui.list(PAINT_LAYERS_LIST, { kind: "command", command: "paint_layers.merge_down" });
    eq(paintLayers(s.d.reader, ROOT)!.length, 1); eq(head(), "新建图层,新建组,向下合并,清空");
    r.k.ui.list(PAINT_LAYERS_LIST, { kind: "command", command: "paint_layers.remove" });
    assert(paintLayerState(s.d.reader, ROOT, "color", s.bottom)!.blank, "清空了、图层还在");
    s.d.undo(); s.d.undo(); eq(paintLayers(s.d.reader, ROOT)!.length, 2);
    r.k.ui.list(PAINT_LAYERS_LIST, { kind: "tap", row: r.row(s.top).id, clicks: 1, shift: false, ctrl: false });   // 合并之后点着的是下面那一层（撤销不改视图）：重新点上面那一层
    r.k.input.key({ kind: "down", key: "e", code: "KeyE", mods: { shift: false, ctrl: true, alt: false }, meta: false, repeat: false, t: 0 });
    eq(paintLayers(s.d.reader, ROOT)!.length, 1, "Ctrl+E");
  });
  it("抽屉里的混合模式：改一格 = 一步", () => {
    const r = rig(), { s } = r;
    r.menu(s.top, "drawer");
    const f = r.row(s.top).drawer!;
    eq(f.map((x) => x.key).join(), "mode,opacity,clipping_mask,lock_alpha,reference"); eq(f[0].value, "source-over");
    r.k.ui.set(LIST_GROUP, "mode", "multiply");
    eq(paintLayers(s.d.reader, ROOT)![1].mode, "multiply"); eq(r.row(s.top).drawer![0].value, "multiply");
    s.d.undo(); eq(paintLayers(s.d.reader, ROOT)![1].mode, "source-over");
  });
});
