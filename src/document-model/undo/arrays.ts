// src/document-model/undo/arrays.ts —— 稠密数组组件：按表、按列、定宽（大刀第一刀第 3 节「稠密数组」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 第五刀之二第 5 节：账本的号每个 Arrays 自己数、快用完换一轮（代数 + 重新盖号）；devChecks 开着时 loadTable 放进来就拍照。edited 2026-11-22 by Claude Opus 5.5（大刀第五刀之二）
// 类型和进门查数照老的 lib/undo-tables/decl.ts 那张表搬过来（不是 import）：f64 有限、i32 / u8 范围、bool 0 或 1；宽度上限同老的。
// 状态 = 每张表：活着哪几行（end = 最大的活行 + 1，是活行算出来的）、有哪些列（按对象认：删了又加回一个同名的 = 新的列）、每一格的数。
// 账：
//   · 写的日志（回到记号用）：每一下记反过来怎么做；加行记被填掉的洞原来的原始值，所以取消之后连死行里的数都回到原样。
//   · 底账（一串段，第 5 刀）：每样东西在一段里第一次被动之前的值（表对象、列对象、活不活、一格的原始值）；「这一步的开头 / 上一次发布 / 最近一个记号」= 从那里起的几段合起来看。
//   · 落定封的记录 = 和开头比真不一样的那几样；活不活换了的行，它在每一列的数都抄进记录（以后被别的死行操作盖掉也还原得回来）。
// 死掉的行里的值没有意义：比、报都不看；记录里还是带着，好让对调能原样来回。
// 成批直接改（touch，大刀第四刀第 1 节）：声明的那一下把这些行记进账，之后写数组不经过表；
//   第二十五刀第 1 段：声明的行严格递增就不去重；每本账一趟记完（CellBook.noteMany，和一行一行记的结果一样）。edited 2026-11-26 by Claude Opus 5.5
//   写紧一刀：普通的一批写（行号严格递增时）、退回记号放回格子也走 noteMany 一趟记完再整批写（_noteCells 和 _touch 共用）。edited 2026-11-26 by Claude Opus 5.5
//   第二十五刀第 2、3 段：比对和落定攒行号用定长数组、本来有序就不排；交出去的东西不变。edited 2026-11-26 by Claude Opus 5.5
//   立记号、回到记号、发布、落定、取消，这张表加行、加列、删列（和整张拿掉）之后视图失效；
//   落定时照这一步旧值的账查碰过的 f64 格是不是有限的数（那里每一格只有一次，touch 多少次账都不涨）。
// 写之前交给核心的 where（第八刀第 2 节）= ArraysWriteSite：哪张表、哪一列；不是对着一列的写（加表、删表、加行、删行）column = null。
//   对着同一列反复写交同一个对象（列自己带一份），表那一级的也是表自己带一份。edited 2026-11-23 by Claude Opus 5.5（大刀第八刀）
// 账（openCursor，大刀第二十三刀第 1 节）：每本开着的账记「上一次 take 到现在哪张表的哪一列写过」——往两份底账记一笔的每一处都往账上记一笔
//   （一下写、回到记号 / 取消倒回去的每一处、对调记录里的每一处、打开文件放进来的一整张）。不按行记：一下写记一次，不随行数涨。
//   成批直接改的视图：从声明到失效，每一次 take 都报它那一列；失效之后的第一次 take 再报一次。没有账开着 = 一点不多花。
// 行级的账（openCursor({ rows: true })，BRep 工单第 23 刀，2026-12-22 Claude Code；设计 = ai-docs/20261221-yuanying-row-level-subscription-design.md）：
//   上面那一句「不按行记」说的是没订行号的账，它们一点没变。订了行号的账多知道「哪一行」：底账的每一段里「这一行头一次被写、头一次换死活」本来就有一个分支，
//   行号在那里往订了行号的账多记一笔（RowPile）；重复写同一行的那条最热的路不加代码。不过底账的几处另记：退回记号放回去的格和死活、成批直接改的视图（每次取账、失效时报它声明的行）。
//   不许漏报靠一条：每本订了行号的账，上一次取账都是一个段的边界（取账时当前这一段不空就立一个）——不然同一段里取完账再写同一行进不了「头一次」。
//   开账不立边界：开的那一刻当前这一段已经写过东西 = 到第一次取账为止行号一律交 null（blind）。一段开着的命令里取不了（边界会换掉柄手上拿着的账）。
//   落定、对调时给不活的行清 0 不报（那几行的数没有意思；再活过来时报的是死活，订的人整行重看）。
// 行号列（大刀第二十四刀第 1 节）：type "index" + of（这一列的数是哪一种东西的行号；容器不解释 of，原样带着交出来）。存成 32 位整数，
//   一格 = −1..2147483647 的整数；−1 = 不指着任何一行（照 Blender；上岸表第 127 件）。容器不查行号指着谁。
//   上岸表第 97 件（attribute-unit，edited 2026-11-29 by Claude Fable 5.2）：列的 type 从存法（f64 / i32 / u8 / bool / index）换成列的种类（ColumnType 七种），存法由种类定（STORE）；见 ColumnSpec。
//   不回收：这一步里被删过的行号（不管是不是这一步里才加的），到这一步落定或者取消之前 addRows 不发出去，不够就往后长；
//   回到记号把那一下删撤回了 = 那一行又活了，不算空号；回到记号撤回的加行交回来的号不算「删过」，可以再发（指着它的写都在记号之后，一起撤了）。
//   没有一步开着的放进来不适用。
//   多报的地方（可以多报，不许漏）：加列、删列那一列的名字也进 columns；对调 / 倒回去碰到的列都报，不比是不是真变了。edited 2026-11-25 by Claude Opus 5.5（大刀第二十三刀）
// 每一格永远有值（上岸表第 127 件，2026-12-02，Claude Fable 5.2；user 11-30：「has建议拿掉，太浪费空间了，照着blender来」）：
//   没有「可以空着」的列，没有「写了没有」那一排（原来第二十六刀的 optional / has / setHas 都拿掉了）。
//   加行、加列时没给值的格填这一列自己的声明里写着的 default_value（cellFromNothing；列的默认值工单第 1 刀，2026-12-17 Claude Opus 5.5）。
//   声明没写 default_value = checkSpec 照类型补上（defaultValueByType）：行号列 −1，别的 0。「照类型补什么」只写在那一个函数里。
//   一格能不能是 NaN（「没有」）也只看这一格：default_value 里有 null 的列放开 NaN，别的列只收有限的数（nanAllowed；列的默认值工单第 3 刀，2026-12-17 Claude Opus 5.5：grown 的词 nan 拆掉了）。
// 行号的反查和落定时填洞（2026-11-28 Claude Fable 5.2；user 11-28「最底下那一层自己记『谁指着这一行』」「O(n) 的 compact」）：
//   · 这一层认识的只有：表、列、行、「这一列的数是那张表的行号」。行号列指着哪张表 = 建 Arrays 时给的一句命名规则（indexTarget：所在的表名 + of → 表名；
//     没给 = of 就是表名）。之后谁指着谁全在这里记，没有人要来报「哪些列跟着改」。
//   · 谁算指着：活着的行里、不是 −1 的格。存法：每个行号列三条和列等长的数组（指着哪一行、同一串的上一格、下一格）+ 被指的表每行一个串头；串里没有先后的意思。
//     是算出来的：不进文件、不进撤销记录；第一次问到才建（过一遍这一列），之后每个改格子、改「有没有」、改死活的口上顺手改；
//     表或列挂上 / 拿掉、容量长大时扔掉，下次问到重建。
//   · 填洞：落定封账（seal）那一下自己做，没有口子让别人叫。这一步里删出来的洞拿表末尾的活行填上，照反查把指着被搬行的格改过去；
//     全是普通的写（进这一步的账和记录，撤销照格子放回，没有新的记录种类）。代价 = 删的行数 × 列数 + 被搬行被指的次数，和表多大无关。
//     不变量：没有一步开着时，每张挂着的表活的行数 = 末尾（没有死行）。一步之内照旧：刚删的行读得到、删过的号不再发、退回记号不填洞。
//     搬了哪几行（从哪到哪）在落定之后那一次发布的变动里（TableChanges.moved）。
// 带着的键、不认识的种类（文件协议收尾，2026-12-04，Claude Fable 5.2；user 12-04：「元婴开口可以」）：
//   · ColumnSpec.unknown_fields：这一列的声明里程序没读懂的键和值，原样带着、原样交出来；容器不解释（和 of、unit 一样），抄、删、撤销跟着这一列走。
//   · 第八种列的种类 "unknown"（不认识的种类）：程序不认识文件里写的那个种类的词。照声明里写的存法（store）当成普通的数带着，
//     加行、删行、并行照常维护（没给值的格填 0）；那个词在 unknown_fields.type 里，原样带着。不查数的意思（f64 的不查有限）；装不进存法的数照旧拒。
// 本文件只 import core.ts、show.ts、json.ts（JSON 的类型和「查一遍、深冻」）。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { show } from "./show.ts";
import { copyJson, type Json } from "./json.ts";

/** 列的种类（attribute-unit，上岸表第 97 件；user 2026-11-29 定的七种和名字。edited 2026-11-29 by Claude Fable 5.2）。
 *  一列是哪一种，写在这一列自己的声明（ColumnSpec.type）里；一格多大由种类定，不另写：
 *    bool = 一个字节，0 或 1；enum = 一个字节，数是 names 里的第几个；index = 32 位整数，别的表的行号（of）；
 *    float_with_unit / generic_float = 64 位浮点，有限的数；int_with_unit / generic_int = 32 位整数。
 *  带量纲的数（float_with_unit / int_with_unit）必须写 unit；无量纲也是明写的一句单位。generic 的两种是序号、句柄这类，不带单位。
 *  容器只查声明的样子（哪种带哪几栏），不解释 of、unit：原样带着、原样交出来。unit 是不是度量衡小库登记过的，由 src/document-model/attribute-unit 的规矩查。
 *  声明建了就不改：换单位、换种类没有直接改写的路。
 *  第八种 "unknown" = 不认识的种类（2026-12-04）：文件里那个种类的词这个程序不认识。一格多大看声明里的 store；词本身在 unknown_fields.type 里。
 *    容器照存法带着它、照常维护行，不解释它的数。 */
export type ColumnType = "bool" | "enum" | "index" | "float_with_unit" | "int_with_unit" | "generic_float" | "generic_int" | "unknown";
/** 认识的七种（"unknown" 之外的）。 */
export type KnownColumnType = Exclude<ColumnType, "unknown">;
/** 一格怎么存（文件里那个数组自己写着的那四种）。只有不认识的种类要在声明里写它；认识的种类存法由种类定。 */
export type ColumnStore = "f64" | "i32" | "u8" | "bool";
export interface ColumnSpec {
  readonly name: string;
  readonly type: ColumnType;
  /** 只在 type 是 "unknown" 时有，而且必须有：这一列的数怎么存。 */
  readonly store?: ColumnStore;
  /** 只在 type 是 "index" 时有，而且必须有：这一列的数是哪一种东西的行号。非空的字符串。容器不解释它，原样带着、原样交出来。 */
  readonly of?: string;
  /** 只在 type 是 "float_with_unit" / "int_with_unit" 时有，而且必须有：单位那句话。非空的字符串。容器不解释它。 */
  readonly unit?: string;
  /** 只在 type 是 "enum" 时有，而且必须有：几号是什么名字（第 i 个 = 数 i 的名字）。1..256 个、非空、不重复。格里的数必须小于它的长度。 */
  readonly names?: readonly string[];
  readonly tuple_size?: number;       // 一个 element 几个分量，默认 1
  /** 列的继承规则（上岸表第 114 件，user 2026-11-30 批）：几行并成一行、凭空挨着长出来时这一列的值怎么取。哪种列都可以带；容器只查样子、原样带着，不解释。
   *  要不要必须带，由几何类型的规矩定（mesh 的四张表上除了真相列都必须带）。 */
  readonly inheritance?: ColumnInheritance;
  /** 一格是凭空来的、没有人给值时填什么（列的默认值工单，user 2026-12-17）：一个数组，长度 = 宽。每个分量和格子里存的是同一种数（bool 写 0 / 1，enum 写第几个名字的号，行号列只许 −1）；
   *  null = 这一格凭空时是 NaN（「没有」），只许写在存小数的两种列上。只在一格出生、没有人给值的那一下用；之后格子里存的就是那个数。
   *  建列时可以不写 = 容器照类型补上（defaultValueByType）；容器交出来的声明（columns()）一定带着。 */
  readonly default_value?: DefaultValue;
  /** 带着的键（2026-12-04）：这一列的声明里程序没读懂的键和值（一本 JSON 的字典），原样带着、原样交出来，容器不解释。
   *  type 是 "unknown" 时必须有 unknown_fields.type = 文件里写的那个种类的词（非空的字符串，不是认识的七种之一）。 */
  readonly unknown_fields?: { readonly [key: string]: Json };
}
/** 声明里的 default_value：普通 JSON，一个分量一个有限的数，或者 null（= NaN）。 */
export type DefaultValue = readonly (number | null)[];
/** 列的继承规则的四栏（上岸表第 114 件；第四栏 = 绘制工单第 3 刀，2026-12-09，user 批；grown 收成两个词 = 列的默认值工单第 3 刀，2026-12-17，user 批；样子 = 绘制工单第 1 刀的数据契约那一页第二、五节）。
 *  merge：几行并成一行时取谁——all = 都有才算（都不是 0 才留第一个，不然取头一个是 0 的）/ any = 有一个就算 / first = 取第一个 / same = 一样才留、不一样填默认值。
 *  grown：凭空挨着长出来时——default_value = 填这一列的 default_value / neighbour = 跟旁边（照抄挨着的那一个；没有旁边 = 填 default_value）。
 *  differ：并的时候几行的值不一样要不要说一声——say / quiet。
 *  interpolation：夹在几个之间时——linear = 按各占多少混（只许写在存小数的两种列上）/ nearest = 取占得最多的那一个（一样多 = 先写的）。 */
export interface ColumnInheritance { readonly merge: "all" | "any" | "first" | "same"; readonly grown: "default_value" | "neighbour"; readonly differ: "say" | "quiet"; readonly interpolation: "linear" | "nearest" }
const INHERIT_VALUES = { merge: ["all", "any", "first", "same"], grown: ["default_value", "neighbour"], differ: ["say", "quiet"], interpolation: ["linear", "nearest"] } as const;
const isFloatType = (t: unknown): boolean => t === "float_with_unit" || t === "generic_float";
/** 继承规则的样子对不对：对 = null，不对 = 原因。type = 这一列的种类（给了才查「只许写在存小数的两种列上」的 linear）。几何类型整理进门的表时也问它。 */
export function inheritanceProblem(x: unknown, type?: ColumnType): string | null {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return "inheritance is not a dictionary";
  const keys = Object.keys(x);
  for (const k of keys) if (!Object.prototype.hasOwnProperty.call(INHERIT_VALUES, k)) return `inheritance has no "${k}" (it has merge, grown, differ, interpolation)`;
  for (const [k, vs] of Object.entries(INHERIT_VALUES)) {
    const v = (x as Record<string, unknown>)[k];
    if (!(vs as readonly unknown[]).includes(v)) return `inheritance.${k} ${show(v as never)} is not one of ${vs.join(", ")}`;
  }
  if (type !== undefined && !isFloatType(type)) {
    if ((x as { interpolation?: unknown }).interpolation === "linear") return `inheritance.interpolation "linear" is only for float_with_unit / generic_float columns (this one is ${type})`;
  }
  return null;
}
/** 写之前交给核心的 where：这一下写在哪张表的哪一列。不是对着一列的写 = column 是 null。 */
export interface ArraysWriteSite { readonly table: string; readonly column: string | null }
export interface ReadonlyNumbers { readonly length: number; readonly [i: number]: number }
export interface ColumnInit { readonly spec: ColumnSpec; readonly data: ArrayLike<number> }
/** 声明没写 default_value 时照类型补什么：行号列 −1（不指着任何一行），别的 0。凭空时是「没有」（null）的列得自己写，不从别的栏里猜。
 *  「补什么」全仓只写在这里：容器整理声明、打开文件进门、加列的命令都问它。宽不是 1..64 的整数 = null（声明本身不对，留给容器拒）。 */
export function defaultValueByType(spec: Pick<ColumnSpec, "type" | "tuple_size">): DefaultValue | null {
  const w = spec.tuple_size ?? 1;
  if (!Number.isInteger(w) || w < 1 || w > 64) return null;
  return Object.freeze(new Array<number | null>(w).fill(spec.type === "index" ? -1 : 0));
}
/** default_value 的样子对不对：对 = null，不对 = 原因。spec 别的几栏先查过是对的。几何类型整理进门的表时也问它。 */
export function defaultValueProblem(x: unknown, spec: ColumnSpec): string | null {
  const w = spec.tuple_size ?? 1;
  if (!Array.isArray(x) || x.length !== w) return `default_value ${show(x as never)} is not a list of ${w} number${w === 1 ? "" : "s"} (one per number of an element)`;
  for (let i = 0; i < w; i++) {
    const v: unknown = x[i], at = `default_value[${i}]`;
    if (v === null) {
      if (!isFloatType(spec.type)) return `${at}: null (no value) is only for float_with_unit / generic_float columns (this one is ${spec.type})`;
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v)) return `${at} ${show(v as never)} is not a finite number or null`;
    if (spec.type === "index" && v !== -1) return `${at} ${v}: an index column has -1 (it points at no row)`;
    if (spec.type === "enum" && !(Number.isInteger(v) && v >= 0 && v < spec.names!.length)) return `${at} ${v} is not one of its ${spec.names!.length} enum values`;
    const why = TYPES[storeOf(spec)].problem(v);
    if (why) return `${at} ${why}`;
  }
  return null;
}
/** 一格是凭空来的（加列时已经在的每一行；加行时没给值的列；继承规则说「填默认值」的时候）填什么：这一列的 default_value，宽度个数（null = NaN）。
 *  要知道空格填什么的都问它，不自己照类型判。声明没写（还没进过容器的）= 照类型补的那一份。
 *  （grown: "neighbour" 的列容器照旧填它：「旁边」是谁容器不知道，跟旁边由知道的那一层给值。） */
export function cellFromNothing(spec: Pick<ColumnSpec, "type" | "tuple_size" | "default_value">): readonly number[] {
  return (spec.default_value ?? defaultValueByType(spec)!).map((x) => (x === null ? NaN : x));
}
/** 一列里被动过的格原来的值（Arrays.cellsBefore 交的；上岸表第 112 件）。rows 照行号排；values 一行 width 个数。 */
export interface CellsBefore { readonly rows: Int32Array; readonly values: ReadonlyNumbers; readonly width: number }
export interface TableChanges {
  readonly rows: Int32Array; readonly added: Int32Array; readonly removed: Int32Array;
  readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[];
  /** 落定时填洞搬过的行，一对一对：[从哪一行, 到哪一行, …]。只在落定之后那一次发布里有；撤销、重做不带（照 rows / added / removed 读）。 */
  readonly moved?: Int32Array;
}
/** 成批直接改的视图（ArrayTable.touch 交出来的）。 */
export interface TouchView {
  readonly column: string;
  readonly width: number;
  /** 声明的行：去过重，照给的先后。每次读交回同一个数组，调的人不许改它（表的账不靠这一份）。 */
  readonly rows: Int32Array;
  readonly valid: boolean;
  /** 可以直接写的整列（end × width 个数）。只许写 rows 里的行。失效之后读它 = 抛。 */
  readonly data: Float64Array;
}
/** 账上一张表的那一份（第二十三刀第 1 节）。 */
export interface TableTouched {
  /** 整张加了、拿掉了、换了（打开文件放进来的也算）：true = 整张重新看。 */
  readonly whole: boolean;
  /** 活着的行变了（加行、删行；回到记号 / 对调换了活不活的也算）：true = 每一列都当变了。 */
  readonly rows: boolean;
  /** 列加了、删了（删了又加回一个同名的也算）。 */
  readonly columnsChanged: boolean;
  /** 写过的列的名字：去过重、照字符串排好。 */
  readonly columns: readonly string[];
  /** 哪几行（BRep 工单第 23 刀）。只有订了行号的账才有；whole 或 columnsChanged 是 true 时没有（整张重看）。 */
  readonly rowsTouched?: RowsTouched;
}
/** 账上一张表动过的行。可以多报，不许漏；只交行号，不交旧值、新值、先后。行号可能已经不活、可能在表的末尾之外。
 *  一个行号前后可以是两个不同的元素（填洞把末尾的行搬进洞里，删掉的号以后再发）：拿到一行 = 照现在的表把留着的、关于这一行的东西整行重看一遍。
 *  只报这一行自己的格和死活：点挪了，指着它的边那一行没被写 = 不报。 */
export interface RowsTouched {
  /** 这一列可能写过的行：升序、不重。columns 里有这一列而这里交 null = 太多了（或者说不出是哪几行），整列重看。columns 里没有的列 = 空的。 */
  cells(column: string): Int32Array | null;
  /** 死活可能变过的行：升序、不重。rows 是 true 而这里是 null = 整张重看。rows 是 false = 空的。新活过来的行每一列都要看（不另在 cells 里报）。 */
  readonly alive: Int32Array | null;
}
/** 一本账：take 交「上一次 take 到现在」写过的（没有 = null），交完清掉；close 之后不再记。 */
export interface ArraysCursor { take(): ReadonlyMap<string, TableTouched> | null; close(): void }
interface Acc { whole: boolean; rows: boolean; cols: boolean; names: Set<string> }
type CurAcc = Map<string, Acc>;

/** 「太多」的门槛（【试行】，全仓只写在这里）：一本账里一列（或者死活）攒的行号超过 max(least, 这张表的行数 ÷ part) 就退成 null。 */
const TOUCHED_ROWS_LIMIT = { least: 64, part: 4 };
const touchedRowsLimit = (end: number): number => Math.max(TOUCHED_ROWS_LIMIT.least, Math.floor(end / TOUCHED_ROWS_LIMIT.part));
const NO_ROWS = new Int32Array(0);
/** 一本订了行号的账里，一列（或者一张表的死活）攒的行号。可以重复，取账时才排好去重；过了门槛就停（full）。 */
class RowPile {
  readonly #tab: Tab;
  #n = 0;
  #rows = NO_ROWS;
  #full = false;
  constructor(tab: Tab) { this.#tab = tab; }
  add(r: number): void {
    if (this.#full || !this.#room(1)) return;
    this.#rows[this.#n++] = r;
  }
  addMany(rows: Int32Array): void {
    if (this.#full || !rows.length || !this.#room(rows.length)) return;
    this.#rows.set(rows, this.#n); this.#n += rows.length;
  }
  /** 再放 k 个放不放得下；过门槛 = 退成 null，之后不再攒。 */
  #room(k: number): boolean {
    const need = this.#n + k;
    if (need <= this.#rows.length) return true;
    const limit = touchedRowsLimit(this.#tab.end);
    if (need > limit) { this.#full = true; this.#rows = NO_ROWS; this.#n = 0; return false; }
    const g = new Int32Array(Math.min(limit, Math.max(need, 8, this.#rows.length * 2))); g.set(this.#rows.subarray(0, this.#n)); this.#rows = g;
    return true;
  }
  /** 升序、不重的一份；太多 = null。交出去之后这一堆不再用。 */
  sorted(): Int32Array | null { return this.#full ? null : sortedUnique(this.#rows, this.#n); }
}
/** 一本订了行号的账里一张表的那几堆。 */
interface TabPiles { alive: RowPile | null; readonly cells: Map<string, RowPile> }
/** 一本开着的账。piles = 没订行号的是 null。blind = 开账时当前这一段已经写过东西：到第一次取账为止说不出行号。 */
interface Cur { acc: CurAcc; piles: Map<string, TabPiles> | null; blind: boolean }

export interface ArraysChanges {
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[]; readonly tablesRemoved: readonly string[];
}

type Typed = Float64Array | Int32Array | Uint8Array;
/** devChecks：表长大时换下来的旧数组每格填的毒值（整列那一条路关的时候也拿它认「往过期的数组里写了」）。 */
function poisonOf(spec: ColumnSpec): number { const st = storeOf(spec); return st === "f64" ? NaN : st === "i32" ? 2147483647 : st === "index" ? -1 : 255; }
const TYPES = {
  f64: { make: (n: number): Typed => new Float64Array(n), maxWidth: 64, problem: (x: number) => (Number.isFinite(x) ? null : `${x} is not a finite number`) },
  i32: { make: (n: number): Typed => new Int32Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= -2147483648 && x <= 2147483647 ? null : `${x} is out of i32 range`) },
  u8: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= 0 && x <= 255 ? null : `${x} is out of u8 range`) },
  bool: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 1, problem: (x: number) => (x === 0 || x === 1 ? null : `${x} is not 0 or 1 (bool)`) },
  index: { make: (n: number): Typed => new Int32Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= -1 && x <= 2147483647 ? null : `${x} is not a row number (0..2147483647, or -1 for none)`) },
} as const;
/** 列的种类 → 一格怎么存（TYPES 的键）。种类定了，存法就定了。 */
const STORE = { bool: "bool", enum: "u8", index: "index", float_with_unit: "f64", generic_float: "f64", int_with_unit: "i32", generic_int: "i32" } as const satisfies Record<KnownColumnType, keyof typeof TYPES>;
const STORES: readonly ColumnStore[] = ["f64", "i32", "u8", "bool"];
/** 这一列一格怎么存：认识的种类由种类定；不认识的种类看声明里的 store。 */
const storeOf = (s: ColumnSpec): keyof typeof TYPES => (s.type === "unknown" ? s.store! : STORE[s.type]);
/** 这一列放不放开 NaN（「没有」）：default_value 里有 null 的（列的默认值工单第二节第 4 条，user 2026-12-17）。 */
const nanAllowed = (s: ColumnSpec): boolean => s.default_value?.includes(null) === true;
/** 每种列一个数占几个字节（rowBytes 查它，不现造数组）。 */
const ELEM_BYTES = { f64: 8, i32: 4, u8: 1, bool: 1, index: 4 } as const satisfies Record<keyof typeof TYPES, number>;

interface Col { readonly spec: ColumnSpec; readonly w: number; data: Typed; readonly tab: Tab; /** 写之前交给核心的 where。 */ readonly site: ArraysWriteSite; /** 按行的号，一种账一条（这一步开头的 / 上一次发布以来的 / 回到记号用的）；第一次被碰到时才分配。 */ readonly stamps: Stamps; /** 行号列：指着哪张表（名字）；别的列 = null。 */ readonly to: string | null; /** 反查：用到才建，null = 没建。 */ rev: Rev | null }
/** 一个行号列的反查。格 = 行 × 宽 + 第几个分量。at[格] = 它现在挂在哪一行的串上 + 1（0 = 没挂）；next / prev[格] = 同一串的下一格 / 上一格 + 1（0 = 没有）；
 *  head[被指的行] = 串头那一格 + 1。head 的长度 = 建的那一刻被指的表的容量（表不在 = 0）：指着这之外的格不挂。 */
interface Rev { readonly head: Int32Array; readonly at: Int32Array; readonly next: Int32Array; readonly prev: Int32Array }

function checkSpec(s: ColumnSpec, where: string): ColumnSpec {
  if (!s || typeof s.name !== "string" || !s.name) throw new Error(`${where}: a column needs a name`);
  const unknown = s.type === "unknown";
  if (typeof s.type !== "string" || (!unknown && !Object.prototype.hasOwnProperty.call(STORE, s.type))) throw new Error(`${where}: unknown column type ${show(s.type)} (the types are bool, enum, index, float_with_unit, int_with_unit, generic_float, generic_int; a type this program does not know is "unknown" with store and unknown_fields.type)`);
  if (unknown) { if (!STORES.includes(s.store as ColumnStore)) throw new Error(`${where}: an unknown-type column needs store (one of ${STORES.join(", ")}), got ${show(s.store as never)}`); }
  else if (s.store !== undefined) throw new Error(`${where}: store is only for unknown-type columns (this one is ${s.type})`);
  let carried: { readonly [key: string]: Json } | undefined;
  if (s.unknown_fields !== undefined) {
    const c = copyJson(s.unknown_fields, `${where}: column ${s.name}: unknown_fields`);
    if (c === null || typeof c !== "object" || Array.isArray(c)) throw new Error(`${where}: column ${s.name}: unknown_fields is not a dictionary`);
    carried = c as { readonly [key: string]: Json };
  }
  // carried 里只放程序没读懂的：声明的骨架（哪张表、叫什么、数在哪）不在里面；程序自己读了的那一栏（认识的种类的 type、of、unit、names）不在里面。
  //   inheritance、default_value 可以两边都有：carried.inheritance = 文件里那一份这个程序不认识的，inheritance = 程序照着办的。
  if (carried) for (const k of Object.keys(carried)) {
    if (k === "domain" || k === "name" || k === "array") throw new Error(`${where}: column ${s.name}: unknown_fields cannot hold ${show(k)} (the declaration keeps it for itself)`);
    if (k === "type" ? !unknown : (k === "of" && s.type === "index") || (k === "unit" && (s.type === "float_with_unit" || s.type === "int_with_unit")) || (k === "names" && s.type === "enum")) throw new Error(`${where}: column ${s.name}: unknown_fields cannot hold ${show(k)} (a ${s.type} column says it itself)`);
  }
  if (unknown) {
    const word = carried?.type;
    if (typeof word !== "string" || !word || Object.prototype.hasOwnProperty.call(STORE, word)) throw new Error(`${where}: an unknown-type column needs unknown_fields.type (the type word as the file says it: a non-empty string that is not one of the known types), got ${show(word as never)}`);
  }
  const maxWidth = unknown ? 64 : TYPES[storeOf(s)].maxWidth;   // 不认识的种类：宽只照骨架（1..64），不照存法另收紧
  const w = s.tuple_size ?? 1;
  if (!Number.isInteger(w) || w < 1 || w > maxWidth) throw new Error(`${where}: tuple_size ${w} is not 1..${maxWidth} for ${s.type}`);
  if (s.type === "index") { if (typeof s.of !== "string" || !s.of) throw new Error(`${where}: an index column needs of (a non-empty string naming what its numbers are rows of), got ${show(s.of)}`); }
  else if (s.of !== undefined) throw new Error(`${where}: of is only for index columns (this one is ${s.type})`);
  const withUnit = s.type === "float_with_unit" || s.type === "int_with_unit";
  if (withUnit) { if (typeof s.unit !== "string" || !s.unit) throw new Error(`${where}: a ${s.type} column needs unit (a non-empty string; a dimensionless number says so with its unit), got ${show(s.unit)}`); }
  else if (s.unit !== undefined) throw new Error(`${where}: unit is only for float_with_unit / int_with_unit columns (this one is ${s.type})`);
  let names: readonly string[] | undefined;
  if (s.type === "enum") {
    const ns: unknown = s.names;
    if (!Array.isArray(ns) || ns.length < 1 || ns.length > 256 || ns.some((x) => typeof x !== "string" || !x) || new Set(ns).size !== ns.length) throw new Error(`${where}: an enum column needs names (1..256 non-empty strings, no two the same), got ${show(ns as never)}`);
    names = Object.freeze((ns as string[]).slice());
  }
  else if (s.names !== undefined) throw new Error(`${where}: names is only for enum columns (this one is ${s.type})`);
  let inheritance: ColumnInheritance | undefined;
  if (s.inheritance !== undefined) {
    const d = inheritanceProblem(s.inheritance, s.type);
    if (d) throw new Error(`${where}: column ${s.name}: ${d}`);
    inheritance = Object.freeze({ merge: s.inheritance.merge, grown: s.inheritance.grown, differ: s.inheritance.differ, interpolation: s.inheritance.interpolation });
  }
  const bare: ColumnSpec = { name: s.name, type: s.type, ...(unknown ? { store: s.store } : {}), ...(s.type === "index" ? { of: s.of } : {}), ...(withUnit ? { unit: s.unit } : {}), ...(names ? { names } : {}), ...(s.tuple_size !== undefined ? { tuple_size: w } : {}), ...(inheritance ? { inheritance } : {}) };
  if (s.default_value !== undefined) { const d = defaultValueProblem(s.default_value, bare); if (d) throw new Error(`${where}: column ${s.name}: ${d}`); }
  const default_value = s.default_value !== undefined ? Object.freeze(s.default_value.slice()) : defaultValueByType(bare)!;
  return Object.freeze({ ...bare, default_value, ...(carried ? { unknown_fields: carried } : {}) });
}
function checkValues(spec: ColumnSpec, vals: ArrayLike<number>, n: number, where: string): void {
  if (vals.length !== n) throw new Error(`${where}: ${vals.length} values, expected ${n}`);
  // 写紧一刀：数组的种类本来就保证合的整段不查（Int32Array 进 i32、Uint8Array 进 u8）；Float64Array 进 f64 内联查有限
  //   （x - x 只有 NaN / ±Infinity 不是 0，和 Number.isFinite 一样；只对 Float64Array，普通清单里可能夹着别的，照旧一个一个问）。抛的那句话一样。
  const st = storeOf(spec);
  if (st === "i32" && vals instanceof Int32Array) return;
  if (spec.type === "unknown" && st === "f64") {   // 不认识的种类：不查数的意思（有限不有限），只查是数；整数的存法装不进的照旧在下面拒
    if (!(vals instanceof Float64Array)) for (let i = 0; i < n; i++) if (typeof vals[i] !== "number") throw new Error(`${where}: [${i}] ${show(vals[i] as never)} is not a number`);
    return;
  }
  if (st === "f64" && nanAllowed(spec)) {   // default_value 里有 null 的列：NaN = 「没有」，放行；无穷大照旧拒
    for (let i = 0; i < n; i++) { const x = vals[i]; if (typeof x !== "number" || x === Infinity || x === -Infinity) throw new Error(`${where}: [${i}] ${show(x as never)} is not a finite number or NaN`); }
    return;
  }
  if (st === "f64" && vals instanceof Float64Array) {
    for (let i = 0; i < n; i++) { const x = vals[i]; if (x - x !== 0) throw new Error(`${where}: [${i}] ${x} is not a finite number`); }
    return;
  }
  if (spec.type === "enum") {   // 数必须是名字表里有的（0..names.length-1）
    const m = spec.names!.length;
    for (let i = 0; i < n; i++) { const x = vals[i]; if (!Number.isInteger(x) || x < 0 || x >= m) throw new Error(`${where}: [${i}] ${x} is not one of its ${m} enum values (0..${m - 1})`); }
    return;
  }
  const p = TYPES[st].problem;
  for (let i = 0; i < n; i++) { const why = p(vals[i]); if (why) throw new Error(`${where}: [${i}] ${why}`); }
}

// 账（第 5 刀之前是三本：这一步开头的、上一次发布以来的、回到记号用的；现在是一串段，见下面 K_CUR 那一段）。
// 上岸表第 112 件（2026-11-30，Claude Fable 5.2；user 批）：最后一段的账也用来答「最近一个记号到现在变了什么」（changes("mark")）和「这一格原来的值」（cellsBefore）。
//   为了答得出，这一段的账除了格子的旧值，也记行的死活、表和列的增减（和另外两本账记的一样）；回到记号照旧只用格子的旧值和日志，退的路上不往段的账里记。
// 每本账记每格第一次被动之前的值，按列放进整条的数组（行号 Int32Array + 这一列自己类型的旧值），
// 不够了成倍长大；「这一格在这本账里记过没有」看这一列按行的号（每本账一个号，换一本新账 = 号加一，不清数组）。
// 活不活的账同样按表一条。账里不为每一格分配对象，不用「行号 → 值」的字典、集合。
// 号是每个 Arrays 自己数的只增整数，记在 32 位的数组里；快用完时换一轮（第五刀之二第 5 节，第 68 条 S2）：
// 代数加一、号从头数，还开着的几本账换新号、把记过的行重新盖上；别的按行的号在下次被碰到时整条清掉（代数对不上 = 作废）。
// 元婴返工工单第 5 刀（2026-12-18，Claude Opus 5.5；user：「3本账能并成1本最好」）：三本账并成一本——一串段（Arrays._chain）。
//   一段 = 两个边界（这一步开头、一个记号、一次发布、这一步之外的一串写）之间的写，记每一格在这一段里第一次被动之前的值；写的时候只记当前这一段（一次比号）。
//   「这一步开头 / 上一次发布 / 最近一个记号到现在」= 从那个边界起的几段合起来看，同一格早的那一段为准（_view）。
//   退回记号越过一次发布：先另立一段只给发布看的（gap），记着「发布那一刻的值」，退回去的那些写不再记账（_rewindTo）。
//   按行的号三种：当前这一段（K_CUR）、合起来看的那一份（K_VIEW，用完就扔）、只给发布看的那一段（K_GAP）。别的段的号会被后来的段盖掉，只读它们的行和值、不问 noted。
const K_CUR = 0, K_VIEW = 1, K_GAP = 2;
const BOOK_LIMIT = 0x7fffffff;
/** 一样东西（一列、一张表的活不活、位置）按行的号：一种账一条，带着是哪一代的。 */
class Stamps { gen = -1; readonly k: (Int32Array | null)[] = [null, null, null]; }
function stampsFor(s: Stamps, gen: number, kind: number, r: number, cap: number): Int32Array {
  if (s.gen !== gen) { s.k[0] = s.k[1] = s.k[2] = null; s.gen = gen; }
  let st = s.k[kind];
  if (!st || st.length <= r) { const n = new Int32Array(Math.max(r + 1, cap, st ? st.length * 2 : 0)); if (st) n.set(st); s.k[kind] = st = n; }
  return st;
}
/** 只读：代数对不上 = 这一代还没记过。 */
function stampsNow(s: Stamps, gen: number, kind: number): Int32Array | null { return s.gen === gen ? s.k[kind] : null; }
/** 一列在一本账里。 */
class CellBook {
  readonly col: Col; readonly kind: number; id: number;
  n = 0;
  rows = new Int32Array(8);
  vals: Typed;
  /** 头一次碰一行时还要往哪几堆记（订了行号的账，一本一堆）；没人订 = null。只有当前这一段的账有；每次取账都换段，所以这一份的一辈子里堆不会换。 */
  readonly sinks: readonly RowPile[] | null;
  constructor(col: Col, kind: number, id: number) {
    this.col = col; this.kind = kind; this.id = id;
    this.sinks = kind === K_CUR ? col.tab._rowSinks(col) : null;
    this.vals = TYPES[storeOf(col.spec)].make(8 * col.w);
  }
  /** 这一格在这本账里还没记过 = 记下它现在的值。 */
  note(r: number): void {
    const c = this.col, st = stampsFor(c.stamps, c.tab._gen(), this.kind, r, c.tab._capacity());
    if (st[r] === this.id) return;
    st[r] = this.id;
    if (this.n === this.rows.length) {
      const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
      const v = TYPES[storeOf(c.spec)].make(m * c.w); v.set(this.vals); this.vals = v;
    }
    const i = this.n++, w = c.w;
    this.rows[i] = r;
    if (this.sinks !== null) for (const p of this.sinks) p.add(r);
    for (let j = 0; j < w; j++) this.vals[i * w + j] = c.data[r * w + j];
  }
  /** 一批行（不许重复）在这本账里还没记过的记下来（成批直接改那一下用；第二十五刀第 1 段）。和一行一行叫 note 记成一样：
   *  同样的先后、同样的数，号的数组长成一样大，账里的数组长成一样大。号的数组只取一次；先数要记几行、数组一次长够；
   *  连着的一段没记过的行整段抄。quiet = 不往订了行号的账记（只有给不活的行清 0 用）。 */
  noteMany(rows: Int32Array, quiet = false): void {
    const c = this.col, k = rows.length;
    if (!k) return;
    let maxR = 0;
    for (let i = 0; i < k; i++) if (rows[i] > maxR) maxR = rows[i];
    const st = stampsFor(c.stamps, c.tab._gen(), this.kind, maxR, c.tab._capacity()), id = this.id;
    let fresh = 0;
    for (let i = 0; i < k; i++) if (st[rows[i]] !== id) fresh++;
    if (!fresh) return;
    const need = this.n + fresh, w = c.w;
    let m = this.rows.length;
    while (m < need) m *= 2;
    if (m !== this.rows.length) {
      const rr = new Int32Array(m); rr.set(this.rows); this.rows = rr;
      const v = TYPES[storeOf(c.spec)].make(m * w); v.set(this.vals); this.vals = v;
    }
    const out = this.rows, vals = this.vals, data = c.data;
    let n = this.n, i = 0;
    while (i < k) {
      const r = rows[i];
      if (st[r] === id) { i++; continue; }
      let j = i + 1;
      while (j < k && rows[j] === rows[j - 1] + 1 && st[rows[j]] !== id) j++;
      const len = j - i;
      for (let x = 0; x < len; x++) { st[r + x] = id; out[n + x] = r + x; }
      vals.set(data.subarray(r * w, (r + len) * w), n * w);
      n += len; i = j;
    }
    if (this.sinks !== null && !quiet) { const fresh = out.subarray(this.n, n); for (const p of this.sinks) p.addMany(fresh); }
    this.n = n;
  }
  noted(r: number): boolean { const st = stampsNow(this.col.stamps, this.col.tab._gen(), this.kind); return !!st && r < st.length && st[r] === this.id; }
  /** 合起来看用：别的一段这一列记着的全部（不许重复）照 take 一格一格抄进来的结果，号的数组只取一次、账的数组一次长够（第 8 刀）。 */
  takeAll(src: CellBook): void {
    const k = src.n;
    if (!k) return;
    const c = this.col, rows = src.rows, sv = src.vals, w = c.w;
    let maxR = 0;
    for (let i = 0; i < k; i++) if (rows[i] > maxR) maxR = rows[i];
    const st = stampsFor(c.stamps, c.tab._gen(), this.kind, maxR, c.tab._capacity()), id = this.id;
    let fresh = 0;
    for (let i = 0; i < k; i++) if (st[rows[i]] !== id) fresh++;
    if (!fresh) return;
    const need = this.n + fresh;
    let m = this.rows.length;
    while (m < need) m *= 2;
    if (m !== this.rows.length) {
      const rr = new Int32Array(m); rr.set(this.rows); this.rows = rr;
      const v = TYPES[storeOf(c.spec)].make(m * w); v.set(this.vals); this.vals = v;
    }
    const out = this.rows, vals = this.vals;
    let n = this.n;
    for (let i = 0; i < k; i++) {
      const r = rows[i];
      if (st[r] === id) continue;
      st[r] = id; out[n] = r;
      if (w === 1) vals[n] = sv[i];
      else for (let j = 0; j < w; j++) vals[n * w + j] = sv[i * w + j];
      n++;
    }
    this.n = n;
  }
  /** 换一轮号：换成新号，记过的行重新盖上。 */
  restamp(id: number): void {
    this.id = id;
    const c = this.col, g = c.tab._gen(), cap = c.tab._capacity();
    for (let i = 0; i < this.n; i++) { const r = this.rows[i]; stampsFor(c.stamps, g, this.kind, r, cap)[r] = id; }
  }
  /** 这一本的号的数组（够装到容量）。开着的一段的把手拿着它，自己比号（第 3 刀）。 */
  stampsNow(): Int32Array { const c = this.col; return stampsFor(c.stamps, c.tab._gen(), this.kind, 0, c.tab._capacity()); }
  /** 记下第 r 行现在的值：调的人已经比过号、这一行在这本账里没记过，并且已经把号盖上。d、w = 这一列现在的数组和宽（调的人手上有，省两次取）。 */
  push(r: number, d: Typed, w: number): void {
    let i = this.n;
    if (i === this.rows.length) this.grow();
    this.n = i + 1;
    this.rows[i] = r;
    if (this.sinks !== null) for (const p of this.sinks) p.add(r);
    const vals = this.vals;
    if (w === 1) vals[i] = d[r];
    else if (w === 3) { const o = r * 3, p = i * 3; vals[p] = d[o]; vals[p + 1] = d[o + 1]; vals[p + 2] = d[o + 2]; }
    else for (let j = 0, o = r * w, p = i * w; j < w; j++) vals[p + j] = d[o + j];
  }
  /** 账的两个数组长一倍。 */
  grow(): void {
    const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
    const v = TYPES[storeOf(this.col.spec)].make(m * this.col.w); v.set(this.vals); this.vals = v;
  }
}
/** 一张表的活不活在一本账里。 */
class AliveBook {
  readonly tab: Tab; readonly kind: number; id: number;
  n = 0;
  rows = new Int32Array(8);
  bits = new Uint8Array(8);
  /** 同 CellBook.sinks：这张表的死活。 */
  readonly sinks: readonly RowPile[] | null;
  constructor(tab: Tab, kind: number, id: number) { this.tab = tab; this.kind = kind; this.id = id; this.sinks = kind === K_CUR ? tab._rowSinks(null) : null; }
  note(r: number): void {
    const t = this.tab, cap = t._capacity(), g = t._gen(), st = stampsFor(t._aliveStamps, g, this.kind, r, cap);
    if (st[r] === this.id) return;
    const pos = stampsFor(t._alivePos, g, this.kind, r, cap);
    st[r] = this.id;
    if (this.n === this.rows.length) {
      const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
      const b = new Uint8Array(m); b.set(this.bits); this.bits = b;
    }
    const i = this.n++;
    this.rows[i] = r; this.bits[i] = t._alive[r] ?? 0; pos[r] = i;
    if (this.sinks !== null) for (const p of this.sinks) p.add(r);
  }
  noted(r: number): boolean { const st = stampsNow(this.tab._aliveStamps, this.tab._gen(), this.kind); return !!st && r < st.length && st[r] === this.id; }
  /** 合起来看用：别的一段记着的「第 r 行那时活不活」，这一本里没记过 = 抄进来。 */
  take(r: number, bit: number): void {
    const t = this.tab, cap = t._capacity(), g = t._gen(), st = stampsFor(t._aliveStamps, g, this.kind, r, cap);
    if (st[r] === this.id) return;
    const pos = stampsFor(t._alivePos, g, this.kind, r, cap);
    st[r] = this.id;
    if (this.n === this.rows.length) {
      const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
      const b = new Uint8Array(m); b.set(this.bits); this.bits = b;
    }
    const i = this.n++;
    this.rows[i] = r; this.bits[i] = bit; pos[r] = i;
  }
  /** 这一行在这本账开头时活不活（没记过 = 现在的）。 */
  before(r: number): number { return this.noted(r) ? this.bits[this.tab._alivePos.k[this.kind]![r]] : (this.tab._alive[r] ?? 0); }
  /** 换一轮号：换成新号，记过的行重新盖上（位置也重新写）。 */
  restamp(id: number): void {
    this.id = id;
    const t = this.tab, g = t._gen(), cap = t._capacity();
    for (let i = 0; i < this.n; i++) { const r = this.rows[i]; stampsFor(t._aliveStamps, g, this.kind, r, cap)[r] = id; stampsFor(t._alivePos, g, this.kind, r, cap)[r] = i; }
  }
}
/** 一本账：每样东西第一次被动之前的值。 */
class Base {
  readonly kind: number; id: number;
  constructor(kind: number, id: number) { this.kind = kind; this.id = id; }
  tables = new Map<string, Tab | undefined>();
  tableOrder: string[] | null = null;
  alive = new Map<Tab, AliveBook>();
  cols = new Map<Tab, Map<string, Col | undefined>>();
  colOrder = new Map<Tab, string[]>();
  cells = new Map<Col, CellBook>();
  noteCell(col: Col, r: number): void { let b = this.cells.get(col); if (!b) this.cells.set(col, (b = new CellBook(col, this.kind, this.id))); b.note(r); }
  /** 一批行（不许重复）：没有行 = 不开这一列的账（和一行一行记一样）。 */
  noteCells(col: Col, rows: Int32Array, quiet = false): void {
    if (!rows.length) return;
    let b = this.cells.get(col); if (!b) this.cells.set(col, (b = new CellBook(col, this.kind, this.id)));
    b.noteMany(rows, quiet);
  }
  noteAlive(tab: Tab, r: number): void { let b = this.alive.get(tab); if (!b) this.alive.set(tab, (b = new AliveBook(tab, this.kind, this.id))); b.note(r); }
  empty(): boolean { return !this.tables.size && !this.tableOrder && !this.alive.size && !this.cols.size && !this.colOrder.size && !this.cells.size; }
  /** 只给发布看的那一段（退回记号越过一次发布时立的；「这一步开头」「最近一个记号」不看它，退回记号也不照它放回去）。 */
  gap = false;
  /** 这一步之外的写（对调、落定时清死行）记在这种段里；「这一步开头」「最近一个记号」不看它，退回记号也不照它放回去。 */
  outside = false;
  /** 落定时填洞的写：算这一步的，退回记号不照它放回去。 */
  keep = false;
  /** 后来被截掉的段（退回记号时）盖过它的号：noted / before 不能再问，不能直接交出去当底账（第 8 刀）。换一轮号、被重新当成当前这一段时清掉。 */
  stale = false;
  /** 合起来看：src 里记着、这一本里还没有的抄进来（先合早的段，先到的为准）。only 给了 = 只合这张表（和这一列）的。 */
  merge(src: Base, only?: { tab: Tab; col: Col | undefined }): void {
    for (const [name, t] of src.tables) if ((!only || name === only.tab.name) && !this.tables.has(name)) this.tables.set(name, t);
    if (!only && src.tableOrder && !this.tableOrder) this.tableOrder = src.tableOrder;
    for (const [tab, sb] of src.alive) {
      if (only && tab !== only.tab) continue;
      let b = this.alive.get(tab); if (!b) this.alive.set(tab, (b = new AliveBook(tab, this.kind, this.id)));
      for (let i = 0; i < sb.n; i++) b.take(sb.rows[i], sb.bits[i]);
    }
    for (const [tab, m] of src.cols) {
      if (only && tab !== only.tab) continue;
      let d = this.cols.get(tab); if (!d) this.cols.set(tab, (d = new Map()));
      for (const [n, c] of m) if (!d.has(n)) d.set(n, c);
    }
    if (!only) for (const [tab, o] of src.colOrder) if (!this.colOrder.has(tab)) this.colOrder.set(tab, o);
    for (const [col, sb] of src.cells) {
      if (only && col !== only.col) continue;
      if (!sb.n) continue;
      let b = this.cells.get(col); if (!b) this.cells.set(col, (b = new CellBook(col, this.kind, this.id)));
      b.takeAll(sb);
    }
  }
}

// 回到记号用的日志只记结构上的几样（格子的旧值在那一段的账里）。
type LogEntry =
  | { t: "addRows"; tab: Tab; rows: number[] }
  | { t: "removeRows"; tab: Tab; rows: Int32Array }
  | { t: "addCol"; tab: Tab; col: Col }
  | { t: "removeCol"; tab: Tab; col: Col; order: string[] }
  | { t: "addTable"; name: string; tab: Tab }
  | { t: "removeTable"; name: string; tab: Tab; order: string[] };

interface Rec {
  tables: { name: string; tab: Tab | undefined }[];
  tableOrder: string[] | null;
  per: { tab: Tab; cols: { name: string; col: Col | undefined }[]; colOrder: string[] | null; cells: { col: Col; rows: Int32Array; vals: Typed }[]; alive: { rows: Int32Array; bits: Uint8Array } | null }[];
}

export class Arrays implements WorkpieceComponent<Rec> {
  readonly name: string;
  /** @internal */ readonly _wp: Workpiece;
  /** @internal */ _tables = new Map<string, Tab>();
  private _log: LogEntry[] = [];
  private _marks: number[] = [];
  /** @internal 按行的号这一代是第几代（换一轮加一）。 */ _gen = 0;
  /** 账的号数到哪了（每个 Arrays 自己数）。 */
  private _seq = 0;
  /** 一串段（第 5 刀；见 K_CUR 那一段说明）：最后一段 = 当前这一段，写只记它。 */
  private _chain: Base[] = [this._outsideSeg()];
  /** 这一步开头那一段在第几个（这一步里还没碰过账 = −1）。 */
  private _stepFrom = -1;
  /** 上一次发布之后的第一段在第几个。 */
  private _pubFrom = 0;
  /** 第 i 个记号（从 1 数）之后的第一段在第几个：_markSeg[i - 1]。 */
  private _markSeg: number[] = [];
  /** 已经落定过的那一步（落定之后、核心关掉它之前，写不再算进这一步）。 */
  private _sealedOf: object | null = null;
  /** 还有效的成批改的视图。 */
  private _views: Touch[] = [];
  /** 开着的账（第二十三刀第 1 节）。 */
  private readonly _cursors = new Set<Cur>();
  /** 其中有几本订了行号（0 = 底账那几处只多问这一句）。 */
  private _rowCursors = 0;

  /** @internal 开发和测试用的自查开着没有。 */ readonly _devChecks: boolean;
  /** devChecks（开发和测试用）：每次发布之前查有没有人绕过表直接改了数组；表长大时换下来的旧数组整条填毒值。 */
  /** indexTarget：行号列指着哪张表——（这一列所在的表名, 它声明的 of）→ 表名。没给 = of 就是表名。只在造列时问一次。 */
  constructor(wp: Workpiece, name: string, opts: { devChecks?: boolean; indexTarget?: (table: string, of: string) => string } = {}) { this.name = name; this._wp = wp; this._devChecks = opts.devChecks === true; this._target = opts.indexTarget ?? ((_t, of) => of); wp.attach(this); }
  /** @internal */ readonly _target: (table: string, of: string) => string;

  // —— 行号的反查 ——
  /** 挂着的行号列，按它指着的表名。 */
  private readonly _ixTo = new Map<string, Set<Col>>();
  /** @internal 一列挂上（on）/ 拿掉：挂着的行号列进名册；两头都把它的反查扔掉。 */
  _ixCol(col: Col, on: boolean): void {
    col.rev = null;
    if (col.to === null) return;
    const attached = on && this._tables.get(col.tab.name) === col.tab && col.tab._cols.get(col.spec.name) === col;
    let set = this._ixTo.get(col.to);
    if (attached) { if (!set) this._ixTo.set(col.to, (set = new Set())); set.add(col); }
    else if (set) { set.delete(col); if (!set.size) this._ixTo.delete(col.to); }
  }
  private _ixTable(tab: Tab, on: boolean): void { for (const c of tab._cols.values()) this._ixCol(c, on); }
  /** @internal 一张表（名字）换了、挂上了、拿掉了、容量长了：指着它的列的反查扔掉（串头是照它的容量开的）。 */
  _revDropTo(name: string): void { const set = this._ixTo.get(name); if (set) for (const c of set) c.rev = null; }
  private _revOf(col: Col): Rev {
    if (col.rev) return col.rev;
    const tab = col.tab, n = tab._capacity() * col.w, target = this._tables.get(col.to!);
    col.rev = { head: new Int32Array(target ? target._capacity() : 0), at: new Int32Array(n), next: new Int32Array(n), prev: new Int32Array(n) };
    for (let r = 0; r < tab.end; r++) this._sync(col, r);
    return col.rev;
  }
  /** @internal 这一列这一行的格子、死活刚变过：把它每一格在串上的位置对到现在的样子。没建反查的列在叫之前就挡掉。 */
  _sync(col: Col, r: number): void {
    const rv = col.rev!, w = col.w, d = col.data, at = rv.at, next = rv.next, prev = rv.prev, head = rv.head, hl = head.length;
    const counts = col.tab._alive[r] === 1;
    for (let j = 0; j < w; j++) {
      const c = r * w + j, v = d[c], want = counts && v >= 0 && v < hl ? v + 1 : 0, was = at[c];
      if (was === want) continue;
      if (was) { const p = prev[c], n = next[c]; if (p) next[p - 1] = n; else head[was - 1] = n; if (n) prev[n - 1] = p; }
      if (want) { const n = head[want - 1]; next[c] = n; prev[c] = 0; if (n) prev[n - 1] = c + 1; head[want - 1] = c + 1; }
      at[c] = want;
    }
  }
  /** 谁指着这张表的这一行：每一格叫一次 each（哪张表、哪一列、哪一行、第几个分量）。先后没有意思，不许靠它。写过之后马上问就是对的。
   *  each 里不许写表。代价 = 指着这张表的行号列的列数 + 交出来的格数（某一列第一次被问到时过一遍那一列）。 */
  referrers(table: string, row: number, each: (table: string, column: string, row: number, part: number) => void): void {
    const set = this._ixTo.get(table);
    if (!set) return;
    // 一段开着、指着这张表的行号列正在整列写：反查要到比完才对，和把手上绑定的那一个同一个规矩（第 11 刀缺口 1）
    if (this._open) for (const col of set) if (this._open._wholeCol(col)) throw new Error(`arrays ${this.name}.${col.tab.name}.${col.spec.name} referrers: this column is being written whole in an open command (its reverse lookup is stale until the command closes)`);
    for (const col of set) {
      const rv = this._revOf(col), w = col.w;
      if (row < 0 || row >= rv.head.length) continue;
      for (let c = rv.head[row]; c; c = rv.next[c - 1]) each(col.tab.name, col.spec.name, ((c - 1) / w) | 0, (c - 1) % w);
    }
  }
  /** @internal 现在建着反查的列在哪几张表里（表名，排好、不重）。只给上一层登记名单、对账用。代价 = 挂着的行号列的列数。 */
  _revBuilt(): string[] {
    const out = new Set<string>();
    for (const set of this._ixTo.values()) for (const col of set) if (col.rev) out.add(col.tab.name);
    return [...out].sort();
  }
  /** @internal 扔掉反查：drop(表名) 说扔的那些表里，每个行号列建着的那一份放掉（下次问到重建，答案不变）。没有一步开着才能叫。
   *  上一层说放的时候叫（工件的 releaseRowReferrers；上岸表第 95 件：什么时候放由壳说，这里和工件都不认识「编辑态」）。代价 = 挂着的行号列的列数。 */
  _revDropWhere(drop: (table: string) => boolean): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: _revDropWhere while a step is open`);
    for (const set of this._ixTo.values()) for (const col of set) if (col.rev && drop(col.tab.name)) col.rev = null;
  }
  /** devChecks：建着的每一份反查 = 从这一列从头数出来的。 */
  private _checkReverse(): void {
    for (const set of this._ixTo.values()) for (const col of set) {
      const rv = col.rev;
      if (!rv) continue;
      const tab = col.tab, w = col.w, where = `arrays ${this.name}.${tab.name}.${col.spec.name}`;
      let linked = 0, walked = 0;
      for (let r = 0; r < tab._capacity(); r++) {
        const counts = r < tab.end && tab._alive[r] === 1;
        for (let j = 0; j < w; j++) {
          const c = r * w + j, v = col.data[c], want = counts && v >= 0 && v < rv.head.length ? v + 1 : 0;
          if (rv.at[c] !== want) throw new Error(`${where}: reverse lookup says row ${r} part ${j} hangs on ${rv.at[c] - 1}, the column says ${want - 1} (-1 = points at nothing)`);
          if (want) linked++;
        }
      }
      for (let t = 0; t < rv.head.length; t++) for (let c = rv.head[t], p = 0; c; p = c, c = rv.next[c - 1]) {
        if (rv.at[c - 1] !== t + 1 || rv.prev[c - 1] !== p) throw new Error(`${where}: reverse lookup chain of row ${t} is broken at cell ${c - 1}`);
        if (++walked > linked) throw new Error(`${where}: reverse lookup chain of row ${t} loops`);
      }
      if (walked !== linked) throw new Error(`${where}: reverse lookup chains hold ${walked} cells, the column has ${linked} pointing cells`);
    }
  }

  // —— 落定时填洞 ——
  /** 上一次发布以来填洞搬过的行（表 → [从, 到, …]）。 */
  private _movedPub = new Map<Tab, number[]>();
  /** 最近一次落定填洞之前，每张表在 _movedPub 里已经记了多少个数（发布之后 = null）。
   *  落定之后、发布之前这一步又被撤回（别的组件落定时抛了，核心把封了的对调回去；自己落定抛在填洞之后，核心叫回到开头）= 这一次填洞搬的行也回去了，
   *  照这里记的把 _movedPub 退回去，不然取消的那一次发布会报一批并没有搬的行。（2026-12-04，Claude Fable 5.2：公共的随机乱走换了一条路之后走到。） */
  private _movedSealStart: Map<Tab, number> | null = null;
  private _undoSealMoves(): void {
    if (!this._movedSealStart) return;
    for (const [tab, n] of this._movedSealStart) { const m = this._movedPub.get(tab); if (!m) continue; m.length = n; if (!n) this._movedPub.delete(tab); }
    this._movedSealStart = null;
  }
  /** 这一步里删过行的每张挂着的表：洞（号小于活行数的死行，从小到大）拿末尾的活行（从大到小）填上，指着被搬行的格照反查改过去，末尾收到活行数。
   *  全是记账的普通写。只看这一步活不活的账上的行和末尾那一截，不扫整张表。 */
  private _compact(step: Base): boolean {
    const start = (this._movedSealStart = new Map<Tab, number>());
    let wrote = false;
    for (const [tab, ab] of step.alive) {
      if (!tab.dead || this._tables.get(tab.name) !== tab) continue;
      const where = `arrays ${this.name}.${tab.name}`, L = tab.count, end = tab.end;
      const holes: number[] = [];
      for (let i = 0; i < ab.n; i++) { const r = ab.rows[i]; if (r < L && tab._alive[r] === 2) holes.push(r); }
      holes.sort((x, y) => x - y);
      const moved = this._movedPub.get(tab) ?? [];
      if (!start.has(tab)) start.set(tab, moved.length);
      const pointing = this._ixTo.get(tab.name);
      let m = end - 1;
      for (const h of holes) {
        while (m >= L && tab._alive[m] !== 1) m--;
        if (m < L) throw new Error(`${where}: no live row left above ${L} to fill hole ${h}`);
        for (const col of tab._cols.values()) { writeRaw(this, col, h, col.data, m * col.w); this._noteCur(tab.name, "col", col.spec.name); }
        tab._setAlive(h, 1); tab._setAlive(m, 0);
        if (pointing) for (const col of pointing) {
          const rv = this._revOf(col), w = col.w;
          if (m >= rv.head.length) continue;
          let any = false;
          for (let c = rv.head[m]; c; c = rv.head[m]) { const r = ((c - 1) / w) | 0; this._noteCell(col, r); col.data[c - 1] = h; this._sync(col, r); any = true; }
          if (any) this._noteCur(col.tab.name, "col", col.spec.name);
        }
        moved.push(m, h); m--;
      }
      for (let r = end - 1; r >= L; r--) if (tab._alive[r] !== 0) { if (tab._alive[r] !== 2) throw new Error(`${where}: row ${r} above the live count ${L} is still alive after filling the holes`); tab._setAlive(r, 0); }
      if (tab.end !== L || tab.dead !== 0) throw new Error(`${where}: after filling the holes the end is ${tab.end} and ${tab.dead} rows are dead; expected the end ${L} and none`);
      this._noteCur(tab.name, "rows");
      if (moved.length) this._movedPub.set(tab, moved);
      wrote = true;
    }
    return wrote;
  }
  /** devChecks：步与步之间表里没有死行——挂着的每一张表（不只是这一下碰过的），活的行数 = 末尾。落定之后、每一次对调之后查。 */
  private _checkNoDeadRows(when: string): void {
    for (const t of this._tables.values()) if (t.dead !== 0 || t.count !== t.end) throw new Error(`arrays ${this.name}.${t.name}: ${when} the table has ${t.count} live rows but its end is ${t.end} (${t.dead} dead); between steps a table has no dead rows`);
  }
  /** 开一本新账：号快用完了先换一轮。 */
  private _book(kind: number): Base {
    if (this._seq >= BOOK_LIMIT) this._rollover();
    return new Base(kind, ++this._seq);
  }
  // —— 一串段（第 5 刀） ——
  private _outsideSeg(): Base { const b = this._book(K_CUR); b.outside = true; return b; }
  /** 写算不算这一步里的：这一步已经碰过账，或者一步开着、还没落定。 */
  private _inStep(): boolean { if (this._sealing) return false; if (this._stepFrom >= 0) return true; const o = this._wp.open; return o !== null && o !== this._sealedOf; }
  /** 当前这一段（写只记它）：一步里头一次碰账 = 立这一步开头那一段；这一步之外的写接在一步里的段后面 = 另立一段。 */
  private _cur(): Base {
    const ch = this._chain;
    if (this._inStep()) {
      if (this._stepFrom < 0) { this._fresh(false); this._stepFrom = ch.length - 1; }
    } else if (!ch[ch.length - 1].outside) this._fresh(true);
    return ch[ch.length - 1];
  }
  /** 当前这一段空着（不是只给发布看的那种）= 就用它，不然另立一段。 */
  private _fresh(outside: boolean): void {
    const ch = this._chain, c = ch[ch.length - 1];
    if (c && !c.gap && c.empty()) { c.outside = outside; c.keep = false; c.stale = false; return; }
    const b = this._book(K_CUR); b.outside = outside; ch.push(b);
  }
  /** 一个边界（记号、发布）：从这里起另一段。交回那一段在第几个。 */
  private _boundary(): number { const inStep = this._inStep(); this._cur(); this._fresh(!inStep); return this._chain.length - 1; }
  /** 从第 from 段起合起来看：每样东西照最早记着它的那一段。gaps = 只给发布看的段算不算。
   *  不抄的两种（第 8 刀，2026-12-18）：
   *  ① 只有一段记着东西、它后面的段（整串里）都空着、它的号没被截掉的段盖过（!stale）= 它的号还是好的，就交它；
   *  ② 发布问的、最早的一段就是只给发布看的那一段 = 后面的合进它自己（它记的本来就是「发布那一刻的值」，早的为准；发布完就清空）。
   *  别的抄进一本新的（号 K_VIEW，只在这一次问的当中用）。only = 只合这张表（和这一列）。 */
  private _view(from: number, all: boolean, only?: { tab: Tab; col: Col | undefined }): Base {
    const ch = this._chain, skip = (s: Base) => s.empty() || (!all && (s.gap || s.outside));
    let one: Base | null = null, n = 0, oneAt = -1, firstAt = -1;
    if (from >= 0) for (let i = from; i < ch.length; i++) { const s = ch[i]; if (skip(s)) continue; if (firstAt < 0) firstAt = i; one = s; oneAt = i; n++; }
    if (n === 1 && one && !one.stale) {
      let clean = true;
      for (let i = oneAt + 1; i < ch.length; i++) if (!ch[i].empty()) { clean = false; break; }
      if (clean) return one;
    }
    if (all && !only && n > 1 && ch[firstAt].gap) {
      const g = ch[firstAt];
      for (let i = firstAt + 1; i < ch.length; i++) { const s = ch[i]; if (!skip(s)) g.merge(s); }
      return g;
    }
    const v = this._book(K_VIEW);
    if (n) for (let i = from; i < ch.length; i++) { const s = ch[i]; if (!skip(s)) v.merge(s, only); }
    return v;
  }
  private _stepView(): Base { return this._view(this._stepFrom, false); }
  private _pubView(): Base { return this._view(this._pubFrom, true); }
  /** 落定的后半当中：写不算这一步的。 */
  private _sealing = false;
  private _markFrom(): number { return this._markSeg.length ? this._markSeg[this._markSeg.length - 1] : this._stepFrom; }
  /** 前面没人再看的段扔掉（这一步开头、上一次发布都在它们后面），记着的位置跟着挪。 */
  private _trim(): void {
    const lo = this._stepFrom >= 0 ? Math.min(this._stepFrom, this._pubFrom) : this._pubFrom;
    if (lo <= 0) return;
    this._chain.splice(0, lo);
    this._pubFrom -= lo;
    if (this._stepFrom >= 0) this._stepFrom -= lo;
    for (let i = 0; i < this._markSeg.length; i++) this._markSeg[i] -= lo;
  }
  /** 退回到第 T 段、越过了上一次发布：只给发布看的一段——发布那一刻每样东西的值。
   *  发布之后的段里记着的就是（早的为准，连上一个只给发布看的段）；退回去的段里发布之前碰过的 = 现在的值（发布之后没再动过）。 */
  private _gapFor(T: number): Base | null {
    const ch = this._chain, g = this._book(K_GAP);
    g.gap = true;
    for (let i = this._pubFrom; i < ch.length; i++) g.merge(ch[i]);
    for (let i = T; i < this._pubFrom; i++) {
      const s = ch[i];
      if (s.gap) continue;
      for (const name of s.tables.keys()) if (!g.tables.has(name)) g.tables.set(name, this._tables.get(name));
      if (s.tableOrder && !g.tableOrder) g.tableOrder = this.names().slice();
      for (const [tab, ab] of s.alive) for (let x = 0; x < ab.n; x++) g.noteAlive(tab, ab.rows[x]);
      for (const [tab, m] of s.cols) {
        let d = g.cols.get(tab); if (!d) g.cols.set(tab, (d = new Map()));
        for (const n of m.keys()) if (!d.has(n)) d.set(n, tab._cols.get(n));
      }
      for (const tab of s.colOrder.keys()) if (!g.colOrder.has(tab)) g.colOrder.set(tab, [...tab._cols.keys()]);
      for (const b of s.cells.values()) if (b.n) g.noteCells(b.col, b.rows.subarray(0, b.n));
    }
    return g.empty() ? null : g;
  }

  /** 换一轮号：代数加一、号从头数；整串段照先后换新号、把记过的行重新盖上（晚的段后盖，和平常一样晚的盖住早的），
   *  再盖落定当中拿着的那一份底账（_held）。别的按行的号代数对不上，下次被碰到时清掉。行为不变。
   *  第 8 刀（2026-12-18）：不是当前的那一段也会被直接交出去当底账（_view），所以每一段都要盖；第 5 刀只盖当前这一段和只给发布看的段，
   *  落定当中另立一段时正好换一轮 = 正在用的那一份「记过没有」「那时活不活」答错。被截掉的段已经不在了，重新盖过之后号又能问（stale 清掉）。 */
  private _rollover(): void {
    this._gen++; this._seq = 0;
    const ch = this._chain ?? [];
    const restamp = (b: Base) => {
      b.id = ++this._seq;
      for (const cb of b.cells.values()) cb.restamp(b.id);
      for (const ab of b.alive.values()) ab.restamp(b.id);
    };
    for (const b of ch) { restamp(b); b.stale = false; }
    if (this._held && !ch.includes(this._held)) restamp(this._held);
  }
  /** 落定当中拿着的底账（seal 到 _sealTail 之间会另立段，可能正好换一轮号）。 */
  private _held: Base | null = null;
  /** @internal 测试用（写明的例外，第五刀之二第 5 节）：把账的号拨到 n，好在测试里走到「快用完」那一下。 */
  _setBookSeqForTest(n: number): void {
    if (!Number.isInteger(n) || n < this._seq || n > BOOK_LIMIT) throw new Error(`_setBookSeqForTest: ${n} is not between ${this._seq} and ${BOOK_LIMIT}`);
    this._seq = n;
  }
  /** devChecks：上一次发布时每一列的样子（按列对象记；之后才有的列、行不查）。 */
  private _photo = new Map<Col, { data: Typed }>();
  // devChecks（第五十七刀）：一步开始那一刻每张表活不活那一列逐字节 + 末尾。不经账本，所以账本漏记也抓得到。
  // 一步开始 = 上一步封完（落定或取消都经 seal）、撤销 / 重做换完（swap）、放进一张表（loadTable）。
  private _alivePhoto = new Map<Tab, { alive: Uint8Array; end: number }>();
  private _takeAlivePhoto(only?: Tab): void {
    if (!only) this._alivePhoto = new Map();
    for (const t of only ? [only] : this._tables.values()) this._alivePhoto.set(t, { alive: t._alive.slice(0, t.end), end: t.end });
  }
  /** 「什么都没变」的落定之后：每张表活不活那一列和这一步开始时逐字节一样，末尾也一样。 */
  private _checkAliveAsAtStart(): void {
    for (const t of this._tables.values()) {
      const ph = this._alivePhoto.get(t);
      if (!ph) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record leaves a table that was not there when the step began`);
      if (ph.end !== t.end) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record moved the end from ${ph.end} to ${t.end}`);
      for (let r = 0; r < t.end; r++) if (t._alive[r] !== ph.alive[r]) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record changed row ${r} from ${ph.alive[r]} to ${t._alive[r]} (0 = never issued, 1 = alive, 2 = dead)`);
    }
  }
  private _takePhoto(): void {
    this._photo = new Map();
    for (const t of this._tables.values()) for (const c of t._cols.values()) this._photo.set(c, { data: c.data.slice(0, t.end * c.w) });
  }
  /** devChecks：和上一次发布时不一样、又不在账上的格 = 有人绕过表改了数组，抛。pub = 上一次发布以来合起来看的那一份。 */
  private _checkPhoto(pub: Base): void {
    for (const t of this._tables.values()) for (const c of t._cols.values()) {
      const ph = this._photo.get(c);
      if (!ph) continue;
      const bk = pub.cells.get(c), rows = Math.min(t.end, ph.data.length / c.w);
      for (let r = 0; r < rows; r++) {
        let differs = false;
        for (let j = 0; !differs && j < c.w; j++) if (!Object.is(ph.data[r * c.w + j], c.data[r * c.w + j])) differs = true;
        if (differs && !(bk && bk.noted(r))) throw new Error(`arrays ${this.name}.${t.name}.${c.spec.name}: row ${r} changed without going through the table (someone wrote into a read-out column)`);
      }
    }
  }

  /** 甲（第五十八刀）：落定时，这一步碰过的每张表（挂着的、被拿掉的），这一步活不活记过账、现在不活的行，在「现在挂着的 + 这一步开头挂着的」每一列上清 0；
   *  这一步里新挂上的列，末尾以内不活的行都清（加列时给的是到末尾的每一行）；这一步里被拿掉的列，这一步里写过、开头不活的行也清。
   *  不变量：没有一步开着时，任何一张表的对象（挂着的、被记录拿着的）不活的行每格是 0（行号列也是 0：不活的行里的数没有意思，不进反查）。
   *  交回每张表清过哪几行、哪几列（开发检查用）。 */
  private _zeroDead(base: Base): Map<Tab, { cols: Set<Col>; rows: number[] }> {
    const out = new Map<Tab, { cols: Set<Col>; rows: number[] }>();
    const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
    for (const tab of touched) {
      const ab = base.alive.get(tab), rows: number[] = [];
      if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i]; if (tab._alive[r] !== 1) rows.push(r); }
      // 管的列 = 现在挂着的 + 这一步开头挂着的（被拿掉的那几个由记录拿着）；这一步里加了又拿掉的列谁都不拿着，不管
      const start = colsAtStart(tab, base), cols = new Set<Col>([...tab._cols.values(), ...start]);
      if (rows.length) for (const col of cols) this._zeroRows(col, rows);
      // 这一步里被拿掉的列（由记录拿着，记录还原的是开头那个样子）：这一步里写过、开头不活的行（新加的行）也清掉
      for (const col of start) {
        if (tab._cols.get(col.spec.name) === col) continue;
        const bk = base.cells.get(col);
        if (!bk) continue;
        const born: number[] = [];
        for (let i = 0; i < bk.n; i++) { const r = bk.rows[i]; if ((ab ? ab.before(r) : (tab._alive[r] ?? 0)) !== 1) born.push(r); }
        if (born.length) this._zeroRows(col, born);
      }
      // 这一步里新挂上的列：加列时给的是到末尾的每一行（连不活的行）——把不活的行清掉（和加列本身一样随末尾涨）
      let dead: number[] | null = null;
      for (const col of tab._cols.values()) {
        if (start.has(col)) continue;
        if (!dead) { dead = []; for (let r = 0; r < tab.end; r++) if (tab._alive[r] !== 1) dead.push(r); }
        if (dead.length) this._zeroRows(col, dead);
      }
      out.set(tab, { cols, rows });
    }
    return out;
  }
  /** 一列的几行清 0，照片里这几行同一下清 0。是表自己搬家（不活的行谁都读不到），不报「这一列变了」。
   *  发布的账上先记下清之前的值（记过的不再记）：这几行这一段里要是又活回来（落定失败、对调回去），比的是清之前的值，不会把对调回去报成变了；
   *  发布时比的只有前后都活着的行，所以记了也不会把这一列报成变了。不记这一步的账：这一步的账在 seal 里还要读。 */
  private _zeroRows(col: Col, rows: readonly number[]): void {
    if (rows.length) this._cur().noteCells(col, Int32Array.from(rows), true);
    const w = col.w, d = col.data, ph = this._photo.get(col);
    for (const r of rows) {
      if (r * w < d.length) for (let j = 0; j < w; j++) d[r * w + j] = 0;
      if (ph && r * w < ph.data.length) for (let j = 0; j < w; j++) ph.data[r * w + j] = 0;
    }
    if (col.rev) for (const r of rows) if (r < col.tab._capacity()) this._sync(col, r);
  }
  /** devChecks（第五十八刀甲 6）：这张表末尾以内不活的行、加上这一下碰过的行，在给的每一列上每格是 0。 */
  private _checkDeadZero(tab: Tab, cols: Iterable<Col>, extra: readonly number[]): void {
    const rows: number[] = [];
    for (let r = 0; r < tab.end; r++) if (tab._alive[r] !== 1) rows.push(r);
    for (const r of extra) if (r >= tab.end && tab._alive[r] !== 1) rows.push(r);
    if (!rows.length) return;
    for (const col of cols) {
      const w = col.w, d = col.data;
      for (const r of rows) {
        let bad = false;
        for (let j = 0; !bad && j < w && r * w + j < d.length; j++) if (d[r * w + j] !== 0) bad = true;
        if (bad) throw new Error(`arrays ${this.name}.${tab.name}.${col.spec.name}: row ${r} is not alive but still holds data (a row's data lives in the table while alive, in the record that took it away otherwise)`);
      }
    }
  }

  /** 第二十三刀第 1 节：开一本「哪张表的哪一列写过」的账。没有账开着 = 一点不多花。
   *  want.rows = 还要知道是哪几行（BRep 工单第 23 刀；见文件头「行级的账」）。一段开着的命令里取这种账 = 抛。 */
  openCursor(want: { readonly rows?: boolean } = {}): ArraysCursor {
    const rows = want.rows === true;
    const me: Cur = { acc: new Map(), piles: rows ? new Map() : null, blind: rows && !this._chain[this._chain.length - 1].empty() };
    let closed = false;
    this._cursors.add(me);
    if (rows) this._rowCursors++;
    return Object.freeze({
      take: (): ReadonlyMap<string, TableTouched> | null => {
        if (closed) return null;
        if (rows && this._open) throw new Error(`arrays ${this.name}: taking a row-level account while an open stretch is running`);
        // 还活着的视图：每一次 take 都报它那一列（和它声明的行）
        for (const v of this._views) { noteAcc(me.acc, v._col.tab.name, "col", v._col.spec.name); if (me.piles) pileOf(me.piles, v._col.tab, v._col).addMany(v.rows); }
        const { acc, piles, blind } = me;
        me.acc = new Map();
        if (rows) {
          me.piles = new Map(); me.blind = false;
          // 取完账之后同一行再被写要又是「头一次」：立一个段的边界（当前这一段空着就不立）
          if (!this._chain[this._chain.length - 1].empty()) this._boundary();
        }
        if (!acc.size) return null;
        const out = new Map<string, TableTouched>();
        for (const k of [...acc.keys()].sort(byStr)) {
          const a = acc.get(k)!;
          out.set(k, Object.freeze({ whole: a.whole, rows: a.rows, columnsChanged: a.cols, columns: Object.freeze([...a.names].sort(byStr)),
            ...(rows && !a.whole && !a.cols ? { rowsTouched: rowsTouchedOf(a, blind ? null : piles!.get(k)) } : {}) }));
        }
        return out;
      },
      close: (): void => { if (closed) return; closed = true; this._cursors.delete(me); if (rows) this._rowCursors--; },
    });
  }
  /** @internal 新开的一本底账（一列；col = null = 这张表的死活）头一次碰一行时往哪几堆记。没人订行号 = null。 */
  _rowSinksFor(tab: Tab, col: Col | null): readonly RowPile[] | null {
    if (!this._rowCursors) return null;
    const out: RowPile[] = [];
    for (const c of this._cursors) if (c.piles && !c.blind) out.push(pileOf(c.piles, tab, col));
    return out.length ? out : null;
  }
  /** 不过底账的几处（退回记号放回去的、视图失效时）：直接往订了行号的账记。 */
  private _pileRows(tab: Tab, col: Col | null, rows: Int32Array): void {
    const sinks = this._rowSinksFor(tab, col);
    if (sinks !== null) for (const p of sinks) p.addMany(rows);
  }
  /** @internal 往每本开着的账上记一笔：哪张表、哪一样（整张 / 活着的行 / 列加删 / 写了一列）。 */
  _noteCur(table: string, what: "whole" | "rows" | "cols" | "col", column?: string): void {
    if (!this._cursors.size) return;
    for (const c of this._cursors) noteAcc(c.acc, table, what, column);
  }

  names(): readonly string[] { return [...this._tables.keys()]; }
  table(name: string): ArrayTable | undefined { return this._tables.get(name); }

  /** 打开文件时放进去：不是一步，不进历史。 */
  loadTable(name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: loadTable ${name} while a step is open`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    const t = this._build(name, rows, columns);
    this._tables.set(name, t);
    this._ixTable(t, true); this._revDropTo(name);
    this._noteCur(name, "whole");
    // devChecks：放进来那一刻就有照片，从这时起绕过表改数组都抓得到，不用等第一次发布（第 68 条 S3）
    if (this._devChecks) { for (const c of t._cols.values()) this._photo.set(c, { data: c.data.slice(0, t.end * c.w) }); this._takeAlivePhoto(t); }
  }
  /** 一步里整张进来。 */
  addTable(pass: WritePass, name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (typeof name !== "string" || !name) throw new Error(`arrays ${this.name}: a table needs a name`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    const tab = this._build(name, rows, columns);
    this._wp.beforeWrite(this, pass, tab._site, `arrays ${this.name} addTable ${name}`);
    this._log.push({ t: "addTable", name, tab });
    this._setTable(name, tab, null);
  }
  /** 一步里整张拿掉。 */
  removeTable(pass: WritePass, name: string): void {
    const tab = this._tables.get(name);
    if (!tab) throw new Error(`arrays ${this.name}: no table ${name}`);
    this._wp.beforeWrite(this, pass, tab._site, `arrays ${this.name} removeTable ${name}`);
    this._dropViews(tab);
    this._log.push({ t: "removeTable", name, tab, order: this.names().slice() });
    this._setTable(name, undefined, null);
  }
  private _build(name: string, rows: number, columns: readonly ColumnInit[]): Tab {
    const where = `arrays ${this.name}.${name}`;
    if (typeof name !== "string" || !name) throw new Error(`arrays ${this.name}: a table needs a name`);
    if (!Number.isInteger(rows) || rows < 0) throw new Error(`${where}: rows ${rows} is not a non-negative integer`);
    const tab = new Tab(this, name, rows);
    const seen = new Set<string>();
    for (const c of columns) {
      const spec = checkSpec(c.spec, where);
      if (seen.has(spec.name)) throw new Error(`${where}: column ${spec.name} twice`);
      seen.add(spec.name);
      const w = spec.tuple_size ?? 1;
      checkValues(spec, c.data, rows * w, `${where}.${spec.name}`);
      tab._cols.set(spec.name, tab._makeCol(spec, c.data));
    }
    return tab;
  }

  // —— 底下的几样改动：先记两份底账，再改 ——
  // 写只记当前这一段（第 5 刀）。退回记号的路上不记：放回去的就是那个记号那一刻的值，越过发布的那一份事先立好了（_gapFor）。
  /** @internal */ _noteTable(name: string): void { if (this._rewinding) return; const b = this._cur(); if (!b.tables.has(name)) b.tables.set(name, this._tables.get(name)); }
  /** @internal */ _noteTableOrder(): void { if (this._rewinding) return; const b = this._cur(); if (!b.tableOrder) b.tableOrder = this.names().slice(); }
  /** @internal */ _noteAlive(tab: Tab, row: number): void {
    if (!this._rewinding) this._cur().noteAlive(tab, row);
    else if (this._rowCursors) this._pileRows(tab, null, Int32Array.of(row));   // 退回记号撤回加删行：底账不记，订了行号的账要知道
  }
  /** @internal */ _noteCol(tab: Tab, name: string): void {
    if (this._rewinding) return;
    const b = this._cur();
    let m = b.cols.get(tab); if (!m) b.cols.set(tab, (m = new Map())); if (!m.has(name)) m.set(name, tab._cols.get(name));
    if (!b.colOrder.has(tab)) b.colOrder.set(tab, [...tab._cols.keys()]);
  }
  /** @internal */ _noteCell(col: Col, row: number): void { if (!this._rewinding) this._cur().noteCell(col, row); }
  private _rewinding = false;

  private _setTable(name: string, tab: Tab | undefined, order: string[] | null): void {
    this._noteTable(name); this._noteTableOrder(); this._noteCur(name, "whole");
    const old = this._tables.get(name);
    if (old) this._ixTable(old, false);
    if (tab) this._tables.set(name, tab); else this._tables.delete(name);
    if (tab) this._ixTable(tab, true);
    this._revDropTo(name);
    if (order) this._reorderTables(order);
  }
  private _reorderTables(order: readonly string[]): void {
    const m = new Map<string, Tab>();
    for (const n of order) { const t = this._tables.get(n); if (t) m.set(n, t); }
    for (const [n, t] of this._tables) if (!m.has(n)) m.set(n, t);
    this._tables = m;
  }

  /** @internal 一下写进日志。 */
  _logPush(e: LogEntry): void { this._log.push(e); }
  /** @internal 交出一个成批改的视图：这些行（不重复）记进账，一趟。 */
  _touch(col: Col, rows: Int32Array): Touch {
    this._noteCells(col, rows);
    const v = new Touch(this, col, rows);
    this._views.push(v);
    return v;
  }
  /** @internal 一批行（不重复）记进账（当前这一段），一趟（成批直接改、普通的一批写都走这里）。 */
  _noteCells(col: Col, rows: Int32Array): void { if (!this._rewinding) this._cur().noteCells(col, rows); }
  // —— 开着的一段（元婴返工工单第 3 刀；见文件末尾「开着的一段」） ——
  /** 开着的一段（还没关的那一个；一次只有一个）。 */
  private _open: OpenArraysImpl | null = null;
  /** 开一段：交回绑在这张通行证上的把手，关了之后它和从它拿到的每样东西都失效。已经有一段开着、通行证不是开着那一步的 = 抛。 */
  open(pass: WritePass): OpenArraysSession {
    if (!this._wp.open || this._wp.open.pass !== pass) throw new Error(`arrays ${this.name}: open: ${this._wp.open ? "this pass is not the open step's" : "no step is open"}`);
    if (this._open) throw new Error(`arrays ${this.name}: open: an open stretch is already running (they do not nest)`);
    this._dropViews();
    const s = new OpenArraysImpl(this, pass);
    this._open = s;
    return s;
  }
  /** @internal 一段关了。 */
  _openClosed(s: OpenArraysImpl): void { if (this._open === s) this._open = null; }
  /** @internal 一列在当前这一段里的那一本，没有就开。只在一步开着时叫（一段开着时当前这一段不换）。 */
  _openBook(col: Col): CellBook {
    const b = this._cur();
    let k = b.cells.get(col); if (!k) b.cells.set(col, (k = new CellBook(col, b.kind, b.id)));
    return k;
  }
  /** @internal 当前这一段里这一列的那一本（没有 = undefined）。开发时对账用。 */
  _segBook(col: Col): CellBook | undefined { return this._chain[this._chain.length - 1].cells.get(col); }
  /** @internal 一列的反查（没建就建）。 */
  _revFor(col: Col): Rev { return this._revOf(col); }
  /** @internal 测试用（写明的例外）：把「太多」的门槛调小，走到退成 null。交回放回去的函数。 */
  static _setTouchedRowsLimitForTest(least: number, part: number): () => void {
    const was = { ...TOUCHED_ROWS_LIMIT };
    Object.assign(TOUCHED_ROWS_LIMIT, { least, part });
    return () => { Object.assign(TOUCHED_ROWS_LIMIT, was); };
  }
  /** @internal 测试用（写明的例外）：这一串现在有几段。看「没人订行号时不多立边界」。 */
  _segmentsForTest(): number { return this._chain.length; }
  /** @internal 测试用（写明的例外）：账里一共记着几格（每一段每列记过的行数加起来）。看「写一千遍和写一遍一样大」。 */
  _bookedRowsForTest(): number {
    let n = 0;
    for (const b of this._chain) for (const k of b.cells.values()) n += k.n;
    return n;
  }

  /** @internal 视图失效：tab 给了 = 只是那张表的，没给 = 全部。 */
  _dropViews(tab?: Tab): void {
    if (!this._views.length) return;
    const keep: Touch[] = [];
    for (const v of this._views) { if (tab && v._col.tab !== tab) keep.push(v); else { v._valid = false; this._noteCur(v._col.tab.name, "col", v._col.spec.name); this._pileRows(v._col.tab, v._col, v.rows); } }
    this._views = keep;
  }

  markRefusal(): string | null { return this._open ? "an open stretch is running (no marks inside it)" : null; }
  mark(): void { this._dropViews(); this._marks.push(this._log.length); this._markSeg.push(this._boundary()); }
  rewindTo(k: number): void {
    this._dropViews();
    if (k === 0) this._undoSealMoves();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`arrays ${this.name}: no mark ${k}`);
    if (this._stepFrom < 0) { this._marks.length = k; this._markSeg.length = k; return; }   // 这一步里还没碰过账：没什么可退
    const T = k === 0 ? this._stepFrom : this._markSeg[k - 1];
    // 越过了上一次发布：先立只给发布看的那一段（要用退回去之前的值）
    // （第 T 个本身就是上一次立的只给发布看的段 = 也要重立：截到 T 会把它截掉）
    const crosses = this._pubFrom > T || (this._pubFrom === T && this._chain[T] !== undefined && this._chain[T].gap);
    const gap = crosses ? this._gapFor(T) : null;
    this._rewinding = true;
    try { this._rewindSegs(k); } finally { this._rewinding = false; }
    const ch = this._chain;
    // 截掉的段里有记着东西的 = 它们盖过的号留在号的数组里，留下来的段不能再直接交出去当底账（_view 的 ①）
    let cut = false;
    for (let i = T; i < ch.length; i++) if (!ch[i].gap && !ch[i].empty()) { cut = true; break; }
    if (cut) for (let i = 0; i < T; i++) ch[i].stale = true;
    ch.length = T;
    // 只给发布看的那一段放在第 T 个，这个记号（或者这一步开头）从它后面那一段起：下次退回到这里不会把它截掉
    let at = T;
    if (gap) { ch.push(gap); this._pubFrom = T; at = T + 1; }
    else if (this._pubFrom > T) this._pubFrom = T;
    ch.push(this._book(K_CUR));
    if (k === 0) this._stepFrom = at; else this._markSeg[k - 1] = at;
    this._marks.length = k;
    this._markSeg.length = k;
  }
  /** 从最后一组往回（一组 = 一个记号到下一个记号之间的几段）：先把这一组账上的格放回去（晚的段先放，最后剩下早的），再倒着撤这一组的结构。
   *  只给发布看的段、这一步之外的段、填洞的段不放回去。放回去的写不记账（_rewinding）。 */
  private _rewindSegs(k: number): void {
    const ch = this._chain;
    let end = ch.length;
    for (let m = this._marks.length; m >= k; m--) {
      const from = m === 0 ? this._stepFrom : this._markSeg[m - 1];
      for (let i = end - 1; i >= from; i--) {
        const seg = ch[i];
        if (seg.gap || seg.outside || seg.keep) continue;
        for (const b of seg.cells.values()) {
          if (!b.n) continue;
          const col = b.col, w = col.w, rows = b.rows.subarray(0, b.n), v = b.vals;
          this._noteCur(col.tab.name, "col", col.spec.name);
          this._pileRows(col.tab, col, rows);
          let max = 0;
          for (let x = 0; x < b.n; x++) if (rows[x] > max) max = rows[x];
          col.tab._fit(max + 1, col);
          const d = col.data;
          for (let x = 0; x < b.n; x++) { const r = rows[x]; for (let j = 0; j < w; j++) d[r * w + j] = v[x * w + j]; }
          if (col.rev) for (let x = 0; x < b.n; x++) this._sync(col, rows[x]);
        }
      }
      end = from;
      const start = m === 0 ? 0 : this._marks[m - 1];
      while (this._log.length > start) this._undoOne(this._log.pop()!);
    }
  }
  private _undoOne(e: LogEntry): void {
    switch (e.t) {
      case "addRows": this._noteCur(e.tab.name, "rows"); for (const r of e.rows) e.tab._setAlive(r, 0); return;
      // 撤加行 = 这几个号回到「没发过」（0），末尾退回去；撤删行 = 活回来（1）。第五十七刀：发号只看末尾，没有别的账要跟着退。
      case "removeRows": this._noteCur(e.tab.name, "rows"); for (const r of e.rows) e.tab._setAlive(r, 1); return;
      case "addCol": e.tab._putCol(e.col.spec.name, undefined, null); return;
      case "removeCol": e.tab._putCol(e.col.spec.name, e.col, e.order); return;
      case "addTable": this._setTable(e.name, undefined, null); return;
      case "removeTable": this._setTable(e.name, e.tab, e.order); return;
    }
  }

  seal(): { readonly rec: Rec } | null {
    try { return this._seal(); } finally { this._held = null; }
  }
  private _seal(): { readonly rec: Rec } | null {
    this._dropViews();
    // 成批改写进去的不是有限的数 = 落定失败（核心取消整步：回到开头之后这里再被叫一次，那时都回到原值了）。
    // 照这一步旧值的账查：碰过的 f64 格每格只记一次；经表写的进门就查过，再查一遍也过。
    let base = (this._held = this._stepView());
    for (const b of base.cells.values()) {
      const col = b.col;
      if (storeOf(col.spec) !== "f64" || col.spec.type === "unknown" || col.tab._a_tables() !== col.tab || col.tab._cols.get(col.spec.name) !== col) continue;   // 不认识的种类不查有限
      const nan = nanAllowed(col.spec);
      for (let i = 0; i < b.n; i++) {
        const r = b.rows[i];
        if (!col.tab.alive(r)) continue;
        for (let j = 0; j < col.w; j++) { const x = col.data[r * col.w + j]; if (!Number.isFinite(x) && !(x !== x && nan)) throw new Error(`arrays ${this.name}.${col.tab.name}.${col.spec.name}: row ${r} holds ${x}, not a finite number (written through touch)`); }
      }
    }
    // 填洞（见文件头）：在比对之前做，搬的、改的都进这一步的账，下面照常封进记录
    // 填洞的写记进自己的一段（算这一步的、退回记号不放回去：和第 5 刀之前一样，填洞不进回到记号用的账）；填了洞就重新合一次
    this._cur(); this._fresh(false); this._chain[this._chain.length - 1].keep = true;
    if (this._compact(base)) base = this._held = this._stepView();
    const ch = diff(this, base);
    const rec = ch ? buildRec(this, base) : null;
    this._sealing = true;
    try { return this._sealTail(base, rec); } finally { this._sealing = false; }
  }
  /** seal 的后半：清死行（记在这一步之外的段里，「这一步开头」看不到它）、开发检查，最后这一步才算完（只留上一次发布之后的段，发布要看）。 */
  private _sealTail(base: Base, rec: Rec | null): { readonly rec: Rec } | null {
    // 甲（第五十八刀）：一行的数据只有一个住处——活着在表里，不活着在让它不活的那条记录里（buildRec 已经把这一步里从活变不活的行搬进记录）。
    // 这一步碰过的每张表（挂着的、被拿掉的）现在不活的行每格清 0，照片里这几行同一下清 0：是表自己搬家，不进发布的账、不报「这一列变了」。
    const zeroed = this._zeroDead(base);
    if (this._devChecks) for (const [tab, z] of zeroed) this._checkDeadZero(tab, z.cols, z.rows);
    // 不变量（第五十七刀）：没留撤销记录的一步，不许在表里留下任何改变，连末尾也不许——否则就是记录之外的状态（和第五十六刀那本小账同一类）。
    // 会留下的只有一种：这一步里发的号又在这一步里删掉、而且表不在挂着的名册上（填洞只管挂着的表；挂着的表上面已经填过，这种行已经标回 0）。
    // 这些号这一步之外谁都没见过，收回来（标回 0、末尾退回开头）。
    if (!rec) for (const [tab, ab] of base.alive) for (let i = 0; i < ab.n; i++) if (ab.bits[i] === 0 && tab._alive[ab.rows[i]] === 2) tab._unissue(ab.rows[i]);
    if (this._devChecks) { if (!rec) this._checkAliveAsAtStart(); this._takeAlivePhoto(); this._checkNoDeadRows("after a step settled"); }
    this._log = []; this._marks = []; this._markSeg = [];
    this._stepFrom = -1;
    this._sealedOf = this._wp.open;
    this._trim();
    return rec ? { rec } : null;
  }
  swap(rec: Rec): Rec {
    this._undoSealMoves();
    const back: Rec = { tables: [], tableOrder: rec.tableOrder ? this.names().slice() : null, per: [] };
    for (const { name } of rec.tables) back.tables.push({ name, tab: this._tables.get(name) });
    for (const p of rec.per) {
      const bp: Rec["per"][number] = { tab: p.tab, cols: p.cols.map(({ name }) => ({ name, col: p.tab._cols.get(name) })), colOrder: p.colOrder ? [...p.tab._cols.keys()] : null, cells: [], alive: null };
      back.per.push(bp);
    }
    for (const { name, tab } of rec.tables) this._setTable(name, tab, null);
    if (rec.tableOrder) { this._noteTableOrder(); this._reorderTables(rec.tableOrder); }
    const checked: [Tab, Set<Col>, number[]][] = [];
    rec.per.forEach((p, k) => {
      const bp = back.per[k];
      // 甲（第五十八刀）：这一下里从活变不活的行——现在挂着的每一列的格子搬进交回的那条、表里清 0（在换列之前做：交回的那条恢复的是现在这些列）；
      // 从不活变活的行——格子从记录写回表，交回的那条里不带它们（它恢复的是「不活」）。
      const leaving: number[] = [], arriving = new Set<number>();
      if (p.alive) p.alive.rows.forEach((r, i) => { const cur = p.tab._alive[r] ?? 0, to = p.alive!.bits[i]; if (cur === 1 && to !== 1) leaving.push(r); else if (cur !== 1 && to === 1) arriving.add(r); });
      const seen = new Set<Col>(p.tab._cols.values());
      if (leaving.length) for (const col of p.tab._cols.values()) {
        const w = col.w, vals = TYPES[storeOf(col.spec)].make(leaving.length * w);
        leaving.forEach((r, i) => { for (let j = 0; j < w; j++) vals[i * w + j] = col.data[r * w + j]; });
        this._zeroRows(col, leaving);
        bp.cells.push({ col, rows: Int32Array.from(leaving), vals });
      }
      for (const { name, col } of p.cols) p.tab._putCol(name, col, null);
      if (p.colOrder) p.tab._reorderCols(p.colOrder);
      for (const c of p.cells) {
        this._noteCur(c.col.tab.name, "col", c.col.spec.name);
        const col = c.col, w = col.w;
        let n = c.rows.length;
        if (arriving.size) for (const r of c.rows) if (arriving.has(r)) n--;
        const rows = n === c.rows.length ? c.rows : new Int32Array(n), cur = TYPES[storeOf(col.spec)].make(n * w);
        let m = 0;
        c.rows.forEach((r, i) => {
          col.tab._fit(r + 1, col);
          if (!arriving.has(r)) {
            for (let j = 0; j < w; j++) cur[m * w + j] = col.data[r * w + j];
            if (rows !== c.rows) rows[m] = r;
            m++;
          }
          writeRaw(this, col, r, c.vals, i * w);
        });
        if (m) bp.cells.push({ col, rows, vals: cur });
      }
      if (this._devChecks) { for (const c of p.tab._cols.values()) seen.add(c); checked.push([p.tab, seen, leaving]); }
      if (p.alive) {
        this._noteCur(p.tab.name, "rows");
        const cur = new Uint8Array(p.alive.rows.length);
        p.alive.rows.forEach((r, i) => { cur[i] = p.tab._alive[r] ?? 0; p.tab._setAlive(r, p.alive!.bits[i]); });
        bp.alive = { rows: p.alive.rows, bits: cur };
      }
    });
    if (this._devChecks) {
      for (const [tab, cols, rows] of checked) this._checkDeadZero(tab, cols, rows); this._takeAlivePhoto();
      this._checkNoDeadRows("after an undo / redo");
    }
    return back;
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const t of rec.tables) n += 32 + (t.tab ? t.tab._bytes() : 0);
    for (const p of rec.per) {
      n += 48;
      for (const c of p.cols) n += 32 + (c.col ? c.col.data.byteLength : 0);
      for (const c of p.cells) n += c.rows.byteLength + c.vals.byteLength + 16;
      if (p.alive) n += p.alive.rows.byteLength + p.alive.bits.byteLength;
    }
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有数组和对象的引用，交给垃圾回收 */ }
  /** 一张表的一列里，这一段里被动过、而且这一段开头时活着的格：行号和那时候的值（一行 width 个数）。
   *  since："mark" = 最近一个记号到现在，"step" = 这一步开头到现在。照行号排；抄出来的，之后不变。可以多报（写回了原值的也在）。
   *  这张表、这一列在这一段开头时不在（这一段里加的、换的），或者没有格被动过 = null。只在一步开着时问。上岸表第 112 件（2026-11-30，Claude Fable 5.2；user 批）。 */
  cellsBefore(since: "step" | "mark", table: string, column: string): CellsBefore | null {
    if (!this._wp.open) throw new Error(`arrays ${this.name}: cellsBefore outside a step`);
    const tab = this._tables.get(table);
    if (!tab) return null;
    const base = this._view(since === "step" ? this._stepFrom : this._markFrom(), false, { tab, col: tab._cols.get(column) });
    if (!tab || (base.tables.has(table) && base.tables.get(table) !== tab)) return null;
    const col = tab._cols.get(column), cb = base.cols.get(tab);
    if (!col || (cb?.has(column) && cb.get(column) !== col)) return null;
    const bk = base.cells.get(col);
    if (!bk || !bk.n) return null;
    const ab = base.alive.get(tab), w = col.w, idx: number[] = [];
    for (let i = 0; i < bk.n; i++) { const r = bk.rows[i]; if ((ab ? ab.before(r) : (tab._alive[r] ?? 0)) === 1) idx.push(i); }
    if (!idx.length) return null;
    idx.sort((x, y) => bk.rows[x] - bk.rows[y]);
    const rows = new Int32Array(idx.length), values = TYPES[storeOf(col.spec)].make(idx.length * w);
    for (let x = 0; x < idx.length; x++) { const i = idx[x]; rows[x] = bk.rows[i]; for (let j = 0; j < w; j++) values[x * w + j] = bk.vals[i * w + j]; }
    return Object.freeze({ rows, values, width: w });
  }
  changes(since: "step" | "publish" | "mark"): ArraysChanges | null {
    if (since === "mark") return diff(this, this._view(this._markFrom(), false));
    if (since === "step") return diff(this, this._stepView());
    if (this._open) throw new Error(`arrays ${this.name}: publishing while an open stretch is running`);
    const base = this._pubView();
    if (this._devChecks) { this._checkPhoto(base); for (const t of this._tables.values()) t._checkZerosAtTail(); }
    let ch = diff(this, base);
    ch = withMoved(this, ch, this._movedPub); this._movedPub = new Map(); this._movedSealStart = null;
    if (this._devChecks) this._checkReverse();
    this._dropViews();
    this._published();
    if (this._devChecks) this._takePhoto();
    return ch;
  }
  /** 发布了：从这里起另一段；只给发布看的段没人看了（清空，号不再用）；前面没人看的段扔掉。 */
  private _published(): void {
    this._pubFrom = this._boundary();
    for (const s of this._chain) if (s.gap && !s.empty()) { s.tables = new Map(); s.tableOrder = null; s.alive = new Map(); s.cols = new Map(); s.colOrder = new Map(); s.cells = new Map(); }
    this._trim();
  }
}

/** 写一格：先把要写的那一格记进账（当前这一段），再写。 */
const byStr = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
/** 一本订了行号的账里，这张表这一列（null = 死活）的那一堆；没有就开。 */
function pileOf(piles: Map<string, TabPiles>, tab: Tab, col: Col | null): RowPile {
  let t = piles.get(tab.name);
  if (!t) piles.set(tab.name, (t = { alive: null, cells: new Map() }));
  if (col === null) return (t.alive ??= new RowPile(tab));
  let p = t.cells.get(col.spec.name);
  if (!p) t.cells.set(col.spec.name, (p = new RowPile(tab)));
  return p;
}
/** 账上一张表动过的行，交出去的样子。piles = null：说不出行号（写过的列、变过的死活都交 null）；undefined：一行都没记到。 */
function rowsTouchedOf(a: Acc, piles: TabPiles | null | undefined): RowsTouched {
  const cells = new Map<string, Int32Array | null>();
  for (const n of a.names) { const p = piles?.cells.get(n); cells.set(n, piles === null ? null : p ? p.sorted() : NO_ROWS); }
  const alive = !a.rows ? NO_ROWS : piles === null ? null : piles?.alive ? piles.alive.sorted() : NO_ROWS;
  return Object.freeze({ cells: (column: string): Int32Array | null => { const x = cells.get(column); return x === undefined ? NO_ROWS : x; }, alive });
}
function noteAcc(acc: CurAcc, table: string, what: "whole" | "rows" | "cols" | "col", column?: string): void {
  let a = acc.get(table);
  if (!a) acc.set(table, (a = { whole: false, rows: false, cols: false, names: new Set() }));
  if (what === "whole") a.whole = true;
  else if (what === "rows") a.rows = true;
  else { if (what === "cols") a.cols = true; if (column !== undefined) a.names.add(column); }
}
function writeRaw(a: Arrays, col: Col, row: number, src: ArrayLike<number>, off: number): void {
  col.tab._fit(row + 1, col);
  a._noteCell(col, row);
  for (let j = 0; j < col.w; j++) col.data[row * col.w + j] = src[off + j];
  if (col.rev) a._sync(col, row);
}
/** 账上第 i 格和现在逐个数比。 */
function rawDiffers(b: CellBook, i: number): boolean {
  const col = b.col, w = col.w, r = b.rows[i];
  for (let j = 0; j < w; j++) { const x = b.vals[i * w + j], y = col.data[r * w + j]; if (x !== y && (x === x || y === y)) return true; }   // NaN 和 NaN 算一样
  return false;
}
/** buf 的前 n 个排好、去重，交回新的一份（刚好这么长）。本来就严格递增 = 不排不去重（第二十五刀第 2 段）；buf 归它，交回的可能就是 buf 本身。 */
function sortedUnique(buf: Int32Array, n: number): Int32Array {
  let up = true;
  for (let i = 1; i < n; i++) if (buf[i] <= buf[i - 1]) { up = false; break; }
  if (up) return n === buf.length ? buf : buf.slice(0, n);
  const a = buf.subarray(0, n).sort();
  let m = 0;
  for (let i = 0; i < n; i++) if (i === 0 || a[i] !== a[i - 1]) a[m++] = a[i];
  return buf.slice(0, m);
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 变动报告带上落定时填洞搬过的行（moved）；那张表在报告里没有 = 补一份只有 moved 的。 */
function withMoved(a: Arrays, ch: ArraysChanges | null, moved: ReadonlyMap<Tab, readonly number[]>): ArraysChanges | null {
  if (!moved.size) return ch;
  const tables = new Map<string, TableChanges>(ch ? ch.tables : []), none = new Int32Array(0);
  for (const [tab, pairs] of moved) {
    if (a._tables.get(tab.name) !== tab) continue;
    if (ch && ch.tablesAdded.includes(tab.name)) continue;   // 这一步里才加的表整张都是新的，只在 tablesAdded 里，不在 tables 里补一行（2026-11-29 Claude Fable 5.2：随机走种子 54 走到；加表、删行、落定填洞同一步时多报一行空的）
    const p = tables.get(tab.name);
    tables.set(tab.name, Object.freeze({ ...(p ?? { rows: none, added: none, removed: none, columns: [], columnsAdded: [], columnsRemoved: [] }), moved: Int32Array.from(pairs) }));
  }
  return Object.freeze({ tables, tablesAdded: ch ? ch.tablesAdded : [], tablesRemoved: ch ? ch.tablesRemoved : [] });
}
/** 底账和现在比：真不一样的地方。没有 = null。 */
function diff(a: Arrays, base: Base): ArraysChanges | null {
  if (base.empty()) return null;
  const tablesAdded: string[] = [], tablesRemoved: string[] = [];
  const tables = new Map<string, TableChanges>();
  for (const [name, before] of base.tables) {
    const now = a._tables.get(name);
    if (before === now) continue;
    if (before) tablesRemoved.push(name);
    if (now) tablesAdded.push(name);
  }
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    if (a._tables.get(tab.name) !== tab) continue;
    const bt = base.tables.get(tab.name);
    if (base.tables.has(tab.name) && bt !== tab) continue;   // 整张换过的不进 tables
    const ab = base.alive.get(tab), added = new Int32Array(ab ? ab.n : 0), removed = new Int32Array(ab ? ab.n : 0);
    let nAdded = 0, nRemoved = 0;
    if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i], b = ab.bits[i], n = tab._alive[r] ?? 0; if (b === 1 && n !== 1) removed[nRemoved++] = r; else if (b !== 1 && n === 1) added[nAdded++] = r; }
    const colsAdded: string[] = [], colsRemoved: string[] = [];
    const cb = base.cols.get(tab);
    for (const [name, before] of cb ?? []) {
      const now = tab._cols.get(name);
      if (before === now) continue;
      if (before) colsRemoved.push(name);
      if (now) colsAdded.push(name);
    }
    // 真变了的行攒在定长的整数数组里（够装下每本要比的账的全部行；第二十五刀第 2 段）
    const books: CellBook[] = [];
    let cap = 0;
    for (const col of tab._cols.values()) {
      if (cb?.has(col.spec.name) && cb.get(col.spec.name) !== col) continue;
      const bk = base.cells.get(col);
      if (bk) { books.push(bk); cap += bk.n; }
    }
    const rows = new Int32Array(cap), cols: string[] = [];
    let nRows = 0;
    for (const bk of books) {
      let any = false;
      for (let i = 0; i < bk.n; i++) {
        const r = bk.rows[i], wasAlive = ab ? ab.before(r) : (tab._alive[r] ?? 0);
        if (wasAlive !== 1 || tab._alive[r] !== 1) continue;
        if (rawDiffers(bk, i)) { rows[nRows++] = r; any = true; }
      }
      if (any) cols.push(bk.col.spec.name);
    }
    if (!nAdded && !nRemoved && !colsAdded.length && !colsRemoved.length && !nRows) continue;
    tables.set(tab.name, Object.freeze({ rows: sortedUnique(rows, nRows), added: sortedUnique(added, nAdded), removed: sortedUnique(removed, nRemoved), columns: Object.freeze(cols.sort(byName)), columnsAdded: Object.freeze(colsAdded.sort(byName)), columnsRemoved: Object.freeze(colsRemoved.sort(byName)) }));
  }
  if (!tables.size && !tablesAdded.length && !tablesRemoved.length) return null;
  return Object.freeze({ tables, tablesAdded: Object.freeze(tablesAdded.sort(byName)), tablesRemoved: Object.freeze(tablesRemoved.sort(byName)) });
}

/** 落定的记录：和开头比真不一样的那几样，存「开头那一边」。 */
/** 这一步开头挂在这张表上的列（现在还挂着、没换过的 + 这一步里被拿掉、被换掉的那几个旧的）。 */
function colsAtStart(tab: Tab, base: Base): Set<Col> {
  const cb = base.cols.get(tab), out = new Set<Col>();
  for (const [n, c] of tab._cols) if (!cb || !cb.has(n) || cb.get(n) === c) out.add(c);
  if (cb) for (const c of cb.values()) if (c) out.add(c);
  return out;
}
function buildRec(a: Arrays, base: Base): Rec | null {
  const rec: Rec = { tables: [], tableOrder: null, per: [] };
  for (const [name, before] of base.tables) if (before !== a._tables.get(name)) rec.tables.push({ name, tab: before });
  if (base.tableOrder && base.tableOrder.join("\u0000") !== a.names().join("\u0000")) rec.tableOrder = base.tableOrder;
  // 每张碰过的表都比（连这一步里被拿掉、被换掉的表也比：它的对象以后可能被对调接回来，接回来时要是开头的样子）
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    const cb = base.cols.get(tab);
    const cols = [...(cb ?? [])].filter(([n, c]) => c !== tab._cols.get(n)).map(([name, col]) => ({ name, col }));
    const ob = base.colOrder.get(tab);
    const colOrder = ob && ob.join("\u0000") !== [...tab._cols.keys()].join("\u0000") ? ob : null;
    const ab = base.alive.get(tab);
    const flips: number[] = [], bits: number[] = [];
    if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i]; if (ab.bits[i] !== (tab._alive[r] ?? 0)) { flips.push(r); bits.push(ab.bits[i]); } }
    // 甲（第五十八刀）：只有这一步开头活着、现在不活的行，把开头那时这张表上每一列的格子搬进记录；开头不活的行（新加的、生了又死的）记录里只记号
    const leaving = new Set<number>();
    flips.forEach((r, k) => { if (bits[k] === 1) leaving.add(r); });
    const cells: Rec["per"][number]["cells"] = [];
    const startCols = colsAtStart(tab, base);
    // 同样连被拿掉、被换掉的列也比
    const colsHere = new Set<Col>([...tab._cols.values(), ...startCols, ...[...base.cells.keys()].filter((c) => c.tab === tab)]);
    for (const col of colsHere) {
      const atStart = startCols.has(col);
      const bk = base.cells.get(col), w = col.w;
      // 攒在定长的数组里（够装下账上的行 + 搬走的行；第二十五刀第 3 段），最后交刚好这么长的一份
      const cap = (bk ? bk.n : 0) + (atStart ? leaving.size : 0);
      const rows = new Int32Array(cap), vals = TYPES[storeOf(col.spec)].make(cap * w);
      let m = 0;
      const take = (r: number, src: ArrayLike<number>, off: number) => { rows[m] = r; for (let j = 0; j < w; j++) vals[m * w + j] = src[off + j]; m++; };
      if (bk) for (let i = 0; i < bk.n; i++) {
        const r = bk.rows[i];
        if ((ab ? ab.before(r) : (tab._alive[r] ?? 0)) !== 1) continue;   // 这一步开头不活：记录里不带它的格子
        if ((atStart && leaving.has(r)) || (tab._alive[r] === 1 && rawDiffers(bk, i))) take(r, bk.vals, i * w);
      }
      // 搬走的行：开头那时挂着的每一列（现在挂着的、这一步里被拿掉的）都搬进记录（账上记过的上面已经搬了；没记过 = 现在的就是开头的）
      if (atStart) for (const r of leaving) if (!bk || !bk.noted(r)) take(r, col.data, r * w);
      if (m) cells.push({ col, rows: m === cap ? rows : rows.slice(0, m), vals: m === cap ? vals : vals.slice(0, m * w) });
    }
    if (!cols.length && !colOrder && !cells.length && !flips.length) continue;
    rec.per.push({ tab, cols, colOrder, cells, alive: flips.length ? { rows: Int32Array.from(flips), bits: Uint8Array.from(bits) } : null });
  }
  if (!rec.tables.length && !rec.tableOrder && !rec.per.length) return null;
  return rec;
}

export interface ArrayTable {
  readonly name: string;
  readonly end: number;
  readonly count: number;
  /** 死行数：这一步里删掉的行（号到这一步落定填洞之前留着）。没有一步开着时是 0。便宜，随时问。 */
  readonly dead: number;
  /** 一行占多少字节（活不活一格 + 每一列宽 × 每格字节）。不看容量；随列数涨，不随行数涨。 */
  readonly rowBytes: number;
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  /** 读出来的整列（end × width 个数）。有效期：只保到这张表下一次加行、加列之前，也只保到这一列下一次被开着的命令整列写（writable）之前；之后重新拿。只读，不许改。 */
  column(name: string): ReadonlyNumbers;
  /** 加 count 行，交回行号（从 end 往后发，不找洞；这一步里删掉的号这一步里不再发，落定时填洞）。values：列名 → 数（长度 = count × 那一列的宽，照交回的行号的先后）。
   *  没给的列 = 填那一列的 default_value（cellFromNothing）。
   *  给了不在的列、长度不对、数不合那一列的类型 = 抛，什么都没动。 */
  addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
  removeRows(pass: WritePass, rows: ArrayLike<number>): void;
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /** 不带 data = 每一行填这一列的 default_value（cellFromNothing）；带 = end × 宽个数。 */
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
  removeColumn(pass: WritePass, name: string): void;
  /** 成批直接改：先说要碰哪些行，表把这些行现在的值记进账，交出可以直接写的整列。只给 f64 的列。
   *  进门：这一列是 f64；每一行活着。写之前和 set 一样先经工件问一次（这一列的写的口，第八刀第 2 节）。 */
  touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView;
}

/** 成批改的视图。 */
class Touch implements TouchView {
  /** @internal */ readonly _a: Arrays;
  /** @internal */ readonly _col: Col;
  private readonly _rows: Int32Array;
  private readonly _data: Float64Array;
  /** @internal */ _valid = true;
  constructor(a: Arrays, col: Col, rows: Int32Array) {
    this._a = a; this._col = col; this._rows = rows;
    this._data = (col.data as Float64Array).subarray(0, col.tab.end * col.w);
  }
  get column(): string { return this._col.spec.name; }
  get width(): number { return this._col.w; }
  get rows(): Int32Array { return this._rows; }
  get valid(): boolean { return this._valid; }
  get data(): Float64Array {
    if (!this._valid) throw new Error(`arrays ${this._a.name}.${this._col.tab.name} touch ${this._col.spec.name}: this view is no longer valid (a mark, a rewind, a publish, the end of the step, or rows / columns added or removed); touch again`);
    return this._data;
  }
}

class Tab implements ArrayTable {
  readonly name: string;
  private readonly _a: Arrays;
  /** @internal */ _alive: Uint8Array;
  /** @internal */ _cols = new Map<string, Col>();
  private _cap: number;
  private _end: number;
  private _count: number;
  /** 死行数（活不活那一格 = 2 的行；只在一步之内有）。 */
  private _dead = 0;
  /** @internal 活不活的账：按行的号和在那本账里的位置，一种账一条。 */ readonly _aliveStamps = new Stamps();
  /** @internal */ readonly _alivePos = new Stamps();
  /** @internal 按行的号现在是哪一代。 */ _gen(): number { return this._a._gen; }
  /** @internal */ _capacity(): number { return this._cap; }
  /** @internal 见 Arrays._rowSinksFor。 */ _rowSinks(col: Col | null): readonly RowPile[] | null { return this._a._rowSinksFor(this, col); }
  /** @internal 写之前交给核心的 where（表那一级：column = null）。 */ readonly _site: ArraysWriteSite;
  constructor(a: Arrays, name: string, rows: number) {
    this._a = a; this.name = name; this._cap = Math.max(4, rows); this._site = Object.freeze({ table: name, column: null });
    this._alive = new Uint8Array(this._cap); this._alive.fill(1, 0, rows);
    this._end = rows; this._count = rows;
  }
  get end(): number { return this._end; }
  get count(): number { return this._count; }
  /** 死行数：这一步里删掉的行。 */
  get dead(): number { return this._dead; }
  /** 一行占多少字节：活不活一格 + 每一列（宽 × 每格字节）。不看容量。 */
  get rowBytes(): number { let n = 1; for (const c of this._cols.values()) n += c.w * ELEM_BYTES[storeOf(c.spec)]; return n; }
  alive(row: number): boolean { return this._alive[row] === 1 && row < this._end; }
  columns(): readonly ColumnSpec[] { return [...this._cols.values()].map((c) => c.spec); }
  column(name: string): ReadonlyNumbers { const c = this._col(name); return c.data.subarray(0, this._end * c.w); }

  private _col(name: string): Col { const c = this._cols.get(name); if (!c) throw new Error(`arrays ${this._a.name}.${this.name}: no column ${name}`); return c; }
  /** @internal 现在挂在 arrays 里叫这个名字的那张表（落定时查用）。 */
  _a_tables(): Tab | undefined { return this._a._tables.get(this.name); }
  private _live(what: string): void { if (this._a._tables.get(this.name) !== this) throw new Error(`arrays ${this._a.name}.${this.name}: ${what} on a table that has been taken out of arrays ${this._a.name}`); }
  /** 写之前：交核心这一下写在哪（表那一级的 = 表自己那一份；对着一列的 = 那一列自己那一份）。 */
  private _before(pass: WritePass, site: ArraysWriteSite, what: string): void { this._a._wp.beforeWrite(this._a, pass, site, `arrays ${this._a.name}.${this.name} ${what}`); }
  private _rowsOk(rows: ArrayLike<number>, what: string, distinct: boolean): Int32Array {
    const out = new Int32Array(rows.length), seen = distinct ? new Set<number>() : null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!Number.isInteger(r) || !this.alive(r)) throw new Error(`arrays ${this._a.name}.${this.name} ${what}: row ${r} is not alive`);
      if (seen) { if (seen.has(r)) throw new Error(`arrays ${this._a.name}.${this.name} ${what}: row ${r} twice`); seen.add(r); }
      out[i] = r;
    }
    return out;
  }

  /** 一步之内行号只增：新行的号 = 末尾往后，不找洞；删掉的号这一步里不让出来，落定时填洞（见文件头）。新行的格 = values 给的；没给的列 = 默认值（上岸表第 127 件）。 */
  addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[] {
    this._live("addRows");
    const where = `arrays ${this._a.name}.${this.name} addRows`;
    if (!Number.isInteger(count) || count < 0) throw new Error(`${where}: ${count} is not a non-negative integer`);
    // 先查完再动：给的列都在、长度和数对
    if (values !== undefined && (values === null || typeof values !== "object")) throw new Error(`${where}: values must be an object of column name → numbers, got ${show(values)}`);
    const given = values ?? {};
    for (const name of Object.keys(given)) {
      const col = this._cols.get(name);
      if (!col) throw new Error(`${where}: values for ${show(name)}, which is not a column of this table`);
      checkValues(col.spec, given[name], count * col.w, `${where} ${name}`);
    }
    this._before(pass, this._site, "addRows");
    // 代价只随要加的行数涨
    if (!count) return [];
    const rows: number[] = new Array(count);
    for (let i = 0; i < count; i++) rows[i] = this._end + i;
    this._a._dropViews(this);
    this._fit(rows[rows.length - 1] + 1);
    this._a._logPush({ t: "addRows", tab: this, rows });
    this._a._noteCur(this.name, "rows");
    for (const col of this._cols.values()) {
      const v = Object.prototype.hasOwnProperty.call(given, col.spec.name) ? given[col.spec.name] : null;
      if (v) rows.forEach((r, i) => writeRaw(this._a, col, r, v, i * col.w));
      else { const z = cellFromNothing(col.spec); for (const r of rows) writeRaw(this._a, col, r, z, 0); }   // 没给的列：这一列的 default_value
    }
    for (const x of rows) this._setAlive(x, 1);
    return rows;
  }
  removeRows(pass: WritePass, rows: ArrayLike<number>): void {
    this._live("removeRows");
    const rs = this._rowsOk(rows, "removeRows", true);
    this._before(pass, this._site, "removeRows");
    if (!rs.length) return;
    this._a._logPush({ t: "removeRows", tab: this, rows: rs });
    this._a._noteCur(this.name, "rows");
    for (const r of rs) this._setAlive(r, 2);
  }
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this._live("set");
    const col = this._col(column), rs = this._rowsOk(rows, `set ${column}`, false);
    checkValues(col.spec, values, rs.length * col.w, `arrays ${this._a.name}.${this.name}.${column}`);
    this._before(pass, col.site, `set ${column}`);
    this._writeCells(col, rs, values);
  }
  touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView {
    this._live("touch");
    const col = this._col(column);
    if (storeOf(col.spec) !== "f64") throw new Error(`arrays ${this._a.name}.${this.name} touch ${column}: only float columns (this one is ${col.spec.type})`);
    const rs = this._rowsOk(rows, `touch ${column}`, false);
    // 去重，照给的先后。严格递增 = 不可能有重复，原样用（_rowsOk 交回的本来就是新的一份；第二十五刀第 1 段）
    let out = rs, up = true;
    for (let i = 1; i < rs.length; i++) if (rs[i] <= rs[i - 1]) { up = false; break; }
    if (!up) {
      const seen = new Set<number>(), o: number[] = [];
      for (const r of rs) if (!seen.has(r)) { seen.add(r); o.push(r); }
      out = Int32Array.from(o);
    }
    this._before(pass, col.site, `touch ${column}`);
    return this._a._touch(col, out);
  }
  /** 每格的数就是 src 里那一段：行号严格递增时直接抄，连着的一段 typed array 整段抄（和逐格赋值同一套转换）。 */
  private _writeCells(col: Col, rs: Int32Array, src: ArrayLike<number>): void {
    if (!rs.length) return;
    this._a._noteCur(this.name, "col", col.spec.name);
    const buf = new Float64Array(col.w);
    const fill = (i: number): void => { for (let j = 0; j < col.w; j++) buf[j] = src[i * col.w + j]; };
    // 写紧一刀：行号严格递增（不会重复）= 账一趟记完、再整批写（和一行一行 writeRaw 记成一样、写成一样）；不然照旧一行一行
    let up = true;
    for (let i = 1; i < rs.length; i++) if (rs[i] <= rs[i - 1]) { up = false; break; }
    if (!up) { rs.forEach((r, i) => { fill(i); writeRaw(this._a, col, r, buf, 0); }); return; }
    col.tab._fit(rs[rs.length - 1] + 1, col);
    this._a._noteCells(col, rs);
    const w = col.w, d = col.data, n = rs.length;
    // 交进来的值和这一列共用一块内存（就是列自己的一段）：走原来那条路——每行先读进 buf 再写（一行里错开着重叠时，直接抄会读到刚写过的格）
    const shared = ArrayBuffer.isView(src) && (src as Typed).buffer === d.buffer;
    if (shared) { for (let i = 0; i < n; i++) { const r = rs[i]; fill(i); for (let j = 0; j < w; j++) d[r * w + j] = buf[j]; } if (col.rev) for (let i = 0; i < n; i++) this._a._sync(col, rs[i]); return; }
    const typed = ArrayBuffer.isView(src) ? (src as Typed) : null;
    for (let i = 0; i < n; ) {
      let j = i + 1;
      while (j < n && rs[j] === rs[j - 1] + 1) j++;
      const r = rs[i];
      if (typed) d.set(typed.subarray(i * w, j * w), r * w);
      else for (let k = i * w, o = r * w, e = j * w; k < e; k++, o++) d[o] = src[k];
      i = j;
    }
    if (col.rev) for (let i = 0; i < n; i++) this._a._sync(col, rs[i]);
  }
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void {
    this._live("addColumn");
    const s = checkSpec(spec, `arrays ${this._a.name}.${this.name}`);
    if (this._cols.has(s.name)) throw new Error(`arrays ${this._a.name}.${this.name}: column ${s.name} is already there`);
    const w = s.tuple_size ?? 1;
    if (data !== undefined) checkValues(s, data, this._end * w, `arrays ${this._a.name}.${this.name}.${s.name}`);
    this._before(pass, Object.freeze({ table: this.name, column: s.name }), `addColumn ${s.name}`);
    this._a._dropViews(this);
    const empty = cellFromNothing(s);
    const col = this._makeCol(s, data ?? Float64Array.from({ length: this._end * w }, (_, i) => empty[i % w]));
    this._a._logPush({ t: "addCol", tab: this, col });
    this._putCol(s.name, col, null);
  }
  removeColumn(pass: WritePass, name: string): void {
    this._live("removeColumn");
    const col = this._col(name);
    this._before(pass, col.site, `removeColumn ${name}`);
    this._a._dropViews(this);
    this._a._logPush({ t: "removeCol", tab: this, col, order: [...this._cols.keys()] });
    this._putCol(name, undefined, null);
  }

  /** @internal 造一列：data 的长度 = end × width。 */
  _makeCol(spec: ColumnSpec, data: ArrayLike<number>): Col {
    const w = spec.tuple_size ?? 1, arr = TYPES[storeOf(spec)].make(this._cap * w);
    for (let i = 0; i < data.length; i++) arr[i] = data[i];
    return { spec, w, data: arr, tab: this, site: Object.freeze({ table: this.name, column: spec.name }), stamps: new Stamps(), to: spec.type === "index" ? this._a._target(this.name, spec.of!) : null, rev: null };
  }
  /** @internal */ _putCol(name: string, col: Col | undefined, order: string[] | null): void {
    this._a._noteCol(this, name); this._a._noteCur(this.name, "cols", name);
    const old = this._cols.get(name);
    if (old) this._a._ixCol(old, false);
    if (col) { this._fitCol(col); this._cols.set(name, col); this._a._ixCol(col, true); } else this._cols.delete(name);
    if (order) this._reorderCols(order);
  }
  /** @internal */ _reorderCols(order: readonly string[]): void {
    const m = new Map<string, Col>();
    for (const n of order) { const c = this._cols.get(n); if (c) m.set(n, c); }
    for (const [n, c] of this._cols) if (!m.has(n)) m.set(n, c);
    this._cols = m;
  }
  /** @internal 活不活那一格（第五十七刀）：0 = 没发过、1 = 活、2 = 死（删掉、号没让出来）。末尾 = 最后一个不是 0 的行之后——
   *  从这一格（真相）和撤销记录（它逐行记这一格的前后值）就算得出来，没有别的账。0 只出现在末尾之后：
   *  0 只由撤掉一次加行写回来，撤销照先后倒着来，撤的总是最后发的那几个号（devChecks 查）。 */
  _setAlive(r: number, v: number): void {
    const was = r < this._cap ? this._alive[r] : 0;
    if (was === v) return;
    this._a._noteAlive(this, r);
    this._fit(r + 1);
    this._alive[r] = v;
    this._count += (v === 1 ? 1 : 0) - (was === 1 ? 1 : 0);
    this._dead += (v === 2 ? 1 : 0) - (was === 2 ? 1 : 0);
    if (v !== 0) { if (r >= this._end) this._end = r + 1; }
    else while (this._end > 0 && this._alive[this._end - 1] === 0) this._end--;
    for (const c of this._cols.values()) if (c.rev) this._a._sync(c, r);
  }
  /** @internal 收回一个没留下记录的号（落定时那一步什么都没留下；见 seal）。不记账：那一步的账随即扔掉。 */
  _unissue(r: number): void {
    this._alive[r] = 0; this._dead--;
    while (this._end > 0 && this._alive[this._end - 1] === 0) this._end--;
  }
  /** @internal devChecks：0 只出现在末尾之后。 */
  _checkZerosAtTail(): void {
    for (let r = 0; r < this._end; r++) if (this._alive[r] === 0) throw new Error(`arrays ${this._a.name}.${this.name}: row ${r} was never issued but sits below the end ${this._end} (a 0 must only be after the end)`);
  }
  /** @internal 容量至少 n 行（只长；所有现有的列一起长。缩只在填洞之后，见 _shrink）。 */
  _fit(n: number, extra?: Col): void {
    if (extra) this._fitCol(extra);
    if (n <= this._cap) return;
    let cap = this._cap; while (cap < n) cap *= 2;
    const al = new Uint8Array(cap); al.set(this._alive); this._alive = al;
    this._cap = cap;
    this._a._revDropTo(this.name);
    for (const c of this._cols.values()) this._fitCol(c);
    if (extra) this._fitCol(extra);
  }
  private _fitCol(c: Col): void {
    if (c.data.length >= this._cap * c.w) return;
    c.rev = null;   // 反查的数组和列等长：列长大了就扔掉，下次问到重建
    const d = TYPES[storeOf(c.spec)].make(this._cap * c.w); d.set(c.data);
    if (this._a._devChecks) c.data.fill(poisonOf(c.spec));   // 换下来的旧数组填毒值
    c.data = d;
  }
  /** @internal */ _bytes(): number { let n = this._alive.byteLength; for (const c of this._cols.values()) n += c.data.byteLength; return n; }
}

// —— 开着的一段（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5；设计 = ai-docs/20261218-yuanying-rework-workorder.md 第十一节、提案的接口 20261218-yuanying-open-command-proposal.d.ts） ——
// 一段 = 手势上「跑一段递进来的程序」（gestures.ts 的 runOpen）那一次调用里，程序拿到的把手。open(pass) 开、close() 关；关了之后它和从它拿到的表、列、反查都失效（再用 = 抛）。
// 两条写的路（一列在一段里只走一条；先走了哪条，另一条 = 抛）。
// 第一条：逐格记账。写和记是同一个函数——先比这一行在账（当前这一段）里记过没有，没记过抄旧值，再写；
//   类型、有限的数、行活不活当场查，查不过 = 抛，这一格没动。比号用把手手上拿着的号的数组：一格三次整数比较，第一次碰到时抄一次旧值（第九节「丁」的做法）。
//   写的口（工件的门）和「哪张表的哪一列写过」的账每一列在这一段里第一次写时各走一次，之后不再走（门的答案在一次同步的调用里不变；通行证的 editVersionCounter 只加那一次）。
// 一段里面立不了记号（markRefusal）、发布不了；所以同一格在一段里写多少遍，每本账只记一次：写一千遍和写一遍一样大。
// 加行、删行、加列、加表、先留够地方照旧走表的口（每一下过门、进日志）；这几下之后把手重新取号的数组（容量可能长了）。
// 开发检查（devChecks）：一张表第一次被这一段拿到时整张拍照；关的时候，前后都活着、数变了、却不在这一段回到记号用的账上的格 = 有人绕过把手写了读出来的数组，抛（这一段不算）。
// 第二条：整列抄和比（第 4 刀，2026-12-18 Claude Opus 5.5）。writable() = 说「这一列要整列写」：过门，当场整列抄一份（整个数组，到容量），交回可写的数组，之后原生地写。
//   什么时候比：这一段关的时候，和这张表那一级每动一下（加行、删行、先留够地方）之前。比出来变了的格先全部查（行活着、种类装得下），过了才照抄的那一份的值记进账——
//   和逐格那一条写同样的格记下的东西一样，所以之后的落定、退回、发布不知道是哪一条路写的。查不过 = 抛，没记进账的格照抄的那一份放回去（这一段要整个退回，退回只认账）。
//   程序抛了（close(false)）= 同样放回去。表那一级动过之后重新抄（那一下之后的写照新抄的比）。行号列走整列 = 这一段里它的反查不许问（关上之前是旧的），比完的那一下把反查对上。
//   开发检查：容量长了、旧数组换下来时整条填毒值；比的时候交出去过、已经过期的数组里有不是毒值的格 = 有人往过期的数组里写了，抛（那些写丢了）。
//   关的时候换内存（第 11 刀，user 12-18 批）：比完（或者放回去）之后抄的那一份和数组逐位一样，换成这一列的数组；交出去过的那一块作废（开发检查开着时填毒值）。
//   之后有人往留着的数组里写，写的是废掉的那一块，真相、账都不受影响。比一格照位比（−0 和 0 算不一样）。整列写当中通用的反查（referrers）也抛。
// 读出来的整列（data）= 这一列现在的整个数组（长度 ≥ end × 宽；末尾以后的数没有意思），类型上只读；加行、先留够地方让容量长了之后过期（重新拿），这一列被整列写过、这一段关了之后也过期。
/** 一段的把手：只绑着这一段。 */
export interface OpenArrays {
  /** 这张表；没有 = undefined。 */
  table(name: string): OpenTable | undefined;
}
/** 开的人手上的那一份：多一个关。check = 开发检查开着时对账（程序抛了的那一次不对账）；对不上 = 抛。关两次 = 第二次什么都不做。 */
export interface OpenArraysSession extends OpenArrays { close(check: boolean): void }
export interface OpenTable {
  /** 行数的上界（最大的活行 + 1）；这一条命令里删掉的行号还占着。 */
  readonly end: number;
  alive(row: number): boolean;
  /** 这张表现在挂着的列的声明（和读的面上那张表的 columns() 同一份；先后同）。这一段里加的列也在里面。 */
  columns(): readonly ColumnSpec[];
  /** 一列的柄（同一列交同一个）。没有这一列 = 抛。拿一次，之后读写不再查名字。 */
  column(name: string): OpenColumn;
  /** 加一列（每一行填这一列的 default_value），交回它的柄。 */
  addColumn(spec: ColumnSpec): OpenColumn;
  /** 加 count 行，交回第一行的号（连着发，从 end 往后，不找洞）。values 同 ArrayTable.addRows；没给的列 = default_value。 */
  addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number;
  removeRows(rows: ArrayLike<number>): void;
  /** 先留够地方：之后再加不超过 extraRows 行，各列的数组不换内存，已经拿到手的 data 不过期。 */
  reserve(extraRows: number): void;
}
export interface OpenColumn {
  readonly spec: ColumnSpec;
  /** 一格几个数。 */
  readonly width: number;
  /** 读：这一列现在的整个数组（长度 ≥ end × width，第 r 行在 [r × width, (r + 1) × width)）。类型是只读的，不许写。加行、先留够地方让容量长了之后过期，重新拿。 */
  readonly data: ReadonlyNumbers;
  /** 写一行的一格（宽 1 的列），或者一行的第 part 个数。 */
  set(row: number, value: number, part?: number): void;
  /** 写一行的全部 width 个数，从 values 的 offset 起读。 */
  setRow(row: number, values: ArrayLike<number>, offset?: number): void;
  /** 写一批行：values 一行 width 个数，照 rows 的先后。先全部查过再写：有一个不对 = 抛，一格都没写。 */
  setMany(rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /** 第二条写的路：这一列整列写。第一次叫 = 过门、整列抄一份；交回这一列现在的数组，原生地写（写和记分开：关的时候、表那一级动之前比出来进账）。
   *  这一段里叫过 set / setRow / setMany 的列 = 抛；叫过之后再叫那三个 = 抛。加行、先留够地方让容量长了之后过期，重新叫（不重抄）。
   *  是行号列的话，之后这一段里 referrers = 抛（反查要到比完才对）。 */
  writable(): Float64Array | Int32Array | Uint8Array;
  /** 只有行号列有：谁指着它指着的那张表的这一行，只看这一列。 */
  readonly referrers: BoundReferrers | undefined;
}
/** 绑在一个行号列上的反查。用法：for (let c = r.first(t); c !== 0; c = r.next(c)) { 行 = r.row(c) }。先后没有意思；不分配、不回调。
 *  走一串的当中不许写这一列、不许加行（串会变）：先收完再写。 */
export interface BoundReferrers {
  first(targetRow: number): number;
  next(cursor: number): number;
  /** 这个游标是这一列的哪一行、那一行的第几个数。 */
  row(cursor: number): number;
  part(cursor: number): number;
}

// 一格怎么查（建柄时照这一列的种类选一种，写的时候一个 switch）。
const C_FINITE = 0, C_NAN = 1, C_ANY = 2, C_I32 = 3, C_U8 = 4, C_BOOL = 5, C_INDEX = 6, C_ENUM = 7;
function checkKindOf(spec: ColumnSpec): number {
  const st = storeOf(spec);
  if (st === "f64") return spec.type === "unknown" ? C_ANY : nanAllowed(spec) ? C_NAN : C_FINITE;
  if (spec.type === "enum") return C_ENUM;
  return st === "i32" ? C_I32 : st === "u8" ? C_U8 : st === "bool" ? C_BOOL : C_INDEX;
}
/** 这个数能不能进这一格。 */
function cellOk(kind: number, x: number, m: number): boolean {
  switch (kind) {
    case C_FINITE: return x - x === 0;
    case C_NAN: return typeof x === "number" && x !== Infinity && x !== -Infinity;
    case C_ANY: return typeof x === "number";
    case C_I32: return (x | 0) === x;
    case C_U8: return (x & 255) === x;
    case C_BOOL: return x === 0 || x === 1;
    case C_INDEX: return (x | 0) === x && x >= -1;
    default: return (x | 0) === x && x >= 0 && x < m;
  }
}

/** 整列那一条比一格：照位比（−0 和 0 算不一样，NaN 和 NaN 算一样；和开发检查的照片同一个比法，第 11 刀缺口 2）。 */
const sameBits = (x: number, y: number): boolean => x === y ? x !== 0 || 1 / x === 1 / y : x !== x && y !== y;

class OpenArraysImpl implements OpenArraysSession {
  /** @internal */ readonly _a: Arrays;
  /** @internal */ readonly _pass: WritePass;
  /** @internal */ _live = true;
  /** @internal 表那一级动过一下（加行、删行、加列、先留够地方）加一：柄照它重新取号的数组。 */
  _epoch = 0;
  readonly #tabs = new Map<Tab, OpenTableImpl>();
  /** 走整列那一条路的列（叫过 writable 的）。 */
  readonly _whole = new Set<OpenColumnImpl>();
  /** 开发检查：每张拿到过的表，拿到那一刻的样子。 */
  readonly #photos = new Map<Tab, { end: number; alive: Uint8Array; cols: Map<Col, Typed> }>();
  constructor(a: Arrays, pass: WritePass) { this._a = a; this._pass = pass; }
  /** @internal */ _check(what: string): void { if (!this._live) throw new Error(`arrays ${this._a.name}: ${what}: this open stretch has ended`); }
  table(name: string): OpenTable | undefined {
    this._check("table");
    const tab = this._a._tables.get(name);
    if (!tab) return undefined;
    let t = this.#tabs.get(tab);
    if (!t) {
      if (this._a._devChecks) { const cols = new Map<Col, Typed>(); for (const c of tab._cols.values()) cols.set(c, c.data.slice(0, tab.end * c.w)); this.#photos.set(tab, { end: tab.end, alive: tab._alive.slice(0, tab.end), cols }); }
      this.#tabs.set(tab, (t = new OpenTableImpl(this, tab)));
    }
    return t;
  }
  /** 关：之后每样东西都失效。check = 开发检查开着时对账（程序抛了的那一次不对账：这一段整个要退回去）。对不上 = 抛。 */
  close(check: boolean): void {
    if (!this._live) return;
    this._live = false;
    this._a._openClosed(this);
    let err: unknown = null;
    if (check) { try { for (const c of this._whole) c._flush(); } catch (e) { err = e; } }
    if (!check || err !== null) for (const c of this._whole) c._restore();
    // 比完（或者放回去）之后抄的那一份和数组逐位一样：换成这一列的数组，交出去的那一块作废（第 11 刀缺口 3，user 12-18 批）
    for (const c of this._whole) c._swap();
    if (err !== null) throw err;
    if (check && this._a._devChecks) this.#audit();
  }
  /** @internal 表那一级要动这张表了：它上面走整列的列先比、进账。查不过 = 这一段要退回，没进账的放回去、抛（之后程序抛出去，close(false)）。 */
  _beforeTableOp(tab: Tab): void {
    for (const c of this._whole) if (c._tab === tab) { try { c._flush(); } catch (e) { for (const x of this._whole) x._restore(); throw e; } }
  }
  /** @internal 这一列在这一段里走的是整列那一条吗（通用的反查照它拦）。 */
  _wholeCol(col: Col): boolean { for (const c of this._whole) if (c._isCol(col)) return true; return false; }
  /** @internal 表那一级动完了：它上面走整列的列重新抄。 */
  _afterTableOp(tab: Tab): void { for (const c of this._whole) if (c._tab === tab) c._resnap(); }
  /** 前后都活着、数变了、却不在这一段回到记号用的账上的格 = 有人绕过把手写了：这些格照照片放回去（它们不在账上，退回记号退不回它们），再抛。 */
  #audit(): void {
    let first: string | null = null;
    for (const [tab, ph] of this.#photos) {
      if (this._a._tables.get(tab.name) !== tab) continue;
      const n = Math.min(ph.end, tab.end);
      for (const [col, before] of ph.cols) {
        if (tab._cols.get(col.spec.name) !== col) continue;
        const bk = this._a._segBook(col), w = col.w, d = col.data;
        for (let r = 0; r < n; r++) {
          if (ph.alive[r] !== 1 || tab._alive[r] !== 1) continue;
          let differs = false;
          for (let j = 0; j < w; j++) if (!sameBits(before[r * w + j], d[r * w + j])) { differs = true; break; }
          if (!differs || (bk && bk.noted(r))) continue;
          first ??= `arrays ${this._a.name}.${tab.name}.${col.spec.name}: row ${r} changed inside an open command without going through its handle (someone wrote into a read-out column)`;
          for (let j = 0; j < w; j++) d[r * w + j] = before[r * w + j];
          if (col.rev) this._a._sync(col, r);
        }
      }
    }
    if (first !== null) throw new Error(first);
  }
}

class OpenTableImpl implements OpenTable {
  readonly #s: OpenArraysImpl;
  /** @internal */ readonly _tab: Tab;
  readonly #cols = new Map<Col, OpenColumnImpl>();
  constructor(s: OpenArraysImpl, tab: Tab) { this.#s = s; this._tab = tab; }
  get end(): number { this.#s._check("end"); return this._tab.end; }
  alive(row: number): boolean { this.#s._check("alive"); return this._tab.alive(row); }
  columns(): readonly ColumnSpec[] { this.#s._check("columns"); return this._tab.columns(); }
  column(name: string): OpenColumn {
    this.#s._check("column");
    const col = this._tab._cols.get(name);
    if (!col) throw new Error(`arrays ${this.#s._a.name}.${this._tab.name}: no column ${name}`);
    let c = this.#cols.get(col);
    if (!c) this.#cols.set(col, (c = new OpenColumnImpl(this.#s, col)));
    return c;
  }
  addColumn(spec: ColumnSpec): OpenColumn {
    this.#s._check("addColumn");
    this._tab.addColumn(this.#s._pass, spec);
    this.#s._epoch++;
    return this.column(spec.name);
  }
  addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number {
    this.#s._check("addRows");
    const first = this._tab.end;
    this.#s._beforeTableOp(this._tab);
    try { this._tab.addRows(this.#s._pass, count, values); }
    finally { this.#s._epoch++; this.#s._afterTableOp(this._tab); }
    return first;
  }
  removeRows(rows: ArrayLike<number>): void {
    this.#s._check("removeRows");
    this.#s._beforeTableOp(this._tab);
    try { this._tab.removeRows(this.#s._pass, rows); }
    finally { this.#s._epoch++; this.#s._afterTableOp(this._tab); }
  }
  reserve(extraRows: number): void {
    this.#s._check("reserve");
    if (!Number.isInteger(extraRows) || extraRows < 0) throw new Error(`arrays ${this.#s._a.name}.${this._tab.name} reserve: ${extraRows} is not a non-negative integer`);
    this.#s._beforeTableOp(this._tab);
    try { this._tab._fit(this._tab.end + extraRows); }
    finally { this.#s._epoch++; this.#s._afterTableOp(this._tab); }
  }
}

class OpenColumnImpl implements OpenColumn {
  readonly #s: OpenArraysImpl;
  readonly #col: Col;
  readonly #w: number;
  readonly #kind: number;
  /** enum 的名字有几个（别的种类不用）。 */
  readonly #m: number;
  /** 这一列在这一段里写过没有（门、「哪一列写过」的账只走一次）。 */
  #gated = false;
  /** 走哪一条写的路：0 还没写，1 逐格，2 整列。 */
  #path = 0;
  /** 整列那一条：上一次比完（或者开头）时整个数组的样子。 */
  #snap: Typed | null = null;
  /** 整列那一条：交出去过的数组（开发检查认过期的数组里写没写）。 */
  #handed: Typed[] = [];
  /** 账（当前这一段里这一列的那一本）和它的号（#ep = 取的时候是第几次表那一级的改动；对不上 = 重新取）。 */
  #ep = -1;
  #b0!: CellBook;
  #s0!: Int32Array;
  #i0 = 0;
  #alive!: Uint8Array;
  #ref: BoundReferrers | undefined | null = null;
  constructor(s: OpenArraysImpl, col: Col) {
    this.#s = s; this.#col = col; this.#w = col.w; this.#kind = checkKindOf(col.spec); this.#m = col.spec.names?.length ?? 0;
  }
  get spec(): ColumnSpec { return this.#col.spec; }
  get width(): number { return this.#w; }
  get data(): ReadonlyNumbers { this.#s._check("data"); return this.#col.data; }
  #where(): string { return `arrays ${this.#s._a.name}.${this.#col.tab.name}.${this.#col.spec.name}`; }
  /** @internal */ get _tab(): Tab { return this.#col.tab; }
  /** 头一次写、或者表那一级动过之后：过门（只头一次）、取账和号。 */
  #prepare(): void {
    this.#passWrite();
    this.#books();
  }
  #passWrite(): void {
    const s = this.#s, col = this.#col, a = s._a;
    if (this.#gated) return;
    a._wp.beforeWrite(a, s._pass, col.site, `${this.#where()} write (open command)`);
    a._noteCur(col.tab.name, "col", col.spec.name);
    this.#gated = true;
  }
  #books(): void {
    const s = this.#s, col = this.#col, a = s._a;
    const b0 = a._openBook(col);
    this.#b0 = b0; this.#s0 = b0.stampsNow(); this.#i0 = b0.id;
    this.#alive = col.tab._alive;
    this.#ep = s._epoch;
  }
  /** 这一行要写了：账里没记过的先记下旧值（#prepare 过了）。 */
  #note(r: number, d: Typed): void {
    if (this.#s0[r] !== this.#i0) { this.#s0[r] = this.#i0; this.#b0.push(r, d, this.#w); }
  }
  /** 行活着吗（#prepare 过了：#alive 是表现在的那一条）。 */
  #row(r: number, what: string): void {
    if (this.#alive[r] !== 1) throw new Error(`${this.#where()} ${what}: row ${r} is not alive`);
  }
  /** 写之前：一段还开着、这一列走的是逐格那一条、表那一级没动过（动过 = 重新取）。 */
  #ready(what: string): void {
    if (!this.#s._live) this.#s._check(what);
    if (this.#path !== 1) {
      if (this.#path === 2) throw new Error(`${this.#where()} ${what}: this column was opened for whole-column writing in this open command (one column takes one way of writing)`);
      this.#path = 1;
    }
    if (this.#ep !== this.#s._epoch) this.#prepare();
  }
  writable(): Float64Array | Int32Array | Uint8Array {
    this.#s._check("writable");
    if (this.#path === 1) throw new Error(`${this.#where()} writable: this column was already written cell by cell in this open command (one column takes one way of writing)`);
    if (this.#path === 0) {
      this.#passWrite();
      this.#path = 2;
      this.#snap = this.#col.data.slice();
      this.#s._whole.add(this);
    }
    const d = this.#col.data;
    if (this.#s._a._devChecks && this.#handed[this.#handed.length - 1] !== d) this.#handed.push(d);
    return d;
  }
  /** @internal 整列那一条：和抄的那一份比，变了的格先全部查，过了照抄的值记进账、抄的那一份跟上现在的样子。查不过 = 抛，什么都没记（放回去归叫的人）。 */
  _flush(): void {
    const col = this.#col, d = col.data, snap = this.#snap!, w = this.#w, k = this.#kind, m = this.#m, alive = col.tab._alive;
    if (this.#s._a._devChecks) this.#checkHanded();
    const n = Math.min(d.length, snap.length) / w;
    let rows = new Int32Array(64), c = 0;
    for (let r = 0; r < n; r++) {
      const o = r * w;
      let changed = false;
      for (let j = 0; j < w; j++) if (!sameBits(snap[o + j], d[o + j])) { changed = true; break; }
      if (!changed) continue;
      if (alive[r] !== 1) throw new Error(`${this.#where()} (whole-column write): row ${r} is not alive but its cells changed`);
      for (let j = 0; j < w; j++) { const y = d[o + j]; if (k === C_FINITE ? y - y !== 0 : !cellOk(k, y, m)) this.#bad(y, `(whole-column write) row ${r}`); }
      if (c === rows.length) { const g = new Int32Array(c * 2); g.set(rows); rows = g; }
      rows[c++] = r;
    }
    if (!c) return;
    this.#books();
    const a = this.#s._a;
    for (let i = 0; i < c; i++) {
      const r = rows[i];
      this.#note(r, snap);
      for (let j = 0, o = r * w; j < w; j++) snap[o + j] = d[o + j];
      if (col.rev) a._sync(col, r);
    }
  }
  /** @internal 整列那一条：没进账的格照抄的那一份放回去（这一段要整个退回；退回只认账）。 */
  _restore(): void {
    const col = this.#col, d = col.data, snap = this.#snap!, w = this.#w, a = this.#s._a;
    const n = Math.min(d.length, snap.length);
    for (let i = 0; i < n; i++) {
      const x = snap[i];
      if (!sameBits(x, d[i])) { d[i] = x; if (col.rev) a._sync(col, (i / w) | 0); }
    }
  }
  /** @internal 表那一级动完了：重新抄（容量可能长了、新行有了默认值）。 */
  _resnap(): void { this.#snap = this.#col.data.slice(); }
  /** @internal 是不是这一列。 */
  _isCol(col: Col): boolean { return this.#col === col; }
  /** @internal 一段关了（比完或者放回去之后）：抄的那一份和数组逐位一样，换成这一列的数组；交出去过的数组作废，开发检查开着时填毒值。
   *  之后留着的数组再写，写的是废掉的那一块，真相不受影响。读的约定跟着：读出来的整列也只保到这一列下一次被整列写。 */
  _swap(): void {
    const col = this.#col, snap = this.#snap, old = col.data;
    this.#snap = null;
    if (!snap || snap.length !== old.length) return;
    this.#s._a._dropViews(col.tab);
    col.data = snap;
    if (this.#s._a._devChecks) { old.fill(poisonOf(col.spec)); for (const h of this.#handed) if (h !== old) h.fill(poisonOf(col.spec)); }
    this.#handed = [];
  }
  /** 开发检查：交出去过、已经过期的数组每格都还是毒值（不是 = 有人往过期的数组里写了，那些写丢了）。 */
  #checkHanded(): void {
    const d = this.#col.data, p = poisonOf(this.#col.spec);
    for (const h of this.#handed) {
      if (h === d) continue;
      for (let i = 0; i < h.length; i++) { const x = h[i]; if (x !== p && (x === x || p === p)) throw new Error(`${this.#where()} (whole-column write): a writable array handed out before the column grew was written after it went stale (those writes are lost; take writable() again after adding rows or reserving)`); }
    }
    this.#handed = this.#handed.filter((h) => h === d);
  }
  #bad(x: unknown, what: string): never {
    const why = this.#kind === C_ENUM ? `is not one of its ${this.#m} enum values` : `does not go into a ${this.#col.spec.type} column`;
    throw new Error(`${this.#where()} ${what}: ${show(x as never)} ${why}`);
  }
  set(row: number, value: number, part = 0): void {
    this.#ready("set");
    this.#row(row, "set");
    if (part !== 0 && !(Number.isInteger(part) && part > 0 && part < this.#w)) throw new Error(`${this.#where()} set: part ${part} is not 0..${this.#w - 1}`);
    if (this.#kind === C_FINITE ? value - value !== 0 : !cellOk(this.#kind, value, this.#m)) this.#bad(value, "set");
    const col = this.#col, d = col.data;
    this.#note(row, d);
    d[row * this.#w + part] = value;
    if (col.rev) this.#s._a._sync(col, row);
  }
  setRow(row: number, values: ArrayLike<number>, offset = 0): void {
    this.#ready("setRow");
    this.#row(row, "setRow");
    const w = this.#w, k = this.#kind;
    if (!(offset >= 0 && (offset | 0) === offset && offset + w <= values.length)) throw new Error(`${this.#where()} setRow: ${values.length} values from offset ${offset} do not hold a row of ${w}`);
    if (k === C_FINITE) { for (let j = 0; j < w; j++) { const x = values[offset + j]; if (x - x !== 0) this.#bad(x, "setRow"); } }
    else for (let j = 0; j < w; j++) if (!cellOk(k, values[offset + j], this.#m)) this.#bad(values[offset + j], "setRow");
    const col = this.#col, d = col.data;
    this.#note(row, d);
    for (let j = 0, o = row * w; j < w; j++) d[o + j] = values[offset + j];
    if (col.rev) this.#s._a._sync(col, row);
  }
  setMany(rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this.#ready("setMany");
    const w = this.#w, k = this.#kind, m = this.#m, n = rows.length;
    if (values.length !== n * w) throw new Error(`${this.#where()} setMany: ${values.length} values, expected ${n * w}`);
    for (let i = 0; i < n; i++) this.#row(rows[i], "setMany");
    for (let i = 0; i < n * w; i++) if (!cellOk(k, values[i], m)) this.#bad(values[i], "setMany");
    if (!n) return;
    const col = this.#col, a = this.#s._a, d = col.data;
    for (let i = 0; i < n; i++) {
      const r = rows[i];
      this.#note(r, d);
      for (let j = 0, o = r * w, p = i * w; j < w; j++) d[o + j] = values[p + j];
      if (col.rev) a._sync(col, r);
    }
  }
  /** @internal 这一列走的是整列那一条（反查要到比完才对）。 */
  get _whole(): boolean { return this.#path === 2; }
  get referrers(): BoundReferrers | undefined {
    this.#s._check("referrers");
    if (this.#path === 2) throw new Error(`${this.#where()} referrers: this column is being written whole in this open command (its reverse lookup is stale until the command closes)`);
    if (this.#ref === null) this.#ref = this.#col.to === null ? undefined : new BoundReferrersImpl(this.#s, this.#col, this);
    return this.#ref;
  }
}

class BoundReferrersImpl implements BoundReferrers {
  readonly #s: OpenArraysImpl;
  readonly #col: Col;
  readonly #w: number;
  /** first() 那一下的反查（走一串的当中不换）。 */
  #rv: Rev | null = null;
  readonly #owner: OpenColumnImpl;
  constructor(s: OpenArraysImpl, col: Col, owner: OpenColumnImpl) { this.#s = s; this.#col = col; this.#w = col.w; this.#owner = owner; }
  first(targetRow: number): number {
    if (!this.#s._live) this.#s._check("referrers.first");
    if (this.#owner._whole) throw new Error(`arrays ${this.#s._a.name}.${this.#col.tab.name}.${this.#col.spec.name} referrers: this column is being written whole in this open command (its reverse lookup is stale until the command closes)`);
    const rv = (this.#rv = this.#s._a._revFor(this.#col));
    return targetRow >= 0 && targetRow < rv.head.length ? rv.head[targetRow] | 0 : 0;
  }
  next(cursor: number): number { return this.#rv!.next[cursor - 1]; }
  row(cursor: number): number { return ((cursor - 1) / this.#w) | 0; }
  part(cursor: number): number { return (cursor - 1) % this.#w; }
}
