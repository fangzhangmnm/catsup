// experiments/20261221-planar-brep-acceptance/triangulation.ts —— BRep 工单第 11 刀（带洞的切面）和第 12 刀里「直线和覆盖的相交区间」的验收测试。
// created 2026-12-21 by Claude Fable 5.2。开发用，不在常驻的那一套里（user 2026-12-21：额外的验证都是暂时的）。单跑：node experiments/20261221-planar-brep-acceptance/run.mjs
// 和施工的会话写的那一份互不相干；依据 = 设计清单 ai-docs/20261221-planar-brep-reading-contract.md 第 1、2 节。
// 查法（都不靠被测的函数自己的检查）：
//   ① 面积：每个三角形的叉积（整数，精确）加起来 = 外圈减洞的向量面积，逐位相等；每个三角形和法向同向。
//   ② 覆盖：在平面上撒半格点，「在区域里（照圈数奇偶）」⇔「正好落在一个三角形里面」。
//   ③ 个数 = 角数 + 2 × 洞数 − 2；每个角都被某个三角形用到（桥两侧、缝的两次经过各算各的）。
import { assert, describe, eq, it } from "../../test/runner.mjs";
import { lineTriangleIntervals, planarFaceTriangles } from "../../src/utilities/geometry/index.ts";

type P2 = readonly [number, number];
type Ring = readonly P2[];
/** 平面上的整数坐标 → 三维的整数格：o + x·u + y·v（u、v 不用正交）。 */
interface Embed { readonly o: readonly [number, number, number]; readonly u: readonly [number, number, number]; readonly v: readonly [number, number, number] }
const FLAT: Embed = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] };
const EMBEDS: readonly (readonly [string, Embed])[] = [
  ["平放", FLAT],
  ["斜面 (1,1,0)×(0,1,1)", { o: [7, -3, 11], u: [1, 1, 0], v: [0, 1, 1] }],
  ["斜面 (3,0,4)×(0,5,0)", { o: [-1000, 2000, 500], u: [3, 0, 4], v: [0, 5, 0] }],
  ["斜面 (2,3,6)×(-3,2,0)", { o: [1, 2, 3], u: [2, 3, 6], v: [-3, 2, 0] }],
  ["远处（贴着 2^52）", { o: [2 ** 52 - 5000, -(2 ** 52) + 100, 2 ** 51], u: [1, 0, 0], v: [0, 0, 1] }],
  ["翻过来（法向朝下）", { o: [0, 0, 0], u: [0, 1, 0], v: [1, 0, 0] }],
];
const at = (e: Embed, [x, y]: P2): [number, number, number] => [e.o[0] + x * e.u[0] + y * e.v[0], e.o[1] + x * e.u[1] + y * e.v[1], e.o[2] + x * e.u[2] + y * e.v[2]];

type V3 = [bigint, bigint, bigint];
const big = (p: readonly number[]): V3 => [BigInt(p[0]), BigInt(p[1]), BigInt(p[2])];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): bigint => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const orient = (a: P2, b: P2, c: P2): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/** 照圈数奇偶：点（两倍坐标是奇数，不会落在整数的顶点的高度上）在不在区域里。 */
function inRegion(rings: readonly Ring[], x2: number, y2: number): boolean {
  let inside = false;
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], ay = 2 * a[1], by = 2 * b[1];
    if ((ay > y2) === (by > y2)) continue;
    // 交点的 x（两倍坐标）和 x2 比：(ax + (y2 − ay)(bx − ax)/(by − ay)) > x2，两边乘 (by − ay) 的符号
    const lhs = (2 * a[0] - x2) * (by - ay) + (y2 - ay) * (2 * b[0] - 2 * a[0]);
    if ((lhs > 0) === (by > ay)) inside = !inside;
  }
  return inside;
}

interface Cut { readonly count: number; readonly tris: readonly (readonly [number, number, number])[]; readonly flat: readonly P2[] }
/** 切一张面，照 ①②③ 查；交回切出来的三角形（平面上的坐标照角的下标取）。 */
function cutAndCheck(name: string, rings: readonly Ring[], e: Embed, rnd: () => number): Cut {
  const flat = rings.flat(), m = flat.length, holes: number[] = [];
  for (let i = 1, start = rings[0].length; i < rings.length; start += rings[i].length, i++) holes.push(start);
  const P = flat.flatMap((p) => at(e, p));
  const plane = [...at(e, [0, 0]), ...at(e, [1, 0]), ...at(e, [0, 1])];
  const want = m + 2 * holes.length - 2, out = new Int32Array(3 * want), normal = new Float64Array(3);
  const count = planarFaceTriangles(P, m, holes, plane, 0, out, normal);
  eq(count, want, `${name}：三角形个数 = 角数 + 2 × 洞数 − 2`);
  const tris: [number, number, number][] = [];
  for (let i = 0; i < count; i++) tris.push([out[3 * i], out[3 * i + 1], out[3 * i + 2]]);
  // ③
  const used = new Set(tris.flat());
  for (let i = 0; i < m; i++) assert(used.has(i), `${name}：角 ${i} 没有被任何三角形用到`);
  for (const i of used) assert(i >= 0 && i < m, `${name}：下标 ${i} 越界`);
  // ① 向量面积（两倍），精确
  let region: V3 = [0n, 0n, 0n];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) region = add(region, cross(big(at(e, ring[i])), big(at(e, ring[(i + 1) % ring.length]))));
  let sum: V3 = [0n, 0n, 0n];
  for (const [a, b, c] of tris) {
    const A = big(P.slice(3 * a, 3 * a + 3)), n = cross(sub(big(P.slice(3 * b, 3 * b + 3)), A), sub(big(P.slice(3 * c, 3 * c + 3)), A));
    assert(dot(n, region) > 0n, `${name}：三角形 ${a},${b},${c} 是退化的或者朝反了`);
    sum = add(sum, n);
  }
  assert(sum[0] === region[0] && sum[1] === region[1] && sum[2] === region[2], `${name}：三角形的面积加起来 ${sum} ≠ 外圈减洞 ${region}`);
  const nb: V3 = [BigInt(Math.round(normal[0] * 1e6)), BigInt(Math.round(normal[1] * 1e6)), BigInt(Math.round(normal[2] * 1e6))];
  assert(dot(nb, region) > 0n, `${name}：交回的法向不随外圈的绕向`);
  assert(Math.abs(Math.hypot(normal[0], normal[1], normal[2]) - 1) < 1e-12, `${name}：法向不是单位长`);
  // ② 撒点
  const xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]);
  const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
  for (let k = 0; k < 400; k++) {
    const x2 = 2 * (x0 + Math.floor(rnd() * (x1 - x0))) + 1, y2 = 2 * (y0 + Math.floor(rnd() * (y1 - y0))) + 1, q: P2 = [x2 / 2, y2 / 2];
    let inside = 0, onEdge = false;
    for (const [a, b, c] of tris) {
      const s1 = orient(flat[a], flat[b], q), s2 = orient(flat[b], flat[c], q), s3 = orient(flat[c], flat[a], q);
      if (s1 === 0 || s2 === 0 || s3 === 0) { if (s1 * s2 >= 0 && s2 * s3 >= 0 && s1 * s3 >= 0) onEdge = true; continue; }
      if (s1 === s2 && s2 === s3) inside++;
    }
    if (onEdge) continue;
    eq(inside, inRegion(rings, x2, y2) ? 1 : 0, `${name}：点 (${q}) 被几个三角形盖着`);
  }
  return { count, tris, flat };
}
function rng(seed: number): () => number { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const reversed = (r: Ring): P2[] => [...r].reverse();
const scaled = (rings: readonly Ring[], k: number): P2[][] => rings.map((r) => r.map(([x, y]) => [x * k, y * k] as P2));

/** 手写的几种拓扑（外圈逆时针，洞顺时针）。 */
const CASES: readonly (readonly [string, readonly Ring[]])[] = [
  ["墙开一扇窗", [rect(0, 0, 4, 4), reversed(rect(1, 1, 3, 3))]],
  ["两扇窗", [rect(0, 0, 9, 4), reversed(rect(1, 1, 3, 3)), reversed(rect(5, 1, 8, 3))]],
  ["九扇窗", [rect(0, 0, 13, 13), ...[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => reversed(rect(1 + 4 * i, 1 + 4 * j, 4 + 4 * i, 4 + 4 * j))))]],
  ["缝：洞碰到外圈的一个角（外圈一圈走完，那个点经过两次；定义页 N2）", [[[0, 0], [8, 0], [8, 8], [0, 8], [0, 4], [3, 6], [3, 2], [0, 4]]]],
  ["缝：两个洞共用一个点（写成一个 8 字形的洞，那个点经过两次；定义页 N2）", [rect(0, 0, 8, 8), [[4, 4], [4, 2], [2, 2], [2, 4], [4, 4], [4, 6], [6, 6], [6, 4]]]],
  ["缝：三个洞串成一串（一圈，两个点各经过两次）", [rect(0, 0, 10, 10), [[4, 4], [4, 2], [2, 2], [2, 4], [4, 4], [4, 6], [6, 6], [6, 8], [8, 8], [8, 6], [6, 6], [6, 4]]]],
  ["边上有很多共线的点", [[[0, 0], [1, 0], [2, 0], [5, 0], [8, 0], [8, 3], [8, 4], [8, 8], [4, 8], [0, 8], [0, 1]], reversed([[2, 2], [4, 2], [6, 2], [6, 4], [6, 6], [2, 6], [2, 3]])]],
  ["缝：外圈走进去再原路退出来", [[[0, 0], [8, 0], [8, 8], [0, 8], [0, 4], [3, 4], [0, 4]]]],
  ["缝的尽头再分叉", [[[0, 0], [8, 0], [8, 8], [0, 8], [0, 4], [3, 4], [5, 6], [3, 4], [5, 2], [3, 4], [0, 4]]]],
  ["真桥：外圈经桥进窗框绕一周再经桥回来（一圈，没有洞）", [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0], [1, 1], [1, 3], [3, 3], [3, 1], [1, 1]]]],
  ["两座桥接两扇窗", [[[0, 0], [9, 0], [9, 4], [0, 4], [0, 0], [1, 1], [1, 3], [3, 3], [3, 1], [1, 1], [0, 0], [5, 1], [5, 3], [8, 3], [8, 1], [5, 1]]]],
  ["梳子", [[[0, 0], [13, 0], [13, 6], [12, 6], [12, 1], [11, 1], [11, 6], [10, 6], [10, 1], [9, 1], [9, 6], [8, 6], [8, 1], [7, 1], [7, 6], [6, 6], [6, 1], [5, 1], [5, 6], [4, 6], [4, 1], [3, 1], [3, 6], [2, 6], [2, 1], [1, 1], [1, 6], [0, 6]]]],
  ["螺旋", [[[0, 0], [9, 0], [9, 9], [0, 9], [0, 2], [7, 2], [7, 7], [2, 7], [2, 4], [5, 4], [5, 5], [3, 5], [3, 6], [6, 6], [6, 3], [1, 3], [1, 8], [8, 8], [8, 1], [0, 1]]]],
  ["回字套洞：凹的洞（L 形）和三角的洞", [rect(0, 0, 12, 12), reversed([[1, 1], [5, 1], [5, 3], [3, 3], [3, 5], [1, 5]]), reversed([[7, 7], [11, 8], [8, 11]]), reversed([[7, 2], [9, 1], [11, 2], [9, 5]])]],
  ["洞几乎贴满（只留一格宽的框）", [rect(0, 0, 100, 100), reversed(rect(1, 1, 99, 99))]],
  ["细长：一格高、一百万格宽，带洞", [[[0, 0], [1000000, 0], [1000000, 3], [0, 3]], reversed([[1, 1], [999999, 1], [999999, 2], [1, 2]])]],
];

/** 同一个点由两圈各经过一次（分成两圈写，不并成一圈的缝）。定义页 N2 讲缝时写的是「loop 经过同一个点不止一次」，没说这种写法许不许；元婴的规矩不拦。 */
const SPLIT_CASES: readonly (readonly [string, readonly Ring[]])[] = [
  ["两个洞共用一个顶点，写成两个洞", [rect(0, 0, 8, 8), reversed(rect(2, 2, 4, 4)), reversed(rect(4, 4, 6, 6))]],
  ["洞的顶点顶在外圈的顶点上，写成外圈加一个洞", [[[0, 0], [8, 0], [8, 8], [0, 8], [0, 4]], reversed([[0, 4], [3, 2], [3, 6]])]],
];

/** 随机：大矩形，底边咬几口（凹），四条边上加共线的点；6 × 6 的格子里随机放洞，偶尔让对角的两个洞顶点相碰。 */
function randomFace(rnd: () => number, touch: "none" | "seam" | "split"): Ring[] {
  const int = (n: number) => Math.floor(rnd() * n), C = 10, N = 6, S = C * N;
  const outer: P2[] = [[0, -6]];
  for (let x = 2; x < S - 4; x += 4 + int(6)) if (rnd() < 0.5) outer.push([x, -6], [x, -6 + 1 + int(4)], [x + 2, -6 + 1 + int(4)], [x + 2, -6]); else if (rnd() < 0.5) outer.push([x, -6]);
  outer.push([S, -6]);
  for (let y = int(9); y < S; y += 3 + int(20)) outer.push([S, y]);
  outer.push([S, S]);
  for (let x = S - 1 - int(9); x > 0; x -= 3 + int(20)) outer.push([x, S]);
  outer.push([0, S]);
  for (let y = S - 1 - int(9); y > -6; y -= 3 + int(20)) outer.push([0, y]);
  const rings: Ring[] = [outer], taken = new Set<string>();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (rnd() < 0.55) continue;
    const x = C * i, y = C * j;
    let hole: P2[];
    switch (int(5)) {
      case 0: hole = rect(x + 1 + int(3), y + 1 + int(3), x + 5 + int(4), y + 5 + int(4)); break;
      case 1: hole = [[x + 1 + int(3), y + 1 + int(3)], [x + 8, y + 2 + int(3)], [x + 3 + int(3), y + 8]]; break;
      case 2: hole = [[x + 1, y + 1], [x + 8, y + 1], [x + 8, y + 4], [x + 4, y + 4], [x + 4, y + 8], [x + 1, y + 8]]; break;
      case 3: hole = [[x + 5, y + 1], [x + 9, y + 5], [x + 5, y + 9], [x + 1, y + 5]]; break;
      default: {   // 顶到这一格的右上角；右上那一格要是也放洞，就从它的左下角起，两个洞共用一个点
        if (touch === "none" || i + 1 >= N || j + 1 >= N || taken.has(`${i + 1},${j + 1}`)) { hole = rect(x + 2, y + 2, x + 7, y + 6); break; }
        taken.add(`${i + 1},${j + 1}`);
        const mine: P2[] = [[x + 10, y + 10], [x + 10, y + 7], [x + 4, y + 4], [x + 7, y + 10]], next: P2[] = [[x + 10, y + 10], [x + 13, y + 16], [x + 16, y + 13]];   // 两个都顺时针、都从共用的那个点起
        if (touch === "seam") hole = reversed([...mine, ...next]);   // 一圈，8 字形（下面再反一次 = 原样）
        else { rings.push(next); hole = reversed(mine); }
      }
    }
    if (taken.has(`${i},${j}`)) continue;
    taken.add(`${i},${j}`);
    rings.push(reversed(hole));
  }
  return rings;
}

/** 一批面逐张切、逐张查，不在第一张红的地方停：交回红了的名字。 */
function failures(list: readonly (readonly [string, readonly Ring[], Embed])[], rnd: () => number): string[] {
  const failed: string[] = [];
  for (const [name, rings, e] of list) { try { cutAndCheck(name, rings, e, rnd); } catch (x) { failed.push(String((x as Error).message).slice(0, 90)); } }
  return failed;
}
describe("planar_brep 验收 · 第 11 刀：带洞的切面（独立写的）", () => {
  for (const [embedName, e] of EMBEDS) {
    it(`手写的十六种拓扑 · ${embedName}`, () => {
      eq(failures(CASES.map(([name, rings]) => [name, rings, e] as const), rng(11)).join("\n"), "", "切不出来或者切错的");
    });
  }
  it("同样的十六种，放大一千倍、一百万倍（照格数算，不看大小）", () => {
    const list = [1000, 1000000].flatMap((k) => CASES.filter(([name]) => !name.startsWith("细长")).map(([name, rings]) => [`${name} × ${k}`, scaled(rings, k), FLAT] as const));
    eq(failures(list, rng(12)).join("\n"), "", "切不出来或者切错的");
  });
  const randomGroup = (touch: "none" | "seam" | "split", seed: number): { red: number; first: string[]; holes: number } => {
    const rnd = rng(seed), first: string[] = [];
    let red = 0, holes = 0;
    for (let k = 0; k < 300; k++) {
      const rings = randomFace(rnd, touch);
      holes += rings.length - 1;
      const bad = failures([[`随机 ${k}`, rings, EMBEDS[k % EMBEDS.length][1]]], rnd);
      if (bad.length) { red++; if (first.length < 2) first.push(bad[0]); }
    }
    return { red, first, holes };
  };
  it("随机的面，洞互不相碰：凹的外圈、共线的点、十几个洞（300 张，各种摆法）", () => {
    const r = randomGroup("none", 20261221);
    assert(r.holes > 2500, `洞要够多，一共 ${r.holes}`);
    eq(r.red, 0, `300 张里红的张数；头两张：${r.first.join(" | ")}`);
  });
  it("随机的面，有的洞两两共用一个点、写成一圈 8 字形的缝（300 张）", () => {
    const r = randomGroup("seam", 20261222);
    eq(r.red, 0, `300 张里红的张数；头两张：${r.first.join(" | ")}`);
  });
  it("【发现，没修】同一个点由两圈各经过一次（分成两圈写）：整张面交回 0 个三角形", () => {
    // 2026-12-21 验收时查出来的：这种写法元婴的规矩不拦，切面函数按「角数 + 2 × 洞数 − 2」核个数，这种写法实际少两个，于是整张面不交。
    // edited 2026-12-24 by Claude Code：第 27 刀起元婴【试行】拦这种写法（同一张面的不同圈不共点），文档里不会再有；这一条直接叫切面函数，照旧切不出来。
    // 这一条照现在的样子写；修了（或者元婴改成拦这种写法）之后它会红，那时改这一条。
    const hand = failures(SPLIT_CASES.map(([name, rings]) => [name, rings, FLAT] as const), rng(13)), r = randomGroup("split", 20261223);
    eq(hand.length, SPLIT_CASES.length, "手写的两种现在都切不出来");
    assert(r.red > 250, `随机 300 张里带这种写法的现在都切不出来，红 ${r.red}`);
  });
  it("切不出来的不交半张面：平面的三个位置共线、不到三个角 = 0 个三角形", () => {
    const out = new Int32Array(30), n = new Float64Array(3);
    eq(planarFaceTriangles([0, 0, 0, 4, 0, 0, 4, 4, 0, 0, 4, 0], 4, [], [0, 0, 0, 1, 0, 0, 2, 0, 0], 0, out, n), 0, "平面退化");
    eq(planarFaceTriangles([0, 0, 0, 4, 0, 0], 2, [], [0, 0, 0, 1, 0, 0, 0, 1, 0], 0, out, n), 0, "两个角");
  });
});

// ── 第 12 刀：直线和三角形覆盖的相交区间 ──
/** 直线 o + t·d 和区域相交的 t 的区间，照圈的边直接求（直线不过任何顶点、不和任何边平行时成立）：交点排好，两个一对。 */
function intervalsByRings(rings: readonly Ring[], o: P2, d: P2): [number, number][] {
  const ts: number[] = [];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const sa = d[0] * (a[1] - o[1]) - d[1] * (a[0] - o[0]), sb = d[0] * (b[1] - o[1]) - d[1] * (b[0] - o[0]);
    if ((sa > 0) === (sb > 0)) continue;
    const s = sa / (sa - sb), x = a[0] + s * (b[0] - a[0]), y = a[1] + s * (b[1] - a[1]);
    ts.push(((x - o[0]) * d[0] + (y - o[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]));
  }
  ts.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]);
  return out;
}
const trianglesFrom = (cut: Cut, o: P2) => cut.tris.map(([a, b, c]) => [a, b, c].map((i) => ({ x: cut.flat[i][0] - o[0], y: cut.flat[i][1] - o[1] })) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }]);
const shown = (r: readonly (readonly [number, number])[]) => JSON.stringify(r.map(([a, b]) => [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6]));

describe("planar_brep 验收 · 第 12 刀：直线和覆盖的相交区间（独立写的）", () => {
  it("设计清单第 2 节的三条线：穿窗、只碰窗角、沿上框", () => {
    const cut = cutAndCheck("墙开一扇窗", [rect(0, 0, 4, 4), reversed(rect(1, 1, 3, 3))], FLAT, rng(1));
    eq(shown(lineTriangleIntervals({ x: 1, y: 0 }, trianglesFrom(cut, [0, 2]), 1e-12)), "[[0,1],[3,4]]", "y = 2 穿窗");
    eq(shown(lineTriangleIntervals({ x: 1, y: 1 }, trianglesFrom(cut, [0, 2]), 1e-12)), "[[0,2]]", "y = x + 2 只碰左上窗角");
    eq(shown(lineTriangleIntervals({ x: 1, y: 0 }, trianglesFrom(cut, [0, 3]), 1e-12)), "[[0,4]]", "y = 3 沿上框");
  });
  it("随机的面上随机的线（不过顶点、不平行于边）：照三角形求的区间 = 照圈的边求的区间", () => {
    const rnd = rng(77);
    let compared = 0, pieces = 0;
    for (let k = 0; k < 60; k++) {
      const rings = randomFace(rnd, k % 2 ? "seam" : "none");
      const cut = cutAndCheck(`随机 ${k}`, rings, FLAT, rnd);
      for (let j = 0; j < 25; j++) {
        // 起点在半格上、方向的两个分量取大的奇数和偶数：不过整数的顶点，也不和格子上常见的边平行
        const o: P2 = [Math.floor(rnd() * 60) + 0.5, Math.floor(rnd() * 60) + 0.25], d: P2 = [2 * Math.floor(rnd() * 40) + 101, 2 * Math.floor(rnd() * 80) - 80 + (rnd() < 0.5 ? 1 : 0) * 0 + 1000 * (rnd() < 0.2 ? 1 : 0) + 7];
        const want = intervalsByRings(rings, o, d), got = lineTriangleIntervals({ x: d[0], y: d[1] }, trianglesFrom(cut, o), 1e-12);
        eq(got.length, want.length, `随机 ${k} 线 ${j}：区间的个数（照三角形 ${shown(got)}，照圈 ${shown(want)}）`);
        for (let i = 0; i < want.length; i++) assert(Math.abs(got[i][0] - want[i][0]) < 1e-9 && Math.abs(got[i][1] - want[i][1]) < 1e-9, `随机 ${k} 线 ${j}：第 ${i} 段 照三角形 ${shown(got)}，照圈 ${shown(want)}`);
        compared++; pieces += want.length;
      }
    }
    assert(compared === 1500 && pieces > 2000, `要真的比过：${compared} 条线、${pieces} 段`);
  });
});
