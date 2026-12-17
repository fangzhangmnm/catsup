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
//   版本不对拒读的东西、不认识的东西（上岸表第 171 件，user 2026-12-04）：作品里整样拒读的东西、拒读的 property 在这里翻成元婴里的样子放进文档
//   （工件的 _not_read：它占着它的 GUID / 那个 property 名，读不了、写不了，抄删撤销跟着走），存的时候从文档里取回来原样写回；
//   别的（没人认领的路径、清单里不认识的键……；door.carried 是它的单子）跟着这一份开着的文档走，存的时候原样写回。都不挡打开、不算改过。
//   坏了的（号对得上、内容读不懂）不带着：作品里的 = 丢掉就能开的（door.droppable，和过不了规矩的一样问人）；别的客户里的（工作台的一个模块）
//   = door.damagedElsewhere，说一句，存的时候换成这一版的。
//   每个有定义的 property、每种几何类型现在的号 = 文档的口收的那张表（document.definitions），从这里递给文件库。
//   号只在文件里（2026-12-04 夜；user：property 的值是字典，号住在值里）：文件库读的时候把每个有定义的 property 的值里的 "_version" 取走，
//   存的时候盖上；文档里的值不带号。拒读的 property 的值原样（号在它里面）放进 _not_read。
//   这里没有版本的判断：号对不对得上只在 src/backward-compatibility/。
//   带着的单子（文件协议收尾工单第 5 刀，2026-12-04）：DocumentFile.carried() 现算一张，三个来处——元婴里的（整样拒读的东西、拒读的 property）、
//   列的声明里的（不认识的种类的列、声明里带着的键）、这里带着的（上面「别的」那些）。每一行写着怎么清：
//     元婴里的、不认识的种类的列 = 一串命令（叫的人照平常跑成一步，进撤销）；
//     这里带着的 = clearCarried(id)：从这一刻起存的时候不再写回，所以算改过；存成之前 restoreCarried(id) 放得回去，存成之后就没了（不进撤销历史：它们不在元婴里）；
//     列的声明里带着的键 = 这一版清不了（没有改一列的声明的口）。
// 里面的做法从原来文件库的 door.ts、file.ts（2026-11-22 Claude Opus 5.5）搬来；钉出来的 Snapshot 的样子和字节没变。
// 「文档」在这里是一个窄的样子（FileSide：读法、检查点、问规矩），怎么建由调的人递（build）：产品递 documentBuild(选项)，测试可以递自己的。
// 家的三种（库、硬盘上的文件、还没有家）、按部署方式开关、文件模式的界面不在这里：上岸表第 129–137 件（先无地、后接库）。
import { DirectoryClient, KERNEL, TYPES, blobSource, folderOf, hasType, memorySink, memorySource, readPackage, readThumbnail, snapshot, writeZip, zipFiles, type AssetSource, type ContainerTenant, type FileSource, type Files, type Json, type MainDoc, type NotReadAsset, type PackageFormat, type PackageRead, type Problem, type ReadAsset, type Snapshot, type Thumbnail, type ZipCodec } from "../../catsup-file/index.ts";
import { listCarried, withoutCarried, type Carried, type CarriedEntry, type Conversion, type Notice } from "../../backward-compatibility/index.ts";
import { isGuid, notReadOf, type AssetDoc, type AssetReader, type NotRead, type RuleProblem } from "../../document-model/asset-workpiece/index.ts";
import { RawBytes, type ColumnInit, type WorkpieceBlob } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../api/index.ts";
import { GEOMETRY_TYPE_KEY, geometryTypeNameIn } from "../../document-model/geometry-type/index.ts";
import { DocumentLoadError, createDocument, type CheckpointPin, type Definitions, type Document, type DocumentOptions, type DoorNote, type LoadedAsset } from "../../document-model/document/index.ts";

export { DirectoryClient };
export type { CarriedEntry, Conversion, ContainerTenant, FileSource, Json, Notice, Problem, Snapshot, Thumbnail, ZipCodec };

/** 一份要写的（Snapshot）→ 一个包的字节（zip）。上岸表第 132 件：家要的是字节。 */
export async function packageBytes(snap: Snapshot, codec: ZipCodec): Promise<Uint8Array> {
  const sink = memorySink();
  await writeZip(await snap.files(), sink, codec);
  return sink.bytes();
}
/** 一个包（整份，Blob）里的缩略图：只读 zip 的目录、清单和那一张图（图库的卡片用；上岸表第 140 件）。不是 zip、没有缩略图 = null。 */
export async function packageThumbnailOf(blob: Blob, codec: ZipCodec): Promise<Thumbnail | null> {
  let files: FileSource;
  try { files = await zipFiles(blobSource(blob), codec); } catch { return null; }
  return readThumbnail(files);
}
/** 一个包的字节（zip）→ 包里的文件。不是 zip = rejected。 */
export function packageSource(bytes: Uint8Array, codec: ZipCodec): Promise<FileSource> { return zipFiles(memorySource(bytes), codec); }

/** 这个模块向「文档」要的四样：读法、各家交的定义的表、检查点、问规矩。Document 满足它。 */
export interface FileSide {
  readonly reader: AssetReader;
  /** 每个有定义的 property、每种登记过的几何类型现在的号（文档的口从各家的登记单收的）。 */
  readonly definitions: Definitions;
  readonly checkpoint: Document["checkpoint"];
  checkRules(): readonly RuleProblem[];
  /** 读好的内容进门时元婴说的事（列的继承规则照默认补上了、列的声明里带着不认识的东西）。不给 = 没有。 */
  readonly doorNotes?: readonly DoorNote[];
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
/** 存、导出时交给 freeze / copy 的：顺手带上的客户的值、包里的缩略图（上岸表第 140 件；不给 = 包里没有缩略图）。 */
export interface WriteExtras { readonly writtenBy?: string; readonly tenants?: TenantValues; readonly thumbnail?: Thumbnail | null }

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
  /** 有要转的旧 major、还没有人同意：要转的每一处。不是空的 = 什么都没读，这扇门打不开（blocking 里也有）；问过人、同意了 = 带着 consented 再叫一次 inspectPackage。 */
  readonly needsConsent: readonly Conversion[];
  /** 人同意了、这一次做了的转换。只在内存里：打开之后不算改过，存的时候照现在的样子写。 */
  readonly converted: readonly Conversion[];
  /** 不开的。 */
  readonly blocking: readonly Problem[];
  /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
  readonly droppable: readonly Problem[];
  /** 整份不开：起头的那一格（是谁、在哪、为什么；oldContract = 清单里是以前那个整数的契约号）。开得了 = null。 */
  readonly cannotOpen: PackageRead["cannotOpen"];
  /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、没读的不在里面）。里面是什么这里不看。 */
  readonly tenants: ReadonlyMap<string, unknown>;
  /** 带着的东西的单子（版本不对拒读的、不认识的；是什么、多大）。不挡打开、不用人选；存的时候原样写回。
   *  放进文档里的那些（整样拒读的东西、拒读的 property）也在这张单子上。 */
  readonly carried: readonly CarriedEntry[];
  /** 要对人说一句的事（文件比程序新、有版本不对拒读的）。 */
  readonly notices: readonly Notice[];
  /** 列进门时元婴说的事（文件协议收尾，2026-12-04）：没写继承规则的列照默认补上了、继承规则不认识、列的种类不认识、声明里带着不认识的键。
   *  at = 那样东西在包里的文件夹。不挡打开、不用人选；补上的下次存的时候写进文件，带着的原样写回。 */
  readonly columnNotes: readonly (DoorNote & { readonly at: string })[];
  /** 作品外面坏了的（号对得上、内容读不懂；工作台的一个模块、一个配置组）：at 是包里的路径。没读、没带着，存的时候换成这一版的。 */
  readonly damagedElsewhere: readonly Problem[];
  /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个门只能成功打开一次。 */
  open(drop?: readonly string[]): DocumentFile<D>;
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isPlain = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);
function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === "object") { for (const x of Object.values(v as object)) deepFreeze(x); Object.freeze(v); }
  return v;
}
/** 包的样子：什么算 GUID 问元婴；每个有定义的 property、每种几何类型现在的号 = 文档的口收的那张表；容器还转租给谁 = 叫的人递的。
 *  说几何是哪一种的那个 property = 几何类型那一层的 geometry_type 和它的读法（各家没有交它的定义 = 不给：都照 unknown_type）。 */
const formatOf = (definitions: Definitions, tenants: readonly ContainerTenant[] = []): PackageFormat => ({
  isGuid, properties: definitions.properties, geometryTypes: definitions.geometryTypes, tenants,
  ...(Object.prototype.hasOwnProperty.call(definitions.properties, GEOMETRY_TYPE_KEY) ? { geometryTypeProperty: { name: GEOMETRY_TYPE_KEY, nameIn: geometryTypeNameIn } } : {}),
});

/** 整样拒读的一样东西的那包字节在元婴里的样子：它那个文件夹里的文件，原样。元婴不看里面；只有这个模块放进去、取出来。 */
export class NotReadFiles {
  readonly format = "not-read";
  readonly inside = null;
  readonly files: Files;
  constructor(files: Files) { this.files = files; }
  toBytes(): Promise<Uint8Array> { return Promise.reject(new Error("not-read content is written back as the files it came as, not as one blob")); }
  memoryBytes(): number { let n = 0; for (const b of this.files.values()) n += b.byteLength; return n; }
  release(): void { /* 字节由垃圾回收收 */ }
  /** 同一份（永远不变，两边共用也互不影响）。 */
  clone(): NotReadFiles { return new NotReadFiles(this.files); }
}
/** 版本不对拒读的一个 property 放进元婴的那包不看的 JSON：原样的值（它的号在它里面）、为什么没读。 */
interface NotReadPayload { readonly value: Json; readonly why: string }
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
  let doc = a.doc as AssetDoc;
  if (a.notRead.length) {
    // 版本不对拒读的 property：放进保留的键 _not_read（它占着这个名字），不放在读得到的 property 里
    const { _type, _etag, _timestamp, ...rest } = a.doc;
    const properties = Object.fromEntries(a.notRead.map((p) => [p.name, { value: p.value, why: p.why } satisfies NotReadPayload]));
    doc = { _type, _etag, _timestamp, _not_read: { properties } satisfies NotRead, ...rest } as unknown as AssetDoc;
  }
  return {
    guid: a.guid, doc,
    domains: a.domains as unknown as LoadedAsset["domains"] satisfies ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>,
    notes: a.notes,
    blob: a.content ? (trial ? new RawBytes(a.content.bytes, a.content.format) : makeBlob(blobs, a.content.format, a.content.bytes)) : null,
  };
}
/** 整样拒读的一样东西 → 文档的口收的样子：只有类型的名字和 _not_read；它那包字节放在 blob 的位置上。 */
function notReadLoaded(a: NotReadAsset): LoadedAsset {
  return { guid: a.guid, doc: { _type: a.type, _etag: null, _timestamp: null, _not_read: { asset: { why: a.why, ...(a.detail !== undefined ? { detail: a.detail } : {}) } } } as unknown as AssetDoc, domains: new Map(), notes: null, blob: new NotReadFiles(a.files) };
}
/** 文档的读法 → 文件库写的时候要的读法。版本不对拒读的东西从元婴里取回来，原样交给文件库。 */
export function sourceOf(r: AssetReader): AssetSource {
  return {
    doc: (g) => {
      const d = r.find(g, []) as (MainDoc & { readonly _not_read?: NotRead }) | undefined;
      if (d === undefined || d._not_read === undefined) return d;
      const { _not_read: _n, ...rest } = d;
      return rest as MainDoc;
    },
    notReadAsset: (g) => {
      if (notReadOf(r, g)?.asset === undefined) return undefined;
      const b = r.blob(g);
      if (!(b instanceof NotReadFiles)) throw new Error(`document-file: ${g} is not read as a whole but its files are not where they were put`);
      return { type: (r.find(g, ["_type"]) as string), files: b.files };
    },
    notReadProperties: (g) => Object.entries(notReadOf(r, g)?.properties ?? {}).map(([name, p]) => ({ name, value: (p as unknown as NotReadPayload).value })),
    domains: (g) => r.domains(g),
    table: (g, domain) => r.table(g, domain),
    tableNotes: (g) => r.tableNotes(g),
    content: (g) => r.blob(g),
  };
}

/** 新建一份空的。conventions、writtenBy 都要给（这里不替人定默认）。 */
export function newDocumentFile<D extends FileSide>(opts: DocumentFileOptions<D>, manifest: { readonly conventions: Json; readonly writtenBy: string }): DocumentFile<D> {
  checkOptions(opts, "newDocumentFile");
  if (!manifest || typeof manifest !== "object") throw new Error("newDocumentFile: manifest is { conventions, writtenBy }");
  if (!isPlain(manifest.conventions)) throw new Error("newDocumentFile: conventions is a JSON object");
  if (typeof manifest.writtenBy !== "string") throw new Error("newDocumentFile: writtenBy is a string");
  return new DocumentFile(opts.build([]), manifest, opts.tenants);
}

/** 进门检查：读一个包，交回不开的、丢掉就能开的、和打开的口。读盘本身失败 = rejected。consented = 人同意了做「读旧 major」的转换（不给 = 没问过，有要转的就交 needsConsent）。 */
export async function inspectPackage<D extends FileSide>(source: FileSource, opts: DocumentFileOptions<D>, o: { readonly consented?: boolean } = {}): Promise<PackageDoor<D>> {
  checkOptions(opts, "inspectPackage");
  const empty = opts.build([]);   // 建文档的选项不对 = 当场抛（还没读）；各家交的定义的表也从这一份拿
  const read = await readPackage(source, formatOf(empty.definitions, opts.tenants), o);
  // 坏了的：作品里的 = 丢掉就能开的（问人）；别的客户里的 = 说一句，存的时候换成这一版的
  const blocking: Problem[] = [...read.blocking], droppable: Problem[] = read.damaged.filter((p) => p.at.startsWith(KERNEL.place)), elsewhere = read.damaged.filter((p) => !p.at.startsWith(KERNEL.place));
  const usable = [...read.assets], notRead = [...read.notReadAssets];
  const folderOfGuid = new Map([...usable, ...notRead].map((a) => [a.guid, a.folder]));
  /** 建一份文档用的内容：读得懂的东西，加上整样拒读的东西（它们占着 GUID，指着它们的引用指得到）。 */
  const contents = (trial: boolean, keep: (folder: string) => boolean = () => true): LoadedAsset[] =>
    [...usable.filter((a) => keep(a.folder)).map((a) => toLoaded(a, opts.blobs, trial)), ...notRead.filter((a) => keep(a.folder)).map(notReadLoaded)];
  // 规矩：拿读得懂的那些建一份试的文档，从头查。放不进去的（读的时候没查到、元婴放的时候拒的）照那个文件夹丢得掉报，再试
  let trial: D;
  for (;;) {
    try { trial = opts.build(contents(true)); break; }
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
  // 带着的东西的单子：读这一份的人带着的，加上放进文档里的（整样拒读的东西、拒读的 property）
  const place = (folder: string): { where: string[]; name: string } => { const rest = folder.slice(KERNEL.place.length); return { where: [KERNEL.place], name: rest }; };
  const carriedList: CarriedEntry[] = [
    ...read.carriedList,
    ...notRead.map((a): CarriedEntry => ({ ...place(a.folder), kind: "tenant", who: a.type, version: null, why: a.why, bytes: new NotReadFiles(a.files).memoryBytes() })),
    ...usable.flatMap((a) => a.notRead.map((p): CarriedEntry => ({ where: [KERNEL.place, a.folder.slice(KERNEL.place.length)], kind: "tenant", name: p.name, who: p.name, version: null, why: p.why as CarriedEntry["why"], bytes: new TextEncoder().encode(JSON.stringify(p.value) ?? "").length }))),
  ];
  let opened = false;
  return Object.freeze({
    needsConsent: read.needsConsent, converted: read.converted, blocking: B, droppable: D, cannotOpen: read.cannotOpen, tenants: read.tenants, carried: carriedList, notices: read.notices, damagedElsewhere: sortP(elsewhere),
    columnNotes: Object.freeze((trial.doorNotes ?? []).map((n) => Object.freeze({ ...n, at: folderOfGuid.get(n.guid) ?? KERNEL.place }))),
    open: (drop: readonly string[] = []): DocumentFile<D> => {
      if (opened) throw new Error("door: already opened once");
      if (!Array.isArray(drop) || drop.some((d) => typeof d !== "string")) throw new Error("door.open: drop is a list of paths");
      const want = new Set(drop), ats = new Set(D.map((p) => p.at));
      const unsolved = [...B, ...D.filter((p) => !want.has(p.at))];
      const stray = [...want].filter((d) => !ats.has(d)).map((d) => ({ at: d, reason: "in drop but not a droppable problem" }));
      if (unsolved.length || stray.length) throw new OpenRefusedError([...unsolved, ...stray]);
      const doc = opts.build(contents(false, (folder) => !want.has(folder)));
      const ps = doc.checkRules();
      if (ps.length) throw new OpenRefusedError(ps.map((p) => ({ at: p.guid === null ? "workpiece/" : folderOfGuid.get(p.guid) ?? "workpiece/", reason: `${p.rule}: ${p.detail}` })));
      opened = true;
      return new DocumentFile(doc, read.manifest!, opts.tenants, { dropped: [...want].sort(byStr), carried: read.carried });
    },
  });
}

/** 钉的那一下顺带记下的（只在这个文件里）。cleared = 那一刻人清掉了、这一份里没写回的带着的东西。 */
const META = new WeakMap<Snapshot, { readonly pin: CheckpointPin; readonly writtenBy: string; readonly cleared: readonly string[] }>();

/** 带着的单子上的一行（DocumentFile.carried() 现算的）。 */
export interface CarriedItem {
  /** 这一行的身份（这一份开着的文档里不重）。 */
  readonly id: string;
  /** 在哪：从包的最外面一路进来经过的每一格。 */
  readonly where: readonly string[];
  /** 这一格 / 这个字段 / 这个 property / 这一列的名字。 */
  readonly name: string;
  /** 是哪一种：整样拒读的东西、拒读的 property、不认识的种类的列、列的声明里带着的键、读这一份的人带着的一格（tenant）或者一个字段（field）。 */
  readonly kind: "not-read-asset" | "not-read-property" | "column-type" | "column-keys" | "tenant" | "field";
  /** 为什么没读（列的两种 = null）。 */
  readonly why: CarriedEntry["why"] | null;
  /** column-type = 文件里写的那个种类的词；column-keys = 带着的键的名字。 */
  readonly detail?: string;
  readonly bytes: number;
  /** 人清掉了、还没存（只有 tenant / field 会是 true：别的清了就不在单子上了）。 */
  readonly cleared: boolean;
  /** 怎么清：一串命令 = 跑成一步；"on-save" = clearCarried / restoreCarried；null = 这一版清不了。 */
  readonly clean: readonly ApiCall[] | "on-save" | null;
}
const STORE_BYTES: Readonly<Record<string, number>> = { f64: 8, i32: 4, u8: 1, bool: 1 };
const jsonBytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v) ?? "").length;
const pickId = (e: Pick<CarriedEntry, "where" | "kind" | "name">): string => JSON.stringify(["file", e.where, e.kind, e.name]);

/** 一份开着的文档和它那个包的关系：约定、谁写的、改没改过、钉一份要写的、写成之后回话。 */
export class DocumentFile<D extends FileSide> {
  readonly document: D;
  readonly #conventions: Json;
  #writtenBy: string;
  /** 打开时人选了丢掉的路径（过不了元婴的规矩的那几样东西）：还没存过一次 = 包里还留着它们，所以算改过。 */
  #dropped: readonly string[];
  /** 包的样子（什么算 GUID、容器还转租给谁）：读和写用同一份。 */
  readonly #format: PackageFormat;
  /** 打开时带着的东西（读这一份的人带着的那些；放进元婴的不在这里）：不算改过；每次存原样写回。新建的 = 没有。 */
  #carried: Carried | undefined;
  /** 人清掉了、还没存成的带着的东西（单子上那一行的 id）：存的时候不写回；存成了才真的从 #carried 里拿掉。 */
  readonly #cleared = new Set<string>();
  #pending: Snapshot | null = null;

  /** 这个文件里用（newDocumentFile / inspectPackage 造）；测试也直接造。 */
  constructor(document: D, manifest: { readonly conventions: Json; readonly writtenBy: string }, tenants: readonly ContainerTenant[] = [],
    opened: { readonly dropped?: readonly string[]; readonly carried?: Carried } = {}) {
    this.document = document;
    this.#conventions = deepFreeze(JSON.parse(JSON.stringify(manifest.conventions)) as Json);
    this.#writtenBy = manifest.writtenBy;
    this.#format = formatOf(document.definitions, tenants);
    this.#dropped = Object.freeze((opened.dropped ?? []).slice());
    this.#carried = opened.carried;
  }

  get conventions(): Json { return this.#conventions; }
  get writtenBy(): string { return this.#writtenBy; }
  /** 改过没有 = 检查点说改过，或者打开时丢过东西还没存，或者清掉了带着的东西还没存。 */
  get dirty(): boolean { return this.document.checkpoint.dirty || this.#dropped.length > 0 || this.#cleared.size > 0; }
  get pending(): Snapshot | null { return this.#pending; }

  differences(): readonly Difference[] {
    const out: Difference[] = this.document.checkpoint.differences().map((d) => ({ at: folderOf(d.type, d.guid), guid: d.guid, how: d.how }));
    for (const p of this.#dropped) out.push({ at: p, guid: null, how: "dropped" });
    for (const e of this.#clearedEntries(this.#cleared)) out.push({ at: [...e.where, e.name].join(""), guid: null, how: "dropped" });
    return Object.freeze(out.sort((a, b) => byStr(a.at, b.at) || byStr(a.how, b.how)).map((x) => Object.freeze(x)));
  }

  /** 钉一份要写的（整个包）。tenants = 容器转租出去的别的客户的值（是谁 → 值），顺手带上；没给的客户 = 不写。带着的东西原样写回。
   *  一步开着、上一份还没回话 = 抛；有一样写不出来 = 抛 CannotWriteError；抛了 = 什么都没钉。 */
  freeze(opts: WriteExtras = {}): Snapshot {
    if (!opts || typeof opts !== "object") throw new Error("freeze: opts is { writtenBy?, tenants?, thumbnail? }");
    if (opts.writtenBy !== undefined && typeof opts.writtenBy !== "string") throw new Error("freeze: writtenBy is a string");
    const cp = this.document.checkpoint;
    const pin = cp.pin();
    // 从这里到 snapshot 交回之间没有 await：读到的就是钉的那一刻的样子
    try {
      const writtenBy = opts.writtenBy ?? this.#writtenBy;
      const snap = this.#snapshot(writtenBy, opts);
      META.set(snap, { pin, writtenBy, cleared: [...this.#cleared] });
      this.#pending = snap;
      return snap;
    } catch (e) { cp.discard(pin); throw e; }
  }

  /** 整份照现在的样子排一份（导出一份副本用）：不钉、不动检查点、不影响改没改过。一步开着 = 读到的是那一步当中的样子，叫的人先看 gestureOpen。 */
  copy(opts: WriteExtras = {}): Snapshot {
    return this.#snapshot(opts.writtenBy ?? this.#writtenBy, opts);
  }

  #snapshot(writtenBy: string, extras: WriteExtras): Snapshot {
    const r = this.document.reader;
    return snapshot(sourceOf(r), this.#format, { write: [...r.guids()], manifest: { conventions: this.#conventions, writtenBy }, tenants: extras.tenants, thumbnail: extras.thumbnail ?? null, carried: this.#carriedToWrite(this.#cleared) });
  }

  #clearedEntries(ids: Iterable<string>): CarriedEntry[] {
    const want = new Set(ids);
    return want.size === 0 || !this.#carried ? [] : listCarried(this.#carried).filter((e) => want.has(pickId(e)));
  }
  /** 这里带着的东西，去掉人清掉的那几样。 */
  #carriedToWrite(ids: Iterable<string>): Carried | undefined {
    return this.#carried && withoutCarried(this.#carried, this.#clearedEntries(ids));
  }

  /** 带着的单子，现算（文件协议收尾工单第 5 刀）：这一刻这份文档里程序没读、原样带着的每一样。先后 = 元婴里的东西照 GUID，再是这里带着的。 */
  carried(): readonly CarriedItem[] {
    const r = this.document.reader, out: CarriedItem[] = [];
    for (const g of [...r.guids()].sort(byStr)) {
      const type = r.find(g, ["_type"]) as string, nr = notReadOf(r, g);
      let folder: string;
      try { folder = folderOf(type, g); } catch { folder = `${KERNEL.place}${type}/${g}/`; }   // 不认识的类型：文件库没有它的放法，照它来的时候的样子说
      const where = [KERNEL.place, folder.startsWith(KERNEL.place) ? folder.slice(KERNEL.place.length) : folder];
      if (nr?.asset !== undefined) {
        const b = r.blob(g), why = (nr.asset as { readonly why?: CarriedEntry["why"] }).why ?? null;
        out.push({ id: JSON.stringify(["asset", g]), where: [KERNEL.place], name: where[1], kind: "not-read-asset", why, bytes: b ? b.memoryBytes() : 0, cleared: false, clean: [{ name: "document.asset.delete", args: { assets: [g] } }] });
        continue;
      }
      for (const [name, p] of Object.entries(nr?.properties ?? {})) {
        const payload = p as unknown as NotReadPayload;
        out.push({ id: JSON.stringify(["property", g, name]), where, name, kind: "not-read-property", why: payload.why as CarriedEntry["why"], bytes: jsonBytes(payload.value), cleared: false, clean: [{ name: "document.asset.delete_unsupported_version_properties", args: { asset: g, properties: [name] } }] });
      }
      for (const domain of r.domains(g)) {
        const t = r.table(g, domain)!;
        for (const spec of t.columns()) {
          const col = `${domain}.${spec.name}`;
          if (spec.type === "unknown") out.push({ id: JSON.stringify(["column-type", g, col]), where, name: col, kind: "column-type", why: null, detail: String(spec.unknown_fields?.type ?? ""), bytes: t.end * (spec.tuple_size ?? 1) * (STORE_BYTES[spec.store ?? ""] ?? 0), cleared: false, clean: [{ name: "document.asset.delete_attribute", args: { asset: g, domain, attribute: spec.name } }] });
          const keys = Object.keys(spec.unknown_fields ?? {}).filter((k) => !(k === "type" && spec.type === "unknown"));
          if (keys.length) out.push({ id: JSON.stringify(["column-keys", g, col]), where, name: col, kind: "column-keys", why: null, detail: keys.join(", "), bytes: jsonBytes(Object.fromEntries(keys.map((k) => [k, spec.unknown_fields![k]]))), cleared: false, clean: null });
        }
      }
    }
    if (this.#carried) for (const e of listCarried(this.#carried)) { const id = pickId(e); out.push({ id, where: e.where, name: e.name, kind: e.kind, why: e.why, bytes: e.bytes, cleared: this.#cleared.has(id), clean: "on-save" }); }
    return Object.freeze(out.map((x) => Object.freeze(x)));
  }
  /** 清掉这里带着的一样（单子上 clean 是 "on-save" 的一行）：从这一刻起存的时候不写回。不是这样的一行、已经清掉了 = 抛。 */
  clearCarried(id: string): void {
    if (this.#cleared.has(id) || this.#clearedEntries([id]).length !== 1) throw new Error("clearCarried: not a carried thing this file holds, or already cleared");
    this.#cleared.add(id);
  }
  /** 把清掉、还没存成的一样放回去。没清过（或者已经存成了）= 抛。 */
  restoreCarried(id: string): void {
    if (!this.#cleared.delete(id)) throw new Error("restoreCarried: not a cleared carried thing (once saved it is gone)");
  }

  /** 回话：写成了。检查点挪到钉的那一刻；打开时丢过的那几样从此不算。 */
  confirm(snapshot: Snapshot): void {
    if (snapshot !== this.#pending || this.#pending === null) throw new Error("confirm: that is not the pending snapshot");
    const m = META.get(snapshot)!;
    this.document.checkpoint.confirm(m.pin);
    // 钉的那一刻清掉的带着的东西：文件里没有它们了，这里也不再带着（钉了之后才清的还等下一次存）
    this.#carried = this.#carriedToWrite(m.cleared);
    for (const id of m.cleared) this.#cleared.delete(id);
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
