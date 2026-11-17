// lib/file-format/reader.ts —— 只读地打开一份工程文件（.catsup，zip）：块的名单、目录、取几列、用到了谁、桌面和派生的条目（第 2 集刀 3 第二段乙）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 第 5.3 节、12.2；施工单第二十七、二十八节。
// 词（施工单第二十四节）：整份 .catsup = 工程文件；zip 里的每一项 = 条目；块 = 工件的条目里存盘和装载的那些。
//
// · 打开只读文件末尾的目录、清单、workpiece/common.safetensors（块的名单）。别的一个字节都不碰。
//   读不出块的名单（common 的数组坏了）= 打不开；别的毛病都不拒读（第二十八节第 3 条）。
// · 规矩的检查（rules.ts，和能改的那条路同一份）什么时候做（第二十八节第 2 条）：
//   common 打开时查；别的块（树、几何）第一次被取数时整块读一遍、查、记着（只查一次）；directory()、scanUses() 不触发。
//   查出来的毛病进 issues()，并发一份 why: "issues" 的单子；数据照样给。整块读的那一遍算在 readStats().checkInflated 里。
// · 取（take）：只解到最后一个点了名的数组为止（第一次取除外，见上一条）；省掉的照说明铺满；I64 交回 Float64Array（精确，超 ±2^53 = 抛、点名哪一行）。
//   记号：表的块 = 这一列的戳（stamps.ts，和装进来之后同一列的记号一样）；几何的块 = 这一块的戳。
// · 下划线开头的方法是库里用的（ProjectFile 接着这一份读），不算对外的口子。
// 本文件不 import lib/undo-tables（连 import type 也不许；守卫 test/file-format-guard.test.ts）。

import { ZipReader, SourceReadError, headerSize, parseHeader, tensorAt, type ByteSource, type Dtype, type SafeHeader, type Tensor, type ZipCodec } from "../binary-layout/index.ts";
import { BLOCK_OWNERS, COMMON_PATH, CONTRACT, CONVENTIONS, MANIFEST_PATH, NAMES_FIRST, isDeskPath, isDerivedPath, type BlockKind } from "./paths.ts";
import { BlockFormatError, arraySpec, decodeTablesBlock, exactI64, guidText, ignoredInHeader, type DecodedBlock } from "./table-arrays.ts";
import { fillOmitted, parseOmitted } from "./omitted.ts";
import { blockLinks, checkBlock, commonIndex, decodedView, type BlockLinks, type ContractIssue } from "./rules.ts";
import { checkGeometryBlock, guidArraysOf } from "./geometry-check.ts";
import { columnStamp, stampOf, type Token } from "./stamps.ts";
import { BlockMissingError, FileFormatError } from "./errors.ts";

// ───────────── 对外的形状 ─────────────

export interface ReaderOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。同步、异步都行。 */
  readonly codec: ZipCodec;
}

export interface BlockInfo {
  readonly id: string;
  readonly kind: BlockKind;
  readonly path: string;
  readonly loaded: boolean;
  /** 来源里有这一块（没装的块从这里读、存盘时从这里抄）。 */
  readonly inFile: boolean;
}

export interface Directory {
  readonly block: string;
  readonly path: string;
  readonly arrays: readonly { readonly name: string; readonly dtype: string; readonly shape: readonly number[]; readonly bytes: number }[];
  readonly meta: Readonly<Record<string, string>>;
}

/** 取到的一个数组：普通的数组（拷贝，归拿的人）+ 它的记号。I64 交回 Float64Array（dtype 照文件写 I64）。 */
export interface Taken {
  readonly dtype: Dtype;
  readonly shape: readonly number[];
  readonly data: Float64Array | Int32Array | Uint8Array;
  readonly token: Token;
}

export interface UsersAnswer {
  /** false = 还有没装、也没读过名单的块：「不知道」，不是「没人用」（第 71 条）。 */
  readonly complete: boolean;
  readonly users: readonly string[];
}

export interface ScanStats { readonly blocks: number; readonly compressedRead: number; readonly inflated: number; readonly ms: number }

/** 读了多少。checkInflated = 第一次取一块时为了查规矩整块解开的字节（第二十八节第 7 条：多读的就在这里面）。 */
export interface ReadStats { readonly compressedRead: number; readonly inflated: number; readonly rawCopied: number; readonly directoryBytes: number; readonly checkInflated: number }

/** 状态变化的单子（不是 Doc 里的变化）。 */
export type FileEvent =
  /** 装进来一块（记号 = 文件的戳，内容没变）。 */
  | { readonly why: "load"; readonly block: string; readonly token: Token }
  /** 换了来源（adopt）：没装的块里戳变了的那些。 */
  | { readonly why: "source"; readonly restamped: readonly { readonly block: string; readonly from: Token; readonly to: Token }[] }
  /** 查出了规矩的毛病（第二十八节第 3 条）：数据照样给，毛病在这里、也在 issues()。 */
  | { readonly why: "issues"; readonly block: string; readonly issues: readonly ContractIssue[] };

/** 手上没有（没装的块）：peek / bytes 的回答。 */
export const NOT_LOADED: unique symbol = Symbol("not loaded");

// ───────────── 清单 ─────────────

/** 存盘写的清单。 */
export function manifestBytes(savedBy: string): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({ contract: CONTRACT, saved_by: savedBy, conventions: CONVENTIONS }, null, 2) + "\n");
}

/** 读清单：契约的号、约定逐条比。不对 = 明说打不开（第 28、64 条）。返回不认识的键。 */
function readManifest(bytes: Uint8Array): string[] {
  let m: unknown;
  try { m = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch (e) { throw new FileFormatError(`${MANIFEST_PATH} is not JSON: ${e instanceof Error ? e.message : String(e)}`); }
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
  return Object.keys(o).filter((k) => k !== "contract" && k !== "saved_by" && k !== "conventions");
}

// ───────────── 只读的工程文件 ─────────────

interface FileBlock { readonly kind: Exclude<BlockKind, "common">; readonly path: string }

/** 没装的块取头时第一次解多少：头一般比这短；整块比这短就整块一次解完（规模报数第二段甲）。 */
const HEAD_GUESS = 4096;
const EMPTY_LINKS: BlockLinks = Object.freeze({ outgoing: new Set<string>(), places: new Set<string>() });

export class ProjectReader {
  readonly source: ByteSource;
  private readonly _zip: ZipReader;
  private readonly _manifest: Uint8Array;
  /** 来源里 common 的样子（块的名单、resolve 从这里来）。不交给 Doc（装 common 时重新解一份）。 */
  private readonly _common: DecodedBlock;
  private readonly _fileBlocks = new Map<string, FileBlock>();
  private readonly _index = new Map<string, string>();
  private readonly _desk: string[] = [];
  private readonly _derived: string[] = [];
  private readonly _ignored: string[] = [];
  private readonly _ignoredSet = new Set<string>();
  private readonly _scanned = new Map<string, BlockLinks>();
  private _commonLinks: BlockLinks | null = null;
  /** 查过规矩的块 → 查出来的毛病（空 = 没毛病）。 */
  private readonly _checked = new Map<string, readonly ContractIssue[]>();
  private readonly _checking = new Map<string, Promise<Uint8Array>>();
  private readonly _issues: ContractIssue[] = [];
  private readonly _unknown = new Map<string, readonly string[]>();
  private readonly _listeners = new Set<(e: FileEvent) => void>();
  private _checkInflated = 0;

  private constructor(source: ByteSource, zip: ZipReader, manifest: Uint8Array, common: DecodedBlock) {
    this.source = source;
    this._zip = zip;
    this._manifest = manifest;
    this._common = common;
    for (const k of readManifest(manifest)) this._ignore(`${MANIFEST_PATH}:${k}`);
    for (const x of common.ignored) this._ignore(`${COMMON_PATH}:${x}`);
    const v = decodedView(common.tables);
    for (const [g, k] of commonIndex(v)) this._index.set(g, k);
    for (const comp of ["scene", "geometry", "texture"] as const) {
      const ent = v.num(comp, "entity");
      for (const r of v.rows(comp)) this._fileBlocks.set(v.guid(ent[r]), { kind: BLOCK_OWNERS[comp], path: v.text(comp, "file", r) });
    }
    const known = new Set([MANIFEST_PATH, COMMON_PATH, ...[...this._fileBlocks.values()].map((b) => b.path)]);
    for (const e of zip.entries()) {
      if (known.has(e.path)) continue;
      if (isDeskPath(e.path)) this._desk.push(e.path);
      else if (isDerivedPath(e.path)) this._derived.push(e.path);
      else this._ignore(`file:${e.path}`);
    }
    // common 打开时查（第二十八节第 2 条）
    this._record("common", checkBlock(v, { block: "common", kind: "common", resolve: (g) => this.resolve(g) }));
  }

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
    try { common = decodeTablesBlock(bytes, COMMON_PATH, stampOf(e.crc32, e.size)); } catch (err) {
      throw new FileFormatError(`the block list cannot be read, so the file cannot be opened: ${err instanceof Error ? err.message : String(err)}`);
    }
    return new ProjectReader(zip.source, zip, manifest, common);
  }

  // ───────────── 块的名单 ─────────────

  /** 来源里有哪些块（common + 每个带 file 的资源）。 */
  blocks(): BlockInfo[] {
    const out: BlockInfo[] = [{ id: "common", kind: "common", path: COMMON_PATH, loaded: false, inFile: true }];
    for (const [id, b] of this._fileBlocks) out.push({ id, kind: b.kind, path: b.path, loaded: false, inFile: this._zip.has(b.path) });
    return out;
  }
  block(id: string): BlockInfo {
    if (id === "common") return { id, kind: "common", path: COMMON_PATH, loaded: false, inFile: true };
    const b = this._fileBlocks.get(id);
    if (!b) throw new FileFormatError(`no block ${id} (blocks are common and the resources with a file)`);
    return { id, kind: b.kind, path: b.path, loaded: false, inFile: this._zip.has(b.path) };
  }
  /** 那一块的条目的戳 "z:<crc>:<长度>"（zip 目录里的，不读数据）。条目不在 = BlockMissingError。 */
  stamp(id: string): Token { const e = this._zip.info(this._pathOf(id)); return stampOf(e.crc32, e.size); }

  /** 读的时候没理的东西：不认识的条目、数组、说明、清单里的键（第 27 条）。存的时候不写。 */
  ignored(): readonly string[] { return this._ignored.slice(); }
  /** 查出来的规矩的毛病（第二十八节第 3 条）：打开时查了 common；别的块第一次被取数时查。 */
  issues(): readonly ContractIssue[] { return this._issues.slice(); }
  onEvent(cb: (e: FileEvent) => void): () => void { this._listeners.add(cb); return () => { this._listeners.delete(cb); }; }

  readStats(): ReadStats { const s = this._zip.stats; return { compressedRead: s.compressedRead, inflated: s.inflated, rawCopied: s.rawCopied, directoryBytes: s.directoryBytes, checkInflated: this._checkInflated }; }

  // ───────────── 目录、只读地取 ─────────────

  /** 一块里有哪些数组、各多大。只解开头（第 70 条）。不查规矩。 */
  async directory(id: string): Promise<Directory> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const { header } = await this._head(id);
    return directoryOf(id, b.path, header);
  }

  /**
   * 点名取一块的几个数组（拷贝）。没有这个数组 = 抛（第 68 条）。
   * 第一次取一块（common 以外）= 整块读一遍、查规矩（第二十八节第 2 条），从读到的那一份里给；之后只解到最后一个点了名的数组为止。
   */
  async take(id: string, names: readonly string[]): Promise<Map<string, Taken>> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const stamp = this.stamp(id);
    const whole = await this._checkOnce(id);
    let header: SafeHeader, bytes: Uint8Array;
    if (whole) { header = parseHeaderOf(whole, id); bytes = whole; }
    else ({ header, bytes } = await this._head(id, () => names));
    return takeArrays(id, header, bytes, names, b.kind === "geometry" ? () => stamp : (n) => arrayToken(stamp, n));
  }

  // ───────────── 引用 ─────────────

  /** 一个 GUID 在来源的 common 里是什么（带哪种资源类的组件；"other" = 住在 common、不是资源）。找不到 = null（断的引用）。 */
  resolve(guid: string): string | null { return this._index.get(guid) ?? null; }

  /** 一块用到了外面的谁。没读过名单 = null。 */
  linksOf(id: string): BlockLinks | null {
    const b = this.block(id);
    if (b.kind === "texture") return EMPTY_LINKS;
    if (b.kind === "common") return (this._commonLinks ??= blockLinks(decodedView(this._common.tables), "common", null));
    return this._scanned.get(id) ?? null;
  }

  /** 把块的名单读一遍（只解开头，不查规矩）。返回读了多少。 */
  scanUses(): Promise<ScanStats> { return this._scanIds(this.blocks().map((b) => b.id)); }

  /** 谁在用这个 GUID（哪几块的名单里有它）。还有没读过的块 = complete false。 */
  usersOf(guid: string): UsersAnswer {
    let complete = true;
    const users: string[] = [];
    for (const b of this.blocks()) {
      const l = this.linksOf(b.id);
      if (!l) { complete = false; continue; }
      if (l.outgoing.has(guid)) users.push(b.id);
    }
    return { complete, users: users.sort() };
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
  /** 来源里 common 不认识的东西（打开时解过）。 */
  get _commonIgnored(): readonly string[] { return this._common.ignored; }
  /** 来源里有没有这一块的条目。 */
  _has(id: string): boolean { if (id === "common") return true; const b = this._fileBlocks.get(id); return !!b && this._zip.has(b.path); }
  /** 来源里这一块的路径（按 GUID）。条目不在 = BlockMissingError。 */
  _pathOf(id: string): string {
    if (id === "common") return COMMON_PATH;
    const b = this._fileBlocks.get(id);
    if (!b) throw new FileFormatError(`no block ${id} in the source`);
    if (!this._zip.has(b.path)) throw new BlockMissingError(id, b.kind, b.path);
    return b.path;
  }
  /** 查过规矩的话，查出来的毛病；没查过 = undefined。 */
  _issuesOf(id: string): readonly ContractIssue[] | undefined { return this._checked.get(id); }
  /** 整块读出来（不压的字节）；没查过规矩的顺便查、记着。 */
  async _readChecked(id: string): Promise<Uint8Array> {
    const whole = await this._checkOnce(id);
    return whole ?? this._readWhole(id);
  }
  async _readWhole(id: string): Promise<Uint8Array> {
    const path = this._pathOf(id);
    try { return await this._zip.read(path); } catch (e) { throw asFileError(e, `block ${id} (${path})`); }
  }
  /** 一块的头里不认识的东西（看过一次记着；来源不变）。 */
  async _unknownIn(id: string): Promise<readonly string[]> {
    if (id === "common") return this._common.ignored;
    let u = this._unknown.get(id);
    if (!u) { u = ignoredInHeader((await this._head(id)).header); this._unknown.set(id, u); }
    return u;
  }
  /** 读过名单的话，这一块用到了谁。 */
  _scannedLinks(id: string): BlockLinks | null { return this._scanned.get(id) ?? null; }
  /** 读这几块的名单（没读过的；common、贴图不读）。 */
  async _scanIds(ids: readonly string[]): Promise<ScanStats> {
    const t0 = performance.now();
    const s0 = this.readStats();
    let n = 0;
    for (const id of ids) {
      const b = this.block(id);
      if (b.kind === "common" || b.kind === "texture" || this._scanned.has(id)) continue;
      if (!b.inFile) throw new BlockMissingError(id, b.kind, b.path);
      this._scanned.set(id, b.kind === "tree" ? await this._treeLinks(id) : await this._geometryLinks(id));
      n++;
    }
    const s1 = this.readStats();
    return { blocks: n, compressedRead: s1.compressedRead - s0.compressedRead, inflated: s1.inflated - s0.inflated, ms: performance.now() - t0 };
  }
  /** 记一条没理的东西（同一条不记两遍）。 */
  _ignore(x: string): void { if (!this._ignoredSet.has(x)) { this._ignoredSet.add(x); this._ignored.push(x); } }

  // ───────────── 内部 ─────────────

  /**
   * 没查过规矩的块：整块读一遍、查、记着，返回读到的字节；查过了 = null。common 打开时查过。
   * 正在查（同一块同时被要两次，第 79 条）= 等那一次、拿它读到的那一份的拷贝（来源只读一次）；那一次出错 = 一样的错，再要能重来。
   */
  private async _checkOnce(id: string): Promise<Uint8Array | null> {
    if (this._checked.has(id)) return null;
    const going = this._checking.get(id);
    if (going) return (await going).slice();
    const p = this._checkWhole(id).finally(() => this._checking.delete(id));
    this._checking.set(id, p);
    return p;
  }
  private async _checkWhole(id: string): Promise<Uint8Array> {
    const b = this.block(id);
    const bytes = await this._readWhole(id);
    this._checkInflated += bytes.length;
    let issues: ContractIssue[] = [];
    if (b.kind === "tree") {
      try {
        const dec = decodeTablesBlock(bytes, `tree ${id} (${b.path})`, this.stamp(id));
        for (const x of dec.ignored) this._ignore(`${b.path}:${x}`);
        issues = checkBlock(decodedView(dec.tables), { block: id, kind: "tree", sceneGuid: id, resolve: (g) => this.resolve(g) });
      } catch (e) {
        if (!(e instanceof BlockFormatError)) throw e;
        issues = [{ code: "block-format", block: id, detail: e.message }];
      }
    } else if (b.kind === "geometry") {
      issues = checkGeometryBlock(bytes).map((i) => ({ code: "geometry-structure" as const, block: id, detail: `${i.array}: ${i.detail}` }));
    }
    this._record(id, issues);
    return bytes;
  }
  private _record(id: string, issues: readonly ContractIssue[]): void {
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
  async _head(id: string, want?: (h: SafeHeader) => readonly string[]): Promise<{ header: SafeHeader; bytes: Uint8Array }> {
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

  /** 一棵树用到了外面的谁：只解开头的名单（place_tree.tree、entity.guid、entity.absent）。 */
  private async _treeLinks(id: string): Promise<BlockLinks> {
    const { header, bytes } = await this._head(id, () => NAMES_FIRST);
    const what = `tree ${id}`;
    const col = (n: string): Tensor | null => {
      if (header.arrays.has(n)) return tensorAt(bytes, header, n);
      const m = header.meta[`omitted.${n}`];
      if (m === undefined) return null;
      let o;
      try { o = parseOmitted(m, `${what} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      return fillOmitted(o, rowsInHeader(header, n, id));
    };
    const guids = col("entity.guid"), absent = col("entity.absent"), tree = col("place_tree.tree");
    const outgoing = new Set<string>(), places = new Set<string>();
    if (!guids) return { outgoing, places };
    const rows = guids.shape[0] ?? 0;
    if (guids.dtype !== "U8" || guids.shape[1] !== 16) throw new FileFormatError(`${what}: entity.guid is not [rows, 16] U8`);
    if (absent && (absent.shape[0] ?? 0) !== rows) throw new FileFormatError(`${what}: entity.absent has ${absent.shape[0]} rows, entity.guid has ${rows}`);
    const g = (r: number): string => guidText(guids.data as Uint8Array, r * 16);
    // 占位的行 = 这一块用到了外面的谁（这棵树所属的场景不算）。编码时没人指着的占位行不写（第 56 条），所以规范的文件里和装进来数的一样。
    for (let r = 0; r < rows; r++) if (absent && absent.data[r] === 1) { const x = g(r); if (x !== id) outgoing.add(x); }
    if (tree) for (let i = 0; i < tree.data.length; i++) {
      const r = Number(tree.data[i]);
      if (r < 0 || r >= rows) throw new FileFormatError(`${what}: place_tree.tree row ${i} points at entity row ${r}, which has ${rows} rows`);
      if (!absent || absent.data[r] !== 1) continue;
      const x = g(r);
      if (x !== id) places.add(x);
    }
    return { outgoing, places };
  }
  /** 一份几何用到了外面的谁：它的 `<T>.guid` 数组（排在最前面，只解开头）。 */
  private async _geometryLinks(id: string): Promise<BlockLinks> {
    const { header, bytes } = await this._head(id, (h) => guidArraysOf(h).map((a) => a.name));
    return guidLinks(header, bytes);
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

export function directoryOf(id: string, path: string, header: SafeHeader): Directory {
  return {
    block: id, path,
    arrays: [...header.arrays.values()].map((a) => ({ name: a.name, dtype: a.dtype, shape: a.shape, bytes: a.end - a.begin })),
    meta: { ...header.meta },
  };
}

/** 表的块里一个数组的记号 = 这一列的戳（同一列的几个数组共用；不在契约里的数组按「表.其余」）。 */
export function arrayToken(stamp: Token, name: string): Token {
  const s = arraySpec(name);
  if (s) return columnStamp(stamp, s.table, s.col.name);
  const dot = name.indexOf(".");
  return dot < 0 ? columnStamp(stamp, "", name) : columnStamp(stamp, name.slice(0, dot), name.slice(dot + 1));
}

/** 照头取几个数组（拷贝）：省掉的照说明铺满；I64 换成精确的 Float64Array（超 ±2^53 = 抛、点名哪一行）。 */
export function takeArrays(id: string, header: SafeHeader, bytes: Uint8Array, names: readonly string[], tokenOf: (name: string) => Token): Map<string, Taken> {
  for (const n of names) if (!header.arrays.has(n) && header.meta[`omitted.${n}`] === undefined) throw new FileFormatError(`block ${id} has no array ${n}`);
  const out = new Map<string, Taken>();
  for (const n of names) {
    let t: Tensor;
    if (header.arrays.has(n)) {
      try { t = tensorAt(bytes, header, n); } catch (e) { throw new FileFormatError(`block ${id}: ${e instanceof Error ? e.message : String(e)}`); }
    } else {
      let o;
      try { o = parseOmitted(header.meta[`omitted.${n}`]!, `block ${id} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      t = fillOmitted(o, rowsInHeader(header, n, id));
    }
    const width = t.shape.slice(1).reduce((a, b) => a * b, 1);
    const data = t.data instanceof BigInt64Array ? exactI64(t.data, `block ${id} ${n}`, width) : t.data;
    out.set(n, { dtype: t.dtype, shape: t.shape, data, token: tokenOf(n) });
  }
  return out;
}

/** 几何的名单：每个 `<T>.guid` 里的 GUID。bytes 只要解到这几个数组的结尾。 */
export function guidLinks(h: SafeHeader, bytes: Uint8Array): BlockLinks {
  const out = new Set<string>();
  for (const a of guidArraysOf(h)) { const d = tensorAt(bytes, h, a.name).data as Uint8Array; for (let i = 0; i < d.length; i += 16) out.add(guidText(d, i)); }
  return { outgoing: out, places: new Set() };
}

/**
 * 被省掉的数组有几行 = 同一张表写着的数组的行数（文字、一串数的 .bytes / .data 不算行）。
 * 同一张表一个写着的数组都没有 = 说不清，明说（不猜成 0）。
 */
function rowsInHeader(h: SafeHeader, name: string, block: string): number {
  const dot = name.indexOf(".");
  const table = dot < 0 ? "" : name.slice(0, dot);
  for (const a of h.arrays.values()) {
    if (!a.name.startsWith(`${table}.`)) continue;
    if (/\.(bytes|data)$/.test(a.name) && h.arrays.has(a.name.slice(0, a.name.lastIndexOf(".")) + ".end")) continue;
    return a.shape[0] ?? 0;
  }
  throw new FileFormatError(`block ${block}: ${name} is omitted, but no written array of table ${table} gives its row count`);
}

