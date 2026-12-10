// src/document-model/dependency/own-rule.ts —— 归属的引用的一条规矩：一样东西至多被一个归属的引用指着（绘制工单 ai-docs/20261209-paint-workorder.md 第 9 刀）。
// created 2026-12-10 by Claude Fable 5.2。user 12-10：「我觉得可能约束不是image是definition的附属，而是唯一image不能多射单……元婴的本质是规则的免疫系统啊」；
//   AI 讲了三句话的结构（引用多一种写法；这条规矩；抄的时候跟着抄）之后：「好，可以」。
// one-owner：全文件里指着同一样东西的归属的引用，加起来至多一个（同一样东西里写两次也算两个）。普通的引用不数、不限。
//   指着不在的东西的归属的引用照数（它回来的那一刻不许已经有两个主人）。自己归属自己、绕成圈不管：数的只是「被指着几次」。
//   落定时（每条命令之后）只查这一段里 JSON 被写过的东西里的归属的引用指着的那几样，问依赖图（问到才补账）；从头查 = 把每样东西的 JSON 现翻一遍，谁也不问。
// 它不认识任何 property 的名字，不知道被指着的是图还是别的。
// 依赖图要等工件建好才建得出来：ownRules 收一个交回它的函数（规矩只在命令之后、落定时叫，那时候已经建好）。
// 代价（指导意见）：落定时随这一段写过 JSON 的东西各翻一遍；从头查随整份文件。
import type { AssetDoc, AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";
import { DependencyGraph } from "../../derived-data/dependency-graph/index.ts";
import { eachRefIn } from "./refs.ts";

export const ONE_OWNER = "one-owner";

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function problem(target: Guid, owners: readonly Guid[], n: number): RuleProblem {
  return { rule: ONE_OWNER, guid: target, detail: `${target} is pointed at by ${n} owning references (in ${owners.join(", ")}); a thing can have at most one` };
}

/** 归属的引用的规矩。dependencyOf = 用的人那一张依赖图，或者交回它的函数。 */
export function ownRules(dependencyOf: DependencyGraph | (() => DependencyGraph)): readonly Rule[] {
  if (!(dependencyOf instanceof DependencyGraph) && typeof dependencyOf !== "function") throw new Error("ownRules: give it the DependencyGraph (or a function that returns it)");
  const graph = (): DependencyGraph => {
    const d = dependencyOf instanceof DependencyGraph ? dependencyOf : dependencyOf();
    if (!(d instanceof DependencyGraph)) throw new Error("ownRules: the DependencyGraph is not built yet (build it right after the AssetWorkpiece)");
    return d;
  };
  const oneOwner: Rule = {
    name: ONE_OWNER,
    check(r: AssetReader, c) {
      const out: RuleProblem[] = [];
      if (c === null) {
        const owners = new Map<Guid, Guid[]>();
        for (const g of [...r.guids()].sort(byStr)) eachRefIn(r.find(g, []) as AssetDoc | undefined, (t, owned) => {
          if (!owned) return;
          const a = owners.get(t);
          if (a) a.push(g); else owners.set(t, [g]);
        });
        for (const t of [...owners.keys()].sort(byStr)) { const a = owners.get(t)!; if (a.length > 1) out.push(problem(t, [...new Set(a)], a.length)); }
        return out;
      }
      const targets = new Set<Guid>();
      for (const [g, change] of c.assets) {
        if (!change.json.length || !r.has(g)) continue;
        eachRefIn(r.find(g, []) as AssetDoc | undefined, (t, owned) => { if (owned) targets.add(t); });
      }
      if (!targets.size) return out;
      const dep = graph();
      for (const t of [...targets].sort(byStr)) {
        const by = dep.ownedBy(t);
        let n = 0;
        for (const x of by) n += x.count;
        if (n > 1) out.push(problem(t, by.map((x) => x.guid), n));
      }
      return out;
    },
  };
  return Object.freeze([oneOwner]);
}
