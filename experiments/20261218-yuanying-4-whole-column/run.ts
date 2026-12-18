// experiments/20261218-yuanying-4-whole-column/run.ts —— 元婴返工工单第 4 刀：整列抄和比那一条路（writable）和逐格那一条（第 3 刀）、第九节的丙放在一张表里量。
// created 2026-12-18 by Claude Opus 5.5（从第 3 刀的 run.ts 抄来，加了 whole）。跑法：node --expose-gc experiments/20261218-yuanying-4-whole-column/run.ts
// whole = writable() 当场整列抄一份 → 原生地写 → 关的时候整列比、变了的进三本账；「写的那一段」只算原生写，「整条命令」含抄、比、记账。
// 经撤销库（Workpiece + Arrays + Gestures.runOpen），100 万行、位置那一列（一格 3 个小数），每种量 5 遍取最快的一遍；每遍一个新的一步（三本账都是空的，第一次碰到每行都要抄旧值）。
// 对照第九节同一张表：不记账的原生写、丁（干净的，三本账）、甲（现在的库：一批交 set、一格一格交 set）。
// 丁在这里重写了一份（照 experiments/20261218-yuanying-1-measure/per-row-note.mjs 的 Book），但每一遍开新的三本账：那个脚本的「第一次」量 5 遍取最快，
//   后几遍的账是上一遍长大了的数组（fresh() 只把号加一、n 清零），没算账的数组从 8 行长到 100 万行的那几次分配和抄；把手每一步的账是新的（落定时就是记录），所以这里照新开的比。
import * as U from "../../src/document-model/undo/index.ts";

const now = () => performance.now(), gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
const ms = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(0)) + " ms";
const N = 1_000_000, W = 3;
const wp = new U.Workpiece({ quotaBytes: 4e9 }), a = new U.Arrays(wp, "a");
a.loadTable("t", N, [{ spec: { name: "p", type: "generic_float", tuple_size: W }, data: new Float64Array(N * W) }]);
const table = new U.CommandTable<null>();
let pending: ((pass: U.WritePass) => void) | null = null;
table.define("raw", { run(_w, pass) { pending!(pass); return null; } });
const gs = new U.Gestures(wp, table, null);
const t = a.table("t")!;
const shuffled = (k: number): Int32Array => { const r = new Int32Array(k); for (let i = 0; i < k; i++) r[i] = Math.floor(i * (N / k)); for (let i = k - 1; i > 0; i--) { const j = Math.floor(((i * 2654435761) >>> 0) / 4294967296 * (i + 1)); const x = r[i]; r[i] = r[j]; r[j] = x; } return r; };
const ascending = (k: number): Int32Array => { const r = new Int32Array(k); for (let i = 0; i < k; i++) r[i] = Math.floor(i * (N / k)); return r; };

/** 丁：干净的逐格记账（三本账，每遍新开）。 */
class Book {
  stamp: Int32Array; id: number; n = 0; rows = new Int32Array(8); vals = new Float64Array(8 * W);
  constructor(stamp: Int32Array, id: number) { this.stamp = stamp; this.id = id; }
  note(col: Float64Array, r: number): void {
    if (this.stamp[r] === this.id) return;
    this.stamp[r] = this.id;
    if (this.n === this.rows.length) { const m = this.n * 2, x = new Int32Array(m); x.set(this.rows); this.rows = x; const y = new Float64Array(m * W); y.set(this.vals); this.vals = y; }
    const i = this.n++; this.rows[i] = r;
    for (let j = 0; j < W; j++) this.vals[i * W + j] = col[r * W + j];
  }
}
const cleanCol = new Float64Array(N * W), cleanStamps = [new Int32Array(N), new Int32Array(N), new Int32Array(N)];
let cleanId = 0;
function cleanOnce(rows: Int32Array): number {
  cleanId++;
  const B = cleanStamps.map((st) => new Book(st, cleanId));
  const t1 = now();
  for (let i = 0; i < rows.length; i++) { const r = rows[i]; B[0].note(cleanCol, r); B[1].note(cleanCol, r); B[2].note(cleanCol, r); const o = r * W; cleanCol[o] = 1; cleanCol[o + 1] = 1; cleanCol[o + 2] = 1; }
  return now() - t1;
}

/** 一遍 = 开一步、跑一下、量里面写的那一段、取消（每遍账都是空的）。交回写的那一段花了多少（和整条命令花了多少）。 */
function once(kind: "whole" | "handle" | "handleSet" | "setBatch" | "setOne" | "native", rows: Int32Array): { inner: number; whole: number } {
  const g = gs.begin({ label: "m" });
  let inner = 0;
  const vals = new Float64Array(rows.length * W).fill(1), one = new Float64Array(W).fill(2);
  const t0 = now();
  if (kind === "whole") {
    g.runOpen((_w, pass) => {
      const s = a.open(pass), d = s.table("t")!.column("p").writable();
      const t1 = now();
      for (let i = 0; i < rows.length; i++) { const o = rows[i] * W; d[o] = 1; d[o + 1] = 1; d[o + 2] = 1; }
      inner = now() - t1;
      s.close(true);
      return null;
    });
  } else if (kind === "handle" || kind === "handleSet") {
    g.runOpen((_w, pass) => {
      const s = a.open(pass), c = s.table("t")!.column("p");
      const t1 = now();
      if (kind === "handle") for (let i = 0; i < rows.length; i++) c.setRow(rows[i], one);
      else for (let i = 0; i < rows.length; i++) { const r = rows[i]; c.set(r, 1, 0); c.set(r, 1, 1); c.set(r, 1, 2); }
      inner = now() - t1;
      s.close(true);
      return null;
    });
  } else {
    pending = (pass) => {
      const t1 = now();
      if (kind === "setBatch") t.set(pass, "p", rows, vals);
      else if (kind === "setOne") { const r1 = new Int32Array(1); for (let i = 0; i < rows.length; i++) { r1[0] = rows[i]; t.set(pass, "p", r1, one); } }
      else { const d = t.column("p") as unknown as Float64Array; for (let i = 0; i < rows.length; i++) { const o = rows[i] * W; d[o] = 1; d[o + 1] = 1; d[o + 2] = 1; } }
      inner = now() - t1;
    };
    g.run({ name: "raw" });
  }
  const whole = now() - t0;
  g.cancel();
  return { inner, whole };
}
function best(kind: Parameters<typeof once>[0] | "clean", rows: Int32Array): { inner: number; whole: number } {
  let b = { inner: Infinity, whole: Infinity };
  for (let i = 0; i < 5; i++) { gc(); const r = kind === "clean" ? { inner: cleanOnce(rows), whole: NaN } : once(kind, rows); if (r.inner < b.inner) b = r; }
  return b;
}
const LABEL = { whole: "整列 writable（抄、原生写、关时比）", clean: "丁：干净的逐格记账（三本账，新开）", native: "不记账的原生写（下限；只为对照，绕过了表）", handle: "把手 setRow（逐格记账，三本账）", handleSet: "把手 set 一格一个数（一行三下）", setBatch: "现在的库 set 一批（甲）", setOne: "现在的库 set 一格一格（甲）" } as const;
console.log(`撤销库 · ${N} 行 · 一格 ${W} 个小数 · 每种 5 遍取最快 · 单位毫秒（写的那一段 / 整条命令）`);
for (const [what, rows] of [["全部行，行号连着", ascending(N)], ["全部行，行号打乱", shuffled(N)], ["改 1 万行", ascending(10_000)]] as const) {
  console.log(`\n${what}`);
  for (const k of ["native", "clean", "whole", "handle", "setBatch", "setOne"] as const) {
    if (k === "setBatch" && what.includes("打乱")) { console.log(`  ${LABEL[k].padEnd(28)}  （行号不是递增的，一批交 = 一行一行走，同下一行；不量）`); continue; }
    const r = best(k, rows);
    console.log(`  ${LABEL[k].padEnd(28)}  ${ms(r.inner).padStart(9)} / ${Number.isNaN(r.whole) ? "        —" : ms(r.whole).padStart(9)}`);
  }
}
