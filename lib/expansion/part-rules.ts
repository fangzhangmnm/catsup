// lib/expansion/part-rules.ts —— 部件的两条规矩（大刀第十刀第 3 节；大刀第十三刀（改）第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 3 段）：不再自己拼「现读 + 索引」，改问部件图：
//   落定时问 parts.now()（这一刻：做完的叠上这一步的差，这一步碰过 parts 的东西的记号现查）；从头查 = PartGraph.scan(r)。
// part-guid-unique：一张 parts 里部件的 guid 不重。落定时只查这一步 parts 被写过的东西；从头查 = 每样东西。
// no-place-loop：一样东西不许直接或者绕着圈摆自己。圈只看「摆」（部件的 of），不看别的引用；经过不在的东西的不算。
// parts 认不出的东西：两条都不报（它没有孩子）。被拒之后这一步照旧开着；取消、接着改都不用管部件图（它只吃发布）。
// 部件图的比对的人坏着：落定时问 now() 会抛，这一步落不下去，直到比对的人 rebuild()（看得见，不悄悄换成从头查）。
// 代价（指导意见）：落定时随这一步的差和这一步碰过的东西，再随走圈走到的东西数；从头查随整份文件。
// 「这一步 parts 被写过」= 清单里这样东西的 json 有一处落在 parts 上（本身、更上面、某几项里面）：可以多查，不漏。
import type { AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";
import { partsIn } from "./parts-read.ts";
import { PartGraph, partsTouched, type PartReads } from "./part-graph.ts";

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
const loops = (v: PartReads, g: Guid) => v.places(g).length > 0 && v.reaches(g, g);

/** 部件的规矩。交给 AssetWorkpiece 的 rules。parts = 用的人那一张部件图（建工件之前先建好，接线的先后见施工单）。 */
export function partRules(parts: PartGraph): readonly Rule[] {
  if (!(parts instanceof PartGraph)) throw new Error("partRules: give it the PartGraph");
  const unique: Rule = {
    name: PART_GUID_UNIQUE,
    check(r, c) {
      const out: RuleProblem[] = [];
      if (c === null) { for (const g of [...r.guids()].sort()) dupProblems(r, g, out); return out; }
      for (const [g, a] of c.assets) if (partsTouched(a.json) !== null && r.has(g)) dupProblems(r, g, out);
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
      let v: PartReads | null = null;
      for (const [g, a] of c.assets) if (partsTouched(a.json) !== null && loops((v ??= parts.now()), g)) tell(g);
      return out;
    },
  };
  return Object.freeze([unique, loop]);
}
