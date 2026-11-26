// scripts/index-rule-measure.mts —— 大刀第二十四刀第 5 段：工件自带的规矩 index 在大表上多花多少（不进 npm test；数写进施工记录，代价是指导意见）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 5 段）。只用 lib/asset-workpiece + lib/undo + lib/command-registry。
// 场景：一样东西，点 pt 有 N/4 行（f64 宽 3 的 p），角 corner 有 N 行，一列行号 point 指着 pt（每个点被四个角指着）。
// 每一步（直接写的手势）三种：① 只写 100 个点的位置（set）；② 只写全部点的位置（touch，像拖整个物体）；③ 只改一个角的行号。
// 每步分两段记：写、落定（commit 里有规矩 index）。另记一次从头查（problems()，它从头扫，会随角数涨）。
// 自带的规矩关不掉；对照 = 同样的表，角那一列当普通的 i32（规矩没有行号列可查）。比两样：N = 一千 和 一百万 两档涨没涨；行号列 / 普通列差多少。
// 用法：node scripts/index-rule-measure.mts [步数=40]
import { AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";
import { CommandRegistry } from "../lib/command-registry/index.ts";

const STEPS = Number(process.argv[2] ?? 40), WARM = 5, G = "00000000-0000-4000-8000-000000000001";
const fmt = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  return `平均 ${avg.toFixed(3)} / 中位 ${s[s.length >> 1].toFixed(3)} / 最慢 ${s[s.length - 1].toFixed(3)} ms`;
};

function run(N: number, plain: boolean): void {
  const P = N / 4;
  let n = 0;
  const aw = new AssetWorkpiece({
    sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` },
    types: ["geo"], commands: new CommandRegistry<AssetWriter>().table, unstamped: {},
  } as ConstructorParameters<typeof AssetWorkpiece>[0]);
  aw.load.asset(G, { _type: "geo", _etag: "e0", _timestamp: "t0" });
  aw.load.table(G, "pt", P, [{ spec: { name: "p", type: "f64", width: 3 }, data: new Float64Array(P * 3) }]);
  const ix = new Int32Array(N);
  for (let i = 0; i < N; i++) ix[i] = i >> 2;
  aw.load.table(G, "corner", N, [{ spec: plain ? { name: "point", type: "i32" } : { name: "point", type: "index", of: "pt", optional: true }, data: ix }]);
  const pt = aw.writer.table(G, "pt")!, corner = aw.writer.table(G, "corner")!;
  const some = Array.from({ length: 100 }, (_, i) => Math.floor((i * P) / 100)), all = new Int32Array(P);
  for (let i = 0; i < P; i++) all[i] = i;
  const kinds: [string, (pass: never, f: number) => void][] = [
    ["① 写 100 个点的位置", (p, f) => pt.set(p, "p", some, new Float64Array(300).fill(f))],
    ["② 写全部点的位置（touch）", (p, f) => { const v = pt.touch(p, "p", all), d = v.data; for (let i = 0; i < P; i++) d[i * 3] = f; }],
    ["③ 改一个角的行号", (p, f) => corner.set(p, "point", [f % N], [(f * 7) % P])],
  ];
  console.log(`角 ${N} 行、点 ${P} 行，角的那一列是${plain ? "普通 i32（对照）" : "行号列"}：`);
  for (const [what, write] of kinds) {
    const w: number[] = [], c: number[] = [];
    for (let f = 0; f < STEPS + WARM; f++) {
      const t0 = performance.now();
      const x = aw.gestures.begin({ label: what, direct: true });
      write(x.pass as never, f + 1);
      const t1 = performance.now();
      x.commit();
      const t2 = performance.now();
      if (f >= WARM) { w.push(t1 - t0); c.push(t2 - t1); }
    }
    console.log(`  ${what}：写 ${fmt(w)}；落定 ${fmt(c)}`);
  }
  const t0 = performance.now(), ps = aw.problems(), t1 = performance.now();
  console.log(`  从头查 problems()：${(t1 - t0).toFixed(2)} ms（${ps.length} 条毛病）`);
}

console.log(`node ${process.version}；每种 ${STEPS} 步（前 ${WARM} 步热身不算）`);
for (const N of [1000, 1_000_000]) for (const plain of [false, true, false, true]) run(N, plain);
