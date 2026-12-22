// 视线查询原型：对拍。每种树、每种问法、两条规则，都和逐个过全部元素比。Claude Opus 5.6 · 2026-12-21
//   nice -n 19 node check.ts [面数 …]
// 怎么比：
//   不用规则：点、边、面三个集合都要和全扫一模一样。
//   K：全扫把圈里的全部排好（距离、面的深度、编号），取前 K 个；三张名单的编号和距离逐位一样。
//   pixel：树交回的 = 单个的 + 一团一团的。把全扫的结果照同一次分团归类（在某一团里的边归那一团），要求：
//     ① 单个的边 = 全扫里不在任何一团里的边；② 每一团至少有一条全扫命中的边，代表是其中一条；③ 没有全扫命中的边落在两边都不在的地方；
//     ④ 单个交回的点、面都是全扫命中的；全扫命中、没有单个交回的点、面，一定是某一团里某条命中的边的一头、一侧；
//     ⑤ 每一团另外从顶点的投影量一遍，横竖确实都不到一个像素。
//   K + pixel：把 pixel 那一次的单个的边和各团的代表边放在一起，照上面的 K 再取一遍，和走树时边走边缩圈的结果逐位一样。
import { FullScan, PieceTest, edgeD2, pointD2 } from "./exact.ts";
import type { Model } from "./model.ts";
import { Best, Search, buildTrees } from "./search.ts";
import { scene, SCENES } from "./scenes.ts";
import type { Kind } from "./trees.ts";
import { PIXEL, crowded, queries, skimming, type Query } from "./view.ts";

const K = 32, sizes = process.argv.slice(2).map(Number); if (!sizes.length) sizes.push(10000);
let compared = 0, wrong = 0, clumps = 0, rim = 0;
const fail = (...a: unknown[]): void => { if (wrong++ < 20) console.log("WRONG", ...a); };
const set = (a: Int32Array, n: number): Set<number> => new Set(a.subarray(0, n));
const same = (what: string, A: Set<number>, B: Set<number>, ...where: unknown[]): void => { compared += A.size; if (A.size !== B.size) fail(what, A.size, B.size, ...where); else for (const x of A) if (!B.has(x)) { fail(what, x, ...where); break; } };
const list = (what: string, a: Best, b: Best, ...where: unknown[]): void => { compared += b.n; if (a.n !== b.n) fail(what, a.n, b.n, ...where); else for (let i = 0; i < a.n; i++) if (a.id[i] !== b.id[i] || a.d[i] !== b.d[i]) { fail(what, i, a.id[i], b.id[i], a.d[i], b.d[i], ...where); break; } };

/** 照名单的规矩从一批边（和中心线打中的面）里取最好的 K 个。 */
function ranked(m: Model, q: Query, es: Iterable<number>): { points: Best; edges: Best; faces: Best } {
  const r = { points: new Best(K), edges: new Best(K), faces: new Best(K) }, pt = new PieceTest(m); pt.set(q);
  for (let k = 0; k < m.pieceFace.length; k++) { const d = pt.hit(k); if (d <= 1) r.faces.add(m.pieceFace[k], d, d === 0 ? pt.depth : 0); }
  for (const e of es) { const d = edgeD2(m, q.m, e); r.edges.add(e, d); for (let k = m.edgeFaceStart[e]; k < m.edgeFaceStart[e + 1]; k++) r.faces.add(m.edgeFace[k], d); for (const v of [m.E[2 * e], m.E[2 * e + 1]]) { const p = pointD2(m, q.m, v); if (p <= 1) r.points.add(v, p); } }
  return r;
}
for (const N of sizes) for (const name of SCENES) {
  const m = scene(name, N), scan = new FullScan(m), few = N > 20000 ? 0.4 : 1;
  const qs = [...queries(m, Math.round(240 * few)), ...crowded(m, Math.round(20 * few)), ...skimming(m, Math.round(100 * few))];
  for (const kind of ["aabb", "obb", "ends"] as Kind[]) {
    const s = new Search(m, buildTrees(m, kind, true));
    for (const [qi, q] of qs.entries()) {
      const at = [name, N, kind, q.kind, qi], h = scan.run(q), P = set(h.points, h.np), E = set(h.edges, h.ne), F = set(h.faces, h.nf);
      for (const how of ["viaEdges", "each"] as const) { const r = s[how](q); if (r.ne !== E.size) fail("edge twice", ...at); same(how + " points", P, set(r.points, r.np), ...at); same(how + " edges", E, set(r.edges, r.ne), ...at); same(how + " faces", F, set(r.faces, r.nf), ...at); }
      if (q.kind === "skim") { const near = new Set<number>(); for (const e of E) for (let k = m.edgeFaceStart[e]; k < m.edgeFaceStart[e + 1]; k++) near.add(m.edgeFace[k]); const pt = new PieceTest(m); pt.set(q); for (const f of F) if (!near.has(f)) { let ax = false; for (let k = 0; k < m.pieceFace.length && !ax; k++) if (m.pieceFace[k] === f && pt.hit(k) === 0) ax = true; if (!ax) rim++; } }
      s.best(q, K); const full = ranked(m, q, E); list("K points", s.points, full.points, ...at); list("K edges", s.edges, full.edges, ...at); list("K faces", s.faces, full.faces, ...at);
      // 一个像素
      const r = s.viaEdges(q, true), t = s.t.edges, inClump = new Map<number, number>(), single = set(r.edges, r.ne), hitClumps = new Set<number>(), reps = new Set<number>(); clumps += s.clumps;
      for (let c = 0; c < s.clumps; c++) {
        const i = s.clumpNode[c]; reps.add(s.clumpEdge[c]); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let j = t.first[i]; j < t.first[i] + t.count[i]; j++) { inClump.set(t.order[j], c); for (const v of [m.E[2 * t.order[j]], m.E[2 * t.order[j] + 1]]) { const p = 3 * v, w = q.m[8] * m.P[p] + q.m[9] * m.P[p + 1] + q.m[10] * m.P[p + 2] + q.m[11], x = (q.m[0] * m.P[p] + q.m[1] * m.P[p + 1] + q.m[2] * m.P[p + 2] + q.m[3]) / w, y = (q.m[4] * m.P[p] + q.m[5] * m.P[p + 1] + q.m[6] * m.P[p + 2] + q.m[7]) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
        if (Math.max(x1 - x0, y1 - y0) > PIXEL) fail("clump too big", ...at);
        if (!E.has(s.clumpEdge[c]) || inClump.get(s.clumpEdge[c]) !== c) fail("clump rep", ...at);
      }
      const rest = new Set<number>(), cp = new Set<number>(), cf = new Set<number>();
      for (const e of E) { const c = inClump.get(e); if (c === undefined) rest.add(e); else { hitClumps.add(c); cp.add(m.E[2 * e]); cp.add(m.E[2 * e + 1]); for (let k = m.edgeFaceStart[e]; k < m.edgeFaceStart[e + 1]; k++) cf.add(m.edgeFace[k]); } }
      same("px singles", rest, single, ...at); if (hitClumps.size !== s.clumps) fail("empty clump", ...at);
      const sp = set(r.points, r.np), sf = set(r.faces, r.nf); for (const p of sp) if (!P.has(p)) fail("px point", ...at); for (const f of sf) if (!F.has(f)) fail("px face", ...at);
      for (const p of P) if (!sp.has(p) && !cp.has(p)) fail("px point lost", ...at); for (const f of F) if (!sf.has(f) && !cf.has(f)) fail("px face lost", ...at);
      const both = ranked(m, q, [...single, ...reps]); s.best(q, K, true); list("K+px points", s.points, both.points, ...at); list("K+px edges", s.edges, both.edges, ...at); list("K+px faces", s.faces, both.faces, ...at);
    }
  }
  console.log(name, N, "queries", qs.length, "compared", compared, "wrong", wrong, "clumps", clumps, "rim faces", rim);
}
process.exitCode = wrong ? 1 : 0;
