// scripts/scene-drag-measure.mts —— 大刀第十一刀第 4 节的量法（不进 npm test；数写进施工记录，代价是指导意见）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十一刀第 4 段）。
// 场景：根是一个定义，parts 里 N 个部件，轮流摆着 K 种形状（每种 = 一个方块网格体：四张表 + 单位那一条说明）。
// 每帧 = 一条 part.setOverride（第十刀的公开命令）改部件的 transform、gestures.do 落定发布、假引擎（SourceMirror）sync。
//   甲：N = 5000，K = 10，每帧挪全部 N 个。  乙：N = 100000，K = 10，每帧只挪一个（轮着挪）。
// 每帧分三段：
//   ① 写和发布 = gestures.do 的整段，减掉显示听发布那一下；
//   ② 显示算「哪几份要重拿」= 显示听发布那一下（PlaceIndex.apply + 按表答两组 + 记一号）+ 假引擎 sync 里调的那一次 changedSince；
//   ③ 假引擎拉 = sync 的整段，减掉里面那一次 changedSince（= pools / placements / geometry 拉过去）。
// 规矩装着（partRules，自己一份 PlaceIndex）；开发检查关着（出货的样子）。前 WARM 帧热身不算。
// 用法：node scripts/scene-drag-measure.mts [甲的帧数=60] [乙的帧数=60]；RULES=0 = 不装规矩（看①里规矩占多少）
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter, type Guid } from "../lib/asset-workpiece/index.ts";
import { PlaceIndex, partRules, registerPartCommands } from "../lib/expansion/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { SourceMirror } from "../src/workpiece-view/mirror.ts";
import type { SceneSource } from "../src/minccino/contract/scene-source.ts";

const FRAMES_A = Number(process.argv[2] ?? 60), FRAMES_B = Number(process.argv[3] ?? 60), WARM = 5, K = 10, RULES = process.env.RULES !== "0";
const gid = (n: number): Guid => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const pid = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;

/** 方块的四张表（点是整数微米）。 */
const FACES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
function cube(um: number): [string, number, U.ColumnInit[]][] {
  const pos: number[] = [];
  for (let i = 0; i < 8; i++) pos.push((i & 1) * um, ((i >> 1) & 1) * um, ((i >> 2) & 1) * um);
  const ends: number[] = []; let n = 0; for (const f of FACES) ends.push((n += f.length));
  const seen = new Set<string>(), edges: number[] = [];
  for (const f of FACES) for (let i = 0; i < 4; i++) { const a = f[i], b = f[(i + 1) % 4], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); edges.push(a, b); } }
  return [
    ["point", 8, [{ spec: { name: "position", type: "i32", width: 3 }, data: pos }]],
    ["corner", 24, [{ spec: { name: "point", type: "i32" }, data: FACES.flat() }]],
    ["face", 6, [{ spec: { name: "corner_end", type: "i32" }, data: ends }]],
    ["edge", 12, [{ spec: { name: "point", type: "i32", width: 2 }, data: edges }]],
  ];
}

interface Frame { write: number; display: number; pull: number }
function scene(n: number) {
  let e = 0;
  const ix = new PlaceIndex(), t = new U.CommandTable<AssetWriter>();
  registerPartCommands(t);
  const aw = new AssetWorkpiece({ sources: { mintEtag: () => `e${++e}`, now: () => `t${e}` }, types: ["definitions"], commands: t, ...(RULES ? { rules: partRules(ix) } : {}) });
  for (let k = 0; k < K; k++) {
    const g = gid(2 + k);
    aw.load.asset(g, { _type: "definitions", _etag: null, _timestamp: null, definition_type: "mesh" } as never);
    for (const [kind, rows, cols] of cube(1_000_000 + 1000 * k)) aw.load.table(g, kind, rows, cols);
    aw.load.tableNotes(g, { "unit.point.position": "1e-6 m" });
  }
  const parts: Json[] = [];
  for (let i = 0; i < n; i++) parts.push({ guid: pid(i + 1), of: { ref: gid(2 + (i % K)) }, override: { transform: { position: [i % 100, Math.floor(i / 100), 0] } } });
  aw.load.asset(gid(1), { _type: "definitions", _etag: null, _timestamp: null, definition_type: "group", parts } as never);
  ix.rebuild(aw.reader);
  if (RULES) aw.onChanges((c) => { ix.apply(aw.reader, c); });   // 规矩那一份「谁摆着谁」（和显示的那一份各是各的）

  // 显示听发布那一下单独计时：给它的 onChanges 包一层
  let listen = 0;
  const src = new AssetSceneSource({ reader: aw.reader, onChanges: (fn) => aw.onChanges((c) => { const t0 = performance.now(); fn(c); listen += performance.now() - t0; }) }, gid(1));
  // 假引擎 sync 里那一次 changedSince 单独计时：给引擎看的面包一层
  let since = 0;
  const face: SceneSource = {
    get revision() { return src.revision; },
    changedSince: (r) => { const t0 = performance.now(); const d = src.changedSince(r); since += performance.now() - t0; return d; },
    pools: () => src.pools(), geometry: (p) => src.geometry(p), placements: (p) => src.placements(p), pathOf: (p, i) => src.pathOf(p, i),
  };
  const mirror = new SourceMirror();
  const t0 = performance.now(); mirror.sync(face); const first = performance.now() - t0;

  const frame = (call: U.Call): Frame & { got: { geometry: number; placements: number } } => {
    listen = 0; since = 0;
    let t = performance.now(); aw.gestures.do(call); const doMs = performance.now() - t;
    t = performance.now(); const got = mirror.sync(face); const syncMs = performance.now() - t;
    return { write: doMs - listen, display: listen + since, pull: syncMs - since, got: { geometry: got.geometry.length, placements: got.placements.length } };
  };
  return { frame, first, mirror };
}

function stats(xs: number[]) { const s = [...xs].sort((a, b) => a - b); return { mean: xs.reduce((a, b) => a + b, 0) / xs.length, median: s[s.length >> 1], max: s[s.length - 1] }; }
const fmt = (x: number) => x.toFixed(2);
function report(name: string, fs: Frame[], first: number, got: string) {
  console.log(`${name}（第一次整份拉 ${fmt(first)} ms；每帧引擎拿到 ${got}）`);
  for (const k of ["write", "display", "pull"] as const) {
    const s = stats(fs.map((f) => f[k]));
    console.log(`  ${{ write: "① 写和发布", display: "② 显示算要重拿哪几份", pull: "③ 假引擎拉" }[k]}：平均 ${fmt(s.mean)} / 中位 ${fmt(s.median)} / 最慢 ${fmt(s.max)} ms`);
  }
  const tot = stats(fs.map((f) => f.write + f.display + f.pull));
  console.log(`  一帧合计：平均 ${fmt(tot.mean)} / 中位 ${fmt(tot.median)} / 最慢 ${fmt(tot.max)} ms`);
}

console.log(`node ${process.version}；形状 ${K} 种；甲 ${FRAMES_A} 帧、乙 ${FRAMES_B} 帧（前 ${WARM} 帧热身不算）；规矩${RULES ? "装着" : "没装"}、开发检查关着`);
{
  const N = 5000, s = scene(N), ps = Array.from({ length: N }, (_, i) => pid(i + 1)), fs: Frame[] = [];
  let got = "";
  for (let f = 0; f < WARM + FRAMES_A; f++) {
    const values: Json[] = ps.map((_, i) => ({ position: [i % 100 + f * 0.01, Math.floor(i / 100), 0] }));
    const r = s.frame({ name: "part.setOverride", args: { owner: gid(1), parts: ps, name: "transform", values } });
    if (f >= WARM) fs.push(r);
    got = `几何 ${r.got.geometry} 份、位置表 ${r.got.placements} 份`;
  }
  report(`甲：${N} 个部件，每帧挪全部`, fs, s.first, got);
}
{
  const N = 100000, s = scene(N), fs: Frame[] = [];
  let got = "";
  for (let f = 0; f < WARM + FRAMES_B; f++) {
    const i = (f * 7919) % N;
    const r = s.frame({ name: "part.setOverride", args: { owner: gid(1), parts: [pid(i + 1)], name: "transform", values: [{ position: [i % 100 + 0.5, Math.floor(i / 100), f] }] } });
    if (f >= WARM) fs.push(r);
    got = `几何 ${r.got.geometry} 份、位置表 ${r.got.placements} 份`;
  }
  report(`乙：${N} 个部件，每帧挪一个`, fs, s.first, got);
}
