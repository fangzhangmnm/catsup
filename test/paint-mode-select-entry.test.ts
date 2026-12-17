// test/paint-mode-select-entry.test.ts —— 绘制模式里的选择；进模式时画笔的前提不满足就拿选择（user 12-14：进绘制模式红叉的笔不好看）。
// created 2026-12-14 by Claude Opus 5.5。对照都从工作台、文档里读。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort, PageWindowsPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, TOOL, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { MODE_ITEM } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { openToolChannel, type InputSample, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
const VP = { w: 800, h: 600 };
/** 一页上有一扇能取色的浮窗（假的）。 */
function fakeWindows() {
  const w = { sampling: false, color: null as ((c: string | null, done: boolean) => void) | null };
  const port: PageWindowsPort = { items: () => [], cursor: () => ({ take: () => false, close() {} }), act() {}, state: () => ({ open: false }), restore() {}, sampling(on) { w.sampling = on; }, onColor(fn) { w.color = fn; } };
  return { w, port };
}
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 根 = 一个方块，现在在根这一层；canvas = 开始画过没有。 */
function rig(canvas: boolean, windows?: PageWindowsPort) {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  if (canvas) api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }]);
  const doc = commandsThroughApi(d, api);
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [], SCENE);
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort, ...(windows ? { windows } : {}) });
  const ch = openToolChannel<InputSample>({ phonology: () => k.input.phonology(), sink: (e) => k.input.pointer(e) });
  let t = 0;
  const mods = { shift: false, ctrl: false, alt: false };
  const feed = (kind: RawKind, x: number, y: number) => { const s: InputSample = { x, y, t: (t += 16), device: "mouse", pressure: 0.5, mods, ...k.input.viewport() }; if (kind === "move") k.input.cursor(s); ch.feed(kind, s); };
  const click = (x: number, y: number) => { feed("move", x, y); feed("down", x, y); feed("up", x, y); t += 1000; };
  const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  const selectedFaces = () => { const tb = d.reader.table(ROOT, "face")!; if (!tb.columns().some((c) => c.name === "selected")) return 0; const c = tb.column("selected"); let n = 0; for (let i = 0; i < tb.end; i++) if (tb.alive(i) && c[i] === 1) n++; return n; };
  const tool = () => wb.appState.get(TOOL, SCENE);
  const rail = () => k.ui.display.rail.flatMap((g) => [...g.pinned, ...g.pool]).map((x) => x.id);
  const color = () => wb.config.get("paint_pen", "color");
  return { k, click, top, selectedFaces, tool, rail, color, feed };
}

describe("绘制模式里的选择；进模式不拿用不了的画笔", () => {
  it("这一层没有画布：进绘制模式拿的是选择，光标不打叉", () => {
    const r = rig(false);
    r.k.ui.act(MODE_ITEM + "paint");
    eq(r.tool(), "select");
    eq(r.k.ui.display.pointerBlocked, false);
  });
  it("这一层有画布：进绘制模式拿的是画笔", () => {
    const r = rig(true);
    r.k.ui.act(MODE_ITEM + "paint");
    eq(r.tool(), "paint_pen");
  });
  it("左栏最前面是选择（和自由建模同一把）", () => {
    const r = rig(true);
    r.k.ui.act(MODE_ITEM + "paint");
    eq(r.rail()[0], "tool:select");
    assert(r.rail().includes("tool:paint_pen"), "画笔还在");
  });
  it("绘制模式里选择不选这一层自己的面；自由建模里照旧选", () => {
    const a = rig(false);
    a.click(a.top.x, a.top.y);
    assert(a.selectedFaces() > 0, "自由建模：点面选中");
    const b = rig(false);
    b.k.ui.act(MODE_ITEM + "paint");
    b.click(b.top.x, b.top.y);
    eq(b.selectedFaces(), 0, "绘制：点面不选");
  });
});

describe("绘制工单第 60 刀：吸管在左栏", () => {
  /** 画笔在顶面画一笔红的，再把画笔的颜色换掉。 */
  function painted() {
    const r = rig(true);
    r.k.ui.act(MODE_ITEM + "paint");
    r.k.ui.set("paint_pen", "color", "#c02010");
    const { x, y } = r.top;
    r.feed("move", x, y); r.feed("down", x, y);
    for (let i = 1; i <= 6; i++) r.feed("move", x + i * 4, y);
    r.feed("up", x + 24, y);
    r.k.ui.set("paint_pen", "color", "#101010");
    return r;
  }
  const quick = (r: ReturnType<typeof rig>) => r.k.ui.display.toolConfig.actions.map((a) => a.id);
  const railItem = (r: ReturnType<typeof rig>) => r.k.ui.display.rail.flatMap((g) => [...g.pinned, ...g.pool]).find((x) => x.id === "rail.shortcut:eyedropper");
  it("左栏有吸管那一格，叫的是快捷工具的变体；快捷按键面板上没有", () => {
    const r = painted();
    const item = railItem(r);
    assert(item && !item.disabled, "左栏有吸管");
    assert(quick(r).length > 0 && quick(r).every((id) => !id.includes("eyedropper")), `快捷按键面板：${quick(r)}`);
  });
  it("左栏点吸管 = 进快捷工具：手上那把不动、原格空心、底部不另长一格；没取到 = 留着；取到了 = 颜色进画笔、退出、那一句还在", () => {
    const r = painted();
    r.k.ui.act("tool:paint_eraser"); r.k.ui.act("rail.shortcut:eyedropper");
    eq(r.tool(), "paint_eraser", "手上那把不动");
    eq(railItem(r)!.state, "shortcut"); eq(r.k.ui.display.shortcutTool, null, "底部不另长一格");
    r.click(5, 5);
    eq(railItem(r)!.state, "shortcut", "点在空处：还进着");
    r.click(r.top.x + 10, r.top.y);
    eq(r.color(), "#c02010");
    eq(r.tool(), "paint_eraser"); eq(railItem(r)!.state, undefined, "退出了");
    assert(r.k.ui.display.status.text.includes("#c02010"), r.k.ui.display.status.text);
  });
  it("不分手上是哪一把：拿着选择进的，取完还是选择", () => {
    const r = painted();
    r.k.ui.act("tool:select"); r.k.ui.act("rail.shortcut:eyedropper");
    r.click(r.top.x + 10, r.top.y);
    eq(r.color(), "#c02010"); eq(r.tool(), "select"); eq(railItem(r)!.state, undefined);
  });
  it("能取消：再点一次那一格 = 退出；取消音位 = 退出；点别的格 = 退出并换过去", () => {
    const r = painted();
    r.k.ui.act("tool:paint_eraser");
    r.k.ui.act("rail.shortcut:eyedropper"); r.k.ui.act("rail.shortcut:eyedropper");
    eq(railItem(r)!.state, undefined, "再点一次"); eq(r.tool(), "paint_eraser");
    r.k.ui.act("rail.shortcut:eyedropper"); r.k.input.cancel({} as never);
    eq(railItem(r)!.state, undefined, "取消"); eq(r.tool(), "paint_eraser");
    r.k.ui.act("rail.shortcut:eyedropper"); r.k.ui.act("tool:paint_pen");
    eq(railItem(r)!.state, undefined); eq(r.tool(), "paint_pen"); eq(r.color(), "#101010", "没取色");
  });
  it("键进的吸管：取完退回手上原来那把（橡皮）", () => {
    const r = painted();
    r.k.ui.act("tool:paint_eraser");
    r.feed("move", r.top.x + 10, r.top.y);
    r.k.input.key({ kind: "down", key: "i", code: "KeyI", mods: { shift: false, ctrl: false, alt: false }, repeat: false } as never);
    eq(railItem(r)!.state, "shortcut", "进了快捷工具");
    r.click(r.top.x + 10, r.top.y);
    eq(r.color(), "#c02010"); eq(r.tool(), "paint_eraser"); eq(r.k.ui.display.shortcutTool, null);
  });
});

describe("吸管吸浮窗（参考窗）里的颜色", () => {
  it("拿着吸管 = 窗切到取色；按住挪跟着变，松手写定、退出吸管、手上那把不动", () => {
    const { w, port } = fakeWindows(), r = rig(true, port), ui = r.k.ui, was = r.color();
    ui.act(MODE_ITEM + "paint"); void ui.display;
    eq(w.sampling, false);
    ui.act("tool:paint_eraser"); ui.act("rail.shortcut:eyedropper"); void ui.display;
    eq(w.sampling, true);
    w.color!("#112233", false); eq(r.color(), was, "松手才写"); assert(ui.display.status.text.includes("#112233"), ui.display.status.text);
    w.color!("#445566", false); w.color!("#445566", true); void ui.display;
    eq(r.color(), "#445566"); eq(w.sampling, false, "退出了"); eq(r.tool(), "paint_eraser");
    assert(ui.display.status.text.includes("#445566"), ui.display.status.text);
  });
  it("没拿吸管（手指长按）也收；透明的地方不换颜色、吸管留着；自由建模里不收；收掉之后不再接", () => {
    const { w, port } = fakeWindows(), r = rig(true, port), ui = r.k.ui, was = r.color();
    w.color!("#112233", false); w.color!("#112233", true); eq(r.color(), was, "自由建模");
    ui.act(MODE_ITEM + "paint");
    w.color!("#112233", false); w.color!("#112233", true); eq(r.color(), "#112233"); eq(r.tool(), "paint_pen");
    ui.act("rail.shortcut:eyedropper"); w.color!(null, false); w.color!(null, true); void ui.display;
    eq(r.color(), "#112233"); eq(w.sampling, true, "还拿着");
    ui.act("rail.shortcut:eyedropper"); w.color!(null, false); w.color!(null, true); void ui.display;
    eq(w.sampling, false, "长按没取到：不留在吸管里"); assert(ui.display.status.text.includes("没有颜色"), ui.display.status.text);
    ui.act("rail.shortcut:eyedropper"); w.color!("#778899", false); r.k.input.cancel({} as never); w.color!("#99aabb", false); w.color!("#99aabb", true);
    eq(r.color(), "#112233", "按着时取消 = 不换");
    ui.act("rail.shortcut:eyedropper"); void ui.display; eq(w.sampling, true);
    r.k.close(); eq(w.color, null); eq(w.sampling, false);
  });
  it("模型上和浮窗里是同一个手势：按住拖都跟着取，松手之后写的、说的、退的一样", () => {
    const { w, port } = fakeWindows(), r = rig(true, port), ui = r.k.ui, { x, y } = r.top;
    ui.act(MODE_ITEM + "paint");
    const stroke = (c: string, dy: number) => { ui.set("paint_pen", "color", c); r.feed("move", x, y + dy); r.feed("down", x, y + dy); for (let i = 1; i <= 8; i++) r.feed("move", x + i * 4, y + dy); r.feed("up", x + 32, y + dy); };
    stroke("#c02010", 0); stroke("#1040c0", 24); ui.set("paint_pen", "color", "#101010"); ui.act("tool:paint_eraser");
    const after = () => ({ color: String(r.color()), tool: r.tool(), said: ui.display.status.text, sampling: (void ui.display, w.sampling) });
    ui.act("rail.shortcut:eyedropper");
    r.feed("move", x + 16, y); r.feed("down", x + 16, y); for (let i = 1; i <= 6; i++) r.feed("move", x + 16, y + i * 4);
    eq(r.color(), "#101010", "松手才写"); r.feed("up", x + 16, y + 24);
    const model = after(), b = parseInt(model.color.slice(5), 16), red = parseInt(model.color.slice(1, 3), 16); assert(b > red && model.color !== "#101010", `取的是松手那里的（蓝的那一笔）：${model.color}`);
    ui.set("paint_pen", "color", "#101010"); ui.act("rail.shortcut:eyedropper");
    w.color!("#c02010", false); w.color!(model.color, false); w.color!(model.color, true);
    eq(JSON.stringify(after()), JSON.stringify(model));
  });
});
