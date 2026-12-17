// test/mesh-reads-without-freeform.test.ts —— 上岸表第 96 件的验收：没有编辑引擎，网格照样画得出、吸得到、点得中。
// created 2026-11-29 by Claude Fable 5.2。一份不登记自由建模注册单的文档（只有自带的三张：底层命令、引用、部件），用底层命令直接把一个方块的六列真相写进去、摆一份；
//   然后：显示入口交得出它的三角形和线、它在位置表里；吸附对象有它的八个点、吸附的世界里有它；从上面朝它看，拾取点中它的顶面。
//   名单上每一行「留着的 = 从头算的」由 devChecks 每一步自动比（交给显示的三角形和线也在名单上）。
// 这个文件不 import src/freeform。
// 上岸表第 112 件（2026-11-30，Claude Fable 5.2）：规矩挂在每条指令之后，角和面分两条底层命令加的话，中间那一刻「角不在任何面的圈上」，当条被拒；
//   所以方块用一条测试命令 testkit.box 一次写进去（真相六列是 document.asset.add 建定义时建好的）。
import { describe, it, eq, assert } from "./runner.mjs";
import { defineChecked } from "./checked-command-kit.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { displayGeometriesOf, snapTargetsOf } from "../src/derived-data/of-document.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { pickAt } from "../src/systems/pick/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { POINT_POSITION_UNIT, unitEntry } from "../src/utilities/units/index.ts";
const POINT_POSITION_PER_METER = unitEntry(POINT_POSITION_UNIT)!.perSI;   // 一米是多少格：照这句单位查登记册
import { gid, pid } from "./document-walk-kit.ts";

const ROOT = gid(1), BOX = gid(5), VP = { w: 800, h: 600 };
/** 一米的方块：点 i = (i & 1, i >> 1 & 1, i >> 2 & 1)；六张面朝外绕。 */
const FACES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
function boxRows(): { domain: string; count: number; values: Record<string, number[]> }[] {
  const U = POINT_POSITION_PER_METER, pos: number[] = [];
  for (let i = 0; i < 8; i++) pos.push((i & 1) * U, ((i >> 1) & 1) * U, ((i >> 2) & 1) * U);
  const edges: number[] = [], edgeOf = new Map<string, number>(), key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  for (const f of FACES) for (let j = 0; j < 4; j++) { const a = f[j], b = f[(j + 1) % 4], k = key(a, b); if (!edgeOf.has(k)) { edgeOf.set(k, edges.length / 2); edges.push(a, b); } }
  const cPoint: number[] = [], cNext: number[] = [], cEdge: number[] = [], fCorner: number[] = [];
  FACES.forEach((f, fi) => { fCorner.push(4 * fi); for (let j = 0; j < 4; j++) { cPoint.push(f[j]); cNext.push(4 * fi + ((j + 1) % 4)); cEdge.push(edgeOf.get(key(f[j], f[(j + 1) % 4]))!); } });
  const rows = (domain: string, count: number, values: Record<string, number[]>) => ({ domain, count, values });
  return [
    rows("point", 8, { position: pos }), rows("edge", edges.length / 2, { point: edges }),
    rows("corner", 24, { point: cPoint, next: cNext, edge: cEdge }), rows("face", 6, { corner: fCorner }),
  ];
}
/** 测试命令：往一个 mesh 的定义里一次写进一个方块（四张表的行在同一条命令里加）。 */
const BOX_REGISTRATION = Object.freeze({
  name: "testkit-box",
  commands(reg: CommandRegistry<AssetWriter>): void {
    defineChecked(reg, {
      name: "testkit.box", tier: "high", doc: "Test only: writes a one-metre box into a mesh definition, all four tables in one command.",
      params: { guid: { schema: { kind: "guid" }, doc: "the mesh definition" } },
      run(w, p, a) { for (const r of boxRows()) w.table(a.guid as Guid, r.domain)!.addRows(p, r.count, r.values); return null; },
    });
  },
});
function scene(): Document {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, BOX_REGISTRATION], unstamped: STANDARD_UNSTAMPED, devChecks: true });
  d.runGesture([
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "testkit.box", args: { guid: BOX } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { parts: { items: [{ guid: pid(1), asset: { ref: BOX } }] } } } },
  ], { label: "scene" });
  return d;
}

describe("上岸表第 96 件：不登记自由建模的文档里直接摆一个方块", () => {
  it("画得出：显示入口交得出它的三角形（12 个）和线（12 段），位置表里有一份；名单上有 DisplayGeometry", () => {
    const d = scene(), src = new AssetSceneSource(d, ROOT);
    eq(src.pools().join(" "), BOX);
    const g = src.geometry(BOX);
    assert(g !== null, "读得懂");
    eq(g!.tris.count, 36, "顶点数 = 12 个三角形 × 3"); eq(g!.lines.count, 12);
    eq(src.placements(BOX).count, 1);
    eq(d.derived.list().some((x) => x.name === "DisplayGeometry"), true);
    eq(src.skipped.unreadable, 0);
  });
  it("动了才重拿：改一个点 → 这份几何报一次、换成新的一份；没动的时候两次问是同一份", () => {
    const d = scene(), src = new AssetSceneSource(d, ROOT), cur = src.cursor();
    eq(cur.take(), null, "开账后的第一次 = 全部重拿");
    const a = src.geometry(BOX);
    eq(src.geometry(BOX) === a, true, "留着的那一份");
    eq(JSON.stringify(cur.take()), JSON.stringify({ geometry: [], placements: [], textures: [] }));
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: BOX, domain: "point", attribute: "position", indices: [7], values: [2 * POINT_POSITION_PER_METER, POINT_POSITION_PER_METER, POINT_POSITION_PER_METER] } }], { label: "move" });
    eq(JSON.stringify(cur.take()!.geometry), JSON.stringify([BOX]));
    const b = src.geometry(BOX);
    eq(b !== a && b !== null, true, "重算了一份");
    // 上岸表第 99 件：几何类型不能直接改写（原来这里把它改成别的名字、看显示跟不跟；现在这一步落不了定）
    let refused = "";
    try { d.runGesture([{ name: "document.asset.set_property_values", args: { asset: BOX, at: [], ids: ["geometry_type"], values: [{ value: "other" }] } }], { label: "not a shape" }); } catch (e) { refused = String(e); }
    eq(/geometry-type .*geometry_type cannot be rewritten directly/.test(refused), true, refused);
    cur.take();   // 被拒的一步退回去时账上可以多报，不比
    eq(src.geometry(BOX) !== null, true, "被拒之后照样是形状");
    eq(displayGeometriesOf(d).isShape(BOX), true);
    cur.close();
  });
  it("吸得到：吸附对象有它的八个点、十二条线段、六张面；吸附的世界里有它", () => {
    const d = scene(), t = snapTargetsOf(d).get(BOX);
    assert(t !== null, "读得出");
    eq(t!.points.count, 8); eq(t!.segments.count, 12); eq(t!.faces.count, 6);
    const snap = openSnapCache(d, "Snap");
    eq(snap.world(ROOT, []).count, 1);
    snap.close();
  });
  it("点得中：从上面朝方块顶面的中心看，拾取交回它的顶面（面那张表第 1 行）", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), world = snap.world(ROOT, []);
    const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0.5, y: 0.5, z: 1 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 1.2;
    const hit = pickAt(world, null, cam, VP, VP.w / 2, VP.h / 2, { tolerance: 4, kinds: { faces: true } });
    assert(hit !== null, "点中了东西");
    eq(hit!.asset, BOX); eq(hit!.domain, "face"); eq(hit!.row, 1);
    snap.close();
  });
});

// 上岸表第 97 件 attribute-unit（created 2026-11-29 by Claude Fable 5.2）。2026-12-04 改（文件协议收尾工单第 2 刀）：规矩「单位那句话必须登记过」拿掉了——
//   user 12-04：一列写成带量纲的种类、单位那句话程序没登记过 =「原样带着」。内核的列 point.position 必须是长度照旧由几何类型查。
describe("上岸表第 97 件：列的单位（attribute-unit）", () => {
  const add = (d: Document, spec: Record<string, unknown>): string => {
    try { d.runGesture([{ name: "document.asset.add_attribute", args: { asset: BOX, domain: "point", spec: { inheritance: { merge: "same", grown: "default_value", differ: "say" }, ...spec }, values: new Array(8).fill(0) } }], { label: "add" }); return "ok"; }
    catch (e) { return String(e instanceof Error ? e.message : e); }
  };
  const col = (d: Document, name: string) => JSON.stringify(d.reader.table(BOX, "point")!.columns().find((c) => c.name === name));
  it("带量纲的列：单位登记过、没登记过都加得上，声明原样读得到（没登记过的那句话原样带着）", () => {
    const d = scene();
    eq(add(d, { name: "radius", type: "float_with_unit", unit: "1e-6 m" }), "ok");
    eq(col(d, "radius"), '{"name":"radius","type":"float_with_unit","unit":"1e-6 m","inheritance":{"merge":"same","grown":"default_value","differ":"say","interpolation":"linear"},"default_value":[0]}');
    eq(add(d, { name: "weight", type: "float_with_unit", unit: "1" }), "ok", "无量纲是明写的一句单位");
    eq(add(d, { name: "count", type: "int_with_unit", unit: "1" }), "ok");
    eq(add(d, { name: "far", type: "float_with_unit", unit: "furlong" }), "ok", "程序没登记过的单位：照收");
    eq(col(d, "far"), '{"name":"far","type":"float_with_unit","unit":"furlong","inheritance":{"merge":"same","grown":"default_value","differ":"say","interpolation":"linear"},"default_value":[0]}');
    eq(d.checkRules().length, 0, "规矩都过");
  });
  it("带量纲的不写单位、不带单位的种类写了单位、枚举不带名字表 = 容器当场拒；枚举的数不在名字表里 = 拒", () => {
    const d = scene();
    assert(/needs unit/.test(add(d, { name: "a", type: "float_with_unit" })));
    assert(/unit is only for/.test(add(d, { name: "a", type: "generic_float", unit: "1" })));
    assert(/needs names/.test(add(d, { name: "a", type: "enum" })));
    eq(add(d, { name: "kind", type: "enum", names: ["soft", "hard"] }), "ok");
    eq(col(d, "kind"), '{"name":"kind","type":"enum","names":["soft","hard"],"inheritance":{"merge":"same","grown":"default_value","differ":"say","interpolation":"nearest"},"default_value":[0]}');
    let why = "ok";
    try { d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: BOX, domain: "point", attribute: "kind", indices: [0], values: [2] } }], { label: "bad enum" }); } catch (e) { why = String(e); }
    assert(/2 is not one of its 2 enum values/.test(why), why);
  });
  it("点的位置的单位在这一列的声明里；表的说明里没有单位的键", () => {
    const d = scene();
    eq(col(d, "position"), `{"name":"position","type":"float_with_unit","unit":"${POINT_POSITION_UNIT}","tuple_size":3,"default_value":[0,0,0]}`);
    eq(d.reader.tableNotes(BOX), undefined);
  });
});
