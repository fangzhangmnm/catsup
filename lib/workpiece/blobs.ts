// lib/workpiece/blobs.ts —— blobs（定义第五稿第三节）：每一行至多一段整块字节（PNG 的图、声音、文字），只能整块换，不解码。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
import type { Doc } from "../undo-tables/index.ts";
import { Keyed, type AssetData } from "./keyed.ts";
import type { ReportSink } from "./types.ts";

export interface BlobValue { readonly format: string; readonly bytes: Uint8Array }

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const same = (a: BlobValue | undefined, b: BlobValue | undefined): boolean =>
  a === b || (!!a && !!b && a.format === b.format && sameBytes(a.bytes, b.bytes));

export class Blobs extends Keyed<BlobValue> implements AssetData {
  constructor(doc: Doc) { super("blobs", doc, same, (v) => (v ? v.bytes.length : 0)); }
  /** 第二刀 2.1：哪个 asset 换了。 */
  report(out: ReportSink, _tables: unknown = null): void { for (const f of this.diffs()) out.blob(f.key); }
}
