// scripts/scene-drag-measure.mts —— 大刀第十一刀第 4 节的量法（不进 npm test；数写进施工记录，代价是指导意见）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十一刀第 4 段）。
// 没有经 document 装配，规矩是手递的（自己 new 部件图、依赖图，partRules 手递进工件）。大刀第二十一刀第 5 节：这一刀不搬，户口守卫点名放过。edited 2026-11-25 by Claude Opus 5.5（Catsup小弟）
// 场景：根是一个定义，parts 里 N 个部件，轮流摆着 K 种形状（每种 = 一个方块网格体：四张表 + 单位那一条说明）。
// 每帧 = 一条 part.setProperty（第十刀的公开命令）改部件的 transform、gestures.do 落定发布、假引擎（SourceMirror）sync。
//   甲：N = 5000，K = 10，每帧挪全部 N 个。  乙：N = 100000，K = 10，每帧只挪一个（轮着挪）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，第十三刀（改）、第十四刀、第十六刀）：照新的接法拆段；第十七刀拿掉第十四刀起恒为 0 的那一栏 ④（edited 2026-11-24）。
// 每帧分几段（都是墙上时间，performance.now）：
//   ① 写和发布 = gestures.do 的整段，减掉发布之后那一下（⑤–⑦）；规矩落定时问部件图（问到才补账）算在这里；
//   ⑤ 依赖图、⑥ PlaceChanges = 各自听发布那一下（依赖图只记账；PlaceChanges 补账、交边，不含它叫 onSettled 的听的人）；
//   ② 显示算「哪几份要重拿」= 显示听 onSettled 那一下（按交来的边答两组 + 记一号）+ 假引擎 sync 里调的那一次 changedSince；
//   第二十二刀第 6 节（edited 2026-11-25 by Claude Opus 5.5，Catsup小弟）：部件图不再听发布，只在被问到时补账——显示按边问它的那一下算在 ②，规矩落定时问它算在 ①；
//     ⑥ 从「部件图补账」换成「PlaceChanges 补账」（它自己一本账，和部件图各记一份）。
//   ③ 假引擎拉 = sync 的整段，减掉里面那一次 changedSince（= pools / placements / geometry 拉过去）。
//   拆法：在工件、部件图上按先后插几个只记时间的听的人（都照登记的先后叫听的人）。
// 规矩装着（partRules，问接线的那一张部件图）；开发检查关着（出货的样子）。前 WARM 帧热身不算。
// 内存量法：node --expose-gc 跑才量。乙那个场景建好、什么都没接时 gc 两次记 heapUsed，再依次建依赖图、部件图、PlaceChanges 各记一次差（部件图建完问一下，让它的账补齐）。没有 --expose-gc 就跳过并说一声。
// 用法：node [--expose-gc] scripts/scene-drag-measure.mts [甲的帧数=60] [乙的帧数=60]；RULES=0 = 不装规矩（看①里规矩占多少）
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter, type Guid } from "../lib/asset-workpiece/index.ts";
import { PartGraph, PlaceChanges, partRules, registerPartCommands } from "../lib/expansion/index.ts";
import { DependencyGraph } from "../lib/dependency/index.ts";
import { CommandRegistry } from "../lib/command-registry/index.ts";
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
  // 大刀第二十七刀甲：面和角之间只用行号——角属于哪张面、下一个角是谁、面的第一个角（一段到哪为止的那一列退役了）
  const cFace: number[] = [], cNext: number[] = [], fFirst: number[] = [];
  { let n = 0; FACES.forEach((ring, f) => { fFirst.push(n); for (let i = 0; i < ring.length; i++) { cFace.push(f); cNext.push(n + ((i + 1) % ring.length)); } n += ring.length; }); }
  const seen = new Set<string>(), edges: number[] = [];
  for (const f of FACES) for (let i = 0; i < 4; i++) { const a = f[i], b = f[(i + 1) % 4], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); edges.push(a, b); } }
  return [
    ["point", 8, [{ spec: { name: "position", type: "f64", width: 3 }, data: pos }]],
    ["corner", 24, [{ spec: { name: "point", type: "index", of: "point", optional: true }, data: FACES.flat() }, { spec: { name: "face", type: "index", of: "face", optional: true }, data: cFace }, { spec: { name: "next", type: "index", of: "corner", optional: true }, data: cNext }]],
    ["face", 6, [{ spec: { name: "corner", type: "index", of: "corner", optional: true }, data: fFirst }]],
    ["edge", 12, [{ spec: { name: "point", type: "index", of: "point", width: 2, optional: true }, data: edges }]],
  ];
}

interface Frame { write: number; dep: number; parts: number; display: number; pull: number }
const now = () => performance.now();
/** 乙那个场景的东西（不接线）：部件图在这之前建好交给规矩。 */
function build(n: number, parts?: () => PartGraph) {
  let e = 0;
  const reg = new CommandRegistry<AssetWriter>(), t = reg.table;
  registerPartCommands(reg);
  const aw = new AssetWorkpiece({ sources: { mintEtag: () => `e${++e}`, now: () => `t${e}` }, types: ["definitions"], commands: t, ...(RULES && parts ? { rules: partRules(parts) } : {}) });
  for (let k = 0; k < K; k++) {
    const g = gid(2 + k);
    aw.load.asset(g, { _type: "definitions", _etag: null, _timestamp: null, definition_type: "mesh" } as never);
    for (const [kind, rows, cols] of cube(1_000_000 + 1000 * k)) aw.load.table(g, kind, rows, cols);
    aw.load.tableNotes(g, { "unit.point.position": "1e-6 m" });
  }
  const list: Json[] = [];
  for (let i = 0; i < n; i++) list.push({ guid: pid(i + 1), asset: { ref: gid(2 + (i % K)) }, override: { transform: { position: [i % 100, Math.floor(i / 100), 0] } } });
  aw.load.asset(gid(1), { _type: "definitions", _etag: null, _timestamp: null, definition_type: "group", parts: list } as never);
  return aw;
}
function scene(n: number) {
  // 接线的先后（第十四刀）：建工件（规矩拿交回部件图的函数）→ 装 → 两张表直接听工件 → 显示；中间按先后插只记时间的听的人。
  const T = { a: 0, b2: 0, c: 0, d: 0, f: 0 };
  let pg!: PartGraph;
  const aw = build(n, () => pg);
  aw.onChanges(() => { T.a = now(); });                  // 工件发布（登记在两张表前面）
  new DependencyGraph(aw);
  aw.onChanges(() => { T.b2 = now(); });                 // 依赖图补完
  pg = new PartGraph(aw);                                // 不听发布：问到才补账
  const places = new PlaceChanges(aw);
  places.onSettled(() => { T.c = now(); });              // PlaceChanges 补完、开始叫它的听的人
  aw.onChanges(() => { T.f = now(); });                  // 发布之后那一下全完
  const src = new AssetSceneSource(aw, pg, places, gid(1));
  places.onSettled(() => { T.d = now(); });              // 显示听完
  // 假引擎 sync 里那一次 changedSince 单独计时：给引擎看的面包一层
  let since = 0;
  const face: SceneSource = {
    get revision() { return src.revision; },
    changedSince: (r) => { const t0 = now(); const d = src.changedSince(r); since += now() - t0; return d; },
    pools: () => src.pools(), geometry: (p) => src.geometry(p), placements: (p) => src.placements(p), pathOf: (p, i) => src.pathOf(p, i),
  };
  const mirror = new SourceMirror();
  const t0 = now(); mirror.sync(face); const first = now() - t0;

  const frame = (call: U.Call): Frame & { got: { geometry: number; placements: number } } => {
    since = 0; T.a = T.b2 = T.c = T.d = T.f = NaN;
    let t = now(); aw.gestures.do(call); const doMs = now() - t;
    if (Number.isNaN(T.a)) T.a = T.b2 = T.c = T.d = T.f = 0;   // 这一下没改出东西（甲第 0 帧写的就是原值）= 没发布
    else if (!(T.a <= T.b2 && T.b2 <= T.c && T.c <= T.d && T.d <= T.f)) throw new Error(`timing marks out of order: ${JSON.stringify(T)}`);
    t = now(); const got = mirror.sync(face); const syncMs = now() - t;
    return { write: doMs - (T.f - T.a), dep: T.b2 - T.a, parts: T.c - T.b2, display: T.d - T.c + since, pull: syncMs - since, got: { geometry: got.geometry.length, placements: got.placements.length } };
  };
  // 第十四刀第 4 段：真的预演 = 一个手势开着，每帧 preview 一条命令 + flush 发一帧（规矩不查：规矩只在落定前查），最后 commit 一次（规矩在这里查）。
  const pframe = (o: ReturnType<typeof aw.gestures.begin>, call: U.Call): Frame => {
    since = 0; T.a = T.b2 = T.c = T.d = T.f = NaN;
    let t = now(); o.preview(call); o.flush(); const doMs = now() - t;
    if (Number.isNaN(T.a)) T.a = T.b2 = T.c = T.d = T.f = 0;
    t = now(); mirror.sync(face); const syncMs = now() - t;
    return { write: doMs - (T.f - T.a), dep: T.b2 - T.a, parts: T.c - T.b2, display: T.d - T.c + since, pull: syncMs - since };
  };
  const pcommit = (o: ReturnType<typeof aw.gestures.begin>): Frame => {
    since = 0; T.a = T.b2 = T.c = T.d = T.f = NaN;
    let t = now(); o.commit(); const doMs = now() - t;
    if (Number.isNaN(T.a)) T.a = T.b2 = T.c = T.d = T.f = 0;
    t = now(); mirror.sync(face); const syncMs = now() - t;
    return { write: doMs - (T.f - T.a), dep: T.b2 - T.a, parts: T.c - T.b2, display: T.d - T.c + since, pull: syncMs - since };
  };
  return { frame, pframe, pcommit, first, mirror, aw };
}

function stats(xs: number[]) { const s = [...xs].sort((a, b) => a - b); return { mean: xs.reduce((a, b) => a + b, 0) / xs.length, median: s[s.length >> 1], max: s[s.length - 1] }; }
const fmt = (x: number) => x.toFixed(2);
function report(name: string, fs: Frame[], first: number, got: string) {
  console.log(`${name}（第一次整份拉 ${fmt(first)} ms；每帧引擎拿到 ${got}）`);
  const NAME = { write: "① 写和发布", dep: "⑤ 依赖图", parts: "⑥ PlaceChanges", display: "② 显示算要重拿哪几份", pull: "③ 假引擎拉" } as const;
  for (const k of ["write", "dep", "parts", "display", "pull"] as const) {
    const s = stats(fs.map((f) => f[k]));
    console.log(`  ${NAME[k]}：平均 ${fmt(s.mean)} / 中位 ${fmt(s.median)} / 最慢 ${fmt(s.max)} ms`);
  }
  const tot = stats(fs.map((f) => f.write + f.dep + f.parts + f.display + f.pull));
  console.log(`  一帧合计：平均 ${fmt(tot.mean)} / 中位 ${fmt(tot.median)} / 最慢 ${fmt(tot.max)} ms`);
}

console.log(`node ${process.version}；形状 ${K} 种；甲 ${FRAMES_A} 帧、乙 ${FRAMES_B} 帧（前 ${WARM} 帧热身不算）；规矩${RULES ? "装着" : "没装"}、开发检查关着`);
{
  const N = 5000, s = scene(N), ps = Array.from({ length: N }, (_, i) => pid(i + 1)), fs: Frame[] = [];
  let got = "";
  for (let f = 0; f < WARM + FRAMES_A; f++) {
    const values: Json[] = ps.map((_, i) => ({ position: [i % 100 + f * 0.01, Math.floor(i / 100), 0] }));
    const r = s.frame({ name: "part.setProperty", args: { owner: gid(1), parts: ps, name: "transform", values } });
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
    const r = s.frame({ name: "part.setProperty", args: { owner: gid(1), parts: [pid(i + 1)], name: "transform", values: [{ position: [i % 100 + 0.5, Math.floor(i / 100), f] }] } });
    if (f >= WARM) fs.push(r);
    got = `几何 ${r.got.geometry} 份、位置表 ${r.got.placements} 份`;
  }
  report(`乙：${N} 个部件，每帧挪一个`, fs, s.first, got);
}
// 第十四刀第 4 段：真的预演那一种走法（甲、乙各一个手势开着，每帧 preview + flush；最后 commit 一次单独报）。
{
  const N = 5000, s = scene(N), ps = Array.from({ length: N }, (_, i) => pid(i + 1)), fs: Frame[] = [];
  const o = s.aw.gestures.begin({ label: "拖" });
  for (let f = 0; f < WARM + FRAMES_A; f++) {
    const values: Json[] = ps.map((_, i) => ({ position: [i % 100 + f * 0.01, Math.floor(i / 100), 0] }));
    const r = s.pframe(o, { name: "part.setProperty", args: { owner: gid(1), parts: ps, name: "transform", values } });
    if (f >= WARM) fs.push(r);
  }
  report(`甲（真的预演）：${N} 个部件，每帧 preview + flush 挪全部`, fs, s.first, "—");
  report(`甲（真的预演）最后 commit 一次`, [s.pcommit(o)], s.first, "—");
}
{
  const N = 100000, s = scene(N), fs: Frame[] = [];
  const o = s.aw.gestures.begin({ label: "拖" });
  for (let f = 0; f < WARM + FRAMES_B; f++) {
    const r = s.pframe(o, { name: "part.setProperty", args: { owner: gid(1), parts: [pid(1)], name: "transform", values: [{ position: [0.5, 0, f] }] } });
    if (f >= WARM) fs.push(r);
  }
  report(`乙（真的预演）：${N} 个部件，每帧 preview + flush 挪同一个`, fs, s.first, "—");
  report(`乙（真的预演）最后 commit 一次`, [s.pcommit(o)], s.first, "—");
}
{
  // 内存：乙那个场景（十万个部件）建好，量两张表各多占的堆。
  const gc = (globalThis as { gc?: () => void }).gc;
  if (!gc) console.log("内存：没用 node --expose-gc 跑，跳过");
  else {
    const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; };
    const N = 100000, aw = build(N);
    const h1 = heap(); const dep = new DependencyGraph(aw);
    const h2 = heap(); const pg = new PartGraph(aw); pg.places(gid(1));
    const h3 = heap(); const places = new PlaceChanges(aw);
    const h4 = heap();
    const mb = (x: number) => `${(x / 1048576).toFixed(1)} MB（${Math.round(x / N)} 字节 / 部件）`;
    console.log(`内存（乙 ${N} 个部件，heapUsed 差，gc 两次后量）：依赖图 ${mb(h2 - h1)}；部件图 ${mb(h3 - h2)}；PlaceChanges ${mb(h4 - h3)}`);
    void dep; void pg; void places; void aw;
  }
}
