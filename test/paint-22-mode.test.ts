// test/paint-22-mode.test.ts —— 绘制工单第 22 刀：模式、paint target、物件设置窗口「绘制」那一页。
// created 2026-12-12 by Claude Opus 5.5。对照都是从文档、工作台里读出来的（不抄期望的整份值）。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { PAINT_REGISTRATION, IMAGE_MAPPING, readImageMapping } from "../src/systems/paint/index.ts";
import { DEFAULT_PACK_MARGIN, UV_POLICY, AUTO_UV_REGISTRATION, readUvPolicyEntry, uvPolicyWrites } from "../src/systems/auto-uv/index.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, MODE, PAINT_TARGET, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { exportWorkbench, importWorkbench } from "../src/user-space/workbench/files.ts";
import { HIERARCHY_LIST, HIERARCHY_WINDOW, MODE_ITEM, OBJECT_GROUP, OBJECT_PAGE_KEY, OBJECT_WINDOW, PAINT_LAYERS_LIST } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
function rig(boxProps: { readonly [k: string]: { readonly [k: string]: Json } } = {}) {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, PAINT_REGISTRATION, AUTO_UV_REGISTRATION], unstamped: STANDARD_UNSTAMPED });
  runAny(d, [
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" }, ...boxProps } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  const doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [PART], SCENE);
  const cam = new OrbitCamera();
  const it = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
  return { d, wb, it };
}
/** 换 paint target = 大纲窗图层页点那一张画的行（第 33 刀起；顶栏那一格拿掉了）。 */
function pickTarget(k: ReturnType<typeof rig>["it"], name: string): void {
  if (!k.ui.display.lists[PAINT_LAYERS_LIST]) { if (!Object.values(k.ui.display.lists).some((x) => x)) k.ui.act(HIERARCHY_WINDOW); k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST }); }
  k.ui.list(PAINT_LAYERS_LIST, { kind: "tap", row: `i:${name}`, clicks: 1, shift: false, ctrl: false });
}
const uvReadout = (k: ReturnType<typeof rig>["it"]) => k.ui.display.toolConfig.bar.find((f) => f.key === "paintUv")!;
const MAPPING = { [IMAGE_MAPPING]: { items: { color: { uv: "UVMap" }, tile: { uv: "UVMap.001" } } } };

describe("绘制工单第 22 刀：模式", () => {
  it("模式下拉换到绘制：工作台的 mode 跟着、左栏换成绘制的一组、只管自由建模的工具选项不露；换回来复原", () => {
    const { wb, it: k } = rig();
    const railTools = () => k.ui.display.rail.flatMap((g) => [...g.pinned, ...g.pool]).map((x) => x.id);
    const before = railTools();
    eq(k.ui.display.mode.label, "自由建模");
    assert(k.ui.display.toolConfig.bar.every((f) => f.key !== "paintUv"), "不在绘制模式 = UV 读数不露");
    k.ui.act(MODE_ITEM + "paint");
    eq(wb.appState.get(MODE, SCENE), "paint");
    eq(k.ui.display.mode.label, "绘制");
    assert(railTools().includes("tool:paint_pen") && !railTools().includes("tool:knife"), "左栏 = 绘制的一组");
    assert(k.ui.display.toolConfig.bar.every((f) => f.key !== "pickVerts"), "拾取范围只管自由建模：绘制模式里不露");
    k.ui.act(MODE_ITEM + "freeform");
    eq(railTools().join(","), before.join(","), "换回来左栏一样");
  });
  it("工作台存了再开：模式、paint target 都还在（视图的 paint_target、AppState 的 mode）", () => {
    const { wb, it: k } = rig(MAPPING);
    k.ui.act(MODE_ITEM + "paint");
    pickTarget(k, "tile");
    const stored = JSON.parse(JSON.stringify(exportWorkbench(wb)));
    const wb2 = openWorkbench(WORKBENCH_KEYS);
    eq(importWorkbench(wb2, stored).length, 0, "都读得懂");
    eq(wb2.appState.get(MODE, SCENE), "paint");
    eq(wb2.view.get(PAINT_TARGET, SCENE), "tile");
  });
});

describe("绘制工单第 22 刀：paint target（第 33 刀起在大纲窗的图层页换、UV 读数在工具仪表盘）", () => {
  it("默认 = color；图层页列出这一层定义里的每一项；换一项 = 写视图，不进撤销", () => {
    const { d, wb, it: k } = rig(MAPPING);
    k.ui.act(MODE_ITEM + "paint");
    eq(wb.view.get(PAINT_TARGET, SCENE), "color");
    pickTarget(k, "color");
    const imageRows = k.ui.display.lists[PAINT_LAYERS_LIST]!.rows.filter((r) => r.depth === 0).map((r) => r.id.slice(2));
    eq(imageRows.join(","), readImageMapping((d.reader.find(BOX, []) as Record<string, unknown>)[IMAGE_MAPPING]).map((r) => r.name).join(","));
    eq(uvReadout(k).value, "manual", "UVMap 没有指派 = 手动");
    const undoable = d.canUndo();
    pickTarget(k, "tile");
    eq(wb.view.get(PAINT_TARGET, SCENE), "tile");
    eq(d.canUndo(), undoable, "不是命令：撤销栈不变");
  });
  it("UV map 指派成 per_face = 自动；这一层没有这一项 = 说没有", () => {
    const { wb, it: k } = rig({ ...MAPPING, [UV_POLICY]: { items: { UVMap: { unwrap: { method: "per_face", texel_density: 64 }, pack: { margin: 1 } } } } });
    k.ui.act(MODE_ITEM + "paint");
    eq(uvReadout(k).value, "auto");
    wb.view.set(PAINT_TARGET, "normal", SCENE);
    const f = uvReadout(k);
    eq(f.value, "none");
    const hint = f.def.kind === "enum" ? f.def.values.find((v) => v.id === "none")?.hint ?? "" : "";
    assert(hint.includes("没有"), hint);
  });
});

describe("绘制工单第 22 刀：物件设置窗口「绘制」那一页", () => {
  const openPaintPage = (k: ReturnType<typeof rig>["it"]) => { k.ui.act(OBJECT_WINDOW); k.ui.set(OBJECT_GROUP, OBJECT_PAGE_KEY, "paint"); return k.ui.display.object!; };
  it("每一项一节、每个 UV map 一节；改 uv_policy 的方法 = 一条命令、一步，撤销一次回去", () => {
    const { d, it: k } = rig(MAPPING);
    const o = openPaintPage(k);
    eq(o.page, "paint");
    const titles = o.sections.map((s) => s.title);
    assert(titles.includes("color") && titles.includes("tile") && titles.includes("UV map「UVMap」"), titles.join(","));
    const read = () => readUvPolicyEntry((d.reader.find(BOX, []) as Record<string, unknown>)[UV_POLICY], "UVMap");
    eq(JSON.stringify(read()), JSON.stringify({ entry: null, written: false }), "开头没有 uv_policy");
    const key = o.sections.find((s) => s.title === "UV map「UVMap」")!.fields[0]!.key;
    k.ui.set(OBJECT_GROUP, key, "per_face");
    const r = read();
    assert(r !== "unreadable" && r.entry?.method === "per_face" && r.entry.margin === DEFAULT_PACK_MARGIN, "条目新建：方法写上、默认的 margin 明写进去");
    d.undo();
    eq(JSON.stringify(read()), JSON.stringify({ entry: null, written: false }), "撤销一次回到没有");
  });
  it("改 image_mapping 一项照的 UV map = 一条命令；空着 = 不改", () => {
    const { d, it: k } = rig(MAPPING);
    const o = openPaintPage(k);
    const key = o.sections.find((s) => s.title === "color")!.fields[0]!.key;
    const uvOf = () => readImageMapping((d.reader.find(BOX, []) as Record<string, unknown>)[IMAGE_MAPPING]).find((r) => r.name === "color")!.uv;
    k.ui.set(OBJECT_GROUP, key, "");
    eq(uvOf(), "UVMap", "空着不改");
    k.ui.set(OBJECT_GROUP, key, "UVMap.001");
    eq(uvOf(), "UVMap.001");
    d.undo();
    eq(uvOf(), "UVMap");
  });
  it("uvPolicyWrites：property 没写 / 条目没有 / 组没有 / 只写几格，各交一份写法", () => {
    eq(JSON.stringify(uvPolicyWrites(undefined, "A", "unwrap", { method: "manual" })), JSON.stringify([{ at: [], ids: [UV_POLICY], values: [{ items: { A: { unwrap: { method: "manual" }, pack: { margin: DEFAULT_PACK_MARGIN } } } }] }]));
    eq(JSON.stringify(uvPolicyWrites({ items: {} }, "A", "pack", { margin: 3 })), JSON.stringify([{ at: [UV_POLICY, "items"], ids: ["A"], values: [{ pack: { margin: 3 } }] }]));
    eq(JSON.stringify(uvPolicyWrites({ items: { A: { pack: { margin: 1 } } } }, "A", "unwrap", { texel_density: 8 })), JSON.stringify([{ at: [UV_POLICY, "items", "A"], ids: ["unwrap"], values: [{ texel_density: 8 }] }]));
    eq(JSON.stringify(uvPolicyWrites({ items: { A: { unwrap: { method: "per_face" } } } }, "A", "unwrap", { method: "manual" })), JSON.stringify([{ at: [UV_POLICY, "items", "A", "unwrap"], ids: ["method"], values: ["manual"] }]));
    eq(uvPolicyWrites("x", "A", "unwrap", { method: "manual" }), "unreadable");
  });
});
