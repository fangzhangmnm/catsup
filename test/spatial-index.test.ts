// test/spatial-index.test.ts —— 点边的空间索引（BRep 工单第 33 刀）。created 2026-12-23 by Claude Code。
// 设计 = ai-docs/20261221-planar-brep-spatial-index-design.md 第五节「验法」。
// ① 树一级：随机加、删、挪，盒子始终正好、平衡，交回的包含笨办法（整数精确）算出来的每一个；增量补的和从头建的筛过之后一样。
// ② planar_brep 的文档：随机写点和边，每一步（含退回、取消、撤销、重做、落定填洞）问 near。
// ③ 公共随机乱走（自由建模的命令）：名单的两张照片每一下都比，另外随机问 near。
// ④ 一条规矩一条：段和段之间、±L、还没写进表的位置和线段、问错了抛、放掉。
import { covered, walkSeeds } from "./walk-share.ts";
import { handOf } from "./step-hand.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type Registration } from "../src/document-model/document/index.ts";
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/planar-brep.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { releaseGeometryDerivedData, spatialIndexOf } from "../src/derived-data/of-document.ts";
import { boxesMayMeet, TwoBoxTree } from "../src/derived-data/spatial-index/two-box-tree.ts";
import type { NearTarget } from "../src/derived-data/spatial-index/index.ts";
import { walkDocument, type WalkAction } from "./document-walk-kit.ts";
import { meshCall } from "./freeform-walk-kit.ts";
import { SCENES, segmentOf, segmentsNear, type P3, type Seg } from "./spatial-index-kit.ts";

const L = PLANAR_BREP_GRID.coordinateLimit, R = PLANAR_BREP_GRID.snapRadius;
const J = (v: unknown) => JSON.stringify(v);
const threw = (f: () => unknown): string => { try { f(); return ""; } catch (e) { return (e as Error).message; } };
const up = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => a - b);

/** 照样子里的坐标开的树：行 = 一条线段（moving）或者它的起点。 */
function treeOf(rows: Map<number, Seg>, moving: boolean): TwoBoxTree {
  return new TwoBoxTree({ moving, box: (r, out) => { const s = rows.get(r)!; for (let k = 0; k < 3; k++) { out[k] = out[3 + k] = s[0][k]; if (moving) out[6 + k] = out[9 + k] = s[1][k]; } } });
}
const boxOf = (s: Seg, d: number): Float64Array => Float64Array.from([0, 1].flatMap((i) => [...s[i].map((x) => x - d), ...s[i].map((x) => x + d)]));
const found = (t: TwoBoxTree, s: Seg, d: number): number[] => { const out: number[] = []; t.query({ moving: J(s[0]) !== J(s[1]), box: boxOf(s, d) }, (r) => { out.push(r); }); return up(out); };

describe("两个盒子的树", () => {
  const RANGES: readonly (readonly [string, number, number])[] = [["挤在一起", 0, 60], ["一米", 0, 1e6], ["+L 旁边", L - 1e6, 1e6], ["−L 旁边", -L, 1e6]];
  for (const [name, from, wide] of RANGES) for (const moving of [true, false]) it(`${name}，${moving ? "两个盒子" : "一个盒子"}：随机加、删、挪，不漏，和从头建的一样`, () => {
    for (const seed of [1, 2, 3]) {
      const rnd = seededRandom(seed), rows = new Map<number, Seg>(), t = treeOf(rows, moving);
      const p = (): P3 => [0, 1, 2].map(() => from + Math.round(rnd() * wide)) as unknown as P3;
      // 一半是短的（两头隔几十格），一半随便长
      const seg = (): Seg => { const a = p(); return rnd() < 0.5 ? [a, p()] : [a, a.map((x) => Math.max(-L, Math.min(L, x + Math.round((rnd() - 0.5) * 80)))) as unknown as P3]; };
      t.build(new Int32Array(0), 0);
      let hits = 0;
      for (let i = 0; i < 160; i++) {
        const touched = new Set<number>(), n = rnd() < 0.1 ? 60 : 1 + Math.floor(rnd() * 5), shrink = i % 60 > 35;
        for (let k = 0; k < n; k++) {
          const r = Math.floor(rnd() * 150);
          touched.add(r);
          if (rnd() < (shrink ? 0.75 : 0.25)) rows.delete(r); else rows.set(r, seg());
        }
        t.update([...touched], (r) => rows.has(r));
        const at = `种子 ${seed} 第 ${i} 下`;
        eq(t.problem(), null, at);
        eq(J(t.rows()), J(up(rows.keys())), at);
        assert(t.levels <= 2 + 1.45 * Math.log2(1 + rows.size), `${at}：${rows.size} 行有 ${t.levels} 层`);
        const fresh = treeOf(rows, moving); fresh.build(Int32Array.from(rows.keys()), 150);
        eq(fresh.problem(), null, at);
        const a = p(), ask: Seg = rnd() < 0.3 ? [a, a] : rnd() < 0.5 && rows.size ? [...rows.values()][Math.floor(rnd() * rows.size)] : [a, p()];
        const want = up([...rows].filter(([, s]) => segmentsNear(moving ? s : [s[0], s[0]], ask, BigInt(R * R))).map(([r]) => r));
        const got = found(t, ask, R), scratch = found(fresh, ask, R), near = (xs: number[]) => J(xs.filter((r) => want.includes(r)));
        eq(near(got), J(want), `${at}：增量补的漏了`); eq(near(scratch), J(want), `${at}：从头建的漏了`);
        hits += want.length;
      }
      assert(hits > 20, `真的有邻居：${hits}`);
    }
  });
  it("对照：挪了不报 = 查得出来", () => {
    const rows = new Map<number, Seg>(Array.from({ length: 40 }, (_, i) => [i, [[i, 0, 0], [i, 9, 0]]])), t = treeOf(rows, true);
    t.build(Int32Array.from(rows.keys()), 40); eq(t.problem(), null);
    rows.set(7, [[500, 0, 0], [500, 9, 0]]);
    assert(/its box is not the box of what is below it/.test(t.problem() ?? ""), String(t.problem()));
  });
  it("单独一条斜的长边：外接盒里的别处不算候选", () => {
    const e = boxOf([[0, 0, 0], [1e6, 1e6, 1e6]], 0), far = boxOf([[1e6, 0, 0], [1e6, 0, 0]], R), on = boxOf([[5e5, 5e5 + 15, 5e5], [0, 0, 0]], R);
    eq(boxesMayMeet(e, 0, true, far, false), false); eq(boxesMayMeet(e, 0, true, on, false), true);
  });
  it("一样的行很多、顺着排好的行：整批建照样对半分", () => {
    for (const make of [(i: number): Seg => [[0, 0, 0], [5, 5, i % 2]], (i: number): Seg => [[i, 0, 0], [i, 9, 0]]]) {
      const rows = new Map<number, Seg>(Array.from({ length: 3000 }, (_, i) => [i, make(i)])), t = treeOf(rows, true);
      t.build(Int32Array.from(rows.keys()), 3000);
      eq(t.problem(), null); eq(t.levels, 10);   // 500 个叶子
    }
  });
});

const G = "00000000-0000-4000-8000-0000000000a1";
function maker(extra: readonly Registration[] = []): Document {
  let n = 0;
  return withGeometryReadings(createBareDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra], unstamped: STANDARD_UNSTAMPED, devChecks: true }));
}
function brep(): Document {
  const d = maker();
  d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  return d;
}
/** 表里现在活着的点和边（不经索引）。 */
function wiresOf(d: Document, g: string): { points: Map<number, P3>; edges: Map<number, Seg> } {
  const P = d.reader.table(g, "point")!, E = d.reader.table(g, "edge")!, x = P.column("position"), ends = E.column("point");
  const points = new Map<number, P3>(), edges = new Map<number, Seg>();
  for (let p = 0; p < P.end; p++) if (P.alive(p)) points.set(p, [x[3 * p], x[3 * p + 1], x[3 * p + 2]]);
  for (let e = 0; e < E.end; e++) if (E.alive(e)) edges.set(e, [points.get(ends[2 * e])!, points.get(ends[2 * e + 1])!]);
  return { points, edges };
}
/** 问一次，和笨办法比（坐标是整数）；交回真的邻居有几个。 */
function askAndCompare(d: Document, g: string, what: NearTarget, ask: Seg, r: number, at: string): number {
  const w = wiresOf(d, g), dd = BigInt(r * r), index = spatialIndexOf(d);
  const points = up([...w.points].filter(([, p]) => segmentsNear([p, p], ask, dd)).map(([i]) => i));
  const edges = up([...w.edges].filter(([, s]) => segmentsNear(s, ask, dd)).map(([i]) => i));
  for (const [name, x] of [["留着的", index.get(g)], ["从头算的", index.fromScratch(g)]] as const) {
    const got = x.near(what, r);
    for (const [k, want, have] of [["点", points, got.points], ["边", edges, got.edges]] as const) {
      eq(new Set(have).size, have.length, `${at}：${name}${k}有重的`);
      eq(J(up(have).filter((i) => want.includes(i))), J(want), `${at}：${name}${k}`);
    }
  }
  return points.length + edges.length;
}
const photosAgree = (d: Document, at: string): void => { for (const p of d.derived.photos()) eq(p.error, null, at); eq((spatialIndexOf(d).snapshot() as Record<string, { problem: unknown }>)[G]?.problem ?? null, null, at); };

describe("planar_brep 的文档上：随机写点和边", () => {
  it("每一步之后 near 不漏，留着的和从头算的一样；含退回、取消、撤销、重做、落定填洞", () => {
    let hits = 0, compared = 0;
    for (const seed of walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 3)) {
      const d = brep(), rnd = seededRandom(seed), hand = handOf(d), at0 = seed % 4 === 0 ? L - 400 : 0;
      const pos = (): P3 => [0, 1, 2].map(() => at0 + Math.floor(rnd() * 400)) as unknown as P3;
      const some = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
      let marks: number[] = [];
      for (let i = 0; i < 150; i++) {
        const at = `种子 ${seed} 第 ${i} 下`, x = rnd();
        if (!d.gestureOpen) { if (x < 0.2) { d.undo(); if (!d.reader.has(G)) { photosAgree(d, at); d.redo(); } /* 连建它的那一步也撤了 = 重做回来 */ } else if (x < 0.35) d.redo(); else { hand.beginGesture("near"); marks = []; } }
        else if (x < 0.06) hand.cancelGesture();
        else if (x < 0.16) hand.commitGesture();
        else if (x < 0.22) marks.push(hand.insertMark());
        else if (x < 0.28 && marks.length) { const k = Math.floor(rnd() * marks.length); hand.rollbackToMark(marks[k]); marks.length = k + 1; }
        else hand.runOpen([G], (tables) => {
          const P = tables.table(G, "point")!, E = tables.table(G, "edge")!, w = wiresOf(d, G), ps = [...w.points.keys()], es = [...w.edges.keys()];
          if (x < 0.5 || ps.length < 6) { const first = P.end, n = 2 + Math.floor(rnd() * 8); P.addRows(n, { position: Array.from({ length: n }, pos).flat() }); for (let k = 0; k + 1 < n; k += 1 + Math.floor(rnd() * 2)) E.addRows(1, { point: [first + k, first + k + 1] }); }
          else if (x < 0.75) for (let k = 0; k < 3; k++) P.column("position").setRow(some(ps), pos());
          else if (x < 0.8) { const all = P.column("position").writable(); for (const p of ps) all[3 * p] = pos()[0]; }
          else if (es.length) E.removeRows([...new Set([some(es), some(es)])]);
        });
        if (rnd() < 0.7) {
          const w = wiresOf(d, G), k = rnd(), a = pos(), b = pos();
          const p = w.points.size ? some([...w.points.keys()]) : -1, e = w.edges.size ? some([...w.edges.keys()]) : -1;
          hits += k < 0.3 && p >= 0 ? askAndCompare(d, G, { point: p }, [w.points.get(p)!, w.points.get(p)!], R, at) : k < 0.6 && e >= 0 ? askAndCompare(d, G, { edge: e }, w.edges.get(e)!, R, at)
            : k < 0.8 ? askAndCompare(d, G, a, [a, a], 60, at) : askAndCompare(d, G, [a, b], [a, b], R, at);
          compared++;
        }
        if (rnd() < 0.3) photosAgree(d, at);
      }
      if (d.gestureOpen) hand.cancelGesture();
      photosAgree(d, `种子 ${seed} 最后`);
      eq(spatialIndexOf(d).fault, null, "补的时候没抛过");
    }
    assert(hits > 300 && compared > 200, `${hits} 个邻居，${compared} 次`);
  });
});

describe("公共随机乱走（自由建模的命令）", () => {
  it("名单上的两张照片每一下都一样；随机问的不漏", () => {
    let asked = 0, near = 0;
    // mesh 的坐标是带小数的微米，笨办法用双精度比；离边界不到十亿分之一的不算漏
    const ASK: WalkAction = { name: "near", run: (d, rnd) => {
      const index = spatialIndexOf(d);
      for (const g of d.reader.guids()) {
        if (!d.reader.table(g, "point")) continue;
        const w = wiresOf(d, g), x = index.get(g);
        if (!w.edges.size) continue;
        const [e, s] = [...w.edges][Math.floor(rnd() * w.edges.size)], r = rnd() < 0.5 ? 20 : 3e5, got = new Set(x.near({ edge: e }, r).points);
        for (const [p, q] of w.points) {
          const u = [0, 1, 2].map((k) => s[1][k] - s[0][k]), v = [0, 1, 2].map((k) => q[k] - s[0][k]), l = u[0] ** 2 + u[1] ** 2 + u[2] ** 2;
          const t = l ? Math.max(0, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / l)) : 0;
          if (Math.sqrt([0, 1, 2].reduce((sum, k) => sum + (v[k] - t * u[k]) ** 2, 0)) <= r * (1 - 1e-9)) { near++; if (!got.has(p)) WRONG.push(`${g} edge ${e} r ${r}: point ${p} is missing`); }
        }
        asked++;
      }
    } }, WRONG: string[] = [];
    walkDocument({ make: (extra) => { const d = maker(extra); spatialIndexOf(d); return d; }, seeds: walkSeeds([1, 2, 3, 4, 5, 6], 1), steps: 250, calls: (d, rnd) => meshCall(d, rnd), actions: new Array(12).fill(ASK) });
    eq(WRONG.slice(0, 3).join("\n"), "");
    assert(asked > 10 && near > 10, `${asked} 次、${near} 个`);
    covered(asked > 100 && near > 500, `${asked} 次、${near} 个`);
  });
});

describe("near：一条规矩一条", () => {
  const add = (d: Document, points: readonly P3[], edges: readonly (readonly number[])[]) => handOf(d).runOpen([G], (t) => { t.table(G, "point")!.addRows(points.length, { position: points.flat() }); t.table(G, "edge")!.addRows(edges.length, { point: edges.flat() }); });
  it("一条命令当中：段和段之间看得到刚写的，开着的一段里抛", () => {
    const d = brep(), hand = handOf(d), index = spatialIndexOf(d);
    eq(index.get(G).near([0, 0, 0], R).points.length, 0);
    hand.beginGesture("two stretches");
    add(d, [[0, 0, 0], [1000, 0, 0]], [[0, 1]]);
    eq(J([...index.get(G).near([500, 20, 0], R).edges]), "[0]"); eq(index.get(G).near([500, 21, 0], R).edges.length, 0);
    hand.runOpen([G], (t) => {
      t.table(G, "point")!.column("position").setRow(1, [0, 1000, 0]);
      assert(/derived data cannot be read|open/.test(threw(() => index.get(G))), "开着的一段里");
    });
    eq(index.get(G).near([500, 20, 0], R).edges.length, 0, "只挪了点，边没被写");
    eq(J([...index.get(G).near([20, 500, 0], R).edges]), "[0]");
    hand.cancelGesture();
    eq(index.get(G).near([0, 0, 0], R).points.length, 0);
  });
  it("包含自己和相邻的；±L 上精确；带小数的距离", () => {
    const d = brep(), hand = handOf(d), index = spatialIndexOf(d);
    hand.beginGesture("corner");
    add(d, [[L, L, L], [L - 20, L, L], [L - 41, L, L], [-L, -L, -L]], [[0, 1], [3, 0]]);
    hand.commitGesture();
    let x = index.get(G).near({ point: 0 }, R);
    eq(J(up(x.points)), "[0,1]"); eq(J(up(x.edges)), "[0,1]");
    x = index.get(G).near({ point: 2 }, 21); eq(J(up(x.points)), "[1,2]");
    eq(J(up(index.get(G).near({ point: 2 }, 20).points)), "[2]", "差一格");
    eq(J(up(index.get(G).near([0, 0, 0], Math.SQRT2 * R).edges)), "[1]", "从一个角到另一个角的边穿过原点");
    assert(index.get(G).near([L - 41, L, L], Math.sqrt(441)).points.includes(1), "√441");
    eq(index.get(G).near([0, 0, 0], 4 * L).points.length, 4);
  });
  it("问错了抛：不活的、样子不对的、距离不对的、没有点边的东西", () => {
    const d = brep(), hand = handOf(d);
    hand.beginGesture("x"); add(d, [[0, 0, 0], [9, 0, 0]], [[0, 1]]); hand.commitGesture();
    const i = spatialIndexOf(d).get(G), bad = (w: unknown, r = 1) => threw(() => i.near(w as NearTarget, r));
    assert(/point 2 is not alive/.test(bad({ point: 2 })) && /edge -1 is not alive/.test(bad({ edge: -1 })), "不活的");
    for (const w of [null, {}, { point: 0, edge: 0 }, [0, 0], [0, 0, NaN], [[0, 0, 0]]]) assert(/near takes/.test(bad(w)), J(w));
    for (const r of [-1, NaN, Infinity]) assert(/the distance is/.test(bad([0, 0, 0], r)), String(r));
    assert(threw(() => spatialIndexOf(d).get("00000000-0000-4000-8000-0000000000ff")).includes("no points and edges"), "不在的");
  });
  it("一份文档一份；照问法放掉；东西删了就放，撤销回来重算", () => {
    const d = brep(), hand = handOf(d), index = spatialIndexOf(d);
    eq(spatialIndexOf(d) === index, true);
    hand.beginGesture("x"); add(d, [[0, 0, 0], [9, 0, 0]], [[0, 1]]); hand.commitGesture();
    index.get(G); eq(Object.keys(index.snapshot() as object).length, 1);
    releaseGeometryDerivedData(d, () => false); eq(Object.keys(index.snapshot() as object).length, 0);
    index.get(G); d.runGesture([{ name: "document.asset.delete", args: { assets: [G] } }]);
    eq(Object.keys(index.snapshot() as object).length, 0); d.undo();
    eq(index.get(G).near([0, 0, 0], 1).points.length, 1);
  });
  it("和笨办法比：几种样子各问一批", () => {
    for (const [name, make] of Object.entries(SCENES)) {
      const rnd = seededRandom(5), w = make(150, rnd), d = brep(), hand = handOf(d);
      hand.beginGesture(name); add(d, w.points, w.edges); hand.commitGesture();
      for (let k = 0; k < 12; k++) { const e = Math.floor(rnd() * w.edges.length); askAndCompare(d, G, { edge: e }, segmentOf(w, e), R, `${name} 边 ${e}`); }
    }
  });
});
