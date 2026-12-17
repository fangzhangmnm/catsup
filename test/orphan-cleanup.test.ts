// test/orphan-cleanup.test.ts —— 没人用的定义和图：asset 系统（src/systems/assets/）和大纲窗的资源页。
// created 2026-12-17 by Claude Opus 5.5（设计 = ai-docs/20261217-orphan-cleanup-design.md 第五、六节）。开发时用的测试；常驻的那一条在 document-walk.test.ts。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi, type ApiCall } from "../src/systems/api/index.ts";
import { cleanableOrphans } from "../src/systems/assets/index.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { createDocument, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { DIALOG_CANCEL, DIALOG_CONFIRM, HIERARCHY_LIST, HIERARCHY_WINDOW, RESOURCES_LIST, type ListAction } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), OLD = gid(4), OLD_IMAGE = gid(5), EMPTY = gid(6), NOTE = gid(7), KEPT = gid(8), FUTURE = gid(9);
const GRAPHICS = softPaintingGraphics(), J = JSON.stringify;
const mesh = (g: string, name: string): ApiCall[] => [
  { name: "document.asset.add", args: { asset: g, type: "definitions", properties: { name: { value: name }, geometry_type: { value: "mesh" } } } },
  { name: "mesh.add_primitive", args: { asset: g, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }];
/** 12-17 那两份文件的样子：场景指着一个画过的 mesh；另有一个没人摆的画过的 mesh、一个没人摆的空物体。more = 另外的内容（拒读的）。 */
function rig(more: readonly unknown[] = []) {
  const opts = productDocumentOptions([], () => GRAPHICS);
  const d = withGeometryReadings(createDocument(opts, more as never)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([...mesh(ROOT, "hood"), { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    ...mesh(OLD, "hood old"), { name: "document.asset.add", args: { asset: EMPTY, type: "definitions", properties: { geometry_type: { value: "empty" } } } }]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 8 } }]);
  api.runGesture([{ name: "paint.add_image", args: { asset: OLD, new_image: OLD_IMAGE, texel_density: 8 } }]);
  return { d, api };
}
const guids = (d: Document): string => [...d.reader.guids()].sort().join();
const look = (d: Document): string => J([...d.reader.guids()].sort().map((g) => [g, { ...(d.reader.find(g, []) as object), _etag: 0, _timestamp: 0 }, d.reader.domains(g).map((x) => [x, d.reader.table(g, x)?.end])]));
const codes = (api: APIRegistry): string => api.lastComments().map((c) => c.code).join();
const unread = { guid: FUTURE, doc: { _type: "definitions", _etag: "e", _timestamp: "t", _not_read: { asset: { version: "9.0.0" } } }, domains: new Map(), blob: null, notes: null };

describe("asset 系统：asset.delete_orphans", () => {
  it("没人摆的定义、它自己的画、空物体一次清掉；撤销全回来、画还读得出图层；重做再清掉", () => {
    const { d, api } = rig(), want = [OLD, OLD_IMAGE, EMPTY].sort(), before = look(d), layers = paintLayers(d.reader, OLD)!.length;   // 读过图层 = 画解开着
    eq(J(cleanableOrphans(d.reader)), J({ blocked: null, assets: want }));
    api.runGesture([{ name: "asset.delete_orphans", args: { assets: want } }]);
    eq(guids(d), [ROOT, IMAGE, SCENE].sort().join()); eq(cleanableOrphans(d.reader).assets.length, 0);
    d.undo(); eq(look(d), before); eq(paintLayers(d.reader, OLD)!.length, layers);
    d.redo(); eq(guids(d), [ROOT, IMAGE, SCENE].sort().join());
  });
  it("名单里混进一样在用的、不在的、不归它管的 = 整条不做", () => {
    const { d, api } = rig(), before = look(d);
    for (const g of [ROOT, IMAGE, SCENE, gid(99)]) { api.runGesture([{ name: "asset.delete_orphans", args: { assets: [OLD, g] } }]); eq(codes(api), "notOrphan"); eq(look(d), before); }
  });
  it("别的类型的东西指着的定义不是孤儿；那样东西自己没人指着也不清", () => {
    const { d, api } = rig();
    api.runGesture([{ name: "document.asset.add", args: { asset: KEPT, type: "definitions", properties: { geometry_type: { value: "empty" } } } }, { name: "document.asset.add", args: { asset: NOTE, type: "texts", properties: { about: { value: { ref: KEPT } } } } }]);
    const c = cleanableOrphans(d.reader).assets;
    assert(!c.includes(KEPT) && !c.includes(NOTE) && c.includes(OLD), J(c));
  });
  it("文件里有拒读的东西 = 不给清，命令也不做", () => {
    const { d, api } = rig([unread]), before = look(d);
    eq(J(cleanableOrphans(d.reader)), J({ blocked: "unreadableData", assets: [] }));
    api.runGesture([{ name: "asset.delete_orphans", args: { assets: [OLD] } }]);
    eq(codes(api), "unreadableData"); eq(look(d), before);
  });
});

function pageRig(more: readonly unknown[] = []) {
  const { d, api } = rig(more), wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  wb.view.set(ACTIVE_PATH, [], SCENE);
  const carried = [{ id: "x", label: "readme", note: "不认识的文件", blocked: null as string | null, cleared: false }], toggled: string[] = [];
  const k = assembleInteraction({ doc: commandsThroughApi(d, api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: {
      state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: true, revertable: false, crypt: "off", versions: false }),
      cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => carried, carriedToggle: (id) => { toggled.push(id); } } });
  k.ui.act(HIERARCHY_WINDOW);
  k.ui.list(HIERARCHY_LIST, { kind: "page", page: RESOURCES_LIST });
  const page = () => k.ui.display.lists[RESOURCES_LIST]!, act = (a: ListAction) => k.ui.list(RESOURCES_LIST, a);
  const row = (g: string) => page().rows.find((r) => r.id === `a:${g}`)!;
  return { d, api, k, page, act, row, toggled };
}

describe("大纲窗的资源页", () => {
  it("定义、图各一组，写着几处在用；没人用的画淡；图叫「定义 · 语义名」；展开 = 谁在用", () => {
    const r = pageRig();
    eq(r.page().rows.filter((x) => x.depth === 0).map((x) => x.label).join("|"), "组件定义 · 3|图 · 2|材质 · 还没做|读不了的数据 · 1");
    eq(r.row(ROOT).tag!.text, "1 处在用"); eq(r.row(OLD).tag!.text, "没人用"); eq(r.row(OLD_IMAGE).tag!.text, "只被没人用的用着");
    eq([ROOT, OLD, OLD_IMAGE, EMPTY].map((g) => r.row(g).marks.includes("hidden")).join(), "false,true,true,true");
    eq(r.row(OLD_IMAGE).label, "hood old · color");
    r.act({ kind: "expand", row: `a:${IMAGE}`, open: true });
    eq(r.page().rows.find((x) => x.id === `a:${IMAGE}/${ROOT}`)!.label, "hood");
  });
  it("清理没人用的：列出全部名字、问一次；取消 = 什么都没变；确定 = 一步，撤销一次全回来", () => {
    const r = pageRig(), before = guids(r.d);
    const cmd = r.page().commands[0]; eq(cmd.label, "清理没人用的…（3）");
    r.act({ kind: "command", command: cmd.id });
    const q = r.k.ui.display.dialog!;
    for (const name of ["hood old", "hood old · color", EMPTY.slice(0, 4)]) assert(q.question!.split("\n").includes(name), q.question!);
    eq(q.confirm.label, "清理 3 样"); assert(!r.k.ui.display.status.text.includes("\n"), "提示行只一句");
    r.k.ui.act(DIALOG_CANCEL); eq(guids(r.d), before);
    r.act({ kind: "command", command: cmd.id }); r.k.ui.act(DIALOG_CONFIRM);
    eq(guids(r.d), [ROOT, IMAGE, SCENE].sort().join());
    assert(r.page().commands[0].disabled !== undefined, "没有可清的 = 灰着"); eq(r.page().rows[0].label, "组件定义 · 1");
    r.d.undo(); eq(guids(r.d), before); eq(r.page().rows[0].label, "组件定义 · 3");
  });
  it("删一个定义 = 它自己的画跟着；在用的没有「删除…」", () => {
    const r = pageRig();
    assert(!r.row(ROOT).menu?.some((m) => m.id === "delete"), "在用的没有");
    r.act({ kind: "menu", row: `a:${OLD}`, item: "delete" }); r.k.ui.act(DIALOG_CONFIRM);
    eq(guids(r.d), [ROOT, IMAGE, SCENE, EMPTY].sort().join());
  });
  it("有拒读的东西 = 清理灰着、说为什么；读不了的数据那一组照旧清得掉", () => {
    const r = pageRig([unread]);
    assert(/读不了/.test(String(r.page().commands[0].disabled)), J(r.page().commands[0]));
    assert(/读不了/.test(String(r.row(OLD).menu!.find((m) => m.id === "delete")!.disabled)), "单删也灰着");
    assert(r.page().rows.some((x) => x.label === "不认识的文件"), "是什么写在下面一行");
    r.act({ kind: "menu", row: "c:x", item: "toggle" }); eq(r.toggled.join(), "x");
  });
  it("改名：定义改得了，图改不了", () => {
    const r = pageRig();
    eq([r.row(ROOT).rename, r.row(IMAGE).rename].join(), "true,false");
    r.act({ kind: "rename", row: `a:${ROOT}`, name: "cape" }); eq(r.row(IMAGE).label, "cape · color");
  });
});
