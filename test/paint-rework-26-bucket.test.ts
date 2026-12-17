// test/paint-rework-26-bucket.test.ts —— 绘制返工工单第 26 刀：油漆桶一下做完就落定、用马后炮改；清空；一笔开着时不填。
// created 2026-12-17 by Claude Opus 5.5。对照都从「每一格归谁」和做之前的像素算。（照区号图填色本身 = 画画内核的 fill-by-regions.test.mjs；paint.fill = paint-65-bucket.test.ts。）
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { LAST_STEP_EDIT_GROUP, MODE_ITEM } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { openToolChannel, type InputSample, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { apiHandOf } from "./step-hand.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics(), VP = { w: 800, h: 600 }, ALL = [0, 1, 2, 3, 4, 5];
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
function rig() {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "modifier.add", args: { asset: ROOT, new_modifier: gid(9), type: "smooth_by_angle" } }]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }]);
  const wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  wb.view.set(ACTIVE_PATH, [], SCENE);
  cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const k = assembleInteraction({ doc: commandsThroughApi(d, api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    faceRegion: FREEFORM.faceRegion, keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  k.ui.act(MODE_ITEM + "paint"); k.ui.act("tool:paint_bucket");
  wb.config.set("paint_pen", "color", "#c02010");
  const ch = openToolChannel<InputSample>({ phonology: () => k.input.phonology(), sink: (e) => k.input.pointer(e) });
  let t = 0;
  const feed = (kind: RawKind, x: number, y: number): void => { const s: InputSample = { x, y, t: (t += 16), device: "mouse", pressure: 0.5, mods: { shift: false, ctrl: false, alt: false }, ...k.input.viewport() }; if (kind === "move") k.input.cursor(s); ch.feed(kind, s); };
  const at = cam.project({ x: 0, y: 0, z: 1 }, VP)!, layer = paintLayers(d.reader, ROOT)![0].id;
  const pixels = (): Uint8ClampedArray => { const n = (d.reader.blob(IMAGE) as Painting).kernel!, v = n.layerTree!.view(); return n.layerTiles.tilesetPixels(n.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height); };
  /** 每张面上的颜色（一张面一种；空白 = "-"），照面的先后。 */
  const faces = (): string => {
    const o = texelOwnersOf(d).of(ROOT, "UVMap")!, w = (d.reader.blob(IMAGE) as Painting).size()!.width, px = pixels(), seen = ALL.map(() => new Set<string>());
    for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const b = o.blockAt(x, y), i = 4 * (y * w + x); if (b >= 0) seen[o.blockFaces[b][0]].add(px[i + 3] ? [...px.subarray(i, i + 4)].join() : "-"); }
    return seen.map((s) => [...s].join("+")).join(" ");
  };
  const edit = (key: string, value: string | number | boolean): void => { assert(k.ui.display.lastStepEdit, "马后炮出着"); k.ui.set(LAST_STEP_EDIT_GROUP, key, value); };
  return { d, api, k, wb, feed, at, layer, pixels, faces, edit, click: () => { feed("move", at.x, at.y); feed("down", at.x, at.y); feed("up", at.x, at.y); t += 1000; } };
}
const RED = "192,32,16,255", GREEN = "16,160,32,255";
/** 点中的那一张填成 c，别的空白。 */
const only = (c: string, f: number): string => ALL.map((i) => (i === f ? c : "-")).join(" "), every = (c: string): string => ALL.map(() => c).join(" ");

describe("油漆桶：一下做完、马后炮（绘制返工工单第 26 刀）", () => {
  it("点一下 = 落定一步；马后炮改颜色、停在哪、容隙、清空 = 换掉那一步，历史的条数不变；不写回工具的选项", () => {
    const r = rig(), h0 = r.d.topHistoryStep();
    r.click();
    const f = r.faces().split(" ").indexOf(RED);
    assert(f >= 0); eq(r.faces(), only(RED, f), "停在棱 = 只有点中的那一张");
    eq(r.d.gestureOpen, false); assert(r.d.topHistoryStep() !== h0);
    eq(r.k.ui.display.lastStepEdit!.bar.map((x) => x.key).join(), "color,erase,closeGaps,autoExpand");
    r.edit("color", "#10a020"); eq(r.faces(), only(GREEN, f));
    r.edit("closeGaps", true); eq(r.faces(), only(GREEN, f), "容隙开着，空白的一张面照样填满"); r.edit("closeGaps", false);
    r.edit("stopAtSharp", false); eq(r.faces(), every(GREEN), "棱不停、没有接缝 = 整个方块");
    r.edit("stopAtSharp", true); eq(r.faces(), only(GREEN, f));
    eq(r.wb.config.get("paint_pen", "color"), "#c02010"); eq(r.wb.config.get("paint_bucket", "stop_at_sharp"), true); eq(r.wb.config.get("paint_bucket", "close_gaps"), false);
    r.k.ui.act("undo"); eq(r.k.ui.display.lastStepEdit, null, "撤销 = 马后炮收起"); eq(r.faces(), every("-"), "改了几次也只有一步"); eq(r.d.topHistoryStep(), h0);
    r.d.redo(); eq(r.faces(), only(GREEN, f));
  });
  it("按住拖 = 按下那一下就落定，拖过去的不跟着填；松手什么都不多", () => {
    const r = rig();
    r.feed("move", r.at.x, r.at.y); r.feed("down", r.at.x, r.at.y);
    for (let i = 1; i <= 8; i++) r.feed("move", r.at.x, r.at.y + 25 * i);
    eq(r.d.gestureOpen, false); const step = r.d.topHistoryStep(), was = r.faces();
    eq(was.split(" ").filter((c) => c === RED).length, 1);
    r.feed("up", r.at.x, r.at.y + 200);
    eq(r.d.topHistoryStep(), step); eq(r.faces(), was);
  });
  it("清空：这一片变空白，别的不动；不看锁；马后炮里换回填色；空白的地方清空 = 没有这一步", () => {
    const r = rig(), fill: ApiCall = { name: "paint.fill", args: { asset: ROOT, faces: Int32Array.from(ALL), color: [16 / 255, 160 / 255, 32 / 255] } };
    r.api.runGesture([fill]); r.api.runGesture([{ name: "paint.set_layer", args: { asset: ROOT, layer: r.layer, lock_alpha: true } }]);
    r.wb.config.set("paint_bucket", "erase", true);
    r.click();
    const f = r.faces().split(" ").indexOf("-");
    assert(f >= 0); eq(r.faces(), ALL.map((i) => (i === f ? "-" : GREEN)).join(" "));
    const step = r.d.topHistoryStep(); r.click(); eq(r.d.topHistoryStep(), step, "已经空白");
    r.d.undo(); r.click(); r.edit("erase", false); eq(r.faces(), ALL.map((i) => (i === f ? RED : GREEN)).join(" "), "锁着：有像素的换颜色");
  });
  it("color 和 erase 恰好给一个；清空不替没有 uv 的面铺", () => {
    const r = rig(), say = (args: object): string => { r.api.runGesture([{ name: "paint.fill", args: { asset: ROOT, faces: Int32Array.of(0), ...args } }]); return r.api.lastComments().map((c) => c.code).join(); };
    eq(say({}), "colorNotRight"); eq(say({ erase: true, color: [0, 0, 0] }), "colorNotRight"); eq(say({ erase: false }), "colorNotRight");
    r.api.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [5, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    const step = r.d.topHistoryStep();
    eq(JSON.stringify(r.api.runGesture([{ name: "paint.fill", args: { asset: ROOT, faces: Int32Array.of(7, 8), erase: true } }])[0]), '{"texels":0}'); eq(r.d.topHistoryStep(), step);
  });
  it("照同一个 UV map 画的别的图层上开着一笔 = 不填，说 strokeOpen；收了笔就填得上", () => {
    const r = rig(), top = (r.api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "上" } }])[0] as { layer: number }).layer, hand = apiHandOf(r.api);
    const fill: ApiCall = { name: "paint.fill", args: { asset: ROOT, layer: r.layer, faces: Int32Array.of(0), color: [0, 0, 1] } };
    const stroke = (more: object): ApiCall => ({ name: "paint.stroke", args: { asset: ROOT, layer: top, tips: Float64Array.of(0, 0, 0.5, 0.2, 1), brush: { color: [1, 0, 0], hardness: 1, accumulate: "max" }, ...more } });
    hand.beginGesture("画"); hand.appendCall(stroke({ unfinished: true }));
    hand.appendCall(fill); eq(r.api.lastComments().map((c) => c.code).join(), "strokeOpen");
    hand.appendCall(stroke({})); hand.appendCall(fill); eq(hand.commitGesture(), "committed");
    eq(r.faces().split(" ")[0], "0,0,255,255");
  });
});
