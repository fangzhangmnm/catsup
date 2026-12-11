// test/screen-index.test.ts —— 屏幕索引（src/derived-data/screen-index）：上岸表第 80 件。
// created 2026-11-29 by Claude Opus 5.5。写死的小场景：吸附的世界的下游 + 相机参数。
//   相机、世界都没动 = 同一个对象；相机原地动了（同一个相机对象）= 重建；挪一份摆放 = 只重建那一份（别的照旧拿）；
//   没有 project 的相机 = null；拿过期的世界来问 = 抛。名单上「留着的 = 从头算的」由 devChecks 每一步自动比（公共乱走也比）。
import { describe, it, eq } from "./runner.mjs";
import type { Call } from "../src/document-model/undo/index.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { gid, pid, SCENE } from "./document-walk-kit.ts";

const ROOT = gid(1), BOX = gid(5);
const def = (g: string, properties: Record<string, unknown>): Call => ({ name: "document.asset.add", args: { asset: g, type: "definitions", properties } as never });
const part = (p: number, asset: string) => ({ guid: pid(p), asset: { ref: asset } });
const partProp = (owner: string, p: number, name: string, value: unknown): Call => ({ name: "document.part.set_property", args: { owner, parts: [pid(p)], property: name, value } as never });
const box = (g: string): Call => ({ name: "mesh.add_primitive", args: { asset: g, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } as never });

/** 根 1 摆两份方块 5：pid 1 在原点，pid 2 在 x = 3。 */
function scene(): Document {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true });
  d.runGesture([def(BOX, { name: { value: "box" }, geometry_type: { value: "mesh" } }), def(ROOT, { parts: { items: [part(1, BOX), part(2, BOX)] } }), box(BOX),
    partProp(ROOT, 2, "transform", { position: [3, 0, 0] }),
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  ] as never, { label: "scene" });
  return d;
}
const VP = { w: 800, h: 600 };
const cam = (): OrbitCamera => { const c = new OrbitCamera(); c.target = { x: 1.5, y: 0.5, z: 0.5 }; c.halfH = 4; return c; };

describe("上岸表第 80 件：屏幕索引是派生数据（吸附的世界的下游 + 相机参数）", () => {
  it("相机、世界都没动 = 同一个对象；同一个相机对象原地动了 = 重建", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), c = cam();
    const w = snap.world(ROOT, []), a = snap.index(w, c, VP);
    eq(a !== null, true);
    eq(snap.index(snap.world(ROOT, []), c, VP) === a, true, "没动再问 = 同一个对象");
    const before = a!.prepare(400, 300, 10).map((p) => p.scr[0]);
    c.yaw += 0.3;   // 同一个对象原地变：戳在递进来时算，照样认得出
    const b = snap.index(snap.world(ROOT, []), c, VP);
    eq(b !== a, true, "相机动了 = 重建");
    eq(b!.prepare(400, 300, 10).map((p) => p.scr[0]).join() !== before.join(), true, "屏幕坐标跟着新相机");
    snap.close();
  });
  it("挪一份摆放：只重建那一份，另一份照旧拿（同一个世界坐标数组）", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), c = cam();
    const w0 = snap.world(ROOT, []), p0 = snap.index(w0, c, VP)!.prepare(0, 0, 1);
    const k1 = w0.find([pid(1)]), k2 = w0.find([pid(2)]), wp1 = p0[k1].wp, wp2 = p0[k2].wp;
    d.runGesture([partProp(ROOT, 2, "transform", { position: [4, 0, 0] })] as never, { label: "move" });
    const w1 = snap.world(ROOT, []), p1 = snap.index(w1, c, VP)!.prepare(0, 0, 1);
    eq(p1[w1.find([pid(1)])].wp === wp1, true, "没动的那一份照旧拿");
    eq(p1[w1.find([pid(2)])].wp === wp2, false, "挪了的那一份重建");
    eq(p1[w1.find([pid(2)])].wp[0] - wp2[0], 1, "挪了 1 米");
    snap.close();
  });
  it("没有 project 的相机（VR）= null；拿过期的世界来问 = 抛", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), c = cam();
    const vr = { ray: c.ray.bind(c) } as unknown as OrbitCamera;
    eq(snap.index(snap.world(ROOT, []), vr, VP), null);
    const old = snap.world(ROOT, []);
    d.runGesture([partProp(ROOT, 1, "transform", { position: [0, 1, 0] })] as never, { label: "move" });
    let threw = false;
    try { snap.index(old, c, VP); } catch { threw = true; }
    eq(threw, true, "世界过期了要说出来，不拿旧世界的下标去配新索引");
    snap.close();
  });
});
