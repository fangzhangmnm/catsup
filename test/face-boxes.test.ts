// test/face-boxes.test.ts —— 面包围盒（BRep 工单第 34 刀）。created 2026-12-25 by Claude Code。
// 道理 = ai-docs/20261222-planar-brep-engine-proposal.md 第四节。笨办法和对拍 = ./face-boxes-kit.ts。
// ① 点名的用例：只动洞、换起点、只改 next、删旧行再用同号、填洞搬行、整列写、只挪点……每一条之后留着的和从头算的一样，和全扫比一张不漏；该补的真是补的，不是整份重建。
// ② 公共随机乱走（自由建模的命令）：名单的两张照片每一下都比，另外随机问。planar-brep 底座的原子的乱走在 test/planar-brep-base-walk.test.ts 里挂着同一套查法。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type Registration } from "../src/document-model/document/index.ts";
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/planar-brep.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { faceBoxesOf, releaseGeometryDerivedData, spatialIndexOf } from "../src/derived-data/of-document.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import type { PlanarBrepWrite } from "../src/systems/planar-brep/index.ts";
import { walkDocument, type WalkAction } from "./document-walk-kit.ts";
import { meshCall } from "./freeform-walk-kit.ts";
import { askFaces, boxesInTables, facesAgree, someBox, up, type Box, type P3 } from "./face-boxes-kit.ts";
import { bench, G, PLANE, ringOf, rows, type Bench } from "./planar-brep-base-kit.ts";

const L = PLANAR_BREP_GRID.coordinateLimit, TAU = PLANAR_BREP_GRID.planeTolerance;
const J = (v: unknown): string => JSON.stringify(v);
const threw = (f: () => unknown): string => { try { f(); return ""; } catch (e) { return (e as Error).message; } };

/** 在 xy 平面上（高 z）加一个矩形；交回四个点的行。边一起加。 */
function rectangle(w: PlanarBrepWrite, x0: number, y0: number, x1: number, y1: number, z = 0): number[] {
  const p = w.addPoints([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], -1), ps = [p, p + 1, p + 2, p + 3];
  w.addEdges(ps.flatMap((q, i) => [q, ps[(i + 1) % 4]]));
  return ps;
}
const loop = (ps: readonly number[]) => ({ corners: ps.map((point) => ({ point })) });
const face = (w: PlanarBrepWrite, ps: readonly number[], holes: readonly (readonly number[])[] = []): number =>
  w.setLoops([{ face: -1, outer: loop(ps), holes: holes.map((h) => ({ hole: -1, loop: loop(h) })), plane: PLANE, frontClockwise: false }]).faces[0];
/** 一排隔开的方片，第 i 张 = x 从 1000·i 起、边长 100。交回每一张的面和点。 */
const tiles = (w: PlanarBrepWrite, n: number): { faces: number[]; points: number[][] } => {
  const points = Array.from({ length: n }, (_, i) => rectangle(w, 1000 * i, 0, 1000 * i + 100, 100));
  return { faces: points.map((p) => face(w, p)), points };
};
/** 开发检查关着：它每次发布都把派生数据问一遍，账就攒不起来，「中间没问过」就不是真的。 */
const open = (): Bench => { const b = bench(false); withGeometryReadings(b.d); return b; };
const found = (b: Bench, box: Box): number[] => up(faceBoxesOf(b.d).get(G).intersecting(...box));
const tileBox = (i: number): Box => [[1000 * i + 50, 50, -TAU], [1000 * i + 50, 50, TAU]];
/** 做一件事，之前先问一次（留下一份）。之后查：真是补的（patched）还是整份重建、照片、每张面自己的盒和随机几块。 */
function step(b: Bench, at: string, patched: boolean | null, program: () => void): void {
  const boxes = faceBoxesOf(b.d), had = boxes.get(G);
  program();
  const now = boxes.get(G);
  if (patched !== null) eq(now === had, patched, `${at}：${patched ? "该是补的" : "该是整份重建"}`);
  facesAgree(b.d, at);
  for (const box of boxesInTables(b.d, G).values()) askFaces(b.d, G, box, at);
  const rnd = seededRandom(7);
  for (let i = 0; i < 20; i++) askFaces(b.d, G, someBox(b.d, G, rnd), at);
}

describe("面包围盒：一条规矩一条", () => {
  it("大墙中央的一扇窗：离墙的点和边都远，照样找得到墙；墙外的找不到", () => {
    const b = open(), s = 1e9;   // 一公里见方
    let wall = -1;
    b.run((w) => { wall = face(w, rectangle(w, 0, 0, s, s)); face(w, rectangle(w, 0, 0, s, s, 5_000_000)); });
    eq(J(found(b, [[s / 2 - 5e5, s / 2 - 5e5, -2 * TAU], [s / 2 + 5e5, s / 2 + 5e5, 2 * TAU]])), J([wall]));
    eq(J(found(b, [[s / 2, s / 2, 2 * TAU], [s / 2, s / 2, 4_000_000]])), "[]", "两堵墙中间");
    eq(J(found(b, [[2 * s, 0, 0], [2 * s, s, 0]])), "[]");
  });
  it("闭盒：刚碰到算，差一格不算；±L 上照样不漏", () => {
    const b = open();
    b.run((w) => { tiles(w, 2); face(w, rectangle(w, L - 100, L - 100, L, L, L)); face(w, rectangle(w, -L, -L, 100 - L, 100 - L, -L)); });
    eq(J(found(b, [[100, 100, 0], [999, 100, 0]])), "[0]"); eq(J(found(b, [[101, 0, 0], [999, 100, 0]])), "[]"); eq(J(found(b, [[101, 0, 0], [1000, 100, 0]])), "[1]");
    assert(found(b, [[L, L, L], [L, L, L]]).includes(2) && found(b, [[-L, -L, -L], [-L, -L, -L]]).includes(3), "±L");
    eq(J(found(b, [[-L - 2 * TAU, -L - 2 * TAU, -L - 2 * TAU], [L + 2 * TAU, L + 2 * TAU, L + 2 * TAU]])), "[0,1,2,3]", "查询可以伸到 ±L 外面");
    // float32 存不准的整数：往外取整，贴着四个角问都不漏
    const far = open(), at = 2 ** 40 + 1;
    far.run((w) => { face(w, rectangle(w, at, -at - 102, at + 102, -at, 3)); });
    for (const x of [at, at + 102]) for (const y of [-at, -at - 102]) eq(askFaces(far.d, G, [[x, y, 3], [x, y, 3]], J([x, y])), 1);
  });
  it("只动洞：开洞、挪洞上的点、拆掉洞，外盒不变，面照样找得到", () => {
    const b = open();
    let wall = -1, window: number[] = [], hole = -1;
    b.run((w) => { wall = face(w, rectangle(w, 0, 0, 1000, 1000)); tiles(w, 12); });
    const before = J(boxesInTables(b.d, G).get(wall));
    step(b, "开洞", true, () => b.run((w) => { window = rectangle(w, 400, 400, 600, 600); hole = w.setLoops([{ face: wall, holes: [{ hole: -1, loop: loop(window) }] }]).holes[0][0]; }));
    step(b, "挪洞上的点", true, () => b.run((w) => { w.movePoints([window[0]], [300, 300, 0]); }));
    step(b, "拆洞", true, () => b.run((w) => { w.setLoops([{ face: wall, dropHoles: [hole] }]); }));
    eq(J(boxesInTables(b.d, G).get(wall)), before);
  });
  it("只挪点：用到它的每张面都重看，没用到的不动；圈的起点、next 都没被写", () => {
    const b = open();
    let shared = -1;
    b.run((w) => { const a = rectangle(w, 0, 0, 100, 100), p = w.addPoints([200, 0, 0, 200, 100, 0], -1); face(w, a); w.addEdges([a[1], p, p, p + 1, p + 1, a[2]]); face(w, [a[1], p, p + 1, a[2]]); shared = a[2]; tiles(w, 12); });
    step(b, "挪共用的点", true, () => b.run((w) => { w.movePoints([shared], [100, 5000, 70]); }));
    eq(J(found(b, [[90, 4000, 0], [110, 4000, 70]])), "[0,1]");
    step(b, "挪回来", true, () => { b.d.undo(); });
    eq(J(found(b, [[90, 4000, 0], [110, 4000, 70]])), "[]");
  });
  it("只改 next：两圈交换后半截，起点、角上的点都不变", () => {
    const b = open();
    let a: number[] = [], c: number[] = [], ps: number[][] = [];
    b.run((w) => { const t = tiles(w, 14); ps = t.points; a = ringOf(w, w.outer(0)); c = ringOf(w, w.outer(1)); });
    const cells = (domain: string, column: string): string => J(Array.from(b.d.reader.table(G, domain)!.column(column))), point = cells("corner", "point"), first = cells("face", "corner"), next = cells("corner", "next");
    step(b, "交换后半截", true, () => b.run((w) => {
      w.addEdges([ps[0][1], ps[1][2], ps[1][3], ps[0][0], ps[1][1], ps[0][2], ps[0][3], ps[1][0]]);
      const keep = (...cs: number[]) => ({ corners: cs.map((k) => ({ keep: k })) });
      w.setLoops([{ face: 0, outer: keep(a[0], a[1], c[2], c[3]) }, { face: 1, outer: keep(c[0], c[1], a[2], a[3]) }]);
    }));
    eq(cells("corner", "point"), point); eq(cells("face", "corner"), first); assert(cells("corner", "next") !== next, "next 真的变了");
    eq(J(found(b, [[500, 50, 0], [500, 50, 0]])), "[0,1]", "两张都从第一片伸到第二片");
  });
  it("换起点：两张面对调整圈，只有 face.corner 被写；角改指到别的点，只有 corner.point 被写", () => {
    const b = open();
    let ps: number[][] = [], p = -1;
    b.run((w) => { ps = tiles(w, 12).points; p = w.addPoints([2000, 9000, 0], -1); });
    const next = (): string => J(Array.from(b.d.reader.table(G, "corner")!.column("next"))), was = next();
    step(b, "对调", true, () => b.run((w) => { const [a, c] = [w.outer(0), w.outer(1)]; w.setLoops([{ face: 0, outer: { loop: c } }, { face: 1, outer: { loop: a } }]); }));
    eq(J(found(b, tileBox(0))), "[1]"); eq(J(found(b, tileBox(1))), "[0]");
    step(b, "改指", true, () => b.run((w) => {
      const ring = ringOf(w, w.outer(2));
      w.addEdges([ps[2][2], p, p, ps[2][0]]);
      w.setLoops([{ face: 2, outer: { corners: ring.map((c, i) => (i === 3 ? { move: c, to: p } : { keep: c })) } }]);
    }));
    eq(next(), was); eq(J(found(b, [[2000, 8999, 0], [2000, 8999, 0]])), "[2]");
  });
  it("删旧行再用同号：删掉的面、角、点的号发给了别处的新面，中间没问过", () => {
    const b = open();
    let last = -1;
    b.run((w) => { const t = tiles(w, 12); last = t.faces[11]; });
    const ends = (): string => J(["point", "edge", "corner", "face"].map((d) => b.d.reader.table(G, d)!.end)), was = ends();
    step(b, "删最后一张、另开一张", true, () => {
      b.run((w) => { const ps = ringOf(w, w.outer(last)).map((c) => w.corner(c).point); w.setLoops([], [last]); w.removeEdges(ps.flatMap((p) => w.edgesAt(p).filter((e) => w.ends(e)[0] === p))); w.removePoints(ps); });
      b.run((w) => { eq(face(w, rectangle(w, 0, 7000, 100, 7100)), last, "同一个号"); });
    });
    eq(ends(), was); eq(J(found(b, tileBox(11))), "[]"); eq(J(found(b, [[50, 7050, 0], [50, 7050, 0]])), J([last]));
  });
  it("落定填洞搬行：删中间的面、角、点，末尾的搬进来；一步当中（洞还在）和落定之后都对", () => {
    const b = open();
    b.run((w) => { tiles(w, 20); });
    const drop = (w: PlanarBrepWrite, f: number): void => { const ps = ringOf(w, w.outer(f)).map((c) => w.corner(c).point); w.setLoops([], [f]); w.removeEdges([...new Set(ps.flatMap((p) => w.edgesAt(p)))]); w.removePoints(ps); };
    step(b, "删第 4、9 张", true, () => {
      const boxes = faceBoxesOf(b.d), g = b.d.beginGesture("remove"), kept = boxes.get(G);
      g.runOpen([G], (t) => { const w = b.writing(t); drop(w, 4); drop(w, 9); });
      eq(boxes.get(G) === kept, true, "一步当中也是补的"); facesAgree(b.d, "一步当中"); eq(J(found(b, tileBox(4))), "[]"); eq(J(found(b, tileBox(19))), "[19]");
      g.commit();
    });
    eq(b.d.reader.table(G, "face")!.end, 18); eq(J(found(b, tileBox(9))), "[]"); assert(found(b, tileBox(19))[0] < 18 && found(b, tileBox(18))[0] < 18, "搬了号");
    step(b, "撤销", true, () => { b.d.undo(); }); eq(J(found(b, tileBox(19))), "[19]");
    step(b, "重做", true, () => { b.d.redo(); });
  });
  it("说不出是哪几行 = 整份重建：全部挪一遍、整列直接写、面表上加一列", () => {
    const b = open();
    let all: number[] = [];
    b.run((w) => { tiles(w, 40); all = rows(w, "point"); });
    step(b, "全部挪", false, () => b.run((w) => { w.movePoints(all, all.flatMap((p) => { const [x, y] = w.position(p); return [x, y, 500]; })); }));
    eq(J(found(b, tileBox(3))), "[]");
    step(b, "整列直接写", null, () => { const g = b.d.beginGesture("raw"); g.runOpen([G], (t) => { const z = t.table(G, "point")!.column("position").writable(); for (const p of all) z[3 * p + 2] = 0; }); g.commit(); });
    eq(J(found(b, tileBox(3))), "[3]");
    step(b, "加一列", false, () => { const g = b.d.beginGesture("column"); g.runOpen([G], (t) => { t.table(G, "face")!.addColumn({ name: "mark", type: "bool", inheritance: { merge: "any", grown: "neighbour", differ: "say", interpolation: "nearest" } }); }); g.commit(); });
  });
  it("没关系的写不动它：平面、正背、归属、没挨着面的线", () => {
    const b = open();
    b.run((w) => { tiles(w, 12); });
    const boxes = faceBoxesOf(b.d); boxes.get(G);
    step(b, "平面、正背、归属、悬线", true, () => b.run((w) => { w.setPlanes([0], [0, 0, 1, 1, 0, 1, 0, 1, 1]); w.setFrontClockwise([1], [1]); w.setGroup([0, 1, 2, 3], w.addGroup()); const p = w.addPoints([0, 0, 900, 5, 5, 900], -1); w.addEdges([p, p + 1]); }));
    eq(J(found(b, [[0, 0, 900], [9, 9, 900]])), "[]", "悬线不是面");
  });
  it("一条命令当中：段和段之间看得到刚写的，开着的一段里抛；取消之后回来", () => {
    const b = open(), boxes = faceBoxesOf(b.d);
    eq(J(found(b, tileBox(0))), "[]", "空的定义");
    b.trying((segment) => {
      segment((w) => { tiles(w, 3); });
      eq(J(found(b, tileBox(2))), "[2]");
      segment((w) => { w.setLoops([], [2]); assert(/derived data cannot be read|open/.test(threw(() => boxes.get(G))), "开着的一段里"); });
      eq(J(found(b, tileBox(2))), "[]"); facesAgree(b.d, "段和段之间");
    });
    eq(J(found(b, tileBox(0))), "[]"); facesAgree(b.d, "取消之后");
  });
  it("两个定义：问的是另一个时这一个的账也取走了，攒着的几次一次不丢", () => {
    const b = open(), other = "00000000-0000-4000-8000-0000000000b2", boxes = faceBoxesOf(b.d), near = spatialIndexOf(b.d);
    b.d.runGesture([{ name: "document.asset.add", args: { asset: other, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
    b.run((w) => { tiles(w, 12); });
    const kept = boxes.get(G), index = near.get(G);
    for (const [i, z] of [[0, 300], [5, 400], [9, 500]]) {
      b.run((w) => { w.movePoints([4 * i], [1000 * i, 0, z]); });
      boxes.get(other); near.get(other);
    }
    eq(boxes.get(G) === kept && near.get(G) === index, true, "是补的"); facesAgree(b.d, "攒了三次");
    for (const [i, z] of [[0, 300], [5, 400], [9, 500]]) {
      eq(J(found(b, [[1000 * i, 0, z], [1000 * i, 0, z]])), J([i])); eq(J([...near.get(G).near([1000 * i, 0, z], 1).points]), J([4 * i]), "点边的空间索引用的是同一份攒法");
    }
  });
  it("问错了抛；一份文档一份；照问法放掉；东西删了就放，撤销回来重算", () => {
    const b = open(), boxes = faceBoxesOf(b.d);
    b.run((w) => { tiles(w, 2); });
    const x = boxes.get(G), bad = (lower: unknown, upper: unknown): string => threw(() => x.intersecting(lower as P3, upper as P3));
    for (const [lower, upper] of [[[0, 0, 0], [0, 0, -1]], [[0, 0], [1, 1]], [[0, 0, NaN], [1, 1, 1]], [[0, 0, 0], [1, 1, Infinity]], [null, [0, 0, 0]]]) assert(/intersecting takes/.test(bad(lower, upper)), J([lower, upper]));
    assert(threw(() => boxes.get("00000000-0000-4000-8000-0000000000ff")).includes("has no faces"), "不在的");
    eq(faceBoxesOf(b.d) === boxes, true);
    releaseGeometryDerivedData(b.d, () => false); eq(J(boxes.snapshot()), "{}");
    boxes.get(G); b.d.runGesture([{ name: "document.asset.delete", args: { assets: [G] } }]);
    eq(J(boxes.snapshot()), "{}"); b.d.undo(); eq(J(found(b, tileBox(1))), "[1]");
  });
  it("几千个角的一张面和小面混在一起：各自挪了都对", () => {
    const b = open(), n = 3000;
    b.run((w) => {
      const p = w.addPoints(Array.from({ length: n }, (_, i) => [Math.round(5e6 * Math.cos((2 * Math.PI * i) / n)), Math.round(5e6 * Math.sin((2 * Math.PI * i) / n)), 0]).flat(), -1), ps = Array.from({ length: n }, (_, i) => p + i);
      w.addEdges(ps.flatMap((q, i) => [q, ps[(i + 1) % n]])); face(w, ps); tiles(w, 5);
    });
    step(b, "挪小的", true, () => b.run((w) => { w.movePoints([n], [0, 0, 9]); }));
    step(b, "挪大的上的一个点", true, () => b.run((w) => { w.movePoints([0], [6e6, 0, 0]); }));
    eq(J(found(b, [[5.5e6, -1, 0], [5.5e6, 1, 0]])), "[0]");
  });
});

let made = 0;
function maker(extra: readonly Registration[] = []): Document {
  return withGeometryReadings(createBareDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++made}`, now: () => `t${made}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra], unstamped: STANDARD_UNSTAMPED, devChecks: true }));
}
describe("公共随机乱走（自由建模的命令）", () => {
  it("名单上的两张照片每一下都一样；随机问的和全扫一样", () => {
    let asked = 0, hits = 0;
    const WRONG: string[] = [];
    const ASK: WalkAction = { name: "faces", run: (d, rnd) => {
      for (const g of d.reader.guids()) if (d.reader.table(g, "face")?.count) { try { hits += askFaces(d, g, someBox(d, g, rnd), g); asked++; } catch (e) { WRONG.push((e as Error).message); } }
    } };
    walkDocument({ make: (extra) => { const d = maker(extra); faceBoxesOf(d); return d; }, seeds: walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 1), steps: 250, calls: (d, rnd) => meshCall(d, rnd), actions: new Array(12).fill(ASK) });   // 有几组种子几乎没造出过面，所以走 12 组
    eq(WRONG.slice(0, 3).join("\n"), "");
    assert(asked > 10 && hits > 5, `${asked} 次、${hits} 张`);
    covered(asked > 100 && hits > 200, `${asked} 次、${hits} 张`);
  });
});
