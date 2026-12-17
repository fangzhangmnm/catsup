// test/outliner-status.test.ts —— 大纲窗层级页行尾的「状态」和「…」（2026-12-14，tentative）：点状态照页头选的那一样改；划过几行 = 一步；Alt+点眼睛 = solo；「…」里的锁、上移下移。
// created 2026-12-14 by Claude Opus 5.5。对照都从文档里读（hidden / locked / select_locked 的有效值、部件清单的先后）。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { HIDDEN, LOCKED, effectiveProperty, hiddenOf, lockedOf, partsOf } from "../src/document-model/expansion/index.ts";
import { readEditorScene } from "../lib/editor-scene/index.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_RENAME } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";

const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000003";
const DEFS = ["00000000-0000-4000-8000-000000000011", "00000000-0000-4000-8000-000000000012", "00000000-0000-4000-8000-000000000013"];
const PARTS = ["00000000-0000-4000-9000-000000000001", "00000000-0000-4000-9000-000000000002", "00000000-0000-4000-9000-000000000003"];
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 根（空）底下三份部件，各摆一个不同的定义（不合成一行）。大纲窗开在层级页。 */
function rig() {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED });
  d.runGesture([
    ...DEFS.map((g, i) => ({ name: "document.asset.add" as const, args: { asset: g, type: "definitions", properties: { name: { value: `件${i + 1}` }, geometry_type: { value: "empty" } } } })),
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: PARTS.map((p, i) => ({ guid: p, asset: { ref: DEFS[i] } })) } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  ]);
  const doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
  k.ui.act(HIERARCHY_WINDOW);
  const page = () => k.ui.display.lists[HIERARCHY_LIST]!;
  const row = (i: number) => page().rows.find((r) => r.id === `p:${PARTS[i]}`)!;
  const act = (a: Parameters<typeof k.ui.list>[1]) => k.ui.list(HIERARCHY_LIST, a);
  const flag = (i: number, f: string) => effectiveProperty(d.reader, ROOT, PARTS[i], DEFS[i], f);
  const hidden = () => [0, 1, 2].map((i) => hiddenOf(flag(i, HIDDEN)));
  const order = () => { const l = partsOf(d.reader, ROOT); return l === "unreadable" ? [] : l.map((x) => PARTS.indexOf(x.guid)); };
  return { d, k, page, row, act, flag, hidden, order };
}

describe("大纲窗层级页：行尾的状态和「…」", () => {
  it("行尾没有格子了；部件那几行有状态，根那一行没有；都带「…」（改名在里面）", () => {
    const r = rig();
    for (const x of r.page().rows) eq(x.cells.length, 0, x.id);
    assert(r.page().rows[0].status === undefined && r.page().rows[0].menu?.some((m) => m.id === LIST_RENAME) === true, "根：没有状态、「…」里有改名");
    eq(r.row(0).status?.icon, "visibility-show");
    eq(r.row(0).status?.badges.length, 0, "什么都没开 = 没有角标");
    eq(r.page().statusModes?.current, "eye");
  });
  it("点眼睛 = 藏起；划过三行 = 一步都藏起、撤销一次都回来", () => {
    const r = rig();
    r.act({ kind: "status", rows: [r.row(0).id], alt: false });
    eq(r.hidden().join(), "true,false,false");
    eq(r.row(0).status?.dim, true);
    r.d.undo();
    r.act({ kind: "status", rows: [0, 1, 2].map((i) => r.row(i).id), alt: false });
    eq(r.hidden().join(), "true,true,true");
    r.d.undo();
    eq(r.hidden().join(), "false,false,false", "一步");
  });
  it("页头换成「锁」：点状态 = 锁上，右下角挂锁的角标；锁定选择 = 左下角带斜杠的箭头", () => {
    const r = rig();
    r.act({ kind: "statusMode", mode: "lock" });
    r.act({ kind: "status", rows: [r.row(1).id], alt: false });
    assert(lockedOf(r.flag(1, LOCKED)), "锁上了");
    eq(JSON.stringify(r.row(1).status?.badges), JSON.stringify([{ icon: "badge-lock", corner: "bottom-right" }]));
    r.act({ kind: "statusMode", mode: "selectLock" });
    r.act({ kind: "status", rows: [r.row(1).id], alt: false });
    eq(r.row(1).status?.badges.map((b) => `${b.icon}@${b.corner}`).join(), "badge-lock@bottom-right,badge-select-off@bottom-left");
  });
  it("Alt+点眼睛 = 只显示这一份；再 Alt+点 = 都显示", () => {
    const r = rig();
    r.act({ kind: "status", rows: [r.row(1).id], alt: true });
    eq(r.hidden().join(), "true,false,true");
    r.act({ kind: "status", rows: [r.row(1).id], alt: true });
    eq(r.hidden().join(), "false,false,false");
  });
  it("「…」里的「更多（同右键）」= 弹出和画布上右键同一份菜单，不抛（12-14 user 报的 reading 'x'：大纲窗交的「点中的东西」没有位置）", () => {
    const r = rig();
    r.act({ kind: "menu", row: r.row(1).id, item: "context" });
    assert(r.k.ui.display.popup !== null, "弹出来了");
  });
  it("「…」：上移、下移 = 部件清单里换位置；最上面的上移灰着；锁在「…」里也能开关", () => {
    const r = rig();
    assert(r.row(0).menu?.find((m) => m.id === "up")?.disabled !== undefined, "第一个不能上移");
    r.act({ kind: "menu", row: r.row(0).id, item: "down" });
    eq(r.order().join(), "1,0,2");
    r.act({ kind: "menu", row: r.row(2).id, item: "up" });
    eq(r.order().join(), "1,2,0");
    r.act({ kind: "menu", row: r.row(2).id, item: "flag:lock" });
    assert(lockedOf(r.flag(2, LOCKED)), "「…」里锁上");
  });
  it("「…」：移到最上、移到最下 = 一步（层次控件工单第 1 刀）", () => {
    const r = rig();
    r.act({ kind: "menu", row: r.row(2).id, item: "top" });
    eq(r.order().join(), "2,0,1");
    r.act({ kind: "menu", row: r.row(0).id, item: "bottom" });
    eq(r.order().join(), "2,1,0");
    r.d.undo();
    eq(r.order().join(), "2,0,1", "一步");
    assert(r.row(2).menu?.find((m) => m.id === "top")?.disabled !== undefined, "最上面的灰着");
  });
  it("选着的几行一起划成藏起 = 都从选区里拿掉（以前只拿掉最后一个）", () => {
    const r = rig();
    for (const i of [0, 1, 2]) r.act({ kind: "tap", row: r.row(i).id, clicks: 1, shift: i > 0, ctrl: false });
    eq(readEditorScene(r.d.reader, SCENE)?.selected.length, 3);
    r.act({ kind: "status", rows: [r.row(0).id, r.row(1).id], alt: false });
    eq(JSON.stringify(readEditorScene(r.d.reader, SCENE)?.selected), JSON.stringify([[PARTS[2]]]));
  });
  it("人在一个部件里面、把它拖到别的父亲底下 = 人还在它里面", () => {
    const r = rig();
    r.act({ kind: "tap", row: r.row(0).id, clicks: 2, shift: false, ctrl: false });
    r.act({ kind: "drop", row: r.row(0).id, parent: r.row(1).id, before: null });
    eq(r.page().rows.find((x) => x.marks.includes("here"))?.id, `p:${PARTS[1]}/${PARTS[0]}`);
  });
});
