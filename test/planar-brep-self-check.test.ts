// test/planar-brep-self-check.test.ts —— BRep 工单第 32 刀：整份自检、照 D7 比两份几何、全扫的候选。
// created 2026-12-25 by Claude Code。
import { describe, it, eq, assert } from "./runner.mjs";
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { spatialIndexOf } from "../src/derived-data/of-document.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import type { Grid } from "../src/systems/planar-brep/index.ts";
import { bench, G, type Bench } from "./planar-brep-base-kit.ts";
import { covers, fullScan } from "./planar-brep-full-scan.ts";
import { EVERY_SAMPLE, SAMPLES } from "./planar-brep-samples.ts";
import { regionsOn, report, selfCheck, violations, type Rule } from "./planar-brep-self-check.ts";
import { add, brepOf, difference, locate, moved, sketch, targets, writeBrep, type Brep, type BrepFace } from "./planar-brep-shape.ts";

const L = PLANAR_BREP_GRID.coordinateLimit;
const rulesOf = (b: Brep): string => [...new Set(violations(b).map((v) => v.rule))].sort().join(" ");
const inTable = (b: Brep, seed?: number): Bench => { const t = bench(); t.run((w) => writeBrep(w, b, seed === undefined ? undefined : seededRandom(seed))); return t; };
const withFace = (b: Brep, i: number, change: Partial<BrepFace>): Brep => ({ ...b, faces: b.faces.map((f, k) => (k === i ? { ...f, ...change } : f)) });
const withoutEdge = (b: Brep, i: number): Brep => ({ ...b, edges: b.edges.filter((_, k) => k !== i) });
/** 一个 10 毫米见方的方片，另加几个点。 */
const S = 10_000, square = { A: [0, 0, 0], B: [S, 0, 0], C: [S, S, 0], D: [0, S, 0] } as const satisfies Record<string, Grid>;
/** 平面上取三个整数点，高度差正好是 z。 */
const flat = (z = 0): [Grid, Grid, Grid] => [[0, 0, z], [S, 0, z], [0, S, z]];

describe("planar-brep 的整份自检：合定义的", () => {
  it("手写的每一份都过；换一套行号、两头换位、整张反着存、平面换三个位置写，还过；挪到 ±L 边上还过", () => {
    const far = L - 1e9;
    for (const [name, b] of EVERY_SAMPLE) {
      eq(report(violations(b)), "", name);
      for (const by of [[far, far, far], [-far, far, -far]] as Grid[]) eq(report(violations(moved(b, by))), "", `${name} 挪到 ${by}`);
      for (const seed of [undefined, 1, 2, 3]) { const t = inTable(b, seed); eq(report(selfCheck(t.read())), "", `${name} 种子 ${seed}`); eq(t.seen.disagreed.length, 0); }
    }
  });
  it("r、τ 正好在线上的：距离 20 格不行、21 格行；离平面 10 格行、11 格不行", () => {
    const wires = (gap: number): Brep => sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [0, gap, 0], D: [S, gap, 0] }, [], ["AB", "CD"]);
    eq(rulesOf(wires(20)), "distance"); eq(rulesOf(wires(21)), "");
    const lifted = (z: number): Brep => sketch({ ...square, C: [S, S, z] }, [{ outer: "ABCD", plane: flat() }]);
    eq(rulesOf(lifted(10)), ""); eq(rulesOf(lifted(11)), "off_plane region");
    // 斜的：P 为 2x+2y+3z=0，离平面 36/√17 ≈ 8.73 格（定义页 N15 的那个例子），投影分得开
    eq(rulesOf(sketch({ A: [0, 0, 12], B: [3000, -3000, 0], C: [3000, -1500, -1000], D: [0, 0, -12], E: [-3000, 3000, 0], F: [-3000, 1500, 1000] },
      [{ outer: "ABC", plane: [[0, 0, 0], [3000, -3000, 0], [3000, 0, -2000]] }, { outer: "DEF", plane: [[0, 0, 0], [3000, -3000, 0], [3000, 0, -2000]] }])), "");
  });
  it("不同归属的靠多近都不管", () => {
    const at = { A: [0, 0, 0], B: [S, 0, 0], C: [0, 3, 0], D: [S, 3, 0], E: [5, 5, 5], F: [5, 5, S] } as Record<string, Grid>, wires = ["AB", "CD", "EF"];
    eq(rulesOf(sketch(at, [], wires, ["CD", "EF"])), ""); eq(rulesOf(sketch(at, [], wires, ["CDEF"])), "distance"); eq(rulesOf(sketch(at, [], wires)), "distance");
  });
});

// 故意弄坏：每一份坏在一处，写着自检该报哪几条（不多也不少）
const wall = SAMPLES["窗，洞里另有一张面"], cube = SAMPLES["方盒"], triangle = sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [0, S, 0] }, ["ABC"]);
const BROKEN: readonly (readonly [string, Brep, string])[] = [
  ["点的坐标带小数", sketch({ A: [0.5, 0, 0], B: [S, 0, 0] }, [], ["AB"]), "coordinate"],
  ["点的坐标超过 L 一格", sketch({ A: [L + 1, 0, 0], B: [0, 0, 0] }, [], ["AB"]), "coordinate"],
  ["平面的坐标超过 L", withFace(triangle, 0, { plane: [[0, 0, 0], [L + 2, 0, 0], [0, S, 0]] }), "coordinate"],
  ["两个点太近", sketch({ A: [0, 0, 0], B: [-S, 0, 0], C: [12, 16, 0], D: [S, S, 0] }, [], ["AB", "CD"]), "distance"],
  ["一条边短过 r", sketch({ A: [0, 0, 0], B: [20, 0, 0] }, [], ["AB"]), "distance"],
  ["点靠着一条边的中间", sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [5000, 20, 0], D: [5000, S, 0] }, [], ["AB", "CD"]), "distance"],
  ["点靠着边的端点附近，离端点又超过 r（老内核不管的那一块）", sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [15, 15, 0], D: [15, S, 0] }, [], ["AB", "CD"]), "distance"],
  ["两条边十字相交", sketch({ A: [0, 0, 0], B: [S, S, 0], C: [S, 0, 0], D: [0, S, 0] }, [], ["AB", "CD"]), "distance"],
  ["两条边异面，中间只差 20 格", sketch({ A: [0, 0, 0], B: [S, S, 0], C: [S, 0, 20], D: [0, S, 20] }, [], ["AB", "CD"]), "distance"],
  ["两条相邻的边重叠", sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [2 * S, 0, 0] }, [], ["AB", "AC"]), "distance"],
  ["点没有连着边", { ...triangle, points: [...triangle.points, { at: [S, S, S], group: -1 }] }, "loose_point"],
  ["两个点之间有两条边", { ...triangle, edges: [...triangle.edges, { ends: [1, 0], marks: [] }] }, "double_edge"],
  ["面不平：一个角翘起来", sketch({ ...square, C: [S, S, 500] }, [{ outer: "ABCD", plane: flat() }]), "off_plane region"],
  ["面的平面值整个偏了 11 格", withFace(triangle, 0, { plane: flat(11) }), "off_plane region"],
  ["洞上的点不在平面上", sketch({ ...square, E: [3000, 3000, 40], F: [6000, 3000, 0], G: [3000, 6000, 0] }, [{ outer: "ABCD", holes: ["GFE"] }]), "off_plane region"],
  ["平面的三个位置共线", withFace(triangle, 0, { plane: [[0, 0, 0], [S, 0, 0], [3, 0, 0]] }), "plane_collinear"],
  ["一条对角线把面切开了，面没跟着分", sketch(square, ["ABCD"], ["AC"]), "region"],
  ["面里有一圈线，没写成洞", withFace(wall, 0, { loops: [wall.faces[0].loops[0]] }), "region"],
  ["写着一个洞，那里的线已经断开", withoutEdge(sketch({ ...square, E: [3000, 3000, 0], F: [6000, 3000, 0], G: [3000, 6000, 0] }, [{ outer: "ABCD", holes: ["GFE"] }]), 5), "region"],
  ["洞在外圈的外面", sketch({ ...square, E: [3 * S, 0, 0], F: [4 * S, 0, 0], G: [3 * S, S, 0] }, [{ outer: "ABCD", holes: ["GFE"] }]), "region"],
  ["外圈和洞写反了", withFace(wall, 0, { loops: [wall.faces[0].loops[1], wall.faces[0].loops[0]] }), "region"],
  ["两块区域写成一张面（两圈在一个点碰头）", sketch({ ...square, E: [2 * S, S, 0], F: [2 * S, 2 * S, 0], G: [S, 2 * S, 0] }, ["ABCEFGCD"]), "region"],
  ["外圈带着一条悬着的线", sketch({ ...square, E: [5000, 5000, 0] }, ["ABCDAEA".slice(0, 6)]), "region"],
  ["洞的方向和外圈对不上", withFace(wall, 0, { loops: [wall.faces[0].loops[0], [...wall.faces[0].loops[1]].reverse()] }), "loop_direction"],
  ["两张面的 loop 一样，方向相反", { ...triangle, faces: [triangle.faces[0], { ...triangle.faces[0], loops: [[2, 1, 0]] }] }, "same_loops"],
  ["两张面的 loop 一样，平面不同", { ...triangle, faces: [triangle.faces[0], { ...triangle.faces[0], plane: flat(3), loops: [[1, 2, 0]] }] }, "same_loops"],
  ["一条边的两头不在同一个归属", { ...sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [0, S, 0], D: [0, 0, S] }, [], ["AB", "BC", "CD"], ["CD"]) }, "two_groups"],
  ["洞和外圈不在同一个归属", sketch({ ...square, E: [3000, 3000, 0], F: [6000, 3000, 0], G: [3000, 6000, 0] }, [{ outer: "ABCD", holes: ["GFE"] }], [], ["EFG"]), "region two_groups"],
  ["组里一个点都没有", { ...triangle, groups: [[[0, 0, 0], [1, 0, 0], [0, 1, 0]]] }, "empty_group"],
  ["绘图轴共线（不是整数）", { ...sketch({ A: [0, 0, 0], B: [S, 0, 0] }, [], ["AB"], ["AB"]), groups: [[[0.1, 0.1, 0], [0.2, 0.2, 0], [0.4, 0.4, 0]]] }, "axes_collinear"],
];
/** 几何类型的规矩和底座拦在前面、进不了表的。 */
const UNWRITABLE = new Set(["两个点之间有两条边", "写着一个洞，那里的线已经断开"]);
describe("planar-brep 的整份自检：故意弄坏的", () => {
  it("每一份报的正好是写着的那几条；每一条至少有一份", () => {
    for (const [name, b, rules] of BROKEN) eq(rulesOf(b), rules, name);
    const every: Record<Rule, true> = { coordinate: true, distance: true, loose_point: true, double_edge: true, off_plane: true, region: true, same_loops: true, plane_collinear: true, loop_direction: true, two_groups: true, empty_group: true, axes_collinear: true };
    const met = new Set(BROKEN.flatMap(([, , rules]) => rules.split(" ")));
    eq(Object.keys(every).filter((r) => !met.has(r)).join(), "");
  });
  it("挪到 ±L 边上报的还是那几条；表收得下的写进表、打乱行号之后也是", () => {
    let written = 0;
    for (const [name, b, rules] of BROKEN) {
      if (rules === "coordinate") continue;
      const far = L - 1e6;
      eq(rulesOf(moved(b, [far, -far, far])), rules, `${name}，挪到 L 边上`);
      const t = bench();
      if (UNWRITABLE.has(name)) { let refused = false; try { t.run((w) => writeBrep(w, b, seededRandom(7))); } catch { refused = true; } assert(refused, `${name}：底座该拒`); continue; }
      t.run((w) => writeBrep(w, b, seededRandom(7)));
      eq([...new Set(selfCheck(t.read()).map((v) => v.rule))].sort().join(" "), rules, `${name}，在表里`); written++;
    }
    assert(written > 20, `写进表的 ${written} 份`);
  });
  it("报的是哪一行、在哪、量到多少；数目写全", () => {
    const [far] = violations(sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [5000, 12, 0], D: [5000, S, 0] }, [], ["AB", "CD"]));
    eq(JSON.stringify([far.rule, far.elements, far.at, far.measured]), JSON.stringify(["distance", [{ domain: "point", index: 2 }, { domain: "edge", index: 0 }], [5000, 12, 0], 12]));
    const [off] = violations(sketch({ ...square, C: [S, S, 500] }, [{ outer: "ABCD", plane: flat() }]));
    eq(JSON.stringify([off.elements[1], off.measured]), JSON.stringify([{ domain: "point", index: 2 }, 500]));
    // 表里的行号：同一段里前面有删掉的行（落定之后没有空号）
    const b = sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [5000, 12, 0], D: [5000, S, 0] }, [], ["AB", "CD"]);
    const inside = bench().run((w) => { w.addPoints([9, 9, 9, 8, 8, 8], -1); w.addEdges([0, 1]); writeBrep(w, b); w.removeEdges([0]); w.removePoints([0, 1]); return selfCheck(w); });
    eq(JSON.stringify(inside[0].elements), JSON.stringify([{ domain: "point", index: 4 }, { domain: "edge", index: 1 }]));
    const many = violations({ ...triangle, points: [...triangle.points, ...Array.from({ length: 30 }, (_, i) => ({ at: [0, 0, S * (i + 1)] as Grid, group: -1 }))] });
    eq(many.length, 30); assert(/^自检 30 处不合/.test(report(many)) && /还有 22 处$/.test(report(many)), report(many));
  });
  it("分区域：随机的方格线，块的个数和大小同洪水填出来的一样", () => {
    // 5×5 的点阵，横竖的边随机留一部分
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = seededRandom(seed), n = 5, at = Array.from({ length: n * n }, (_, i) => [BigInt(i % n), BigInt(Math.floor(i / n))] as const), edges: (readonly [number, number])[] = [];
      for (let i = 0; i < n * n; i++) { if (i % n < n - 1 && rnd() < 0.7) edges.push([i, i + 1]); if (i < n * (n - 1) && rnd() < 0.7) edges.push([i + n, i]); }
      const regions = regionsOn(at, edges);
      if ("crossing" in regions) throw new Error(`种子 ${seed}：横竖的线不会相碰`);
      const area = (l: readonly number[]): number => l.reduce((s, p, i) => { const a = at[p], b = at[l[(i + 1) % l.length]]; return s + Number(a[0] * b[1] - a[1] * b[0]); }, 0) / 2;
      // 每个单位方格：四周走得到外面 = 不算；其余各属于一块。洪水填出来的块的个数和大小要和走圈的一样
      const has = new Set(edges.map(([a, b]) => `${Math.min(a, b)} ${Math.max(a, b)}`)), cell = Array.from({ length: (n + 1) ** 2 }, () => -1), sizes: number[] = [];
      const m = n + 1, open = (c: number, d: number): boolean => { const [x, y, X, Y] = [c % m, Math.floor(c / m), d % m, Math.floor(d / m)]; const p = (Math.max(y, Y) - 1) * n + Math.max(x, X) - 1; return x === X ? !(x > 0 && x < n && has.has(`${p} ${p + 1}`)) : !(y > 0 && y < n && has.has(`${p} ${p + n}`)); };
      for (let c = 0; c < m * m; c++) {
        if (cell[c] >= 0) continue;
        const todo = [c], id = sizes.push(0) - 1;
        cell[c] = id;
        for (let x = todo.pop(); x !== undefined; x = todo.pop()) { sizes[id]++; for (const y of [x % m ? x - 1 : -1, x % m < m - 1 ? x + 1 : -1, x - m, x + m]) if (y >= 0 && y < m * m && cell[y] < 0 && open(x, y)) { cell[y] = id; todo.push(y); } }
      }
      eq(regions.map((r) => area(r.outer) + r.holes.reduce((s, h) => s + area(h), 0)).sort((a, b) => a - b).join(), sizes.slice(1).sort((a, b) => a - b).join(), `种子 ${seed}`);
    }
  });
});

describe("照定义页 D7 比两份几何", () => {
  it("只差编号、存法的 = 一样（写进表、打乱之后读回来）；标记、归属、正侧都带着", () => {
    for (const [name, b] of EVERY_SAMPLE) for (const seed of [undefined, 1, 2, 3, 4]) eq(difference(brepOf(inTable(b, seed).read()), b), null, `${name} 种子 ${seed}`);
  });
  it("整张面所有圈反存、正背位一起翻 = 一样；单翻正背位 = 不一样", () => {
    const f = wall.faces[0], back = withFace(wall, 0, { loops: f.loops.map((l) => [...l].reverse()), frontClockwise: !f.frontClockwise });
    eq(difference(back, wall), null);
    assert(/正侧/.test(difference(withFace(wall, 0, { frontClockwise: !f.frontClockwise }), wall) ?? ""));
    assert(/正侧/.test(difference(withFace(wall, 0, { loops: f.loops.map((l) => [...l].reverse()) }), wall) ?? ""));
    eq(difference(withFace(wall, 0, { frontClockwise: true }), wall, { without: ["front"] }), null);
  });
  it("平面：三个位置换着写 = 一样；差 1 格（在 τ 以内）= 不一样", () => {
    const planes = (p: BrepFace["plane"]): Brep => withFace(triangle, 0, { plane: p });
    eq(difference(planes([[S, S, 0], [7, 0, 0], [0, 9, 0]]), triangle), null);
    for (const z of [1, 10]) { assert(/平面 n/.test(difference(planes(flat(z)), triangle) ?? "")); eq(difference(planes(flat(z)), triangle, { without: ["plane"] }), null); eq(violations(planes(flat(z))).length, 0); }
    assert(difference(planes([[0, 0, 0], [S, 0, 0], [0, S, 1]]), triangle) !== null, "斜一点点");
  });
  it("只换组号 = 一样；两组并成一组、换到散几何、绘图轴", () => {
    const b = SAMPLES["两组同位，散几何也同位；标记"], renumbered: Brep = { ...b, groups: [b.groups[1], b.groups[0]], points: b.points.map((p) => ({ ...p, group: p.group < 0 ? -1 : 1 - p.group })) };
    eq(difference(renumbered, b), null);
    eq(difference({ ...b, groups: b.groups.map(() => [[5, 5, 5], [6, 5, 5], [5, 7, 5]]) }, b), null, "轴不算");
    const apart = sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [0, S, 0], D: [S, S, 0] }, [], ["AB", "CD"], ["AB", "CD"]);
    assert(difference({ ...apart, groups: [apart.groups[0]], points: apart.points.map((p) => ({ ...p, group: 0 })) }, apart) !== null, "并成一组");
    assert(difference({ ...apart, groups: [apart.groups[0]], points: apart.points.map((p, i) => ({ ...p, group: i < 2 ? 0 : -1 })) }, apart) !== null, "一组换成散几何");
  });
  it("别的每一样不同都说得出来", () => {
    const differs = (b: Brep, reason: RegExp): void => { const said = difference(b, wall, { names: ["甲", "乙"] }); assert(said !== null && reason.test(said), `${reason}：${said}`); };
    differs({ ...wall, points: wall.points.map((p, i) => (i ? p : { ...p, at: [1, 0, 0] })) }, /只有甲有：点 \(1,0,0\)/);
    differs({ ...wall, edges: [...wall.edges, { ends: [0, 4], marks: [] }] }, /只有甲有：边 \(0,0,0\)–\(3000,3000,0\)/);
    differs({ ...wall, faces: wall.faces.slice(1) }, /只有乙有：面/);
    differs({ ...wall, edges: wall.edges.map((e, i) => (i ? e : { ...e, marks: ["smooth"] })) }, /\[smooth\]/);
    differs(withFace(wall, 0, { marks: ["hidden"] }), /\[hidden\]/);
    differs(withFace(wall, 0, { loops: [wall.faces[0].loops[0]] }), /面/);
    eq(difference({ ...wall, edges: wall.edges.map((e) => ({ ...e, marks: ["smooth"] })) }, wall, { without: ["marks"] }), null);
    // 圈上的先后不同、点一样：桥从另一头搭
    const bridge = SAMPLES["桥：来回各走一次"]; assert(difference(bridge, wall) !== null);
    let threw = ""; try { difference(sketch({ A: [0, 0, 0], B: [S, 0, 0], C: [0, 0, 0] }, [], ["AB", "BC"]), wall); } catch (e) { threw = String(e); } assert(/同一处/.test(threw), threw);
  });
  it("照位置找得到行：打乱行号之后，挑出来的目标的先后不变、每个都找得到、找到的就是它", () => {
    for (const [name, b] of EVERY_SAMPLE) {
      const t = inTable(b, 5).read(), found = brepOf(t);
      eq(JSON.stringify(targets(found)), JSON.stringify(targets(b)), name);
      const by: Grid = [L - 1e8, 3, 1e8 - L], away = targets(moved(b, by));
      eq(JSON.stringify(away), JSON.stringify({ points: targets(b).points.map((p) => add(p, by)), edges: targets(b).edges.map((s) => s.map((p) => add(p, by))), faces: targets(b).faces.map((f) => f.map((l) => l.map((p) => add(p, by)))) }), `${name} 挪开`);
      const rows = found.groups.length ? [-1, 0, 1].filter((g) => g < 0 || t.alive("group", g)) : [-1];
      for (const g of rows) {
        const where = locate(t, g), all = targets(found, g < 0 ? -1 : Array.from({ length: t.end("group") }, (_, i) => i).filter((i) => t.alive("group", i)).indexOf(g));
        for (const p of all.points) { eq(t.position(where.point(p)).join(), p.join()); eq(t.group(where.point(p)), g); }
        for (const e of all.edges) eq(t.ends(where.edge(e)).map((p) => t.position(p).join()).sort().join("|"), e.map((p) => p.join()).sort().join("|"));
        eq(new Set(all.faces.map((f) => where.face(f))).size, all.faces.length);
      }
    }
  });
});

describe("全扫的候选", () => {
  it("点边索引交回的包含全扫的每一个；宽的更多；面的盒照外圈；漏了、交了死行都说得出来", () => {
    const rnd = seededRandom(3);
    for (const [name, b] of EVERY_SAMPLE) {
      const { d } = inTable(b, 9), index = spatialIndexOf(d), scan = fullScan(d.reader), wide = fullScan(d.reader, { wide: true, mix: (xs) => [...xs].sort(() => rnd() - 0.5) });
      eq(covers({ points: (g) => index.get(g) }, d.reader, G, [0, 20, 2500]), null, name);
      eq(covers(scan, d.reader, G, [0, 20, 2500]), null); eq(covers(wide, d.reader, G, [0, 20, 2500]), null);
    }
    const { d } = inTable(wall), scan = fullScan(d.reader).points(G), faces = fullScan(d.reader).faces(G);
    const said = (x: { readonly points: Int32Array; readonly edges: Int32Array }): string => `${[...x.points]} / ${[...x.edges]}`;
    eq(said(scan.near([5000, 21, 0], 20)), " / "); eq(said(scan.near([5000, 20, 0], 20)), " / 0"); eq(said(scan.near([5000, 20.4, 0], 20)), " / 0"); eq(said(scan.near([[-50, -50, 0], [50, 50, 0]], 0)), "0 / 0,3"); eq(said(scan.near({ point: 0 }, 0)), "0 / 0,3"); eq(said(scan.near({ edge: 0 }, 19.5)), "0,1 / 0,1,3");
    eq([...faces.intersecting([4000, 4000, 0], [5000, 5000, 0])].join(), "0,1"); eq([...faces.intersecting([0, 0, 0], [0, 0, 0])].join(), "0"); eq([...faces.intersecting([4000, 4000, 1], [5000, 5000, 9])].join(), "");
    const lame = { points: () => ({ near: () => ({ points: Int32Array.of(0, 1, 2, 3, 4, 5, 6, 7), edges: Int32Array.of(0) }) }) }, dead = { faces: () => ({ intersecting: () => [0, 1, 77] }) };
    assert(/漏了 edge 3/.test(covers(lame, d.reader, G, [0]) ?? "")); assert(/不在的 face 77/.test(covers(dead, d.reader, G, [0]) ?? ""));
  });
});
