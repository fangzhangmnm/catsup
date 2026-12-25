// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 只用文档中的结算入口。区域另拿第 32 刀的整份算法逐步核，老内核单独比。
import { assert, describe, eq, it } from "./runner.mjs";
import { walkSeeds } from "./walk-share.ts";
import type { DocumentGesture } from "../src/document-model/document/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { settle, type Candidates, type Edits, type FaceImage, type Grid, type Origin, type Plane, type Segment, type Trace } from "../src/systems/planar-brep/index.ts";
import { bench, G, photo, same, samePhoto, step, type Bench } from "./planar-brep-base-kit.ts";
import { cleanOps, compareRuns, newDocument, OLD_KERNEL_LACKS, oldKernel, unexplained, type Divergence, type Op, type Verbs } from "./planar-brep-compare-kit.ts";
import { add, brepInTable, brepOf, difference, locate, planeValue, sketch, targets, turning, undirected, writeBrep, type Brep } from "./planar-brep-shape.ts";
import { regionsOn, report, selfCheck } from "./planar-brep-self-check.ts";
import { SAMPLES } from "./planar-brep-samples.ts";
import { productCandidates, walkBrep, type Picker } from "./planar-brep-walk-kit.ts";

const p = (x: number, y = 0, z = 0): Grid => [x, y, z];
const box = (x: number, y: number, size: number, z = 0) => [p(x, y, z), p(x + size, y, z), p(x + size, y + size, z), p(x, y + size, z)];
const ring = (points: Grid[]) => points.map((a, i): Segment => [a, points[(i + 1) % points.length]]);
const wall = box(0, 0, 10000), glass = box(3000, 3000, 3000);
const fresh: Origin = { kind: "new" };
const copy = (index: number): Origin => ({ kind: "copy", from: { asset: G, index } });
const lines = (segments: readonly Segment[]): Edits["segments"] => segments.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh }));
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: true, removeGeneratedWires: false };
const shape = (b: Bench) => brepOf(b.read());
const faceCount = (b: Bench) => shape(b).faces.length;
const edge = (b: Bench, e: Segment) => locate(b.read()).edge(e);
const front = (b: Brep, i: number) => {
  const f = b.faces[i];
  return (turning(planeValue(f.plane)!.n, f.loops[0].map((p) => b.points[p].at)) > 0n) !== f.frontClockwise;
};
function perform(b: Bench, g: DocumentGesture, edit: Partial<Edits>, candidates?: Candidates, group = -1): Trace {
  const trace = settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => g.runOpen(a, f) }, { asset: G, group }, { ...empty, ...edit }, candidates);
  eq(report(selfCheck(b.read())), "");
  same(b.seen.disagreed, []);
  return trace;
}
function apply(b: Bench, edit: Partial<Edits>, group = -1): Trace {
  let trace!: Trace;
  eq(step(b.d, "结算", (g) => { trace = perform(b, g, edit, undefined, group); }), null);
  return trace;
}
function refuse(b: Bench, edit: Partial<Edits>, why: RegExp): void {
  const before = photo(b.d), said = step(b.d, "拒", (g) => { perform(b, g, edit); });
  assert(said && why.test(said), String(said));
  samePhoto(photo(b.d), before);
}
function start(x: Brep) {
  const b = bench();
  b.run((w) => writeBrep(w, x));
  eq(report(selfCheck(b.read())), "");
  return b;
}
const draw = (b: Bench, segments: Segment[], extra: Partial<Edits> = {}) => apply(b, { segments: lines(segments), ...extra });
const erase = (b: Bench, ...edges: Segment[]) => apply(b, { removeEdges: new Set(edges.map((e) => edge(b, e))) });
const image = (outer: Grid[], extra: Partial<FaceImage> = {}): FaceImage => ({
  outer: outer.map((position) => ({ position, point: fresh, outgoing: fresh, corner: fresh })),
  holes: [], role: "surface", fill: "union", origin: fresh, ...extra,
});
const verbs: Verbs = {
  draw(g, op, b) { perform(b, g, { segments: lines(op.segments) }); },
  erase_edges(g, op, b) { perform(b, g, { removeEdges: new Set(op.edges.map(locate(b.read()).edge)) }); },
  erase_faces(g, op, b) { perform(b, g, { consumeFaces: new Set(op.faces.map(locate(b.read()).face)) }); },
  move_points(g, op, b) { perform(b, g, { moves: new Map(op.moves.map(([from, to]) => [locate(b.read()).point(from), to])), growFaces: false }); },
};

describe("BRep 第 36 刀 · 从线到区域", () => {
  it("墙中第一笔不改墙，闭合长玻璃。擦面后重描、细分、画悬线都不复活", () => {
    const b = bench();
    draw(b, ring(wall));
    const f = locate(b.read()).face([[wall[0],wall[3],wall[2],wall[1]]]), a = b.read().outer(f);
    const [first, ...rest] = ring(glass);
    eq(draw(b, [first]).faces.length, 0);
    const t = draw(b, rest);
    eq(faceCount(b), 2);
    eq(t.holes.length, 1);
    eq(t.faces.length, 2);
    assert(t.faces.every((x) => x.origin.kind === "copy" && x.origin.from.index === f));
    eq(b.read().outer(f), a);
    const pane = locate(b.read()).face([[glass[0],glass[3],glass[2],glass[1]]]);
    const gone = apply(b, { consumeFaces: new Set([pane]) });
    eq(gone.losses.lostFaces, 0);
    same(gone.removed.face, [pane]);
    draw(b, ring(glass));
    draw(b, [[p(3500, 3000), p(4500, 3000)], [p(500, 500), p(600, 900)]]);
    eq(faceCount(b), 1);
    eq(b.read().holes(f).length, 1);
    erase(b, [glass[1], glass[2]]);
    eq(faceCount(b), 1);
    eq(b.read().holes(f).length, 0);
  });
  it("从边到边切开再合，面、角、半空间接回原行", () => {
    const b = bench(), cross: Segment = [p(0, 4000), p(10000, 4000)];
    draw(b, ring(wall), { towardViewer: p(0, 0, -1) });
    const t = draw(b, [cross], { growFaces: false, towardViewer: p(0, 0, 1) });
    eq(faceCount(b), 2);
    assert(!front(shape(b), 0) && !front(shape(b), 1));
    eq(t.faces.length, 2);
    eq(t.corners.filter((c) => c.origin.kind === "blend").length, 4);
    const back = erase(b, cross);
    eq(faceCount(b), 1);
    eq(back.losses.lostFaces, 0);
    eq(back.faces[0].sides.length, 2);
    eq(back.faces[0].origin.kind, "merge");
    assert(!front(shape(b), 0));
    eq(erase(b, ring(wall)[0]).losses.lostFaces, 1);
    eq(faceCount(b), 0);
  });
  it("长面开关只管空地。搬墙包住已有方框，整墙划成两张", () => {
    const b = bench(), frame = box(13300, 3000, 3000);
    draw(b, ring(frame), { growFaces: false });
    eq(faceCount(b), 0);
    draw(b, ring(wall));
    const moves = new Map(wall.map((q) => [locate(b.read()).point(q), add(q, p(10000))]));
    apply(b, { moves, growFaces: false });
    eq(faceCount(b), 2);
    locate(b.read()).face([[frame[0],frame[3],frame[2],frame[1]]]);
  });
  it("近墙两层，τ 边界能切，τ 多一格不串层。同位隔组不切", () => {
    const b = bench();
    draw(b, [...ring(wall), ...ring(box(0, 0, 10000, 21))]);
    draw(b, ring(box(3000, 3000, 3000, 10)), { growFaces: false });
    eq(faceCount(b), 3);
    same(shape(b).faces.map((f) => Number(planeValue(f.plane)!.d)).sort(), [0, 0, 21]);
    const a = start(SAMPLES["两组同位，散几何也同位；标记"]);
    apply(a, { segments: lines(ring(box(200, 200, 300))) }, 1);
    same([-1, 0, 1].map((g) => targets(shape(a), g).faces.length), [1, 1, 2]);
  });
  it("搭桥、拆桥、两洞共点和洞贴外圈，接成一圈且每次经过各有角", () => {
    const b = start(SAMPLES["窗，洞里空着；面反着存"]);
    const bridge: Segment = [wall[0], glass[0]];
    draw(b, [bridge]);
    eq(faceCount(b), 1);
    eq(shape(b).faces[0].loops[0].length, 10);
    eq(b.read().uses(edge(b, bridge)).length, 2);
    erase(b, bridge);
    eq(shape(b).faces[0].loops.length, 2);
    const a = bench();
    draw(a, ring(wall));
    draw(a, [...ring([p(5000, 5000), p(2000, 6000), p(2000, 4000)]), ...ring([p(5000, 5000), p(8000, 4000), p(8000, 6000)])]);
    eq(faceCount(a), 3);
    eq(shape(a).faces[0].loops[1].length, 6);
    draw(a, ring([wall[0], p(1000, 2000), p(2000, 1000)]));
    eq(shape(a).faces[0].loops[0].length, 7);
  });
  it("三张面共边，能并的并，异面敞开。要求合面失败要回退", () => {
    const b = start(SAMPLES["凹的面，三张面共一条边"]), common: Segment = [p(9000), p(9000, 9000)];
    refuse(b, { removeEdges: new Set([edge(b, common)]), requireMerge: true }, /cannot_merge/);
    const t = erase(b, common);
    eq(t.losses.lostFaces, 1);
    eq(faceCount(b), 1);
    eq(t.faces[0].sides.length, 2);
  });
  it("并面只在原值中比全体最大偏差，切开后平面值不变", () => {
    const horizontal = (z: number): Plane => [p(0, 0, z), p(100, 0, z), p(0, 100, z)];
    const b = start(sketch({ A: p(0), B: p(500), C: p(1000), D: p(1000, 500), E: p(500, 500), F: p(0, 500) },
      [{ outer: "ABEF", plane: horizontal(9) }, { outer: "BCDE", plane: horizontal(2) }]));
    apply(b, { removeEdges: new Set([edge(b, [p(500), p(500, 500)])]), requireMerge: true });
    eq(faceCount(b), 1);
    eq(planeValue(shape(b).faces[0].plane)!.d, 2n);
    draw(b, [[p(0, 250), p(1000, 250)]]);
    eq(faceCount(b), 2);
    assert(shape(b).faces.every((f) => planeValue(f.plane)!.d === 2n));
  });
  it("分开画的斜面，转角平面放不下时回到全圈，明确图像不平拒绝", () => {
    const b = bench(), loop = [p(0), p(500, 0, 0), p(500, 500, 18), p(0, 500)];
    for (const line of ring(loop)) draw(b, [line]);
    eq(faceCount(b), 1);
    refuse(b, { images: [image([p(0), p(1000), p(1000, 1000, 500), p(0, 1000)])] }, /invalid_image/);
  });
  it("图像叠合取并，落底按批异或，残线只清这次生成的", () => {
    const b = bench(), a = box(5000, 0, 10000);
    apply(b, { images: [image(wall), image(a)] });
    eq(faceCount(b), 3);
    const c = bench();
    draw(c, ring(wall));
    const t = apply(c, { images: [image(wall, { fill: "xor", batch: 17 }), image(wall, { fill: "xor", batch: 17 })], removeGeneratedWires: true });
    eq(faceCount(c), 0);
    eq(shape(c).edges.length, 4);
    eq(t.losses.lostFaces, 1);
    const d = bench();
    apply(d, { images: [image(wall, { fill: "xor", batch: 1 }), image(wall, { fill: "xor", batch: 2 })], removeGeneratedWires: true });
    eq(shape(d).points.length, 0);
  });
  it("新面朝画者。共边接续优先于朝画者，只有三个面共边时不接续", () => {
    const b = bench();
    draw(b, ring(wall), { towardViewer: p(0, 0, -1) });
    draw(b, ring(box(10000, 0, 10000)), { towardViewer: p(0, 0, 1) });
    assert(!front(shape(b), 0) && !front(shape(b), 1));
    draw(b, ring([p(10000), p(10000, 10000), p(10000, 10000, 2000), p(10000, 0, 2000)]), { towardViewer: p(-1) });
    assert(!front(shape(b), 2));
  });
});

// 只认这两类可逐段证实的差异。横平竖直，两个端点都在原段的盒里就说明那一段早已存在。
function explain({ before, op, said, after: [old, now] }: Omit<Divergence, "expected" | "resumed">): string | null {
  if (op.op !== "draw" || said.some(Boolean)) return null;
  const a = targets(old), b = targets(now), prev = targets(before);
  const names = new Set(b.faces.map((f) => JSON.stringify(f)));
  const extra = a.faces.filter((f) => !names.has(JSON.stringify(f)));
  const within = (u: Grid, v: Grid) => prev.edges.some(([lo, hi]) => [u, v].every((q) => q.every((n, k) => lo[k] <= n && n <= hi[k])));
  if (extra.length && a.faces.length === extra.length + b.faces.length &&
      extra.every(([l]) => l.every((p, i) => within(p, l[(i + 1) % l.length]))) &&
      !difference({ ...old, faces: [] }, { ...now, faces: [] }, { without: OLD_KERNEL_LACKS })) {
    return "D6 和提案第六节，外圈全部早已存在，重描或切细不复活。老内核补回了空区。";
  }
  // 种子 815 第 11 步。老内核顺手溶掉了原有分割点。把新结果仅溶这一点，逐项还须与老结果相同。
  const point = p(665000, 164000, 2360000);
  if (prev.points.some((q) => q.join() === point.join()) && b.points.length === a.points.length + 1 &&
      b.points.some((q) => q.join() === point.join())) {
    const temp = start(now);
    apply(temp, { dissolve: new Set([locate(temp.read()).point(point)]) });
    if (!difference(old, shape(temp), { without: OLD_KERNEL_LACKS })) return "第 35 刀只溶解点名的度二点，保留原有分割。";
  }
  return null;
}

describe("BRep 第 36 刀 · 逐步对照", () => {
  it("整平面不剪枝的 regionsOn，逐笔核对所有该长的面，含重描和相交", () => {
    const name = (loops: readonly (readonly number[])[]) => {
      const [outer, ...holes] = loops.map((l) => undirected(l).join());
      return [outer, ...holes.sort()].join("|");
    };
    const b = bench(), rnd = seededRandom(3601);
    for (let i = 0; i < 22; i++) {
      const k = () => Math.floor(rnd() * 7) * 1000;
      const x = k(), y = k();
      const segments: Segment[] = i % 2 ? [[p(x), p(x, 9000)], [p(0, y), p(9000, y)]] : ring(box(x, y, 3000));
      draw(b, segments);
      const a = shape(b);
      const all = regionsOn(a.points.map(({ at }) => [BigInt(at[0]), BigInt(at[1])]), a.edges.map((e) => e.ends));
      if ("crossing" in all) throw new Error("全图有交叉");
      same(a.faces.map((f) => name(f.loops)).sort(), all.map((c) => name([c.outer, ...c.holes])).sort());
    }
  });
  it("老内核逐步比开窗、擦面、重描、搭桥、拆桥和从边到边", () => {
    const bridge: Segment = [wall[0], glass[0]], cut: Segment = [p(0, 8000), p(10000, 8000)];
    const ops: Op[] = [
      { op: "draw", segments: ring(wall) }, ...ring(glass).map((e): Op => ({ op: "draw", segments: [e] })),
      { op: "erase_faces", faces: [[glass]] }, { op: "draw", segments: ring(glass) },
      { op: "draw", segments: [bridge] }, { op: "erase_edges", edges: [bridge] },
      { op: "draw", segments: [cut] }, { op: "erase_edges", edges: [cut] },
    ];
    const c = compareRuns(oldKernel(), newDocument(verbs), { steps: ops.length, next: (b, i) =>
      ops[i].op === "erase_faces" ? { op: "erase_faces", faces: [targets(b).faces[1]] } : ops[i], without: OLD_KERNEL_LACKS, explain });
    eq(unexplained(c), "");
    same(c.divergences.map((d) => [d.step, d.resumed]), [[6, "second"]]);
    eq(c.steps, ops.length);
  });
  it("随机画矩形、擦边、擦面，老内核对标", () => {
    for (const seed of walkSeeds([36, 71, 412, 952, 132, 815], 2)) {
      const c = compareRuns(oldKernel(), newDocument(verbs), { steps: 24, next: cleanOps(seededRandom(seed), ["draw", "erase_faces", "erase_edges"]), without: OLD_KERNEL_LACKS, explain });
      eq(unexplained(c), "");
    }
  });
  it("公共乱走，三个原点逐步和全扫比，打乱行号、圈向、线的方向和先后，存开和撤销", async () => {
    const pick: Picker = (rnd, origin) => {
      const next = cleanOps(rnd, ["draw", "erase_edges", "erase_faces"], origin);
      return (b, i) => {
        const op = next(b, i);
        if (!op) return null;
        return { name: op.op, run(s) {
          const find = locate(s.b.read());
          const edit = op.op === "draw" ? { segments: lines(s.turned(op.segments)) }
            : op.op === "erase_edges" ? { removeEdges: new Set(s.turned(op.edges).map(find.edge)) }
            : op.op === "erase_faces" ? { consumeFaces: new Set(s.mix(op.faces).map(find.face)) } : {};
          perform(s.b, s.g, edit, s.candidates);
        } };
      };
    };
    const seeds = walkSeeds([36, 91, 64, 112, 129, 453, 487, 700, 862, 911], 2);
    const c = await walkBrep({ seeds, pick, steps: 12 });
    eq(c.steps, 36 * seeds.length);
    assert(c.met["draw 成"] > 10 * seeds.length);
  });
});

describe("BRep 第 36 刀 · 来源、整移和选侧", () => {
  it("整墙沿法向搬到已有方框上，平面也搬，保留偏差和正背", () => {
    const plane: Plane = [p(0, 0, 3), p(500, 0, 3), p(0, 500, 3)];
    const b = start(sketch({ A: wall[0], B: wall[1], C: wall[2], D: wall[3] }, [{ outer: "ABCD", plane, clockwise: true }]));
    draw(b, ring(box(3000, 3000, 3000, 500)), { growFaces: false });
    const moves = new Map(wall.map((q) => [locate(b.read()).point(q), add(q, p(0, 0, 500))]));
    const t = apply(b, { moves, growFaces: false });
    eq(faceCount(b), 2);
    assert(shape(b).faces.every((f, i) => planeValue(f.plane)!.d === 503n && !front(shape(b), i)));
    assert(t.faces.every((f) => f.sides.length === 1 && f.sides[0].face.index === 0));
    refuse(b, { moves: new Map([[locate(b.read()).point(p(0, 0, 500)), p(0, 0, 700)]]) }, /off_plane/);
  });
  it("同圈不同平面值也先对齐区域再按批抵消", () => {
    const b = bench();
    draw(b, ring(wall));
    apply(b, { images: [image(box(0, 0, 10000, 5), { fill: "xor" })] });
    eq(faceCount(b), 0);
    eq(shape(b).edges.length, 4);
  });
  it("局部 XOR 只抵消重叠区，原墙保留角来源，扫掠片不传给它", () => {
    const b = bench();
    draw(b, ring(wall));
    const t = apply(b, { images: [image(box(5000, 0, 10000), { fill: "xor", role: "side" })] });
    eq(faceCount(b), 2);
    const left = locate(b.read()).face([[p(0), p(0, 10000), p(5000, 10000), p(5000)]]);
    const real = t.faces.find((f) => f.index === left)!, sweep = t.faces.find((f) => f.index !== left)!;
    same([real.role, real.sides.length, sweep.role, sweep.sides.length], ["surface", 1, "side", 0]);
    eq(t.losses.lostFaces, 0);
  });
  it("共点临时接圈后再切入边，角的插值不串到另一圈", () => {
    const b = start(SAMPLES["窗，洞里空着；面反着存"]);
    const r = b.read(), tip = locate(r).point(glass[0]), c = r.cornersAt(tip)[0];
    const prev = r.previous(c), from = r.position(r.corner(prev).point);
    const mid = p(from[0] / 2, from[1] / 2);
    const t = apply(b, { moves: new Map([[tip, wall[0]]]), segments: lines([[mid, add(mid, p(0, 0, 900))]]), growFaces: false });
    eq(shape(b).faces[0].loops.length, 1);
    eq(b.read().cornersAt(locate(b.read()).point(wall[0])).length, 2);
    const cut = t.corners.find((x) => x.origin.kind === "blend")?.origin;
    assert(cut?.kind === "blend");
    if (cut?.kind === "blend") same(cut.terms.map((x) => x.from.index), [prev, c]);
  });
  it("两洞共点后合成一行，来历仍有两个洞", () => {
    const b = start(sketch({ A: wall[0], B: wall[1], C: wall[2], D: wall[3],
      E: p(4700, 5000), F: p(2000, 6000), G: p(2000, 4000),
      H: p(5300, 5000), I: p(8000, 4000), J: p(8000, 6000) },
    [{ outer: "ABCD", holes: ["EGF", "HJI"] }]));
    const t = apply(b, { moves: new Map([[4, p(5300, 5000)]]), growFaces: false });
    eq(shape(b).faces[0].loops[1].length, 6);
    eq(t.holes.length, 1);
    eq(t.holes[0].origin.kind, "merge");
    eq(t.removed.hole.length, 1);
  });
  it("洞跨切面转给另一块，角行、洞行和原值来源都在", () => {
    const b = start(SAMPLES["窗，洞里空着；面反着存"]);
    const corner = b.read().hole(0).corner;
    const t = draw(b, [[p(0, 1000), p(10000, 1000)]]);
    eq(faceCount(b), 2);
    eq(b.read().hole(0).corner, corner);
    assert(b.read().hole(0).face !== 0);
    same(t.holes, [{ index: 0, origin: copy(0) }]);
    assert(shape(b).faces.every((_, i) => front(shape(b), i)));
  });
  it("复制图像给出反向关系和洞来源，临时行不算作删除", () => {
    const b = start(SAMPLES["窗，洞里空着；面反着存"]);
    const t = apply(b, { consumeFaces: new Set([0]), images: [image(wall, {
      holes: [image(glass).outer], holeOrigins: [copy(0)], origin: copy(0), role: "cap",
      sides: [{ face: { asset: G, index: 0 }, reversed: true }],
    })] });
    eq(faceCount(b), 1);
    assert(front(shape(b), 0));
    eq(t.faces[0].sides[0].reversed, true);
    eq(t.faces[0].role, "cap");
    same(t.holes[0].origin, copy(0));
    same(t.removed.face, [0]);
    same(t.removed.hole, [0]);
    eq(t.losses.lostFaces, 0);
  });
  it("新面连成片，已定邻面投票按总长。斜边切成三段后打平听画者", () => {
    const at = { A: p(0), B: p(300, 300), C: p(0, 600), D: p(-300, 300), E: p(300), F: p(-300),
      G: p(-100, 100), H: p(-200, 200) };
    for (const sign of [1, -1]) {
      const { C, ...old } = at;
      const b = start(sketch(old, ["AEB", "AFDHG"]));
      const t = draw(b, [[at.B, C], [C, at.D], [at.A, C]], { towardViewer: p(0, 0, sign * 0.5) });
      eq(t.faces.length, 2);
      assert(front(shape(b), 2) === (sign > 0) && front(shape(b), 3) === (sign > 0));
    }
  });
});

describe("BRep 第 36 刀续修 · 沿路验共面", () => {
  const m = 1000000;
  function floor(n: number, sign = 1) {
    const q = (x: number, y: number, z = 0) => p(sign * x * m, sign * y * m, z);
    const grid: Segment[] = [];
    for (let i = 0; i <= n; i++) grid.push([q(0, i), q(n, i)], [q(i, 0), q(i, n)]);
    const b = bench();
    draw(b, grid);
    eq(faceCount(b), n * n);
    return { b, q, grid };
  }
  it("方格两角架斜杆，逐笔和老内核对照。换起点或旋转都保留两根杆", () => {
    for (const sign of [1, -1]) for (const reverse of [false, true]) {
      const { b, q, grid } = floor(4, sign), old = oldKernel();
      eq(old.run({ op: "draw", segments: grid }), null);
      const a = q(0, 0), d = q(4, 4), top = q(2, 2, m);
      for (const end of reverse ? [d, a] : [a, d]) {
        const segments: Segment[] = [[end, top]];
        draw(b, segments);
        eq(old.run({ op: "draw", segments }), null);
        eq(difference(old.brep(), shape(b), { without: OLD_KERNEL_LACKS }), null);
      }
      eq(shape(b).edges.length, 42);
      eq(faceCount(b), 16);
    }
  });
  it("单独一根悬线连到格网，两种朝向都没有回路", () => {
    for (const sign of [1, -1]) {
      const { b, q } = floor(4, sign), top = q(2, 2, m);
      draw(b, [[q(2, -1, m), top]]);
      draw(b, [[top, q(4, 4)]]);
      eq(shape(b).edges.length, 42);
      eq(faceCount(b), 16);
    }
  });
  it("斜杆顶点在格网外高 60 微米，切出三条对角线后只分开这三格", () => {
    const { b, q } = floor(4), top = q(-1, -1, 60);
    draw(b, [[q(0, 0), top]]);
    draw(b, [[top, q(4, 4)]]);
    eq(shape(b).edges.length, 45);
    eq(faceCount(b), 19);
  });
  it("格网对角已有真边时，两杆要围成三角形", () => {
    const { b, q } = floor(4), top = q(2, 2, m);
    draw(b, [[q(0, 0), q(4, 4)]]);
    draw(b, [[q(0, 0), top], [top, q(4, 4)]]);
    eq(faceCount(b), 21);
  });
  it("一笔画 8×8 格和贴边立墙，沿切细的直边走到转角，两张平面都要收全", () => {
    const { grid, q } = floor(8), b = bench(), old = oldKernel();
    const segments: Segment[] = [...grid, [q(0, 0), q(0, 0, m)], [q(0, 0, m), q(8, 0, m)], [q(8, 0, m), q(8, 0)]];
    draw(b, segments);
    eq(faceCount(b), 65);
    eq(old.run({ op: "draw", segments }), null);
    eq(difference(old.brep(), shape(b), { without: OLD_KERNEL_LACKS }), null);
  });
  const warped = (h: number) => [p(0), p(m), p(m, m, h), p(0, m)];
  it("共边最后补，墙和微翘地板都长。与同时画的整份结果一致", () => {
    for (const h of [18, 30]) {
      const [a, d] = warped(h);
      const outer = [...ring(warped(h)).slice(1), ...ring([a, d, p(m, 0, m), p(0, 0, m)]).slice(1)];
      const one = bench(), two = bench();
      draw(one, [...outer, [a, d]]);
      draw(two, outer);
      draw(two, [[d, a]]);
      eq(faceCount(two), 2);
      eq(difference(shape(one), shape(two)), null);
    }
  });
  it("四角差 30 和 40 微米都能夹住，41 微米不能。散线、逆序、面图像都不挪点", () => {
    for (const h of [30, 40, 41]) {
      const pts = warped(h), b = bench(), c = bench(), d = bench();
      draw(b, ring(pts));
      for (const line of ring([...pts].reverse())) draw(c, [line]);
      eq(faceCount(b), h <= 40 ? 1 : 0);
      eq(difference(shape(b), shape(c)), null);
      for (const q of pts) assert(shape(b).points.some((x) => x.at.every((v, i) => v === q[i])));
      if (h <= 40) {
        apply(d, { images: [image(pts)] });
        eq(faceCount(d), 1);
      } else refuse(d, { images: [image(pts)] }, /invalid_image/);
    }
  });
  it("转角的四点都在地上，远端多出一个高点仍按全圈判断", () => {
    const b = bench(), pts = [p(0), p(m), p(m, m), p(m / 2, 1.5 * m, 18), p(0, m)];
    draw(b, ring(pts).slice(1));
    draw(b, [[pts[0], pts[1]]]);
    eq(faceCount(b), 1);
  });
  it("中间平面会越过一角的坐标下界，换另三个位置写。换轴、平移后偏差仍合格", () => {
    const limit = 2 ** 52;
    for (let k = 0; k < 3; k++) {
      const pts = warped(30).map(([x, y, z]): Grid => {
        const q = [x + limit - m, y - limit, z - limit];
        return [q[k], q[(k + 1) % 3], q[(k + 2) % 3]];
      });
      const b = bench();
      draw(b, ring(pts));
      eq(faceCount(b), 1);
      for (const q of pts) assert(shape(b).points.some((x) => x.at.every((v, i) => v === q[i])));
    }
  });
  it("共边两侧都要换平面，先画哪条边都不能少面", () => {
    const [a, d] = warped(30);
    const lines = [...ring(warped(30)), ...ring([a, d, p(m, 18, m), p(0, 0, m)]).slice(1)];
    const b = bench();
    draw(b, lines);
    eq(faceCount(b), 2);
    for (const last of lines) {
      const c = bench();
      draw(c, lines.filter((s) => s !== last));
      draw(c, [[last[1], last[0]]]);
      eq(difference(shape(c), shape(b)), null);
    }
  });
  it("斜八边形要换支撑点，按不同起点和方向交面图像都能解出同一个值", () => {
    const xy = [[-3, -1], [-1, -3], [1, -3], [3, -1], [3, 1], [1, 3], [-1, 3], [-3, 1]];
    for (const dz of [
      [-7, 7, 1, -2, 7, 6, -7, 6], [1, -9, 9, 7, -9, -5, 2, 7],
      [-3, 10, -7, 9, -1, -9, -7, 2], [6, -6, 9, -10, 3, 6, 1, 5],
    ]) {
      // z = y/10 是已知解，输入不给平面。
      const pts = xy.map(([x, y], i) => p(x * 100000, y * 100000, y * 10000 + dz[i]));
      const b = bench(), c = bench();
      apply(b, { images: [image(pts)] });
      apply(c, { images: [image([...pts.slice(3), ...pts.slice(0, 3)].reverse())] });
      eq(faceCount(b), 1);
      const s = planeValue(shape(b).faces[0].plane)!, t = planeValue(shape(c).faces[0].plane)!;
      eq(s.n.join(), t.n.join());
      eq(s.d, t.d);
    }
  });
  it("短路走不通，长路仍能长面，保留短路上的线", () => {
    const b = bench(), [a, d, c, e] = warped(0), high = p(.5 * m, 1.4 * m, 38);
    const pts = [a, d, c, p(.8 * m, 1.6 * m, 18), p(.2 * m, 1.6 * m, 18), e];
    draw(b, [...ring(pts).slice(1), [e, high], [high, c]], { growFaces: false });
    draw(b, [[a, d]]);
    eq(faceCount(b), 1);
    eq(shape(b).edges.length, 8);
    eq(shape(b).faces[0].loops[0].length, 6);
  });
});

describe("BRep 第 36 刀 · 局部平面的取舍", () => {
  it("只在长排方格的一格里开窗，面盒和反查不向邻居的邻居扩散", () => {
    const b = bench();
    draw(b, Array.from({ length: 20 }, (_, i) => ring(box(i * 1000, 0, 1000))).flat());
    const source = productCandidates(b.d), asked: number[] = [];
    const candidates: Candidates = {
      points: (g) => {
        const index = source.points(g);
        return { near(target, radius) {
          if (Array.isArray(target) && typeof target[0] === "number" && radius > 100) asked.push(target[0]);
          return index.near(target, radius);
        } };
      },
      faces: (g) => {
        const boxes = source.faces(g);
        return { intersecting(lo, hi) {
          assert(lo[0] > 10000 && hi[0] < 11000);
          return boxes.intersecting(lo, hi);
        } };
      },
    };
    eq(step(b.d, "开窗", (g) => {
      const t = perform(b, g, { segments: lines(ring(box(10300, 300, 300))) }, candidates);
      eq(t.faces.length, 2);
    }), null);
    assert(asked.includes(10500) && asked.every((x) => x >= 10000 && x <= 11000));
    eq(faceCount(b), 21);
  });
  it("第 32 刀全部样本逐组反向重描，D7 不变，原有空区不复活", () => {
    for (const x of Object.values(SAMPLES)) {
      const b = start(x);
      for (let group = -1; group < x.groups.length; group++) {
        const edges = targets(x, group).edges;
        apply(b, { segments: lines(edges.map(([p, q]) => [q, p])) }, group);
      }
      eq(difference(x, shape(b)), null);
    }
  });
  it("新框被原墙包含时沿用墙值，框内另一层的线不能让它多长出一张面", () => {
    const b = bench();
    draw(b, ring(wall));
    draw(b, ring(box(4000, 4000, 1000, 15)), { growFaces: false });
    draw(b, ring(box(3000, 3000, 3000, 8)));
    eq(faceCount(b), 2);
    assert(shape(b).faces.every((f) => planeValue(f.plane)!.d === 0n));
  });
});

describe("BRep 第 36 刀 · 整份覆盖对照", () => {
  it("横竖整格逐步重算全部区域，按每个小格的旧覆盖核对擦边、擦面和再次长面", () => {
    // 作品边都在小格的格线上。所以逐个小格测中心等价于算出全覆盖，不用产品的绕数传播和剪枝。
    const tiles = (a: Brep, loops: readonly (readonly number[])[]) => {
      const out: number[] = [];
      for (let x = 50; x < 800; x += 100) for (let y = 50; y < 800; y += 100) {
        let inside = false;
        for (const loop of loops) loop.forEach((point, j) => {
          const u = a.points[point].at, v = a.points[loop[(j + 1) % loop.length]].at;
          if (u[0] > x && (u[1] > y) !== (v[1] > y)) inside = !inside;
        });
        if (inside) out.push(x * 1000 + y);
      }
      return out;
    };
    const key = (a: Brep, loops: readonly (readonly number[])[]) => tiles(a, loops).join();
    for (const seed of walkSeeds([42, 213, 697, 929], 1)) {
      const b = bench(), rnd = seededRandom(seed), pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
      for (let i = 0; i < 28; i++) {
        const { brep: before, rows } = brepInTable(b.read()), { faces, edges } = targets(before);
        let consumed = -1, grow = false;
        if (i % 5 === 3 && faces.length) {
          const f = locate(b.read()).face(pick(faces));
          consumed = rows.face.indexOf(f);
          apply(b, { consumeFaces: new Set([f]) });
        } else if (i % 5 === 4 && edges.length) erase(b, pick(edges));
        else {
          const k = () => Math.floor(rnd() * 6) * 100;
          const x = k(), y = k();
          grow = true;
          draw(b, i % 3 ? ring(box(x, y, 300)) : [[p(x), p(x, 800)], [p(0, y), p(800, y)]]);
        }
        const covered = new Set(before.faces.flatMap((f, j) => j === consumed ? [] : tiles(before, f.loops)));
        const now = shape(b);
        const all = regionsOn(now.points.map(({ at }) => [BigInt(at[0]), BigInt(at[1])]), now.edges.map((e) => e.ends));
        if ("crossing" in all) throw new Error("全图有交叉");
        const want: string[] = [];
        for (const { outer, holes } of all) {
          const area = tiles(now, [outer, ...holes]);
          const fresh = grow && outer.some((id, j) => {
            const next = outer[(j + 1) % outer.length];
            if (outer.some((q, i) => q === next && outer[(i + 1) % outer.length] === id)) return false;
            return !edges.some(([lo, hi]) => [id, next].every((n) => now.points[n].at.every((v, k) => lo[k] <= v && v <= hi[k])));
          });
          if (fresh || area.some((k) => covered.has(k))) want.push(area.join());
        }
        same(now.faces.map((f) => key(now, f.loops)).sort(), want.sort());
      }
    }
  });
});

describe("BRep 第 36 刀 · 临时分界", () => {
  const patch = (points: Grid[], index: number) => {
    const f = image(points);
    return { ...f, outer: f.outer.map((c, i) => ({ ...c, temporary: index === i })) };
  };
  const [a, b, c, d] = wall, left = patch([a, b, c], 2), right = patch([a, c, d], 0);
  it("两片扫掠图像的内缝只参与覆盖，原来已有的真边仍能分面", () => {
    const x = bench();
    const t = apply(x, { images: [left, right] });
    eq(faceCount(x), 1);
    eq(shape(x).edges.length, 4);
    eq(t.faces[0].origin.kind, "merge");
    eq(t.edges.length, 4);
    const y = bench();
    draw(y, [[a, c]]);
    apply(y, { images: [left, right] });
    eq(faceCount(y), 2);
    eq(shape(y).edges.length, 5);
  });
  it("临时分界两边一空一实，不能丢掉真边也不能擅自补面", () => {
    const x = bench();
    refuse(x, { images: [left] }, /open_image/);
    eq(shape(x).edges.length, 0);
  });
});
