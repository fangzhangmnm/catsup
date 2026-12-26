// 重放一处被拒的步，打印分叉发生时路的长短。Claude Fable 5.2 · Claude Code · 2026-12-26。
// 跑法：node --import ./experiments/20261226-brep-36-prune-on-path/hook-forks.mjs experiments/20261226-brep-36-prune-on-path/forks.ts <场地宽> <高低抖> <种子> <第几步>
// 例：3000 12 7 8（46 个点的模型，4,097 次分叉，路长 21–38）；6000 20 1 10。
import { settle, type Edits, type Grid, type Origin, type Segment } from "../../src/systems/planar-brep/index.ts";
import { seededRandom } from "../../src/utilities/exact-math/random.ts";
import { bench, G, step } from "../../test/planar-brep-base-kit.ts";
import { brepOf, targets } from "../../test/planar-brep-shape.ts";
const fresh: Origin = { kind: "new" };
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: true, removeGeneratedWires: false };
const int = (rnd: () => number, n: number) => Math.floor(rnd() * n);
const [wide, high, seedArg, stopArg] = process.argv.slice(2).map(Number);
const point = (r: () => number): Grid => [int(r, wide + 1), int(r, wide + 1), int(r, 2 * high + 1) - high];
const g = globalThis as { __log?: [number, number, number, number, string][] };
const rnd = seededRandom(3636 * 1000 + seedArg), b = bench();
for (let i = 0; i <= stopArg; i++) {
  const now = targets(brepOf(b.read()));
  const at = (): Grid => now.points.length && rnd() < 0.3 ? now.points[int(rnd, now.points.length)] : point(rnd);
  const batch: Segment[] = Array.from({ length: 1 + int(rnd, 3) }, () => [at(), at()]);
  g.__log = [];
  const said = step(b.d, "描线", (gesture) => { settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => gesture.runOpen(a, f) }, { asset: G, group: -1 }, { ...empty, segments: batch.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh })) }); });
  if (i < stopArg) continue;
  const log = g.__log!, r = b.read();
  console.log("结果", said?.slice(0, 80) ?? "成", "模型", now.points.length, "点", now.edges.length, "边", now.faces.length, "面", "这一步画", batch.length, "条");
  const byLen = new Map<number, [number, number]>();
  for (const [len, ok] of log) { const x = byLen.get(len) ?? [0, 0]; x[ok]++; byLen.set(len, x); }
  console.log("分叉", log.length, "次；按路长（含回程点和起边两头）：路长 → [路本身已放不进平面的次数, 还放得进的次数]");
  console.log([...byLen].sort((x, y) => x[0] - y[0]).map(([l, [bad, ok]]) => `${l}→[${bad},${ok}]`).join("  "));
  const distinct = new Set(log.map((x) => x[4])).size, sets = new Set(log.map((x) => x[4].split(",").sort().join())).size;
  console.log("不同的路", distinct, "；不同的点集", sets, "；回程能到的点数", Math.min(...log.map((x) => x[2])), "到", Math.max(...log.map((x) => x[2])), "；选择数最多", Math.max(...log.map((x) => x[3])));
}
