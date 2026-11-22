// lib/catsup-file/options.ts —— 文件库自己的工件怎么造、内容文件的字节怎么建回 blob、读进来的东西怎么放进去（大刀第五刀第 3、5 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
import { AssetWorkpiece, type AssetDoc, type AssetWorkpieceOptions, type Guid, type TypeInfo } from "../asset-workpiece/index.ts";
import { RawBytes, type ColumnInit, type Json, type WorkpieceBlob } from "../undo/index.ts";
import { TYPES } from "./types.ts";
import { INDEX_RULE } from "./rule.ts";

export interface FileOptions extends Omit<AssetWorkpieceOptions, "types"> {
  /** 格式名 → 怎么从字节建回一个 blob。没登记的格式 = new RawBytes(bytes, format)。建出来的 blob 的 format 不等于这个格式名 = 抛。 */
  readonly blobs?: Readonly<Record<string, (bytes: Uint8Array) => WorkpieceBlob>>;
}

export const folderOf = (type: string, guid: Guid): string => `workpiece/${type}/${guid}/`;

/** 读进来的一样东西（进门那一遍读出来的，打开时放进工件）。 */
export interface ReadAsset {
  readonly folder: string; readonly guid: Guid; readonly type: string;
  readonly doc: AssetDoc;
  readonly kinds: ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>;
  readonly notes: Readonly<Record<string, string>> | null;
  readonly content: { readonly format: string; readonly bytes: Uint8Array } | null;
}
export interface Manifest { readonly conventions: Json; readonly writtenBy: string }

/** 文件库自己的工件：类型照八行，INDEX_RULE 排在递进来的规矩前面。opts 不对 = 抛（AssetWorkpiece 的构造查）。 */
export function makeWorkpiece(opts: FileOptions): AssetWorkpiece {
  if (!opts || typeof opts !== "object") throw new Error("catsup-file: opts is { sources, commands, rules?, quotaBytes?, devChecks?, blobs? }");
  if (opts.blobs !== undefined && (opts.blobs === null || typeof opts.blobs !== "object" || Object.values(opts.blobs).some((f) => typeof f !== "function"))) throw new Error("catsup-file: opts.blobs is { <format>: (bytes) => blob }");
  const types: Record<string, TypeInfo> = {};
  for (const t of Object.keys(TYPES)) types[t] = { geometry: TYPES[t].geometry, blob: TYPES[t].content !== null };
  const { blobs: _b, ...rest } = opts;
  return new AssetWorkpiece({ ...rest, types, rules: [INDEX_RULE, ...(opts.rules ?? [])] });
}

/** 内容文件的字节 → blob（照工厂；没登记 = RawBytes）。格式名对不上 = 抛。 */
export function makeBlob(opts: FileOptions, format: string, bytes: Uint8Array): WorkpieceBlob {
  const f = opts.blobs && Object.prototype.hasOwnProperty.call(opts.blobs, format) ? opts.blobs[format] : null;
  const b = f ? f(bytes) : new RawBytes(bytes, format);
  if (!b || b.format !== format) throw new Error(`catsup-file: the blob made for format ${JSON.stringify(format)} says its format is ${JSON.stringify(b?.format)}`);
  return b;
}

/** 照读进来的东西放进一份工件（这里不查规矩）。trial = 进门时试的那一份：内容文件一律放 RawBytes（不叫工厂，免得建一个用完就扔的画）。 */
export function loadAll(aw: AssetWorkpiece, assets: Iterable<ReadAsset>, opts: FileOptions, trial = false): void {
  for (const a of assets) {
    aw.load.asset(a.guid, a.doc);
    for (const [kind, t] of a.kinds) aw.load.geometry(a.guid, kind, t.rows, t.columns);
    if (a.notes) aw.load.geometryNotes(a.guid, a.notes);
    if (a.content) aw.load.blob(a.guid, trial ? new RawBytes(a.content.bytes, a.content.format) : makeBlob(opts, a.content.format, a.content.bytes));
  }
}
