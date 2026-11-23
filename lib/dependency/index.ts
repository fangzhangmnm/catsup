// lib/dependency/index.ts —— 谁指着谁：比对的人、依赖图、家当、孤儿（大刀第十二刀第 1 节；大刀第十三刀（改）第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 1 段）。edited 2026-11-23 by Claude Opus 5.5（第十二刀第 3 段：减出负数时分两种说）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 3 段）：Dependencies 那个类拿掉；分种类的问法搬去 lib/expansion/uses.ts（两张表相减）；
//   这个库和走法不再有任何往来。留下 inventory（问依赖图）、orphans（从头数，谁也不问）；出口加上比对的人和依赖图。
// edited 2026-11-23 by Claude Opus 5.5（4½ 第 1 条）：inventory 收依赖图本身、自己取 dep.now()——reader 读到的永远是这一刻，图那一边不让调的人交错时刻。
// 它认识：一样东西（GUID）、指着、次数、根。它不认识这份 JSON 里任何一个键是什么意思。
// orphans 从头数：不问任何表，把走到的每样东西的 JSON 现翻一遍（./refs.ts 的 eachRefIn；大刀第十五刀第 1 节起什么算引用只在那里说）。
// 代价（指导意见）：inventory 随东西的个数；orphans 随整份文件。这两句给面板问，不放进每帧的路上。
import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import { DependencyGraph } from "./graph.ts";
import { eachRefIn } from "./refs.ts";

export interface InventoryRow { readonly guid: Guid; readonly type: string; readonly users: number }

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function needReader(r: AssetReader, who: string): void {
  if (!r || typeof r !== "object" || typeof r.doc !== "function" || typeof r.guids !== "function" || typeof r.has !== "function") throw new Error(`${who}: give it an AssetReader`);
}

/** 家当：这份文件里每一样东西，和它被几样别的东西直接指着（自己指自己不算；照 guid 排）。
 *  dep = 接在同一个工件上的依赖图；它自己取 dep.now()（reader 读到的是这一刻；没有一步开着时 now() 就是 settled，不多花）。 */
export function inventory(reader: AssetReader, dep: DependencyGraph): readonly InventoryRow[] {
  needReader(reader, "inventory");
  if (!(dep instanceof DependencyGraph)) throw new Error("inventory: dep is the DependencyGraph");
  const v = dep.now(), out: InventoryRow[] = [];
  for (const g of reader.guids()) out.push(Object.freeze({ guid: g, type: reader.doc(g)!._type, users: v.userCount(g) }));
  return Object.freeze(out.sort((x, y) => byStr(x.guid, y.guid)));
}

/** 孤儿：从 roots 出发顺着引用走不到的东西（照 guid 排）。roots 里不在的不管。
 *  从头数：谁也不问，把走到的每样东西的 JSON 现翻一遍（破坏性的动作之前不信跟着变动维护的那一份）。 */
export function orphans(reader: AssetReader, roots: Iterable<Guid>): readonly Guid[] {
  needReader(reader, "orphans");
  if (roots === null || roots === undefined || typeof (roots as Iterable<Guid>)[Symbol.iterator] !== "function" || typeof roots === "string") throw new Error("orphans: roots is a list of GUIDs");
  const r = reader, reached = new Set<Guid>(), stack: Guid[] = [];
  for (const g of roots) {
    if (typeof g !== "string") throw new Error(`orphans: root ${String(g)} is not a GUID string`);
    if (r.has(g) && !reached.has(g)) { reached.add(g); stack.push(g); }
  }
  const next = new Set<Guid>();
  while (stack.length) {
    next.clear();
    eachRefIn(r.doc(stack.pop()!), (t) => next.add(t));
    for (const b of next) if (r.has(b) && !reached.has(b)) { reached.add(b); stack.push(b); }
  }
  const out: Guid[] = [];
  for (const g of r.guids()) if (!reached.has(g)) out.push(g);
  return Object.freeze(out.sort(byStr));
}

export { registerDependencyCommands } from "./commands.ts";
export { DependencyGraph, type DepReads, type RefCount } from "./graph.ts";
export { Derived, type GraphSource } from "./derived.ts";
export { isRef, eachRefIn, refChanges, rewriteRefs, repoint, type RefChange, type RefRow } from "./refs.ts";
