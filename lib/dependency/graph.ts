// lib/dependency/graph.ts —— 依赖图：谁直接指着谁、各几次（大刀第十三刀（改）第 2 节；大刀第十四刀第 2.1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；读法和按次数记从第 1 段的 lib/expansion/graph.ts 搬来重排）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十四刀第 2 段）：直接听工件——建的时候从头数一遍（eachRefIn），每次发布照每样东西的 refs 加减；
//   now() = 做完的叠上 src.unpublished() 的 refs；rebuild() = 从头数。它不看 refs 的 at。比对的人退役。
// 它认识：一样东西、指着、次数。自己不留任何旧值。
// 两个时刻：settled = 上一次发布时的样子；now() = settled 叠上这一步到现在的差。读法只经这两个口拿得到（堵「悄悄问错时刻」）。
// 存：正着、反着两张按次数的表，一对东西一个数。次数减到零以下 = 这张表自己的错。
// 坏了：照 derived.ts 那一句（记 fault、从头重算、重算也坏 = 读就抛；订阅的口里不往外抛）。
// 代价（指导意见）：一次发布随那一次的 refs 的条数；uses / usedBy 随那一行的长度（排一次序）；closure 随走到的东西；now() 随这一步的 refs；rebuild 随整份文件。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：引用的差从 ./refs.ts 的 refChanges 拿（工件只交数据的差）。
import type { AssetChanges, Guid } from "../asset-workpiece/index.ts";
import { eachRefIn, refChanges } from "./refs.ts";
import { Derived, needSource, type GraphSource } from "./derived.ts";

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

/** 依赖图。只在一处被喂：建的时候自己去听工件。 */
export class DependencyGraph {
  readonly #src: GraphSource;
  readonly #fwd: Rows = new Map();
  readonly #rev: Rows = new Map();
  readonly #d = new Derived("DependencyGraph");
  /** 做完的：上一次发布时的样子。 */
  readonly settled: DepReads;

  /** 建的时候照现在的样子从头数一遍，之后听工件的每次发布。 */
  constructor(src: GraphSource) {
    needSource(src, "DependencyGraph");
    this.#src = src;
    this.settled = Object.freeze(new Reads((g) => this.#fwd.get(g), (g) => this.#rev.get(g), () => this.#d.ok()));
    this.#d.recompute(() => this.#rebuild());
    src.onChanges((c) => { this.#d.update(() => this.#apply(c), () => this.#rebuild()); });
  }

  /** 补差出过的第一个错（null = 没出过）。出错之后这张表已经从头重算过。 */
  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头数（load 进来东西之后叫）。抛了 = 读就抛，直到下一次数成。 */
  rebuild(): void { this.#d.recompute(() => this.#rebuild()); }

  /** 这一刻：做完的，叠上这一步到现在的 refs。不改表。用完就扔。 */
  now(): DepReads {
    this.#d.ok();
    const u = this.#src.unpublished();
    if (!u) return this.settled;
    const f: Rows = new Map(), r: Rows = new Map();
    const add = (m: Rows, a: Guid, b: Guid, d: number) => { let row = m.get(a); if (!row) m.set(a, (row = new Map())); row.set(b, (row.get(b) ?? 0) + d); };
    for (const [g, xs] of refChanges(u, this.#src.reader)) {
      if (xs === "recount") {   // 那一行照现在的样子重数：减掉做完的那一行，加上现在数出来的
        const old = this.#fwd.get(g);
        if (old) for (const [t, n] of old) { add(f, g, t, -n); add(r, t, g, -n); }
        eachRefIn(this.#src.reader.doc(g), (t) => { add(f, g, t, 1); add(r, t, g, 1); });
        continue;
      }
      for (const x of xs) { add(f, g, x.target, x.d); add(r, x.target, g, x.d); }
    }
    if (!f.size) return this.settled;
    const cf = new Map<Guid, ReadonlyMap<Guid, number> | undefined>(), cr = new Map<Guid, ReadonlyMap<Guid, number> | undefined>();
    const row = (cache: typeof cf, base: Rows, d: Rows, g: Guid) => { if (!cache.has(g)) cache.set(g, overlay(base.get(g), d.get(g), g)); return cache.get(g); };
    return Object.freeze(new Reads((g) => row(cf, this.#fwd, f, g), (g) => row(cr, this.#rev, r, g), () => this.#d.ok()));
  }

  // ---- 里面 ----
  #rebuild(): void {
    this.#fwd.clear(); this.#rev.clear();
    const r = this.#src.reader;
    for (const g of r.guids()) eachRefIn(r.doc(g), (t) => { bump(this.#fwd, g, t, 1, "DependencyGraph"); bump(this.#rev, t, g, 1, "DependencyGraph"); });
  }
  #apply(c: AssetChanges): void {
    for (const [g, xs] of refChanges(c, this.#src.reader)) {
      if (xs === "recount") {
        const old = this.#fwd.get(g);
        if (old) for (const [t, n] of [...old]) { bump(this.#fwd, g, t, -n, "DependencyGraph"); bump(this.#rev, t, g, -n, "DependencyGraph"); }
        eachRefIn(this.#src.reader.doc(g), (t) => { bump(this.#fwd, g, t, 1, "DependencyGraph"); bump(this.#rev, t, g, 1, "DependencyGraph"); });
        continue;
      }
      for (const x of xs) { bump(this.#fwd, g, x.target, x.d, "DependencyGraph"); bump(this.#rev, x.target, g, x.d, "DependencyGraph"); }
    }
  }
}
