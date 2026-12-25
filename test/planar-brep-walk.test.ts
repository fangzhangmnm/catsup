// test/planar-brep-walk.test.ts —— BRep 工单第 32 刀：planar-brep 的公共随机乱走本身对不对。
// created 2026-12-25 by Claude Code。结算机和动词还没有，走的是几个只用底座原子写的小步，做完都合定义页 D3；
//   再拿故意做错的步喂它，看每一种错它都抓得到、说得出是哪一种。真的结算和命令从第 35、39 刀起接到同一个 walkBrep 上。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandCanceled } from "../src/document-model/command-registry/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { Grid, LoopSpec, Plane } from "../src/systems/planar-brep/index.ts";
import { compareSegments } from "../src/utilities/exact-math/distance.ts";
import type { Candidates } from "../ai-docs/20261222-planar-brep-engine-proposal.d.ts";
import { G } from "./planar-brep-base-kit.ts";
import { cleanOps, type Verbs } from "./planar-brep-compare-kit.ts";
import { SAMPLES } from "./planar-brep-samples.ts";
import { add, compareGrid, gridText, locate, planeValue, sub, targets, type Brep, type FaceName, type Random } from "./planar-brep-shape.ts";
import { opsAsSteps, ORIGINS, productCandidates, walkBrep, type Picker, type Stand, type WalkOptions, type WalkStep } from "./planar-brep-walk-kit.ts";

// ───────── 只用底座原子写的小步 ─────────
const pick = <T>(rnd: Random, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const mm = (rnd: Random, from: number, wide: number): number => 1000 * (from + Math.floor(rnd() * wide));
const xyz = ([x, y, z]: Grid) => ({ x, y, z });
const samePlace = (a: Grid, b: Grid): boolean => compareGrid(a, b) === 0;
const cross = (a: Grid, b: Grid): Grid => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Grid, b: Grid): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 一张散几何的面连它的平面、正侧，圈照存着的走向。 */
interface Side { readonly name: FaceName; readonly loops: readonly (readonly Grid[])[]; readonly plane: Plane; readonly clockwise: boolean }
function sides(b: Brep): readonly Side[] {
  const at = (l: readonly number[]): Grid[] => l.map((p) => b.points[p].at), key = (l: readonly Grid[]): string => [...l].map(gridText).sort().join();
  const mine = b.faces.filter((f) => b.points[f.loops[0][0]].group < 0);
  return targets(b).faces.map((name) => { const f = mine.find((x) => x.loops.length === name.length && key(at(x.loops[0])) === key(name[0]))!; return { name, loops: f.loops.map(at), plane: f.plane, clockwise: f.frontClockwise }; });
}
/** 一条新线和散几何里别的边、点都隔得开（公共端点除外）。 */
const clear = (b: Brep, p: Grid, q: Grid): boolean => {
  const { edges, points } = targets(b), ends = (x: Grid): boolean => samePlace(x, p) || samePlace(x, q);
  return edges.every(([c, d]) => ends(c) || ends(d) || compareSegments(xyz(p), xyz(q), xyz(c), xyz(d), 20) > 0) && points.every((x) => ends(x) || compareSegments(xyz(p), xyz(q), xyz(x), xyz(x), 20) > 0);
};
/** 照位置加一片：点、边、面。边的先后和两头、面的先后都不算数。 */
function build(s: Stand, points: readonly Grid[], edges: readonly (readonly [number, number])[], faces: readonly { readonly loops: readonly (readonly number[])[]; readonly plane: Plane; readonly clockwise: boolean }[]): void {
  s.segment((w) => {
    const order = s.mix(points.map((_, i) => i)), first = w.addPoints(order.flatMap((i) => [...points[i]]), -1), row = (i: number): number => first + order.indexOf(i);
    w.addEdges(s.mix(edges).flatMap(([p, q]) => [row(p), row(q)]));
    const loop = (l: readonly number[]): LoopSpec => ({ corners: l.map((p) => ({ point: row(p) })) });
    w.setLoops(s.mix(faces).map((f) => ({ face: -1, outer: loop(f.loops[0]), holes: f.loops.slice(1).map((l) => ({ hole: -1, loop: loop(l) })), plane: f.plane, frontClockwise: f.clockwise })));
  });
}
/** 几张面换成另外几张（点都在、边先加后删）。 */
function replace(s: Stand, gone: readonly FaceName[], made: readonly Omit<Side, "name">[], edges: { readonly add?: readonly (readonly [Grid, Grid])[]; readonly remove?: readonly (readonly [Grid, Grid])[] } = {}): void {
  s.segment((w, at) => {
    const loop = (l: readonly Grid[]): LoopSpec => ({ corners: l.map((p) => ({ point: at.point(p) })) }), dead = (edges.remove ?? []).map((e) => at.edge(e));
    w.addEdges(s.turned(edges.add ?? []).flatMap(([p, q]) => [at.point(p), at.point(q)]));
    w.setLoops(s.mix(made).map((f) => ({ face: -1, outer: loop(f.loops[0]), holes: f.loops.slice(1).map((l) => ({ hole: -1, loop: loop(l) })), plane: f.plane, frontClockwise: f.clockwise })), s.mix(gone).map((f) => at.face(f)));
    w.removeEdges(dead);
  });
}
/** 靠边连着、或者在同一张面上的点是一块。 */
function pieceOf(b: Brep, from: number): readonly number[] {
  const mine = new Set([from]);
  for (let size = 0; size < mine.size;) { size = mine.size; for (const l of [...b.edges.map((e) => e.ends), ...b.faces.map((f) => f.loops.flat())]) if (l.some((p) => mine.has(p))) for (const p of l) mine.add(p); }
  return [...mine];
}
const ring4 = (o: Grid, u: Grid, v: Grid): Grid[] => [o, add(o, u), add(add(o, u), v), add(o, v)];
const CUBE = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] as const;

const smallSteps: Picker = (rnd, origin) => (b) => {
  /** 比现有的都靠 +X 的一处空地。 */
  const beyond = (): Grid => { const y = mm(rnd, 0, 20), z = mm(rnd, 0, 20), x = mm(rnd, 1, 5); return [b.points.length ? Math.max(...b.points.map((p) => p.at[0])) + x : origin[0] + x, origin[1] + y, origin[2] + z]; };
  const axis = (k: number, by: number): Grid => [k === 0 ? by : 0, k === 1 ? by : 0, k === 2 ? by : 0], faces = sides(b), { edges, points } = targets(b), plain = faces.filter((f) => f.loops.length === 1);
  const kinds: Record<string, () => WalkStep["run"] | null> = {
    加线: () => { const p = beyond(), q = add(p, [mm(rnd, 1, 4), mm(rnd, 0, 4), mm(rnd, 0, 4)]); return (s) => build(s, [p, q], [[0, 1]], []); },
    加方片: () => {
      const k = Math.floor(rnd() * 3), r = ring4(beyond(), axis(k, mm(rnd, 1, 4)), axis((k + 1) % 3, mm(rnd, 1, 4))), clockwise = rnd() < 0.5;
      return (s) => build(s, r, [[0, 1], [1, 2], [2, 3], [3, 0]], [{ loops: [[0, 1, 2, 3]], plane: [r[0], r[1], r[2]], clockwise }]);
    },
    加方盒: () => {
      const low = ring4(beyond(), axis(0, mm(rnd, 1, 4)), axis(1, mm(rnd, 1, 4))), up = axis(2, mm(rnd, 1, 4)), at = [...low, ...low.map((p) => add(p, up))];
      return (s) => build(s, at, [0, 1, 2, 3].flatMap((i): [number, number][] => [[i, (i + 1) % 4], [4 + i, 4 + ((i + 1) % 4)], [i, 4 + i]]), CUBE.map((l) => ({ loops: [l], plane: [at[l[0]], at[l[1]], at[l[2]]], clockwise: false })));
    },
    切边: () => {   // 切在正中间
      const long = edges.filter(([p, q]) => { const d = sub(q, p); return d.every((x) => x % 2 === 0) && Math.hypot(...d) >= 1000; });
      if (!long.length) return null;
      const [p, q] = pick(rnd, long), d = sub(q, p), half: Grid = [p[0] + d[0] / 2, p[1] + d[1] / 2, p[2] + d[2] / 2];
      return (s) => s.segment((w, at) => { w.splitEdges([{ edge: at.edge([p, q]), positions: [half] }]); });
    },
    切面: () => {   // 外圈上两个角之间拉一条，里面没有别的东西
      if (!plain.length) return null;
      const f = pick(rnd, plain), ring = f.loops[0], n = ring.length, i = Math.floor(rnd() * n), j = Math.floor(rnd() * n);
      if ((i + 1) % n === j || (j + 1) % n === i || i === j || new Set(ring.map(gridText)).size < n || edges.some(([p, q]) => [p, q].every((x) => samePlace(x, ring[i]) || samePlace(x, ring[j]))) || !clear(b, ring[i], ring[j])) return null;
      const u = sub(ring[1], ring[0]), normal = ring.map((p) => cross(u, sub(p, ring[0]))).find((x) => x.some((v) => v !== 0))!, turn = ring.map((p) => Math.sign(dot(cross(sub(ring[j], ring[i]), sub(p, ring[i])), normal)));
      if (!ring.every((p, k) => { const x = Math.sign(dot(cross(sub(p, ring[(k + n - 1) % n]), sub(ring[(k + 1) % n], p)), normal)), first = Math.sign(dot(cross(sub(ring[1], ring[0]), sub(ring.find((q) => cross(u, sub(q, ring[0])).some((v) => v !== 0))!, ring[0])), normal)); return x === 0 || x === first; }) || !turn.includes(1) || !turn.includes(-1)) return null;   // 只切凸的
      const [a, c] = i < j ? [i, j] : [j, i], half = (loop: readonly Grid[]) => ({ loops: [loop], plane: f.plane, clockwise: f.clockwise });
      return (s) => replace(s, [f.name], [half(ring.slice(a, c + 1)), half([...ring.slice(c), ...ring.slice(0, a + 1)])], { add: [[ring[a], ring[c]]] });
    },
    并面: () => {   // 正好只共一条边、没有别的公共点的两张
      const value = (f: Side): string => { const v = planeValue(f.plane)!; return `${v.n} ${v.d}`; }, found: WalkStep["run"][] = [];
      for (const [i, f] of plain.entries()) for (const g of plain.slice(i + 1)) {
        const common = f.loops[0].filter((p) => g.loops[0].some((q) => samePlace(p, q)));
        if (common.length !== 2 || value(f) !== value(g) || faces.filter((x) => common.every((p) => x.loops.some((l) => l.some((q) => samePlace(p, q))))).length !== 2 || !edges.some((e) => e.every((p) => common.some((q) => samePlace(p, q))))) continue;
        const from = (l: readonly Grid[]): Grid[] => { const n = l.length, k = l.findIndex((p, m) => common.some((q) => samePlace(p, q)) && common.some((q) => samePlace(l[(m + 1) % n], q))); return [...l.slice(k + 1), ...l.slice(0, k + 1)]; };   // 从公共边的后一头数到前一头
        const one = from(f.loops[0]), two = samePlace(from(g.loops[0])[0], one[one.length - 1]) ? from(g.loops[0]) : from(g.loops[0]).reverse();
        found.push((s) => replace(s, [f.name, g.name], [{ loops: [[...one, ...two.slice(1, -1)]], plane: f.plane, clockwise: f.clockwise }], { remove: [[one[0], one[one.length - 1]]] }));
      }
      return found.length ? pick(rnd, found) : null;
    },
    开窗: () => {   // 横平竖直的四边形里挖一个，窗里也留一张面
      const wide = plain.filter((f) => { const l = f.loops[0]; return l.length === 4 && l.every((p, i) => { const d = sub(l[(i + 1) % 4], p).filter((x) => x !== 0); return d.length === 1 && Math.abs(d[0]) >= 1000; }); });
      if (!wide.length) return null;
      const f = pick(rnd, wide), [o, a, , c] = f.loops[0], u = sub(a, o), v = sub(c, o), at = (s: number, t: number): Grid => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t];
      const hole = [at(0.25, 0.25), at(0.25, 0.75), at(0.75, 0.75), at(0.75, 0.25)], clockwise = rnd() < 0.5;
      return (s) => { build(s, hole, [[0, 1], [1, 2], [2, 3], [3, 0]], [{ loops: [[0, 1, 2, 3]], plane: f.plane, clockwise }]); replace(s, [f.name], [{ ...f, loops: [f.loops[0], hole] }]); };
    },
    搭桥: () => {
      const f = faces.filter((x) => x.loops.length > 1)[0];
      if (!f) return null;
      const [outer, hole, ...rest] = f.loops, i = Math.floor(rnd() * outer.length), j = Math.floor(rnd() * hole.length);
      if (!clear(b, outer[i], hole[j])) return null;
      const round = (l: readonly Grid[], k: number): Grid[] => [...l.slice(k), ...l.slice(0, k + 1)];
      return (s) => replace(s, [f.name], [{ ...f, loops: [[...round(outer, i), ...round(hole, j)], ...rest] }], { add: [[outer[i], hole[j]]] });
    },
    擦面: () => { if (!faces.length) return null; const gone = faces.filter(() => rnd() < 0.2); return gone.length ? (s) => replace(s, gone.map((f) => f.name), []) : null; },
    挪一块: () => {
      if (!points.length) return null;
      const p = pick(rnd, points), piece = pieceOf(b, b.points.findIndex((x) => x.group < 0 && samePlace(x.at, p))).map((i) => b.points[i].at), low = Math.min(...piece.map((q) => q[0])), by = sub(beyond(), [low, origin[1], origin[2]]);
      const mine = faces.filter((f) => f.loops[0].some((q) => piece.some((x) => samePlace(x, q))));
      return (s) => s.segment((w, at) => { const list = s.mix(piece), rows = mine.map((f) => at.face(f.name)); w.movePoints(list.map((q) => at.point(q)), list.flatMap((q) => [...add(q, by)])); w.setPlanes(rows, mine.flatMap((f) => f.plane.flatMap((q) => [...add(q, by)]))); });
    },
    收成组: () => { if (!points.length) return null; const p = pick(rnd, points), piece = pieceOf(b, b.points.findIndex((x) => x.group < 0 && samePlace(x.at, p))).map((i) => b.points[i].at); return (s) => s.segment((w, at) => { w.setGroup(s.mix(piece).map((q) => at.point(q)), w.addGroup()); }); },
    拆组: () => (b.groups.length ? (s) => s.segment((w) => { for (let g = 0; g < w.end("group"); g++) if (w.alive("group", g)) { w.setGroup(Array.from({ length: w.end("point") }, (_, i) => i).filter((i) => w.alive("point", i) && w.group(i) === g), -1); w.removeGroup(g); } }) : null),
    // 拒的三种：一格没写就拒、写过了才拒、什么都没写就算做了
    先拒: () => () => { throw new CommandCanceled({ code: "nothing_here" }); },
    写过再拒: () => { const p = beyond(); return (s) => { build(s, [p, add(p, [5000, 0, 0])], [[0, 1]], []); throw new CommandCanceled({ code: "too_late", why: gridText(p) }); }; },
    空走: () => () => {},
  };
  const name = pick(rnd, [..."加方片 加方盒 切边 切边 切面 切面 切面 并面 并面 开窗 开窗 搭桥 挪一块".split(" "), ...(rnd() < 0.5 ? "加线 擦面 收成组 拆组 先拒 写过再拒 空走".split(" ") : [])]), run = kinds[name]();
  return run && { name, run };
};

// ───────── 故意做错的步 ─────────
const HERE: readonly Grid[] = [[0, 0, 0]];
/** 从「方盒」起走一步，交回它抱怨了什么；没抱怨 = 空字。种子多给几个：换行号、换先后是随机的，不是每次都换得出不一样。 */
async function complaint(run: WalkStep["run"], options: Partial<WalkOptions> = {}): Promise<string> {
  try { await walkBrep({ seeds: [1, 2, 3, 4, 5, 6], steps: 1, origins: HERE, start: SAMPLES["方盒"], pick: () => () => ({ name: "做错的", run }), ...options }); } catch (e) { return (e as Error).message; }
  return "";
}
const box = SAMPLES["方盒"], corner = targets(box).points[0];
const aside = (k: number): readonly [Grid, Grid] => [add(corner, [0, 100_000, k * 1000]), add(corner, [5000, 100_000, k * 1000])];
const line = (s: Stand, k: number): void => build(s, [...aside(k)], [[0, 1]], []);

describe("planar-brep 的公共随机乱走", () => {
  it("只用底座原子写的小步：三个原点各走一遍，每一步都查得过", async () => {
    const { met, steps } = await walkBrep({ seeds: walkSeeds(Array.from({ length: 40 }, (_, i) => i + 1), 4), steps: 30, pick: smallSteps });
    assert(steps > 100, `走了 ${steps} 步`);
    for (const what of ["加线 成", "加方片 成", "加方盒 成", "切边 成", "切面 成", "并面 成", "开窗 成", "搭桥 成", "擦面 成", "挪一块 成", "收成组 成", "拆组 成", "先拒 拒", "写过再拒 拒", "空走 成"]) covered((met[what] ?? 0) >= 10, `${what} ${met[what] ?? 0} 次`);
  });
  it("对标用的操作和动词表也走得起来", async () => {
    const verbs: Verbs = { erase_faces: (g, op, b) => { g.runOpen([G], (tables) => { const w = b.writing(tables), at = locate(w); w.setLoops([], op.faces.map((f) => at.face(f))); }); } };
    const { met } = await walkBrep({ seeds: [1, 2], steps: 5, origins: ORIGINS.slice(0, 2), start: box, pick: opsAsSteps(verbs, (rnd, origin) => cleanOps(rnd, ["erase_faces"], origin)) });
    eq(met["erase_faces 成"], 20);
  });

  it("对的一步：不抱怨", async () => { eq(await complaint((s) => line(s, 0)), ""); });
  it("照行号挑东西 = 抓到，说是换行号引起的", async () => {
    const said = await complaint((s) => s.segment((w) => { w.setLoops([], [0]); }));
    assert(/换一份表/.test(said) && /只换行号和存法也不对|只换行号和存法、/.test(said) && !/只换输入/.test(said), said);
  });
  it("只在有的行号上才拒 = 抓到", async () => {
    const said = await complaint((s) => { if (gridText(s.b.read().position(0)) === gridText(corner)) throw new CommandCanceled({ code: "no" }); line(s, 0); });
    assert(/原来拒了（no），这一份做了/.test(said), said);
  });
  it("结果看输入的先后 = 抓到，说是输入的先后引起的", async () => {
    const said = await complaint((s) => line(s, s.mix([0, 1, 2, 3])[0]));
    assert(/换一份表/.test(said) && /只换输入的先后/.test(said) && !/只换行号/.test(said), said);
  });
  it("结果看线段写的是哪一头在前 = 抓到", async () => {
    const said = await complaint((s) => { const [[p]] = s.turned([aside(0)]); build(s, [p, add(p, [0, 0, 5000])], [[0, 1]], []); });
    assert(/只换输入的先后和线段的两头/.test(said), said);
  });
  it("结果看候选的先后、没有自己再筛一遍 = 抓到", async () => {
    const near = (s: Stand): number[] => [...s.candidates.points(G).near(corner, 20).points];
    const first = await complaint((s) => { const at = s.b.read().position(near(s)[0]); build(s, [add(at, [0, 100_000, 0]), add(at, [0, 100_000, 9000])], [[0, 1]], []); });
    assert(/候选多几个、换了先后，结果不一样/.test(first), first);
    const count = await complaint((s) => line(s, near(s).length));
    assert(/候选多几个/.test(count), count);
  });
  it("用了绝对的坐标 = 在别的原点上抓到", async () => {
    const far: Picker = () => (b) => { const [p] = targets(b).points, q = add(p, [0, 100_000, p[0] > 1e12 ? 1000 : 0]); return { name: "做错的", run: (s) => build(s, [q, add(q, [5000, 0, 0])], [[0, 1]], []) }; };
    const said = await complaint(() => {}, { origins: ORIGINS, pick: far });
    assert(/挪到这里做，结果不一样/.test(said) && said.includes(gridText(ORIGINS[1])), said);
    const picky: Picker = (_rnd, origin) => () => (origin[0] === 0 ? { name: "只在原点做", run: (s) => line(s, 0) } : null);
    const steps = await complaint(() => {}, { origins: ORIGINS, pick: picky });
    assert(/头一个原点上做了 1 步，这里 0 步/.test(steps), steps);
  });
  it("做完不合定义 = 自检抓到，说得出哪一条", async () => {
    const said = await complaint((s) => build(s, [add(corner, [5, 5, 5]), add(corner, [0, 100_000, 0])], [[0, 1]], []));
    assert(/自检 \d+ 处不合/.test(said) && /distance/.test(said) && !/换一份表/.test(said), said);
  });
  it("抛的不是「做不了」= 一路抛出来，带着种子和第几步", async () => {
    const said = await complaint((s) => { line(s, 0); throw new Error("程序错"); });
    assert(/种子 1、原点 \(0,0,0\)、第 0 步「做错的」/.test(said) && /程序错/.test(said), said);
  });
  it("产品的候选漏了 = 抓到", async () => {
    const lying = (what: "points" | "faces") => (d: Document): Candidates => {
      const c = productCandidates(d);
      return what === "points" ? { ...c, points: (g) => ({ near: (t, x) => { const n = c.points(g).near(t, x); return { points: n.points, edges: n.edges.slice(1) }; } }) } : { ...c, faces: (g) => ({ intersecting: (lo, hi) => [...c.faces(g).intersecting(lo, hi)].slice(1) }) };
    };
    for (const [what, table] of [["points", "edge"], ["faces", "face"]] as const) { const said = await complaint((s) => line(s, 0), { candidates: lying(what) }); assert(/候选/.test(said) && said.includes(`漏了 ${table}`), said); }
  });
  it("一步里没写完的事留到下一步 = 抓到（换一份表做的时候没有那一份记性）", async () => {
    let left = 0;
    const said = await complaint((s) => line(s, left++));
    assert(/结果不一样/.test(said), said);
  });
});
