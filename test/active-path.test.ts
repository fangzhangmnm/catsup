// test/active-path.test.ts —— 「现在在哪一层」只有一处读法（src/user-space/interaction/active-path.ts）：存着的路上走得通的最长一段。
// created 2026-12-14 by Claude Fable 5.2。起因 = user 12-14 报的：做成组件、进到组件里、撤销到做成组件之前、再点一下 = 抛
//   「clickCalls: the active path … does not lead anywhere」（视图里存着的那条路不进撤销，撤销之后还指着撤没了的部件）。
// 从交互内核的口喂（和总接线一样装）；对照都从文档、工作台里读。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { areaCalls } from "../src/systems/select/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { assembleInteraction } from "../src/user-space/interaction/assembly.ts";
import { readActivePath } from "../src/user-space/interaction/active-path.ts";
import type { DocumentPort } from "../src/user-space/interaction/kernel.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { ACTIVE_PATH, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { EMPTY_CHILD } from "../src/user-space/tools/hierarchy-items.ts";
import { openToolChannel, type InputSample } from "../src/user-space/input-abstraction/index.ts";

const ROOT = "00000000-0000-4000-8000-0000000000a1", SCENE = "00000000-0000-4000-8000-0000000000a2";
const NEW = "00000000-0000-4000-8000-0000000000a3", PART = "00000000-0000-4000-8000-0000000000a4";
const VP = { w: 800, h: 600 };
const documentPort: DocumentPort = {
  state: () => ({ name: "t.catsup", home: "none", library: "off", pushed: null, dirty: false, blank: false, note: null, lock: "none", lockFlash: 0, carried: false, revertable: false, crypt: "off", versions: false }),
  cursor: () => ({ take: () => false, close() {} }), act() {}, carried: () => [], carriedToggle() {},
};

/** 根 = 一个方块（新文档的样子），站在根这一层；全部面做成了组件，人进到了组件里。 */
function rig() {
  const d = withGeometryReadings(productDocument()), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  const doc = commandsThroughApi(d, api), wb = openWorkbench(WORKBENCH_KEYS);
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const k = assembleInteraction({ doc: doc as never, scene: SCENE, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, FREEFORM.newChild],
    keyItems: FREEFORM.keyItems, snapName: "Snap", camAct: (f) => f(cam), camera: () => cam, vp: VP, document: documentPort });
  const ch = openToolChannel<InputSample>({ phonology: () => k.input.phonology(), sink: (e) => k.input.pointer(e) });
  let t = 0;
  const mods = { shift: false, ctrl: false, alt: false };
  const S = (x: number, y: number): InputSample => ({ x, y, t, device: "mouse", pressure: 0.5, mods, vp: VP });
  /** 单击（和上一下隔开，不连成双击）。 */
  const click = (x: number, y: number) => { t += 2000; k.input.cursor(S(x, y)); ch.feed("move", S(x, y)); ch.feed("down", S(x, y)); t += 16; ch.feed("up", S(x, y)); };
  const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  const faces: number[] = []; const ft = d.reader.table(ROOT, "face")!; for (let r = 0; r < ft.end; r++) if (ft.alive(r)) faces.push(r);
  doc.runGesture(areaCalls(d.reader, SCENE, [], { point: [], edge: [], face: faces }, "replace"));
  doc.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: NEW, new_part: PART } }]);
  assert(d.reader.has(NEW), "做成了组件");
  wb.view.set(ACTIVE_PATH, [PART], SCENE);   // 进到组件里 = 写视图
  const now = () => readActivePath(d.reader, wb, SCENE);
  const selectedFaces = (g: string) => { const tb = d.reader.table(g, "face")!; if (!tb.columns().some((c) => c.name === "selected")) return 0; const c = tb.column("selected"); let n = 0; for (let i = 0; i < tb.end; i++) if (tb.alive(i) && c[i] === 1) n++; return n; };
  return { d, wb, k, click, top, now, selectedFaces };
}

describe("现在在哪一层：存着的路上走得通的最长一段（2026-12-14）", () => {
  it("进到组件里、撤销到做成组件之前：人在外面一层，存着的那一格不改写；单击不抛、选中的是外面一层的面", () => {
    const r = rig();
    eq(JSON.stringify(r.now()), JSON.stringify({ path: [PART], cut: false }), "先在组件里");
    r.k.ui.act("undo");
    assert(!r.d.reader.has(NEW), "撤销之后组件不在了");
    eq(JSON.stringify(r.wb.view.get(ACTIVE_PATH, SCENE)), JSON.stringify([PART]), "视图里存着的那一格没有被改写");
    eq(JSON.stringify(r.now()), JSON.stringify({ path: [], cut: true }), "读出来 = 外面一层，并且知道后面一段走不通");
    eq(r.k.ui.display.status.text, "原来所在的部件不在了，回到外面一层", "被挪到外面一层的那一下，提示行说一句");
    eq(JSON.stringify(r.k.ui.display.layerPath?.map((x) => x.state ?? "")), JSON.stringify(["on"]), "顶栏的路径只剩最外面一层");
    r.click(r.top.x, r.top.y);   // 12-14 之前这一下抛
    eq(r.selectedFaces(ROOT), 1, "点中的是根这一层的面");
  });
  it("重做：组件回来了，人又在它里面（存着的那一格一直没动）；单击选的是组件里的面", () => {
    const r = rig();
    r.k.ui.act("undo"); r.k.ui.act("redo");
    assert(r.d.reader.has(NEW), "重做之后组件回来了");
    eq(JSON.stringify(r.now()), JSON.stringify({ path: [PART], cut: false }), "又在组件里");
    r.click(r.top.x, r.top.y);
    eq(r.selectedFaces(NEW), 1, "点中的是组件里的面");
  });
  it("路走不通的时候退一层、再进一层 = 照读出来的那一层算（写的是走得通的路）", () => {
    const r = rig();
    r.k.ui.act("undo");
    r.k.ui.act("layer.up");   // 已经在最外面一层：不写
    eq(JSON.stringify(r.wb.view.get(ACTIVE_PATH, SCENE)), JSON.stringify([PART]), "已经在最外面，没有可退的：存着的不动");
    r.k.ui.act("redo");
    eq(JSON.stringify(r.now().path), JSON.stringify([PART]), "重做：又在组件里");
    r.k.ui.act("layer.up");
    eq(JSON.stringify(r.wb.view.get(ACTIVE_PATH, SCENE)), JSON.stringify([]), "在组件里退一层 = 写成外面一层");
  });
});

describe("守卫：视图里 active_path 那一格的值只有 active-path.ts 读", () => {
  it("新程序的源码里 get(ACTIVE_PATH 只出现在 src/user-space/interaction/active-path.ts", () => {
    const OLD = new Set(["src/editor", "src/kernel", "src/mesh", "src/scene", "src/format", "src/player"]);   // 老程序不进编译
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) { if (!OLD.has(p)) walk(p); continue; }
        if (!p.endsWith(".ts") || p === "src/user-space/interaction/active-path.ts") continue;
        if (/\.get\(\s*ACTIVE_PATH\b/.test(readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walk("src");
    eq(hits.join(", "), "", "要知道现在在哪一层 = 问 activePath / readActivePath（交互的组装把它递给底座、交互外围、总接线）");
  });
});
