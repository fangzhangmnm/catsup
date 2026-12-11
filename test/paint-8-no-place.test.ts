// test/paint-8-no-place.test.ts —— 绘制工单第 8 刀的验收：「没有位置」只有一处读法（小库 place-on-canvas），两层都兜着。
// created 2026-12-10 by Claude Fable 5.2。开发时用的测试；对照都是算出来的：
//   · 小库的问法和笨办法（有没有 NaN、鞋带公式的面积和门槛比）在随机的圈上一样。
//   · 三家（UV 系统、每一格归谁、交给显示的三角形和线）对同一张面答的一样：一列刚加出来、全写成 0、挤在一条线上、面积夹在 0 和门槛之间，都是没有位置；铺了之后都有位置。
//   · 元婴：声明了 grown: "nan" 的列，加列时已经在的行、加行时没给值的格都是 NaN；别的列照旧是默认值；撤销回到加之前。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { NO_AREA, ringHasPlace } from "../src/utilities/place-on-canvas/index.ts";
import { finalTriMeshOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import { MESH_DISPLAY_GEOMETRY } from "../src/derived-data/display-geometry/from-mesh.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";

const ROOT = gid(1) as Guid, COL = "UVMap";
const UV_SPEC = { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "nan", differ: "quiet", interpolation: "linear" } };
function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function scene(): { d: Document; api: APIRegistry } {
  let d = productDocument();
  try { texelOwnersOf(d); } catch { d = withGeometryReadings(d); }   // 建文档的地方递过读法就不再递
  const api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: UV_SPEC } },
  ] as never);
  return { d, api };
}
/** 每张活着的面的角的行号，照圈的先后。 */
function rings(d: Document): Map<number, number[]> {
  const t = attributeTablesOf(d.reader, ROOT), fc = t.column("face", "corner"), cn = t.column("corner", "next"), out = new Map<number, number[]>();
  for (let f = 0; f < t.rows("face"); f++) { if (!t.alive("face", f) || fc[f] === -1) continue; const r: number[] = []; for (let c = fc[f], cur = c; ; ) { r.push(cur); cur = cn[cur]; if (cur === c) break; } out.set(f, r); }
  return out;
}
const setUv = (api: APIRegistry, rows: number[], values: number[]): void => { api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from(rows), values: Float64Array.from(values) } }] as never); };
/** 三家各自对每张面答的「有没有位置」。 */
function threeReadings(d: Document, api: APIRegistry): { uv: Set<number>; texel: Set<number>; display: Set<number> } {
  const R = rings(d), all = [...R.keys()];
  // UV 系统：uv.snap 只动有位置的面；把有位置的面先挪开半格再问它动了哪几张太绕——问 uv.layout 默认会铺哪几张（给一个密度，然后撤销）
  const [out] = api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 8 } }] as never) as [{ placed: number[] }];
  const noPlace = new Set(out.placed);
  if (out.placed.length) d.undo();
  const uv = new Set(all.filter((f) => !noPlace.has(f)));
  // 每一格归谁：有多边形的面
  const o = texelOwnersOf(d).of(ROOT, COL)!, texel = new Set(o.polygonFaces.flat());
  // 交给显示的三角形：这一列上不是 NaN 的三角形的面
  const tm = finalTriMeshOf(d, ROOT), g = MESH_DISPLAY_GEOMETRY(attributeTablesOf(d.reader, ROOT), tm as never, {}, [COL]);
  assert(typeof g !== "string", `显示读得懂：${g}`);
  const shape = g as Exclude<typeof g, string>, arr = shape.uvs[COL].array, display = new Set<number>(), nanFaces = new Set<number>();
  for (let t = 0; t < shape.tris.count / 3; t++) {
    const six = Array.from({ length: 6 }, (_, k) => arr[6 * t + k]), f = shape.tris.face![t];
    const anyNaN = six.some((x) => Number.isNaN(x)), allNaN = six.every((x) => Number.isNaN(x));
    assert(anyNaN === allNaN, `面 ${f} 的三角形要么整个是 NaN、要么一个都不是`);
    (anyNaN ? nanFaces : display).add(f);
  }
  for (const f of display) assert(!nanFaces.has(f), `面 ${f} 整张一样`);
  return { uv, texel, display };
}
const show = (s: Set<number>): string => JSON.stringify([...s].sort((a, b) => a - b));

describe("小库 place-on-canvas", () => {
  it("随机的圈：和笨办法（有没有不是有限的数；鞋带公式的面积和门槛比）一样；不到三个角 = 没有位置", () => {
    const r = rng(8);
    let yes = 0, no = 0;
    for (let n = 0; n < 4000; n++) {
      const m = 1 + Math.floor(r() * 6), total = m + Math.floor(r() * 4), uv = new Float64Array(2 * total), corners = Array.from({ length: total }, (_, i) => i).sort(() => r() - 0.5), start = Math.floor(r() * (total - m + 1));
      const kind = r();
      for (let i = 0; i < 2 * total; i++) uv[i] = kind < 0.2 ? 3 : kind < 0.4 ? (i % 2 ? 2 : r() * 9) : kind < 0.5 ? r() * 2e-5 : r() * 40 - 5;
      if (r() < 0.2) uv[Math.floor(r() * 2 * total)] = r() < 0.5 ? NaN : Infinity;
      let slow = m >= 3, s = 0;
      for (let i = 0; i < m; i++) { const a = 2 * corners[start + i], b = 2 * corners[start + ((i + 1) % m)]; if (!Number.isFinite(uv[a]) || !Number.isFinite(uv[a + 1])) slow = false; s += uv[a] * uv[b + 1] - uv[b] * uv[a + 1]; }
      if (!(Math.abs(s) / 2 >= NO_AREA)) slow = false;
      eq(ringHasPlace(uv, corners, start, m), slow, `第 ${n} 圈`);
      slow ? yes++ : no++;
    }
    assert(yes > 500 && no > 500, `两边都走到：${yes} / ${no}`);
  });
});

describe("三家答的一样", () => {
  it("一列刚加出来 = 每一格 NaN、每张面没有位置；铺了 = 每张面有位置", () => {
    const { d, api } = scene();
    assert(Array.from(d.reader.table(ROOT, "corner")!.column(COL)).every((x) => Number.isNaN(x)), "刚加的列全是 NaN");
    let got = threeReadings(d, api);
    eq(show(got.uv), "[]"); eq(show(got.texel), "[]"); eq(show(got.display), "[]");
    api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 8 } }] as never);
    got = threeReadings(d, api);
    const all = show(new Set(rings(d).keys()));
    eq(show(got.uv), all); eq(show(got.texel), all); eq(show(got.display), all);
  });
  it("全写成 0（老文件里挤在一点上的面）、挤在一条线上、面积夹在 0 和门槛之间：没有位置；面积刚过门槛：有位置", () => {
    const { d, api } = scene();
    const R = rings(d), faces = [...R.keys()], every = [...R.values()].flat();
    setUv(api, every, every.flatMap(() => [0, 0]));
    let got = threeReadings(d, api);
    eq(show(got.uv), "[]"); eq(show(got.texel), "[]"); eq(show(got.display), "[]");
    api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 8 } }] as never);
    // 第 0 张：挤在一条斜线上；第 1 张：四个角围着 1e-10 格的平方（不到门槛）；第 2 张：围着 4e-9（过了门槛）
    const sq = (side: number): number[] => [100, 100, 100 + side, 100, 100 + side, 100 + side, 100, 100 + side];
    eq(R.get(faces[0])!.length, 4); eq(R.get(faces[1])!.length, 4); eq(R.get(faces[2])!.length, 4);
    setUv(api, R.get(faces[0])!, [1, 1, 2, 2, 3, 3, 4, 4]);
    setUv(api, R.get(faces[1])!, sq(1e-5));
    setUv(api, R.get(faces[2])!, sq(2 ** -14));
    got = threeReadings(d, api);
    const want = show(new Set(faces.filter((f) => f !== faces[0] && f !== faces[1])));
    eq(show(got.uv), want, "UV 系统"); eq(show(got.texel), want, "每一格归谁"); eq(show(got.display), want, "交给显示的三角形");
  });
  it("uv.snap 不动没有位置的面；uv.layout move 不带没点名、没有位置的面", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 8 } }] as never);
    const R = rings(d), faces = [...R.keys()], thin = [1.25, 1.25, 2.25, 2.25, 3.25, 3.25, 4.25, 4.25];
    setUv(api, R.get(faces[0])!, thin);
    const read = (): number[] => { const c = d.reader.table(ROOT, "corner")!.column(COL); return R.get(faces[0])!.flatMap((k) => [c[2 * k], c[2 * k + 1]]); };
    const [a] = api.runGesture([{ name: "uv.snap", args: { asset: ROOT, uv_map: COL } }] as never) as [{ snapped: number[] }];
    assert(!a.snapped.includes(faces[0]), "snap 没动它"); eq(JSON.stringify(read()), JSON.stringify(thin));
    const [b] = api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, existing: "move", faces: Int32Array.from([faces[1]]) } }] as never) as [{ placed: number[] }];
    assert(!b.placed.includes(faces[0]), "move 没带它"); eq(JSON.stringify(read()), JSON.stringify(thin));
  });
});

describe("元婴：一格是凭空来的，照这一列声明的「凭空」填", () => {
  it("加列：grown: nan 的列每一格 NaN；别的列照旧是默认值；撤销、重做对", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "plain", type: "generic_float", tuple_size: 2, inheritance: { merge: "first", grown: "empty", differ: "quiet", interpolation: "linear" } } } }] as never);
    const t = d.reader.table(ROOT, "corner")!;
    assert(t.end > 0 && Array.from(t.column(COL)).every((x) => Number.isNaN(x)), "写了 nan 的列");
    assert(Array.from(t.column("plain")).every((x) => x === 0), "没写 nan 的列");
    d.undo();
    assert(!d.reader.table(ROOT, "corner")!.columns().some((c) => c.name === "plain"), "撤销一步，后加的那一列不在了");
    d.undo();   // 建东西、加方块、加 UVMap 是同一步
    assert(!d.reader.has(ROOT), "再撤销一步，东西不在了");
    d.redo();
    assert(Array.from(d.reader.table(ROOT, "corner")!.column(COL)).every((x) => Number.isNaN(x)), "重做回来还是 NaN");
  });
  it("加行没给这一列的值（挤出长出新的角；点表上加一列 nan 的再加点）：新的格是 NaN", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 8 } }] as never);
    api.runGesture([{ name: "document.asset.add_attribute", args: { asset: ROOT, domain: "point", spec: { name: "weight", type: "generic_float", inheritance: { merge: "first", grown: "nan", differ: "quiet", interpolation: "linear" } } } }] as never);
    const before = d.reader.table(ROOT, "point")!.end;
    api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "point", attribute: "weight", indices: Int32Array.from({ length: before }, (_, i) => i), values: new Float64Array(before).fill(0.5) } }] as never);
    api.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }] as never);
    const P = d.reader.table(ROOT, "point")!, w = P.column("weight");
    assert(P.end > before, "真加了点");
    for (let p = 0; p < P.end; p++) if (P.alive(p)) assert(p < before ? w[p] === 0.5 : Number.isNaN(w[p]), `点 ${p}: ${w[p]}`);
  });
});
