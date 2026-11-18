// lib/file-format/reader.ts —— 只读地打开一份工程文件（.catsup，zip）：块的名单、目录、取几列、用到了谁、桌面和派生的条目（第 2 集刀 3 第二段乙）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 第 5.3 节、12.2；施工单第二十七、二十八节。
// 词（施工单第二十四节）：整份 .catsup = 工程文件；zip 里的每一项 = 条目；块 = 工件的条目里存盘和装载的那些。
//
// · 打开只读文件末尾的目录、清单、workpiece/common.safetensors（块的名单）。别的一个字节都不碰。
//   读不出块的名单（common 的数组坏了）= 打不开；别的毛病都不拒读（第二十八节第 3 条）。
// · 规矩的检查（rules.ts，和能改的那条路同一份）什么时候做（第二十八节第 2 条）：
//   common 打开时查；别的块（存部件的块、几何）第一次被取数时整块读一遍、查、记着（只查一次）；directory()、scanUses() 不触发。
//   刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿——块的名单从 definition.file（带 .has）、part_block.file、texture.file 来；
//   存部件的块只解开头就数得出「在哪个定义里摆着谁、用哪一层」（paths.ts NAMES_FIRST），孤儿（orphans）靠它。
//   查出来的毛病进 issues()，并发一份 why: "issues" 的单子；数据照样给。整块读的那一遍算在 readStats().checkInflated 里。
// · 取（take）：只解到最后一个点了名的数组为止（第一次取除外，见上一条）；省掉的照说明铺满；I64 交回 Float64Array（精确，超 ±2^53 = 抛、点名哪一行）。
//   记号：表的块 = 这一列的戳（stamps.ts，和装进来之后同一列的记号一样）；几何的块 = 这一块的戳。
// · 下划线开头的方法是库里用的（ProjectFile 接着这一份读），不算对外的口子。
// · 人的东西（第三段，edited by Claude Opus 5.5 2026-11-17；施工单第三十七节）：哪些名字归程序只问 names.ts / custom.ts。
//   名单 custom() 只报读过的块，另说还有几块没看（第 15 条）；全扫 scanCustom 是人点了才跑的，异步、能中断。
//   清单里不认识的键记着原样的字（第 9 条）；不认识的条目记着路径（存盘原样抄，project-file.ts）。
//   取（take）只给程序的名字；人的数组用 takeRaw（原样的字节，不解释）。
// 本文件不 import lib/undo-tables（连 import type 也不许；守卫 test/file-format-guard.test.ts）。

import { ZipReader, SourceReadError, headerSize, parseHeader, rawAt, tensorAt, type AnyDtype, type ByteSource, type Dtype, type SafeHeader, type Tensor, type ZipCodec } from "../binary-layout/index.ts";
import { COMMON_BLOCK, COMMON_PATH, CONTRACT, CONVENTIONS, MANIFEST_PATH, NAMES_FIRST, blockId, isDeskPath, isDerivedPath, type BlockId, type BlockKind } from "./paths.ts";
import { BlockFormatError, arraySpec, exactI64, guidText } from "./table-arrays.ts";
import { brokenPersonRefs, decodeTablesBlock, geometryCustomItems, geometryMine, personEntityRefs, type CustomItem, type DecodedBlock } from "./custom.ts";
import { declaredCustom, isDeclaredCustom, isReservedTableArray } from "./names.ts";
import { fillOmitted, parseOmitted } from "./omitted.ts";
import { EMPTY_LINKS, blockLinks, checkBlock, decodedView, findOrphans, type BlockLinks, type BlockView, type ContractIssue, type OrphanAnswer, type ResolveKind } from "./rules.ts";
import { fileLookup, geometrySlotIssues, usersIn, type FileBlockEntry, type FileLookup, type Resolved, type UsersAnswer } from "./file-index.ts";
import { checkGeometryBlock, usedSlotCodes } from "./geometry-check.ts";
import { columnStamp, stampOf, type Token } from "./stamps.ts";
import { BlockMissingError, FileFormatError } from "./errors.ts";

// ───────────── 对外的形状 ─────────────

export interface ReaderOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。同步、异步都行。 */
  readonly codec: ZipCodec;
}

export interface BlockInfo {
  /** 块的身份 = 种类 + 谁的（paths.ts blockId；刀 5 甲）。 */
  readonly id: BlockId;
  readonly kind: BlockKind;
  /** 这一块是谁的：common 里所属那一行的 GUID；common 自己 = null。 */
  readonly owner: string | null;
  readonly path: string;
  readonly loaded: boolean;
  /** 来源里有这一块（没装的块从这里读、存盘时从这里抄）。 */
  readonly inFile: boolean;
  /** 刀 1c：口岸块和它带的块属于哪个口岸（外面的文件那一行的 GUID）；自己的块没有这一栏。 */
  readonly port?: string;
  /**
   * 这一块身份重了（同一个 GUID 写在两行实体上）= 为什么；落在这一块里的东西按 GUID 问 = 断的引用（施工单第二十九节第 2 处）。
   * 只在这一块的看法在手里时知道：common、口岸块（打开时读的）、装着的块。没写 = 没重或者还不知道。
   */
  readonly broken?: string;
}

export interface Directory {
  readonly block: BlockId;
  readonly path: string;
  /** owner：reserved = 程序的（契约定义了、文件又没写明是人的）；custom = 人的（是哪一种看 custom()，那要读数据，这里只看头）。 */
  readonly arrays: readonly { readonly name: string; readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly bytes: number; readonly owner: "reserved" | "custom" }[];
  readonly meta: Readonly<Record<string, string>>;
}

/** 人的数组原样的字节（拷贝，归拿的人）+ 记号。 */
export interface TakenRaw { readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly raw: Uint8Array; readonly token: Token }

/** 名单（第三十七节第 15 条）：只有读过的块。unread = 还没看的块（scanCustom 去看）；unreadable = 看了、结构读不懂的块（毛病在 issues() 里）。 */
export interface CustomListing { readonly items: readonly CustomItem[]; readonly unread: number; readonly unreadable: readonly BlockId[] }

/** 清单里不认识的一个键：原样的字。 */
export interface ManifestKey { readonly key: string; readonly raw: string; readonly duplicated: boolean }

/** 取到的一个数组：普通的数组（拷贝，归拿的人）+ 它的记号。I64 交回 Float64Array（dtype 照文件写 I64）。 */
export interface Taken {
  readonly dtype: Dtype;
  readonly shape: readonly number[];
  readonly data: Float64Array | Int32Array | Uint8Array;
  readonly token: Token;
}

/** 谁在用这个 GUID 的答案（file-index.ts usersIn）。 */
export type { UsersAnswer, Resolved } from "./file-index.ts";

export interface ScanStats { readonly blocks: number; readonly compressedRead: number; readonly inflated: number; readonly ms: number }

/** 读了多少。checkInflated = 第一次取一块时为了查规矩整块解开的字节（第二十八节第 7 条：多读的就在这里面）。 */
export interface ReadStats { readonly compressedRead: number; readonly inflated: number; readonly rawCopied: number; readonly directoryBytes: number; readonly checkInflated: number }

/** 状态变化的单子（不是 Doc 里的变化）。 */
export type FileEvent =
  /** 装进来一块（记号 = 文件的戳，内容没变）。 */
  | { readonly why: "load"; readonly block: BlockId; readonly token: Token }
  /** 换了来源（adopt）：没装的块里戳变了的那些。 */
  | { readonly why: "source"; readonly restamped: readonly { readonly block: BlockId; readonly from: Token; readonly to: Token }[] }
  /** 查出了规矩的毛病（第二十八节第 3 条）：数据照样给，毛病在这里、也在 issues()。 */
  | { readonly why: "issues"; readonly block: BlockId; readonly issues: readonly ContractIssue[] };

/** 手上没有（没装的块）：peek / bytes 的回答。 */
export const NOT_LOADED: unique symbol = Symbol("not loaded");

// ───────────── 清单 ─────────────

/** 存盘写的清单。carried = 来源里不认识的键（原样的字，接在后面，第三十七节第 9 条）。 */
export function manifestBytes(savedBy: string, carried: readonly ManifestKey[] = []): Uint8Array {
  const base = JSON.stringify({ contract: CONTRACT, saved_by: savedBy, conventions: CONVENTIONS }, null, 2);
  const extra = carried.map((k) => `,\n  ${JSON.stringify(k.key)}: ${k.raw}`).join("");
  return new TextEncoder().encode(base.slice(0, -2) + extra + "\n}\n");
}

/**
 * 一个 JSON 对象最外一层的键和值原样的字（只切最外一层；值里面不动）。text 已经 JSON.parse 过（合法）。
 * 同一个键写了几次：留最后一次（和 JSON.parse 一样），duplicated 记着。
 */
export function topLevelEntries(text: string): ManifestKey[] {
  const out = new Map<string, { raw: string; n: number }>();
  let i = 0;
  const WS = " \t\n\r";
  const ws = () => { while (i < text.length && WS.includes(text[i])) i++; };
  const str = (): string => { const b = i++; while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1; i++; return text.slice(b, i); };
  ws();
  i++;   // {
  ws();
  if (text[i] === "}") return [];
  for (;;) {
    ws();
    const key = JSON.parse(str()) as string;
    ws(); i++; ws();   // :
    const b = i;
    let depth = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '"') { str(); continue; }
      if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") { if (depth === 0) break; depth--; }
      else if (c === "," && depth === 0) break;
      i++;
    }
    let e = i;
    while (e > b && WS.includes(text[e - 1])) e--;
    const was = out.get(key);
    out.set(key, { raw: text.slice(b, e), n: (was?.n ?? 0) + 1 });
    if (text[i] === ",") { i++; continue; }
    break;
  }
  return [...out].map(([key, v]) => ({ key, raw: v.raw, duplicated: v.n > 1 }));
}

const KNOWN_MANIFEST = new Set(["contract", "saved_by", "conventions"]);

/** 读清单：契约的号、约定逐条比。不对 = 明说打不开（第 28、64 条）。返回不认识的键（原样的字）。 */
export function readManifest(bytes: Uint8Array): ManifestKey[] {
  let m: unknown, text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); m = JSON.parse(text); } catch (e) { throw new FileFormatError(`${MANIFEST_PATH} is not JSON: ${e instanceof Error ? e.message : String(e)}`); }
  if (!m || typeof m !== "object" || Array.isArray(m)) throw new FileFormatError(`${MANIFEST_PATH} is not an object`);
  const o = m as Record<string, unknown>;
  if (typeof o.contract !== "number") throw new FileFormatError(`${MANIFEST_PATH} has no contract number`);
  if (o.contract > CONTRACT) throw new FileFormatError(`this file is contract ${o.contract}, newer than this program (contract ${CONTRACT}); it cannot be opened here`);
  if (o.contract !== CONTRACT) throw new FileFormatError(`this file is contract ${o.contract}; this program reads contract ${CONTRACT} only (older files go through the converter)`);
  const c = o.conventions;
  if (!c || typeof c !== "object" || Array.isArray(c)) throw new FileFormatError(`${MANIFEST_PATH} has no conventions`);
  const cc = c as Record<string, unknown>;
  const bad: string[] = [];
  for (const k of Object.keys(CONVENTIONS)) if (cc[k] !== CONVENTIONS[k]) bad.push(k in cc ? `${k}: the file says ${JSON.stringify(cc[k])}, this program means ${JSON.stringify(CONVENTIONS[k])}` : `${k}: missing in the file`);
  for (const k of Object.keys(cc)) if (!(k in CONVENTIONS)) bad.push(`${k}: a convention this program does not know (${JSON.stringify(cc[k])})`);
  if (bad.length) throw new FileFormatError(`the file's conventions differ from this program's; it cannot be read as written:\n  ` + bad.join("\n  "));
  return topLevelEntries(text).filter((k) => !KNOWN_MANIFEST.has(k.key));
}

// ───────────── 只读的工程文件 ─────────────

/** geo = 几何的块：common 里 definition.kind 那一格（哪些名字是保留的跟着它）。port = 属于哪个口岸（刀 1c）。 */
type FileBlock = Omit<FileBlockEntry, "id">;
/** 打开时读的口岸块（刀 1c）：解出来的；读不懂 / 不在 = dec null，毛病在 issue。 */
interface PortRead { readonly owner: string; readonly path: string; readonly dec: DecodedBlock | null; readonly issue?: ContractIssue }

/** 没装的块取头时第一次解多少：头一般比这短；整块比这短就整块一次解完（规模报数第二段甲）。 */
export const HEAD_GUESS = 4096;

export class ProjectReader {
  readonly source: ByteSource;
  private readonly _zip: ZipReader;
  private readonly _manifest: Uint8Array;
  /** 来源里 common 的样子（块的名单、resolve 从这里来）。不交给 Doc（装 common 时重新解一份）。 */
  private readonly _common: DecodedBlock;
  private readonly _fileBlocks = new Map<BlockId, FileBlock>();
  /** 跨块的问法（file-index.ts）：GUID 是什么、定义的老家、槽的代号（口岸里嵌入的定义的也在）。来源不会变，打开时建一个。 */
  private readonly _ix: FileLookup;
  /** 打开时读的口岸块（刀 1c，统筹定：打开时把每个口岸块读进来）。 */
  private readonly _ports = new Map<BlockId, PortRead>();
  private readonly _desk: string[] = [];
  private readonly _derived: string[] = [];
  /** 不认识的条目（存盘原样抄）。 */
  private readonly _unknownEntries: string[] = [];
  private readonly _manifestKeys: readonly ManifestKey[];
  /** 读过的块里人的东西（common 打开时就有）。 */
  private readonly _customOf = new Map<BlockId, readonly CustomItem[]>();
  /** 看过、结构读不懂的块。 */
  private readonly _unreadable = new Set<BlockId>();
  private readonly _scanned = new Map<BlockId, BlockLinks>();
  private _commonLinks: BlockLinks | null = null;
  /** 查过规矩的块 → 查出来的毛病（空 = 没毛病）。 */
  private readonly _checked = new Map<BlockId, readonly ContractIssue[]>();
  private readonly _checking = new Map<BlockId, Promise<Uint8Array>>();
  private readonly _issues: ContractIssue[] = [];
  private readonly _listeners = new Set<(e: FileEvent) => void>();
  private _checkInflated = 0;

  private constructor(source: ByteSource, zip: ZipReader, manifest: Uint8Array, common: DecodedBlock, ports: ReadonlyMap<BlockId, PortRead>) {
    this.source = source;
    this._zip = zip;
    this._manifest = manifest;
    this._common = common;
    this._manifestKeys = readManifest(manifest);
    const v = decodedView(common);
    for (const [id, pr] of ports) this._ports.set(id, pr);
    this._ix = fileLookup(v, (_o, id) => { const d = this._ports.get(id)?.dec; return d ? decodedView(d) : null; });
    // 块的名单：来源不会变，打开时现算一遍记着（能改的那边不缓存，QI-6）
    for (const { id, ...b } of this._ix.blocks()) this._fileBlocks.set(id, b);
    this._customOf.set("common", brokenPersonRefs(common.items, v, personEntityRefs(common.decls), (g) => this.resolve(g)));
    const known = new Set([MANIFEST_PATH, COMMON_PATH, ...[...this._fileBlocks.values()].map((b) => b.path)]);
    for (const e of zip.entries()) {
      if (known.has(e.path)) continue;
      if (isDeskPath(e.path)) this._desk.push(e.path);
      else if (isDerivedPath(e.path)) this._derived.push(e.path);
      else this._unknownEntries.push(e.path);
    }
    // common 打开时查（第二十八节第 2 条）
    this._record("common", checkBlock(v, { block: "common", kind: "common", resolve: (g) => this.resolve(g), ports: this._ix.ports }));
    // 口岸块打开时读、查（刀 1c）：读不懂 = 毛病点名，文件照样打开；它带的块不进名单（条目当不认识的原样抄）
    for (const [id, pr] of this._ports) {
      if (!this._fileBlocks.has(id)) continue;   // 名单里没有它（身份撞了）：embed-identity 已经点名
      if (!pr.dec) { this._unreadable.add(id); this._record(id, pr.issue ? [pr.issue] : []); continue; }
      const pv = decodedView(pr.dec);
      this._customOf.set(id, brokenPersonRefs(pr.dec.items, pv, personEntityRefs(pr.dec.decls), this._resolverOf(id)));
      this._record(id, checkBlock(pv, { block: id, kind: "embed", owner: pr.owner, resolve: this._resolverOf(id), importOf: (g) => this._ix.importOf(g), lookupBroken: this._ix.commonBroken }));
    }
  }
  /** 一块该用的查法（刀 1c）：口岸块和它带的块先看口岸里的内容。 */
  _resolverOf(id: BlockId): ResolveKind { return this._ix.resolverFor(this._fileBlocks.get(id)?.port); }
  /** 打开时读的口岸块（库里用：ProjectFile 没装它时照这一份看）。读不懂 / 不在 = null。 */
  _portDecoded(id: BlockId): DecodedBlock | null { return this._ports.get(id)?.dec ?? null; }

  /** 读文件末尾的目录、清单、common。别的不碰。不是 zip / 契约号不对 / 约定不同 / 块的名单读不出来 = FileFormatError；来源读不出来 = SourceReadError。 */
  static async open(source: ByteSource, opts: ReaderOptions): Promise<ProjectReader> {
    let zip: ZipReader;
    try { zip = await ZipReader.open(source, opts.codec); } catch (e) { throw asFileError(e, "this is not a project file"); }
    return ProjectReader._fromZip(zip);
  }
  /** 库里用：目录已经读好了（adopt 先拿目录对回执）。 */
  static async _fromZip(zip: ZipReader): Promise<ProjectReader> {
    if (!zip.has(MANIFEST_PATH)) throw new FileFormatError(`no ${MANIFEST_PATH}: this is not a contract ${CONTRACT} file`);
    let manifest: Uint8Array;
    try { manifest = await zip.read(MANIFEST_PATH); } catch (e) { throw asFileError(e, MANIFEST_PATH); }
    readManifest(manifest);
    if (!zip.has(COMMON_PATH)) throw new FileFormatError(`no ${COMMON_PATH} in the file`);
    let bytes: Uint8Array;
    try { bytes = await zip.read(COMMON_PATH); } catch (e) { throw asFileError(e, COMMON_PATH); }
    const e = zip.info(COMMON_PATH);
    let common: DecodedBlock;
    try { common = decodeTablesBlock(bytes, COMMON_PATH, stampOf(e.crc32, e.size), "common"); } catch (err) {
      throw new FileFormatError(`the block list cannot be read, so the file cannot be opened: ${err instanceof Error ? err.message : String(err)}`);
    }
    // 口岸块（刀 1c，统筹定）：打开时都读进来——它带的块的路径写在它里面。读不懂 / 不在 = 毛病点名，文件照样打开。
    const ports = new Map<BlockId, PortRead>();
    const cv = decodedView(common), be = cv.num("embed_block", "entity");
    for (const r of cv.rows("embed_block")) {
      const owner = cv.guid(be[r]), id = blockId("embed", owner), path = cv.text("embed_block", "file", r);
      if (ports.has(id)) continue;
      if (!zip.has(path)) { ports.set(id, { owner, path, dec: null, issue: { code: "block-missing", block: id, detail: `the embed block of ${owner} should be "${path}", which is not in the file` } }); continue; }
      let pb: Uint8Array;
      try { pb = await zip.read(path); } catch (err) { throw asFileError(err, `embed block ${id} (${path})`); }
      const pe = zip.info(path);
      try { ports.set(id, { owner, path, dec: decodeTablesBlock(pb, `${id} (${path})`, stampOf(pe.crc32, pe.size), id) }); } catch (err) {
        if (!(err instanceof BlockFormatError)) throw err;
        ports.set(id, { owner, path, dec: null, issue: { code: "block-format", block: id, detail: err.message } });
      }
    }
    return new ProjectReader(zip.source, zip, manifest, common, ports);
  }

  // ───────────── 块的名单 ─────────────

  /** 来源里有哪些块（common + 每个带 file 的资源）。 */
  blocks(): BlockInfo[] {
    const out: BlockInfo[] = [this.block(COMMON_BLOCK)];
    for (const id of this._fileBlocks.keys()) out.push(this.block(id));
    return out;
  }
  block(id: BlockId): BlockInfo {
    if (id === COMMON_BLOCK) { const br = this._ix.commonBroken; return { id, kind: "common", owner: null, path: COMMON_PATH, loaded: false, inFile: true, ...(br !== null ? { broken: br } : {}) }; }
    const b = this._fileBlocks.get(id);
    if (!b) throw new FileFormatError(`no block ${id} (blocks are common and the resources with a file)`);
    const br = b.kind === "embed" ? this._ix.portBroken(b.owner) : null;
    return { id, kind: b.kind, owner: b.owner, path: b.path, loaded: false, inFile: this._zip.has(b.path), ...(b.port !== undefined ? { port: b.port } : {}), ...(br !== null ? { broken: br } : {}) };
  }
  /** 那一块的条目的戳 "z:<crc>:<长度>"（zip 目录里的，不读数据）。条目不在 = BlockMissingError。 */
  stamp(id: BlockId): Token { const e = this._zip.info(this._pathOf(id)); return stampOf(e.crc32, e.size); }

  /**
   * 人的东西的名单（第三十七节第 15 条）：清单里不认识的键、不认识的条目、读过的块里的（common 打开时读过；存部件的块、几何第一次被取数时读）。
   * 不为它去读块：unread = 还有几块没看（scanCustom 去看）。存的时候都原样带着（人删了的除外）。
   */
  custom(): CustomListing {
    const items: CustomItem[] = [];
    for (const k of this._manifestKeys) items.push(manifestItem(k));
    for (const path of this._unknownEntries) items.push(entryItem(path, this._zip.info(path).compressedSize));
    let unread = 0;
    for (const b of this.blocks()) {
      if (b.kind === "texture") continue;
      const got = this._customOf.get(b.id);
      if (got) items.push(...got);
      else if (!this._unreadable.has(b.id)) unread++;
    }
    return { items, unread, unreadable: [...this._unreadable] };
  }
  /** 把还没看的块看一遍（人点了才跑）：存部件的块整块读一遍、查规矩（只查一次，和第一次取数一样）；几何只解开头。能中断（signal：抛 AbortError，看过的记着）。 */
  async scanCustom(opts?: { readonly signal?: AbortSignal }): Promise<CustomListing> {
    for (const b of this.blocks()) {
      if (b.kind === "texture" || b.kind === "common" || this._customOf.has(b.id) || this._unreadable.has(b.id)) continue;
      abortCheck(opts?.signal);
      if (!b.inFile) { this._unreadable.add(b.id); continue; }
      await this._customScanOne(b.id);
    }
    abortCheck(opts?.signal);
    return this.custom();
  }
  /** 查出来的规矩的毛病（第二十八节第 3 条）：打开时查了 common；别的块第一次被取数时查。 */
  issues(): readonly ContractIssue[] { return this._issues.slice(); }
  onEvent(cb: (e: FileEvent) => void): () => void { this._listeners.add(cb); return () => { this._listeners.delete(cb); }; }

  readStats(): ReadStats { const s = this._zip.stats; return { compressedRead: s.compressedRead, inflated: s.inflated, rawCopied: s.rawCopied, directoryBytes: s.directoryBytes, checkInflated: this._checkInflated }; }

  // ───────────── 目录、只读地取 ─────────────

  /** 一块里有哪些数组、各多大、归谁。只解开头（第 70 条）。不查规矩。 */
  async directory(id: BlockId): Promise<Directory> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const { header } = await this._head(id);
    return directoryOf(id, b.path, header, this._mineOf(id, header));
  }

  /**
   * 点名取一块的几个数组（拷贝）。没有这个数组 = 抛（第 68 条）。
   * 第一次取一块（common 以外）= 整块读一遍、查规矩（第二十八节第 2 条），从读到的那一份里给；之后只解到最后一个点了名的数组为止。
   */
  async take(id: BlockId, names: readonly string[]): Promise<Map<string, Taken>> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const stamp = this.stamp(id);
    const whole = await this._checkOnce(id);
    let header: SafeHeader, bytes: Uint8Array;
    if (whole) { header = parseHeaderOf(whole, id); bytes = whole; }
    else ({ header, bytes } = await this._head(id, () => names));
    return takeArrays(id, header, bytes, names, b.kind === "geometry" ? () => stamp : (n) => arrayToken(stamp, n), this._mineOf(id, header));
  }

  /** 点名取一块里人的数组：原样的字节（拷贝），不解释、不铺省掉的（程序的名字用 take）。和 take 一样，第一次取一块整块读、查规矩。 */
  async takeRaw(id: BlockId, names: readonly string[]): Promise<Map<string, TakenRaw>> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const stamp = this.stamp(id);
    const whole = await this._checkOnce(id);
    let header: SafeHeader, bytes: Uint8Array;
    if (whole) { header = parseHeaderOf(whole, id); bytes = whole; }
    else ({ header, bytes } = await this._head(id, () => names));
    return takeRawArrays(id, header, bytes, names, b.kind === "geometry" ? () => stamp : (n) => arrayToken(stamp, n), this._mineOf(id, header));
  }

  // ───────────── 引用 ─────────────

  /** 一个 GUID 在来源的 common 里是什么（带哪种资源类的表；从别处来的（链接、嵌入）= "alien:<as>"；"other" = 住在 common、不是资源）。找不到 = null（断的引用）。 */
  resolve(guid: string): string | null { return this._ix.resolveWhy(guid).kind; }
  /** 同 resolve，断的引用写明为什么（找不到、只有占位行、common 身份重了）。 */
  resolveWhy(guid: string): Resolved { return this._ix.resolveWhy(guid); }
  /** 一个定义的部件存在哪一块：那一块所属定义的 GUID（自成一块的 = 它自己；嵌入的定义在它的口岸块里找）。不是定义、没写对 = null。 */
  homeOf(definition: string): string | null { return this._ix.homeOf(definition); }
  /** 一个定义的槽的代号（库里用：ProjectFile 还没装 common 时查几何）。嵌入的定义的槽在它的口岸块里（刀 1c）。 */
  _slotsOf(definition: string): ReadonlyMap<string, ReadonlySet<number>> | undefined { return this._ix.slotsOf(definition); }
  /** 来源里有槽的定义（ProjectFile 落定前查「删了槽、几何没装」用；edited by Claude Opus 5.5 2026-11-18）。 */
  _slotOwners(): Iterable<string> { return this._ix.slotOwners(); }
  /** 来源的跨块问法（库里用：ProjectFile 没装 common 时）。 */
  get _lookup(): FileLookup { return this._ix; }
  /** 来源的 common 的看法（库里用：ProjectFile 没装 common 时问「谁在用」）。 */
  get _commonView(): BlockView { return decodedView(this._common); }

  /** 一块用到了外面的谁。没读过名单 = null。几何的块、贴图的块不指着外面（施工单第十八节），不用读。 */
  linksOf(id: BlockId): BlockLinks | null {
    const b = this.block(id);
    if (b.kind === "texture" || b.kind === "geometry") return EMPTY_LINKS;
    if (b.kind === "common") return (this._commonLinks ??= blockLinks(decodedView(this._common), "common"));
    if (b.kind === "embed") { const d = this._ports.get(id)?.dec; return d ? blockLinks(decodedView(d), "embed") : null; }   // 读不懂 = 不知道（usersOf 不完整）
    return this._scanned.get(id) ?? null;
  }

  /** 把块的名单读一遍（只解开头，不查规矩）。返回读了多少。 */
  scanUses(): Promise<ScanStats> { return this._scanIds(this.blocks().map((b) => b.id)); }

  /**
   * 谁在用这个 GUID（哪几块的名单里有它）。还有没读过的块 = complete false。
   * 存部件的块里只经 part.in 指着它的不算（那是这个定义里面的部件，不是用它；施工单第四十节第 8 处）。
   */
  usersOf(guid: string): UsersAnswer {
    // 第 ③ 段（提案 8.7）：common、口岸块直接问它们的看法；存部件的块照读过的名单
    return usersIn(guid, this.blocks(), (b) => {
      if (b.kind === "common") return { view: decodedView(this._common) };
      if (b.kind === "embed") { const d = this._ports.get(b.id)?.dec; return d ? { view: decodedView(d) } : null; }
      const l = this._scanned.get(b.id);
      return l ? { links: l } : null;
    });
  }

  /** 孤儿（契约第四稿第七节第 7 条；rules.ts findOrphans）。还有没读过名单的块 = complete false、名单空（先 scanUses）。 */
  orphans(): OrphanAnswer {
    const parts: BlockLinks[] = [], ports: BlockView[] = [];
    for (const b of this.blocks()) {
      if (b.kind === "embed") {   // 刀 1c：口岸里的内容的引用一样走；读不懂的口岸 = 答不了
        const d = this._ports.get(b.id)?.dec;
        if (!d) return { complete: false, orphans: [] };
        ports.push(decodedView(d));
        continue;
      }
      if (b.kind !== "parts") continue;
      const l = this.linksOf(b.id);
      if (!l) return { complete: false, orphans: [] };
      parts.push(l);
    }
    return { complete: true, orphans: findOrphans(decodedView(this._common), parts, ports) };
  }

  // ───────────── 桌面、派生 ─────────────

  /** 来源里的桌面条目（workbench/…、thumbnail.jpg）：数据层不解释。存盘时上层要交回或者明着说删。 */
  workbenchEntries(): readonly string[] { return this._desk.slice(); }
  /** 来源里的派生条目（derived/…）：数据层不解释。存盘时没交回 = 丢掉。 */
  derivedEntries(): readonly string[] { return this._derived.slice(); }
  /** 读一个桌面或派生的条目（原样的字节）。 */
  async readEntry(path: string): Promise<Uint8Array> {
    if (!this._desk.includes(path) && !this._derived.includes(path)) throw new FileFormatError(`"${path}" is not a workbench or derived entry of this file`);
    return this._zip.read(path);
  }

  // ───────────── 库里用（ProjectFile 接着这一份读）─────────────

  get _zipReader(): ZipReader { return this._zip; }
  get _manifestBytes(): Uint8Array { return this._manifest; }
  /** 清单里不认识的键（原样的字）。 */
  get _manifestCarried(): readonly ManifestKey[] { return this._manifestKeys; }
  /** 不认识的条目。 */
  get _unknownEntryPaths(): readonly string[] { return this._unknownEntries; }
  /** 读过的块里人的东西（没读过 = undefined）。 */
  _customItems(id: BlockId): readonly CustomItem[] | undefined { return this._customOf.get(id); }
  _isUnreadable(id: BlockId): boolean { return this._unreadable.has(id); }
  /** 看一块里人的东西（scanCustom 的一块）：存部件的块整块读、查；几何只解开头。 */
  async _customScanOne(id: BlockId): Promise<void> {
    const b = this.block(id);
    if (this._customOf.has(id) || this._unreadable.has(id)) return;
    if (b.kind === "parts") { await this._checkOnce(id); return; }
    if (b.kind !== "geometry") return;
    try { const { header } = await this._head(id); this._customOf.set(id, geometryCustomItems(header, this._geo(id), id)); }
    catch (e) { if (!(e instanceof FileFormatError)) throw e; this._unreadable.add(id); }
  }
  /** 几何的块的种类（common 里 definition.kind）；不是几何 = null。 */
  _geo(id: BlockId): string | null { return this._fileBlocks.get(id)?.geo ?? null; }
  /** 这一块里哪些名字归程序。 */
  _mineOf(id: BlockId, h: SafeHeader): (name: string) => boolean {
    return this.block(id).kind === "geometry" ? geometryMine(h, this._geo(id)) : tableMine(h);
  }
  /** 来源里有没有这一块的条目。 */
  _has(id: BlockId): boolean { if (id === COMMON_BLOCK) return true; const b = this._fileBlocks.get(id); return !!b && this._zip.has(b.path); }
  /** 来源里这一块的路径（按 GUID）。条目不在 = BlockMissingError。 */
  _pathOf(id: BlockId): string {
    if (id === COMMON_BLOCK) return COMMON_PATH;
    const b = this._fileBlocks.get(id);
    if (!b) throw new FileFormatError(`no block ${id} in the source`);
    if (!this._zip.has(b.path)) throw new BlockMissingError(id, b.kind, b.path);
    return b.path;
  }
  /** 查过规矩的话，查出来的毛病；没查过 = undefined。 */
  _issuesOf(id: BlockId): readonly ContractIssue[] | undefined { return this._checked.get(id); }
  /** 整块读出来（不压的字节）；没查过规矩的顺便查、记着。 */
  async _readChecked(id: BlockId): Promise<Uint8Array> {
    const whole = await this._checkOnce(id);
    return whole ?? this._readWhole(id);
  }
  async _readWhole(id: BlockId): Promise<Uint8Array> {
    const path = this._pathOf(id);
    try { return await this._zip.read(path); } catch (e) { throw asFileError(e, `block ${id} (${path})`); }
  }
  /** 读过名单的话，这一块用到了谁。 */
  _scannedLinks(id: BlockId): BlockLinks | null { return this._scanned.get(id) ?? null; }
  /** 这一块装进能改的那一份了：读过的名单放掉（装着的表才是真相，留着的会变旧；施工单第三十一节第 3 条，edited by Claude Opus 5.5 2026-11-18）。 */
  _forgetScanned(id: BlockId): void { this._scanned.delete(id); }
  /** 读这几块的名单（没读过的存部件的块；common、几何、贴图不读）。 */
  async _scanIds(ids: readonly BlockId[]): Promise<ScanStats> {
    const t0 = performance.now();
    const s0 = this.readStats();
    let n = 0;
    for (const id of ids) {
      const b = this.block(id);
      if (b.kind !== "parts" || this._scanned.has(id)) continue;
      if (!b.inFile) throw new BlockMissingError(id, b.kind, b.path);
      this._scanned.set(id, await this._partLinks(id));
      n++;
    }
    const s1 = this.readStats();
    return { blocks: n, compressedRead: s1.compressedRead - s0.compressedRead, inflated: s1.inflated - s0.inflated, ms: performance.now() - t0 };
  }

  // ───────────── 内部 ─────────────

  /**
   * 没查过规矩的块：整块读一遍、查、记着，返回读到的字节；查过了 = null。common 打开时查过。
   * 正在查（同一块同时被要两次，第 79 条）= 等那一次、拿它读到的那一份的拷贝（来源只读一次）；那一次出错 = 一样的错，再要能重来。
   */
  private async _checkOnce(id: BlockId): Promise<Uint8Array | null> {
    if (this._checked.has(id)) return null;
    const going = this._checking.get(id);
    if (going) return (await going).slice();
    const p = this._checkWhole(id).finally(() => this._checking.delete(id));
    this._checking.set(id, p);
    return p;
  }
  private async _checkWhole(id: BlockId): Promise<Uint8Array> {
    const b = this.block(id);
    const bytes = await this._readWhole(id);
    this._checkInflated += bytes.length;
    let issues: ContractIssue[] = [];
    if (b.kind === "parts") {
      try {
        const dec = decodeTablesBlock(bytes, `${id} (${b.path})`, this.stamp(id), id);
        const dv = decodedView(dec);
        this._customOf.set(id, brokenPersonRefs(dec.items, dv, personEntityRefs(dec.decls), this._resolverOf(id)));
        const fb = this._fileBlocks.get(id)!;
        issues = checkBlock(dv, { block: id, kind: "parts", owner: fb.owner, resolve: this._resolverOf(id), home: (g) => this.homeOf(g), embedded: fb.port !== undefined, lookupBroken: this._ix.brokenFor(fb.port) });
      } catch (e) {
        if (!(e instanceof BlockFormatError)) throw e;
        this._unreadable.add(id);
        issues = [{ code: "block-format", block: id, detail: e.message }];
      }
    } else if (b.kind === "geometry") {
      issues = checkGeometryBlock(bytes, this._geo(id)).map((i) => ({ code: "geometry-structure" as const, block: id, detail: `${i.array}: ${i.detail}` }));
      let h: SafeHeader | null = null;
      try { h = parseHeader(bytes, bytes.length); this._customOf.set(id, geometryCustomItems(h, this._geo(id), id)); } catch { this._unreadable.add(id); }   // 头读不懂：checkGeometryBlock 已经记成毛病
      // 面上的槽的代号在那个定义的槽里（施工单第十八节第 4 条，edited by Claude Opus 5.5 2026-11-18）；结构不过的不再往下看
      const fb = this._fileBlocks.get(id);
      if (h && !issues.length) issues.push(...geometrySlotIssues(this._ix, id, fb?.owner, fb?.port, () => usedSlotCodes(bytes, this._geo(id))));
    }
    this._record(id, issues);
    return bytes;
  }
  private _record(id: BlockId, issues: readonly ContractIssue[]): void {
    this._checked.set(id, issues);
    if (!issues.length) return;
    this._issues.push(...issues);
    const e: FileEvent = { why: "issues", block: id, issues };
    for (const cb of [...this._listeners]) cb(e);
  }

  /**
   * 一块的头：只解开头——先解 HEAD_GUESS 个字节（整块更小就整块），头更长再解到头的结尾；want 给了就再解到它点名的数组里最靠后的那个的结尾为止。
   * bytes = 解出来的那一段（从块的开头起）。
   */
  async _head(id: BlockId, want?: (h: SafeHeader) => readonly string[]): Promise<{ header: SafeHeader; bytes: Uint8Array }> {
    const path = this._pathOf(id);
    const zip = this._zip;
    const size = zip.info(path).size;
    try {
      let got = await zip.readPrefix(path, Math.min(size, HEAD_GUESS));
      if (got.length < 8) throw new FileFormatError(`block ${id} (${path}) is ${got.length} bytes, shorter than a safetensors header`);
      const hb = headerSize(got);
      if (got.length < hb) got = await zip.readPrefix(path, hb);
      zip.stats.directoryBytes += hb;
      const header = parseHeaderOf(got, id, size);
      if (!want) return { header, bytes: got };
      let need = 0;
      for (const n of want(header)) { const a = header.arrays.get(n); if (a) need = Math.max(need, a.end); }
      const end = header.headerBytes + need;
      return { header, bytes: got.length >= end ? got : await zip.readPrefix(path, end) };
    } catch (e) { throw asFileError(e, `block ${id} (${path})`); }
  }

  /**
   * 一块部件用到了外面的谁：只解开头的名单（paths.ts NAMES_FIRST：part 的 entity / in / of、in_layer 的 entity / layer、entity 的 guid / absent）。
   * 和装进来以后 rules.ts blockLinks 数的一样（两边只看这几列）：占位行里被 part.of、in_layer.layer 指着的 = 用到的；
   * part.in 指着的 = 这一块存着谁的部件（places / layers 的 key），不算用。
   */
  private async _partLinks(id: BlockId): Promise<BlockLinks> {
    const { header, bytes } = await this._head(id, () => NAMES_FIRST);
    const what: string = id;
    const col = (n: string): Tensor | null => {
      if (header.arrays.has(n)) return tensorAt(bytes, header, n);
      const m = header.meta[`omitted.${n}`];
      if (m === undefined) return null;
      let o;
      try { o = parseOmitted(m, `${what} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      return fillOmitted(o, rowsInHeader(header, n, id, tableMine(header)));
    };
    const guids = col("entity.guid"), absent = col("entity.absent");
    const outgoing = new Set<string>(), places = new Map<string, Set<string>>(), layers = new Map<string, Set<string>>();
    if (!guids) return { outgoing, places, layers };
    const rows = guids.shape[0] ?? 0;
    if (guids.dtype !== "U8" || guids.shape[1] !== 16) throw new FileFormatError(`${what}: entity.guid is not [rows, 16] U8`);
    if (absent && (absent.shape[0] ?? 0) !== rows) throw new FileFormatError(`${what}: entity.absent has ${absent.shape[0]} rows, entity.guid has ${rows}`);
    const g = (r: number): string => guidText(guids.data as Uint8Array, r * 16);
    const isAbsent = (r: number): boolean => !!absent && absent.data[r] === 1;
    /** 一个引用的数组：每一格是实体的行号，出界 = 读不懂。 */
    const refs = (n: string): number[] => {
      const t = col(n);
      if (!t) return [];
      const out = Array.from(t.data as ArrayLike<number>, Number);
      out.forEach((r, i) => { if (!(r >= 0 && r < rows)) throw new FileFormatError(`${what}: ${n} row ${i} points at entity row ${r}, which has ${rows} rows`); });
      return out;
    };
    const add = (m: Map<string, Set<string>>, k: string, x: string) => { let s = m.get(k); if (!s) { s = new Set(); m.set(k, s); } s.add(x); };
    const pe = refs("part.entity"), pin = refs("part.in"), pof = refs("part.of");
    if (pin.length !== pe.length || pof.length !== pe.length) throw new FileFormatError(`${what}: part.entity, part.in, part.of have ${pe.length}, ${pin.length}, ${pof.length} rows`);
    const inOf = new Map<number, string>();
    for (let k = 0; k < pe.length; k++) {
      const i = g(pin[k]);
      add(places, i, g(pof[k]));
      if (isAbsent(pof[k])) outgoing.add(g(pof[k]));
      inOf.set(pe[k], i);
    }
    const le = refs("in_layer.entity"), ll = refs("in_layer.layer");
    if (ll.length !== le.length) throw new FileFormatError(`${what}: in_layer.entity has ${le.length} rows, in_layer.layer has ${ll.length}`);
    for (let k = 0; k < le.length; k++) {
      if (isAbsent(ll[k])) outgoing.add(g(ll[k]));
      const i = inOf.get(le[k]);
      if (i !== undefined) add(layers, i, g(ll[k]));
    }
    return { outgoing, places, layers };
  }
}

// ───────────── 两条路共用的小工具（库里用）─────────────

/** 来源读不出来照原样抛（SourceReadError）；zip / safetensors 的结构毛病包成 FileFormatError，说是哪一个。 */
export function asFileError(e: unknown, what: string): Error {
  if (e instanceof SourceReadError || e instanceof FileFormatError) return e;
  return new FileFormatError(`${what}: ${e instanceof Error ? e.message : String(e)}`);
}

export function parseHeaderOf(bytes: Uint8Array, id: string, size = bytes.length): SafeHeader {
  try { return parseHeader(bytes, size); } catch (e) { throw new FileFormatError(`block ${id}: ${e instanceof Error ? e.message : String(e)}`); }
}

export function directoryOf(id: BlockId, path: string, header: SafeHeader, mine: (name: string) => boolean): Directory {
  return {
    block: id, path,
    arrays: [...header.arrays.values()].map((a) => ({ name: a.name, dtype: a.dtype, shape: a.shape, bytes: a.end - a.begin, owner: mine(a.name) ? "reserved" as const : "custom" as const })),
    meta: { ...header.meta },
  };
}

/** 表的块里哪些名字归程序：契约定义了、文件又没写明是人的（names.ts）。 */
export function tableMine(h: SafeHeader): (name: string) => boolean {
  const declared = declaredCustom(h.meta);
  return (n) => isReservedTableArray(n) && !isDeclaredCustom(declared, n);
}

/**
 * 表的块里一个数组的记号 = 这一列的戳（同一列的几个数组共用）。契约里的照契约的列；别的按名字的头两段 `<表>.<列>`
 * （人的列的 .has / .end / .data 和它本身同一个记号，和装进来以后那一列的记号一样，custom.ts）。
 */
export function arrayToken(stamp: Token, name: string): Token {
  const s = arraySpec(name);
  if (s) return columnStamp(stamp, s.table, s.col.name);
  const seg = name.split(".");
  return seg.length < 2 ? columnStamp(stamp, "", name) : columnStamp(stamp, seg[0], seg[1]);
}

/**
 * 照头取几个程序的数组（拷贝）：省掉的照说明铺满；I64 换成精确的 Float64Array（超 ±2^53 = 抛、点名哪一行）。
 * 人的名字（mine 说不是）= 抛，指去 takeRaw（人的数组不解释）。
 */
export function takeArrays(id: string, header: SafeHeader, bytes: Uint8Array, names: readonly string[], tokenOf: (name: string) => Token, mine: (name: string) => boolean): Map<string, Taken> {
  for (const n of names) if (!mine(n) && (header.arrays.has(n) || header.meta[`omitted.${n}`] !== undefined)) throw new FileFormatError(`block ${id}: ${n} is the person's array, not the program's; read it as written with takeRaw()`);
  for (const n of names) if (!header.arrays.has(n) && header.meta[`omitted.${n}`] === undefined) throw new FileFormatError(`block ${id} has no array ${n}`);
  const out = new Map<string, Taken>();
  for (const n of names) {
    let t: Tensor;
    if (header.arrays.has(n)) {
      try { t = tensorAt(bytes, header, n); } catch (e) { throw new FileFormatError(`block ${id}: ${e instanceof Error ? e.message : String(e)}`); }
    } else {
      let o;
      try { o = parseOmitted(header.meta[`omitted.${n}`]!, `block ${id} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      t = fillOmitted(o, rowsInHeader(header, n, id, mine));
    }
    const width = t.shape.slice(1).reduce((a, b) => a * b, 1);
    const data = t.data instanceof BigInt64Array ? exactI64(t.data, `block ${id} ${n}`, width) : t.data;
    out.set(n, { dtype: t.dtype, shape: t.shape, data, token: tokenOf(n) });
  }
  return out;
}

/** 照头取几个人的数组（原样的字节，拷贝）。程序的名字 = 抛，指去 take。 */
export function takeRawArrays(id: string, header: SafeHeader, bytes: Uint8Array, names: readonly string[], tokenOf: (name: string) => Token, mine: (name: string) => boolean): Map<string, TakenRaw> {
  for (const n of names) if (mine(n)) throw new FileFormatError(`block ${id}: ${n} is the program's array; read it with take()`);
  for (const n of names) if (!header.arrays.has(n)) throw new FileFormatError(`block ${id} has no array ${n}`);
  const out = new Map<string, TakenRaw>();
  for (const n of names) {
    const a = header.arrays.get(n)!;
    let raw: Uint8Array;
    try { raw = rawAt(bytes, header, n).slice(); } catch (e) { throw new FileFormatError(`block ${id}: ${e instanceof Error ? e.message : String(e)}`); }
    out.set(n, { dtype: a.dtype, shape: a.shape, raw, token: tokenOf(n) });
  }
  return out;
}

/** 清单里不认识的一个键 → 名单的一项。 */
export function manifestItem(k: ManifestKey): CustomItem {
  return { block: null, kind: "manifest-key", name: k.key, arrays: [], bytes: new TextEncoder().encode(k.raw).length, note: `a manifest key this program does not know; carried as written (the original text)${k.duplicated ? "; the manifest writes it more than once, the last one is carried" : ""}` };
}
/** 不认识的条目 → 名单的一项。 */
export function entryItem(path: string, compressed: number): CustomItem {
  return { block: null, kind: "entry", name: path, arrays: [], bytes: compressed, note: "an entry this program does not know; copied as written on every save (dropped only when the save is told to)" };
}

function abortCheck(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DOMException("the scan was stopped; the blocks looked at so far are listed", "AbortError");
}

/**
 * 被省掉的数组有几行 = 同一张表写着的程序的数组的行数（文字、一串数的 .bytes / .data 不算行；人的数组不算，它们可能行数不对）。
 * 同一张表一个写着的数组都没有 = 说不清，明说（不猜成 0）。
 */
function rowsInHeader(h: SafeHeader, name: string, block: string, mine: (name: string) => boolean): number {
  const dot = name.indexOf(".");
  const table = dot < 0 ? "" : name.slice(0, dot);
  for (const a of h.arrays.values()) {
    if (!a.name.startsWith(`${table}.`) || !mine(a.name)) continue;
    if (/\.(bytes|data)$/.test(a.name) && h.arrays.has(a.name.slice(0, a.name.lastIndexOf(".")) + ".end")) continue;
    return a.shape[0] ?? 0;
  }
  throw new FileFormatError(`block ${block}: ${name} is omitted, but no written array of table ${table} gives its row count`);
}

