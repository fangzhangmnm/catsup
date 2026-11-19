// lib/file-format/rules.ts —— 契约的规矩：一块（common 或一块部件）里的角色、引用指着什么、摆放的写法、路径；块和块之间用到了谁、绕圈、孤儿（第 2 集刀 3）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）；第二段乙从 check.ts 搬来（施工单第二十八节第 1 条）。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿第七节重写——没有树和父亲链了；定义住在 common，部件住在它所在的定义的老家那一块。
// 词照第四稿第〇节：定义、部件（文件里存着的一行：在哪个定义里 in，摆着哪个定义 of）；物体只是展开之后的东西，这里没有。
// 纯函数，直接在普通的数组上做：只读的路（reader.ts）和能改的路（project-file.ts）用同一份，不写两份。
// · 两边都做成 BlockView：只读、按行号、只给活着的行。解出来的数组 = decodedView（本文件）；内存里的表 = blockView（project-file.ts，能改的那一边）。
// · 块和块之间的事（引用的 GUID 在 common 里是什么、定义的老家在哪）由调的人从 common 算好递进来（commonIndex、definitionHomes）；
//   跨块的绕圈、孤儿由调的人把各块的 blockLinks 收齐了再算（findCycles、findOrphans 在这里）。
// · 有毛病不拒读（第二十八节第 3 条）：这里只列出来，拿去怎么办归调的人。
// 第 3 集刀 1a（edited by Claude Opus 5.5 2026-11-18；契约第十一节第 3、8 条）：foreign、copied_from 换成来历表 imports；从别处来的东西在代码里叫 alien，
//   种类写 "alien:<as>"；来历表的几条规矩在 commonChecks。
// 明细（edited by Claude Opus 5.5 2026-11-18；施工单第十八节）：声明上带 listing 的表一样东西可以很多行，不算 duplicate-property；
//   材质槽、UV 槽同一个定义里代号不重（slot-code-twice）；几何的面上写的代号在那个定义的槽里找不到 = slot-code-missing（checkSlotCodes）。
//   来源里有的槽、几何没装时被删 = slot-removed-unloaded（ProjectFile 落定前和存盘时查；不读盘，所以用没用都拒；施工单第二十一节）。
//   几何的块不再指着外面：「一块用到了外面的谁」只从表里来，孤儿也只顺着表走。
// 第 3 集刀 1c（edited by Claude Opus 5.5 2026-11-18；施工单第二十二、二十三节）：口岸块（kind embed，imports/ 下面，一份外面的文件一块）。
//   嵌入的东西的身份和来历在 common，内容挂在口岸块的占位行上；口岸块里不许有住着的行、只许放 schema.ts EMBED_TABLES 那几张程序的表；
//   内容挂着的身份在 common 里得是嵌入、来源是这一块的主人、as 对得上内容的种类（embed-identity / embed-as）。
//   口岸块和它带的部件块里面，同一份外面的文件嵌进来的东西按内容的种类算，别的照 common 看（portResolver）。
//   嵌入的部件块不许带层（统筹定：层怎么跟着走刀 4 前和 user 谈）。孤儿、用到谁把口岸块和它带的部件块算进去。
// 三问（第 3 集刀 2 第 ② 段，施工单第二十六节；提案 8.1、8.6；edited by Claude Opus 5.5 2026-11-18）：BlockView 加 rowOf / referrers / referrersIn / under，
//   只问 entity 那一张。能改的那边转给 lib/undo-tables 的表（project-file.ts blockView），只读的这边转给冻结索引（frozen-index.ts）。
//   答案只跟表现在的样子有关，不跟怎么改出来的有关（QI-5）：组照表的声明、栏的先后，组里行号从小到大。under 在这里写一次（underOf）。
// 第 ③ 段（施工单第二十九节；提案 8.5；edited by Claude Opus 5.5 2026-11-18）：规矩换成直接问（属性下标表 propertyIndex 删了：一行名下有什么 = under，
//   一张表只问一栏 = referrersIn）。跨块的那几样（GUID 是什么、老家、槽、来历、口岸的内容）搬到 file-index.ts，按 GUID 直接问，不再建整张表。
//   身份重了的块（BlockView.duplicateGuids）：checkBlock 开头报 duplicate-guid，凡是按 GUID 查的规矩这一轮不查、报一条 not-checked 说没查哪几样
//   （调的人递进来的 lookupBroken = 要查的那一块坏了，同样处理）；rowOf 照旧抛，留作最后一道。
// 本文件不 import lib/undo-tables（连 import type 也不许；守卫 test/file-format-guard.test.ts），只 import 本目录的 schema.ts、paths.ts、table-arrays.ts、names.ts、frozen-index.ts。

import { ALIEN_AS, EMBED_TABLES, LISTING_TABLES, PROPERTY_TABLES, DEFINITION_KINDS, GEOMETRY_KINDS, ON_DEFINITION_ONLY, ON_GEOMETRY_ONLY, PART_TABLES, REF_TARGETS, RESOURCE_TABLES, SLOT_TABLES, TAKE_MODES, type SchemaGrid } from "./schema.ts";
import { BLOCK_OWNERS, COMMON_PATH, externalPathProblem, pathProblem, type BlockId } from "./paths.ts";
import type { PlainTable } from "./table-arrays.ts";
import { ENTITY_HOOK } from "./names.ts";
import { frozenIndexOf, type DecodedTables, type FrozenIndex } from "./frozen-index.ts";

// ───────────── 看一块 ─────────────

/** 第三问的一组：本块里 table.column 这一栏中指着这一行的行（行号从小到大）。能改的那边 lib/undo-tables 的 RefGroup 长得一样。 */
export interface RefGroup {
  readonly table: string;
  readonly column: string;
  readonly rows: readonly number[];
}

/** rowOf 问到一个写在两行活着的行上的 GUID（能改的那边：这一步里暂时的，落定会拒；只读的这边：文件本身的毛病，checkBlock 报 duplicate-guid）。 */
export class DuplicateGuidError extends Error {
  readonly table: string;
  readonly guid: string;
  readonly rows: readonly number[];
  constructor(table: string, guid: string, rows: readonly number[]) {
    super(`GUID ${guid} is on ${rows.length} live rows of ${table} (${rows.join(", ")})`);
    this.name = "DuplicateGuidError";
    this.table = table;
    this.guid = guid;
    this.rows = rows;
  }
}

/** 第二问 = 第三问里挂在名下的那几组（column = entity：属性表、明细、人挂在身份上的表）。两条路都用这一份。 */
export function underOf(groups: readonly RefGroup[]): readonly RefGroup[] {
  return groups.filter((g) => g.column === ENTITY_HOOK);
}

/** 写在两行以上活着的行上的 GUID 和那几行（从小到大）。 */
export interface DuplicateGuid { readonly guid: string; readonly rows: readonly number[] }

export interface BlockView {
  /** 这张表的行号上限（行号 < size）。 */
  size(table: string): number;
  /** 活着的行，按行号。 */
  rows(table: string): readonly number[];
  num(table: string, col: string): ArrayLike<number>;
  has(table: string, col: string): ArrayLike<number>;
  text(table: string, col: string, row: number): string;
  guid(entityRow: number): string;
  absent(entityRow: number): boolean;
  /** 整数格的列的格子（这一块里的，照文件）；不是整数格的列 = null。 */
  grid(table: string, col: string): SchemaGrid | null;
  /** 第一问：entity 里写着这个 GUID 的那一行（活着的；占位行也算）。没有 = -1；两行活着的写着它 = 抛 DuplicateGuidError。 */
  rowOf(guid: string): number;
  /** 第三问：本块里谁指着 entity 的这一行，按栏分组；各组行数加起来 = 被几处指着。没人指着、行号不在表里 = []。 */
  referrers(row: number): readonly RefGroup[];
  /** 第三问只问一栏：table.column 里指着这一行的行，从小到大。没有这张表 / 这一栏、这一栏不指着 entity = 抛。 */
  referrersIn(row: number, table: string, column: string): readonly number[];
  /** 只问一栏、只要一行：table.column 里指着这一行的、行号最小的那一行；没有 = -1（施工单第三十三节 QE-9）。抛的情形同 referrersIn。 */
  referrerIn(row: number, table: string, column: string): number;
  /** 第二问：这一行名下有什么 = underOf(referrers(row))。 */
  under(row: number): readonly RefGroup[];
  /**
   * 身份重了的（第一问的另一半）：只读的这边 = 文件本身的毛病，冻结索引建的时候列好；能改的那边 = 这一步里暂时重的（落定会拒）。没有 = 空。
   * 两处把关（checkBlock 开头、跨块那一层 file-index.ts）都问它，不各自扫（施工单第二十九节）。
   */
  duplicateGuids(): readonly DuplicateGuid[];
}

const views = new WeakMap<ReadonlyMap<string, PlainTable>, BlockView>();
/**
 * 解出来的一块（custom.ts decodeTablesBlock）→ BlockView：每一行都活着。三问第一次问时建冻结索引（frozen-index.ts）、拿到就留在这个看法里；
 * 同一份解出来的表拿到的是同一个看法（解出来的不会变，第 ③ 段起不再每问一次查一次 WeakMap）。
 */
export function decodedView(dec: DecodedTables): BlockView {
  let view = views.get(dec.tables);
  if (!view) { view = makeDecodedView(dec); views.set(dec.tables, view); }
  return view;
}
function makeDecodedView(dec: DecodedTables): BlockView {
  const tables = dec.tables;
  let fx: FrozenIndex | null = null;
  const ix = (): FrozenIndex => (fx ??= frozenIndexOf(dec));
  const t = (n: string) => { const x = tables.get(n); if (!x) throw new Error(`decoded block has no table ${n}`); return x; };
  const c = (n: string, col: string) => { const x = t(n).columns.get(col); if (!x) throw new Error(`decoded table ${n} has no column ${col}`); return x; };
  const rowsCache = new Map<string, number[]>();
  return {
    size: (n) => t(n).rows,
    rows: (n) => { let r = rowsCache.get(n); if (!r) { r = Array.from({ length: t(n).rows }, (_, i) => i); rowsCache.set(n, r); } return r; },
    num: (n, col) => c(n, col).num!,
    has: (n, col) => c(n, col).has!,
    text: (n, col, r) => c(n, col).vals![r] as string,
    guid: (r) => c("entity", "guid").vals![r] as string,
    absent: (r) => c("entity", "absent").num![r] === 1,
    grid: (n, col) => c(n, col).grid ?? null,
    rowOf: (g) => ix().rowOf(g),
    referrers: (r) => ix().referrers(r),
    referrersIn: (r, tb, col) => ix().referrersIn(r, tb, col),
    referrerIn: (r, tb, col) => ix().referrerIn(r, tb, col),
    under: (r) => underOf(ix().referrers(r)),
    duplicateGuids: () => ix().duplicates,
  };
}

// ───────────── 问题 ─────────────

export interface ContractIssue {
  readonly code:
    | "absent-with-properties" | "duplicate-property" | "two-resources" | "resource-outside-common" | "resource-with-part-table"
    | "part-table-in-common" | "not-a-part" | "target-kind" | "on-definition-only" | "on-geometry-only" | "definition-kind" | "definition-file"
    | "definition-home" | "lives-in-target" | "part-home" | "definition-cycle" | "external-path"
    | "alien-as" | "import-how" | "import-columns" | "import-role" | "imports-outside-common" | "embed-without-content"
    | "rotation-angle" | "rotation-axis" | "rotation-180-sign" | "scale-zero" | "scale-negative"
    | "position-not-integer" | "file-path" | "block-missing" | "block-without-resource" | "duplicate-guid"
    | "geometry-structure" | "block-format" | "loaded-mismatch" | "slot-code-twice" | "slot-code-missing" | "slot-removed-unloaded"
    | "embed-living-row" | "embed-table" | "embed-identity" | "embed-as" | "embed-block" | "embed-replaced-only"
    /** 身份重了（这一块的，或者要查的那一块的），按 GUID 查的那几样这一轮没查：detail 说是哪几样、为什么（施工单第二十九节）。 */
    | "not-checked";
  /** 哪一块（paths.ts 的块的身份）。 */
  readonly block: BlockId;
  /** 说的是哪个身份（GUID）；整块的事没有。 */
  readonly entity?: string;
  readonly detail: string;
}

/**
 * 一个 GUID 在 common 里是什么：带哪种资源类的表（从别处来的 = "alien:<as>"；as 没写 = "alien:"）；"other" = 住在 common、不是资源（素材架、外面的文件这类）；
 * null = 找不到（断的引用）。
 */
export type ResolveKind = (guid: string) => string | null;
/** 一个定义的部件存在哪一块：那一块所属的定义的 GUID（自成一块的 = 它自己）；查不到、不合规矩 = null（毛病归 common 报）。 */
export type HomeOf = (definition: string) => string | null;

export interface BlockCheckContext {
  readonly block: BlockId;
  /** embed = 口岸块（刀 1c）。嵌入的东西带的部件块也是 parts（embedded 标出来）。 */
  readonly kind: "common" | "parts" | "embed";
  /** 存部件的块：这一块所属的定义（带 part_block 的那一行的 GUID）；口岸块：外面的文件那一行的 GUID。 */
  readonly owner?: string;
  /** 本块的占位行（absent）指着谁：按 GUID 到 common 里查；口岸块和它带的部件块先看口岸里的内容（portResolver）。 */
  readonly resolve: ResolveKind;
  /** 存部件的块：部件住对了没有（第七节第 3 条）。 */
  readonly home?: HomeOf;
  /** 存部件的块住在 imports/（嵌入的定义的部件）：不许带层（统筹定，施工单第二十三节问 4）。 */
  readonly embedded?: boolean;
  /** 口岸块：common 里每个身份的来历（importsIn）。没给 = 当作谁都不是嵌入的。 */
  readonly importOf?: (guid: string) => ImportFacts | null;
  /** common：每样嵌入的东西的内容在哪个口岸块（file-index.ts 问各口岸块）。没给 = 当作哪里都没有。 */
  readonly ports?: PortFacts;
  /**
   * 这一块按 GUID 要去查的那一块坏了（身份重了，file-index.ts）：为什么。给了 = 和这一块自己身份重了一样，按 GUID 查的那几样这一轮不查、报 not-checked。
   * 存部件的块 = common 的；嵌入的部件块 = common 或它的口岸块的；口岸块 = common 的。
   */
  readonly lookupBroken?: string | null;
}
/** common 里一个身份的来历（importsIn）：file = 外面的文件那一行的 GUID。 */
export interface ImportFacts { readonly how: string; readonly file: string | null; readonly as: string | null }
/** 一个口岸块（外面的文件那一行的 GUID）现在问不问得了：ok = 读得懂；none = 名单里没有它；unreadable = 读不懂 / 不在（那一条已经点名）；broken = 身份重了（为什么）。 */
export type PortState = "ok" | "none" | "unreadable" | { readonly broken: string };
export interface PortFacts {
  state(owner: string): PortState;
  /** 外面的文件 owner 的口岸块里这个 GUID 挂着的内容是哪一种资源；没有 = null。只对 state 是 ok 的问。 */
  contentIn(owner: string, guid: string): string | null;
}

const RESOURCE_SET = new Set<string>(RESOURCE_TABLES);
const EMBED_SET = new Set<string>(EMBED_TABLES);
const PART_SET = new Set<string>(PART_TABLES);
const GEOMETRY_SET = new Set<string>(GEOMETRY_KINDS);
/** 身份的表以外的每一张：属性和明细（施工单第十八节）。 */
const DATA_TABLES = [...PROPERTY_TABLES, ...LISTING_TABLES];
const TABLE_NAMES = DATA_TABLES.map((t) => t.name);
/** 声明上开着明细开关的表（schema.ts SchemaTable.listing）：一样东西可以很多行。 */
const LISTING_SET = new Set(DATA_TABLES.filter((t) => t.listing).map((t) => t.name));
/** 每张表里除了 entity 以外的引用列：`<表>.<列>`。 */
const REF_COLS: readonly { table: string; col: string; optional: boolean }[] = DATA_TABLES.flatMap((t) =>
  t.columns.filter((c) => c.ref !== undefined && c.name !== "entity").map((c) => ({ table: t.name, col: c.name, optional: !!c.optional })));
/** 带 file 那一格的表（块的路径）。definition.file 带 .has（空的定义没有几何的块）。 */
const FILE_TABLES = Object.keys(BLOCK_OWNERS) as (keyof typeof BLOCK_OWNERS)[];

// ───────────── 一行名下有什么 ─────────────
// 补二（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：判断的标准——整块都要看的，整栏扫一遍；只问一样东西、只看这一步碰过的，才问索引。
//   checkBlock、findOrphans 把一块里每个实体都看一遍：开头 scanOn 把每张有行的程序的表的 entity 那一栏扫一遍（第 ③ 段曾改成逐行问 under，两万行的块慢了一倍）。
//   跨块按 GUID 问的那几样（kindAt / homeAt / slotsAt / importAt / contentAt，file-index.ts 先 rowOf 再问）照旧只问那一行那几栏。

/** 一块里每个实体在程序的每张表里的第一行（整栏扫一遍得来；只活在这一次查里）。 */
interface OnTables {
  /** 实体 e 在 table 里的第一行；不在 = -1。 */
  at(table: string, e: number): number;
  /** 实体 e 名下程序的表，照 TABLE_NAMES 的先后。人的表不在里面。 */
  tablesOf(e: number): string[];
}
/**
 * 整栏扫：每张有行的程序的表扫一遍 entity 那一栏（只算指着活着的实体行的）。不是明细的表一个实体有第二行 = twice(表的先后, 那一行, 实体, 表)，
 * 照表的先后、行号从小到大报（duplicate-property 的次序）。
 */
function scanOn(v: BlockView, twice?: (ti: number, row: number, e: number, table: string) => void): OnTables {
  const n = v.size("entity"), alive = new Uint8Array(n);
  for (const e of v.rows("entity")) alive[e] = 1;
  const first = new Map<string, Int32Array>(), used: { readonly name: string; readonly m: Int32Array }[] = [];
  TABLE_NAMES.forEach((t, ti) => {
    const rows = v.rows(t);
    if (!rows.length) return;
    const m = new Int32Array(n).fill(-1), many = LISTING_SET.has(t), ent = v.num(t, "entity");
    for (const r of rows) {
      const e = ent[r];
      if (!(e >= 0 && e < n && alive[e] === 1)) continue;   // 断了、出界的归 lib/undo-tables 的自检 / 解码
      if (m[e] < 0) m[e] = r;
      else if (!many) twice?.(ti, r, e, t);
    }
    first.set(t, m);
    used.push({ name: t, m });
  });
  return {
    at: (t, e) => { const m = first.get(t); return m && e >= 0 && e < n ? m[e] : -1; },
    tablesOf: (e) => { const out: string[] = []; for (const u of used) if (u.m[e] >= 0) out.push(u.name); return out; },
  };
}
/** 住在本块的一行是什么：资源的种类（第一张资源的表）；没有资源的表、带一行链接或嵌入的来历 = "alien:<as>"；都不是 = null。 */
function livingKindOn(v: BlockView, on: OnTables, e: number): string | null {
  for (const c of RESOURCE_TABLES) if (on.at(c, e) >= 0) return c;
  const im = on.at("imports", e);
  return im >= 0 ? alienKindOfImport(v, im) : null;
}
/** 实体第 e 行在 table 里的那几行（只问一栏；跨块按 GUID 问的那几样用）。 */
const rowsOn = (v: BlockView, table: string, e: number): readonly number[] => v.referrersIn(e, table, ENTITY_HOOK);
const hasOn = (v: BlockView, table: string, e: number): boolean => rowsOn(v, table, e).length > 0;
/** 程序的表在 TABLE_NAMES 里的先后（毛病里列表名照它排，和以前一样）。 */
const TABLE_INDEX = new Map<string, number>(TABLE_NAMES.map((n, i) => [n, i]));

/**
 * 一行来历说的是不是 alien（链接的、嵌入的）：是 = "alien:<as>"（as 没写 = "alien:"，对不上任何要的种类；毛病由 commonChecks 报）；不是 = null。
 * 追加的不是 alien：它就是自己的资源，种类看它自己的资源表（契约第十一节第 3 条，施工单第十七节 Q1）。
 */
function alienKindOfImport(v: BlockView, r: number): string | null {
  const how = v.text("imports", "how", r);
  if (how !== "link" && how !== "embed") return null;
  return v.has("imports", "as")[r] === 1 ? `alien:${v.text("imports", "as", r)}` : "alien:";
}


// ───────────── 一块里按行直接问（跨块的那一层 file-index.ts 先 rowOf 再问这几样；第 ③ 段，提案 8.5 第 2–6 条）─────────────
// 行号 e 由调的人拿 rowOf 问来（身份重了的块调的人先挡住，见 file-index.ts）。

/**
 * 实体第 e 行在这一块里是什么（ResolveKind 的一格）：带哪种资源的表；不带、带一行链接或嵌入的来历 = "alien:<as>"；别的 = "other"。
 * 占位行 = null（它不住在这里）。
 */
export function kindAt(v: BlockView, e: number): string | null {
  if (v.absent(e)) return null;
  // 带两种资源的表（two-resources，毛病）：和以前 commonIndex 答的一样，照 RESOURCE_TABLES 的最后一种
  let k: string | null = null;
  for (const c of RESOURCE_TABLES) if (hasOn(v, c, e)) k = c;
  if (k !== null) return k;
  const im = rowsOn(v, "imports", e);
  return (im.length ? alienKindOfImport(v, im[0]) : null) ?? "other";
}

/**
 * 实体第 e 行（一个定义）的部件存在哪一块（第七节第 5 条）：带 part_block = 它自己；带 lives_in、指着一个带 part_block 的别的定义 = 那一个。
 * 两样都带、都不带、指错了、不是定义 = null（毛病由 common 的检查报）。port = 口岸块（刀 1c）：内容就挂在占位行上，lives_in 只能指着同一块里嵌入的定义（问 5）。
 */
export function homeAt(v: BlockView, e: number, port = false): string | null {
  const here = (x: number): boolean => port || !v.absent(x);
  if (!here(e) || !hasOn(v, "definition", e)) return null;
  const own = hasOn(v, "part_block", e), lives = rowsOn(v, "lives_in", e);
  if (own && !lives.length) return v.guid(e);
  if (own || !lives.length) return null;
  const t = v.num("lives_in", "block")[lives[0]];
  if (t !== e && here(t) && hasOn(v, "definition", t) && hasOn(v, "part_block", t) && !hasOn(v, "lives_in", t)) return v.guid(t);
  return null;
}

/** 实体第 e 行（一个定义）的槽的代号：槽的明细（material_slot / uv_slot）→ 代号；没有槽的行 = undefined。占位行不算（口岸块的照算，port）。 */
export function slotsAt(v: BlockView, e: number, port = false): Map<string, Set<number>> | undefined {
  if (!port && v.absent(e)) return undefined;
  let out: Map<string, Set<number>> | undefined;
  for (const { table: t } of SLOT_TABLES) {
    const rs = rowsOn(v, t, e);
    if (!rs.length) continue;
    const code = v.num(t, "code"), s = new Set<number>();
    for (const r of rs) s.add(code[r]);
    (out ??= new Map()).set(t, s);
  }
  return out;
}

/** 实体第 e 行的来历（common 里住着的；第一行来历，两行归 duplicate-property）。没有、占位行 = null。 */
export function importAt(v: BlockView, e: number): ImportFacts | null {
  if (v.absent(e)) return null;
  const rs = rowsOn(v, "imports", e);
  if (!rs.length) return null;
  const r = rs[0], file = v.num("imports", "file");
  return { how: v.text("imports", "how", r), file: v.has("imports", "file")[r] === 1 ? v.guid(file[r]) : null, as: v.has("imports", "as")[r] === 1 ? v.text("imports", "as", r) : null };
}

/** 口岸块里实体第 e 行挂着的内容是哪一种资源（第一张资源的表）；不带资源的表 = null（被指着的、别处的）。 */
export function contentAt(v: BlockView, e: number): string | null {
  for (const t of RESOURCE_TABLES) if (hasOn(v, t, e)) return t;
  return null;
}

/** 一个口岸块里挂着内容的身份（刀 1c）：GUID → 内容是哪一种资源。replaceEmbed 对新内容用（整块看一遍）。 */
export function embedContents(v: BlockView): Map<string, string> {
  const out = new Map<string, string>();
  for (const t of RESOURCE_TABLES) {
    const ent = v.num(t, "entity");
    for (const r of v.rows(t)) { const g = v.guid(ent[r]); if (!out.has(g)) out.set(g, t); }
  }
  return out;
}

/**
 * 查一块。common：角色、引用指着什么、定义的老家、路径；存部件的块：再加每一行都是部件、部件住对了块、这一块里摆着的不绕圈。
 * 断的引用（占位行在 common 里找不到）不是问题（第 57 条）。跨块的绕圈由调的人收齐各块再查（findCycles）。
 */
export function checkBlock(v: BlockView, ctx: BlockCheckContext): ContractIssue[] {
  const out: ContractIssue[] = [];
  const B = ctx.block;
  const push = (code: ContractIssue["code"], e: number | undefined, detail: string) => out.push({ code, block: B, entity: e === undefined ? undefined : v.guid(e), detail });
  // 把关（施工单第二十九节第 1 处）：这一块身份重了 = 报 duplicate-guid；它，或者调的人说要查的那一块坏了 = 按 GUID 查的那几样这一轮不查
  const dups = v.duplicateGuids();
  for (const d of dups) push("duplicate-guid", d.rows[0], `is written on entity rows ${d.rows.join(", ")} of this block; an identity lives on one row`);
  const brokenWhy = dups.length ? `${dups.length} GUID${dups.length > 1 ? "s are" : " is"} written on more than one entity row of this block` : ctx.lookupBroken ?? null;
  const port = ctx.kind === "embed";
  /** 没查的那几样 → 为什么（一条 not-checked 报出来，不许静默不查）。 */
  const notChecked = new Map<string, string>();
  const skip = (what: string): boolean => { if (brokenWhy === null) return false; notChecked.set(what, brokenWhy); return true; };
  const dupes: { ti: number; row: number; e: number; table: string }[] = [];
  // 整栏扫一遍（补二）：下面整块的规矩都问它；同一张表两行（不是明细的表）扫的时候就照表的先后、行号记下
  const on = scanOn(v, (ti, row, e, table) => dupes.push({ ti, row, e, table }));
  let content = 0;
  // 每个实体的角色
  for (const e of v.rows("entity")) {
    const tables = on.tablesOf(e);
    const has = (t: string): boolean => on.at(t, e) >= 0;
    if (port) {
      // 口岸块（刀 1c）：只有占位行，内容挂在上面；只许放嵌入的东西的内容那几张（人的列、人的表照带，这里只看程序的表）
      if (!v.absent(e)) { push("embed-living-row", e, `lives in an embed block; everything here is an absent row (its identity lives in ${COMMON_PATH}) carrying the content embedded from ${ctx.owner ?? "its file"}`); continue; }
      const bad = tables.filter((c) => !EMBED_SET.has(c));
      if (bad.length) push("embed-table", e, `carries ${bad.join(", ")} in an embed block; only ${EMBED_TABLES.join(", ")} go here (identity, where it came from, placement and layers live elsewhere)`);
      if (!tables.length) continue;
    } else if (v.absent(e)) { if (tables.length) push("absent-with-properties", e, `an absent row carries ${tables.join(", ")}; it only holds a GUID`); continue; }
    const res = tables.filter((c) => RESOURCE_SET.has(c));
    if (res.length > 1) push("two-resources", e, `carries ${res.join(" and ")}; an entity is at most one kind of resource`);
    if (res.length && ctx.kind === "parts") push("resource-outside-common", e, `${res.join(", ")} only lives in ${COMMON_PATH}${ctx.embedded ? " or, embedded, in its embed block" : ""}`);
    if (ctx.kind === "parts" && has("imports")) push("imports-outside-common", e, `imports (where it came from) only lives in ${COMMON_PATH}, next to its identity`);
    if (ctx.kind === "parts" && ctx.embedded && has("in_layer")) push("embed-table", e, `a part of an embedded definition carries in_layer; layers of embedded things are not settled yet, an embedded block of parts carries none`);
    if (port) {
      if (res.length) content++;
      if (!res.length) push("embed-as", e, `carries ${tables.join(", ")} but no resource table; embedded content is a ${ALIEN_AS.join(", ")}`);
      if (!skip("whether embedded content matches its identity in common (embed-identity, embed-as)")) {
        const g = v.guid(e), im = ctx.importOf?.(g) ?? null;
        if (!im) push("embed-identity", e, `carries content in the embed block of ${ctx.owner}, but ${COMMON_PATH} does not say ${g} is embedded`);
        else if (im.how !== "embed") push("embed-identity", e, `carries content in the embed block of ${ctx.owner}, but in ${COMMON_PATH} it is taken by ${im.how}, not embed`);
        else if (im.file !== ctx.owner) push("embed-identity", e, `carries content in the embed block of ${ctx.owner}, but ${COMMON_PATH} says it is embedded from ${im.file ?? "no file"}`);
        if (res.length && im && im.as !== null && im.as !== res[0]) push("embed-as", e, `${COMMON_PATH} says it is embedded as ${im.as}, but its content is a ${res[0]}`);
      }
    }
    // 第七节第 2 条（刀 5 丙改）：位置、旋转、缩放、part、in_layer、locked、hidden 只挂在部件上，资源一样都不带。
    // alien（链接、嵌入来的）也是资源，只是内容不在这一行上（第 3 集刀 1a）：同样不许带。
    const im = on.at("imports", e);
    const alien = im >= 0 && alienKindOfImport(v, im) !== null;
    const asResource = res.length ? res[0] : alien ? "alien" : null;
    if (asResource) { const bad = tables.filter((c) => PART_SET.has(c)); if (bad.length) push("resource-with-part-table", e, `a ${asResource} carries ${bad.join(", ")}; these only go on a part`); }
    if (ctx.kind === "common" && !asResource) { const bad = tables.filter((c) => PART_SET.has(c)); if (bad.length) push("part-table-in-common", e, `carries ${bad.join(", ")} in ${COMMON_PATH}; parts live in a block of parts`); }
    if (ctx.kind === "parts" && !res.length && !has("part")) push("not-a-part", e, `lives in this block of parts but is not a part (no part row); everything living here is a part`);
    const def = on.at("definition", e), isDef = def >= 0;
    for (const c of ON_DEFINITION_ONLY) if (has(c) && !isDef) push("on-definition-only", e, `${c} only goes on a definition`);
    const geoDef = isDef && GEOMETRY_SET.has(v.text("definition", "kind", def));
    for (const c of ON_GEOMETRY_ONLY) if (has(c) && !geoDef) push("on-geometry-only", e, `${c} only goes on a definition with geometry (${GEOMETRY_KINDS.join(", ")})`);
    if (isDef) {
      const own = has("part_block"), lives = has("lives_in");
      if (own === lives) push("definition-home", e, own ? "carries both part_block and lives_in; a definition's parts are stored in exactly one block" : "carries neither part_block nor lives_in; every definition says where its parts are stored, also one without parts");
    }
  }
  // 同一张表两行（不是明细的表）：照以前的先后报（表照声明，行号从小到大），放在最前面
  if (dupes.length) {
    dupes.sort((x, y) => x.ti - y.ti || x.row - y.row);
    const head: ContractIssue[] = dupes.map((d) => ({ code: "duplicate-property", block: B, entity: v.guid(d.e), detail: `${d.table} appears twice on this entity` }));
    out.splice(dups.length, 0, ...head);
  }
  // 引用指着的东西要对（第七节第 3 条等）：住在本块的照本块看；占位行按 GUID 去查（坏了不查）
  const fits = (want: readonly string[], e: number, k: string): boolean => {
    if (v.absent(e)) return want.includes(k);
    const im = on.at("imports", e);
    const alien = im >= 0 ? alienKindOfImport(v, im) : null;
    return want.some((w) => w.startsWith("alien:") ? alien === w && !RESOURCE_TABLES.some((c) => on.at(c, e) >= 0) : on.at(w, e) >= 0);
  };
  // 被指着的那一行是什么，这一次查里每行只解析一次（补二：两万个部件的 in、of 只指着三千来个定义；查完就丢，不跨次留）。
  // 钥匙只用行号就够：一次 checkBlock 只有一个 ctx.resolve（调的人照这一块属于哪个口岸给的，口岸先、common 后的先后已经定了），
  // 一行是占位行还是住在本块的也是定的，两种答案落不到同一把钥匙上。edited by Claude Opus 5.5 2026-11-18
  const kinds = new Map<number, string | null>();
  for (const rc of REF_COLS) {
    const want = REF_TARGETS[`${rc.table}.${rc.col}`];
    if (!want) continue;
    const vals = v.num(rc.table, rc.col), has = rc.optional ? v.has(rc.table, rc.col) : null, ent = v.num(rc.table, "entity");
    for (const r of v.rows(rc.table)) {
      if (has && has[r] === 0) continue;
      const t = vals[r];
      if (v.absent(t) && skip("what absent rows point at (target-kind)")) continue;
      let k = kinds.get(t);
      if (k === undefined) { k = v.absent(t) ? ctx.resolve(v.guid(t)) : livingKindOn(v, on, t) ?? "other"; kinds.set(t, k); }
      if (k === null) continue;   // 断的引用：不是问题
      if (!fits(want, t, k)) push("target-kind", ent[r], `${rc.table}.${rc.col} points at ${v.guid(t)}, which is ${k === "other" ? "not a resource" : `a ${k}`}; it should be ${want.join(" or ")}`);
    }
  }
  // 槽的代号同一个定义里不重（施工单第十八节第 4 条）
  for (const { table: t } of SLOT_TABLES) {
    const ent = v.num(t, "entity"), code = v.num(t, "code"), seen = new Map<number, Set<number>>(), told = new Set<string>();
    for (const r of v.rows(t)) {
      let s = seen.get(ent[r]);
      if (!s) { s = new Set(); seen.set(ent[r], s); }
      if (!s.has(code[r])) { s.add(code[r]); continue; }
      const k = `${ent[r]}:${code[r]}`;
      if (!told.has(k)) { told.add(k); push("slot-code-twice", ent[r], `${t} has code ${code[r]} twice on this definition; a face's code must name one slot`); }
    }
  }
  // 摆放只有一种写法（第二节）
  placementChecks(v, push);
  if (ctx.kind === "common") commonChecks(v, on, ctx.ports, skip, notChecked, push);
  else if (port) {
    definitionChecks(v, on, true, push);
    if (!content) push("embed-block", undefined, `holds no embedded content; with nothing embedded from ${ctx.owner ?? "its file"} the block and its embed_block row go`);
  } else partsChecks(v, ctx, skip, push);
  if (notChecked.size) push("not-checked", undefined, `not checked this time: ${[...notChecked].map(([what, why]) => `${what}, because ${why}`).join("; ")}`);
  return out;
}

function placementChecks(v: BlockView, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  {
    const ax = v.num("rotation", "axis"), an = v.num("rotation", "angle"), ent = v.num("rotation", "entity");
    for (const r of v.rows("rotation")) {
      const a = an[r], x = [ax[r * 3], ax[r * 3 + 1], ax[r * 3 + 2]], e = ent[r];
      if (!(a > 0 && a <= 180)) push("rotation-angle", e, `angle ${a}; it must be > 0 and <= 180 (no rotation = no rotation row)`);
      const m = Math.max(Math.abs(x[0]), Math.abs(x[1]), Math.abs(x[2]));
      if (m !== 1) push("rotation-axis", e, `axis (${x.join(", ")}): the coordinate with the largest magnitude must be 1 or -1`);
      if (a === 180) { const f = x.find((y) => y !== 0); if (f !== undefined && f < 0) push("rotation-180-sign", e, `at 180 degrees the first non-zero coordinate of the axis must be positive, axis (${x.join(", ")})`); }
    }
  }
  {
    const s = v.num("scale", "xyz"), ent = v.num("scale", "entity");
    for (const r of v.rows("scale")) {
      const x = [s[r * 3], s[r * 3 + 1], s[r * 3 + 2]], e = ent[r];
      if (x.some((y) => y === 0)) push("scale-zero", e, `scale (${x.join(", ")}) has a zero`);
      if (x[1] < 0 || x[2] < 0) push("scale-negative", e, `scale (${x.join(", ")}): only the first may be negative`);
    }
  }
  {
    const p = v.num("position", "xyz"), ent = v.num("position", "entity"), g = v.grid("position", "xyz");
    const [lo, hi] = g && g.bits === 64 ? [-(2 ** 53), 2 ** 53] : [-2147483648, 2147483647];
    const cells = g ? `${g.unit} cells within ${g.bits === 64 ? "±2^53" : "32 bits"}` : "cells";
    for (const r of v.rows("position")) {
      for (let j = 0; j < 3; j++) {
        const x = p[r * 3 + j];
        if (!Number.isInteger(x) || x < lo || x > hi) { push("position-not-integer", ent[r], `position ${x} is not a whole number of ${cells}`); break; }
      }
    }
  }
}

function commonChecks(v: BlockView, on: OnTables, ports: PortFacts | undefined, skip: (what: string) => boolean, notChecked: Map<string, string>, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  definitionChecks(v, on, false, push);
  importChecks(v, on, ports, skip, notChecked, push);
  const xEnt = v.num("external_file", "entity");
  for (const r of v.rows("external_file")) {
    const p = v.text("external_file", "path", r), bad = externalPathProblem(p);
    if (bad) push("external-path", xEnt[r], `external_file.path "${p}" ${bad}`);
  }
  // 口岸块的路径挂在外面的文件那一行上（刀 1c）
  const bEnt = v.num("embed_block", "entity");
  for (const r of v.rows("embed_block")) if (on.at("external_file", bEnt[r]) < 0) push("embed-block", bEnt[r], `carries embed_block but is not an external file; an embed block belongs to the file its content was embedded from`);
}

/**
 * 定义的种类和几何的块、lives_in、块的路径：common 和口岸块（刀 1c）都查。
 * 口岸块里：lives_in 只能指着同一块里嵌入的定义（统筹定，问 5）；路径在 imports/ 下面；embed_block 不在这里（embed-table 已经报）。
 */
function definitionChecks(v: BlockView, on: OnTables, port: boolean, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  const dEnt = v.num("definition", "entity"), dHas = v.has("definition", "file");
  for (const r of v.rows("definition")) {
    const k = v.text("definition", "kind", r), e = dEnt[r];
    if (!(DEFINITION_KINDS as readonly string[]).includes(k)) { push("definition-kind", e, `definition kind "${k}" is not one of ${DEFINITION_KINDS.join(", ")}`); continue; }
    if (k === "empty" && dHas[r] === 1) push("definition-file", e, `an empty definition has no geometry, but its file says "${v.text("definition", "file", r)}"`);
    if (GEOMETRY_SET.has(k) && dHas[r] !== 1) push("definition-file", e, `a ${k} definition has no file; its geometry is a block of its own`);
  }
  // lives_in 只许一层、不许指着自己（第七节第 5 条）：指着的要自成一块
  const lEnt = v.num("lives_in", "entity"), lBlk = v.num("lives_in", "block");
  for (const r of v.rows("lives_in")) {
    const e = lEnt[r], t = lBlk[r];
    if (t === e) { push("lives-in-target", e, "lives_in points at itself"); continue; }
    if (port) {
      if (on.at("definition", t) < 0) { push("lives-in-target", e, `lives_in points at ${v.guid(t)}, which is not embedded in this block; an embedded definition's parts live with a definition embedded from the same file`); continue; }
    } else if (v.absent(t) || on.at("definition", t) < 0) continue;   // 指着的不是本块的定义：target-kind 报
    if (on.at("part_block", t) < 0 || on.at("lives_in", t) >= 0) push("lives-in-target", e, `lives_in points at ${v.guid(t)}, which does not store parts of its own (it has no part_block); only one level is allowed`);
  }
  const seen = new Map<string, number>();
  for (const tableName of FILE_TABLES) {
    if (port && tableName === "embed_block") continue;
    const ent = v.num(tableName, "entity"), has = tableName === "definition" ? dHas : null;
    for (const r of v.rows(tableName)) {
      if (has && has[r] !== 1) continue;
      const p = v.text(tableName, "file", r), e = ent[r];
      const bad = pathProblem(p, port || tableName === "embed_block" ? "imports" : "workpiece");
      if (bad) push("file-path", e, `${tableName}.file "${p}" ${bad}`);
      const was = seen.get(p);
      if (was !== undefined && !bad) push("file-path", e, `${tableName}.file "${p}" is also the file of ${v.guid(was)}`);
      else seen.set(p, e);
    }
  }
}

/**
 * 来历表（契约第十一节第 3、4、8 条；施工单第十七节 Q1、Q9）：
 * · how 是 link / embed / append 之一；
 * · 哪几栏写不写跟着 how：link 写 file、as，不写 stamp、seal；embed 写 file、as、stamp、seal；append 不写 as、stamp、seal，file 可写可不写
 *   （同一份文件里抄出来的没有 file）；
 * · as 是 definition / material / texture / uv_set 之一（一套 UV 刀 1c 加，统筹定）；
 * · link、embed 的这边没有内容：不带资源的表；append 的就是自己的东西：带一种资源的表；
 * · embed 的内容在它那份文件的口岸块里（刀 1c）：没有 = embed-without-content。
 * 同一个身份两行来历归 duplicate-property；file 指着的不是外面的文件归 target-kind。
 */
function importChecks(v: BlockView, on: OnTables, ports: PortFacts | undefined, skip: (what: string) => boolean, notChecked: Map<string, string>, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  const fCol = v.num("imports", "file");
  const ent = v.num("imports", "entity"), fHas = v.has("imports", "file"), aHas = v.has("imports", "as"), stHas = v.has("imports", "stamp"), seHas = v.has("imports", "seal");
  for (const r of v.rows("imports")) {
    const e = ent[r], how = v.text("imports", "how", r);
    if (!(TAKE_MODES as readonly string[]).includes(how)) { push("import-how", e, `imports.how "${how}" is not one of ${TAKE_MODES.join(", ")}`); continue; }
    const want: Record<"file" | "as" | "stamp" | "seal", boolean | null> = how === "link" ? { file: true, as: true, stamp: false, seal: false }
      : how === "embed" ? { file: true, as: true, stamp: true, seal: true } : { file: null, as: false, stamp: false, seal: false };
    const got = { file: fHas[r] === 1, as: aHas[r] === 1, stamp: stHas[r] === 1, seal: seHas[r] === 1 };
    for (const k of ["file", "as", "stamp", "seal"] as const) {
      if (want[k] === null || want[k] === got[k]) continue;
      push("import-columns", e, want[k] ? `a ${how} row needs imports.${k}` : `a ${how} row does not write imports.${k}`);
    }
    if (got.as) { const a = v.text("imports", "as", r); if (!(ALIEN_AS as readonly string[]).includes(a)) push("alien-as", e, `imports.as "${a}" is not one of ${ALIEN_AS.join(", ")}`); }
    if (v.absent(e)) continue;   // 挂在占位行上：absent-with-properties 已经报了
    const res = RESOURCE_TABLES.filter((c) => on.at(c, e) >= 0);
    if (how === "append" && !res.length) push("import-role", e, "an append row is one's own resource with a note of where it came from, but this entity carries no resource table");
    if (how !== "append" && res.length) push("import-role", e, `a ${how} row has no content in this block (it lives ${how === "link" ? "in the other file" : "in an embed block"}), but this entity carries ${res.join(", ")}`);
    if (how === "embed" && got.file) {
      // 刀 1c：内容在它那份文件的口岸块里（第 ③ 段：直接问那一块，file-index.ts）；读不懂的不再报（已经点名）；身份重了的这一轮不查
      const what = "whether embedded things have content in their embed block (embed-without-content)";
      if (skip(what)) continue;
      const f = v.guid(fCol[r]), st = ports ? ports.state(f) : "none";
      if (st === "unreadable") continue;
      if (typeof st === "object") { notChecked.set(what, st.broken); continue; }
      if ((ports?.contentIn(f, v.guid(e)) ?? null) === null) push("embed-without-content", e, `imports says embed from ${f}, but there is no content for it in the embed block of that file`);
    }
  }
}

function partsChecks(v: BlockView, ctx: BlockCheckContext, skip: (what: string) => boolean, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  const owner = ctx.owner!;
  const pin = v.num("part", "in"), pe = v.num("part", "entity");
  // 部件的行住在它所在的那个定义的老家那一块里（第七节第 3 条）
  const homes = new Map<number, string | null>();   // 同一个定义的老家这一次查里只问一次（补二）
  if (ctx.home) for (const r of v.rows("part")) {
    const i = pin[r];
    if (!v.absent(i)) continue;   // 指着本块住着的行：target-kind 已经报了
    if (skip("whether parts live in the block of the definition they are in (part-home)")) break;
    const g = v.guid(i);
    let h = homes.get(i);
    if (h === undefined) { h = ctx.home(g); homes.set(i, h); }
    if (h !== null && h !== owner) push("part-home", pe[r], `is in ${g}, whose parts are stored in the block of ${h}, not in this block of ${owner}`);
  }
  // 这一块里的部件不许一路摆回自己（第七节第 4 条；跨块的由调的人收齐了再查）
  const { places } = blockLinks(v, "parts");
  const edges = new Map<string, readonly string[]>([...places].map(([k, s]) => [k, [...s]]));
  for (const cyc of findCycles(edges)) {
    const first = v.rows("part").find((r) => v.guid(pin[r]) === cyc[0] && v.guid(v.num("part", "of")[r]) === cyc[1 % cyc.length]);
    push("definition-cycle", first === undefined ? undefined : pe[first], `definitions contain each other in a circle: ${[...cyc, cyc[0]].join(" contains ")}`);
  }
}

// ───────────── 块和块之间：一块用到了外面的谁 ─────────────

/**
 * 一份几何的面上写着的槽的代号，在它所属的定义的槽里找不找得到（施工单第十八节第 4 条；小弟提的是「毛病」，统筹定）：
 * used = geometry-check.ts usedSlotCodes 的结果（面上的数组 → 出现过的代号），slots = 这个定义的槽（file-index.ts slotsOf；一块里按行问 = slotsAt）。
 * 找不到 = slot-code-missing，每个数组报一次、点名前几个代号。数组 → 哪张槽的明细照 schema.ts SLOT_TABLES。
 */
export function checkSlotCodes(block: BlockId, owner: string | undefined, used: ReadonlyMap<string, ReadonlySet<number>>, slots: ReadonlyMap<string, ReadonlySet<number>> | undefined): ContractIssue[] {
  const out: ContractIssue[] = [];
  for (const [array, codes] of used) {
    const t = SLOT_TABLES.find((x) => x.faces === array)?.table ?? array, have = slots?.get(t);
    const missing = [...codes].filter((c) => !have?.has(c)).sort((x, y) => x - y);
    if (!missing.length) continue;
    out.push({ code: "slot-code-missing", block, entity: owner, detail: `${array} uses code${missing.length > 1 ? "s" : ""} ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? ", …" : ""}, which ${missing.length > 1 ? "are" : "is"} not in this definition's ${t} (a code without its slot row)` });
  }
  return out;
}

export interface BlockLinks {
  /**
   * 这一块用到了谁（usersOf 数的就是它）：存部件的块 = 占位行里有人指着的 GUID，不含只经 part.in 指着的（那是「在它里面」，不是用它；
   * 施工单第四十节第 8 处：分开摆它的和在它里面的）；common = 本块的引用指着的（也算住在本块的，材质槽、UV 槽的明细在这里）；
   * 几何 = 空（几何的块不指着外面，施工单第十八节）。
   */
  readonly outgoing: ReadonlySet<string>;
  /** 存部件的块：在哪个定义里（part.in）→ 摆着哪些（part.of）。key 就是这一块存着谁的部件。别的块 = 空。 */
  readonly places: ReadonlyMap<string, ReadonlySet<string>>;
  /** 存部件的块：在哪个定义里 → 那些部件写着的层（in_layer.layer）。 */
  readonly layers: ReadonlyMap<string, ReadonlySet<string>>;
}

export const EMPTY_LINKS: BlockLinks = Object.freeze({ outgoing: new Set<string>(), places: new Map<string, ReadonlySet<string>>(), layers: new Map<string, ReadonlySet<string>>() });

const addTo = (m: Map<string, Set<string>>, k: string, x: string): void => { let s = m.get(k); if (!s) { s = new Set(); m.set(k, s); } s.add(x); };

/**
 * 从一块的表里数出它用到了谁。存部件的块：只数指着占位行的；part.in 不算「用」，记进 places / layers 的 key。
 * common：本块里的引用也算（材质用贴图、架上的条目、lives_in）。只读程序的列（人的引用不算用，第三十九节第 4 处）。
 * 和只解开头的那一份（reader.ts _partLinks）一样：两边只看 NAMES_FIRST 里那几列能算出来的东西。
 */
export function blockLinks(v: BlockView, kind: "common" | "parts" | "embed"): BlockLinks {
  const outgoing = new Set<string>(), places = new Map<string, Set<string>>(), layers = new Map<string, Set<string>>();
  if (kind === "common" || kind === "embed") {   // 口岸块（刀 1c）：内容里的引用和 common 一样数
    for (const rc of REF_COLS) {
      const vals = v.num(rc.table, rc.col), has = rc.optional ? v.has(rc.table, rc.col) : null;
      for (const r of v.rows(rc.table)) if (!has || has[r] === 1) outgoing.add(v.guid(vals[r]));
    }
    return { outgoing, places, layers };
  }
  const pin = v.num("part", "in"), pof = v.num("part", "of"), pe = v.num("part", "entity");
  const inOf = new Map<number, string>();
  for (const r of v.rows("part")) {
    const i = v.guid(pin[r]), o = pof[r];
    addTo(places, i, v.guid(o));
    if (v.absent(o)) outgoing.add(v.guid(o));
    inOf.set(pe[r], i);
  }
  const le = v.num("in_layer", "entity"), ll = v.num("in_layer", "layer");
  for (const r of v.rows("in_layer")) {
    const l = ll[r];
    if (v.absent(l)) outgoing.add(v.guid(l));
    const i = inOf.get(le[r]);
    if (i !== undefined) addTo(layers, i, v.guid(l));
  }
  return { outgoing, places, layers };
}

/** 程序的引用栏（REF_COLS）的「表.栏」：usesRow 挑「算用」的组。 */
const REF_COL_KEYS = new Set(REF_COLS.map((c) => `${c.table}.${c.col}`));
/**
 * 实体第 r 行被这一块用着没有（「谁在用它」，提案 8.7；和 blockLinks 的 outgoing 数的一样）：
 * common、口岸块 = 程序认识的引用栏指着它（entity 那一栏是挂在它名下的、人的引用不算）；存部件的块 = 它是占位行、被 part.of 或 in_layer.layer 指着（part.in 不算）。
 */
export function usesRow(v: BlockView, r: number, kind: "common" | "parts" | "embed"): boolean {
  if (kind === "parts") return v.absent(r) && (v.referrersIn(r, "part", "of").length > 0 || v.referrersIn(r, "in_layer", "layer").length > 0);
  for (const g of v.referrers(r)) if (REF_COL_KEYS.has(`${g.table}.${g.column}`)) return true;
  return false;
}
/** 槽的明细那几张表（material_slot / uv_slot）。 */
export const SLOT_TABLE_NAMES: readonly string[] = SLOT_TABLES.map((t) => t.table);

/** 有向图里的圈（每个圈报一次，从最小的那个点起；自己指着自己 = 一个点的圈）。 */
export function findCycles(edges: ReadonlyMap<string, readonly string[]>): string[][] {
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

/** 合起各块的 places（在哪个定义里 → 摆着哪些）：跨块查绕圈用。 */
export function mergePlaces(links: Iterable<BlockLinks>): Map<string, string[]> {
  const m = new Map<string, Set<string>>();
  for (const l of links) for (const [k, s] of l.places) for (const x of s) addTo(m, k, x);
  return new Map([...m].map(([k, s]) => [k, [...s]]));
}

// ───────────── 孤儿（第七节第 7 条）─────────────

/** 一个孤儿：GUID 和它是什么（资源的种类；外面的文件 = "external_file"）。 */
export interface Orphan { readonly guid: string; readonly kind: string }
export interface OrphanAnswer {
  /** false = 还有没装、也没读过名单的块：答不了（不是「没有孤儿」）。这时 orphans 是空的。 */
  readonly complete: boolean;
  readonly orphans: readonly Orphan[];
}

/**
 * 孤儿 = 从带 scene 的定义和素材架上的东西出发，顺着程序认识的每一种引用都走不到的资源（第七节第 7 条）。
 * 走的引用：common 里每一张表的引用列（材质用的贴图、贴图的一套 UV、来历指着的外面的文件、lives_in……），
 * 一个定义里面的部件摆着谁、在哪一层（parts：各块存部件的块的 blockLinks）。定义的几何用着的材质、UV 是 common 里槽的明细（entity = 那个定义），
 * 和别的引用列一样走（施工单第十八节：几何的块不再指着外面）。
 * 来历表的 remote_guid 不是引用（只是一栏 GUID），不算用着（以前的 copied_from 同样）；人的引用不算。外面的文件（external_file）不是资源，走不到也报，人自己清。
 * alien 没人用、也没上架 = 孤儿，种类报 "alien"（定稿 3.7）。
 */
export function findOrphans(common: BlockView, parts: Iterable<BlockLinks>, ports: Iterable<BlockView> = []): Orphan[] {
  const edges = new Map<string, Set<string>>();
  // 口岸块（刀 1c）：嵌入的东西的内容里的引用（嵌入的定义的槽用着的材质……）和 common 的一样走；它带的部件块在 parts 里
  for (const v of [common, ...ports]) for (const rc of REF_COLS) {
    const vals = v.num(rc.table, rc.col), has = rc.optional ? v.has(rc.table, rc.col) : null, ent = v.num(rc.table, "entity");
    for (const r of v.rows(rc.table)) if (!has || has[r] === 1) addTo(edges, v.guid(ent[r]), v.guid(vals[r]));
  }
  for (const l of parts) { for (const [k, s] of l.places) for (const x of s) addTo(edges, k, x); for (const [k, s] of l.layers) for (const x of s) addTo(edges, k, x); }
  const roots: string[] = [];
  const on = scanOn(common);   // common 的每个实体都要看：整栏扫一遍（补二）
  const sEnt = common.num("scene", "entity");
  for (const r of common.rows("scene")) if (!common.absent(sEnt[r]) && on.at("definition", sEnt[r]) >= 0) roots.push(common.guid(sEnt[r]));
  const tEnt = common.num("shelf_item", "target");
  for (const r of common.rows("shelf_item")) roots.push(common.guid(tEnt[r]));
  const seen = new Set<string>(roots), todo = [...roots];
  while (todo.length) { const g = todo.pop()!; for (const x of edges.get(g) ?? []) if (!seen.has(x)) { seen.add(x); todo.push(x); } }
  const out: Orphan[] = [];
  for (const e of common.rows("entity")) {
    if (common.absent(e)) continue;
    const k = livingKindOn(common, on, e) ?? (on.at("external_file", e) >= 0 ? "external_file" : null);
    if (k === null) continue;
    const g = common.guid(e);
    if (!seen.has(g)) out.push({ guid: g, kind: k.startsWith("alien:") ? "alien" : k });
  }
  return out.sort((a, b) => (a.guid < b.guid ? -1 : a.guid > b.guid ? 1 : 0));
}
