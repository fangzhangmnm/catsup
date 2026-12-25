// test/planar-brep-shape.ts —— 一份 planar-brep 的几何，从表里读出来、和表无关的样子；照定义页 D7 比两份；换一套行号重建。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。
// 自检（planar-brep-self-check.ts）、和老内核对标的驱动（planar-brep-compare-kit.ts）、公共随机乱走（planar-brep-walk-kit.ts）都用这一份说话。
// 下标只在这一份里有意思：点、边、面、组各自在数组里的先后。带标记（MARKS），别的列不带（第 38 刀要比列的值时在这里加）。
import { PLANAR_BREP_GEOMETRY_TYPE, PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { crossGrid, dotGrid, gridDifference, planeGridBasis, type GridVector } from "../src/utilities/exact-math/plane-basis.ts";
import type { Axes, Domain, Grid, PlanarBrepRead, PlanarBrepWrite, Plane, Segment } from "../src/systems/planar-brep/index.ts";

/** at = 格；group = groups 的下标，−1 = 散几何。 */
export interface BrepPoint { readonly at: Grid; readonly group: number }
export interface BrepEdge { readonly ends: readonly [number, number]; readonly marks: readonly string[] }
export interface BrepFace {
  readonly plane: Plane; readonly frontClockwise: boolean;
  /** 每圈 = 点的下标，照存着的走向；第 0 圈 = 外圈，其余是洞。 */
  readonly loops: readonly (readonly number[])[];
  readonly marks: readonly string[];
}
export interface Brep { readonly points: readonly BrepPoint[]; readonly edges: readonly BrepEdge[]; readonly faces: readonly BrepFace[]; readonly groups: readonly Axes[] }
/** D7 里算数的标记。选中不是几何。 */
export const MARKS = { edge: ["auxiliary", "hidden", "smooth"], face: ["hidden"] } as const;

/** 表里的行号，和 Brep 的下标一一对上。 */
export type Rows = Readonly<Record<"point" | "edge" | "face" | "group", readonly number[]>>;
export function brepInTable(r: PlanarBrepRead): { readonly brep: Brep; readonly rows: Rows } {
  const live = (d: Domain | "group"): number[] => Array.from({ length: r.end(d) }, (_, i) => i).filter((i) => r.alive(d, i));
  const rows = { point: live("point"), edge: live("edge"), face: live("face"), group: live("group") };
  const at = (list: readonly number[]): Map<number, number> => new Map(list.map((row, i) => [row, i]));
  const point = at(rows.point), group = at(rows.group);
  const marksOf = (d: "edge" | "face"): ((row: number) => string[]) => {
    const there = new Set(r.columns(d).map((c) => c.name)), on = MARKS[d].filter((name) => there.has(name));
    return (row) => on.filter((name) => r.cells(d, name, [row])[0] === 1);
  };
  const loop = (first: number): number[] => { const out: number[] = []; let c = first; do { const x = r.corner(c); out.push(point.get(x.point)!); c = x.next; } while (c !== first); return out; };
  const edgeMarks = marksOf("edge"), faceMarks = marksOf("face");
  return {
    rows,
    brep: {
      points: rows.point.map((p) => ({ at: r.position(p), group: r.group(p) < 0 ? -1 : group.get(r.group(p))! })),
      edges: rows.edge.map((e) => { const [a, b] = r.ends(e); return { ends: [point.get(a)!, point.get(b)!], marks: edgeMarks(e) }; }),
      faces: rows.face.map((f) => ({ plane: r.plane(f), frontClockwise: r.frontClockwise(f), loops: [r.outer(f), ...r.holes(f).map((h) => r.hole(h).corner)].map(loop), marks: faceMarks(f) })),
      groups: rows.group.map((g) => r.axes(g)),
    },
  };
}
export const brepOf = (r: PlanarBrepRead): Brep => brepInTable(r).brep;
/** 手写一份：字母 → 位置，一圈一个词；圈上要的边自动加，wires = 面以外的边。平面不给 = 外圈头三个点定的。groups 的字母各成一组（轴 = 定义坐标轴），别的是散几何。 */
export interface SketchFace { readonly outer: string; readonly holes?: readonly string[]; readonly plane?: Plane; readonly clockwise?: boolean; readonly marks?: readonly string[] }
export function sketch(at: Readonly<Record<string, Grid>>, faces: readonly (string | SketchFace)[], wires: readonly string[] = [], groups: readonly string[] = [], marks: Readonly<Record<string, readonly string[]>> = {}): Brep {
  const letters = Object.keys(at), id = (c: string): number => letters.indexOf(c), full = faces.map((f): SketchFace => (typeof f === "string" ? { outer: f } : f)), pairs = new Map<string, string>();
  const want = (a: string, b: string): void => { const key = [a, b].sort().join(""); if (!pairs.has(key)) pairs.set(key, a + b); };
  for (const f of full) for (const l of [f.outer, ...(f.holes ?? [])]) [...l].forEach((c, i) => want(c, l[(i + 1) % l.length]));
  for (const x of wires) want(x[0], x[1]);
  return {
    points: letters.map((c) => ({ at: at[c], group: groups.findIndex((g) => g.includes(c)) })),
    edges: [...pairs].map(([key, x]) => ({ ends: [id(x[0]), id(x[1])], marks: marks[key] ?? [] })),
    faces: full.map((f) => ({ plane: f.plane ?? [at[f.outer[0]], at[f.outer[1]], at[f.outer[2]]], frontClockwise: f.clockwise ?? false, loops: [f.outer, ...(f.holes ?? [])].map((l) => [...l].map(id)), marks: f.marks ?? [] })),
    groups: groups.map(() => [[0, 0, 0], [1, 0, 0], [0, 1, 0]]),
  };
}
export const EMPTY: Brep = { points: [], edges: [], faces: [], groups: [] };

// ───────── 位置和平面 ─────────
export const compareGrid = (a: Grid, b: Grid): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export const add = (a: Grid, b: Grid): Grid => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Grid, b: Grid): Grid => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const gridText = (p: Grid): string => `(${p.join(",")})`;
/** 整份挪一段。绘图轴跟着挪。 */
export const moved = (b: Brep, by: Grid): Brep => {
  const three = (p: Plane): Plane => [add(p[0], by), add(p[1], by), add(p[2], by)];
  return { points: b.points.map((p) => ({ ...p, at: add(p.at, by) })), edges: b.edges, faces: b.faces.map((f) => ({ ...f, plane: three(f.plane) })), groups: b.groups.map(three) };
};

/** 平面的值（精确）：约到最简、头一个不是 0 的分量为正的法向 n，和 n·p。三个位置共线 = null。写法不同的同一张平面交同一个。 */
export function planeValue(plane: Plane): { readonly n: GridVector; readonly d: bigint } | null {
  const basis = planeGridBasis(plane.flat(), 0);
  if (!basis) return null;
  const first = basis.n.find((x) => x !== 0n)!, n: GridVector = first > 0n ? basis.n : [-basis.n[0], -basis.n[1], -basis.n[2]];
  return { n, d: dotGrid(n, [BigInt(plane[0][0]), BigInt(plane[0][1]), BigInt(plane[0][2])]) };
}
/** 一圈正交投到平面上的有向面积的两倍，乘上 |n|：正 = 从 n 那一侧看逆时针。 */
export function turning(n: GridVector, loop: readonly Grid[]): bigint {
  let sum = 0n;
  for (let i = 1; i + 1 < loop.length; i++) sum += dotGrid(n, crossGrid(gridDifference([...loop[i], ...loop[0]], 0, 3), gridDifference([...loop[i + 1], ...loop[0]], 0, 3)));
  return sum;
}

// ───────── 一圈、一张面的规范写法 ─────────
const compareLists = (a: readonly number[], b: readonly number[]): number => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
/** 不看从哪数起：字典序最小的那一种转法。同一个点可以经过几次。 */
export function rotated(loop: readonly number[]): number[] {
  let best = [...loop];
  for (let i = 1; i < loop.length; i++) { const x = [...loop.slice(i), ...loop.slice(0, i)]; if (compareLists(x, best) < 0) best = x; }
  return best;
}
/** 也不看朝哪个方向存。 */
export const undirected = (loop: readonly number[]): number[] => { const a = rotated(loop), b = rotated([...loop].reverse()); return compareLists(a, b) <= 0 ? a : b; };
/** 一张面的名字：各圈经过的位置（外圈在前，洞排好序，各圈规范化）。同一个归属里没有两张面同名（定义页 D3 第 8 条）。 */
export type FaceName = readonly (readonly Grid[])[];
const nameText = (name: FaceName): string => name.map((loop) => loop.map(gridText).join("")).join(" 洞 ");
/** 位置照坐标的大小排，所以整份挪一段之后名字也只是跟着挪。 */
function inOrder(b: Brep): { readonly order: readonly number[]; readonly rank: readonly number[] } {
  const order = b.points.map((_, i) => i).sort((p, q) => compareGrid(b.points[p].at, b.points[q].at) || b.points[p].group - b.points[q].group), rank: number[] = [];
  order.forEach((p, i) => { rank[p] = i; });
  return { order, rank };
}
function faceNamer(b: Brep): (f: BrepFace) => number[][] {
  const { order, rank } = inOrder(b);
  return (f) => { const [outer, ...holes] = f.loops.map((l) => undirected(l.map((p) => rank[p]))); return [outer, ...holes.sort(compareLists)].map((l) => l.map((i) => order[i])); };
}

/** 照坐标的先后排的点、边、面：挑下一步的目标用。和行号、和整份挪到哪里都没有关系。group = 只要这个归属的。 */
export function targets(b: Brep, group = -1): { readonly points: readonly Grid[]; readonly edges: readonly Segment[]; readonly faces: readonly FaceName[] } {
  const { order, rank } = inOrder(b), name = faceNamer(b), at = (p: number): Grid => b.points[p].at;
  const mine = (p: number): boolean => b.points[p].group === group;
  const edges = b.edges.filter((e) => mine(e.ends[0])).map((e) => [...e.ends].sort((p, q) => rank[p] - rank[q])).sort((x, y) => rank[x[0]] - rank[y[0]] || rank[x[1]] - rank[y[1]]);
  const faces = b.faces.filter((f) => mine(f.loops[0][0])).map(name);
  const ranks = (f: readonly (readonly number[])[]): number[] => f.flatMap((l) => [...l.map((p) => rank[p]), -1]);
  return {
    points: order.filter(mine).map(at), edges: edges.map(([p, q]): Segment => [at(p), at(q)]),
    faces: faces.sort((x, y) => compareLists(ranks(x), ranks(y))).map((f) => f.map((l) => l.map(at))),
  };
}

/** 照位置在表里找行；没有 = 抛。group = 组的行号。 */
export function locate(r: PlanarBrepRead, group = -1): { point(at: Grid): number; edge(ends: Segment): number; face(name: FaceName): number } {
  const { brep, rows } = brepInTable(r), mine = group < 0 ? -1 : rows.group.indexOf(group), points = new Map<string, number>(), faces = new Map<string, number>(), name = faceNamer(brep);
  brep.points.forEach((p, i) => { if (p.group === mine) points.set(gridText(p.at), rows.point[i]); });
  brep.faces.forEach((f, i) => { if (brep.points[f.loops[0][0]].group === mine) faces.set(nameText(name(f).map((l) => l.map((p) => brep.points[p].at))), rows.face[i]); });
  const need = (row: number | undefined, what: string): number => { if (row === undefined || row < 0) throw new Error(`这份几何里没有${what}`); return row; };
  const point = (at: Grid): number => need(points.get(gridText(at)), `点 ${gridText(at)}`);
  return { point, edge: ([a, b]) => need(r.edgeBetween(point(a), point(b)), `边 ${gridText(a)}–${gridText(b)}`), face: (f) => need(faces.get(nameText(f)), `面 ${nameText(f)}`) };
}

// ───────── 照 D7 比 ─────────
/** 可以不比的几样（和老内核对标时，它没有的、意思不一样的另列）。 */
export type Part = "plane" | "front" | "marks";
/** 一个归属写成一行行字：点、无向的边、面（平面的值、正侧、各圈）。不看编号、先后、从哪数起、朝哪存、平面怎么写。 */
function linesOf(b: Brep, group: number, without: ReadonlySet<Part>): string[] {
  const at = (p: number): Grid => b.points[p].at, mine = (p: number): boolean => b.points[p].group === group, seen = new Set<string>(), lines: string[] = [], name = faceNamer(b);
  const marks = (xs: readonly string[]): string => (without.has("marks") || !xs.length ? "" : ` [${[...xs].sort().join(" ")}]`);
  b.points.forEach((p, i) => {
    if (!mine(i)) return;
    const text = `点 ${gridText(p.at)}`;
    if (seen.has(text)) throw new Error(`同一个归属里两个点在同一处 ${gridText(p.at)}：照位置认不出谁是谁，比不了`);
    seen.add(text); lines.push(text);
  });
  for (const e of b.edges) if (mine(e.ends[0])) lines.push(`边 ${[...e.ends].map(at).sort(compareGrid).map(gridText).join("–")}${marks(e.marks)}`);
  for (const f of b.faces) {
    if (!mine(f.loops[0][0])) continue;
    const value = planeValue(f.plane), turn = value ? turning(value.n, f.loops[0].map(at)) : 0n;
    const front = turn === 0n ? "正侧定不出" : (turn > 0n) !== f.frontClockwise ? "正侧 +n" : "正侧 −n";
    lines.push(`面 ${nameText(name(f).map((l) => l.map(at)))}${without.has("plane") ? "" : value ? ` 平面 n=(${value.n.join(",")}) n·p=${value.d}` : " 平面定不出"}${without.has("front") ? "" : ` ${front}`}${marks(f.marks)}`);
  }
  return lines.sort();
}
function extra(a: readonly string[], b: readonly string[]): string[] { const left = [...b]; return a.filter((x) => { const i = left.indexOf(x); if (i < 0) return true; left.splice(i, 1); return false; }); }
/** 两份是不是同一份几何（定义页 D7）。是 = null；不是 = 说头几处和一共几处。组不看组号、不看绘图轴：照里面的东西一组对一组。 */
export function difference(a: Brep, b: Brep, options: { readonly without?: readonly Part[]; readonly names?: readonly [string, string] } = {}): string | null {
  const without = new Set(options.without ?? []), [A, B] = options.names ?? ["前一份", "后一份"];
  const whole = (x: Brep): { loose: string[]; groups: string[] } => ({ loose: linesOf(x, -1, without), groups: x.groups.map((_, g) => linesOf(x, g, without).join("\n")) });
  const x = whole(a), y = whole(b), said: string[] = [];
  const say = (where: string, only: readonly string[], other: readonly string[]): void => { for (const l of only) said.push(`${where}只有${A}有：${l}`); for (const l of other) said.push(`${where}只有${B}有：${l}`); };
  say("", extra(x.loose, y.loose), extra(y.loose, x.loose));
  const ga = extra(x.groups, y.groups), gb = extra(y.groups, x.groups);
  if (ga.length === 1 && gb.length === 1) say("组里", extra(ga[0].split("\n"), gb[0].split("\n")), extra(gb[0].split("\n"), ga[0].split("\n")));
  else say("整组", ga, gb);
  return said.length ? `${said.length} 处不一样\n        ${said.slice(0, 6).join("\n        ")}${said.length > 6 ? "\n        …" : ""}` : null;
}

// ───────── 写进一份空的表；换一套行号 ─────────
export type Random = () => number;
export const shuffle = <T>(xs: readonly T[], rnd: Random): T[] => { const out = [...xs]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
/** 同一张平面的另一种写法：三个位置换先后，或者换成平行四边形的另一个角（不出坐标的范围才换）。 */
function planeOtherwise(plane: Plane, rnd: Random): Plane {
  const [a, b, c] = shuffle(plane, rnd), d = add(b, sub(c, a));
  return rnd() < 0.5 && d.every((x) => Math.abs(x) <= PLANAR_BREP_GRID.coordinateLimit) ? [b, d, c] : [a, b, c];
}
/** 把一份几何写进一份空的表（一段里）。给 rnd = 换一套写法，照 D7 还是同一份：行的先后、边的两头、圈从哪数起、整张面反着存（正背位一起翻）、洞的先后、平面的三个位置都打乱，
 *  中间混着另一块、写完删掉：这一步里留着空号，落定时后面的行搬上来填。 */
export function writeBrep(w: PlanarBrepWrite, b: Brep, rnd?: Random): void {
  const mix = <T>(xs: readonly T[]): T[] => (rnd ? shuffle(xs, rnd) : [...xs]), flip = (): boolean => !!rnd && rnd() < 0.5;
  // 混在里面、最后删掉的一块：一个三角形
  const junk: Grid[] = rnd ? [[1, 2, 3], [4, 5, 6], [7, 8, 10]] : [], n = b.points.length, points = [...b.points, ...junk.map((at) => ({ at, group: -1 }))];
  const edges: BrepEdge[] = [...b.edges, ...junk.map((_, i): BrepEdge => ({ ends: [n + i, n + ((i + 1) % 3)], marks: [] }))];
  const faces: BrepFace[] = [...b.faces, ...(rnd ? [{ plane: junk as unknown as Plane, frontClockwise: false, loops: [[n, n + 1, n + 2]], marks: [] }] : [])];
  const groupRow: number[] = [], pointRow: number[] = [];
  for (const g of mix(b.groups.map((_, i) => i))) groupRow[g] = w.addGroup(b.groups[g]);
  for (const p of mix(points.map((_, i) => i))) pointRow[p] = w.addPoints(points[p].at, points[p].group < 0 ? -1 : groupRow[points[p].group]);
  const edgeOrder = mix(edges.map((_, i) => i)), faceOrder = mix(faces.map((_, i) => i));
  const firstEdge = w.addEdges(edgeOrder.flatMap((e) => (flip() ? [...edges[e].ends].reverse() : edges[e].ends).map((p) => pointRow[p])));
  const { faces: faceRows } = w.setLoops(faceOrder.map((i) => {
    const f = faces[i], back = flip();
    const stored = (loop: readonly number[]) => { const from = rnd ? Math.floor(rnd() * loop.length) : 0, turned = [...loop.slice(from), ...loop.slice(0, from)]; return { corners: (back ? turned.reverse() : turned).map((p) => ({ point: pointRow[p] })) }; };
    return { face: -1, outer: stored(f.loops[0]), holes: mix(f.loops.slice(1)).map((l) => ({ hole: -1, loop: stored(l) })), plane: rnd ? planeOtherwise(f.plane, rnd) : f.plane, frontClockwise: f.frontClockwise !== back };
  }));
  for (const domain of ["edge", "face"] as const) for (const name of MARKS[domain]) {
    const on = domain === "edge" ? edgeOrder.flatMap((e, i) => (edges[e].marks.includes(name) ? [firstEdge + i] : [])) : faceOrder.flatMap((f, i) => (faces[f].marks.includes(name) ? [faceRows[i]] : []));
    if (!on.length) continue;
    w.ensureColumn(domain, PLANAR_BREP_GEOMETRY_TYPE.builtinColumns!.find((c) => c.domains.includes(domain) && c.spec.name === name)!.spec);
    w.write(domain, name, on, on.map(() => 1));
  }
  if (!rnd) return;
  w.setLoops([], [faceRows[faceOrder.indexOf(faces.length - 1)]]);
  w.removeEdges(edgeOrder.flatMap((e, i) => (e >= b.edges.length ? [firstEdge + i] : [])));
  w.removePoints(pointRow.slice(n));
}
