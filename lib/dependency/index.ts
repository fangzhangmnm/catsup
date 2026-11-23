// lib/dependency/index.ts —— 谁在用谁：直接用到的、直接在用它的、用到的全部、家当、孤儿（大刀第十二刀第 1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 1 段）。edited 2026-11-23 by Claude Opus 5.5（第 3 段：减出负数时分两种说，统筹 11-23 定）。
// 它认识：一样东西（GUID）、用（摆、提到）、次数、根。它只读，自己不留任何东西：每一问现读 reader.refs 和走法的 partsOf。
// 摆 = 甲的一个部件摆着乙；部件怎么认归走法，这个库只经 partsOf 问，自己不认那个键。提到 = 甲的 JSON 里别的地方指着乙。
// 一对（甲、乙）：总次数 = reader.refs.from(甲) 里乙那一行；摆的次数 = partsOf(甲) 里 of 指着乙的项数，部件认不出 = 0
//   （认不出的那一格是一个普通的 property，里面的引用都算提到）；提到的次数 = 总次数 − 摆的次数。
//   两个数在同一问里接着读（同步，中间没有人写），一步开着时也是同一刻的样子。减出负数 = 抛，分两种说（统筹 11-23）：
//   refs 给的总次数本身是负的、或者列着的那样东西不在 = 引用关系表的账和 JSON 对不上（先 rebuildRefs()）；只有摆的比总次数多 = 这个库自己的错。
// orphans 从头数：不用 reader.refs，把走到的每样东西的 JSON 现翻一遍。什么算引用照 asset 那一层的写法在这里再写一遍
//   （恰好一个键 ref、值是字符串的对象，任何深度；最上面头三个保留的键不算）——有意的：两份互相对账。
// 引用关系表的账坏着：uses / usedBy / closure / inventory 原样抛 reader.refs 抛的；orphans 不受影响。
// 代价（指导意见）：uses 随甲的引用数加甲的部件数；usedBy 随指着乙的东西数，加这些东西各自的部件数；closure 随走到的东西数；
//   inventory 随东西的个数；orphans 随整份文件。这几句给面板问，不放进每帧的路上（每帧要用的问走法的摆放索引）。
import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import { partsOf } from "../expansion/index.ts";

/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }
export interface InventoryRow { readonly guid: Guid; readonly type: string; readonly users: number }

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const KEEP_OUT = new Set(["_type", "_etag", "_timestamp"]);
const EMPTY: readonly never[] = Object.freeze([]);

/** 甲的部件各摆着谁、几项（部件认不出 = 空的）。 */
function placed(r: AssetReader, a: Guid): Map<Guid, number> {
  const m = new Map<Guid, number>();
  const ps = partsOf(r, a);
  if (ps !== "unreadable") for (const it of ps) m.set(it.of.ref, (m.get(it.of.ref) ?? 0) + 1);
  return m;
}
/** 甲的部件里摆着乙的有几项。 */
function placedOne(r: AssetReader, a: Guid, b: Guid): number {
  const ps = partsOf(r, a);
  if (ps === "unreadable") return 0;
  let n = 0;
  for (const it of ps) if (it.of.ref === b) n++;
  return n;
}
/** 一对拆成摆、提到，照这个先后放进 out；次数是 0 的不放。减出负数 = 抛，分是谁的账（只在抛的路上多问一次 has）。 */
function split(r: AssetReader, out: Use[], a: Guid, b: Guid, guid: Guid, total: number, place: number): void {
  const mention = total - place;
  if (mention < 0) {
    const here = r.has(a);
    if (total < 0 || !here) throw new Error(`Dependencies: the reference table says ${a} refers to ${b} ${total} times${here ? "" : `, but ${a} is not in this file`}: it is out of step with the JSON (call rebuildRefs() first)`);
    throw new Error(`Dependencies: ${a} places ${b} ${place} times but refers to it only ${total} times (a bug in lib/dependency)`);
  }
  if (place) out.push(Object.freeze({ guid, kind: "place" as const, count: place }));
  if (mention) out.push(Object.freeze({ guid, kind: "mention" as const, count: mention }));
}

/** 一份 JSON 里指着的东西（从头数；照 asset 那一层的写法）。 */
function refsIn(doc: unknown, into: Set<Guid>): void {
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object") return;
    if (Array.isArray(v)) { for (const e of v) walk(e); return; }
    const ks = Object.keys(v);
    if (ks.length === 1 && ks[0] === "ref" && typeof (v as { ref: unknown }).ref === "string") { into.add((v as { ref: string }).ref); return; }
    for (const k of ks) walk((v as Record<string, unknown>)[k]);
  };
  if (doc === null || typeof doc !== "object") return;
  for (const k of Object.keys(doc)) if (!KEEP_OUT.has(k)) walk((doc as Record<string, unknown>)[k]);
}

/** 谁在用谁。自己不留东西：每一问现读 reader.refs 和 partsOf。一步开着时问 = 那一刻的样子。 */
export class Dependencies {
  readonly #r: AssetReader;
  constructor(reader: AssetReader) {
    if (!reader || typeof reader !== "object" || typeof reader.doc !== "function" || !reader.refs) throw new Error("Dependencies: give it an AssetReader");
    this.#r = reader;
  }

  /** 它直接用到的（照 guid、再照种类排：摆在前、提到在后）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly Use[] {
    const r = this.#r, all = r.refs.from(guid);
    if (!all.length) { if (placed(r, guid).size) throw new Error(`Dependencies: ${guid} has parts but the reference table says it refers to nothing (a bug in lib/dependency)`); return EMPTY; }
    const pl = placed(r, guid), out: Use[] = [];
    for (const { guid: b, count } of all) { split(r, out, guid, b, b, count, pl.get(b) ?? 0); pl.delete(b); }
    for (const [b, n] of pl) split(r, out, guid, b, b, 0, n);   // 摆着、表里却没有 = 负数，抛
    return Object.freeze(out);
  }

  /** 直接在用它的（照 guid、再照种类排）。 */
  usedBy(guid: Guid): readonly Use[] {
    const r = this.#r, all = r.refs.to(guid);
    if (!all.length) return EMPTY;
    const out: Use[] = [];
    for (const { guid: a, count } of all) split(r, out, a, guid, a, count, placedOne(r, a, guid));
    return Object.freeze(out);
  }

  /** 它用到的全部：一层一层走到底（两种用法都走），不含它自己，绕回来不死循环；不在的东西也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[] {
    const r = this.#r, seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
    while (stack.length) {
      for (const { guid: b } of r.refs.from(stack.pop()!)) if (!seen.has(b)) { seen.add(b); out.push(b); stack.push(b); }
    }
    return Object.freeze(out.sort(byStr));
  }

  /** 家当：这份文件里每一样东西，和它被几样别的东西直接用着（自己用自己不算；照 guid 排）。 */
  inventory(): readonly InventoryRow[] {
    const r = this.#r, out: InventoryRow[] = [];
    for (const g of r.guids()) {
      let users = 0;
      for (const u of r.refs.to(g)) if (u.guid !== g) users++;
      out.push(Object.freeze({ guid: g, type: r.doc(g)!._type, users }));
    }
    return Object.freeze(out.sort((x, y) => byStr(x.guid, y.guid)));
  }

  /** 孤儿：从 roots 出发（两种用法都走）走不到的东西（照 guid 排）。roots 里不在的不管。
   *  从头数：不用 reader.refs，把走到的每样东西的 JSON 现翻一遍（破坏性的动作之前不信跟着变动维护的那一份）。 */
  orphans(roots: Iterable<Guid>): readonly Guid[] {
    if (roots === null || roots === undefined || typeof (roots as Iterable<Guid>)[Symbol.iterator] !== "function" || typeof roots === "string") throw new Error("orphans: roots is a list of GUIDs");
    const r = this.#r, reached = new Set<Guid>(), stack: Guid[] = [];
    for (const g of roots) {
      if (typeof g !== "string") throw new Error(`orphans: root ${String(g)} is not a GUID string`);
      if (r.has(g) && !reached.has(g)) { reached.add(g); stack.push(g); }
    }
    const next = new Set<Guid>();
    while (stack.length) {
      next.clear();
      refsIn(r.doc(stack.pop()!), next);
      for (const b of next) if (r.has(b) && !reached.has(b)) { reached.add(b); stack.push(b); }
    }
    const out: Guid[] = [];
    for (const g of r.guids()) if (!reached.has(g)) out.push(g);
    return Object.freeze(out.sort(byStr));
  }
}

export { registerDependencyCommands } from "./commands.ts";
export { RefDiffer, type DiffSource, type KeyedSlot, type RefAt, type RefDelta, type RefNow } from "./diff.ts";
export { DependencyGraph, type DepReads, type RefCount } from "./graph.ts";
