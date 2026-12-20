// created 2026-12-20 by Claude Fable 5.2（BRep 工单第 3 刀：user 问数据和派生数据的体积、和 mesh 的现状对比）。不进常驻测试。两种大小各跑一次、相减得每张面的字节数。
// 量 mesh 现在的体积：一张 n×n 的方格平面，按层量内存（表 → 反查 → 三角形的缓存 → 吸附对象 → 交给显示的三角形和线）。
// 跑法（在仓的根或者 worktree 的根）：node --expose-gc experiments/20261220-mesh-memory-by-layer/run.ts [n=316]
const REPO = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const { APIRegistry } = await import(`${REPO}/src/systems/api/registry.ts`);
const { withGeometryReadings } = await import(`${REPO}/src/app/geometry-readings.ts`);
const { PRODUCT_API_MODULES, productDocument } = await import(`${REPO}/scripts/gen-commands.mts`);
const { attributeTablesOf, tablesToJson } = await import(`${REPO}/src/utilities/attribute-tables/index.ts`);
const { snapTargetsOf, displayGeometriesOf, finalTriMeshOf } = await import(`${REPO}/src/derived-data/of-document.ts`);
const ROOT = "00000000-0000-4000-8000-000000000001";
const gc = (globalThis as any).gc as () => void;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mem = async () => { for (let i = 0; i < 4; i++) { gc(); await sleep(40); } const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
const n = Number(process.argv[2] ?? 316);
const d = withGeometryReadings(productDocument()), api = new APIRegistry(d, PRODUCT_API_MODULES);
api.runGesture([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "grid" }, geometry_type: { value: "mesh" } } } }]);
let base: any = tablesToJson(attributeTablesOf(d.reader, ROOT));
const before = await mem();
const P = (n + 1) * (n + 1), pid = (i: number, j: number) => i * (n + 1) + j;
let pos: number[] = new Array(P * 3);
for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = pid(i, j); pos[3 * p] = j * 1e4; pos[3 * p + 1] = i * 1e4; pos[3 * p + 2] = 0; }
let edgeP: number[] = [], ek: Map<number, number> | null = new Map();
const edgeOf = (a: number, b: number) => { const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * (P + 1) + hi; let e = ek!.get(key); if (e === undefined) { e = edgeP.length / 2; ek!.set(key, e); edgeP.push(lo, hi); } return e; };
let cP: number[] = [], cNext: number[] = [], cEdge: number[] = [], fC: number[] = [];
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
  const ring = [pid(i, j), pid(i, j + 1), pid(i + 1, j + 1), pid(i + 1, j)], first = cP.length; fC.push(first);
  ring.forEach((p, k) => { const q = ring[(k + 1) % 4]; cP.push(p); cNext.push(first + (k + 1) % 4); cEdge.push(edgeOf(p, q)); });
}
const fill = (dom: string, rows: number, truth: Record<string, number[]>) => {
  const t = base[dom]; const cols: any = {};
  for (const [name, c] of Object.entries<any>(t.columns)) cols[name] = { tuple_size: c.tuple_size, values: truth[name] ?? new Array(rows * c.tuple_size).fill(0) };
  base[dom] = { rows, dead: [], columns: cols };
};
const E = edgeP.length / 2, C = cP.length, F = fC.length;
fill("point", P, { position: pos }); fill("edge", E, { point: edgeP }); fill("corner", C, { point: cP, next: cNext, edge: cEdge }); fill("face", F, { corner: fC });
api.runGesture([{ name: "mesh.replace_all", args: { asset: ROOT, tables: base } }]);
base = null; pos = edgeP = cP = cNext = cEdge = fC = [] as any; ek = null;
const rows: [string, number][] = [];
let last = before;
const step = async (label: string) => { const now = await mem(); rows.push([label, now - last]); last = now; };
await step("表加这一步的撤销记录");
d.clearHistory();
await step("清掉撤销历史之后的变化");
// 历史清掉看纯的表：没有现成的口就不清，单列出来
for (const [dom, cnt] of [["point", P], ["edge", E], ["corner", C], ["face", F]] as const) for (let r = 0; r < cnt; r += Math.max(1, Math.floor(cnt / 7))) d.reader.referrers(ROOT, dom, r, () => {});
await step("元婴的反查（点、边、角、面各问过）");
const tm = finalTriMeshOf(d, ROOT); if (typeof tm === "string" || !tm) throw new Error("tri " + tm);
await step("三角形的缓存");
const st = snapTargetsOf(d).get(ROOT); if (!st || typeof st === "string") throw new Error("snap " + st);
await step("吸附对象");
const dg = displayGeometriesOf(d).get(ROOT); if (!dg || typeof dg === "string") throw new Error("display " + dg);
await step("交给显示的三角形和线");
console.log(`${n}×${n}：面 ${F}，角 ${C}，边 ${E}，点 ${P}`);
let total = 0;
for (const [label, bytes] of rows) { total += bytes; console.log(`${label.padEnd(24, "　")} ${(bytes / 1048576).toFixed(1).padStart(7)} MB  ${(bytes / F).toFixed(0).padStart(6)} 字节/面`); }
console.log(`合计 ${(total / 1048576).toFixed(1)} MB  ${(total / F).toFixed(0)} 字节/面`);
console.log("JSON " + JSON.stringify({ F, rows }));
void tm; void st; void dg;
