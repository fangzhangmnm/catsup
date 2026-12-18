// 绘制工单第 24 刀：取色面板——颜色的选项的值、取色面板指着谁、交互内核里的开关和存进视图。
// created 2026-12-12 by Claude Fable 5.2。
// · 颜色的选项：值只收写全的 "#rrggbb"，存成小写；别的不收。
// · 取色面板的模块（纯的）：点了色块 = 指着那一格、开窗；指着的那一格不在了 = 改指工具仪表盘里第一格颜色，指针留着；都没有 = 没有可以指的；只读的格不指。
// · 交互内核：set(COLOR_PANEL_GROUP, …) 开窗、act(COLOR_WINDOW) 开关；开没开进视图的 float_window（scope = window.color）；人挪了窗进 display.places。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { coerceOption, type OptionDef } from "../src/controller/tool-options.ts";
import { openColorPanel } from "../src/user-space/interaction/color-panel.ts";
import { COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, COLOR_WINDOW, WINDOW_PLACE_GROUP, colorTarget, colorTargetOf, windowPlaceKey, type InteractionField } from "../src/user-space/interaction/ui-interface.ts";
import { GRAY_RAMP } from "../src/controller/curve-ramp-values.ts";
import { FLOAT_WINDOW } from "../src/user-space/workbench/keys.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const COLOR: OptionDef = { kind: "color", label: "颜色", def: "#000000", scope: "session" };
const F = (group: string, key: string, value: string, extra: Partial<InteractionField> = {}): InteractionField => ({ group, key, def: COLOR, value, ...extra });
const NUM: InteractionField = { group: "pen", key: "size", def: { kind: "number", label: "大小", def: 1, min: 0, max: 10, step: 1, scope: "session" }, value: 1 };

describe("颜色的选项（绘制工单第 24 刀）", () => {
  it("值只收写全的 #rrggbb，存成小写", () => {
    eq(coerceOption(COLOR, "#3A7FD5"), "#3a7fd5");
    eq(coerceOption(COLOR, "#abc"), undefined, "三位的不收（取色面板先解析成写全的）");
    eq(coerceOption(COLOR, "red"), undefined); eq(coerceOption(COLOR, 0xff0000), undefined); eq(coerceOption(COLOR, "#12345g"), undefined);
  });
  it("「哪个字段」拼成 set 的值、拆得回来；不是拼出来的 = null", () => {
    const t = colorTargetOf(colorTarget("paint_pen", "color"));
    eq(t?.group, "paint_pen"); eq(t?.key, "color"); eq(t?.path?.length, 0, "整个值");
    eq(JSON.stringify(colorTargetOf(colorTarget("d", "r", ["stops", 1, "color"]))?.path), '["stops",1,"color"]'); eq(colorTargetOf(colorTarget("d", "r", null))?.path, null);
    eq(colorTargetOf('["a","b",[1.5]]'), null); eq(colorTargetOf('["a","b",3]'), null);
    eq(colorTargetOf("paint_pen"), null); eq(colorTargetOf(3), null); eq(colorTargetOf("[1,2]"), null); eq(colorTargetOf('["a"]'), null);
  });
});

describe("取色面板指着谁（绘制工单第 24 刀）", () => {
  it("没开 = null；点了色块 = 指着那一格、开窗", () => {
    const p = openColorPanel(), pen = F("pen", "color", "#111111"), lamp = F("object", "lamp", "#222222");
    eq(p.display(() => [pen, lamp], () => [pen]), null);
    p.point("object", "lamp");
    eq(p.open, true);
    eq(p.display(() => [pen, lamp], () => [pen])?.field, lamp, "指着点的那一格，不是工具的");
  });
  it("指着的那一格不在了 = 改指工具仪表盘里第一格颜色；指针留着，那一格回来又是它", () => {
    const p = openColorPanel(), pen = F("pen", "color", "#111111"), second = F("pen", "back", "#333333"), lamp = F("object", "lamp", "#222222");
    p.point("object", "lamp");
    eq(p.display(() => [NUM, pen, second], () => [NUM, pen, second])?.field, pen, "物件设置窗口关了：改指工具的第一格颜色（数值的格跳过）");
    eq(p.display(() => [pen, lamp], () => [pen])?.field, lamp, "那一格回来了");
  });
  it("都没有 = 没有可以指的，窗不自己关；只读的格不指；同名不同组的不认", () => {
    const p = openColorPanel();
    p.setOpen(true);
    const d = p.display(() => [NUM], () => [NUM]);
    assert(d !== null && d.field === null, "开着、没有可以指的");
    eq(p.display(() => [F("pen", "color", "#111111", { readOnly: true })], () => [F("pen", "color", "#111111", { readOnly: true })])?.field, null, "只读的格不指");
    p.point("pen", "color");
    eq(p.display(() => [F("eraser", "color", "#444444")], () => [])?.field, null, "键一样、组不一样 = 不是它");
    p.setOpen(false);
    eq(p.display(() => [], () => []), null);
  });
  it("指着值里的一部分：颜色是那一部分的；点着的换了，指针本来就在那一格才跟过去、不开窗（UI 预制件工单第 3 刀）", () => {
    const p = openColorPanel(), pen = F("pen", "color", "#111111");
    const ramp: InteractionField = { group: "d", key: "r", def: { kind: "ramp", label: "色带", def: GRAY_RAMP, scope: "session" }, value: GRAY_RAMP };
    const now = () => p.display(() => [pen, ramp], () => [pen]), stop = (i: number) => ["stops", i, "color"];
    p.follow("d", "r", stop(1)); eq(p.open, false, "follow 不开窗");
    p.point("pen", "color"); p.follow("d", "r", stop(1)); eq(now()?.field, pen, "指着别的 = 不动");
    p.point("d", "r", stop(0)); eq(now()?.field, ramp); eq(now()?.part?.value, "#000000"); eq(now()?.part?.label, "色标颜色");
    p.follow("d", "r", stop(1)); eq(now()?.part?.value, "#ffffff", "跟过去");
    p.follow("d", "r", stop(5)); eq(now()?.field, pen, "没有这个号 = 这一刻不在界面上");
    p.follow("d", "r", null); eq(now()?.field, pen, "没有点着的"); p.follow("d", "r", stop(0)); eq(now()?.part?.value, "#000000", "又点着了 = 回来");
    p.point("d", "r"); eq(now()?.field, pen, "整条色带不是一种颜色");
  });
});

// ---------- 交互内核：display.toolConfig 的四串 ----------
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
function rig() {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED });
  runAny(d, [
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  const doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [PART], SCENE);
  const cam = new OrbitCamera();
  const it = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  return { wb, it };
}


describe("交互内核：取色面板的开关（绘制工单第 24 刀）", () => {
  it("点色块 = 开窗；act 开关；开没开进视图的 float_window；人挪了窗进 display.places", () => {
    const { wb, it: k } = rig();
    eq(k.ui.display.colorPanel, null, "一开始关着");
    k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget("paint_pen", "color"));
    const d = k.ui.display.colorPanel;
    assert(d !== null, "开了");
    eq(d!.field, null, "现在没有一把工具带颜色的选项：没有可以指的");
    eq(wb.view.get(FLOAT_WINDOW, COLOR_WINDOW).open, true, "开没开写进视图");
    k.ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "left"), 40); k.ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "top"), 50);
    eq(JSON.stringify(k.ui.display.places[COLOR_WINDOW]), JSON.stringify({ left: 40, top: 50 }));
    k.ui.act(COLOR_WINDOW);
    eq(k.ui.display.colorPanel, null, "再点 = 关");
    eq(wb.view.get(FLOAT_WINDOW, COLOR_WINDOW).open, false);
    k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, "不是拼出来的");
    eq(k.ui.display.colorPanel, null, "值不对 = 不动");
    k.ui.act(COLOR_WINDOW);
    assert(k.ui.display.colorPanel !== null, "act 也开得了");
  });
});
