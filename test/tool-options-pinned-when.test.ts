// 绘制工单第 19 刀：工具选项的声明——常驻在哪（pinned）、看上下文的露不露（when）。
// created 2026-12-12 by Claude Opus 5.5。
// · when 三种条件各一条：工作台（mode）、选区的样子（selection）、这一层有没有画（layerHasImage）；写了几格 = 每一格都要满足；和 shownWhen 叠着。
// · 守卫：pinned "fader" 只许数值的选项（pinnedProblems 拦表；类型上也拦着）；现在的几张表都干净。
// · 交互内核：display.toolConfig 照 pinned 分成 quick / faders / bar 三串，more = 不在条上的全部；软选择开着时推子组露出软半径。
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { TOOL_OPTIONS, optionEntries, pinnedProblems, shownIn, type OptionContext, type OptionDef } from "../src/controller/tool-options.ts";
import { MODIFIER_FACES } from "../src/controller/modifier-options.ts";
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

const CTX: OptionContext = { mode: "freeform", selection: "face", layerHasImage: false };
const B = (extra: Partial<OptionDef>): OptionDef => ({ kind: "bool", label: "x", def: false, scope: "session", ...extra } as OptionDef);

describe("工具选项的声明：when（绘制工单第 19 刀）", () => {
  it("工作台：when.mode 列出的工作台才露", () => {
    const d = B({ when: { mode: ["geometry"] } });
    eq(shownIn(d, {}, CTX), false, "自由建模里不露");
    eq(shownIn(d, {}, { ...CTX, mode: "geometry" }), true, "硬表面里露");
  });
  it("选区的样子：when.selection 列出的样子才露", () => {
    const d = B({ when: { selection: ["edge", "point"] } });
    eq(shownIn(d, {}, CTX), false, "选着面不露");
    eq(shownIn(d, {}, { ...CTX, selection: "edge" }), true, "选着边露");
    eq(shownIn(d, {}, { ...CTX, selection: "empty" }), false, "没选不露");
  });
  it("这一层有没有画：when.layerHasImage", () => {
    const d = B({ when: { layerHasImage: [true] } });
    eq(shownIn(d, {}, CTX), false, "没有画不露");
    eq(shownIn(d, {}, { ...CTX, layerHasImage: true }), true, "有画露");
  });
  it("写了几格 = 每一格都要满足；和 shownWhen 叠着；不写 = 都露", () => {
    const d = B({ when: { mode: ["freeform"], layerHasImage: [true] }, shownWhen: { key: "on", in: ["true"] } });
    eq(shownIn(d, { on: true }, { ...CTX, layerHasImage: true }), true);
    eq(shownIn(d, { on: false }, { ...CTX, layerHasImage: true }), false, "shownWhen 不满足");
    eq(shownIn(d, { on: true }, { ...CTX, mode: "geometry", layerHasImage: true }), false, "工作台不对");
    eq(shownIn(d, { on: true }, CTX), false, "没有画");
    eq(shownIn(B({}), {}, CTX), true);
  });
  it("optionEntries 照 when 挑：插入的开关只在有面、没选时露，倒角的沿边滑只在选着边时露", () => {
    const row = { individual: false };
    const keys = (tool: string, sel: OptionContext["selection"]) => optionEntries(tool, row, { ...CTX, selection: sel }).map((e) => e.key);
    assert(keys("inset", "face").includes("individual") && !keys("inset", "edge").includes("individual"), "插入的「各自」");
    assert(keys("bevel", "edge").includes("bevelLoopSlide") && !keys("bevel", "point").includes("bevelLoopSlide"), "倒角的「沿边滑」");
  });
});

describe("工具选项的声明：pinned（绘制工单第 19 刀）", () => {
  it("守卫：推子只许数值的选项；写在开关上 = 红", () => {
    eq(pinnedProblems({ t: { a: { kind: "bool", pinned: "fader" }, b: { kind: "number", pinned: "fader" }, c: { kind: "enum", pinned: "side" } } }).length, 2);
    eq(pinnedProblems(TOOL_OPTIONS).join("\n"), "", "工具选项的表");
    eq(pinnedProblems(Object.fromEntries(Object.entries(MODIFIER_FACES).map(([k, v]) => [k, v.fields as never]))).join("\n"), "", "修改器的参数");
  });
  it("软半径常驻在推子组；画画的大小、浓度（原来的 elsewhere）也是", () => {
    eq(TOOL_OPTIONS.move.proportionalSize.pinned, "fader");
    eq(TOOL_OPTIONS.paint_pen.size.pinned, "fader"); eq(TOOL_OPTIONS.paint_eraser.opacity.pinned, "fader");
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
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const it = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, screen: PLAIN_SCREEN, document: documentPort });
  return { wb, it, d, cam };
}

describe("软选择的不透明度（2026-12-12）", () => {
  it("带动的点照衰减走的那一段再乘不透明度：常数衰减、不透明度 0.5 = 底下的点只走顶面的一半", async () => {
    const { openToolChannel } = await import("../src/user-space/input-abstraction/index.ts");
    const run = (opacity: number): { top: number; bottom: number } => {
      const { wb, it: k, d, cam } = rig();
      assert(wb.config.set("proportional", "enabled", true) && wb.config.set("proportional", "size", 5) && wb.config.set("proportional", "falloff", "constant") && wb.config.set("proportional", "opacity", opacity), "开软选择");
      const VPx = VP;
      const ch = openToolChannel<never>({ phonology: () => k.input.phonology(), sink: (e) => k.input.pointer(e) });
      let t = 0; const mods = { shift: false, ctrl: false, alt: false };
      const S = (x: number, y: number) => ({ x, y, t: (t += 16), device: "mouse", pressure: 0.5, mods, ...k.input.viewport() }) as never;
      const feed = (kind: "down" | "up" | "move", x: number, y: number) => { const s = S(x, y); if (kind === "move") k.input.cursor(s); ch.feed(kind, s); };
      const top = cam.project({ x: 0, y: 0, z: 1 }, VPx)!;
      const c0 = d.reader.table(BOX, "point")!.column("position"); let z1 = -Infinity, z0 = Infinity;
      for (let i = 0; i < c0.length / 3; i++) { z1 = Math.max(z1, c0[3 * i + 2]!); z0 = Math.min(z0, c0[3 * i + 2]!); }
      feed("down", top.x, top.y); feed("up", top.x, top.y);   // 点中上面那张面
      feed("move", top.x, top.y);
      k.input.key({ kind: "down", key: "g", code: "KeyG", mods, meta: false, repeat: false, t: 0 });
      k.input.key({ kind: "down", key: "z", code: "KeyZ", mods, meta: false, repeat: false, t: 0 });   // 锁 Z
      for (const ch2 of ["0", ".", "3"]) k.input.key({ kind: "down", key: ch2, code: ch2 === "." ? "Period" : `Digit${ch2}`, mods, meta: false, repeat: false, t: 0 });   // 打数：沿 Z 挪 0.3
      k.input.key({ kind: "down", key: "Enter", code: "Enter", mods, meta: false, repeat: false, t: 0 });
      const c = d.reader.table(BOX, "point")!.column("position"); let tz = -Infinity, bz = Infinity;   // 照存的数比（存的单位不管，只比两者的比例）
      for (let i = 0; i < c.length / 3; i++) { const z = c[3 * i + 2]!; tz = Math.max(tz, z); bz = Math.min(bz, z); }
      return { top: tz - z1, bottom: bz - z0 };
    };
    const full = run(1), half = run(0.5);
    assert(full.top > 0, `顶面往上挪了（${full.top}）`); eq(half.top, full.top, "选中的点不受不透明度管");
    assert(Math.abs(full.bottom - full.top) <= 1, `不透明度 1、常数衰减：底下跟着走一样多（${full.bottom} / ${full.top}）`);
    assert(Math.abs(half.bottom - half.top / 2) <= 1, `不透明度 0.5：底下只走一半（${half.bottom} / ${half.top}）`);
  });
});

describe("交互内核：工具仪表盘的四串（绘制工单第 19 刀）", () => {
  it("软选择开着时推子组露出软半径；条上加「…」= 全部；快捷按键面板、推子组上的也在「…」里", () => {
    const { wb, it: k } = rig();
    k.ui.act("tool:transform");   // 变换（左栏上拿的；移动只有快捷工具）
    const tc = () => k.ui.display.toolConfig;
    eq(tc().title !== "" && tc().faders.length, 0, "软选择关着：推子组空");
    assert(wb.config.set("proportional", "enabled", true), "开软选择");
    eq(tc().faders.map((f) => f.key).join(","), "proportionalSize,proportionalOpacity", "推子组 = 软半径、不透明度（user 12-12「O应该也吃透明度」）");
    assert(tc().more.some((f) => f.key === "proportionalSize"), "「…」里也有软半径");
    const pin = (f: { readonly def: unknown }) => (f.def as { readonly pinned?: string }).pinned;
    assert(tc().bar.every((f) => pin(f) === "bar") && tc().more.every((f) => pin(f) !== "bar"), "条上的不进「…」");
    eq(tc().quick.length, 0, "快捷按键面板上还没有选项（第 25 刀定哪几颗）");
    assert(wb.config.set("proportional", "enabled", false));
    eq(tc().faders.length, 0, "关掉软选择：推子组又空了（软选择的推子只在 O 开着时露）");
  });
});

describe("推子的刻度（src/app/ui/fader-scale.ts，照 WeebPaint 的笔粗 quantize）", () => {
  it("跨两个十倍以上 = 对数刻度，值落在 1-2-5 的档上（笔粗 1..400：20 内 1、50 内 2、100 内 5……）", async () => {
    const { faderScale, bandStep } = await import("../src/app/ui/fader-scale.ts");
    eq([13.7, 37, 73, 137, 333, 777].map(bandStep).join(","), "1,2,5,10,20,50");
    const s = faderScale({ min: 1, max: 400, step: 1 });
    eq(s.fromPos(0), 1); eq(s.fromPos(1), 400);
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) { const v = s.fromPos(p); assert(Math.abs(s.toPos(v) - p) < 0.05, `位置 ${p} → ${v} 回得去`); assert(v % Math.max(1, bandStep(v)) === 0, `${v} 在档上`); }
    eq(s.step(20, 1), 22); eq(s.step(22, -1), 20); eq(s.step(1, -1), 1);
    const r = faderScale({ min: 0.001, max: 10000, step: 0.001 });   // 软半径（米）
    eq(r.fromPos(r.toPos(1)), 1); eq(r.fromPos(r.toPos(0.37)), 0.38);
  });
  it("别的 = 线性，值落在声明的 step 上（浓度 0.05..1 步 0.05）", async () => {
    const { faderScale } = await import("../src/app/ui/fader-scale.ts");
    const s = faderScale({ min: 0.05, max: 1, step: 0.05 });
    eq(s.fromPos(0), 0.05); eq(s.fromPos(1), 1); eq(s.fromPos(0.5), 0.55); eq(s.step(0.5, 1), 0.55); eq(s.step(1, 1), 1);
  });
});
