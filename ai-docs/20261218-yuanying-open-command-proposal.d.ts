// ai-docs/20261218-yuanying-open-command-proposal.d.ts —— 元婴返工工单第 2 刀的产出：「开着的命令」和把手的提案接口（不是程序，不进编译）。
// created 2026-12-18 by Claude Fable 5.2。依据 = ai-docs/20261218-yuanying-rework-workorder.md 第八到十一节。
// 名字全是工作叫法：出门的名字照用语规范、由 user 定。口的样子（名字、参数）施工时要改 = 回来报，照元婴的规矩。
// 现状的接口：src/document-model/undo/gestures.ts 的 Gesture.run、src/document-model/asset-workpiece 的 AssetWriter、src/document-model/undo/arrays.ts 的 ArrayTable。

/** ① 元婴的手势上多一种跑法：跑一段递进来的程序。别的和照名字跑一条命令（run）一模一样——
 *  跑完过「每条命令之后的门」（查规矩）、立一个记号；抛了 = 回到跑之前、原样往外抛；跑的当中这一步被关了、记号数变了 = 越权。
 *  元婴不知道这段程序是谁的、叫什么。程序交回 Promise = 抛（开和关在同一次同步的调用里）。跑的当中再叫 run / runOpen = 抛（不套）。 */
interface Gesture {
  runOpen<T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T;
}

/** ② 把手：只绑着开的时候点名的那几样东西的表。program 返回（或者抛）之后，它和从它拿到的每样东西都失效，再用 = 抛。
 *  没有：加删 asset、写 property、写 blob、写表的说明。那些照旧走文件模型 API 的命令，在开着的命令外面叫。 */
interface OpenTables {
  /** 这样东西的这张表；没有 = undefined。asset 不在点名的里面 = 抛。 */
  table(asset: Guid, domain: string): OpenTable | undefined;
  addTable(asset: Guid, domain: string, columns: readonly ColumnSpec[]): OpenTable;
}

interface OpenTable {
  /** 行数的上界（最大的活行 + 1）；这一条命令里删掉的行号还占着。 */
  readonly end: number;
  alive(row: number): boolean;
  /** 这张表现在挂着的列的声明（和读的面上那张表的 columns() 同一份）。第 2 刀漏了，第 10 刀加的（2026-12-18，Claude Opus 5.5；user 12-18 批）。 */
  columns(): readonly ColumnSpec[];
  /** 一列的柄。拿一次，之后读写不再查名字。 */
  column(name: string): OpenColumn;
  addColumn(spec: ColumnSpec): OpenColumn;
  /** 加 count 行，交回第一行的号（连着发，不找洞）。没给值的格填这一列声明的 default_value。 */
  addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number;
  removeRows(rows: ArrayLike<number>): void;
  /** 先留够地方：之后再加不超过 extraRows 行，各列的数组不换内存，已经拿到手的 data 不过期。 */
  reserve(extraRows: number): void;
}

interface OpenColumn {
  readonly spec: ColumnSpec;
  /** 一格几个数。 */
  readonly width: number;
  /** 读：现在的整列（end × width 个数）。类型是只读的。加行换了内存之后过期，重新拿（reserve 过就不会换）；这一列被整列写过、这一段关了之后也过期（第 11 刀：关的时候换内存）。 */
  readonly data: ReadonlyNumbers;

  // —— 第一条写的路：逐格记账。写和记是同一个函数：先看这一格记过没有、没记过抄旧值，再写。类型、有限的数、行活不活当场查。 ——
  /** 写一行的一格（宽 1 的列）或者一行的第 part 个数。 */
  set(row: number, value: number, part?: number): void;
  /** 写一行的全部 width 个数，从 values 的 offset 起读。 */
  setRow(row: number, values: ArrayLike<number>, offset?: number): void;
  /** 写一批行（现在的 ArrayTable.set）。 */
  setMany(rows: ArrayLike<number>, values: ArrayLike<number>): void;

  // —— 第二条写的路：整列。说「这一列要整列写」：当场整列抄一份，交回可写的数组，之后原生地写。——
  /** 关的时候元婴拿抄的那一份和现在整列比，比出来变了的格进账，并且补查类型、有限的数、行活不活（不过 = 整条命令不算）。
   *  叫过之后，这一条命令里这一列的 set / setRow / setMany = 抛（一列一条命令里只走一条路）；
   *  是行号列的话，referrers 到关上之前 = 抛（那时反查是旧的；元婴读的面上通用的反查也抛，第 11 刀）。加行换了内存之后过期，重新叫（重新叫不重抄）。
   *  关的时候换内存：交回的数组这一段关了之后作废，留着再写写不进真相（第 11 刀，user 12-18 批）。 */
  writable(): Float64Array | Int32Array | Uint8Array;

  /** 只有行号列有：谁指着 target 表的这一行，只看这一列。不分配、不回调别的列。 */
  readonly referrers: BoundReferrers | undefined;
}

/** 绑在一个行号列上的反查。用法：for (let c = r.first(p); c !== 0; c = r.next(c)) { 行 = r.row(c) }。先后没有意思。 */
interface BoundReferrers {
  first(targetRow: number): number;
  next(cursor: number): number;
  /** 这个游标是这一列的哪一行、那一行的第几个数。 */
  row(cursor: number): number;
  part(cursor: number): number;
}

/** ③ 系统层的命令怎么用：命令的上下文多一个口，转手给 ① 。一条系统层的命令里可以先后开几次，中间照常 ctx.call 别的命令；
 *  program 里面不许 ctx.call、不许读 ctx.derivedData（抛）。 */
interface CommandContext {
  openCommand<T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T;
}
