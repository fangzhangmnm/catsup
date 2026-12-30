// test/ready-images.test.ts —— 要用一张画的人负责先把它解开（src/user-space/interaction/ready-images.ts），从键走到结果。
// created 2026-12-30 by Claude Code。起因 = 猪龟存档：最外层一张面都没有、还挂着一张画，显示画不到它、一直收着，炸开被拒「等它解开再试」，等多久都一样。
//   台子：根画过、面删光；里面一个方块画过。存了再开（画全收着），这里没有显示，所以没人替用户态解开。键从交互内核的输入口喂，照 test/tool-premise.test.ts。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, commandsThroughApi, type ApiCall } from "../src/systems/api/index.ts";
import { wholeLayerCalls } from "../src/systems/select/index.ts";
import { arrivalImages, paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { DIALOG_CONFIRM } from "../src/user-space/interaction/ui-interface.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { gid } from "./document-walk-kit.ts";
installDomParserShim();

const ROOT = gid(1), SCENE = gid(2), A = gid(3), IMG_ROOT = gid(5), IMG_A = gid(6), PA = gid(21), VP = { w: 800, h: 600 };
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
const faces = (d: Document, g: Guid): number[] => { const t = d.reader.table(g, "face"), out: number[] = []; if (t) for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; };
const stateOf = (d: Document, g: Guid): string => (d.reader.blob(g) as Painting).state;
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 等到 ok，或者两秒。 */
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); }

/** emptyRoot = 根的面删光、里面摆一个画过的方块（缺省）；false = 只有根自己，面都在；fade = 里面那张画的图层半透明（和根的配上了、设置不一样）；broken = 这张画的字节换成坏的。 */
async function rig(o: { emptyRoot?: boolean; fade?: boolean; broken?: Guid } = {}) {
  const d0 = withGeometryReadings(productDocument([], graphics)), api0 = new APIRegistry(d0, PRODUCT_API_MODULES), run0 = (...c: ApiCall[]) => api0.runGesture(c);
  const box = (asset: Guid): ApiCall => ({ name: "mesh.add_primitive", args: { asset, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
  run0({ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } });
  run0(box(ROOT)); run0({ name: "paint.add_image", args: { asset: ROOT, new_image: IMG_ROOT, texel_density: 8 } });
  if (o.emptyRoot !== false) {
    run0({ name: "part.add_child", args: { owner: ROOT, geometry_type: "mesh", new_asset: A, new_part: PA, placement: { position: [3, 0, 0] } } });
    run0(box(A)); run0({ name: "paint.add_image", args: { asset: A, new_image: IMG_A, texel_density: 8 } });
    if (o.fade) run0({ name: "paint.set_layer", args: { asset: A, semantic: "color", layer: paintLayers(d0.reader, A, "color")![0]!.id, opacity: 0.3 } });
    run0({ name: "mesh.delete_elements", args: { asset: ROOT, points: Array.from({ length: d0.reader.table(ROOT, "point")!.end }, (_, i) => i) } });
    eq(faces(d0, ROOT).length, 0, "根的面删光了");
  }
  const all = wholeLayerCalls(d0.reader, SCENE, [], "all", () => true);
  if (all.length) run0(...all);
  const files = await savedFiles(d0);
  if (o.broken) files.set(`workpiece/images/${o.broken}/image.ora`, new Uint8Array([1, 2, 3, 4]));
  const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
  const d = withGeometryReadings(door.open().document), api = new APIRegistry(d, PRODUCT_API_MODULES), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  eq(stateOf(d, IMG_ROOT), "folded", "刚打开：根的画收着");
  const kit = assembleInteraction({ doc: commandsThroughApi(d, api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  const ctrl = (k: string, shift = false) => kit.input.key({ kind: "down", key: k, code: `Key${k.toUpperCase()}`, mods: { shift, ctrl: true, alt: false }, meta: false, repeat: false, t: 0 });
  const text = (): string => kit.ui.display.status.text;
  return { d, api, kit, ctrl, text };
}

describe("要用的画先解开", () => {
  it("人在这一层，这一层的画自己解开：没有面、没有显示问它也一样；里面那一份的不动", async () => {
    const r = await rig();
    await until(() => stateOf(r.d, IMG_ROOT) === "unfolded");
    eq(stateOf(r.d, IMG_ROOT), "unfolded"); eq(stateOf(r.d, IMG_A), "folded");
  });
  it("炸开进没有面、挂着画的一层：两张画都还收着时按下去 = 说正在解开，解开后自己做完；一步，撤销得回来", async () => {
    const r = await rig(), top = r.d.topHistoryStep();
    eq([...arrivalImages(r.d.reader, A, ROOT)].sort().join(), [IMG_ROOT, IMG_A].sort().join(), "要用的是两边的画");
    r.ctrl("g", true);
    assert(r.text().includes("正在解开"), `先说正在解开（${r.text()}）`); eq(r.d.topHistoryStep(), top, "还没做");
    await until(() => r.d.topHistoryStep() !== top);
    eq(faces(r.d, ROOT).length, 6, `六张面到了根（${r.text()}）`); assert(r.text().includes("画跟着面过去了"), r.text());
    assert(r.api.undo(), "能撤销"); eq(r.d.topHistoryStep(), top, "一步"); eq(faces(r.d, ROOT).length, 0);
  });
  it("两边图层设置不一样：解开之后才问得出来，照样先弹窗，确定了才做", async () => {
    const r = await rig({ fade: true }), top = r.d.topHistoryStep();
    r.ctrl("g", true);
    await until(() => r.kit.ui.display.dialog !== null);
    assert(r.kit.ui.display.dialog!.title.includes("不透明度"), "弹窗问图层怎么合"); eq(r.d.topHistoryStep(), top, "还没落定");
    r.kit.ui.act(DIALOG_CONFIRM);
    eq(faces(r.d, ROOT).length, 6);
  });
  it("没声明要用哪几张的命令（做成组件）：命令说没解开 = 解开之后同一串再跑一次", async () => {
    const r = await rig({ emptyRoot: false }), top = r.d.topHistoryStep();
    r.ctrl("g");
    assert(r.text().includes("正在解开"), r.text()); eq(r.d.topHistoryStep(), top);
    await until(() => r.d.topHistoryStep() !== top);
    eq(faces(r.d, ROOT).length, 0, `面都分到新的组件里了（${r.text()}）`);
  });
  it("解不开：什么都没做，说是哪一个的画；不会一直重试", async () => {
    const r = await rig({ broken: IMG_ROOT }), top = r.d.topHistoryStep();
    r.ctrl("g", true);
    await until(() => r.text().includes("没做"));
    assert(r.text().includes("「root」的画解不开"), r.text()); eq(r.d.topHistoryStep(), top); eq(faces(r.d, A).length, 6);
    r.ctrl("g", true);
    assert(r.text().includes("「root」的画解不开"), `再按一次当场说（${r.text()}）`);
  });
  it("等的时候文档走了一步：不照旧的选区做，说一句", async () => {
    const r = await rig();
    r.ctrl("g", true);
    r.api.runGesture([{ name: "document.asset.set_property_values", args: { asset: A, at: [], ids: ["name"], values: [{ value: "改过名" }] } }]);
    const top = r.d.topHistoryStep();
    await until(() => r.text().includes("没做"));
    assert(r.text().includes("又做了别的"), r.text()); eq(r.d.topHistoryStep(), top); eq(faces(r.d, ROOT).length, 0);
    r.ctrl("g", true); eq(faces(r.d, ROOT).length, 6, "再按一次就做了");
  });
});
