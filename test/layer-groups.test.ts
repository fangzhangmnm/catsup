// test/layer-groups.test.ts —— 层次控件工单第 5 刀：图层组，三维那一半（命令、大纲窗的图层页、画笔的前提、合并两个带组的物体、存了再开）。
// created 2026-12-17 by Claude Opus 5.5。对照都是算出来的：动组前后合成好的图比、撤销重做逐字节比、图层树从文档里读。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { arrivalLayerDifferences, paintLayers, paintLayerTree, readyPaintImage, type PaintLayerNode } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, PAINT_LAYER_GUID, PAINT_LAYERS_COLLAPSED, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { pointedLayer } from "../src/user-space/interaction/pointed-layer.ts";
import { HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, MODE_ITEM, PAINT_LAYERS_LIST, type ListAction } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PAINT_TOOLS } from "../src/user-space/tools/paint/brush.ts";
import { PAINT_BUCKET_TOOL } from "../src/user-space/tools/paint/bucket.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
const C = (name: string, args: object = {}): ApiCall => ({ name, args: { asset: ROOT, ...args } }) as never;
/** 图层树写成一行：「a,G[b,c]」，从下往上。 */
const shape = (ns: readonly PaintLayerNode[]): string => ns.map((n) => (n.children ? `${n.name}[${shape(n.children)}]` : n.name)).join();
/** 根 = 一个方块，已经开始画；从下往上三层 a、b、c，各填几张面（有重叠），b、c 半透明。背景关着。 */
function scene() {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  const run = (c: ApiCall): unknown => api.runGesture([c])[0];
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  run(C("paint.add_image", { new_image: IMAGE, texel_density: 16 }));
  const a = paintLayers(d.reader, ROOT)![0].id, add = (name: string, more: object = {}): number => (run(C("paint.add_layer", { name, ...more })) as { layer: number }).layer;
  run(C("paint.set_layer", { layer: a, name: "a" }));
  const b = add("b"), c = add("c");
  run(C("paint.fill", { layer: a, faces: Int32Array.of(0, 1, 2), color: [1, 0, 0] }));
  run(C("paint.fill", { layer: b, faces: Int32Array.of(1, 2, 3), color: [0, 1, 0] }));
  run(C("paint.fill", { layer: c, faces: Int32Array.of(2, 3, 4), color: [0, 0, 1] }));
  run(C("paint.set_layer", { layer: b, opacity: 0.6, mode: "multiply" })); run(C("paint.set_layer", { layer: c, opacity: 0.5 }));
  run(C("paint.set_background", { visible: false }));
  const tree = (): readonly PaintLayerNode[] => paintLayerTree(d.reader, ROOT)!;
  return { d, api, run, add, a, b, c, tree, shape: () => shape(tree()), said: () => api.lastComments().map((x) => x.code).join(), picture: (): Uint8Array => (d.reader.blob(IMAGE) as Painting).picture()!.rgba.slice(),
    group: (name: string, more: object = {}): number => (run(C("paint.add_group", { name, ...more })) as { layer: number }).layer };
}
type S = ReturnType<typeof scene>;
function worst(a: ArrayLike<number>, b: ArrayLike<number>): number {
  eq(a.length, b.length);
  let w = 0;
  for (let o = 0; o < a.length; o += 4) { w = Math.max(w, Math.abs(a[o + 3] - b[o + 3])); if (a[o + 3] && b[o + 3]) for (let k = 0; k < 3; k++) w = Math.max(w, Math.abs(a[o + k] - b[o + k])); }
  return w;
}
/** 做一步：树变成 want；撤销、重做，树和图逐字节回来。 */
function step(s: S, call: ApiCall, want: string): unknown {
  const t0 = JSON.stringify(s.tree()), p0 = s.picture(), out = s.run(call);
  eq(s.shape(), want, `${call.name}（${s.said()}）`);
  const t1 = JSON.stringify(s.tree()), p1 = s.picture();
  s.d.undo(); eq(JSON.stringify(s.tree()), t0, "撤销"); eq(worst(s.picture(), p0), 0);
  s.d.redo(); eq(JSON.stringify(s.tree()), t1, "重做"); eq(worst(s.picture(), p1), 0);
  return out;
}

describe("层次控件工单第 5 刀：图层组的命令", () => {
  it("新建、移进移出、放到第几个、嵌套、解组、复制、删：树对，每条一步，撤销重做逐字节", () => {
    const s = scene();
    const g = (step(s, C("paint.add_group", { name: "G", above: s.a }), "a,G[],b,c") as { layer: number }).layer;
    step(s, C("paint.move_into_group", { layer: s.b, group: g }), "a,G[b],c");
    step(s, C("paint.move_into_group", { layer: s.a, group: g }), "G[a,b],c");
    step(s, C("paint.move_layer", { layer: s.c, into_group: g, to: 1 }), "G[a,c,b]");
    step(s, C("paint.move_layer", { layer: s.c, to: 0 }), "G[c,a,b]");
    step(s, C("paint.move_layer", { layer: s.a, to_outermost: true, to: 0 }), "a,G[c,b]");
    step(s, C("paint.move_out_of_group", { layer: s.b }), "a,G[c],b");
    const h = (step(s, C("paint.add_group", { name: "H" }), "a,G[c],b,H[]") as { layer: number }).layer;
    step(s, C("paint.move_layer", { layer: g, into_group: h, to: 0 }), "a,b,H[G[c]]");
    step(s, C("paint.add_layer", { name: "d", above: s.c }), "a,b,H[G[c,d]]");
    step(s, C("paint.duplicate_layer", { layer: g }), "a,b,H[G[c,d],G[c,d]]");
    step(s, C("paint.ungroup", { group: h }), "a,b,G[c,d],G[c,d]");
    step(s, C("paint.remove_layer", { layer: g }), "a,b,G[c,d]");
  });
  it("组合成一层：看上去不变，名字和设置照组的；穿透的组变成正常", () => {
    for (const set of [{}, { opacity: 0.4, mode: "multiply" }]) {
      const s = scene(), g = s.group("G");
      for (const l of [s.b, s.c]) s.run(C("paint.move_into_group", { layer: l, group: g }));
      if (Object.keys(set).length) s.run(C("paint.set_layer", { layer: g, ...set }));
      const before = s.picture();
      const made = (step(s, C("paint.merge_group", { group: g }), "a,G") as { layer: number }).layer, l = paintLayers(s.d.reader, ROOT)![1];
      eq(l.id, made); eq([l.mode, l.opacity].join(), [(set as { mode?: string }).mode ?? "source-over", (set as { opacity?: number }).opacity ?? 1].join());
      assert(worst(before, s.picture()) <= 1, `看上去不变（差 ${worst(before, s.picture())}）`);
    }
  });
  it("组的眼睛藏起里面的；删掉最后的图层所在的组 = 补一个空的", () => {
    const s = scene(), g = s.group("G");
    for (const l of [s.b, s.c]) s.run(C("paint.move_into_group", { layer: l, group: g }));
    s.run(C("paint.set_layer", { layer: g, visible: false }));
    const hidden = s.picture();
    s.d.undo(); s.run(C("paint.set_layer", { layer: s.b, visible: false })); s.run(C("paint.set_layer", { layer: s.c, visible: false }));
    eq(worst(hidden, s.picture()), 0, "藏起组 = 里面的都藏起");
    s.run(C("paint.move_into_group", { layer: s.a, group: g })); s.run(C("paint.remove_layer", { layer: g }));
    eq(paintLayers(s.d.reader, ROOT)!.length, 1);
  });
  it("做不了的说一句，什么都不变", () => {
    const s = scene(), g = s.group("G"), h = s.group("H", { above: g });
    s.run(C("paint.move_into_group", { layer: h, group: g }));
    const t0 = JSON.stringify(s.tree()), no = (call: ApiCall, code: string): void => { s.run(call); eq(s.said(), code, call.name); eq(JSON.stringify(s.tree()), t0); };
    no(C("paint.move_into_group", { layer: g, group: h }), "groupInsideItself"); no(C("paint.move_layer", { layer: g, into_group: h, to: 0 }), "groupInsideItself");
    no(C("paint.move_into_group", { layer: g, group: g }), "groupInsideItself"); no(C("paint.move_into_group", { layer: s.a, group: s.b }), "groupNotFound");
    no(C("paint.move_layer", { layer: s.a, into_group: g, to: 2 }), "placeNotRight"); no(C("paint.move_out_of_group", { layer: s.a }), "notInGroup");
    no(C("paint.set_layer", { layer: g, lock_alpha: true }), "groupHasNoAlphaLock"); no(C("paint.set_layer", { layer: s.a, mode: "pass-through" }), "modeNotRight");
    no(C("paint.fill", { layer: g, faces: Int32Array.of(0), color: [1, 1, 1] }), "layerIsGroup"); no(C("paint.merge_layer_down", { layer: g }), "layerIsGroup"); no(C("paint.ungroup", { group: 999 }), "groupNotFound");
    s.run(C("paint.set_layer", { layer: g, mode: "pass-through" })); eq(s.said(), "");
  });
  it("剪贴到一个组：组里空白的图层画上第一笔，合成好的图和从头合成的一样", () => {
    const s = scene(), g = s.group("G", { above: s.a }), inner = s.add("空");
    s.run(C("paint.move_into_group", { layer: inner, group: g })); s.run(C("paint.remove_layer", { layer: s.b })); s.run(C("paint.set_layer", { layer: s.c, clipping_mask: true }));
    eq(s.shape(), "a,G[空],c");
    s.picture();   // 合成过一次：下面只重合成变了的那一块
    s.run(C("paint.fill", { layer: inner, faces: Int32Array.of(4), color: [1, 1, 0] }));
    const got = s.picture();
    s.run(C("paint.set_layer", { layer: s.a, visible: false })); s.picture(); s.d.undo();   // 整张重来
    eq(worst(got, s.picture()), 0);
  });
  it("存了再开：树、组的设置、GUID、合成好的图都在", async () => {
    const s = scene(), g = s.group("G", { above: s.a }), h = s.group("H");
    s.run(C("paint.move_into_group", { layer: s.b, group: g })); s.run(C("paint.move_into_group", { layer: g, group: h })); s.run(C("paint.set_layer", { layer: g, opacity: 0.5, mode: "screen", clipping_mask: true }));
    const bare = (ns: readonly PaintLayerNode[]): unknown => ns.map(({ id: _id, children, ...n }) => ({ ...n, ...(children ? { children: bare(children) } : {}) })), before = JSON.stringify(bare(s.tree())), pic = s.picture();
    const door = await inspectPackage(memoryFiles(await savedFiles(s.d)), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
    const d2 = (await door.open()).document;
    await readyPaintImage(d2.reader, IMAGE);
    eq(JSON.stringify(bare(paintLayerTree(d2.reader, ROOT)!)), before); eq(worst((d2.reader.blob(IMAGE) as Painting).picture()!.rgba, pic), 0);
  });
});

describe("层次控件工单第 5 刀：合并、分离时组跟着走", () => {
  const A = gid(13), B = gid(14), IMG_A = gid(15), IMG_B = gid(16), PA = gid(23), PB = gid(24), NEW = gid(26), IMG_N = gid(27);
  function two() {
    const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES), run = (c: ApiCall): unknown => api.runGesture([c])[0];
    api.runGesture([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" } } } }, { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } }]);
    const box = (asset: Guid, part: string, at: number, image: Guid): void => {
      run({ name: "part.add_child", args: { owner: ROOT, geometry_type: "mesh", new_asset: asset, new_part: part, placement: { position: [at, 0, 0] } } });
      run({ name: "mesh.add_primitive", args: { asset, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
      run({ name: "paint.add_image", args: { asset, new_image: image, texel_density: 8 } });
      run({ name: "paint.set_layer", args: { asset, layer: paintLayers(d.reader, asset)![0].id, name: "底" } });
    };
    box(A, PA, 0, IMG_A); box(B, PB, 3, IMG_B);
    const on = (asset: Guid, name: string, args: object): number => (run({ name, args: { asset, ...args } } as never) as { layer: number } | null)?.layer ?? -1;
    /** 在组里放一层、六张面填上颜色。 */
    const inGroup = (asset: Guid, group: number, name: string, color: number[]): number => { const l = on(asset, "paint.add_layer", { name }); on(asset, "paint.move_into_group", { layer: l, group }); on(asset, "paint.fill", { layer: l, faces: Int32Array.of(0, 1, 2, 3, 4, 5), color }); return l; };
    return { d, api, run, on, inGroup, shape: (g: Guid) => shape(paintLayerTree(d.reader, g)!), filled: (image: Guid, name: string): number => { const p = d.reader.blob(image) as Painting, { width, height } = p.size()!, l = p.layers()!.find((x) => x.name === name)!, px = p.kernel!.layerTiles.getRegion(l.id, 0, 0, width, height); let n = 0; for (let o = 3; o < px.length; o += 4) if (px[o]) n++; return n; } };
  }
  it("part.join：照整条路配；同名的组并进去、没有的组照源的设置新建，先后照源的；设置不一样的列出来", () => {
    const s = two();
    const ga = s.on(A, "paint.add_group", { name: "衣服" }); s.inGroup(A, ga, "线", [1, 0, 0]);
    const gb = s.on(B, "paint.add_group", { name: "衣服" }); s.inGroup(B, gb, "线", [0, 1, 0]); s.inGroup(B, gb, "色", [0, 0, 1]);
    const face = s.on(B, "paint.add_group", { name: "脸" }); s.inGroup(B, face, "线", [1, 1, 0]); s.on(B, "paint.set_layer", { layer: face, opacity: 0.5, mode: "multiply" }); s.on(B, "paint.set_layer", { layer: gb, opacity: 0.3 });
    eq(s.shape(A), "底,衣服[线]"); eq(s.shape(B), "底,衣服[线,色],脸[线]");
    eq(JSON.stringify(arrivalLayerDifferences(s.d.reader, B, A)), JSON.stringify(["衣服"]));
    const had = s.filled(IMG_A, "线");
    s.run({ name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [] } });
    eq(s.shape(A), "底,衣服[线,色],脸[线]");
    const made = paintLayerTree(s.d.reader, A)![2]; eq([made.opacity, made.mode].join(), "0.5,multiply");
    eq(s.filled(IMG_A, "线"), 2 * had, "同名的图层里多了搬来的六张面"); eq(s.filled(IMG_A, "色"), had, "新建的图层里只有搬来的");
    s.d.undo(); eq(s.shape(A), "底,衣服[线]"); s.d.redo(); eq(s.shape(A), "底,衣服[线,色],脸[线]");
  });
  it("做成组件（新建的 image）：组和里面的图层都跟过去", () => {
    const s = two(), g = s.on(A, "paint.add_group", { name: "衣服" }); s.inGroup(A, g, "线", [1, 0, 0]);
    const inner = s.on(A, "paint.add_group", { name: "内" }); s.on(A, "paint.move_into_group", { layer: inner, group: g }); s.inGroup(A, inner, "深", [0, 1, 0]);
    s.run({ name: "document.asset.add", args: { asset: NEW, type: "definitions", properties: { name: { value: "n" }, geometry_type: { value: "mesh" } } } });
    s.api.runGesture([{ name: "mesh.separate", args: { asset: A, dest: NEW, faces: [0, 1] } }]);
    const t = s.d.reader.table(NEW, "face")!, faces: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) faces.push(r);
    s.run({ name: "paint.faces_arrived", args: { from: A, dest: NEW, faces, moved: true, options: { new_images: [IMG_N] } } });
    assert(s.shape(NEW).endsWith("衣服[线,内[深]]"), s.shape(NEW));
    assert(s.filled(IMG_N, "深") > 0 && s.filled(IMG_N, "线") > 0, "像素跟过去了");
  });
});

const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 大纲窗开在图层页。 */
function rig() {
  const s = scene(), doc = commandsThroughApi(s.d, s.api), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  wb.view.set(ACTIVE_PATH, [], SCENE);
  const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
  k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW); k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
  const page = () => k.ui.display.lists[PAINT_LAYERS_LIST]!, act = (a: ListAction) => k.ui.list(PAINT_LAYERS_LIST, a);
  const row = (name: string) => { const r = page().rows.find((x) => x.label === name); if (!r) throw new Error(`没有「${name}」这一行：${page().rows.map((x) => x.label).join()}`); return r; };
  const pointed = () => pointedLayer(s.d.reader, ROOT, "color", wb.view.get(PAINT_LAYER_GUID, SCENE))!.layer;
  return { ...s, k, wb, page, act, row, pointed, tap: (n: string) => act({ kind: "tap", row: row(n).id, clicks: 1, shift: false, ctrl: false }), menu: (n: string, item: string) => act({ kind: "menu", row: row(n).id, item }), command: (c: string) => act({ kind: "command", command: `paint_layers.${c}` }),
    drop: (n: string, parent: string, before: string | null) => act({ kind: "drop", row: row(n).id, parent: parent === "" ? "i:color" : row(parent).id, before: before === null ? null : row(before).id }),
    rows: () => page().rows.slice(1, -1).map((r) => `${r.depth}${r.label}`).join(), into: (n: string) => row(n).menu!.find((m) => m.id === "move_in")?.children?.map((c) => c.label).join() ?? null };
}

describe("层次控件工单第 5 刀：图层页的组", () => {
  it("新建组 = 点着的正上面、点着它；拖进去、拖出来、组里换先后、点着的跟着", () => {
    const r = rig();
    r.tap("a"); r.command("add_group");
    eq(r.rows(), "1c,1b,1图层组 1,1a"); eq(r.pointed().name, "图层组 1");
    r.tap("c"); r.drop("c", "图层组 1", null); eq(r.rows(), "1b,1图层组 1,2c,1a"); eq(r.pointed().id, r.c);
    r.drop("a", "图层组 1", "c"); eq(r.rows(), "1b,1图层组 1,2a,2c");
    r.drop("a", "图层组 1", null); eq(r.rows(), "1b,1图层组 1,2c,2a", "组里排序");
    r.drop("c", "", "b"); eq(r.rows(), "1c,1b,1图层组 1,2a"); eq(r.pointed().id, r.c);
    const t = r.shape(); r.drop("b", "a", null); eq(r.shape(), t, "图层里放不进"); r.drop("图层组 1", "图层组 1", null); eq(r.shape(), t);
    r.tap("图层组 1"); r.command("add"); eq(r.rows().split(",").slice(0, 4).join(), `1c,1b,1${r.pointed().name},1图层组 1`, "点着组新建图层 = 组的正上面，不进组");
  });
  it("拖到组那一行上 = 和「移入组」同一条：从上面来的在最上，从下面来的在最下；已经在里面 = 不动；拖到画那一行上 = 最外面的最上面", () => {
    const r = rig(), onto = (n: string, parent: string): void => r.act({ kind: "drop", row: r.row(n).id, parent: parent === "" ? "i:color" : r.row(parent).id, before: null, onto: true });
    r.tap("b"); r.command("add_group"); onto("b", "图层组 1"); eq(r.rows(), "1c,1图层组 1,2b,1a");
    onto("c", "图层组 1"); eq(r.rows(), "1图层组 1,2c,2b,1a"); onto("a", "图层组 1"); eq(r.rows(), "1图层组 1,2c,2b,2a");
    const t = r.shape(); onto("a", "图层组 1"); eq(r.shape(), t); onto("图层组 1", "图层组 1"); eq(r.shape(), t); onto("a", "b"); eq(r.shape(), t);
    onto("b", ""); eq(r.rows(), "1b,1图层组 1,2c,2a"); r.drop("a", "", null); onto("a", ""); eq(r.rows(), "1a,1b,1图层组 1,2c");
  });
  it("「移入组 ▸」列出别的组（不列自己、里面的、现在在的），移出组；收着哪几个组住视图；移进收着的组 = 展开", () => {
    const r = rig();
    r.tap("a"); r.command("add_group"); r.tap("b"); r.command("add_group");
    eq(r.rows(), "1c,1图层组 2,1b,1图层组 1,1a"); eq(r.into("a"), "图层组 2,图层组 1"); eq(r.into("图层组 1"), "图层组 2");
    const pick = (n: string, g: string): void => r.menu(n, r.row(n).menu!.find((m) => m.id === "move_in")!.children!.find((c) => c.label === g)!.id);
    pick("图层组 1", "图层组 2"); pick("a", "图层组 2 / 图层组 1");
    eq(r.rows(), "1c,1图层组 2,2图层组 1,3a,1b"); eq(r.into("a"), "图层组 2"); eq(r.into("图层组 2"), null);
    r.act({ kind: "expand", row: r.row("图层组 2").id, open: false }); eq(r.rows(), "1c,1图层组 2,1b");
    eq(r.wb.view.get(PAINT_LAYERS_COLLAPSED, SCENE).join(), r.tree().find((n) => n.name === "图层组 2")!.guid);
    pick("b", "图层组 2"); eq(r.rows(), "1c,1图层组 2,2图层组 1,3a,2b");
    r.menu("a", "move_out"); eq(r.shape(), "图层组 2[b,a,图层组 1[]],c");
  });
  it("解组、组合成一层、删组之后点着谁；眼睛、只显示这一个管同一级；组的抽屉没有锁定不透明度、有穿透", () => {
    const r = rig();
    r.tap("a"); r.command("add_group"); r.drop("a", "图层组 1", null); r.drop("b", "图层组 1", "a"); eq(r.rows(), "1c,1图层组 1,2b,2a");
    r.tap("图层组 1");   // 已经点着它：再点一次 = 展开抽屉
    const drawer = r.row("图层组 1").drawer!; eq(drawer.map((f) => f.key).join(), "mode,opacity,clipping_mask");
    r.k.ui.set(LIST_GROUP, "mode", "pass-through"); eq(r.tree()[0].mode, "pass-through"); eq(r.row("图层组 1").tag!.text, "P");
    r.act({ kind: "status", rows: [r.row("b").id], alt: true }); eq(r.tree()[0].children!.map((l) => l.visible).join(), "false,true"); assert(r.tree()[1].visible, "别的一级不动"); r.d.undo();
    r.act({ kind: "status", rows: [r.row("图层组 1").id], alt: false }); assert(r.row("a").marks.includes("hidden") && r.row("a").status!.icon === "visibility-show", "外面藏着 = 画淡，自己的眼睛不动"); r.d.undo();
    r.menu("图层组 1", "ungroup"); eq(r.rows(), "1c,1b,1a"); eq(r.pointed().id, r.b); r.d.undo();
    r.tap("a"); r.menu("图层组 1", "merge_group"); eq(r.rows(), "1c,1图层组 1"); eq(r.pointed().name, "图层组 1"); assert(!r.pointed().children, "点着合成的那一层"); r.d.undo();
    r.tap("a"); r.menu("图层组 1", "remove"); eq(r.rows(), "1c"); eq(r.pointed().id, r.c);
  });
  it("前提：点着组、外面的组藏着 = 画笔、橡皮、油漆桶不画、说为什么；点着里面的图层 = 能画", () => {
    const s = scene(), g = s.group("G"); s.run(C("paint.move_into_group", { layer: s.b, group: g }));
    const ask = (id: string, paintLayer: number): string | null => [...PAINT_TOOLS, PAINT_BUCKET_TOOL].find((t) => t.id === id)!.premise!({ reader: s.d.reader, layer: ROOT, paintTarget: "color", paintLayer, config: { options: {} } } as never)?.why ?? null;
    for (const t of ["paint_pen", "paint_eraser", "paint_bucket"]) { assert(ask(t, g)!.includes("图层组"), t); eq(ask(t, s.b), null, t); }
    s.run(C("paint.set_layer", { layer: g, visible: false }));
    for (const t of ["paint_pen", "paint_eraser", "paint_bucket"]) assert(ask(t, s.b)!.includes("「G」藏着"), t);
  });
});
