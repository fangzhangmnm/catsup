// experiments/20261218-yuanying-5-whole-step/whole-step.ts —— 一整步的开销分段量：写、每条命令之后问一次「最近一个记号以来变了什么」、命令别的（过门、关、立记号）、发布一帧、落定。
// created 2026-12-18 by Claude Fable 5.2（元婴返工工单第 5 刀的验收；数和读法 = 工单第十六节）。
// 跑法：node --expose-gc experiments/20261218-yuanying-5-whole-step/whole-step.ts            量现在这棵树
//       node --expose-gc experiments/20261218-yuanying-5-whole-step/whole-step.ts <别的一棵树的根>   量另一份（比如 git archive <提交> src | tar -x -C <临时目录> 导出来的）
import { fileURLToPath } from "node:url";
const root = process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
const U = await import(root + "/src/document-model/undo/index.ts");
const now = () => performance.now(), gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
const f = (x: number) => (x < 10 ? x.toFixed(1) : x.toFixed(0)).padStart(6);
const N = 1_000_000, W = 3;
const wp = new U.Workpiece({ quotaBytes: 64e6 }), a = new U.Arrays(wp, "a");
a.loadTable("t", N, [{ spec: { name: "p", type: "generic_float", tuple_size: W }, data: new Float64Array(N * W) }]);
const table = new U.CommandTable();
let tAsk = 0;
const gs = new U.Gestures(wp, table, null, (step: { changedSinceMark(): unknown }) => { const t0 = now(); step.changedSinceMark(); tAsk = now() - t0; });
const ascending = (k: number) => { const r = new Int32Array(k); for (let i = 0; i < k; i++) r[i] = Math.floor(i * (N / k)); return r; };
const shuffled = (k: number) => { const r = ascending(k); for (let i = k - 1; i > 0; i--) { const j = Math.floor(((i * 2654435761) >>> 0) / 4294967296 * (i + 1)); const x = r[i]; r[i] = r[j]; r[j] = x; } return r; };
let v = 0;
function once(kind: "setRow" | "writable", rows: Int32Array, commands: number) {
  v++;
  const g = gs.begin({ label: "m" }) as any;
  let write = 0, cmd = 0, ask = 0;
  const t0 = now();
  for (let c = 0; c < commands; c++) {
    const one = new Float64Array(W).fill(v * 10 + c);
    const tc = now();
    g.runOpen((_w: unknown, pass: unknown) => {
      const s = a.open(pass), col = s.table("t")!.column("p");
      const t1 = now();
      if (kind === "setRow") for (let i = 0; i < rows.length; i++) col.setRow(rows[i], one);
      else { const d = col.writable() as Float64Array, x = one[0]; for (let i = 0; i < rows.length; i++) { const o = rows[i] * W; d[o] = x; d[o + 1] = x; d[o + 2] = x; } }
      write += now() - t1;
      s.close(true);
      return null;
    });
    cmd += now() - tc; ask += tAsk;
  }
  const t2 = now(); g.flush(); const t3 = now(); g.commit(); const t4 = now();
  return { write, ask, rest: cmd - write - ask, flush: t3 - t2, commit: t4 - t3, total: t4 - t0 };
}
function best(kind: "setRow" | "writable", rows: Int32Array, commands: number) {
  let b: ReturnType<typeof once> | null = null;
  for (let i = 0; i < 5; i++) { gc(); const r = once(kind, rows, commands); if (!b || r.total < b.total) b = r; }
  return b!;
}
console.log("                                        写     问记号   命令别的   发布    落定    整步   （毫秒，5 遍取整步最快）");
for (const [what, rows, commands] of [["全部行，连着，1 条命令", ascending(N), 1], ["全部行，打乱，1 条命令", shuffled(N), 1], ["改 1 万行，1 条命令", ascending(10_000), 1], ["改 1 万行，同一批，100 条命令", ascending(10_000), 100]] as const) {
  for (const k of ["setRow", "writable"] as const) {
    const r = best(k, rows, commands);
    console.log(`${(what + " · " + k).padEnd(34)} ${f(r.write)} ${f(r.ask)} ${f(r.rest)} ${f(r.flush)} ${f(r.commit)} ${f(r.total)}`);
  }
}
