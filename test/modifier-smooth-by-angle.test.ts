// test/modifier-smooth-by-angle.test.ts —— 按角度平滑（smooth_by_angle），从 API 这一层走（照产品的登记）。
// created 2026-12-15 by Claude Opus 5.5（平滑工单第 2 刀）。开发时用的。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { MODIFIERS, MODIFIER_ITEMS } from "../src/systems/modifiers/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";

const G = "00000000-0000-4000-8000-0000000000a1", SA = "00000000-0000-4000-8000-0000000000c1", MX = "00000000-0000-4000-8000-0000000000c2", SD = "00000000-0000-4000-8000-0000000000c3";

function fresh() {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  const box: ApiCall = { name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } };
  api.runGesture([...emptyMeshCalls(G), box]);
  const attrs = () => { const a = derivedAttributesOf(doc).get(G); if (typeof a === "string") throw new Error(a); return a; };
  const items = () => (((doc.reader.find(G, []) as Record<string, { [k: string]: { guid: string }[] }>)[MODIFIERS]?.[MODIFIER_ITEMS]) ?? []).map((x) => x.guid);
  return { doc, api, attrs, items };
}
const sharpCount = (t: { rows(d: string): number; alive(d: string, r: number): boolean; column(d: string, n: string): { [i: number]: number } }): number => { let n = 0; const s = t.column("edge", "sharp_edge"); for (let e = 0; e < t.rows("edge"); e++) if (t.alive("edge", e) && s[e]) n++; return n; };

describe("按角度平滑（平滑工单第 2 刀）", () => {
  it("方块 90° 的棱：30° 全硬、180° 全不硬；行原样不动、边上别的列不抄", () => {
    const { api, attrs } = fresh();
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    const a = attrs();
    eq(sharpCount(a.final), 12, "12 条棱都硬");
    eq(a.origin("final", "edge"), null, "来历 = null");
    assert(a.final === a.traceable, "回得到存着的那一份 = 最后那一份");
    // 存着的表没有 sharp 列也照样交出（加一列）；smooth 列不在吐出来的东西里被抄
    api.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges: [0], mark: "smooth", on: true } }]);
    const b = attrs();
    eq(sharpCount(b.final), 11, "手标 smooth 的那条不碰");
    api.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges: [1], mark: "sharp", on: true } }, { name: "modifier.set", args: { asset: G, modifier: SA, params: { angle: 180 } } }]);
    eq(sharpCount(attrs().final), 1, "180°：只剩手标 sharp 的那条");
    api.runGesture([{ name: "modifier.set", args: { asset: G, modifier: SA, params: { angle: 200 } } }]);
  });
  it("没点名的列原样交出去：同一个数组，不是抄的", () => {
    const { doc, api, attrs } = fresh();
    api.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges: [2], mark: "uv_seam", on: true } }, { name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    const a = attrs(), stored = attributeTablesOf(doc.reader, G);
    const same = (x: unknown, y: unknown): boolean => ArrayBuffer.isView(x) && ArrayBuffer.isView(y) && x.buffer === y.buffer && x.byteOffset === y.byteOffset;   // column() 每次交一个新的视图
    assert(same(a.final.column("edge", "uv_seam"), stored.column("edge", "uv_seam")), "uv_seam 是同一块内存");
    assert(same(a.final.column("edge", "point"), stored.column("edge", "point")), "边的 point 是同一块内存");
    assert(!stored.columns("edge").some((c) => c.name === "sharp_edge") && a.final.columns("edge").some((c) => c.name === "sharp_edge"), "存着的没有 sharp 列，吐出来的加了一列");
  });
  it("排在最后：先有它，再加 mirror、细分 = 都排在它前面；挪不到它后面", () => {
    const { api, items } = fresh();
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "subdivision", new_modifier: SD } }]);
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "mirror", new_modifier: MX } }]);
    eq(items().join(), [MX, SD, SA].join(), "mirror、细分、按角度平滑");
    const r1 = api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: MX } }]);
    eq(items().join(), [MX, SD, SA].join(), "mirror 挪不到最后"); void r1;
    api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: SA, before: SD } }]);
    eq(items().join(), [MX, SD, SA].join(), "它挪不到细分前面");
    api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: MX, before: SA } }]);
    eq(items().join(), [SD, MX, SA].join(), "挪到它前面照做");
  });
  it("细分之后：分出来的新边也照角度判", () => {
    const { api, attrs } = fresh();
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "subdivision", new_modifier: SD } }, { name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA, params: { angle: 0 } } }]);
    const a = attrs();
    eq(a.final.rows("edge"), 48);
    assert(sharpCount(a.final) > 24, `0°：细分之后不平的边都硬（${sharpCount(a.final)}）`);
  });
  it("应用：sharp 写进存着的表，条目拿掉", () => {
    const { doc, api, items } = fresh();
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: SA } }]);
    eq(items().length, 0);
    eq(sharpCount(attributeTablesOf(doc.reader, G)), 12);
  });
});
