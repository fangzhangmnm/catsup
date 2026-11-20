// lib/workpiece/meta.ts —— 元（定义第五稿第三节）：每一行是什么类型、戳和时刻、入关记录。只有元说一个 asset 在不在。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
import type { Doc } from "../undo-tables/index.ts";
import { Keyed, jsonSize } from "./keyed.ts";
import type { Json } from "./types.ts";

export interface MetaRow { readonly type: string; readonly etag: string | null; readonly timestamp: string | null; readonly imported: Json | null }

const same = (a: MetaRow | undefined, b: MetaRow | undefined): boolean =>
  a === b || (!!a && !!b && a.type === b.type && a.etag === b.etag && a.timestamp === b.timestamp && a.imported === b.imported);

export class Meta extends Keyed<MetaRow> {
  constructor(doc: Doc) { super("meta", doc, same, (v) => (v ? 96 + jsonSize(v.imported) : 0)); }
}
