// src/document-model/expansion/part-rules.ts —— 部件的两条规矩（大刀第十刀第 3 节；大刀第十三刀（改）第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）；第十三刀（改）、第十四刀、第十六刀改成问部件图、只查清单上交的主人（edited 2026-11-23）。
// part-guid-unique：一张 parts 里部件的 guid 不重。落定时只查 partChanges(c).roster 里的主人（整张 parts 被写、整样东西被加或者整份换、某一项的 guid 被写；
//   插、删、换一项容器当场就拒了重的）；从头查 = 每样东西。
// no-place-loop：一样东西不许直接或者绕着圈摆自己。圈只看「摆」（部件的 of），不看别的引用；经过不在的东西的不算。
//   落定时只查 placing 里的主人，直接问部件图（问到才补账；没有要查的主人就不问）；从头查 = PartGraph.scan(r)。
// no-place-loop 问部件图（规矩上 asks 那一格 2026-11-29 删了：上岸表第 93 件）。
// 上岸表第 112 件（2026-11-30，Claude Fable 5.2）：规矩挂在每条指令之后——下面说「落定时」的地方，命令跑出来的一步里是「每条命令之后」，查的是这条命令的清单；
//   摆出圈、重号的那一条命令当条被拒（手势照旧开着，回到这一条之前）。
// 部件图照建工件之后才有：partRules 收一个交回它的函数（规矩只在命令之后、落定时叫，那时候已经建好）。
// parts 认不出的东西：两条都不报（它没有孩子）。被拒之后这一步照旧开着；取消、接着改都不用管部件图（它只吃发布）。
// 部件图重算也坏着：落定时问它会抛，这一步落不下去（看得见，不悄悄换成从头查）。
// 代价（指导意见）：落定时随这一步的清单和这一步碰过的东西，再随走圈走到的东西数；从头查随整份文件。
import type { AssetDoc, AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";
import { partChanges, partsIn } from "./parts-read.ts";
import { PartGraph, type PartReads } from "../../derived-data/part-graph/index.ts";

export const PART_GUID_UNIQUE = "part-guid-unique";
export const NO_PLACE_LOOP = "no-place-loop";

function dupProblems(r: AssetReader, g: Guid, out: RuleProblem[]): void {
  const ps = partsIn((r.find(g, []) as AssetDoc | undefined));
  if (ps === "unreadable") return;
  const seen = new Set<Guid>(), told = new Set<Guid>();
  for (const it of ps) {
    if (!seen.has(it.guid)) { seen.add(it.guid); continue; }
    if (told.has(it.guid)) continue;
    told.add(it.guid);
    out.push({ rule: PART_GUID_UNIQUE, guid: g, detail: `part guid ${it.guid} appears more than once in parts` });
  }
}
const loops = (v: PartReads, g: Guid) => v.places(g).length > 0 && v.reaches(g, g);

/** 部件的规矩。交给 AssetWorkpiece 的 rules。parts = 用的人那一张部件图，或者交回它的函数（部件图要等工件建好才建得出来）。 */
export function partRules(partsOf: PartGraph | (() => PartGraph)): readonly Rule[] {
  if (!(partsOf instanceof PartGraph) && typeof partsOf !== "function") throw new Error("partRules: give it the PartGraph (or a function that returns it)");
  const graph = (): PartGraph => {
    const p = partsOf instanceof PartGraph ? partsOf : partsOf();
    if (!(p instanceof PartGraph)) throw new Error("partRules: the PartGraph is not built yet (build it right after the AssetWorkpiece)");
    return p;
  };
  const unique: Rule = {
    name: PART_GUID_UNIQUE,
    check(r, c) {
      const out: RuleProblem[] = [];
      if (c === null) { for (const g of [...r.guids()].sort()) dupProblems(r, g, out); return out; }
      for (const g of [...partChanges(c).roster].sort()) if (r.has(g)) dupProblems(r, g, out);
      return out;
    },
  };
  const loop: Rule = {
    name: NO_PLACE_LOOP,
    check(r, c) {
      const out: RuleProblem[] = [];
      const tell = (g: Guid) => out.push({ rule: NO_PLACE_LOOP, guid: g, detail: `${g} places itself (directly or around a loop of parts)` });
      if (c === null) {
        const v = PartGraph.scan(r);
        for (const g of [...r.guids()].sort()) if (loops(v, g)) tell(g);
        return out;
      }
      const placing = [...partChanges(c).placing].sort();
      if (!placing.length) return out;
      const v = graph();
      for (const g of placing) if (loops(v, g)) tell(g);
      return out;
    },
  };
  return Object.freeze([unique, loop]);
}
