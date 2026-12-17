// test/paint-6-texel-owners.test.ts —— 绘制工单第 6 刀的验收：派生数据「每一格归谁」、derived query「最后那一份上的落点」。
// created 2026-12-09 by Claude Fable 5.2。开发时用的测试；对照都是算出来的：
//   · 归谁：每一格拿另写的一遍笨办法比（格里撒 16 × 16 个点，有一个落在多边形里 = 这一格有人）；取样点在格里、在它的多边形上。
//   · 位置：同一张面上两个取样点在空间里的距离 × 密度 = 它们在平面上的距离（摊平不拉伸）。
//   · 落点：从一格的空间位置顺着面的法向退出去再打回来 = 打中同一张面、同一点；拿 corners、weights 在那一列上混出来的 = 那一格的取样点。
//   · 对称：镜出来的面和存着的面是同一块，一格的取样点在行号在前的那一半；细分：最后那一份的每张面回得到存着的面。
//   · 只挪了点 = 补（格子是同一个对象）；名单上「留着的」和「从头算的」两张照片一样。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { finalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { finalTriMeshOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import type { TexelOwnersOf } from "../src/derived-data/texel-owners/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";

const ROOT = gid(1), COL = "UVMap", DENSITY = 16;
const UV_SPEC = { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] };
const J = JSON.stringify;

/** 2 × 1 × 0.5 米的方块，角上一列 UV，全部写成没有位置，再照一米 16 格铺。 */
function paintedBox(): { d: Document; api: APIRegistry } {
  let d = productDocument();
  try { texelOwnersOf(d); } catch { d = withGeometryReadings(d); }   // 建文档的地方递过读法就不再递
  const api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [1.5, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 1, 0.5] } },
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: UV_SPEC } },
  ]);
  const corners = d.reader.table(ROOT, "corner")!.end;
  d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: corners }, (_, i) => i), values: new Float64Array(2 * corners).fill(NaN) } }], { label: "no place" });
  api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: DENSITY } }]);
  return { d, api };
}
const ownersOf = (d: Document): TexelOwnersOf => { const o = texelOwnersOf(d).of(ROOT as Guid, COL); assert(o !== null, "有一份"); return o!; };
/** 另写的一遍：点在不在多边形里（每条边转过的角加起来）。 */
function inside(P: ArrayLike<number>, x: number, y: number): boolean {
  let turn = 0;
  for (let i = 0, n = P.length >> 1, j = n - 1; i < n; j = i++) {
    const ax = P[2 * j] - x, ay = P[2 * j + 1] - y, bx = P[2 * i] - x, by = P[2 * i + 1] - y;
    turn += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
  }
  return Math.abs(turn) > Math.PI;
}
/** 点到多边形（含里面）有多远。 */
function distance(P: ArrayLike<number>, x: number, y: number): number {
  if (inside(P, x, y)) return 0;
  let best = Infinity;
  for (let i = 0, n = P.length >> 1, j = n - 1; i < n; j = i++) {
    const ax = P[2 * j], ay = P[2 * j + 1], dx = P[2 * i] - ax, dy = P[2 * i + 1] - ay, l = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, l > 0 ? ((x - ax) * dx + (y - ay) * dy) / l : 0));
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return best;
}
/** 归谁、取样点，拿笨办法整张比一遍。交回有人的格数。 */
function checkOwners(o: TexelOwnersOf, what: string): number {
  let owned = 0;
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
    const i = o.owner[y * o.width + x], at = o.sample(x, y), s = at ? [at.u, at.v] : null;
    let covered = -1, centre = -1;
    const polys = (k: number): Float64Array[] => o.blockFaces[k].map((f) => o.polygonOn(f)!);   // 一块的每张小面各一个
    for (let k = 0; k < o.blockFaces.length && covered < 0; k++) for (const P of polys(k)) for (let a = 0; a < 16 && covered < 0; a++) for (let b = 0; b < 16; b++) if (inside(P, x + (a + 0.5) / 16, y + (b + 0.5) / 16)) { covered = k; break; }
    for (let k = 0; k < o.blockFaces.length; k++) if (polys(k).some((P) => inside(P, x + 0.5, y + 0.5))) { centre = k; break; }
    if (covered >= 0) assert(i >= 0, `${what} (${x}, ${y})：多边形 ${covered} 盖着这一格的一部分，这一格该有人`);
    if (centre >= 0) eq(i, centre, `${what} (${x}, ${y})：中心在多边形 ${centre} 里`);
    eq(s === null, i < 0, `${what} (${x}, ${y})：有人才有取样点`);
    if (i < 0 || !s || !at) continue;
    owned++;
    assert(s[0] >= x && s[0] <= x + 1 && s[1] >= y && s[1] <= y + 1, `${what} (${x}, ${y})：取样点 ${s} 在格里`);
    assert(o.blockFaces[i].includes(at.face) && distance(o.polygonOn(at.face)!, s[0], s[1]) <= 1e-9, `${what} (${x}, ${y})：取样点 ${s} 在它那张小面的多边形上`);
    if (centre === i) eq(J(s), J([x + 0.5, y + 0.5]), `${what} (${x}, ${y})：中心在里面 = 取样点就是中心`);
  }
  return owned;
}
const area = (P: ArrayLike<number>): number => { let a = 0; for (let i = 0, n = P.length >> 1, j = n - 1; i < n; j = i++) a += P[2 * j] * P[2 * i + 1] - P[2 * i] * P[2 * j + 1]; return Math.abs(a) / 2; };
/** 这一列现在的值（最后那一份上的角的行号 → u、v）：从 corners、weights 混。 */
function uvAt(d: Document, hit: { corners: readonly number[]; weights: readonly number[] }, uv: ArrayLike<number>): [number, number] {
  return [0, 1].map((k) => hit.corners.reduce((s, c, i) => s + hit.weights[i] * uv[2 * c + k], 0)) as [number, number];
}
/** 每一格：从它的空间位置顺法向退出去 1 米再打回来。交回比过的格数。 */
function checkHits(d: Document, o: TexelOwnersOf, uvOfFinalCorner: ArrayLike<number>, what: string, tol = 1e-9): number {
  const tri = finalTriMeshOf(d, ROOT as Guid);
  assert(tri !== null && typeof tri !== "string", "三角形读得懂");
  const t = tri as Exclude<typeof tri, string | null>;
  let n = 0;
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
    const at = o.sample(x, y);
    if (at) { const { face: f, u, v } = at;
      const s = [u, v], p = o.positionOn(f, u, v);
      assert(p !== null, `${what} (${x}, ${y}) 面 ${f}：有空间位置`);
      const nx = t.normal[3 * f], ny = t.normal[3 * f + 1], nz = t.normal[3 * f + 2];
      const hit = finalSurfaceHit(d, ROOT as Guid, { origin: [p![0] + nx, p![1] + ny, p![2] + nz], dir: [-nx, -ny, -nz] });
      const centred = s[0] === x + 0.5 && s[1] === y + 0.5;
      if (hit === null && !centred) continue;   // 取样点在多边形的边上 = 空间位置在面的边上：正对着打回来，差一个尾数就擦边而过
      assert(hit !== null, `${what} (${x}, ${y}) 面 ${f}：打得中`);
      if (hit!.face !== f) continue;   // 细分之后的面不是平的，正对着的另一张面可能先挡着：只比打中自己的
      assert(Math.hypot(hit!.at[0] - p![0], hit!.at[1] - p![1], hit!.at[2] - p![2]) < 1e-9, `${what} (${x}, ${y}) 面 ${f}：落点 ${hit!.at} = 这一格的空间位置 ${p}`);
      const back = uvAt(d, hit!, uvOfFinalCorner);
      assert(Math.hypot(back[0] - s[0], back[1] - s[1]) < tol * 1e6 + 1e-6, `${what} (${x}, ${y}) 面 ${f}：落点混出来的 UV ${back} = 取样点 ${s}`);
      n++;
    }
  }
  return n;
}
const storedUv = (d: Document): Float64Array => d.reader.table(ROOT, "corner")!.column(COL) as Float64Array;
const photosAgree = (d: Document): void => { for (const p of d.derived.photos()) { eq(p.error, null, `${p.name} 拍得了`); eq(J(p.snapshot), J(p.scratch), `${p.name}：留着的 = 从头算的`); } };

describe("绘制工单第 6 刀：每一格归谁、最后那一份上的落点", () => {
  it("方块铺完：六张面六块，每块占的格数 = 它的面积；块和块之间的格没有人；笨办法整张比过", () => {
    const { d } = paintedBox(), o = ownersOf(d);
    eq(o.blockFaces.length, 6, "六块");
    eq(J(o.blockFaces.map((x) => x.length)), J([1, 1, 1, 1, 1, 1]), "每块一张面");
    const owned = checkOwners(o, "方块"), total = o.blockFaces.reduce((s, fs) => s + area(o.polygonOn(fs[0])!), 0);
    eq(owned, total, "有人的格数 = 六块的面积之和（角都在整数上）");
    eq(total, DENSITY * DENSITY * 2 * (2 * 1 + 2 * 0.5 + 1 * 0.5), "面积之和 = 表面积 × 密度²");
    assert(owned < o.width * o.height, "块和块之间有没人的格");
    assert(checkHits(d, o, storedUv(d), "方块") === owned, "每一格都打回来比过");
    photosAgree(d);
  });
  it("同一张面上两个取样点：空间里的距离 × 密度 = 平面上的距离", () => {
    const { d } = paintedBox(), o = ownersOf(d);
    for (let i = 0; i < o.blockFaces.length; i++) {
      const f = o.blockFaces[i][0], cells: [number, number][] = [];
      for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) if (o.owner[y * o.width + x] === i) cells.push([x + 0.5, y + 0.5]);
      const a = cells[0], b = cells[cells.length - 1], pa = o.positionOn(f, a[0], a[1])!, pb = o.positionOn(f, b[0], b[1])!;
      assert(Math.abs(Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) * DENSITY - Math.hypot(a[0] - b[0], a[1] - b[1])) < 1e-9, `块 ${i}`);
    }
  });
  it("带小数的 UV：边上的格归离得最近的那一块，取样点落在多边形的边上", () => {
    const { d } = paintedBox(), uv = storedUv(d), rows = Int32Array.from({ length: uv.length / 2 }, (_, i) => i);
    // 整列挪 (0.3, 0.6) 再放大 1.37 倍：角不在整数上
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: rows, values: Float64Array.from(uv, (v, i) => (v + (i % 2 ? 0.6 : 0.3)) * 1.37) } }], { label: "fractional" });
    const o = ownersOf(d), owned = checkOwners(o, "带小数"), total = o.blockFaces.reduce((s, fs) => s + area(o.polygonOn(fs[0])!), 0);
    assert(owned > total, `边上的格也有人：${owned} 格 > 面积 ${total}`);
    checkHits(d, o, storedUv(d), "带小数");
    photosAgree(d);
  });
  it("够得着 = 重叠的面积大于零（texel 的映射第 2 刀）：边躺在整数线上的不多占；往邻格蹭进去一点点就占着；只碰角的不占", () => {
    const { d } = paintedBox(), uv0 = Float64Array.from(storedUv(d)), rows = Int32Array.from({ length: uv0.length / 2 }, (_, i) => i);
    const put = (f: (k: number) => number): TexelOwnersOf => { d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: rows, values: Float64Array.from(uv0, (_, k) => f(k)) } }], { label: "uv" }); return ownersOf(d); };
    const c = d.reader.table(ROOT, "face")!.column("corner")[0], next = d.reader.table(ROOT, "corner")!.column("next"), ring = [c, next[c], next[next[c]], next[next[next[c]]]];
    /** 只留头一张面，四个角放在 pts。交回占着的格。 */
    const one = (pts: readonly (readonly [number, number])[]): string => { const o = put((k) => { const i = ring.indexOf(k >> 1); return i < 0 ? NaN : pts[i][k & 1]; }), out: string[] = []; o.owner.forEach((v, i) => { if (v >= 0) out.push(`${i % o.width},${Math.floor(i / o.width)}`); }); return out.join(" "); };
    eq(one([[1, 1], [3, 1], [3, 2], [1, 2]]), "1,1 2,1", "边躺在整数线上");
    for (const e of [1 / 512, 1 / 4096, 1e-9]) {
      eq(one([[1, 1], [3 + e, 1], [3 + e, 2], [1, 2]]), "1,1 2,1 3,1", `往右蹭进去 ${e}`);
      eq(one([[1 - e, 1], [3, 1], [3, 2], [1 - e, 2]]), "0,1 1,1 2,1", `往左蹭进去 ${e}`);
      eq(one([[1 + e, 1 + e], [3 - e, 1 + e], [3 - e, 2 - e], [1 + e, 2 - e]]), "1,1 2,1", `往里缩 ${e}`);
    }
    eq(one([[1, 2], [2, 1], [3, 2], [2, 3]]), "1,1 2,1 1,2 2,2", "斜着的方块：四个尖、四条边的中点都压在整数上，只碰一个点的格不占");
  });
  it("对称：镜出来的面和存着的面是同一块，一格的取样点在行号在前的那一半；镜出来的那一半打中，回得到存着的面", () => {
    const { d, api } = paintedBox();
    api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: gid(7), params: { axis: "x" } } }]);
    const o = ownersOf(d), tri = finalTriMeshOf(d, ROOT as Guid) as Exclude<ReturnType<typeof finalTriMeshOf>, string | null>;
    eq(o.blockFaces.length, 6, "还是六块");
    eq(J(o.blockFaces.map((x) => x.length)), J([2, 2, 2, 2, 2, 2]), "每块两张面（存着的、镜出来的）");
    checkOwners(o, "对称");
    for (let k = 0; k < o.owner.length; k++) if (o.owner[k] >= 0) eq(o.sample(k % o.width, Math.floor(k / o.width))!.face, o.blockFaces[o.owner[k]][0], "两半一样近：在前的那一半");
    for (let i = 0; i < 6; i++) {
      const [a, b] = o.blockFaces[i], P = o.polygonOn(o.blockFaces[i][0])!, u = (P[0] + P[2] + P[4]) / 3, v = (P[1] + P[3] + P[5]) / 3;
      const pa = o.positionOn(a, u, v)!, pb = o.positionOn(b, u, v)!;
      assert(Math.abs(pa[0] + pb[0]) < 1e-12 && Math.abs(pa[1] - pb[1]) < 1e-12 && Math.abs(pa[2] - pb[2]) < 1e-12, `块 ${i}：两半的位置隔着 x = 0 对着（${pa} / ${pb}）`);
      const n = [tri.normal[3 * b], tri.normal[3 * b + 1], tri.normal[3 * b + 2]];
      const hit = finalSurfaceHit(d, ROOT as Guid, { origin: [pb[0] + 0.25 * n[0], pb[1] + 0.25 * n[1], pb[2] + 0.25 * n[2]], dir: [-n[0], -n[1], -n[2]] })!;   // 退 0.25 米：退 1 米的话有一处正好站在存着的那一半的面上
      eq(hit.face, b, `块 ${i}：打中镜出来的那张面`);
      eq(hit.storedFace, a, `块 ${i}：回得到存着的面`);
    }
    photosAgree(d);
  });
  it("细分：一块 = 存着的一张面的全部小面，每一格归谁和细分之前一样；打中的面回得到存着的面", () => {
    const { d, api } = paintedBox(), before = ownersOf(d);
    api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: gid(8), params: { levels: 1 } } }]);
    const o = ownersOf(d), tri = finalTriMeshOf(d, ROOT as Guid) as Exclude<ReturnType<typeof finalTriMeshOf>, string | null>;
    eq(J(o.blockFaces.map((x) => x.length)), J([4, 4, 4, 4, 4, 4]), "还是六块，每块四张小面");
    checkOwners(o, "细分");
    eq(J(Array.from(o.owner)), J(Array.from(before.owner)), "每一格归谁和细分之前一样");
    let hits = 0;
    o.blockFaces.forEach((fs, stored) => { for (const f of fs) {
      const P = o.polygonOn(f)!, u = (P[0] + P[2] + P[4] + P[6]) / 4, v = (P[1] + P[3] + P[5] + P[7]) / 4, p = o.positionOn(f, u, v)!;
      const n = [tri.normal[3 * f], tri.normal[3 * f + 1], tri.normal[3 * f + 2]];
      const hit = finalSurfaceHit(d, ROOT as Guid, { origin: [p[0] + 0.01 * n[0], p[1] + 0.01 * n[1], p[2] + 0.01 * n[2]], dir: [-n[0], -n[1], -n[2]] })!;
      assert(hit !== null, "打得中");
      if (hit.face === f) { hits++; eq(hit.storedFace, stored, "小面回到存着的面 = 它在的那一块"); }
    } });
    assert(hits >= 20, `大多数打中的就是出发的那张面：${hits} / 24`);
    photosAgree(d);
  });
  it("两张存着的面的 uv 叠在一起 = 两块，格归在前的那一块", () => {
    const { d } = paintedBox(), uv = Float64Array.from(storedUv(d)), next = d.reader.table(ROOT, "corner")!.column("next"), fc = d.reader.table(ROOT, "face")!.column("corner");
    for (let i = 0, a = fc[0], b = fc[1]; i < 4; i++, a = next[a], b = next[b]) { uv[2 * b] = uv[2 * a]; uv[2 * b + 1] = uv[2 * a + 1]; }
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: uv.length / 2 }, (_, i) => i), values: uv } }], { label: "stacked" });
    const o = ownersOf(d);
    eq(o.blockFaces.length, 6, "六张存着的面六块"); eq(Array.from(o.owner).filter((v) => v === 1).length, 0, "叠着的格都归在前的那一块");
  });
  it("只挪了点、改了 UV = 补：还是那一份，位置跟着走；长了面 = 从头算", () => {
    const { d, api } = paintedBox(), o1 = ownersOf(d), f = o1.blockFaces[0][0], P = o1.polygonOn(o1.blockFaces[0][0])!, u = (P[0] + P[2] + P[4]) / 3, v = (P[1] + P[3] + P[5]) / 3, p1 = o1.positionOn(f, u, v)!;
    const points = Array.from({ length: d.reader.table(ROOT, "point")!.end }, (_, i) => i);
    api.runGesture([{ name: "mesh.transform_points", args: { asset: ROOT, points, matrix: [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 0] } }]);
    const o2 = ownersOf(d), p2 = o2.positionOn(f, u, v)!;
    assert(o2 === o1 && o2.owner === o1.owner, "补的：还是那一份");
    assert(Math.abs(p2[0] - p1[0] - 5) < 1e-12 && p2[1] === p1[1] && p2[2] === p1[2], `位置跟着挪了 5 米（${p1} → ${p2}）`);
    photosAgree(d);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]);
    const o3 = ownersOf(d);
    api.runGesture([{ name: "uv.snap", args: { asset: ROOT, uv_map: COL } }]);
    photosAgree(d);
    api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.2 } }]);
    const o4 = ownersOf(d);
    assert(o4 !== o3, "长了面：换了一份");
    checkOwners(o4, "倒角之后");
    const faces = d.reader.table(ROOT, "face")!.end, placed = new Set(o4.blockFaces.flat());
    const without = Array.from({ length: faces }, (_, i) => i).filter((i) => !placed.has(i));
    assert(without.length >= 1, "倒角的带没有位置：不在任何一块里");
    for (const i of without) eq(o4.positionOn(i, 1, 1), null, `面 ${i} 没有多边形`);
    photosAgree(d);
  });
  it("补 = 从头算（绘制返工工单第 12 刀）：随机挪几张面的 UV——整格、带小数、叠着、拿掉位置、撑大范围；没有修改器、mirror、细分", () => {
    let seed = 5;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (const type of [null, "mirror", "subdivision"] as const) {
      const { d, api } = paintedBox();
      if (type) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type, new_modifier: gid(7), params: type === "mirror" ? { axis: "x" } : { levels: 2 } } }]);
      const start = Float64Array.from(storedUv(d)), fc = d.reader.table(ROOT, "face")!.column("corner"), next = d.reader.table(ROOT, "corner")!.column("next");
      const first = ownersOf(d);
      let patched = 0, grown = 0, none = 0;
      for (let step = 0; step < 60; step++) {
        const indices: number[] = [], values: number[] = [], how = Math.floor(rnd() * 4), was = ownersOf(d), size = J([was.width, was.height]);
        for (let k = 0, n = 1 + Math.floor(rnd() * 2); k < n; k++) {
          const f = Math.floor(rnd() * 6), dx = how === 0 ? Math.floor(rnd() * 5) : how === 3 ? rnd() * 40 : rnd() * 5 - 2, dy = how === 0 ? Math.floor(rnd() * 5) : rnd() * 5 - 2;
          for (let i = 0, c = fc[f]; i < 4; i++, c = next[c]) if (!indices.includes(c)) { indices.push(c); values.push(how === 2 ? NaN : start[2 * c] + dx, how === 2 ? NaN : start[2 * c + 1] * (how === 1 ? 1.3 : 1) + dy); }
        }
        const before = J([...was.owner]);
        d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices, values: Float64Array.from(values) } }], { label: "uv" });
        const now = ownersOf(d);
        if (now === was && J([...now.owner]) !== before) patched++;
        if (J([now.width, now.height]) !== size) grown++;
        if (how === 2) none++;
        photosAgree(d);
      }
      assert(patched > 20 && grown > 3 && none > 5, `${type}：补过 ${patched} 次、范围变过 ${grown} 次、拿掉过位置 ${none} 次`);
      checkOwners(ownersOf(d), `${type} 走完`);
      eq(first.blockFaces.length, 6);
    }
  });
  it("撤销铺的那一步 = 一块都没有；列不在、东西不在 = null；东西删了 = 放掉", () => {
    const { d, api } = paintedBox();
    ownersOf(d);
    assert(api.undo(), "撤得了");
    const o = ownersOf(d);
    eq(J([o.width, o.height, o.blockFaces.flat().length, o.owner.length]), J([0, 0, 0, 0]), "没有位置 = 不占任何格");
    eq(o.sample(0, 0), null);
    eq(texelOwnersOf(d).of(ROOT as Guid, "NoSuchColumn"), null, "列不在");
    eq(texelOwnersOf(d).of(gid(5) as Guid, COL), null, "东西不在");
    eq(finalSurfaceHit(d, gid(5) as Guid, { origin: [0, 0, 5], dir: [0, 0, -1] }), null, "东西不在 = 没打中");
    eq(finalSurfaceHit(d, ROOT as Guid, { origin: [100, 100, 5], dir: [0, 0, -1] }), null, "打偏了");
    const tri = finalTriMeshOf(d, ROOT as Guid) as Exclude<ReturnType<typeof finalTriMeshOf>, string | null>, top = Math.max(...Array.from(tri.position).filter((_, i) => i % 3 === 2));
    const hit = finalSurfaceHit(d, ROOT as Guid, { origin: [1.25, 0.125, 5], dir: [0, 0, -3] })!;
    eq(J(hit.at), J([1.25, 0.125, top]), "从上面打下来落在顶面上（方向不用归一）");
    eq(hit.storedFace, hit.face, "没有修改器：最后那一份的面就是存着的面");
    photosAgree(d);
    api.runGesture([{ name: "document.asset.delete", args: { assets: [ROOT] } }]);
    eq(J(api.lastComments()), "[]", "删得了");
    eq(texelOwnersOf(d).of(ROOT as Guid, COL), null, "删了");
    photosAgree(d);
  });
});
