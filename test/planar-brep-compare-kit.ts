// test/planar-brep-compare-kit.ts —— 把同一串操作喂给两台引擎，每一步照定义页 D7 比。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。规矩 = ai-docs/20261222-planar-brep-engine-proposal.md 第十节第 1、2 条。
//
// 操作只用位置说话（点的格、边的两头、面的各圈经过的位置），不带行号，所以同一句话两台都听得懂，挪一段、打乱行号之后也还是那一句。
// 两台：老内核（oldKernel，只有散几何）；新 API（newDocument，动词由第 39–42 刀往 verbs 里加）。以后别的对照（不剪枝的整份算法）也照 Engine 写一台。
// 老内核不是标准：两边不一样 = 记一条 Divergence，写明从哪份几何、哪个操作开始不一样，是不是意料之中由叫的人判（explain）；
//   一条也不丢。记下之后从两台都装得下的一份接着跑剩下的。
import { Kernel } from "../src/kernel/kernel.ts";
import { fromLattice3, toLattice3 } from "../src/kernel/exact/lattice.ts";
import type { Pt3 } from "../src/kernel/geom.ts";
import type { DocumentGesture, Registration } from "../src/document-model/document/index.ts";
import type { Grid, Plane, Segment } from "../src/systems/planar-brep/index.ts";
import { bench, step as stepOn, type Bench } from "./planar-brep-base-kit.ts";
import { add, brepOf, difference, EMPTY, gridText, shuffle, sub, targets, undirected, writeBrep, type Brep, type FaceName, type Part, type Random } from "./planar-brep-shape.ts";

/** 一步。后面的刀要新的动词就往这里加一种。 */
export type Op =
  /** 画线：长面照画线的规矩。 */
  | { readonly op: "draw"; readonly segments: readonly Segment[] }
  | { readonly op: "erase_edges"; readonly edges: readonly Segment[] }
  /** 只删面，边留着。 */
  | { readonly op: "erase_faces"; readonly faces: readonly FaceName[] }
  | { readonly op: "move_points"; readonly moves: readonly (readonly [from: Grid, to: Grid])[] }
  /** 推拉：沿面的法向走 distance 格；toward = 往法向的哪一侧（和法向的点积要大于 0）。 */
  | { readonly op: "push_pull"; readonly face: FaceName; readonly toward: Grid; readonly distance: number };
export type Verb = Op["op"];

export interface Engine {
  readonly name: string;
  /** 换成这一份几何。装不下 = 交回为什么（原来的留着）。 */
  load(b: Brep): string | null;
  brep(): Brep;
  /** 做一步。null = 做了；一句话 = 拒了，什么都没变。操作点名的东西不在、没有这个动词 = 抛：那是喂的人错了，不是拒。 */
  run(op: Op): string | null;
}

// ───────── 老内核 ─────────
const metres = (p: Grid): Pt3 => fromLattice3({ x: p[0], y: p[1], z: p[2] });
const grid = (p: Pt3): Grid => { const { x, y, z } = toLattice3(p); return [x + 0, y + 0, z + 0]; };
/** 老内核的平面是法向和距离（float64），换成圈上三个相隔远的格点；和它自己的平面值可以差一点，所以和它对标时平面另列。 */
function planeOn(loop: readonly Grid[]): Plane {
  const far = (from: (p: Grid) => number): Grid => loop.reduce((best, p) => (from(p) > from(best) ? p : best));
  const d = (p: Grid, q: Grid): number[] => p.map((x, i) => x - q[i]), a = loop[0], b = far((p) => Math.hypot(...d(p, a))), u = d(b, a);
  return [a, b, far((p) => { const w = d(p, a); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); })];
}
/** 老内核没有组；正侧、平面的值、平滑的意思和新的不一样。对标时 without 里写上这三样。 */
export const OLD_KERNEL_LACKS: readonly Part[] = ["front", "plane", "marks"];
export function oldKernel(options: { readonly settleMode?: "local" | "global" } = {}): Engine {
  let k = new Kernel(options);
  const brep = (): Brep => {
    const vs = k.vertices(), row = new Map(vs.map((v, i) => [v.id, i])), at = vs.map((v) => grid(v)), byPlace = new Map(at.map((p, i) => [gridText(p), i]));
    const loop = (ring: readonly Pt3[]): number[] => ring.map((p) => byPlace.get(gridText(grid(p)))!);
    return {
      points: at.map((p) => ({ at: p, group: -1 })), edges: k.edges().map((e) => ({ ends: [row.get(e.a)!, row.get(e.b)!], marks: [] })),
      faces: k.faces().map((f) => { const r = k.faceRings3(f.id)!; return { plane: planeOn(r.outer.map(grid)), frontClockwise: false, loops: [r.outer, ...r.holes].map(loop), marks: [] }; }), groups: [],
    };
  };
  const vertex = (p: Grid): number => { const v = k.graph.vertexAt(metres(p)); if (v === undefined) throw new Error(`老内核里没有点 ${gridText(p)}`); return v; };
  const edge = ([a, b]: Segment): number => { const e = k.graph.edgeBetween(vertex(a), vertex(b)); if (e === undefined) throw new Error(`老内核里没有边 ${gridText(a)}–${gridText(b)}`); return e; };
  const face = (name: FaceName) => {
    const text = (loops: readonly (readonly number[])[]): string => { const [outer, ...holes] = loops.map((l) => undirected(l).join()); return [outer, ...holes.sort()].join("|"); }, want = text(name.map((l) => l.map(vertex)));
    const found = k.faces().find((f) => { const r = k.faceRings3(f.id)!; return text([r.outer, ...r.holes].map((l) => l.map((p) => k.graph.vertexAt(p)!))) === want; });
    if (!found) throw new Error(`老内核里没有面 ${name.map((l) => l.map(gridText).join("")).join(" 洞 ")}`);
    return found.id;
  };
  return {
    name: `老内核${options.settleMode === "global" ? "（全局结算）" : ""}`, brep,
    load(b) {
      if (b.groups.length) return "老内核没有组";
      const turned = (loops: readonly (readonly number[])[], n: Pt3): readonly (readonly number[])[] => {   // 它要外圈照自己的法向逆时针
        const ps = loops[0].map((p) => metres(b.points[p].at)), sum = ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length], o = ps[0], u = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }, w = { x: q.x - o.x, y: q.y - o.y, z: q.z - o.z }; return s + n.x * (u.y * w.z - u.z * w.y) + n.y * (u.z * w.x - u.x * w.z) + n.z * (u.x * w.y - u.y * w.x); }, 0);
        return sum > 0 ? loops : loops.map((l) => [...l].reverse());
      };
      try {
        const planes: { n: Pt3; d: number }[] = [], faces = b.faces.map((f, i) => {
          const [p, q, r] = f.plane.map(metres), u = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, w = { x: r.x - p.x, y: r.y - p.y, z: r.z - p.z };
          const c = { x: u.y * w.z - u.z * w.y, y: u.z * w.x - u.x * w.z, z: u.x * w.y - u.y * w.x }, l = Math.hypot(c.x, c.y, c.z), n = { x: c.x / l, y: c.y / l, z: c.z / l };
          planes.push({ n, d: n.x * p.x + n.y * p.y + n.z * p.z });
          const [outer, ...holes] = turned(f.loops, n);
          return { plane: i, outer, holes };
        });
        k = Kernel.fromBrep({ coplanarTol: new Kernel().coplanarTol, vertices: b.points.map((p) => metres(p.at)), edges: b.edges.map((e) => e.ends), planes, faces }, options);
        return null;
      } catch (e) { return `老内核装不下：${(e as Error).message}`; }
    },
    run(op) {
      const before = k.clone();
      const act: () => unknown = op.op === "draw" ? () => k.addEdges(op.segments.map(([a, b]) => [metres(a), metres(b)] as const))
        : op.op === "erase_edges" ? ((ids) => () => k.eraseEdges(ids))(op.edges.map(edge))
        : op.op === "erase_faces" ? ((ids) => () => k.eraseFaces(ids))(op.faces.map(face))
        : op.op === "move_points" ? ((moves) => () => k.moveVertices(moves))(op.moves.map(([from, to]) => ({ id: vertex(from), to: metres(to) })))
        : ((id) => () => { const { n } = k.planeOf(id)!.plane, [x, y, z] = op.toward; return k.pushPull(id, fromLattice3({ x: op.distance, y: 0, z: 0 }).x * (n.x * x + n.y * y + n.z * z < 0 ? -1 : 1)); })(face(op.face));
      try { act(); return null; } catch (e) { k = before; return (e as Error).message; }
    },
  };
}

// ───────── 新 API ─────────
/** 一个动词怎么经 API 做：在开着的手势里叫命令（或者测试自己开一段）。命令说做不了 = 拒。 */
export type Verbs = { readonly [K in Verb]?: (g: DocumentGesture, op: Extract<Op, { op: K }>, b: Bench) => void };
export function newDocument(verbs: Verbs, extra: readonly Registration[] = []): Engine & { readonly bench: Bench } {
  let b = bench({ registrations: extra });
  return {
    name: "新 API", get bench() { return b; },
    load(x) { const next = bench({ registrations: extra }); next.run((w) => writeBrep(w, x)); b = next; return null; },
    brep: () => brepOf(b.read()),
    run(op) {
      const verb = verbs[op.op] as ((g: DocumentGesture, op: Op, b: Bench) => void) | undefined;
      if (!verb) throw new Error(`新 API 这边还没有动词 ${op.op}`);
      return stepOn(b.d, op.op, (g) => verb(g, op, b));
    },
  };
}

// ───────── 一步一步对 ─────────
export interface Divergence {
  readonly step: number; readonly op: Op;
  /** 这一步之前两边一样的那一份：单独重放这一步用。 */
  readonly before: Brep;
  /** 两台各拒了没有（null = 做了）。 */
  readonly said: readonly [string | null, string | null];
  readonly after: readonly [Brep, Brep];
  readonly difference: string;
  /** explain 给的理由：意料之中，依据在哪。null = 没人认，测试该红。 */
  readonly expected: string | null;
  /** 之后从谁的样子接着跑。 */
  readonly resumed: "first" | "second" | "before";
}
export interface Comparison { readonly steps: number; readonly divergences: readonly Divergence[]; /** 每种操作：两边都做了、都拒了几次。 */ readonly met: Readonly<Record<string, number>> }
/** 从 start 起（默认空的）走 steps 步。next 照现在的几何挑下一步（用 targets，不看行号）；null = 这一步不做。
 *  两边都拒 = 一样。不一样之后先拿第二台的样子接着跑，第一台装不下就反过来，都不行就退回这一步之前。 */
export function compareRuns(first: Engine, second: Engine, options: {
  readonly start?: Brep; readonly steps: number; readonly next: (b: Brep, step: number) => Op | null;
  readonly without?: readonly Part[]; readonly explain?: (d: Omit<Divergence, "expected" | "resumed">) => string | null;
}): Comparison {
  const { start = EMPTY, steps, next, without = [], explain = () => null } = options, divergences: Divergence[] = [], met: Record<string, number> = {};
  const compare = (a: Brep, b: Brep): string | null => difference(a, b, { without, names: [first.name, second.name] });
  for (const e of [first, second]) { const why = e.load(start); if (why !== null) throw new Error(`${e.name} 装不下开头：${why}`); }
  const apart = compare(first.brep(), second.brep());
  if (apart !== null) throw new Error(`还没开始两边就不一样：${apart}`);
  for (let step = 0; step < steps; step++) {
    const before = second.brep(), op = next(before, step);
    if (!op) continue;
    const said: [string | null, string | null] = [first.run(op), second.run(op)], after: [Brep, Brep] = [first.brep(), second.brep()];
    const split = (said[0] === null) !== (said[1] === null) ? `只有${said[0] === null ? second.name : first.name}拒了：${said[0] ?? said[1]}` : null, shape = compare(...after);
    if (split === null && shape === null) { const key = `${op.op} ${said[0] === null ? "成" : "拒"}`; met[key] = (met[key] ?? 0) + 1; continue; }
    const seen = { step, op, before, said, after, difference: [split, shape].filter((x) => x !== null).join("；") }, expected = explain(seen);
    let resumed: Divergence["resumed"] = "before";
    if (first.load(after[1]) === null && compare(first.brep(), second.brep()) === null) resumed = "second";
    else if (second.load(after[0]) === null && first.load(after[0]) === null && compare(first.brep(), second.brep()) === null) resumed = "first";
    else for (const e of [first, second]) { const why = e.load(before); if (why !== null) throw new Error(`第 ${step} 步之后 ${e.name} 连这一步之前的样子都装不回去：${why}`); }
    divergences.push({ ...seen, expected, resumed });
  }
  return { steps, divergences, met };
}
/** 没人认的那几条写成报告；都认了 = 空字。 */
export const unexplained = (c: Comparison): string =>
  c.divergences.filter((d) => d.expected === null).map((d) => `第 ${d.step} 步 ${JSON.stringify(d.op)}：${d.difference}`).join("\n        ");

// ───────── 随机的一串操作 ─────────
/** 先后不算数的一批、两头不算数的一批线段，各怎么换一种说法。 */
export interface Rewording { mix<T>(xs: readonly T[]): T[]; turned(xs: readonly Segment[]): Segment[] }
/** 每批都打乱、一半的线段两头对调。 */
export const rewording = (rnd: Random): Rewording => ({ mix: (xs) => shuffle(xs, rnd), turned: (xs) => shuffle(xs, rnd).map(([a, b]): Segment => (rnd() < 0.5 ? [b, a] : [a, b])) });
/** 同一步换一种说法。结果不该变。 */
export function reworded(op: Op, { mix, turned }: Rewording): Op {
  switch (op.op) {
    case "draw": return { ...op, segments: turned(op.segments) };
    case "erase_edges": return { ...op, edges: turned(op.edges) };
    case "erase_faces": return { ...op, faces: mix(op.faces) };
    case "move_points": return { ...op, moves: mix(op.moves) };
    case "push_pull": return op;
  }
}
/** 横平竖直、坐标落在毫米上的一串（老随机脚本 test/kernel-fuzz.test.ts 的 clean 那一档）：矩形、在面里面开窗、照着现成的边画过头、从点到点、推拉、擦边、擦面。
 *  离得近的两样东西不是重合就是隔开 1 毫米以上，所以端点附近那一块（定义页 N17）碰不到。only = 只要这几种。origin = 整个场景的原点，换一处走的是同一串。 */
export function cleanOps(rnd: Random, only: readonly Verb[] = ["draw", "push_pull", "erase_edges", "erase_faces"], origin: Grid = [0, 0, 0]): (b: Brep, step: number) => Op | null {
  const MM = 1000, mm = (from: number, wide: number): number => MM * Math.round(from + rnd() * wide), pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  return (b) => {
    const { points, edges, faces } = targets(b), kinds: Verb[] = [], x = rnd();
    if (only.includes("draw")) kinds.push("draw", "draw", "draw");
    if (faces.length) for (const v of ["push_pull", "push_pull", "erase_faces"] as const) if (only.includes(v)) kinds.push(v);
    if (edges.length && only.includes("erase_edges")) kinds.push("erase_edges");
    if (!kinds.length) return null;
    const kind = kinds[Math.floor(x * kinds.length)];
    if (kind === "erase_edges") return { op: kind, edges: [pick(edges)] };
    if (kind === "erase_faces") return { op: kind, faces: [pick(faces)] };
    if (kind === "push_pull") {
      const face = pick(faces), loop = face[0], along = [0, 1, 2].find((k) => loop.every((p) => p[k] === loop[0][k]))!;
      const toward = [0, 0, 0] as [number, number, number]; toward[along] = rnd() < 0.5 ? 1 : -1;
      return { op: kind, face, toward, distance: mm(1, 1500) };
    }
    const y = rnd();
    if (y < 0.35 && edges.length) {   // 从一头照这条边的方向画到两倍远
      const [p, q] = rnd() < 0.5 ? pick(edges) : [...pick(edges)].reverse() as unknown as Segment;
      return { op: "draw", segments: [[p, add(q, sub(q, p))]] };
    }
    if (y < 0.5 && points.length > 1) {   // 两个只差一个坐标的点之间连一条
      const p = pick(points), line = points.filter((q) => sub(p, q).filter((v) => v !== 0).length === 1);
      if (line.length) return { op: "draw", segments: [[p, pick(line)]] };
    }
    if (y < 0.7 && faces.length) {   // 在一张面的外框里面画一个矩形：多半开出一个洞
      const loop = pick(faces)[0], low = [0, 1, 2].map((k) => Math.min(...loop.map((p) => p[k]))), wide = [0, 1, 2].map((k) => Math.max(...loop.map((p) => p[k])) - low[k]);
      const cut = wide.map((w): readonly [number, number] => { const a = MM * Math.round((w * (0.1 + 0.3 * rnd())) / MM), b = MM * Math.round((w * (0.2 + 0.3 * rnd())) / MM); return [a, b]; }), [i, j] = [0, 1, 2].filter((k) => wide[k] > 0);
      if (cut[i][1] >= MM && cut[j][1] >= MM) {
        const at = (s: number, t: number): Grid => { const p = low.map((l, k) => l + cut[k][0]); p[i] += s * cut[i][1]; p[j] += t * cut[j][1]; return [p[0], p[1], p[2]]; };
        const ring = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
        return { op: "draw", segments: ring.map((p, n): Segment => [p, ring[(n + 1) % 4]]) };
      }
    }
    // 一个矩形：一半从现成的点起
    const o = points.length && rnd() < 0.5 ? pick(points) : add(origin, [mm(0, 3000), mm(0, 3000), rnd() < 0.3 ? mm(0, 2000) : 0]), flat = Math.floor(rnd() * 3);
    const u = [0, 0, 0] as [number, number, number], v = [0, 0, 0] as [number, number, number];
    u[flat] = mm(300, 2000); v[(flat + 1) % 3] = mm(300, 2000);
    const ring = [o, add(o, u), add(add(o, u), v), add(o, v)];
    return { op: "draw", segments: ring.map((p, i): Segment => [p, ring[(i + 1) % 4]]) };
  };
}
