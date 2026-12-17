// test/frozen-texel-samples.test.ts —— 冻住的样本：切三角形的算法、修改器吐出来的角上的 uv（texel 的映射第 3 刀；常驻）。
// created 2026-12-16 by Claude Opus 5.5。定义 = ai-docs/20261216-render-correctness-and-precision.md 第四节丁：
//   表面上一点的 uv = 它所在的三角形三个角照权重混，所以这两样是文件的意思的一部分——它们变了，人画过的画会在模型上挪位置。
// ★ 这一组红了 = 先报 user，不许顺手把下面的数换成新的。它是「常驻的测试不写手抄期望值」的例外（user 2026-12-16），只许这一组。
// 一行一张面：切出来的三角形（这张面一圈上的第几个角，三个一组）| 一圈角上的 uv（照圈的先后）。
//   面 0 凸的四边形 · 1 凹的四边形 · 2 L 形 · 3、4 带洞的面（两条 auxiliary 边把它切成两张）· 5 不共面的四边形 · 6 凸的五边形。
//   第二份 = 同一份网格开一级细分之后「最后那一份」。数是 2026-12-16 的程序算出来的，一位不差地比。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { derivedAttributesOf, finalTriMeshOf } from "../src/derived-data/of-document.ts";
import { attributeTablesOf, tablesToJson, type AttributeTablesJson } from "../src/utilities/attribute-tables/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";

const ROOT = gid(1), COL = "UVMap";
// 点（米）
const P: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [2, 0, 0], [1.75, 1, 0], [0.25, 1, 0],                                                           // 0–3 凸的四边形
  [3, 0, 0], [5, 0, 0], [3.5, 0.5, 0], [3, 2, 0],                                                             // 4–7 凹的四边形（凹在 6）
  [6, 0, 0], [9, 0, 0], [9, 1, 0], [7, 1, 0], [7, 3, 0], [6, 3, 0],                                           // 8–13 L 形
  [0, 4, 0], [4, 4, 0], [4, 8, 0], [0, 8, 0], [1, 5, 0], [3, 5, 0], [3, 7, 0], [1, 7, 0],                     // 14–21 外圈、洞
  [5, 4, 0], [7, 4, 0.5], [7, 6, 0], [5, 6, 0.75],                                                            // 22–25 不共面的四边形
  [8, 4, 0], [10, 4, 0], [10.5, 5.5, 0], [9, 7, 0], [7.5, 5.5, 0],                                            // 26–30 凸的五边形
];
const FACES: readonly (readonly number[])[] = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11, 12, 13], [14, 15, 16, 20, 19, 18], [16, 17, 14, 18, 21, 20], [22, 23, 24, 25], [26, 27, 28, 29, 30]];
const BRIDGES = [[14, 18], [16, 20]];   // 带洞的面的两条 auxiliary 边
/** 角上的 uv：照点的位置，再照一条不是仿射的式子错开一点（切法变了，面里面的点的 uv 就跟着变）。都是 1/64 的整数倍。 */
const uvOf = (f: number, i: number, p: number): [number, number] => [8 * P[p][0] + ((5 * i + 3 * f) % 7) / 64, 8 * P[p][1] + ((3 * i + f) % 5) / 64];

function sample(): { d: Document; api: APIRegistry } {
  const d = withGeometryReadings(productDocument()), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
  ]);
  const col = (tuple_size: number, values: number[]) => ({ tuple_size, values }), zeros = (n: number): number[] => new Array<number>(n).fill(0);
  const edges = new Map<string, number>(), edgeP: number[] = [], cP: number[] = [], cNext: number[] = [], cEdge: number[] = [], cUv: number[] = [], fCorner: number[] = [];
  const keyOf = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  FACES.forEach((ring, f) => {
    const first = cP.length; fCorner.push(first);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], k = keyOf(p, q);
      if (!edges.has(k)) { edges.set(k, edgeP.length / 2); edgeP.push(Math.min(p, q), Math.max(p, q)); }
      cP.push(p); cNext.push(first + (i + 1) % ring.length); cEdge.push(edges.get(k)!); cUv.push(...uvOf(f, i, p));
    });
  });
  const aux = zeros(edgeP.length / 2); for (const [a, b] of BRIDGES) aux[edges.get(keyOf(a, b))!] = 1;
  const tables: AttributeTablesJson = { active: tablesToJson(attributeTablesOf(d.reader, ROOT)).active,
    point: { rows: P.length, dead: [], columns: { position: col(3, P.flatMap((p) => p.map((x) => x * 1e6))), selected: col(1, zeros(P.length)) } },
    edge: { rows: aux.length, dead: [], columns: { point: col(2, edgeP), selected: col(1, zeros(aux.length)), auxiliary: col(1, aux) } },
    corner: { rows: cP.length, dead: [], columns: { point: col(1, cP), next: col(1, cNext), edge: col(1, cEdge), [COL]: col(2, cUv) } },
    face: { rows: FACES.length, dead: [], columns: { corner: col(1, fCorner), selected: col(1, zeros(FACES.length)) } } };
  api.runGesture([{ name: "mesh.replace_all", args: { asset: ROOT, tables } }]);
  return { d, api };
}
/** 最后那一份：一张面一行。 */
function lines(d: Document): string {
  const m = finalTriMeshOf(d, ROOT);
  assert(m !== null && typeof m !== "string", "三角形读得懂");
  const t = m as Exclude<typeof m, string | null>, uv = derivedAttributesOf(d).get(ROOT).final.column("corner", COL), out: string[] = [];
  for (let f = 0; f < t.faceRows; f++) {
    const tri = [], ring = [];
    for (let k = t.triStart[f]; k < t.triStart[f] + t.triCount[f]; k++) tri.push(t.tri.slice(3 * k, 3 * k + 3).join(","));
    for (let k = t.ringStart[f]; k < t.ringStart[f + 1]; k++) ring.push(`${uv[2 * t.ringCorner[k]]},${uv[2 * t.ringCorner[k] + 1]}`);
    out.push(`${f}: ${tri.join(" ")} | ${ring.join(" ")}`);
  }
  return out.join("\n");
}

const STORED = `
0: 0,1,2 0,2,3 | 0,0 16.078125,0.046875 14.046875,8.015625 2.015625,8.0625
1: 0,1,2 0,2,3 | 24.046875,0.015625 40.015625,0.0625 28.09375,4.03125 24.0625,16
2: 5,0,3 1,3,0 5,3,4 1,2,3 | 48.09375,0.03125 72.0625,0 72.03125,8.046875 56,8.015625 56.078125,24.0625 48.046875,24.03125
3: 4,5,0 1,2,3 4,0,1 1,3,4 | 0.03125,32.046875 32,32.015625 32.078125,64.0625 24.046875,56.03125 24.015625,40 8.09375,40.046875
4: 4,5,0 1,2,3 4,0,1 1,3,4 | 32.078125,64.0625 0.046875,64.03125 0.015625,32 8.09375,40.046875 8.0625,56.015625 24.03125,56.0625
5: 0,1,2 0,2,3 | 40.015625,32 56.09375,32.046875 56.0625,48.015625 40.03125,48.0625
6: 0,1,2 0,2,3 0,3,4 | 64.0625,32.015625 80.03125,32.0625 84,44.03125 72.078125,56 60.046875,44.046875
`.trim();
const SUBDIVIDED = `
0: 0,1,2 0,2,3 | 0,0 8.0390625,0.0234375 8.03515625,4.03125 1.0078125,4.03125
1: 0,1,2 0,2,3 | 24.046875,0.015625 32.03125,0.0390625 29.0546875,5.02734375 24.0546875,8.0078125
2: 0,1,2 0,2,3 | 48.09375,0.03125 60.078125,0.015625 58.71874999999999,10.697916666666664 48.0703125,12.03125
3: 0,1,2 0,2,3 | 0.03125,32.046875 16.015625,32.03125 20.044270833333332,44.03385416666666 4.0625,36.046875
4: 0,1,2 0,2,3 | 32.078125,64.0625 16.0625,64.046875 12.0546875,52.03645833333333 28.0546875,60.0625
5: 0,1,2 0,2,3 | 40.015625,32 48.0546875,32.0234375 48.05078125,40.03125 40.0234375,40.03125
6: 0,1,2 0,2,3 | 64.0625,32.015625 72.046875,32.0390625 72.04375,41.63125000000001 62.0546875,38.03125
7: 0,1,2 0,2,3 | 16.078125,0.046875 15.0625,4.03125 8.03515625,4.03125 8.0390625,0.0234375
8: 0,1,2 0,2,3 | 14.046875,8.015625 8.03125,8.0390625 8.03515625,4.03125 15.0625,4.03125
9: 0,1,2 0,2,3 | 2.015625,8.0625 1.0078125,4.03125 8.03515625,4.03125 8.03125,8.0390625
10: 0,1,2 0,2,3 | 40.015625,0.0625 34.0546875,2.046875 29.0546875,5.02734375 32.03125,0.0390625
11:  | 28.09375,4.03125 26.078125,10.015625 29.0546875,5.02734375 34.0546875,2.046875
12: 0,1,2 0,2,3 | 24.0625,16 24.0546875,8.0078125 29.0546875,5.02734375 26.078125,10.015625
13: 0,1,2 0,2,3 | 72.0625,0 72.046875,4.0234375 58.71874999999999,10.697916666666664 60.078125,0.015625
14: 1,2,3 1,3,0 | 72.03125,8.046875 64.015625,8.03125 58.71874999999999,10.697916666666664 72.046875,4.0234375
15: 0,1,2 0,2,3 | 56,8.015625 56.0390625,16.0390625 58.71874999999999,10.697916666666664 64.015625,8.03125
16: 1,2,3 1,3,0 | 56.078125,24.0625 52.0625,24.046875 58.71874999999999,10.697916666666664 56.0390625,16.0390625
17: 0,1,2 0,2,3 | 48.046875,24.03125 48.0703125,12.03125 58.71874999999999,10.697916666666664 52.0625,24.046875
18: 0,1,2 0,2,3 | 32,32.015625 32.0390625,48.0390625 20.044270833333332,44.03385416666666 16.015625,32.03125
19: 0,1,2 0,2,3 | 32.078125,64.0625 28.0625,60.046875 20.044270833333332,44.03385416666666 32.0390625,48.0390625
20: 0,1,2 0,2,3 | 24.046875,56.03125 24.03125,48.015625 20.044270833333332,44.03385416666666 28.0625,60.046875
21: 0,1,2 0,2,3 | 24.015625,40 16.0546875,40.0234375 20.044270833333332,44.03385416666666 24.03125,48.015625
22: 0,1,2 0,2,3 | 8.09375,40.046875 4.0625,36.046875 20.044270833333332,44.03385416666666 16.0546875,40.0234375
23: 0,1,2 0,2,3 | 0.046875,64.03125 0.03125,48.015625 12.0546875,52.03645833333333 16.0625,64.046875
24: 0,1,2 0,2,3 | 0.015625,32 4.0546875,36.0234375 12.0546875,52.03645833333333 0.03125,48.015625
25: 0,1,2 0,2,3 | 8.09375,40.046875 8.078125,48.03125 12.0546875,52.03645833333333 4.0546875,36.0234375
26: 0,1,2 0,2,3 | 8.0625,56.015625 16.046875,56.0390625 12.0546875,52.03645833333333 8.078125,48.03125
27: 0,1,2 0,2,3 | 24.03125,56.0625 28.0546875,60.0625 12.0546875,52.03645833333333 16.046875,56.0390625
28: 0,1,2 0,2,3 | 56.09375,32.046875 56.078125,40.03125 48.05078125,40.03125 48.0546875,32.0234375
29: 0,1,2 0,2,3 | 56.0625,48.015625 48.046875,48.0390625 48.05078125,40.03125 56.078125,40.03125
30: 0,1,2 0,2,3 | 40.03125,48.0625 40.0234375,40.03125 48.05078125,40.03125 48.046875,48.0390625
31: 0,1,2 0,2,3 | 80.03125,32.0625 82.015625,38.046875 72.04375,41.63125000000001 72.046875,32.0390625
32: 0,1,2 0,2,3 | 84,44.03125 78.0390625,50.015625 72.04375,41.63125000000001 82.015625,38.046875
33: 0,1,2 0,2,3 | 72.078125,56 66.0625,50.0234375 72.04375,41.63125000000001 78.0390625,50.015625
34: 0,1,2 0,2,3 | 60.046875,44.046875 62.0546875,38.03125 72.04375,41.63125000000001 66.0625,50.0234375
`.trim();
const same = (got: string, want: string, what: string): void => { const g = got.split("\n"), w = want.split("\n"); eq(g.length, w.length, `${what}：面数`); g.forEach((x, i) => eq(x, w[i], `${what}：切法或者角上的 uv 变了 = 画过的画会挪。先报 user，不要改这里的数`)); };

describe("冻住的样本：切三角形的算法和修改器吐出来的 uv（红了 = 先报 user）", () => {
  it("没有修改器", () => same(lines(sample().d), STORED, "没有修改器"));
  it("开一级细分", () => {
    const { d, api } = sample();
    api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: gid(8), params: { levels: 1 } } }]);
    same(lines(d), SUBDIVIDED, "开一级细分");
  });
});
