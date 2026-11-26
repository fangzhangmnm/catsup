// scripts/json-batch-profile.mts —— 「第七刀的补：整批改的性能」第一步的剖析（只量，不改 lib/；不进 npm test）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟）。
// 没有经 document 装配，规矩是手递的——这个脚本一条规矩也没递（直接 new AssetWorkpiece）。大刀第二十一刀第 5 节：这一刀不搬，户口守卫点名放过。edited 2026-11-25 by Claude Opus 5.5（Catsup小弟）
// 场景同 scripts/json-in-place-measure.mts 的「每帧改全部」：五千项带身份的清单，一个走命令的手势每帧 preview 一条命令再 flush。
// 三种跑法：
//   node scripts/json-batch-profile.mts            粗的几行：在原型上包计时（每帧只叫几次的口子）+ 垃圾回收（PerformanceObserver）
//   PROF=1 node scripts/json-batch-profile.mts     细的几行：只在量的那些帧里开 CPU 采样（node:inspector），按文件:行 归类的自己的时间写到 PROF_OUT
//   REF=1 node scripts/json-batch-profile.mts      三个参照：普通对象直接赋值 / Arrays 一张表 / 直接用 JsonStore（不挂引用关系表）
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";
import { PerformanceObserver } from "node:perf_hooks";
import { writeFileSync } from "node:fs";

const N = Number(process.argv[2] ?? 5000), FRAMES = Number(process.argv[3] ?? 60), WARM = 5;
const G = "00000000-0000-4000-8000-000000000001";
const ids = Array.from({ length: N }, (_, i) => i);
const acc: Record<string, number> = {};
let counting = false;
const add = (k: string, dt: number) => { if (counting) acc[k] = (acc[k] ?? 0) + dt; };

function make(): AssetWorkpiece {
  let n = 0;
  const t = new U.CommandTable<AssetWriter>();
  t.define("moveAll", { run: (w, p, a) => {
    const f = (a as { f: number }).f;
    const t0 = performance.now(); const vals = ids.map((i) => [f, i, 0.5]); const t1 = performance.now();
    w.put(p, G, ["parts"], ids, vals, { by: "id", sub: ["at"] });
    add("make", t1 - t0); add("wput", performance.now() - t1);
  } });
  const aw = new AssetWorkpiece({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, types: ["thing"], commands: t });
  aw.load.asset(G, { _type: "thing", _etag: "e0", _timestamp: "t0", name: "城", parts: ids.map((id) => ({ id, at: [id, 0, 0] })) });
  return aw;
}

function wrap(proto: object, name: string, key: string): void {
  const P = proto as Record<string, (...a: unknown[]) => unknown>, f = P[name];
  P[name] = function (this: unknown, ...a: unknown[]) { const t = performance.now(); try { return f.apply(this, a); } finally { add(key, performance.now() - t); } };
}

const fmt = (x: number) => x.toFixed(3);

async function coarse(): Promise<void> {
  const J = U.JsonStore.prototype as object;
  wrap(J, "rewindTo", "rewindTo"); wrap(J, "put", "jput"); wrap(J, "changes", "changes"); wrap(J, "_named", "named");
  const gcs: { start: number; dur: number }[] = [];
  const obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) gcs.push({ start: e.startTime, dur: e.duration }); });
  obs.observe({ entryTypes: ["gc"] });
  const aw = make(), g = aw.gestures.begin({ label: "moveAll" });
  let tPrev = 0, tFlush = 0, tFrame = 0, w0 = 0;
  for (let f = 0; f < WARM + FRAMES; f++) {
    if (f === WARM) { counting = true; w0 = performance.now(); }
    const t0 = performance.now(); g.preview({ name: "moveAll", args: { f } });
    const t1 = performance.now(); g.flush(); const t2 = performance.now();
    if (counting) { tPrev += t1 - t0; tFlush += t2 - t1; tFrame += t2 - t0; }
  }
  const w1 = performance.now();
  counting = false; g.cancel();
  await new Promise((r) => setTimeout(r, 50));
  obs.disconnect();
  const gc = gcs.filter((x) => x.start >= w0 && x.start <= w1).reduce((s, x) => s + x.dur, 0);
  const per = (x: number) => x / FRAMES;
  const out = { frame: per(tFrame), preview: per(tPrev), flush: per(tFlush), gc: per(gc), gcCount: gcs.filter((x) => x.start >= w0 && x.start <= w1).length / FRAMES,
    ...Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, per(v)])) };
  console.log(JSON.stringify(out));
}

async function prof(): Promise<void> {
  const insp = await import("node:inspector/promises");
  const s = new insp.Session(); s.connect();
  await s.post("Profiler.enable"); await s.post("Profiler.setSamplingInterval", { interval: Number(process.env.PROF_US ?? 25) });
  const aw = make(), g = aw.gestures.begin({ label: "moveAll" });
  for (let f = 0; f < WARM; f++) { g.preview({ name: "moveAll", args: { f } }); g.flush(); }
  await s.post("Profiler.start");
  const t0 = performance.now();
  for (let f = WARM; f < WARM + FRAMES; f++) { g.preview({ name: "moveAll", args: { f } }); g.flush(); }
  const wall = performance.now() - t0;
  const { profile } = await s.post("Profiler.stop") as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; positionTicks?: { line: number; ticks: number }[] }[]; samples: number[]; timeDeltas: number[] } };
  // 每个样本的时长 = 下一个样本的 timeDeltas（最后一个用平均）；按节点累计自己的时间，再按 positionTicks 的比例分到行上
  const self = new Map<number, number>(), { samples, timeDeltas } = profile;
  for (let i = 0; i < samples.length; i++) { const d = i + 1 < timeDeltas.length ? timeDeltas[i + 1] : timeDeltas[i]; self.set(samples[i], (self.get(samples[i]) ?? 0) + d); }
  // 每个节点归到哪一半：往上找最近的「回到记号」（json.ts rewindTo）/「重写」（json.ts put）/「发布」（json.ts changes）/ asset 那一层的 put / 量的脚本里的命令
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map<number, number>();
  for (const n of profile.nodes) for (const c of (n as { children?: number[] }).children ?? []) up.set(c, n.id);
  const fileOf = (n: { callFrame: { url: string } }) => n.callFrame.url.split("/").pop() || n.callFrame.url || "";
  const phaseOf = (id: number): string => {
    for (let x: number | undefined = id; x !== undefined; x = up.get(x)) {
      const n = byId.get(x)!, f = fileOf(n), fn = n.callFrame.functionName;
      if (f === "json.ts" && fn === "rewindTo") return "回到记号";
      if (f === "json.ts" && fn === "put") return "重写";
      if (f === "json.ts" && fn === "changes") return "发布";
      if (f === "index.ts" && fn === "put" && n.callFrame.url.includes("asset-workpiece")) return "asset 那一层";
      if (f === "json-batch-profile.mts" && n.callFrame.lineNumber >= 20 && n.callFrame.lineNumber <= 30) return "命令（造值）";
    }
    return "别的";
  };
  const rows = new Map<string, number>();
  for (const n of profile.nodes) {
    const us = self.get(n.id) ?? 0; if (!us) continue;
    const file = fileOf(n), fn = n.callFrame.functionName || "(anon)", ph = phaseOf(n.id);
    const pt = n.positionTicks ?? [], tot = pt.reduce((a, b) => a + b.ticks, 0);
    if (!tot) { const k = `${ph}\t${file}\t${fn}\t-`; rows.set(k, (rows.get(k) ?? 0) + us); continue; }
    for (const p of pt) { const k = `${ph}\t${file}\t${fn}\t${p.line}`; rows.set(k, (rows.get(k) ?? 0) + us * p.ticks / tot); }
  }
  const lines = [...rows].sort((a, b) => b[1] - a[1]).map(([k, us]) => `${(us / 1000 / FRAMES).toFixed(4)}\t${k}`);
  writeFileSync(process.env.PROF_OUT ?? "prof-lines.tsv", `# 墙上 ${fmt(wall / FRAMES)} ms/帧，${FRAMES} 帧；每行 = ms/帧 哪一半 文件 函数 行\n` + lines.join("\n") + "\n");
  console.log(`墙上 ${fmt(wall / FRAMES)} ms/帧（开着采样），行数 ${lines.length}`);
}

function refs(): void {
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const only = process.env.REF === "1" ? null : process.env.REF!;   // REF=1 = 四个都跑（同一进程）；REF=plain / arrays / json / asset = 单独一个进程只跑那一个
  const time = (label: string, frame: (f: number) => void) => {
    const ms: number[] = [];
    for (let f = 0; f < WARM + FRAMES; f++) { const t = performance.now(); frame(f); const dt = performance.now() - t; if (f >= WARM) ms.push(dt); }
    console.log(`${label}：平均 ${fmt(mean(ms))} ms / 中位 ${fmt(med(ms))}`);
  };
  // 下限：普通对象直接赋值
  if (!only || only === "plain") {
  const items = ids.map((id) => ({ id, at: [id, 0, 0] as number[] }));
  time("下限 item.at = [x, y, z]", (f) => { for (let i = 0; i < N; i++) items[i].at = [f, i, 0.5]; });
  }
  // 稠密数组：五千行、一列三个数，走命令的手势每帧改全部
  if (!only || only === "arrays") {
    const wp = new U.Workpiece(), arr = new U.Arrays(wp, "a");
    arr.loadTable("t", N, [{ spec: { name: "at", type: "f64", width: 3 }, data: new Float64Array(N * 3) }]);
    const rows = Int32Array.from(ids), vals = new Float64Array(N * 3);
    const t = new U.CommandTable<U.Arrays>();
    t.define("all", { run: (a, p, x) => { const f = (x as { f: number }).f; for (let i = 0; i < N; i++) { vals[i * 3] = f; vals[i * 3 + 1] = i; vals[i * 3 + 2] = 0.5; } a.table("t")!.set(p, "at", rows, vals); } });
    const g = new U.Gestures(wp, t, arr).begin({ label: "all" });
    time("稠密数组 Arrays（set，五千行一列三个数）", (f) => { g.preview({ name: "all", args: { f } }); g.flush(); });
    g.cancel();
  }
  // 不挂引用关系表：直接用 JsonStore
  if (!only || only === "json") {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", { parts: ids.map((id) => ({ id, at: [id, 0, 0] })) });
    const t = new U.CommandTable<U.JsonStore>();
    t.define("all", { run: (s, p, x) => { const f = (x as { f: number }).f; s.put(p, ["a", "parts"], ids, ids.map((i) => [f, i, 0.5]), { by: "id", sub: ["at"] }); } });
    const g = new U.Gestures(wp, t, j).begin({ label: "all" });
    time("直接 JsonStore（不挂引用关系表、不经 asset 那一层）", (f) => { g.preview({ name: "all", args: { f } }); g.flush(); });
    g.cancel();
  }
  // 对照：同一个进程里经 asset 那一层的整帧
  if (!only || only === "asset") { const aw = make(), g = aw.gestures.begin({ label: "moveAll" }); time("对照：经 asset 那一层（同一进程）", (f) => { g.preview({ name: "moveAll", args: { f } }); g.flush(); }); g.cancel(); }
}

console.log(`项数 ${N}，帧数 ${FRAMES}（前 ${WARM} 帧热身不算），node ${process.version}`);
if (process.env.REF) refs(); else if (process.env.PROF) await prof(); else await coarse();
