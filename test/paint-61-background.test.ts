// test/paint-61-background.test.ts —— 绘制工单第 61 刀：画的背景（一个颜色、一个眼睛）；背景关着 = 合成好的图保留 alpha（显示把 alpha 不到一半的地方画成洞）。
// created 2026-12-15 by Claude Fable 5.2。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都从文档、画里读出来。
//   洞在渲染引擎里是 shader 的一句（face-base.ts 的 faceHole），Node 里画不了，这里测到「交给显示的那张图的 alpha」为止。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { NEW_IMAGE_BACKGROUND, paintBackground, paintLayers, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, MODE_ITEM, PAINT_LAYERS_LIST, colorTarget, type ListAction } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { unzipSync, strFromU8 } from "../src/paint/kernel/vendor/fflate/fflate.esm.js";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3);
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;

function scene(): { d: Document; api: APIRegistry } {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 8 } }]);
  return { d, api };
}
const painting = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
/** 合成好的图里每个 texel 是不是都是 [r, g, b, a]。 */
function allTexels(d: Document, want: readonly [number, number, number, number], what: string): void {
  const p = painting(d).picture()!;
  assert(p.width * p.height > 0, "画布不是空的");
  for (let i = 0; i < p.width * p.height; i++) for (let c = 0; c < 4; c++) if (p.rgba[4 * i + c] !== want[c]) throw new Error(`${what}: texel ${i} is [${[...p.rgba.subarray(4 * i, 4 * i + 4)].join(", ")}], want [${want.join(", ")}]`);
}
const said = (api: APIRegistry): string => api.lastComments().map((c) => c.code).join(" ");

describe("绘制工单第 61 刀：画的背景", () => {
  it("新建的画：背景 = 白、显示着，合成好的图整张不透明", () => {
    const { d } = scene();
    const bg = paintBackground(d.reader, ROOT)!;
    eq(bg.color, NEW_IMAGE_BACKGROUND.color); eq(bg.visible, true);
    allTexels(d, [255, 255, 255, 255], "新建的画");
  });

  it("关掉眼睛：没画的地方 alpha 是 0；改颜色：合成好的图是那个颜色；撤销一步一步回来", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
    eq(paintBackground(d.reader, ROOT)!.visible, false);
    allTexels(d, [0, 0, 0, 0], "背景关着");
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: true, color: "#336699" } }]);
    allTexels(d, [0x33, 0x66, 0x99, 255], "背景换了颜色");
    eq(d.undo(), true);
    allTexels(d, [0, 0, 0, 0], "撤销一步 = 背景关着");
    eq(paintBackground(d.reader, ROOT)!.color, NEW_IMAGE_BACKGROUND.color, "颜色也回来了");
    eq(d.undo(), true);
    allTexels(d, [255, 255, 255, 255], "再撤销一步 = 新建时的样子");
  });

  it("做不了的三种：一样都没给、颜色的写法不对、和现在一样（不占撤销的步）", () => {
    const { d, api } = scene();
    const top = d.topHistoryStep();
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT } }]);
    eq(said(api), "nothingToSet");
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, color: "red" } }]);
    eq(said(api), "colorNotRight");
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: true, color: NEW_IMAGE_BACKGROUND.color } }]);
    eq(d.topHistoryStep(), top, "历史没有多一步");
  });

  it("存了再开：背景跟着文件走（stack.xml 的 <image> 上写着）", async () => {
    const { d, api } = scene();
    api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, color: "#102030", visible: false } }]);
    const files = await savedFiles(d), ora = [...files.keys()].filter((k) => k.endsWith(".ora"));
    eq(ora.length, 1);
    const xml = strFromU8(unzipSync(files.get(ora[0])!)["stack.xml"]);
    assert(/weebpaint:background-color="#102030"/.test(xml) && /weebpaint:background-visibility="hidden"/.test(xml), `stack.xml 写着背景：${xml.slice(0, 400)}`);
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (bytes: Uint8Array) => new Painting(bytes, scriptPaintingOpts(graphics)) } });
    eq(door.blocking.length + door.droppable.length, 0);
    const d2 = withGeometryReadings((await door.open()).document as Document);
    await readyPaintImage(d2.reader, IMAGE as Guid);
    const bg = paintBackground(d2.reader, ROOT)!;
    eq(bg.color, "#102030"); eq(bg.visible, false);
    allTexels(d2, [0, 0, 0, 0], "再开：背景关着");
  });

  it("没给背景建的画（= 这之前存的画的样子）：没有颜色、不显示；改法照样能给它颜色", () => {
    const p = Painting.blank(4, 4, scriptPaintingOpts(graphics));
    const bg = p.background()!;
    eq(bg.color, null); eq(bg.visible, false);
    eq(p.picture()!.rgba.every((v) => v === 0), true, "合成好的图整张 alpha 0");
  });

  it("图层页：每张画最后一行是「背景」；点眼睛 = 开关；点它 = 展开颜色，取色面板指得到这一格、改了落成命令", () => {
    const { d, api } = scene();
    const documentPort: DocumentPort = {
      state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
      cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
    };
    const wb = openWorkbench(WORKBENCH_KEYS);
    wb.view.set(ACTIVE_PATH, [], SCENE);
    const cam = new OrbitCamera();
    const k = assembleInteraction({ doc: commandsThroughApi(d, api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
      keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
    k.ui.act(MODE_ITEM + "paint");
    k.ui.act(HIERARCHY_WINDOW);
    k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
    const page = () => k.ui.display.lists[PAINT_LAYERS_LIST]!;
    const act = (a: ListAction) => k.ui.list(PAINT_LAYERS_LIST, a);
    const row = () => page().rows[page().rows.length - 1];
    eq(row().id, "b:color"); eq(row().label, "背景"); eq(row().drag, false); eq(row().rename, false);
    eq(page().rows.length, 1 + paintLayers(d.reader, ROOT)!.length + 1, "一张画一行、图层、背景");
    eq(row().status!.icon, "visibility-show");
    // 眼睛
    act({ kind: "status", rows: ["b:color"], alt: false });
    eq(paintBackground(d.reader, ROOT)!.visible, false);
    eq(row().status!.icon, "visibility-hide");
    act({ kind: "status", rows: ["b:color"], alt: false });
    eq(paintBackground(d.reader, ROOT)!.visible, true);
    // 抽屉和颜色
    eq(row().drawer, undefined);
    act({ kind: "tap", row: "b:color", clicks: 1, shift: false, ctrl: false });
    const field = row().drawer![0];
    eq(field.def.kind, "color"); eq(field.value, NEW_IMAGE_BACKGROUND.color);
    k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget(field.group, field.key));
    eq(k.ui.display.colorPanel!.field!.key, field.key, "取色面板指着背景色那一格");
    k.ui.set(LIST_GROUP, field.key, "#ff8800");
    eq(paintBackground(d.reader, ROOT)!.color, "#ff8800");
    eq(row().drawer![0].value, "#ff8800");
    allTexels(d, [0xff, 0x88, 0x00, 255], "图层页改了背景色");
    k.close();
  });
});
