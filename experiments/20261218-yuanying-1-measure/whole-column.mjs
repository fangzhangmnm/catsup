// experiments/20261218-yuanying-1-measure/whole-column.mjs —— 元婴返工工单第九节：量「写之前整列抄一份、原生地写、关的时候比」。
// created 2026-12-18 by Claude Fable 5.2（user：「靠自律，全靠自律，这个的性能测过吗？」）。跑法：node --expose-gc experiments/20261218-yuanying-1-measure/whole-column.mjs
// 整列先抄一份、原生地写、关的时候比出改了哪些格（记成稀疏的行号 + 旧值）。只量撤销这一层要做的事。
const now = () => performance.now(), gc = globalThis.gc ?? (() => {});
const best = (reps, f) => { let b = Infinity; for (let i = 0; i < reps; i++) { gc(); const t = now(); f(); b = Math.min(b, now() - t); } return b; };
const ms = (x) => (x < 10 ? x.toFixed(2) : x.toFixed(0)) + " ms";
for (const N of [1_000_000, 10_000_000]) {
  for (const [name, W, make] of [["位置（一格 3 个小数）", 3, (n) => new Float64Array(n)], ["行号列（一格 1 个整数）", 1, (n) => new Int32Array(n)]]) {
    const col = make(N * W); for (let i = 0; i < col.length; i++) col[i] = i % 1000;
    console.log(`\n${N} 行 · ${name} · 这一列 ${(col.byteLength / 1048576).toFixed(0)} MB`);
    let snap;
    console.log("  整列抄一份            ", ms(best(5, () => { snap = col.slice(); })));
    for (const k of [N, 10_000, 100]) {
      const rows = new Int32Array(k); for (let i = 0; i < k; i++) rows[i] = Math.floor(i * (N / k));
      snap = col.slice();
      const tw = best(5, () => { for (let i = 0; i < k; i++) { const o = rows[i] * W; for (let j = 0; j < W; j++) col[o + j] = col[o + j] + 1; } });
      // 比：过一遍整列，把变了的行的行号和旧值收起来
      let changed = 0;
      const tc = best(5, () => {
        let cap = 1024, n = 0, rs = new Int32Array(cap), old = make(cap * W);
        for (let r = 0, o = 0; r < N; r++, o += W) {
          let diff = false; for (let j = 0; j < W; j++) if (col[o + j] !== snap[o + j]) { diff = true; break; }
          if (!diff) continue;
          if (n === cap) { cap *= 2; const a = new Int32Array(cap); a.set(rs); rs = a; const b = make(cap * W); b.set(old); old = b; }
          rs[n] = r; for (let j = 0; j < W; j++) old[n * W + j] = snap[o + j]; n++;
        }
        changed = n;
      });
      const tr = best(5, () => { col.set(snap); });
      console.log(`  改 ${String(k).padStart(8)} 行：原生地写 ${ms(tw).padStart(8)}　关的时候比 ${ms(tc).padStart(8)}（比出 ${changed} 行）　整列放回去（退回）${ms(tr).padStart(8)}`);
    }
  }
}
