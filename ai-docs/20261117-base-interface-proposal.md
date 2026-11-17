# 数据层的接口提案（第 2 集刀 0；施工单第四到七节写成 .h）

> created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
> as-of 分支 foundation-1 8431caea / 2026-11-17：**刀 1 开工时照施工单第十二节改过**（统筹对刀 0 那 7 件的裁定；改了哪些见文末「第二版改了什么」）。
> 只写签名和一两句说明，不写实现。这一份是 pin 住的接口：实现中形状变了，回来改这一份（家规 API .h ritual）。
> 每一处为什么这样，见同目录 `20261117-episode2-knife0-answers.md`（「答 N」= 那份的第 N 问，「答 8X」= 第 8 问的 X 条）和施工单第十二节（「定 N」= 第十二节第 N 条）。
> 第二、三节在刀 3 第一段照做出来的样子重写了（照契约第三稿；生成的 .d.ts 抄过来，只留对外的）；落地记录见第八节。edited by Claude Opus 5.5 2026-11-17
> 词（统筹 11-17）：**数据层** = 下面三个库合起来；**块** = 存盘和装载的单位；**工件** = 工作台以外的块合起来（一个文件一个，一条撤销历史，改了就算改过）；**工作台** = 工具、设置、环境的记忆，跟着文件走、自己不算改过、存的时候一起存。

## 〇、三个模块和方向

```
lib/undo-tables    内存里的表、块、令牌（借画画内核）、一步、时间线、计数、自检   ── 只 import 画画内核的 workpiece.ts / undo-stack.ts / hosted-steps.ts
lib/binary-layout  zip、safetensors 的字节                                       ── 什么都不 import；压缩、解压由调的人递进来
lib/file-format    契约：有哪些表、工程文件 ⇄ 块                                       ── 只 import lib/undo-tables、lib/binary-layout（都经 index.ts）
```

- 守卫（`test/undo-tables-guard.test.ts`、`test/file-format-guard.test.ts`）：
  - `lib/` 不 import `src/`，例外只有上面那三个文件。那份拷贝不许改。
  - lib/undo-tables 和 lib/binary-layout 互相不 import。
  - lib/file-format 不被 lib/undo-tables、lib/binary-layout import。
  - lib/binary-layout、lib/file-format 不 import 包（`node:` 也不行）；lib/binary-layout 里没有手写的解压。
  - 声明里指着别的表的列只许指同一块里的表；跨块一律用 GUID。
- 仓的 `tsconfig.json` 的 include 加 `lib/**/*.ts`。测试照旧放 `test/`，登记在 `test/run.mjs`。
- 代码只写 Node 能直接擦掉类型的写法（不用构造函数参数属性、enum、namespace），和仓里别的代码一样。

## 一、lib/undo-tables

### 1.1 声明

```ts
/** 列的类型，照契约。guid / text / ints 每行一个；其余每行 width 个数。 */
export type ColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints";

export interface ColumnDecl {
  /** 列名 = 文件里的数组名（下划线写法）。在一张表里不重复；guid、absent 是 GUID 表自带的，不许再声明。 */
  readonly name: string;
  readonly type: ColumnType;
  /** 每行几个数（f64 / i32 / u8）；不写 = 1。 */
  readonly width?: number;
  /** 能不能没有。能的，内存里另有一列「有没有」，文件里是 <名字>.has；没有的那一行值是 0。 */
  readonly optional?: boolean;
  /** 指着同一块里的哪张表（行号）。只许 i32、width 1。被指着的那张表每行记「被几处指着」（定 1）。 */
  readonly ref?: string;
  /** 一格是多少，写成「数 空格 单位」，如 "1e-6 m"。写进文件的 unit.<名字>。 */
  readonly unit?: string;
  /** 加行、加列时调用方没给就填它。不写 = 0 / 假 / 空字符串 / 空串 / 没有。 */
  readonly fill?: number | string | null;
  /** 只给 f64：文件里写成 32 位整数（内存里放的是整数格数）。存盘时有不是整数的、超出范围的，明说存不了，点名哪一列哪一行（定 5）。 */
  readonly fileAs?: "i32";
  /** 上层的东西（并成规则等），数据层只存不看。 */
  readonly meta?: Readonly<Record<string, unknown>>;
}

export interface TableDecl {
  /** 表名，在一块里不重复。 */
  readonly name: string;
  /** 行有没有 GUID。有 → 自动带 guid 列和 absent 列（占位的行）。 */
  readonly guid: boolean;
  readonly columns: readonly ColumnDecl[];
}

/** 声明不合 → 抛，说清是哪一列哪一条（类型和 width 不配、ref 不是 i32 width 1、fileAs 用在不是 f64 的列上……）。 */
export function checkTableDecl(t: TableDecl): void;
```

### 1.2 读：整列的只读视图

```ts
/** 只读的一串数：只有下标读和长度。没有 set / fill / copyWithin，也没有下标赋值（答 4 第 2 层）。 */
export interface Numbers { readonly length: number; readonly [i: number]: number }

export type Guid = string;   // 小写、带横线的 36 个字

export interface Table {
  readonly decl: TableDecl;
  readonly block: Block;
  /** 用过的最高行号 + 1。行号 < end；中间可能有空位。 */
  readonly end: number;
  /** 活着的行数。 */
  readonly count: number;
  alive(row: number): boolean;
  /** 整列，行号 × width + 分量。0 拷贝，长度 ≥ end × width（后面可能有没用的容量）。空位那几格的值没有意义。 */
  col(name: string): Numbers;
  /** optional 列的「有没有」（0 / 1）。 */
  has(name: string): Numbers;
  text(name: string, row: number): string;
  ints(name: string, row: number): readonly number[];
  guid(row: number): Guid;
  hasColumn(name: string): boolean;
  readonly columns: readonly ColumnDecl[];
  /** 这一行现在被几处指着（活着的行上、有值的 ref 格才算）。派生的：跟着表的写走，全丢掉从头数一遍必须一样（定 1）。 */
  refCount(row: number): number;

  // —— 计数（刀 2；只增，只在内存里；2.12）——
  readonly version: number;
  columnVersion(name: string): number;
}
```

### 1.3 写：都要带着一步（令牌）

```ts
/** 一格的值：数 / 一小串数（width > 1 或 ints）/ 文字 / GUID / null（optional 的「没有」）。 */
export type CellValue = number | readonly number[] | string | null;

export interface Table {
  /** 加一行，取最靠前的空位。values 里没给的列填 fill；给了不认识的列名 = 当场抛、表没动。GUID 表必须给 guid。返回行号。 */
  addRow(step: Step, values?: Readonly<Record<string, CellValue>>): number;
  /**
   * 删一行：只把「活着」写成 0，别的值留在原地。删的时候还被指着可以，但这一步落定时它必须没人指着（定 1，见 1.4 commit）。
   * 删掉的行身上指出去的引用不再算数（被它指着的那几行的数跟着减）。
   */
  deleteRow(step: Step, row: number): void;
  /**
   * 改一格。当场查：行活着、类型对、范围对（i32 不越界、u8 0–255、bool 只 0 / 1）、不是 NaN、
   * 文字没有落单的代理项、ref 指着同一块里那张表活着的行。不合 = 抛，表没动。
   */
  set(step: Step, name: string, row: number, value: CellValue): void;
  /** 一次交一批值（整数的列走这条，定 5）：先把每一格都查完，全合才写；有一格不合 = 抛，表没动。 */
  setMany(step: Step, name: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /**
   * 成批改，只给 f64 列（定 5）：先声明行，表把旧值扣下（重复的行只扣一次；有删掉的行 = 当场抛、表没动），交出可直接写的视图。
   * 不是数的值：在发布时查碰过的格（O(碰过的格)），不是当场。
   */
  touch(step: Step, name: string, rows: ArrayLike<number>): TouchView;
  /** 加一列：每行填 fill。同名 = 当场抛。 */
  addColumn(step: Step, decl: ColumnDecl): void;
  /** 删一列：整列交给记录（不拷）。不存在 = 当场抛。是 ref 列的话，被它指着的那几行的数跟着减。 */
  removeColumn(step: Step, name: string): void;
}

/** 成批改的视图（答 4 第 3 层）。这一段结束（退回、落定、取消、这张表长大、加列、删列）之后失效。一帧只拿一次。 */
export interface TouchView {
  /** 声明的行，去过重。 */
  readonly rows: Int32Array;
  readonly width: number;
  /** 可以直接写的整列数组，只许写 rows 里的行。失效之后取它 = 抛。 */
  readonly data: Float64Array;
  readonly valid: boolean;
}
```

### 1.4 一步

```ts
/** 指令的描述：给复现和脚本用，不是真相（施工单第六节）。参数要能写成 JSON。 */
export interface Command { readonly name: string; readonly args?: unknown }

export interface Step<H = unknown> {
  /** open = 能写；refused = 落定被拒、只剩取消；closed = 落定或取消过了。 */
  readonly state: "open" | "refused" | "closed";
  readonly command: Command;
  readonly hostBefore: H | undefined;
  /** 一步里的又一条指令（描述；一个用户动作跑了好几个动词时用）。 */
  note(command: Command): void;
  /** 退回这一步开始时的样子，令牌还开着（拖动的每一帧）。走的是同一条写的路：计数往前走、听表的听得到。 */
  rewind(): Changes;
  /**
   * 落定，进时间线。先查：这一步删掉的每一行没人指着（定 1）；经成批改写的格不是 NaN。
   * 查不过 = 抛 CommitRefusedError（点名哪张表哪一行），这一步变成 refused：表原样不动，上层只能取消。
   * 写了表，或者 counts（上层明说这一步算数，比如选区变了）→ 进栈；两样都没有 → 不进栈（定 3，第 16 条）。
   */
  commit(opts?: { hostAfter?: H; counts?: boolean; label?: string }): Changes;
  /** 取消：退回去，不留痕迹，令牌关掉。 */
  cancel(): Changes;
}

export class CommitRefusedError extends Error {
  readonly problems: readonly { readonly table: string; readonly row: number; readonly why: "still-referenced" | "nan"; readonly column?: string }[];
}

/** 一次发布（落定 / 取消 / 退回 / 撤销 / 重做）动了什么（刀 2）。给一点点跟着维护的索引用；第 23 条拿它和逐格比的对。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly blocksAdded: readonly Block[];
  readonly blocksRemoved: readonly Block[];
}
export interface TableChanges {
  readonly rows: Int32Array;
  readonly added: Int32Array;
  readonly removed: Int32Array;
  readonly columns: readonly string[];
  readonly columnsAdded: readonly string[];
  readonly columnsRemoved: readonly string[];
}
```

**计数加一的时机**（刀 2）：
- set、setMany、addRow、deleteRow、加列、删列：写的那一刻。
- touch：拿视图的那一刻加一次，之后对 `data` 的写不再加，所以一帧一次 touch。
- 退回、取消、撤销、重做：写回的那一刻照样加（只增，第 22 条）。

### 1.5 块和文件（Doc）

```ts
/** 块 = 存盘和装载的单位（施工单第六节）。两种：一组表（一份几何、场景、工作台）；一份字节（一张画、一张原图，定 6）。 */
export interface Block {
  /** 场景、工作台用固定的名字；一份几何、一张画用它的 GUID。 */
  readonly id: string;
  /** 上层的分类（"scene" / "mesh" / "brep" / "texture" / "workbench" …），数据层只认 workbench 这一个（定 3）。 */
  readonly kind: string;
  /** 一组表的块才有；一份字节的是空的。 */
  readonly tables: ReadonlyMap<string, Table>;
  /** 一份字节的块：现在的字节（不许改它；换要走 replaceBytes）。一组表的是 null。 */
  readonly bytes: Uint8Array | null;
  /** 里面任何真相变了就加一（刀 2）。存盘时「只重写变了的块」看它。 */
  readonly version: number;
}

export interface DocOptions {
  /** 撤销记录的配额（字节；刀 2）。三维现在 128 MB。 */
  readonly quotaBytes?: number;
  /** 开发和测试：每次发布做影子比对（答 4 第 4 层）。正式运行关。 */
  readonly devChecks: boolean;
  /** 撤销、重做翻回去也失败 = 状态不可信（照三维栈的规矩；刀 2）。不给 = 直接抛。 */
  readonly onUnrecoverable?: (e: unknown) => void;
  /** 只给测试用的出错口子（第 18 条；刀 2）。正式运行永远不给。 */
  readonly testFault?: (where: { kind: "undo" | "redo"; table: string; nth: number }) => void;
}

export class Doc<H = unknown> {
  constructor(opts: DocOptions);

  readonly blocks: ReadonlyMap<string, Block>;
  block(id: string): Block | undefined;
  /** 加一块：一组表（比如新建一棵树），走令牌、能撤销。 */
  addBlock(step: Step<H>, id: string, kind: string, tables: readonly TableDecl[]): Block;
  /** 加一块：一份字节（一张画、一份几何的块）。 */
  addBytesBlock(step: Step<H>, id: string, kind: string, bytes: Uint8Array): Block;
  /** 换掉一份字节：是一步，换上来的是一个新的块对象，记录里留着旧的那一个（第 48 条）。数据层不拷，交进来的字节以后不许再改。 */
  setBytes(step: Step<H>, id: string, bytes: Uint8Array): void;
  /** 删一块：整份交给记录（不拷）。 */
  removeBlock(step: Step<H>, id: string): void;
  /** 装载一块表（刀 3）：从现成的数组直接建，不是一步，不进撤销栈、不算改过；建完跑一遍自检，不过 = LoadRejectedError，什么都没装。 */
  loadBlock(id: string, kind: string, decls: readonly TableDecl[], data: ReadonlyMap<string, LoadTable>): Block;
  /** 装载只有一份字节的块：同上。 */
  loadBytesBlock(id: string, kind: string, bytes: Uint8Array): Block;

  /** 拿令牌。同一个文件同时只有一步开着（第二步 = 当场抛）。写门不让（修改锁）= WriteRefusedError（借内核的）。 */
  begin(command: Command, host?: H): Step<H>;
  readonly openStep: Step<H> | null;
  /** 写门：照画画内核，按指令名问（以后修改锁接这里）。 */
  writeGate: ((commandName: string) => string | null) | null;

  readonly timeline: Timeline<H>;

  /** 整个文件的计数：只增（刀 2）。 */
  readonly version: number;
  /** 内容号（定 3）：只有碰过工件（工作台以外的块）的步才换；撤销、重做回到哪一步就是那一步的内容号。 */
  readonly contentId: number;
  /** 改过了 = 现在的内容号 ≠ 存盘时记下的内容号。 */
  isDirty(): boolean;
  /** 存盘之后调：记下现在的内容号。 */
  markSaved(): void;

  /** 每次发布都发（刀 2）。 */
  onChanges(cb: (c: Changes) => void): () => void;

  /** 完整自检（开发和测试用；正式运行不在热路径上调）。 */
  selfCheck(): readonly Issue[];

  /** 规模和第 9 条用：现在记账的日志缓冲区占多少字节（不是进程内存）。 */
  debugLogBytes(): number;
}

/** 自检报的一条。code 是固定的英文短名，攻击清单按它预期。 */
export interface Issue {
  readonly code: "dangling-ref" | "ref-count" | "dup-guid" | "nan" | "range" | "has-but-value" | "absent-but-value" | "bad-text" | "free-set" | "column-length";
  readonly table: string;
  readonly row?: number;
  readonly column?: string;
  readonly detail: string;
}
```

自检查的东西：
- 每列的长度对得上；值在类型的范围里；
- 「有没有」是 0 的格值是 0；占位的行别的格是缺省值；
- 没有 NaN；文字没有落单的代理项；
- GUID 不重复；
- ref 列指着同一块里那张表活着的行；
- 「被几处指着」和从头数一遍的一样；
- 空位的集合和「活着」那一列对得上。

影子比对（开发模式，答 4 第 4 层）不归自检，在每次发布和每次开新的一步时做，抓到就当场抛。

### 1.6 时间线（撤销栈；栈的那一头照三维，答 2；刀 2）

```ts
export interface TimelineStep<H> {
  /** 单调、永不复用。 */
  readonly id: number;
  readonly label: string | undefined;
  readonly commands: readonly Command[];
  readonly hostBefore: H | undefined;
  readonly hostAfter: H | undefined;
  /** 碰没碰工件（工作台以外的块；内容号看它）。 */
  readonly touchesDoc: boolean;
}

/** 撤销、重做没做成：refused = 先问时就说不能；rolled-back = 翻了一半抛了、已经翻回去。状态和游标都没动。 */
export class StepFlipError extends Error {
  readonly reason: "refused" | "rolled-back";
  readonly untrusted: readonly string[];
}

export interface Timeline<H> {
  /** 有一步开着 = 当场抛，什么都没动。 */
  undo(): { step: TimelineStep<H>; host: H | undefined; changes: Changes } | null;
  redo(): { step: TimelineStep<H>; host: H | undefined; changes: Changes } | null;
  canUndo(): boolean;
  canRedo(): boolean;
  peek(dir: "undo" | "redo"): TimelineStep<H> | undefined;
  /** 能撤的步数、被配额丢掉的步数（「撤到头了，更早的 N 步超过配额」）。 */
  readonly depth: number;
  readonly evictedSteps: number;
  usageBytes(): number;

  // —— 第 6 集画接回时用；第 2 集只留签名 ——
  /** 登记一种成分（照三维 UndoComponent：名字、自反交换、字节、先问、作废、摘掉）。重名 = 当场抛。 */
  registerComponent(c: TimelineComponent): void;
  /** 一步只有成分的记录（画一笔）。 */
  commitRecords(label: string, records: readonly { kind: string; data: unknown }[], host?: H): void;
  /** 摘掉某种成分的一批记录（这张画以前的步作废）。 */
  dropRecords(kind: string, pred: (data: unknown) => boolean): number;
}

export interface TimelineComponent<R = unknown> {
  readonly kind: string;
  swap(record: R): R;
  bytes(record: R): number;
  readonly volatileBytes?: boolean;
  dispose?(record: R): void;
  check?(records: readonly R[], dir: "undo" | "redo"): string | null;
  untrusted?(record: R, cause: unknown): string;
  forget?(record: R): void;
}
```

**和画画内核怎么接**（答 1）：
- `Doc` 里面有一个画画内核 `Workpiece` 的子类，只注册一个组件，表的全部记账都在这个组件里。
- 这个 `Workpiece` 的步交给内核的 `HostedSteps`；时间线实现内核的 `StepHost`，收下这些步，撤销、重做时调 `HostedSteps.flip`。
- 退回做在组件里，内核的令牌一直开着。
- 以后画的 `Workpiece` 走同一条 `HostedSteps` → 时间线的路。
- 刀 1 的时间线只有「收下、按顺序撤销、重做」那一点（攻击清单的跑法要用）；配额、整步事务两段、host、内容号是刀 2。

## 二、lib/binary-layout

```ts
/** 递进来的压缩和解压（都是 raw deflate）。Node 上的实现在 tools/convert-legacy/node-zip-codec.ts；浏览器以后递自己的。 */
export interface ZipCodec {
  /** 同样的输入要给同样的字节（「同样的内容写出同样的字节」靠它）。 */
  deflateRaw(data: Uint8Array): Uint8Array;
  /** size = zip 目录里写的解开后的大小；解出来多了少了，这一层会再核。 */
  inflateRaw(src: Uint8Array, size: number): Uint8Array;
  /** 只要开头 want 个字节，解到够了就停（读一块的目录只要头；第 70 条）。read = 为此读了多少个压过的字节。 */
  inflateRawPrefix(src: Uint8Array, want: number): { readonly data: Uint8Array; readonly read: number };
}

// zip：确定性（时间 1980-01-01、标志 0x0800、没有 extra、不用 zip64），照转换工具的写法。
export interface ZipRaw { readonly method: 0 | 8; readonly crc32: number; readonly size: number; readonly compressed: Uint8Array }
export type ZipEntryIn = { readonly path: string; readonly data: Uint8Array; readonly store: boolean } | { readonly path: string; readonly raw: ZipRaw };
/** 把一份字节做成压好的条目（存盘时算一次，留着下次原样用）。 */
export function packEntry(data: Uint8Array, store: boolean, codec: ZipCodec): ZipRaw;
/** 条目的先后照给的先后。同一个路径两次 = 抛。 */
export function writeZip(entries: readonly ZipEntryIn[], codec: ZipCodec): Uint8Array;

export interface ZipEntryInfo { readonly path: string; readonly method: 0 | 8; readonly crc32: number; readonly size: number; readonly compressedSize: number; readonly dataAt: number }
export interface ZipReadStats { directoryBytes: number; compressedRead: number; inflated: number; rawCopied: number }
/** 只认上面那种写法写得出来的形状（没有注释、zip64、加密）。打开只读中央目录。 */
export class ZipFile {
  constructor(bytes: Uint8Array, codec: ZipCodec);
  readonly stats: ZipReadStats;
  entries(): readonly ZipEntryInfo[];
  has(path: string): boolean;
  info(path: string): ZipEntryInfo;
  /** 压好的那一段原样（存盘时抄过去）。不解开、不核 CRC。 */
  raw(path: string): ZipRaw;
  /** 整个解开，核 CRC。 */
  read(path: string): Uint8Array;
  /** 只要开头 n 个字节，解到够了就停，不核 CRC。 */
  readPrefix(path: string, n: number): Uint8Array;
}

// safetensors：数组的先后照官方库（宽的在前，同宽按名字）。
export type Dtype = "F64" | "I32" | "U8" | "BOOL";
export interface Tensor { readonly dtype: Dtype; readonly shape: readonly number[]; readonly data: Float64Array | Int32Array | Uint8Array }
export interface ArrayInfo { readonly name: string; readonly dtype: string; readonly shape: readonly number[]; readonly begin: number; readonly end: number }
export interface SafeHeader { readonly headerBytes: number; readonly arrays: ReadonlyMap<string, ArrayInfo>; readonly meta: Readonly<Record<string, string>> }
export function writeSafetensors(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array;
/** 给开头 8 个字节就知道头一共多长。 */
export function headerSize(first8: Uint8Array): number;
/** bytes 至少到头的结尾；totalSize = 整个文件多长（核数据段正好用完）。 */
export function parseHeader(bytes: Uint8Array, totalSize: number): SafeHeader;
/** 取一个数组（拷一份，对齐）。bytes 要到这个数组的结尾。 */
export function tensorAt(bytes: Uint8Array, h: SafeHeader, name: string): Tensor;
export function readSafetensors(bytes: Uint8Array): { readonly header: SafeHeader; readonly tensors: ReadonlyMap<string, Tensor> };
```

## 三、lib/file-format（照契约第三稿；刀 3 第一段，第二段甲改过——改了的地方见第九节）

```ts
// ── 声明（decls.ts）──
export const CONTRACT = 3;
/** 契约第二节的约定：写进清单，读的时候逐条比（第 64 条）。 */
export const CONVENTIONS: Readonly<Record<string, string>>;
export const ENTITY_TABLE: TableDecl;                 // guid + absent
export const COMPONENT_TABLES: readonly TableDecl[];  // 契约第四节的组件，一个组件一张表，每张有 entity 一列
export const BLOCK_TABLES: readonly TableDecl[];      // 一块（common 或一棵树）的全部表 = 实体 + 组件
export const TREE_COMPONENTS: readonly string[];      // parent position rotation scale use_geometry place_tree in_layer locked hidden
export const RESOURCE_COMPONENTS: readonly string[];  // scene geometry material layer texture uv_layout
export const GEOMETRY_KINDS: readonly ["mesh", "brep"];
export type BlockKind = "common" | "tree" | "geometry" | "texture";
/** 一块（common 或一棵树）里名单用的数组，写在文件最前面（第二段甲）：取名单只解开头。place_tree.tree 是小弟加的（见 9.2）。 */
export const NAMES_FIRST: readonly ["entity.guid", "entity.absent", "place_tree.tree"];

// ── 省掉的数组的说明（omitted.ts；第二段甲）──
/** omitted.<数组> 的值 = JSON {"dtype","row_shape","value"}：类型、去掉行那一维之后的形状、那个值的文字（−0 写 "-0"）。 */
export interface Omitted { readonly dtype: Dtype; readonly rowShape: readonly number[]; readonly value: number }
export function omittedText(o: Omitted): string;
export function parseOmitted(text: string, what: string): Omitted;   // 不合 = 抛
export function fillOmitted(o: Omitted, rows: number): Tensor;       // 铺成 [rows, ...rowShape]

// ── 一块的编解码（block-codec.ts）──
/** 内存里的一块 → .safetensors 的字节。排紧、本块里的引用跟着改；没人指着的占位行不写；零行的表不写；全是缺省值的列省掉（说明里留 omitted.<数组>）。只读，不改表。 */
export function encodeTablesBlock(b: Block, opts: { readonly what: string }): Uint8Array;
/** .safetensors 的字节 → 每张表的数组（交给 Doc.loadBlock）。结构不对 = BlockFormatError；不认识的数组和说明进 ignored。 */
export function decodeTablesBlock(bytes: Uint8Array, what: string): { readonly tables: ReadonlyMap<string, LoadTable>; readonly ignored: readonly string[] };
export class BlockFormatError extends Error {}
/** 只看头：这一块里不认识的数组（名字）和说明（meta:<键>）。没装的树存盘时用它决定要不要重新编码（第二十节第 2 条）。 */
export function ignoredInHeader(h: SafeHeader): string[];
/** 几何的块：名单（每个 <表>.guid）排最前、别的照官方库的先后。造几何的块的人用它写（测试的 meshPackage 就是）。 */
export function encodeGeometryBlock(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array;
export function geometryNamesFirst(names: Iterable<string>): string[];

// ── 自检（check.ts / geometry-check.ts）──
export interface ContractIssue {
  readonly code: "absent-with-components" | "duplicate-component" | "two-resources" | "resource-outside-common" | "resource-with-placement"
    | "tree-component-in-common" | "geometry-and-tree" | "target-kind" | "on-geometry-only" | "no-parent" | "parent-target" | "parent-cycle"
    | "tree-cycle" | "rotation-angle" | "rotation-axis" | "rotation-180-sign" | "scale-zero" | "scale-negative" | "position-not-integer"
    | "geometry-kind" | "file-path" | "block-missing" | "block-without-resource" | "duplicate-guid" | "geometry-structure" | "loaded-mismatch";
  readonly block: string;     // common 或块的 GUID
  readonly entity?: string;   // 实体的 GUID；整块的事没有
  readonly detail: string;
}
/** 一块（common 或一棵树）的契约自检。断的引用不是问题（第 57 条）。 */
export function checkBlock(v: BlockView, ctx: BlockCheckContext): ContractIssue[];
/** 一份几何的块的结构自检：纯函数（第十九节第 1 条）。名字里的 Package 第二段乙再换。 */
export function checkGeometryPackage(bytes: Uint8Array): { readonly array: string; readonly detail: string }[];
/** 工程文件里条目的路径哪里不合（小弟定的写法，见 8.3）。合 = null。 */
export function pathProblem(p: string): string | null;
export interface BlockLinks { readonly outgoing: ReadonlySet<string>; readonly places: ReadonlySet<string> }

// ── 一份工程文件（cartridge.ts；类名 Cartridge 第二段乙再换）──
export class FileFormatError extends Error {}
export class BlockMissingError extends FileFormatError { readonly block: string; readonly path: string }   // 第 58、65 条
export class NotLoadedError extends FileFormatError { readonly block: string }                              // 第 67、69 条：没装 ≠ 空的
export class ContractError extends FileFormatError { readonly issues: readonly ContractIssue[] }

export interface CartridgeOptions {
  readonly codec: ZipCodec;          // 压缩、解压由调的人递进来（第十九节第 4 条）
  readonly savedBy: string;
  readonly devChecks?: boolean;      // lib/undo-tables 的影子比对 + 每一步落定 / 撤销 / 重做之后跑契约的自检
  readonly doc?: Omit<DocOptions, "devChecks">;
  readonly mintGuid?: () => string;  // 不给 = crypto.randomUUID
}
export interface BlockInfo { readonly id: string; readonly kind: BlockKind; readonly path: string; readonly loaded: boolean; readonly inFile: boolean }
export interface Directory { readonly block: string; readonly path: string; readonly arrays: readonly { name: string; dtype: string; shape: readonly number[]; bytes: number }[]; readonly meta: Readonly<Record<string, string>> }
export interface UsersAnswer { readonly complete: boolean; readonly users: readonly string[] }   // complete false = 不知道，不是没人用
export interface SaveOptions {
  /** 上层交回来的桌面文件（workbench/…、thumbnail.jpg）：字节 = 原样写进去；null = 明着说删。打开时有的每一个都得在这里（第二十节第 6 条）。 */
  readonly passThrough: ReadonlyMap<string, Uint8Array | null>;
  /** 逃生口（统筹 7a595fc9）：重新编码的块契约自检没过也照样写，毛病放进 SaveResult.issues。上层做「另存一份」用。 */
  readonly writeAnyway?: boolean;
}
export interface SaveResult {
  readonly bytes: Uint8Array;
  readonly stats: { readonly encoded: readonly string[]; readonly reused: readonly string[]; readonly copied: readonly string[] };
  readonly issues: readonly ContractIssue[];   // 只有 writeAnyway 才可能不是空的
}
export interface ReadStats { readonly compressedRead: number; readonly inflated: number; readonly rawCopied: number; readonly directoryBytes: number }

export class Cartridge {
  readonly doc: Doc;
  /** 打开：只读清单和 common（块的名单）。哪一块都不装。契约号不对、约定对不上、common 自检不过 = 抛。 */
  static open(bytes: Uint8Array, opts: CartridgeOptions): Cartridge;
  /** 新的：common 是空的、已经装好。 */
  static create(opts: CartridgeOptions): Cartridge;

  // 目录
  blocks(): BlockInfo[];             // common 在前，然后是每个带 file 的资源
  block(id: string): BlockInfo;
  isLoaded(id: string): boolean;
  ignored(): readonly string[];      // 读的时候没理的：不认识的文件、数组、清单里的键（第 27 条）；存盘时扔掉的不认识的数组也在这里点名（`<路径>:<数组>`）
  passThrough(): Map<string, Uint8Array>;   // workbench/… 和 thumbnail.jpg：这份文件现在有的那些，原样交给上层
  readStats(): ReadStats;
  directory(id: string): Directory;  // 没装的块只解开头（第 70 条）

  // 只读地取几列 / 整块装进来改
  take(id: string, names: readonly string[]): Map<string, Tensor>;  // 没有这个数组 = 抛（第 68 条）；省掉的照说明铺满（第二段甲：只给数组）
  load(id: string): Block;           // 不是一步、不进撤销、不算改过（第 66 条）；读不了 / 自检不过 = 抛，什么都没装
  loadAll(): void;                   // 只给工具和测试
  table(id: string, name: string): Table;   // 没装 = NotLoadedError
  bytesOf(id: string): Uint8Array;

  // 块和块之间的关系
  resolve(guid: string): string | null;      // common 里是哪种资源；"other" = 住在 common、不是资源；null = 断的引用
  linksOf(id: string): BlockLinks | null;    // 没装、也没读过名单 = null
  scanUses(): { readonly blocks: number; readonly compressedRead: number; readonly inflated: number; readonly ms: number };
  usersOf(guid: string): UsersAnswer;

  // 写（都带一步）
  refRow(step: Step, id: string, guid: string): number;   // 已有（住在这里或占位）就返回，没有就加一行占位
  addScene(step: Step, opts?: { readonly name?: string }): string;
  addGeometry(step: Step, kind: string, bytes: Uint8Array, opts?: { readonly name?: string }): string;   // 先查这一块的结构
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void;                                   // 要装着（第 69 条）
  addTexture(step: Step, t: { value: string; content: string; media_type: string; ext: string; bytes: Uint8Array; name?: string }): string;
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void;
  removeResource(step: Step, guid: string): void;   // usersOf 不完整 = 抛（先 scanUses）；有别的块在用 = 抛

  /**
   * 存。只读表、不改表（第 62 条），存完 markSaved。重新编码的块（common、改过的树、带着不认识的东西的没装的树）先照读的时候那样解开、
   * 跑契约自检；没过 = 抛 ContractError、什么都没写（第二十节第 4 条），除非 writeAnyway。打开时有的桌面文件没交回来也没说删 = 抛、点名。
   */
  save(opts: SaveOptions): SaveResult;
  /** 契约的自检（装着的块；树摆树的圈再看读过名单的块）。lib/undo-tables 自己的自检是 doc.selfCheck()。 */
  check(): ContractIssue[];
}
```

**工程文件里的样子**（契约第三稿第一节）：`manifest.json`（`{contract: 3, saved_by, conventions}`）· `common.safetensors` · `trees/<GUID>.safetensors` · `geometry/<GUID>.safetensors`（整块字节）· `textures/<GUID>.<ext>` · `workbench/…` 和 `thumbnail.jpg`（原样过手）。存的先后：清单、common、别的块按路径排、`workbench/…` 按路径排、缩略图最后（存着不压）。

**省列只有一条规矩**（定 7，照契约第三稿）：
- 零行的表：整个不写。没人指着的占位行不写。
- 有行、但这一列全是同一个缺省值：不写这个数组，在说明里留 `omitted.<数组名>`，值是 `{"dtype","row_shape","value"}` 那段 JSON（第二段甲起带类型和每行几个，第二十节第 7 条）。读的时候照文件里写的补，不照程序里登记的；写着的类型、每行几个和契约对不上 = 这一块读不了。
- 有行、数组没写、说明里也没有这一条：读的时候报错。

## 四、测试怎么分（施工单第八节，1cdcdbb1）

1. **标准测试**（`npm test`，每次改动都跑，单个不超过一分钟，不出声，不开浏览器）：
   - 攻击清单全部跑一遍（几秒以内）；
   - 守卫（没令牌写不了、lib 的 import 方向、只许 import 画画内核那三个文件）；
   - lib/binary-layout、lib/file-format 的攻击清单和守卫（刀 3）。
2. **随机的一段**（单独一段，不算标准测试）：
   - 一个单独的脚本，每次只跑几秒；
   - 种子每次新抽一个并打印出来，从系统的随机数取（`crypto`），不只靠本机的钟；
   - 靠很多次运行攒覆盖率；
   - 每次跑完标准测试、要提交之前顺手跑一次；
   - `--seed=` 重放；
   - 红了：拿种子重放，把种子和缩到最短的那串操作报统筹；不自己往清单里加，也不先修。
3. **规模**（单独的脚本，只报数，不设死线）：施工单第八节第 4 条那几项（刀 4）。
4. **转换工具的六条验收**：用的是 user 的真文件（检疫目录，不在仓里），照旧走 `tools/convert-legacy/run.ts`，不进标准测试。

**攻击清单的格式**（第八节「清单是一份数据」）：

```ts
/** 行号在运行时才有：加行时起个名字（as），后面用名字指。 */
export type RowRef = number | string;
export type AttackOp =
  | { do: "block"; id: string; kind: string; tables: readonly TableDecl[] }
  | { do: "begin"; command?: string }
  | { do: "add"; table: string; block?: string; as?: string; values?: Record<string, CellValue> }
  | { do: "delete"; table: string; block?: string; row: RowRef }
  | { do: "set"; table: string; block?: string; column: string; row: RowRef; value: CellValue }
  | { do: "setMany"; table: string; block?: string; column: string; rows: readonly RowRef[]; values: readonly number[] }
  | { do: "touch"; table: string; block?: string; column: string; rows: readonly RowRef[]; as?: string }
  | { do: "write"; view: string; row: RowRef; values: readonly number[]; raw?: boolean }   // raw = 拿裸数组写（存着的引用）
  | { do: "addColumn"; table: string; block?: string; decl: ColumnDecl }
  | { do: "removeColumn"; table: string; block?: string; column: string }
  | { do: "rewind" | "commit" | "cancel" | "undo" | "redo" }
  | { do: "mark"; as: string }                                               // 记下现在的样子
  | { do: "expectSame"; as: string }                                         // 和记下的样子逐格相等
  | { do: "expectThrow"; op: AttackOp; match: string; untouched?: boolean }  // 这一步必须当场抛；untouched = 表一格没变
  | { do: "expectIssues"; codes: readonly Issue["code"][] }                  // 这一步之后自检应该报这些（其余的步自检必须干净）
  | { do: "expectLogBytesFlat"; times: number }                              // 第 9 条：退回 times 次，日志缓冲区不涨
  | { do: "repeat"; times: number; ops: readonly AttackOp[] };

export interface AttackCase {
  readonly id: number;
  readonly name: string;
  /** 这一条专门要查的事（人话）。 */
  readonly checks: string;
  /** 走到这里之前的准备（建块、填初始的行）；全部撤销只撤到准备之后。 */
  readonly setup: readonly AttackOp[];
  readonly ops: readonly AttackOp[];
  /** 这一条故意把表弄坏（没记账的写），抓到之后就停，不做撤销、重做的比对。 */
  readonly stopsAfterCatch?: boolean;
}

/**
 * 同一个跑法跑每一条（施工单第八节）：每一步之后完整自检（除非这一步写了 expectIssues）；
 * 走完全部撤销 → 和开始时逐格相等；全部重做 → 和走完时逐格相等；（刀 3 起）中间存一次、读回来逐格相等。
 */
export function runAttack(c: AttackCase): { ok: boolean; failures: readonly string[] };
```

## 五、第二版改了什么（照施工单第十二节）

| 定 | 改了哪里 |
|---|---|
| 1 还被指着的行删不掉 | 1.1 ref 的说明；1.2 加 `refCount`；1.3 deleteRow 的说明；1.4 commit 先查、`CommitRefusedError`、`refused` 状态；自检加 `ref-count` |
| 2 行的位置不是内容 | 三 writeFile 的说明 |
| 3 「改过了」看内容号 | 1.4 commit 的 `counts`；1.5 `contentId`、isDirty、markSaved |
| 4 自己加的列 | 三 `USER_COLUMN_TABLE`、`ignored` 的说明 |
| 5 成批改只给 f64 | 1.3 touch 只给 f64、加 `setMany`；1.1 加 `fileAs`；三加 `SaveRefusedError` |
| 6 不是表的那几样 | 1.5 两种块、`addBytesBlock`、`replaceBytes`（刀 0 时叫 `addBytesPiece`、`setBytes`）；三 `passThrough` 原样过手（刀 0 时是 ReadResult / writeFile 的 `workbench`） |
| 7 省列一条规矩 | 1.1 去掉 `omittable`；三 加「省列只有一条规矩」 |

刀 0 第五节那 7 件待定的都定了，没有留下的。

## 六、刀 1 落地（表和令牌；2026-11-17 Claude Opus 5.5 / Catsup小弟）

> as-of 刀 1 提交 / 2026-11-17。这一节是施工记录：落在哪、和上面的形状哪里不一样、小弟自己定的写法、随机那一段的红。

### 6.1 落在哪

- `lib/undo-tables/decl.ts`（声明和值的检查，零 import）、`table.ts`（表、列、行、空位、被几处指着、成批改的视图、自检）、`doc.ts`（Doc、一步、落定前查、封记录、开发模式的影子比对）、`timeline.ts`（刀 1 只是脚手架）、`index.ts`（出口）。
- lib 只 import 自己和画画内核那三份（`test/tables-guard.test.ts` 守着；另一条守「不把 col() / has() 强转成可写数组」）。
- 令牌：整个 Doc 的表合成内核的**一个**组件（kind `tables`），内核的 `Workpiece` 子类只注册它，封好的步交给内核的 `HostedSteps`，时间线当宿主。退回、取消的对调做在我们这边（令牌一直开着）；Doc 强持有开着的那一步，内核「泄漏的令牌被回收后悄悄回滚」那条路走不到。
- 攻击清单 = `test/tables/attacks.ts`（数据），跑法 = `test/tables/attack-runner.ts`，标准测试 = `test/tables-attacks.test.ts`；随机那一段 = `node test/tables-random.ts`（不登记、不算标准测试）。

### 6.2 和上面的形状不一样的地方

| 哪里 | 提案 | 刀 1 实际 |
|---|---|---|
| `Issue` | 没有是哪一块 | 多一个 `block`（哪一块）；`CommitRefusedError.problems` 也多 `block` |
| `rewind / commit / cancel` | 返回 `Changes` | 刀 1 返回 `void`（变动清单是刀 2）；`commit` 的 `hostAfter` 刀 2 |
| 时间线 | 1.6 全套 | 刀 1 只有脚手架：`undo() / redo()` 返回 `boolean`（没得撤 = false），有一步开着 = 抛、什么都没动；`canUndo / canRedo / depth / position / peek` |
| `TouchView` | 只有 `data` | 多一个句柄写 `set(row, values)`：当场查视图还有效、这一行声明过 |
| `Doc` | — | 构造参数 `{ devChecks, onTokenLeak? }`；测试用 `debugLogBytes()`、`debugRecordStats("undo" \| "redo")` |
| 攻击清单的格式 | `expectLogBytesFlat` | 换成 `markLogBytes` + `expectLogBytesSame`（配 `repeat` 用）；另加 `expectSteps`（时间线几步）、`expectRecord`（下一次撤销那一步的记录有几格、几处换了列）、`expectValue / expectAlive / expectRow / expectColumn / expectRefCount / expectViewRows`、`dropStep`（手上不拿令牌）、`removeBlock`；值可以写 `{ ref: 名字 }`；`touch` 的 `as` 必填 |

### 6.3 小弟自己定的写法（请统筹看）

1. **空位里的值不算格**：封记录时，这一步前后都是空位的行，它的格不进记录；跑法的快照也只比活着的行。**随机那一段证明这一条是错的**，见 6.4 红一。
2. f64 写进 `Infinity` 也当场拒（不只 NaN），说法是「不是有限的数」。
3. 可以没有的列，加行时不给 = 没有值（has=0），除非声明里写了 `fill`；不可省的 ref / guid 列没有 `fill`，加行时必须给（表是空的时候才能加这种列）。
4. 占位的行（absent=1）：别的格都是零 / 空；改成占位要先清空；改回不是占位要先让不可省的引用都指着活着的行；加行时给 `absent: 1` = 全部填零。指着占位行的引用照常算「被指着」。
5. 死了但还被指着的位置不当空位（新行不用它），等没人指着了才回到空位里。
6. 同一张表新拿一次 `touch`，这张表之前的视图都失效。
7. 删还被指着的行当场不拦（落定时才拒，定 1），这时自检报 `dangling-ref`（第 24 条照这个写）。

### 6.4 随机那一段：红了（没修、没加进清单）

种子和缩到最短的那串操作（准备 = 攻击清单的 `SETUP`：4 个点 a b c d，2 个实体 e1 根、e2 父亲 e1 锚点 a）：

**红一（`seed 2460099072 case 10`，7 步；同一类的还有 `2542215640 / 20`、`3987743732 / 6`）：撤销一路回去之后，复活的行带着后面那步写进空位的垃圾。**
```
begin; delete entities 1; commit
begin; add entities {guid, absent: 1, anchor: null}   ← 用了 e2 空出来的位置 1
       delete entities 1; commit
全部撤销 → e2 回来了，但它的格是第二步写进去的（absent=1、锚点空）；点 a 被指着的数从 1 变成 0
```
原因：第一步删 e2 只记了「活着」那一格；第二步在这个空位里写了东西又删掉，封记录时按 6.3 第 1 条把「前后都是空位」的格丢了；撤销第一步只把「活着」翻回 1，别的格是第二步的垃圾。
候选修法（只在临时拷贝上试过，已还原）：删行时整行的格都扣下来，封记录时「这一步死掉的行」的格即使没变也留着（复活要用）。代价：删一行的记录变大（每列一格）；第 6 条 `expectRecord cells: 1` 会变。另一种修法是「空位里的值也算格」（前后都是空位的也比、变了就记），代价是同一步里加行又删掉的会进栈（第 2 条现在写的是不进栈）。

**红二（`seed 1059792195 case 50`，3 步；原代码就有，跟撤销无关）：占位的行收了 0。**
```
begin; add entities {guid, absent: 1}; set entities.parent row 2 = 0
→ 自检 absent-but-value：占位的行 parent has=1
```
原因：占位行只许放「零 / 空」，检查把 0 当成零；但可以没有的列写 0 = 有值（has=1），ref 列写 0 = 指着第 0 行。候选修法：可以没有的列只有「没有」算空；`setMany` 碰到占位行的可以没有的列一律拒。

**红三（`seed 2170321686 case 44`，6 步；原代码就有）：成批改的句柄写到「已经死了又在原位重生」的行。**
```
begin; setMany points.lift rows [3,1]; touch points.lift rows [0,1] as v5
       delete points 1; add points {…}   ← 新行用了位置 1，lift 没有值
       v5.set(row 1, [-0])
→ 自检 has-but-value：lift has=0 却有值
```
原因：句柄写只查「这一行声明过」，没再查这一行现在还活着、不是占位、有值。候选修法：句柄写时再查这三样（或者删行 / 改占位 / 清空时让这张表的视图失效）。

**试验**：三个候选修法一起放在临时拷贝上，随机那一段跑 20 次（每次约 3 秒）= 0 红；只放红一的修法时 20 次红 17 次，全是红二、红三这两类（被红一挡着没露出来）。拷贝已还原，提交里的代码是没修的。

### 6.5 清单有没有牙（把代码故意弄坏，看清单红不红）

| 弄坏哪里 | 清单 |
|---|---|
| 不扣旧值 | 24 红 |
| 同一格扣两次 | 5 红 |
| 被几处指着的数不跟着写走 | 28 红 |
| 新行用最靠后的空位 | 1 红 |
| 落定时不做开发模式的比对 | 2 红（第 7、13 条裸数组那两条） |
| 封记录时不丢没变的格 | 4 红 |
| 空位的下界不往前挪 | **0 红**：清单的表都不到 32 行，这一条碰不到；随机那一段的成批加行（20–1500 行）每加一行都对「最靠前的空位」 |

### 6.6 修三处（施工单第十三节；2026-11-17 Claude Opus 5.5 / Catsup小弟）

> as-of 2026-11-17。照统筹第十三节的裁定修；6.3 第 1 条作废、第 4 条拿掉。

**改了什么**
- **红一（复活的行带垃圾）**：规矩 = 死掉的行里留着的值没有意义，**复活一行时值全从记录里来**。删行时整行的格都扣进记录；封记录时，这一步里死掉的行和**这一步里新生的行**，扣下的格全留着（没变也留）；这一步前后都死着的行，格一律丢掉（同一步里加了又删的照旧不留痕迹，第 2 条不变）。第 6 条记录的格数 1 → 9。
  - **和裁定字面不一样的一处**：第十三节写「新行用上一个空位时，不用扣那个空位里的旧值」。小弟第一版照字面做（加行只扣「活着」），随机那一段 32 次全红，全是同一类——**重做那一头**：撤销一步加行之后，空位里留着的是新值；还没重做时，开一步在同一个空位加行、然后取消（或者加了又删、不留痕迹的一步），空位被写掉，而这两种都不截断重做；再重做，复活的行带的是那一步的值。最短 8 步：`begin; add entities {guid A}; commit; undo; begin; add entities {guid B}（同一个空位）; cancel; redo → 那一行的 guid 是 B`。「复活一行时值全从记录里来」对重做也成立，所以加行时也把那个空位整行扣下——扣下的旧值本身没有意义，只是让这一行在记录里占着位置，重做时新值从记录里回来。开发模式的影子比对因此可以一直逐格精确比（第一版为了「加行不扣」放宽过死行，等于把第 4 层自己蒙住了，已经收回）。
- **红二（零和没有）**：lib/undo-tables 不认识占位。GUID 表只自动带 `guid` 一列；`absent` 不再自动加，要的话声明里自己写，是普通的一列真假（契约第三稿只有实体的表有它；自动加会让每张 GUID 表都多一列）。拿掉了占位的全部规矩、`absent-but-value` 这个自检码。「没有」只能写 `null`；可以没有的列写 0 = 有、值是 0；引用列写 0 = 指着第 0 行、被几处指着加一；`setMany` 写了就是「有」。
- **红三（旧视图写进重生的行）**：这张表加了行或删了行（含长大），之前交出去的可写视图全部失效。拿视图时要改的行必须活着、这一列有值，否则当场报错、表没动（之前拿的视图也不失效）。

**这一处是小弟自己改的，越过了「还有红的报我、不自己修」**：理由是它是第十三节红一那条规矩（复活时值从记录里来）在重做一头的同一件事，照字面做 32 次全红、修红一等于没修。统筹要退回字面版 = 加行那里只扣「活着」+ 开发模式比对放宽死行，两处。

**清单**：第 6 条格数改了；第 24 条去掉占位那一段；第 41 条改问删 `guid`；第 40 条扩成退回 / 落定 / 取消 / 同一张表新拿视图 / 这张表加行 / 删行 / 加列 / 删列 / 表长大九种，外加「别的表加行删行不影响」；新加 49（两版：第二步进栈的、只有加了又删的）、50、51、52。全绿。

**清单有没有牙（这一轮的改动，一样一样放回去）**

| 放回去的 | 清单 |
|---|---|
| 删行只扣「活着」、封记录时死掉的行不留 | 6、49（两版）红 |
| 删行整行扣，但封记录时没变的格照样丢 | 6、49（两版）红 |
| 加行只扣「活着」（重做那一头） | 10 条红，全是开发模式的影子比对报「没记账的写」；**清单里没有专门查重做那一头的条目**（上面那串 8 步，要不要加由统筹定） |
| 加行 / 删行不让视图失效 | 40 红 |
| 引用列写 0 当成没指着 | 7 条红（含 51） |
| 一次交一批值不把「有」写成 1 | 51、52 红 |
| 拿视图不查这一列有没有值 | 52 红 |

**随机那一段**：修完跑 32 次（每次约 3 秒），**31 绿 1 红**。之前记下的六个红种子都转绿（用刀 1 那一版的随机脚本重放，是原来那几串操作本身；新脚本因为 `absent` 不再特殊对待，抽到的操作不一样，也都绿）。

**还红的一类（没修、没加进清单）——红四：拿了视图之后，同一步里把那一格清成「没有」，再经视图写。** `seed 109284195 case 12`，缩到 4 步：
```
begin; touch points.lift rows [0] as v4; set points.lift row 0 = null; v4.set(row 0, [-0])
→ 自检 has-but-value：lift has=0 却有值 -0
```
第十三节只让「加行、删行」使视图失效，单格写成 `null` 不在里面；句柄写只查视图有效、这一行声明过。候选修法（都没做）：① 把一格写成「没有」也让这张表的视图失效（和加行删行同一条规矩）；② 句柄写时再查这一格有值（裸数组写照样绕得过去）；③ 落定时对经视图碰过的格再查一条「没有值的格必须是 0」（和查 NaN 同一处，裸数组也拦得住）。

## 七、刀 2 落地（撤销栈、计数、改过了没有、变动清单、配额；2026-11-17 Claude Opus 5.5 / Catsup小弟）

> as-of 2026-11-17。照施工单第十四节（提交 9b185b72）、第六节、附二。

### 7.1 落在哪

- `lib/undo-tables/changes.ts`（新）：变动清单的类型和算法。一张表的清单 = 旧值（这一段的日志，或者翻过之后的记录，两者同形）对现在；代价只随这一段碰过的格涨。
- `lib/undo-tables/timeline.ts`：时间线重写——每一步带指令描述、前后两份 host、碰没碰工作台以外、前后的内容号；配额；撤销 / 重做返回 `{ step, host, changes }`，翻到一半出错 = `StepFlipError`。
- `lib/undo-tables/doc.ts`：计数的钟、内容号、`isDirty / markSaved`、`onChanges`、整步事务（在组件的 `_applyRecord` 里）、落定前多查一条「标成没有的格是 0」、记录字节把整块算进去。
- `lib/undo-tables/table.ts`：列 / 表 / 块的计数；单格写、一次交一批值也让视图失效；变动清单去重用的标记数组。
- 测试：`test/tables/attack-runner.ts`（新操作 + 每一步自动查的四样）、`test/tables/attacks.ts`（13 条新的 + 第 40 条收成一句）、`test/tables-random.ts`（撤销、重做、存盘点、翻到一半出错、小配额）。

### 7.2 红四

- 规矩收成一句：**拿了可写的视图之后，这张表只许经这个视图写；经别的路写了这张表的任何东西（加行、删行、单格写、设成没有、一次交一批值、加列、删列、再拿一个视图），之前交出去的视图全部失效。** 退回、落定、取消、表长大同样失效。
- 写之前查不过、当场抛的那一下没写，视图**不**失效（`set` / `setMany` 先查完再让视图失效；第 40 条里钉住了）。
- 落定前的检查加一条，和查 NaN 在同一处、同一个循环：经视图碰过的格里，标成「没有」的值必须是 0，不是 = `CommitRefusedError`，`why: "has-but-value"`。**按位比**：−0 也拦。不在每次句柄写的时候查。
- 第 40 条改成一句规矩，补了单格写、设成没有、一次交一批值三种，外加「查不过的那一下不让视图失效」；第 53、54 条落成数据（54 多了第三段，见 7.6）。

### 7.3 和 1.4–1.6 的形状不一样的地方

- **没做**：`DocOptions.onUnrecoverable`（翻回去也失败时现在直接抛一个 `Error`，说表不可信）；`StepFlipError` 只有 `reason: "rolled-back"`，没有 `"refused"`（「先问」那一段是第 6 集的事），没有 `untrusted`，原来的错误在 `cause`；`registerComponent / commitRecords / dropRecords`（第 6 集）。
- **多出来的**：`Timeline.setQuotaBytes(bytes)`（设置里改内存额度时用；马上按新配额丢步）、`Timeline.quotaBytes`、`Timeline.position`；`Table.version`、`Table.columnVersion(name)`；导出 `WORKBENCH_KIND = "workbench"`、`StepFlipError`、`Changes`、`TableChanges`、`TimelineStep`；`CommitProblem.why` 多了 `"has-but-value"`；`Doc.markSaved()` 有一步开着时抛。
- `Command` 的定义搬到 `timeline.ts`（`doc.ts` 照旧转出去），免得 `timeline.ts` 反过来 import `doc.ts`。

### 7.4 小弟自己定的写法（请统筹看）

1. **计数 = 文件的一个钟。** 每次写、每次对调，钟往前拨一格，把读数记到动了的列、这张表、这一块上；整个文件那一个也记，工作台那一块不记。所以计数「只增」但不是每次加一，跳着走；不同的列之间也能比先后。
2. **「活着」变了（加行、删行、撤销 / 重做让一行死或活）= 这张表每一列都算变了。** 一行的格对读的人来说是一起出现、一起消失的。
3. **新块的表和列，计数从出生那一刻的钟起，不从 0 起。** 同一个 id 删了又加回来一份新的，计数不会倒退（存盘「只重写变了的块」按 id 比的话，从 0 起会漏写）。
4. **宁可多算，不少算。** 写了又写回原值、翻到一半出错翻回去，都照样拨了钟。跑法查的是「变了 ⇒ 计数变大」这一个方向。
5. **内容号用一个只增的序号现发，永不复用。** 碰了工件（工作台以外的块）的步才发新号；撤销回到这一步之前的号，重做回到之后的号。改过了 = 现在的号 ≠ 存盘时记下的号。由此自然得到：存盘那一刻够不着了，就一直算改过。
   - **第 45 条的读法**：存盘点 = 存盘时停在哪两步之间。只丢了存盘点下面那一步，存盘点还在栈底，撤到底就是存下来的样子 → 算没改过；存盘点上面那一步也丢了 → 够不着 → 一直算改过。施工单写的是「存盘的那一步被丢掉之后，一直算改过」，小弟按「存盘点够不着」做，两种都落进了第 45 条。要按字面（下面那一步一丢就一直算改过），得另记「存盘点在不在栈里」。
   - **第 20 条多钉了一件**：分两步改一格、再改回原值 → 算改过（内容号不比值）；一步里改了又改回 → 这一步不进栈 → 还是没改过。
6. **变动清单只说有意义的格。**
   - 死掉的行里的值不算。
   - 一格前后都是「没有」= 没变，不管数组里是什么。
   - 前后都活着、有一格变了的行进 `rows`；这一下活了的进 `added`，死了的进 `removed`，这两类行的格不进 `rows / columns`。
   - 列按列本身认：删了一列又加回一个同名的 → `columnsAdded` 和 `columnsRemoved` 里都有这个名字。
   - 整个进来或出去的块，它的表不进 `tables`，只列在 `blocksAdded / blocksRemoved`。
   - 落定的清单从这一段开始算（开一步，或者上一次退回之后），和退回给的清单接得上。
   - 什么都没动的落定、取消，照样发一份空清单（每次发布都发，不挑）。
7. **配额。**
   - 整步驱逐，最老的先走；最新的一步一直在，它自己就超配额也留着。
   - **记录的字节把整块算进去**：删掉的那份只活在记录里；加进来的那份，撤销之后也只活在记录里。刀 1 的记录字节不算这一块，删一大份几何在配额眼里是白拿的。小弟量出来准备那一步是 0 字节，才发现，这次补上了。
   - **只从游标下面丢。** 把配额调小时如果游标在栈底，就从等着重做的最远那一头丢——丢游标上面的第一步，后面那几步就重做不出来了。这种丢不算进 `evictedSteps`。
8. **整步事务。**
   - 做在组件的 `_applyRecord` 里：先换块，再一张表一张表地翻；只给测试用的出错口子插在每张表翻之前。
   - 出错就按相反的顺序把翻过的再对调一次（对调自反），块也换回来，然后抛。
   - 时间线收到之后报 `StepFlipError`：游标、内容号都不动，一份清单都不发。
   - 开发模式在翻回去之后也做一次影子比对。
9. **一步只有「上层说算数」、一张表都没写**（`commit({ counts: true })`）：进栈，记录是空的，内容号不换。第 35 条钉住了。

### 7.5 清单

- **新加 13 条**：17、18、19、20、21、22、23、35、39、45、46、53、54；第 40 条收成一句、补了三种写法；`KNIFE2_IDS` 守着编号。全部 48 条 + 两条编号检查 = **50 绿**。
- **跑法每一步自动查，不用每条清单另写：**
  - 每次发布给的变动清单 = 前后逐格比出来的，而且 `onChanges` 正好发了这一份（第 23 条的对照；抛了的发布一份都不许发）；
  - 前后变了的列、它的表、块、整个文件，计数都变大了；
  - 任何计数都不倒退；
  - 存过盘、没有开着的步、又说没改过的时候，工作台以外的部分和存盘那一刻逐格相等。
  
  刀 1 的 36 条也都跑在这几样下面，全绿。
- 第 17 条顺带钉了 host：撤销交回开一步时那份，重做交回落定时那份。第 39 条顺带钉了「有一步开着时不许存盘」。

### 7.6 清单有没有牙（把刀 2 的每条规矩一样一样弄坏）

| 弄坏的 | 清单 | 随机（2 秒，固定种子） |
|---|---|---|
| 单格写不让视图失效 | 40 红 | 绿 |
| 一次交一批值不让视图失效 | 40 红 | 绿 |
| 落定不查「没有」的格是 0 | 54 红 | 绿 |
| 内容号每步都换（不看碰没碰工作台以外） | 35 红 | 红 |
| 撤销回到这一步之后的内容号 | 18、20、21、35、45 红 | 红 |
| 「上层说算数」不管用 | 16、35 红 | 绿 |
| 撤销交回落定时的那份 host | 17 红 | 绿 |
| 丢最老的步不挪游标 | 45 红 | 红 |
| 游标在栈底也从最老的丢 | 45 红 | 绿 |
| 记录不算整块 | 45 红 | 绿 |
| 翻到一半出错不翻回去 | 18 红 | 红 |
| 退回、取消的清单不反过来 | 8 条红 | 红 |
| 前后都是「没有」的格算变了 | 54 红（第一轮 0 条红；给第 54 条加了第三段之后才红） | 绿 |
| 撤销、重做不拨计数 | 39 条红 | 红 |
| 加行只拨「活着」那一列 | 12 条红 | 红 |
| 工作台也算进整个文件的计数 | 35 红 | 绿 |
| 有一步开着也让存盘 | 39 红 | 绿 |

没放进表的一处：「有一步开着时撤销」这一道在时间线里拿掉，画画内核自己的 `beforeApply` 照样会拦（令牌开着），两层都在，单拿掉一层清单不红。

### 7.7 随机那一段

`test/tables-random.ts` 加了这些操作：
- 撤销、重做（有一步开着时不发）；
- 存盘（记下内容号）；
- 「上层说这一步算数」的落定（6%）；
- 翻到一半出错的撤销 / 重做（只给测试用的出错口子，第 1–3 张表上抛）。

四分之一的案子撤销栈配额很小（0.5–60 KB），会丢步。位置一律用「绝对位置」= 游标 + 被丢掉的步数。

每一步之后除了刀 1 那四样，还查：
- 跑法自动查的那几样（变动清单、计数不倒退、计数变大、没改过 = 和存盘时逐格相等）。这几样报的错单独一类（`CheckFailed`），一律算红，不会被当成「这一步被拒了」放过去。
- 改过了没有，两头都对。模型自己记每个位置的内容：
  - 进栈的步，清单不空 = 新内容；清单空（只有「算数」的）= 和下面那一格一样。
  - 存盘记下那一格。
  - 现在的那一格 ≠ 存盘的那一格 = 改过。
- 翻到一半出错：游标没动、改过没有没变、表和翻之前逐格一样。

**结果：32 次（每次 3 秒），32 绿 0 红。** 合计 2575 个案子、38.9 万步。真走到的：

| 事件 | 次数 |
|---|---|
| 进栈的落定 | 21030 |
| 没进栈的落定 | 7138 |
| 撤销 | 9811 |
| 重做 | 2092 |
| 翻到一半出错翻回去 | 617 |
| 存盘 | 3787 |
| 存盘之外「没改过」的时刻 | 4813 |
| 配额丢步 | 1146 |
| 比过的变动清单 | 70234 |

7.6 那张表的「随机」一列是同一个脚本、固定种子跑 2 秒。17 处弄坏里，随机抓到 7 处。没抓到的那几处，都是要专门摆一个场面才踩得到的（视图碰「没有」的格、host、配额的边角、开着一步存盘），清单里都各有一条。

### 7.8 建议统筹先看的地方

1. 7.4 第 5 条第 45 条的读法：存盘点够不着才一直算改过，和施工单字面差一步。
2. 7.4 第 7 条：记录字节现在把整块算进去了。这是刀 1 留下的配额漏洞，小弟顺手补的，不在施工单里。
3. `lib/undo-tables/doc.ts` 的 `_applyRecord / _flip`：整步事务和翻回去的顺序。
4. `lib/undo-tables/changes.ts` 的 `tableChanges`：清单对「这一段」的定义，尤其退回、取消是反过来算的。
5. 7.3 里没做的 `onUnrecoverable` 和 `StepFlipError` 少的那两样，要不要在刀 3 之前补。

## 八、刀 3 第一段落地（文件的读写和自检；2026-11-17 Claude Opus 5.5 / Catsup小弟）

> as-of 2026-11-17。照施工单第十六节、第十九节，契约第三稿。只在本机，没推远端，没升版本号；`src/paint/kernel/` 没动。

### 8.1 落在哪

- `lib/binary-layout/`：`zip.ts`、`safetensors.ts`、`crc32.ts`（从转换工具搬来，解压改成递进来的接口）。
- `lib/file-format/`：`decls.ts`（契约第四节写成声明）、`block-codec.ts`（一块 ⇄ .safetensors）、`check.ts`（契约的自检）、`geometry-check.ts`（几何的包的结构自检，纯函数）、`cartridge.ts`（一份卡带）。
- `tools/convert-legacy/node-zip-codec.ts`：Node 上的压缩、解压（`node:zlib`）。放这里是因为仓的 `.gitignore` 只放行 `tools/convert-legacy/`；第二段转换工具也用它。
- lib/undo-tables 加的口子：`Doc.loadBlock / loadBytesBlock`（从现成的数组直接建一块，不是一步）、`LoadRejectedError`、`LoadTable`；`replaceBytes` 换上来的是一个新的块对象（撤销放回旧的那个），存盘「这一块没变就用上次的字节」靠对象认。
- 测试：`test/file-format-attacks.test.ts`（攻击清单文件那一组：第 25–32、37、42、43、47、48、55–73 条，加 30b 和删资源的一条，共 37 条）、`test/file-format-guard.test.ts`（守卫三条）、`test/file-format/kit.ts`（造样本的工具）；`test/file-format-random.ts`（随机那一段）；`test/file-format-scale.ts`（规模报数，不算标准测试）。
- 改名：库 `lib/tables → lib/undo-tables`、`lib/container → lib/binary-layout`、`lib/contract → lib/file-format`；代码里 `Piece → Block`（`pieces → blocks`、`piecesAdded → blocksAdded` …）；注释、报错、这份文档、刀 0 的回答里 加工件 → 块 / 工件、底座 → 数据层。行为没变。

### 8.2 和稿子字面对不上的（请统筹定，小弟没自己改规矩）

1. **第 27 条和第 59、63 条**：第 27 条说「不认识的数组、文件，再存就没有了」；第 59 条说「没装的块逐字节不变」，第 63 条说「装载之后什么都不改再存，逐字节一样」。现在的做法：
   - 没装的块原样抄：里面不认识的数组还在（第 59 条赢）。
   - 装进来的块重新编码：不认识的数组没了（第 27 条赢）。这样的块就算没改，也不用上次的字节，第 63 条对它不成立（第 63 条的测试用的是没有不认识东西的文件）。
   - common 打开时就整块读了：里面有不认识的数组的话，第一次存盘就没了。
   - 不认识的文件（工程文件里多出来的条目）：读的时候进 `ignored()`，存的时候不写。
2. **位置的负零**：`position.xyz` 在内存里是 64 位小数、文件里是 32 位整数格，整数没有负零，存了读回来是 +0。攻击清单第 32 条原来放了一个 −0，读回逐格比不上；小弟改了测试（位置不放 −0）。64 位小数存的列里负零照样留着（整列省掉时，说明里写「-0」）。
3. **存盘不查角色**：存盘只拒四种：有一步开着、passThrough 的路径不对、两个资源同一个路径、某一块的文件不在。角色、摆放、父亲链这些契约的自检，读的时候查（common 打开时、每一块装进来时，不过就整块不收）；开发模式每一步落定之后查。正式运行存盘时不再查一遍。

### 8.3 小弟自己定的写法（请统筹看）

1. **删资源先问有没有人用**：`removeResource` 在 `usersOf` 不完整时抛（叫人先 `scanUses`），有别的块在用也抛。common 自己里面的引用（材质用贴图、架上的条目）由 lib/undo-tables 落定时拦（被指着的行删不掉）。
2. **取名单**：树的名单 = 实体表里的占位行，要整棵解开（理由和数在 8.5）；几何的名单 = 每个 `<表>.guid` 数组（现在只有材质槽），也整块读一遍。
3. **只读地取几何里被省掉的数组**：几何的块不在声明里，不知道种类和宽，`take` 给 `{omitted, rows}`；树和 common 的照声明补成数组。（第二段甲改了：说明里带类型和每行几个，`take` 一律给数组，见 9.1。）
4. **新加的自检码** `tree-component-in-common`：common 里的实体带了树才有的组件（父亲、位置……）。
5. **工程文件里条目的路径**（`pathProblem`）：不空、不以 / 开头、没有 . 和 .. 段、没有反斜杠、不是清单 / common / 缩略图、不在 `workbench/` 下。
6. **声明里的几处**：`uv_layout.freed` 存成一串整数；`shelf_item.order` 是 32 位整数；`script`、`edit_settings` 这一刀不声明（文件里出现了 = 不认识的东西）。
7. **曲线参数一起有、一起没有**：那一组（`CURVE_HAS_GROUP`）写死在几何的自检里，只在自检里查。
8. **读的时候查引用的范围**：引用列的值超出它指着的那张表的行数 = 这一块读不了（说是哪一块、哪个数组），不等到装进来再报。
9. **清单**：契约号比程序新 / 旧都明说打不开（旧的走转换工具）；约定逐条比，报哪一条对不上；多出来的键进 `ignored()`（`manifest.json:<键>`）。
10. **存的先后**：清单、common、别的块按路径排、`workbench/…` 按路径排、缩略图最后（存着不压）。清单字节和上次一样就用原来的。
11. **`refRow` 是线性的**：每次从头找这个 GUID 有没有行。一块里几千行、一次加一个没问题；城那么大的树（2 万行）一个一个加会变成平方（规模脚本自己记了一张表绕开）。要不要在 lib/undo-tables 的 GUID 表上加一个「GUID → 行」的索引，请统筹定。
12. **随机找到并修的一处**：素材架的条目放在文件夹里（`shelf_item.folder` 指着 `shelf_folder`），契约的自检按「是哪种资源」去对，文件夹不是资源，误报「指错了东西」。改成住在本块的实体直接看它带不带该带的组件，占位的才按 common 里查到的种类对。这是新写的自检自己的毛病（不在清单里），随机抓到的，种子 824139259 第 1 个案子。

### 8.4 清单和随机

- 文件那一组 37 条全绿；lib/undo-tables 的清单 50 条照旧全绿。守卫三条绿。
- 随机：每个案子随机造一份内容（层、画、材质、贴图坐标的排法、素材架、直接生成数组的几何、几棵树、带随机组件的物体、断的引用、树摆树只摆比自己早的），存 → 读 → 按 GUID 逐格比；不装 / 全装各存一次和原文件逐字节比；名单读出来的「谁用了谁」和全装进来数的比；再随机一串改动同时打在「只装用到的」和「全装进来」两份上，比重新编码的块、两份存出来的字节、读回来的格。修了 8.3 第 12 条之后：30 秒 2289 个案子绿；之后每次跑几秒，都绿。

### 8.5 规模报数（`node test/file-format-scale.ts`；合成的文件，不是真作品）

村庄 = 1471 份小几何（每份 30 张四边形面）、40 张图（每张 256 KB）、一棵树 1471 个物体。城 = 3000 份小几何、40 张图、一棵树 2 万个实体（200 个空的组）。这台机器（Win Max，WSL），中位数。

| | 村庄 | 城 |
|---|---|---|
| 整个工程文件 | 12.2 MB | 14.8 MB |
| 全部存一次（编码 + 压每一块） | 205 ms | 460 ms |
| 打开后什么都不装再存（全部原样抄） | 约 20 ms | 约 20 ms |
| 只打开（清单 + common） | 7 ms，读压过的 22 KB | 14 ms，读压过的 42 KB |
| **名单读一遍** | **47 ms**，读压过的 1.89 MB、解出 5.57 MB | **98 ms**，读压过的 4.22 MB、解出 12.55 MB |
| 其中树 | 2 ms，34 KB → 131 KB（整棵解开） | 16 ms，441 KB → 1.45 MB（整棵解开） |
| 其中几何 | 47 ms，1.86 MB → 5.44 MB（每份整块解开） | 83 ms，3.79 MB → 11.10 MB |
| 只改一份小几何再存 | 10 ms，重新编码 1 块、原样抄 1512 块 | 12–18 ms，重新编码 1 块、原样抄 3041 块 |

- **取名单要不要把整棵树解开：要。** 数组照官方库按宽的在前排，`entity.guid`（U8）倒数第二、`entity.absent`（BOOL）最后，「只解开头」省不了。城那棵树为了 47 KB 的名单（3001 行占位 × 16 字节）解开 1.45 MB。
- **几何更费**：名单只是几个材质槽的 GUID，却要把每份几何整块解开，时间的大头在这里。第一版是「先解开头问头多长、再解到头的结尾、再解到 GUID 那一列」，同一块从头解三遍，读的比整块还多（村庄 76 ms、读压过的 3.33 MB）；改成整块读一遍。
- 要不要把名单单独放（比如每块的占位 GUID 另存一个小数组放在最前面，或者几何的材质槽记在 common 里那一行上），请统筹定。

### 8.6 留给第二段的

- 设置归工作台：桌面态的键名提议 `workbench/desk.json = { settings: {…}, scale_references: […], open_scene: "<GUID>" }`，第二段转换工具把老文件的设置搬进来、默认的尺度参考明着填上；键名第二段定下来时回写这里。
- 转换工具改用库，22 份真文件照旧全过。

## 九、刀 3 第二段甲落地（施工单第二十节 + 清单 74–77、86；2026-11-17 Claude Opus 5.5 / Catsup小弟）

> as-of 2026-11-17，分支 foundation-1。只做了甲；乙（接口改动、三个文件夹、锁、格子、LOD、换类名）和丙（转换工具改用库）没动，路径没挪。

### 9.1 第二十节每一条落在哪

1. **名单排在最前面，不另存一份**：树和 common 的块，`NAMES_FIRST` = `entity.guid`、`entity.absent`、`place_tree.tree` 排在头里最前，别的照官方库的先后（宽的在前、同宽按名字）；几何的块，每个 `<表>.guid` 按名字排在最前（`encodeGeometryBlock`）。`lib/binary-layout` 的 `writeSafetensors` 多一个 `{ first }`。取名单：先解开头 4 KB（头一般在里面；块比这小就整块一次），头更长再解到头的结尾，再解到名单那几个数组的结尾为止，已经解出来的够了就不再解。读的人照头里写的位置取，不靠先后。
2. **不认识的东西一律不带**：装没装都一样。没装的树存盘时只看头（`ignoredInHeader`），头里有不认识的数组 / 说明 = 解开、照声明重新编码一遍，扔掉的在 `ignored()` 里点名（`trees/<GUID>.safetensors:<数组>`）；看过的结论记着，同一份文件不看第二遍。几何和画整块带着、不往里看。第 27 条照旧。
3. **负零**：照定下的修法（第一段已改，这一段没动）。
4. **存盘时也查**：重新编码的块（common、改过的树、因为第 2 条重新编码的树）先照读的时候那样解开、跑契约自检；没过 = 抛 `ContractError`、一个字节都没写、块的缓存不动，错误信息说是哪一块。**逃生口**（统筹 7a595fc9）：`save({ passThrough, writeAnyway: true })` 照样写，没过的那几条放进 `SaveResult.issues`，上层拿去告诉人。
5. GUID 的索引 → 刀 4（没动）。
6. **桌面文件不许悄悄没**：打开时工程文件里有的 `workbench/…`、`thumbnail.jpg`，存的时候 `passThrough` 里每一个都得有：给字节 = 原样写；给 `null` = 明着说删。少了哪个 = 抛、点名、什么都没写。
7. **省掉的数组的说明带类型和每行几个**：`omitted.<数组>` 的值 = `{"dtype":"F64","row_shape":[3],"value":"0"}`（`omitted.ts`；键的先后固定，−0 写 `"-0"`）。读的时候类型、每行几个和契约对不上 = 这一块读不了；几何的块照说明里的铺。`take` 一律给数组（`Taken` 删了）。
8. 第 75 条进清单。
9. 故意弄坏归丙（没动）。

### 9.2 小弟自己定的、越过字面的（请统筹看）

- **名单多排了一个 `place_tree.tree`**：统筹的字面只有 `entity.guid`、`entity.absent`。不放它，树摆树的圈（`check()` 看读过名单的块）和第 72 条「名单读出来的 = 全装进来数出来的」就得整块解开。它是 I32，排在 U8 / BOOL 后面。
- **省掉的说明用一段 JSON**，不是几个键分开写。
- **`writeAnyway` 的细节**：
  - 没过的块不进缓存，下一次普通的存盘还会再查、还会拒。
  - 写出去之后照样 `markSaved`：写出去的字节就是现在的样子。
  - 没过的那几条只在 `issues` 里，不进 `ignored()`。
- **存盘时自检的口子**：没装、头里也没有不认识东西的树，原样抄，不解开查（查它 = 每次存盘把没装的树都解开一遍）。所以一份本来就违反契约、但只用认识的数组写成的树，没装着存是原样带过去的。装进来的时候照旧查（读的时候拒）。
- **名单读出来的「指着外面的谁」**：对我们自己存的文件，和装进来数出来的一样。我们存的时候，没人指着的占位行不写，所以占位行全有人用。别的程序写的文件里可能有没人指着的占位行，那样名单读出来的会比装进来的多。只会多，不会少。
- **测试用的解压（`tools/convert-legacy/node-zip-codec.ts`）只解开头的走法改了**：原来第一次喂「要解开的字节数的一半」那么多压过的字节，那是解开以后的量，拿来当压过的量用了，名单排到最前之后量出来一棵树要解开六到八成。现在从 1 KB 起加倍，最后一次解出来的最多是要的两倍左右。前几次白解的不记数，因为浏览器那边的解压能「解到够了就停」，这里只是替身。

### 9.3 官方库验（`test/file-format/official-check.ts` + `.py`，手动跑，不在测试套里）

造两份工程文件：测试的样本，和一份 1001 个物体（单数，名单后面的数组就错开了）带旋转、缩放、一份大几何的。safetensors 0.8.0 / numpy 2.5.3 / torch 2.14.0 读了每一块：`safetensors.numpy.load` 整段字节读、`safe_open` 走内存映射 numpy 和 torch 各读一遍。每个数组的 sha256 和我们自己的读法比。**11 块、141 个数组，0 个问题；其中 46 个数组没对齐在自己的宽度上（名单排最前的代价），官方库照样读对。**

### 9.4 清单和随机

- 文件那组 39 条全绿（74–77、86 是新的；42、55、60 改成「普通存盘拒存，坏文件拿 `withRawTrees` 直接造」）。第 77 条：读压过的 23 KB、解开 251 KB，这几块整块解开 2.5 MB（9.9%）。
- 全套 3011 过、0 红（甲之前 3006）。
- 随机：文件 20 秒 1661 个案子绿；lib/undo-tables 64 个案子、9828 步绿。

### 9.5 规模重报（`node test/file-format-scale.ts`；同一台机器，合成的文件）

| | 村庄（第一段 → 甲） | 城（第一段 → 甲） |
|---|---|---|
| 整个工程文件 | 12.2 MB | 14.8 MB |
| 全部存一次 | 205 → 约 220 ms（多了 common 和树的自检） | 460 → 约 470 ms |
| 打开后什么都不装再存 | 约 20 ms → 约 20 ms（没装的树先看一眼头） | 约 20 ms → 约 25 ms |
| 只打开（清单 + common） | 7 → 3–5 ms | 14 → 4–12 ms |
| **名单读一遍** | **47 → 50–54 ms**；解出 5.57 MB → 5.50 MB | **98 → 70–77 ms**；解出 12.55 MB → 11.8 MB |
| 其中树 | 2 → 1 ms；解开 131 KB → 61 KB（46%） | 16 → 2 ms；解开 1.45 MB → 713 KB（48%） |
| 其中几何 | 47 → 37–45 ms；整块解开（100%） | 83 → 84 ms；整块解开（100%） |
| 只改一份小几何再存 | 10 → 6–16 ms | 12–18 → 15–18 ms |
| 只改树里一个物体再存（新量的） | 25–37 ms | 125–156 ms |

- **树**：名单那几列占整棵树的 37%（村庄，49 KB / 131 KB）和 26%（城，382 KB / 1.45 MB）。`entity.guid` 每个实体都有一行，不只占位的那些。解开的 46–48% 里，多出来的是测试用的解压喂得粗。
- **几何**：一份小几何解开约 3.7 KB，比第一次解的 4 KB 还小，所以整块一次解完。这比「先解头、再解到名单」少读，第一段试过分三次解，读得比整块还多。几何的名单省不省，看几何大不大，小的不值得。
- **只改树里一个物体再存**（城）：这棵树（1.45 MB）编码 20 ms、压缩 76 ms（等级 9）、为自检解开 4 ms，剩下约 50 ms，其中写 zip 约 25 ms（照「什么都不装再存」那一行），自检本身约 25 ms。大头是压缩，不是自检。

### 9.6 留给乙 / 丙的

- 名字里还带旧词的标识符：`Cartridge`、`CartridgeOptions`、`checkGeometryPackage`、测试的 `meshPackage`，乙换。
- 转换工具（`tools/convert-legacy`）有它自己的 `writeSafetensors`（官方的先后、名单不在最前）和老的省列写法（说明里只有值），丙改成用库。
