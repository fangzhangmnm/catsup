// src/app/document-file.ts —— app 壳里把文件库和文档的口接起来的那一个模块（上岸表第 116 件）。
// created 2026-11-30 by Claude Fable 5.2。user 11-29：「文件库在代码里和元婴有关系 这个需要修，应该由壳来协调」；做法 user 11-30 批。
// 两边互相不认识：文件库（src/catsup-file）只管包和一批普通数据之间来回；文档的口（src/document-model/document）只管建文档、检查点。
// 这里做的事：
//   开一个包 = 叫文件库读 → 用读好的内容建一份试的文档 → 问文档的规矩 → 把毛病对回包里的文件夹 → 人选丢掉哪些 → 建正式的文档。
//   存 = 叫文档的检查点钉一份 → 同一下（没有 await）读文档、交给文件库排成字节 → 字节写成了，回话；没写成，也回话。
//   这里拿着三样文件的东西，文档的口不知道：「约定」（conventions）、「谁写的」（writtenBy）、打开时丢过东西（dropped）。
//   改过没有 = 检查点说改过，或者打开时丢过东西还没存（user 11-30：丢过东西「算」改过、「app记」）。
//   内容的字节怎么建回 blob（blobs）也在这里：文件库交字节，文档的口收 blob。
//   容器转租出去的别的客户（工作台、注册的目录；上岸表第 165 件）只从这里过手：叫的人递「占哪里、是哪个客户」（opts.tenants），
//   打开时每个客户读出来的值原样挂在门上（door.tenants：是谁 → 值），存的时候叫的人把每个客户的值递进 freeze / copy；这里和文件库都不看里面。
//   带着的东西（封着的、不认识的；door.carried 是它的单子）跟着这一份开着的文档走，存的时候原样写回；不挡打开、不算改过。
//   这里没有版本的判断：号对不对得上只在 src/backward-compatibility/。
// 里面的做法从原来文件库的 door.ts、file.ts（2026-11-22 Claude Opus 5.5）搬来；钉出来的 Snapshot 的样子和字节没变。
// 「文档」在这里是一个窄的样子（FileSide：读法、检查点、问规矩），怎么建由调的人递（build）：产品递 documentBuild(选项)，测试可以递自己的。
// 家的三种（库、硬盘上的文件、还没有家）、按部署方式开关、文件模式的界面不在这里：上岸表第 129–137 件（先无地、后接库）。
import { DirectoryClient, TYPES, folderOf, hasType, memorySink, memorySource, readPackage, snapshot, writeZip, zipFiles, type AssetSource, type ContainerTenant, type FileSource, type Json, type MainDoc, type PackageFormat, type PackageRead, type Problem, type ReadAsset, type Snapshot, type ZipCodec } from "../catsup-file/index.ts";
import type { Carried, CarriedEntry, Notice } from "../backward-compatibility/index.ts";
import { isGuid, type AssetDoc, type AssetReader, type RuleProblem } from "../document-model/asset-workpiece/index.ts";
import { RawBytes, type ColumnInit, type WorkpieceBlob } from "../document-model/undo/index.ts";
import { geometryTypeName } from "../document-model/geometry-type/index.ts";
import { GEOMETRY_TYPE_VERSIONS, PROPERTY_VERSIONS } from "./kernel-versions.ts";
import { DocumentLoadError, createDocument, type CheckpointPin, type Document, type DocumentOptions, type LoadedAsset } from "../document-model/document/index.ts";

export { DirectoryClient };
export type { CarriedEntry, ContainerTenant, FileSource, Json, Notice, Problem, Snapshot, ZipCodec };

/** 一份要写的（Snapshot）→ 一个包的字节（zip）。上岸表第 132 件：家要的是字节。 */
export async function packageBytes(snap: Snapshot, codec: ZipCodec): Promise<Uint8Array> {
  const sink = memorySink();
  await writeZip(await snap.files(), sink, codec);
  return sink.bytes();
}
/** 一个包的字节（zip）→ 包里的文件。不是 zip = rejected。 */
export function packageSource(bytes: Uint8Array, codec: ZipCodec): Promise<FileSource> { return zipFiles(memorySource(bytes), codec); }

/** 这个模块向「文档」要的三样：读法、检查点、问规矩。Document 满足它。 */
export interface FileSide {
  readonly reader: AssetReader;
  readonly checkpoint: Document["checkpoint"];
  checkRules(): readonly RuleProblem[];
}
/** 照一批读好的内容建一份（空的 = 新的）。有一样放不进去 = 抛 DocumentLoadError。 */
export type Build<D extends FileSide> = (contents: readonly LoadedAsset[]) => D;
/** 格式名 → 怎么从字节建回一个 blob。没登记的格式 = new RawBytes(bytes, format)。建出来的 blob 的 format 不等于这个格式名 = 抛。 */
export type BlobFactories = Readonly<Record<string, (bytes: Uint8Array) => WorkpieceBlob>>;
export interface DocumentFileOptions<D extends FileSide> {
  readonly build: Build<D>;
  readonly blobs?: BlobFactories;
  /** 容器除了三维内核之外还转租给谁（工作台、注册的目录……）：占哪个目录、是哪个客户。这里不看里面、不认识是谁。 */
  readonly tenants?: readonly ContainerTenant[];
}
/** 存、导出的时候顺手带上的：容器转租出去的别的客户的值（是谁 → 值，可以是还没到的）。没给的客户 = 不写。 */
export type TenantValues = Readonly<Record<string, unknown>>;

/** 产品用的 build：照选项建 Document。建之前把两张表对一遍：元婴的类型名单里的每一种，文件库都得知道在包里怎么放，
 *  而且两边说的「能不能带表」「能不能带内容」一样（上岸表第 117 件：元婴收得下的，文件库都存得出去）。对不上 = 当场抛。 */
export function documentBuild(opts: DocumentOptions): Build<Document> {
  const types = opts?.types !== null && typeof opts?.types === "object" ? opts.types : {};
  const missing = Object.keys(types).filter((t) => !hasType(t));
  if (missing.length) throw new Error(`document-file: the file library has no layout for the asset types ${missing.join(", ")} (it has ${Object.keys(TYPES).join(", ")})`);
  for (const t of Object.keys(types)) {
    const file = { tables: TYPES[t].geometry, blob: TYPES[t].content !== null };
    for (const k of ["tables", "blob"] as const) if (types[t]?.[k] !== file[k]) throw new Error(`document-file: asset type ${t}: the document says it ${types[t]?.[k] ? "carries" : "does not carry"} ${k === "tables" ? "tables" : "a blob"}, the file library says the opposite`);
  }
  return (contents) => createDocument(opts, contents);
}

export class OpenRefusedError extends Error {
  readonly problems: readonly Problem[];
  constructor(problems: readonly Problem[]) {
    super(`refused to open: ${problems.map((p) => `${p.at}: ${p.reason}`).join("; ")}`);
    this.name = "OpenRefusedError";
    this.problems = Object.freeze(problems.map((p) => Object.freeze({ at: p.at, reason: p.reason })));
  }
}
/** 一处和上次存的不一样：at = 包里的路径；dropped = 打开时丢掉的（guid 是 null）。 */
export interface Difference { readonly at: string; readonly guid: string | null; readonly how: "added" | "changed" | "removed" | "dropped" }
/** 进门检查的结果。读只读这一遍。 */
export interface PackageDoor<D extends FileSide> {
  /** 不开的。 */
  readonly blocking: readonly Problem[];
  /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
  readonly droppable: readonly Problem[];
  /** 整份不开：起头的那一格（是谁、在哪、为什么；oldContract = 清单里是以前那个整数的契约号）。开得了 = null。 */
  readonly refused: PackageRead["refused"];
  /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、封着的不在里面）。里面是什么这里不看。 */
  readonly tenants: ReadonlyMap<string, unknown>;
  /** 带着的东西的单子（封着的、不认识的；是什么、多大）。不挡打开、不用人选；存的时候原样写回。 */
  readonly carried: readonly CarriedEntry[];
  /** 要对人说一句的事（文件比程序新、有封着带走的）。 */
  readonly notices: readonly Notice[];
  /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个门只能成功打开一次。 */
  open(drop?: readonly string[]): DocumentFile<D>;
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isPlain = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);
function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === "object") { for (const x of Object.values(v as object)) deepFreeze(x); Object.freeze(v); }
  return v;
}
/** 包的样子：什么算 GUID 问元婴；每种 property、几何类型现在的号 = src/app/kernel-versions.ts；容器还转租给谁 = 叫的人递的。 */
const formatOf = (tenants: readonly ContainerTenant[] = []): PackageFormat => ({ isGuid, properties: PROPERTY_VERSIONS, geometryTypes: GEOMETRY_TYPE_VERSIONS, tenants });
function checkOptions<D extends FileSide>(o: DocumentFileOptions<D>, who: string): void {
  if (!o || typeof o !== "object" || typeof o.build !== "function") throw new Error(`${who}: opts is { build, blobs?, tenants? }`);
  if (o.blobs !== undefined && (o.blobs === null || typeof o.blobs !== "object" || Object.values(o.blobs).some((f) => typeof f !== "function"))) throw new Error(`${who}: opts.blobs is { <format>: (bytes) => blob }`);
}
/** 内容文件的字节 → blob（照工厂；没登记 = RawBytes）。格式名对不上 = 抛。 */
function makeBlob(blobs: BlobFactories | undefined, format: string, bytes: Uint8Array): WorkpieceBlob {
  const f = blobs && Object.prototype.hasOwnProperty.call(blobs, format) ? blobs[format] : null;
  const b = f ? f(bytes) : new RawBytes(bytes, format);
  if (!b || b.format !== format) throw new Error(`document-file: the blob made for format ${JSON.stringify(format)} says its format is ${JSON.stringify(b?.format)}`);
  return b;
}
/** 文件库读出来的一样东西 → 文档的口收的样子。两边的形状在这里对上：列的声明里各栏许哪几个词，元婴放进去的时候查。
 *  trial = 进门时试的那一份：内容一律放 RawBytes（不叫工厂，免得建一个用完就扔的画）。 */
function toLoaded(a: ReadAsset, blobs: BlobFactories | undefined, trial: boolean): LoadedAsset {
  return {
    guid: a.guid, doc: a.doc as AssetDoc,
    domains: a.domains as unknown as LoadedAsset["domains"] satisfies ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>,
    notes: a.notes,
    blob: a.content ? (trial ? new RawBytes(a.content.bytes, a.content.format) : makeBlob(blobs, a.content.format, a.content.bytes)) : null,
  };
}
/** 文档的读法 → 文件库写的时候要的读法。 */
export function sourceOf(r: AssetReader): AssetSource {
  return {
    doc: (g) => r.find(g, []) as MainDoc | undefined,
    domains: (g) => r.domains(g),
    table: (g, domain) => r.table(g, domain),
    tableNotes: (g) => r.tableNotes(g),
    geometryType: (g) => geometryTypeName(r, g),
    content: (g) => r.blob(g),
  };
}

/** 新建一份空的。conventions、writtenBy 都要给（这里不替人定默认）。 */
export function newDocumentFile<D extends FileSide>(opts: DocumentFileOptions<D>, manifest: { readonly conventions: Json; readonly writtenBy: string }): DocumentFile<D> {
  checkOptions(opts, "newDocumentFile");
  if (!manifest || typeof manifest !== "object") throw new Error("newDocumentFile: manifest is { conventions, writtenBy }");
  if (!isPlain(manifest.conventions)) throw new Error("newDocumentFile: conventions is a JSON object");
  if (typeof manifest.writtenBy !== "string") throw new Error("newDocumentFile: writtenBy is a string");
  return new DocumentFile(opts.build([]), manifest, formatOf(opts.tenants));
}

/** 进门检查：读一个包，交回不开的、丢掉就能开的、和打开的口。读盘本身失败 = rejected。 */
export async function inspectPackage<D extends FileSide>(source: FileSource, opts: DocumentFileOptions<D>): Promise<PackageDoor<D>> {
  checkOptions(opts, "inspectPackage");
  opts.build([]);   // 建文档的选项不对 = 当场抛（还没读）
  const format = formatOf(opts.tenants);
  const read = await readPackage(source, format);
  const blocking: Problem[] = [...read.blocking], droppable: Problem[] = [];
  const usable = [...read.assets];
  const folderOfGuid = new Map(usable.map((a) => [a.guid, a.folder]));
  // 规矩：拿读得懂的那些建一份试的文档，从头查。放不进去的（读的时候没查到、元婴放的时候拒的）照那个文件夹丢得掉报，再试
  let trial: D;
  for (;;) {
    try { trial = opts.build(usable.map((a) => toLoaded(a, opts.blobs, true))); break; }
    catch (e) {
      const i = e instanceof DocumentLoadError ? usable.findIndex((a) => a.guid === e.guid) : -1;
      if (i < 0) throw e;
      const cause = (e as DocumentLoadError).cause;
      droppable.push({ at: usable[i].folder, reason: `load: ${cause instanceof Error ? cause.message : String(cause)}` });
      usable.splice(i, 1);
    }
  }
  for (const p of trial.checkRules()) {
    if (p.guid === null) blocking.push({ at: "workpiece/", reason: `${p.rule}: ${p.detail}` });
    else droppable.push({ at: folderOfGuid.get(p.guid) ?? "workpiece/", reason: `${p.rule}: ${p.detail}` });
  }
  const sortP = (ps: Problem[]) => Object.freeze(ps.sort((a, b) => byStr(a.at, b.at) || byStr(a.reason, b.reason)).map((p) => Object.freeze(p)));
  const B = sortP(blocking), D = sortP(droppable);
  let opened = false;
  return Object.freeze({
    blocking: B, droppable: D, refused: read.refused, tenants: read.tenants, carried: read.carriedList, notices: read.notices,
    open: (drop: readonly string[] = []): DocumentFile<D> => {
      if (opened) throw new Error("door: already opened once");
      if (!Array.isArray(drop) || drop.some((d) => typeof d !== "string")) throw new Error("door.open: drop is a list of paths");
      const want = new Set(drop), ats = new Set(D.map((p) => p.at));
      const unsolved = [...B, ...D.filter((p) => !want.has(p.at))];
      const stray = [...want].filter((d) => !ats.has(d)).map((d) => ({ at: d, reason: "in drop but not a droppable problem" }));
      if (unsolved.length || stray.length) throw new OpenRefusedError([...unsolved, ...stray]);
      const doc = opts.build(usable.filter((a) => !want.has(a.folder)).map((a) => toLoaded(a, opts.blobs, false)));
      const ps = doc.checkRules();
      if (ps.length) throw new OpenRefusedError(ps.map((p) => ({ at: p.guid === null ? "workpiece/" : folderOfGuid.get(p.guid) ?? "workpiece/", reason: `${p.rule}: ${p.detail}` })));
      opened = true;
      const kept = usable.filter((a) => !want.has(a.folder));
      return new DocumentFile(doc, read.manifest!, format, { dropped: [...want].sort(byStr), carried: read.carried, rows: new Map(kept.filter((a) => a.rows.size > 0).map((a) => [a.guid, a.rows])) });
    },
  });
}

/** 钉的那一下顺带记下的（只在这个文件里）。 */
const META = new WeakMap<Snapshot, { readonly pin: CheckpointPin; readonly writtenBy: string }>();

/** 一份开着的文档和它那个包的关系：约定、谁写的、改没改过、钉一份要写的、写成之后回话。 */
export class DocumentFile<D extends FileSide> {
  readonly document: D;
  readonly #conventions: Json;
  #writtenBy: string;
  /** 打开时人选了丢掉的路径（过不了元婴的规矩的那几样东西）：还没存过一次 = 包里还留着它们，所以算改过。 */
  #dropped: readonly string[];
  /** 包的样子（什么算 GUID、容器还转租给谁）：读和写用同一份。 */
  readonly #format: PackageFormat;
  /** 打开时带着的东西（封着的、不认识的）：不算改过；每次存原样写回。新建的 = 没有。 */
  readonly #carried: Carried | undefined;
  /** 打开时名单上没有的 property 在文件小表里的那一行（GUID → property 名 → 原样的字符串）：存的时候原样递回去。 */
  readonly #rows: ReadonlyMap<string, ReadonlyMap<string, string>>;
  #pending: Snapshot | null = null;

  /** 这个文件里用（newDocumentFile / inspectPackage 造）；测试也直接造。 */
  constructor(document: D, manifest: { readonly conventions: Json; readonly writtenBy: string }, format: PackageFormat = formatOf(),
    opened: { readonly dropped?: readonly string[]; readonly carried?: Carried; readonly rows?: ReadonlyMap<string, ReadonlyMap<string, string>> } = {}) {
    this.document = document;
    this.#conventions = deepFreeze(JSON.parse(JSON.stringify(manifest.conventions)) as Json);
    this.#writtenBy = manifest.writtenBy;
    this.#format = format;
    this.#dropped = Object.freeze((opened.dropped ?? []).slice());
    this.#carried = opened.carried;
    this.#rows = opened.rows ?? new Map();
  }

  get conventions(): Json { return this.#conventions; }
  get writtenBy(): string { return this.#writtenBy; }
  /** 改过没有 = 检查点说改过，或者打开时丢过东西还没存。 */
  get dirty(): boolean { return this.document.checkpoint.dirty || this.#dropped.length > 0; }
  get pending(): Snapshot | null { return this.#pending; }

  differences(): readonly Difference[] {
    const out: Difference[] = this.document.checkpoint.differences().map((d) => ({ at: folderOf(d.type, d.guid), guid: d.guid, how: d.how }));
    for (const p of this.#dropped) out.push({ at: p, guid: null, how: "dropped" });
    return Object.freeze(out.sort((a, b) => byStr(a.at, b.at) || byStr(a.how, b.how)).map((x) => Object.freeze(x)));
  }

  /** 钉一份要写的（整个包）。tenants = 容器转租出去的别的客户的值（是谁 → 值），顺手带上；没给的客户 = 不写。带着的东西原样写回。
   *  一步开着、上一份还没回话 = 抛；有一样写不出来 = 抛 CannotWriteError；抛了 = 什么都没钉。 */
  freeze(opts: { readonly writtenBy?: string; readonly tenants?: TenantValues } = {}): Snapshot {
    if (!opts || typeof opts !== "object") throw new Error("freeze: opts is { writtenBy?, tenants? }");
    if (opts.writtenBy !== undefined && typeof opts.writtenBy !== "string") throw new Error("freeze: writtenBy is a string");
    const cp = this.document.checkpoint;
    const pin = cp.pin();
    // 从这里到 snapshot 交回之间没有 await：读到的就是钉的那一刻的样子
    try {
      const writtenBy = opts.writtenBy ?? this.#writtenBy;
      const snap = this.#snapshot(writtenBy, opts.tenants);
      META.set(snap, { pin, writtenBy });
      this.#pending = snap;
      return snap;
    } catch (e) { cp.discard(pin); throw e; }
  }

  /** 整份照现在的样子排一份（导出一份副本用）：不钉、不动检查点、不影响改没改过。一步开着 = 读到的是那一步当中的样子，叫的人先看 gestureOpen。 */
  copy(opts: { readonly writtenBy?: string; readonly tenants?: TenantValues } = {}): Snapshot {
    return this.#snapshot(opts.writtenBy ?? this.#writtenBy, opts.tenants);
  }

  #snapshot(writtenBy: string, tenants: TenantValues | undefined): Snapshot {
    const r = this.document.reader;
    return snapshot(sourceOf(r), this.#format, { write: [...r.guids()], manifest: { conventions: this.#conventions, writtenBy }, rows: (g) => this.#rows.get(g), tenants, carried: this.#carried });
  }

  /** 回话：写成了。检查点挪到钉的那一刻；打开时丢过的那几样从此不算。 */
  confirm(snapshot: Snapshot): void {
    if (snapshot !== this.#pending || this.#pending === null) throw new Error("confirm: that is not the pending snapshot");
    const m = META.get(snapshot)!;
    this.document.checkpoint.confirm(m.pin);
    this.#dropped = Object.freeze([]);
    this.#writtenBy = m.writtenBy;
    this.#pending = null;
  }

  /** 回话：没写成。什么都不动。 */
  discard(snapshot: Snapshot): void {
    if (snapshot !== this.#pending || this.#pending === null) throw new Error("discard: that is not the pending snapshot");
    this.document.checkpoint.discard(META.get(snapshot)!.pin);
    this.#pending = null;
  }
}
