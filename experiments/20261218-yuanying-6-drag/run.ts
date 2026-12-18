// experiments/20261218-yuanying-6-drag/run.ts —— 元婴返工工单第 6 刀：拖着挪点的一帧（退回记号、重跑 transform_points、发布）量和采样用；不进常驻测试。
// created 2026-12-18 by Claude Opus 5.5。格子的建法抄 ../20261218-yuanying-1-measure/run.ts 的 gridDoc（那个文件 import 了就会跑）。
// 跑法：node --expose-gc [--cpu-prof] experiments/20261218-yuanying-6-drag/run.ts [n=300] [share=0.1]
import { APIRegistry } from "../../src/systems/api/registry.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";
import { attributeTablesOf, tablesToJson, type AttributeTablesJson } from "../../src/utilities/attribute-tables/index.ts";
const ROOT = "00000000-0000-4000-8000-000000000001";
function gridDoc(n: number): { d: ReturnType<typeof productDocument>; api: APIRegistry; points: number; edges: number; faces: number } {
  const d = withGeometryReadings(productDocument()), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "grid" }, geometry_type: { value: "mesh" } } } }]);
  const base = tablesToJson(attributeTablesOf(d.reader, ROOT)) as AttributeTablesJson & Record<string, { rows: number; dead: number[]; columns: Record<string, { tuple_size: number; values: number[] }> }>;
  const P = (n + 1) * (n + 1), pid = (i: number, j: number) => i * (n + 1) + j;
  const pos: number[] = new Array(P * 3);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = pid(i, j); pos[3 * p] = j * 1e4; pos[3 * p + 1] = i * 1e4; pos[3 * p + 2] = 0; }   // 1 cm 一格，微米
  const edgeP: number[] = [], ek = new Map<number, number>();
  const edgeOf = (a: number, b: number) => { const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * (P + 1) + hi; let e = ek.get(key); if (e === undefined) { e = edgeP.length / 2; ek.set(key, e); edgeP.push(lo, hi); } return e; };
  const cP: number[] = [], cNext: number[] = [], cEdge: number[] = [], fC: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const ring = [pid(i, j), pid(i, j + 1), pid(i + 1, j + 1), pid(i + 1, j)], first = cP.length; fC.push(first);
    ring.forEach((p, k) => { const q = ring[(k + 1) % 4]; cP.push(p); cNext.push(first + (k + 1) % 4); cEdge.push(edgeOf(p, q)); });
  }
  const fill = (dom: string, rows: number, truth: Record<string, number[]>) => {
    const t = base[dom]; const cols: Record<string, { tuple_size: number; values: number[] }> = {};
    for (const [name, c] of Object.entries(t.columns)) cols[name] = { tuple_size: c.tuple_size, values: truth[name] ?? new Array(rows * c.tuple_size).fill(0) };
    (base as Record<string, unknown>)[dom] = { rows, dead: [], columns: cols };
  };
  fill("point", P, { position: pos }); fill("edge", edgeP.length / 2, { point: edgeP }); fill("corner", cP.length, { point: cP, next: cNext, edge: cEdge }); fill("face", fC.length, { corner: fC });
  api.runGesture([{ name: "mesh.replace_all", args: { asset: ROOT, tables: base } }]);
  return { d, api, points: P, edges: edgeP.length / 2, faces: fC.length };
}

const n = Number(process.argv[2] ?? 300), share = Number(process.argv[3] ?? 0.1);
const g = gridDoc(n);
const pts = Array.from({ length: Math.floor(g.points * share) }, (_, i) => i);
const gs = g.api.beginGesture("measure"), m = gs.insertMark();
const F = 200; let sum = 0;
for (let f = 1; f <= F; f++) { const t0 = performance.now(); gs.rollbackToMark(m); gs.appendCommand("mesh.transform_points", { asset: ROOT, points: pts, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, f * 1e-3] }); gs.publishFrame(); if (f > 20) sum += performance.now() - t0; }
console.log(`${n}×${n} 挪 ${pts.length} 点：每帧平均 ${(sum / (F - 20)).toFixed(2)} ms`);
gs.cancel();
