// src/document-model/asset-workpiece/index.ts —— 三维的工件（大刀第四刀第 5 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；第五、七、八、九、十五、十六刀改过（edited 2026-11-23）；第十七刀加算出来的表的名单（derived）、load 记进账（edited 2026-11-24）。
// 只 import src/document-model/undo/index.ts 和 src/derived-data/subscribers.ts（派生数据的名单；上岸表第 93 件之前是 src/document-model/derived/index.ts）。这一层只说数据的话：清单只说写过哪里，算出来的表各开一本账（subscribeChanges()）；
//   JSON 里的意思（哪里指着哪一样、改指）在 src/document-model/dependency。保留的键对外叫 RESERVED_KEYS。
// 一份工件里有很多样东西：一样 = GUID + 类型 + 一份 JSON，可以带几张表（按 domain 分），可以带一个 blob。
// 存法（统筹定的）：四个撤销库的组件，构造时一次挂好 —— assets（JSON，内容）/ tables（稠密数组，表名 <GUID>/<domain>）/
//   blobs（GUID → 至多一个 blob）/ table-notes（JSON，内容：GUID → 「字符串 → 字符串」，表的说明，
//   原样、不拆、不解；大刀第五刀第 2 节）。四个名字和表名怎么拼只在这个文件里，不往外交。
// 「变了什么」（第九刀，2026-11-23）：底盘按组件报的清单，这一层翻译一次（translate），往上只交按「一样东西」排好的 AssetChanges——
//   订阅的人、规矩、换戳都拿它；「哪些东西改过、要换戳」只在翻译里分一处（每样东西的 stamped）。
// 第八刀第 3、4 节（2026-11-23）：不按东西分的那一份拿掉了（要不换戳的地方写进东西自己的 JSON、登记在 unstamped 里）；
//   类型只是名字的清单，哪种类型能带什么这一层不管；几张表的组件改叫 tables。
//   （上岸表第 117 件，2026-11-30 Claude Fable 5.2，user 批：类型的名单从名字的清单改成「名字 → 能不能带表、能不能带内容」（AssetTypeSpec）；
//     往不能带的类型上加表、写表的说明、放内容 = 写的面当场抛，load 也一样。文件库另有自己的一张表，两张由 app 壳在建文档时对一遍。）
// 核心的工件、那一步不对外：这个类和四个面上都摸不到（自己的字段用 #）。
// 戳（_etag / _timestamp）：落定时经核心的 beforeSeal 补写进同一步，一步铸一对；规矩：经核心的 commitGate，落定之前查。
// 一样东西有哪几张表：不扫全部的表名，记一份「用过的 domain」（只增不减，永远是超集），挨个问 <GUID>/<domain> 在不在 ——
//   只随 domain 的个数涨，不随东西的个数涨；表只经这里的写和 load 进来，撤销、重做、回到记号带回来的也是用过的 domain。
// 不算改过的地方（大刀第八刀第 3 节）：构造时按类型给一张清单（unstamped）。一下写算不算改过只有一个判法（writeUnder / unstampedTouch
//   两头同一个前缀比法）：只动了不算改过的地方 = 不换戳；
//   门（gate）和「不算改过的地方」是两件没关系的事（上岸表第 116 件，user 2026-11-30：「对，算成两件」；edited by Claude Fable 5.2）：
//   门不让时放行哪些地方，由装门的人随门交一张清单（setGate 的 passes，样子同 unstamped）；没交 = 一处都不放行。这一层不知道门为什么不让。
//   门不让、又不在放行清单里的写抛 RefusedError；
//   撤销、重做那一条落定时记了「改过没有」（核心的 note），门不让时只拦改过的那一条。edited 2026-11-23 by Claude Opus 5.5
// 落定（第八刀之后的小修第一处）：落定之前的门依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；
//   「改没改过」只分一次，门里分完记在手上，补写戳的口认交来的是不是同一份清单、是就接着用；补写的口只写戳、交回 note，不拦。
//   零个目标的放、删（ids 空、没给 by）什么都不写 = 一律不算改过（第四处）。edited 2026-11-23 by Claude Opus 5.5（第八刀之后的小修）
// 自带的规矩 "index"（大刀第二十四刀第 2 节，edited 2026-11-25 by Claude Opus 5.5）：不用装、关不掉，排在递进来的规矩前面；
//   行号列（type "index"，of = T）：这样东西有 T 这种图元的表，每个活着的行、每个有值的格指着 T 里活着的一行；一样东西点名第一处。
//   （上岸表第 112 件，2026-11-30：规矩挂在每条指令之后——每条命令之后照这条命令的差查；不是命令跑出来的一步在落定前照这一步的差查。下面「落定前」说的查法两处一样。）
//   落定前照这一步的差查（只看表动过的东西；这一列没写过、没加行、T 的死活和整张没动过 = 不扫数组），problems() 从头查。
//   只在照差查时多查一件（第二十四刀「补」）：T 的表这一步整张换了（既拿掉又加上），而指着它的行号列不是这一步新的、还有活着的有值的格。
// 自带的规矩 "table-columns"（上岸表第 117 件，added 2026-11-30 by Claude Fable 5.2）：一张表至少有一列；同样不用装、关不掉，排在 "index" 后面。
// 2026-11-29 edited by Claude Fable 5.2（user 11-29：「拿掉，以后统一走新的机制」）：读的面上的 modifiedInStep 和工件上的窄的读法 narrowReader 拿掉了——
//   它们是给「照戳留一份」用的，那一套退役之后没人用。想知道哪里动过 = 订阅变动（subscribeChanges）这一种。

import { Arrays, Blobs, Gestures, JsonStore, RangedBytes, RefusedError, Workpiece, show } from "../undo/index.ts";
import { DerivedDataSubscribers } from "../../derived-data/subscribers.ts";
import type { BoundReferrers, OpenColumn, OpenTable } from "../undo/index.ts";
import type { ArraysChanges, ArraysWriteSite, CellsBefore, ArrayTable, BlobsChanges, BlobsWriteSite, Changes, ColumnInit, ColumnSpec, CommandTable, History, Json, JsonChanges, JsonId, JsonPath, JsonStep, JsonTouched, JsonWriteSite, TableChanges, TableTouched, WorkpieceBlob, WritePass } from "../undo/index.ts";

/** 保留的键（这一层自己写：类型、戳、版本不对拒读的东西）。经放、插、删写不到；清单的 json 里写在它们上面的不列。 */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(["_type", "_etag", "_timestamp", "_not_read"]);

// ───────────── property 的样子（user 2026-12-04 夜定；讨论 = ai-docs/talks/20261203-sealed-things-and-who-declares-versions.md 第六轮） ─────────────
// 一样东西的 JSON 里，除了下划线开头的键，每个键都是一个 property，一样对待（user：「一个json除了下划线之外就是一堆property，一视同仁」）。
//   1. property 的名字不以下划线开头：下划线开头的键是这一层和文件那一侧自己的（类型、戳、拒读的东西、文件里的号）。
//   2. property 的值是一个字典（user：「为什么property的val不是一个dict，这样以后可视化管理方便」）：一栏一栏的字段，像 inspector 里的一个组件。
//      只有一个值的 property = { "value": 那个值 }（VALUE；user 12-04：「可以」）。那个值是什么意思这一层不看。
//   3. 不是字典的值、下划线开头的名字，写的面和开文件的口当场拒（做得出来的状态都存得出去）。
//   号不在内存里：文件里每个有定义的 property 的值里一个 "_version"，开文件时取走、存的时候盖上（src/catsup-file/kernel.ts）。
/** 只有一个值的 property，那一个字段的名字。 */
export const VALUE = "value";
/** 只有一个值的 property 的那个值；不是这个样子 = undefined。 */
export function valueIn(v: Json | undefined): Json | undefined {
  return isPlainObject(v) ? (v as { readonly [k: string]: Json })[VALUE] : undefined;
}
/** 只有一个值的 property 的值的写法。 */
export function single(x: Json): { readonly value: Json } { return { [VALUE]: x } as { readonly value: Json }; }
/** 一个名字能不能当 property 的名字：字符串、不是保留的键、不以下划线开头。 */
export const isPropertyName = (name: unknown): name is string => typeof name === "string" && !name.startsWith("_");

// ───────────── 版本不对拒读的东西（上岸表第 171 件，2026-12-04，Claude Fable 5.2；user 12-04 定：住工件这一层、只知道三件事） ─────────────
// 文件里的一块内容，它的号这个程序不认识（或者读不出号、不认识它的类型）：程序不读它、不改它。它住在一样东西的 JSON 里一个保留的键 _not_read 下面。
// 这一层对它只知道三件事，不知道为什么（不知道号、不知道文件）：
//   1. 它占着一个身份：
//        整样拒读的东西   { _type: 类型的名字（可以不是登记过的类型）, _etag, _timestamp, _not_read: { asset: 一包不看的 JSON } }，
//                         它那包不看的字节放在这样东西的 blob 的位置上（不管这种类型平常能不能带内容）。它占着它的 GUID。
//        拒读的 property  一样读得懂的东西上：_not_read: { properties: { property 名: 一包不看的 JSON } }。它占着这个名字。
//   2. 它读不了、写不了：往整样拒读的东西上写任何东西（property、表、表的说明、内容）、往被占着的名字上写（放、插、删）= 当场抛，什么都没动。
//      _not_read 本身是保留的键，经放、插、删写不到。
//   3. 抄、删、撤销的时候整个跟着走：copy 把 _not_read 和那包字节一起抄；remove 整样拿掉；撤销重做照常。
// 放进来只有开文件那一个口（load.asset 的 doc 里带着 _not_read；整样拒读的那包字节经 load.blob）。单独清掉被占着的名字 = 写的面的 deleteNotReadProperties（底层命令 document.asset.delete_unsupported_version_properties；文件协议收尾工单第 5 刀）。
/** 一样东西上版本不对拒读的东西（doc._not_read 的样子）。 */
export interface NotRead { readonly asset?: Json; readonly properties?: Readonly<Record<string, Json>> }
/** 这样东西上版本不对拒读的东西；没有 = undefined。 */
export function notReadOf(reader: AssetReader, guid: Guid): NotRead | undefined {
  return reader.find(guid, ["_not_read"]) as NotRead | undefined;
}
/** 这样东西是不是整样拒读的。 */
export const isNotReadAsset = (reader: AssetReader, guid: Guid): boolean => notReadOf(reader, guid)?.asset !== undefined;
const notReadIn = (d: AssetDoc): NotRead | undefined => (d as { readonly _not_read?: NotRead })._not_read;
/** doc 里 _not_read 的样子对不对；不对 = 一句原因。 */
function badNotRead(doc: Readonly<Record<string, unknown>>): string | null {
  if (!Object.prototype.hasOwnProperty.call(doc, "_not_read")) return null;
  const n = doc._not_read;
  if (!isPlainObject(n) || Object.keys(n).some((k) => k !== "asset" && k !== "properties") || Object.keys(n).length !== 1) return "_not_read is { asset } or { properties }";
  if (n.properties !== undefined) {
    if (!isPlainObject(n.properties) || !Object.keys(n.properties).length) return "_not_read.properties is a non-empty dictionary of property names";
    for (const name of Object.keys(n.properties)) if (RESERVED_KEYS.has(name) || Object.prototype.hasOwnProperty.call(doc, name)) return `_not_read.properties.${name}: the name is reserved or the asset also has a readable property of that name`;
  } else if (Object.keys(doc).some((k) => !RESERVED_KEYS.has(k))) return "an asset that is not read as a whole has no readable properties";
  return null;
}
/** 账上一样东西的那一份（大刀第二十三刀第 2 节）。没要的那一栏是空的（json 空、tables 空、notes / blob false）。 */
export interface AssetTouched {
  /** JSON 的哪里被写过（保留的键上的不列）。 */
  readonly json: readonly JsonTouched[];
  /** domain → 那张表写过哪里（照 domain 排好）。 */
  readonly tables: ReadonlyMap<string, TableTouched>;
  /** 表的说明写过（跟着 tables 要）。 */
  readonly notes: boolean;
  /** blob 换过、拿掉过、里面被写过。 */
  readonly blob: boolean;
}
/** 一份订阅（一本账；大刀第十六刀第 2 节，第二十三刀扩到表和字节）：从订阅（或者上一次 take）到现在，哪些东西的哪里被写过。
 *  2026-11-29 edited by Claude Fable 5.2（上岸表第 76 件；user：「Subscription 可以」「元婴那边一起改名…可以」）：原来叫 AssetCursor / cursor()，纯改名，行为不变。
 *  账上最小的一笔叫 DocumentChangeAtom（user 11-29 起的名字；是概念名，没有单独的类型）= 一处「被写过」：
 *    哪样东西 → 哪张表的哪一列（外加三个旗子：整张换了、加删过行、列有增删）/ JSON 的哪一处 / 字节块动过。不带内容，不分先后，同一处写多少次只有一笔。
 *    平常不到行；订的时候要了 rows（BRep 工单第 23 刀，2026-12-22 Claude Code）= 每张表那一份多一栏 rowsTouched：这一列、这张表的死活可能动过哪几行。
 *  交出来的是按东西分好包的（一样东西一个 AssetTouched）。写的时候不跑订阅的人的代码：只记，等人来取。 */
export interface DocumentChangeSubscription {
  /** 交出来并清账（照 GUID 排好）。没有 = null。可以多报，不许漏（同底层的几本账）。只动了保留的键的东西不出现。 */
  take(): ReadonlyMap<Guid, AssetTouched> | null;
  /** 不再记。 */
  close(): void;
}
export type { JsonId, JsonPath, JsonStep, JsonTouched, RowsTouched, TableChanges, TableTouched } from "../undo/index.ts";
export type Guid = string;
export interface Sources { mintEtag(): string; now(): string }
const STORES = Object.freeze({ assets: "assets", tables: "tables", blobs: "blobs", tableNotes: "table-notes" } as const);

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** 什么算 GUID 的样子（小写 8-4-4-4-12）：新的线里只有这一处（大刀第十八刀第 1 节；登记册、文件库都用它）。 */
export const isGuid = (g: unknown): g is Guid => typeof g === "string" && GUID_RE.test(g);
const isDomain = (k: unknown): k is string => typeof k === "string" && k.length > 0 && !k.includes("/");
function needGuid(g: unknown, what: string): asserts g is Guid { if (!isGuid(g)) throw new Error(`${what}: ${JSON.stringify(g)} is not a lowercase 8-4-4-4-12 GUID`); }
function needDomain(k: unknown, what: string): asserts k is string { if (!isDomain(k)) throw new Error(`${what}: domain ${JSON.stringify(k)} is not a non-empty string without "/"`); }

function parseTableName(name: string): { readonly guid: Guid; readonly domain: string } | null {
  if (typeof name !== "string") return null;
  const i = name.indexOf("/");
  if (i < 0) return null;
  const guid = name.slice(0, i), domain = name.slice(i + 1);
  return isGuid(guid) && isDomain(domain) ? Object.freeze({ guid, domain }) : null;
}

export interface AssetDoc { readonly _type: string; readonly _etag: string | null; readonly _timestamp: string | null; readonly [property: string]: Json }
/** 读的面：谁都能拿。 */
export interface AssetReader {
  has(guid: Guid): boolean;
  guids(): IterableIterator<Guid>;
  /** 照地址读：path 从这样东西的 JSON 的根起；空的路 = 整份（大刀第二十八刀戊起 doc(guid) 拿掉了，读整份就照空的路读）。走不通（含这样东西不在）= undefined。 */
  find(guid: Guid, path: JsonPath): Json | undefined;
  domains(guid: Guid): readonly string[];
  table(guid: Guid, domain: string): ArrayTable | undefined;
  /** 谁指着这样东西的这张表的这一行：每一格叫一次 each（哪张表、哪一列、哪一行、第几个分量）。容器的反查原样转上来（行号列只指着同一样东西的表）。
   *  算谁：活着的行里、有值的格。先后没有意思。each 里不许写。写过之后马上问就是对的。
   *  代价：指着它的列数 + 交出来的格数；某一列第一次被问到时过一遍那一列（之后顺手改，不进文件、不进撤销记录）。2026-11-28 Claude Opus 5.5（九列变一列）。 */
  referrers(guid: Guid, domain: string, row: number, each: (domain: string, column: string, row: number, part: number) => void): void;
  blob(guid: Guid): WorkpieceBlob | undefined;
  /** 这样东西的表的说明；没有 = undefined。冻住的。 */
  tableNotes(guid: Guid): Readonly<Record<string, string>> | undefined;
}
/** 写的面：命令拿到的 w，和直接写的手势用的。每个写都要通行证。上面没有核心的工件、那一步、历史、手势。 */
export interface AssetWriter extends AssetReader {
  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void;
  remove(pass: WritePass, guid: Guid): void;
  /** 放、插、删：意思照 JSON 组件的同名口，at 从这样东西的 JSON 的根起（空的路 = 它最上面那个字典）。
   *  这样东西不在 = 抛。头三个保留的键（_type、_etag、_timestamp）不许经这三个口写。 */
  put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
  insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void;
  delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
  /** 清掉这样东西上版本不对拒读的 property（文件协议收尾工单第 5 刀，2026-12-04）：那包不看的内容整个拿掉，名字空出来，之后照常能写。
   *  names 里每一个都得是被拒读的东西占着的名字（一个不是 = 抛，什么都没动）。进撤销：撤了 = 那包内容原样回来、名字又被占着。整样拒读的东西不走这里（删 = remove）。 */
  deleteNotReadProperties(pass: WritePass, guid: Guid, names: readonly string[]): void;
  addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
  removeTable(pass: WritePass, guid: Guid, domain: string): void;
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
  /** 放上或者整个换成一份按范围改的字节（抄一份进去，之后改交进来的那份不影响它）。这样东西不在、类型不许带字节 = 抛，什么都没动（大刀第二十八刀，统筹 11-26 定的名字）。 */
  setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void;
  /** 从 offset 起写进 bytes。现在的字节得是按范围改的那一种，写的范围得整个在现在的长度以内；不是 / 越界 = 抛，什么都没动。 */
  writeBlobRange(pass: WritePass, guid: Guid, offset: number, bytes: Uint8Array): void;
  /** 改长度（变长补 0，变短截掉）。现在的字节得是按范围改的那一种；不是 = 抛，什么都没动。 */
  setBlobLength(pass: WritePass, guid: Guid, length: number): void;
  /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。键叫 attributes = 抛（留给每一列的声明）。 */
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
  /** 抄一样东西到一个新的 GUID：JSON、表、说明、字节（字节 = blob.clone()）；抄完两边互不影响。抄不了（字节不会抄）= 抛，什么都没动。 */
  copy(pass: WritePass, from: Guid, to: Guid): void;
}

/** 开着的命令拿到的把手（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5；提案 = ai-docs/20261218-yuanying-open-command-proposal.d.ts ②）：
 *  只绑着开的时候点名的那几样东西的表。程序返回（或者抛）之后它和从它拿到的每样东西都失效，再用 = 抛。
 *  没有：加删 asset、写 property、写 blob、写表的说明（那些照旧走文件模型 API 的命令，在开着的命令外面叫）。 */
export interface OpenTables {
  /** 这样东西的这张表；没有 = undefined。asset 不在点名的里面 = 抛。 */
  table(asset: Guid, domain: string): OpenTable | undefined;
  /** 加一张空表（0 行），交回它。asset 不在点名的里面、这种类型不带表、已经有这张表 = 抛。 */
  addTable(asset: Guid, domain: string, columns: readonly ColumnSpec[]): OpenTable;
}
export type { OpenTable, OpenColumn, BoundReferrers };

/** 一样东西在这一段里变了什么（第九刀）。可以多报，不许漏。 */
export interface AssetChange {
  /** 它那份 JSON 写过的地方，地址从这份 JSON 的根起（样子同 JsonTouched）。
   *  整份放进来、整份拿掉、整份换 = 里面有一条 at 是空的、children 是 null。
   *  头三个保留的键（_type、_etag、_timestamp）上的写不列在这里。没写过 = 空的。 */
  readonly json: readonly JsonTouched[];
  /** 它的表：domain → 那张表变了什么（样子同 TableChanges）。这一段里加的、拿掉的表不在这里，在下面两栏。 */
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[];
  readonly tablesRemoved: readonly string[];
  /** 它的表的说明变没变。 */
  readonly notes: boolean;
  /** 它带的 blob：没动 = null；整个换了（放上、拿掉、换成另一个）= replaced 是 true、areas 是空的；
   *  还是同一个、里面改了 = replaced 是 false、areas 是改了的那几块。 */
  readonly blob: { readonly replaced: boolean; readonly areas: readonly string[] } | null;
  /** 这一段里它有没有算改过的地方（只动了不算改过的地方 = false）。 */
  readonly stamped: boolean;
}
/** 这一段里变了的东西（第九刀）。一样东西现在在不在，自己问 reader.has()。冻住的；assets 照 GUID 排，每样东西的 tables 照 domain 排。 */
export interface AssetChanges {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";
  readonly assets: ReadonlyMap<Guid, AssetChange>;
}
/** 「看得见的变了」（绘制返工工单第 1 刀，2026-12-16）：一次发布的两栏合成的一份，给显示用。
 *  truth = 真相那一栏变没变（变了什么照旧听 onChanges、subscribeChanges）；participants = 不交记录的参与者的名字 → 它报的（看得见、不是真相；样子由它自己定）。 */
export interface VisibleChanges {
  readonly why: AssetChanges["why"];
  readonly truth: boolean;
  readonly participants: ReadonlyMap<string, object>;
}

export interface RuleProblem { readonly rule: string; readonly guid: Guid | null; readonly detail: string }
/** 规矩读「这一格原来的值」的口（上岸表第 112 件，2026-11-30；user 批）：guid 这样东西的 domain 表的 column 列里，
 *  changes 那一段里被动过、而且那一段开头时活着的格——行号（照行号排）和那时候的值。这张表、这一列是那一段里才有的，或者没有格被动过 = null。 */
export type RuleBefore = (guid: Guid, domain: string, column: string) => CellsBefore | null;
export type { CellsBefore };
export interface Rule {
  readonly name: string;
  /** reader = 现在的样子（一步开着时含这一步写的）。
   *  changes = 要查的那一段里变了什么（why 是 "step"）：每条命令之后 = 这条命令（最近一个记号到现在）；不是命令跑出来的一步落定前 = 这一步开头到现在。
   *  规矩可以假定那一段开头时全部规矩都成立。null = 从头查全部。before = 读那一段开头时的值（changes 是 null 时没有）。 */
  check(reader: AssetReader, changes: AssetChanges | null, before?: RuleBefore): readonly RuleProblem[];
}
export class RuleRefusedError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super(`refused by rules: ${problems.map((p) => `${p.rule}${p.guid ? ` (${p.guid})` : ""}: ${p.detail}`).join("; ")}`);
    this.name = "RuleRefusedError";
    this.problems = Object.freeze(problems.slice());
  }
}

/** 说明的键不许叫这个：它是文件头里「每一列的声明」那个键的名字（上岸表第 97 件，契约 15；原来是只管行号列的 index_of），工件自己留着；写的面当场拒，文件库写出去时那一道是第二层。 */
const ATTRIBUTES_NOTE = "attributes";
/** 自带的那条规矩的名字（第二十四刀第 2 节）。递进来的规矩不许叫这个。 */
const INDEX_RULE_NAME = "index";
/** 一张表里这一列有没有活着的行里指着某一行的格（不是 −1）。 */
function anyLiveValue(t: ArrayTable, column: string, w: number): boolean {
  const data = t.column(column), end = t.end;
  for (let r = 0; r < end; r++) if (t.alive(r)) for (let j = 0; j < w; j++) if (data[r * w + j] !== -1) return true;
  return false;
}
/** 一列里这些行（null = 全部活着的行）的每一格要么是 −1（不指着任何一行；上岸表第 127 件），要么指着 T 里活着的一行；不是 = 第一处的说法。 */
/** 乙 5（第五十八刀）：「这一列指着同一样东西里的哪张表」只在这一处说——行号列（type index）交回它声明的那种图元（of），别的列交回 null。
 *  落定前的规矩、写成字节的那一头、填洞都问它。 */
export function rowNumberTarget(spec: ColumnSpec): string | null { return spec.type === "index" ? spec.of! : null; }
function scanIndex(t: ArrayTable, column: string, w: number, target: ArrayTable, to: string, rows: Iterable<number> | null): string | null {
  const data = t.column(column);
  const one = (row: number): string | null => {
    if (!t.alive(row)) return null;
    for (let j = 0; j < w; j++) { const x = data[row * w + j]; if (x !== -1 && !target.alive(x)) return `row ${row}: ${x} is not a live row of ${to}`; }
    return null;
  };
  if (rows === null) { for (let r = 0, end = t.end; r < end; r++) { const d = one(r); if (d) return d; } return null; }
  for (const r of [...rows].sort((a, b) => a - b)) { const d = one(r); if (d) return d; }
  return null;
}
/** 一样东西：a = 这一步的差里它那一份（null = 从头查）。第一处毛病的说法，没有 = null。 */
function indexCheckOne(r: AssetReader, guid: Guid, a: AssetChange | null): string | null {
  for (const domain of r.domains(guid)) {
    const t = r.table(guid, domain)!, tc = a?.tables.get(domain), domainNew = !!a && a.tablesAdded.includes(domain);
    for (const spec of t.columns()) {
      const to = rowNumberTarget(spec);
      if (to === null) continue;
      const full = `${domain}.${spec.name}`, target = r.table(guid, to);
      let rows: Iterable<number> | null = null, colNew = true;
      if (a) {
        colNew = domainNew || !!tc?.columnsAdded.includes(spec.name);
        const replaced = a.tablesAdded.includes(to) && a.tablesRemoved.includes(to);
        const wide = colNew || a.tablesAdded.includes(to) || a.tablesRemoved.includes(to) || (a.tables.get(to)?.removed.length ?? 0) > 0;
        if (!wide) {
          if (!tc || (!tc.columns.includes(spec.name) && !tc.added.length)) continue;   // 这一列没写过、没加行、目标的死活没动过：不扫
          rows = new Set([...tc.rows, ...tc.added]);
        }
        if (target && replaced && !colNew && anyLiveValue(t, spec.name, spec.tuple_size ?? 1)) return `${full} still holds row numbers of the ${to} table that this step replaced`;
      }
      if (!target) return `${full}: of ${show(to)} is not a domain it has`;
      const d = scanIndex(t, spec.name, spec.tuple_size ?? 1, target, to, rows);
      if (d) return `${full} ${d}`;
    }
  }
  return null;
}
/** 自带的规矩（第二十四刀第 2 节）。changes = null 从头查全部；不是 = 只查那一段里表动过的东西。 */
const INDEX_RULE: Rule = Object.freeze({
  name: INDEX_RULE_NAME,
  check(r: AssetReader, ch: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    if (ch === null) {
      for (const g of [...r.guids()].sort()) { const d = indexCheckOne(r, g, null); if (d) out.push({ rule: INDEX_RULE_NAME, guid: g, detail: d }); }
      return out;
    }
    for (const [g, a] of ch.assets) {
      if (!a.tables.size && !a.tablesAdded.length && !a.tablesRemoved.length) continue;
      if (!r.has(g)) continue;
      const d = indexCheckOne(r, g, a);
      if (d) out.push({ rule: INDEX_RULE_NAME, guid: g, detail: d });
    }
    return out;
  },
});

/** 自带的第二条规矩的名字（上岸表第 117 件）。递进来的规矩不许叫这个。 */
const TABLE_COLUMNS_RULE_NAME = "table-columns";
/** 一样东西的每张表至少有一列；不是 = 第一处的说法。domains = 只看这几张（null = 全部）。 */
function tableColumnsCheckOne(r: AssetReader, guid: Guid, domains: Iterable<string> | null): string | null {
  for (const domain of domains ?? r.domains(guid)) {
    const t = r.table(guid, domain);
    if (t && !t.columns().length) return `${domain} has no columns (a table is there only while it has a column${t.count > 0 ? `; it still has ${t.count} rows` : ""})`;
  }
  return null;
}
/** 自带的规矩（上岸表第 117 件，added 2026-11-30 by Claude Fable 5.2）：一张表至少有一列。
 *  表在不在只看有没有列（统筹 11-26）：行数没有自己的住处，一列都没有的表存了再开就没了。原来只有底层命令 document.asset.delete_attribute 和文件库写出去时各查一道。
 *  changes = null 从头查全部；不是 = 只查那一段里新加的表、删过列的表。 */
const TABLE_COLUMNS_RULE: Rule = Object.freeze({
  name: TABLE_COLUMNS_RULE_NAME,
  check(r: AssetReader, ch: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    if (ch === null) {
      for (const g of [...r.guids()].sort()) { const d = tableColumnsCheckOne(r, g, null); if (d) out.push({ rule: TABLE_COLUMNS_RULE_NAME, guid: g, detail: d }); }
      return out;
    }
    for (const [g, a] of ch.assets) {
      if (!r.has(g)) continue;
      const look = [...a.tablesAdded];
      for (const [domain, t] of a.tables) if (t.columnsRemoved.length) look.push(domain);
      if (!look.length) continue;
      const d = tableColumnsCheckOne(r, g, look);
      if (d) out.push({ rule: TABLE_COLUMNS_RULE_NAME, guid: g, detail: d });
    }
    return out;
  },
});

/** 一种类型里的一批地方（列、JSON 里的路、blob 里的块）。两处用同一个样子、各是各的清单：
 *  构造时的 unstamped = 不算改过的地方（只动了它们不换戳）；setGate 的 passes = 门不让时照样放行的地方。 */
export interface UnstampedSpec {
  /** 表里的列："<domain>.<列名>"。 */
  readonly columns?: readonly string[];
  /** JSON 里的地方：从这样东西的 JSON 的根起的一条路。一步 = 字典的键，或者 { by } = 对着 by 的清单里的每一项。至少一步；第一步不许是头三个保留的键。 */
  readonly paths?: readonly (readonly (string | { readonly by: string })[])[];
  /** 它带的 blob 里面的哪几块。 */
  readonly areas?: readonly string[];
}

/** 一种 asset 类型能带什么（上岸表第 117 件，user 2026-11-30 批：「可以，也可以给更复杂的」）。
 *  tables = 能不能带表（连同表的说明）；blob = 能不能带内容。往不能带的类型上放 = 写的当场抛。 */
export interface AssetTypeSpec { readonly tables: boolean; readonly blob: boolean }

export interface AssetWorkpieceOptions {
  readonly sources: Sources;
  /** 类型的名单：名字 → 这种类型能带什么（上岸表第 117 件；第八刀到第 116 件之间只是名字的清单）。 */
  readonly types: Readonly<Record<string, AssetTypeSpec>>;
  /** 按类型：不算改过的地方。没给 = 每一处都算改过。类型没登记、样子不对 = 构造时抛。 */
  readonly unstamped?: Readonly<Record<string, UnstampedSpec>>;
  readonly commands: CommandTable<AssetWriter>;
  readonly rules?: readonly Rule[];
  readonly quotaBytes?: number;
  readonly devChecks?: boolean;
}

/** 五个组件和几份账，只在这个文件里传。 */
interface Inner {
  readonly wp: Workpiece;
  readonly assets: JsonStore; readonly tables: Arrays; readonly blobs: Blobs; readonly notes: JsonStore;
  readonly types: ReadonlyMap<string, AssetTypeSpec>;
  /** 类型 → 不算改过的地方（查的那一份）。 */
  readonly unstamped: ReadonlyMap<string, Unstamped>;
  /** 用过的 domain（只增不减）。 */
  readonly domains: Set<string>;
}

/** 一条路上的一步：键，或者「对着 by 的清单里的一项」（is 没给 = 这张清单里的某一项，身份用不上）。 */
type PStep = string | { readonly by: string };
interface Unstamped { readonly columns: ReadonlySet<string>; readonly paths: readonly (readonly PStep[])[]; readonly areas: ReadonlySet<string> }
const NO_IS: unique symbol = Symbol("no is");

/** 构造时查样子、冻住：交回对外读的那一份和查的那一份。 */
function makeUnstamped(raw: unknown, types: { has(type: string): boolean }, who = "AssetWorkpiece: unstamped"): { pub: Readonly<Record<string, UnstampedSpec>>; map: Map<string, Unstamped> } {
  const pub: Record<string, UnstampedSpec> = {}, map = new Map<string, Unstamped>();
  if (raw === undefined) return { pub: Object.freeze(pub), map };
  const bad: (m: string) => never = (m) => { throw new Error(`${who}: ${m}`); };
  if (!isPlainObject(raw)) bad("a plain object of type → { columns?, paths?, areas? }");
  for (const t of Object.keys(raw as object)) {
    if (!types.has(t)) bad(`type ${JSON.stringify(t)} is not registered`);
    const sp: unknown = (raw as Record<string, unknown>)[t];
    if (!isPlainObject(sp)) bad(`${t}: a plain object of { columns?, paths?, areas? }`);
    for (const k of Object.keys(sp)) if (k !== "columns" && k !== "paths" && k !== "areas") bad(`${t}: ${JSON.stringify(k)} is not one of columns, paths, areas`);
    const strs = (k: string, ok: (x: string) => boolean, say: string): string[] | undefined => {
      const v = sp[k];
      if (v === undefined) return undefined;
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !ok(x))) bad(`${t}: ${k} is a list of ${say}`);
      return (v as string[]).slice();
    };
    const columns = strs("columns", (x) => { const i = x.indexOf("."); return i > 0 && i < x.length - 1 && !x.slice(0, i).includes("/"); }, `"<domain>.<column>" strings`);
    const areas = strs("areas", (x) => x.length > 0, "non-empty strings");
    let paths: PStep[][] | undefined;
    if (sp.paths !== undefined) {
      if (!Array.isArray(sp.paths)) bad(`${t}: paths is a list of paths`);
      paths = (sp.paths as unknown[]).map((p, i) => {
        if (!Array.isArray(p) || !p.length) bad(`${t}: paths[${i}] is a non-empty list of steps`);
        return (p as unknown[]).map((st, j): PStep => {
          if (typeof st === "string") { if (j === 0 && RESERVED_KEYS.has(st)) bad(`${t}: paths[${i}] starts with ${st} (reserved)`); return st; }
          if (!isPlainObject(st) || Object.keys(st).length !== 1 || typeof st.by !== "string") bad(`${t}: paths[${i}][${j}] is a key or { by }`);
          return Object.freeze({ by: (st as { by: string }).by });
        });
      });
    }
    const one: Record<string, unknown> = {};
    if (columns) one.columns = Object.freeze(columns);
    if (paths) one.paths = Object.freeze(paths.map((p) => Object.freeze(p)));
    if (areas) one.areas = Object.freeze(areas);
    pub[t] = Object.freeze(one) as UnstampedSpec;
    map.set(t, { columns: new Set(columns ?? []), paths: (paths ?? []) as readonly (readonly PStep[])[], areas: new Set(areas ?? []) });
  }
  return { pub: Object.freeze(pub), map };
}

/** 这样东西的类型的清单；这样东西不在、类型没清单 = undefined（= 每一处都算改过）。 */
function specOf(inner: Inner, map: ReadonlyMap<string, Unstamped>, guid: unknown): Unstamped | undefined {
  if (typeof guid !== "string") return undefined;
  const d = inner.assets.get(guid) as AssetDoc | undefined;
  return d ? map.get(d._type) : undefined;
}
const unstampedOf = (inner: Inner, guid: unknown): Unstamped | undefined => specOf(inner, inner.unstamped, guid);
/** 完整的地址 = base ++ [mid] ++ sub（mid：键，或者 { by, is }；is 是 NO_IS = 这张清单里的某一项）。有一条清单里的路是它的前缀 = true。 */
function underPath(paths: readonly (readonly PStep[])[], base: readonly JsonStep[], mid: JsonId | { readonly by: string; readonly is: JsonId | typeof NO_IS }, sub: readonly JsonStep[]): boolean {
  const n = base.length + 1 + sub.length;
  next: for (const p of paths) {
    if (p.length > n) continue;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = i < base.length ? base[i] : i === base.length ? mid : sub[i - base.length - 1];
      if (typeof a === "string") { if (a !== b) continue next; }
      else if (typeof b !== "object" || b === null || b.by !== a.by) continue next;
    }
    return true;
  }
  return false;
}
/** 写之前：这一下写是不是整个落在一张清单里的地方（是 = true）。组件交来的 where 照它自己的样子读。
 *  两张清单同一个判法：map 是 inner.unstamped = 这一下写不算改过；map 是门的放行清单 = 门不让也放行。 */
function writeUnder(inner: Inner, map: ReadonlyMap<string, Unstamped>, store: string, where: unknown): boolean {
  const unstampedOf = (_: Inner, guid: unknown) => specOf(inner, map, guid);
  // 零个目标的放、删（ids 空、没给 by）什么都不写：一律不算改过，排在别的判断前面；两份 JSON 都一样（insert 总带 by，不在此列）
  if (store === STORES.assets || store === STORES.tableNotes) { const w = where as JsonWriteSite; if (!w.ids.length && w.by === undefined) return true; }
  if (store === STORES.tables) {
    const w = where as ArraysWriteSite;
    if (w.column === null) return false;
    const t = parseTableName(w.table), u = t ? unstampedOf(inner, t.guid) : undefined;
    return u !== undefined && u.columns.has(`${t!.domain}.${w.column}`);
  }
  if (store === STORES.assets) {
    const w = where as JsonWriteSite;
    if (!w.at.length) return false;
    const u = unstampedOf(inner, w.at[0]);
    if (!u || !u.paths.length) return false;
    const base = w.at.slice(1);
    if (!w.ids.length) return underPath(u.paths, base, { by: w.by!, is: NO_IS }, w.sub);
    for (const id of w.ids) if (!underPath(u.paths, base, w.by === undefined ? id : { by: w.by, is: id }, w.sub)) return false;
    return true;
  }
  if (store === STORES.blobs) {
    const w = where as BlobsWriteSite;
    if (w.area === null) return false;
    const u = unstampedOf(inner, w.key);
    return u !== undefined && u.areas.has(w.area);
  }
  return false;
}
/** 落定时：JSON 里这样东西「写过哪几处」有没有一处算改过（没有 = true）。和写之前同一个比法；children 是 null 的只从 at 空的写来（同写之前：算）。 */
function unstampedTouch(u: Unstamped | undefined, touched: readonly JsonTouched[]): boolean {
  if (!u || !u.paths.length || !touched.length) return false;
  for (const t of touched) {
    const c = t.children;
    if (c === null) return false;
    for (const id of c.ids) if (!underPath(u.paths, t.at, c.by === null ? id : { by: c.by, is: id }, c.sub)) return false;
  }
  return true;
}

class Reader implements AssetReader {
  readonly #in: Inner;
  constructor(inner: Inner) { this.#in = inner; }
  has(guid: Guid): boolean { return this.#in.assets.has(guid); }
  guids(): IterableIterator<Guid> { return this.#in.assets.keys(); }
  find(guid: Guid, path: JsonPath): Json | undefined {
    if (!Array.isArray(path)) throw new Error(`find ${String(guid)}: a path is an array of steps`);
    if (!this.#in.assets.has(guid)) return undefined;
    return path.length ? this.#in.assets.find([guid, ...path]) : this.#in.assets.get(guid);
  }
  domains(guid: Guid): readonly string[] {
    const g = this.#in.tables, out: string[] = [];
    if (isGuid(guid)) for (const k of this.#in.domains) if (g.table(`${guid}/${k}`)) out.push(k);
    return Object.freeze(out.sort());
  }
  table(guid: Guid, domain: string): ArrayTable | undefined { return isGuid(guid) && isDomain(domain) ? this.#in.tables.table(`${guid}/${domain}`) : undefined; }
  referrers(guid: Guid, domain: string, row: number, each: (domain: string, column: string, row: number, part: number) => void): void {
    if (!isGuid(guid) || !isDomain(domain)) return;
    const cut = guid.length + 1;
    this.#in.tables.referrers(`${guid}/${domain}`, row, (t, c, r, j) => each(t.slice(cut), c, r, j));
  }
  blob(guid: Guid): WorkpieceBlob | undefined { return this.#in.blobs.get(guid); }
  tableNotes(guid: Guid): Readonly<Record<string, string>> | undefined { return this.#in.notes.get(guid) as Readonly<Record<string, string>> | undefined; }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};
const def = (o: Record<string, unknown>, k: string, v: unknown) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

class Writer extends Reader implements AssetWriter {
  readonly #in: Inner;
  constructor(inner: Inner) { super(inner); this.#in = inner; }

  #need(guid: Guid, what: string): AssetDoc {
    needGuid(guid, what);
    const d = this.#in.assets.get(guid) as AssetDoc | undefined;
    if (!d) throw new Error(`${what}: no asset ${guid}`);
    return d;
  }
  #propName(name: unknown, what: string): asserts name is string {
    if (typeof name !== "string") throw new Error(`${what}: a property name is a string, got ${JSON.stringify(name)}`);
    if (RESERVED_KEYS.has(name)) throw new Error(`${what}: ${name} is reserved (only the asset workpiece writes it)`);
    if (!isPropertyName(name)) throw new Error(`${what}: ${name} starts with "_" (keys that start with "_" are not properties)`);
  }
  /** 一个 property 整个的值：得是字典。 */
  #propValue(name: string, v: unknown, what: string): void {
    if (!isPlainObject(v)) throw new Error(`${what}: the value of property ${name} is a dictionary of fields (a single value is written { "${VALUE}": … }), got ${JSON.stringify(v)}`);
  }
  /** 这样东西得在，而且不是整样拒读的（整样拒读的东西写不了；抄和删不走这里）。 */
  #writable(guid: Guid, what: string): AssetDoc {
    const d = this.#need(guid, what);
    if (notReadIn(d)?.asset !== undefined) throw new Error(`${what}: this asset is content this program does not read (its version is not one it knows); it cannot be written`);
    return d;
  }
  /** 三种动作的地址：这样东西得在、不是整样拒读的；保留的键、被拒读的东西占着的 property 名不许碰（at 空 = ids 里不许有；at 不空 = 第一步不许是）。交回 JSON 组件那边的 at。 */
  #at(guid: Guid, at: JsonPath, ids: readonly JsonId[] | null, what: string): JsonPath {
    const taken = notReadIn(this.#writable(guid, what))?.properties;
    const check = (name: unknown): void => {
      if (typeof name !== "string") return;
      if (RESERVED_KEYS.has(name)) throw new Error(`${what}: ${name} is reserved (only the asset workpiece writes it)`);
      if (!isPropertyName(name)) throw new Error(`${what}: ${name} starts with "_" (keys that start with "_" are not properties)`);
      if (taken !== undefined && Object.prototype.hasOwnProperty.call(taken, name)) throw new Error(`${what}: the property name ${name} is held by content this program does not read (its version is not one it knows); it cannot be written`);
    };
    if (!Array.isArray(at)) throw new Error(`${what}: at is an array of steps`);
    if (at.length) check(at[0]);
    else if (ids && Array.isArray(ids)) for (const id of ids) check(id);
    return [guid, ...at];
  }

  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void {
    const what = `add ${String(guid)}`;
    needGuid(guid, what);
    if (this.#in.assets.has(guid)) throw new Error(`${what}: already there`);
    if (typeof type !== "string" || !this.#in.types.has(type)) throw new Error(`${what}: type ${JSON.stringify(type)} is not registered`);
    if (properties !== undefined && !isPlainObject(properties)) throw new Error(`${what}: properties is a plain object`);
    const doc: Record<string, unknown> = { _type: type, _etag: null, _timestamp: null };
    if (properties) for (const k of Object.keys(properties)) { this.#propName(k, what); this.#propValue(k, properties[k], what); def(doc, k, properties[k]); }
    this.#in.assets.put(pass, [], [guid], [doc as Json]);
  }
  remove(pass: WritePass, guid: Guid): void {
    const what = `remove ${String(guid)}`;
    this.#need(guid, what);
    // 先写 JSON（门、通行证不对 = 这一下就抛、什么都没动），再拿掉表和 blob
    this.#in.assets.delete(pass, [], [guid]);
    for (const k of this.domains(guid)) this.#in.tables.removeTable(pass, `${guid}/${k}`);
    if (this.#in.blobs.has(guid)) this.#in.blobs.set(pass, guid, undefined);
    if (this.#in.notes.has(guid)) this.#in.notes.delete(pass, [], [guid]);
  }
  put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void {
    const what = `put ${String(guid)}`, to = this.#at(guid, at, ids, what);
    // 放的是一个 property 整个的值（at 空、没有 sub）：得是字典
    if (Array.isArray(at) && at.length === 0 && !(opts?.sub?.length) && Array.isArray(ids) && Array.isArray(values)) ids.forEach((id, i) => { if (typeof id === "string" && i < values.length) this.#propValue(id, values[i], what); });
    this.#in.assets.put(pass, to, ids, values, opts);
  }
  insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void {
    this.#in.assets.insert(pass, this.#at(guid, at, null, `insert ${String(guid)}`), items, opts);
  }
  delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void {
    this.#in.assets.delete(pass, this.#at(guid, at, ids, `delete ${String(guid)}`), ids, opts);
  }
  deleteNotReadProperties(pass: WritePass, guid: Guid, names: readonly string[]): void {
    const what = `deleteNotReadProperties ${String(guid)}`;
    const taken = notReadIn(this.#need(guid, what))?.properties;
    if (!Array.isArray(names) || names.length === 0 || new Set(names).size !== names.length) throw new Error(`${what}: names is a non-empty list of distinct property names`);
    for (const n of names) if (typeof n !== "string" || taken === undefined || !Object.prototype.hasOwnProperty.call(taken, n)) throw new Error(`${what}: ${JSON.stringify(n)} is not a property name held by content this program does not read`);
    // 全清 = 保留的键 _not_read 整个拿掉（它不许是空的）；不然只拿掉这几个名字
    if (names.length === Object.keys(taken!).length) this.#in.assets.delete(pass, [guid], ["_not_read"]);
    else this.#in.assets.delete(pass, [guid, "_not_read", "properties"], names);
  }
  /** 这样东西的类型能不能带 kind（表 / 内容）；不能 = 抛（上岸表第 117 件：存不出去的状态在做的时候就拒）。 */
  #carries(d: AssetDoc, kind: "tables" | "blob", what: string): void {
    if (!this.#in.types.get(d._type)![kind]) throw new Error(`${what}: type ${d._type} does not carry ${kind === "tables" ? "tables" : "a blob"}`);
  }
  addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable {
    const what = `addTable ${String(guid)}`;
    this.#carries(this.#writable(guid, what), "tables", what); needDomain(domain, what);
    const name = `${guid}/${domain}`;
    if (this.#in.tables.table(name)) throw new Error(`${what}: domain ${domain} is already there`);
    this.#in.tables.addTable(pass, name, rows, columns);
    this.#in.domains.add(domain);
    return this.#in.tables.table(name)!;
  }
  removeTable(pass: WritePass, guid: Guid, domain: string): void {
    const what = `removeTable ${String(guid)}`;
    this.#need(guid, what); needDomain(domain, what);
    const name = `${guid}/${domain}`;
    if (!this.#in.tables.table(name)) throw new Error(`${what}: no domain ${domain}`);
    this.#in.tables.removeTable(pass, name);
  }
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void {
    const what = `setBlob ${String(guid)}`;
    const d = this.#writable(guid, what);
    if (blob !== undefined) this.#carries(d, "blob", what);
    this.#in.blobs.set(pass, guid, blob);
  }
  setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void {
    const what = `setBlobBytes ${String(guid)}`;
    this.#carries(this.#writable(guid, what), "blob", what);
    if (!(bytes instanceof Uint8Array)) throw new Error(`${what}: bytes must be a Uint8Array`);
    this.#in.blobs.set(pass, guid, new RangedBytes(bytes, format));
  }
  writeBlobRange(pass: WritePass, guid: Guid, offset: number, bytes: Uint8Array): void {
    const what = `writeBlobRange ${String(guid)}`;
    if (!(bytes instanceof Uint8Array)) throw new Error(`${what}: bytes must be a Uint8Array`);
    this.#ranged(guid, what).write(pass, [offset], [bytes]);
  }
  setBlobLength(pass: WritePass, guid: Guid, length: number): void {
    this.#ranged(guid, `setBlobLength ${String(guid)}`).setLength(pass, length);
  }
  /** 这样东西现在的字节，得是按范围改的那一种。 */
  #ranged(guid: Guid, what: string): RangedBytes {
    this.#writable(guid, what);
    const b = this.#in.blobs.get(guid);
    if (b === undefined) throw new Error(`${what}: it has no bytes`);
    if (!(b instanceof RangedBytes)) throw new Error(`${what}: its bytes (format ${JSON.stringify(b.format)}) are not the kind written by range`);
    return b;
  }
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void {
    const what = `setTableNote ${String(guid)}`;
    const d = this.#writable(guid, what);
    if (value !== undefined) this.#carries(d, "tables", what);
    if (typeof key !== "string" || !key) throw new Error(`${what}: a note key is a non-empty string, got ${JSON.stringify(key)}`);
    if (key === ATTRIBUTES_NOTE) throw new Error(`${what}: the note key ${show(ATTRIBUTES_NOTE)} is kept for the declarations of the columns, not a note`);
    if (value !== undefined && typeof value !== "string") throw new Error(`${what}: a note value is a string or undefined, got ${JSON.stringify(value)}`);
    const notes = this.#in.notes, cur = notes.get(guid) as Readonly<Record<string, string>> | undefined;
    const there = cur !== undefined && Object.prototype.hasOwnProperty.call(cur, key);
    if (value !== undefined) {
      if (cur === undefined) notes.put(pass, [], [guid], [{ [key]: value }]);
      else notes.put(pass, [guid], [key], [value]);
    } else if (!there) notes.delete(pass, [], []);   // 本来就没有：不动，照样过门和通行证
    else if (Object.keys(cur!).length === 1) notes.delete(pass, [], [guid]);   // 拿掉最后一条 = 这样东西没有说明了
    else notes.delete(pass, [guid], [key]);
  }
  copy(pass: WritePass, from: Guid, to: Guid): void {
    const what = `copy ${String(from)} → ${String(to)}`;
    const d = this.#need(from, what);
    needGuid(to, what);
    if (this.#in.assets.has(to)) throw new Error(`${what}: ${to} is already there`);
    const doc: Record<string, unknown> = { _type: d._type, _etag: null, _timestamp: null };
    if (notReadIn(d) !== undefined) def(doc, "_not_read", notReadIn(d));   // 版本不对拒读的东西跟着抄
    for (const k of Object.keys(d)) if (!RESERVED_KEYS.has(k)) def(doc, k, d[k]);
    // 表先在外面拼好（不写），拼的时候抛 = 什么都没动
    const tables: { name: string; rows: number; cols: ColumnInit[]; dead: number[] }[] = [];
    for (const domain of this.domains(from)) {
      const t = this.#in.tables.table(`${from}/${domain}`)!, end = t.end, dead: number[] = [];
      for (let r = 0; r < end; r++) if (!t.alive(r)) dead.push(r);
      const cols: ColumnInit[] = [];
      for (const spec of t.columns()) {
        const w = spec.tuple_size ?? 1, data = Float64Array.from(t.column(spec.name));
        for (const r of dead) data.fill(0, r * w, r * w + w);
        cols.push({ spec, data });
      }
      tables.push({ name: `${to}/${domain}`, rows: end, cols, dead });
    }
    // 字节也在写之前抄（第二十三刀第 4 节）：抄不了 = 抛，什么都没动
    const src = this.#in.blobs.get(from), blob = src === undefined ? undefined : src.clone();
    try {
      this.#in.assets.put(pass, [], [to], [doc as Json]);
      const notes = this.#in.notes.get(from);
      if (notes !== undefined) this.#in.notes.put(pass, [], [to], [notes]);
      for (const t of tables) {
        this.#in.tables.addTable(pass, t.name, t.rows, t.cols);
        if (t.dead.length) this.#in.tables.table(t.name)!.removeRows(pass, t.dead);
      }
      if (blob !== undefined) this.#in.blobs.set(pass, to, blob);
    } catch (e) {
      if (blob !== undefined && this.#in.blobs.get(to) !== blob) blob.release();   // 还没交给 Blobs 的那份抄的，自己还
      throw e;
    }
  }
}

export class AssetWorkpiece {
  readonly reader: AssetReader;
  readonly writer: AssetWriter;
  readonly gestures: Gestures<AssetWriter>;
  readonly history: History;
  /** 大刀第十七刀第 1 节：接在这个工件上的算出来的表的名单（表建的时候自己登记）。工件只拿着，不叫里面的任何东西。 */
  readonly derived = new DerivedDataSubscribers();
  /** 打开文件时放进去：不是一步，不进历史，不换戳，不发布；JSON 那一份往每本开着的账记一笔「整个加」。有一步开着 = 抛。 */
  readonly load: {
    asset(guid: Guid, doc: AssetDoc): void;
    table(guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void;
    blob(guid: Guid, blob: WorkpieceBlob): void;
    tableNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
  };
  /** 按类型：不算改过的地方（构造时给的那一份，冻住的）。 */
  readonly unstamped: Readonly<Record<string, UnstampedSpec>>;
  readonly #wp: Workpiece;
  readonly #in: Inner;
  readonly #rules: readonly Rule[];
  #gate: ((what: string) => string | null) | null = null;
  /** 门不让时照样放行的地方（随门一起交的）。 */
  #passes: ReadonlyMap<string, Unstamped> = new Map();
  /** 落定时补写戳的那两下正在写：门不问（这一步动过的地方落定之前的门已经照放行清单查过，戳是这一层自己的，不是谁的写）。 */
  #stamping = false;
  /** 落定之前的门翻译好的那一份，补写戳的口认同一份清单接着用。 */
  #sorted: { readonly ch: Changes; readonly t: AssetChanges } | null = null;
  /** 发布的那一份翻译过的（几个订阅的人拿同一个对象；底盘每次发布交同一个 Changes）。 */
  readonly #translated = new WeakMap<Changes, AssetChanges>();

  constructor(opts: AssetWorkpieceOptions) {
    if (!opts || typeof opts !== "object") throw new Error("AssetWorkpiece: opts is { sources, types, commands, quotaBytes?, devChecks? }");
    const src = opts.sources;
    if (!src || typeof src.mintEtag !== "function" || typeof src.now !== "function") throw new Error("AssetWorkpiece: sources is { mintEtag(), now() }");
    if (!isPlainObject(opts.types)) throw new Error("AssetWorkpiece: types is { <type name>: { tables, blob } }");
    const types = new Map<string, AssetTypeSpec>();
    for (const t of Object.keys(opts.types)) {
      if (!t) throw new Error(`AssetWorkpiece: a type name is a non-empty string, got ${JSON.stringify(t)}`);
      const sp: unknown = (opts.types as Record<string, unknown>)[t];
      if (!isPlainObject(sp) || typeof sp.tables !== "boolean" || typeof sp.blob !== "boolean" || Object.keys(sp).length !== 2) throw new Error(`AssetWorkpiece: type ${JSON.stringify(t)} is { tables: boolean, blob: boolean }`);
      types.set(t, Object.freeze({ tables: sp.tables, blob: sp.blob }));
    }
    const us = makeUnstamped(opts.unstamped, types);
    this.unstamped = us.pub;
    const wp = new Workpiece(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {});
    const inner: Inner = {
      wp, types, unstamped: us.map, domains: new Set(),
      assets: new JsonStore(wp, STORES.assets, opts.devChecks === true ? { devChecks: true } : {}),
      // 行号列指着同一样东西里的那张表：表名 = GUID + "/" + 那种图元；这句命名规则交给容器，谁指着谁由它自己记
      tables: new Arrays(wp, STORES.tables, { devChecks: opts.devChecks === true, indexTarget: (table, of) => table.slice(0, table.indexOf("/") + 1) + of }),
      blobs: new Blobs(wp, STORES.blobs),
      notes: new JsonStore(wp, STORES.tableNotes),
    };
    this.#wp = wp; this.#in = inner;
    const rules = opts.rules ?? [];
    if (!Array.isArray(rules)) throw new Error("AssetWorkpiece: rules is a list of { name, check }");
    const names = new Set<string>([INDEX_RULE_NAME, TABLE_COLUMNS_RULE_NAME]);   // 自带的两条占着这两个名字
    for (const r of rules) {
      if (!r || typeof r.name !== "string" || !r.name || typeof r.check !== "function") throw new Error("AssetWorkpiece: a rule is { name: non-empty string, check(reader, changes) }");
      if (names.has(r.name)) throw new Error(r.name === INDEX_RULE_NAME || r.name === TABLE_COLUMNS_RULE_NAME ? `AssetWorkpiece: the rule ${show(r.name)} is built in; a passed rule cannot use that name` : `AssetWorkpiece: two rules named ${r.name}`);
      names.add(r.name);
    }
    this.#rules = Object.freeze([INDEX_RULE, TABLE_COLUMNS_RULE, ...rules]);
    // 落定之前的门：不管有没有规矩都装。依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；抛了这一步照旧开着。
    //   清单在这里翻译一次（「改没改过」在翻译里分好），规矩拿的就是它；记在手上给补写戳的口接着用（它认交来的是不是同一份清单）
    // 规矩挂在每条指令之后（上岸表第 112 件，user 2026-11-30 定；落定前「如果严格查过一样的东西就不查。不然查」）：
    //   命令跑出来的一步（手势开着）= 每条命令之后都查过，落定这一刻的样子就是最后一条命令之后的样子（补写戳、填洞都在这道门之后），不再查；
    //   不是命令跑出来的一步（直接开的一步）= 没人查过，照这一步开头到现在查。
    wp.commitGate = (ch) => {
      const t = translate(inner, ch);
      const g = this.#gate, why = g && this.#anyOutsidePasses(t.assets) ? g("seal") : null;
      if (why !== null) throw new RefusedError("seal", why);
      if (this.gestures.open === null) { const ps = this.#check(t, "step"); if (ps.length) throw new RuleRefusedError(ps); }
      this.#sorted = { ch, t };
    };
    // 门：写之前先问门，让 = 走；不让 = 这一下整个落在放行清单里才放行。撤销、重做之前同样先问；不让 = 那一条动过放行清单外面的地方（或者没记）才拦
    wp.writeHook = (store, where, what) => {
      const g = this.#gate;
      if (!g || this.#stamping) return;
      const why = g(what);
      if (why === null || writeUnder(inner, this.#passes, store, where)) return;
      throw new RefusedError(what, why);
    };
    wp.turnHook = (dir, entry) => {
      const g = this.#gate;
      if (!g) return;
      const why = g(dir);
      const note = entry.note as EntryNote | undefined;
      if (why === null || (note !== undefined && !this.#anyOutsidePasses(note.places))) return;
      throw new RefusedError(dir, why);
    };
    // 落定时：改过的、还在的换戳；交回这一步有没有任何东西改过（记在那一条历史上，撤销重做时门看它）
    wp.beforeSeal = (pass, ch) => {
      const kept = this.#sorted; this.#sorted = null;
      const t = kept && kept.ch === ch ? kept.t : translate(inner, ch);
      // 改过的、落定之后还在的换戳（照 GUID 排，assets 本来就是排好的）；any = 有没有任何东西改过（删掉一样东西也算）
      const gs: Guid[] = [];
      let any = false;
      for (const [guid, a] of t.assets) if (a.stamped) { any = true; if (inner.assets.has(guid)) gs.push(guid); }
      // 接在最上面那一条后面的那一笔（第五十八刀丙 2）不许改内容：改了 = 抛（核心退回去）
      if (any && wp.open?.joinsTopHistoryStep) throw new Error(`commit: a step joined to the top history step changed content (${[...t.assets].filter(([, a]) => a.stamped).map(([g]) => g).join(", ")})`);
      // 这一条动过的地方记在它的 note 上；接在最上面那一条后面的一笔 = 并进那一条的 note（核心不换它的 note）
      const places = new Map<Guid, Places[]>();
      for (const [guid, a] of t.assets) places.set(guid, [placesOf(a)]);
      let note: EntryNote = { stamped: any, places };
      if (wp.open?.joinsTopHistoryStep) {
        const top = wp.history.peek("undo")?.note as EntryNote | undefined;
        if (top) { for (const [guid, ps] of places) { const l = top.places.get(guid); if (l) l.push(...ps); else top.places.set(guid, ps); } note = top; }
      }
      if (!gs.length) return note;
      const etag = src.mintEtag(), now = src.now();
      if (typeof etag !== "string" || !etag || typeof now !== "string" || !now) throw new Error("sources: mintEtag() and now() return non-empty strings");
      // 一共两条指令：戳一条、时刻一条，各自对着大字典带 sub（大刀第七刀第 1 节「换戳」）
      this.#stamping = true;
      try {
        inner.assets.put(pass, [], gs, gs.map(() => etag), { sub: ["_etag"] });
        inner.assets.put(pass, [], gs, gs.map(() => now), { sub: ["_timestamp"] });
      } finally { this.#stamping = false; }
      return note;
    };
    this.reader = Object.freeze(new Reader(inner));
    this.writer = Object.freeze(new Writer(inner));
    // 每条命令之后的门：照「最近一个记号到现在」查规矩，不过 = 拒这一条（手势回到最近的记号）。至少有自带的 index 那一条，所以总是查。
    this.gestures = new Gestures(wp, opts.commands, this.writer, (step) => {
      const ch = step.changedSinceMark();
      if (!ch.reports.size) return;
      const ps = this.#check(translate(inner, ch), "mark");
      if (ps.length) throw new RuleRefusedError(ps);
    });
    this.history = wp.history;
    const idle = (what: string) => { if (wp.open) throw new Error(`load ${what}: a step is open`); };
    this.load = Object.freeze({
      asset: (guid: Guid, doc: AssetDoc): void => {
        const what = `asset ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        if (!isPlainObject(doc)) throw new Error(`load ${what}: the doc is a plain object`);
        const ks = Object.keys(doc);
        if (ks[0] !== "_type" || ks[1] !== "_etag" || ks[2] !== "_timestamp") throw new Error(`load ${what}: the doc starts with _type, _etag, _timestamp (got ${ks.slice(0, 3).join(", ")})`);
        if (typeof doc._type !== "string" || !doc._type) throw new Error(`load ${what}: _type is a non-empty string`);
        for (const k of ["_etag", "_timestamp"] as const) if (doc[k] !== null && typeof doc[k] !== "string") throw new Error(`load ${what}: ${k} is a string or null`);
        const bad = badNotRead(doc);
        if (bad !== null) throw new Error(`load ${what}: ${bad}`);
        // property 的样子：名字不以下划线开头，值是字典
        for (const k of ks) {
          if (RESERVED_KEYS.has(k)) continue;
          if (!isPropertyName(k)) throw new Error(`load ${what}: ${k} starts with "_" (keys that start with "_" are not properties)`);
          if (!isPlainObject(doc[k])) throw new Error(`load ${what}: the value of property ${k} is a dictionary of fields, got ${JSON.stringify(doc[k])}`);
        }
        inner.assets.load(guid, doc as Json);
      },
      table: (guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void => {
        const what = `table ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`); needDomain(domain, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        if (notReadIn(d)?.asset !== undefined || !inner.types.get(d._type)?.tables) throw new Error(`load ${what}: type ${d._type} does not carry tables`);
        inner.tables.loadTable(`${guid}/${domain}`, rows, columns);
        inner.domains.add(domain);
      },
      blob: (guid: Guid, blob: WorkpieceBlob): void => {
        const what = `blob ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        // 整样拒读的东西：它那包不看的字节放在 blob 的位置上，不管类型
        if (notReadIn(d)?.asset === undefined && !inner.types.get(d._type)?.blob) throw new Error(`load ${what}: type ${d._type} does not carry a blob`);
        inner.blobs.load(guid, blob);
      },
      tableNotes: (guid: Guid, notes: Readonly<Record<string, string>>): void => {
        const what = `tableNotes ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        if (notReadIn(d)?.asset !== undefined || !inner.types.get(d._type)?.tables) throw new Error(`load ${what}: type ${d._type} does not carry tables`);
        if (!isPlainObject(notes) || !Object.keys(notes).length) throw new Error(`load ${what}: notes is a non-empty plain object`);
        for (const k of Object.keys(notes)) if (typeof notes[k] !== "string") throw new Error(`load ${what}: note ${JSON.stringify(k)} is not a string`);
        inner.notes.load(guid, notes as Json);
      },
    });
  }

  /** 门：交回原因 = 不让，null = 让。它只是问话：每一下写、落定、撤销重做都会问到它，所以它不许有别的动作。
   *  门不让时拦什么：不在放行清单里的写、动过放行清单外面的地方的落定、动过放行清单外面的地方的那一条历史的撤销重做。 */
  get gate(): ((what: string) => string | null) | null { return this.#gate; }
  /** 装门 / 拿掉门（null）。passes = 门不让时照样放行的地方（按类型，样子同 unstamped）；没给 = 一处都不放行。
   *  和「不算改过的地方」没关系：放行的地方写了照样可以换戳，不算改过的地方门不让时照样被拦（上岸表第 116 件，user 2026-11-30）。 */
  setGate(g: ((what: string) => string | null) | null, passes?: Readonly<Record<string, UnstampedSpec>>): void {
    if (g !== null && typeof g !== "function") throw new Error("setGate: the gate is a function or null");
    if (g === null && passes !== undefined) throw new Error("setGate: passes come with a gate");
    const map = makeUnstamped(passes, this.#in.types, "setGate: passes").map;
    this.#gate = g; this.#passes = map;
  }
  /** 这些东西动过的地方里，有没有一处不在门的放行清单里（东西不在了 = 没有类型 = 每一处都不在）。 */
  #anyOutsidePasses(assets: ReadonlyMap<Guid, AssetChange | readonly Places[]>): boolean {
    for (const [guid, a] of assets) {
      const u = specOf(this.#in, this.#passes, guid);
      for (const p of Array.isArray(a) ? (a as readonly Places[]) : [placesOf(a as AssetChange)]) if (outside(u, p)) return true;
    }
    return false;
  }
  /** 订阅「变了什么」。每次发布叫一次，交按「东西」排好的那一份（每次发布只翻译一次，几个订阅的人拿到同一个对象）。
   *  空的清单底盘不叫，这里也不叫；订阅的人抛了 = 照旧是底盘的 ListenerError（别人照样叫到）。交回退订的函数。 */
  onChanges(fn: (c: AssetChanges) => void): () => void {
    if (typeof fn !== "function") throw new Error("onChanges: fn is a function");
    const inner = this.#in, memo = this.#translated;
    return this.#wp.onChanges((c) => {
      let t = memo.get(c);
      if (!t) { t = translate(inner, c); memo.set(c, t); }
      fn(t);
    });
  }
  /** 订阅「看得见的变了」：一次发布里真相变了、或者有不交记录的参与者报了看得见的变化，就叫一次；排在 onChanges 的人之后。交回退订的函数。
   *  派生数据不订这个（它们的账只看真相）。 */
  onVisibleChanges(fn: (c: VisibleChanges) => void): () => void {
    if (typeof fn !== "function") throw new Error("onVisibleChanges: fn is a function");
    return this.#wp.onVisibleChanges((c) => fn(Object.freeze({ why: c.why, truth: c.reports.size > 0, participants: c.participants })));
  }
  /** @internal 大刀第四十六刀开头：和 onChanges 交同一份翻译好的，只是排在这一次发布的全部订阅之后（底盘的 _onAfterListeners）。只给文档的开发检查用，不对外。 */
  _afterChanges(fn: (c: AssetChanges) => void): () => void {
    if (typeof fn !== "function") throw new Error("_afterChanges: fn is a function");
    const inner = this.#in, memo = this.#translated;
    return this.#wp._onAfterListeners((c) => {
      let t = memo.get(c);
      if (!t) { t = translate(inner, c); memo.set(c, t); }
      fn(t);
    });
  }
  /** 有一步开着。 */
  get busy(): boolean { return this.#wp.open !== null; }
  // ---- 行号反查的放法（上岸表第 95 件，2026-11-29 Claude Fable 5.2；user：「由壳来说」、放法选的是「壳每次对齐时放掉别的」） ----
  // 容器的行号反查（谁指着这一行）大约和一样东西的真相一样大。被问到就建、建了就留着；工件不知道哪一样还用得着，所以放不放由上面说：
  //   问「现在哪几样东西建着」、说「放掉这一样的」。放了只是下次问到重建，答案不变。历史作废、全部扔掉时整个放掉（_releaseAllRowReferrers，document 叫）。
  /** 现在哪几样东西建着行号反查（照 GUID 排，不重）。代价 = 挂着的行号列的列数。 */
  thingsWithRowReferrers(): Guid[] {
    const out = new Set<Guid>();
    for (const t of this.#in.tables._revBuilt()) { const n = parseTableName(t); if (n) out.add(n.guid); }
    return [...out].sort(byStr);
  }
  /** 放掉这一样东西的行号反查（它名下每张表的每个行号列建着的那一份）。没有一步开着才能叫（开着 = 抛）；没建着、东西不在 = 什么都不做。 */
  releaseRowReferrers(guid: Guid): void {
    if (this.#wp.open) throw new Error(`releaseRowReferrers ${String(guid)}: a step is open`);
    needGuid(guid, "releaseRowReferrers");
    this.#in.tables._revDropWhere((t) => parseTableName(t)?.guid === guid);
  }
  /** @internal 整个放掉（每样东西的）：document 在历史作废、全部扔掉时叫。有一步开着 = 什么都不做。
   *  行号反查不是 DerivedData、不上名单，也没有可比的照片（内容对不对由容器自己的开发检查比），所以只有这一个动作（user 11-29：收成只剩「扔掉」）。 */
  _releaseAllRowReferrers(): void { if (!this.#wp.open) this.#in.tables._revDropWhere(() => true); }
  // 上岸表第 99 件（2026-11-29 Claude Fable 5.2）：原来这里的「内置列删不掉」（builtinColumns）整个口拿掉了（user 11-29：「都拿掉」）。
  /** 大刀第十六刀第 2 节、第二十三刀第 2 节：开一本「哪些东西的哪里被写过」的账。want 说要哪几栏（至少一样）：
   *  json = JSON（保留的键上的不列）；tables = 表和表的说明；blob = 字节。没要的那几个容器不开账、不花钱。
   *  rows = 表那一栏还要行号（TableTouched.rowsTouched；要和 tables 一起要，单独要 = 抛）。user 2026-12-21 批的口，设计 = ai-docs/20261221-yuanying-row-level-subscription-design.md。
   *  四个容器各开各的账，take 时按东西并起来；表名照 <GUID>/<domain> 翻成东西和 domain（只在这个文件里拼）。 */
  subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly blob?: boolean; readonly rows?: boolean }): DocumentChangeSubscription {
    if (!want || typeof want !== "object") throw new Error("subscribeChanges: want is { json?, tables?, blob?, rows? }");
    for (const k of Object.keys(want)) if (k !== "json" && k !== "tables" && k !== "blob" && k !== "rows") throw new Error(`subscribeChanges: want has no ${show(k)} (json, tables, blob, rows)`);
    for (const k of ["json", "tables", "blob", "rows"] as const) if (want[k] !== undefined && typeof want[k] !== "boolean") throw new Error(`subscribeChanges: want.${k} is true or false`);
    if (!want.json && !want.tables && !want.blob) throw new Error("subscribeChanges: want at least one of json, tables, blob");
    if (want.rows && !want.tables) throw new Error("subscribeChanges: want.rows goes with want.tables (it says which rows of the tables)");
    const inn = this.#in;
    const cj = want.json ? inn.assets.openCursor() : null, ct = want.tables ? inn.tables.openCursor({ rows: want.rows === true }) : null;
    const cn = want.tables ? inn.notes.openCursor() : null, cb = want.blob ? inn.blobs.openCursor() : null;
    return Object.freeze({
      take: (): ReadonlyMap<Guid, AssetTouched> | null => {
        // 开着的命令里不许读派生数据（第 3 刀）：它的账要到这条命令跑完、查过规矩之后才对得上
        if (this.#openRunning) throw new Error("derived data cannot be read inside an open command (read it before opening, or after the open command returns)");
        const mj = cj?.take() ?? null, mt = ct?.take() ?? null, mn = cn?.take() ?? null, mb = cb?.take() ?? null;
        if (mj === null && mt === null && mn === null && mb === null) return null;   // 账是空的：什么都不建（每个读派生数据的口都先取一次账，这一句在最热的路上；上岸表第 93 件，2026-11-29 Claude Fable 5.2）
        const acc = new Map<Guid, { json: readonly JsonTouched[]; tables: Map<string, TableTouched> | null; notes: boolean; blob: boolean }>();
        const row = (g: Guid) => { let a = acc.get(g); if (!a) acc.set(g, (a = { json: NO_TOUCH, tables: null, notes: false, blob: false })); return a; };
        if (mj) for (const [g, ts] of mj) { const kept = ts.some(onReserved) ? Object.freeze(ts.filter((t) => !onReserved(t))) : ts; if (kept.length) row(g).json = kept; }
        if (mt) for (const [name, t] of mt) { const p = parseTableName(name); if (p) { const a = row(p.guid); (a.tables ??= new Map()).set(p.domain, t); } }
        if (mn) for (const g of mn.keys()) row(g).notes = true;
        if (mb) for (const g of mb) row(g).blob = true;
        if (!acc.size) return null;
        const out = new Map<Guid, AssetTouched>();
        for (const g of [...acc.keys()].sort(byStr)) {
          const a = acc.get(g)!;
          out.set(g, Object.freeze({ json: a.json, tables: a.tables ? new Map([...a.tables].sort((x, y) => byStr(x[0], y[0]))) : NO_TABLES, notes: a.notes, blob: a.blob }));
        }
        return out;
      },
      close(): void { cj?.close(); ct?.close(); cn?.close(); cb?.close(); },
    });
  }
  /** 从头查全部规矩（打开文件之后用）。 */
  problems(): readonly RuleProblem[] { return this.#check(null, null); }

  // ---- 开着的命令（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5） ----
  /** 一条开着的命令正跑着（这时派生数据的账取不了）。 */
  #openRunning = false;
  /** @internal 开着的命令的程序开头叫（document 的票的 runOpen 里，在手势的 runOpen 跑着时）：交回点名的那几样东西的表的把手。
   *  close(check) 在程序返回或者抛了之后叫，check = 程序没抛（开发检查对账；对不上 = 抛）。assets 不是一串 GUID = 抛。 */
  _openTables(pass: WritePass, assets: readonly Guid[]): { readonly tables: OpenTables; close(check: boolean): void } {
    if (!Array.isArray(assets)) throw new Error("open command: assets is a list of GUIDs");
    for (const g of assets) needGuid(g, "open command");
    const named = new Set<Guid>(assets), inner = this.#in, writer = this.writer;
    const s = inner.tables.open(pass);
    this.#openRunning = true;
    const mine = (guid: Guid, what: string): void => { if (!named.has(guid)) throw new Error(`open command ${what}: ${String(guid)} is not one of the assets this open command was opened on`); };
    const tables: OpenTables = Object.freeze({
      table: (asset: Guid, domain: string): OpenTable | undefined => {
        mine(asset, "table");
        return isDomain(domain) ? s.table(`${asset}/${domain}`) : undefined;
      },
      addTable: (asset: Guid, domain: string, columns: readonly ColumnSpec[]): OpenTable => {
        mine(asset, "addTable");
        if (!Array.isArray(columns)) throw new Error("open command addTable: columns is a list of column declarations");
        writer.addTable(pass, asset, domain, 0, columns.map((spec) => ({ spec, data: [] })));
        return s.table(`${asset}/${domain}`)!;
      },
    });
    return Object.freeze({ tables, close: (check: boolean): void => { this.#openRunning = false; s.close(check); } });
  }
  /** since = ch 是哪一段的（"mark" = 最近一个记号到现在，"step" = 这一步开头到现在）；ch 是 null（从头查）时没有。 */
  #check(ch: AssetChanges | null, since: "step" | "mark" | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    const tables = this.#in.tables;
    const before: RuleBefore | undefined = ch === null || since === null ? undefined : (guid, domain, column) => tables.cellsBefore(since, `${guid}/${domain}`, column);
    for (const r of this.#rules) {
      const ps = r.check(this.reader, ch, before);
      if (!Array.isArray(ps)) throw new Error(`rule ${r.name}: check() returns a list of problems`);
      for (const p of ps) {
        if (!p || typeof p.detail !== "string" || (p.guid !== null && typeof p.guid !== "string")) throw new Error(`rule ${r.name}: a problem is { rule, guid: string | null, detail: string }`);
        out.push(Object.freeze({ rule: r.name, guid: p.guid, detail: p.detail }));
      }
    }
    return Object.freeze(out);
  }
}

/** 翻译里一样东西攒的那几栏。 */
interface Acc { json: readonly JsonTouched[]; tables: [string, TableChanges][] | null; added: string[] | null; removed: string[] | null; notes: boolean; blob: AssetChange["blob"] }
const NO_TOUCH: readonly JsonTouched[] = Object.freeze([]);
const NO_TABLES: ReadonlyMap<string, TableTouched> = new Map();
const NO_KINDS: readonly string[] = Object.freeze([]);
const NO_AREAS: readonly string[] = Object.freeze([]);
const REPLACED = Object.freeze({ replaced: true, areas: NO_AREAS });
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 写在头三个保留的键上（换戳那两条指令报出来的就是 at = [保留的键]、children = null）。 */
const onReserved = (t: JsonTouched) => t.at.length > 0 && typeof t.at[0] === "string" && RESERVED_KEYS.has(t.at[0]);

/** 底盘的清单 → 按「一样东西」排好的清单（第九刀）。只随这一段里变了的东西和地方涨，不扫全部的东西。
 *  「算不算改过」（stamped）只在这里分：只动了不算改过的地方 = false；拿掉了的东西没有类型 = 每一处都算。
 *  表名拆不出 GUID 和 domain = 抛（这一层自己从来不造这种名字）。 */
function translate(inner: Inner, ch: Changes): AssetChanges {
  const by = new Map<Guid, Acc>();
  const acc = (g: Guid): Acc => {
    let a = by.get(g);
    if (!a) { a = { json: NO_TOUCH, tables: null, added: null, removed: null, notes: false, blob: null }; by.set(g, a); }
    return a;
  };
  const split = (n: string) => {
    const t = parseTableName(n);
    if (!t) throw new Error(`AssetWorkpiece: the table ${JSON.stringify(n)} is not named <GUID>/<domain>`);
    return t;
  };
  const a = ch.reports.get(STORES.assets) as JsonChanges | undefined;
  if (a) for (const c of a.changed) {
    const x = acc(c.key);
    x.json = c.touched.some(onReserved) ? Object.freeze(c.touched.filter((t) => !onReserved(t))) : c.touched;
  }
  const g = ch.reports.get(STORES.tables) as ArraysChanges | undefined;
  if (g) {
    for (const n of g.tablesAdded) { const t = split(n); (acc(t.guid).added ??= []).push(t.domain); }
    for (const n of g.tablesRemoved) { const t = split(n); (acc(t.guid).removed ??= []).push(t.domain); }
    for (const [n, tc] of g.tables) { const t = split(n); (acc(t.guid).tables ??= []).push([t.domain, tc]); }
  }
  const b = ch.reports.get(STORES.blobs) as BlobsChanges | undefined;
  if (b) for (const c of b.changed) acc(c.key).blob = c.before !== c.after ? REPLACED : Object.freeze({ replaced: false, areas: Object.freeze((c.inside?.areas ?? NO_AREAS).slice()) });
  const n = ch.reports.get(STORES.tableNotes) as JsonChanges | undefined;
  if (n) for (const c of n.changed) acc(c.key).notes = true;
  const assets = new Map<Guid, AssetChange>();
  for (const guid of [...by.keys()].sort(byStr)) {
    const x = by.get(guid)!, u = unstampedOf(inner, guid);
    const tables = new Map((x.tables ?? []).sort((p, q) => byStr(p[0], q[0])));
    const tablesAdded = x.added ? Object.freeze(x.added.sort(byStr)) : NO_KINDS, tablesRemoved = x.removed ? Object.freeze(x.removed.sort(byStr)) : NO_KINDS;
    const stamped = outside(u, placesOf({ json: x.json, tables, tablesAdded, tablesRemoved, notes: x.notes, blob: x.blob }));
    assets.set(guid, Object.freeze({ json: x.json, tables, tablesAdded, tablesRemoved, notes: x.notes, blob: x.blob, stamped }));
  }
  return Object.freeze({ why: ch.why, assets });
}
/** 一样东西在一段里动过的地方，只留判「在不在一张清单里」要的那几样（不带行号，只随动过的东西和列涨）。 */
interface Places {
  readonly json: readonly JsonTouched[];
  /** 表的说明变了、加了表、拿掉了表、加了行、删了行：哪张清单都不收。填洞总是跟着删行来的，不用单独看。 */
  readonly structural: boolean;
  /** 动过、加了、拿掉的列："<domain>.<列名>"。 */
  readonly columns: readonly string[];
  readonly blob: AssetChange["blob"];
}
function placesOf(a: Omit<AssetChange, "stamped">): Places {
  let structural = a.notes || a.tablesAdded.length > 0 || a.tablesRemoved.length > 0;
  const columns: string[] = [];
  for (const [domain, t] of a.tables) {
    if (t.added.length || t.removed.length) structural = true;
    for (const cs of [t.columns, t.columnsAdded, t.columnsRemoved]) for (const c of cs) columns.push(`${domain}.${c}`);
  }
  return { json: a.json, structural, columns, blob: a.blob };
}
/** 这样东西动过的地方有没有一处不在清单 u 里（有 = true）。u 没有 = 每一处都不在。「算不算改过」和「门放不放行」都只用这一个判法。 */
function outside(u: Unstamped | undefined, p: Places): boolean {
  if (p.structural) return true;
  if (p.json.length > 0 && !unstampedTouch(u, p.json)) return true;
  if (p.columns.some((c) => !u || !u.columns.has(c))) return true;
  return p.blob !== null && (p.blob.replaced || !p.blob.areas.length || p.blob.areas.some((ar) => !u || !u.areas.has(ar)));
}
/** 记在一条历史上的（核心的 Entry.note）：这一条有没有东西改过；每样东西动过的地方（门不让时撤销重做照它判放不放行）。
 *  接在这一条后面的几笔把动过的地方并进来（places 是这个文件自己的，不冻）。 */
interface EntryNote { readonly stamped: boolean; readonly places: Map<Guid, Places[]> }
