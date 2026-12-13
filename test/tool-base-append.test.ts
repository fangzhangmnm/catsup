// test/tool-base-append.test.ts —— 工具的底座：累加的手势（ToolGesture.append；绘制工单第 23 刀）。
// created 2026-12-12 by Claude Fable 5.2。开发时用的测试。一把测试用的工具，每问一次交一条留下的调用（keep）和一条下一帧会退掉的（tail），都是「加一样东西」：
//   · 每次问的时候，文档里有前面每一条 keep 加的、没有任何一条 tail 加的（底座退回的是上一帧立的记号，不是手势开头）；
//   · 落定 = 历史里一步：全部 keep 和最后一帧的 tail 在；撤一步全没了；
//   · Esc = 回到手势开头，历史里不多一步。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import type { ApiCall } from "../src/systems/api/index.ts";
import type { ThroughApi } from "../src/systems/api/through.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { openToolBase } from "../src/user-space/tools/base.ts";
import { openToolChannel, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import type { RawPointerSample, ToolClass, ToolGesture } from "../src/user-space/tools/tool.ts";

type Doc = ThroughApi<Document>;
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003", PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };
const guidOf = (kind: 1 | 2, n: number): string => `00000000-0000-4000-a00${kind}-${String(n).padStart(12, "0")}`;
const addCall = (guid: string): ApiCall => ({ name: "document.asset.add", args: { asset: guid, type: "definitions", properties: { name: { value: guid.slice(-4) }, geometry_type: { value: "empty" } } } });

function makeDoc(): Doc {
  let n = 0;
  const d = withGeometryReadings(createBareDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED }));
  d.runGesture([
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  return commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]));
}
const countSteps = (d: Doc): number => { let n = 0; while (d.canUndo()) { d.undo(); n++; } for (let k = 0; k < n; k++) d.redo(); return n; };

/** 一把累加的工具：每问一次，keep = 加第 n 样「留下的」，tail = 加第 n 样「会退掉的」。asks 记每次问的时候文档里有哪些。 */
function rig() {
  const d = makeDoc(), asks: { kept: number; keptThere: number; tailsThere: number }[] = [];
  let n = 0;
  const gesture = (): ToolGesture => ({
    label: "累加",
    frame: () => null,
    append() {
      let keptThere = 0, tailsThere = 0;
      for (let i = 0; i < n; i++) { if (d.reader.has(guidOf(1, i))) keptThere++; if (d.reader.has(guidOf(2, i))) tailsThere++; }
      asks.push({ kept: n, keptThere, tailsThere });
      const out = { keep: [addCall(guidOf(1, n))], tail: [addCall(guidOf(2, n))] };
      n++;
      return out;
    },
  });
  const tool: ToolClass = { id: "test.append", mode: { kind: "no-selection-command", begin: () => gesture() } };
  let layer: readonly string[] = [PART];
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const base = openToolBase({ doc: d, scene: SCENE, layerPath: () => layer, setLayerPath: (p) => { layer = p; }, snap: openSnapCache(d, "Snap"), tools: [tool], snapLock: () => true });
  base.setTool("test.append");
  const ch = openToolChannel<RawPointerSample>({ phonology: () => ({ penLight: "press" }), sink: (e) => base.pointer(e) });
  let t = 0;
  const P = (kind: RawKind, x: number, y: number): void => ch.feed(kind, { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } });
  return { d, base, P, asks, count: () => n };
}

describe("工具的底座：累加的手势（ToolGesture.append）", () => {
  it("每一帧只退掉上一帧的 tail；落定 = 一步：全部 keep 和最后一帧的 tail 在；撤一步全没了", () => {
    const r = rig(), steps = countSteps(r.d);
    r.P("down", 300, 300); r.P("move", 340, 320); r.P("move", 380, 330); r.P("move", 420, 350); r.P("up", 420, 350);
    const n = r.count();
    assert(n >= 4, `问了 ${n} 次`);
    for (const a of r.asks) { eq(a.keptThere, a.kept, `第 ${a.kept} 次问：前面留下的都在`); eq(a.tailsThere, 0, `第 ${a.kept} 次问：前面的 tail 都退掉了`); }
    eq(r.base.state.gesture, null, "手势收了");
    for (let i = 0; i < n; i++) { eq(r.d.reader.has(guidOf(1, i)), true, `留下的第 ${i} 样在`); eq(r.d.reader.has(guidOf(2, i)), i === n - 1, `tail 第 ${i} 样：只有最后一帧的在`); }
    eq(countSteps(r.d), steps + 1, "历史里一步");
    r.d.undo();
    for (let i = 0; i < n; i++) { eq(r.d.reader.has(guidOf(1, i)), false, `撤销：留下的第 ${i} 样没了`); eq(r.d.reader.has(guidOf(2, i)), false, `撤销：tail 第 ${i} 样没了`); }
  });
  it("Esc = 回到手势开头，历史里不多一步", () => {
    const r = rig(), steps = countSteps(r.d);
    r.P("down", 300, 300); r.P("move", 340, 320); r.P("move", 380, 330);
    const n = r.count();
    assert(n >= 2 && r.d.reader.has(guidOf(1, 0)), "手势当中留下的在");
    r.base.cancel(); r.P("up", 380, 330);
    for (let i = 0; i < n; i++) { eq(r.d.reader.has(guidOf(1, i)), false, `取消：留下的第 ${i} 样没了`); eq(r.d.reader.has(guidOf(2, i)), false, `取消：tail 第 ${i} 样没了`); }
    eq(countSteps(r.d), steps, "历史里不多一步");
  });
});
