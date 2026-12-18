// 绘制工单第 20 刀：弹窗——一条即时命令跑之前先填参数。created 2026-12-12 by Claude Fable 5.2。
// 验收（工单第四节）：打开 → 改一格 → 取消 = 文档回到打开之前、历史里不多一步；打开 → 改 → 确定 = 一步、撤销一次回去；弹窗开着时按在视口上不起手。
// 台子照 test/kernel-cancel-and-keys.test.ts：交互内核从输入的口喂；测试用的那一项挂在 J 上（键叫出项的那条路，和右键里的项进同一个入口 actions.item）。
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
import type { LastStepEdit, SelectionWindowItem } from "../src/user-space/tools/tool.ts";
import { DIALOG_CANCEL, DIALOG_CONFIRM, DIALOG_GROUP } from "../src/user-space/interaction/ui-interface.ts";
import { openToolChannel, type InputSample, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };
/** 测试用的一项即时命令：声明了「跑之前先填参数」。把方块的八个点沿 z 抬高 dz；dz < 0 = 这组值做不成。挂在 J 上（键叫出来的那条路）。 */
const RAISE = { opened: 0, done: 0, item: null as never as SelectionWindowItem };
const raiseCalls = (dz: number) => [{ name: "mesh.transform_points", args: { asset: BOX, points: [0, 1, 2, 3, 4, 5, 6, 7], matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, dz] } }];
RAISE.item = { id: "test.raise", label: "抬高", calls: () => raiseCalls(1) as never, afterDone: () => { RAISE.done++; },
  dialog: (): LastStepEdit => { RAISE.opened++; return { title: "抬高", fields: [{ key: "dz", def: { kind: "number", label: "抬多高", def: 1, min: -10, max: 10, step: 0.25, scope: "session" } as never }], values: { dz: 1 },
    changed: (v) => (Number(v.dz) < 0 ? null : (raiseCalls(Number(v.dz)) as never)) }; } };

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

function rig() {
  const d = makeDoc(), doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [PART], SCENE);   // 站在方块那一层
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const it: Interaction = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: (ctx, at, action) => (action === "mesh.connect" ? [RAISE.item] : FREEFORM.keyItems(ctx, at, action)), snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  const ch = openToolChannel<InputSample>({ phonology: () => it.input.phonology(), sink: (e) => it.input.pointer(e) });
  let t = 0;
  const mods = { shift: false, ctrl: false, alt: false };
  const S = (x: number, y: number): InputSample => ({ x, y, t: (t += 16), device: "mouse", pressure: 0.5, mods, ...it.input.viewport() });
  const feed = (kind: RawKind, x: number, y: number) => { const s = S(x, y); if (kind === "move") it.input.cursor(s); ch.feed(kind, s); };
  const click = (x: number, y: number) => { feed("down", x, y); feed("up", x, y); };
  const key = (k: string) => it.input.key({ kind: "down", key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, mods, meta: false, repeat: false, t: 0 });
  const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  const selected = () => { const tb = d.reader.table(BOX, "face")!; if (!tb.columns().some((c) => c.name === "selected")) return 0; const c = tb.column("selected"); let n = 0; for (let i = 0; i < tb.end; i++) if (tb.alive(i) && c[i] === 1) n++; return n; };
  const snap = () => { const c = d.reader.table(BOX, "point")!.column("position"), a: number[] = []; for (let i = 0; i < c.length; i++) a.push(c[i]!); return JSON.stringify(a); };
  return { d, wb, it, feed, click, key, top, selected, snap, steps: () => countSteps(d), S };
}
/** 点上面那张面（J 要有选区）、光标放在画布上、按 J = 开弹窗。 */
function openRaise(r: ReturnType<typeof rig>): void {
  r.click(r.top.x, r.top.y);
  r.feed("move", r.top.x, r.top.y);
  r.key("j");
  assert(r.it.ui.display.dialog !== null, "按 J：弹窗开了");
}
const zs = (snap: string): number[] => (JSON.parse(snap) as number[]).filter((_, i) => i % 3 === 2);

describe("弹窗：一条即时命令跑之前先填参数（绘制工单第 20 刀）", () => {
  it("打开 = 照声明里的值预演；改一格 = 从打开之前的样子重跑，不叠加", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    const before = zs(r.snap());
    r.feed("move", r.top.x, r.top.y); r.key("j");
    const d = r.it.ui.display.dialog!;
    eq(d.title, "抬高"); eq(d.sections.length, 1); eq(d.sections[0]!.fields[0]!.group, DIALOG_GROUP); eq(d.sections[0]!.fields[0]!.value, 1); eq(d.note, null);
    eq(JSON.stringify(zs(r.snap())), JSON.stringify(before.map((z) => z + 1e6)), "打开：照 dz = 1 预演");
    r.it.ui.set(DIALOG_GROUP, "dz", 0.25);
    eq(r.it.ui.display.dialog!.sections[0]!.fields[0]!.value, 0.25);
    eq(JSON.stringify(zs(r.snap())), JSON.stringify(before.map((z) => z + 0.25e6)), "改成 0.25：从打开之前的样子抬 0.25");
    r.it.input.cancel({});
  });

  it("打开 → 改一格 → 取消 = 文档回到打开之前、历史里不多一步", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    const shape = r.snap(), steps = r.steps(), bytes = JSON.stringify(r.d.reader.table(BOX, "face")!.end) + shape, done = RAISE.done;
    r.feed("move", r.top.x, r.top.y); r.key("j");
    r.it.ui.set(DIALOG_GROUP, "dz", 2);
    assert(r.snap() !== shape, "预演写进了文档");
    r.it.ui.act(DIALOG_CANCEL);
    eq(r.it.ui.display.dialog, null, "取消：弹窗关了");
    eq(JSON.stringify(r.d.reader.table(BOX, "face")!.end) + r.snap(), bytes, "文档回到打开之前"); eq(r.steps(), steps, "历史里不多一步"); eq(RAISE.done, done, "afterDone 没叫");
    assert(!r.d.gestureOpen, "手势收了");
  });

  it("打开 → 改 → 确定 = 一步，撤销一次回去；afterDone 叫一次", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    const shape = r.snap(), steps = r.steps(), before = zs(shape), done = RAISE.done;
    r.feed("move", r.top.x, r.top.y); r.key("j");
    r.it.ui.set(DIALOG_GROUP, "dz", 2);
    r.it.input.confirm({});
    eq(r.it.ui.display.dialog, null, "确定：弹窗关了");
    eq(JSON.stringify(zs(r.snap())), JSON.stringify(before.map((z) => z + 2e6)), "落定的是最后那组值");
    eq(r.steps(), steps + 1, "历史里一步"); eq(RAISE.done, done + 1, "afterDone 叫一次");
    r.d.undo();
    eq(r.snap(), shape, "撤销一次回到打开之前");
  });

  it("弹窗开着：按在视口上不起手、键和右键不接、别的交互操作项不收；视图方块照收", () => {
    const r = rig();
    openRaise(r);
    const shape = r.snap(), sel = r.selected();
    assert(r.it.input.pressAnywhere({ onViewport: true, where: null }) === true, "按在视口上的那一下吃掉");
    assert(r.it.input.pressAnywhere({ onViewport: false, where: null }) === false, "按在界面元素上照常");
    r.feed("down", 5, 5); r.feed("move", 300, 300); r.feed("up", 300, 300);   // 就算指针到了交互内核，也不交给底座
    assert(!r.it.input.gestureInProgress(), "没起手势"); eq(r.selected(), sel, "选区不变");
    r.key("a"); eq(r.selected(), sel, "键不接（全选没做）");
    r.key("g"); assert(!r.it.input.gestureInProgress(), "G 进不了快捷工具"); eq(r.it.ui.display.shortcutTool, null);
    r.it.input.rightClick(r.S(r.top.x, r.top.y)); eq(r.it.ui.display.popup, null, "右键不弹");
    r.it.ui.act("undo"); assert(r.it.ui.display.refused !== null, "撤销不收，提示行说一句"); assert(r.it.ui.display.dialog !== null, "弹窗还开着");
    r.key("j"); eq(RAISE.opened > 0 && r.it.ui.display.dialog!.n, r.it.ui.display.dialog!.n, "再按 J 不开第二扇");
    eq(r.snap(), shape, "预演没被这些动到");
    r.it.ui.act("view.toggleProjection"); assert(r.it.ui.display.dialog !== null, "视图方块照收、弹窗还开着");
    r.it.input.cancel({});
  });

  it("照这组值做不成 = 文档回到打开之前、弹窗还开着、确定不收；改回能做的再确定 = 落定", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    const shape = r.snap(), steps = r.steps();
    r.feed("move", r.top.x, r.top.y); r.key("j");
    r.it.ui.set(DIALOG_GROUP, "dz", -1);
    assert(r.it.ui.display.dialog!.note !== null, "有一句为什么"); eq(r.snap(), shape, "预演退掉了");
    r.it.ui.act(DIALOG_CONFIRM);
    assert(r.it.ui.display.dialog !== null, "确定不收"); assert(r.it.ui.display.refused !== null, "提示行说一句");
    r.it.ui.set(DIALOG_GROUP, "dz", 0.5);
    eq(r.it.ui.display.dialog!.note, null);
    r.it.ui.act(DIALOG_CONFIRM);
    eq(r.it.ui.display.dialog, null); eq(r.steps(), steps + 1);
  });

  it("交互内核关掉时弹窗开着 = 像没做过", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    const shape = r.snap(), steps = r.steps();
    r.feed("move", r.top.x, r.top.y); r.key("j");
    r.it.close();
    assert(!r.d.gestureOpen, "手势收了"); eq(r.snap(), shape); eq(r.steps(), steps);
  });
});
