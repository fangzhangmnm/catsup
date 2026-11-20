// lib/workpiece/meta.ts —— 元（定义第五稿第三节）：每一行是什么类型、戳和时刻、入关记录。只有元说一个 asset 在不在。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
import type { Doc } from "../undo-tables/index.ts";
import { Keyed, jsonSize, type AssetData } from "./keyed.ts";
import type { Step as DocStep } from "../undo-tables/index.ts";
import type { Json, ReportSink } from "./types.ts";

export interface MetaRow { readonly type: string; readonly etag: string | null; readonly timestamp: string | null; readonly imported: Json | null }

const same = (a: MetaRow | undefined, b: MetaRow | undefined): boolean =>
  a === b || (!!a && !!b && a.type === b.type && a.etag === b.etag && a.timestamp === b.timestamp && a.imported === b.imported);

export class Meta extends Keyed<MetaRow> implements AssetData {
  constructor(doc: Doc) { super("meta", doc, same, (v) => (v ? 96 + jsonSize(v.imported) : 0)); }
  /** 第二刀 2.1：元只报加了谁、没了谁（戳和时刻是这一步的结果，不报）。 */
  report(out: ReportSink, _tables: unknown = null): void {
    for (const f of this.diffs()) { if (f.after && !f.before) out.added(f.key); else if (!f.after && f.before) out.removed(f.key); }
  }
  /** 抄一份（第三刀之二第四节第 4 条）：类型照抄，戳清空（落定时铸）；入关记录不抄。 */
  override copy(step: DocStep, from: string, to: string): void {
    const m = this.get(from);
    if (m) this.write(step, to, Object.freeze({ type: m.type, etag: null, timestamp: null, imported: null }));
  }
}
