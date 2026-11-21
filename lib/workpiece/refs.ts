// lib/workpiece/refs.ts —— 依赖图（第二刀施工单 4.1）：谁（GUID）指着谁（GUID），哪一种，几次。不翻 JSON，不读部件的表。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）
// 它是一个听的（2.3）：底子只收落定、撤销、重做的清单里的加一减一；一步开着时，读之前先拉一次 openChanges，把这一段的加一减一叠在底子上算（不改底子）。
// 退回、取消的清单不进底子：底子从来没收过那一段。问全量（refsOf）只在打开时和从头算的笨办法里用。
import type { Listener } from "./listen.ts";
import type { Changes, Guid } from "./types.ts";

export interface RefEdge { readonly from: Guid; readonly to: Guid; readonly kind: string; readonly count: number }
/** wp.refs；每个读法都先补齐，一步开着时也是准的。 */
export interface RefsView {
  /** 它指着谁。 */
  from(guid: Guid): readonly RefEdge[];
  /** 谁指着它。 */
  to(guid: Guid): readonly RefEdge[];
  /** 它用到的全部，一层一层走到底；找不到的也列着；绕回来不死循环；不含它自己。 */
  uses(guid: Guid): ReadonlySet<Guid>;
}
/** 整张图：from → (to \0 kind → 次数)。 */
export type RefGraph = ReadonlyMap<Guid, ReadonlyMap<string, number>>;
type Adj = Map<Guid, Map<string, number>>;

const key = (g: Guid, kind: string): string => `${g}\u0000${kind}`;
function bump(m: Adj, a: Guid, b: Guid, kind: string, d: number): void {
  let x = m.get(a); if (!x) m.set(a, (x = new Map()));
  const k = key(b, kind), n = (x.get(k) ?? 0) + d;
  if (n === 0) { x.delete(k); if (!x.size) m.delete(a); } else x.set(k, n);
}

export class RefsGraph implements Listener<RefGraph> {
  private _out: Adj = new Map();
  private _in: Adj = new Map();
  private _pending: Changes[] = [];
  private _open: { out: Adj; in: Adj } | null = null;
  private readonly _all: () => Iterable<Guid>;
  private readonly _refsOf: (g: Guid, out: (to: Guid, kind: string) => void) => void;
  private readonly _openNow: () => Changes | null;
  /** openNow = 一步开着时这一段的清单（reset 用：底子是落定过的样子，开着的那一段另叠）；不给 = 当成没有开着的。 */
  constructor(all: () => Iterable<Guid>, refsOf: (g: Guid, out: (to: Guid, kind: string) => void) => void, openNow: () => Changes | null = () => null) {
    this._all = all; this._refsOf = refsOf; this._openNow = openNow;
    const _refsOf = refsOf;
    for (const g of all()) _refsOf(g, (to, kind) => { bump(this._out, g, to, kind, 1); bump(this._in, to, g, kind, 1); });
  }
  mark(c: Changes): void {
    if (c.why === "open") { this.overlay(c.refs); return; }
    this._open = null;
    if (c.why !== "cancel" && c.why !== "rewind") this._pending.push(c);
  }
  /** 第三刀之二第二节第 1 条第 ② 下：把一步开着时这一段引用的变动叠在底子上（换掉上一次叠的；不改底子）。先 sync。 */
  overlay(refs: Changes["refs"]): void {
    const o = { out: new Map() as Adj, in: new Map() as Adj };
    for (const r of refs) { bump(o.out, r.from, r.to, r.kind, r.delta); bump(o.in, r.to, r.from, r.kind, r.delta); }
    this._open = o;
  }
  sync(): void {
    for (const c of this._pending) for (const r of c.refs) { bump(this._out, r.from, r.to, r.kind, r.delta); bump(this._in, r.to, r.from, r.kind, r.delta); }
    this._pending = [];
  }
  private _edges(side: "out" | "in", g: Guid): Map<string, number> {
    const m = new Map(this[side === "out" ? "_out" : "_in"].get(g) ?? []);
    for (const [k, d] of this._open?.[side].get(g) ?? []) { const n = (m.get(k) ?? 0) + d; if (n === 0) m.delete(k); else m.set(k, n); }
    return m;
  }
  from(g: Guid): RefEdge[] { return [...this._edges("out", g)].map(([k, count]) => { const [to, kind] = k.split("\u0000"); return { from: g, to, kind, count }; }); }
  to(g: Guid): RefEdge[] { return [...this._edges("in", g)].map(([k, count]) => { const [from, kind] = k.split("\u0000"); return { from, to: g, kind, count }; }); }
  uses(g: Guid, kinds?: ReadonlySet<string>): Set<Guid> {
    const seen = new Set<Guid>(), todo = [g];
    while (todo.length) {
      const x = todo.pop()!;
      for (const k of this._edges("out", x).keys()) {
        const [to, kind] = k.split("\u0000");
        if (kinds && !kinds.has(kind)) continue;
        if (!seen.has(to)) { seen.add(to); todo.push(to); }
      }
    }
    seen.delete(g);
    return seen;
  }
  /** 从 from 沿着这一种走，走得到 target 吗（from 自己不算走到，除非绕回来）。 */
  reaches(from: Guid, target: Guid, kind: string): boolean {
    const seen = new Set<Guid>(), todo = [from];
    while (todo.length) {
      const x = todo.pop()!;
      for (const k of this._edges("out", x).keys()) {
        const [to, kd] = k.split("\u0000");
        if (kd !== kind) continue;
        if (to === target) return true;
        if (!seen.has(to)) { seen.add(to); todo.push(to); }
      }
    }
    return false;
  }
  state(): RefGraph {
    const out = new Map<Guid, Map<string, number>>();
    for (const g of new Set([...this._out.keys(), ...(this._open?.out.keys() ?? [])])) { const e = this._edges("out", g); if (e.size) out.set(g, e); }
    return out;
  }
  /** 弥补刀第一段第 6 条：照工件现在的样子从头建（底子、等着补的、开着那一段叠的都换掉）。 */
  reset(): void {
    this._out = new Map(); this._in = new Map(); this._pending = []; this._open = null;
    for (const g of this._all()) this._refsOf(g, (to, kind) => { bump(this._out, g, to, kind, 1); bump(this._in, to, g, kind, 1); });
    // 一步开着：现在的样子里带着开着的那一段；底子减掉它、再叠上（不然下一次叠开着的清单就重了）
    const o = this._openNow();
    if (o) { for (const r of o.refs) { bump(this._out, r.from, r.to, r.kind, -r.delta); bump(this._in, r.to, r.from, r.kind, -r.delta); } this.overlay(o.refs); }
  }
  rebuilt(): RefGraph {
    const out: Adj = new Map();
    for (const g of this._all()) this._refsOf(g, (to, kind) => bump(out, g, to, kind, 1));
    return out;
  }
}
export function sameGraph(a: RefGraph, b: RefGraph): boolean {
  const norm = (m: RefGraph) => JSON.stringify([...m].map(([g, e]) => [g, [...e].sort()]).sort());
  return norm(a) === norm(b);
}
