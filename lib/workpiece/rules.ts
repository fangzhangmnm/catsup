// lib/workpiece/rules.ts —— 落定前查的规矩，收在一处登记（定义第四稿第三节第 9 条）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一（工件））
// 这一刀挂两条：几何的那一条；replica 不许写。别的三条（不许摆自己、带 scene 的没有几何、孩子列表 GUID 不重）下一刀挂。
// 一条规矩 = 名字 + check(这一步碰过的)。不守 = 拒这一步。读文件时发现已经不守的不在这里管（第一节第 11、15 条：报出来，不替人修）。
import type { Workpiece } from "./workpiece.ts";

export interface RuleCtx {
  readonly wp: Workpiece;
  /** 这一步真改了的 asset（property 变了、表或字节写过、加进来的）。 */
  readonly touched: ReadonlySet<string>;
  /** 这一步加进来的 asset。 */
  readonly added: ReadonlySet<string>;
}
export interface RuleProblem { readonly rule: string; readonly guid: string; readonly detail: string }
export interface Rule { readonly name: string; check(ctx: RuleCtx): RuleProblem[] }

/** 几何里同一种图元各列一样长（表本来就是）；编号指着存在的图元（列说明里写着 index_of 的列）。 */
const geometry: Rule = {
  name: "geometry",
  check({ wp, touched }) {
    const out: RuleProblem[] = [];
    for (const g of touched) {
      const b = wp.geometry(g);
      if (!b || b.bytes) continue;
      for (const t of b.tables.values()) {
        for (const c of t.columns) {
          const to = c.meta?.index_of;
          if (typeof to !== "string") continue;
          const target = b.tables.get(to);
          if (!target) { out.push({ rule: "geometry", guid: g, detail: `${t.name}.${c.name} points into ${to}, which this geometry does not have` }); continue; }
          const w = c.width ?? 1, xs = t.col(c.name), has = c.optional ? t.has(c.name) : null, n = target.end;
          for (let r = 0; r < t.end; r++) {
            if (has && has[r] !== 1) continue;
            for (let k = 0; k < w; k++) {
              const v = xs[r * w + k];
              if (!Number.isInteger(v) || v < 0 || v >= n) { out.push({ rule: "geometry", guid: g, detail: `${t.name}.${c.name} row ${r} points at ${to} ${v}, which does not exist` }); r = t.end; break; }
            }
          }
        }
      }
    }
    return out;
  },
};

/** replica 不许写：口岸里已经在的东西（带来的内容和入关记录）不在场景里改。带进来、删掉一整个不归这条管。 */
const replicaReadOnly: Rule = {
  name: "replica-read-only",
  check({ wp, touched, added }) {
    const out: RuleProblem[] = [];
    for (const g of touched) if (!added.has(g) && wp.asset(g)?.type === "imports") out.push({ rule: "replica-read-only", guid: g, detail: `${g} is a replica; make it your own (unlink) before changing it` });
    return out;
  },
};

/** 登记处：落定前按这个顺序查。 */
export const RULES: readonly Rule[] = Object.freeze([geometry, replicaReadOnly]);
