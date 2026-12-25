// test/planar-brep-self-check.ts —— planar-brep 的整份自检：照定义页 D3 逐条查，逐个过、不用索引。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。
// 定义 = ai-docs/golden/brep/brep的数学.md 的 D2–D4；按归属的几条 = ai-docs/20261220-planar-brep-data-contract.md 第四节末尾。
// 给谁：结算机和动词的测试，每条命令之后跑一遍；第 36 刀另拿 regionsOn 当「不剪枝的整份算法」。活随元素个数的平方涨，只给测试用。
// 归属分开：散几何一起算，各组单独算；跨归属的什么都不比。
// 有几条不单独查：第 2 条里「关联或者相邻的只在公共的点上相遇」（两条相邻的边重叠 = 短的那条的远端点落在另一条上，点和边那一条已经报）；
//   第 5 条是第 2 条的推论（N15）。链的几条等第 44 刀登记那几列时加。
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { comparePointSegment, compareSegments } from "../src/utilities/exact-math/distance.ts";
import { crossGrid, dotGrid, gridDifference, planeGridBasis, type GridVector } from "../src/utilities/exact-math/plane-basis.ts";
import type { Axes, Grid, PlanarBrepRead, Plane } from "../src/systems/planar-brep/index.ts";
import { brepInTable, gridText, planeValue, rotated, undirected, type Brep, type Rows } from "./planar-brep-shape.ts";

export type Rule =
  | "coordinate"        // D3 第 1 条：整数格，不超过 L（点的位置、平面的三个位置）
  | "distance"          // 第 2 条：不关联也不相邻的，距离大于 r
  | "loose_point"       // 第 3 条
  | "double_edge"       // 第 4 条
  | "off_plane"         // 第 6 条：loop 上的点离 P 不超过 τ
  | "region"            // 第 7 条：R 恰好是一块区域
  | "same_loops"        // 第 8 条
  | "plane_collinear"   // 平面的三个位置共线
  | "loop_direction"    // 同一张面各圈的方向：从一侧看外圈逆时针、洞顺时针，或者整张反过来
  | "two_groups"        // 一条边的两头、一张面的外圈和洞不在同一个归属
  | "empty_group"       // 组里一个点都没有
  | "axes_collinear";   // 绘图轴的三个位置共线
/** 一处不合。elements 的 index：selfCheck 交的是表里的行号，violations 交的是 Brep 的下标。measured 以格为单位。 */
export interface Violation {
  readonly rule: Rule;
  readonly elements: readonly { readonly domain: "point" | "edge" | "face" | "group"; readonly index: number }[];
  readonly at: Grid | null;
  readonly measured: number | null;
  readonly text: string;
}

const { planeTolerance, snapRadius, coordinateLimit } = PLANAR_BREP_GRID;
const xyz = ([x, y, z]: Grid) => ({ x, y, z });
const big = ([x, y, z]: Grid): GridVector => [BigInt(x), BigInt(y), BigInt(z)];
const from = (a: Grid, b: Grid): GridVector => gridDifference([...b, ...a], 0, 3);

// ───────── 平面上的线把平面分成哪几块（D2「区域」） ─────────
type Flat = readonly [bigint, bigint];
/** 一块有界的区域：各圈走的时候区域都在左手边（外圈逆时针、洞顺时针）。桥来回各走一次，缝重复经过同一个点。 */
export interface Region { readonly outer: readonly number[]; readonly holes: readonly (readonly number[])[] }
const minus = (a: Flat, b: Flat): Flat => [a[0] - b[0], a[1] - b[1]];
const wedge = (a: Flat, b: Flat): bigint => a[0] * b[1] - a[1] * b[0];
const signOf = (x: bigint): number => (x > 0n ? 1 : x < 0n ? -1 : 0);
/** 两条平面上的线段在公共端点以外还碰着吗。 */
function touches(at: readonly Flat[], [a, b]: readonly [number, number], [c, d]: readonly [number, number]): boolean {
  const side = (p: number, q: number, r: number): number => signOf(wedge(minus(at[q], at[p]), minus(at[r], at[p])));
  const within = (p: number, q: number, r: number): boolean => side(p, q, r) === 0 && [0, 1].every((k) => (at[r][k] - at[p][k]) * (at[r][k] - at[q][k]) <= 0n);
  if ([a, b].some((p) => p !== c && p !== d && within(c, d, p)) || [c, d].some((p) => p !== a && p !== b && within(a, b, p))) return true;
  return a !== c && a !== d && b !== c && b !== d && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
/** 逐块列出来：反复去掉只连着一条边的点（骨架），照每个点周围的角度走圈，再按包含把洞配给外圈。
 *  at = 每个点投在平面上的位置（用不到的点随便填）；edges = 平面上的边，两头是点的下标。线在公共端点以外还碰着 = 分不出块，交回那一对边。 */
export function regionsOn(at: readonly Flat[], edges: readonly (readonly [number, number])[]): readonly Region[] | { readonly crossing: readonly [number, number] } {
  for (let i = 0; i < edges.length; i++) for (let j = 0; j < i; j++) if (touches(at, edges[i], edges[j])) return { crossing: [j, i] };
  const next = new Map<number, number[]>(), join = (a: number, b: number): void => { const to = next.get(a) ?? []; if (!to.includes(b)) to.push(b); next.set(a, to); };
  for (const [a, b] of edges) { join(a, b); join(b, a); }
  for (let again = true; again;) { again = false; for (const [p, ns] of next) if (ns.length < 2) { next.delete(p); for (const q of ns) next.set(q, next.get(q)!.filter((x) => x !== p)); again = true; } }
  // 每个点周围逆时针排好
  const half = (v: Flat): number => (v[1] > 0n || (v[1] === 0n && v[0] > 0n) ? 0 : 1);
  for (const [p, ns] of next) ns.sort((x, y) => { const v = minus(at[x], at[p]), w = minus(at[y], at[p]); return half(v) - half(w) || -signOf(wedge(v, w)); });
  // 左手边的那一块：到了一个点，从来的方向顺时针转到的头一条
  const walked = new Set<string>(), loops: { readonly loop: number[]; readonly area: bigint }[] = [];
  for (const [p, ns] of next) for (const q of ns) {
    if (walked.has(`${p}>${q}`)) continue;
    const loop: number[] = [];
    let a = p, b = q;
    do { walked.add(`${a}>${b}`); loop.push(a); const around = next.get(b)!, c = around[(around.indexOf(a) + around.length - 1) % around.length]; a = b; b = c; } while (a !== p || b !== q);
    loops.push({ loop, area: loop.reduce((sum, x, i) => sum + wedge(minus(at[x], at[p]), minus(at[loop[(i + 1) % loop.length]], at[p])), 0n) });
  }
  // 连成一片的线：里面每一块一圈（面积为正），最外面一圈（面积为负）= 包着它的那一块的一个洞
  const piece = new Map<number, number>();
  for (const p of next.keys()) if (!piece.has(p)) { const todo = [p]; for (let x = todo.pop(); x !== undefined; x = todo.pop()) if (!piece.has(x)) { piece.set(x, p); todo.push(...next.get(x)!); } }
  const inside = (p: number, loop: readonly number[]): boolean => {
    let odd = false;
    loop.forEach((x, i) => {
      const a = at[x], b = at[loop[(i + 1) % loop.length]];
      if (a[1] > at[p][1] !== b[1] > at[p][1] && (signOf(wedge(minus(b, a), minus(at[p], a))) > 0) === b[1] > a[1]) odd = !odd;
    });
    return odd;
  };
  const inner = loops.filter((l) => l.area > 0n).sort((x, y) => signOf(x.area - y.area)), holes = inner.map((): number[][] => []);
  for (const { loop, area } of loops) {
    if (area > 0n) continue;
    const owner = inner.findIndex((l) => piece.get(l.loop[0]) !== piece.get(loop[0]) && inside(loop[0], l.loop));
    if (owner >= 0) holes[owner].push(loop);
  }
  return inner.map((l, i) => ({ outer: l.loop, holes: holes[i] }));
}

// ───────── 逐条 ─────────
/** float64 三个位置共线吗，精确：各乘 2 的幂变成整数再叉乘。 */
function collinear(axes: Axes): boolean {
  const parts = axes.flat().map((x) => { let k = 0; while (!Number.isInteger(x)) { x *= 2; k++; } return { x: BigInt(x), k }; }), most = Math.max(...parts.map((p) => p.k));
  const v = parts.map(({ x, k }) => x << BigInt(most - k)), d = (i: number): GridVector => [v[i] - v[0], v[i + 1] - v[1], v[i + 2] - v[2]];
  return crossGrid(d(3), d(6)).every((x) => x === 0n);
}
/** 只给报告用的距离（float64）。对不对由精确的那两个函数判。 */
function farApart(a: readonly Grid[], b: readonly Grid[]): number {
  const v = (p: Grid, q: Grid): number[] => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dot = (x: number[], y: number[]): number => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const toSegment = (p: Grid, s: readonly Grid[]): number => { const d = v(s[s.length - 1], s[0]), w = v(p, s[0]), l = dot(d, d), t = l ? Math.min(1, Math.max(0, dot(w, d) / l)) : 0; return Math.hypot(...w.map((x, i) => x - t * d[i])); };
  const ends = Math.min(...a.map((p) => toSegment(p, b)), ...b.map((p) => toSegment(p, a)));
  if (a.length < 2 || b.length < 2) return ends;
  const d1 = v(a[1], a[0]), d2 = v(b[1], b[0]), w = v(b[0], a[0]), n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]], nn = dot(n, n);
  const triple = (x: number[], y: number[]): number => dot([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], n) / nn;
  const s = triple(w, d2), t = triple(w, d1);
  return nn && s >= 0 && s <= 1 && t >= 0 && t <= 1 ? Math.min(ends, Math.abs(dot(w, n)) / Math.sqrt(nn)) : ends;
}

/** 整份查，一处一条，全部列出来。坐标不是整数或者超过 L = 别的几条算不了，只交坐标这一条的。 */
export function violations(b: Brep): readonly Violation[] {
  const out: Violation[] = [], at = (p: number): Grid => b.points[p].at, P = (index: number) => ({ domain: "point" as const, index }), E = (index: number) => ({ domain: "edge" as const, index }), F = (index: number) => ({ domain: "face" as const, index });
  const say = (rule: Rule, elements: Violation["elements"], where: Grid | null, measured: number | null, text: string): void => { out.push({ rule, elements, at: where, measured, text: `${text}${where ? `，在 ${gridText(where)}` : ""}` }); };
  const edgeText = (e: number): string => b.edges[e].ends.map((p) => gridText(at(p))).join("–");

  // 第 1 条
  const coordinates = (p: Grid, element: Violation["elements"][number], what: string): void => {
    for (const x of p) if (!Number.isInteger(x) || Math.abs(x) > coordinateLimit) say("coordinate", [element], p, Number.isInteger(x) ? Math.abs(x) - coordinateLimit : null, `${what}的坐标 ${x} ${Number.isInteger(x) ? "超过 L" : "不是整数格"}`);
  };
  b.points.forEach((p, i) => coordinates(p.at, P(i), "点"));
  b.faces.forEach((f, i) => f.plane.forEach((p) => coordinates(p, F(i), "平面")));
  if (out.length) return out;

  // 归属
  const pointGroup = (p: number): number => b.points[p].group, edgeGroup = (e: number): number => pointGroup(b.edges[e].ends[0]), faceGroup = (f: number): number => pointGroup(b.faces[f].loops[0][0]);
  b.edges.forEach(({ ends }, e) => { if (pointGroup(ends[0]) !== pointGroup(ends[1])) say("two_groups", [E(e)], at(ends[0]), null, `边 ${edgeText(e)} 的两头不在同一个归属`); });
  b.faces.forEach(({ loops }, f) => { for (const l of loops.slice(1)) if (pointGroup(l[0]) !== faceGroup(f)) say("two_groups", [F(f), P(l[0])], at(l[0]), null, "面的洞和外圈不在同一个归属"); });
  b.groups.forEach((axes, g) => {
    if (!b.points.some((p) => p.group === g)) say("empty_group", [{ domain: "group", index: g }], null, null, `组 ${g} 里一个点都没有`);
    if (collinear(axes)) say("axes_collinear", [{ domain: "group", index: g }], null, null, `组 ${g} 的绘图轴的三个位置共线：${axes.map(gridText).join(" ")}`);
  });

  // 第 2 条，三种
  const r = snapRadius, near = (elements: Violation["elements"], where: Grid, x: readonly Grid[], y: readonly Grid[], what: string): void => { const d = farApart(x, y); say("distance", elements, where, d, `${what}相距 ${d.toFixed(2)} 格，要大于 ${r}`); };
  b.points.forEach((p, i) => { for (let j = 0; j < i; j++) if (p.group === pointGroup(j) && comparePointSegment(xyz(p.at), xyz(at(j)), xyz(at(j)), r) <= 0) near([P(j), P(i)], p.at, [p.at], [at(j)], "两个点"); });
  b.edges.forEach(({ ends }, e) => {
    const s = ends.map(at), [a, c] = s.map(xyz);
    b.points.forEach((p, i) => { if (!ends.includes(i) && p.group === edgeGroup(e) && comparePointSegment(xyz(p.at), a, c, r) <= 0) near([P(i), E(e)], p.at, [p.at], s, `点和不以它为端点的边 ${edgeText(e)} `); });
    for (let o = 0; o < e; o++) {
      const other = b.edges[o].ends;
      if (edgeGroup(o) !== edgeGroup(e) || other.some((p) => ends.includes(p))) continue;
      if (compareSegments(a, c, xyz(at(other[0])), xyz(at(other[1])), r) <= 0) near([E(o), E(e)], at(ends[0]), s, other.map(at), `没有公共端点的两条边 ${edgeText(o)} 和 ${edgeText(e)} `);
    }
  });

  // 第 3、4 条
  const degree = b.points.map(() => 0), pair = new Map<string, number>();
  b.edges.forEach(({ ends: [p, q] }, e) => {
    degree[p]++; degree[q]++;
    const key = p < q ? `${p} ${q}` : `${q} ${p}`, was = pair.get(key);
    if (was === undefined) pair.set(key, e); else say("double_edge", [E(was), E(e)], at(p), null, `两个点之间有两条边 ${edgeText(e)}`);
  });
  degree.forEach((n, p) => { if (!n) say("loose_point", [P(p)], at(p), null, "点没有连着边"); });

  // 每张面：平面、第 6 条、第 7 条、各圈的方向
  const farthest = (plane: Plane, p: Grid, n: GridVector): { readonly over: boolean; readonly d: number } => {
    const h = dotGrid(n, from(p, plane[0])), nn = dotGrid(n, n), t = BigInt(planeTolerance);
    return { over: h * h > t * t * nn, d: Math.abs(Number(h)) / Math.sqrt(Number(nn)) };
  };
  const skeletons = new Map<string, ReturnType<typeof regionsOn>>();
  const regionsOf = (group: number, plane: Plane): ReturnType<typeof regionsOn> => {
    const { n, d } = planeValue(plane)!, key = `${group} ${n} ${d}`, had = skeletons.get(key);
    if (had) return had;
    // 换到这张平面的规范法向上投影，同一张平面不管三个位置怎么写都走同一份
    const { u, v } = planeGridBasis(plane.flat(), 0)!, sign = dotGrid(crossGrid(u, v), n) > 0n ? 1n : -1n;
    const flat = b.points.map((p): Flat => { const w = from(p.at, plane[0]); return [dotGrid(w, u), sign * dotGrid(w, v)]; });
    const on = b.points.map((p) => p.group === group && !farthest(plane, p.at, n).over), mine = b.edges.map((_, e) => e).filter((e) => b.edges[e].ends.every((p) => on[p]));
    const made = regionsOn(flat, mine.map((e) => b.edges[e].ends)), out = "crossing" in made ? { crossing: [mine[made.crossing[0]], mine[made.crossing[1]]] as const } : made;
    skeletons.set(key, out);
    return out;
  };
  const same = (x: readonly number[], y: readonly number[]): boolean => x.length === y.length && x.every((v, i) => v === y[i]);
  b.faces.forEach((f, i) => {
    const value = planeValue(f.plane), first = at(f.loops[0][0]);
    if (!value) { say("plane_collinear", [F(i)], first, null, `面的平面的三个位置共线，定不出平面：${f.plane.map(gridText).join(" ")}`); return; }
    for (const p of new Set(f.loops.flat())) { const { over, d } = farthest(f.plane, at(p), value.n); if (over) say("off_plane", [F(i), P(p)], at(p), d, `面的 loop 上的点离它的平面 ${d.toFixed(2)} 格，要不超过 ${planeTolerance}`); }
    const regions = regionsOf(faceGroup(i), f.plane);
    if ("crossing" in regions) { say("region", [F(i), ...regions.crossing.map(E)], first, null, `面的平面上有两条边在公共端点以外还碰着，分不出区域：${regions.crossing.map(edgeText).join(" 和 ")}`); return; }
    // 不看方向先认是哪一块，再看方向
    const [outer, ...holes] = f.loops, mine = undirected(outer), found = regions.find((x) => same(undirected(x.outer), mine));
    if (!found) { say("region", [F(i)], first, null, "面的外圈不是它的平面上哪一块区域的外圈（少了边、多了边，或者有别的边把它分开了）"); return; }
    const named = (ls: readonly (readonly number[])[]): string => ls.map((h) => undirected(h).join()).sort().join("|");
    if (named(found.holes) !== named(holes)) { say("region", [F(i)], first, null, `面的洞和它那块区域的洞对不上：区域有 ${found.holes.length} 个，面上写着 ${holes.length} 个`); return; }
    const forward = (loop: readonly number[], among: readonly (readonly number[])[]): boolean => among.some((x) => same(rotated(x), rotated(loop))), ways = [forward(outer, [found.outer]), ...holes.map((h) => forward(h, found.holes))];
    if (ways.some((w) => w !== ways[0])) say("loop_direction", [F(i)], first, null, `面的洞和外圈方向不一致：第 ${ways.flatMap((w, k) => (w !== ways[0] ? [k] : [])).join("、")} 个洞反了`);
  });

  // 第 8 条：不看平面是不是同一张
  const loops = new Map<string, number>();
  b.faces.forEach((f, i) => {
    const [outer, ...holes] = f.loops.map((l) => undirected(l).join()), key = [outer, ...holes.sort()].join("|"), was = loops.get(key);
    if (was === undefined) loops.set(key, i); else say("same_loops", [F(was), F(i)], at(f.loops[0][0]), null, "两张面的 loop 完全相同");
  });
  return out;
}

/** 查表里的一份；elements 换成表里的行号。 */
export function selfCheck(r: PlanarBrepRead): readonly Violation[] {
  const { brep, rows } = brepInTable(r), row = (d: keyof Rows, i: number): number => rows[d][i];
  return violations(brep).map((v) => ({ ...v, elements: v.elements.map((e) => ({ ...e, index: row(e.domain, e.index) })) }));
}
/** 报告：一共几处，头几处写全（定义页 D5「上报」：看得出总数）。没有 = 空字。 */
export const report = (vs: readonly Violation[], show = 8): string =>
  vs.length ? [`自检 ${vs.length} 处不合`, ...vs.slice(0, show).map((v) => `${v.rule}（${v.elements.map((e) => `${e.domain} ${e.index}`).join("、")}）${v.text}`), ...(vs.length > show ? [`还有 ${vs.length - show} 处`] : [])].join("\n        ") : "";
