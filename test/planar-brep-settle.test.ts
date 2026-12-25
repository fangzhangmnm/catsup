// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 直接在文档的一条命令里叫点边结算。老内核只比没有围出新面的线。
import { assert, describe, eq, it } from "./runner.mjs";
import { walkSeeds } from "./walk-share.ts";
import { APIRegistry, defineCommand, DOCUMENT_MODEL_API } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import type { DocumentGesture } from "../src/document-model/document/index.ts";
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { settle, type Candidates, type Edits, type Fraction, type Grid, type Origin, type Plane, type Segment, type Trace } from "../src/systems/planar-brep/index.ts";
import { bench, G, photo, same, samePhoto, step, type Bench } from "./planar-brep-base-kit.ts";
import { compareRuns, newDocument, OLD_KERNEL_LACKS, oldKernel, type Op } from "./planar-brep-compare-kit.ts";
import { add, brepOf, locate, sketch, targets, writeBrep, type Brep } from "./planar-brep-shape.ts";
import { report, selfCheck } from "./planar-brep-self-check.ts";
import { SAMPLES } from "./planar-brep-samples.ts";
import { walkBrep, type Picker } from "./planar-brep-walk-kit.ts";

const p = (x: number, y = 0, z = 0): Grid => [x, y, z];
const line = (a: number, b: number, y = 0): Segment => [p(a, y), p(b, y)];
const across = (x: number, z = 0): Segment => [p(x, -100, z), p(x, 100, z)];
const fresh: Origin = { kind: "new" };
const copy = (index: number): Origin => ({ kind: "copy", from: { asset: G, index } });
const lines = (...segments: Segment[]): Edits["segments"] => segments.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh }));
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: false, removeGeneratedWires: false };
const fraction = (f: Fraction) => `${f.numerator}/${f.denominator}`;
const read = (b: Bench) => targets(brepOf(b.read()));
const check = (b: Bench) => { eq(report(selfCheck(b.read())), ""); same(b.seen.disagreed, []); };
function perform(b: Bench, g: DocumentGesture, edit: Partial<Edits>, group = -1, candidates?: Candidates): Trace {
  const trace = settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => g.runOpen(a, f) }, { asset: G, group }, { ...empty, ...edit }, candidates);
  check(b);
  return trace;
}
function apply(b: Bench, edit: Partial<Edits>, group = -1): Trace {
  let trace!: Trace;
  eq(step(b.d, "结算", (g) => { trace = perform(b, g, edit, group); }), null);
  check(b);
  return trace;
}
function refuse(b: Bench, edit: Partial<Edits>, why: RegExp, group = -1): void {
  const before = photo(b.d), said = step(b.d, "拒", (g) => { perform(b, g, edit, group); });
  assert(said && why.test(said), `应拒 ${why}，实得 ${said}`);
  samePhoto(photo(b.d), before);
  check(b);
}
function start(shape: Brep): Bench {
  const b = bench();
  b.run((w) => writeBrep(w, shape));
  check(b);
  return b;
}

describe("BRep 第 35 刀 · 距离、来历和圈", () => {
  it("旧点优先，等距照格序。20 贴上，21 留着，不经中间一点拖走远端", () => {
    const b = bench();
    apply(b, { segments: lines([p(0), p(0, -100)], [p(40), p(40, -100)]) });
    apply(b, { segments: lines([p(20), p(20, 100)], [p(61), p(61, 100)]) });
    same(read(b).points, [p(0, -100), p(0), p(20, 100), p(40, -100), p(40), p(61), p(61, 100)]);
    locate(b.read()).edge([p(0), p(20, 100)]);
  });
  it("闭段判距，切到已有的点，角按经过的方向插值", () => {
    const b = start(sketch({ A: p(0), B: p(1000), C: p(0, 1000), D: p(0, -1000) }, ["ABC", "BAD"]));
    const t = apply(b, { segments: lines([p(250), p(250, 0, 500)], [p(600), p(600, 0, 500)]) });
    same(read(b).faces.map((f) => f[0].length), [5, 5]);
    eq(t.corners.length, 4);
    same(t.corners.map((c) => c.origin.kind === "blend" && c.origin.terms.map((x) => x.weight).join()).sort(),
      ["0.25,0.75", "0.4,0.6", "0.6,0.4", "0.75,0.25"]);
    same(t.removed.edge, [0]);  // 切出的副本并到已有点，第一段改接时也换行。
    eq(t.edges.filter((e) => e.spans.length).length, 3);
  });
  it("N17 反切，(5,20) 并到旧端，(15,15) 离长段近也会处理", () => {
    for (const [length, x, y] of [[30, 5, 20], [100, 15, 15]]) {
      const b = bench();
      apply(b, { segments: lines(line(0, length)) });
      apply(b, { segments: lines([p(x, y), p(x, 200)]) });
      locate(b.read()).edge([x === 5 ? p(0) : p(x, y), p(x, 200)]);
      eq(read(b).edges.length, x === 5 ? 2 : 3);
    }
  });
  it("连续并点不把远处的新点经反切拖到旧端", () => {
    const b = bench();
    apply(b, { segments: lines(line(0, 30)) });
    refuse(b, { segments: lines([p(5, 20), p(5, 20, 100)], [p(5, 40), p(5, 40, -100)]) }, /snap_chain.*1625/);
  });
  it("两旧点都不能动的反切，整条退回", () => {
    const b = start(sketch({ A: p(0), B: p(5, 20), C: p(-100), D: p(5, 200) }, [], ["AC", "BD"]));
    refuse(b, { segments: lines(line(0, 30)) }, /reverse_cut.*0,0,0.*425/);
  });
  it("反切之外不放宽 r 到 √2r，平行段两头都切", () => {
    const b = bench();
    apply(b, { segments: lines(line(0, 1000)) });
    apply(b, { segments: lines(line(700, 200, 20), line(200, 700, 20), line(700, 200, 20)) });
    same(read(b).points, [p(0), p(200, 20), p(700, 20), p(1000)]);
    eq(read(b).edges.length, 3);
  });
  it("中点对称，真交和近擦都切，r+1 不切，三个方向共用一个点", () => {
    for (const z of [0, 12, 20, 21]) {
      const b = bench();
      apply(b, { segments: lines(across(0, z), line(100, -100)) });
      eq(read(b).edges.length, z <= 20 ? 4 : 2);
      if (z <= 20) locate(b.read()).point(p(0, 0, z / 2));
    }
    const b = bench();
    apply(b, { segments: lines([p(0, 0, -100), p(0, 0, 100)], across(0), line(-100, 100)) });
    eq(read(b).points.length, 7);
    eq(b.read().edgesAt(locate(b.read()).point(p(0))).length, 6);
  });
  it("跨满 ±L 的斜交，差为 2⁵³，半格平手取小", () => {
    const L = PLANAR_BREP_GRID.coordinateLimit, b = bench();
    apply(b, { segments: lines(line(-L, L), [p(-L + 1, -L), p(L, L)]) });
    locate(b.read()).point(p(0));
    eq(read(b).edges.length, 4);
    refuse(b, { segments: lines(line(0, L + 1)) }, /out_of_grid.*x.*1 格/);
  });
  it("已有边正反向蹭线再切，保留每一条来源的方向、区间和显式标记", () => {
    const b = bench();
    apply(b, { segments: lines(line(0, 1000), line(0, 1000, 500)) });
    const edge = locate(b.read()).edge(line(0, 1000));
    const t = apply(b, { segments: [
      { ends: line(1000, 0), points: [copy(1), copy(3)], edge: copy(1), smooth: true },
      ...lines(across(250), across(600)),
    ] });
    const spans = t.edges.flatMap((e) => e.spans.map((s) => [s.edge.index, fraction(s.start), fraction(s.end), e.smooth].join())).sort();
    same(spans, [`${edge},0/1,1/4,true`, `${edge},1/4,3/5,true`, `${edge},3/5,1/1,true`, "1,1/1,3/4,true", "1,3/4,2/5,true", "1,2/5,0/1,true"].sort());
    same(t.removed.edge, []);
    eq(t.losses.mergedPoints, 0);
    eq(t.points.filter((x) => x.origin.kind === "merge").length, 4);
  });
  it("换接两端后再切，来历越过中途又被删的行", () => {
    const b = start(sketch({ A: p(0), B: p(1000), C: p(0, 80), D: p(1000, 80) }, [], ["AB", "CD"]));
    const t = apply(b, { moves: new Map([[2, p(0, 1)], [3, p(1000, 1)]]), segments: lines(across(300)) });
    eq(t.losses.mergedPoints, 2);
    same([...t.removed.point].sort(), [2, 3]);
    same(t.removed.edge, [1]);
    same(t.edges.filter((e) => e.spans.length).map((e) => e.spans.map((s) => s.edge.index).sort()), [[0, 1], [0, 1]]);
  });
  it("挪一条边只动点行，查得到牵着的边", () => {
    const b = start(sketch({ A: p(-100), B: p(100), C: p(200, -100), D: p(200, 100) }, [], ["AB", "CD"]));
    apply(b, { moves: new Map([[2, p(0, -100)], [3, p(0, 100)]]) });
    eq(read(b).edges.length, 4);
  });
  it("同位两组，点边不串，外组行拒绝，去掉最后一条线一起撤空组", () => {
    const b = start(sketch({ A: p(-100), B: p(100), C: p(-100), D: p(100) }, [], ["AB", "CD"], ["AB", "CD"]));
    apply(b, { segments: lines(across(0)) }, 1);
    eq(targets(brepOf(b.read()), 0).edges.length, 1);
    eq(targets(brepOf(b.read()), 1).edges.length, 4);
    refuse(b, { moves: new Map([[0, p(10)]]) }, /归属/, 1);
    apply(b, { removeEdges: new Set([0]) }, 0);
    eq(brepOf(b.read()).groups.length, 1);
  });
  it("一串溶解，最终段再切，长缓弯对最终段超过 r 就退回", () => {
    const make = (height: number) => start(sketch({ A: p(0), B: p(100, 12), C: p(200, height), D: p(300, 12), E: p(400) }, [], ["AB", "BC", "CD", "DE"]));
    const dissolve = new Set([1, 2, 3]), b = make(20);
    const t = apply(b, { dissolve, segments: lines(across(150)) });
    same(read(b).points, [p(0), p(150, -100), p(150), p(150, 100), p(400)]);
    same(t.edges.flatMap((e) => e.spans).filter((s) => s.edge.index === 1).map((s) => [fraction(s.start), fraction(s.end)]), [["0/1", "1/2"], ["1/2", "1/1"]]);
    refuse(make(21), { dissolve }, /cannot_dissolve.*最终段/);
  });
});

describe("BRep 第 35 刀 · 共同格点、停机和对照", () => {
  it("两个平面没有共同整数解，在 τ 内挑一个点，必要时找八角以外", () => {
    const half = { numerator: 50n, denominator: 101n }, whole = (x: number) => ({ numerator: BigInt(x), denominator: 1n });
    const wall = (x: number): Plane => [p(x), p(x, 100), p(x, 0, 100)];
    const a: Plane = [p(0), p(101, 0, 1), p(0, 1)];
    const trial = (x: number, planes: Plane[]): Partial<Edits> => ({ intersections: [{
      anchor: p(x), ends: [[whole(0), whole(0), half], [whole(0), whole(100), half]], planes,
    }] });
    const b = bench();
    apply(b, trial(50, [a, wall(50)]));
    same(read(b).points, [p(50), p(50, 100)]);
    const c = bench();
    apply(c, trial(0, [wall(15), wall(-5)]));
    same(read(c).points, [p(5), p(5, 100)]);
    refuse(c, trial(0, [wall(16), wall(-5)]), /no_common_grid.*τ=10/);
    const d = bench();
    apply(d, { segments: lines(line(15, 150)) });
    refuse(d, trial(0, [wall(0)]), /no_common_grid.*必需平面/);
  });
  it("斜面两侧 τ 正好时共用切点，超一格整条退回", () => {
    const plane: Plane = [p(0), p(100), p(0, 4, 3)];
    const make = () => start(sketch({ A: p(-100), B: p(100), C: p(0, 400, 300) }, [{ outer: "ABC", plane }]));
    const b = make();
    apply(b, { segments: lines([p(0, 6, -8), p(0, 60, -80)]) });
    eq(read(b).faces[0][0].length, 4);
    refuse(make(), { segments: lines([p(0, 6, -9), p(0, 60, -80)]) }, /off_plane.*τ=10/);
  });
  it("只切到桥时两个方向各增加一个角", () => {
    const b = start(SAMPLES["桥：来回各走一次"]);
    const t = apply(b, { segments: lines([p(150, 150), p(150, 150, 200)]) });
    eq(t.corners.length, 2);
    eq(read(b).faces[0][0].length, 12);
  });
  it("密集平行和逆序重复描边，交点和相邻端点不丢", () => {
    const b = bench(), parallel = Array.from({ length: 16 }, (_, i) => line(-200, 200, i * 21));
    const repeats = Array.from({ length: 50 }, (_, i) => line(i % 2 ? 150 : -150, i % 2 ? -150 : 150));
    apply(b, { segments: lines(...parallel, ...repeats, [p(0, -100), p(0, 500)]) });
    eq(read(b).edges.length, 16 * 2 + 2 + 17);
    eq(read(b).points.length, 16 * 3 + 2 + 2);
  });
  it("真实的 33 次连续反应，第 32 轮后拒绝，连第 0 轮一起退回", () => {
    const b = bench();
    const posts = Array.from({ length: 33 }, (_, k): Segment => {
      const x = (k + 1) * 100, y = (k + 1) * 19;
      return [p(x, y), p(x, y, 100)];
    });
    // 测试自己的系统命令。拒绝只撤第二条，票还能用，第一条留下。
    let segments = lines(...posts);
    const command = defineCommand({
      name: "test_settle.lines", doc: "测试点边结算的回退。", params: {},
      run(ctx) { settle(ctx, { asset: G, group: -1 }, { ...empty, segments }); },
    });
    const api = new APIRegistry(b.d, [...DOCUMENT_MODEL_API,
      { prefix: "test", version: version(1, 0, 0), layer: "document-model",
        commands: [{ name: "test.remove_table", doc: "台子自带的删表命令。", params: { domain: { schema: { kind: "string" }, doc: "表名。" } } }] },
      { prefix: "test_settle", version: version(1, 0, 0), layer: "system", commands: [command] },
    ]);
    const g = api.beginGesture("同一步的两条命令");
    const ticket = g as unknown as { appendCommand(name: "test_settle.lines", args: Record<string, never>): unknown };
    ticket.appendCommand("test_settle.lines", {});
    check(b);
    eq(read(b).edges.length, 33);
    const before = photo(b.d);
    segments = lines(line(0, 100000));
    ticket.appendCommand("test_settle.lines", {});
    const comment = api.lastComments()[0];
    eq(comment.code, "settle_limit");
    eq(comment.outcome, "canceled");
    assert(/32.*3300,627,0/.test(String(comment.why)), String(comment.why));
    samePhoto(photo(b.d), before);
    check(b);
    eq(g.commit(), "committed");
    eq(read(b).edges.length, 33);
    b.d.undo();
    eq(read(b).edges.length, 0);
  });
  it("老内核逐步对标，斜交、重描、真交和擦除，不围新面", () => {
    const b = newDocument({
      draw: (g, op, b) => { perform(b, g, { segments: lines(...op.segments) }); },
      erase_edges: (g, op, b) => { perform(b, g, { removeEdges: new Set(op.edges.map(locate(b.read()).edge)) }); },
    });
    const ops: Op[] = [
      { op: "draw", segments: [line(-5000, 5000)] },
      { op: "draw", segments: [[p(-3000, -3000), p(3000, 3000)]] },
      { op: "draw", segments: [line(4000, 1000), line(1000, 4000)] },
      { op: "draw", segments: [[p(-4000, -5000), p(-4000, 5000)]] },
      { op: "erase_edges", edges: [line(4000, 5000)] },
    ];
    const result = compareRuns(oldKernel(), b, { steps: ops.length, next: (_, i) => ops[i], without: OLD_KERNEL_LACKS });
    same(result.divergences, []);
    eq(result.steps, ops.length);
  });
  it("真实索引对全扫，打乱行号、输入和方向，三个原点逐步撤销重做、存开", async () => {
    const pick: Picker = (rnd, origin) => {
      const n = (size: number) => Math.floor(rnd() * size);
      const at = (): Grid => add(origin, p(n(601) - 300, n(601) - 300, n(41) - 20));
      return (shape, i) => {
        const before = targets(shape);
        if (i % 5 === 3 && before.points.length) {
          const from = before.points[n(before.points.length)], to = at();
          return { name: "挪点", run(s) {
            perform(s.b, s.g, { moves: new Map([[locate(s.b.read()).point(from), to]]) }, -1, s.candidates);
          } };
        }
        if (i % 5 === 4 && before.edges.length) {
          const erase = [before.edges[n(before.edges.length)]];
          return { name: "擦线", run(s) {
            perform(s.b, s.g, { removeEdges: new Set(s.turned(erase).map(locate(s.b.read()).edge)) }, -1, s.candidates);
          } };
        }
        const batch: Segment[] = [[at(), at()], [at(), at()]];
        if (before.edges.length) batch.push(before.edges[n(before.edges.length)]);
        return { name: "描线", run(s) {
          perform(s.b, s.g, { segments: lines(...s.turned(s.mix(batch))) }, -1, s.candidates);
        } };
      };
    };
    const seeds = walkSeeds([35, 317, 48, 101, 787, 98, 29, 2981, 322, 556, 921, 406], 2);
    const result = await walkBrep({ seeds, steps: 10, pick });
    eq(result.steps, 30 * seeds.length);
    assert(result.met["描线 成"] >= 12 * seeds.length, JSON.stringify(result.met));
  });
});
