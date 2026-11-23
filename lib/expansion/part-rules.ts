// lib/expansion/part-rules.ts —— 部件的两条规矩（大刀第十刀第 3 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// part-guid-unique：一张 parts 里部件的 guid 不重。落定时只查这一步 parts 被写过的东西；从头查 = 每样东西。
// no-place-loop：一样东西不许直接或者绕着圈摆自己。圈只看「摆」（部件的 of），不看别的引用；经过不在的东西的不算。
//   【统筹 2026-11-23 改的定义，代替页上「先照这一步的清单 apply」：没发过帧就取消时什么都不发布，规矩补进去的 index 就再也回不来】
//   规矩不改用的人那份 index（它只吃发布，永远等于发布出去的样子）。落定时：这一步 parts 被写过的那几样，摆着谁直接从 reader 现读；
//   别的照 index 问；走圈时两头拼起来，对这几样每样问一次「走得回自己吗」。从头查（problems()）= 现建一份临时的 index，不碰用的人那份。
// parts 认不出的东西：两条都不报（它没有孩子）。被拒之后这一步照旧开着；取消、接着改都不用管 index。
// 代价（指导意见）：查圈时这一步碰过的每样东西把它那张 parts 整张读一遍（随那张清单的长度），再随走到的东西数。
// 「这一步 parts 被写过 / 摆有变动」= 清单里这样东西的 json 有一处落在 parts 上（本身、更上面、某几项的本身 / of / override 这个键）：可以多查，不漏。
import type { AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";
import { partsIn } from "./parts-read.ts";
import { PlaceIndex, partsHit } from "./place-index.ts";

export const PART_GUID_UNIQUE = "part-guid-unique";
export const NO_PLACE_LOOP = "no-place-loop";

function dupProblems(r: AssetReader, g: Guid, out: RuleProblem[]): void {
  const ps = partsIn(r.doc(g));
  if (ps === "unreadable") return;
  const seen = new Set<Guid>(), told = new Set<Guid>();
  for (const it of ps) {
    if (!seen.has(it.guid)) { seen.add(it.guid); continue; }
    if (told.has(it.guid)) continue;
    told.add(it.guid);
    out.push({ rule: PART_GUID_UNIQUE, guid: g, detail: `part guid ${it.guid} appears more than once in parts` });
  }
}

/** 一样东西现在摆着谁（不在、parts 认不出 = 空的）。 */
function livePlaces(r: AssetReader, g: Guid): readonly Guid[] {
  const ps = partsIn(r.doc(g));
  if (ps === "unreadable") return [];
  return [...new Set(ps.map((it) => it.of.ref))];
}
/** 从 g 顺着「摆」走得回 g 吗（g 自己不算；经过不在的到此为止）。 */
function reachesSelf(g: Guid, places: (x: Guid) => readonly Guid[]): boolean {
  const seen = new Set<Guid>(), stack = [...places(g)];
  while (stack.length) {
    const x = stack.pop()!;
    if (x === g) return true;
    if (seen.has(x)) continue;
    seen.add(x);
    for (const y of places(x)) stack.push(y);
  }
  return false;
}

/** 部件的规矩。交给 AssetWorkpiece 的 rules。index = 用的人自己那一份 PlaceIndex。 */
export function partRules(index: PlaceIndex): readonly Rule[] {
  const unique: Rule = {
    name: PART_GUID_UNIQUE,
    check(r, c) {
      const out: RuleProblem[] = [];
      if (c === null) { for (const g of [...r.guids()].sort()) dupProblems(r, g, out); return out; }
      for (const [g, a] of c.assets) if (partsHit(a) !== null && r.has(g)) dupProblems(r, g, out);
      return out;
    },
  };
  const loop: Rule = {
    name: NO_PLACE_LOOP,
    check(r, c) {
      const out: RuleProblem[] = [];
      const tell = (g: Guid) => out.push({ rule: NO_PLACE_LOOP, guid: g, detail: `${g} places itself (directly or around a loop of parts)` });
      if (c === null) {
        const tmp = new PlaceIndex(); tmp.rebuild(r);
        for (const g of [...r.guids()].sort()) if (tmp.places(g).length > 0 && tmp.reaches(g, g)) tell(g);
        return out;
      }
      // 这一步 parts 被写过的：现读（不在、认不出 = 不摆什么）；别的问 index
      const live = new Map<Guid, readonly Guid[]>();
      for (const [g, a] of c.assets) if (partsHit(a) !== null) live.set(g, livePlaces(r, g));
      const places = (g: Guid): readonly Guid[] => live.get(g) ?? index.places(g);
      for (const g of live.keys()) if (reachesSelf(g, places)) tell(g);
      return out;
    },
  };
  return Object.freeze([unique, loop]);
}
