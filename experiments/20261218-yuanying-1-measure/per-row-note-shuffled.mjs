// experiments/20261218-yuanying-1-measure/per-row-note-shuffled.mjs —— 元婴返工工单第九节：量「写一行之前先调一个函数说这一行，再原生地写」的干净版本（note-shuffled：行号打乱）。
// created 2026-12-18 by Claude Fable 5.2。记账的做法照撤销库（每本账一排号、第一次见到抄旧值），不经撤销库。跑法：node --expose-gc 这个文件
// 「要写哪一行之前先调用一个函数说这一行，再原生地写」：记账的做法照撤销库（每本账一排号，第一次见到这一格就抄旧值）。量 3 本账和 1 本账。
const now = () => performance.now(), gc = globalThis.gc ?? (() => {});
const best = (reps, f) => { let b = Infinity; for (let i = 0; i < reps; i++) { gc(); const t = now(); f(); b = Math.min(b, now() - t); } return b; };
const ms = (x) => (x < 10 ? x.toFixed(2) : x.toFixed(0)) + " ms";
class Book {
  constructor(N, W) { this.W = W; this.stamp = new Int32Array(N); this.id = 1; this.n = 0; this.rows = new Int32Array(8); this.vals = new Float64Array(8 * W); }
  fresh() { this.id++; this.n = 0; }
  note(col, r) {
    if (this.stamp[r] === this.id) return;
    this.stamp[r] = this.id;
    if (this.n === this.rows.length) { const m = this.n * 2, a = new Int32Array(m); a.set(this.rows); this.rows = a; const b = new Float64Array(m * this.W); b.set(this.vals); this.vals = b; }
    const i = this.n++, W = this.W; this.rows[i] = r;
    for (let j = 0; j < W; j++) this.vals[i * W + j] = col[r * W + j];
  }
}
const N = 1_000_000, W = 3, col = new Float64Array(N * W);
for (const books of [3, 1]) {
  const B = Array.from({ length: books }, () => new Book(N, W));
  const note = books === 3 ? (r) => { B[0].note(col, r); B[1].note(col, r); B[2].note(col, r); } : (r) => { B[0].note(col, r); };
  console.log(`\n${books} 本账 · ${N} 行 · 一格 3 个小数`);
  for (const k of [N, 100_000]) {
    const rows = new Int32Array(k); for (let i = 0; i < k; i++) rows[i] = Math.floor(i * (N / k)); let s = 12345; for (let i = k - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); const t = rows[i]; rows[i] = rows[j]; rows[j] = t; }
    const write = () => { for (let i = 0; i < k; i++) { const r = rows[i]; note(r); const o = r * W; col[o] += 1; col[o + 1] += 1; col[o + 2] += 1; } };
    const first = best(5, () => { for (const b of B) b.fresh(); write(); });
    const again = best(5, write);
    console.log(`  改 ${String(k).padStart(8)} 行：第一次 ${ms(first).padStart(8)}（每行 ${(first * 1e6 / k).toFixed(0)} ns）　同一段里再写 ${ms(again).padStart(8)}（每行 ${(again * 1e6 / k).toFixed(0)} ns）`);
  }
}
