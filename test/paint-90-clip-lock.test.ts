// test/paint-90-clip-lock.test.ts —— 绘制工单第 90、91 刀：剪贴蒙版、锁定不透明度；图层行上的角标和短字。
// created 2026-12-17 by Claude Opus 5.5。对照都是算出来的：哪个 texel 该露、该变照「每一格归谁」和做之前的像素算。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { LAYER_BLEND_MODES, paintLayers, paintLayerState } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { PAINT_ERASER, PAINT_PEN, PAINT_TOOLS } from "../src/user-space/tools/paint/brush.ts";
import { PAINT_BUCKET, PAINT_BUCKET_TOOL } from "../src/user-space/tools/paint/bucket.ts";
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
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 40 } }]);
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


const set = (s: S, layer: number, o: object): unknown => s.run(C("paint.set_layer", { layer, ...o }));
const fill = (s: S, layer: number, faces: number[], color: [number, number, number]): unknown => s.run(C("paint.fill", { layer, faces: Int32Array.from(faces), color }));
/** 每个 texel 归哪张面（没有修改器：那一块的头一张）；不归谁 = −1。 */
function faceOf(s: S): (x: number, y: number) => number { const o = texelOwnersOf(s.d).of(ROOT, "UVMap")!; return (x, y) => (x < o.width && y < o.height && o.owner[y * o.width + x] >= 0 ? o.blockFaces[o.owner[y * o.width + x]][0] : -1); }
/** 合成好的图里，每个归面的 texel = want 说的颜色（没说 = 空白）。 */
function shows(s: S, want: Readonly<Record<number, [number, number, number]>>, what: string): void {
  const p = s.blob().picture()!, face = faceOf(s);
  let bad = 0;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const f = face(x, y), i = 4 * (y * p.width + x), c = f < 0 ? undefined : want[f];
    if (c ? [...c.map((v) => v * 255), 255].some((v, k) => v !== p.rgba[i + k]) : p.rgba[i + 3] !== 0) bad++;
  }
  eq(bad, 0, what);
}
const more: ApiCall = { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } };
const uvs = (s: S): string => Array.from(s.d.reader.table(ROOT, "corner")!.column("UVMap") as Float64Array).join();
const tips = (x: number): Float64Array => Float64Array.of(x, 0.5, 1, 0.3, 1);   // 顶面中间的一颗
const stroke = (s: S, layer: number, x: number, erase = false): unknown => s.run(C("paint.stroke", { layer, tips: tips(x), brush: { color: [1, 0, 1], hardness: 1, accumulate: "max", ...(erase ? { erase: true } : {}) } }));

describe("绘制工单第 90 刀：剪贴蒙版", () => {
  it("只露在基底有画的地方；基底藏了、清空了 = 剪到更下面的一层，一层都没有 = 不露；撤销回来", () => {
    const s = scene(); shows(s, { 0: GREEN, 1: RED, 2: RED, 3: BLUE, 4: GREEN }, "没开剪贴");
    set(s, s.top, { clipping_mask: true }); shows(s, { 0: GREEN, 1: RED, 2: RED, 3: BLUE }, "第 4 张面下面没有画");
    set(s, s.bottom, { visible: false }); shows(s, {}, "基底藏着");
    s.d.undo(); s.run(C("paint.clear_layer", { layer: s.bottom })); shows(s, {}, "基底清空了");
    s.d.undo();
    const mid = (s.run(C("paint.add_layer", { name: "中", above: s.bottom })) as { layer: number }).layer;
    shows(s, { 0: GREEN, 1: RED, 2: RED, 3: BLUE }, "中间空白的不当基底");
    fill(s, mid, [4], BLUE); shows(s, { 0: RED, 1: RED, 2: RED, 3: BLUE, 4: GREEN }, "中间有画 = 剪到它");
    set(s, mid, { visible: false }); shows(s, { 0: GREEN, 1: RED, 2: RED, 3: BLUE }, "中间藏了 = 剪到最下面");
  });
  it("最底下一层开着 = 不露，不拦；向下合并照剪过的样子合", () => {
    const s = scene();
    set(s, s.top, { clipping_mask: true });
    s.run(C("paint.merge_layer_down", { layer: s.top })); shows(s, { 0: GREEN, 1: RED, 2: RED, 3: BLUE }, "合过");
    eq(paintLayers(s.d.reader, ROOT)![0].clippingMask, false);
    set(s, s.bottom, { clipping_mask: true }); shows(s, {}, "最底下");
  });
});

describe("绘制工单第 90 刀：锁定不透明度", () => {
  it("填、画只改已有的颜色，alpha 一个字节不动；橡皮照擦；没锁的图层不受影响", () => {
    const s = scene();
    set(s, s.top, { lock_alpha: true });
    const before = s.pixels(s.top).slice();
    fill(s, s.top, [0, 1], BLUE);
    const now = s.pixels(s.top), v = s.blob().size()!, face = faceOf(s);
    let wrong = 0;
    for (let y = 0; y < v.height; y++) for (let x = 0; x < v.width; x++) { const i = 4 * (y * v.width + x); if (now[i + 3] !== before[i + 3]) wrong++; if (now[i + 3] && now[i + 2] !== (face(x, y) === 0 ? 255 : 0)) wrong++; }
    eq(wrong, 0);
    stroke(s, s.top, 0.5); assert(s.pixels(s.top).every((a, i) => i % 4 !== 3 || a === before[i]), "画一笔：alpha 不动");
    for (const x of [0.5]) { s.run(C("paint.fill", { layer: s.top, faces: Int32Array.of(0, 1, 2, 3, 4, 5), color: BLUE })); const a0 = s.pixels(s.top).slice(); fillAll(s); stroke(s, s.top, x, true); assert(a0.some((a, i) => i % 4 === 3 && s.pixels(s.top)[i] < a), "橡皮照擦"); }
  });
  function fillAll(s: S): void { set(s, s.top, { lock_alpha: false }); fill(s, s.top, [0, 1, 2, 3, 4, 5], BLUE); set(s, s.top, { lock_alpha: true }); }
  it("碰到没有位置的面：不铺 uv、画布不长、说一句；有位置的照改色。解了锁 = 照铺", () => {
    for (const how of ["fill", "stroke"] as const) {
      const s = scene();
      s.api.runGesture([more]);
      set(s, s.top, { lock_alpha: true });
      const uv0 = uvs(s), size0 = JSON.stringify(s.blob().size()), px0 = s.pixels(s.top).slice();
      const go = (): void => { if (how === "fill") fill(s, s.top, [4, 6, 7, 8], BLUE); else stroke(s, s.top, 3.5); };
      go();
      assert(said(s).includes("paintLayerLocked"), `${how}：${said(s)}`); eq(uvs(s), uv0, "uv"); eq(JSON.stringify(s.blob().size()), size0, "画布");
      if (how === "stroke") assert(same(px0, s.pixels(s.top)), "一个字节没动");
      set(s, s.top, { lock_alpha: false }); go(); assert(uvs(s) !== uv0, "解了锁铺上了");
    }
  });
  it("重排、改分辨率不看锁、不看眼睛：锁着又藏着的图层照搬", () => {
    const count = (s: S): number => s.pixels(s.top).reduce((n, v, i) => n + (i % 4 === 3 && v ? 1 : 0), 0);
    const s = scene(); set(s, s.top, { lock_alpha: true, visible: false, clipping_mask: true });
    const n = count(s);
    s.run(C("paint.repack")); eq(count(s), n, "重排之后 texel 个数一样");
    eq(JSON.stringify(paintLayers(s.d.reader, ROOT)![1]), JSON.stringify({ id: s.top, guid: paintLayers(s.d.reader, ROOT)![1].guid, name: "上色", mode: "source-over", opacity: 1, visible: false, clippingMask: true, lockAlpha: true }));
  });
  it("存了再开两样都在；什么都不给 = 说一句", async () => {
    const s = scene(); set(s, s.top, { clipping_mask: true, lock_alpha: true });
    const again = new Painting(await s.blob().toBytes(), { wroteWith: "test", warn: () => {}, graphics: () => GRAPHICS });
    await again.unfold();
    eq(again.layers()!.map((l) => `${l.clippingMask}:${l.lockAlpha}`).join(), "false:false,true:true"); assert(same(again.picture()!.rgba, picture(s)), "像素一样");
    set(s, s.top, {}); eq(said(s), "nothingToSet");
  });
});

describe("绘制工单第 90、91 刀：图层页", () => {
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
    return { s, k, wb, row, menu, pointed, why: (layer: number, item: string) => row(layer).menu!.find((m) => m.id === item)!.disabled };
  }
  it("抽屉里两个开关：一格 = 一步；行上出角标；混合模式和不透明度不是缺省才写短字", () => {
    const r = rig(), { s } = r, badges = () => r.row(s.top).status!.badges.map((b) => `${b.icon}@${b.corner}`).join();
    eq(badges(), ""); eq(r.row(s.top).tag, undefined);
    r.menu(s.top, "drawer");
    r.k.ui.set(LIST_GROUP, "clipping_mask", true); eq(badges(), "badge-clip@bottom-left");
    r.k.ui.set(LIST_GROUP, "lock_alpha", true); eq(badges(), "badge-clip@bottom-left,badge-lock@bottom-right");
    s.d.undo(); eq(badges(), "badge-clip@bottom-left", "撤一步");
    r.k.ui.set(LIST_GROUP, "mode", "multiply"); eq(r.row(s.top).tag!.text, "M");
    r.k.ui.set(LIST_GROUP, "opacity", 0.5); eq(r.row(s.top).tag!.text, "M 50%"); eq(r.row(s.top).tag!.label, "混合模式：正片叠底；不透明度 50%");
    r.k.ui.set(LIST_GROUP, "mode", "source-over"); eq(r.row(s.top).tag!.text, "50%");
  });
  it("锁着的空白图层：画笔、油漆桶的前提不成立（光标打叉、说原因），橡皮的成立；有画的、没锁的都成立", () => {
    const s = scene(), ask = (id: string): string | null => [...PAINT_TOOLS, PAINT_BUCKET_TOOL].find((t) => t.id === id)!.premise!({ reader: s.d.reader, layer: ROOT, paintTarget: "color", paintLayer: s.top, config: { options: {} } } as never)?.why ?? null;
    const all = (): string => [PAINT_PEN, PAINT_BUCKET, PAINT_ERASER].map((id) => (ask(id) ? "x" : "ok")).join();
    set(s, s.top, { lock_alpha: true }); eq(all(), "ok,ok,ok", "锁着、有画");
    s.run(C("paint.clear_layer", { layer: s.top })); eq(all(), "x,x,ok", "锁着、空白");
    set(s, s.top, { lock_alpha: false }); eq(all(), "ok,ok,ok", "没锁、空白");
  });
});
