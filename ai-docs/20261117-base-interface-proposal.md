# 底座的接口提案（第 2 集刀 0；施工单第四到七节写成 .h）

> created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
> as-of 分支 foundation-1 1cdcdbb1 / 2026-11-17
> 只写签名和一两句说明，不写实现。这一份是 pin 住的接口：实现中形状变了，回来改这一份（家规 API .h ritual）。
> 每一处为什么这样，见同目录 `20261117-episode2-knife0-answers.md`（下面写「答 N」= 那份的第 N 问，「答 8X」= 第 8 问的 X 条）。标着「待定」的，等统筹定。

## 〇、三个模块和方向

```
lib/tables     内存里的表、加工件、令牌（借画画内核）、一步、时间线、计数、自检      ── 只 import 画画内核的 workpiece.ts / undo-stack.ts / hosted-steps.ts
lib/container  zip、safetensors 的字节                                              ── 什么都不 import
lib/contract   契约：有哪些表、文件 ⇄ 表                                           ── 只 import lib/tables、lib/container
```

- 守卫：
  - `lib/` 不 import `src/`，例外只有上面那三个文件（答 1：比「整个目录」窄）。
  - tables 和 container 互相不 import。
  - contract 不被 tables、container import。
- 仓的 `tsconfig.json` 的 include 要加 `lib/**/*.ts`。测试照旧放 `test/`，登记在 `test/run.mjs`。
- 代码只写 Node 能直接擦掉类型的写法（不用构造函数参数属性、enum、namespace），和仓里别的代码一样。

## 一、lib/tables

### 1.1 声明

```ts
/** 列的类型，照契约（答 3、答 8H）。guid / text / ints 每行一个；其余每行 width 个数。 */
export type ColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints";

export interface ColumnDecl {
  /** 列名 = 文件里的数组名（下划线写法，答 7③）。在一张表里不重复。 */
  readonly name: string;
  readonly type: ColumnType;
  /** 每行几个数（f64 / i32 / u8）；不写 = 1。 */
  readonly width?: number;
  /** 能不能没有。能的，内存里另有一列「有没有」，文件里是 <名字>.has；没有的那一行值是 0。 */
  readonly optional?: boolean;
  /** 指着同一个加工件里的哪张表（行号）。只许 i32、width 1。跨加工件只许用 GUID 指（答 8G，守卫）。 */
  readonly ref?: string;
  /** 一格是多少，写成「数 空格 单位」，如 "1e-6 m"。写进文件的 unit.<名字>。 */
  readonly unit?: string;
  /** 加行时调用方没给这一格就填它。不写 = 0 / 假 / 空字符串 / 空串 / 没有。 */
  readonly fill?: number | string | null;
  /** 第二稿细则②：每一行都是缺省值时可以不写（只许真假列和 optional 的列；答 7②）。 */
  readonly omittable?: boolean;
  /** 上层的东西（并成规则等），底座只存不看。 */
  readonly meta?: Readonly<Record<string, unknown>>;
}

export interface TableDecl {
  /** 表名，在一个加工件里不重复。 */
  readonly name: string;
  /** 行有没有 GUID。有 → 自动带 guid 列和 absent 列（占位的行）。 */
  readonly guid: boolean;
  readonly columns: readonly ColumnDecl[];
}

/** 声明不合 → 抛，说清是哪一列哪一条（类型和 width 不配、ref 指着不在的表、omittable 用在不许的列上……）。 */
export function checkTableDecl(t: TableDecl): void;
```

### 1.2 读：整列的只读视图

```ts
/** 只读的一串数：只有下标读和长度。没有 set / fill / copyWithin，也没有下标赋值（答 4 第 2 层）。 */
export interface Numbers { readonly length: number; readonly [i: number]: number }

export type Guid = string;   // 小写、带横线的 36 个字

export interface Table {
  readonly decl: TableDecl;
  readonly piece: Piece;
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

  // —— 计数（只增，只在内存里；2.12）——
  /** 行多了、少了就加一。 */
  readonly version: number;
  /** 这一列被写就加一（时机见 1.4 末尾，答 8E）。 */
  columnVersion(name: string): number;
}
```

### 1.3 写：都要带着一步（令牌）

```ts
/** 一格的值：数 / 一小串数（width > 1 或 ints）/ 文字 / GUID / null（optional 的「没有」）。 */
export type CellValue = number | readonly number[] | string | null;

export interface Table {
  /** 加一行，取最小的空位（答 5）。values 里没给的列填 fill。返回行号。GUID 表必须给 guid。 */
  addRow(step: Step, values?: Readonly<Record<string, CellValue>>): number;
  /** 删一行：只把「活着」写成 0，别的值留在原地（答 5）。不替人清引用（施工单第四节）。 */
  deleteRow(step: Step, row: number): void;
  /** 改一格。当场查：行活着、类型对、范围对（i32 不越界、bool 只 0 / 1）、不是 NaN、文字没有落单的代理项（答 8F）。 */
  set(step: Step, name: string, row: number, value: CellValue): void;
  /** 成批改：先声明行，表把旧值扣下（重复的行只扣一次，第 5 条；有删掉的行 = 当场抛、表没动，第 6 条），交出可直接写的视图。 */
  touch(step: Step, name: string, rows: ArrayLike<number>): TouchView;
  /** 加一列：新列每行填 fill。同名 = 当场抛。 */
  addColumn(step: Step, decl: ColumnDecl): void;
  /** 删一列：整列交给记录（不拷）。不存在 = 当场抛。 */
  removeColumn(step: Step, name: string): void;
}

/** 成批改的视图（答 4 第 3 层）。这一段结束（退回、落定、取消、这张表长大、加列、删列）之后失效。 */
export interface TouchView {
  /** 声明的行，去过重。 */
  readonly rows: Int32Array;
  readonly width: number;
  /** 可以直接写的整列数组，只许写 rows 里的行。失效之后取它 = 抛。 */
  readonly data: Float64Array | Int32Array | Uint8Array;
  readonly valid: boolean;
}
// 待定（答 8D）：i32 列的 touch 交真数组（快，越界会悄悄绕回去），还是交一份 Float64Array 的暂存（行数 × width、发布时查范围再写回）。
// 不是数的值（NaN）：经 touch 写的，在发布时查碰过的格（O(碰过的格)），不是当场。
```

### 1.4 一步

```ts
/** 指令的描述：给复现和脚本用，不是真相（施工单第六节）。参数要能写成 JSON。 */
export interface Command { readonly name: string; readonly args?: unknown }

export interface Step<H = unknown> {
  readonly open: boolean;
  readonly command: Command;
  readonly hostBefore: H | undefined;
  /** 一步里的又一条指令（描述；一个用户动作跑了好几个动词时用）。 */
  note(command: Command): void;
  /** 退回这一步开始时的样子，令牌还开着（拖动的每一帧）。走的是同一条写的路：计数往前走、听表的听得到。 */
  rewind(): Changes;
  /**
   * 落定，进时间线。净变化为零（值和原来一样的格都丢掉之后）= 不进栈（第 16 条）。
   * hostChanged：上层说 host 变了，这一步就算没写任何表也进栈（答 8B，待定）。
   * 发布前查碰过的格（NaN、范围）；不合 = 自动取消并抛，表回到开始。
   */
  commit(opts?: { hostAfter?: H; hostChanged?: boolean; label?: string }): Changes;
  /** 取消：退回去，不留痕迹，令牌关掉。 */
  cancel(): Changes;
}

/** 一次发布（落定 / 取消 / 退回 / 撤销 / 重做）动了什么。给一点点跟着维护的索引用（施工单第六节；第 23 条拿它和逐格比的对）。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly piecesAdded: readonly Piece[];
  readonly piecesRemoved: readonly Piece[];
}
export interface TableChanges {
  /** 值变了的行（不含只加、只删的）。 */
  readonly rows: Int32Array;
  readonly added: Int32Array;
  readonly removed: Int32Array;
  /** 值变了的列。 */
  readonly columns: readonly string[];
  readonly columnsAdded: readonly string[];
  readonly columnsRemoved: readonly string[];
}
```

**计数加一的时机**（答 8E）：
- set、addRow、deleteRow、加列、删列：写的那一刻。
- touch：拿视图的那一刻加一次。之后对 `data` 的写不再加，所以一帧一次 touch。
- 退回、取消、撤销、重做：写回的那一刻照样加（只增，第 22 条）。

### 1.5 加工件和文件（Doc）

```ts
/** 加工件 = 存盘和装载的一块（施工单第六节）：一份几何的那几张表、场景的那几张表、工作台。 */
export interface Piece {
  /** 场景、工作台用固定的名字；一份几何用它的 GUID。 */
  readonly id: string;
  /** 上层的分类（"scene" / "mesh" / "brep" / "workbench" …），底座只认 workbench 这一个（答 8B）。 */
  readonly kind: string;
  readonly tables: ReadonlyMap<string, Table>;
  /** 里面任何真相变了就加一。存盘时「只重写变了的块」看它。 */
  readonly version: number;
}

export interface DocOptions {
  /** 撤销记录的配额（字节）。三维现在 128 MB。 */
  readonly quotaBytes: number;
  /** 开发和测试：每次发布做影子比对（答 4 第 4 层）、落定时整查引用（答 8A1 待定）。正式运行关。 */
  readonly devChecks: boolean;
  /** 撤销、重做翻回去也失败 = 状态不可信（照三维栈的规矩）。不给 = 直接抛。 */
  readonly onUnrecoverable?: (e: unknown) => void;
  /** 只给测试用的出错口子（第 18 条）：在第 n 次写回时抛。正式运行永远不给。 */
  readonly testFault?: (where: { kind: "undo" | "redo"; table: string; nth: number }) => void;
}

export class Doc<H = unknown> {
  constructor(opts: DocOptions);

  readonly pieces: ReadonlyMap<string, Piece>;
  piece(id: string): Piece | undefined;
  /** 加一个加工件（比如新建一份几何），也走令牌、能撤销。 */
  addPiece(step: Step<H>, id: string, kind: string, tables: readonly TableDecl[]): Piece;
  /** 删一个加工件：整份交给记录（不拷）。 */
  removePiece(step: Step<H>, id: string): void;

  /** 拿令牌。同一个文件同时只有一步开着（第二步 = 当场抛）。写门不让（修改锁）= WriteRefusedError（借内核的）。 */
  begin(command: Command, host?: H): Step<H>;
  readonly openStep: Step<H> | null;
  /** 写门：照画画内核，按指令名问（以后修改锁接这里）。 */
  writeGate: ((commandName: string) => string | null) | null;

  readonly timeline: Timeline<H>;

  /** 整个文件的计数：只增。 */
  readonly version: number;
  /** 改过了 = 存盘那一步到现在之间，有没有碰过工作台以外的加工件的步（答 8B，待定）。 */
  isDirty(): boolean;
  /** 存盘之后调。 */
  markSaved(): void;

  /** 每次发布都发。 */
  onChanges(cb: (c: Changes) => void): () => void;

  /** 完整自检（开发和测试用；正式运行不在热路径上调）。 */
  selfCheck(): readonly Issue[];

  /** 规模和第 9 条用：现在记账的日志缓冲区占多少字节（不是进程内存）。 */
  debugLogBytes(): number;
}

/** 自检报的一条。code 是固定的英文短名，攻击清单按它预期（答 8M）。 */
export interface Issue {
  readonly code: "dangling-ref" | "dup-guid" | "nan" | "has-but-value" | "absent-but-value" | "column-length" | "free-set-mismatch" | "unrecorded-write";
  readonly table: string;
  readonly row?: number;
  readonly column?: string;
  readonly detail: string;
}
```

自检查的东西：
- 每列长度对得上；
- 「有没有」是 0 的格值是 0；占位的行别的格是 0；
- 没有 NaN；GUID 不重复；
- ref 列不指空位；
- 空位的集合和「活着」那一列对得上；
- 开发模式下，影子比对没有多出的格。

### 1.6 时间线（撤销栈；栈的那一头照三维，答 2）

```ts
export interface TimelineStep<H> {
  /** 单调、永不复用。 */
  readonly id: number;
  readonly label: string | undefined;
  readonly commands: readonly Command[];
  readonly hostBefore: H | undefined;
  readonly hostAfter: H | undefined;
  /** 碰没碰工作台以外的加工件（「改过了」看它）。 */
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

## 二、lib/container

```ts
// zip：确定性（时间 1980-01-01、标志 0x0800、没有 extra、deflate 等级 9、不用 zip64），照转换工具现在的写法。
export interface ZipEntryIn {
  readonly path: string;
  /** 要压的原始字节。 */
  readonly data?: Uint8Array;
  /** true = 存着不压（自己带压缩的：图片、ora）。 */
  readonly store?: boolean;
  /** 已经压好的（只重写变了的块：上次写出来的原样用，答 6、答 8J）。和 data 二选一。 */
  readonly raw?: ZipRaw;
}
export interface ZipRaw { readonly method: 0 | 8; readonly crc32: number; readonly size: number; readonly compressed: Uint8Array }
export function writeZip(entries: readonly ZipEntryIn[]): Uint8Array;
/** 读：每个条目的原始字节 + 压好的那一份（下次可以原样用）。CRC 对不上 = 抛。 */
export function readZip(bytes: Uint8Array): Map<string, { readonly data: Uint8Array; readonly raw: ZipRaw }>;

// safetensors：照转换工具现在的写法；数组的先后照官方库。
export type Dtype = "F64" | "I32" | "U8" | "BOOL";
export interface Tensor { readonly dtype: Dtype; readonly shape: readonly number[]; readonly data: Float64Array | Int32Array | Uint8Array }
export function writeSafetensors(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array;
export function readSafetensors(bytes: Uint8Array): { tensors: ReadonlyMap<string, Tensor>; meta: Readonly<Record<string, string>> };
```

## 三、lib/contract

```ts
/** 契约的号。文件里的号比它大 = ContractTooNewError（第 28 条）。 */
export const CONTRACT: number;
export class ContractTooNewError extends Error { readonly found: number; readonly known: number }

/** 契约第四、五节的表，写成声明（答 6）。 */
export const SCENE_TABLES: readonly TableDecl[];       // entity、geometry、material、layer、texture、layout（+ 待定：document，答 7③ / 8L）
export const MESH_TABLES: readonly TableDecl[];        // 自由建模的包：point、edge、face、corner、material_slot、layout_slot、参考几何
export const BREP_TABLES: readonly TableDecl[];        // 硬表面的包（草稿，硬表面那一集定）
export const WORKBENCH_TABLES: readonly TableDecl[];   // 待定（答 8L）

/** 约定（写进 manifest.json 的 conventions）。 */
export const CONVENTIONS: Readonly<Record<string, string>>;

export interface ReadResult<H> {
  readonly doc: Doc<H>;
  readonly savedBy: string;
  /** 读的时候没理的东西（不认识的文件、不认识的数组）。不悄悄丢：工具要求它为空，app 显示它（答 6）。 */
  readonly ignored: readonly string[];
  /** 读进来的字节就是下一次存盘的起点：没改过的块原样用。 */
  readonly cache: SaveCache;
}
/** 字节 → 文件里所有的表。读进来的行是排紧的（0 … n−1，文件里的先后）。 */
export function readFile<H>(bytes: Uint8Array, opts: DocOptions): ReadResult<H>;

/** 上次存盘时每个加工件的计数和它写出来的、压好的字节。 */
export interface SaveCache { readonly __brand: "SaveCache" }
export interface WriteResult {
  readonly bytes: Uint8Array;
  readonly cache: SaveCache;
  /** 这次重新编码了几块、原样用了几块（第 30 条拿它验）。 */
  readonly encoded: number;
  readonly reused: number;
}
/**
 * 表 → 字节。排紧：去掉空位，行号按原来的先后排成 0 … n−1，同一个加工件里指着别的表的行号跟着改。
 * 零行的表和数组不写（答 7①）；omittable 的列全是缺省值就不写，说明里留 omitted.<名字>（答 7②）。
 * 同一份内存里的表（连行的位置）写出同样的字节（答 8A2，待统筹确认这个读法）。
 */
export function writeFile(doc: Doc, opts: { savedBy: string; thumbnail?: Uint8Array | null; cache?: SaveCache }): WriteResult;
```

## 四、测试怎么分（照统筹 11-17 补的话，施工单第八节 1cdcdbb1）

1. **标准测试**（`npm test`，每次改动都跑，单个不超过一分钟，不出声，不开浏览器）：
   - 攻击清单全部跑一遍（几秒以内）；
   - 守卫（没令牌写不了、lib 的 import 方向、只许 import 画画内核那三个文件、不认识的数组不写）；
   - container 的小测试。
2. **随机的一段**（单独一段，不算标准测试）：
   - 一个单独的脚本，每次只跑几秒；
   - 种子每次新抽一个并打印出来，从系统的随机数取（`crypto`），不只靠本机的钟（这台机器的钟会被往回拨）；
   - 靠很多次运行攒覆盖率；
   - 每次跑完标准测试、要提交之前顺手跑一次；
   - `--seed=` 重放；
   - 红了：拿种子重放，把种子和缩到最短的那串操作报统筹；不自己往清单里加，也不先修。
3. **规模**（单独的脚本，只报数，不设死线）：施工单第八节第 4 条那几项。
4. **转换工具的六条验收**：用的是 user 的真文件（检疫目录，不在仓里），所以照旧走 `tools/convert-legacy/run.ts`，不进标准测试。

**攻击清单的格式**（第八节「清单是一份数据」）：

```ts
/** 行号在运行时才有：加行时起个名字（as），后面用名字指。 */
export type RowRef = number | string;
export type AttackOp =
  | { do: "piece"; id: string; kind: string; tables: readonly TableDecl[] }
  | { do: "begin"; command: string; host?: unknown }
  | { do: "add"; piece: string; table: string; as?: string; values?: Record<string, CellValue> }
  | { do: "delete"; piece: string; table: string; row: RowRef }
  | { do: "set"; piece: string; table: string; column: string; row: RowRef; value: CellValue }
  | { do: "touch"; piece: string; table: string; column: string; rows: readonly RowRef[]; write: readonly number[]; as?: string }
  | { do: "write-stale"; view: string; at: number; value: number }          // 拿旧句柄写（第 7、13 条和答 8 补的第 8 条）
  | { do: "addColumn" | "removeColumn"; piece: string; table: string; decl?: ColumnDecl; column?: string }
  | { do: "rewind" | "commit" | "cancel" | "undo" | "redo" | "save" | "load" | "markSaved" }
  | { do: "fault"; at: { kind: "undo" | "redo"; table: string; nth: number } }
  | { do: "expectThrow"; op: AttackOp; match: string }                       // 这一步必须当场抛，表没被动过
  | { do: "expectIssues"; codes: readonly Issue["code"][] }                  // 这一步之后自检应该报这些（答 8M）
  | { do: "expectDirty"; dirty: boolean }
  | { do: "expectSame"; as: "start" | "end" | string };                      // 和记下的样子逐格相等

export interface AttackCase {
  /** 编号和名字：照施工单附里的号，加的由统筹编。 */
  readonly id: number;
  readonly name: string;
  /** 这一条专门要查的事（人话）。 */
  readonly checks: string;
  readonly ops: readonly AttackOp[];
}

/**
 * 同一个跑法跑每一条（施工单第八节）：每一步之后完整自检（除非这一步写了 expectIssues）；
 * 走完全部撤销 → 和开始时逐格相等；全部重做 → 和走完时逐格相等；中间存一次、读回来逐格相等。
 */
export function runAttack(c: AttackCase): { ok: boolean; failures: readonly string[] };
```

## 五、待统筹定的（汇总；细节在回答那份的第 8 问）

1. 删行不清引用 + 空位再用：落定时不许留下指着空位的引用（a），还是引用带代号（b）。（答 8A1）
2. 「同样的内容写出同样的字节」读成「同一份内存里的表（连行的位置）」；兄弟的先后算不算内容。（答 8A2）
3. 只改选区的一步：「改过了」怎么算；host 改了算不算一步。（答 8B）
4. 自定义的列在文件里怎么写声明。（答 8C）
5. 32 位整数的列走成批改的口子：交真数组，还是交暂存。（答 8D）
6. 设置、根、桌面态、参考窗、贴图的字节在内存里住哪；要不要「一整块字节」这种列。（答 7③、答 8L）
7. 省列的统一规矩和 `omitted.<名字>` 那一行。（答 7②）
