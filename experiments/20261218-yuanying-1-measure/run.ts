// experiments/20261218-yuanying-1-measure/run.ts —— 元婴返工工单第 1 刀：量（user 12-18 点名的查性能）。
// created 2026-12-18 by Claude Opus 5.5。不进常驻测试；数打在对话里、记进工单第七节。
// 跑法：node --expose-gc experiments/20261218-yuanying-1-measure/run.ts [甲|乙|丙 …]（不写 = 三段都跑）
// 甲 = 撤销库的表上（不经文档）：原生数组的写 / touch 视图上的写 / set 一批 / set 一格一格；第一次写（要记账）和同一步里再写（已经记过）分开量。
// 乙 = 产品的文档上经 APIRegistry：过一次命令的门（一条只挪一个点的 mesh.move_points），整个物体挤出、倒角、拖着挪点的一帧；
//      写的面（表的 set / addRows / removeRows / touch）被包一层计时，报写了几次、几格、花在里面的占多少。
// 丙 = 账的内存：一步里 n 条命令写同一批 k 格，落定之前临时的账、落定之后的记录各多大。
import * as U from "../../src/document-model/undo/index.ts";
import { APIRegistry } from "../../src/systems/api/registry.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";
import { attributeTablesOf, tablesToJson, type AttributeTablesJson } from "../../src/utilities/attribute-tables/index.ts";

const gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
const now = () => performance.now();
const ms = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(0)) + " ms";
const ns = (x: number) => x.toFixed(1) + " ns";
const MB = (b: number) => (b / 1048576).toFixed(1) + " MB";
const want = new Set(process.argv.slice(2));
const on = (k: string) => !want.size || want.has(k);
/** 最好的那一次（跑 reps 次，前一次热身）。 */
function best(reps: number, f: () => void): number { let b = Infinity; for (let i = 0; i < reps; i++) { gc(); const t = now(); f(); b = Math.min(b, now() - t); } return b; }

// —— 甲：表上的四种写 ——
function partA(): void {
  const N = 1_000_000, W = 3;
  console.log(`\n甲　撤销库的表上（${N} 行、一格 3 个小数，像点的 position）。数 = 最好的一次；每格 = 除以行数`);
  for (const k of [N, 10_000]) {
    const rows = new Int32Array(k); for (let i = 0; i < k; i++) rows[i] = Math.floor(i * (N / k));
    const vals = new Float64Array(k * W); for (let i = 0; i < vals.length; i++) vals[i] = i * 0.5;
    const fresh = () => { const wp = new U.Workpiece(), a = new U.Arrays(wp, "a"); a.loadTable("t", N, [{ spec: { name: "p", type: "generic_float", tuple_size: 3 }, data: new Float64Array(N * W) }]); return { wp, a, t: a.table("t")! }; };
    const row = (name: string, first: number, again: number) => console.log(`  ${name.padEnd(22)} 第一次 ${ms(first).padStart(9)}（每行 ${ns(first * 1e6 / k).padStart(8)}）　同一步再写 ${ms(again).padStart(9)}（每行 ${ns(again * 1e6 / k).padStart(8)}）`);
    console.log(` 写 ${k} 行：`);
    // 原生数组
    { const d = new Float64Array(N * W); const f = () => { for (let i = 0; i < k; i++) { const r = rows[i] * 3; d[r] = vals[3 * i]; d[r + 1] = vals[3 * i + 1]; d[r + 2] = vals[3 * i + 2]; } }; const x = best(5, f); row("原生数组", x, x); }
    // touch 视图
    { let first = Infinity, again = Infinity;
      for (let rep = 0; rep < 4; rep++) { const { wp, t } = fresh(); const s = wp.begin(); gc();
        let t0 = now(); { const v = t.touch(s.pass, "p", rows), d = v.data; for (let i = 0; i < k; i++) { const r = rows[i] * 3; d[r] = vals[3 * i]; d[r + 1] = vals[3 * i + 1]; d[r + 2] = vals[3 * i + 2]; } } first = Math.min(first, now() - t0);
        t0 = now(); { const v = t.touch(s.pass, "p", rows), d = v.data; for (let i = 0; i < k; i++) { const r = rows[i] * 3; d[r] = vals[3 * i] + 1; d[r + 1] = vals[3 * i + 1]; d[r + 2] = vals[3 * i + 2]; } } again = Math.min(again, now() - t0);
        s.cancel(); }
      row("touch 视图（含声明）", first, again); }
    // set 一批
    { let first = Infinity, again = Infinity;
      for (let rep = 0; rep < 4; rep++) { const { wp, t } = fresh(); const s = wp.begin(); gc();
        let t0 = now(); t.set(s.pass, "p", rows, vals); first = Math.min(first, now() - t0);
        t0 = now(); t.set(s.pass, "p", rows, vals); again = Math.min(again, now() - t0);
        s.cancel(); }
      row("set 一批", first, again); }
    // set 一格一格
    { let first = Infinity, again = Infinity; const one = new Int32Array(1), v3 = new Float64Array(3);
      for (let rep = 0; rep < 2; rep++) { const { wp, t } = fresh(); const s = wp.begin(); gc();
        let t0 = now(); for (let i = 0; i < k; i++) { one[0] = rows[i]; v3[0] = vals[3 * i]; v3[1] = vals[3 * i + 1]; v3[2] = vals[3 * i + 2]; t.set(s.pass, "p", one, v3); } first = Math.min(first, now() - t0);
        t0 = now(); for (let i = 0; i < k; i++) { one[0] = rows[i]; t.set(s.pass, "p", one, v3); } again = Math.min(again, now() - t0);
        s.cancel(); }
      row("set 一格一格", first, again); }
    // 落定（照账封记录）
    { const { wp, t } = fresh(); const s = wp.begin(); t.set(s.pass, "p", rows, vals); gc(); const t0 = now(); s.commit(); console.log(`  ${"落定（set 一批之后）".padEnd(22)} ${ms(now() - t0)}`); }
  }
}

// —— 产品的文档和一张 n×n 的格子 ——
const ROOT = "00000000-0000-4000-8000-0000000000aa";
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

// —— 写的面包一层计时 ——
interface Meter { calls: Record<string, number>; cells: number; t: number }
const meter: Meter = { calls: {}, cells: 0, t: 0 };
let depth = 0;
function wrapWriteSurface(): void {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "probe"); a.loadTable("t", 1, [{ spec: { name: "p", type: "generic_float" }, data: [0] }]);
  const proto = Object.getPrototypeOf(a.table("t")!) as Record<string, (...x: unknown[]) => unknown>;
  for (const m of ["set", "addRows", "removeRows", "touch", "addColumn", "removeColumn"]) {
    const orig = proto[m];
    proto[m] = function (this: unknown, ...args: unknown[]) {
      meter.calls[m] = (meter.calls[m] ?? 0) + 1;
      if (m === "set") meter.cells += (args[2] as ArrayLike<number>).length;
      if (depth) return orig.apply(this, args);
      depth++; const t0 = now();
      try { return orig.apply(this, args); } finally { meter.t += now() - t0; depth--; }
    };
  }
}
function metered(f: () => void): { total: number; inWrite: number; calls: Record<string, number>; cells: number } {
  meter.calls = {}; meter.cells = 0; meter.t = 0; gc();
  const t0 = now(); f(); const total = now() - t0;
  return { total, inWrite: meter.t, calls: { ...meter.calls }, cells: meter.cells };
}
const sayM = (name: string, r: ReturnType<typeof metered>, extra = "") =>
  console.log(`  ${name.padEnd(30)} ${ms(r.total).padStart(9)}　写的面 ${ms(r.inWrite).padStart(8)}（${(100 * r.inWrite / r.total).toFixed(0).padStart(2)}%）　${Object.entries(r.calls).map(([k, v]) => `${k}×${v}`).join(" ")}　set 的格 ${r.cells}${extra}`);
const range = (k: number) => Array.from({ length: k }, (_, i) => i);
const translate = (dz: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, dz];

function partB(): void {
  wrapWriteSurface();
  console.log(`\n乙　产品的文档上经 APIRegistry（一张 n×n 的四边形格子；写的面 = 表的 set / addRows / removeRows / touch）`);
  for (const n of [100, 300]) {
    const t0 = now(); const g = gridDoc(n); const built = now() - t0;
    console.log(` 格子 ${n}×${n}：${g.points} 点、${g.edges} 边、${g.faces} 面（建 ${ms(built)}）`);
    // 过一次命令的门：一个手势里 1000 条，每条挪一个点
    { const gs = g.api.beginGesture("measure"), K = 1000;
      const r = metered(() => { for (let i = 0; i < K; i++) gs.appendCommand("mesh.move_points", { asset: ROOT, points: [i % g.points], new_positions: [0, 0, i * 1e-6] }); });
      const c0 = now(); gs.commit(); const cm = now() - c0;
      sayM(`过门 ×${K}（各挪 1 点）`, r, `　每条 ${ms(r.total / K)}；落定 ${ms(cm)}`); }
    // 拖着挪点的一帧：退回记号、重跑 transform_points（全部点 / 一成的点）
    for (const share of [1, 0.1]) {
      const pts = range(Math.floor(g.points * share)), gs = g.api.beginGesture("measure"), m = gs.insertMark();
      gs.appendCommand("mesh.transform_points", { asset: ROOT, points: pts, matrix: translate(0) });
      let worst: ReturnType<typeof metered> | null = null, sum = 0; const F = 10;
      for (let f = 1; f <= F; f++) { const r = metered(() => { gs.rollbackToMark(m); gs.appendCommand("mesh.transform_points", { asset: ROOT, points: pts, matrix: translate(f * 1e-3) }); gs.publishFrame(); }); sum += r.total; if (!worst || r.total > worst.total) worst = r; }
      gs.cancel();
      sayM(`拖着挪 ${share === 1 ? "全部" : "一成的"}点 一帧（最慢）`, worst!, `　${F} 帧平均 ${ms(sum / F)}`);
    }
    // 整个物体挤出（全部面，往上 1 cm）
    { const r = metered(() => g.api.runGesture([{ name: "mesh.extrude_region", args: { asset: ROOT, faces: range(g.faces), offset: [0, 0, 0.01] } }])); sayM("整个物体挤出", r); g.d.undo(); }
    // 倒角：一成的边
    { const es = range(g.edges).filter((e) => e % 10 === 0); const r = metered(() => g.api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: es, width: 0.002 } }])); sayM(`倒角 ${es.length} 条边`, r); g.d.undo(); }
  }
}

// —— 丙：账的内存 ——
function cellsInBooks(a: U.Arrays): { segs: number; segCells: number; step: number; pub: number } {
  const x = a as unknown as { _segs: { cells: Map<unknown, { n: number }> }[]; _step: { cells: Map<unknown, { n: number }> }; _pub: { cells: Map<unknown, { n: number }> } };
  const sum = (b: { cells: Map<unknown, { n: number }> }) => [...b.cells.values()].reduce((s, c) => s + c.n, 0);
  return { segs: x._segs.length, segCells: x._segs.reduce((s, b) => s + sum(b), 0), step: sum(x._step), pub: sum(x._pub) };
}
function partC(): void {
  const N = 100_000, k = 10_000;
  console.log(`\n丙　账的内存（表 ${N} 行，每次写同一批 ${k} 行的 position）`);
  for (const n of [1, 10, 100, 1000]) {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a"); a.loadTable("t", N, [{ spec: { name: "p", type: "generic_float", tuple_size: 3 }, data: new Float64Array(N * 3) }]);
    const t = a.table("t")!, rows = new Int32Array(k); for (let i = 0; i < k; i++) rows[i] = i * 10;
    const vals = new Float64Array(k * 3);
    gc(); const h0 = process.memoryUsage(); const s = wp.begin();
    for (let i = 0; i < n; i++) { s.mark(); vals.fill(i + 1); t.set(s.pass, "p", rows, vals); }
    const books = cellsInBooks(a); gc(); const h1 = process.memoryUsage();
    s.commit(); const rec = wp.history.usageBytes();
    const grow = h1.heapUsed + h1.arrayBuffers - h0.heapUsed - h0.arrayBuffers;
    console.log(`  n = ${String(n).padStart(4)}：落定之前 记号的账 ${books.segs} 本、共记 ${books.segCells} 行；这一步开头的账 ${books.step} 行；内存涨 ${MB(grow)}　落定之后的记录 ${MB(rec)}`);
  }
  // 同一件事经文档：一个手势里 n 条 mesh.move_points 写同一批点
  const g = gridDoc(100), pts = range(1000);
  for (const n of [1, 10, 100]) {
    gc(); const h0 = process.memoryUsage();
    const gs = g.api.beginGesture("measure");
    for (let i = 0; i < n; i++) gs.appendCommand("mesh.move_points", { asset: ROOT, points: pts, new_positions: pts.flatMap((p) => [0, 0, (i + 1) * 1e-4]) });
    gc(); const h1 = process.memoryUsage(); gs.commit(); gc(); const h2 = process.memoryUsage();
    const d = (h: NodeJS.MemoryUsage) => h.heapUsed + h.arrayBuffers - h0.heapUsed - h0.arrayBuffers;
    console.log(`  经文档 n = ${String(n).padStart(3)} 条（各挪同一批 1000 点）：落定之前内存涨 ${MB(d(h1))}　落定之后留着 ${MB(d(h2))}`);
  }
}

if (on("甲")) partA();
if (on("乙")) partB();
if (on("丙")) partC();
