// 输入模块施工单第 21 刀：交互内核里「取消」的先后、右键页开着时按快捷键。
// created 2026-12-11 by Claude Opus 5.5。照 golden《输入模块的定义》第七节「一下键」那一行：
//   取消 = ① 旁边的小窗不接 → ② 弹出的东西开着 = 关它 → ③ 没有手势、马后炮亮着 = 收起马后炮（这一刀加的）→ ⑤ 键表（退一层）→ ⑥ 底座。
//   右键弹出的那一页开着、键表认出了动作 = 先关页、再照做（user 12-11：「这个快捷键是菜单上一个实体按钮，然后用户按了它。所以应该就是右键菜单关掉」）。
// 交互内核从输入的口喂（和总接线一样装：assembleInteraction + 自由建模），不碰底座。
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
import { openToolChannel, type InputSample, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };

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
  const snap = () => { const c = d.reader.table(BOX, "point")!.column("position"), a: number[] = []; for (let i = 0; i < c.length; i++) a.push(c[i]!); return JSON.stringify(a); };
  return { d, wb, it, feed, click, key, top, selected, snap, steps: () => countSteps(d), S };
}
/** 点上面那张面、G、挪一下、点一下落定 = 一步，马后炮亮着。 */
function moveTopFace(r: ReturnType<typeof rig>): void {
  r.click(r.top.x, r.top.y);
  assert(r.selected() === 1, "点中了上面那张面");
  r.feed("move", r.top.x, r.top.y);
  r.key("g");
  r.feed("move", r.top.x + 20, r.top.y - 20);
  r.feed("move", r.top.x + 40, r.top.y - 30);
  r.click(r.top.x + 40, r.top.y - 30);
}

describe("交互内核：取消的先后、右键页开着时按快捷键（输入模块施工单第 21 刀）", () => {
  it("马后炮亮着按取消 = 收起、文档不变；再按取消 = 走键表（退一层）", () => {
    const r = rig();
    const s0 = r.steps();
    moveTopFace(r);
    eq(r.steps(), s0 + 2, "点选一步、挪一步");
    assert(r.it.ui.display.lastStepEdit !== null, "落定之后马后炮亮着");
    const shape = r.snap(), steps = r.steps(), sel = r.selected(), layer = r.wb.view.get(ACTIVE_PATH, SCENE);
    r.it.input.cancel({});
    eq(r.it.ui.display.lastStepEdit, null, "取消：马后炮收起");
    eq(r.snap(), shape, "文档一个字不变"); eq(r.steps(), steps, "历史不变"); eq(r.selected(), sel, "选区不变"); eq(r.wb.view.get(ACTIVE_PATH, SCENE), layer, "还在这一层");
    r.it.input.cancel({});
    assert(r.selected() !== sel || r.wb.view.get(ACTIVE_PATH, SCENE).length !== layer.length, "再按取消 = 键表的「取消 / 退一层」接了（清选区或者退一层）");
    eq(r.snap(), shape, "退一层不动形状");
  });

  it("手势里马后炮那一格不挡取消：G 拖着按取消 = 取消这一下、一个字不变", () => {
    const r = rig();
    moveTopFace(r);
    const shape = r.snap(), steps = r.steps();
    r.feed("move", r.top.x + 40, r.top.y - 30);
    r.key("g");
    r.feed("move", r.top.x + 80, r.top.y - 60);
    assert(r.it.input.gestureInProgress(), "G 起了手势");
    r.it.input.cancel({});
    assert(!r.it.input.gestureInProgress(), "取消了这一下");
    eq(r.snap(), shape, "形状回到按 G 之前"); eq(r.steps(), steps, "历史不多一步");
  });

  it("右键页开着时按键表里的键 = 页关了、动作做了", () => {
    const r = rig();
    r.it.input.rightClick(r.S(r.top.x, r.top.y));
    assert(r.it.ui.display.popup !== null, "右键弹出了那一页");
    r.key("a");   // 全选（这一层的键表）
    eq(r.it.ui.display.popup, null, "页关了");
    assert(r.selected() === 6, `动作做了：六张面全选上（实际 ${r.selected()}）`);
  });

  it("右键页开着时按取消 = 只关页，不做别的", () => {
    const r = rig();
    r.click(r.top.x, r.top.y);
    r.it.input.rightClick(r.S(r.top.x, r.top.y));
    assert(r.it.ui.display.popup !== null, "右键弹出了那一页");
    const sel = r.selected(), layer = r.wb.view.get(ACTIVE_PATH, SCENE);
    r.it.input.cancel({});
    eq(r.it.ui.display.popup, null, "页关了");
    eq(r.selected(), sel, "选区不变"); eq(r.wb.view.get(ACTIVE_PATH, SCENE), layer, "还在这一层");
  });

  it("右键页开着时没有动作的键、确定、连发 = 什么都不发生（第 29 刀）", () => {
    const r = rig();
    r.it.input.rightClick(r.S(r.top.x, r.top.y));
    const sel = r.selected(), steps = r.steps();
    r.key("7"); r.key("Shift"); r.it.input.confirm({});
    r.it.input.key({ kind: "down", key: "a", code: "KeyA", mods: { shift: false, ctrl: false, alt: false }, meta: false, repeat: true, t: 0 });
    assert(r.it.ui.display.popup !== null, "页还在"); eq(r.selected(), sel); eq(r.steps(), steps);
  });

  it("键叫出来的小菜单和右键页同一份规矩：快捷键 = 收掉、照做；按在外面 = 收掉、吃掉这一下（第 29 刀）", () => {
    const r = rig();
    r.click(r.top.x, r.top.y); r.feed("move", r.top.x, r.top.y);
    r.key("x"); assert(r.it.ui.display.popup !== null && r.it.ui.display.popup.menu.length > 0, "X 叫出了小菜单");
    r.key("a"); eq(r.it.ui.display.popup, null); eq(r.selected(), 6, "全选做了");
    r.key("x"); eq(r.it.input.pressAnywhere({ onViewport: true, where: null }), true); eq(r.it.ui.display.popup, null); eq(r.selected(), 6, "选区没动");
    eq(r.it.input.pressAnywhere({ onViewport: true, where: null }), false, "没有菜单开着 = 不管");
  });
});
