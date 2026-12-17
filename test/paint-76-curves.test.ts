// test/paint-76-curves.test.ts —— 绘制工单第 76 刀：paint.curves、paint.gradient_map，图层行「…」里的两扇弹窗，取色面板指着点着的色标。
// created 2026-12-15 by Claude Opus 5.5。对照都是算出来的：界面零件库那一份数学（编辑器画的就是它）烤出来的表，逐个 texel 查，和画画内核算的比。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { bakeCurveLut8, bakeRampLut, hexToRgba8, makeCurve, type AnimCurve, type ColorRamp, type Keyframe } from "@internal/workbench-elements";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { COLOR_PANEL_FOLLOW_KEY, COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, COLOR_WINDOW, DIALOG_CANCEL, DIALOG_CONFIRM, DIALOG_GROUP, HIERARCHY_LIST, HIERARCHY_WINDOW, MODE_ITEM, PAINT_LAYERS_LIST, colorTarget } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { GRAY_RAMP, IDENTITY_CURVE, readCurve, readRamp, writeCurve } from "../src/controller/curve-ramp-values.ts";
import { partOf, withPart } from "../src/controller/field-parts.ts";
import { coerceOption } from "../src/controller/tool-options.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
type Px = Uint8ClampedArray;
function scene() {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 150 } }]);
  const layer = paintLayers(d.reader, ROOT)![0].id;
  [[0.8, 0.3, 0.2], [0.2, 0.5, 0.7], [0.95, 0.9, 0.1]].forEach((color, face) => api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer, faces: Int32Array.of(face), color: color as [number, number, number] } }]));
  const pixels = (): Px => {
    const k = (d.reader.blob(IMAGE) as Painting).kernel!, v = k.layerTree!.view();
    return k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height);
  };
  return { d, api, layer, pixels, run: (c: ApiCall) => api.runGesture([c])[0] as { changed: boolean } };
}
/** 每个有颜色的 texel 换成 f(旧颜色)；空白的、alpha 不动。 */
const mapped = (px: Px, f: (r: number, g: number, b: number) => readonly number[]): Px => { const out = px.slice(); for (let o = 0; o < px.length; o += 4) if (px[o + 3]) out.set(f(px[o]!, px[o + 1]!, px[o + 2]!), o); return out; };
const same = (a: Px, b: Px, what: string): void => { eq(a.length, b.length); let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; eq(n, 0, what); };
const rampOf = (text: string): ColorRamp => { const r = readRamp(text)!; return { stops: r.stops.map((s) => ({ t: s.t, rgba: hexToRgba8(s.color)! })), interp: r.interp as ColorRamp["interp"], space: r.space as ColorRamp["space"] }; };
const throughRamp = (px: Px, r: ColorRamp): Px => { const lut = bakeRampLut(r); return mapped(px, (R, G, B) => { const l = 4 * Math.round(0.2126 * R + 0.7152 * G + 0.0722 * B); return [lut[l]!, lut[l + 1]!, lut[l + 2]!]; }); };
const valueOf = (c: AnimCurve): string => writeCurve({ keys: c.keys });
const stopPath = (i: number) => ["stops", i, "color"];

describe("绘制工单第 76 刀：曲线、渐变映射", () => {
  it("曲线：先过 rgb 那一条，再过各自通道那一条；一条 = 一步；和编辑器画的是同一条曲线", () => {
    const s = scene(), before = s.pixels();
    const all = bakeCurveLut8(makeCurve([{ t: 0, v: 0.1 }, { t: 0.4, v: 0.7 }, { t: 1, v: 0.9 }])), red = bakeCurveLut8(makeCurve([{ t: 0, v: 1, inMode: "linear", outMode: "linear" }, { t: 1, v: 0, inMode: "linear", outMode: "linear" }]));
    const want = mapped(before, (r, g, b) => [red[all[r]!]!, all[g]!, all[b]!]);
    const out = s.run({ name: "paint.curves", args: { asset: ROOT, layer: s.layer, rgb: [{ t: 0, v: 0.1 }, { t: 0.4, v: 0.7 }, { t: 1, v: 0.9 }], red: [{ t: 0, v: 1, in_mode: "linear", out_mode: "linear" }, { t: 1, v: 0, in_mode: "linear", out_mode: "linear" }] } });
    eq(out.changed, true, "变了"); same(s.pixels(), want, "照表");
    s.d.undo(); same(s.pixels(), before, "撤一步回去");
    eq(s.run({ name: "paint.curves", args: { asset: ROOT, layer: s.layer } }).changed, false, "都省掉 = 不变");
  });
  it("渐变映射：照亮度查色带；三种插值、两种色彩空间", () => {
    const s = scene(), before = s.pixels();
    for (const interp of ["linear", "constant", "ease"] as const) for (const space of ["srgb", "oklab"] as const) {
      s.run({ name: "paint.gradient_map", args: { asset: ROOT, layer: s.layer, stops: [{ t: 0.2, color: [0.2, 0, 0.4] }, { t: 0.6, color: [1, 0.8, 0.6] }], interpolation: interp, color_space: space } });
      same(s.pixels(), throughRamp(before, { stops: [{ t: 0.2, rgba: [51, 0, 102, 255] }, { t: 0.6, rgba: [255, 204, 153, 255] }], interp, space }), `${interp} ${space}`);
      s.d.undo();
    }
  });
  it("做不了的说一句、不写", () => {
    const s = scene(), before = s.pixels();
    const refused = (c: ApiCall, code: string): void => { try { s.run(c); } catch { /* 说了就行 */ } assert(s.api.lastComments().some((x) => x.code === code), `${code}：${JSON.stringify(s.api.lastComments())}`); };
    const at = { asset: ROOT, layer: s.layer };
    refused({ name: "paint.curves", args: { ...at, rgb: [{ t: 0.5, v: 0 }, { t: 0.5, v: 1 }] } }, "curveNotRight");
    refused({ name: "paint.curves", args: { ...at, red: [{ t: 0, v: 1.2 }] } }, "curveNotRight");
    refused({ name: "paint.curves", args: { ...at, red: [{ t: 0, v: 1, out_mode: "bouncy" }] } }, "curveNotRight");
    refused({ name: "paint.curves", args: { ...at, red: [{ t: 0, v: 1, out_weight: 0 }] } }, "curveNotRight");
    refused({ name: "paint.gradient_map", args: { ...at, stops: [{ t: 0.5, color: [0, 0, 0] }, { t: 0.2, color: [1, 1, 1] }] } }, "rampNotRight");
    refused({ name: "paint.gradient_map", args: { ...at, stops: [{ t: 0.5, color: [0, 0, 2] }] } }, "rampNotRight");
    refused({ name: "paint.gradient_map", args: { ...at, stops: [{ t: 0.5, color: [0, 0, 0] }], color_space: "hsv" } }, "rampNotRight");
    same(s.pixels(), before, "一个字节都没写");
  });
  it("值的写法：读写来回一样，样子不对 = 不收；换一个色标的颜色", () => {
    eq(valueOf(makeCurve([{ t: 0, v: 0 }, { t: 1, v: 1 }])), IDENTITY_CURVE, "不变的曲线 = 零件库的那一条");
    const def = { kind: "curve", label: "", def: IDENTITY_CURVE, scope: "session" } as const, ramp = { kind: "ramp", label: "", def: GRAY_RAMP, scope: "session" } as const;
    eq(coerceOption(def, IDENTITY_CURVE), IDENTITY_CURVE); eq(coerceOption(ramp, GRAY_RAMP), GRAY_RAMP);
    for (const bad of ["", "{}", "null", GRAY_RAMP, IDENTITY_CURVE.replace("clampedAuto", "x")]) eq(coerceOption(def, bad), undefined, bad);
    for (const bad of ["", "[]", IDENTITY_CURVE, GRAY_RAMP.replace("#000000", "#000")]) eq(coerceOption(ramp, bad), undefined, bad);
    eq(readRamp(withPart(ramp, GRAY_RAMP, stopPath(0), "#AABBCC")!)!.stops.map((x) => x.color).join(), "#aabbcc,#ffffff");
    eq(withPart(ramp, GRAY_RAMP, stopPath(2), "#aabbcc"), null, "没有这个号"); eq(withPart(ramp, GRAY_RAMP, stopPath(0), "red"), null); eq(withPart(ramp, GRAY_RAMP, ["interp"], "#aabbcc"), null);
    eq(partOf(ramp, GRAY_RAMP, stopPath(1))?.value, "#ffffff"); eq(partOf(def, IDENTITY_CURVE, ["keys", 0, "v"]), null, "曲线没有可以单独改的一部分");
  });
  it("两扇弹窗：露选着的那个通道、别的通道照旧算数；取色面板只在指着弹窗里的色标时开着、改的就是它", () => {
    const s = scene(), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera(), before = s.pixels();
    wb.view.set(ACTIVE_PATH, [], SCENE);
    const port: DocumentPort = { state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }), cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {} };
    const k = assembleInteraction({ doc: commandsThroughApi(s.d, s.api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
      keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: port });
    k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW); k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    const row = k.ui.display.lists[PAINT_LAYERS_LIST]!.rows.find((r) => r.id.startsWith(`l:${s.layer}:`))!;
    const open = (label: string): void => k.ui.list(PAINT_LAYERS_LIST, { kind: "menu", row: row.id, item: row.menu!.find((m) => m.label.startsWith(label))!.id });
    const keys = (): string => k.ui.display.dialog!.sections.flatMap((x) => x.fields).map((f) => f.key).join();
    k.ui.act(COLOR_WINDOW); assert(k.ui.display.colorPanel, "先开着取色面板");

    open("曲线"); eq(keys(), "channel,rgb"); same(s.pixels(), before, "开了还没变"); eq(k.ui.display.colorPanel, null, "弹窗里没有颜色 = 先收起");
    const up = makeCurve([{ t: 0, v: 0.5 }, { t: 1, v: 1 }]), down = makeCurve([{ t: 0, v: 0 }, { t: 0.5, v: 0.1, inTan: 2, outTan: 2, inMode: "free", outMode: "free", inWeight: 0.6, outWeight: 0.2 } as Keyframe, { t: 1, v: 1 }]);
    k.ui.set(DIALOG_GROUP, "rgb", valueOf(up)); k.ui.set(DIALOG_GROUP, "channel", "blue"); eq(keys(), "channel,blue");
    k.ui.set(DIALOG_GROUP, "blue", valueOf(down));
    const a = bakeCurveLut8(up), b = bakeCurveLut8(down), want = mapped(before, (R, G, B) => [a[R]!, a[G]!, b[a[B]!]!]);
    same(s.pixels(), want, "两条都算"); k.ui.act(DIALOG_CONFIRM); same(s.pixels(), want, "确定"); assert(k.ui.display.colorPanel, "弹窗关了，取色面板回来");
    s.d.undo(); same(s.pixels(), before, "一步");

    open("渐变映射"); eq(k.ui.display.colorPanel, null);
    k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget(DIALOG_GROUP, "ramp", stopPath(0)));
    const part = () => k.ui.display.colorPanel!.part!; eq(part().value, "#000000");
    const pick = (hex: string): void => { const f = k.ui.display.colorPanel!.field!; k.ui.set(f.group, f.key, withPart(f.def, f.value, part().path, hex)!); };   // 取色面板的适配器做的
    pick("#402060"); pick("#804020");
    const now = (): string => String(k.ui.display.dialog!.sections[0]!.fields[0]!.value);
    eq(readRamp(now())!.stops[0]!.color, "#804020"); eq(part().value, "#804020");
    same(s.pixels(), throughRamp(before, rampOf(now())), "照新颜色重算");
    const follow = (i: number | null): void => k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_FOLLOW_KEY, colorTarget(DIALOG_GROUP, "ramp", i === null ? null : stopPath(i)));
    follow(1); eq(part().value, "#ffffff", "换了色标，取色面板跟着");
    follow(null); eq(k.ui.display.colorPanel, null, "没点着色标 = 没有可改的");
    k.ui.act(DIALOG_CANCEL); same(s.pixels(), before, "取消像没做过");
    eq(readCurve(IDENTITY_CURVE)!.keys.length, 2);
  });
});
