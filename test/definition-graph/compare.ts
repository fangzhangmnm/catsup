// test/definition-graph/compare.ts —— 定义图测试共用的：建图、开一步、按路径和笨办法对拍（测试文件之间不互相 import，共用的放这里）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 3 段从 definition-graph-expand.test.ts 挪出来，内容没改）
// > as-of 2026-11-18 · foundation-1 9.12 第 3 段
import { eq, assert } from "../runner.mjs";
import { type ProjectFile } from "../../lib/file-format/index.ts";
import { type Step, type Table } from "../../lib/undo-tables/index.ts";
import { CYCLE, Expansion, FileGraph, LOCKED, PLACEHOLDER, VISIBLE, type DefIndex, type HomePath } from "../../lib/definition-graph/index.ts";
import { rowOf } from "../file-format/kit.ts";
import { naiveExpand, type NaiveOut } from "./naive.ts";

export const HOME = "test.catsup" as HomePath;
export const BIG = 1 << 22;
export function graph(c: ProjectFile, maxUses?: number): FileGraph { return new FileGraph(c.doc, HOME, maxUses === undefined ? {} : { maxUses }); }
export function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
/** 一步开着、fn 写完不落定就读（坏文件、绕圈这些落定会拒的样子），读完取消。 */
export function midStep<T>(c: ProjectFile, fn: (s: Step) => void, read: () => T): T {
  const s = c.doc.begin({ name: "mid" });
  try { fn(s); return read(); } finally { s.cancel(); }
}
export const pathOf = (x: Expansion, r: number): string => x.path(r).join("/");
/** 路径 → 行。 */
export function byPath(x: Expansion): Map<string, number> {
  const m = new Map<string, number>();
  for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0) m.set(pathOf(x, r), r);
  return m;
}
/** 和笨办法按路径对：交回不一样的地方（空 = 一样）。 */
export function diff(x: Expansion, n: NaiveOut): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let r = 0; r < x.rows; r++) {
    if (x.def[r] < 0) continue;
    const p = pathOf(x, r), o = n.objects.get(p);
    if (!o) { out.push(`extra object at "${p}"`); continue; }
    seen.add(p);
    const g = x.definition(x.def[r] as DefIndex).where.guid;
    if (g !== o.def) out.push(`"${p}": def ${g} vs ${o.def}`);
    for (let k = 0; k < 12; k++) if (!Object.is(x.matrix[r * 12 + k], o.world[k])) { out.push(`"${p}": matrix[${k}] ${x.matrix[r * 12 + k]} vs ${o.world[k]}`); break; }
    const f = x.flags[r] & (VISIBLE | LOCKED | CYCLE | PLACEHOLDER);
    if (f !== o.flags) out.push(`"${p}": flags ${f} vs ${o.flags}`);
    if (x.layer[r] !== o.layer) out.push(`"${p}": layer ${x.layer[r]} vs ${o.layer}`);
  }
  for (const p of n.objects.keys()) if (!seen.has(p)) out.push(`missing object at "${p}"`);
  return out;
}
/** max：对拍时给的上限要大过正确答案（不起作用）；绕圈的、随机的给一个兜底的数，算法要是绕不出来就撞上限、和笨办法对不上，不会把内存吃满。 */
export function same(c: ProjectFile, root: string, msg: string, g = graph(c), max = BIG): Expansion {
  const x = g.expand(root, { maxObjects: max });
  const n = naiveExpand(c, root);
  assert(!n.truncated, `${msg}: naive truncated`);
  eq(diff(x, n).slice(0, 8).join("\n"), "", msg);
  eq(x.live, n.objects.size, `${msg}: live`);
  return x;
}
/** common 里这一层在 layer 表里行号最小的那一行。 */
export function layerRow(c: ProjectFile, guid: string): number {
  const t = c.table("common", "layer"), e = rowOf(c, "common", guid), ent = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ent[r] === e) return r;
  return -1;
}
/** 这块这张表里 entity = e 的活着的行（从小到大）。 */
export function rowsFor(t: Table, e: number): number[] {
  const out: number[] = [], ent = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ent[r] === e) out.push(r);
  return out;
}
