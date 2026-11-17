// lib/file-format/cartridge.ts —— 一份工程文件（.catsup，zip）⇄ lib/undo-tables 的块（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft3.md；施工单 ai-docs/20261117-episode2-base-workorder.md 第十六、十九、二十节。
// 词（施工单第二十四节）：整份 .catsup = 工程文件（简称文件）；zip 里的每一项 = 条目；块 = 工件的条目里存盘和装载的那些。
// 类名 Cartridge 到第二段乙再换。
//
// 文件里的一块对应内存里的一块：common 一个（id "common"）；每棵树一个（id = 场景的 GUID）；每份几何、每张画一个（id = 资源的 GUID，一整块字节）。
// 数据层不决定装什么（user 11-17：谁用谁来要），只给三样：
// · 目录（directory）：不读数据，说出一块里有哪些数组、各多大。
// · 只读地取几列（take）：拿到普通的数组。不建表、不记账、不进撤销。
// · 整块装进来改（load）：变成 lib/undo-tables 的块，所有的表都在。装载不是一步，不进撤销栈，不算改过。没装 ≠ 空的（table() 抛 NotLoadedError）。
// 块和块之间的关系也是谁用谁来要：一块用到了外面的谁 = 它的占位行；scanUses() 把没装的块的名单读一遍（名单用的数组排在每块的最前面，只解开头）；
// 没读完之前 usersOf 回答「不完整」。
// 写（save）：只读表、不改表；计数没变的块用上次的字节，没装的块从原文件原样抄；同样的内容写出同样的字节；存完 markSaved。
// · 不认识的东西一律不带（施工单第二十节第 2 条）：没装的块存之前看它的头，有不认识的数组、说明就重新编码丢掉、进 ignored()；
//   头干净才原样抄，看过的记着。几何、画是整块带的，不看里面。
// · 要重新编码的块（common、树）先跑契约的自检，不过就不写（第二十节第 4 条）：存出一份自己读的时候会拒的文件 = 谎报存好了。
// 桌面态、参考窗、缩略图（workbench/…、thumbnail.jpg）：数据层不解释，passThrough() 原样交给上层，save 时上层交回来；
// 文件里有的，上层没交回来、也没明着说删（null），就拒存、点名（第二十节第 6 条）。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import { Doc, gridStep, mintToken, type DocOptions, type Block, type LoadColumn, type LoadTable, type Step, type Table, type Token } from "../undo-tables/index.ts";
import { ZipFile, packEntry, writeZip, headerSize, parseHeader, tensorAt, type SafeHeader, type Tensor, type SyncZipCodec, type ZipEntryIn, type ZipRaw } from "../binary-layout/index.ts";
import { BLOCK_TABLES, CONTRACT, CONVENTIONS, COMMON_PATH, MANIFEST_PATH, NAMES_FIRST, THUMBNAIL_PATH, WORKBENCH_DIR, SELF_COMPRESSED, RESOURCE_COMPONENTS, type BlockKind } from "./decls.ts";
import { decodeTablesBlock, encodeTablesBlock, guidText, ignoredInHeader, type DecodedBlock } from "./block-codec.ts";
import { fillOmitted, parseOmitted } from "./omitted.ts";
import { blockLinks, checkBlock, decodedView, blockView, pathProblem, type BlockLinks, type BlockView, type ContractIssue } from "./check.ts";
import { checkGeometryPackage, guidArraysOf } from "./geometry-check.ts";
import { stampOf, stampOfBytes } from "./stamps.ts";

// ───────────── 出错 ─────────────

/** 这份文件（或其中一块）打不开 / 存不了：明说哪一块、为什么。 */
export class FileFormatError extends Error { constructor(message: string) { super(message); this.name = "FileFormatError"; } }
/** 一块的 file 有值，那个条目却不在工程文件里（第 58、65 条）。 */
export class BlockMissingError extends FileFormatError {
  readonly block: string; readonly path: string;
  constructor(block: string, kind: BlockKind, path: string) { super(`the ${kind} ${block} is in entry "${path}", which is not in the file`); this.name = "BlockMissingError"; this.block = block; this.path = path; }
}
/** 这一块没整块装进来（第 67、69 条）：不是空的，是不知道。 */
export class NotLoadedError extends FileFormatError {
  readonly block: string;
  constructor(block: string, what: string) { super(`block ${block} is not loaded (${what}); load() it first — not loaded is not empty`); this.name = "NotLoadedError"; this.block = block; }
}
/** 契约的自检没过：读的时候（这一块不装）、开发模式每一步之后、存盘时（这次要重新编码的块，什么都没写）。when = 哪一个时候（报错的开头）。 */
export class ContractError extends FileFormatError {
  readonly issues: readonly ContractIssue[];
  constructor(issues: readonly ContractIssue[], when?: string) {
    super(`${when ? `${when}: ` : ""}the contract self-check found ${issues.length} problem(s):\n` + issues.slice(0, 20).map((i) => `  [${i.code}] block ${i.block}${i.entity ? ` entity ${i.entity}` : ""}: ${i.detail}`).join("\n") + (issues.length > 20 ? `\n  … ${issues.length - 20} more` : ""));
    this.name = "ContractError"; this.issues = issues;
  }
}

// ───────────── 对外的形状 ─────────────

export interface CartridgeOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。 */
  readonly codec: SyncZipCodec;
  /** 写进清单的「哪一版程序存的」。 */
  readonly savedBy: string;
  /** 开发和测试：lib/undo-tables 的影子比对 + 每一步落定 / 撤销 / 重做之后跑契约的自检（不过 = 抛 ContractError）。 */
  readonly devChecks?: boolean;
  /** 交给 Doc 的别的选项（配额、测试的出错口子）。 */
  readonly doc?: Omit<DocOptions, "devChecks">;
  /** 铸 GUID（测试想要确定的就递一个）。不给 = crypto.randomUUID。 */
  readonly mintGuid?: () => string;
}

export interface BlockInfo {
  readonly id: string;
  readonly kind: BlockKind;
  readonly path: string;
  readonly loaded: boolean;
  /** 原文件里有这一块（没装的块存盘时从这里抄）。 */
  readonly inFile: boolean;
}

export interface Directory {
  readonly block: string;
  readonly path: string;
  readonly arrays: readonly { readonly name: string; readonly dtype: string; readonly shape: readonly number[]; readonly bytes: number }[];
  readonly meta: Readonly<Record<string, string>>;
}

export interface UsersAnswer {
  /** false = 还有没装、也没读过名单的块：「不知道」，不是「没人用」（第 71 条）。 */
  readonly complete: boolean;
  readonly users: readonly string[];
}

export interface SaveResult {
  readonly bytes: Uint8Array;
  readonly stats: { readonly encoded: readonly string[]; readonly reused: readonly string[]; readonly copied: readonly string[] };
  /** 写出去的块里契约自检没过的那几条（只有 writeAnyway 才会不是空的）：上层拿去告诉人。 */
  readonly issues: readonly ContractIssue[];
}

export interface SaveOptions {
  /** 上层交回来的桌面文件（workbench/…、thumbnail.jpg）：字节 = 原样写进去；null = 明着说删。 */
  readonly passThrough: ReadonlyMap<string, Uint8Array | null>;
  /**
   * 有毛病也照样写（施工单第二十节第 4 条的逃生口，统筹 11-17 改）：要重新编码的块契约自检不过，平常拒存；
   * 明说 true 就照样写，毛病列在结果的 issues 里。给「另存一份」用——存回原来那份不许用它。
   * 查不过的那一块不进缓存：下一次存盘还会重新编码、重新查，不会拿这次的字节绕过去。
   */
  readonly writeAnyway?: boolean;
}

export interface ReadStats { readonly compressedRead: number; readonly inflated: number; readonly rawCopied: number; readonly directoryBytes: number }

// ───────────── 清单 ─────────────

function manifestBytes(savedBy: string): Uint8Array {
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

// ───────────── 工程文件 ─────────────

interface FileBlock { readonly kind: Exclude<BlockKind, "common">; readonly path: string }
/** 上次写出（或装进来）时这一块的字节：块对象、它那时的记号都对上才用。 */
interface EncCache { readonly block: Block; readonly token: Token; readonly raw: ZipRaw }

const BLOCK_OF = { scene: "tree", geometry: "geometry", texture: "texture" } as const;
/** 没装的块取头时第一次解多少：头一般比这短；整块比这短就整块一次解完（小几何从头解好几遍反而比整块读得多，规模报数第二段甲）。 */
const HEAD_GUESS = 4096;

export class Cartridge {
  readonly doc: Doc;
  private readonly _codec: SyncZipCodec;
  private readonly _savedBy: string;
  private readonly _mint: () => string;
  private readonly _zip: ZipFile | null;
  private readonly _manifest: Uint8Array | null;
  /** 原文件里 common 的样子（没装 common 时，块的名单、resolve 都从这里来）。 */
  private readonly _commonFile: DecodedBlock | null;
  /** 原文件里每个块（GUID → 原来的路径）：没装的块存盘时从这里抄。 */
  private readonly _fileBlocks = new Map<string, FileBlock>();
  private readonly _ignored: string[] = [];
  private readonly _ignoredSet = new Set<string>();
  private readonly _enc = new Map<string, EncCache>();
  /** 没装的块的头里不认识的东西（看过一次记着；原文件不变，不用重看）。 */
  private readonly _unknown = new Map<string, readonly string[]>();
  /** 没装、头里有不认识的东西、存盘时重新编码过的块：编码好的那一份（原文件不变，下次直接用）。 */
  private readonly _cleaned = new Map<string, ZipRaw>();
  /** 这份文件现在有的桌面文件（workbench/…、thumbnail.jpg）：null = 还在原文件里，用到再读。存盘后换成交回来的那些。 */
  private _desk = new Map<string, Uint8Array | null>();
  private readonly _scanned = new Map<string, BlockLinks>();
  private _commonIndex: { token: Token; map: Map<string, string> } | null = null;

  private constructor(opts: CartridgeOptions, zip: ZipFile | null) {
    this._codec = opts.codec;
    this._savedBy = opts.savedBy;
    this._mint = opts.mintGuid ?? (() => globalThis.crypto.randomUUID());
    this._zip = zip;
    this.doc = new Doc({ ...(opts.doc ?? {}), devChecks: !!opts.devChecks });
    if (zip) {
      if (!zip.has(MANIFEST_PATH)) throw new FileFormatError(`no ${MANIFEST_PATH}: this is not a contract ${CONTRACT} file`);
      this._manifest = zip.read(MANIFEST_PATH);
      for (const k of readManifest(this._manifest)) this._ignore(`${MANIFEST_PATH}:${k}`);
      if (!zip.has(COMMON_PATH)) throw new FileFormatError(`no ${COMMON_PATH} in the file`);
      this._commonFile = decodeTablesBlock(zip.read(COMMON_PATH), COMMON_PATH, this._stamp(COMMON_PATH));
      for (const x of this._commonFile.ignored) this._ignore(`${COMMON_PATH}:${x}`);
      const v = decodedView(this._commonFile.tables);
      for (const comp of ["scene", "geometry", "texture"] as const) {
        const ent = v.num(comp, "entity");
        for (const r of v.rows(comp)) this._fileBlocks.set(v.guid(ent[r]), { kind: BLOCK_OF[comp], path: v.text(comp, "file", r) });
      }
      const known = new Set([MANIFEST_PATH, COMMON_PATH, THUMBNAIL_PATH, ...[...this._fileBlocks.values()].map((b) => b.path)]);
      for (const e of zip.entries()) {
        if (isDeskPath(e.path)) this._desk.set(e.path, null);
        else if (!known.has(e.path)) this._ignore(`file:${e.path}`);
      }
    } else {
      this._manifest = null;
      this._commonFile = null;
    }
    if (opts.devChecks) {
      this.doc.onChanges((c) => {
        if (c.why !== "commit" && c.why !== "undo" && c.why !== "redo") return;
        const issues = this.check();
        if (issues.length) throw new ContractError(issues);
      });
    }
  }

  /** 打开一份工程文件：只读清单和 common（块的名单）。哪一块都不装。 */
  static open(bytes: Uint8Array, opts: CartridgeOptions): Cartridge { return new Cartridge(opts, new ZipFile(bytes, opts.codec)); }

  /** 新的工程文件：common 是空的、已经装好（建资源要写 common）。 */
  static create(opts: CartridgeOptions): Cartridge {
    const c = new Cartridge(opts, null);
    const empty = new Map<string, LoadTable>(BLOCK_TABLES.map((t) => [t.name, { rows: 0, columns: new Map(emptyColumns(t)), rowsToken: mintToken() }]));
    c.doc.loadBlock("common", "common", BLOCK_TABLES, empty, mintToken());
    return c;
  }

  // ───────────── 块的名单 ─────────────

  /** 现在有哪些块（common + 每个带 file 的资源）。common 装了看活的表，没装看原文件。 */
  blocks(): BlockInfo[] {
    const out: BlockInfo[] = [{ id: "common", kind: "common", path: COMMON_PATH, loaded: this.isLoaded("common"), inFile: !!this._zip }];
    const v = this._commonView();
    if (!v) return out;
    for (const comp of ["scene", "geometry", "texture"] as const) {
      const ent = v.num(comp, "entity");
      for (const r of v.rows(comp)) {
        const id = v.guid(ent[r]);
        const src = this._fileBlocks.get(id);
        out.push({ id, kind: BLOCK_OF[comp], path: v.text(comp, "file", r), loaded: this.isLoaded(id), inFile: !!src && !!this._zip?.has(src.path) });
      }
    }
    return out;
  }
  block(id: string): BlockInfo {
    const b = this.blocks().find((x) => x.id === id);
    if (!b) throw new FileFormatError(`no block ${id} (blocks are common and the resources with a file)`);
    return b;
  }
  isLoaded(id: string): boolean { return this.doc.blocks.has(id); }

  /**
   * 读的时候、存盘前看头时没理的东西：不认识的条目、数组、说明、清单里的键（第 27 条、第二十节第 2 条）。存的时候不写。
   * 没装的块里的，存过一次才知道（存盘前才看它的头）。
   */
  ignored(): readonly string[] { return this._ignored.slice(); }

  /** 原样交给上层的桌面文件（workbench/…、thumbnail.jpg）：这份文件现在有的那些。存的时候上层交回来，或者明着说删（null）。 */
  passThrough(): Map<string, Uint8Array> {
    const m = new Map<string, Uint8Array>();
    for (const [k, v] of this._desk) m.set(k, v ?? this._zip!.read(k));
    return m;
  }

  /** 原文件读了多少（zip 那一层的计数；新的工程文件全是 0）。 */
  readStats(): ReadStats { const s = this._zip?.stats; return s ? { ...s } : { compressedRead: 0, inflated: 0, rawCopied: 0, directoryBytes: 0 }; }

  // ───────────── 目录、只读地取 ─────────────

  /** 一块里有哪些数组、各多大。没装的块只解开头（第 70 条）；装了的看它现在的样子。 */
  directory(id: string): Directory {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const { header, path } = this._headOf(b);
    return {
      block: id, path,
      arrays: [...header.arrays.values()].map((a) => ({ name: a.name, dtype: a.dtype, shape: a.shape, bytes: a.end - a.begin })),
      meta: { ...header.meta },
    };
  }

  /**
   * 点名取一块的几个数组：普通的只读数组。没有这个数组 = 抛（第 68 条）。没装的块只解到最后一个点了名的数组为止。
   * 被省掉的照说明铺满（说明带着类型和每行的形状，第二十节第 7 条），几何的块也一样。
   */
  take(id: string, names: readonly string[]): Map<string, Tensor> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const loaded = this._loadedBytes(b);
    let header: SafeHeader, bytes: Uint8Array;
    if (loaded) { header = parseHeader(loaded, loaded.length); bytes = loaded; }
    else ({ header, bytes } = this._headOf(b, () => names));
    for (const n of names) if (!header.arrays.has(n) && header.meta[`omitted.${n}`] === undefined) throw new FileFormatError(`block ${id} has no array ${n}`);
    const out = new Map<string, Tensor>();
    for (const n of names) {
      if (header.arrays.has(n)) { out.set(n, tensorAt(bytes, header, n)); continue; }
      let o;
      try { o = parseOmitted(header.meta[`omitted.${n}`]!, `block ${id} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      out.set(n, fillOmitted(o, rowsInHeader(header, n, id)));
    }
    return out;
  }

  // ───────────── 装载 ─────────────

  /** 把一块整块装进来改。不是一步、不进撤销、不算改过（第 66 条）。读不了 / 自检不过 = 抛，什么都没装。已经装了 = 返回那一个。 */
  load(id: string): Block {
    const have = this.doc.block(id);
    if (have) return have;
    const b = this.block(id);
    if (!b.inFile) throw this._missing(b);
    const path = this._source(b);
    const bytes = this._zip!.read(path);
    let p: Block;
    if (b.kind === "common" || b.kind === "tree") {
      const what = b.kind === "common" ? COMMON_PATH : `tree ${id} (${path})`;
      const dec = b.kind === "common" ? this._commonFile! : decodeTablesBlock(bytes, what, this._stamp(path));
      const issues = checkBlock(decodedView(dec.tables), { block: id, kind: b.kind, sceneGuid: id, resolve: (g) => this.resolve(g) });
      if (issues.length) throw new ContractError(issues);
      p = this.doc.loadBlock(id, b.kind, BLOCK_TABLES, dec.tables, this._stamp(path));
      if (b.kind === "tree") for (const x of dec.ignored) this._ignore(`${path}:${x}`);
      // 装进来什么都不改 = 存盘用原来的字节（第 63 条）；有没理的东西就重新编码（第 27 条：再存就没有了）
      if (!dec.ignored.length) this._enc.set(id, { block: p, token: p.token, raw: this._zip!.raw(path) });
    } else {
      if (b.kind === "geometry") {
        const issues = checkGeometryPackage(bytes);
        if (issues.length) throw new ContractError(issues.map((i) => ({ code: "geometry-structure" as const, block: id, detail: `${i.array}: ${i.detail}` })));
      }
      p = this.doc.loadBytesBlock(id, b.kind, bytes, this._stamp(path));
      this._enc.set(id, { block: p, token: p.token, raw: this._zip!.raw(path) });
    }
    this._scanned.delete(id);
    return p;
  }
  /** 原文件里一个条目的戳（zip 目录里的 crc 和解开以后的长度；不读数据）。 */
  private _stamp(path: string): Token { const e = this._zip!.info(path); return stampOf(e.crc32, e.size); }
  /** 全部装进来（只给工具和测试）。 */
  loadAll(): void { this.load("common"); for (const b of this.blocks()) this.load(b.id); }

  /** 装好的块里的一张表。没装 = NotLoadedError（不是空的）。 */
  table(id: string, name: string): Table {
    const p = this.doc.block(id);
    if (!p) throw new NotLoadedError(id, `table ${name}`);
    if (p.bytes) throw new FileFormatError(`block ${id} is a whole-bytes ${p.kind}, it has no tables`);
    const t = p.tables.get(name);
    if (!t) throw new FileFormatError(`block ${id} has no table ${name}`);
    return t;
  }
  /** 装好的整块字节（几何的块 = 不压的 .safetensors；画 = 原样的文件）。 */
  bytesOf(id: string): Uint8Array {
    const p = this.doc.block(id);
    if (!p) throw new NotLoadedError(id, "bytes");
    if (!p.bytes) throw new FileFormatError(`block ${id} is a set of tables, not whole bytes`);
    return p.bytes;
  }

  // ───────────── 引用 ─────────────

  /** 一个 GUID 在 common 里是什么（带哪种资源类的组件；"other" = 住在 common、不是资源）。找不到 = null（断的引用，第 57 条）。 */
  resolve(guid: string): string | null { return this._index().get(guid) ?? null; }

  /** 一块用到了外面的谁。没装、也没读过名单 = null。 */
  linksOf(id: string): BlockLinks | null {
    const b = this.block(id);
    const p = this.doc.block(id);
    if (b.kind === "texture") return EMPTY_LINKS;
    if (p) return p.bytes ? geometryLinks(p.bytes) : blockLinks(blockView(p), b.kind === "common" ? "common" : "tree", b.kind === "tree" ? id : null);
    if (b.kind === "common") return blockLinks(decodedView(this._commonFile!.tables), "common", null);
    return this._scanned.get(id) ?? null;
  }

  /** 把没装的块的名单读一遍（不装）。返回读了多少。 */
  scanUses(): { readonly blocks: number; readonly compressedRead: number; readonly inflated: number; readonly ms: number } {
    const t0 = performance.now();
    const s0 = this.readStats();
    let n = 0;
    for (const b of this.blocks()) {
      if (b.loaded || b.kind === "common" || b.kind === "texture" || this._scanned.has(b.id)) continue;
      if (!b.inFile) throw this._missing(b);
      this._scanned.set(b.id, b.kind === "tree" ? this._treeLinksFromFile(b) : this._geometryLinksFromFile(b));
      n++;
    }
    const s1 = this.readStats();
    return { blocks: n, compressedRead: s1.compressedRead - s0.compressedRead, inflated: s1.inflated - s0.inflated, ms: performance.now() - t0 };
  }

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

  // ───────────── 建、换、删资源（和铸 GUID、定路径同一步）─────────────

  /** 一行实体在一块里：已经有（住在这里或占位）就返回它，没有就加一行占位的。块要装着。 */
  refRow(step: Step, id: string, guid: string): number {
    const t = this.table(id, "entity");
    for (let r = 0; r < t.end; r++) if (t.alive(r) && t.guid(r) === guid) return r;
    return t.addRow(step, { guid, absent: 1 });
  }

  /** 新的场景：common 里一行 + 一棵空的树（文件 trees/<GUID>.safetensors）。返回 GUID。 */
  addScene(step: Step, opts?: { readonly name?: string }): string {
    const g = this._mint();
    const path = `trees/${g}.safetensors`;
    const e = this._addResourceRow(step, g, "scene", { file: path }, opts?.name);
    void e;
    this.doc.addBlock(step, g, "tree", BLOCK_TABLES);
    return g;
  }

  /** 新的一份几何：先查这一块的结构（不过 = 抛，什么都没动），common 里一行 + 整块字节。 */
  addGeometry(step: Step, kind: string, bytes: Uint8Array, opts?: { readonly name?: string }): string {
    this._checkGeometry("new geometry", bytes);
    const g = this._mint();
    this._addResourceRow(step, g, "geometry", { kind, coplanar_tolerance: null, draw_frame: null, file: `geometry/${g}.safetensors` }, opts?.name);
    this.doc.addBytesBlock(step, g, "geometry", bytes, stampOfBytes(bytes));
    return g;
  }

  /** 整份换掉一份几何（一步、能撤销，旧的整份留在记录里）。要装着（第 69 条）。 */
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this.doc.block(guid);
    if (!p) throw new NotLoadedError(guid, "replaceGeometry");
    if (p.kind !== "geometry") throw new FileFormatError(`block ${guid} is a ${p.kind}, not a geometry`);
    this._checkGeometry(`geometry ${guid}`, bytes);
    this.doc.replaceBytes(step, guid, bytes, stampOfBytes(bytes));
  }

  /** 新的一张画 / 原图。ext 不带点（png / ora / jpg …）。 */
  addTexture(step: Step, t: { readonly value: string; readonly content: string; readonly media_type: string; readonly ext: string; readonly bytes: Uint8Array; readonly name?: string }): string {
    if (!/^[a-z0-9]+$/.test(t.ext)) throw new FileFormatError(`texture ext "${t.ext}" must be lowercase letters and digits`);
    const g = this._mint();
    this._addResourceRow(step, g, "texture", { value: t.value, content: t.content, media_type: t.media_type, size: null, uv_layout: null, file: `textures/${g}.${t.ext}` }, t.name);
    this.doc.addBytesBlock(step, g, "texture", t.bytes, stampOfBytes(t.bytes));
    return g;
  }
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this.doc.block(guid);
    if (!p) throw new NotLoadedError(guid, "replaceTexture");
    if (p.kind !== "texture") throw new FileFormatError(`block ${guid} is a ${p.kind}, not a texture`);
    this.doc.replaceBytes(step, guid, bytes, stampOfBytes(bytes));
  }

  /**
   * 删一个资源：它在 common 里的那一行和全部组件，和它的块（装着的话），同一步。
   * 删之前要知道没人用：usersOf 不完整 = 抛（先 scanUses）；有别的块在用 = 抛。common 自己里面的引用由 lib/undo-tables 落定时拦。
   */
  removeResource(step: Step, guid: string): void {
    const u = this.usersOf(guid);
    if (!u.complete) throw new FileFormatError(`cannot tell who uses ${guid} yet (some blocks are neither loaded nor scanned); call scanUses() first`);
    const others = u.users.filter((x) => x !== "common");
    if (others.length) throw new FileFormatError(`${guid} is still used by ${others.join(", ")}`);
    const ent = this.table("common", "entity");
    let row = -1;
    for (let r = 0; r < ent.end; r++) if (ent.alive(r) && ent.guid(r) === guid && ent.col("absent")[r] === 0) { row = r; break; }
    if (row < 0) throw new FileFormatError(`${guid} is not an entity of ${COMMON_PATH}`);
    const p = this.doc.block("common")!;
    for (const t of p.tables.values()) {
      if (t.name === "entity") continue;
      const e = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r) && e[r] === row) t.deleteRow(step, r);
    }
    ent.deleteRow(step, row);
    if (this.doc.block(guid)) this.doc.removeBlock(step, guid);
  }

  // ───────────── 存 ─────────────

  /**
   * 存成一份新的工程文件。只读表、不改表（第 62 条）；存完 markSaved。
   * passThrough = 上层交回来的桌面文件（workbench/…、thumbnail.jpg）：字节 = 原样写进去；null = 明着说删。
   * 这份文件现在有的桌面文件（passThrough() 给的那些），上层要么交回来、要么说删；两样都没有 = 拒存、点名（第二十节第 6 条）。
   * 存不了 = 抛，什么都没写、缓存和名单都不动：有一块的条目不在、两个资源同一个路径、桌面文件没交代、
   * 要重新编码的块（common、树；装着改过的，或者没装、头里有不认识的东西的）契约自检不过（第二十节第 4 条，第五种拒存；
   * writeAnyway = 照样写，毛病进结果）。
   */
  save(opts: SaveOptions): SaveResult {
    if (this.doc.openStep) throw new FileFormatError(`save while a step is open (${this.doc.openStep.command.name}); commit or cancel it first`);
    const savedTok = this.doc.token;   // 没开着的步：写的就是这个记号那一刻的内容
    for (const k of opts.passThrough.keys()) if (!(k === THUMBNAIL_PATH || (k.startsWith(WORKBENCH_DIR) && !pathProblem(k.slice(WORKBENCH_DIR.length))))) throw new FileFormatError(`passThrough only takes ${WORKBENCH_DIR}… and ${THUMBNAIL_PATH}, not "${k}"`);
    const unanswered = [...this._desk.keys()].filter((k) => !opts.passThrough.has(k)).sort();
    if (unanswered.length) throw new FileFormatError(`the file has ${unanswered.map((k) => `"${k}"`).join(", ")}, which the caller neither handed back nor marked for deletion (null); nothing was written`);
    const bl = this.blocks();
    const seen = new Map<string, string>();
    for (const b of bl) {
      const bad = b.kind === "common" ? null : pathProblem(b.path);
      if (bad) throw new FileFormatError(`the ${b.kind} ${b.id} has file "${b.path}", which ${bad}`);
      const was = seen.get(b.path);
      if (was) throw new FileFormatError(`${was} and ${b.id} both have file "${b.path}"`);
      seen.set(b.path, b.id);
      if (!b.loaded && !b.inFile && !(b.kind === "common" && this._commonFile)) throw this._missing(b);
    }
    // 先算：每一块写什么；要重新编码的表的块先自检。这一段不改任何东西。
    const encoded: string[] = [], reused: string[] = [], copied: string[] = [];
    const entries: ZipEntryIn[] = [];
    const commits: (() => void)[] = [];
    const issues: ContractIssue[] = [];
    const mb = manifestBytes(this._savedBy);
    entries.push(this._manifest && sameBytes(mb, this._manifest) ? { path: MANIFEST_PATH, raw: this._zip!.raw(MANIFEST_PATH) } : { path: MANIFEST_PATH, data: mb, store: false });
    const order = [bl[0], ...bl.slice(1).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))];
    for (const b of order) {
      const p = this.doc.block(b.id);
      if (!p) {
        const re = this._planUnloaded(b, issues);
        if (!re) { entries.push({ path: b.path, raw: this._zip!.raw(this._source(b)) }); copied.push(b.id); continue; }
        entries.push({ path: b.path, raw: re.raw });
        (re.fresh ? encoded : reused).push(b.id);
        if (re.cache && !re.issues) commits.push(re.cache);
        if (re.note) commits.push(re.note);
        continue;
      }
      const c = this._enc.get(b.id);
      if (c && c.block === p && c.token === p.token) { entries.push({ path: b.path, raw: c.raw }); reused.push(b.id); continue; }
      let data: Uint8Array, bad = 0;
      if (p.bytes) data = p.bytes;
      else {
        data = encodeTablesBlock(p, { what: b.kind === "common" ? COMMON_PATH : `tree ${b.id}` });
        const iss = this._checkEncoded(b, data);
        issues.push(...iss);
        bad = iss.length;
      }
      const raw = packEntry(data, SELF_COMPRESSED.test(b.path), this._codec);
      const token = p.token;
      if (!bad) commits.push(() => this._enc.set(b.id, { block: p, token, raw }));
      entries.push({ path: b.path, raw });
      encoded.push(b.id);
    }
    if (issues.length && !opts.writeAnyway) throw new ContractError(issues, `save refused, nothing was written (block ${[...new Set(issues.map((i) => i.block))].join(", ")} would not pass its own load check; writeAnyway writes it with the problems listed)`);
    // 桌面文件
    const desk = new Map<string, Uint8Array>();
    for (const [k, v] of opts.passThrough) if (v) desk.set(k, v.slice());
    for (const k of [...desk.keys()].sort()) if (k !== THUMBNAIL_PATH) entries.push({ path: k, data: desk.get(k)!, store: SELF_COMPRESSED.test(k) });
    if (desk.has(THUMBNAIL_PATH)) entries.push({ path: THUMBNAIL_PATH, data: desk.get(THUMBNAIL_PATH)!, store: true });
    const bytes = writeZip(entries, this._codec);
    // 写好了才记：编码的缓存、清掉不认识的东西的块、桌面文件
    for (const f of commits) f();
    this._desk = new Map(desk);
    this.doc.markSaved(savedTok);
    return { bytes, stats: { encoded, reused, copied }, issues };
  }

  /**
   * 没装的块存盘时怎么写（第二十节第 2 条）。null = 原样抄。几何、画整块带；树和 common 看头里有没有不认识的东西：
   * 没有 = 原样抄；有 = 解开、丢掉不认识的、重新编码、自检（不过的进 issues），存成了把丢掉的点进 ignored()。
   * 看过的头记着；重新编码过、查过了的那一份也记着（原文件不变，下次直接用）。
   */
  private _planUnloaded(b: BlockInfo, issues: ContractIssue[]): { raw: ZipRaw; fresh: boolean; cache?: () => void; note?: () => void; issues?: number } | null {
    if (b.kind === "geometry" || b.kind === "texture") return null;
    if (b.kind === "common") {
      // common 打开时整块解过，不认识的东西那时已经点了名
      if (!this._commonFile!.ignored.length) return null;
      const have = this._cleaned.get("common");
      if (have) return { raw: have, fresh: false };
      const scratch = new Doc({ devChecks: false }).loadBlock("common", "common", BLOCK_TABLES, this._commonFile!.tables, this._stamp(COMMON_PATH));
      const data = encodeTablesBlock(scratch, { what: COMMON_PATH });
      const iss = this._checkEncoded(b, data);
      issues.push(...iss);
      const raw = packEntry(data, false, this._codec);
      return { raw, fresh: true, cache: () => this._cleaned.set("common", raw), issues: iss.length };
    }
    let unknown = this._unknown.get(b.id);
    if (!unknown) { unknown = ignoredInHeader(this._headOf(b).header); this._unknown.set(b.id, unknown); }
    if (!unknown.length) return null;
    const have = this._cleaned.get(b.id);
    if (have) return { raw: have, fresh: false };
    const path = this._source(b);
    const dec = decodeTablesBlock(this._zip!.read(path), `tree ${b.id} (${path})`, this._stamp(path));
    const scratch = new Doc({ devChecks: false }).loadBlock(b.id, "tree", BLOCK_TABLES, dec.tables, this._stamp(path));
    const data = encodeTablesBlock(scratch, { what: `tree ${b.id}` });
    const iss = this._checkEncoded(b, data);
    issues.push(...iss);
    const raw = packEntry(data, false, this._codec);
    // 写出去了就把丢掉的点名；查过了才记着这一份（查不过的下次重新查）
    return { raw, fresh: true, cache: () => this._cleaned.set(b.id, raw), note: () => { for (const x of dec.ignored) this._ignore(`${path}:${x}`); }, issues: iss.length };
  }

  /** 要写的一块表的字节，照读的时候那样解开、跑契约的自检（读这份文件的人会做的那一遍）。 */
  private _checkEncoded(b: BlockInfo, data: Uint8Array): ContractIssue[] {
    const kind = b.kind === "common" ? "common" : "tree";
    const dec = decodeTablesBlock(data, kind === "common" ? COMMON_PATH : `tree ${b.id}`, stampOfBytes(data));
    return checkBlock(decodedView(dec.tables), { block: b.id, kind, sceneGuid: b.id, resolve: (g) => this.resolve(g) });
  }

  // ───────────── 自检 ─────────────

  /**
   * 契约的自检（装着的块；树摆树的圈再看读过名单的块）：角色、摆放、父亲链、路径、块和资源对得上、GUID 不重、几何的块的结构。
   * lib/undo-tables 自己的自检是 doc.selfCheck()。
   */
  check(): ContractIssue[] {
    const out: ContractIssue[] = [];
    const bl = this.blocks();
    const live = new Map(bl.map((b) => [b.id, b]));
    for (const p of this.doc.blocks.values()) {
      const b = live.get(p.id);
      if (!b || b.kind !== p.kind) { out.push({ code: "block-without-resource", block: p.id, detail: b ? `the block is a ${p.kind}, ${COMMON_PATH} says ${b.kind}` : `no resource in ${COMMON_PATH} has this block` }); continue; }
      if (p.kind === "common" || p.kind === "tree") out.push(...checkBlock(blockView(p), { block: p.id, kind: p.kind, sceneGuid: p.id, resolve: (g) => this.resolve(g) }));
      else if (p.kind === "geometry") for (const i of checkGeometryPackage(p.bytes!)) out.push({ code: "geometry-structure", block: p.id, detail: `${i.array}: ${i.detail}` });
    }
    for (const b of bl) if (!b.loaded && !b.inFile && b.kind !== "common") out.push({ code: "block-missing", block: b.id, detail: `entry "${b.path}" is neither loaded nor in the original file` });
    // 住在各块里的 GUID 不重（占位的不算）
    const where = new Map<string, string>();
    for (const p of this.doc.blocks.values()) {
      if (p.bytes) continue;
      const v = blockView(p);
      for (const r of v.rows("entity")) {
        if (v.absent(r)) continue;
        const g = v.guid(r), w = where.get(g);
        if (w !== undefined) out.push({ code: "duplicate-guid", block: p.id, entity: g, detail: `also lives in block ${w}` });
        else where.set(g, p.id);
      }
    }
    // 树摆树不许绕成圈（装着的 + 读过名单的树）
    const edges = new Map<string, readonly string[]>();
    for (const b of bl) if (b.kind === "tree") { const l = this.linksOf(b.id); if (l) edges.set(b.id, [...l.places]); }
    for (const cyc of findCycles(edges)) out.push({ code: "tree-cycle", block: cyc[0], detail: `trees place each other in a circle: ${cyc.join(" → ")} → ${cyc[0]}` });
    return out;
  }

  // ───────────── 内部 ─────────────

  private _commonView(): BlockView | null {
    const p = this.doc.block("common");
    if (p) return blockView(p);
    return this._commonFile ? decodedView(this._commonFile.tables) : null;
  }
  private _index(): Map<string, string> {
    const p = this.doc.block("common");
    const token = p ? p.token : "";
    if (this._commonIndex && this._commonIndex.token === token) return this._commonIndex.map;
    const map = new Map<string, string>();
    const v = this._commonView();
    if (v) {
      for (const r of v.rows("entity")) if (!v.absent(r)) map.set(v.guid(r), "other");
      for (const comp of RESOURCE_COMPONENTS) { const ent = v.num(comp, "entity"); for (const r of v.rows(comp)) map.set(v.guid(ent[r]), comp); }
    }
    this._commonIndex = { token, map };
    return map;
  }
  private _addResourceRow(step: Step, guid: string, comp: string, values: Record<string, string | number | null>, name: string | undefined): number {
    const e = this.table("common", "entity").addRow(step, { guid, absent: 0 });
    this.table("common", comp).addRow(step, { entity: e, ...values });
    if (name !== undefined) this.table("common", "name").addRow(step, { entity: e, text: name });
    return e;
  }
  private _checkGeometry(what: string, bytes: Uint8Array): void {
    const issues = checkGeometryPackage(bytes);
    if (issues.length) throw new ContractError(issues.map((i) => ({ code: "geometry-structure" as const, block: what, detail: `${i.array}: ${i.detail}` })));
  }
  /** 原文件里这一块的路径（按 GUID；块的路径在 common 里改过也从原来的地方抄）。 */
  private _source(b: BlockInfo): string {
    if (b.kind === "common") return COMMON_PATH;
    const s = this._fileBlocks.get(b.id);
    if (!s || !this._zip?.has(s.path)) throw this._missing(b);
    return s.path;
  }
  private _missing(b: BlockInfo): BlockMissingError { return new BlockMissingError(b.id, b.kind, this._fileBlocks.get(b.id)?.path ?? b.path); }
  /** 装好的块现在的样子（不压的 .safetensors 字节）；没装 = null。 */
  private _loadedBytes(b: BlockInfo): Uint8Array | null {
    const p = this.doc.block(b.id);
    if (!p) return null;
    return p.bytes ?? encodeTablesBlock(p, { what: b.kind === "common" ? COMMON_PATH : `tree ${b.id}` });
  }
  /**
   * 一块的头。装了的：现在的样子（整块字节）。没装的：只解开头——先解 HEAD_GUESS 个字节（头一般在这里面；整块更小就整块），
   * 头更长再解到头的结尾；want 给了就再解到它点名的数组里最靠后的那个的结尾为止（名单用的数组排在最前面，所以只是开头一小段）。
   * 已经解出来的够了就不再解。bytes = 解出来的那一段（从文件开头起）。
   */
  private _headOf(b: BlockInfo, want?: (h: SafeHeader) => readonly string[]): { header: SafeHeader; path: string; bytes: Uint8Array } {
    const loaded = this._loadedBytes(b);
    if (loaded) return { header: parseHeader(loaded, loaded.length), path: b.path, bytes: loaded };
    if (!b.inFile && b.kind !== "common") throw this._missing(b);
    const path = this._source(b);
    const zip = this._zip!;
    const size = zip.info(path).size;
    let got = zip.readPrefix(path, Math.min(size, HEAD_GUESS));
    const hb = headerSize(got);
    if (got.length < hb) got = zip.readPrefix(path, hb);
    zip.stats.directoryBytes += hb;
    const header = parseHeader(got, size);
    if (!want) return { header, path, bytes: got };
    let need = 0;
    for (const n of want(header)) { const a = header.arrays.get(n); if (a) need = Math.max(need, a.end); }
    const end = header.headerBytes + need;
    return { header, path, bytes: got.length >= end ? got : zip.readPrefix(path, end) };
  }
  /** 一棵没装的树用到了外面的谁：只解开头的名单（entity.guid、entity.absent、place_tree.tree）。 */
  private _treeLinksFromFile(b: BlockInfo): BlockLinks {
    const { header, bytes } = this._headOf(b, () => NAMES_FIRST);
    const what = `tree ${b.id}`;
    const col = (n: string): Tensor | null => {
      if (header.arrays.has(n)) return tensorAt(bytes, header, n);
      const m = header.meta[`omitted.${n}`];
      if (m === undefined) return null;
      let o;
      try { o = parseOmitted(m, `${what} omitted.${n}`); } catch (e) { throw new FileFormatError(e instanceof Error ? e.message : String(e)); }
      return fillOmitted(o, rowsInHeader(header, n, b.id));
    };
    const guids = col("entity.guid"), absent = col("entity.absent"), tree = col("place_tree.tree");
    const outgoing = new Set<string>(), places = new Set<string>();
    if (!guids) return { outgoing, places };
    const rows = guids.shape[0] ?? 0;
    if (guids.dtype !== "U8" || guids.shape[1] !== 16) throw new FileFormatError(`${what}: entity.guid is not [rows, 16] U8`);
    if (absent && (absent.shape[0] ?? 0) !== rows) throw new FileFormatError(`${what}: entity.absent has ${absent.shape[0]} rows, entity.guid has ${rows}`);
    const g = (r: number): string => guidText(guids.data as Uint8Array, r * 16);
    // 占位的行 = 这一块用到了外面的谁（这棵树所属的场景不算）。编码时没人指着的占位行不写（第 56 条），所以规范的文件里和装进来数的一样。
    for (let r = 0; r < rows; r++) if (absent && absent.data[r] === 1) { const x = g(r); if (x !== b.id) outgoing.add(x); }
    if (tree) for (let i = 0; i < tree.data.length; i++) {
      const r = Number(tree.data[i]);
      if (r < 0 || r >= rows) throw new FileFormatError(`${what}: place_tree.tree row ${i} points at entity row ${r}, which has ${rows} rows`);
      if (!absent || absent.data[r] !== 1) continue;
      const x = g(r);
      if (x !== b.id) places.add(x);
    }
    return { outgoing, places };
  }
  /** 一份没装的几何用到了外面的谁：它的 `<T>.guid` 数组（排在最前面，只解开头）。 */
  private _geometryLinksFromFile(b: BlockInfo): BlockLinks {
    const { header, bytes } = this._headOf(b, (h) => guidArraysOf(h).map((a) => a.name));
    return guidLinks(header, bytes);
  }
  /** 记一条没理的东西（同一条不记两遍）。 */
  private _ignore(x: string): void { if (!this._ignoredSet.has(x)) { this._ignoredSet.add(x); this._ignored.push(x); } }
}

// ───────────── 小工具 ─────────────

const EMPTY_LINKS: BlockLinks = Object.freeze({ outgoing: new Set<string>(), places: new Set<string>() });

function geometryLinks(bytes: Uint8Array): BlockLinks { return guidLinks(parseHeader(bytes, bytes.length), bytes); }
/** 几何的名单：每个 `<T>.guid` 里的 GUID。bytes 只要解到这几个数组的结尾。 */
function guidLinks(h: SafeHeader, bytes: Uint8Array): BlockLinks {
  const out = new Set<string>();
  for (const a of guidArraysOf(h)) { const d = tensorAt(bytes, h, a.name).data as Uint8Array; for (let i = 0; i < d.length; i += 16) out.add(guidText(d, i)); }
  return { outgoing: out, places: new Set() };
}

/** 桌面文件（数据层不解释，原样交给上层）。 */
const isDeskPath = (p: string): boolean => p === THUMBNAIL_PATH || p.startsWith(WORKBENCH_DIR);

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

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** 新文件的空表：每一列一个新铸的记号；整数格的列用声明里新建时的格子。 */
function emptyColumns(t: (typeof BLOCK_TABLES)[number]): [string, LoadColumn][] {
  const cols = t.guid ? [{ name: "guid", type: "guid" as const }, ...t.columns] : t.columns;
  return cols.map((c): [string, LoadColumn] => {
    const has = c.optional ? new Uint8Array(0) : undefined;
    const token = mintToken();
    if (c.type === "f64") {
      const grid = "grid" in c && c.grid ? { unit: c.grid.unit, step: gridStep(c.grid.unit)!, bits: c.grid.bits } : undefined;
      return [c.name, { num: new Float64Array(0), has, token, grid }];
    }
    if (c.type === "i32") return [c.name, { num: new Int32Array(0), has, token }];
    if (c.type === "u8" || c.type === "bool") return [c.name, { num: new Uint8Array(0), has, token }];
    return [c.name, { vals: [], has, token }];
  });
}

/** 有向图里的圈（每个圈报一次，从最小的那个点起）。 */
function findCycles(edges: ReadonlyMap<string, readonly string[]>): string[][] {
  const out: string[][] = [], seen = new Set<string>();
  const color = new Map<string, number>(), stack: string[] = [];
  const visit = (u: string): void => {
    color.set(u, 1); stack.push(u);
    for (const w of edges.get(u) ?? []) {
      if (!edges.has(w)) continue;
      const c = color.get(w) ?? 0;
      if (c === 0) visit(w);
      else if (c === 1) {
        const cyc = stack.slice(stack.indexOf(w));
        const m = cyc.indexOf([...cyc].sort()[0]);
        const norm = [...cyc.slice(m), ...cyc.slice(0, m)];
        const key = norm.join(">");
        if (!seen.has(key)) { seen.add(key); out.push(norm); }
      }
    }
    stack.pop(); color.set(u, 2);
  };
  for (const u of [...edges.keys()].sort()) if (!color.get(u)) visit(u);
  return out;
}
