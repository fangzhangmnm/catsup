// lib/expansion/uses.ts —— 分「摆」和「提到」：依赖图的次数减部件图的次数（大刀第十三刀（改）第 4 节第一条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；第十二刀 lib/dependency 那几问的分法搬来，两张表相减）。
// 摆 = 甲的一个部件摆着乙（部件图的次数）；提到 = 甲的 JSON 里别的地方指着乙 = 依赖图的次数 − 摆的次数。
// 两个参数必须是同一个时刻的（都 settled，或者都 now()）；减出负数 = 抛（时刻不一样、或者两张表有一张错了）。
// 代价（指导意见）：随那一行的长度（依赖图那一行 + 部件图那一行）。
import type { Guid } from "../asset-workpiece/index.ts";
import type { DepReads } from "../dependency/index.ts";
import type { PartReads } from "./part-graph.ts";

/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);

function split(out: Use[], a: Guid, b: Guid, guid: Guid, total: number, place: number): void {
  const mention = total - place;
  if (mention < 0) throw new Error(`usesByKind: ${a} places ${b} ${place} times but refers to it only ${total} times (the two readings are not from the same moment, or one of the graphs is wrong)`);
  if (place) out.push(Object.freeze({ guid, kind: "place" as const, count: place }));
  if (mention) out.push(Object.freeze({ guid, kind: "mention" as const, count: mention }));
}

/** 它直接用到的（照 guid、再照种类排：摆在前、提到在后）。指着不在的东西也列着。 */
export function usesByKind(dep: DepReads, parts: PartReads, guid: Guid): readonly Use[] {
  const all = dep.uses(guid), pl = parts.places(guid);
  if (!all.length && !pl.length) return EMPTY;
  const out: Use[] = [], seen = new Set<Guid>();
  for (const { guid: b, count } of all) { seen.add(b); split(out, guid, b, b, count, parts.placeCount(guid, b)); }
  const extra = pl.filter((b) => !seen.has(b));
  if (extra.length) for (const b of extra.sort(byStr)) split(out, guid, b, b, 0, parts.placeCount(guid, b));   // 摆着、依赖图里却没有 = 负数，抛
  return Object.freeze(out);
}

/** 直接在用它的（照 guid、再照种类排）。 */
export function usedByKind(dep: DepReads, parts: PartReads, guid: Guid): readonly Use[] {
  const all = dep.usedBy(guid), pl = parts.placedBy(guid);
  if (!all.length && !pl.length) return EMPTY;
  const out: Use[] = [], seen = new Set<Guid>();
  for (const { guid: a, count } of all) { seen.add(a); split(out, a, guid, a, count, parts.placeCount(a, guid)); }
  for (const a of pl) if (!seen.has(a)) split(out, a, guid, a, 0, parts.placeCount(a, guid));
  return Object.freeze(out);
}
