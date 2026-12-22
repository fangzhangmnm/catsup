// 视线查询原型：量一格（一种场景、一个面数、一种树），打一行 JSON。由 run.mjs 一格一个进程地叫。Claude Opus 5.6 · 2026-12-21
//   node bench.ts <场景 | crowd> <面数> <aabb | obb | ends>
import { FullScan } from "./exact.ts";
import { Search, buildTrees } from "./search.ts";
import { scene, type SceneName } from "./scenes.ts";
import type { Kind } from "./trees.ts";
import { crowded, queries, type Query } from "./view.ts";

const [, , name, size, kind] = process.argv, crowd = name === "crowd", m = scene((crowd ? "house" : name) as SceneName, Number(size)), qs = crowd ? crowded(m, 60) : queries(m, 240), K = 32;
const mid = (a: number[]): number => { const b = a.slice().sort((x, y) => x - y); return (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2; };
/** 每个查询量 5 批、每批至少 0.1 毫秒，取最快的一批（微秒）。 */
function time(run: (q: Query) => void): number[] {
  for (let i = 0; i < 3; i++) for (const q of qs) run(q);
  return qs.map((q) => { let t0 = performance.now(); run(q); const reps = Math.max(1, Math.ceil(0.1 / (performance.now() - t0))); let best = Infinity; for (let b = 0; b < 5; b++) { t0 = performance.now(); for (let i = 0; i < reps; i++) run(q); best = Math.min(best, (performance.now() - t0) / reps); } return best * 1000; });
}
const scan = new FullScan(m), full = time((q) => scan.run(q)), builds = [0, 1, 2].map(() => buildTrees(m, kind as Kind, false).ms), t = buildTrees(m, kind as Kind, true), s = new Search(m, t);
const ways: Record<string, (q: Query) => void> = { edges: (q) => s.viaEdges(q), each: (q) => s.each(q), K: (q) => s.best(q, K) };
if (crowd) { ways.pixel = (q) => s.viaEdges(q, true); ways["K+pixel"] = (q) => s.best(q, K, true); }
const out: Record<string, unknown> = {};
for (const [w, run] of Object.entries(ways)) {
  const us = time(run), nodes: number[] = [], line: number[] = [], cand: number[] = [], back: number[] = [];
  for (const q of qs) { run(q); nodes.push(s.nodes); line.push(s.lineNodes); cand.push(s.tested + s.sure + (w === "pixel" ? s.clumps : 0)); back.push(w[0] === "K" ? s.points.n + s.edges.n + s.faces.n : s.hits.np + s.hits.ne + s.hits.nf + s.clumps); }
  const slow = us.indexOf(Math.max(...us));
  out[w] = { us: mid(us), worst: us[slow], worstKind: qs[slow].kind, ratio: mid(us.map((u, i) => u / full[i])), ratioWorst: Math.max(...us.map((u, i) => u / full[i])), nodes: mid(nodes), lineNodes: mid(line), nodesWorst: Math.max(...nodes), cand: mid(cand), candWorst: Math.max(...cand), back: mid(back), backWorst: Math.max(...back) };
}
const hits = qs.map((q) => { const h = scan.run(q); return h.np + h.ne + h.nf; });
console.log(JSON.stringify({ scene: name, size: Number(size), kind, points: m.np, edges: m.ne, faces: m.nf, pieces: m.pieceFace.length, build: mid(builds), bytes: t.bytes, nodesInTree: [t.edges.size, t.pieces.size], full: mid(full), fullWorst: Math.max(...full), hits: mid(hits), hitsWorst: Math.max(...hits), ways: out }));
