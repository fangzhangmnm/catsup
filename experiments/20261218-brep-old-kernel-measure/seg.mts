// 一步 addEdges（方格对角线）在大模型上的分段：看局部结算哪一段随 N 涨。用法：node seg.mts <N>
import { Kernel } from "../../src/kernel/kernel.ts";
import { perf } from "../../src/editor/perf-stats.ts";
import { snapshotOf, gridSide } from "./models.ts";
const N = Number(process.argv[2] ?? 10000);
const k = Kernel.fromBrep(snapshotOf("grid", N));
const n = gridSide(N);
const acc: Record<string, number> = {}; let total = 0;
for (let i = 0; i < 20; i++) {
  const x = (i * 7) % (n - 1) + 1, y = (i * 13) % (n - 1) + 1;
  perf.reset?.();
  const t = performance.now();
  k.addEdges([[{ x, y, z: 0 }, { x: x + 1, y: y + 1, z: 0 }]]);
  total += performance.now() - t;
  for (const [s, v] of Object.entries(perf.last)) acc[s] = (acc[s] ?? 0) + (v as number);
}
console.log("N", N, "avg ms", (total / 20).toFixed(2));
console.log(Object.entries(acc).filter(([, v]) => v / 20 > 0.2).sort((a, b) => b[1] - a[1]).map(([s, v]) => `${s}=${(v / 20).toFixed(2)}`).join("  "));
