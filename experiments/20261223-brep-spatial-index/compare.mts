// experiments/20261223-brep-spatial-index/compare.mts —— 两个盒子的树和普通的包围盒树，在同一批查询上比候选数（BRep 工单第 33 刀；第 16 刀设计页第三节末尾的回头条件）。
// created 2026-12-23 by Claude Code。跑：node experiments/20261223-brep-spatial-index/compare.mts
// 普通的 = 同一份代码，一条边只交一个外接盒。不量时间，只数：看了几个节点、现问了几条边、交回几条、真的有几条（整数精确）。每个数是一次查询的平均。
import { TwoBoxTree } from "../../src/derived-data/spatial-index/two-box-tree.ts";
import { seededRandom } from "../../src/utilities/exact-math/random.ts";
import { SCENES, segmentOf, segmentsNear, type Seg, type Wires } from "../../test/spatial-index-kit.ts";

const R = 20, N = 20_000, ASKS = 200;
const less = (a: readonly number[], b: readonly number[]): boolean => (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) <= 0;
function tree(w: Wires, two: boolean): TwoBoxTree {
  return new TwoBoxTree({ moving: two, box: (e, out) => {
    let [a, b] = segmentOf(w, e);
    if (!less(a, b)) [a, b] = [b, a];
    for (let k = 0; k < 3; k++) if (two) { out[k] = out[3 + k] = a[k]; out[6 + k] = out[9 + k] = b[k]; } else { out[k] = Math.min(a[k], b[k]); out[3 + k] = Math.max(a[k], b[k]); }
  } });
}
const query = (s: Seg) => ({ moving: s[0] !== s[1], box: Float64Array.from([0, 1].flatMap((i) => [...s[i].map((x) => x - R), ...s[i].map((x) => x + R)])) });
const show = (x: number): string => (x >= 100 ? x.toFixed(0) : x.toFixed(1)).padStart(8);

console.log(`大约 ${N} 条边，每种问 ${ASKS} 次，r = ${R} 格。整批 = 从头建；逐条 = 一条一条加进去。`);
for (const [name, make] of Object.entries(SCENES)) {
  const w = make(N, seededRandom(1)), n = w.edges.length, all = Int32Array.from({ length: n }, (_, i) => i), trees: [string, TwoBoxTree][] = [];
  for (const two of [true, false]) {
    const bulk = tree(w, two), one = tree(w, two), order = seededRandom(9), shuffled = all.slice();
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(order() * (i + 1)), x = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = x; }
    bulk.build(all.slice(), n); one.build(new Int32Array(0), 0);
    for (const e of shuffled) one.update([e], () => true);
    trees.push([`${two ? "两个盒子" : "一个盒子"} 整批`, bulk], [`${two ? "两个盒子" : "一个盒子"} 逐条`, one]);
  }
  const rnd = seededRandom(3), asks: Record<string, Seg[]> = { "边上的一个点": [], "一条边": [] };
  for (let k = 0; k < ASKS; k++) {
    const s = segmentOf(w, Math.floor(rnd() * n)), t = rnd(), p = [0, 1, 2].map((i) => Math.round(s[0][i] + t * (s[1][i] - s[0][i]))) as unknown as Seg[0];
    asks["边上的一个点"].push([p, p]); asks["一条边"].push(segmentOf(w, Math.floor(rnd() * n)));
  }
  console.log(`\n${name}（${n} 条边）`);
  for (const [kind, list] of Object.entries(asks)) {
    let real = 0;
    const sums = trees.map(() => [0, 0, 0]);
    for (const s of list) {
      const truth = new Set<number>();
      for (let e = 0; e < n; e++) {
        const x = segmentOf(w, e);   // 先用双精度的外接盒筛一遍，剩下的才用整数算
        if ([0, 1, 2].some((k) => Math.min(x[0][k], x[1][k]) > Math.max(s[0][k], s[1][k]) + R || Math.min(s[0][k], s[1][k]) > Math.max(x[0][k], x[1][k]) + R)) continue;
        if (segmentsNear(x, s, BigInt(R * R))) truth.add(e);
      }
      real += truth.size;
      trees.forEach(([label, t], i) => {
        const got = new Set<number>();
        t.query(query(s), (e) => { got.add(e); });
        for (const e of truth) if (!got.has(e)) throw new Error(`${name} ${label}: missed edge ${e}`);
        sums[i][0] += t.visited.nodes; sums[i][1] += t.visited.rows; sums[i][2] += got.size;
      });
    }
    console.log(`  问${kind}，真的邻居 ${(real / ASKS).toFixed(1)}`);
    trees.forEach(([label, t], i) => console.log(`    ${label}  节点${show(sums[i][0] / ASKS)}  现问${show(sums[i][1] / ASKS)}  交回${show(sums[i][2] / ASKS)}  ${t.levels} 层  每条边 ${(t.bytes / n).toFixed(0)} 字节`));
  }
}
