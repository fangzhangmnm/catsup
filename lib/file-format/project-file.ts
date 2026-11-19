// lib/file-format/project-file.ts —— 一份工程文件（.catsup，zip）⇄ lib/undo-tables 的块：能改的那条路（第 2 集刀 3 第二段乙；取代 Cartridge）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft4.md（刀 5 乙起；第四稿没改到的照第三稿）；提案 = ai-docs/20261117-episode2-segment-b-proposal.md（第五、六、九、十节，12.2）；
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第十六、十九至二十二、二十五至二十九节。
//
// 文件里的一块对应内存里的一块：common 一个（id "common"）；每一块部件、每份几何、每张画各一个，id = 种类 + 所属那一行的 GUID（`parts:<GUID>`，
// paths.ts blockId；刀 5 甲，edited by Claude Opus 5.5 2026-11-17：以前 id 就是 GUID，第四稿里一个 GUID 能有两种块）。几何、画是一整块字节。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照第四稿换成定义 + 部件。建定义 addDefinition（自成一块或住在别的定义那一块）、
// 放部件 addPart（行放进它所在的定义的老家那一块）；删定义 = 连它里面的部件一起删，被摆着、有人住在它那一块 = 删不掉（施工单第四十节第 8 处）；孤儿 orphans。
// 读来源靠一份 ProjectReader（reader.ts，只读的那条路；规矩的检查、毛病的名单、桌面和派生的条目都在那边）。这里加的：
// · 修改锁：open 生出来锁着，create 生出来不锁。锁的布尔只住在 Doc 里（lock / unlock 改它）。锁着能读、能取、能另存一份；
//   装成能改的（load）、存回原件不行（LockedError）。装到一半被锁上：装完那一刻再问一次，锁着就丢掉、LockedError。
// · 装（load）：整块读、查规矩；这一块有毛病 = 拒装，点名毛病（第二十八节第 4 条），别的块照装。同一块同时要两次 = 同一个 promise。
// · 存（save）：分两半（提案 6.1）。同步的一半查完会拒的、给改过的块编码（快照拍在这一刻）；异步的一半一个条目一个条目写。
//   没改过的块（没装的；装了、记号和来源记号一样的）一律从来源按范围原样抄：不看头、不解开、不查规矩（第三十三节：存盘的代价和
//   会不会被拒只跟这次改了什么有关）。「没变」= 块现在的记号等于来源记号（装进来时 = 那一条的戳，带着不认识的东西也一样；
//   adopt 之后 = 回执里的记号）。存盘期间可以接着做步；同时只许一次存盘。
//   存完不记「存过了」：上层拿回执 markSaved。去处不能是来源本身（数据层查不了，归上层）。
// · adopt(回执, 新来源)：先拿新来源的目录逐条对回执，对上了才换（第二十二节第 5 条）。
// · 单子：装进来一块、换了来源、查出了规矩的毛病，由这里发（onEvent）；Doc 里的变化照旧走 doc.onChanges。
// · 人的东西（第三段，edited by Claude Opus 5.5 2026-11-17；施工单第三十七、三十八节；custom.ts 说怎么认）：装进来时照文件里的样子
//   生成声明（程序的表多出人的列、人的表、一张没有列的 carry 表放原样带着的东西），一起交给 Doc：增删行、撤销、被指着的计数都走 Doc 现有的路。
//   删（dropCustom）= removeColumn / deleteRow，一步、能撤销；几何的块里的只列不删；清单的键、不认识的条目只在存盘时 SaveOptions.drop。
//   删一个实体 = deleteEntity：挂在它上面的行（程序的表 + 人的表）一起删。只剩人的引用指着它 = 那一行变成占位的、人的引用断了
//   （名单里 CustomItem.broken 数得出来；第三十九节第 4 处）。程序要写的名字撞上人带着的 = 落定那一步就拒（Doc 的 commitCheck，第 5 处）。
//   不认识的条目每次存盘原样抄；新块的路径撞上一个不认识的条目 = 拒存、点名两边（第 11 条）。清单里不认识的键原样带着（第 9 条）。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import { Doc, DuplicateGuidError as TableDuplicateGuidError, LockedError, WORKBENCH_KIND, mintToken, type Changes, type CommitProblem, type DocOptions, type Block, type LoadColumn, type LoadTable, type Numbers, type Step, type Table, type TableDecl, type Token } from "../undo-tables/index.ts";
import { ZipReader, ZipWriter, parseHeader, type ByteSink, type ByteSource, type ZipCodec, type ZipEntryInfo } from "../binary-layout/index.ts";
import { COMMON_BLOCK, COMMON_PATH, MANIFEST_PATH, SELF_COMPRESSED, THUMBNAIL_PATH, blockId, blockOwner, defaultBlockPath, isDeskPath, isDerivedPath, pathProblem, type BlockId } from "./paths.ts";
import { BLOCK_TABLES, DEFINITION_KINDS, GEOMETRY_KINDS, type SchemaTable } from "./schema.ts";
import { allCols, arraySpec, splitMeta } from "./table-arrays.ts";
import { customMayClash, encodeTablesBlock, ownershipConflicts } from "./block-codec.ts";
import { brokenPersonRefs, decodeTablesBlock, geometryCustomItems, geometryMine, personEntityRefs, type BlockCustom, type CustomColumnMeta, type CustomItem } from "./custom.ts";
import { ENTITY_HOOK } from "./names.ts";
import { DuplicateGuidError, EMPTY_LINKS, SLOT_TABLE_NAMES, blockLinks, checkBlock, checkSlotCodes, decodedView, embedContents, findCycles, findOrphans, homeAt, mergePlaces, slotsAt, type BlockLinks, type BlockView, type ContractIssue, type ImportFacts, type OrphanAnswer, type ResolveKind, underOf } from "./rules.ts";
import { duplicatesWhy, fileLookup, geometrySlotIssues, portFileBlocks, usersIn, type FileBlockEntry, type FileLookup, type Resolved, type UsesSource } from "./file-index.ts";
import { checkGeometryBlock, usedSlotCodes } from "./geometry-check.ts";
import { parseStamp, stampOfBytes } from "./stamps.ts";
import { AdoptMismatchError, BlockMissingError, ContractError, FileFormatError, NotLoadedError } from "./errors.ts";
import {
  NOT_LOADED, ProjectReader, asFileError, directoryOf, entryItem, manifestBytes, manifestItem, tableMine, takeArrays, takeRawArrays,
  type BlockInfo, type CustomListing, type Directory, type FileEvent, type ManifestKey, type ReadStats, type ScanStats, type Taken, type TakenRaw, type UsersAnswer,
} from "./reader.ts";

/** 表的声明：schema.ts 的普通数据直接递给 Doc（结构上就是 TableDecl；对不上这里类型检查就红）。新建的块用它；装进来的块用文件生成的那一份。 */
const TABLE_DECLS: readonly TableDecl[] = BLOCK_TABLES;
/** 程序的表里挂在实体上的（有一列 entity 指着实体的那些表）。 */

// ───────────── 对外的形状 ─────────────

export interface ProjectFileOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。同步、异步都行。 */
  readonly codec: ZipCodec;
  /** 写进清单的「哪一版程序存的」。 */
  readonly savedBy: string;
  /** 开发和测试：lib/undo-tables 的影子比对 + 每一步落定 / 撤销 / 重做之后跑契约的自检（不过 = 抛 ContractError）。 */
  readonly devChecks?: boolean;
  /** 交给 Doc 的别的选项（配额、测试的出错口子）。 */
  readonly doc?: Omit<DocOptions, "devChecks" | "commitCheck">;
  /** 铸 GUID（测试想要确定的就递一个）。不给 = crypto.randomUUID。 */
  readonly mintGuid?: () => string;
}

export interface SaveOptions {
  /** 去处。不能是来源本身（边读边往同一个文件里写会坏；数据层查不了，归上层）。 */
  readonly sink: ByteSink;
  /** workbench/… 和 thumbnail.jpg：字节 = 原样写；null = 明着说删。来源里有、这里没交代 = 拒存、点名（第 76 条）。 */
  readonly workbench: ReadonlyMap<string, Uint8Array | null>;
  /** derived/…：交了就原样写；来源里有、这里没交 = 丢掉，不拒。 */
  readonly derived?: ReadonlyMap<string, Uint8Array>;
  /** 另存一份：锁着也能存（家族标准：另存为永远可以）。 */
  readonly asCopy?: boolean;
  /** 有毛病也照样写（第二十节第 4 条的逃生口）：只许和 asCopy 一起用。毛病列在结果的 issues 里。 */
  readonly writeAnyway?: boolean;
  /** 这一次不写的人的东西（不进撤销）："manifest:<键>" = 清单里不认识的键；"file:<路径>" = 不认识的条目。来源里没有 = 拒存、点名。 */
  readonly drop?: readonly string[];
}

export interface SaveReceipt {
  /** 编码那一刻整份工件的记号。markSaved 记的就是它。 */
  readonly token: Token;
  /** 写出去的每个条目（路径、校验码、大小、压过的大小、本地头在哪）。adopt 拿它对新文件。 */
  readonly entries: readonly ZipEntryInfo[];
  /** 每块在编码那一刻的记号，和它在新文件里的路径。 */
  readonly blocks: ReadonlyMap<BlockId, { readonly path: string; readonly token: Token }>;
  readonly asCopy: boolean;
}

export interface SaveResult {
  readonly receipt: SaveReceipt;
  /** encoded = 重新编码写的；copied = 从来源原样抄的。 */
  readonly stats: { readonly encoded: readonly BlockId[]; readonly copied: readonly BlockId[] };
  /** 写出去的块里规矩没过的那几条（只有 writeAnyway 才会不是空的）：上层拿去告诉人。 */
  readonly issues: readonly ContractIssue[];
}

/** 嵌入的一样东西（replaceEmbed 的一项；第 3 集刀 1c）：这份文件里的身份、那边的 GUID、当什么用（= 口岸块里它的内容那张资源表）、带进来时那边的戳、这一份的封条。 */
export interface EmbedItem {
  readonly guid: string;
  readonly remoteGuid: string;
  readonly as: string;
  readonly stamp: string;
  readonly seal: string;
}
/**
 * 从一份外面的文件嵌进来的整块内容（replaceEmbed）：每一样的身份 + 口岸块的字节（一块表，.safetensors）+ 它带的块的字节，
 * 按口岸块里写的路径（imports/… ，definition.file、part_block.file、texture.file）。
 */
export interface EmbedContent {
  readonly items: readonly EmbedItem[];
  readonly block: Uint8Array;
  readonly files: ReadonlyMap<string, Uint8Array>;
}
/** replaceEmbed 做成了；这一次没查的（code = not-checked：哪个口岸读不懂、哪一样没查；不拦这一步，施工单第三十一节第 2 条）。 */
export interface EmbedOutcome {
  readonly notChecked: readonly ContractIssue[];
}

/** 新的一个定义（addDefinition）。 */
export interface NewDefinition {
  /** definition.kind：empty，或有几何的种类（mesh、brep）。 */
  readonly kind: string;
  /** 有几何的种类：几何那一块的字节（先查结构，不过 = 抛、什么都没动）。empty 不给。 */
  readonly geometry?: Uint8Array;
  readonly name?: string;
  /** 入口的记号（第四节 scene）：没人摆也不算孤儿。 */
  readonly scene?: boolean;
  /**
   * 它里面的部件存在哪：不给 = 自成一块（新的一块部件，默认路径 workpiece/parts/<GUID>.safetensors）；
   * 给 = 住在那个定义那一块（lives_in；那个定义要自成一块）。第四节：新建的定义住在它被创建时所在的那一块，归上层定。
   */
  readonly livesIn?: string;
  /**
   * 第 3 集第四十一节第 1 刀（edited by Claude Opus 5.5 2026-11-19）：GUID 由调的人给（命令串在两台机器上得到同样的字节）。
   * 不给 = 照旧铸一个（老的调用点）。给的 GUID 这份文件的 common 里已经有一行（住着的、占位的都算）= 抛，什么都没动。
   */
  readonly guid?: string;
  /** 几何照抄另一个定义的那一块（抄一份定义用；字节是同一个对象，不拷）。那一块要装着；和 geometry 只给一样。 */
  readonly geometryOf?: string;
}

/** 每读一个数组，连同它的记号报一次（算派生数据的人记下读了什么）。 */
export type ReadRecorder = (r: { readonly block: BlockId; readonly array: string; readonly token: Token }) => void;

export interface Reads {
  /** 手上有的才给：装着的块里数的那几种列（值、.has），0 拷贝的视图（只到 table.end 那几行，下一次写之前有效）。没装 = NOT_LOADED。 */
  peek(block: BlockId, array: string): { readonly data: Numbers; readonly token: Token } | typeof NOT_LOADED;
  /** 装着的整块字节（几何、画）。没装 = NOT_LOADED。 */
  bytes(block: BlockId): { readonly data: Uint8Array; readonly token: Token } | typeof NOT_LOADED;
  /** 从文件拿（装着的块也行，给拷贝）。 */
  take(block: BlockId, arrays: readonly string[]): Promise<Map<string, Taken>>;
}

// ───────────── 工程文件 ─────────────


/** 存盘时一个块的写法。 */
type Planned =
  | { readonly how: "copy"; readonly b: BlockInfo; readonly from: string; readonly token: Token }
  | { readonly how: "data"; readonly b: BlockInfo; readonly data: Uint8Array; readonly crc?: number; readonly token: Token };

export class ProjectFile {
  readonly doc: Doc;
  private readonly _codec: ZipCodec;
  private readonly _savedBy: string;
  private readonly _mint: () => string;
  private _src: ProjectReader | null;
  private _unsubSrc: (() => void) | null = null;
  /** 装着的块：来源里那一条是它的哪个记号（块现在的记号等于它 = 没变，存盘从来源抄）。 */
  private readonly _srcTok = new Map<string, Token>();
  private readonly _loading = new Map<string, Promise<Block>>();
  private _saving = false;
  /** replaceEmbed 加进来的口岸块和它带的块：当时的记号（落定时对不上 = 别的路写了，拒；刀 1c）。 */
  private readonly _embedTok = new WeakMap<Block, Token>();
  private readonly _receipts = new WeakSet<SaveReceipt>();
  private readonly _listeners = new Set<(e: FileEvent) => void>();
  /** 装进来的表的块里人的东西的另一半（carry 和人的表名）+ 装的时候的名单。新建的块没有。 */
  /** mayClash = 人带着的东西里有可能和程序的名字撞的（block-codec.ts customMayClash）；没有的块落定时不查名字。 */
  /** 按块对象记（刀 1c，edited by Claude Opus 5.5 2026-11-18）：整块换掉的口岸块撤销回去以后，旧的那个对象带着它自己的那一份。 */
  private readonly _custom = new WeakMap<Block, { readonly custom: BlockCustom; readonly items: readonly CustomItem[]; readonly mayClash: boolean }>();

  private constructor(opts: ProjectFileOptions, src: ProjectReader | null) {
    this._codec = opts.codec;
    this._savedBy = opts.savedBy;
    this._mint = opts.mintGuid ?? (() => globalThis.crypto.randomUUID());
    this._src = null;
    // 落定那一步就查名字归谁（第三十九节第 5 处）：程序要写的名字撞上人带着的 = 这一步被拒，不留到存盘
    this.doc = new Doc({ ...(opts.doc ?? {}), devChecks: !!opts.devChecks, commitCheck: (blocks, changes) => [...this._namesCheck(blocks), ...this._slotCommitCheck(changes), ...this._embedGate(blocks)] });
    this._setSource(src);
    if (opts.devChecks) {
      this.doc.onChanges((c) => {
        if (c.why !== "commit" && c.why !== "undo" && c.why !== "redo") return;
        const issues = this.check();
        if (issues.length) throw new ContractError(issues);
      });
    }
  }

  /** 打开：只读末尾的目录、清单、common（块的名单）；哪一块都不装。生出来锁着。规矩的毛病不拒开（进 issues()）；块的名单读不出 = 打不开。 */
  static async open(source: ByteSource, opts: ProjectFileOptions): Promise<ProjectFile> {
    const reader = await ProjectReader.open(source, { codec: opts.codec });
    const f = new ProjectFile(opts, reader);
    f.doc.setLocked(true);
    return f;
  }

  /** 新的工程文件：不锁；common 是空的、已经装好（建资源要写 common）。 */
  static create(opts: ProjectFileOptions): ProjectFile {
    const f = new ProjectFile(opts, null);
    const empty = new Map<string, LoadTable>(BLOCK_TABLES.map((t) => [t.name, { rows: 0, columns: new Map(emptyColumns(t)), rowsToken: mintToken() }]));
    f.doc.loadBlock("common", "common", TABLE_DECLS, empty, mintToken());
    return f;
  }

  // ───────────── 锁 ─────────────

  get locked(): boolean { return this.doc.locked; }
  /** 锁上。有一步开着而且写过工件 = 抛（先落定或取消）。装着的块留着（锁只拦写，不卸货）。 */
  lock(): void { this.doc.setLocked(true); }
  unlock(): void { this.doc.setLocked(false); }

  // ───────────── 块的名单 ─────────────

  /** 现在有哪些块（common + 每个带 file 的资源）。common 装了看活的表，没装看来源。 */
  blocks(): BlockInfo[] {
    const p = this.doc.block("common");
    if (!p) return this._src!.blocks().map((b) => ({ ...b, loaded: this.isLoaded(b.id) }));
    // 刀 1c：名单和只读的路同一份算法（file-index.ts）：common 里带 file 的 + 口岸块 + 口岸块里带 file 的。
    // 第 ③ 段（QI-6）：每问一次现算（代价 = 块数），不缓存；一步里反复走的路上不调它，问一块用 block(id)。
    const lk = this._lookup();
    const out: BlockInfo[] = [this._commonInfo(lk)];
    for (const b of lk.blocks()) out.push(this._infoOf(b, lk));
    return out;
  }
  /** 一块（第 ③ 段：直接问主人那一行，不建整份名单）。 */
  block(id: BlockId): BlockInfo {
    if (!this.doc.block(COMMON_BLOCK)) return { ...this._src!.block(id), loaded: this.isLoaded(id) };
    const lk = this._lookup();
    if (id === COMMON_BLOCK) return this._commonInfo(lk);
    const b = lk.entry(id);
    if (!b) throw new FileFormatError(`no block ${id} (blocks are common and the resources with a file)`);
    return this._infoOf(b, lk);
  }
  private _commonInfo(lk: FileLookup): BlockInfo {
    return { id: COMMON_BLOCK, kind: "common", owner: null, path: COMMON_PATH, loaded: true, inFile: !!this._src, ...(lk.commonBroken !== null ? { broken: lk.commonBroken } : {}) };
  }
  private _infoOf(b: FileBlockEntry, lk: FileLookup): BlockInfo {
    const br = b.kind === "embed" ? lk.portBroken(b.owner) : null;
    return { id: b.id, kind: b.kind, owner: b.owner, path: b.path, loaded: this.isLoaded(b.id), inFile: !!this._src && this._src._has(b.id), ...(b.port !== undefined ? { port: b.port } : {}), ...(br !== null ? { broken: br } : {}) };
  }
  isLoaded(id: BlockId): boolean { return this.doc.blocks.has(id); }

  /**
   * 人的东西的名单（第三十七节第 15 条）：清单里不认识的键、不认识的条目、装着的块（照现在的样子：删了的不列）、来源里读过的块。
   * 不为它去读块：unread = 还有几块没看（scanCustom 去看）；unreadable = 看了、结构读不懂的。
   */
  custom(): CustomListing {
    const items: CustomItem[] = [];
    const src = this._src;
    if (src) {
      for (const k of src._manifestCarried) items.push(manifestItem(k));
      for (const path of src._unknownEntryPaths) items.push(entryItem(path, src._zipReader.info(path).compressedSize));
    }
    let unread = 0;
    const unreadable: BlockId[] = [];
    const geo = this._geoKinds();
    for (const b of this.blocks()) {
      if (b.kind === "texture") continue;
      const p = this.doc.block(b.id);
      if (p) { items.push(...this._liveCustom(b, p, geo)); continue; }
      const got = src?._customItems(b.id);
      if (got) items.push(...got);
      else if (src?._isUnreadable(b.id)) unreadable.push(b.id);
      else unread++;
    }
    return { items, unread, unreadable };
  }
  /** 把还没看的块看一遍（人点了才跑；不装）：存部件的块整块读一遍、查规矩；几何只解开头。能中断（signal：抛 AbortError，看过的记着）。 */
  async scanCustom(opts?: { readonly signal?: AbortSignal }): Promise<CustomListing> {
    const src = this._src;
    if (src) for (const b of this.blocks()) {
      if (b.loaded || b.kind === "texture" || b.kind === "common" || src._customItems(b.id) || src._isUnreadable(b.id)) continue;
      if (opts?.signal?.aborted) break;
      if (!src._has(b.id)) continue;
      await src._customScanOne(b.id);
    }
    if (opts?.signal?.aborted) throw new DOMException("the scan was stopped; the blocks looked at so far are listed", "AbortError");
    return this.custom();
  }
  /** 来源里查出来的规矩的毛病（第二十八节第 3 条；新建的文件 = 空）。 */
  issues(): readonly ContractIssue[] { return this._src ? this._src.issues() : []; }
  /** 来源读了多少（新建的工程文件全是 0）。 */
  readStats(): ReadStats { return this._src ? this._src.readStats() : { compressedRead: 0, inflated: 0, rawCopied: 0, directoryBytes: 0, checkInflated: 0 }; }
  /** 装进来一块、换了来源、查出了规矩的毛病。返回 = 不再听。 */
  onEvent(cb: (e: FileEvent) => void): () => void { this._listeners.add(cb); return () => { this._listeners.delete(cb); }; }

  // ───────────── 目录、只读地取（锁着也行）─────────────

  /** 一块里有哪些数组、各多大。没装的块只解开头（第 70 条）；装了的看它现在的样子。不查规矩。 */
  async directory(id: BlockId): Promise<Directory> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const p = this.doc.block(id);
    if (p) { const bytes = this._currentBytes(b, p); const h = parseHeader(bytes, bytes.length); return directoryOf(id, b.path, h, this._mineOf(b, h)); }
    return this._source(b).directory(id);
  }

  /**
   * 点名取一块的几个数组（拷贝，文件的写法）。没有这个数组 = 抛（第 68 条）。装着的块照它现在的样子，记号 = 这一列现在的记号；
   * 没装的照来源（第一次取一块整块读、查规矩，见 reader.ts）。
   */
  async take(id: BlockId, names: readonly string[]): Promise<Map<string, Taken>> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const p = this.doc.block(id);
    if (!p) return this._source(b).take(id, names);
    const bytes = this._currentBytes(b, p);
    const h = parseHeader(bytes, bytes.length);
    const tok = p.bytes ? () => p.token : (n: string) => this._columnToken(p, n);
    return takeArrays(id, h, bytes, names, tok, this._mineOf(b, h));
  }

  /** 点名取一块里人的数组：原样的字节（拷贝）。装着的照它现在的样子；记号 = 那一列现在的记号（原样带着的 = 这一块的记号）。 */
  async takeRaw(id: BlockId, names: readonly string[]): Promise<Map<string, TakenRaw>> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const p = this.doc.block(id);
    if (!p) return this._source(b).takeRaw(id, names);
    const bytes = this._currentBytes(b, p);
    const h = parseHeader(bytes, bytes.length);
    const tok = (n: string): Token => {
      if (p.bytes) return p.token;
      const [t, c] = n.split(".");
      const tab = p.tables.get(t);
      return tab && c !== undefined && tab.columns.some((x) => x.name === c) ? tab.token(c) : p.token;
    };
    return takeRawArrays(id, h, bytes, names, tok, this._mineOf(b, h));
  }

  /** 会记账的读（第二十五节第 3 条）：每读一个数组，连同记号报给 record。每次算东西递一个（take 是异步的，全局的「正在算谁」会指错人）。 */
  reads(record: ReadRecorder): Reads {
    return {
      peek: (block, array) => {
        const p = this.doc.block(block);
        if (!p) return NOT_LOADED;
        if (p.bytes) throw new FileFormatError(`block ${block} is whole bytes; read it with bytes()`);
        const s = arraySpec(array);
        if (!s) throw new FileFormatError(`block ${block} has no array ${array}`);
        const numeric = s.col.type === "f64" || s.col.type === "i32" || s.col.type === "u8" || s.col.type === "bool";
        if (!(s.part === "has" || (s.part === "value" && numeric))) throw new FileFormatError(`${array} is not a numeric array; read it with take()`);
        const t = p.tables.get(s.table)!;
        const data = s.part === "has" ? prefix(t.has(s.col.name), t.end) : prefix(t.col(s.col.name), t.end * s.width);
        const token = t.token(s.col.name);
        record({ block, array, token });
        return { data, token };
      },
      bytes: (block) => {
        const p = this.doc.block(block);
        if (!p) return NOT_LOADED;
        if (!p.bytes) throw new FileFormatError(`block ${block} is a set of tables, not whole bytes`);
        record({ block, array: "", token: p.token });
        return { data: p.bytes, token: p.token };
      },
      take: async (block, arrays) => {
        const m = await this.take(block, arrays);
        for (const [n, v] of m) record({ block, array: n, token: v.token });
        return m;
      },
    };
  }

  // ───────────── 装（要解锁）─────────────

  /**
   * 把一块整块装进来改。不是一步、不进撤销、不算改过（第 66 条）。锁着 = LockedError。读不了 / 这一块有规矩的毛病 = 抛，什么都没装，再要能重来。
   * 已经装了 = 返回那一个；同一块同时要两次 = 同一个 promise。
   */
  load(id: BlockId): Promise<Block> {
    const have = this.doc.block(id);
    if (have) return Promise.resolve(have);
    if (this.doc.locked) return Promise.reject(new LockedError(`loading block ${id}`));
    const going = this._loading.get(id);
    if (going) return going;
    const p = this._load(id).finally(() => this._loading.delete(id));
    this._loading.set(id, p);
    return p;
  }
  private async _load(id: BlockId): Promise<Block> {
    const b = this.block(id);
    const src = this._source(b);
    if (!b.inFile) throw new BlockMissingError(id, b.kind, src._has(id) ? b.path : b.path);
    const stamp = src.stamp(id);
    const bytes = await src._readChecked(id);
    if (this.doc.locked) throw new LockedError(`loading block ${id} (the file was locked while it was being read; nothing was loaded)`);
    if (this._src !== src) return this._load(id);   // 读的时候换了来源（adopt）：照新来源再来
    const have = this.doc.block(id);
    if (have) return have;
    const fileIssues = src._issuesOf(id) ?? [];
    if (fileIssues.length) throw new ContractError(fileIssues, `block ${id} has problems and cannot be loaded for editing (it can still be read, and the file saved as a copy)`);
    let p: Block;
    if (b.kind === "common" || b.kind === "parts" || b.kind === "embed") {
      const what = b.kind === "common" ? COMMON_PATH : `${id} (${src._pathOf(id)})`;
      const dec = decodeTablesBlock(bytes, what, stamp, id);
      const live = checkBlock(decodedView(dec), this._checkCtx(b));
      if (live.length) throw new ContractError(live, `block ${id} does not fit the current ${COMMON_PATH} and cannot be loaded for editing`);
      p = this.doc.loadBlock(id, b.kind, dec.decls, dec.tables, stamp);
      this._custom.set(p, { custom: dec.custom, items: dec.items, mayClash: customMayClash(dec.custom) });
      src._forgetScanned(id);   // 读过的名单放掉：装着的表才是真相，留着的那份会变旧（第三十一节第 3 条，edited by Claude Opus 5.5 2026-11-18）
      // 装进来什么都不改 = 存盘从来源原样抄（第 63 条）；改了才重新编码，人的东西照 custom.ts 带着（第三十七节）
      this._srcTok.set(id, p.token);
    } else {
      // 几何：面上的槽的代号对现在的 common（施工单第十八节第 4 条；edited by Claude Opus 5.5 2026-11-18）——common 里的槽改过了、对不上的不装
      if (b.kind === "geometry") {
        const live = geometrySlotIssues(this._lookup(), id, b.owner ?? undefined, b.port, () => usedSlotCodes(bytes, this._geoKinds()(id)));
        if (live.length) throw new ContractError(live, `block ${id} does not fit the current ${COMMON_PATH} and cannot be loaded for editing`);
      }
      p = this.doc.loadBytesBlock(id, b.kind, bytes, stamp);
      this._srcTok.set(id, p.token);
    }
    this._emit({ why: "load", block: id, token: p.token });
    return p;
  }
  /** 全部装进来（只给工具和测试）。 */
  async loadAll(): Promise<void> { await this.load(COMMON_BLOCK); for (const b of this.blocks()) await this.load(b.id); }

  /** 装好的块里的一张表。没装 = NotLoadedError（不是空的）。 */
  table(id: BlockId, name: string): Table {
    const p = this.doc.block(id);
    if (!p) throw new NotLoadedError(id, `table ${name}`);
    if (p.bytes) throw new FileFormatError(`block ${id} is a whole-bytes ${p.kind}, it has no tables`);
    const t = p.tables.get(name);
    if (!t) throw new FileFormatError(`block ${id} has no table ${name}`);
    return t;
  }
  /** 装好的整块字节（几何的块 = 不压的 .safetensors；画 = 原样的文件）。 */
  bytesOf(id: BlockId): Uint8Array {
    const p = this.doc.block(id);
    if (!p) throw new NotLoadedError(id, "bytes");
    if (!p.bytes) throw new FileFormatError(`block ${id} is a set of tables, not whole bytes`);
    return p.bytes;
  }

  // ───────────── 引用 ─────────────

  /** 一个 GUID 在 common 里是什么（带哪种资源类的表；从别处来的（链接、嵌入）= "alien:<as>"；"other" = 住在 common、不是资源）。找不到 = null（断的引用，第 57 条）。 */
  resolve(guid: string): string | null { return this._lookup().resolveWhy(guid).kind; }
  /** 同 resolve，断的引用写明为什么（找不到、只有占位行、common 身份重了）。 */
  resolveWhy(guid: string): Resolved { return this._lookup().resolveWhy(guid); }
  /** 一个定义的部件存在哪一块：那一块所属定义的 GUID（自成一块的 = 它自己）。不是定义、没写对 = null。 */
  homeOf(definition: string): string | null { return this._lookup().homeOf(definition); }

  /**
   * 跨块的问法（file-index.ts）：common 装着 = 照它现在的样子；没装 = 来源那一份。
   * 第 ③ 段（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：以前按 common 的记号缓存整张查表（common 一变就整张重建）；
   * 现在建一个问法不花什么（每问一次直接问那几块），每次要就新建一个，答案只跟表现在的样子有关（QI-5）。
   * 口岸块装着的照它现在的样子，没装的照来源打开时读的那一份。
   */
  private _lookup(): FileLookup {
    const p = this.doc.block(COMMON_BLOCK);
    if (!p) return this._src!._lookup;
    return fileLookup(blockView(p), this._portViewOf);   // 补一：新开一个 = 两个小对象（方法都在原型上）；循环里调的人拿一次用到底
  }
  /** 给 fileLookup 的「口岸块现在的样子」：建的时候绑一次，不每问一次新开闭包（补一）。 */
  private readonly _portViewOf = (_o: string, id: BlockId): BlockView | null => this._portView(id);
  /** 一块该用的查法（刀 1c，统筹定的问 2）：口岸块和它带的块先看口岸里的内容，再看 common。 */
  private _resolverOf(b: BlockInfo): ResolveKind { return this._lookup().resolverFor(b.port); }
  /** 一个定义的槽的代号（嵌入的定义的槽在它的口岸块里）。 */
  private _slotsOf(definition: string | undefined): ReadonlyMap<string, ReadonlySet<number>> | undefined { return this._lookup().slotsOf(definition); }
  /** 口岸块和它带的块：属于哪个口岸（外面的文件的 GUID）；自己的块 = undefined。 */
  private _portOf(id: string, lk?: FileLookup): string | undefined {
    if (id.startsWith("embed:")) return blockOwner(id as BlockId) ?? undefined;
    return (lk ?? this._lookup()).entry(id as BlockId)?.port;
  }

  /** 一块用到了外面的谁。没装、也没读过名单 = null。几何、贴图的块不指着外面（施工单第十八节）。 */
  linksOf(id: BlockId): BlockLinks | null {
    const b = this.block(id);
    const p = this.doc.block(id);
    if (b.kind === "texture" || b.kind === "geometry") return EMPTY_LINKS;
    if (p) return blockLinks(blockView(p), b.kind === "parts" ? "parts" : b.kind);
    if (b.kind === "common" || b.kind === "embed") return this._src!.linksOf(id);   // 口岸块打开时就读了（读不懂 = null）
    return this._src ? this._src._scannedLinks(id) : null;
  }

  /** 把没装的块的名单读一遍（不装、不查规矩）。返回读了多少。 */
  async scanUses(): Promise<ScanStats> {
    const ids = this.blocks().filter((b) => !b.loaded && b.kind === "parts").map((b) => b.id);
    if (!this._src) return { blocks: 0, compressedRead: 0, inflated: 0, ms: 0 };
    for (const id of ids) { const b = this.block(id); if (!b.inFile) throw new BlockMissingError(id, b.kind, b.path); }
    return this._src._scanIds(ids);
  }

  /**
   * 谁在用这个 GUID（哪几块的名单里有它）。还有没读过的块 = complete false。
   * 存部件的块里只经 part.in 指着它的不算（那是这个定义里面的部件，不是用它；施工单第四十节第 8 处）。
   */
  usersOf(guid: string): UsersAnswer {
    // 第 ③ 段（提案 8.7）：装着的块、common、口岸块直接问它们的看法（rowOf + 那一行被谁指着）；没装的存部件的块照读过的名单
    return usersIn(guid, this.blocks(), (b) => this._usesSource(b));
  }
  /** 「谁在用它」里一块的样子：装着的 = 现在的表；没装的 common / 口岸块 = 来源打开时读的；没装的存部件的块 = 读过的名单；说不清 = null。 */
  private _usesSource(b: { readonly id: BlockId; readonly kind: string }): UsesSource {
    const p = this.doc.block(b.id);
    if (p) return p.bytes ? null : { view: blockView(p) };
    if (b.kind === "common") return { view: this._src!._commonView };
    if (b.kind === "embed") return this._portView(b.id) ? { view: this._portView(b.id)! } : null;
    const l = this._src?._scannedLinks(b.id);
    return l ? { links: l } : null;
  }

  /** 孤儿（契约第四稿第七节第 7 条；rules.ts findOrphans）：照现在的样子。还有没装、也没读过名单的块 = complete false、名单空（先 scanUses）。 */
  orphans(): OrphanAnswer {
    const p = this.doc.block(COMMON_BLOCK);
    if (!p) return this._src!.orphans();
    const parts: BlockLinks[] = [], ports: BlockView[] = [];
    for (const b of this.blocks()) {
      if (b.kind === "embed") {   // 刀 1c：口岸里的内容的引用一样走；读不懂的口岸 = 答不了
        const v = this._portView(b.id);
        if (!v) return { complete: false, orphans: [] };
        ports.push(v);
        continue;
      }
      if (b.kind !== "parts") continue;
      const l = this.linksOf(b.id);
      if (!l) return { complete: false, orphans: [] };
      parts.push(l);
    }
    return { complete: true, orphans: findOrphans(blockView(p), parts, ports) };
  }
  /** 口岸块现在的样子：装着的照内存，没装的照来源打开时读的；读不懂 = null。 */
  private _portView(id: BlockId): BlockView | null {
    const q = this.doc.block(id);
    if (q) return q.bytes ? null : blockView(q);
    const d = this._src?._portDecoded(id);
    return d ? decodedView(d) : null;
  }
  /** 查一块（表的块）用的上下文：查法、老家、口岸的事实照这一块属于谁（刀 1c）。 */
  private _checkCtx(b: BlockInfo, lk: FileLookup = this._lookup()): Parameters<typeof checkBlock>[1] {
    const kind = b.kind === "common" ? "common" : b.kind === "embed" ? "embed" : "parts";
    return {
      block: b.id, kind, owner: b.owner ?? undefined, resolve: lk.resolverFor(b.port), home: (g) => lk.homeOf(g),
      // 第二十九节第 2 处：这一块要按 GUID 问的那几块（common、它的口岸）身份重了 = 那些规矩不查、写明为什么
      lookupBroken: kind === "common" ? null : lk.brokenFor(b.port),
      ...(kind === "common" ? { ports: lk.ports } : {}),
      ...(kind === "embed" ? { importOf: (g: string) => lk.importOf(g) } : {}),
      ...(kind === "parts" && b.port !== undefined ? { embedded: true } : {}),
    };
  }

  // ───────────── 桌面、派生（锁着也行）─────────────

  workbenchEntries(): readonly string[] { return this._src ? this._src.workbenchEntries() : []; }
  derivedEntries(): readonly string[] { return this._src ? this._src.derivedEntries() : []; }
  readEntry(path: string): Promise<Uint8Array> {
    if (!this._src) return Promise.reject(new FileFormatError(`"${path}" is not an entry of this file (it is new)`));
    return this._src.readEntry(path);
  }
  /**
   * 存着的一块整块的字节（几何、贴图：不是表的那种），按它在文件里的路径找，原样交回、不解开（嵌入把它带进别的文件用；施工单第四十一节第 3 刀）。
   * 只认存过的那一份（这份文件里新建、改过还没存的不算）；表的块不给（里面有 GUID，得照行抄）。edited by Claude Opus 5.5 2026-11-19
   */
  async savedWholeBlock(path: string): Promise<Uint8Array> {
    const src = this._src;
    if (!src) throw new FileFormatError(`"${path}" is not a saved block of this file (it is new)`);
    const b = src.blocks().find((x) => x.path === path);
    if (!b) throw new FileFormatError(`"${path}" is not a block of this file`);
    if (b.kind !== "geometry" && b.kind !== "texture") throw new FileFormatError(`"${path}" is a ${b.kind} block; only whole-bytes blocks (geometry, texture) are handed out as they are`);
    const live = this.doc.block(b.id);
    if (live && this._srcTok.get(b.id) !== live.token) throw new FileFormatError(`"${path}" was changed after it was saved; save first`);
    return src._readChecked(b.id);
  }

  // ───────────── 建、换、删资源（和铸 GUID、定路径同一步；锁着时 Doc 拦）─────────────

  /** 一行实体在一块里：已经有（住在这里或占位）就返回它，没有就加一行占位的。块要装着。 */
  refRow(step: Step, id: BlockId, guid: string): number {
    const t = this.table(id, "entity"), r = t.rowOf(guid);   // 第 ③ 段：问索引，不扫整张
    return r >= 0 ? r : t.addRow(step, { guid, absent: 1 });
  }

  /**
   * 新的一个定义（一步）：common 里一行（definition，加上 part_block 或 lives_in、scene、name）；有几何的种类加一块几何，自成一块的加一块空的部件。
   * 种类不对、几何的结构不过、该给几何没给、livesIn 指着的不是自成一块的定义 = 抛，什么都没动。返回 GUID。
   */
  addDefinition(step: Step, d: NewDefinition): string {
    if (!(DEFINITION_KINDS as readonly string[]).includes(d.kind)) throw new FileFormatError(`definition kind "${d.kind}" is not one of ${DEFINITION_KINDS.join(", ")}`);
    const geo = (GEOMETRY_KINDS as readonly string[]).includes(d.kind);
    if (d.geometry !== undefined && d.geometryOf !== undefined) throw new FileFormatError("give geometry or geometryOf, not both");
    let bytes = d.geometry;
    if (d.geometryOf !== undefined) {
      const p = this.doc.block(blockId("geometry", d.geometryOf));
      if (!p || !p.bytes) throw new NotLoadedError(blockId("geometry", d.geometryOf), "addDefinition geometryOf");
      bytes = p.bytes;
    }
    if (geo !== (bytes !== undefined)) throw new FileFormatError(geo ? `a ${d.kind} definition needs its geometry bytes` : "an empty definition has no geometry");
    if (d.livesIn !== undefined && (this.resolve(d.livesIn) !== "definition" || this.homeOf(d.livesIn) !== d.livesIn)) throw new FileFormatError(`${d.livesIn} is not a definition that stores parts of its own (part_block); a definition lives in one of those`);
    const g = d.guid ?? this._mint();
    if (d.guid !== undefined && this.table(COMMON_BLOCK, "entity").rowOf(g) >= 0) throw new FileFormatError(`${g} already has a row in ${COMMON_PATH}`);
    d = { ...d, geometry: bytes };
    if (d.geometry && d.geometryOf === undefined) this._checkGeometry(blockId("geometry", g), d.geometry, d.kind);
    this._hangDefinition(step, this.table(COMMON_BLOCK, "entity").addRow(step, { guid: g, absent: 0 }), g, d);
    return g;
  }
  /** 在 common 的实体行 e（GUID g）上挂一个定义：定义行、名字、part_block 或 lives_in、scene、几何块、空的部件块。查都在调的人那边做完了。 */
  private _hangDefinition(step: Step, e: number, g: string, d: { readonly kind: string; readonly geometry?: Uint8Array; readonly name?: string; readonly livesIn?: string; readonly scene?: boolean }): void {
    const geo = (GEOMETRY_KINDS as readonly string[]).includes(d.kind);
    this.table(COMMON_BLOCK, "definition").addRow(step, { entity: e, kind: d.kind, coplanar_tolerance: null, draw_frame: null, file: geo ? defaultBlockPath("geometry", g) : null });
    if (d.name !== undefined) this.table(COMMON_BLOCK, "name").addRow(step, { entity: e, text: d.name });
    if (d.livesIn === undefined) this.table(COMMON_BLOCK, "part_block").addRow(step, { entity: e, file: defaultBlockPath("parts", g) });
    else this.table(COMMON_BLOCK, "lives_in").addRow(step, { entity: e, block: this.refRow(step, COMMON_BLOCK, d.livesIn) });
    if (d.scene) this.table(COMMON_BLOCK, "scene").addRow(step, { entity: e });
    if (d.geometry) this.doc.addBytesBlock(step, blockId("geometry", g), "geometry", d.geometry, stampOfBytes(d.geometry));
    if (d.livesIn === undefined) this.doc.addBlock(step, blockId("parts", g), "parts", TABLE_DECLS);
  }

  /**
   * 拿来的变成自己的（一步；追加用，施工单第四十一节第 3 刀续，统筹 11-19 定）：common 里这个 GUID 的身份不换（指着它的引用不断），
   * 拿掉它的来历（链接的 = 那一行来历；嵌入的 = 口岸照 rest 换掉、把它放掉），在同一个 GUID 上挂定义（同 addDefinition：自成一块、空的部件块）。
   * 不是拿来的定义、种类不对、几何不过、嵌入的没给 rest、rest 换口岸不过 = 抛，什么都没动。newDefinition 照旧拒占过的 GUID，这是另一个入口。edited by Claude Opus 5.5 2026-11-19
   */
  ownTaken(step: Step, guid: string, d: { readonly kind: string; readonly geometry?: Uint8Array; readonly name?: string }, rest?: EmbedContent | null): void {
    const f = this._lookup().importOf(guid);
    if (!f || f.as !== "definition") throw new FileFormatError(`${guid} is not a definition taken into this file`);
    if (!(DEFINITION_KINDS as readonly string[]).includes(d.kind)) throw new FileFormatError(`definition kind "${d.kind}" is not one of ${DEFINITION_KINDS.join(", ")}`);
    const geo = (GEOMETRY_KINDS as readonly string[]).includes(d.kind);
    if (geo !== (d.geometry !== undefined)) throw new FileFormatError(geo ? `a ${d.kind} definition needs its geometry bytes` : "an empty definition has no geometry");
    if (d.geometry) this._checkGeometry(blockId("geometry", guid), d.geometry, d.kind);
    if (f.how === "embed" && rest === undefined) throw new FileFormatError(`${guid} is embedded from ${f.file}; give what stays embedded from it (rest, null = nothing)`);
    const E = this.table(COMMON_BLOCK, "entity");
    if (f.how === "embed") { if (f.file === null) throw new FileFormatError(`${guid} is embedded from a file this file does not name`); this.replaceEmbed(step, f.file, rest ?? null, { release: [guid] }); }
    else this.table(COMMON_BLOCK, "imports").deleteRow(step, E.referrersIn(E.rowOf(guid), "imports", "entity")[0]);
    let e = E.rowOf(guid);
    if (e < 0) e = E.addRow(step, { guid, absent: 0 });
    else if (E.col("absent")[e] === 1) E.set(step, "absent", e, 0);
    this._hangDefinition(step, e, guid, d);
  }
  /**
   * 自己的变成拿来的（一步；提出去用，同上）：common 里这个 GUID 的身份不换（别处摆着它的部件不动），
   * 拿掉挂在它名下的行（定义、名字、part_block……）和它的几何块、部件块，在同一个 GUID 上挂一行链接来历（链到 externalFile 那份里的 remote）。
   * 不是这份文件自己的定义、还有定义住在它的部件块里、它的块列着没装、externalFile 不是外面的文件 = 抛，什么都没动。edited by Claude Opus 5.5 2026-11-19
   */
  linkOwn(step: Step, guid: string, link: { readonly externalFile: string; readonly remote: string }): void {
    const lk = this._lookup();
    if (this.resolve(guid) !== "definition" || lk.importOf(guid)) throw new FileFormatError(`${guid} is not a definition of this file's own`);
    if (!this._isExternalFile(link.externalFile)) throw new FileFormatError(`${link.externalFile} is not an external file in ${COMMON_PATH}`);
    const E = this.table(COMMON_BLOCK, "entity"), e = E.rowOf(guid);
    if (E.referrersIn(e, "lives_in", "block").length) throw new FileFormatError(`definitions live in the parts block of ${guid}; it cannot become a link while they do`);
    const listed = new Set(this.blocks().map((b) => b.id));
    const blocks = [blockId("geometry", guid), blockId("parts", guid)].filter((id) => listed.has(id) || this.doc.block(id));
    for (const id of blocks) if (!this.doc.block(id)) throw new NotLoadedError(id, "linkOwn");
    const hooks = [...(this._hooksOf(COMMON_BLOCK, new Set([e])).get(e) ?? [])].sort((a, b) => b.row - a.row);
    for (const h of hooks) this.table(COMMON_BLOCK, h.table).deleteRow(step, h.row);
    for (const id of blocks) this.doc.removeBlock(step, id);
    this.table(COMMON_BLOCK, "imports").addRow(step, { entity: e, file: E.rowOf(link.externalFile), remote_guid: link.remote, how: "link", as: "definition" });
  }
  /** 新的场景 = 一个空的、自成一块、带入口记号的定义。返回 GUID。 */
  addScene(step: Step, opts?: { readonly name?: string }): string { return this.addDefinition(step, { kind: "empty", scene: true, name: opts?.name }); }

  /**
   * 在定义 inDef 里放一个摆着 ofDef 的部件（一步）：行放进 inDef 的老家那一块（要装着），in、of 是那一块里的占位行。返回那一块、部件那一行和它的 GUID。
   * 位置、旋转、缩放、层这些由调的人往同一块里加。inDef 的老家查不到 = 抛。
   */
  addPart(step: Step, inDef: string, ofDef: string, given?: string): { readonly block: BlockId; readonly row: number; readonly guid: string } {
    const home = this.homeOf(inDef);
    if (home === null) throw new FileFormatError(`${inDef} is not a definition whose parts have a block (it needs part_block, or lives_in pointing at one that has)`);
    const block = blockId("parts", home);
    const port = this._portOf(block);
    if (port !== undefined) throw new FileFormatError(`${inDef} is embedded from ${port}; what is embedded is only replaced whole (replaceEmbed), its parts are not added to`);
    if (!this.doc.block(block)) throw new NotLoadedError(block, "addPart");
    // given：GUID 由调的人给（第四十一节第 1 刀）；这一块里已经有这个 GUID 的一行 = 抛
    if (given !== undefined && this.table(block, "entity").rowOf(given) >= 0) throw new FileFormatError(`${given} already has a row in block ${block}`);
    const guid = given ?? this._mint();
    const row = this.table(block, "entity").addRow(step, { guid, absent: 0 });
    this.table(block, "part").addRow(step, { entity: row, in: this.refRow(step, block, inDef), of: this.refRow(step, block, ofDef) });
    return { block, row, guid };
  }

  /** 整份换掉一份几何（一步、能撤销，旧的整份留在记录里）。要装着（第 69 条）。 */
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this._resourceBlock(guid, "geometry", "replaceGeometry");
    this._checkGeometry(workpieceId(p), bytes, this._geoKinds()(workpieceId(p)));
    this.doc.replaceBytes(step, p.id, bytes, stampOfBytes(bytes));
  }

  /** 新的一张画 / 原图。ext 不带点（png / ora / jpg …）。 */
  addTexture(step: Step, t: { readonly value: string; readonly content: string; readonly media_type: string; readonly ext: string; readonly bytes: Uint8Array; readonly name?: string }): string {
    if (!/^[a-z0-9]+$/.test(t.ext)) throw new FileFormatError(`texture ext "${t.ext}" must be lowercase letters and digits`);
    const g = this._mint();
    this._addResourceRow(step, g, "texture", { value: t.value, content: t.content, media_type: t.media_type, size: null, uv_set: null, file: defaultBlockPath("texture", g, t.ext) }, t.name);
    this.doc.addBytesBlock(step, blockId("texture", g), "texture", t.bytes, stampOfBytes(t.bytes));
    return g;
  }
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this._resourceBlock(guid, "texture", "replaceTexture");
    this.doc.replaceBytes(step, p.id, bytes, stampOfBytes(bytes));
  }
  /**
   * 整块换一份外面的文件嵌进来的东西（第 3 集刀 1c 第 4 条；一步、能撤销）：口岸块和它带的块整份换成 content 的，
   * common 里嵌入的身份和来历行（imports：how = embed，写 file、as、戳、封条）在同一步里对齐，embed_block 那一行跟着有 / 没有。
   * · content = null = 从这份文件嵌入的全拿掉：口岸块、它带的块、embed_block 那一行、身份一起没有。items 不许是空的（要全拿掉就给 null）。
   * · 先全查一遍再动：口岸块解得开、照规矩查过（每一样的内容和 items 一一对上、种类对得上 as）；它带的块正好是 content.files 里那几份、
   *   路径在 imports/ 下、不和别的块或不认识的条目撞；身份不和这份文件里别的东西撞。哪一条不过 = 抛，什么都没动。
   * · 拿掉的东西还有人用（我的部件在摆、别的块指着、在架上或 common 里别的行指着）= 默认拒；release 点了名的放行：
   *   用着它的地方成了断的引用，common 里还有行指着它 = 身份那一行留成占位行。有没读过名单的块、说不清有没有人用 = 也拒（先 scanUses，或者点名）。
   * · common 要装着。旧的口岸块读不懂 = 拒（不知道里面有什么，换掉会丢）。
   * · 别的口岸读不懂：查不了「是不是已经从它嵌过」。不拦这一步（一个读不懂的口岸不该挡住别的都嵌不进来），没查的交回来（notChecked，
   *   每个口岸一条 not-checked；施工单第三十一节第 2 条：不许静默不查）。别的口岸身份重了照旧拒。
   */
  replaceEmbed(step: Step, externalFile: string, content: EmbedContent | null, opts?: { readonly release?: readonly string[] }): EmbedOutcome {
    const common = this.doc.block(COMMON_BLOCK);
    if (!common) throw new NotLoadedError(COMMON_BLOCK, "replaceEmbed");
    if (content && !content.items.length) throw new FileFormatError(`replaceEmbed got no items for ${externalFile}; to take out everything embedded from it, pass null`);
    const lk = this._lookup();
    // 这一步里 common 暂时有重了的身份：按 GUID 问都答不了，查不了撞不撞（第二十九节：不许静默不查）
    if (lk.commonBroken !== null) throw new FileFormatError(`replaceEmbed for ${externalFile}: ${lk.commonBroken}; nothing was changed`);
    if (!this._isExternalFile(externalFile)) throw new FileFormatError(`${externalFile} is not an external file in ${COMMON_PATH}`);
    if (lk.ports.state(externalFile) === "unreadable") throw new FileFormatError(`the embed block of ${externalFile} cannot be read, so what it holds is not known; replacing it would lose that`);
    const portId = blockId("embed", externalFile);
    // 第 ③ 段：从这份文件嵌进来的 = 指着它的来历行（直接问，不扫整张）；那一家的块 = 口岸块 + 它里面带 file 的、名单里归这个口岸的
    const ent0 = this.table(COMMON_BLOCK, "entity"), imp0 = this.table(COMMON_BLOCK, "imports"), ie = imp0.col("entity");
    const oldIds = new Set<string>();
    for (const r of ent0.referrersIn(ent0.rowOf(externalFile), "imports", "file")) {
      const g = ent0.guid(ie[r]), f = lk.importOf(g);
      if (f?.how === "embed" && f.file === externalFile) oldIds.add(g);
    }
    const oldFamily: FileBlockEntry[] = [];
    const ebEntry = lk.entry(portId);
    if (ebEntry) oldFamily.push(ebEntry);
    const oldPv = this._portView(portId);
    if (oldPv) for (const b of portFileBlocks(oldPv, externalFile)) if (lk.entry(b.id)?.port === externalFile) oldFamily.push(b);
    const items = new Map<string, EmbedItem>();
    for (const it of content?.items ?? []) {
      if (items.has(it.guid)) throw new FileFormatError(`replaceEmbed got ${it.guid} twice`);
      items.set(it.guid, it);
    }
    const removed = [...oldIds].filter((g) => !items.has(g));
    const plan = content ? this._planEmbed(externalFile, portId, content, items, oldIds, oldFamily, lk) : null;
    this._checkReleased(removed, new Set(oldFamily.map((b) => b.id)), new Set(opts?.release ?? []));

    // ── 都过了，动手（同一步）──
    for (const b of oldFamily) if (this.doc.block(b.id)) this.doc.removeBlock(step, b.id);
    if (plan) {
      const pp = this.doc.addLoadedBlock(step, portId, "embed", plan.port.decls, plan.port.tables, plan.portStamp);
      this._custom.set(pp, { custom: plan.port.custom, items: plan.port.items, mayClash: customMayClash(plan.port.custom) });
      this._embedTok.set(pp, pp.token);
      for (const c of plan.children) {
        let q: Block;
        if (c.dec) {
          q = this.doc.addLoadedBlock(step, c.b.id, "parts", c.dec.decls, c.dec.tables, c.stamp);
          this._custom.set(q, { custom: c.dec.custom, items: c.dec.items, mayClash: customMayClash(c.dec.custom) });
        } else q = this.doc.addBytesBlock(step, c.b.id, c.b.kind, c.bytes, c.stamp);
        this._embedTok.set(q, q.token);
        this._src?._forgetScanned(c.b.id);   // 装着的表才是真相（第三十一节第 3 条）
      }
    }
    const ent = this.table(COMMON_BLOCK, "entity"), imp = this.table(COMMON_BLOCK, "imports"), eb = this.table(COMMON_BLOCK, "embed_block");
    // 第 ③ 段：GUID → 实体行、实体行 → 来历行 / embed_block 那一行都问索引（加行以后索引跟着变；一次换几千样不走平方）
    const rowOf = (g: string): number => ent.rowOf(g);
    const extRow = rowOf(externalFile);
    const ebRow = ent.referrersIn(extRow, "embed_block", "entity")[0] ?? -1;
    if (plan && ebRow < 0) eb.addRow(step, { entity: extRow, file: plan.portPath });
    if (!plan && ebRow >= 0) eb.deleteRow(step, ebRow);
    for (const it of items.values()) {
      let e = rowOf(it.guid);
      if (e < 0) e = ent.addRow(step, { guid: it.guid, absent: 0 });
      else if (ent.col("absent")[e] === 1) ent.set(step, "absent", e, 0);   // 占位行（以前拿掉、还有人指着）：活过来
      const want: Record<string, string | number> = { file: extRow, remote_guid: it.remoteGuid, how: "embed", as: it.as, stamp: it.stamp, seal: it.seal };
      const ir = ent.referrersIn(e, "imports", "entity")[0] ?? -1;
      if (ir < 0) { imp.addRow(step, { entity: e, ...want }); continue; }
      for (const [k, v] of Object.entries(want)) {
        const now = k === "file" ? (imp.has("file")[ir] === 1 ? imp.col("file")[ir] : null) : k === "remote_guid" ? imp.guidAt("remote_guid", ir) : (imp.columns.find((c) => c.name === k)!.optional && imp.has(k)[ir] !== 1 ? null : imp.text(k, ir));
        if (now !== v) imp.set(step, k, ir, v);
      }
    }
    const hooks = this._hooksOf(COMMON_BLOCK, new Set(removed.map(rowOf).filter((e) => e >= 0)));
    for (const g of removed) {
      const e = rowOf(g);
      if (e < 0) continue;
      for (const h of hooks.get(e) ?? []) this.table(COMMON_BLOCK, h.table).deleteRow(step, h.row);
      if (ent.refCount(e) > 0) { if (ent.col("absent")[e] !== 1) ent.set(step, "absent", e, 1); }   // 点了名放行的：还有人指着 = 留成占位行，成了断的引用
      else ent.deleteRow(step, e);
    }
    return { notChecked: plan?.notChecked ?? [] };
  }
  /** common 里活着的一行、带 external_file（kindAt 把外面的文件记成 "other"：它不是资源）。 */
  private _isExternalFile(g: string): boolean {
    const ent = this.table(COMMON_BLOCK, "entity"), e = ent.rowOf(g);
    return e >= 0 && ent.col("absent")[e] !== 1 && ent.referrersIn(e, "external_file", "entity").length > 0;
  }
  /** replaceEmbed 换之前查新内容（不动任何东西）：解开、对上 items、查规矩、它带的块对上 content.files、路径和身份不撞。 */
  private _planEmbed(ext: string, portId: BlockId, content: EmbedContent, items: ReadonlyMap<string, EmbedItem>, oldIds: ReadonlySet<string>, oldFamily: readonly FileBlockEntry[], lk: FileLookup) {
    const portStamp = stampOfBytes(content.block);
    const port = decodeTablesBlock(content.block, `${portId} (the new embed block)`, portStamp, portId);
    const pv = decodedView(port);
    const got = embedContents(pv);
    const bad: string[] = [];
    // 别的口岸：读得懂、身份没重的直接问它里面有没有；身份重了的问不了 = 拒；读不懂的问不了 = 照做，没查的交回去（第三十一节第 2 条，edited by Claude Opus 5.5 2026-11-18）
    const others = lk.portOwners().filter((o) => o !== ext);
    const notChecked: ContractIssue[] = [];
    for (const o of others) {
      const st = lk.ports.state(o);
      if (typeof st === "object") bad.push(`cannot tell whether these are already embedded from ${o}: ${st.broken}`);
      else if (st === "unreadable") notChecked.push({ code: "not-checked", block: blockId("embed", o), entity: o, detail: `not checked this time: whether any of the ${items.size} items embedded from ${ext} is already embedded from ${o}, because its embed block cannot be read` });
    }
    for (const [g, it] of items) {
      const k = got.get(g);
      if (k === undefined) bad.push(`${g} is listed but the block holds no content for it`);
      else if (k !== it.as) bad.push(`${g} is listed as ${it.as}, the block holds a ${k}`);
      const is = lk.resolveWhy(g).kind;
      if (is !== null && !oldIds.has(g)) bad.push(`${g} is already something else in this file (${is})`);
      const there = others.find((o) => lk.ports.contentIn(o, g) !== null);
      if (there !== undefined) bad.push(`${g} is already embedded from ${there}`);
    }
    for (const g of got.keys()) if (!items.has(g)) bad.push(`the block holds content for ${g}, which is not listed`);
    if (bad.length) throw new FileFormatError(`replaceEmbed for ${ext}: ${bad.slice(0, 8).join("; ")}${bad.length > 8 ? "; …" : ""}`);
    // 嵌入之后它们是什么：查新内容时用（问 2：同一个口岸里的看内容，别的照 common；这次拿掉的旧东西不算在）
    const resolve: ResolveKind = (g) => got.get(g) ?? (oldIds.has(g) && !items.has(g) ? null : lk.resolveWhy(g).kind);
    const facts = (g: string): ImportFacts | null => { const it = items.get(g); return it ? { how: "embed", file: ext, as: it.as } : oldIds.has(g) ? null : lk.importOf(g); };
    const issues = checkBlock(pv, { block: portId, kind: "embed", owner: ext, resolve, importOf: facts });
    // 它带的块：正好是 content.files 里那几份；路径在 imports/ 下、不和别的撞
    const family = new Set(oldFamily.map((b) => b.id));
    const taken = new Map<string, string>([[COMMON_PATH, COMMON_BLOCK]]);
    for (const b of lk.blocks()) if (!family.has(b.id)) taken.set(b.path, b.id);   // 整份名单只算这一次
    for (const e of this._src?._unknownEntryPaths ?? []) taken.set(e, "an entry this program does not know");
    const portPath = oldFamily.find((b) => b.kind === "embed")?.path ?? defaultBlockPath("embed", ext);
    const paths = new Map<string, string>([[portPath, portId]]);
    const want = portFileBlocks(pv, ext);
    // 新口岸块里定义的老家、槽：按行直接问它（身份重了 = 问不了：它带的块的那几条规矩写明不查，口岸块自己报 duplicate-guid）
    const pvBroken = duplicatesWhy(pv, `the new embed block of ${ext}`);
    const homeIn = (g: string): string | null => { if (pvBroken !== null) return null; const r = pv.rowOf(g); return (r >= 0 ? homeAt(pv, r, true) : null) ?? lk.homeOf(g); };
    const slotsIn = (g: string): ReadonlyMap<string, ReadonlySet<number>> | undefined => { const r = pv.rowOf(g); return r >= 0 ? slotsAt(pv, r, true) : undefined; };
    const children: { b: FileBlockEntry; bytes: Uint8Array; stamp: Token; dec: ReturnType<typeof decodeTablesBlock> | null }[] = [];
    const where: string[] = [];
    for (const b of want) {
      const bytes = content.files.get(b.path);
      if (!bytes) { where.push(`${b.id} should be at "${b.path}", which content.files does not have`); continue; }
      const pb = pathProblem(b.path, "imports");
      if (pb) where.push(`${b.id} has file "${b.path}", which ${pb}`);
      const clash = taken.get(b.path) ?? paths.get(b.path);
      if (clash !== undefined) where.push(`${b.id} would be written to "${b.path}", which ${clash} already has`);
      if (this.doc.block(b.id) && !family.has(b.id)) where.push(`block ${b.id} already exists`);
      paths.set(b.path, b.id);
      const stamp = stampOfBytes(bytes);
      if (b.kind === "parts") {
        const dec = decodeTablesBlock(bytes, `${b.id} (${b.path})`, stamp, b.id);
        issues.push(...checkBlock(decodedView(dec), { block: b.id, kind: "parts", owner: b.owner, resolve, home: homeIn, embedded: true, lookupBroken: pvBroken }));
        children.push({ b, bytes, stamp, dec });
        continue;
      }
      if (b.kind === "geometry") {
        const gi = checkGeometryBlock(bytes, b.geo ?? null);
        for (const i of gi) issues.push({ code: "geometry-structure", block: b.id, detail: `${i.array}: ${i.detail}` });
        if (!gi.length) {
          if (pvBroken !== null) issues.push({ code: "not-checked", block: b.id, entity: b.owner, detail: `not checked this time: whether the face codes name this definition's slots (slot-code-missing), because ${pvBroken}` });
          else issues.push(...checkSlotCodes(b.id, b.owner, usedSlotCodes(bytes, b.geo ?? null), slotsIn(b.owner)));
        }
      }
      children.push({ b, bytes, stamp, dec: null });
    }
    for (const k of content.files.keys()) if (!paths.has(k) || k === portPath) where.push(`content.files has "${k}", which the embed block does not name`);
    const portClash = taken.get(portPath);
    if (portClash !== undefined) where.push(`the embed block would be written to "${portPath}", which ${portClash} already has`);
    if (where.length) throw new FileFormatError(`replaceEmbed for ${ext}: ${where.slice(0, 8).join("; ")}${where.length > 8 ? "; …" : ""}`);
    if (issues.length) throw new ContractError(issues, `the content embedded from ${ext} does not fit this file; nothing was changed`);
    return { port, portStamp, portPath, children, notChecked };
  }
  /** replaceEmbed 拿掉的东西还有没有人用：没点名放行的有人用 / 说不清 = 抛（family = 这个口岸那一家的块，它们跟着换，不算用的人）。 */
  private _checkReleased(removed: readonly string[], family: ReadonlySet<string>, release: ReadonlySet<string>): void {
    if (!removed.length) return;
    const need = removed.filter((g) => !release.has(g));
    if (!need.length) return;
    const ent = this.table(COMMON_BLOCK, "entity");
    // 第 ③ 段（提案 8.7）：别的块里谁在用它 = usersIn（每一块 rowOf + 那一行被谁指着）；名单只算一次，每一块的样子拿一次
    const bl = this.blocks().filter((b) => b.kind !== "common" && b.kind !== "geometry" && b.kind !== "texture" && !family.has(b.id));
    const src = new Map<BlockId, UsesSource>(bl.map((b) => [b.id, this._usesSource(b)]));
    const unknown = new Set<string>(bl.filter((b) => !src.get(b.id)).map((b) => b.id));
    const used: string[] = [];
    const rowOfNeed = new Map<string, number>();
    for (const g of need) { const r = ent.rowOf(g); if (r >= 0) rowOfNeed.set(g, r); }
    const hooks = this._hooksOf(COMMON_BLOCK, new Set(rowOfNeed.values()));
    for (const g of need) {
      const by: string[] = [];
      const r = rowOfNeed.get(g);
      if (r !== undefined && ent.refCount(r) > (hooks.get(r)?.length ?? 0)) by.push(COMMON_PATH);
      const u = usersIn(g, bl, (b) => src.get(b.id)!);
      for (const x of u.broken) unknown.add(`${x.block} (${x.why})`);
      if (u.users.length) by.push("a block of parts");
      if (by.length) used.push(`${g} (used in ${by.join(" and ")})`);
    }
    if (used.length) throw new FileFormatError(`replaceEmbed would take out ${used.join(", ")}; name ${used.length > 1 ? "them" : "it"} in release to take ${used.length > 1 ? "them" : "it"} out anyway (the places that use ${used.length > 1 ? "them" : "it"} become broken references)`);
    if (unknown.size) { const u = [...unknown].sort(); throw new FileFormatError(`cannot tell whether ${need.join(", ")} ${need.length > 1 ? "are" : "is"} still used (${u.slice(0, 4).join(", ")}${u.length > 4 ? ", …" : ""} not loaded or scanned, or cannot be asked); call scanUses() first, or name ${need.length > 1 ? "them" : "it"} in release`); }
  }

  /** 一个资源的那种块（所属那一行的 GUID + 种类）：要装着。这个 GUID 在 common 里是别的东西 = 抛，说它是什么。几何是定义的。 */
  private _resourceBlock(guid: string, kind: "geometry" | "texture", what: string): Block {
    const id = blockId(kind, guid), p = this.doc.block(id);
    if (p) return p;
    const is = this.resolve(guid), want = kind === "geometry" ? "definition" : kind;
    if (is !== null && is !== want) throw new FileFormatError(`${guid} is a ${is}, not a ${want}`);
    throw new NotLoadedError(id, what);
  }

  /**
   * 删一个资源：它在 common 里的那一行和全部表，和它的块（装着的话），同一步。
   * 删之前要知道没人用：usersOf 不完整 = 抛（先 scanUses）；有别的块在用 = 抛。common 自己里面的引用由 lib/undo-tables 落定时拦。
   * 定义（施工单第四十节第 8 处）：被摆着的删不掉（上一条）；有别的定义住在它那一块（lives_in 指着它）= 删不掉；
   * 它里面的部件一起删：自成一块的连那一块整个删；住在别人那一块的，那一块要装着（NotLoadedError），在那里删掉它的部件（部件身上挂的行一起），
   * 它的占位行没人指着了也删。
   */
  removeResource(step: Step, guid: string, opts?: { readonly force?: boolean }): void {
    // 刀 1c：嵌入的东西只整块换；外面的文件挂着口岸块 = 先把嵌进来的拿掉（删它会连带 embed_block 那一行，口岸那一家一声不响地没了）
    const lk = this._lookup();
    const im = lk.importOf(guid);
    if (im?.how === "embed") throw new FileFormatError(`${guid} is embedded from ${im.file ?? "another file"}; take it out with replaceEmbed (what is embedded is replaced whole)`);
    if (lk.entry(blockId("embed", guid))) throw new FileFormatError(`${guid} has things embedded from it; take them out first with replaceEmbed(step, "${guid}", null)`);
    const u = this.usersOf(guid);
    if (!u.complete) throw new FileFormatError(`cannot tell who uses ${guid} yet (some blocks are neither loaded nor scanned); call scanUses() first`);
    const others = u.users.filter((x) => x !== COMMON_BLOCK);
    // 删实体之前问：它的块（一个 GUID 可以有几种；第 ③ 段：每一种直接问，不建整份名单）
    const owned = (["parts", "geometry", "texture"] as const).map((k) => blockId(k, guid)).filter((id) => lk.entry(id) !== null);
    if (others.length && !opts?.force) throw new FileFormatError(`${guid} is still used by ${others.join(", ")}`);
    const ent = this.table(COMMON_BLOCK, "entity"), r0 = ent.rowOf(guid);
    const row = r0 >= 0 && ent.col("absent")[r0] === 0 ? r0 : -1;
    if (row < 0) throw new FileFormatError(`${guid} is not an entity of ${COMMON_PATH}`);
    if (this.resolve(guid) === "definition") {
      // 谁住在它里面 = lives_in.block 指着它的那几行（直接问，不扫整张；第 ③ 段 edited by Claude Opus 5.5 2026-11-18）
      const v = blockView(this.doc.block(COMMON_BLOCK)!), le = v.num("lives_in", "entity");
      const tenants = v.referrersIn(row, "lives_in", "block").filter((r) => le[r] !== row).map((r) => v.guid(le[r]));
      if (tenants.length) throw new FileFormatError(`${guid} stores the parts of ${tenants.join(", ")} (lives_in); move them out before deleting it`);
      const home = this.homeOf(guid);
      if (home !== null && home !== guid) this._deletePartsIn(step, blockId("parts", home), guid);
    }
    if (opts?.force) {
      // 强制删（第四十一节第 1 刀；提案 10.7）：挂着的行删掉；common 里还有引用指着它就留成占位（GUID 留着），指着它的行一行不动、变成断的
      for (const h of this.hookedRows(COMMON_BLOCK, row)) this.table(COMMON_BLOCK, h.table).deleteRow(step, h.row);
      if (ent.refCount(row) > 0) ent.set(step, "absent", row, 1); else ent.deleteRow(step, row);
    } else this.deleteEntity(step, COMMON_BLOCK, row);
    for (const id of owned) if (this.doc.block(id)) this.doc.removeBlock(step, id);
  }
  /** 删一块部件里所有在定义 def 里的部件（连挂着的行），再删没人指着了的 def 的占位行。块要装着。 */
  private _deletePartsIn(step: Step, block: BlockId, def: string): void {
    if (!this.doc.block(block)) throw new NotLoadedError(block, "removing the parts inside a definition");
    const ent = this.table(block, "entity"), part = this.table(block, "part");
    const ph = ent.rowOf(def);   // 第 ③ 段：问索引；在它里面的部件 = 经 part.in 指着它的那几行
    if (ph < 0 || ent.col("absent")[ph] !== 1) return;
    const pe = part.col("entity");
    const rows = ent.referrersIn(ph, "part", "in").map((r) => pe[r]);
    for (const r of rows) this.deleteEntity(step, block, r);
    if (ent.alive(ph) && ent.refCount(ph) === 0) ent.deleteRow(step, ph);
  }

  /**
   * 这一块里挂在实体第 row 行上的行：程序的表、人的表里 entity 那一列等于 row 的（第三十七节第 4 条：拷实体以后要带着它们）。
   * 别的指着这个实体的引用不在里面（那是引用，不是挂着；删实体时它们还在 = 落定被拒）。
   */
  hookedRows(block: BlockId, row: number): { readonly table: string; readonly row: number }[] {
    return this._hooksOf(block, new Set([row])).get(row) ?? [];
  }
  /** 一遍扫完：这几个实体行各自挂着哪些行（hookedRows 的成批版；一次拿掉几千样不走平方，刀 1c）。 */
  private _hooksOf(block: BlockId, rows: ReadonlySet<number>): Map<number, { readonly table: string; readonly row: number }[]> {
    const p = this.doc.block(block);
    if (!p) throw new NotLoadedError(block, "hookedRows");
    if (p.bytes) throw new FileFormatError(`block ${block} is a whole-bytes ${p.kind}, it has no tables`);
    // 第 ③ 段（提案 8.5）：挂着的 = 程序的表、人的表里 entity 那一栏指着它的行 = under(row)，按行问，不扫整张表
    const out = new Map<number, { table: string; row: number }[]>();
    if (!rows.size) return out;
    const v = blockView(p);
    for (const e of rows) {
      const l: { table: string; row: number }[] = [];
      for (const g of v.under(e)) for (const r of g.rows) l.push({ table: g.table, row: r });
      if (l.length) out.set(e, l);
    }
    return out;
  }
  /**
   * 删一个实体（同一步）：先删挂在它上面的行（hookedRows），再删它那一行。
   * 还被指着的：只剩人的引用指着（人的列、人的表里跟着行号走、指着实体的列）= 那一行不删、变成占位的（GUID 留着），人的引用照旧指着它，
   * 成了断的引用，名单里数得出来（CustomItem.broken）——人加的一列不许把正常的删除卡死（施工单第三十九节第 4 处）。
   * 程序自己的引用还指着它 = 照旧删，落定时被拒（被用着的资源删不掉是定好的）。
   */
  deleteEntity(step: Step, block: BlockId, row: number): void {
    const ent = this.table(block, "entity");
    if (!Number.isInteger(row) || row < 0 || row >= ent.end || !ent.alive(row)) throw new FileFormatError(`block ${block} has no entity row ${row}`);
    for (const h of this.hookedRows(block, row)) this.table(block, h.table).deleteRow(step, h.row);
    const n = ent.refCount(row);
    if (n > 0 && n === this._personRefsTo(block, row)) {
      if (ent.col("absent")[row] !== 1) ent.set(step, "absent", row, 1);
      return;
    }
    ent.deleteRow(step, row);
  }
  /** 本块里人的、跟着行号走、指着实体的引用里，有几格指着实体第 row 行（活着、有值的）。 */
  private _personRefsTo(block: BlockId, row: number): number {
    // 第四十一节第 1 刀（edited by Claude Opus 5.5 2026-11-19）：问现成的索引（人的引用栏也是 ref 栏，都进索引），不扫那几栏的全部行
    let n = 0;
    const p = this.doc.block(block)!;
    for (const g of this.table(block, "entity").referrers(row)) {
      const c = p.tables.get(g.table)?.columns.find((x) => x.name === g.column);
      const cm = c?.meta?.custom as CustomColumnMeta | undefined;
      if (cm && (cm.form === "ref" || cm.form === "hook")) n += g.rows.length;
    }
    return n;
  }
  /**
   * 交给 Doc 的落定前查（刀 1c 第 4 条）：口岸块和它带的块只整块换。这一步碰过的口岸那一家的块，不是 replaceEmbed 原样放进来的那一份
   * （记号对不上：放进来以后又写过，或者根本不是它放的）= 拒。
   */
  private _embedGate(blocks: readonly Block[]): CommitProblem[] {
    const out: CommitProblem[] = [];
    let lk: FileLookup | null = null;   // 补一：问法拿一次用到底（碰过几块都是同一个；落定前查不改东西）
    for (const p of blocks) {
      if (p.kind === WORKBENCH_KIND) continue;
      const port = this._portOf(p.id, (lk ??= this._lookup()));
      if (port === undefined) continue;
      if (this._embedTok.get(p) === p.token) continue;
      out.push({ block: p.id, table: "", row: -1, why: "host", detail: `embed-replaced-only: ${p.id} holds what is embedded from ${port}; it is only replaced whole (replaceEmbed), not written` });
    }
    return out;
  }
  /** 交给 Doc 的落定前查（第三十九节第 5 处）：这一步碰过的、人带着可能撞名的东西的块，名字归谁存下去读回来要不变（block-codec.ts ownershipConflicts）。 */
  private _namesCheck(blocks: readonly Block[]): CommitProblem[] {
    const out: CommitProblem[] = [];
    for (const p of blocks) {
      const c = this._custom.get(p);
      if (!c?.mayClash || p.bytes) continue;
      for (const x of ownershipConflicts(p, c.custom)) out.push({ block: p.id, table: x.table, row: x.row, why: "host", detail: x.detail });
    }
    return out;
  }

  /**
   * 删一样人的东西（一步、能撤销）：程序的表上的人的列、人的表（整张：行和列）、原样带着的数组或说明。说这个名字的说明一起删（第 8 条）。
   * 块要装着（NotLoadedError）。几何的块里的：这一段只列、不删。清单的键、不认识的条目：存盘时 SaveOptions.drop。
   * item 要是现在的名单里的（custom() 给的）；对不上现在的样子 = 抛，什么都不动。
   */
  dropCustom(step: Step, item: CustomItem): void {
    if (item.block === null) throw new FileFormatError(`${item.kind} "${item.name}" is not inside a block; leave it out of a save with SaveOptions.drop ("${item.kind === "entry" ? "file" : "manifest"}:${item.name}")`);
    const p = this.doc.block(item.block);
    if (!p) throw new NotLoadedError(item.block, "dropCustom");
    if (p.bytes) throw new FileFormatError(`${item.name} is in a ${p.kind} block (one block of bytes): this segment lists the person's arrays there, it does not delete them`);
    const c = this._custom.get(p);
    const carry = c ? p.tables.get(c.custom.carryTable) : undefined;
    if (!c || !carry) throw new FileFormatError(`block ${item.block} has nothing of the person's`);
    const gone = () => new FileFormatError(`${item.kind} ${item.name} is not in block ${item.block} as listed (already deleted, or the list is old)`);
    const metaUnder = (under: string): number[] => {
      const rows: number[] = [];
      for (let r = 0; r < carry.end; r++) {
        const x = c.custom.carry[r];
        if (!carry.alive(r) || !x || x.kind !== "meta") continue;
        const m = splitMeta(x.key);
        if (m && (m.arr === under || m.arr.startsWith(`${under}.`))) rows.push(r);
      }
      return rows;
    };
    if (item.kind === "table-column") {
      const t = item.table === undefined ? undefined : p.tables.get(item.table);
      if (!t || item.column === undefined || !t.columns.some((x) => x.name === item.column && x.meta?.custom)) throw gone();
      t.removeColumn(step, item.column);
      for (const r of metaUnder(item.name)) carry.deleteRow(step, r);
      return;
    }
    if (item.kind === "person-table") {
      const t = item.table === undefined ? undefined : p.tables.get(item.table);
      if (!t || !c.custom.personTables.includes(item.table!) || !t.columns.length) throw gone();
      for (let r = 0; r < t.end; r++) if (t.alive(r)) t.deleteRow(step, r);
      for (const col of [...t.columns]) t.removeColumn(step, col.name);
      for (const r of metaUnder(item.table!)) carry.deleteRow(step, r);
      return;
    }
    if (item.kind === "other-array" || item.kind === "metadata") {
      const r = item.carryRow, x = r === undefined ? undefined : c.custom.carry[r];
      if (r === undefined || !x || r >= carry.end || !carry.alive(r) || (x.kind === "array" ? x.name : x.key) !== item.name) throw gone();
      carry.deleteRow(step, r);
      if (item.kind === "other-array") for (const m of metaUnder(item.name)) carry.deleteRow(step, m);
      return;
    }
    throw new FileFormatError(`${item.kind} ${item.name} cannot be deleted here`);
  }

  // ───────────── 存 ─────────────

  /**
   * 存成一份新的工程文件，一段一段写进去处。只读表、不改表（第 62 条）；不记「存过了」（上层拿回执 markSaved）。同时只许一次。
   * 拒存 = 抛，去处一个字节都没写：锁着又不是另存、writeAnyway 没和 asCopy 一起、有一步开着、桌面文件没交代、有一块的条目不在、
   * 两个资源同一个路径、路径不合规矩、改过的表的块规矩没过（writeAnyway = 照样写，毛病进结果）。没改过的块不看、不查，只从来源原样抄。
   * 写到一半来源或去处出错 = 抛，没有回执，「改过了」不变，再存一次照样能存（第 96 条）。
   */
  save(opts: SaveOptions): Promise<SaveResult> {
    try {
      if (this._saving) throw new FileFormatError("a save is already running; one save at a time");
      if (opts.writeAnyway && !opts.asCopy) throw new FileFormatError("writeAnyway is only for saving a copy (asCopy: true); saving over the file with problems is refused");
      if (this.doc.locked && !opts.asCopy) throw new LockedError("saving over the file while it is locked (asCopy: true saves a copy)");
      if (this.doc.openStep) throw new FileFormatError(`save while a step is open (${this.doc.openStep.command.name}); commit or cancel it first`);
    } catch (e) { return Promise.reject(e); }
    this._saving = true;
    let plan: ReturnType<ProjectFile["_planSave"]>;
    try { plan = this._planSave(opts); } catch (e) { this._saving = false; return Promise.reject(e); }
    return this._writeSave(opts, plan).finally(() => { this._saving = false; });
  }

  // ───── 槽和面上的代号（施工单第十八节第 4 条、第二十一节；edited by Claude Opus 5.5 2026-11-18）─────
  // 代号在几何的块里、槽在 common 里：两块之间的规矩。只用内存里有的东西查，同步、不读盘；落定前和存盘用同一个查法（_slotIssuesFor），各自点名：落定前 = 这一步碰过的（变动清单），存盘 = 自上次存盘动过的块。
  // 改一处会让没装的块对不上的，前置条件是先装那一块：在落定时拒，不拖到存盘，存盘路上也不先读。

  /**
   * 装着的几何面上用到的代号：按块对象记着，字节（记号）或种类变了才重算。
   * 第 ③ 段（edited by Claude Opus 5.5 2026-11-18）：以前按块的身份记在 Map 里，块删了、换了来源也不放；现在跟着块对象走，块对象没人拿着了这一份一起放掉。
   */
  private readonly _usedCodes = new WeakMap<Block, { readonly token: Token; readonly kind: string | null; readonly used: ReadonlyMap<string, ReadonlySet<number>> }>();
  private _codesOf(id: BlockId, p: Block, geo: (id: BlockId) => string | null): ReadonlyMap<string, ReadonlySet<number>> {
    const kind = geo(id), c = this._usedCodes.get(p);   // 种类表由调用的一方建一次传进来（每块重建一次 = 块数的平方；edited by Claude Opus 5.5 2026-11-18）
    if (c && c.token === p.token && c.kind === kind) return c.used;
    const used = usedSlotCodes(p.bytes!, kind);
    this._usedCodes.set(p, { token: p.token, kind, used });
    return used;
  }
  /** 来源里这个定义的槽有、现在没有的代号，按槽的表分（表 → 代号）。来源里没有的（这次打开之后才加的）不算。 */
  private _slotsLost(owner: string): Map<string, number[]> {
    const was = this._src?._slotsOf(owner), now = this._slotsOf(owner), out = new Map<string, number[]>();
    if (was) for (const [t, codes] of was) {
      const n = now?.get(t), lost: number[] = [];
      for (const c of codes) if (!n?.has(c)) lost.push(c);
      if (lost.length) out.set(t, lost);
    }
    return out;
  }
  /**
   * 槽和面上的代号对不对得上，只查点了名的：geos = 要查面上代号的几何块，owners = 槽可能变了的定义。
   * · 装着的几何（点了名的，或者主人点了名）：面上的代号对现在的槽，找不到 = slot-code-missing。
   * · 没装的几何（主人点了名）：这个定义的槽比来源里少了代号 = slot-removed-unloaded。不装就不知道面上用没用，所以用没用都拒；
   *   先装那块几何再删。加槽、换槽指着谁、删这次打开之后才加的槽、整个定义删掉，都不用装。
   * 第 ④ 段（提案 8.5 第 11 条；edited by Claude Opus 5.5 2026-11-18）：落定前查和存盘各自定点谁的名，查法是这一份。
   */
  private _slotIssuesFor(geos: ReadonlySet<BlockId>, owners: ReadonlySet<string>): SlotProblem[] {
    const out: SlotProblem[] = [];
    if (!geos.size && !owners.size) return out;
    const lk = this._lookup(), check = new Set(geos), unloaded: string[] = [];
    for (const owner of owners) {
      const id = blockId("geometry", owner);
      if (this.doc.block(id)?.bytes) check.add(id);
      else if (this._src && !this.isLoaded(id)) unloaded.push(owner);
    }
    let geo: ((id: BlockId) => string | null) | null = null;
    for (const id of check) {
      const p = this.doc.block(id);
      if (!p?.bytes || p.kind !== "geometry") continue;
      geo ??= this._geoKinds();
      const g = geo, owner = blockOwner(id) ?? undefined;
      for (const issue of geometrySlotIssues(lk, id, owner, lk.entry(id)?.port, () => this._codesOf(id, p, g))) out.push({ issue, table: "" });
    }
    for (const owner of unloaded) {
      const lost = this._slotsLost(owner);
      if (!lost.size) continue;
      const id = blockId("geometry", owner);
      if (!lk.entry(id)) continue;   // 定义删了 / 不再有几何：没有面了（直接问这一块，不建整份名单）
      // 一张槽的表一条，写明是哪张（第 ③ 段顺手修：以前落定前查一律报成 material_slot）
      for (const [t, codes] of lost) {
        const what = codes.slice(0, 8).map((c) => `${t} ${c}`).join(", ") + (codes.length > 8 ? ", …" : "");
        const many = codes.length > 1;
        out.push({ table: t, issue: { code: "slot-removed-unloaded", block: id, entity: owner, detail: `${what} ${many ? "were" : "was"} removed from this definition's slots while its geometry is not loaded; whether a face uses ${many ? "them" : "it"} is not known without loading the block: load ${id} first, then remove the slot` } });
      }
    }
    return out;
  }
  /**
   * 交给 Doc 的落定前查：只查这一步碰过的（提案 8.5 第 11 条，第 ④ 段），代价跟着这一步碰过的走，不跟着模型涨。点名的定义 =
   * ① 槽的表（material_slot / uv_slot）里 entity 那一栏指着的人变了的：新旧两个主人都在变动清单的 referrers 里（那一块的 entity 表；第三十二节）；
   * ② 槽的表里还活着、格子变了的行（代号变了）的主人；
   * ③ definition 那一行加了、删了、格子变了（种类、file）的；
   * ④ 这一步加进来、换掉的几何块（换字节 = 旧块走、新块来）——点名的是块本身；
   * ⑤ 这一步进来的口岸块里的定义（它们的槽在口岸里，口岸只整块换）。
   */
  private _slotCommitCheck(ch: Changes): CommitProblem[] {
    const geos = new Set<BlockId>(), owners = new Set<string>();
    const ownerAt = (p: Block, r: number): void => { const ent = p.tables.get("entity"); if (ent && r >= 0 && r < ent.end && ent.alive(r)) owners.add(ent.guid(r)); };
    const slotBlocks = new Set<Block>();
    for (const [t, tc] of ch.tables) {
      const p = t.block;
      if (SLOT_TABLE_NAMES.includes(t.name)) {
        slotBlocks.add(p);
        const ec = t.col("entity");
        for (const r of tc.rows) ownerAt(p, ec[r]);   // ②（换了主人的两头在 ① 里）
      } else if (t.name === "definition") {
        // ③ 改了的、加的行：这个定义可能又有了几何（file 写上 / 定义加回来），而它的槽在前面那一步（那时没有几何、不用查）已经比来源少了。
        //   补三（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：删掉的行不点名——槽的答案只看槽的那几张表，definition 那一行只决定有没有几何的块，
        //   删掉它只会让查的范围变小，单靠它造不出毛病（弄坏这一半没有测试会红，拿掉了）。守着的 = test/file-format-attacks.test.ts #121。
        const ec = t.col("entity");
        for (const rs of [tc.rows, tc.added]) for (const r of rs) ownerAt(p, ec[r]);
      }
    }
    for (const p of slotBlocks) {   // ①（施工单第三十二节 QE-4：从变动清单里读，edited by Claude Opus 5.5 2026-11-18）
      const rc = ch.referrers.get(p.tables.get("entity")!);
      if (rc) for (let i = 0; i < rc.rows.length; i++) { const src = rc.sources[rc.source[i]]; if (src.column === "entity" && SLOT_TABLE_NAMES.includes(src.table)) ownerAt(p, rc.rows[i]); }
    }
    // ④ 这一步加进来的几何。补三：原来的第 ⑤ 处（加进来的口岸块里的定义点名）拿掉了——口岸块只有 replaceEmbed 放得进来（别的写法 _embedGate 拒），
    //   它换之前就拿新的槽把带来的每一块几何查一遍（_planEmbed），那一家的几何又在同一步整份加进来、由这一处点名；弄坏 ⑤ 没有测试会红。守着的 = test/file-format-embed.test.ts E14。
    for (const p of ch.blocksAdded) if (p.kind === "geometry") geos.add(workpieceId(p));
    return this._slotIssuesFor(geos, owners).map(({ issue: i, table }) => ({ block: i.block, table, row: -1, why: "host", detail: `${i.code}: ${i.detail}` }));
  }
  /**
   * 存盘时的第二层（第三十三节）：自上次存盘以来动过的块，照旧按块查——几何动过 = 查它；common 动过 = 装着的几何全查、来源里带槽的定义全查。
   * 这一次跟着「这段时间动过的」走，不在一步里反复走的路上。
   */
  private _slotProblemsSinceSave(changed: (id: BlockId) => boolean): SlotProblem[] {
    const commonChanged = changed(COMMON_BLOCK), geos = new Set<BlockId>(), owners = new Set<string>();
    for (const p of this.doc.blocks.values()) if (p.kind === "geometry" && p.bytes && (commonChanged || changed(workpieceId(p)))) geos.add(workpieceId(p));
    if (commonChanged && this._src && this.doc.block(COMMON_BLOCK)) for (const o of this._src._slotOwners()) owners.add(o);
    return this._slotIssuesFor(geos, owners);
  }

  /** 存盘的同步那一半：查完会拒的、给改过的块编码（快照拍在这一刻）。不改任何东西。 */
  private _planSave(opts: SaveOptions): { readonly docTok: Token; readonly src: ProjectReader | null; readonly plan: Planned[]; readonly issues: ContractIssue[]; readonly carried: readonly ManifestKey[]; readonly keptEntries: readonly string[] } {
    const docTok = this.doc.token;
    const src = this._src;
    for (const k of opts.workbench.keys()) if (!isDeskPath(k)) throw new FileFormatError(`workbench only takes workbench/… and ${THUMBNAIL_PATH}, not "${k}"`);
    for (const k of opts.derived?.keys() ?? []) if (!isDerivedPath(k)) throw new FileFormatError(`derived only takes derived/…, not "${k}"`);
    const unanswered = this.workbenchEntries().filter((k) => !opts.workbench.has(k)).sort();
    if (unanswered.length) throw new FileFormatError(`the file has ${unanswered.map((k) => `"${k}"`).join(", ")}, which the caller neither handed back nor marked for deletion (null); nothing was written`);
    const bl = this.blocks();
    const seen = new Map<string, string>();
    for (const b of bl) {
      const bad = b.kind === "common" ? null : pathProblem(b.path, b.port !== undefined ? "imports" : "workpiece");   // 刀 1c：口岸那一家在 imports/
      if (bad) throw new FileFormatError(`the ${b.kind} ${b.id} has file "${b.path}", which ${bad}`);
      const was = seen.get(b.path);
      if (was) throw new FileFormatError(`${was} and ${b.id} both have file "${b.path}"`);
      seen.set(b.path, b.id);
      if (!b.loaded && !b.inFile) throw new BlockMissingError(b.id, b.kind, b.path);
    }
    const issues: ContractIssue[] = [];
    const plan: Planned[] = [];
    const order = [bl[0], ...bl.slice(1).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))];
    for (const b of order) {
      const p = this.doc.block(b.id);
      // 没装 = 没改过：原样抄，不看头、不解开、不查（第三十三节第 1 条）。来源的戳 = 它的记号。
      if (!p) { plan.push({ how: "copy", b, from: src!._pathOf(b.id), token: src!.stamp(b.id) }); continue; }
      const token = p.token;
      if (src && this._srcTok.get(b.id) === token && src._has(b.id)) { plan.push({ how: "copy", b, from: src._pathOf(b.id), token }); continue; }
      if (p.bytes) {
        const st = parseStamp(token);
        plan.push({ how: "data", b, data: p.bytes, crc: st && st.size === p.bytes.length ? st.crc : undefined, token });
        continue;
      }
      const data = encodeTablesBlock(p, { what: b.kind === "common" ? COMMON_PATH : b.id, custom: this._custom.get(p)?.custom });
      issues.push(...this._checkEncoded(b, data));
      plan.push({ how: "data", b, data, token });
    }
    // 第二层：落定前查过的同一条，照「自上次存盘动过的块」再查一次（同步，快照的这一刻）
    issues.push(...this._slotProblemsSinceSave((id) => { const p = this.doc.block(id); return !!p && (!src || this._srcTok.get(id) !== p.token); }).map((x) => x.issue));
    // 人的东西：清单里不认识的键、不认识的条目（drop 点了名的不写）
    const drops = new Set(opts.drop ?? []);
    const keys = src?._manifestCarried ?? [], entries = src?._unknownEntryPaths ?? [];
    for (const d of drops) {
      const ok = d.startsWith("manifest:") ? keys.some((k) => `manifest:${k.key}` === d) : d.startsWith("file:") ? entries.some((e) => `file:${e}` === d) : false;
      if (!ok) throw new FileFormatError(`drop "${d}" names nothing the file carries (it takes "manifest:<key>" for a manifest key and "file:<path>" for an entry this program does not know); nothing was written`);
    }
    const carried: ManifestKey[] = keys.filter((k) => !drops.has(`manifest:${k.key}`));
    const keptEntries = entries.filter((e) => !drops.has(`file:${e}`));
    for (const e of keptEntries) {
      const who = seen.get(e);
      if (who !== undefined) throw new FileFormatError(`block ${who} would be written to "${e}", where the file has an entry this program does not know; nothing was written (drop that entry with drop "file:${e}", or give the block another file)`);
    }
    return { docTok, src, plan, issues, carried, keptEntries };
  }

  /** 存盘的异步那一半：会拒的在同步那一半都查完了，这里只往去处写。 */
  private async _writeSave(opts: SaveOptions, s: ReturnType<ProjectFile["_planSave"]>): Promise<SaveResult> {
    const { docTok, src, issues, plan, carried, keptEntries } = s;
    const encoded: BlockId[] = [], copied: BlockId[] = [];
    if (issues.length && !opts.writeAnyway) throw new ContractError(issues, `save refused, nothing was written (block ${[...new Set(issues.map((i) => i.block))].join(", ")} would not pass its own load check; writeAnyway with asCopy writes it with the problems listed)`);
    // 写
    const w = new ZipWriter(opts.sink, this._codec);
    const zip = src?._zipReader ?? null;
    const mb = manifestBytes(this._savedBy, carried);
    if (zip && sameBytes(mb, src!._manifestBytes)) await w.copy(zip, MANIFEST_PATH);
    else await w.add(MANIFEST_PATH, mb, false);
    const blocks = new Map<BlockId, { path: string; token: Token }>();
    for (const x of plan) {
      if (x.how === "copy") {
        try { await w.copy(zip!, x.from, x.b.path); } catch (e) { throw asFileError(e, `copying block ${x.b.id}`); }
        copied.push(x.b.id);
      } else if (x.how === "data") {
        await w.add(x.b.path, x.data, SELF_COMPRESSED.test(x.b.path), x.crc);
        encoded.push(x.b.id);
      }
      blocks.set(x.b.id, { path: x.b.path, token: x.token });
    }
    // 不认识的条目：原样抄，压法照原来的
    for (const e of keptEntries) { try { await w.copy(zip!, e); } catch (err) { throw asFileError(err, `copying entry ${e}`); } }
    const desk = [...opts.workbench].filter((e): e is [string, Uint8Array] => e[1] !== null);
    for (const [k, v] of desk.filter(([k]) => k !== THUMBNAIL_PATH).sort((a, b) => (a[0] < b[0] ? -1 : 1))) await w.add(k, v, SELF_COMPRESSED.test(k));
    for (const [k, v] of [...(opts.derived ?? [])].sort((a, b) => (a[0] < b[0] ? -1 : 1))) await w.add(k, v, SELF_COMPRESSED.test(k));
    const thumb = opts.workbench.get(THUMBNAIL_PATH);
    if (thumb) await w.add(THUMBNAIL_PATH, thumb, true);
    const fin = await w.finish();
    const receipt: SaveReceipt = Object.freeze({ token: docTok, entries: fin.entries, blocks, asCopy: !!opts.asCopy });
    this._receipts.add(receipt);
    return { receipt, stats: { encoded, copied }, issues };
  }

  /** 上层确认存好之后调：记下回执里的记号。之后「改过了」= 现在的记号 ≠ 它。回执不是这个文件出的 = 抛。另存的那一次记不记由上层定。 */
  markSaved(receipt: SaveReceipt): void {
    if (!this._receipts.has(receipt)) throw new FileFormatError("this receipt is not from a save of this file");
    this.doc.markSaved(receipt.token);
  }

  /**
   * 新文件成了来源（第二十二节第 5 条）：先读新来源末尾的目录，和回执逐条比路径、校验码、大小、压过的大小、本地头的位置；
   * 对不上 = AdoptMismatchError，旧来源照用。对上了：没装的块从新来源读；装着的块的来源记号换成回执里的（下次存盘没变的从新来源抄）；
   * 桌面、派生的名单换成新文件的。发一份 why: "source"，列出没装的块里戳变了的。
   */
  async adopt(receipt: SaveReceipt, source: ByteSource): Promise<void> {
    if (!this._receipts.has(receipt)) throw new FileFormatError("this receipt is not from a save of this file");
    if (this._saving) throw new FileFormatError("cannot adopt a new source while a save is running");
    let zip: ZipReader;
    try { zip = await ZipReader.open(source, this._codec); } catch (e) { throw asFileError(e, "the new source is not a zip"); }
    const got = zip.entries();
    for (let i = 0; i < Math.max(got.length, receipt.entries.length); i++) {
      const a = got[i], b = receipt.entries[i];
      if (!a || !b) throw new AdoptMismatchError((a ?? b)!.path, a ? "the receipt has no such entry" : "the new source lacks this entry");
      const diff = (["path", "method", "crc32", "size", "compressedSize", "headerAt"] as const).find((k) => a[k] !== b[k]);
      if (diff) throw new AdoptMismatchError(b.path, `${diff} is ${a[diff]}, the receipt says ${b[diff]}`);
    }
    const reader = await ProjectReader._fromZip(zip);
    const old = this._src;
    const restamped: { block: BlockId; from: Token; to: Token }[] = [];
    for (const b of this.blocks()) {
      if (b.loaded) { const r = receipt.blocks.get(b.id); if (r) this._srcTok.set(b.id, r.token); else this._srcTok.delete(b.id); continue; }
      if (!old || !old._has(b.id) || !reader._has(b.id)) continue;
      const from = old.stamp(b.id), to = reader.stamp(b.id);
      if (from !== to) restamped.push({ block: b.id, from, to });
    }
    this._setSource(reader);
    this._emit({ why: "source", restamped });
  }

  // ───────────── 自检 ─────────────

  /**
   * 契约的自检（装着的块；定义摆回自己的圈再看读过名单的块）：角色、引用、摆放、定义的老家、部件住对了块、路径、块和资源对得上、GUID 不重、几何的块的结构。
   * lib/undo-tables 自己的自检是 doc.selfCheck()。
   */
  check(): ContractIssue[] {
    const out: ContractIssue[] = [];
    const bl = this.blocks();
    const live = new Map<string, BlockInfo>(bl.map((b) => [b.id, b]));
    const geo = this._geoKinds(), lk = this._lookup();   // 补一：问法拿一次用到底（自检不改东西）
    for (const p of this.doc.blocks.values()) {
      if (p.kind === WORKBENCH_KIND) continue;   // 工作台的块不是工件（选区之类），契约不管
      const id = workpieceId(p), b = live.get(id);
      if (!b || b.kind !== p.kind) { out.push({ code: "block-without-resource", block: id, detail: b ? `the block is a ${p.kind}, ${COMMON_PATH} says ${b.kind}` : `no resource in ${COMMON_PATH} has this block` }); continue; }
      if (p.kind === "common" || p.kind === "parts" || p.kind === "embed") out.push(...checkBlock(blockView(p), this._checkCtx(b, lk)));
      else if (p.kind === "geometry") {
        const gi = checkGeometryBlock(p.bytes!, geo(b.id));
        for (const i of gi) out.push({ code: "geometry-structure", block: id, detail: `${i.array}: ${i.detail}` });
        // 面上的槽的代号在那个定义的槽里（施工单第十八节第 4 条）；结构不过的不再往下看
        if (!gi.length) out.push(...geometrySlotIssues(lk, id, b.owner ?? undefined, b.port, () => usedSlotCodes(p.bytes!, geo(b.id))));
      }
    }
    for (const b of bl) if (!b.loaded && !b.inFile && b.kind !== "common") out.push({ code: "block-missing", block: b.id, detail: `entry "${b.path}" is neither loaded nor in the source` });
    // 住在各块里的 GUID 不重（占位的不算）
    const where = new Map<string, string>();
    for (const p of this.doc.blocks.values()) {
      if (p.bytes || p.kind === WORKBENCH_KIND) continue;
      const v = blockView(p);
      for (const r of v.rows("entity")) {
        if (v.absent(r)) continue;
        const g = v.guid(r), w = where.get(g);
        if (w !== undefined) out.push({ code: "duplicate-guid", block: workpieceId(p), entity: g, detail: `also lives in block ${w}` });
        else where.set(g, p.id);
      }
    }
    // 定义一路摆回自己（第七节第 4 条），跨了几块部件的（装着的 + 读过名单的）：只在一块里面的圈那一块的 checkBlock 报过了
    const links: { id: BlockId; l: BlockLinks }[] = [];
    for (const b of bl) if (b.kind === "parts") { const l = this.linksOf(b.id); if (l) links.push({ id: b.id, l }); }
    for (const cyc of findCycles(mergePlaces(links.map((x) => x.l)))) {
      const steps = cyc.map((g, i) => [g, cyc[(i + 1) % cyc.length]] as const);
      if (links.some((x) => steps.every(([a, z]) => x.l.places.get(a)?.has(z)))) continue;
      const at = links.find((x) => x.l.places.get(steps[0][0])?.has(steps[0][1]))!;
      out.push({ code: "definition-cycle", block: at.id, entity: cyc[0], detail: `definitions contain each other in a circle across blocks of parts: ${[...cyc, cyc[0]].join(" contains ")}` });
    }
    return out;
  }

  // ───────────── 内部 ─────────────

  private _setSource(src: ProjectReader | null): void {
    this._unsubSrc?.();
    this._src = src;
    this._unsubSrc = src ? src.onEvent((e) => this._emit(e)) : null;
  }
  private _emit(e: FileEvent): void { for (const cb of [...this._listeners]) cb(e); }
  private _source(b: BlockInfo): ProjectReader {
    if (!this._src) throw new BlockMissingError(b.id, b.kind, b.path);
    return this._src;
  }
  /** 装着的块现在的样子（不压的 .safetensors 字节）。 */
  private _currentBytes(b: BlockInfo, p: Block): Uint8Array {
    return p.bytes ?? encodeTablesBlock(p, { what: b.kind === "common" ? COMMON_PATH : b.id, custom: this._custom.get(p)?.custom });
  }
  /** 每份几何的种类（common 里 definition.kind；哪些名字是保留的跟着它）。建一次表，一次检查里反复用。 */
  private _geoKinds(): (id: BlockId) => string | null {
    const p = this.doc.block(COMMON_BLOCK);
    if (!p) { const src = this._src; return (id) => src?._geo(id) ?? null; }
    // 第 ③ 段：直接问主人那一行（以前每次建一张全部定义的表 = 随整个模型涨）；口岸里嵌入的几何也照它那一行（和只读的路一样）
    const lk = this._lookup();
    return (id) => lk.entry(id)?.geo ?? null;
  }
  /** 这一块里哪些名字归程序（装着的块照现在的头）。 */
  private _mineOf(b: BlockInfo, h: import("../binary-layout/index.ts").SafeHeader): (name: string) => boolean {
    return b.kind === "geometry" ? geometryMine(h, this._geoKinds()(b.id)) : tableMine(h);
  }
  /** 装着的块里人的东西（照现在的样子：删了的不列）。 */
  private _liveCustom(b: BlockInfo, p: Block, geo: (id: BlockId) => string | null): CustomItem[] {
    if (p.bytes) {
      if (b.kind !== "geometry") return [];
      try { return geometryCustomItems(parseHeader(p.bytes, p.bytes.length), geo(b.id), b.id); } catch { return []; }   // 头读不懂：check() 里有毛病
    }
    const c = this._custom.get(p);
    if (!c) return [];
    const carry = p.tables.get(c.custom.carryTable);
    const live = c.items.filter((it) => {
      if (it.kind === "table-column") return !!p.tables.get(it.table!)?.columns.some((x) => x.name === it.column);
      if (it.kind === "person-table") return !!p.tables.get(it.table!)?.columns.some((x) => x.name === ENTITY_HOOK);
      const r = it.carryRow;
      return r !== undefined && !!carry && r < carry.end && carry.alive(r);
    });
    // 断了的人的引用照现在的样子数（第三十九节第 4 处）
    return brokenPersonRefs(live, blockView(p), personEntityRefs(p.tables.values()), this._resolverOf(b));
  }
  /** 装着的表的块里一个数组的记号 = 这一列现在的记号。 */
  private _columnToken(p: Block, name: string): Token {
    const s = arraySpec(name);
    if (!s) throw new FileFormatError(`block ${p.id} has no array ${name}`);
    return p.tables.get(s.table)!.token(s.col.name);
  }
  private _addResourceRow(step: Step, guid: string, tableName: string, values: Record<string, string | number | null>, name: string | undefined): number {
    const e = this.table("common", "entity").addRow(step, { guid, absent: 0 });
    this.table("common", tableName).addRow(step, { entity: e, ...values });
    if (name !== undefined) this.table("common", "name").addRow(step, { entity: e, text: name });
    return e;
  }
  private _checkGeometry(block: BlockId, bytes: Uint8Array, kind: string | null): void {
    const issues = checkGeometryBlock(bytes, kind);
    if (issues.length) throw new ContractError(issues.map((i) => ({ code: "geometry-structure" as const, block, detail: `${i.array}: ${i.detail}` })));
  }
  /** 要写的一块表的字节，照读的时候那样解开、跑规矩的检查（读这份文件的人会做的那一遍）。 */
  private _checkEncoded(b: BlockInfo, data: Uint8Array): ContractIssue[] {
    const dec = decodeTablesBlock(data, b.kind === "common" ? COMMON_PATH : b.id, stampOfBytes(data), b.id);
    return checkBlock(decodedView(dec), this._checkCtx(b));
  }
}

/** 槽和面上的代号的一条毛病 + 它说的是哪张槽的表（落定前查要写进 CommitProblem.table；面上的代号那一种不在哪张表上 = ""）。 */
interface SlotProblem { readonly issue: ContractIssue; readonly table: string }

// ───────────── 能改的那一边的 BlockView（内存里的表）─────────────

/** 内存里的一块 → BlockView（rules.ts 的规矩在它上面跑）：只给活着的行。 */
export function blockView(p: Block): BlockView { return new LiveView(p); }

/**
 * 能改的那边的一块（lib/undo-tables 的表）→ BlockView。补一（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：方法放在原型上，
 * 新开一个只是一个小对象（以前每开一个十几个闭包加一张表；_lookup 每问一次就开一个）。活着的行的名单问到才记（这一个看法里留着）。
 */
class LiveView implements BlockView {
  private readonly _p: Block;
  private _rows: Map<string, number[]> | null = null;
  constructor(p: Block) { this._p = p; }
  private _t(n: string): Table { const x = this._p.tables.get(n); if (!x) throw new Error(`block ${this._p.id} has no table ${n}`); return x; }
  // 三问（第 3 集刀 2 第 ② 段）：转给 entity 那张表的索引；重了的身份换成 BlockView 那一层的错（rules.ts 不认 lib/undo-tables 的）
  rowOf(g: string): number {
    try { return this._t("entity").rowOf(g); }
    catch (e) { if (e instanceof TableDuplicateGuidError) throw new DuplicateGuidError(e.table, e.guid, e.rows); throw e; }
  }
  duplicateGuids() { return this._t("entity").duplicateGuids(); }
  referrers(r: number) { return this._t("entity").referrers(r); }
  referrersIn(r: number, tb: string, c: string) { return this._t("entity").referrersIn(r, tb, c); }
  referrerIn(r: number, tb: string, c: string) { return this._t("entity").referrerIn(r, tb, c); }
  under(r: number) { return underOf(this._t("entity").referrers(r)); }
  size(n: string): number { return this._t(n).end; }
  rows(n: string): readonly number[] {
    const m = (this._rows ??= new Map());
    let r = m.get(n);
    if (!r) { r = []; const x = this._t(n); for (let i = 0; i < x.end; i++) if (x.alive(i)) r.push(i); m.set(n, r); }
    return r;
  }
  num(n: string, c: string) { return this._t(n).col(c); }
  has(n: string, c: string) { return this._t(n).has(c); }
  text(n: string, c: string, r: number): string { return this._t(n).text(c, r); }
  guid(r: number): string { return this._t("entity").guid(r); }
  absent(r: number): boolean { return this._t("entity").col("absent")[r] === 1; }
  grid(n: string, c: string) { return this._t(n).grid(c); }
}

/** 工件的块在 Doc 里的 id 就是块的身份（这里建块、装块时都用 paths.ts blockId 起的）；lib/undo-tables 不认 BlockId，只在这里换回来。 */
function workpieceId(p: Block): BlockId { return p.id as BlockId; }

/** 整列的前 n 格（peek 用；0 拷贝，类型照旧只读 = 和 col() 给出去的一样）。不强转（守卫 test/undo-tables-guard.test.ts ③）。 */
function prefix(whole: Numbers, n: number): Numbers {
  if (whole instanceof Float64Array || whole instanceof Int32Array || whole instanceof Uint8Array) return whole.subarray(0, n);
  return Array.from({ length: n }, (_, i) => whole[i]);
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** 新文件的空表：每一列一个新铸的记号；整数格的列用声明里新建时的格子。 */
function emptyColumns(t: SchemaTable): [string, LoadColumn][] {
  const cols = t.guid ? [{ name: "guid", type: "guid" as const }, ...t.columns] : t.columns;
  return cols.map((c): [string, LoadColumn] => {
    const has = "optional" in c && c.optional ? new Uint8Array(0) : undefined;
    const token = mintToken();
    if (c.type === "f64") return [c.name, { num: new Float64Array(0), has, token, grid: "grid" in c ? c.grid : undefined }];
    if (c.type === "i32") return [c.name, { num: new Int32Array(0), has, token }];
    if (c.type === "u8" || c.type === "bool") return [c.name, { num: new Uint8Array(0), has, token }];
    return [c.name, { vals: [], has, token }];
  });
}
