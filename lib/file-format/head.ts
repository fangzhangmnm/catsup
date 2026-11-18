// lib/file-format/head.ts —— 一份工程文件的头：只读包最前面的一段（第 3 集刀 1b）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1
// 提案 ai-docs/20261118-definition-graph-proposal.md 第二节 2.1 乙 + 第一节 Head；施工单第二十一节「刀 1b」。
// 头 = 不打开整份文件就要答的三个问题用到的东西：谁在用（来历表 imports + 外面的文件 external_file）、帮我找（身份 + 是哪一种资源）、
// 货架（shelf_folder、shelf_item）。它们在公共块里排在最前面（table-arrays.ts COMMON_FIRST；存盘时 block-codec.ts 这样写）。
// · 从第 0 个字节走本地头（binary-layout ZipWalker）：清单（整条读，照打开时一样查契约号和约定，reader.ts readManifest）→
//   公共块（只解开头：safetensors 的头 + 头的那几个数组）。
// · 条目对不上（第一个不是清单、第二个不是公共块、本地头里没写大小或加了密）= 退回去读文件末尾的目录再找（ZipReader）；退了几次记在 fallbacks。
// · 读了多少字节在来源那一头数（bytesRead、reads）：场景 12「每份只读包最前面的一段」的验收看它。
// · 头里的东西照契约查：形状、行数、引用的行号在范围里、how / as 是认识的词；不对 = FileFormatError（这份文件的头读不懂），不猜、不跳过哪一行。
//   别的规矩（来历表的行该挂在谁身上、货架绕圈……）归整份打开时的自检（rules.ts），头不管。
// · 头信本地头。本地头和文件末尾的目录说的不一样的文件（本库写不出来，手改的）读出来的头可能和整份打开的不一样——以整份打开为准。
// · 老的写法（第 3 集刀 1b 以前存的、头的数组没排在前面）照样读得出来，只是要解得更多（bytesRead 大）。
// 本文件只 import lib/binary-layout 和本目录（只读的路，不碰 lib/undo-tables）。

import { headerSize, tensorAt, ZipReader, ZipWalker, type ByteSource, type SafeHeader, type ZipCodec, type ZipLocalEntry } from "../binary-layout/index.ts";
import { COMMON_BLOCK, COMMON_PATH, CONTRACT, MANIFEST_PATH } from "./paths.ts";
import { ALIEN_AS, TAKE_MODES } from "./schema.ts";
import { ALL_SPECS, COMMON_FIRST, HEAD_KINDS, HEAD_TABLES, decodeReserved, splitMeta, type PlainTable } from "./table-arrays.ts";
import { HEAD_GUESS, asFileError, parseHeaderOf, readManifest, tableMine } from "./reader.ts";
import { stampOf } from "./stamps.ts";
import { FileFormatError } from "./errors.ts";

export type AlienKind = (typeof ALIEN_AS)[number];
export type TakeMode = (typeof TAKE_MODES)[number];
/** 来历表的一行（契约第十一节第 3 条）。GUID 都是本文件公共块里那一行的身份。 */
export interface ImportRow {
  /** 这边是谁。 */
  readonly entity: string;
  /** 外面的文件那一行（带 external_file 的实体）；同一份文件里抄出来的 = null。 */
  readonly file: string | null;
  readonly remoteGuid: string;
  readonly how: TakeMode;
  /** 当什么用：链接、嵌入写；拷来的 = null。 */
  readonly as: AlienKind | null;
  /** 带进来时那边的戳、这一份的封条：只有嵌入写。 */
  readonly stamp: string | null;
  readonly seal: string | null;
}
export interface Head {
  readonly contract: number;
  /** 住在这份文件公共块里的资源：GUID 和种类（帮我找用）。先后 = 种类（ALIEN_AS 的先后），同一种里照文件里的行。 */
  readonly own: readonly { readonly guid: string; readonly kind: AlienKind }[];
  readonly imports: readonly ImportRow[];
  readonly externalFiles: readonly { readonly guid: string; readonly path: string }[];
  readonly shelf: {
    readonly folders: readonly { readonly guid: string; readonly parent: string | null }[];
    readonly items: readonly { readonly guid: string; readonly target: string; readonly kind: string; readonly folder: string | null; readonly order: number }[];
  };
  /** 从来源读了多少字节、读了几次（来源那一头数的）。 */
  readonly bytesRead: number;
  readonly reads: number;
  /** 退回去读文件末尾的目录的次数（0 或 1）：本库存的文件应该是 0。 */
  readonly fallbacks: number;
}

/** 只读包最前面的一段，拿到头（文件头注释）。来源读不出来照样抛（SourceReadError）；不是工程文件、契约号或约定不对、头读不懂 = FileFormatError。 */
export async function readHead(source: ByteSource, opts: { readonly codec: ZipCodec }): Promise<Head> {
  const src = counted(source);
  let fallbacks = 0;
  let got = await walked(src, opts.codec);
  if (!got) { fallbacks = 1; got = await viaDirectory(src, opts.codec); }
  readManifest(got.manifest);   // 照打开时一样查：契约号、约定（不对 = FileFormatError）
  const h = headOf(got.header, got.bytes, got.stamp);
  return { contract: CONTRACT, ...h, bytesRead: src.bytes, reads: src.reads, fallbacks };
}

/** 公共块解出来的那一段：safetensors 的头 + 从块的开头起、至少到头的数组的结尾。 */
interface Got { readonly manifest: Uint8Array; readonly header: SafeHeader; readonly bytes: Uint8Array; readonly stamp: string }

function counted(s: ByteSource): ByteSource & { bytes: number; reads: number } {
  const c = {
    size: s.size, bytes: 0, reads: 0,
    read(offset: number, length: number): Promise<Uint8Array> { c.bytes += length; c.reads++; return s.read(offset, length); },
  };
  return c;
}

/** 从本地头走：第一个是清单、第二个是公共块。对不上 = null（退回去读目录）。 */
async function walked(src: ByteSource, codec: ZipCodec): Promise<Got | null> {
  const w = new ZipWalker(src, codec);
  try {
    const m = await w.entryAt(0, 0);
    if (!m || m.path !== MANIFEST_PATH) return null;
    const manifest = await w.read(m);
    const c: ZipLocalEntry | null = await w.entryAt(m.next, HEAD_GUESS / 4);
    if (!c || c.path !== COMMON_PATH) return null;
    const { header, bytes } = await commonHead((n) => w.readPrefix(c, n), c.size);
    return { manifest, header, bytes, stamp: stampOf(c.crc32, c.size) };
  } catch (e) { throw asFileError(e, "this is not a project file"); }
}

/** 退回去：读文件末尾的目录，照目录找清单和公共块。 */
async function viaDirectory(src: ByteSource, codec: ZipCodec): Promise<Got> {
  let zip: ZipReader;
  try { zip = await ZipReader.open(src, codec); } catch (e) { throw asFileError(e, "this is not a project file"); }
  if (!zip.has(MANIFEST_PATH)) throw new FileFormatError(`no ${MANIFEST_PATH}: this is not a contract ${CONTRACT} file`);
  if (!zip.has(COMMON_PATH)) throw new FileFormatError(`no ${COMMON_PATH}: this file has no common block`);
  try {
    const manifest = await zip.read(MANIFEST_PATH);
    const info = zip.info(COMMON_PATH);
    const { header, bytes } = await commonHead((n) => zip.readPrefix(COMMON_PATH, n), info.size);
    return { manifest, header, bytes, stamp: stampOf(info.crc32, info.size) };
  } catch (e) { throw asFileError(e, `block ${COMMON_BLOCK} (${COMMON_PATH})`); }
}

/** 一张表在不在头里（整张表进头的那几张）。 */
const headTable = (name: string): boolean => (HEAD_TABLES as readonly string[]).includes(name.slice(0, Math.max(0, name.indexOf("."))));

/** 公共块的开头：先解 HEAD_GUESS（整块更小就整块），头更长再解到头的结尾，再解到头的数组里最靠后的那个的结尾。 */
async function commonHead(prefix: (n: number) => Promise<Uint8Array>, size: number): Promise<{ header: SafeHeader; bytes: Uint8Array }> {
  let got = await prefix(Math.min(size, HEAD_GUESS));
  if (got.length < 8) throw new FileFormatError(`block ${COMMON_BLOCK} (${COMMON_PATH}) is ${got.length} bytes, shorter than a safetensors header`);
  const hb = headerSize(got);
  if (got.length < hb) got = await prefix(hb);
  const header = parseHeaderOf(got, COMMON_BLOCK, size);
  const mine = tableMine(header);
  let need = 0;
  for (const n of COMMON_FIRST) { const a = header.arrays.get(n); if (a && mine(n)) need = Math.max(need, a.end); }
  const end = header.headerBytes + need;
  return { header, bytes: got.length >= end ? got : await prefix(end) };
}

/** 头的数组 → Head 的那几样（照契约查，不对 = FileFormatError）。 */
function headOf(header: SafeHeader, bytes: Uint8Array, stamp: string): Pick<Head, "own" | "imports" | "externalFiles" | "shelf"> {
  const what = `block ${COMMON_BLOCK} (head)`;
  const mine = tableMine(header);
  // 只留头的那几张表的数组和说它们的说明，交给整块解开用的同一个 decodeReserved（形状、行数、省列、引用的范围都在那里查）
  const arrays = new Map([...header.arrays].filter(([n]) => headTable(n)));
  const meta: Record<string, string> = {};
  for (const [k, v] of Object.entries(header.meta)) { const m = splitMeta(k); if (!(m && ALL_SPECS.has(m.arr) && !headTable(m.arr))) meta[k] = v; }
  const tables: Map<string, PlainTable> = decodeReserved({ headerBytes: header.headerBytes, arrays, meta }, bytes, what, stamp, mine);   // 抛的 BlockFormatError 是 FileFormatError 的一种
  const ent = tables.get("entity")!;
  const guids = (ent.columns.get("guid")?.vals ?? []) as readonly string[];
  const g = (r: number): string => guids[r];
  const col = (t: string, c: string) => tables.get(t)!.columns.get(c)!;
  const num = (t: string, c: string, r: number): number => col(t, c).num![r];
  const has = (t: string, c: string, r: number): boolean => { const h = col(t, c).has; return !h || h[r] === 1; };
  const text = (t: string, c: string, r: number): string => col(t, c).vals![r] as string;
  const word = <W extends string>(t: string, c: string, r: number, ok: readonly W[]): W => {
    const v = text(t, c, r);
    if (!(ok as readonly string[]).includes(v)) throw new FileFormatError(`${what}: ${t}.${c} row ${r} is "${v}", not one of ${ok.join(" / ")}`);
    return v as W;
  };
  const rows = (t: string): number[] => Array.from({ length: tables.get(t)!.rows }, (_, i) => i);

  const own: { guid: string; kind: AlienKind }[] = [];
  for (const k of HEAD_KINDS) for (const r of kindRows(header, bytes, mine, k, ent.rows, what)) own.push({ guid: g(r), kind: k });
  const imports: ImportRow[] = rows("imports").map((r) => ({
    entity: g(num("imports", "entity", r)),
    file: has("imports", "file", r) ? g(num("imports", "file", r)) : null,
    remoteGuid: col("imports", "remote_guid").vals![r] as string,
    how: word("imports", "how", r, TAKE_MODES),
    as: has("imports", "as", r) ? word("imports", "as", r, ALIEN_AS) : null,
    stamp: has("imports", "stamp", r) ? text("imports", "stamp", r) : null,
    seal: has("imports", "seal", r) ? text("imports", "seal", r) : null,
  }));
  const externalFiles = rows("external_file").map((r) => ({ guid: g(num("external_file", "entity", r)), path: text("external_file", "path", r) }));
  const folders = rows("shelf_folder").map((r) => ({
    guid: g(num("shelf_folder", "entity", r)),
    parent: has("shelf_folder", "parent_folder", r) ? g(num("shelf_folder", "parent_folder", r)) : null,
  }));
  const items = rows("shelf_item").map((r) => ({
    guid: g(num("shelf_item", "entity", r)),
    target: g(num("shelf_item", "target", r)),
    kind: text("shelf_item", "kind", r),
    folder: has("shelf_item", "folder", r) ? g(num("shelf_item", "folder", r)) : null,
    order: num("shelf_item", "order", r),
  }));
  return { own, imports, externalFiles, shelf: { folders, items } };
}

/**
 * 是这一种资源的实体行：`<种类>.entity` 那一列（只这一列进头）。I32、[行]、每格在 entity 的范围里。
 * 这一列没写、这张表别的程序的数组也没写 = 零行；别的写了它没写 = 读不懂（引用列不能省）。
 */
function kindRows(header: SafeHeader, bytes: Uint8Array, mine: (n: string) => boolean, kind: string, entityRows: number, what: string): number[] {
  const name = `${kind}.entity`;
  const a = header.arrays.get(name);
  if (!a || !mine(name)) {
    const other = [...header.arrays.keys()].find((n) => n.startsWith(`${kind}.`) && ALL_SPECS.has(n) && mine(n));
    if (other) throw new FileFormatError(`${what}: ${name} is not written, but ${other} is`);
    return [];
  }
  if (a.dtype !== "I32" || a.shape.length !== 1) throw new FileFormatError(`${what}: ${name} is ${a.dtype} ${JSON.stringify(a.shape)}, the contract says I32 [rows]`);
  let t;
  try { t = tensorAt(bytes, header, name); } catch (e) { throw new FileFormatError(`${what}: ${e instanceof Error ? e.message : String(e)}`); }
  const out = Array.from(t.data as Int32Array);
  out.forEach((r, i) => { if (!(r >= 0 && r < entityRows)) throw new FileFormatError(`${what}: ${name} row ${i} points at entity row ${r}, which has ${entityRows} rows`); });
  return out;
}
