// test/field-drag.test.ts —— UI 预制件工单第 2 刀：拖着改一格字段 = 一个开着的手势，松手落定成一步；没等到松手时怎么收口；宿主一定交「定了」。
// created 2026-12-16 by Claude Opus 5.5。开发时用的测试（Node）；对照都从文档里读出来。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { paintBackground, paintLayers } from "../src/systems/paint/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, MODE_ITEM, PAINT_LAYERS_LIST, colorTarget } from "../src/user-space/interaction/ui-interface.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { createFieldHost, type HostField } from "../src/app/ui/field-controls/host.ts";
import type { FieldControl, FieldControlHost } from "../src/app/ui/field-controls/contract.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics();
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
/** 大纲窗的图层页开着、最上面一层点着、背景那一行的抽屉开着、取色面板指着背景色。 */
function rig() {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 8 } }]);
  const wb = openWorkbench(WORKBENCH_KEYS), cam = new OrbitCamera();
  wb.view.set(ACTIVE_PATH, [], SCENE);
  const k = assembleInteraction({ doc: commandsThroughApi(d, api) as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: { w: 800, h: 600 }, screen: PLAIN_SCREEN, document: documentPort });
  k.ui.act(MODE_ITEM + "paint"); k.ui.act(HIERARCHY_WINDOW);
  k.ui.list(HIERARCHY_LIST, { kind: "page", page: PAINT_LAYERS_LIST });
  k.ui.list(PAINT_LAYERS_LIST, { kind: "tap", row: "b:color", clicks: 1, shift: false, ctrl: false });
  const rows = k.ui.display.lists[PAINT_LAYERS_LIST]!.rows, bg = rows[rows.length - 1].drawer![0];
  k.ui.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget(bg.group, bg.key));
  const color = () => paintBackground(d.reader, ROOT)!.color, opacity = () => paintLayers(d.reader, ROOT)![0].opacity;
  /** 取色面板上的一下（和适配器一样照它指着的那一格交）。 */
  const pick = (hex: string, changing: boolean): void => { const f = k.ui.display.colorPanel!.field!; k.ui.set(f.group, f.key, hex, changing); };
  const alpha = (v: number, changing: boolean): void => k.ui.set(LIST_GROUP, "opacity", v, changing);
  return { d, api, k, color, opacity, pick, alpha, top: () => api.topHistoryStep() };
}
const press = { onViewport: false, where: null } as never;

describe("UI 预制件工单第 2 刀：一次拖动 = 一步", () => {
  it("取色面板上拖一次：拖着时画面跟着，松手历史多一步，撤销一次回到拖之前", () => {
    const r = rig(), was = r.color(), top = r.top();
    for (const c of ["#110000", "#220000", "#330000"]) { r.pick(c, true); eq(r.color(), c, "拖着：文档是预演的样子"); eq(r.k.ui.display.colorPanel!.field!.value, c); }
    eq(r.top(), top, "手还没松：历史里没有多");
    r.pick("#330000", false);
    assert(r.top() !== top && !r.api.gestureOpen, "落定了");
    r.k.ui.act("undo");
    eq(r.color(), was); eq(r.top(), top, "只多了一步");
    r.k.close();
  });
  it("图层不透明度：拖一次一步；分开拖两次 = 两步；拖回原来的值 = 不多一步", () => {
    const r = rig(), top = r.top();
    eq(r.opacity(), 1);
    r.alpha(0.8, true); r.alpha(0.6, true); r.alpha(0.6, false);
    const one = r.top();
    r.alpha(0.4, true); r.alpha(0.3, false);
    eq(r.opacity(), 0.3);
    r.k.ui.act("undo"); eq(r.opacity(), 0.6); eq(r.top(), one);
    r.alpha(0.2, true); r.alpha(0.6, true); r.alpha(0.6, false);
    eq(r.top(), one, "拖回来了：什么都没变"); eq(r.api.gestureOpen, false);
    r.k.ui.act("undo"); eq(r.opacity(), 1); eq(r.top(), top);
    r.k.close();
  });
  it("没有拖着、直接定了 = 照旧一步", () => {
    const r = rig(), top = r.top();
    r.alpha(0.5, false); assert(r.top() !== top, "一步");
    r.k.ui.act("undo"); eq(r.top(), top); r.k.close();
  });
  it("Esc = 像没拖过；手还按着时后面来的不算，松了手才算新的", () => {
    const r = rig(), top = r.top();
    r.alpha(0.5, true); r.k.input.cancel({});
    eq(r.opacity(), 1); eq(r.api.gestureOpen, false);
    r.alpha(0.4, true); r.alpha(0.3, false);
    eq(r.opacity(), 1, "那一次拖动剩下的不算"); eq(r.top(), top);
    r.alpha(0.7, true); r.alpha(0.7, false); eq(r.opacity(), 0.7, "下一次拖动照常"); r.k.close();
  });
  it("没等到松手：改别的格、别的动作、页面上新的一下按下、关文档", () => {
    const r = rig(), was = r.color();
    r.alpha(0.5, true); r.pick("#123456", true);   // 改别的格：前一格落定
    eq(r.opacity(), 0.5); eq(r.color(), "#123456");
    r.k.ui.act("undo");   // 先落定、再撤销
    eq(r.color(), was); eq(r.opacity(), 0.5);
    r.alpha(0.5, false);
    r.alpha(0.2, true); r.k.input.pressAnywhere(press);
    eq(r.api.gestureOpen, false); eq(r.opacity(), 0.2); r.alpha(0.2, false);
    r.alpha(0.9, true); eq(r.opacity(), 0.9, "松手之后的拖动照常");
    r.k.close(); eq(r.opacity(), 0.2, "关文档 = 取消"); eq(r.api.gestureOpen, false);
    r.alpha(0.9, false);   // 关了之后才补交的「定了」：不抛
  });
  it("两个指针：手指拖着滑条，笔又按了几下 = 滑条落定，手指后面来的不再开手势；松了手才算新的", () => {
    const r = rig();
    r.alpha(0.5, true); r.k.input.pressAnywhere(press);
    const top = r.top();
    r.alpha(0.4, true); eq(r.api.gestureOpen, false, "没有再开一个");
    r.k.input.pressAnywhere(press); r.alpha(0.3, true); eq(r.api.gestureOpen, false, "笔第二下也一样");
    r.alpha(0.3, false); eq(r.opacity(), 0.5); eq(r.top(), top);
    r.alpha(0.7, true); r.alpha(0.7, false); eq(r.opacity(), 0.7); r.k.close();
  });
  it("拖着时按别的键（色轮的 Shift 细调）不打断；回车 = 落定", () => {
    const r = rig(), mods = { shift: true, ctrl: false, alt: false };
    r.alpha(0.5, true);
    r.k.input.key({ kind: "down", key: "Shift", code: "ShiftLeft", mods, repeat: false } as never);
    eq(r.api.gestureOpen, true);
    r.k.input.confirm({}); eq(r.api.gestureOpen, false); eq(r.opacity(), 0.5); r.k.close();
  });
});

describe("UI 预制件工单第 2 刀：宿主一定交「定了」", () => {
  const FIELD: HostField = { group: "g", key: "k", def: { kind: "number", label: "n", def: 0, min: 0, max: 10, step: 1, scope: "session" }, value: 0 };
  function host() {
    const frames: (() => void)[] = [], g = globalThis as unknown as Record<string, unknown>, old = [g.requestAnimationFrame, g.cancelAnimationFrame];
    g.requestAnimationFrame = (f: () => void) => frames.push(f); g.cancelAnimationFrame = (n: number) => { frames[n - 1] = () => {}; };
    let hand!: FieldControlHost; const shown: unknown[] = [], sent: string[] = [];
    const el = { addEventListener() {}, setAttribute() {}, removeAttribute() {}, classList: { toggle() {} }, querySelectorAll: () => [], matches: () => false } as unknown as HTMLElement;
    const control = { name: "x", kind: "number", layout: "row", labeled: true, mount: (h: FieldControlHost) => { hand = h; return { el, update: (_d: unknown, v: unknown) => { shown.push(v); }, dispose() {} }; } } as unknown as FieldControl;
    const h = createFieldHost({ control: () => ({ control, choice: { name: "x" } }), set: (_f, v, c) => { sent.push(`${v}${c ? "…" : "."}`); }, editPart() {}, hollow: false });
    h.cell(FIELD);
    return { h, hand, shown, sent, frame: () => { const n = frames.length; for (let i = 0; i < n; i++) { const f = frames[i]; frames[i] = () => {}; f(); } }, done: () => { [g.requestAnimationFrame, g.cancelAnimationFrame] = old; } };
  }
  it("只读的格：容器不画空心也一样，交不出值（第 4 刀）", () => {
    const t = host();
    try { t.h.cell({ ...FIELD, readOnly: true }); t.hand.emit(3, false); t.hand.emit(4, true); t.frame(); eq(t.sent.join(), ""); } finally { t.done(); }
  });
  it("值和上一次一样也交；没拖过、值没变 = 不交；交完照外面的值再画一次", () => {
    const t = host();
    try {
      t.hand.emit(0, false); eq(t.sent.join(" "), "", "没变");
      t.hand.emit(3, true); t.hand.emit(4, true); t.frame(); t.hand.emit(4, false);
      eq(t.sent.join(" "), "4… 4.", "一帧一次，最后一定有「定了」");
      const n = t.shown.length; t.frame(); t.frame();
      eq(t.shown.length, n + 1); eq(t.shown[n], 0, "外面的值没跟（按了 Esc）：照外面的画");
    } finally { t.done(); }
  });
  it("拖到一半这一格被收掉 = 补交「定了」", () => {
    const t = host();
    try { t.hand.emit(5, true); t.frame(); t.h.sweep(); t.h.sweep(); eq(t.sent.join(" "), "5… 5."); } finally { t.done(); }
  });
});
