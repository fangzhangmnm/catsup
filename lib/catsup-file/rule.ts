// lib/catsup-file/rule.ts —— 「号指着活着的行」这条规矩（大刀第五刀第 7 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
// 每个标着 index_of 的列，每个活着的行（optional 的只看「有」的）里每个数，是那种图元里活着的一行。
// changes 是 null = 查全部带几何的东西；不是 null = 只查这一步几何或者说明动过的东西（不在没动几何的步里扫数组）。
// edited 2026-11-23 by Claude Opus 5.5（第九刀：「这一步哪些东西动过」从 asset 那一层的 AssetChanges 读，不再拆表名）。
import type { AssetChanges, AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";

/** 这一步里表或者说明动过的东西（第九刀：从 asset 那一层按「东西」排好的清单读）。 */
function touched(ch: AssetChanges): Guid[] {
  const out: Guid[] = [];
  for (const [g, a] of ch.assets) if (a.tables.size || a.tablesAdded.length || a.tablesRemoved.length || a.notes) out.push(g);
  return out;
}

function checkOne(r: AssetReader, guid: Guid, out: RuleProblem[]): void {
  const notes = r.tableNotes(guid);
  if (!notes) return;
  for (const kind of r.kinds(guid)) {
    const t = r.table(guid, kind)!;
    for (const spec of t.columns()) {
      const full = `${kind}.${spec.name}`;
      if (!Object.prototype.hasOwnProperty.call(notes, full)) continue;
      let v: unknown;
      try { v = JSON.parse(notes[full]); } catch { continue; }   // 说明不是 JSON 不归这条规矩管（钉的时候写不出来）
      if (v === null || typeof v !== "object" || Array.isArray(v) || typeof (v as { index_of?: unknown }).index_of !== "string") continue;
      const to = (v as { index_of: string }).index_of, target = r.table(guid, to);
      if (!target) { out.push({ rule: INDEX_RULE.name, guid, detail: `${full}: index_of ${JSON.stringify(to)} is not a kind it has` }); continue; }
      const w = spec.width ?? 1, data = t.column(spec.name), has = t.has(spec.name), end = t.end;
      for (let row = 0; row < end; row++) {
        if (!t.alive(row) || (has && has[row] !== 1)) continue;
        for (let j = 0; j < w; j++) {
          const x = data[row * w + j];
          if (!(Number.isInteger(x) && x >= 0 && x < target.end && target.alive(x))) {
            out.push({ rule: INDEX_RULE.name, guid, detail: `${full} row ${row}: ${x} is not a live row of ${to}` });
            return;   // 一样东西报一条就够（点名第一处）
          }
        }
      }
    }
  }
}

/** 「号指着活着的行」那条规矩（名字 "geometry-index"）。文件库造工件时自己装上，排在递进来的规矩前面。 */
export const INDEX_RULE: Rule = Object.freeze({
  name: "geometry-index",
  check(view: AssetReader, changes: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    const gs = changes === null ? [...view.guids()] : touched(changes).filter((g) => view.has(g));
    for (const g of gs.sort()) checkOne(view, g, out);
    return out;
  },
});
