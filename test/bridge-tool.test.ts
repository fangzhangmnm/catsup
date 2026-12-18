// test/bridge-tool.test.ts —— 左栏的桥接工具：点第一头、转视角、点另一头（user 2026-12-16：「需要按两下，因为大部分造桥的时候都需要转视角」）；和刀、面同一类（②c，多步）。created 2026-12-16 by Claude Opus 5.5。
// 从交互内核的输入的口喂：鼠标点两下；笔照刀、面（重按算点、笔留在屏上两指转视角、再重按）。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq } from "./runner.mjs";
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

function rig(dev: "mouse" | "pen" | "touch") {
  const d = makeDoc(), doc = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
  const wb = openWorkbench(WORKBENCH_KEYS);
  wb.view.set(ACTIVE_PATH, [PART], SCENE);   // 站在方块那一层
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const it: Interaction = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  const ch = openToolChannel<InputSample>({ phonology: () => it.input.phonology(), sink: (e) => it.input.pointer(e) });
  let t = 0, p = 0.5;
  const mods = { shift: false, ctrl: false, alt: false };
  const S = (x: number, y: number): InputSample => ({ x, y, t: (t += 16), device: dev, pressure: p, mods, ...it.input.viewport() });
  const feed = (kind: RawKind, x: number, y: number) => { const s = S(x, y); if (kind === "move") it.input.cursor(s); ch.feed(kind, s); };
  const click = (x: number, y: number) => { feed("down", x, y); feed("up", x, y); };
  const key = (k: string) => it.input.key({ kind: "down", key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, mods, meta: false, repeat: false, t: 0 });
  const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  const selected = () => { const tb = d.reader.table(BOX, "face")!; if (!tb.columns().some((c) => c.name === "selected")) return 0; const c = tb.column("selected"); let n = 0; for (let i = 0; i < tb.end; i++) if (tb.alive(i) && c[i] === 1) n++; return n; };
  const snap = () => { const c = d.reader.table(BOX, "point")!.column("position"), a: number[] = []; for (let i = 0; i < c.length; i++) a.push(c[i]!); return JSON.stringify(a); };
  return { press: (v: number) => { p = v; }, wait: (ms: number) => { t += ms; }, cam, d, wb, it, feed, click, key, top, selected, snap, steps: () => countSteps(d), S };
}

const alive = (d: Document, n: "face" | "edge"): number[] => { const t = d.reader.table(BOX, n)!, o: number[] = []; for (let i = 0; i < t.end; i++) if (t.alive(i)) o.push(i); return o; };
/** 每条边上有几张面（从角数）：全是 2 = 没有破口、没有挤着三张面的边。 */
const closed = (d: Document): boolean => { const c = d.reader.table(BOX, "corner")!, e = c.column("edge"), m = new Map<number, number>(); for (let i = 0; i < c.end; i++) if (c.alive(i)) m.set(e[i]!, (m.get(e[i]!) ?? 0) + 1); return [...m.values()].every((n) => n === 2); };
const centerOf = (d: Document, f: number): [number, number, number] => { const c = d.reader.table(BOX, "corner")!, P = d.reader.table(BOX, "point")!.column("position"), next = c.column("next"), pt = c.column("point"), k0 = d.reader.table(BOX, "face")!.column("corner")[f]!; let k = k0, n = 0; const o: [number, number, number] = [0, 0, 0]; do { for (const a of [0, 1, 2] as const) o[a] += P[3 * pt[k]! + a]! / 1e6; n++; k = next[k]!; } while (k !== k0); return [o[0] / n, o[1] / n, o[2] / n]; };
/** 三个方向各切两刀，每面 3×3 格。 */
function grid(d: Document): void {
  for (const ax of [0, 1, 2]) {
    const pt = d.reader.table(BOX, "edge")!.column("point"), P = d.reader.table(BOX, "point")!.column("position");
    const edge = alive(d, "edge").find((i) => [0, 1, 2].every((a) => (a === ax) === (Math.abs(P[3 * pt[2 * i]! + a]! - P[3 * pt[2 * i + 1]! + a]!) > 10)))!;
    runAny(d, [{ name: "mesh.loop_cut", args: { asset: BOX, edge, cuts: 2 } }]);
  }
}
/** 最上 / 最下那一层正中的一格。 */
const middle = (d: Document, top: boolean): [number, number, number] => { const cs = alive(d, "face").map((f) => centerOf(d, f)), z = cs.map((c) => c[2]), lv = top ? Math.max(...z) : Math.min(...z); return cs.filter((c) => Math.abs(c[2] - lv) < 1e-6).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))[0]!; };

describe("桥接工具：点第一头、转视角、点第二头", () => {
  const setup = (dev: "mouse" | "pen" | "touch") => {
    const r = rig(dev); grid(r.d); r.it.ui.act("tool:bridge");
    const at = (c: readonly number[]) => r.cam.project({ x: c[0]!, y: c[1]!, z: c[2]! }, VP)!;
    return { r, at, top: middle(r.d, true), bottom: middle(r.d, false), faces: alive(r.d, "face").length, s0: r.steps() };
  };
  const joined = (s: ReturnType<typeof setup>, what: string) => {
    eq(s.r.it.input.gestureInProgress(), false, `${what}：落定了`); eq(s.r.steps(), s.s0 + 1, `${what}：一步`);
    eq(alive(s.r.d, "face").length, s.faces + 2, `${what}：挖掉两张、连了四张`); eq(closed(s.r.d), true, `${what}：没有破口，没有挤着三张面的边`);
    eq(s.r.it.ui.display.status.text, "桥接：连上了");
    s.r.d.undo(); eq(alive(s.r.d, "face").length, s.faces, `${what}：撤销回到连之前`);
  };
  it("鼠标：点、转、点；等着时停到第二头上就预演；空处、挨着的不算", () => {
    const s = setup("mouse"), { r, at } = s, a = at(s.top);
    r.click(a.x, a.y);
    eq(r.it.input.gestureInProgress(), true, "等着"); eq(r.it.ui.display.page?.items.map((x) => x.label).join(), "取消", "旁边挂「取消」");
    r.click(5, 5); eq(r.it.input.gestureInProgress(), true, "点空处：接着等");
    const n = alive(r.d, "face").map((f) => centerOf(r.d, f)).find((c) => Math.abs(c[2] - s.top[2]) < 1e-6 && Math.abs(Math.hypot(c[0] - s.top[0], c[1] - s.top[1]) - 1 / 3) < 1e-3)!, q = at(n);
    r.click(q.x, q.y); eq(r.it.input.gestureInProgress(), true, "挨着的：接着等"); eq(r.it.ui.display.status.text, "桥接：连不上，这两头挨着；点别的一头");
    r.cam.pitch = -0.5;
    const b = at(s.bottom); r.feed("move", b.x, b.y);
    eq(alive(r.d, "face").length, s.faces + 2, "停到第二头上：预演");
    r.click(b.x, b.y); joined(s, "鼠标");
  });
  it("鼠标：转完第二头正好落在第一头那个屏幕位置上", () => {
    const s = setup("mouse"), { r, at } = s;
    const look = (c: readonly number[]) => { r.cam.target = { x: c[0]!, y: c[1]!, z: c[2]! }; };
    look(s.top); const a = at(s.top); r.click(a.x, a.y);
    r.cam.pitch = -0.5; look(s.bottom); const b = at(s.bottom);
    eq(Math.hypot(a.x - b.x, a.y - b.y) < 0.01, true, "两头在屏幕上同一处");
    r.feed("move", b.x, b.y); r.click(b.x, b.y); joined(s, "同一处");
  });
  it("Esc = 像没点过", () => {
    const s = setup("mouse"), a = s.at(s.top); s.r.click(a.x, a.y); s.r.it.input.cancel({});
    eq(s.r.it.input.gestureInProgress(), false); eq(s.r.steps(), s.s0); eq(alive(s.r.d, "face").length, s.faces);
  });
  const hard = (r: ReturnType<typeof rig>, x: number, y: number) => { r.press(0.15); for (let k = 0; k < 14; k++) r.feed("move", x, y); for (const v of [0.4, 0.7, 0.9, 0.9, 0.9]) { r.press(v); r.feed("move", x, y); } r.press(0.5); r.feed("move", x, y); r.press(0.15); for (let k = 0; k < 14; k++) r.feed("move", x, y); };
  it("笔：重按第一头、笔留在屏上转视角、滑过去再重按", () => {
    const s = setup("pen"), { r, at } = s, a = at(s.top);
    r.press(0.15); r.feed("down", a.x, a.y); hard(r, a.x, a.y);
    r.feed("move", a.x + 12, a.y); r.feed("move", a.x, a.y);   // 笔动过一点才起手（分点和拖的容差，输入抽象层；刀、面一样）
    r.cam.pitch = -0.5;
    const b = at(s.bottom);
    for (let k = 1; k <= 10; k++) r.feed("move", a.x + (b.x - a.x) * k / 10, a.y + (b.y - a.y) * k / 10);
    hard(r, b.x, b.y); joined(s, "笔");
  });
  // 输入模块施工单第 31 刀（UX 表第 139 件）：按下那一下带着按下时的相机，分出点还是拖之后才交，中间转了视角也不落错
  it("笔：重按第一头之后一点不动就转视角", () => {
    const s = setup("pen"), { r, at } = s, a = at(s.top);
    r.press(0.15); r.feed("down", a.x, a.y); hard(r, a.x, a.y);
    r.cam.pitch = -0.5; r.feed("move", a.x, a.y);   // 相机动了 = 设备层照原位置补一下
    const b = at(s.bottom);
    for (let k = 1; k <= 10; k++) r.feed("move", a.x + (b.x - a.x) * k / 10, a.y + (b.y - a.y) * k / 10);
    hard(r, b.x, b.y); joined(s, "笔，没挪过");
  });
  it("按着不动转视角、再抬起（点）：点中的是按下时指着的", () => {
    const s = setup("mouse"), { r, at } = s, a = at(s.top);
    r.feed("down", a.x, a.y); r.cam.pitch = -0.5; r.feed("up", a.x, a.y);
    eq(r.it.input.gestureInProgress(), true, "第一头定了");
    const b = at(s.bottom); r.feed("move", b.x, b.y); r.click(b.x, b.y); joined(s, "点");
  });
  it("交出来的相机和视口是快照：之后相机再转也不变", () => {
    const { r } = setup("mouse"), v = r.it.input.viewport(), before = JSON.stringify(v.pf.ray(100, 100, v.vp));
    r.cam.orbit(50, 20); r.cam.zoomBy(2);
    eq(JSON.stringify(v.pf.ray(100, 100, v.vp)), before); eq(JSON.stringify(r.it.input.viewport().pf.ray(100, 100, v.vp)) === before, false);
  });
});
