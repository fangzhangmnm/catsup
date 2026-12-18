// experiments/20261218-yuanying-5-whole-step/drag-loop.ts —— 拖动的循环分段量：一步开着，每帧 = 退回到手势开头、重跑一条开着的命令（写同一批行）、发布一帧；最后落定。
// created 2026-12-18 by Claude Fable 5.2（元婴返工工单第 5 刀的验收；数和读法 = 工单第十六节）。
// 跑法：node --expose-gc experiments/20261218-yuanying-5-whole-step/drag-loop.ts            量现在这棵树
//       node --expose-gc experiments/20261218-yuanying-5-whole-step/drag-loop.ts <别的一棵树的根>   量另一份（比如 git archive <提交> src | tar -x -C <临时目录> 导出来的）
import { fileURLToPath } from "node:url";
const root = process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
const U = await import(root + "/src/document-model/undo/index.ts");
const now = () => performance.now(), gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
const f = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(0)).padStart(6);
const N = 1_000_000, W = 3;
const wp = new U.Workpiece({ quotaBytes: 64e6 }), a = new U.Arrays(wp, "a");
a.loadTable("t", N, [{ spec: { name: "p", type: "generic_float", tuple_size: W }, data: new Float64Array(N * W) }]);
const table = new U.CommandTable();
let tAsk = 0;
const gs = new U.Gestures(wp, table, null, (step: { changedSinceMark(): unknown }) => { const t0 = now(); step.changedSinceMark(); tAsk = now() - t0; });
const ascending = (k: number) => { const r = new Int32Array(k); for (let i = 0; i < k; i++) r[i] = Math.floor(i * (N / k)); return r; };
const shuffled = (k: number) => { const r = ascending(k); for (let i = k - 1; i > 0; i--) { const j = Math.floor(((i * 2654435761) >>> 0) / 4294967296 * (i + 1)); const x = r[i]; r[i] = r[j]; r[j] = x; } return r; };
let v = 0;
function drag(kind: "setRow" | "writable", rows: Int32Array, frames: number) {
  const g = gs.begin({ label: "m" }) as any;
  const med = (xs: number[]) => xs.slice().sort((x, y) => x - y)[xs.length >> 1];
  const back: number[] = [], write: number[] = [], ask: number[] = [], rest: number[] = [], flush: number[] = [], frame: number[] = [];
  for (let fr = 0; fr < frames; fr++) {
    v++;
    const one = new Float64Array(W).fill(v);
    let w = 0;
    const t0 = now(); g.backTo(0); const t1 = now();
    g.runOpen((_w: unknown, pass: unknown) => {
      const s = a.open(pass), col = s.table("t")!.column("p");
      const t = now();
      if (kind === "setRow") for (let i = 0; i < rows.length; i++) col.setRow(rows[i], one);
      else { const d = col.writable() as Float64Array, x = one[0]; for (let i = 0; i < rows.length; i++) { const o = rows[i] * W; d[o] = x; d[o + 1] = x; d[o + 2] = x; } }
      w = now() - t;
      s.close(true);
      return null;
    });
    const t2 = now(); g.flush(); const t3 = now();
    if (fr >= 3) { back.push(t1 - t0); write.push(w); ask.push(tAsk); rest.push(t2 - t1 - w - tAsk); flush.push(t3 - t2); frame.push(t3 - t0); }
  }
  const tc = now(); g.commit(); const commit = now() - tc;
  return `${f(med(back))} ${f(med(write))} ${f(med(ask))} ${f(med(rest))} ${f(med(flush))} ${f(med(frame))}   落定 ${f(commit)}`;
}
console.log("每帧的中位数（毫秒）                 退回     写   问记号 命令别的  发布   一帧");
for (const [what, rows] of [["全部行，连着", ascending(N)], ["全部行，打乱", shuffled(N)], ["10 万行，连着", ascending(100_000)], ["1 万行，连着", ascending(10_000)]] as const)
  for (const k of ["setRow", "writable"] as const) { gc(); console.log(`${(what + " · " + k).padEnd(24)} ${drag(k, rows, 15)}`); }
