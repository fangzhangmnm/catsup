// src/document-model/asset-workpiece/index.ts —— 三维的工件（大刀第四刀第 5 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；第五、七、八、九、十五、十六刀改过（edited 2026-11-23）；第十七刀加算出来的表的名单（derived）、load 记进账（edited 2026-11-24）。
// 只 import src/document-model/undo/index.ts 和 src/document-model/derived/index.ts。这一层只说数据的话：清单只说写过哪里，算出来的表各开一本账（subscribeChanges()）；
//   JSON 里的意思（哪里指着哪一样、改指）在 src/document-model/dependency。保留的键对外叫 RESERVED_KEYS。
// 一份工件里有很多样东西：一样 = GUID + 类型 + 一份 JSON，可以带几张表（按 domain 分），可以带一个 blob。
// 存法（统筹定的）：四个撤销库的组件，构造时一次挂好 —— assets（JSON，内容）/ tables（稠密数组，表名 <GUID>/<domain>）/
//   blobs（GUID → 至多一个 blob）/ table-notes（JSON，内容：GUID → 「字符串 → 字符串」，表的说明，
//   原样、不拆、不解；大刀第五刀第 2 节）。四个名字和表名怎么拼只在这个文件里，不往外交。
// 「变了什么」（第九刀，2026-11-23）：底盘按组件报的清单，这一层翻译一次（translate），往上只交按「一样东西」排好的 AssetChanges——
//   订阅的人、规矩、换戳都拿它；「哪些东西改过、要换戳」只在翻译里分一处（每样东西的 stamped）。
// 第八刀第 3、4 节（2026-11-23）：不按东西分的那一份拿掉了（要不换戳的地方写进东西自己的 JSON、登记在 unstamped 里）；
//   类型只是名字的清单，哪种类型能带什么这一层不管；几张表的组件改叫 tables。
// 核心的工件、那一步不对外：这个类和四个面上都摸不到（自己的字段用 #）。
// 戳（_etag / _timestamp）：落定时经核心的 beforeSeal 补写进同一步，一步铸一对；规矩：经核心的 commitGate，落定之前查。
// 一样东西有哪几张表：不扫全部的表名，记一份「用过的 domain」（只增不减，永远是超集），挨个问 <GUID>/<domain> 在不在 ——
//   只随 domain 的个数涨，不随东西的个数涨；表只经这里的写和 load 进来，撤销、重做、回到记号带回来的也是用过的 domain。
// 不算改过的地方（大刀第八刀第 3 节）：构造时按类型给一张清单（unstamped）。一下写算不算改过只有一个判法（unstampedWrite / unstampedTouch
//   两头同一个前缀比法）：只动了不算改过的地方 = 不换戳；门（gate）不让时，不算改过的写照样能写，算改过的抛 RefusedError；
//   撤销、重做那一条落定时记了「改过没有」（核心的 note），门不让时只拦改过的那一条。edited 2026-11-23 by Claude Opus 5.5
// 落定（第八刀之后的小修第一处）：落定之前的门依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；
//   「改没改过」只分一次，门里分完记在手上，补写戳的口认交来的是不是同一份清单、是就接着用；补写的口只写戳、交回 note，不拦。
//   零个目标的放、删（ids 空、没给 by）什么都不写 = 一律不算改过（第四处）。edited 2026-11-23 by Claude Opus 5.5（第八刀之后的小修）
// 自带的规矩 "index"（大刀第二十四刀第 2 节，edited 2026-11-25 by Claude Opus 5.5）：不用装、关不掉，排在递进来的规矩前面；
//   行号列（type "index"，of = T）：这样东西有 T 这种图元的表，每个活着的行、每个有值的格指着 T 里活着的一行；一样东西点名第一处。
//   落定前照这一步的差查（只看表动过的东西；这一列没写过、没加行、T 的死活和整张没动过 = 不扫数组），problems() 从头查。
//   只在照差查时多查一件（第二十四刀「补」）：T 的表这一步整张换了（既拿掉又加上），而指着它的行号列不是这一步新的、还有活着的有值的格。
// 读的面上的 modifiedInStep（小刀「留着的数据照戳认」，edited 2026-11-26 by Claude Opus 5.5）：照开着的这一步的账（和换戳同一本、同一个分法）答
//   这样东西算改过的地方写过没有。这个口的全部承诺：答 false = 它算改过的那些地方就是它的戳（_etag）说的那一份。
//   填洞那一族（edited 2026-11-27 by Claude Opus 5.5）：这一步里号变过（落定时填洞搬过行：TableChanges.moved）也答 true——号变了不换戳，
//   照戳留着的是按旧号算的；和换不换戳是两段代码（renumbered 一段、translate 里 stamped 一段），不共用判断。

import { Arrays, Blobs, Gestures, JsonStore, RangedBytes, RefusedError, Workpiece, show } from "../undo/index.ts";
import { DerivedList } from "../derived/index.ts";
import type { ArraysChanges, ArraysWriteSite, ArrayTable, BlobsChanges, BlobsWriteSite, Changes, ColumnInit, ColumnSpec, CommandTable, History, Json, JsonChanges, JsonId, JsonPath, JsonStep, JsonTouched, JsonWriteSite, TableChanges, TableTouched, WorkpieceBlob, WritePass } from "../undo/index.ts";

/** 保留的键（这一层自己写：类型、戳）。经放、插、删写不到；清单的 json 里写在它们上面的不列。 */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(["_type", "_etag", "_timestamp"]);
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
 *    哪样东西 → 哪张表的哪一列（外加三个旗子：整张换了、加删过行、列有增删）/ JSON 的哪一处 / 字节块动过。不到行，不带内容，不分先后，同一处写多少次只有一笔。
 *  交出来的是按东西分好包的（一样东西一个 AssetTouched）。写的时候不跑订阅的人的代码：只记，等人来取。 */
export interface DocumentChangeSubscription {
  /** 交出来并清账（照 GUID 排好）。没有 = null。可以多报，不许漏（同底层的几本账）。只动了保留的键的东西不出现。 */
  take(): ReadonlyMap<Guid, AssetTouched> | null;
  /** 不再记。 */
  close(): void;
}
export type { JsonId, JsonPath, JsonStep, JsonTouched, TableChanges, TableTouched } from "../undo/index.ts";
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
  /** 这样东西在现在开着的这一步里，「算改过」的地方被写过没有（小刀「留着的数据照戳认」，统筹 11-26 起的名字，user 可以改）。
   *  照这一步的账答，和落定时换不换戳同一本账、同一个分法（translate 的 stamped）：开头到现在算改过的地方变了 = true；
   *  只写了不算改过的地方 = false；退回记号把那几笔退掉之后、账上没有了 = false；写了又写回去、和这一步开头一样 = false（账是比内容的，落定时也不换戳）。
   *  没有开着的步 = false。这样东西不在 = false。
   *  false 的意思（这个口的全部承诺）：这样东西算改过的那些地方，就是它的戳（_etag）说的那一份。
   *  代价：问一次 = 把这一步的账翻译一次，随这一步写过的地方涨，不随东西的多少涨；没有开着的步 = 不花。 */
  modifiedInStep(guid: Guid): boolean;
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
  addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
  removeTable(pass: WritePass, guid: Guid, domain: string): void;
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
  /** 放上或者整个换成一份按范围改的字节（抄一份进去，之后改交进来的那份不影响它）。这样东西不在、类型不许带字节 = 抛，什么都没动（大刀第二十八刀，统筹 11-26 定的名字）。 */
  setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void;
  /** 从 offset 起写进 bytes。现在的字节得是按范围改的那一种，写的范围得整个在现在的长度以内；不是 / 越界 = 抛，什么都没动。 */
  writeBlobRange(pass: WritePass, guid: Guid, offset: number, bytes: Uint8Array): void;
  /** 改长度（变长补 0，变短截掉）。现在的字节得是按范围改的那一种；不是 = 抛，什么都没动。 */
  setBlobLength(pass: WritePass, guid: Guid, length: number): void;
  /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。键叫 index_of = 抛（留给行号列的声明）。 */
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
  /** 抄一样东西到一个新的 GUID：JSON、表、说明、字节（字节 = blob.clone()）；抄完两边互不影响。抄不了（字节不会抄）= 抛，什么都没动。 */
  copy(pass: WritePass, from: Guid, to: Guid): void;
}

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

export interface RuleProblem { readonly rule: string; readonly guid: Guid | null; readonly detail: string }
export interface Rule {
  readonly name: string;
  /** 它问名单上的哪几张表（可省；大刀第二十二刀第 2 节）。工件自己不看这一格；document 装到最后查：都在名单上、都承重。 */
  readonly asks?: readonly string[];
  /** reader = 现在的样子（一步开着时含这一步写的）。changes = 这一步开头到现在变了什么（why 是 "step"）；null = 从头查全部。 */
  check(reader: AssetReader, changes: AssetChanges | null): readonly RuleProblem[];
}
export class RuleRefusedError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super(`refused by rules: ${problems.map((p) => `${p.rule}${p.guid ? ` (${p.guid})` : ""}: ${p.detail}`).join("; ")}`);
    this.name = "RuleRefusedError";
    this.problems = Object.freeze(problems.slice());
  }
}

/** 说明的键不许叫这个（第二十四刀，统筹 11-26 审第 3 段）：它是行号列这种列类型的声明的名字，工件自己留着；写的面当场拒，文件库写出去时那一道是第二层。 */
const INDEX_OF_NOTE = "index_of";
/** 自带的那条规矩的名字（第二十四刀第 2 节）。递进来的规矩不许叫这个。 */
const INDEX_RULE_NAME = "index";
/** 一张表里这一列有没有活着的、有值的格。 */
function anyLiveValue(t: ArrayTable, column: string): boolean {
  const has = t.has(column), end = t.end;
  for (let r = 0; r < end; r++) if (t.alive(r) && (!has || has[r] === 1)) return true;
  return false;
}
/** 一列里这些行（null = 全部活着的行）的每一格都指着 T 里活着的一行；不是 = 第一处的说法。 */
/** 乙 5（第五十八刀）：「这一列指着同一样东西里的哪张表」只在这一处说——行号列（type index）交回它声明的那种图元（of），别的列交回 null。
 *  落定前的规矩、写成字节的那一头、填洞都问它。 */
export function rowNumberTarget(spec: ColumnSpec): string | null { return spec.type === "index" ? spec.of! : null; }
function scanIndex(t: ArrayTable, column: string, w: number, target: ArrayTable, to: string, rows: Iterable<number> | null): string | null {
  const data = t.column(column), has = t.has(column);
  const one = (row: number): string | null => {
    if (!t.alive(row) || (has && has[row] !== 1)) return null;
    for (let j = 0; j < w; j++) { const x = data[row * w + j]; if (!target.alive(x)) return `row ${row}: ${x} is not a live row of ${to}`; }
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
        if (target && replaced && !colNew && anyLiveValue(t, spec.name)) return `${full} still holds row numbers of the ${to} table that this step replaced`;
      }
      if (!target) return `${full}: of ${show(to)} is not a domain it has`;
      const d = scanIndex(t, spec.name, spec.width ?? 1, target, to, rows);
      if (d) return `${full} ${d}`;
    }
  }
  return null;
}
/** 自带的规矩（第二十四刀第 2 节）。changes = null 从头查全部；不是 = 只查这一步表动过的东西。 */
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

/** 一种类型里不算改过的地方：只动了它们不换戳；门不让时它们照样能写。 */
export interface UnstampedSpec {
  /** 表里的列："<domain>.<列名>"。 */
  readonly columns?: readonly string[];
  /** JSON 里的地方：从这样东西的 JSON 的根起的一条路。一步 = 字典的键，或者 { by } = 对着 by 的清单里的每一项。至少一步；第一步不许是头三个保留的键。 */
  readonly paths?: readonly (readonly (string | { readonly by: string })[])[];
  /** 它带的 blob 里面的哪几块。 */
  readonly areas?: readonly string[];
}

/** 一种类型里derivedEditTime 列（第 62 刀，2026-11-27 Claude Opus 5.5；名字暂定）：从真相算得出来、只在程序开着时有的几列。
 *  在戳这件事上是普通的列（写了照样换戳；和 unstamped 两张清单互不相干）。第 66 刀起：打开文件不建，进编辑态（enterEditTime）时从真相建、出编辑态时拿掉，都不是一步。
 *  名单上按类型一行（derivedEditTime:<类型>，承重）：拍照 = photo(现在表里的这几列)，从头算 = photo(build())；两边都没有这几列 = null。 */
export interface DerivedEditTimeSpec {
  /** 这几列："<domain>.<列名>"。 */
  readonly columns: readonly string[];
  /** 从真相从头算：按 domain 交那几列（长度照那张表现在的末尾）；那张表在、登记了的列就都得交；表不在的 domain 不交。
   *  读不懂 = 一句原因（不装这几列；东西照样在）。只许读 reader 里的真相，不许读这几列自己。
   *  null = 这一样东西没有这几列（同一类型里不是每一样都有：第 62 刀第 2 步，定义里只有网格体有邻接）；不算读不懂。 */
  build(reader: AssetReader, guid: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null;
  /** 拍照：cells(domain, 列名) = 那一列的格（没有这一列 = null）。普通的 JSON；同样的内容拍出来逐字一样。 */
  photo(reader: AssetReader, guid: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json;
}
/** 一列的格：data 照行号 × 宽；has = 带「有没有」的列每行一格，不带 = null。 */
export interface DerivedEditTimeCells { readonly data: ArrayLike<number>; readonly has: ArrayLike<number> | null }

export interface AssetWorkpieceOptions {
  readonly sources: Sources;
  /** 类型的名字（第八刀第 1 节：只是名字的清单；哪种类型能带什么，这一层不管）。 */
  readonly types: readonly string[];
  /** 按类型：不算改过的地方。没给 = 每一处都算改过。类型没登记、样子不对 = 构造时抛。 */
  readonly unstamped?: Readonly<Record<string, UnstampedSpec>>;
  /** 按类型：derivedEditTime 列（见 DerivedEditTimeSpec）。没给 = 没有。类型没登记、样子不对、和 unstamped 的列重了 = 构造时抛。 */
  readonly derivedEditTime?: Readonly<Record<string, DerivedEditTimeSpec>>;
  /** 按类型：内置列（"<domain>.<列名>"；user 2026-11-28 定名，Claude Fable 5.2）——这种类型的东西读不读得懂靠的那几列。
   *  这一层只管一件事：删不掉（removeColumn = 拒，和在不在编辑态无关；类型也就改不了，改类型只有删了再加一条路）。整张表拿掉不拦。
   *  不保证「一定有」：缺了由读它的那一层说读不懂。类型没登记、样子不对、和 derivedEditTime 的列重了 = 构造时抛。 */
  readonly builtinColumns?: Readonly<Record<string, readonly string[]>>;
  readonly commands: CommandTable<AssetWriter>;
  readonly rules?: readonly Rule[];
  readonly quotaBytes?: number;
  readonly devChecks?: boolean;
}

/** 五个组件和几份账，只在这个文件里传。 */
interface Inner {
  readonly wp: Workpiece;
  readonly assets: JsonStore; readonly tables: Arrays; readonly blobs: Blobs; readonly notes: JsonStore;
  readonly types: ReadonlySet<string>;
  /** 类型 → 不算改过的地方（查的那一份）。 */
  readonly unstamped: ReadonlyMap<string, Unstamped>;
  /** 类型 → derivedEditTime 列（登记的那一份）。 */
  readonly derivedEditTime: ReadonlyMap<string, DerivedEditTimeSpec>;
  /** 类型 → 内置列（"<domain>.<列名>"）。 */
  readonly builtinColumns: ReadonlyMap<string, ReadonlySet<string>>;
  /** 用过的 domain（只增不减）。 */
  readonly domains: Set<string>;
}

/** 一条路上的一步：键，或者「对着 by 的清单里的一项」（is 没给 = 这张清单里的某一项，身份用不上）。 */
type PStep = string | { readonly by: string };
interface Unstamped { readonly columns: ReadonlySet<string>; readonly paths: readonly (readonly PStep[])[]; readonly areas: ReadonlySet<string> }
const NO_IS: unique symbol = Symbol("no is");

/** 构造时查样子、冻住：交回对外读的那一份和查的那一份。 */
function makeUnstamped(raw: unknown, types: ReadonlySet<string>): { pub: Readonly<Record<string, UnstampedSpec>>; map: Map<string, Unstamped> } {
  const pub: Record<string, UnstampedSpec> = {}, map = new Map<string, Unstamped>();
  if (raw === undefined) return { pub: Object.freeze(pub), map };
  const bad: (m: string) => never = (m) => { throw new Error(`AssetWorkpiece: unstamped: ${m}`); };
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

/** 构造时查derivedEditTime 列的样子、冻住。 */
function makeDerivedEditTime(raw: unknown, types: ReadonlySet<string>, unstamped: ReadonlyMap<string, Unstamped>): Map<string, DerivedEditTimeSpec> {
  const map = new Map<string, DerivedEditTimeSpec>();
  if (raw === undefined) return map;
  const bad: (m: string) => never = (m) => { throw new Error(`AssetWorkpiece: derivedEditTime: ${m}`); };
  if (!isPlainObject(raw)) bad("a plain object of type → { columns, build, photo }");
  for (const t of Object.keys(raw as object)) {
    if (!types.has(t)) bad(`type ${JSON.stringify(t)} is not registered`);
    const sp = (raw as Record<string, unknown>)[t] as Record<string, unknown>;
    if (!sp || typeof sp !== "object") bad(`${t}: an object of { columns, build, photo }`);
    if (typeof sp.build !== "function" || typeof sp.photo !== "function") bad(`${t}: build and photo are functions`);
    const cs = sp.columns;
    if (!Array.isArray(cs) || !cs.length || cs.some((x) => typeof x !== "string" || !(x.indexOf(".") > 0 && x.indexOf(".") < x.length - 1 && !x.slice(0, x.indexOf(".")).includes("/")))) bad(`${t}: columns is a non-empty list of "<domain>.<column>" strings`);
    if (new Set(cs as string[]).size !== cs.length) bad(`${t}: a column is listed twice`);
    const us = unstamped.get(t);
    for (const c of cs as string[]) if (us?.columns.has(c)) bad(`${t}: ${c} is also in unstamped (the two lists do not share columns)`);
    const build = sp.build as DerivedEditTimeSpec["build"], photo = sp.photo as DerivedEditTimeSpec["photo"];
    map.set(t, Object.freeze({ columns: Object.freeze((cs as string[]).slice()), build: (r: AssetReader, g: Guid) => build(r, g), photo: (r: AssetReader, g: Guid, c: Parameters<DerivedEditTimeSpec["photo"]>[2]) => photo(r, g, c) }));
  }
  return map;
}
/** 构造时查内置列的样子。 */
function makeBuiltinColumns(raw: unknown, types: ReadonlySet<string>, det: ReadonlyMap<string, DerivedEditTimeSpec>): Map<string, ReadonlySet<string>> {
  const map = new Map<string, ReadonlySet<string>>();
  if (raw === undefined) return map;
  const bad: (m: string) => never = (m) => { throw new Error(`AssetWorkpiece: builtinColumns: ${m}`); };
  if (!isPlainObject(raw)) bad("a plain object of type → list of \"<domain>.<column>\"");
  for (const t of Object.keys(raw as object)) {
    if (!types.has(t)) bad(`type ${JSON.stringify(t)} is not registered`);
    const cs = (raw as Record<string, unknown>)[t];
    if (!Array.isArray(cs) || !cs.length || cs.some((x) => typeof x !== "string" || !(x.indexOf(".") > 0 && x.indexOf(".") < x.length - 1 && !x.slice(0, x.indexOf(".")).includes("/")))) bad(`${t}: a non-empty list of "<domain>.<column>" strings`);
    if (new Set(cs as string[]).size !== cs.length) bad(`${t}: a column is listed twice`);
    for (const c of cs as string[]) if (det.get(t)?.columns.includes(c)) bad(`${t}: ${c} is also a derivedEditTime column (a derived column is not built in)`);
    map.set(t, new Set(cs as string[]));
  }
  return map;
}
const splitCol = (full: string): [string, string] => { const i = full.indexOf("."); return [full.slice(0, i), full.slice(i + 1)]; };
/** 这样东西现在表里的derivedEditTime 列；一列都没有 = null。 */
function derivedEditTimeNow(inner: Inner, guid: Guid, sp: DerivedEditTimeSpec): ((domain: string, column: string) => DerivedEditTimeCells | null) | null {
  let any = false;
  for (const full of sp.columns) { const [d, c] = splitCol(full); const t = inner.tables.table(`${guid}/${d}`); if (t && t.columns().some((x) => x.name === c)) { any = true; break; } }
  if (!any) return null;
  return (d, c) => {
    const t = inner.tables.table(`${guid}/${d}`);
    if (!t || !t.columns().some((x) => x.name === c)) return null;
    return { data: t.column(c), has: t.has(c) };
  };
}
/** 放进表的派生列一律带「不进记录」（2026-11-28 Claude Fable 5.2）。 */
function excludedCols(cs: readonly ColumnInit[]): ColumnInit[] { return cs.map((c) => ({ ...c, spec: { ...c.spec, excludedInUndoHistory: true } })); }
/** 这样东西现在表里挂着的派生列，按 domain（第 66 刀：出编辑态时拿掉、进之前清干净用）。 */
function derivedEditTimePresent(inner: Inner, guid: Guid, sp: DerivedEditTimeSpec): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const full of sp.columns) {
    const [d, c] = splitCol(full), t = inner.tables.table(`${guid}/${d}`);
    if (t && t.columns().some((x) => x.name === c)) { const l = out.get(d) ?? []; l.push(c); out.set(d, l); }
  }
  return out;
}
/** build 交回来的查成 cells；交回来的不对（不是登记的列、表不在、登记了的列少交了）= 抛。一列都没有 = null。 */
function derivedEditTimeBuilt(inner: Inner, guid: Guid, sp: DerivedEditTimeSpec, b: Readonly<Record<string, readonly ColumnInit[]>>): Map<string, ColumnInit[]> {
  const where = `AssetWorkpiece derivedEditTime ${String(guid)}`;
  if (!isPlainObject(b)) throw new Error(`${where}: build returns { <domain>: ColumnInit[] } or a reason string`);
  const want = new Set(sp.columns), out = new Map<string, ColumnInit[]>();
  for (const d of Object.keys(b)) {
    const cs = b[d];
    if (!Array.isArray(cs)) throw new Error(`${where}: build: ${d} is a list of columns`);
    if (!inner.tables.table(`${guid}/${d}`)) throw new Error(`${where}: build gave columns for domain ${d}, which this asset has no table for`);
    for (const c of cs) {
      const name = c?.spec?.name;
      if (typeof name !== "string" || !want.has(`${d}.${name}`)) throw new Error(`${where}: build gave ${d}.${String(name)}, which is not a registered derivedEditTime column`);
    }
    out.set(d, cs.slice());
  }
  for (const full of sp.columns) {
    const [d, c] = splitCol(full);
    if (inner.tables.table(`${guid}/${d}`) && !(out.get(d) ?? []).some((x) => x.spec.name === c)) throw new Error(`${where}: build did not give ${full} (the table is there)`);
  }
  return out;
}
/** 这样东西的类型的清单；这样东西不在、类型没清单 = undefined（= 每一处都算改过）。 */
function unstampedOf(inner: Inner, guid: unknown): Unstamped | undefined {
  if (typeof guid !== "string") return undefined;
  const d = inner.assets.get(guid) as AssetDoc | undefined;
  return d ? inner.unstamped.get(d._type) : undefined;
}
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
/** 写之前：这一下写算不算改过（不算 = true）。组件交来的 where 照它自己的样子读。 */
function unstampedWrite(inner: Inner, store: string, where: unknown): boolean {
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
  modifiedInStep(guid: Guid): boolean {
    const s = this.#in.wp.open;
    if (s === null || !this.#in.assets.has(guid)) return false;
    const a = translate(this.#in, s.changed()).assets.get(guid);
    return a !== undefined && (a.stamped || renumbered(a));
  }
}

/** 窄的读法（大刀第四十三刀，edited 2026-11-26 by Claude Opus 5.5）：照戳留着的数据算的时候用。长得和读的面一样，只读得到 self 这一样东西里算改过的地方：
 *  读别的东西（含 guids()、has 别的）= 抛；读不算改过的列（columns() 也不列它们）、JSON 里不算改过的路（读它的上一层也算）= 抛；整份 JSON（空的路）= 抛，照路读；
 *  带的 blob 里有不算改过的块 = blob() 抛；写 = 抛。close() 之后什么都抛（compute 一返回就作废）。凭的是同一张 unstamped 清单（unstampedOf）。 */
const NARROW = "照戳留着的数据只许读这一样东西里算改过的地方";
interface NarrowGuard { ok(what: string): void; no(what: string): never; hiddenCol(domain: string, col: string): boolean; readonly self: Guid }
/** 窄的读法交出去的表。做成类、方法挂在原型上（不是每次一份闭包）：读表的代码（readMesh 之类）在窄的读法和真表上是同一批调用点，
 *  闭包会把那几个调用点弄成多态，之后每一帧读真表也跟着慢（大刀第四十三刀量出来的：一万面的球拖一帧 3.2 → 4.9 ms）。 */
class NarrowTable {
  readonly #t: ArrayTable; readonly #d: string; readonly #g: NarrowGuard;
  constructor(t: ArrayTable, domain: string, g: NarrowGuard) { this.#t = t; this.#d = domain; this.#g = g; Object.freeze(this); }
  #col(n: string, what: string): void { this.#g.ok(what); if (this.#g.hiddenCol(this.#d, n)) this.#g.no(`${this.#g.self} 的 ${this.#d}.${n}`); }
  #w(what: string): never { this.#g.ok(what); return this.#g.no(`${what}（算的时候不许写）`); }
  get name(): string { this.#g.ok("table.name"); return this.#t.name; }
  get end(): number { this.#g.ok("table.end"); return this.#t.end; }
  get count(): number { this.#g.ok("table.count"); return this.#t.count; }
  alive(row: number): boolean { this.#g.ok("table.alive"); return this.#t.alive(row); }
  columns(): ReturnType<ArrayTable["columns"]> { this.#g.ok("table.columns"); return Object.freeze(this.#t.columns().filter((c) => !this.#g.hiddenCol(this.#d, c.name))); }
  column(n: string): ReturnType<ArrayTable["column"]> { this.#col(n, `column(${n})`); return this.#t.column(n); }
  has(n: string): ReturnType<ArrayTable["has"]> { this.#col(n, `has(${n})`); return this.#t.has(n); }
  addRows(): never { return this.#w("addRows"); }
  removeRows(): never { return this.#w("removeRows"); }
  set(): never { return this.#w("set"); }
  setHas(): never { return this.#w("setHas"); }
  addColumn(): never { return this.#w("addColumn"); }
  removeColumn(): never { return this.#w("removeColumn"); }
  touch(): never { return this.#w("touch"); }
}
function narrowReaderOf(inner: Inner, self: Guid): { readonly reader: AssetReader; close(): void } {
  const full = new Reader(inner), us = unstampedOf(inner, self);
  let live = true;
  const no = (what: string): never => { throw new Error(`${NARROW}：${what}`); };
  const ok = (what: string): void => { if (!live) no(`${what}（compute 已经返回，这个读法作废了）`); };
  const mine = (g: Guid, what: string): void => { ok(what); if (g !== self) no(`${what}（读了别的东西 ${String(g)}，这一样是 ${self}）`); };
  const hiddenCol = (domain: string, col: string): boolean => us !== undefined && us.columns.has(`${domain}.${col}`);
  const hiddenPath = (path: JsonPath): boolean => {
    if (!us) return false;
    next: for (const p of us.paths) {
      for (let i = 0; i < Math.min(p.length, path.length); i++) {
        const a = p[i], b = path[i];
        if (typeof a === "string") { if (a !== b) continue next; }
        else if (typeof b !== "object" || b === null || b.by !== a.by) continue next;
      }
      return true;   // 一条清单里的路是它的前缀，或者它是清单里一条路的前缀（读上一层也读到了）
    }
    return false;
  };
  const guard: NarrowGuard = { ok, no, hiddenCol, self };
  const table = (t: ArrayTable, domain: string): ArrayTable => new NarrowTable(t, domain, guard) as unknown as ArrayTable;
  const reader: AssetReader = Object.freeze({
    has: (g: Guid) => { mine(g, `has(${String(g)})`); return full.has(g); },
    guids: (): IterableIterator<Guid> => no("guids()（列出所有的东西）"),
    find: (g: Guid, path: JsonPath) => {
      mine(g, `find(${String(g)})`);
      if (!Array.isArray(path)) throw new Error(`find ${String(g)}: a path is an array of steps`);
      if (!path.length) no(`find(${String(g)}, [])（整份 JSON；照路读）`);
      if (hiddenPath(path)) no(`find(${String(g)}, ${JSON.stringify(path)})`);
      return full.find(g, path);
    },
    domains: (g: Guid) => { mine(g, `domains(${String(g)})`); return full.domains(g); },
    table: (g: Guid, domain: string) => { mine(g, `table(${String(g)}, ${domain})`); const t = full.table(g, domain); return t && table(t, domain); },
    referrers: (g: Guid, domain: string, row: number, each: (domain: string, column: string, row: number, part: number) => void) => {
      mine(g, `referrers(${String(g)}, ${domain})`);
      full.referrers(g, domain, row, (d, c, r, j) => { if (!hiddenCol(d, c)) each(d, c, r, j); });
    },
    blob: (g: Guid) => { mine(g, `blob(${String(g)})`); if (us && us.areas.size) no(`blob(${String(g)})（它带的 blob 里有不算改过的块）`); return full.blob(g); },
    tableNotes: (g: Guid) => { mine(g, `tableNotes(${String(g)})`); return full.tableNotes(g); },
    modifiedInStep: (g: Guid) => { mine(g, `modifiedInStep(${String(g)})`); return full.modifiedInStep(g); },
  });
  return Object.freeze({ reader, close() { live = false; } });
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
  }
  /** 三种动作的地址：这样东西得在；头三个保留的键不许碰（at 空 = ids 里不许有；at 不空 = 第一步不许是）。交回 JSON 组件那边的 at。 */
  #at(guid: Guid, at: JsonPath, ids: readonly JsonId[] | null, what: string): JsonPath {
    this.#need(guid, what);
    if (!Array.isArray(at)) throw new Error(`${what}: at is an array of steps`);
    if (at.length) { if (typeof at[0] === "string" && RESERVED_KEYS.has(at[0])) throw new Error(`${what}: ${at[0]} is reserved (only the asset workpiece writes it)`); }
    else if (ids && Array.isArray(ids)) for (const id of ids) if (typeof id === "string" && RESERVED_KEYS.has(id)) throw new Error(`${what}: ${id} is reserved (only the asset workpiece writes it)`);
    return [guid, ...at];
  }

  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void {
    const what = `add ${String(guid)}`;
    needGuid(guid, what);
    if (this.#in.assets.has(guid)) throw new Error(`${what}: already there`);
    if (typeof type !== "string" || !this.#in.types.has(type)) throw new Error(`${what}: type ${JSON.stringify(type)} is not registered`);
    if (properties !== undefined && !isPlainObject(properties)) throw new Error(`${what}: properties is a plain object`);
    const doc: Record<string, unknown> = { _type: type, _etag: null, _timestamp: null };
    if (properties) for (const k of Object.keys(properties)) { this.#propName(k, what); def(doc, k, properties[k]); }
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
    this.#in.assets.put(pass, this.#at(guid, at, ids, `put ${String(guid)}`), ids, values, opts);
  }
  insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void {
    this.#in.assets.insert(pass, this.#at(guid, at, null, `insert ${String(guid)}`), items, opts);
  }
  delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void {
    this.#in.assets.delete(pass, this.#at(guid, at, ids, `delete ${String(guid)}`), ids, opts);
  }
  addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable {
    const what = `addTable ${String(guid)}`;
    this.#need(guid, what); needDomain(domain, what);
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
    this.#need(guid, what);
    this.#in.blobs.set(pass, guid, blob);
  }
  setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void {
    const what = `setBlobBytes ${String(guid)}`;
    this.#need(guid, what);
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
    this.#need(guid, what);
    const b = this.#in.blobs.get(guid);
    if (b === undefined) throw new Error(`${what}: it has no bytes`);
    if (!(b instanceof RangedBytes)) throw new Error(`${what}: its bytes (format ${JSON.stringify(b.format)}) are not the kind written by range`);
    return b;
  }
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void {
    const what = `setTableNote ${String(guid)}`;
    this.#need(guid, what);
    if (typeof key !== "string" || !key) throw new Error(`${what}: a note key is a non-empty string, got ${JSON.stringify(key)}`);
    if (key === INDEX_OF_NOTE) throw new Error(`${what}: the note key ${show(INDEX_OF_NOTE)} is kept for the row-number column type, not a note`);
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
    for (const k of Object.keys(d)) if (!RESERVED_KEYS.has(k)) def(doc, k, d[k]);
    // 表先在外面拼好（不写），拼的时候抛 = 什么都没动
    const tables: { name: string; rows: number; cols: ColumnInit[]; dead: number[] }[] = [];
    for (const domain of this.domains(from)) {
      const t = this.#in.tables.table(`${from}/${domain}`)!, end = t.end, dead: number[] = [];
      for (let r = 0; r < end; r++) if (!t.alive(r)) dead.push(r);
      const cols: ColumnInit[] = [];
      for (const spec of t.columns()) {
        const w = spec.width ?? 1, data = Float64Array.from(t.column(spec.name)), h = t.has(spec.name);
        const has = h ? Uint8Array.from(h) : undefined;
        for (const r of dead) { data.fill(0, r * w, r * w + w); if (has) has[r] = 0; }
        cols.push(has ? { spec, data, has } : { spec, data });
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
  readonly derived = new DerivedList();
  /** 窄的读法（大刀第四十三刀）：照戳留着的数据算的时候用，只读得到 guid 这一样东西里算改过的地方；close() 之后作废。名单那一层（document 的 derived.addPerAsset）用。 */
  narrowReader(guid: Guid): { readonly reader: AssetReader; close(): void } { return narrowReaderOf(this.#in, guid); }
  /** 打开文件时放进去：不是一步，不进历史，不换戳，不发布；JSON 那一份往每本开着的账记一笔「整个加」。有一步开着 = 抛。 */
  readonly load: {
    asset(guid: Guid, doc: AssetDoc): void;
    table(guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void;
    blob(guid: Guid, blob: WorkpieceBlob): void;
    tableNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
    // 第 66 刀：load.derivedEditTime 去掉了——打开文件不建任何派生列；进编辑态（enterEditTime）时才建。
  };
  /** 按类型：不算改过的地方（构造时给的那一份，冻住的）。 */
  readonly unstamped: Readonly<Record<string, UnstampedSpec>>;
  /** 第 62 刀：按类型，derivedEditTime 列名（"<domain>.<列名>"；构造时给的那一份）。写出文件的那一层照它跳过。 */
  readonly derivedEditTime: Readonly<Record<string, readonly string[]>>;
  /** 按类型，内置列名（"<domain>.<列名>"；构造时给的那一份）。 */
  readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
  readonly #wp: Workpiece;
  readonly #in: Inner;
  readonly #rules: readonly Rule[];
  #gate: ((what: string) => string | null) | null = null;
  /** 落定之前的门翻译好的那一份，补写戳的口认同一份清单接着用。 */
  #sorted: { readonly ch: Changes; readonly t: AssetChanges } | null = null;
  /** 发布的那一份翻译过的（几个订阅的人拿同一个对象；底盘每次发布交同一个 Changes）。 */
  readonly #translated = new WeakMap<Changes, AssetChanges>();

  constructor(opts: AssetWorkpieceOptions) {
    if (!opts || typeof opts !== "object") throw new Error("AssetWorkpiece: opts is { sources, types, commands, quotaBytes?, devChecks? }");
    const src = opts.sources;
    if (!src || typeof src.mintEtag !== "function" || typeof src.now !== "function") throw new Error("AssetWorkpiece: sources is { mintEtag(), now() }");
    if (!Array.isArray(opts.types)) throw new Error("AssetWorkpiece: types is an array of type names");
    const types = new Set<string>();
    for (const t of opts.types as readonly unknown[]) {
      if (typeof t !== "string" || !t) throw new Error(`AssetWorkpiece: a type name is a non-empty string, got ${JSON.stringify(t)}`);
      if (types.has(t)) throw new Error(`AssetWorkpiece: type ${JSON.stringify(t)} is listed twice`);
      types.add(t);
    }
    const us = makeUnstamped(opts.unstamped, types);
    this.unstamped = us.pub;
    const det = makeDerivedEditTime(opts.derivedEditTime, types, us.map);
    this.derivedEditTime = Object.freeze(Object.fromEntries([...det].map(([t, sp]) => [t, sp.columns])));
    const builtin = makeBuiltinColumns(opts.builtinColumns, types, det);
    this.builtinColumns = Object.freeze(Object.fromEntries([...builtin].map(([t, cs]) => [t, Object.freeze([...cs])])));
    const wp = new Workpiece(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {});
    const inner: Inner = {
      wp, types, unstamped: us.map, derivedEditTime: det, builtinColumns: builtin, domains: new Set(),
      assets: new JsonStore(wp, STORES.assets, opts.devChecks === true ? { devChecks: true } : {}),
      // 行号列指着同一样东西里的那张表：表名 = GUID + "/" + 那种图元；这句命名规则交给容器，谁指着谁由它自己记
      tables: new Arrays(wp, STORES.tables, { devChecks: opts.devChecks === true, indexTarget: (table, of) => table.slice(0, table.indexOf("/") + 1) + of }),
      blobs: new Blobs(wp, STORES.blobs),
      notes: new JsonStore(wp, STORES.tableNotes),
    };
    this.#wp = wp; this.#in = inner;
    const rules = opts.rules ?? [];
    if (!Array.isArray(rules)) throw new Error("AssetWorkpiece: rules is a list of { name, check }");
    const names = new Set<string>([INDEX_RULE_NAME]);   // 自带的那条占着这个名字
    for (const r of rules) {
      if (!r || typeof r.name !== "string" || !r.name || typeof r.check !== "function") throw new Error("AssetWorkpiece: a rule is { name: non-empty string, check(reader, changes) }");
      if (names.has(r.name)) throw new Error(r.name === INDEX_RULE_NAME ? `AssetWorkpiece: the rule ${show(INDEX_RULE_NAME)} is built in; a passed rule cannot use that name` : `AssetWorkpiece: two rules named ${r.name}`);
      names.add(r.name);
    }
    this.#rules = Object.freeze([INDEX_RULE, ...rules]);
    // 落定之前的门：不管有没有规矩都装。依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；抛了这一步照旧开着。
    //   清单在这里翻译一次（「改没改过」在翻译里分好），规矩拿的就是它；记在手上给补写戳的口接着用（它认交来的是不是同一份清单）
    wp.commitGate = (ch) => {
      const t = translate(inner, ch);
      const g = this.#gate, why = g && anyStamped(t) ? g("seal") : null;
      if (why !== null) throw new RefusedError("seal", why);
      const ps = this.#check(t); if (ps.length) throw new RuleRefusedError(ps);   // 至少有自带的 index 那一条（第二十四刀），所以总是查
      this.#sorted = { ch, t };
    };
    // 门：写之前先问门，让 = 走；不让 = 这一下不算改过才放行。撤销、重做之前同样先问；不让 = 那一条改过（或者没记）才拦
    wp.writeHook = (store, where, what) => {
      if (store === STORES.tables) this.#topologyGate(where as ArraysWriteSite, what);
      const g = this.#gate;
      if (!g) return;
      const why = g(what);
      if (why === null || unstampedWrite(inner, store, where)) return;
      throw new RefusedError(what, why);
    };
    wp.turnHook = (dir, entry) => {
      const g = this.#gate;
      if (!g) return;
      const why = g(dir);
      if (why === null || entry.note === false) return;
      throw new RefusedError(dir, why);
    };
    // 落定时：改过的、还在的换戳；交回这一步有没有任何东西改过（记在那一条历史上，撤销重做时门看它）
    wp.beforeSeal = (pass, ch) => {
      const kept = this.#sorted; this.#sorted = null;
      const t = kept && kept.ch === ch ? kept.t : translate(inner, ch);
      // 改过的、落定之后还在的换戳（照 GUID 排，assets 本来就是排好的）；any = 有没有任何东西改过（删掉一样东西也算）
      // 派生列只给在编辑态的东西留着（2026-11-28 Claude Fable 5.2；user 定：这一步里新建的东西，派生列只活到落定、它不算在编辑态）：
      //   这一步碰过的、不在编辑态的东西，表上带「不进记录」的列在这里拿掉（一步里的写，照常记账、不进记录）。
      //   带「不进记录」的列不是这样东西的类型登记过的派生列 = 抛（这一步不成）：撤销管不到的列只许是登记在册、从真相算得出来的那几列。
      for (const [guid] of t.assets) {
        const dd = inner.assets.get(guid) as AssetDoc | undefined;
        if (!dd) continue;
        const sp = inner.derivedEditTime.get(dd._type), keep = this.#editing.has(guid);
        for (const dm of inner.domains) {
          const tb = inner.tables.table(`${guid}/${dm}`);
          if (!tb) continue;
          for (const c of tb.columns()) {
            if (!c.excludedInUndoHistory) continue;
            if (!sp || !sp.columns.includes(`${dm}.${c.name}`)) throw new Error(`commit: ${guid} ${dm}.${c.name} is marked excludedInUndoHistory but is not a registered derivedEditTime column of type ${dd._type}`);
            if (!keep) tb.removeColumn(pass, c.name);
          }
        }
      }
      const gs: Guid[] = [];
      let any = false;
      for (const [guid, a] of t.assets) if (a.stamped) { any = true; if (inner.assets.has(guid)) gs.push(guid); }
      // 接在最上面那一条后面的那一笔（第五十八刀丙 2）不许改内容：改了 = 抛（核心退回去）
      if (any && wp.open?.joinsTopHistoryStep) throw new Error(`commit: a step joined to the top history step changed content (${[...t.assets].filter(([, a]) => a.stamped).map(([g]) => g).join(", ")})`);
      if (!gs.length) return any;
      const etag = src.mintEtag(), now = src.now();
      if (typeof etag !== "string" || !etag || typeof now !== "string" || !now) throw new Error("sources: mintEtag() and now() return non-empty strings");
      // 一共两条指令：戳一条、时刻一条，各自对着大字典带 sub（大刀第七刀第 1 节「换戳」）
      inner.assets.put(pass, [], gs, gs.map(() => etag), { sub: ["_etag"] });
      inner.assets.put(pass, [], gs, gs.map(() => now), { sub: ["_timestamp"] });
      return any;
    };
    this.reader = Object.freeze(new Reader(inner));
    this.writer = Object.freeze(new Writer(inner));
    // 第一个订阅：别的订阅的人读到的已经是重装好的
    wp.onChanges((c) => {
      if (c.why === "undo" || c.why === "redo" || c.why === "cancel") this.#reinstallDerived();
      if (c.why !== "frame") this.#dropInertReferrers();   // 落定、取消、撤销、重做之后：不在编辑态的东西身上的反查扔掉（这一步里新建的东西、填洞时问过的）
    });
    this.gestures = new Gestures(wp, opts.commands, this.writer);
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
        inner.assets.load(guid, doc as Json);
      },
      table: (guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void => {
        const what = `table ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`); needDomain(domain, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        inner.tables.loadTable(`${guid}/${domain}`, rows, columns);
        inner.domains.add(domain);
      },
      blob: (guid: Guid, blob: WorkpieceBlob): void => {
        const what = `blob ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        inner.blobs.load(guid, blob);
      },
      tableNotes: (guid: Guid, notes: Readonly<Record<string, string>>): void => {
        const what = `tableNotes ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        if (!isPlainObject(notes) || !Object.keys(notes).length) throw new Error(`load ${what}: notes is a non-empty plain object`);
        for (const k of Object.keys(notes)) if (typeof notes[k] !== "string") throw new Error(`load ${what}: note ${JSON.stringify(k)} is not a string`);
        inner.notes.load(guid, notes as Json);
      },
    });
    // 第 62 刀：名单上按类型一行（承重）：拍照 = 现在表里的；从头算 = build 的。两边一样东西一样东西对（照 guid 排）
    for (const [type, sp] of det) {
      const shot = (built: boolean): Json => {
        const r = this.reader, out: Record<string, Json> = {};
        for (const g of [...r.guids()].sort()) {
          if ((r.find(g, ["_type"]) as unknown) !== type) continue;
          if (!this.#editing.has(g)) {   // 不在编辑态的东西身上不该有派生列（discard = leaveEditTime）：两步之间还有 = 现在的那一边交出来，从头算的那一边没有，对账就红。一步之内不查（这一步新建的东西到落定才收）
            if (!built && !this.#wp.open) { const now = derivedEditTimeNow(inner, g, sp); if (now) out[g] = sp.photo(r, g, now); }
            continue;
          }
          if (!built) { const now = derivedEditTimeNow(inner, g, sp); out[g] = now ? sp.photo(r, g, now) : null; continue; }
          const b = sp.build(r, g);
          if (b === null || typeof b === "string") { out[g] = null; continue; }
          const m = derivedEditTimeBuilt(inner, g, sp, b);
          if (![...m.values()].some((cs) => cs.length)) { out[g] = null; continue; }
          out[g] = sp.photo(r, g, (dm, c) => { const x = m.get(dm)?.find((y) => y.spec.name === c); return x ? { data: x.data, has: x.has ?? null } : null; });
        }
        return out;
      };
      this.derived.add(`derivedEditTime:${type}`, { rebuild: () => {}, fault: null, loadBearing: true, discard: "leaveEditTime", snapshot: () => shot(false), scratch: () => shot(true) });
    }
    // 容器的行号反查（谁指着这一行）也上名单（2026-11-28 Claude Fable 5.2，八件事第 8 件）：只给在编辑态的东西留着，出编辑态、落定、撤销、重做之后别的都扔掉。
    //   它对不对由容器自己的开发检查比；这一行只看「不在编辑态的东西身上还建着没有」：现在的 = 两步之间还建着反查、又不在编辑态的表；从头算的 = 没有。一步之内不查。
    this.derived.add("RowReferrers", {
      rebuild: () => { if (!this.#wp.open) inner.tables._revDropWhere(() => true); }, fault: null, loadBearing: true, discard: "leaveEditTime",
      snapshot: () => (this.#wp.open ? [] : inner.tables._revBuilt().filter((t) => !this.#editingTable(t))),
      scratch: () => [],
    });
  }

  /** 门：交回原因 = 不让，null = 让。只拦算改过的（写，和改过的那一条历史的撤销重做）。
   *  它只是问话：不算改过的写也会问到它（先问门、不让才看算不算改过），所以它不许有别的动作。 */
  get gate(): ((what: string) => string | null) | null { return this.#gate; }
  set gate(g: ((what: string) => string | null) | null) {
    if (g !== null && typeof g !== "function") throw new Error("gate is a function or null");
    this.#gate = g;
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
  // ---- 第 66 刀（2026-11-28 Claude Opus 5.5，catsup小弟二号）：编辑态 ----
  // 「在编辑态的东西」的单子：只住在这一次打开里（不进文件、不进撤销、不换戳、不算改过）。工件只把它当「加速用的装着 / 没装」；「编辑」是壳的词，壳来叫。
  //   在单子上 ⇔ 派生列在表里（类型登记了派生列的话）。这一步里新建的东西不算在编辑态：它的派生列落定时拿掉。派生列带「不进记录」：撤销记录里没有它，撤销重做之后从真相重装。
  readonly #editing = new Set<Guid>();
  /** 进编辑态：没有一步开着才能叫（开着 = 抛）。从真相建它的派生列放进表（不是一步、不进账）；建不出来 = 不进、一列不装，交回原因。已经在 = 什么都不做。锁着的也能进。 */
  enterEditTime(guid: Guid): string | null {
    if (this.#wp.open) throw new Error(`enterEditTime ${String(guid)}: a step is open`);
    needGuid(guid, "enterEditTime");
    const inner = this.#in, d = inner.assets.get(guid) as AssetDoc | undefined;
    if (!d) throw new Error(`enterEditTime: ${guid} is not here`);
    if (this.#editing.has(guid)) return null;
    const sp = inner.derivedEditTime.get(d._type);
    if (sp) {
      const b = sp.build(this.reader, guid);
      if (typeof b === "string") return b;
      const built = b === null ? new Map<string, ColumnInit[]>() : derivedEditTimeBuilt(inner, guid, sp, b);   // 先查完再动
      for (const [dm, cs] of derivedEditTimePresent(inner, guid, sp)) inner.tables.unloadColumns(`${guid}/${dm}`, cs);   // 不该有；有就清掉重建
      for (const [dm, cs] of built) inner.tables.loadColumns(`${guid}/${dm}`, excludedCols(cs));
    }
    this.#editing.add(guid);
    return null;
  }
  /** 撤销、重做、取消发布时（2026-11-28 Claude Fable 5.2）：对调把不进记录的列都卸掉了（容器的规矩），在编辑态的东西从真相重装。
   *  不在了的东西从单子上拿掉；真相建不出来 = 出编辑态、一列不装（工件不替人修）。列还在（没对调过的取消）= 不动。 */
  #reinstallDerived(): void {
    const inner = this.#in;
    for (const g of [...this.#editing]) {
      const d = inner.assets.get(g) as AssetDoc | undefined;
      if (!d) { this.#editing.delete(g); continue; }
      const sp = inner.derivedEditTime.get(d._type);
      if (!sp || derivedEditTimePresent(inner, g, sp).size) continue;
      const b = sp.build(this.reader, g);
      if (typeof b === "string") { this.#editing.delete(g); continue; }
      if (b !== null) for (const [dm, cs] of derivedEditTimeBuilt(inner, g, sp, b)) inner.tables.loadColumns(`${g}/${dm}`, excludedCols(cs));
    }
  }
  /** 出编辑态：没有一步开着才能叫。从单子拿掉，派生列从表里拿掉（不是一步、不进账）。不在 = 什么都不做。 */
  leaveEditTime(guid: Guid): void {
    if (this.#wp.open) throw new Error(`leaveEditTime ${String(guid)}: a step is open`);
    needGuid(guid, "leaveEditTime");
    if (!this.#editing.delete(guid)) return;
    this.#dropDerived(guid);
    this.#dropInertReferrers();
  }
  #editingTable(table: string): boolean { const t = parseTableName(table); return t !== null && this.#editing.has(t.guid); }
  /** 不在编辑态的东西身上的行号反查扔掉（容器下次问到重建，答案不变）。有一步开着 = 不做（取消发布可能还在一步里）。 */
  #dropInertReferrers(): void { if (!this.#wp.open) this.#in.tables._revDropWhere((t) => !this.#editingTable(t)); }
  // 不在编辑态不能改拓扑（user 2026-11-28；Claude Fable 5.2）。拓扑 = 加行、删行、改行号列的格。
  //   放行：在编辑态的东西；这一步里新建的表（新建的东西、整张换掉的表）；整张表的加和拿掉（删掉一样东西、换种类）；只改数（位置、属性）。
  //   拦在写的那一下（一格不动），不等落定。不进记录的列（派生的）不算。
  #born: { readonly step: object; readonly tables: Set<string> } | null = null;
  #topologyGate(w: ArraysWriteSite, what: string): void {
    const op = what.split(" ")[2];   // 容器给的 what：「arrays <库> addTable <表>」/「arrays <库>.<表> addRows | removeRows | set <列> | …」
    if (op === "removeColumn") {   // 内置列删不掉（和编辑态无关；这一步里新建的表也一样）。整张表拿掉走 removeTable，不经过这里
      const t = parseTableName(w.table), type = t ? (this.#in.assets.get(t.guid) as AssetDoc | undefined)?._type : undefined;
      if (t && type !== undefined && this.#in.builtinColumns.get(type)?.has(`${t.domain}.${w.column}`)) throw new RefusedError(what, `${t.domain}.${w.column} is a built-in column of type ${type}: it cannot be removed (remove the whole table instead)`);
      return;
    }
    const step = this.#wp.open as object | null;
    if (!step) return;
    if (this.#born?.step !== step) this.#born = { step, tables: new Set() };
    if (op === "addTable") { this.#born.tables.add(w.table); return; }
    if (op === "removeTable" || op === "addColumn" || this.#born.tables.has(w.table)) return;
    const t = parseTableName(w.table);
    if (!t || this.#editing.has(t.guid)) return;
    if (w.column !== null) {
      const spec = this.#in.tables.table(w.table)?.columns().find((c) => c.name === w.column);
      if (!spec || spec.type !== "index" || spec.excludedInUndoHistory) return;
    }
    throw new RefusedError(what, `${t.guid} is not in edit time: its rows and row numbers cannot change (only the thing being edited, or a table made in this step)`);
  }
  /** 现在单子上有谁（照 GUID 排）。 */
  editTimeThings(): Guid[] { return [...this.#editing].filter((g) => this.#in.assets.has(g)).sort(byStr); }
  #dropDerived(guid: Guid): void {
    const inner = this.#in, d = inner.assets.get(guid) as AssetDoc | undefined, sp = d ? inner.derivedEditTime.get(d._type) : undefined;
    if (sp) for (const [dm, cs] of derivedEditTimePresent(inner, guid, sp)) inner.tables.unloadColumns(`${guid}/${dm}`, cs);
  }
  /** 大刀第十六刀第 2 节、第二十三刀第 2 节：开一本「哪些东西的哪里被写过」的账。want 说要哪几栏（至少一样）：
   *  json = JSON（保留的键上的不列）；tables = 表和表的说明；blob = 字节。没要的那几个容器不开账、不花钱。
   *  四个容器各开各的账，take 时按东西并起来；表名照 <GUID>/<domain> 翻成东西和 domain（只在这个文件里拼）。 */
  subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly blob?: boolean }): DocumentChangeSubscription {
    if (!want || typeof want !== "object") throw new Error("subscribeChanges: want is { json?, tables?, blob? }");
    for (const k of Object.keys(want)) if (k !== "json" && k !== "tables" && k !== "blob") throw new Error(`subscribeChanges: want has no ${show(k)} (json, tables, blob)`);
    for (const k of ["json", "tables", "blob"] as const) if (want[k] !== undefined && typeof want[k] !== "boolean") throw new Error(`subscribeChanges: want.${k} is true or false`);
    if (!want.json && !want.tables && !want.blob) throw new Error("subscribeChanges: want at least one of json, tables, blob");
    const inn = this.#in;
    const cj = want.json ? inn.assets.openCursor() : null, ct = want.tables ? inn.tables.openCursor() : null;
    const cn = want.tables ? inn.notes.openCursor() : null, cb = want.blob ? inn.blobs.openCursor() : null;
    return Object.freeze({
      take(): ReadonlyMap<Guid, AssetTouched> | null {
        const mj = cj?.take() ?? null, mt = ct?.take() ?? null, mn = cn?.take() ?? null, mb = cb?.take() ?? null;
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
  problems(): readonly RuleProblem[] { return this.#check(null); }
  #check(ch: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    for (const r of this.#rules) {
      const ps = r.check(this.reader, ch);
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
    const counts = (domain: string, cols: readonly string[]) => cols.some((c) => !u || !u.columns.has(`${domain}.${c}`));
    let stamped = x.notes || tablesAdded.length > 0 || tablesRemoved.length > 0 || (x.json.length > 0 && !unstampedTouch(u, x.json));
    // 填洞（落定时容器自己做）总是跟着这一步里的删行来的，删行本身就算内容变了；所以这里不用单独看 moved
    if (!stamped) for (const [domain, t] of tables) if ((t.added.length || t.removed.length || counts(domain, t.columns) || counts(domain, t.columnsAdded) || counts(domain, t.columnsRemoved))) { stamped = true; break; }
    if (!stamped && x.blob) stamped = x.blob.replaced || !x.blob.areas.length || x.blob.areas.some((ar) => !u || !u.areas.has(ar));
    assets.set(guid, Object.freeze({ json: x.json, tables, tablesAdded, tablesRemoved, notes: x.notes, blob: x.blob, stamped }));
  }
  return Object.freeze({ why: ch.why, assets });
}
/** 这样东西里有没有表的号变过（被填洞、或者行号列跟着改了号）。和「改没改过」（stamped）是两回事、两段代码：号变了不换戳，
 *  但照戳留着的数据是按旧号算的，读的面上的 modifiedInStep 和 document 的照戳留一份都要看它（填洞那一族，edited 2026-11-27 by Claude Opus 5.5）。 */
function renumbered(a: AssetChange): boolean { for (const t of a.tables.values()) if (t.moved) return true; return false; }
/** 这一段里有没有任何东西改过。 */
function anyStamped(t: AssetChanges): boolean { for (const a of t.assets.values()) if (a.stamped) return true; return false; }
