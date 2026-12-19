// experiments/20261218-brep-old-kernel-measure/job.mts —— 一个子进程量一件事（run.mjs 一个一个地叫；也可以单独跑）。
// created 2026-12-18 by Claude Opus 5.5（BRep 工单第 2 刀的量：老硬表面内核的存法和算法随模型大小 N 怎么涨）。
// 跑法：node --expose-gc --max-old-space-size=8192 job.mts '<JSON>'
//   {"job":"A","item":"A1"|"A2"|"A3"|"A1ref"|"A2ref","N":1000}      整批建模（ref = 同一个模型走 fromBrep 装，参照）
//   {"job":"B","model":"cubes"|"grid","N":1000,"mode":"local"|"global","ops":["B1B4","B2","B3","B5"],"build":"fromBrep"|"absorb"}
//   {"job":"C","model":"cubes"|"grid","N":1000,"ops":["clone","toBrep","transformAll"]}
//   {"job":"D","N":10000,"snapDir":"<放 heap snapshot 的临时文件夹>"}
// A、D 在量之前先在 60 张面的小模型上跑一次同一种调用（热身：编译出来的代码不算进内存的差）。
// 输出：以 "@@" 开头的行是 JSON 事件（ready / call / called / result / error / info），run.mjs 读它；别的行只是给人看。
// 一项（op）在本进程里累计超过 60 s 就不再做下一次；一次调用本身超过的由 run.mjs 杀进程。
import * as v8 from "node:v8";
import * as fs from "node:fs";
import * as path from "node:path";
import { Kernel, type Pt3 } from "../../src/kernel/kernel.ts";
import { perf } from "../../src/editor/perf-stats.ts";
import { aggregate, dominators, findByName, labelByRoots, loadSnapshot, prop } from "./heap-analysis.mjs";
import { absorbFaces, countsOf, cubeLayout, gridLines, gridSide, snapshotOf, type ModelKind } from "./models.ts";

const BUDGET_MS = 60_000;
const REPS = 20;
const gc = (globalThis as { gc?: () => void }).gc;
if (!gc) throw new Error("run with --expose-gc");
const gc2 = (): void => { gc(); gc(); };
const now = (): number => performance.now();
const emit = (ev: Record<string, unknown>): void => { process.stdout.write("@@" + JSON.stringify(ev) + "\n"); };
const mem = (): { heapUsed: number; external: number; arrayBuffers: number; rss: number } => { const m = process.memoryUsage(); return { heapUsed: m.heapUsed, external: m.external, arrayBuffers: m.arrayBuffers, rss: m.rss }; };
const memDiff = (a: ReturnType<typeof mem>, b: ReturnType<typeof mem>) => ({ heapUsed: b.heapUsed - a.heapUsed, external: b.external - a.external, arrayBuffers: b.arrayBuffers - a.arrayBuffers, rss: b.rss - a.rss });
const P = (x: number, y: number, z: number): Pt3 => ({ x, y, z });
const errOf = (e: unknown): { message: string; stack: string } => ({ message: String((e as Error)?.message ?? e), stack: String((e as Error)?.stack ?? "").split("\n").slice(0, 6).join("\n") });
const kernelStats = (k: Kernel) => ({ ...countsOf(k), events: k.log().length, changeSeq: k.changes.seq, planesInRegistry: (k as any).planes.all().length });

const spec = JSON.parse(process.argv[2] ?? "{}");

// ---------------- A：整批建模 ----------------
function jobA(item: string, N: number): void {
  let input: unknown;
  let faces = 0;
  if (item === "A1" || item === "A1ref") input = item === "A1" ? absorbFaces("cubes", N) : snapshotOf("cubes", N);
  else if (item === "A2" || item === "A2ref") input = item === "A2" ? absorbFaces("grid", N) : snapshotOf("grid", N);
  else if (item === "A3") input = gridLines(gridSide(N));
  else throw new Error(`unknown item ${item}`);
  faces = item === "A3" ? gridSide(N) ** 2 : item.endsWith("ref") ? (input as { faces: unknown[] }).faces.length : (input as unknown[]).length;
  // 热身：同一种调用在 60 张面的小模型上先跑一次（编译出来的代码不算进内存的差，时间也少一段 JIT）
  if (item === "A1" || item === "A2") new Kernel().absorb(absorbFaces(item === "A1" ? "cubes" : "grid", 60), []);
  else if (item === "A3") new Kernel().addEdges(gridLines(8));
  else Kernel.fromBrep(snapshotOf(item === "A1ref" ? "cubes" : "grid", 60));
  let k: Kernel | null = item.endsWith("ref") ? null : new Kernel();
  gc2();
  const before = mem();
  const heapStatBefore = v8.getHeapStatistics();
  emit({ ev: "ready", inputFaces: faces });
  emit({ ev: "call", op: item });
  perf.reset();
  const t0 = now();
  try {
    if (item === "A1" || item === "A2") k!.absorb(input as Pt3[][][], []);
    else if (item === "A3") k!.addEdges(input as [Pt3, Pt3][]);
    else k = Kernel.fromBrep(input as ReturnType<typeof snapshotOf>);
  } catch (e) {
    emit({ ev: "called", op: item, ms: now() - t0 });
    emit({ ev: "error", op: item, ...errOf(e) });
    return;
  }
  const ms = now() - t0;
  emit({ ev: "called", op: item, ms });
  const stages = { ...perf.last };
  gc2();
  const after = mem();
  const heapStatAfter = v8.getHeapStatistics();
  const st = kernelStats(k!);
  const d = memDiff(before, after);
  emit({ ev: "result", op: item, N, inputFaces: faces, ms, mem: d, bytesPerFace: d.heapUsed / Math.max(1, st.faces), heapStat: { usedBefore: heapStatBefore.used_heap_size, usedAfter: heapStatAfter.used_heap_size, mallocedAfter: heapStatAfter.malloced_memory }, stats: st, stages });
}

// ---------------- 模型上的位置 ----------------
interface Site { key: string; faceCorner: [Pt3, Pt3, Pt3]; diag: [Pt3, Pt3]; moveFrom: Pt3; moveTo: Pt3; hit: Pt3; }
/** 第 r 次、第 slot 种操作挑的位置（四种操作的位置互不相同，同一种操作 20 次也互不相同）。 */
function siteOf(model: ModelKind, N: number, r: number, slot: number): Site {
  if (model === "cubes") {
    const L = cubeLayout(N);
    const c = Math.min(L.count - 1, Math.floor((r * 4 + slot + 0.5) * L.count / (REPS * 4)));
    const o = L.origin(c);
    const top = o.z + 1;
    return {
      key: `cube${c}`,
      faceCorner: [P(o.x, o.y, top), P(o.x + 1, o.y, top), P(o.x + 1, o.y + 1, top)],
      diag: [P(o.x, o.y, top), P(o.x + 1, o.y + 1, top)],
      moveFrom: P(o.x + 1, o.y + 1, top), moveTo: P(o.x + 1, o.y + 1, top + 0.01),
      hit: P(o.x + 0.5, o.y + 0.5, top),
    };
  }
  const n = gridSide(N), cells = n * n;
  const s = Math.min(cells - 1, Math.floor((r * 4 + slot + 0.5) * cells / (REPS * 4)));
  const i = Math.min(n - 2, Math.floor(s / n)), j = Math.min(n - 2, s % n);
  return {
    key: `sq${i},${j}`,
    faceCorner: [P(i, j, 0), P(i + 1, j, 0), P(i + 1, j + 1, 0)],
    diag: [P(i, j, 0), P(i + 1, j + 1, 0)],
    moveFrom: P(i + 1, j + 1, 0), moveTo: P(i + 1.01, j + 1, 0),
    hit: P(i + 0.5, j + 0.5, 0),
  };
}
/** 三个角确定的那张面（不计时）：前两个角之间那条边上挂着的、外环含第三个角的面。 */
function faceAt(k: Kernel, c: [Pt3, Pt3, Pt3]): number | undefined {
  const g = k.graph;
  const a = g.vertexAt(c[0]), b = g.vertexAt(c[1]), d = g.vertexAt(c[2]);
  if (a === undefined || b === undefined || d === undefined) return undefined;
  const e = g.edgeBetween(a, b);
  if (e === undefined) return undefined;
  for (const fid of g.edge(e).faceLinks) { const f = k.face(fid); if (f && f.outer.vids.includes(d)) return fid; }
  return undefined;
}
const evSummary = (evs: readonly { type: string }[]): string => { const m = new Map<string, number>(); for (const e of evs) m.set(e.type, (m.get(e.type) ?? 0) + 1); return [...m].map(([t, n]) => `${t}×${n}`).join(" ") || "（无事件）"; };

class OpTimer {
  readonly ms: number[] = [];
  total = 0;
  errors: { r: number; message: string; stack: string }[] = [];
  notes: string[] = [];
  readonly op: string;
  constructor(op: string) { this.op = op; }
  get over(): boolean { return this.total > BUDGET_MS; }
  run<T>(r: number, f: () => T): T | undefined {
    emit({ ev: "call", op: this.op, r });
    const t0 = now();
    try { const out = f(); const dt = now() - t0; this.ms.push(dt); this.total += dt; emit({ ev: "called", op: this.op, ms: dt }); return out; }
    catch (e) { const dt = now() - t0; this.total += dt; this.errors.push({ r, ...errOf(e) }); emit({ ev: "called", op: this.op, ms: dt }); return undefined; }
  }
  result(extra: Record<string, unknown> = {}): Record<string, unknown> {
    const s = [...this.ms].sort((a, b) => a - b);
    const med = s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
    return { ev: "result", op: this.op, reps: this.ms.length, median: med, min: s[0] ?? null, max: s[s.length - 1] ?? null, totalMs: this.total, overBudget: this.over, all: this.ms, errors: this.errors, notes: this.notes, ...extra };
  }
}

function buildModel(model: ModelKind, N: number, mode: "local" | "global", build: string): { k: Kernel; buildMs: number } {
  const t0 = now();
  let k: Kernel;
  if (build === "absorb") { k = new Kernel({ settleMode: mode }); k.absorb(absorbFaces(model, N), []); }
  else k = Kernel.fromBrep(snapshotOf(model, N), { settleMode: mode });
  return { k, buildMs: now() - t0 };
}

// ---------------- B：大模型上平常的一步 ----------------
function jobB(model: ModelKind, N: number, mode: "local" | "global", ops: string[], build: string): void {
  const { k, buildMs } = buildModel(model, N, mode, build);
  gc2();
  emit({ ev: "ready", buildMs, build, stats: kernelStats(k) });
  for (const op of ops) {
    if (op === "B1B4") {
      const t1 = new OpTimer(`B1.${mode}`), t4 = new OpTimer(`B4.${mode}`);
      let firstB1 = "", firstB4 = "";
      for (let r = 0; r < REPS && !t1.over && !t4.over; r++) {
        const s = siteOf(model, N, r, 0);
        const f0 = k.faces().length;
        const ev1 = t1.run(r, () => k.addEdges([s.diag]));
        const f1 = k.faces().length;
        if (r === 0) firstB1 = `${s.key}：面 ${f0} → ${f1}；${ev1 ? evSummary(ev1) : "抛了"}`;
        const va = k.graph.vertexAt(s.diag[0]), vb = k.graph.vertexAt(s.diag[1]);
        const eid = va !== undefined && vb !== undefined ? k.graph.edgeBetween(va, vb) : undefined;
        if (eid === undefined) { t4.notes.push(`第 ${r} 次：B1 之后找不到对角线那条边`); continue; }
        const ev4 = t4.run(r, () => k.eraseEdges([eid]));
        if (r === 0) firstB4 = `面 ${f1} → ${k.faces().length}；${ev4 ? evSummary(ev4) : "抛了"}`;
      }
      emit(t1.result({ first: firstB1, stats: kernelStats(k) }));
      emit(t4.result({ first: firstB4, stats: kernelStats(k) }));
    } else if (op === "B2") {
      const t = new OpTimer(`B2.${mode}`);
      let first = "";
      for (let r = 0; r < REPS && !t.over; r++) {
        const s = siteOf(model, N, r, 1);
        const vid = k.graph.vertexAt(s.moveFrom);
        if (vid === undefined) { t.notes.push(`第 ${r} 次：找不到要挪的点`); continue; }
        const f0 = k.faces().length;
        const ev = t.run(r, () => k.moveVertices([{ id: vid, to: s.moveTo }]));
        if (r === 0) first = `${s.key}：面 ${f0} → ${k.faces().length}；${ev ? evSummary(ev) : "抛了"}`;
      }
      emit(t.result({ first, stats: kernelStats(k) }));
    } else if (op === "B3") {
      const t = new OpTimer(`B3.${mode}`);
      let first = "";
      for (let r = 0; r < REPS && !t.over; r++) {
        const s = siteOf(model, N, r, 2);
        const fid = faceAt(k, s.faceCorner);
        if (fid === undefined) { t.notes.push(`第 ${r} 次：找不到要推拉的面`); continue; }
        const f0 = k.faces().length;
        const ev = t.run(r, () => k.pushPull(fid, 0.5));
        if (r === 0) first = `${s.key}：面 ${f0} → ${k.faces().length}；${ev ? evSummary(ev) : "抛了"}`;
      }
      emit(t.result({ first, stats: kernelStats(k) }));
    } else if (op === "B5") {
      const t = new OpTimer("B5");
      let first = "";
      for (let r = 0; r < REPS && !t.over; r++) {
        const s = siteOf(model, N, r, 3);
        const h = t.run(r, () => k.hitTest(s.hit, 1e-3));
        if (r === 0) first = `${s.key}：${JSON.stringify(h)}`;
      }
      emit(t.result({ first }));
    } else throw new Error(`unknown op ${op}`);
  }
}

// ---------------- C：整份的操作 ----------------
function jobC(model: ModelKind, N: number, ops: string[]): void {
  const { k, buildMs } = buildModel(model, N, "local", "fromBrep");
  gc2();
  emit({ ev: "ready", buildMs, stats: kernelStats(k) });
  for (const op of ops) {
    const t = new OpTimer(op);
    let extra: Record<string, unknown> = {};
    if (op === "clone") {
      gc2(); const m0 = mem();
      const c = t.run(0, () => k.clone());
      gc2(); const m1 = mem();
      extra = { cloneHeap: m1.heapUsed - m0.heapUsed, cloneStats: c ? kernelStats(c) : null };
    } else if (op === "toBrep") {
      const s = t.run(0, () => k.toBrep());
      extra = { snapFaces: s?.faces.length, snapVerts: s?.vertices.length };
    } else if (op === "transformAll") {
      const ev = t.run(0, () => k.transformAll((p) => ({ x: p.x + 1, y: p.y, z: p.z })));
      extra = { events: ev ? evSummary(ev) : "抛了", stats: kernelStats(k) };
    } else throw new Error(`unknown op ${op}`);
    emit(t.result(extra));
  }
}

// ---------------- D：内存的去向（A2，N = 1 万） ----------------
/** 在 heap snapshot 里认得出内核的那一个对象（构造函数名唯一）。 */
class KernelUnderMeasure { kernel: Kernel; constructor(k: Kernel) { this.kernel = k; } }
function jobD(N: number, snapDir: string): void {
  fs.mkdirSync(snapDir, { recursive: true });
  const faces = absorbFaces("grid", N);
  new Kernel().absorb(absorbFaces("grid", 60), []);   // 热身（同 A）
  const k = new Kernel();
  (globalThis as any).__kernelUnderMeasure = new KernelUnderMeasure(k);
  gc2();
  const f1 = path.join(snapDir, "before.heapsnapshot");
  v8.writeHeapSnapshot(f1);
  gc2();
  const m0 = mem();
  emit({ ev: "ready" });
  emit({ ev: "call", op: "D.absorb" });
  const t0 = now();
  k.absorb(faces, []);
  const absorbMs = now() - t0;
  emit({ ev: "called", op: "D.absorb", ms: absorbMs });
  gc2();
  const m1 = mem();
  const f2 = path.join(snapDir, "after.heapsnapshot");
  v8.writeHeapSnapshot(f2);
  const snapBytes = fs.statSync(f2).size;
  // ① 构造函数名的占比（两份 heap snapshot 相减）
  let H = loadSnapshot(f1);
  const a0 = aggregate(H);
  H = loadSnapshot(f2);
  const a1 = aggregate(H);
  const diff: { key: string; count: number; size: number }[] = [];
  for (const [key, v] of a1) { const u = a0.get(key) ?? { count: 0, size: 0 }; if (v.size - u.size !== 0 || v.count - u.count !== 0) diff.push({ key, count: v.count - u.count, size: v.size - u.size }); }
  for (const [key, u] of a0) if (!a1.has(key)) diff.push({ key, count: -u.count, size: -u.size });
  diff.sort((x, y) => y.size - x.size);
  const snapTotal = diff.reduce((s, d) => s + d.size, 0);
  // ② 支配树：每个字段的 retained size，和每个字段底下是哪些构造函数
  const D = dominators(H);
  const holder = findByName(H, "object", "KernelUnderMeasure");
  const kn = prop(H, holder, "kernel");
  const gn = prop(H, kn, "_graph"), sn = prop(H, kn, "store");
  const roots: { label: string; node: number }[] = [
    { label: "Kernel（别的）", node: kn },
    { label: "_graph（别的）", node: gn },
    { label: "_graph.vertsById（点）", node: prop(H, gn, "vertsById") },
    { label: "_graph.edgesById（边）", node: prop(H, gn, "edgesById") },
    { label: "_graph.vertByKey（坐标字符串 → 点号）", node: prop(H, gn, "vertByKey") },
    { label: "_graph.levels（边的空间索引：格 → 边）", node: prop(H, gn, "levels") },
    { label: "_graph.edgeCells（边的空间索引：边 → 格）", node: prop(H, gn, "edgeCells") },
    { label: "store（别的）", node: sn },
    { label: "store.byId（面）", node: prop(H, sn, "byId") },
    { label: "store.byPlane（平面 → 面）", node: prop(H, sn, "byPlane") },
    { label: "planes（平面登记处）", node: prop(H, kn, "planes") },
    { label: "columns", node: prop(H, kn, "columns") },
    { label: "curveReg", node: prop(H, kn, "curveReg") },
    { label: "changes（改动日志）", node: prop(H, kn, "changes") },
    { label: "eventLog（面事件日志）", node: prop(H, kn, "eventLog") },
  ];
  const lab = labelByRoots(H, D, roots.map((r) => r.node));
  const perRoot = roots.map((r, ri) => {
    const agg = aggregate(H, (i: number) => lab[i] === ri);
    let own = 0, count = 0; for (const v of agg.values()) { own += v.size; count += v.count; }
    const comp = [...agg].map(([key, v]) => ({ key, count: v.count, size: v.size })).sort((x, y) => y.size - x.size).slice(0, 8);
    return { label: r.label, found: r.node >= 0, retained: r.node >= 0 ? D.retained[r.node] : null, ownNodes: count, ownBytes: own, comp };
  });
  const kernelRetained = kn >= 0 ? D.retained[kn] : null;
  fs.rmSync(f1); fs.rmSync(f2);
  // ③ 字段上数出来的个数
  const K = k as any, g = K._graph, st = K.store, pl = K.planes;
  let cellEntries = 0, cells = 0, levelEdges = 0;
  const levelList: { level: number; size: number; cells: number; edges: number }[] = [];
  for (const [L, lv] of g.levels as Map<number, { size: number; cells: Map<number, Set<number>>; edges: Set<number> }>) {
    let entries = 0; for (const s of lv.cells.values()) entries += s.size;
    cells += lv.cells.size; cellEntries += entries; levelEdges += lv.edges.size;
    levelList.push({ level: L, size: lv.size, cells: lv.cells.size, edges: lv.edges.size });
  }
  let edgeCellKeys = 0; for (const r of (g.edgeCells as Map<number, { keys: number[] }>).values()) edgeCellKeys += r.keys.length;
  let ringEdges = 0, ringPts = 0, holes = 0, faceLinks = 0, starEntries = 0;
  for (const f of k.faces()) { for (const r of [f.outer, ...f.holes]) { ringEdges += r.edges.length; ringPts += r.pts.length; } holes += f.holes.length; }
  for (const e of k.edges()) faceLinks += e.faceLinks.length;
  for (const v of k.vertices()) starEntries += v.edges.size;
  let byPlaneEntries = 0; for (const s of (st.byPlane as Map<number, { size: number }>).values()) byPlaneEntries += s.size;
  const logData = K.changes.data as any;
  const fields = {
    vertices: { live: g.vertsById.size, capacity: g.vertsById.capacity, starEntries },
    edges: { live: g.edgesById.size, capacity: g.edgesById.capacity, faceLinks },
    vertByKey: { size: g.vertByKey.size, sampleKey: [...g.vertByKey.keys()][1] },
    spatialIndex: { levels: levelList, cells, cellEntries, levelEdges, edgeCells: g.edgeCells.size, edgeCellKeys },
    faces: { live: st.byId.size, capacity: st.byId.capacity, ringEdges, ringPts, holes, byPlane: st.byPlane.size, byPlaneEntries, nextId: st.nextId },
    planes: { recs: pl.recs.size, buckets: pl.buckets.size, pending: pl.pending.length },
    columns: { cols: K.columns.cols.size },
    curves: { curves: K.curveReg.byId.size, ofEdge: K.curveReg.ofEdge.size },
    changeLog: { seq: K.changes.seq, entriesKept: logData.n, bufLength: logData.buf.length, bufBytes: logData.buf.byteLength, ancestors: K.changes.anc.length },
    eventLog: { length: K.eventLog.length, kinds: evSummary(K.eventLog) },
    removedPending: { edges: g.removedE.length, faces: st.removedF.length },
  };
  const v0 = k.vertices()[0], e0 = k.edges()[0], fc0 = k.faces()[0];
  const shapes = {
    vertex: { keys: Object.keys(v0), edgesType: v0.edges.constructor.name, edgesKeys: Object.keys(v0.edges) },
    edge: { keys: Object.keys(e0), faceLinks: e0.faceLinks },
    face: { keys: Object.keys(fc0), outerKeys: Object.keys(fc0.outer), dirEdge: fc0.outer.edges[0], pt2: fc0.outer.pts[0], vidsLen: fc0.outer.vids.length, bbox: fc0.bbox },
    planeRec: pl.all()[0],
  };
  emit({ ev: "result", op: "D", N, faces: faces.length, absorbMs, heapDelta: m1.heapUsed - m0.heapUsed, externalDelta: m1.external - m0.external, snapshotBytes: snapBytes, snapshotNodes: H.count, dominatorRounds: D.rounds, snapshotDiffTotal: snapTotal, top: diff.slice(0, 30), kernelRetained, perRoot, fields, shapes });
}

try {
  if (spec.job === "A") jobA(spec.item, spec.N);
  else if (spec.job === "B") jobB(spec.model, spec.N, spec.mode ?? "local", spec.ops, spec.build ?? "fromBrep");
  else if (spec.job === "C") jobC(spec.model, spec.N, spec.ops);
  else if (spec.job === "D") jobD(spec.N, spec.snapDir);
  else throw new Error(`unknown job ${JSON.stringify(spec)}`);
} catch (e) {
  emit({ ev: "fatal", ...errOf(e) });
  process.exitCode = 1;
}
