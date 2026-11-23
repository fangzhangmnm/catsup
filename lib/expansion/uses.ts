// lib/expansion/uses.ts —— 分「摆」和「提到」：依赖图的次数减部件图的次数（大刀第十三刀（改）第 4 节第一条；4½ 第 1 条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；第十二刀 lib/dependency 那几问的分法搬来，两张表相减）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）4½ 第 1 条）：对外只留 usesAt(dep, parts, when)——它自己在同一下从两张图
//   各取同一个时刻的一份，调的人交不进读法（堵「把两个时刻混着问」：混着时只有减出负数才抛，别的时候悄悄答错）。收两份读法的两个函数不出口。
// 摆 = 甲的一个部件摆着乙（部件图的次数）；提到 = 甲的 JSON 里别的地方指着乙 = 依赖图的次数 − 摆的次数。减出负数 = 抛（两张图有一张错了）。
// 以后的规矩（统筹 4½）：把两张图放在一起算的函数，收的是两张图和一个时刻。
// 代价（指导意见）：usesAt 本身随两张图的 now()（settled 不花）；每一问随那一行的长度（依赖图那一行 + 部件图那一行）。
import type { Guid } from "../asset-workpiece/index.ts";
import type { DependencyGraph, DepReads } from "../dependency/index.ts";
import { PartGraph, type PartReads } from "./part-graph.ts";

/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }
/** 哪一个时刻：settled = 上一次发布时的样子；now = 这一刻（一步开着时叠上这一步）。 */
export type Moment = "settled" | "now";
/** 一个时刻的分种类读法。 */
export interface UseReads {
  /** 它直接用到的（照 guid、再照种类排：摆在前、提到在后）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly Use[];
  /** 直接在用它的（照 guid、再照种类排）。 */
  usedBy(guid: Guid): readonly Use[];
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);

function split(out: Use[], a: Guid, b: Guid, guid: Guid, total: number, place: number): void {
  const mention = total - place;
  if (mention < 0) throw new Error(`usesAt: ${a} places ${b} ${place} times but refers to it only ${total} times (one of the two graphs is wrong)`);
  if (place) out.push(Object.freeze({ guid, kind: "place" as const, count: place }));
  if (mention) out.push(Object.freeze({ guid, kind: "mention" as const, count: mention }));
}

function usesByKind(dep: DepReads, parts: PartReads, guid: Guid): readonly Use[] {
  const all = dep.uses(guid), pl = parts.places(guid);
  if (!all.length && !pl.length) return EMPTY;
  const out: Use[] = [], seen = new Set<Guid>();
  for (const { guid: b, count } of all) { seen.add(b); split(out, guid, b, b, count, parts.placeCount(guid, b)); }
  const extra = pl.filter((b) => !seen.has(b));
  if (extra.length) for (const b of extra.sort(byStr)) split(out, guid, b, b, 0, parts.placeCount(guid, b));   // 摆着、依赖图里却没有 = 负数，抛
  return Object.freeze(out);
}

function usedByKind(dep: DepReads, parts: PartReads, guid: Guid): readonly Use[] {
  const all = dep.usedBy(guid), pl = parts.placedBy(guid);
  if (!all.length && !pl.length) return EMPTY;
  const out: Use[] = [], seen = new Set<Guid>();
  for (const { guid: a, count } of all) { seen.add(a); split(out, a, guid, a, count, parts.placeCount(a, guid)); }
  for (const a of pl) if (!seen.has(a)) split(out, a, guid, a, 0, parts.placeCount(a, guid));
  return Object.freeze(out);
}

/** 一个时刻的分种类读法。它自己在同一下从两张图各取一份（settled 取两个 settled，now 取两个 now()）。
 *  dep、parts 是同一个比对的人喂的那两张图（接线的先后见施工单）。now 那一份用完就扔：一步里又写了再问一次。 */
export function usesAt(dep: DependencyGraph, parts: PartGraph, when: Moment): UseReads {
  if (!dep || typeof dep.now !== "function" || !dep.settled || typeof dep.settled.userCount !== "function") throw new Error("usesAt: dep is the DependencyGraph");
  if (!(parts instanceof PartGraph)) throw new Error("usesAt: parts is the PartGraph");
  if (when !== "settled" && when !== "now") throw new Error(`usesAt: when is "settled" or "now", got ${String(when)}`);
  const d = when === "settled" ? dep.settled : dep.now(), p = when === "settled" ? parts.settled : parts.now();
  return Object.freeze({ uses: (g: Guid) => usesByKind(d, p, g), usedBy: (g: Guid) => usedByKind(d, p, g) });
}
