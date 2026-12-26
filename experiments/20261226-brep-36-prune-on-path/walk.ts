// 第 36 刀找闭路的剪枝：原版和「对着走过的整条路验共面」逐步比。Claude Fable 5.2 · Claude Code · 2026-12-26。
// 跑法（不动源码，改动在 hook.mjs 里、加载时套上）：
//   PATCH=count node --import ./experiments/20261226-brep-36-prune-on-path/hook.mjs experiments/20261226-brep-36-prune-on-path/walk.ts > 原版.txt
//   PATCH=path  node --import ./experiments/20261226-brep-36-prune-on-path/hook.mjs experiments/20261226-brep-36-prune-on-path/walk.ts > 新版.txt
// 每一步一行：场景 种子 步 结果 这一步的分叉数 几何的摘要。数的是分叉次数和被拒的步，不量速度。
import { settle, type Edits, type Grid, type Origin, type Segment } from "../../src/systems/planar-brep/index.ts";
import { seededRandom } from "../../src/utilities/exact-math/random.ts";
import { bench, G, step } from "../../test/planar-brep-base-kit.ts";
import { brepOf, targets } from "../../test/planar-brep-shape.ts";
import { report, selfCheck } from "../../test/planar-brep-self-check.ts";

const fresh: Origin = { kind: "new" };
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: true, removeGeneratedWires: false };
type Random = () => number;
const int = (rnd: Random, n: number) => Math.floor(rnd() * n);
const jitter = (wide: number, high: number) => (r: Random): Grid => [int(r, wide + 1), int(r, wide + 1), int(r, 2 * high + 1) - high];
const SCENARIOS: { name: string; seeds: number; steps: number; point(r: Random): Grid }[] = [
  { name: "抖8", seeds: 10, steps: 16, point: jitter(3000, 8) },
  { name: "抖12", seeds: 10, steps: 16, point: jitter(3000, 12) },
  { name: "抖20宽", seeds: 10, steps: 16, point: jitter(6000, 20) },
  { name: "薄片", seeds: 10, steps: 20, point: (r) => [int(r, 601) - 300, int(r, 601) - 300, int(r, 41) - 20] },
  { name: "平面密集", seeds: 10, steps: 12, point: (r) => [int(r, 401), int(r, 401), 0] },
  { name: "斜面", seeds: 10, steps: 12, point: (r) => { const x = int(r, 3001), y = int(r, 3001); return [x, y, Math.round(x / 37 + y / 53)]; } },
  { name: "毫米格斜线", seeds: 10, steps: 20, point: (r) => [1000 * int(r, 6), 1000 * int(r, 6), 1000 * int(r, 4)] },
];
const g = globalThis as { __forks?: number };
function digest(text: string): string { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0; return h.toString(16); }
const only = process.argv[2];
for (const s of SCENARIOS) if (!only || s.name === only) {
  for (let seed = 1; seed <= s.seeds; seed++) {
    const rnd = seededRandom(3636 * 1000 + seed), b = bench();
    for (let i = 0; i < s.steps; i++) {
      const now = targets(brepOf(b.read()));
      const at = (): Grid => now.points.length && rnd() < 0.3 ? now.points[int(rnd, now.points.length)] : s.point(rnd);
      const batch: Segment[] = Array.from({ length: 1 + int(rnd, 3) }, () => [at(), at()]);
      g.__forks = 0;
      const said = step(b.d, "描线", (gesture) => { settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => gesture.runOpen(a, f) }, { asset: G, group: -1 }, { ...empty, segments: batch.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh })) }); });
      const after = targets(brepOf(b.read())), bad = said === null ? report(selfCheck(b.read())) : "";
      console.log([s.name, seed, i, said === null ? "成" : said.split(":")[0], g.__forks, `${after.points.length}点${after.edges.length}边${after.faces.length}面`, digest(JSON.stringify(after)), bad ? "自检红 " + bad.slice(0, 120) : ""].join("\t"));
      if (bad) break;
    }
  }
}
