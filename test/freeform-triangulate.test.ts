// test/freeform-triangulate.test.ts —— 新的线自己的凹面切三角（src/utilities/geometry/triangulate.ts；上岸表第 54 件，第 62 件搬进几何算法小库）。
// created 2026-11-28 by Claude Fable 5.2。性质：三角形个数 = 角数 − 2、面积加起来 = 原来的面、环的边都在、没有三角形伸到面外、
//   翻完没有还能翻的对角线（再翻一遍不变）、细长条被翻掉（最小角变大）、斜着摆的面一样切。
import { describe, it, eq, assert } from "./runner.mjs";
import { delaunayFlips, triangulateRing } from "../src/utilities/geometry/triangulate.ts";
import { pointInRing, type Pt } from "../src/utilities/exact-math/vec3.ts";
import { acos, hypot } from "../src/utilities/exact-math/index.ts";
import { faceTriangles } from "../src/freeform/kernel/face-geometry.ts";
import { ringNormal, ringTriangles } from "../src/utilities/geometry/index.ts";
import type { MeshView } from "../src/freeform/kernel/edit-mesh.ts";

type Tri = [number, number, number];
const key = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
const area2 = (q: readonly Pt[], t: readonly number[]): number => (q[t[1]].x - q[t[0]].x) * (q[t[2]].y - q[t[0]].y) - (q[t[1]].y - q[t[0]].y) * (q[t[2]].x - q[t[0]].x);
const ringArea2 = (q: readonly Pt[]): number => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a.x * b.y - b.x * a.y; } return s; };
const minAngle = (q: readonly Pt[], tris: readonly Tri[]): number => {
  let m = Infinity;
  for (const t of tris) for (let i = 0; i < 3; i++) {
    const a = q[t[i]], b = q[t[(i + 1) % 3]], c = q[t[(i + 2) % 3]];
    m = Math.min(m, acos(((b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y)) / (hypot(b.x - a.x, b.y - a.y) * hypot(c.x - a.x, c.y - a.y))));
  }
  return m;
};
/** z = 0 上的环（法向 +Z）切出来的三角形。 */
function cut(q: readonly Pt[]): Tri[] {
  const P = new Float64Array(3 * q.length), out: number[] = [];
  q.forEach((p, i) => { P[3 * i] = p.x; P[3 * i + 1] = p.y; });
  const t = triangulateRing(P, q.length, [0, 0, 1], out), tris: Tri[] = [];
  for (let i = 0; i < t; i++) tris.push([out[3 * i], out[3 * i + 1], out[3 * i + 2]]);
  return tris;
}
/** 共同的性质。 */
function check(q: readonly Pt[], tris: readonly Tri[], what: string): void {
  eq(tris.length, q.length - 2, `${what}：三角形个数`);
  const A = tris.reduce((s, t) => s + Math.abs(area2(q, t)), 0);
  assert(Math.abs(A - Math.abs(ringArea2(q))) < 1e-9, `${what}：面积加起来 = 原来的面（${A} / ${ringArea2(q)}）`);
  const edges = new Set<string>();
  for (const t of tris) for (let i = 0; i < 3; i++) edges.add(key(t[i], t[(i + 1) % 3]));
  for (let i = 0; i < q.length; i++) assert(edges.has(key(i, (i + 1) % q.length)), `${what}：环的边 ${i} 在`);
  for (const t of tris) {
    const c = { x: (q[t[0]].x + q[t[1]].x + q[t[2]].x) / 3, y: (q[t[0]].y + q[t[1]].y + q[t[2]].y) / 3 };
    assert(pointInRing(c, q), `${what}：三角形 ${t.join(",")} 的中心在面里`);
  }
}

const L: Pt[] = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 }];
const COMB: Pt[] = [{ x: 0, y: 0 }, { x: 7, y: 0 }, { x: 7, y: 3 }, { x: 6, y: 3 }, { x: 6, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 3 }, { x: 4, y: 3 }, { x: 4, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }, { x: 2, y: 3 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 }];
const STAR: Pt[] = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 1 : 2.5, a = i * 36; const c = [1, 0.8090169943749475, 0.30901699437494745, -0.30901699437494745, -0.8090169943749475, -1, -0.8090169943749475, -0.30901699437494745, 0.30901699437494745, 0.8090169943749475][a / 36], s = [0, 0.5877852522924731, 0.9510565162951535, 0.9510565162951535, 0.5877852522924731, 0, -0.5877852522924731, -0.9510565162951535, -0.9510565162951535, -0.5877852522924731][a / 36]; return { x: r * c, y: r * s }; });

describe("新的线的凹面切三角（耳切 + 翻边）", () => {
  it("L 形、梳子、五角星：个数、面积、环的边、不出面", () => {
    check(L, cut(L), "L 形");
    check(COMB, cut(COMB), "梳子");
    check(STAR, cut(STAR), "五角星");
  });
  it("环反着绕一样切得出来（绕向归叫的人摆）", () => {
    const R = [...L].reverse();
    check(R, cut(R), "反着绕的 L 形");
  });
  it("切完没有还能翻的对角线：拿结果再翻一遍不变", () => {
    for (const q of [L, COMB, STAR]) {
      const t = cut(q), ring = new Set<string>(q.map((_, i) => key(i, (i + 1) % q.length)));
      eq(JSON.stringify(delaunayFlips(q, t, ring)), JSON.stringify(t));
    }
  });
  it("翻边把细长条翻掉：10 × 1 的长条、底边 9 个中间点，从扇形起步，最小角变大、个数和面积不变", () => {
    const q: Pt[] = [{ x: 0, y: 1 }, { x: 0, y: 0 }];
    for (let i = 1; i <= 9; i++) q.push({ x: i, y: 0 });
    q.push({ x: 10, y: 0 }, { x: 10, y: 1 });
    const fan: Tri[] = Array.from({ length: q.length - 2 }, (_, i) => [0, i + 1, i + 2] as Tri);
    const ring = new Set<string>(q.map((_, i) => key(i, (i + 1) % q.length)));
    const t = delaunayFlips(q, fan, ring);
    eq(t.length, fan.length);
    assert(t.every((x) => area2(q, x) > 0), "绕向不变");
    assert(minAngle(q, t) > minAngle(q, fan) + 1e-6, `最小角 ${minAngle(q, fan)} → ${minAngle(q, t)}`);
    for (const k of ring) assert(t.some((x) => [0, 1, 2].some((i) => key(x[i], x[(i + 1) % 3]) === k)), `约束边 ${k} 在`);
  });
  it("斜着摆的面：L 形放到平面 x + y + z = 1 上，三角形个数和面积对", () => {
    // 平面里的一组正交基（没归一也行：只看个数和三维面积）
    const s3 = Math.sqrt(3), s2 = Math.sqrt(2), s6 = Math.sqrt(6);
    const n = [1 / s3, 1 / s3, 1 / s3], u = [1 / s2, -1 / s2, 0], v = [1 / s6, 1 / s6, -2 / s6];
    const P = new Float64Array(3 * L.length), out: number[] = [];
    L.forEach((p, i) => { for (let k = 0; k < 3; k++) P[3 * i + k] = n[k] / s3 + p.x * u[k] + p.y * v[k]; });
    const t = triangulateRing(P, L.length, n, out);
    eq(t, L.length - 2);
    let A = 0;
    for (let i = 0; i < t; i++) {
      const a = 3 * out[3 * i], b = 3 * out[3 * i + 1], c = 3 * out[3 * i + 2];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      A += hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    assert(Math.abs(A - 5) < 1e-9, `面积 ${A}（L 形 = 5）`);
  });
  it("从面几何的入口走：凹的面（L 形、反着绕的 L 形）切出 4 个三角形，每个都和这张面同一侧", () => {
    for (const ring of [L, [...L].reverse()]) {
      // 只有面几何用到的三样读法的假底座
      const view = { faceAlive: () => true, ringPointsInto: (_f: number, out: Int32Array) => { for (let i = 0; i < ring.length && i < out.length; i++) out[i] = i; return ring.length; },
        pointsAt: (ids: ArrayLike<number>, out: Float64Array) => { for (let i = 0; i < ids.length; i++) { out[3 * i] = ring[ids[i]].x; out[3 * i + 1] = ring[ids[i]].y; out[3 * i + 2] = 0; } } } as unknown as MeshView;
      const out: number[] = [], nrm = new Float64Array(3);
      const t = faceTriangles(view, 0, out, nrm);
      eq(t, 4);
      const side = Math.sign(ringArea2(ring));
      eq(nrm[2], side);
      let A = 0;
      for (let i = 0; i < t; i++) { const a2 = area2(ring, [out[3 * i], out[3 * i + 1], out[3 * i + 2]]); assert(Math.sign(a2) === side, `三角形 ${i} 朝向反了`); A += Math.abs(a2); }
      assert(Math.abs(A - 10) < 1e-9, `面积 ${A / 2}`);
    }
  });
  it("不到三个角 = 0", () => { eq(triangulateRing(new Float64Array(6), 2, [0, 0, 1], []), 0); });
  it("小库的口吃普通数组（上岸表第 62 件）：法向、三角形、凸的扇出去、面积是零 = 0 0 0 和 0 个", () => {
    const sq = [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0];   // 普通的 number[]，不是表
    eq(JSON.stringify(ringNormal(sq, 4)), "[0,0,1]");
    eq(JSON.stringify(ringNormal([...sq.slice(9), ...sq.slice(6, 9), ...sq.slice(3, 6), ...sq.slice(0, 3)], 4)), "[0,0,-1]");
    const out: number[] = [], nrm = new Float64Array(3);
    eq(ringTriangles(sq, 4, out, nrm), 2);
    eq(out.join(","), "0,1,2,0,2,3"); eq(nrm[2], 1);
    eq(JSON.stringify(ringNormal([0, 0, 0, 1, 0, 0, 2, 0, 0], 3)), "[0,0,0]");
    nrm[2] = 9; eq(ringTriangles([0, 0, 0, 1, 0, 0, 2, 0, 0], 3, out, nrm), 0); eq(nrm[2], 0);
    eq(JSON.stringify(ringNormal(sq, 2)), "[0,0,0]"); eq(ringTriangles(sq, 2, out), 0);
  });
  it("从面几何的入口走：角数比草稿大的面（草稿换成更大的一块）切出来 = 直接问小库（第 62 件验的时候错过一次：先取草稿、后读点）", () => {
    const m = 40, ring: Pt[] = Array.from({ length: m }, (_, i) => ({ x: i < 20 ? i : 39 - i, y: i < 20 ? (i % 2 ? 1 : 0) : 5 }));   // 锯齿底边 + 平的顶边，凹的
    const view = { faceAlive: () => true, ringPointsInto: (_f: number, o: Int32Array) => { for (let i = 0; i < m && i < o.length; i++) o[i] = i; return m; },
      pointsAt: (ids: ArrayLike<number>, o: Float64Array) => { for (let i = 0; i < ids.length; i++) { o[3 * i] = ring[ids[i]].x; o[3 * i + 1] = ring[ids[i]].y; o[3 * i + 2] = 0; } } } as unknown as MeshView;
    const P = new Float64Array(3 * m); ring.forEach((p, i) => { P[3 * i] = p.x; P[3 * i + 1] = p.y; });
    const a: number[] = [], b: number[] = [];
    const ta = faceTriangles(view, 0, a), tb = ringTriangles(P, m, b);
    eq(tb, m - 2); eq(ta, tb); eq(a.join(","), b.join(","));
  });
});
