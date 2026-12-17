// test/paint-63-adjust.test.ts —— 绘制工单第 63 刀：调一个图层的颜色（paint.hue_saturation、paint.color_balance）和图层行「…」里的弹窗。
// created 2026-12-15 by Claude Opus 5.5。对照都是算出来的：整张画布拿画画内核的滤镜从头算一遍，和逐个图块算的比。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { getFilterKernel } from "../src/paint/kernel/src/backend/filters/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { LIST_GROUP, DIALOG_CANCEL, DIALOG_CONFIRM, DIALOG_GROUP, HIERARCHY_LIST, HIERARCHY_WINDOW, MODE_ITEM, PAINT_LAYERS_LIST } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
/** 根 = 一个方块，画布比一个图块大（几个图块）；底下那一层两张面各填一种颜色，上面一层填第三张。 */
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
  const fill = (layer: number, face: number, color: [number, number, number]): ApiCall => ({ name: "paint.fill", args: { asset: ROOT, layer, faces: Int32Array.of(face), color } });
  api.runGesture([fill(bottom, 0, [0.8, 0.3, 0.2])]); api.runGesture([fill(bottom, 1, [0.2, 0.5, 0.7])]); api.runGesture([fill(top, 2, [0.3, 0.7, 0.3])]);
  const pixels = (layer: number): { px: Uint8ClampedArray; w: number; h: number } => {
    const k = (d.reader.blob(IMAGE) as Painting).kernel!, w = k.layerTree!.view().width, h = k.layerTree!.view().height;
    return { px: k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, w, h), w, h };
  };
  return { d, api, bottom, top, pixels, run: (c: ApiCall) => api.runGesture([c])[0] };
}
/** 整张一起算；空白的 texel 照原样。 */
function whole(filter: string, params: Record<string, number | string>, s: { px: Uint8ClampedArray; w: number; h: number }): Uint8ClampedArray {
  const k = getFilterKernel(filter), out = new Uint8ClampedArray(s.px.length);
  k.bake(s.px, out, { ...k.defaults(), ...params }, null, s.w, s.h);
  for (let o = 0; o < out.length; o += 4) if (!s.px[o + 3]) out.set(s.px.subarray(o, o + 4), o);
  return out;
}
const differences = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => { eq(a.length, b.length); let n = 0; for (let o = 0; o < a.length; o += 4) if (a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2] || a[o + 3] !== b[o + 3]) n++; return n; };

describe("绘制工单第 63 刀：调色", () => {
  it("逐个图块算 = 整张一起算；只动点名的图层；空白照旧空白；一条 = 一步撤销", () => {
    const s = scene(), before = s.pixels(s.bottom), other = s.pixels(s.top).px;
    assert(before.w > 256 || before.h > 256, `画布不止一个图块（${before.w} × ${before.h}）`);
    const want = whole("hsb", { hue: 40, saturation: -30, brightness: 10, contrast: -50 }, before);
    const out = s.run({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, hue: 40, saturation: -30, brightness: 10, contrast: -50 } }) as { changed: boolean };
    const after = s.pixels(s.bottom).px;
    eq(differences(after, want), 0); eq(out.changed, true); assert(differences(after, before.px) > 0, "变了");
    eq(differences(s.pixels(s.top).px, other), 0, "别的图层不动");
    s.d.undo(); eq(differences(s.pixels(s.bottom).px, before.px), 0, "撤一步回去");
    s.d.redo(); eq(differences(s.pixels(s.bottom).px, want), 0, "重做");
  });
  it("色彩平衡同样；省掉的 = 不变；自然饱和度和线性不一样", () => {
    const s = scene(), before = s.pixels(s.bottom);
    s.run({ name: "paint.color_balance", args: { asset: ROOT, layer: s.bottom, midtones: [60, 0, -40] } });
    eq(differences(s.pixels(s.bottom).px, whole("colorBalance", { mR: 60, mB: -40 }, before)), 0);
    s.d.undo();
    s.run({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, saturation: 50, saturation_method: "vibrance" } });
    const natural = s.pixels(s.bottom).px; s.d.undo();
    s.run({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, saturation: 50 } });
    assert(differences(s.pixels(s.bottom).px, natural) > 0, "两种算法");
  });
  it("都是 0 = 一个 texel 都不变", () => {
    const s = scene();
    const step = s.d.topHistoryStep();
    eq((s.run({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom } }) as { changed: boolean }).changed, false);
    eq((s.run({ name: "paint.color_balance", args: { asset: ROOT, layer: s.bottom } }) as { changed: boolean }).changed, false);
    eq(s.d.topHistoryStep(), step, "没变 = 不占撤销的一步");
  });
  it("做不了的说一句、不写", () => {
    const s = scene(), before = s.pixels(s.bottom).px;
    const refused = (c: ApiCall, code: string): void => { try { s.run(c); } catch { /* 说了就行 */ } assert(s.api.lastComments().some((x) => x.code === code), `${code}：${JSON.stringify(s.api.lastComments())}`); };
    refused({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, saturation: 101 } }, "amountNotRight");
    refused({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, hue: 1.5 } }, "amountNotRight");
    refused({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, saturation_method: "x" } }, "saturationMethodNotRight");
    refused({ name: "paint.color_balance", args: { asset: ROOT, layer: s.bottom, shadows: [0, -200, 0] } }, "amountNotRight");
    refused({ name: "paint.color_balance", args: { asset: ROOT, layer: 9999 } }, "layerNotFound");
    eq(differences(s.pixels(s.bottom).px, before), 0);
    s.run({ name: "paint.clear_layer", args: { asset: ROOT, layer: s.top } });
    refused({ name: "paint.hue_saturation", args: { asset: ROOT, layer: s.top, hue: 30 } }, "layerBlank");
  });
  it("同一步里先填再调：调的是填过的样子", () => {
    const s = scene();
    s.api.runGesture([
      { name: "paint.fill", args: { asset: ROOT, layer: s.bottom, faces: Int32Array.of(3), color: [0.9, 0.2, 0.2] } },
      { name: "paint.hue_saturation", args: { asset: ROOT, layer: s.bottom, saturation: -100 } },
    ]);
    const { px } = s.pixels(s.bottom);
    let colored = 0; for (let o = 0; o < px.length; o += 4) if (px[o + 3] && Math.max(px[o], px[o + 1], px[o + 2]) - Math.min(px[o], px[o + 1], px[o + 2]) > 1) colored++;
    eq(colored, 0, "都灰了，刚填的也是");
  });
  it("图层行的「…」：开弹窗，改一格从原来的样子重算、不叠加；取消像没做过，确定 = 一步；调的是那一行、不是点着的", () => {
    const s = scene(), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
    wb.view.set(ACTIVE_PATH, [], SCENE);
    const port: DocumentPort = { state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }), cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {} };
    const k = assembleInteraction({ doc: commandsThroughApi(s.d, s.api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
      keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: port });
    k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW); k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    const row = k.ui.display.lists[PAINT_LAYERS_LIST]!.rows.find((r) => r.id.startsWith(`l:${s.bottom}:`))!, before = s.pixels(s.bottom);
    const open = (label: string): void => { const it = row.menu!.find((m) => m.label.startsWith(label))!; k.ui.list(PAINT_LAYERS_LIST, { kind: "menu", row: row.id, item: it.id }); };
    open("色相");
    eq(k.ui.display.dialog!.sections.flatMap((x) => x.fields).length, 5);
    k.ui.set(DIALOG_GROUP, "hue", 90); k.ui.set(DIALOG_GROUP, "hue", 30);
    const want = whole("hsb", { hue: 30 }, before);
    eq(differences(s.pixels(s.bottom).px, want), 0, "从原来的样子算，不叠加");
    k.ui.act(DIALOG_CANCEL);
    eq(differences(s.pixels(s.bottom).px, before.px), 0, "取消");
    open("色相"); k.ui.set(DIALOG_GROUP, "hue", 30); k.ui.act(DIALOG_CONFIRM);
    eq(k.ui.display.dialog, null); eq(differences(s.pixels(s.bottom).px, want), 0, "确定");
    s.d.undo(); eq(differences(s.pixels(s.bottom).px, before.px), 0, "一步");
    open("色彩平衡");
    eq(k.ui.display.dialog!.sections.map((x) => `${x.title}${x.fields.length}`).join(), "阴影3,中间调3,高光3");
    k.ui.set(DIALOG_GROUP, "highlights.0", 50); k.ui.act(DIALOG_CONFIRM);
    eq(differences(s.pixels(s.bottom).px, whole("colorBalance", { hiR: 50 }, before)), 0);
    // 不透明度的滑条：拖着时值一格一格进来 = 一步；拖回原来的数 = 没有这一步；中间做了别的 = 另起一步
    s.d.undo();
    const opacity = (): number => paintLayers(s.d.reader, ROOT)!.find((l) => l.id === s.bottom)!.opacity, set = (v: number, changing = true): void => k.ui.set(LIST_GROUP, "opacity", v, changing);   // UI 预制件工单第 2 刀起：手还没松 / 定了由界面交
    k.ui.list(PAINT_LAYERS_LIST, { kind: "tap", row: row.id, clicks: 1, shift: false, ctrl: false });
    const top0 = s.d.topHistoryStep();
    set(0.8); set(0.5); set(0.3); set(0.3, false); eq(opacity(), 0.3);
    s.d.undo(); eq(opacity(), 1, "撤一下回到拖之前"); eq(s.d.topHistoryStep(), top0);
    set(0.6); set(1); set(1, false); eq(opacity(), 1); eq(s.d.topHistoryStep(), top0, "拖回原来的数 = 没有这一步");
    set(0.7); set(0.7, false); s.api.runGesture([{ name: "paint.set_layer", args: { asset: ROOT, layer: s.top, opacity: 0.5 } }]); set(0.4); set(0.4, false);
    s.d.undo(); eq(opacity(), 0.7, "中间做了别的 = 另起一步");
  });
});
