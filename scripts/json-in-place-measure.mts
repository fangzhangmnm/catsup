// scripts/json-in-place-measure.mts —— 大刀第七刀第 6 节的量法（不进 npm test；数写进施工记录）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第七刀）。
// 场景：三维的工件里一样东西，带一个五千项的带身份的清单（按 id），每项一个三个数的位置。
// 一个走命令的手势，每帧 preview 一条命令再 flush，跑六十帧取平均。两种：每帧改全部五千项的位置；每帧只改一项。
// 用法：node scripts/json-in-place-measure.mts [项数=5000] [帧数=60]
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";

const N = Number(process.argv[2] ?? 5000), FRAMES = Number(process.argv[3] ?? 60), WARM = 5;
const G = "00000000-0000-4000-8000-000000000001";

function make(): AssetWorkpiece {
  let n = 0;
  const t = new U.CommandTable<AssetWriter>();
  const ids = Array.from({ length: N }, (_, i) => i);
  t.define("moveAll", { run: (w, p, a) => { const f = (a as { f: number }).f; w.put(p, G, ["parts"], ids, ids.map((i) => [f, i, 0.5]), { by: "id", sub: ["at"] }); } });
  t.define("moveOne", { run: (w, p, a) => { const f = (a as { f: number }).f; w.put(p, G, ["parts"], [f % N], [[f, 1, 0.5]], { by: "id", sub: ["at"] }); } });
  const aw = new AssetWorkpiece({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, types: { thing: { geometry: false, blob: false } }, commands: t } as ConstructorParameters<typeof AssetWorkpiece>[0]);
  aw.load.asset(G, { _type: "thing", _etag: "e0", _timestamp: "t0", name: "城", parts: ids.map((id) => ({ id, at: [id, 0, 0] })) });
  return aw;
}

function run(name: "moveAll" | "moveOne"): { mean: number; median: number; max: number; commit: number } {
  const aw = make();
  const g = aw.gestures.begin({ label: name });
  const ms: number[] = [];
  for (let f = 0; f < WARM + FRAMES; f++) {
    const t0 = performance.now();
    g.preview({ name, args: { f } }); g.flush();
    const dt = performance.now() - t0;
    if (f >= WARM) ms.push(dt);
  }
  const t1 = performance.now(); g.commit(); const commit = performance.now() - t1;
  const s = [...ms].sort((a, b) => a - b);
  return { mean: ms.reduce((a, b) => a + b, 0) / ms.length, median: s[s.length >> 1], max: s[s.length - 1], commit };
}

const fmt = (x: number) => x.toFixed(3);
console.log(`项数 ${N}，帧数 ${FRAMES}（前 ${WARM} 帧热身不算），node ${process.version}`);
for (const name of ["moveAll", "moveOne"] as const) {
  const r = run(name);
  console.log(`${name === "moveAll" ? "每帧改全部" : "每帧改一项"}：平均 ${fmt(r.mean)} ms / 中位 ${fmt(r.median)} / 最慢 ${fmt(r.max)}；落定 ${fmt(r.commit)} ms`);
}
