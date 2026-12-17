// test/paint-12-correct-face-attributes.test.ts —— 绘制工单第 12 刀：挪 point 时 corner 上的值跟不跟位置走（命令的参数 correctFaceAttributes），从 API 这一层走（照产品的登记）。
// created 2026-12-10 by Claude Fable 5.2。开发时用的，不进常驻的三样。
// 核的（都是算出来的对照，不抄期望值）：corner 上一个 linear 的 attribute（UVMap），值 = 这个 corner 的 point 的位置的一个仿射函数（整份几何同一个函数，所以跨 face 连着）。
//   · 环切带滑动、内插（默认开）：做完每个 corner 还等于它的 point 现在的位置的那个函数，没有 NaN；关掉 = 值留在 corner 上（滑过的对不上；内插的那一圈 face 是 NaN，同这一刀之前）。
//   · 内插带深度：抬起来的 point 沿法向投回原来那张 face 再取。厚度是 0 只抬高：值是有限的数（uv 上没有面积，由 place-on-canvas 读成没有位置）。
//   · 挪一个 point（默认关 = 值不动；开）：新位置在平面上的 face 取新位置的值，离开了平面的 face 沿法向投回去取。
//   · 新位置在自己那张 face 外面：取值一样的 corner 的那张包含它的 face（第 2 句）；一张都不包含 = 最近的那一点（第 3 句）。
//   · 拖到退化再拖回来：另起一条命令、开着修正 = 回得来；关着 = 回不来。
//   · nearest 的 attribute 一格不动。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { attributeTablesOf, type AttributeTables } from "../src/utilities/attribute-tables/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";

const G = "00000000-0000-4000-8000-0000000000a1";
const UV = { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] };
const TAG = { name: "tag", type: "generic_int", inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "nearest" } };
/** 位置（表里存的数）→ UV：一个仿射的函数。 */
const uvAt = (x: number, y: number, z: number): [number, number] => [10 * x + 3 * y - 2 * z + 5e6, -4 * x + 7 * y + 6 * z + 1e6];
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3;

function fresh(kind: "box" | "plane") {
  let stamp = 0;
  const doc = withGeometryReadings(createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++stamp}`, now: () => `t${stamp}` }, unstamped: STANDARD_UNSTAMPED, devChecks: true,
    registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registrationWith(modifierClipPlanes), MODIFIERS_REGISTRATION] }));
  const api = new APIRegistry(doc, PRODUCT_API_MODULES);
  const run = (calls: readonly ApiCall[]) => { api.runGesture(calls); };
  run([...emptyMeshCalls(G), { name: "mesh.add_primitive", args: { asset: G, kind, frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, kind === "box" ? 2 : 0] } }]);
  const t = () => attributeTablesOf(doc.reader, G);
  return { doc, run, t, paint };
  /** 现在每个 corner 写上它的 point 的位置的那个函数（加 attribute）。几刀之后再叫 = 先切好拓扑、再上值。 */
  function paint(): void {
    const s = t(), n = s.rows("corner"), cp = s.column("corner", "point"), pos = s.column("point", "position"), uv: number[] = [], tag: number[] = [];
    for (let c = 0; c < n; c++) { const p = cp[c]; uv.push(...uvAt(pos[3 * p], pos[3 * p + 1], pos[3 * p + 2])); tag.push(100 + c); }
    run([{ name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: UV, values: uv } },
      { name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: TAG, values: tag } }]);
  }
}
const alive = (t: AttributeTables, d: string): number[] => { const out: number[] = []; for (let r = 0; r < t.rows(d); r++) if (t.alive(d, r)) out.push(r); return out; };
const posOf = (t: AttributeTables, p: number): [number, number, number] => { const pos = t.column("point", "position"); return [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]]; };
const uvOf = (t: AttributeTables, c: number): [number, number] => { const uv = t.column("corner", "UVMap"); return [uv[2 * c], uv[2 * c + 1]]; };
const isAt = (uv: readonly [number, number], at: readonly [number, number, number]): boolean => { const [u, v] = uvAt(at[0], at[1], at[2]); return near(uv[0], u) && near(uv[1], v); };
/** 每个活着的 corner：[等于它的 point 现在的位置的那个函数的个数, 对不上的个数, NaN 的个数]。 */
function tally(t: AttributeTables): [number, number, number] {
  const cp = t.column("corner", "point");
  let ok = 0, off = 0, nan = 0;
  for (const c of alive(t, "corner")) { const uv = uvOf(t, c); if (uv[0] !== uv[0] || uv[1] !== uv[1]) nan++; else if (isAt(uv, posOf(t, cp[c]))) ok++; else off++; }
  return [ok, off, nan];
}
const cornersOf = (t: AttributeTables, p: number): number[] => { const cp = t.column("corner", "point"); return alive(t, "corner").filter((c) => cp[c] === p); };
function ringPoints(t: AttributeTables, f: number): number[] {
  const fc = t.column("face", "corner"), cn = t.column("corner", "next"), cp = t.column("corner", "point"), out: number[] = [];
  for (let c = fc[f]; ; ) { out.push(cp[c]); c = cn[c]; if (c === fc[f]) break; }
  return out;
}
/** 这个 corner 在哪张 face 上（照每张 face 的一圈找）。 */
function faceOf(t: AttributeTables, corner: number): number {
  const fc = t.column("face", "corner"), cn = t.column("corner", "next");
  for (const f of alive(t, "face")) for (let c = fc[f]; ; ) { if (c === corner) return f; c = cn[c]; if (c === fc[f]) break; }
  throw new Error(`corner ${corner} is on no face`);
}
/** 表里存的数 → 米。 */
const M = 1e-6;

describe("绘制工单第 12 刀：correctFaceAttributes", () => {
  it("环切带滑动：默认开 = 每个 corner 还等于它的 point 的位置的那个函数；关掉 = 值留在 corner 上", () => {
    const on = fresh("box"); on.paint();
    on.run([{ name: "mesh.loop_cut", args: { asset: G, edge: 0, cuts: 2, factor: 0.4 } }]);
    const [ok, off, nan] = tally(on.t());
    eq(JSON.stringify([off, nan]), "[0,0]", `开着：没有对不上的、没有 NaN（对得上 ${ok} 个）`);
    assert(ok > 24, "corner 多了");

    const offRun = fresh("box"); offRun.paint();
    offRun.run([{ name: "mesh.loop_cut", args: { asset: G, edge: 0, cuts: 2, factor: 0.4, correct_face_attributes: false } }]);
    const still = fresh("box"); still.paint();
    still.run([{ name: "mesh.loop_cut", args: { asset: G, edge: 0, cuts: 2 } }]);
    assert(tally(offRun.t())[1] > 0, "关着：滑过的 point 上的 corner 对不上位置");
    eq(Array.from(offRun.t().column("corner", "UVMap")).join(" "), Array.from(still.t().column("corner", "UVMap")).join(" "), "关着：值和不滑的那一次一格不差（值留在 corner 上）");
    eq(Array.from(on.t().column("corner", "tag")).join(" "), Array.from(still.t().column("corner", "tag")).join(" "), "nearest 的 attribute 开着关着一样");
  });

  it("内插：默认开 = 内插的那一圈 face 有值、每个 corner 对得上位置；关掉 = 那一圈是 NaN", () => {
    for (const individual of [false, true]) {
      const on = fresh("box"); on.paint();
      on.run([{ name: "mesh.inset_faces", args: { asset: G, faces: [0], distance: 0.3, individual } }]);
      const [ok, off, nan] = tally(on.t());
      eq(JSON.stringify([off, nan]), "[0,0]", `开着（individual = ${individual}）：没有对不上的、没有 NaN（对得上 ${ok} 个）`);
      eq(ok, 24 + 16, "多了四张 face 的 corner");
      const offRun = fresh("box"); offRun.paint();
      offRun.run([{ name: "mesh.inset_faces", args: { asset: G, faces: [0], distance: 0.3, individual, correct_face_attributes: false } }]);
      eq(tally(offRun.t())[2], 16, `关着（individual = ${individual}）：内插的那一圈 face 的 corner 是 NaN`);
    }
  });

  it("内插带深度：抬起来的 point 沿法向投回原来那张 face 再取；厚度是 0 只抬高 = 有限的数", () => {
    const a = fresh("box"); a.paint();
    const before = a.t(), ring = ringPoints(before, 0), k = [0, 1, 2].find((i) => ring.every((p) => posOf(before, p)[i] === posOf(before, ring[0])[i]))!, plane = posOf(before, ring[0])[k];
    a.run([{ name: "mesh.inset_faces", args: { asset: G, faces: [0], distance: 0.3, depth: 0.2 } }]);
    const t = a.t(), cp = t.column("corner", "point");
    let lifted = 0;
    for (const c of alive(t, "corner")) {
      const uv = uvOf(t, c), at = posOf(t, cp[c]), back: [number, number, number] = [at[0], at[1], at[2]];
      back[k] = plane;
      assert(uv[0] === uv[0] && uv[1] === uv[1], `corner ${c} 有值`);
      if (isAt(uv, at)) continue;
      assert(isAt(uv, back), `corner ${c} 的值 = 它的 point 投回原来那张 face 的位置的那个函数`);
      lifted++;
    }
    assert(lifted > 0, "有抬起来的 point");
    const b = fresh("box"); b.paint();
    b.run([{ name: "mesh.inset_faces", args: { asset: G, faces: [0], distance: 0, depth: 0.2 } }]);
    eq(tally(b.t())[2], 0, "厚度是 0 只抬高：没有 NaN");
  });

  it("挪一个 point：默认关 = 值不动；开 = 还在平面上的 face 取新位置的值，离开平面的 face 投回去取", () => {
    const a = fresh("box"); a.paint();
    const t0 = a.t(), p = 0, was = posOf(t0, p), photo = Array.from(t0.column("corner", "UVMap")).join(" ");
    // 沿着这个 point 上的一条 edge 往邻居走 0.3 米
    const ep = t0.column("edge", "point"), e = alive(t0, "edge").find((x) => ep[2 * x] === p || ep[2 * x + 1] === p)!, q = ep[2 * e] === p ? ep[2 * e + 1] : ep[2 * e], to = posOf(t0, q);
    const len = Math.hypot(to[0] - was[0], to[1] - was[1], to[2] - was[2]), d = (i: number) => ((to[i] - was[i]) / len) * 0.3, step: [number, number, number] = [d(0), d(1), d(2)];
    a.run([{ name: "mesh.transform", args: { asset: G, points: [p], transform: { translation: step } } }]);
    eq(Array.from(a.t().column("corner", "UVMap")).join(" "), photo, "默认关：值一格不动");
    const b = fresh("box"); b.paint();
    b.run([{ name: "mesh.transform", args: { asset: G, points: [p], transform: { translation: step }, correct_face_attributes: true } }]);
    const t = b.t(), now = posOf(t, p);
    let moved = 0, kept = 0;
    for (const c of cornersOf(t, p)) {
      // 这张 face 的平面（方块的 face 和坐标面平行）：别的三个 point 都不变的那个坐标
      const others = ringPoints(t, faceOf(t, c)).filter((x) => x !== p), k = [0, 1, 2].find((i) => others.every((x) => posOf(t, x)[i] === posOf(t, others[0])[i]))!;
      const back: [number, number, number] = [now[0], now[1], now[2]];
      back[k] = posOf(t, others[0])[k];
      assert(isAt(uvOf(t, c), back), `corner ${c}：值 = 新位置沿法向投回这张 face 的那一点的那个函数`);
      if (back[k] === now[k]) moved++; else kept++;
    }
    eq(JSON.stringify([moved, kept]), "[2,1]", "两张 face 还在平面上（值跟着走），一张离开了平面（投回去 = 原来的位置）");
    eq(tally(t)[2], 0, "没有 NaN");
    // 别的 point 上的 corner 一格不动
    const cp = t.column("corner", "point"), uv0 = t0.column("corner", "UVMap"), uv1 = t.column("corner", "UVMap");
    for (const c of alive(t, "corner")) if (cp[c] !== p) assert(uv0[2 * c] === uv1[2 * c] && uv0[2 * c + 1] === uv1[2 * c + 1], `corner ${c} 不在挪过的 point 上，值不动`);
    eq(Array.from(t.column("corner", "tag")).join(" "), Array.from(t0.column("corner", "tag")).join(" "), "nearest 的 attribute 一格不动");
  });

  /** 一块平面切成 2 × 2：交回正中间的 point、它的一个邻居。 */
  function grid() {
    const g = fresh("plane");
    const e0 = alive(g.t(), "edge")[0];
    g.run([{ name: "mesh.loop_cut", args: { asset: G, edge: e0 } }]);
    // 第二刀切和第一刀垂直的那一圈：找一条和第一刀起头的那条 edge 垂直的 edge
    const t1 = g.t(), ep = t1.column("edge", "point"), dir = (e: number) => { const a = posOf(t1, ep[2 * e]), b = posOf(t1, ep[2 * e + 1]); return [b[0] - a[0], b[1] - a[1]]; };
    const d0 = dir(e0), cross = alive(t1, "edge").find((e) => { const d = dir(e); return Math.abs(d[0] * d0[0] + d[1] * d0[1]) < 1; })!;
    g.run([{ name: "mesh.loop_cut", args: { asset: G, edge: cross } }]);
    const t = g.t();
    eq(alive(t, "face").length, 4, "切成了四张 face");
    const mid = alive(t, "point").find((p) => cornersOf(t, p).length === 4)!;
    const ep2 = t.column("edge", "point"), e = alive(t, "edge").find((x) => ep2[2 * x] === mid || ep2[2 * x + 1] === mid)!, nb = ep2[2 * e] === mid ? ep2[2 * e + 1] : ep2[2 * e];
    g.paint();
    return { ...g, mid, nb };
  }
  const meters = (at: readonly number[]): number[] => at.map((x) => x * M);

  it("新位置在自己那张 face 外面：取值一样的 corner 的那张包含它的 face（第 2 句）", () => {
    const g = grid(), t0 = g.t(), m0 = posOf(t0, g.mid), n0 = posOf(t0, g.nb);
    // 往邻居那边走四分之一：正中间的 point 上四个 corner，两张 face 包含新位置（在它们共着的 edge 上），另两张不包含
    const to = [0, 1, 2].map((i) => m0[i] + 0.25 * (n0[i] - m0[i]));
    g.run([{ name: "mesh.move_points", args: { asset: G, points: [g.mid], new_positions: meters(to), correct_face_attributes: true } }]);
    const [ok, off, nan] = tally(g.t());
    eq(JSON.stringify([off, nan]), "[0,0]", `四个 corner 都等于新位置的那个函数（对得上 ${ok} 个）`);
  });

  it("一张都不包含：最近的那一点（第 3 句）", () => {
    const a = fresh("plane"); a.paint();
    const t0 = a.t(), p = alive(t0, "point")[0], was = posOf(t0, p), ring = ringPoints(t0, alive(t0, "face")[0]);
    // 这个 point 沿一条 edge 的方向往外走 0.5 米、再顺着另一条 edge 往里走 0.5 米：落在 face 外面，最近的那一点在另一条 edge 上
    const i = ring.indexOf(p), prev = posOf(t0, ring[(i + ring.length - 1) % ring.length]), next = posOf(t0, ring[(i + 1) % ring.length]);
    const unit = (to: readonly number[]) => { const d = [0, 1, 2].map((k) => to[k] - was[k]), l = Math.hypot(d[0], d[1], d[2]); return d.map((x) => x / l); };
    const out = unit(prev).map((x) => -x), along = unit(next);
    const to = [0, 1, 2].map((k) => was[k] + (0.5 * out[k] + 0.5 * along[k]) / M), nearest = [0, 1, 2].map((k) => was[k] + (0.5 * along[k]) / M) as [number, number, number];
    a.run([{ name: "mesh.move_points", args: { asset: G, points: [p], new_positions: meters(to), correct_face_attributes: true } }]);
    const t = a.t(), [c] = cornersOf(t, p);
    assert(isAt(uvOf(t, c), nearest), "值 = face 上离新位置最近的那一点的那个函数");
  });

  it("拖到退化再拖回来：另起一条命令、开着修正 = 回得来；关着 = 回不来", () => {
    for (const second of [true, false]) {
      const g = grid(), t0 = g.t(), m0 = posOf(t0, g.mid), n0 = posOf(t0, g.nb);
      g.run([{ name: "mesh.move_points", args: { asset: G, points: [g.mid], new_positions: meters(n0), correct_face_attributes: true } }]);   // 正中间的 point 拖到邻居上：两张 face 塌成三角形
      const t1 = g.t();
      for (const c of cornersOf(t1, g.mid)) assert(isAt(uvOf(t1, c), n0), `拖到邻居上：corner ${c} 的值 = 邻居的位置的那个函数`);
      g.run([{ name: "mesh.move_points", args: { asset: G, points: [g.mid], new_positions: meters(m0), correct_face_attributes: second } }]);
      const [, off, nan] = tally(g.t());
      eq(nan, 0, "没有 NaN");
      if (second) eq(off, 0, "开着修正拖回来：四个 corner 都回到原来的值");
      else eq(off, 4, "关着修正拖回来：四个 corner 留着邻居的值");
    }
  });

  it("撤销：修正写的值跟着这一步一起撤", () => {
    const a = fresh("box"); a.paint();
    const photo = Array.from(a.t().column("corner", "UVMap")).join(" ");
    a.run([{ name: "mesh.inset_faces", args: { asset: G, faces: [0], distance: 0.3 } }]);
    a.doc.undo();
    eq(Array.from(a.t().column("corner", "UVMap")).filter((_, i) => a.t().alive("corner", i >> 1)).join(" "), photo, "撤销之后和开头一样");
    eq(a.doc.checkRules().length, 0, "规矩都过");
  });
});
