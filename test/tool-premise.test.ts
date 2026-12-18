// 绘制工单第 21 刀：工具的前提、工具护栏、光标打叉。created 2026-12-12 by Claude Fable 5.2。
// 验收（工单第四节）：一把测试用的工具声明前提 → 停着时光标打叉、按下不起手、工具护栏那一栏有内容、点 consent 跑了那串调用、前提满足之后护栏收；
//   快捷工具没有选区时走的是同一条路。台子照 test/dialog.test.ts：交互内核从输入的口喂。
// 测试用的前提挂在刀上（②c，K = ④ 快捷工具）：方块最高的点不到 1.5 米 = 用不了（position 列存的是微米）；consent = 把八个点抬高 1（一串调用），或者开一扇弹窗填抬多高。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { assembleInteraction, type Interaction } from "../src/user-space/interaction/assembly.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import type { LastStepEdit, ToolClass, ToolCtx, ToolPremise } from "../src/user-space/tools/tool.ts";
import { DIALOG_CONFIRM, TOOL_GUARD_CONSENT } from "../src/user-space/interaction/ui-interface.ts";
import { openToolChannel, type InputSample, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };
const WHY = "方块太矮：先抬高";
const raiseCalls = (dz: number) => [{ name: "mesh.transform_points", args: { asset: BOX, points: [0, 1, 2, 3, 4, 5, 6, 7], matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, dz] } }];
const topZ = (c: ToolCtx): number => { const p = c.reader.table(BOX, "point")!.column("position"); let z = -Infinity; for (let i = 2; i < p.length; i += 3) z = Math.max(z, p[i]!); return z; };
/** 刀带上测试用的前提。how = consent 是一串调用、一扇弹窗，还是没有。 */
const withPremise = (how: "calls" | "dialog" | "none"): readonly ToolClass[] => FREEFORM.tools.map((t): ToolClass => (t.id !== "knife" ? t : { ...t,
  premise: (c): ToolPremise | null => (topZ(c) >= 1.5e6 ? null : { why: WHY, ...(how === "none" ? {} : { consent: { label: "抬高", ...(how === "calls" ? { calls: () => raiseCalls(1) as never }
    : { dialog: (): LastStepEdit => ({ title: "抬高", fields: [{ key: "dz", def: { kind: "number", label: "抬多高", def: 1, min: -10, max: 10, step: 0.25, scope: "session" } as never }], values: { dz: 1 }, changed: (v) => raiseCalls(Number(v.dz)) as never }) }) } }) }) }));

function makeDoc(): Document {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED });
  runAny(d, [
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  return d;
}
const countSteps = (d: Document): number => { let n = 0; while (d.canUndo()) { d.undo(); n++; } for (let k = 0; k < n; k++) d.redo(); return n; };
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};
function rig(how: "calls" | "dialog" | "none" = "calls") {
  const d = makeDoc(), doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [PART], SCENE);
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const it: Interaction = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: withPremise(how), transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  const ch = openToolChannel<InputSample>({ phonology: () => it.input.phonology(), sink: (e) => it.input.pointer(e) });
  let t = 0;
  const mods = { shift: false, ctrl: false, alt: false };
  const S = (x: number, y: number): InputSample => ({ x, y, t: (t += 16), device: "mouse", pressure: 0.5, mods, ...it.input.viewport() });
  const feed = (kind: RawKind, x: number, y: number) => { const s = S(x, y); if (kind === "move") it.input.cursor(s); ch.feed(kind, s); };
  const click = (x: number, y: number) => { feed("down", x, y); feed("up", x, y); };
  const key = (k: string) => it.input.key({ kind: "down", key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, mods, meta: false, repeat: false, t: 0 });
  const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  const selected = () => { const tb = d.reader.table(BOX, "face")!; if (!tb.columns().some((c) => c.name === "selected")) return 0; const c = tb.column("selected"); let n = 0; for (let i = 0; i < tb.end; i++) if (tb.alive(i) && c[i] === 1) n++; return n; };
  const maxZ = () => { const p = d.reader.table(BOX, "point")!.column("position"); let z = -Infinity; for (let i = 2; i < p.length; i += 3) z = Math.max(z, p[i]!); return z; };
  return { d, it, feed, click, key, top, selected, maxZ, steps: () => countSteps(d), cam };
}

describe("工具的前提、工具护栏、光标打叉（绘制工单第 21 刀）", () => {
  it("前提没满足：停着时光标打叉；按下不起手、不选，工具护栏那一栏有内容", () => {
    const r = rig();
    eq(r.it.ui.display.pointerBlocked, false, "手上是选择：不打叉");
    r.it.ui.act("tool:knife");
    r.feed("move", r.top.x, r.top.y);
    eq(r.it.ui.display.pointerBlocked, true, "拿着刀停着：光标打叉");
    eq(r.it.ui.display.toolGuard, null, "只是停着：没有工具护栏");
    eq(r.it.ui.display.status.text, WHY, "提示行说为什么");
    const steps = r.steps(), sel = r.selected();
    r.click(5, 5);
    eq(r.it.input.gestureInProgress(), false, "按下：没有起手势");
    eq(r.steps(), steps, "历史里没有多一步");
    eq(r.selected(), sel, "选区也没动（点在空处也不取消选择）");
    const g = r.it.ui.display.toolGuard;
    assert(g !== null, "工具护栏有内容");
    eq(g!.text, WHY, "一句为什么");
    eq(JSON.stringify(g!.consent), JSON.stringify({ id: TOOL_GUARD_CONSENT, label: "抬高" }), "一颗 consent 钮");
    r.click(r.top.x, r.top.y);
    assert(r.it.ui.display.toolGuard!.n > g!.n, "再按一下又被拦一次：n 变大");
  });
  it("点 consent：跑了那串调用（一步）；前提满足了，护栏收、叉没了，再按下起得了手", () => {
    const r = rig();
    r.it.ui.act("tool:knife");
    r.click(r.top.x, r.top.y);
    const steps = r.steps();
    r.it.ui.act(TOOL_GUARD_CONSENT);
    eq(r.maxZ(), 2e6, "八个点抬高了 1");
    eq(r.steps(), steps + 1, "历史里一步");
    eq(r.it.ui.display.toolGuard, null, "工具护栏收了");
    eq(r.it.ui.display.pointerBlocked, false, "不打叉了");
    const top = r.cam.project({ x: 0.2, y: 0.1, z: 2 }, VP)!;
    r.click(top.x, top.y);
    eq(r.it.input.gestureInProgress(), true, "刀起得了手（第一个刀点）");
  });
  it("撤销了 consent 做的那一步 = 前提又不满足：又打叉", () => {
    const r = rig();
    r.it.ui.act("tool:knife");
    r.click(r.top.x, r.top.y);
    r.it.ui.act(TOOL_GUARD_CONSENT);
    eq(r.it.ui.display.pointerBlocked, false);
    r.it.ui.act("undo");
    eq(r.it.ui.display.pointerBlocked, true, "文档变了，重问过");
  });
  it("consent 是一扇弹窗：点了 = 护栏收、弹窗开；确定之后前提满足", () => {
    const r = rig("dialog");
    r.it.ui.act("tool:knife");
    r.click(r.top.x, r.top.y);
    r.it.ui.act(TOOL_GUARD_CONSENT);
    assert(r.it.ui.display.dialog !== null, "弹窗开了");
    eq(r.it.ui.display.toolGuard, null, "工具护栏收了");
    r.it.ui.act(DIALOG_CONFIRM);
    eq(r.maxZ(), 2e6);
    eq(r.it.ui.display.pointerBlocked, false);
  });
  it("没有 consent 的前提：只有一句话；换了工具、按 Esc 都收", () => {
    const r = rig("none");
    r.it.ui.act("tool:knife");
    r.click(r.top.x, r.top.y);
    eq(r.it.ui.display.toolGuard!.consent, null);
    r.it.input.cancel({});
    eq(r.it.ui.display.toolGuard, null, "Esc 收");
    eq(r.it.ui.display.pointerBlocked, true, "叉还在：前提没满足");
    r.click(r.top.x, r.top.y);
    assert(r.it.ui.display.toolGuard !== null);
    r.it.ui.act("tool:tweak");
    eq(r.it.ui.display.toolGuard, null, "换了工具收");
    eq(r.it.ui.display.pointerBlocked, false);
    r.click(5, 5);
    eq(r.selected(), 0, "别的工具照常：点空处 = 取消选择");
  });
  it("基于选区的快捷工具没有选区 = 同一条路：进不去，工具护栏说为什么；有了选区就收、进得去", () => {
    const r = rig();
    r.click(5, 5);   // 新建的方块整个选着：先点空处取消选择
    eq(r.selected(), 0);
    r.feed("move", r.top.x, r.top.y);
    r.key("g");
    eq(r.it.ui.display.shortcutTool, null, "没进去");
    eq(r.it.input.gestureInProgress(), false);
    const g = r.it.ui.display.toolGuard;
    assert(g !== null && g.consent === null && g.text.includes("先选"), "工具护栏：一句为什么，没有钮");
    eq(r.it.ui.display.pointerBlocked, false, "手上的选择工具照常用：不打叉");
    r.click(r.top.x, r.top.y);
    eq(r.selected(), 1);
    eq(r.it.ui.display.toolGuard, null, "有了选区：护栏收");
    r.feed("move", r.top.x, r.top.y);
    r.key("g");
    eq(r.it.input.gestureInProgress(), true, "G 起手了");
  });
  it("快捷工具也问工具自己声明的前提（K 进刀）", () => {
    const r = rig();
    r.feed("move", r.top.x, r.top.y);
    r.key("k");
    eq(r.it.ui.display.shortcutTool, null, "没进去");
    eq(r.it.ui.display.toolGuard!.text, WHY);
    r.it.ui.act(TOOL_GUARD_CONSENT);
    eq(r.maxZ(), 2e6);
    r.key("k");
    assert(r.it.ui.display.shortcutTool !== null, "前提满足了：进得去");
  });
});
