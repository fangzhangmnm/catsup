// lib/dependency/graph.ts —— 依赖图：谁直接指着谁、各几次（大刀第十三刀（改）第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；读法和按次数记从第 1 段的 lib/expansion/graph.ts 搬来重排）。
// 它认识：一样东西、指着、次数。它只听比对的人交来的差，自己不留任何旧值、不读工件。
// 两个时刻：settled = 上一次发布时的样子；now() = settled 叠上比对的人现比的 pending()。读法只经这两个口拿得到（堵「悄悄问错时刻」）。
// 存：正着、反着两张按次数的表，一对东西一个数。次数减到零以下 = 抛「依赖图自己的错」。
// 比对的人坏着：两个时刻的读法都抛「先 rebuild()」。
// 自己坏了（11-23 4½ 第 2 条，Claude Opus 5.5）：补一次差、或者从头来过补到一半抛了 = 记在 broken 上、照旧往外抛；之后两个时刻的读法都抛，
//   再来的差不往补了一半的表上叠；听到两个 null、从头来过成功 = 清掉。
// 代价（指导意见）：一次发布随那一次的差的条数；uses / usedBy 随那一行的长度（排一次序）；closure 随走到的东西；now() 随这一步的差的条数。
import type { Guid } from "../asset-workpiece/index.ts";
import type { RefDelta, RefDiffer } from "./diff.ts";

export interface RefCount { readonly guid: Guid; readonly count: number }
export interface DepReads {
  /** 它直接指着谁、各几次（照 guid 排）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly RefCount[];
  /** 谁直接指着它、各几次（照 guid 排）。 */
  usedBy(guid: Guid): readonly RefCount[];
  /** 它用到的全部：一层一层走到底，不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 几样别的东西直接指着它（自己指自己不算）。 */
  userCount(guid: Guid): number;
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
type Rows = Map<Guid, Map<Guid, number>>;

function bump(m: Rows, a: Guid, b: Guid, d: number, who: string): void {
  let row = m.get(a);
  if (!row) { if (d < 0) throw new Error(`${who}: ${a} → ${b} would go below zero (a bug in the dependency graph)`); m.set(a, (row = new Map())); }
  const n = (row.get(b) ?? 0) + d;
  if (n < 0) throw new Error(`${who}: ${a} → ${b} would go below zero (a bug in the dependency graph)`);
  if (n) row.set(b, n); else { row.delete(b); if (!row.size) m.delete(a); }
}

/** 一个时刻的读法。row(g) = 正着 / 反着那一行现在的数（叠过的话叠完的）。 */
class Reads implements DepReads {
  readonly #fwd: (g: Guid) => ReadonlyMap<Guid, number> | undefined;
  readonly #rev: (g: Guid) => ReadonlyMap<Guid, number> | undefined;
  readonly #ok: () => void;
  constructor(fwd: (g: Guid) => ReadonlyMap<Guid, number> | undefined, rev: (g: Guid) => ReadonlyMap<Guid, number> | undefined, ok: () => void) { this.#fwd = fwd; this.#rev = rev; this.#ok = ok; }
  uses(guid: Guid): readonly RefCount[] { this.#ok(); return counts(this.#fwd(guid)); }
  usedBy(guid: Guid): readonly RefCount[] { this.#ok(); return counts(this.#rev(guid)); }
  closure(guid: Guid): readonly Guid[] {
    this.#ok();
    const seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
    while (stack.length) {
      const m = this.#fwd(stack.pop()!);
      if (m) for (const x of m.keys()) if (!seen.has(x)) { seen.add(x); out.push(x); stack.push(x); }
    }
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  userCount(guid: Guid): number { this.#ok(); const m = this.#rev(guid); return m ? m.size - (m.has(guid) ? 1 : 0) : 0; }
}
function counts(m: ReadonlyMap<Guid, number> | undefined): readonly RefCount[] {
  if (!m || !m.size) return EMPTY;
  const out: RefCount[] = [];
  for (const [guid, count] of m) out.push(Object.freeze({ guid, count }));
  return Object.freeze(out.sort((x, y) => byStr(x.guid, y.guid)));
}
/** 一行叠上这一刻的差（没差 = 原样那一行）。 */
function overlay(base: ReadonlyMap<Guid, number> | undefined, d: ReadonlyMap<Guid, number> | undefined, a: Guid): ReadonlyMap<Guid, number> | undefined {
  if (!d) return base;
  const m = new Map(base ?? []);
  for (const [b, n] of d) {
    const v = (m.get(b) ?? 0) + n;
    if (v < 0) throw new Error(`DependencyGraph.now(): ${a} → ${b} comes out below zero (a bug in the dependency graph)`);
    if (v) m.set(b, v); else m.delete(b);
  }
  return m.size ? m : undefined;
}

/** 依赖图。只在一处被喂：建的时候自己去听比对的人。 */
export class DependencyGraph {
  readonly #differ: RefDiffer;
  readonly #fwd: Rows = new Map();
  readonly #rev: Rows = new Map();
  /** 做完的：上一次发布时的样子。 */
  readonly settled: DepReads;
  #broken: { readonly error: unknown } | null = null;

  /** 自己去听比对的人。比对的人接上工件之前、之后建都行。 */
  constructor(differ: RefDiffer) {
    if (!differ || typeof differ.onDiff !== "function") throw new Error("DependencyGraph: give it a RefDiffer");
    this.#differ = differ;
    const ok = () => this.#ok();
    this.settled = Object.freeze(new Reads((g) => this.#fwd.get(g), (g) => this.#rev.get(g), ok));
    differ.onDiff((c, ds) => {
      if (c === null || ds === null) { this.#guard(() => this.#rebuild()); this.#broken = null; }
      else if (!this.#broken) this.#guard(() => this.#apply(ds));
    });
    if (differ.attached && !differ.broken) this.#rebuild();
  }

  /** 这张图自己补差补到一半抛了的那一个（null = 好的）。坏着时两个时刻的读法都抛；比对的人 rebuild() 之后好。 */
  get broken(): { readonly error: unknown } | null { return this.#broken; }

  /** 这一刻：做完的，叠上比对的人的 pending()。不改表。用完就扔。 */
  now(): DepReads {
    this.#ok();
    const ds = this.#differ.pending();
    if (!ds.length) return this.settled;
    const f: Rows = new Map(), r: Rows = new Map();
    const add = (m: Rows, a: Guid, b: Guid, d: number) => { let row = m.get(a); if (!row) m.set(a, (row = new Map())); row.set(b, (row.get(b) ?? 0) + d); };
    for (const x of ds) { add(f, x.user, x.target, x.d); add(r, x.target, x.user, x.d); }
    const cf = new Map<Guid, ReadonlyMap<Guid, number> | undefined>(), cr = new Map<Guid, ReadonlyMap<Guid, number> | undefined>();
    const row = (cache: typeof cf, base: Rows, d: Rows, g: Guid) => { if (!cache.has(g)) cache.set(g, overlay(base.get(g), d.get(g), g)); return cache.get(g); };
    return Object.freeze(new Reads((g) => row(cf, this.#fwd, f, g), (g) => row(cr, this.#rev, r, g), () => this.#ok()));
  }

  // ---- 里面 ----
  #ok(): void {
    const b = this.#differ.broken;
    if (b) throw new Error(`DependencyGraph: the RefDiffer is broken (call rebuild() on it first): ${String((b.error as Error)?.message ?? b.error)}`);
    const m = this.#broken;
    if (m) throw new Error(`DependencyGraph is broken (call rebuild() on the RefDiffer first): ${String((m.error as Error)?.message ?? m.error)}`);
  }
  #guard(f: () => void): void {
    try { f(); } catch (e) { this.#broken = Object.freeze({ error: e }); throw e; }
  }
  #rebuild(): void {
    this.#fwd.clear(); this.#rev.clear();
    for (const x of this.#differ.all()) { bump(this.#fwd, x.user, x.target, 1, "DependencyGraph"); bump(this.#rev, x.target, x.user, 1, "DependencyGraph"); }
  }
  #apply(ds: readonly RefDelta[]): void {
    for (const x of ds) { bump(this.#fwd, x.user, x.target, x.d, "DependencyGraph"); bump(this.#rev, x.target, x.user, x.d, "DependencyGraph"); }
  }
}
