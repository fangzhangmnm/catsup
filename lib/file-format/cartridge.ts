// lib/file-format/cartridge.ts —— 一份卡带（.catsup，zip）⇄ lib/undo-tables 的块（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft3.md；施工单 ai-docs/20261117-episode2-base-workorder.md 第十六、十九节。
//
// 文件里的一块对应内存里的一块：common 一个（id "common"）；每棵树一个（id = 场景的 GUID）；每份几何、每张画一个（id = 资源的 GUID，一整块字节）。
// 数据层不决定装什么（user 11-17：谁用谁来要），只给三样：
// · 目录（directory）：不读数据，说出一块里有哪些数组、各多大。
// · 只读地取几列（take）：拿到普通的数组。不建表、不记账、不进撤销。
// · 整块装进来改（load）：变成 lib/undo-tables 的块，所有的表都在。装载不是一步，不进撤销栈，不算改过。没装 ≠ 空的（table() 抛 NotLoadedError）。
// 块和块之间的关系也是谁用谁来要：一块用到了外面的谁 = 它的占位行；scanUses() 把没装的块的名单读一遍；没读完之前 usersOf 回答「不完整」。
// 写（save）：只读表、不改表；计数没变的块用上次的字节，没装的块从原文件原样抄；同样的内容写出同样的字节；存完 markSaved。
// 桌面态、参考窗、缩略图（workbench/…、thumbnail.jpg）：数据层不解释，passThrough() 原样交给上层，save 时上层交回来。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import { Doc, type DocOptions, type Block, type Step, type Table } from "../undo-tables/index.ts";
import { ZipFile, packEntry, writeZip, headerSize, parseHeader, tensorAt, type SafeHeader, type Tensor, type ZipCodec, type ZipEntryIn, type ZipRaw } from "../binary-layout/index.ts";
import { BLOCK_TABLES, CONTRACT, CONVENTIONS, COMMON_PATH, MANIFEST_PATH, THUMBNAIL_PATH, WORKBENCH_DIR, SELF_COMPRESSED, RESOURCE_COMPONENTS, type BlockKind } from "./decls.ts";
import { arraySpec, decodeTablesBlock, encodeTablesBlock, guidText, type DecodedBlock } from "./block-codec.ts";
import { blockLinks, checkBlock, decodedView, blockView, pathProblem, type BlockLinks, type BlockView, type ContractIssue } from "./check.ts";
import { checkGeometryPackage, guidArraysOf } from "./geometry-check.ts";

// ───────────── 出错 ─────────────

/** 这份文件（或其中一块）打不开 / 存不了：明说哪一块、为什么。 */
export class FileFormatError extends Error { constructor(message: string) { super(message); this.name = "FileFormatError"; } }
/** 一块的 file 有值，那个文件却不在包里（第 58、65 条）。 */
export class BlockMissingError extends FileFormatError {
  readonly block: string; readonly path: string;
  constructor(block: string, kind: BlockKind, path: string) { super(`the ${kind} ${block} is in file "${path}", which is not in the package`); this.name = "BlockMissingError"; this.block = block; this.path = path; }
}
/** 这一块没整块装进来（第 67、69 条）：不是空的，是不知道。 */
export class NotLoadedError extends FileFormatError {
  readonly block: string;
  constructor(block: string, what: string) { super(`block ${block} is not loaded (${what}); load() it first — not loaded is not empty`); this.name = "NotLoadedError"; this.block = block; }
}
/** 契约的自检没过：读的时候（这一块不装）或者开发模式每一步之后。 */
export class ContractError extends FileFormatError {
  readonly issues: readonly ContractIssue[];
  constructor(issues: readonly ContractIssue[]) {
    super(`the contract self-check found ${issues.length} problem(s):\n` + issues.slice(0, 20).map((i) => `  [${i.code}] block ${i.block}${i.entity ? ` entity ${i.entity}` : ""}: ${i.detail}`).join("\n") + (issues.length > 20 ? `\n  … ${issues.length - 20} more` : ""));
    this.name = "ContractError"; this.issues = issues;
  }
}

// ───────────── 对外的形状 ─────────────

export interface CartridgeOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。 */
  readonly codec: ZipCodec;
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

/** 只读地取出来的一个数组：写着的就是数组；被省掉的、又不知道形状的（几何的包）给省掉的值和行数。 */
export type Taken = Tensor | { readonly omitted: number; readonly rows: number };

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

// ───────────── 卡带 ─────────────

interface FileBlock { readonly kind: Exclude<BlockKind, "common">; readonly path: string }
interface EncCache { readonly block: Block; readonly version: number; readonly raw: ZipRaw }

const BLOCK_OF = { scene: "tree", geometry: "geometry", texture: "texture" } as const;

export class Cartridge {
  readonly doc: Doc;
  private readonly _codec: ZipCodec;
  private readonly _savedBy: string;
  private readonly _mint: () => string;
  private readonly _zip: ZipFile | null;
  private readonly _manifest: Uint8Array | null;
  /** 原文件里 common 的样子（没装 common 时，块的名单、resolve 都从这里来）。 */
  private readonly _commonFile: DecodedBlock | null;
  /** 原文件里每个块（GUID → 原来的路径）：没装的块存盘时从这里抄。 */
  private readonly _fileBlocks = new Map<string, FileBlock>();
  private readonly _ignored: string[] = [];
  private readonly _enc = new Map<string, EncCache>();
  private readonly _scanned = new Map<string, BlockLinks>();
  private _commonIndex: { version: number; map: Map<string, string> } | null = null;

  private constructor(opts: CartridgeOptions, zip: ZipFile | null) {
    this._codec = opts.codec;
    this._savedBy = opts.savedBy;
    this._mint = opts.mintGuid ?? (() => globalThis.crypto.randomUUID());
    this._zip = zip;
    this.doc = new Doc({ ...(opts.doc ?? {}), devChecks: !!opts.devChecks });
    if (zip) {
      if (!zip.has(MANIFEST_PATH)) throw new FileFormatError(`no ${MANIFEST_PATH}: this is not a contract ${CONTRACT} file`);
      this._manifest = zip.read(MANIFEST_PATH);
      for (const k of readManifest(this._manifest)) this._ignored.push(`${MANIFEST_PATH}:${k}`);
      if (!zip.has(COMMON_PATH)) throw new FileFormatError(`no ${COMMON_PATH} in the package`);
      this._commonFile = decodeTablesBlock(zip.read(COMMON_PATH), COMMON_PATH);
      for (const x of this._commonFile.ignored) this._ignored.push(`${COMMON_PATH}:${x}`);
      const v = decodedView(this._commonFile.tables);
      for (const comp of ["scene", "geometry", "texture"] as const) {
        const ent = v.num(comp, "entity");
        for (const r of v.rows(comp)) this._fileBlocks.set(v.guid(ent[r]), { kind: BLOCK_OF[comp], path: v.text(comp, "file", r) });
      }
      const known = new Set([MANIFEST_PATH, COMMON_PATH, THUMBNAIL_PATH, ...[...this._fileBlocks.values()].map((b) => b.path)]);
      for (const e of zip.entries()) if (!known.has(e.path) && !e.path.startsWith(WORKBENCH_DIR)) this._ignored.push(`file:${e.path}`);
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

  /** 打开一份卡带：只读清单和 common（块的名单）。哪一块都不装。 */
  static open(bytes: Uint8Array, opts: CartridgeOptions): Cartridge { return new Cartridge(opts, new ZipFile(bytes, opts.codec)); }

  /** 新的卡带：common 是空的、已经装好（建资源要写 common）。 */
  static create(opts: CartridgeOptions): Cartridge {
    const c = new Cartridge(opts, null);
    const empty = new Map(BLOCK_TABLES.map((t) => [t.name, { rows: 0, columns: new Map(emptyColumns(t)) }]));
    c.doc.loadBlock("common", "common", BLOCK_TABLES, empty);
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

  /** 读的时候没理的东西：不认识的文件、数组、清单里的键（第 27 条）。存的时候不写。 */
  ignored(): readonly string[] { return this._ignored.slice(); }

  /** 原样交给上层的文件（workbench/…、thumbnail.jpg）。存的时候上层交回来。 */
  passThrough(): Map<string, Uint8Array> {
    const m = new Map<string, Uint8Array>();
    if (!this._zip) return m;
    for (const e of this._zip.entries()) if (e.path.startsWith(WORKBENCH_DIR) || e.path === THUMBNAIL_PATH) m.set(e.path, this._zip.read(e.path));
    return m;
  }

  /** 原文件读了多少（zip 那一层的计数；新卡带全是 0）。 */
  readStats(): ReadStats { const s = this._zip?.stats; return s ? { ...s } : { compressedRead: 0, inflated: 0, rawCopied: 0, directoryBytes: 0 }; }

  // ───────────── 目录、只读地取 ─────────────

  /** 一块里有哪些数组、各多大。没装的块只解开头（第 70 条）；装了的看它现在的样子。 */
  directory(id: string): Directory {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const { header, path } = this._header(b);
    return {
      block: id, path,
      arrays: [...header.arrays.values()].map((a) => ({ name: a.name, dtype: a.dtype, shape: a.shape, bytes: a.end - a.begin })),
      meta: { ...header.meta },
    };
  }

  /** 点名取一块的几个数组：普通的只读数组。没有这个数组 = 抛（第 68 条）。没装的块只解到最后一个点了名的数组为止。 */
  take(id: string, names: readonly string[]): Map<string, Taken> {
    const b = this.block(id);
    if (b.kind === "texture") throw new FileFormatError(`block ${id} is a texture (${b.path}), not a set of arrays`);
    const loaded = this._loadedBytes(b);
    const header = loaded ? parseHeader(loaded, loaded.length) : this._header(b).header;
    let need = 0;
    for (const n of names) {
      const a = header.arrays.get(n);
      if (a) need = Math.max(need, a.end);
      else if (header.meta[`omitted.${n}`] === undefined) throw new FileFormatError(`block ${id} has no array ${n}`);
    }
    const bytes = loaded ?? (need ? this._zip!.readPrefix(this._source(b), header.headerBytes + need) : new Uint8Array(0));
    const out = new Map<string, Taken>();
    for (const n of names) {
      if (header.arrays.has(n)) { out.set(n, tensorAt(bytes, header, n)); continue; }
      out.set(n, omittedArray(header, n, b.kind));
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
      const dec = b.kind === "common" ? this._commonFile! : decodeTablesBlock(bytes, what);
      const issues = checkBlock(decodedView(dec.tables), { block: id, kind: b.kind, sceneGuid: id, resolve: (g) => this.resolve(g) });
      if (issues.length) throw new ContractError(issues);
      p = this.doc.loadBlock(id, b.kind, BLOCK_TABLES, dec.tables);
      if (b.kind === "tree") for (const x of dec.ignored) this._ignored.push(`${path}:${x}`);
      // 装进来什么都不改 = 存盘用原来的字节（第 63 条）；有没理的东西就重新编码（第 27 条：再存就没有了）
      if (!dec.ignored.length) this._enc.set(id, { block: p, version: p.version, raw: this._zip!.raw(path) });
    } else {
      if (b.kind === "geometry") {
        const issues = checkGeometryPackage(bytes);
        if (issues.length) throw new ContractError(issues.map((i) => ({ code: "geometry-structure" as const, block: id, detail: `${i.array}: ${i.detail}` })));
      }
      p = this.doc.loadBytesBlock(id, b.kind, bytes);
      this._enc.set(id, { block: p, version: p.version, raw: this._zip!.raw(path) });
    }
    this._scanned.delete(id);
    return p;
  }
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
  /** 装好的整块字节（几何的包 = 不压的 .safetensors；画 = 原样的文件）。 */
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

  /** 新的一份几何：先查包的结构（不过 = 抛，什么都没动），common 里一行 + 整块字节。 */
  addGeometry(step: Step, kind: string, bytes: Uint8Array, opts?: { readonly name?: string }): string {
    this._checkGeometry("new geometry", bytes);
    const g = this._mint();
    this._addResourceRow(step, g, "geometry", { kind, coplanar_tolerance: null, draw_frame: null, file: `geometry/${g}.safetensors` }, opts?.name);
    this.doc.addBytesBlock(step, g, "geometry", bytes);
    return g;
  }

  /** 整份换掉一份几何（一步、能撤销，旧的整份留在记录里）。要装着（第 69 条）。 */
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this.doc.block(guid);
    if (!p) throw new NotLoadedError(guid, "replaceGeometry");
    if (p.kind !== "geometry") throw new FileFormatError(`block ${guid} is a ${p.kind}, not a geometry`);
    this._checkGeometry(`geometry ${guid}`, bytes);
    this.doc.replaceBytes(step, guid, bytes);
  }

  /** 新的一张画 / 原图。ext 不带点（png / ora / jpg …）。 */
  addTexture(step: Step, t: { readonly value: string; readonly content: string; readonly media_type: string; readonly ext: string; readonly bytes: Uint8Array; readonly name?: string }): string {
    if (!/^[a-z0-9]+$/.test(t.ext)) throw new FileFormatError(`texture ext "${t.ext}" must be lowercase letters and digits`);
    const g = this._mint();
    this._addResourceRow(step, g, "texture", { value: t.value, content: t.content, media_type: t.media_type, size: null, uv_layout: null, file: `textures/${g}.${t.ext}` }, t.name);
    this.doc.addBytesBlock(step, g, "texture", t.bytes);
    return g;
  }
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void {
    const p = this.doc.block(guid);
    if (!p) throw new NotLoadedError(guid, "replaceTexture");
    if (p.kind !== "texture") throw new FileFormatError(`block ${guid} is a ${p.kind}, not a texture`);
    this.doc.replaceBytes(step, guid, bytes);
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
   * 存成一份新的卡带。只读表、不改表（第 62 条）；存完 markSaved。
   * passThrough = 上层交回来的 workbench/… 和 thumbnail.jpg（原样写进去；不交就不写）。
   * 存不了（有一块的文件不在、两个资源同一个路径）= 抛，什么都没写。
   */
  save(opts: { readonly passThrough: ReadonlyMap<string, Uint8Array> }): SaveResult {
    if (this.doc.openStep) throw new FileFormatError(`save while a step is open (${this.doc.openStep.command.name}); commit or cancel it first`);
    for (const k of opts.passThrough.keys()) if (!(k === THUMBNAIL_PATH || (k.startsWith(WORKBENCH_DIR) && !pathProblem(k.slice(WORKBENCH_DIR.length))))) throw new FileFormatError(`passThrough only takes ${WORKBENCH_DIR}… and ${THUMBNAIL_PATH}, not "${k}"`);
    const encoded: string[] = [], reused: string[] = [], copied: string[] = [];
    const entries: ZipEntryIn[] = [];
    const mb = manifestBytes(this._savedBy);
    entries.push(this._manifest && sameBytes(mb, this._manifest) ? { path: MANIFEST_PATH, raw: this._zip!.raw(MANIFEST_PATH) } : { path: MANIFEST_PATH, data: mb, store: false });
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
    const order = [bl[0], ...bl.slice(1).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))];
    for (const b of order) {
      const p = this.doc.block(b.id);
      if (!p) {
        if (b.kind === "common" && this._commonFile!.ignored.length) {
          // 没装的 common 里有没理的东西：装进一份临时的 Doc 重新编码（第 27 条：再存就没有了）
          const scratch = new Doc({ devChecks: false }).loadBlock("common", "common", BLOCK_TABLES, this._commonFile!.tables);
          entries.push({ path: b.path, data: encodeTablesBlock(scratch, { what: COMMON_PATH }), store: false });
          encoded.push(b.id);
        } else {
          entries.push({ path: b.path, raw: this._zip!.raw(this._source(b)) });
          copied.push(b.id);
        }
        continue;
      }
      const c = this._enc.get(b.id);
      if (c && c.block === p && (p.bytes ? true : c.version === p.version)) { entries.push({ path: b.path, raw: c.raw }); reused.push(b.id); continue; }
      const data = p.bytes ?? encodeTablesBlock(p, { what: b.kind === "common" ? COMMON_PATH : `tree ${b.id}` });
      const raw = packEntry(data, SELF_COMPRESSED.test(b.path), this._codec);
      this._enc.set(b.id, { block: p, version: p.version, raw });
      entries.push({ path: b.path, raw });
      encoded.push(b.id);
    }
    const pt = [...opts.passThrough.keys()].sort();
    for (const k of pt) if (k !== THUMBNAIL_PATH) entries.push({ path: k, data: opts.passThrough.get(k)!, store: SELF_COMPRESSED.test(k) });
    if (opts.passThrough.has(THUMBNAIL_PATH)) entries.push({ path: THUMBNAIL_PATH, data: opts.passThrough.get(THUMBNAIL_PATH)!, store: true });
    const bytes = writeZip(entries, this._codec);
    this.doc.markSaved();
    return { bytes, stats: { encoded, reused, copied } };
  }

  // ───────────── 自检 ─────────────

  /**
   * 契约的自检（装着的块；树摆树的圈再看读过名单的块）：角色、摆放、父亲链、路径、块和资源对得上、GUID 不重、几何的包的结构。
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
    for (const b of bl) if (!b.loaded && !b.inFile && b.kind !== "common") out.push({ code: "block-missing", block: b.id, detail: `file "${b.path}" is neither loaded nor in the original package` });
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
    const version = p ? p.version : -1;
    if (this._commonIndex && this._commonIndex.version === version) return this._commonIndex.map;
    const map = new Map<string, string>();
    const v = this._commonView();
    if (v) {
      for (const r of v.rows("entity")) if (!v.absent(r)) map.set(v.guid(r), "other");
      for (const comp of RESOURCE_COMPONENTS) { const ent = v.num(comp, "entity"); for (const r of v.rows(comp)) map.set(v.guid(ent[r]), comp); }
    }
    this._commonIndex = { version, map };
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
  /** 没装的块的头：只解开头（先 8 个字节问头多长，再解到头的结尾）。装了的：现在的样子的头。 */
  private _header(b: BlockInfo): { header: SafeHeader; path: string } {
    const loaded = this._loadedBytes(b);
    if (loaded) return { header: parseHeader(loaded, loaded.length), path: b.path };
    if (!b.inFile && b.kind !== "common") throw this._missing(b);
    const path = this._source(b);
    const zip = this._zip!;
    const size = zip.info(path).size;
    const first = zip.readPrefix(path, 8);
    const hb = 8 + headerSize(first);
    const head = zip.readPrefix(path, hb);
    zip.stats.directoryBytes += hb;
    return { header: parseHeader(head, size), path };
  }
  private _treeLinksFromFile(b: BlockInfo): BlockLinks {
    const bytes = this._zip!.read(this._source(b));
    const dec = decodeTablesBlock(bytes, `tree ${b.id}`);
    return blockLinks(decodedView(dec.tables), "tree", b.id);
  }
  /** 几何的名单 = 它的 GUID 数组（材质槽）。数组按宽的在前排，GUID（U8）总在末尾，只解开头省不了，整块读一遍（规模报数第 2 集刀 3）。 */
  private _geometryLinksFromFile(b: BlockInfo): BlockLinks {
    return geometryLinks(this._zip!.read(this._source(b)));
  }
}

// ───────────── 小工具 ─────────────

const EMPTY_LINKS: BlockLinks = Object.freeze({ outgoing: new Set<string>(), places: new Set<string>() });

function geometryLinks(bytes: Uint8Array): BlockLinks {
  const h = parseHeader(bytes, bytes.length);
  const out = new Set<string>();
  for (const a of guidArraysOf(h)) { const d = tensorAt(bytes, h, a.name).data as Uint8Array; for (let i = 0; i < d.length; i += 16) out.add(guidText(d, i)); }
  return { outgoing: out, places: new Set() };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function emptyColumns(t: (typeof BLOCK_TABLES)[number]): [string, { num?: Float64Array | Int32Array | Uint8Array; vals?: unknown[]; has?: Uint8Array }][] {
  const cols = t.guid ? [{ name: "guid", type: "guid" as const }, ...t.columns] : t.columns;
  return cols.map((c) => {
    const has = c.optional ? new Uint8Array(0) : undefined;
    if (c.type === "f64") return [c.name, { num: new Float64Array(0), has }];
    if (c.type === "i32") return [c.name, { num: new Int32Array(0), has }];
    if (c.type === "u8" || c.type === "bool") return [c.name, { num: new Uint8Array(0), has }];
    return [c.name, { vals: [], has }];
  });
}

/** 被省掉的数组：块的表知道形状 → 铺满成数组；几何的包里不知道形状 → 给值和行数。 */
function omittedArray(h: SafeHeader, name: string, kind: BlockKind): Taken {
  const raw = h.meta[`omitted.${name}`]!;
  const value = raw === "-0" ? -0 : Number(raw);
  const table = name.slice(0, name.indexOf("."));
  const sized = [...h.arrays.values()].find((a) => a.name.startsWith(`${table}.`) && !/\.(bytes|data)$/.test(a.name));
  const rows = sized ? sized.shape[0] ?? 0 : 0;
  const spec = kind === "geometry" ? null : arraySpec(name);
  if (!spec) return { omitted: value, rows };
  const len = rows * spec.width;
  const data = spec.dtype === "F64" ? new Float64Array(len) : spec.dtype === "I32" ? new Int32Array(len) : new Uint8Array(len);
  data.fill(value);
  return { dtype: spec.dtype, shape: spec.width === 1 ? [rows] : [rows, spec.width], data };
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
