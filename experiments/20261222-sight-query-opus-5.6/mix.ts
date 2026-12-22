// 视线查询原型：边树和找面的那棵树各用哪一种盒子，拆开看各省了多少（中位微秒、两棵树各走过几个节点）。Claude Opus 5.6 · 2026-12-21
//   nice -n 19 node mix.ts <场景> <面数> <边树的种类> <面的碎片树的种类>
import { scene, type SceneName } from "./scenes.ts";
import { DEFAULTS, Search, buildTrees } from "./search.ts";
import type { Kind } from "./trees.ts";
import { queries } from "./view.ts";

const [, , name, size, edges, pieces] = process.argv, m = scene(name as SceneName, Number(size)), qs = queries(m, 240), t = buildTrees(m, edges as Kind, false, DEFAULTS, pieces as Kind), s = new Search(m, t);
const mid = (a: number[]): number => a.slice().sort((x, y) => x - y)[a.length >> 1];
for (let i = 0; i < 4; i++) for (const q of qs) s.viaEdges(q);
const us = qs.map((q) => { let best = Infinity; for (let b = 0; b < 6; b++) { const t0 = performance.now(); for (let i = 0; i < 4; i++) s.viaEdges(q); best = Math.min(best, ((performance.now() - t0) / 4) * 1000); } return best; });
const inEdges: number[] = [], inPieces: number[] = []; for (const q of qs) { s.viaEdges(q); inEdges.push(s.nodes - s.lineNodes); inPieces.push(s.lineNodes); }
console.log(name, size, "边树", edges, "碎片树", pieces, "建", t.ms.toFixed(0), "毫秒", (t.bytes / 1e6).toFixed(1), "MB，查", mid(us).toFixed(1), "微秒，边树节点", mid(inEdges), "碎片树节点", mid(inPieces));
