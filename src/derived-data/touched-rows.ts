// src/derived-data/touched-rows.ts —— 两份「可能动过的行」并成一份（行级的账；BRep 工单第 23 刀）。
// created 2026-12-22 by Claude Code。约定同元婴的账：升序、不重；null = 说不出是哪几行，整列重看。

/** 两份并成一份：有一份是 null = null。交回的可能就是其中一份，不许改它。 */
export function unionRows(a: Int32Array | null, b: Int32Array | null): Int32Array | null {
  if (a === null || b === null) return null;
  if (!a.length) return b;
  if (!b.length) return a;
  const out = new Int32Array(a.length + b.length);
  let i = 0, j = 0, n = 0;
  while (i < a.length || j < b.length) {
    const x = j >= b.length || (i < a.length && a[i] <= b[j]) ? a[i++] : b[j++];
    if (n === 0 || out[n - 1] !== x) out[n++] = x;
  }
  return n === out.length ? out : out.slice(0, n);
}
