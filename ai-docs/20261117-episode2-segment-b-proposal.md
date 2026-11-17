# 第 2 集刀 3 第二段乙 · 接口提案

> created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
> as-of 分支 foundation-1 3bb4c3f5 / 2026-11-17
> 状态：提案，**一行代码没写**，等统筹看。（第二段乙后一半交工时第十二节 12.2 照做成的样子重写了，edited by Claude Opus 5.5 2026-11-17）
> 依据：施工单 `20261117-episode2-base-workorder.md` 第二十一、二十二、二十五、二十六节；派生数据设计稿 `20261117-derived-data-design.md` 第二、三节（从头读过）；家族修改锁标准 `../../ai-docs/20261108-edit-lock-standard.md` 第三½、五、六节。
> 怎么读：第一节是一页看完；第二到十节逐条讲要做的事；第十一节是统筹点名要回答的六件事；第十二节是现状和提案两份 .h；第十三节是清单；第十四节是要问的。

## 一、一页看完

| 要做的 | 怎么做 |
|---|---|
| 换名 | `Cartridge` → `ProjectFile`；只读的那一半单独成 `ProjectReader`；`checkGeometryPackage` → `checkGeometryBlock`；测试工具 `meshPackage` → `makeGeometryBlock` |
| 只读的路不依赖 `lib/undo-tables` | `ProjectReader` 和它 import 的东西不碰 `lib/undo-tables`（连 `import type` 也不许）。另开一个出口 `lib/file-format/read-only.ts`，守卫沿 import 走一遍 |
| 修改锁进数据层 | 打开 = 锁着；新建 = 不锁。锁着时：看目录、只读地取列照常；装成能改的表 = 拒；碰工件的写、加删换块 = 拒；撤销、重做翻到碰工件的步 = 拒；存回原件 = 拒；只碰工作台的照常；另存一份照常 |
| 按范围读 | `binary-layout` 加 `ByteSource { size; read(offset, length) }`（异步）。zip 读改成异步的 `ZipReader`：打开只读文件末尾的目录 |
| 存盘一段一段写 | `binary-layout` 加 `ByteSink { write(chunk) }` 和 `ZipWriter`：改过的块编码、压好写一段；没变的块从来源按范围抄，每段不超过 1 MiB |
| 存完接着用新文件 | `adopt(回执, 新来源)`：读新文件末尾的目录，逐条和回执对；对上了才换来源 |
| 存盘不记「存过了」 | `save()` 交回 `SaveReceipt`（带编码那一刻整份工件的记号）；上层确认落好之后调 `markSaved(回执)` |
| 三个文件夹 | 工件的块住 `workpiece/`；`workbench/` 没交回 = 拒存（照旧）；`derived/` 没交回 = 丢掉，不拒 |
| 格子由文件说 | 位置那一列存 I32 或 I64 都行，一格多大写在 `unit.<数组>`；内存里这一列带着自己的格子，存回去原样写 |
| 数组对齐 | 名单那几个数组按每个数的字节数从大到小排，后面接一个叫 `padding` 的全零数组，把后面的垫到 8 的倍数 |
| 记号跟着内容走 | 计数全部换成记号（字符串）。写过之后，第一次有人要记号或者这一段结束时才铸新的；撤销、取消、退回时连同值一起换回去。没装的块用 zip 目录里那一条的校验码加长度 |
| 每次状态变化都交单子 | 落定、撤销、重做、取消、退回本来就发了，这次每份单子再带上「哪个记号从什么变成什么」。装进来一块、换了来源，由 `ProjectFile` 另发 |
| 会记账的读 | `file.reads(记账的)` 交回一个读的口子：同步的 `peek`（手上有的）和异步的 `take`（从文件拿），每读一列连同记号报给记账的 |

## 二、换名

| 现在 | 提案 | 理由 |
|---|---|---|
| `Cartridge`（`cartridge.ts`） | `ProjectFile`（`project-file.ts`） | 词表：整份 .catsup 叫工程文件 |
| `CartridgeOptions` | `ProjectFileOptions` | 同上 |
| （没有） | `ProjectReader`（`reader.ts`）+ `ReaderOptions` | 只读的那一半，不碰 `lib/undo-tables` |
| `checkGeometryPackage`（`geometry-check.ts`） | `checkGeometryBlock` | 「包」不再用；它查的是一份几何的块 |
| `meshPackage`（`test/file-format/kit.ts`） | `makeGeometryBlock` | 同上，它造的是一份几何的块的字节 |
| `ZipFile`（同步，整份字节在内存里） | `ZipReader`（异步，经来源） | 第二十二节第 1 条 |
| `writeZip` / `packEntry` / `ZipRaw` | `ZipWriter` | 存盘一段一段写；压好的字节不再留着 |
| `Doc.version` / `Block.version` / `Table.version` / `Table.columnVersion` / `Doc.contentId` | `Doc.token` / `Block.token` / `Table.token(列)` / `Table.rowsToken` | 第二十五节第 1 条 |

注释和文档里的「卡带」「包」这次跟着清。

## 三、按范围读：来源、zip、并发、出错

### 3.1 来源

```ts
export interface ByteSource {
  readonly size: number;
  /** 给回 [offset, offset + length) 这一段：一份新的、正好这么长。越界 = 拒。 */
  read(offset: number, length: number): Promise<Uint8Array>;
}
export function memorySource(bytes: Uint8Array): ByteSource;   // 测试、工具
export function blobSource(blob: Blob): ByteSource;            // app：文件的切片（Blob.slice）
```

`Blob` 在浏览器和 Node 里都有，所以 `blobSource` 放在库里，不用 app 自己写。

### 3.2 解压由递进来的实现决定（第二十二节第 7 条）

```ts
type MaybePromise<T> = T | Promise<T>;
export interface ZipCodec {
  deflateRaw(data: Uint8Array): MaybePromise<Uint8Array>;
  inflateRaw(src: Uint8Array, size: number): MaybePromise<Uint8Array>;
  /** src 是一段压过的流的开头，可能没完：能解出来的都解出来。 */
  inflateRawPartial(src: Uint8Array): MaybePromise<Uint8Array>;
}
```

库里一律 `await`，同步的实现照样接得住。现在的 `inflateRawPrefix(src, want)` 退役：它要的是整段压过的字节，按范围读的时候手上没有整段。改成 zip 那一层自己去读压过的开头：先读 4 KiB，解不够就翻倍再读，直到够了或者读完。读了多少由来源那一层数，不再靠解压器报。重复解的那部分加起来不超过一倍。

### 3.3 `ZipReader`

- `ZipReader.open(source, codec)` 只读文件末尾：先读最后 22 个字节找目录的结尾，再读整个中央目录。别的一个字节都不碰。
- 每个条目的本地头在第一次读这个条目时才读（本地头和数据一起读，一次范围读）。
- `read(path)`：整个条目解开，核 CRC。`readPrefix(path, n)`：开头至少 n 个字节；n 就是整个条目时走 `read`，核 CRC。
- **同一个条目同时被要两次，只读一次**（第 79 条）：读到一半的条目记在一张表里，第二个要的人拿同一个 promise。读完、读失败都从表里拿掉。
- **读失败**（第 80 条）：来源抛了，这一次读就失败，错误说清是哪个条目、哪一段，原来的错误挂在 `cause` 上。表里不留它，再要一次会重新读。

### 3.4 读了多少

`ZipReadStats` 照旧（目录、压过的、解出来的、原样抄走的），另外测试用的 `memorySource` 记下读过的每一段 `(offset, length)`，第 78、81 条拿它查。

## 四、同步变异步：哪些口子

线照第二十二节第 2 条划：要从文件拿字节的，一律异步；只碰手上已经有的，照旧同步。`lib/undo-tables` 一个口子都不变成异步。

| 口子 | 现在 | 提案 | 为什么 |
|---|---|---|---|
| `open` | 同步，吃整份字节 | `await ProjectFile.open(source, opts)` / `await ProjectReader.open(source, opts)` | 读末尾的目录、清单、`common` |
| `create` | 同步 | 同步 | 不读文件 |
| `directory(id)` | 同步 | 异步 | 没装的块要读它的头。装了的块也返回 promise，口子只有一种 |
| `take(id, names)` | 同步 | 异步 | 同上 |
| `load(id)` / `loadAll()` | 同步 | 异步 | 读整块 |
| `scanUses()` | 同步 | 异步 | 读每块的开头 |
| `save(opts)` | 同步，返回整份字节 | 异步，写进去处 | 一段一段写 |
| `passThrough()` | 同步，现读桌面文件 | 拆成同步的 `workbenchEntries()` / `derivedEntries()`（只给名字）+ 异步的 `readEntry(path)` | 只列名字不用读字节 |
| `adopt(receipt, source)` | 没有 | 异步 | 读新文件末尾的目录 |
| `blocks` / `block` / `isLoaded` / `ignored` / `readStats` | 同步 | 同步 | 手上有 |
| `table` / `bytesOf` / `check` | 同步 | 同步 | 只看装着的 |
| `resolve` / `linksOf` / `usersOf` | 同步 | 同步 | `common` 打开时就解开了；名单读过的记着；没读过照旧回答「不知道」 |
| `refRow` / `addScene` / `addGeometry` / `replace*` / `removeResource` | 同步 | 同步 | 都在一步里改装着的块 |
| `markSaved(receipt)` | `doc.markSaved()` | `file.markSaved(receipt)`，同步 | 只记一个记号 |
| `reads(rec).peek` / `.bytes` | 没有 | 同步 | 手上有的才给 |
| `reads(rec).take` | 没有 | 异步 | 同 `take` |

## 五、修改锁

### 5.1 谁管什么

- **数据层只管「锁着时工件一个字节都不动」这一层**：锁着就拦，不看操作的名字。家族标准里那张「哪些操作算看法」的表、一天过期、谁能解锁，都归上层。数据层的 `Doc.writeGate`（按指令名问）照旧留给上层接那张表。
- 状态只有两个：锁着、没锁。`ProjectFile.open` 生出来锁着；`ProjectFile.create` 生出来不锁（家族标准第六节「新建不锁」）。`lock()` / `unlock()` 是数据层唯一改它的地方，谁去调由上层定。
- 锁的那个布尔住在 `Doc` 里（写都从 `Doc` 走），`ProjectFile` 自己的口子（装块、存盘）也问同一个。只有一个地方回答「现在锁着吗」。

### 5.2 锁着和解锁各能做什么

| 能做的 | 锁着 | 解锁 | 锁着时被拒的样子 |
|---|---|---|---|
| 看块的名单、`resolve`、`usersOf`、`linksOf` | 能 | 能 | |
| `directory`、`take`、`scanUses`、`reads(…).peek / take` | 能 | 能 | |
| `workbenchEntries`、`derivedEntries`、`readEntry` | 能 | 能 | |
| `load` / `loadAll`（装成能撤销的表） | 不能 | 能 | `LockedError`，什么都没装。装到一半时被锁上：装完那一刻再问一次，锁着就丢掉，`LockedError` |
| 开一步 | 能 | 能 | |
| 一步里写工作台的块 | 能 | 能 | |
| 一步里写工件的块（`set`、`touch`、加行删行、加列删列、加块、删块、换整块字节） | 不能 | 能 | 那一下当场抛 `LockedError`，表没动，这一步照旧开着（可以取消，也可以只落定工作台那部分） |
| 撤销、重做一步 | 只碰工作台的步能翻；碰了工件的步不能 | 能 | `LockedError`，游标不动，什么都没翻（家族标准第三½节第 7 条：翻到内容那一步就停） |
| `save`（存回原件） | 不能 | 能 | `LockedError`，什么都没写 |
| `save({ asCopy: true })`（另存一份） | 能 | 能 | |
| `writeAnyway`（有毛病也照样写） | 只和 `asCopy` 一起 | 只和 `asCopy` 一起 | 不带 `asCopy` = 拒 |
| `lock()` | — | 能；有一步开着而且写过工件 = 拒 | |

**解锁之后装进来的块，再锁上时留着**：锁只拦写，不卸货。

**为什么「碰工件的步开不了」是在写的那一下拦，不是在 `begin` 时拦**：数据层在 `begin` 时不知道这一步会写什么。在写的那一下拦，开销是 `_gate` 里多查一个布尔（每次写本来就走 `_gate`），而且不靠上层事先声明。效果和「开不了」一样：这一步落定之后，工件一个字节都没变。

**另存一份为什么锁着也能做**（问题 1）：家族标准写着「另存为是永远可以的」，也写着锁着时「对文件一个字节都不写」，后者说的是这一份文件。数据层只往一个去处写，不知道去处是不是原件，所以要上层明着说是不是另存。

### 5.3 只读的路不依赖 `lib/undo-tables`（第 83 条）

- 新出口 `lib/file-format/read-only.ts`，只导出 `ProjectReader` 和它的类型。
- `ProjectReader` 只 import `lib/binary-layout`、`omitted.ts`、`geometry-check.ts`，和两个新的小文件：
  - `paths.ts`：路径和名字的常量，从 `decls.ts` 拆出来，比如 `MANIFEST_PATH`、`COMMON_PATH`、`WORKPIECE_DIR`、`WORKBENCH_DIR`、`DERIVED_DIR`、`THUMBNAIL_PATH`、`NAMES_FIRST`、`CONTRACT`、`CONVENTIONS`。
  - `text-arrays.ts`：文字、GUID 那几种数组怎么解，编解码和读的人共用一份。
- `decls.ts`（表的声明，要 `TableDecl` 这个类型）、`block-codec.ts`、`check.ts` 只在能改的那条路上用。
- 打开时，块的名单和 `resolve` 用的 GUID → 种类表，由 `ProjectReader` 直接从 `common` 的几个数组读出来，不经 `decodeTablesBlock`。整块的契约自检照旧在 `load` 时做。
- 守卫：从 `read-only.ts` 沿 import 走一遍（`import type` 也算），碰到 `lib/undo-tables/` 下的文件就红，并且点名是哪条 import 链。

## 六、存盘、回执、接着用新文件

### 6.1 存盘

```ts
interface SaveOptions {
  readonly sink: ByteSink;
  /** workbench/… 和 thumbnail.jpg：字节 = 原样写；null = 明着说删。打开时有、这里没交代 = 拒存（照旧，第 76 条）。 */
  readonly workbench: ReadonlyMap<string, Uint8Array | null>;
  /** derived/…：交了就原样写；打开时有、这里没交 = 丢掉，不拒。 */
  readonly derived?: ReadonlyMap<string, Uint8Array>;
  /** 另存一份：锁着也能存；writeAnyway 只许和它一起用。 */
  readonly asCopy?: boolean;
  readonly writeAnyway?: boolean;
}
```

一次存盘分两半：

1. **同步的那一半（编码那一刻）**：查完一切会拒的（锁、开着的步、桌面文件没交代、路径、契约自检），排好每个条目写什么。要重新编码的表的块在这里编码成不压的字节（这一刻拍下快照），记下这一刻整份工件的记号和每块的记号。这一半不改任何东西。
2. **异步的那一半**：一个条目一个条目写进去处。改过的块压好写一段，大小就是这一块。没变的块从来源按范围抄压过的那一段，每段不超过 1 MiB，不解开。最后写中央目录。

**存盘期间可以接着做步**：快照是在编码那一刻拍的，后面的步不影响写出去的东西。回执里的记号是那一刻的，`markSaved` 之后，那之后做的改动照样算「改过了」。代价是：要重新编码的块，在存盘期间以不压的字节留在内存里，存完就放掉。

**同时只许一次存盘**：上一次没完又调 `save` = 抛。理由：两次一起写，回执的先后会乱，而且都从同一个来源抄。

**没变的块怎么认**：每块记着「来源里那一条是它的哪个记号」（下面叫来源记号）。块现在的记号等于来源记号，就从来源抄；不等就重新编码。

- 刚装进来的块：来源记号 = 那一条的戳。
- adopt 之后：来源记号 = 这一块在回执里的记号。

这一条取代现在按计数复用上次压好的字节（`_enc`）。顺带的好处：撤销回存盘时的样子，记号也回去了，又能直接抄。

**没装、头里有不认识的东西的块**：照第二十节第 2 条，存盘时解开、丢掉不认识的、重新编码。现在清理好的那一份留在内存里（`_cleaned`），提案改成不留：adopt 之后新文件里那一条已经是干净的，下次直接抄；没 adopt 的话，下次再清一遍。

**zip 里的先后**：清单、`workpiece/common.safetensors`、`workpiece/` 下别的块（按路径排）、`workbench/…`（按路径排）、`derived/…`（按路径排）、`thumbnail.jpg`。

**去处不能是来源本身**：边读边往同一个文件里写会坏。这一条写进接口注释，数据层查不了，归上层。浏览器的 `createWritable()` 写在临时文件里，关掉才替换，所以不算原地写。

### 6.2 回执

```ts
interface SaveReceipt {
  /** 编码那一刻整份工件的记号。markSaved 记的就是它。 */
  readonly token: Token;
  /** 写出去的每个条目（路径、校验码、大小、压过的大小、本地头在哪）。adopt 拿它对新文件。 */
  readonly entries: readonly ZipEntryInfo[];
  /** 每块在编码那一刻的记号，和它在新文件里的路径。 */
  readonly blocks: ReadonlyMap<string, { readonly path: string; readonly token: Token }>;
  readonly asCopy: boolean;
}
interface SaveResult {
  readonly receipt: SaveReceipt;
  readonly stats: { readonly encoded: readonly string[]; readonly copied: readonly string[] };
  readonly issues: readonly ContractIssue[];   // 只有 writeAnyway 才会不是空的
}
```

- `markSaved(receipt)`：记下 `receipt.token`。之后 `isDirty()` = 现在的记号 ≠ 它。回执不是这个文件出的 = 抛。另存的那一次记不记，由上层定（第二十六节第 1 条）。
- 现在的 `stats.reused`（按计数复用缓存）没了：编码过的算 `encoded`，从来源抄的算 `copied`。

### 6.3 存完接着用新文件（第二十二节第 5 条）

```ts
adopt(receipt: SaveReceipt, source: ByteSource): Promise<void>;
```

- 读新来源末尾的目录，和 `receipt.entries` 逐条比路径、校验码、大小、压过的大小、本地头的位置。对不上 = 抛 `AdoptMismatchError`（点名第一条对不上的），旧来源照用。对上了才换。
- 换了之后：没装的块的戳换成新文件里的；装着的块的来源记号换成 `receipt.blocks` 里的；桌面文件的名单换成这次写的。
- 不调 `adopt`：一切照旧从旧来源读、从旧来源抄，只是改过又存过的块下次还要重新编码。
- 旧来源在 adopt 之前就读不了了（比如原件已经被替换）：那时装块会报来源出错，点名是哪一块（第 80 条那样），adopt 之后再要一次就能成。
- 换来源可能让几个没装的块的戳变了（只有被清理过的那种）。`ProjectFile` 发一份 `why: "source"` 的单子，列出哪些块的戳从什么变成什么（第八节）。

## 七、三个文件夹、格子由文件说、数组对齐

### 7.1 三个文件夹

- 路径常量：`WORKPIECE_DIR = "workpiece/"`、`WORKBENCH_DIR = "workbench/"`、`DERIVED_DIR = "derived/"`。`COMMON_PATH = "workpiece/common.safetensors"`。
- 新块默认的路径：`workpiece/trees/<GUID>.safetensors`、`workpiece/geometry/<GUID>.safetensors`、`workpiece/textures/<GUID>.<ext>`（照现在的写法，只是前面加了 `workpiece/`）。块的路径照旧只是 `common` 的 `file` 列里的数据。
- `pathProblem` 加一条：块的路径必须在 `workpiece/` 下面（问题 5）。
- `workbench/` 规矩照旧：没交回 = 拒存，点名。
- `derived/` 数据层不解释：打开时列名字（`derivedEntries()`），上层要就 `readEntry(path)`；存盘时交回的原样写，没交的就没了，不拒，也不用明着说删。
- 根目录剩下：`manifest.json`、`thumbnail.jpg`。

### 7.2 格子由文件说（第二十一节第 1 条，第 84 条）

- 声明：`position` 那一列从 `{ type: "f64", width: 3, fileAs: "i32", unit: "1e-6 m" }` 改成 `{ type: "f64", width: 3, grid: { unit: "1e-6 m", bits: 32 } }`。`grid` 写的只是**新建时**的格子。`fileAs` 这个键退役。
- 文件里：这一列的数组是 I32 或 I64，`unit.<数组>` = `"<一格多少米> m"`。读的时候照文件：类型是 I32 / I64 都收，单位只要是「一个正的有限数 + 空格 + m」就收，不和声明里的比。
- 内存里：这一列照旧是 f64，放整数格数；列上带着自己的格子 `{ unit, step, bits }`（`table.grid("position")`）。I64 的值绝对值超过 2^53，内存里放不精确，整块拒装，点名是哪一行。
- 存回去：照这一列自己的格子写，类型、单位的字一个字不改。写的时候查是不是整数、在不在这个位数的范围里（I32 照旧；I64 是 ±2^53）。
- 约定的字改成：`placement: "position (integer cells; the cell size is unit.<array> of that array, the integer width is its dtype, I32 or I64), rotation …"`，不再写具体的数。
- 只读的 `take` 取到 I64 的数组：交回 `Float64Array`，`dtype` 照写 `"I64"`，值是精确的整数；超出 2^53 = 抛，点名（问题 3）。`binary-layout` 那一层照文件给 `BigInt64Array`。
- 两棵格子不一样的树之间挪东西，数据层不换算。要换算是上层明着做的事（问题 4）。

### 7.3 每个数组从它宽度的整数倍开始（第二十六节第 2 条）

头本来就补空格到 8 的倍数，所以数据段从 8 的倍数开始。剩下的是名单那几个排在最前的数组：

- 名单的数组按每个数的字节数从大到小排：`place_tree.tree`（I32）、`entity.guid`（U8，每行 16 个）、`entity.absent`（BOOL）。名单照旧都在最前面，只解开头就够；只是这三个之间换了先后（问题 11）。
- 后面接一个**填充数组 `padding`**：U8，全零，长度 = 把下一个数组垫到 8 的倍数要的那几个（0 到 7）。用不着就不写。
- 别的数组照官方库的先后（每个数的字节数大的在前），自然对齐。I64 和 F64 都是 8 个字节，排在最前。
- 契约的约定里加一条：`padding: "a U8 array of zeros named padding only aligns what follows; readers ignore it"`。读的人（`decodeTablesBlock`、`checkGeometryBlock`、`ProjectReader`）不理它，也不算不认识的东西。名字不带表前缀，不会和 `<表>.<列>` 撞。
- 几何的块：名单是每个 `<表>.guid`（每行 16 个字节），长度本来就是 16 的倍数，不用垫。写的时候照样走同一个排法，万一要垫也会垫。
- `binary-layout` 的写法加一个选项：`writeSafetensors(tensors, meta, { first, padAfterFirst: "padding" })`。它只认「点了名的在前、垫到 8、其余照官方」，不认识契约。

## 八、记号跟着内容走（第二十五节第 1 条）

### 8.1 谁有记号

| 谁 | 口子 | 什么时候换 |
|---|---|---|
| 装着的表的每一列 | `table.token(列)` | 这一列的值变了（「活着」变了也算，见下） |
| 每张表「有哪些行」 | `table.rowsToken` | 加行、删行 |
| 每一块 | `block.token` | 表的块：它的任何一列、任何一张表的行变了；整块字节的块：换了字节 |
| 整份工件 | `doc.token` | 碰了工件的步落定（工作台不算）；取代 `contentId` |
| 没装的块 | `reader.stamp(id)` | 只看文件：`"z:<crc32 十六进制>:<长度>"` |

记号是字符串，只能比相等，不解释。三种写法：

- **文件的戳**：块 = `z:<crc>:<长度>`；块里一列 = `z:<crc>:<长度>/<表>.<列>`；一张表的行 = `z:<crc>:<长度>/<表>#rows`。这几个名字由 `file-format` 里的一个函数算，`take` 和 `load` 共用。
- **铸出来的**：`m<n>`，n 是整个进程一个计数（两份文件的记号也不会撞）。
- **整块字节的块**：永远是它的字节的 `z:<crc>:<长度>`。加、换整块字节的时候算一次校验码（`file-format` 算好递给 `Doc`，因为 `lib/undo-tables` 不 import `binary-layout`）。存盘时这个校验码直接用，不再算一遍。所以字节一样，记号就一样，两个方向都成立。

**刚装进来的块和文件对得上**：`load` 把每列、每张表的行、整块的记号照文件的戳给进去（`LoadColumn.token`、`LoadTable.rowsToken`，`loadBlock` 多一个 `token`）。所以装进来那一下，照只读的路算好的结果不作废。

**「活着」变了，每一列都算变了**：照现在计数的做法。理由：一列的数组里死掉的那几行没有意义，派生数据读一列时总要带上「有哪些行」；全列一起换最不容易漏。

**保证的方向**：同记号 ⇒ 同内容。反过来不全保证：改过又存过的表的块，内容和新文件里那一条一样，记号却是铸出来的那个，不换成新文件的戳（问题 6）。CRC32 有 2^-32 的机会让同长度、不同内容的两份撞上，派生数据设计稿选的就是这个戳，只影响缓存（问题 7）。

### 8.2 一步里什么时候铸最省（统筹点名的问题）

**提案：写的时候只做标记，有人要记号或者这一段结束时才铸。**

- 每一列多一个「写过、还没铸」的标记。每次写（`set`、`setMany`、加行删行带的那几格、对调）都把它设上，开销是存一个布尔。
- `touch` 交出去的可写视图，在它有效的整段时间里都算「写过」：经视图写不走任何钩子，所以这期间每次要记号都铸一个新的。
- **要记号**（`table.token(列)`、会记账的读）时，标记在就铸一个新的、清掉标记；不在就给现在这个。
- **一段结束**（落定、退回、取消）：
  - 落定：碰过的列里标记还在的，铸新的。
  - 退回、取消：碰过的列换回这一步开始时的记号，标记清掉。
- 每一代第一次碰一列时，已经把旧值扣进日志了（`logGen`），这时顺手记下这一列开始时的记号，退回、取消就换回它。不多走一遍。
- 撤销记录里，每个碰过的列、表的行、块各存「之前、之后」两个记号（和旧值放在同一份记录里），撤销、重做时连值一起对调，`StepFlipError` 翻回去时也一起翻回去。

**为什么不在每一步第一次写时就铸**：那样同一代里先写、有人读、再写，记号没变内容却变了。拖动的时候，吸附会去读空间索引，空间索引正是派生数据，就会在一帧当中读。按上面的做法，一帧里先写、读、再写，第二次读会拿到新的记号。

**开销**：每次写多存一个布尔；每段结束，每个碰过的列最多铸一次；读的时候最多铸一次。铸就是计数加一、拼一个字符串。

**一次拖动怎么走**（对上派生数据设计稿第四节那张表）：

| 时候 | 记号 |
|---|---|
| 第 k 帧开头，退回 | 换回手势开始时的 T0 |
| 第 k 帧写 | 打上标记 |
| 第 k 帧渲染，会记账的读 | 铸 m_k |
| 第 k+1 帧开头，退回 | 回到 T0 |
| 落定，最后一帧之后没再写过 | 留着最后那个 m，最后一帧算的那份直接作数 |
| 取消 | 回到 T0，开始前那一份直接作数 |

### 8.3 谁在用现在计数「只增不减」的性质（统筹点名的问题）

全仓查过（`lib/`、`tools/`、`test/`、`src/`）。`src/` 和转换工具里没有人用这三个库的计数。

| 用的地方 | 靠的是什么 | 换成记号之后 |
|---|---|---|
| `cartridge.ts` 存盘复用上次压好的字节（`_enc`，`c.version === p.version`） | 计数相等 ⇒ 没变过。它靠只增保证「相等就真的没动过」 | 这个缓存整个退役，换成「来源记号 = 现在的记号就从来源抄」（6.1）。记号相等 ⇒ 内容相等，照样对；撤销回去还能命中 |
| `cartridge.ts` 的 GUID → 种类索引（`_commonIndex`，按 common 的计数） | 计数相等 ⇒ 不用重建 | 改按 `common` 的块记号。照样对，撤销回去也能命中 |
| `Doc.contentId` / `isDirty` | 本来就跟着撤销换回去，不靠只增 | 换成 `doc.token` 和 `markSaved(记号)` |
| `Table._stampBirth(version)`、`Doc._clock`、`_tick` | 计数本身 | 删掉，换成铸记号 |
| 数据层随机测试和清单的执行器 `test/undo-tables/attack-runner.ts`：`invariants()` 查「计数不倒退」；`versionsNotBumped` 查「变了 ⇒ 计数变大」；`versionsOf` | 正好在查只增 | 改成查：①记过的每个记号都对应它第一次出现时的内容（逐格），之后再出现必须逐格一样；②变了 ⇒ 记号不一样；③没碰过的列、表、块记号不变 |
| 清单第 22 条（「撤销、重做之后计数比之前大，不倒退」） | 只增 | 改成：撤销之后记号等于这一步之前的，重做之后等于这一步之后的；没碰过的不变 |
| 清单第 35 条（只碰工作台的步「整个文件的计数不动」） | 不靠只增 | 换成 `doc.token` 不动 |
| `file-format-attacks.test.ts` 第 435–438、486–488 行（存盘前后计数、内容号相等） | 不靠只增 | 换成记号 |

结论：除了测试本身在查只增，真正靠「只增」的只有存盘的编码缓存，它这次本来就退役。

## 九、每次状态变化都交单子（第二十五节第 2 条）

现状：`Doc.onChanges` 已经在落定、取消、退回、撤销、重做时都发（刀 2 做的），单子里有每张表动了哪些行、加了哪些行、少了哪些行、哪些列，以及加了、少了哪些块。

这次加的：

```ts
interface TokenChange {
  readonly block: Block;
  readonly table: string | null;     // null = 整块的记号
  readonly column: string | null;    // null 且 table 不是 null = 这张表的行
  readonly from: Token;
  readonly to: Token;
}
interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly blocksAdded: readonly Block[];
  readonly blocksRemoved: readonly Block[];
  readonly tokens: readonly TokenChange[];                        // 新加：碰过的记号从哪个变成哪个
  readonly docToken: { readonly from: Token; readonly to: Token } | null;   // 新加
}
```

**一段当中，有人要记号时铸的新记号不进单子**：要的人当场就拿到了；这一段结束时，单子里的 `from` 是这一段开始时的，`to` 是结束时的。

**装进来一块、换了来源，不是 `Doc` 里的变化**，由 `ProjectFile` 自己发：

```ts
type FileEvent =
  | { readonly why: "load"; readonly block: string; readonly token: Token }     // 记号 = 文件的戳，没变
  | { readonly why: "source"; readonly restamped: readonly { readonly block: string; readonly from: Token; readonly to: Token }[] };
file.onEvent(cb: (e: FileEvent) => void): () => void;
```

派生数据那个库两个都听：`doc.onChanges` 和 `file.onEvent`。

## 十、会记账的读（第二十五节第 3 条）

```ts
type ReadRecorder = (r: { readonly block: string; readonly array: string; readonly token: Token }) => void;

interface Reads {
  /** 手上有的才给：装着的块里数的那几种列，给 0 拷贝的视图（只到 table.end 那几行，下一次写之前有效）。没装 = NOT_LOADED。 */
  peek(block: string, array: string): { readonly data: Numbers; readonly token: Token } | typeof NOT_LOADED;
  /** 装着的整块字节（几何、画）。 */
  bytes(block: string): { readonly data: Uint8Array; readonly token: Token } | typeof NOT_LOADED;
  /** 从文件拿（装着的块也行，给拷贝）。 */
  take(block: string, arrays: readonly string[]): Promise<Map<string, Taken>>;
}
file.reads(record: ReadRecorder): Reads;
```

- 每读一个数组，连同记号报给 `record`。没在算东西的人直接用 `file.take`，不记。
- **为什么是每次算东西递一个，不是全局设一个「正在算的那一份」**：`take` 是异步的，两份派生数据可能同时在等。全局的那一个在 `await` 之后会指错人。
- 装着的块的列：记号是 `table.token(列)`（标记在就铸，8.2）。没装的块：记号是 `<戳>/<表>.<列>`。同一列的几个数组（值、`.has`、`.end`、`.data` / `.bytes`）共用这一列的记号。
- `peek` 只给数的列（f64、i32、u8、bool、引用）。文字、GUID、一串数的列在内存里不是一个连续的数组，只走 `take`（拷一份、文件的写法）（问题 16）。
- 数据层不替人留着读过的数组。手上有的只有装着的块；只读地取来的数组归拿的人，要留着是派生数据那个库的事。

## 十一、统筹点名的六件事

1. **对外的 .h，现状和提案各一份**：第十二节。
2. **哪些口子从同步变成异步**：第四节那张表。`lib/undo-tables` 一个都不变。
3. **记号在一步里什么时候铸最省**：写的时候只打标记，有人要记号或者这一段结束时才铸（8.2）。每次写多存一个布尔；每段每列最多铸一次。没有选「第一次写就铸」，因为同一帧里先写、读、再写会让记号说谎。
4. **谁在用「只增不减」**：只有存盘的编码缓存真靠它（这次退役）；其余是测试在查只增，跟着改（8.3）。
5. **存完之后怎么接着用新文件**：`adopt(回执, 新来源)`，先对目录再换；不对就不换（6.3）。
6. **锁着和解锁各能做什么**：5.2 那张表。

## 十二、.h

### 12.1 现状（3bb4c3f5，只列这次要动的）

```ts
// ── lib/binary-layout ──
export type Dtype = "F64" | "I32" | "U8" | "BOOL";
export type TensorData = Float64Array | Int32Array | Uint8Array;
export interface ZipCodec {
  deflateRaw(data: Uint8Array): Uint8Array;
  inflateRaw(src: Uint8Array, size: number): Uint8Array;
  inflateRawPrefix(src: Uint8Array, want: number): { readonly data: Uint8Array; readonly read: number };
}
export interface ZipRaw { method: 0 | 8; crc32: number; size: number; compressed: Uint8Array }
export type ZipEntryIn = { path: string; data: Uint8Array; store: boolean } | { path: string; raw: ZipRaw };
export declare function packEntry(data: Uint8Array, store: boolean, codec: ZipCodec): ZipRaw;
export declare function writeZip(entries: readonly ZipEntryIn[], codec: ZipCodec): Uint8Array;
export interface ZipEntryInfo { path; method; crc32; size; compressedSize; dataAt: number }
export declare class ZipFile {
  readonly bytes: Uint8Array;                      // 整份文件在内存里
  readonly stats: ZipReadStats;
  constructor(bytes: Uint8Array, codec: ZipCodec);
  entries(): readonly ZipEntryInfo[]; has(path): boolean; info(path): ZipEntryInfo;
  raw(path): ZipRaw; read(path): Uint8Array; readPrefix(path, n): Uint8Array;
}
export interface WriteOptions { readonly first?: readonly string[] }

// ── lib/undo-tables ──
export declare class Doc<H = unknown> {
  writeGate: ((commandName: string) => string | null) | null;
  loadBlock(id, kind, decls, data: ReadonlyMap<string, LoadTable>): Block;
  loadBytesBlock(id, kind, bytes): Block;
  addBytesBlock(step, id, kind, bytes): Block;
  replaceBytes(step, id, bytes): Block;
  get version(): number;          // 只增，工作台不算
  get contentId(): number;        // 跟着撤销换回去
  isDirty(): boolean;
  markSaved(): void;              // 有一步开着 = 抛
  onChanges(cb: (c: Changes) => void): () => void;
  /* begin / 撤销栈 / selfCheck … 不变 */
}
export declare class Block { get version(): number; /* … */ }
export declare class Table {
  get version(): number;
  columnVersion(name: string): number;
  /* 读写 … 不变 */
}
export interface ColumnDecl { /* … */ readonly unit?: string; readonly fileAs?: "i32" }
export interface LoadColumn { num?; vals?; has? }
export interface LoadTable { rows: number; columns: ReadonlyMap<string, LoadColumn> }
export interface Changes { why: "commit" | "cancel" | "rewind" | "undo" | "redo"; tables; blocksAdded; blocksRemoved }

// ── lib/file-format ──
export interface CartridgeOptions { codec; savedBy; devChecks?; doc?; mintGuid? }
export interface SaveOptions { passThrough: ReadonlyMap<string, Uint8Array | null>; writeAnyway?: boolean }
export interface SaveResult { bytes: Uint8Array; stats: { encoded; reused; copied }; issues }
export declare class Cartridge {
  readonly doc: Doc;
  static open(bytes: Uint8Array, opts: CartridgeOptions): Cartridge;
  static create(opts: CartridgeOptions): Cartridge;
  blocks(): BlockInfo[]; block(id): BlockInfo; isLoaded(id): boolean; ignored(): readonly string[];
  passThrough(): Map<string, Uint8Array>;
  readStats(): ReadStats;
  directory(id): Directory;
  take(id, names): Map<string, Tensor>;
  load(id): Block; loadAll(): void;
  table(id, name): Table; bytesOf(id): Uint8Array;
  resolve(guid): string | null; linksOf(id): BlockLinks | null;
  scanUses(): { blocks; compressedRead; inflated; ms };
  usersOf(guid): UsersAnswer;
  refRow(step, id, guid): number; addScene(step, opts?): string; addGeometry(step, kind, bytes, opts?): string;
  replaceGeometry(step, guid, bytes): void; addTexture(step, t): string; replaceTexture(step, guid, bytes): void;
  removeResource(step, guid): void;
  save(opts: SaveOptions): SaveResult;            // 存完自己 markSaved
  check(): ContractIssue[];
}
export declare function checkGeometryPackage(bytes: Uint8Array): GeometryIssue[];
```

### 12.2 做成的样子（第二段乙后一半交工时照代码重写，代替原来的提案）

> edited by Claude Opus 5.5 2026-11-17（第二段乙后一半，统筹第二十七节「提案 .h 照做成的改写」）。原来的提案在提交 a651ab8d 里。
> 下面是 tsc 从代码生成的声明（`--declaration --emitDeclarationOnly`），只留三个库的入口 `index.ts` 导出的东西，去掉私有成员和下划线开头的库内方法；
> `lib/undo-tables` 只留这一段动过的几份（时间线那份没列，没变）。生成脚本不进仓，重打 = 同样的 tsc 命令加这三条筛法。

和提案对不上的地方：

1. `ProjectFile` 多了 `block`、`isLoaded`、`ignored`、`issues`、`linksOf`、`usersOf`、`derivedEntries`：只读那一份原来就有的口子，能改的这一份照样给；`issues()` 是第二十八节加的。
2. `ProjectReader` 多了 `issues()` 和 `onEvent`；`FileEvent` 多了 `why: "issues"`（第二十八节：只读的路也查规矩，查出来不拒读，进 `issues()`、发一份单子）。
3. 格子：`Grid` 多了 `step`，`gridStep` 拿掉。数据层不读 "1e-6 m" 这种字（那是文件的语义），`lib/file-format/schema.ts` 的 `cellSize` 读好递进去；数据层只查 unit 不空、step 是正的有限数、bits 是 32 或 64。
4. 规矩只有一份：`rules.ts` 的 `checkBlock` 吃一个 `BlockView`（`decodedView` 给只读的路、`blockView` 给装着的块），两条路同一份规矩；按 GUID 查种类也只有一份（`rules.ts` 里的 `commonIndex`，库内用，不从入口导出）。
5. 错误类住 `errors.ts` 一份，只读的入口 `read-only.ts` 也导出（它不 import `lib/undo-tables`，第 83 条）。
6. 「文字的数组」并进了 `table-arrays.ts`（表 ↔ 数组的编解码只有这一份）；块本身读不懂 = `BlockFormatError`，进 `issues()` 时的码是 `block-format`。
7. `lib/binary-layout` 的入口补导出 `WriteOptions`（提案里是导出的，做的时候入口漏了）。
8. `peek` 只给数的列（问题 14）；文字、GUID、一串数的列 = 抛，叫走 `take`。

```ts
// ════════ lib/binary-layout ════════

// ── crc32.ts ──
export declare function crc32(data: Uint8Array): number;

// ── safetensors.ts ──
export type Dtype = "F64" | "I64" | "I32" | "U8" | "BOOL";
export type TensorData = Float64Array | BigInt64Array | Int32Array | Uint8Array;
export interface Tensor {
  readonly dtype: Dtype;
  readonly shape: readonly number[];
  readonly data: TensorData;
}
/** 头里写的一个数组：数据在数据段里的起止（相对数据段开头）。dtype 照文件里写的（官方的种类都认得，契约只用其中四种）。 */
export interface ArrayInfo {
  readonly name: string;
  readonly dtype: string;
  readonly shape: readonly number[];
  readonly begin: number;
  readonly end: number;
}
export interface SafeHeader {
  /** 头一共多少字节（8 + JSON 的长度）= 数据段从哪开始。 */
  readonly headerBytes: number;
  readonly arrays: ReadonlyMap<string, ArrayInfo>;
  readonly meta: Readonly<Record<string, string>>;
}
export interface WriteOptions {
  /** 排在最前面的数组（照给的先后；不在 tensors 里的跳过）。别的照官方库的排法接在后面。 */
  readonly first?: readonly string[];
  /** 给了名字：first 那几个之后放一个这个名字的 U8 全零数组，把后面的垫到 8 的倍数（用不着就不放）。 */
  readonly padAfterFirst?: string;
}
export declare function writeSafetensors(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>, opts?: WriteOptions): Uint8Array;
/** 头一共多少字节：给开头 8 个字节就够。 */
export declare function headerSize(first8: Uint8Array): number;
/** 读头。bytes 至少要有 headerSize 那么长（后面的数据可以没有）；totalSize = 整个文件多长（核数据段正好用完）。 */
export declare function parseHeader(bytes: Uint8Array, totalSize: number): SafeHeader;
/** 取一个数组（拷一份：对齐、不和整个文件共用底层）。bytes 要有到这个数组结尾那么长。 */
export declare function tensorAt(bytes: Uint8Array, h: SafeHeader, name: string): Tensor;
/** 整个文件读进来：头 + 每个数组。 */
export declare function readSafetensors(bytes: Uint8Array): {
  readonly header: SafeHeader;
  readonly tensors: ReadonlyMap<string, Tensor>;
};

// ── source.ts ──
/** 按范围读的来源。 */
export interface ByteSource {
  /** 一共多少字节。 */
  readonly size: number;
  /** 给回 [offset, offset + length) 这一段：一份新的、正好这么长。越界 = 拒。 */
  read(offset: number, length: number): Promise<Uint8Array>;
}
/** 一段一段写的去处。 */
export interface ByteSink {
  /** 写一段（调的人写完之前不改这一段）。写不进去 = 抛。 */
  write(chunk: Uint8Array): Promise<void>;
}
/** 手上整份字节当来源。reads = 读过的每一段 [offset, length]，照先后。 */
export declare function memorySource(bytes: Uint8Array): ByteSource & {
  readonly reads: readonly (readonly [number, number])[];
};
/** 一个 Blob（浏览器里选的文件、Node 的 Blob）当来源：每次读切一片。 */
export declare function blobSource(blob: Blob): ByteSource;
/** 写进内存。bytes() = 到现在写的全部拼起来；writes = 每次写了多长。 */
export declare function memorySink(): ByteSink & {
  bytes(): Uint8Array;
  readonly writes: readonly number[];
};

// ── zip.ts ──
type MaybePromise<T> = T | Promise<T>;   // 本文件里的，不导出
/** 递进来的压缩和解压（都是 raw deflate，没有 zlib / gzip 的头）。同步、异步都行。 */
export interface ZipCodec {
  /** 压一份。同样的输入要给同样的字节（存盘「同样的内容写出同样的字节」靠它）。 */
  deflateRaw(data: Uint8Array): MaybePromise<Uint8Array>;
  /** 整个解开。size = zip 目录里写的解开后的大小（可以拿来一次分配）；解出来多了少了，这一层会再核。 */
  inflateRaw(src: Uint8Array, size: number): MaybePromise<Uint8Array>;
  /** src 是一段压过的流的开头，可能没完：能解出来的都解出来（不够不算错）。 */
  inflateRawPartial(src: Uint8Array): MaybePromise<Uint8Array>;
}
export interface ZipEntryInfo {
  readonly path: string;
  readonly method: 0 | 8;
  readonly crc32: number;
  /** 解开以后多大。 */
  readonly size: number;
  readonly compressedSize: number;
  /** 本地头在整个 zip 里从哪开始。 */
  readonly headerAt: number;
}
/** 读了多少：目录、压过的字节、解出来的字节、原样抄走的字节。 */
export interface ZipReadStats {
  directoryBytes: number;
  compressedRead: number;
  inflated: number;
  rawCopied: number;
}
/** 来源读不出来：哪个条目（目录 = "(end record)" / "(central directory)"）、哪一段。原来的错误在 cause。 */
export declare class SourceReadError extends Error {
  readonly path: string;
  readonly offset: number;
  readonly length: number;
  constructor(path: string, offset: number, length: number, cause: unknown);
}
/** 读 zip：只认上面那种写法能写出来的形状（没有注释、没有 zip64、没有加密）。 */
export declare class ZipReader {
  readonly source: ByteSource;
  readonly stats: ZipReadStats;
  /** 只读文件末尾：目录的结尾 + 中央目录。 */
  static open(source: ByteSource, codec: ZipCodec): Promise<ZipReader>;
  /** 中央目录里的先后。 */
  entries(): readonly ZipEntryInfo[];
  has(path: string): boolean;
  info(path: string): ZipEntryInfo;
  /** 整个条目解开，核 CRC。同一个条目同时被要两次只读一次（后来的拿一份拷贝）。 */
  read(path: string): Promise<Uint8Array>;
  /** 开头至少 n 个字节（n ≥ 整个条目 = read，核 CRC；不然解到够了就停，不核 CRC——没解完核不了）。 */
  readPrefix(path: string, n: number): Promise<Uint8Array>;
}
/** 一段一段写 zip。条目的先后照调的先后；同一个路径两次 = 抛。 */
export declare class ZipWriter {
  /** chunk = 抄压过的字节时每段多大（默认 1 MiB）。 */
  constructor(sink: ByteSink, codec: ZipCodec, opts?: {
    readonly chunk?: number;
  });
  /** 压好写一段（store = 不压）。crc 给了就不再算。 */
  add(path: string, data: Uint8Array, store: boolean, crc?: number): Promise<ZipEntryInfo>;
  /** 从另一份 zip 原样抄一个条目压过的那一段，一段一段，不解开、不核 CRC（as = 换个路径）。 */
  copy(from: ZipReader, path: string, as?: string): Promise<ZipEntryInfo>;
  /** 写中央目录和目录的结尾。之后不能再写。 */
  finish(): Promise<{
    readonly entries: readonly ZipEntryInfo[];
    readonly size: number;
  }>;
}

// ════════ lib/undo-tables ════════

// ── changes.ts ──
export interface TableChanges {
  readonly rows: Int32Array;
  readonly added: Int32Array;
  readonly removed: Int32Array;
  readonly columns: readonly string[];
  readonly columnsAdded: readonly string[];
  readonly columnsRemoved: readonly string[];
}
/** 一个记号从什么变成什么。table = null：整块的记号；table 有、column = null：这张表「有哪些行」的记号。 */
export interface TokenChange {
  readonly block: Block;
  readonly table: string | null;
  readonly column: string | null;
  readonly from: Token;
  readonly to: Token;
}
/** 一次发布（落定 / 取消 / 退回 / 撤销 / 重做）动了什么。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly blocksAdded: readonly Block[];
  readonly blocksRemoved: readonly Block[];
  /** 碰过的记号从哪个变成哪个（从上一次发布到这一次）。 */
  readonly tokens: readonly TokenChange[];
  /** 整份工件的记号变了（只有碰了工件的步落定、撤销、重做它才会变）。没变 = null。 */
  readonly docToken: {
    readonly from: Token;
    readonly to: Token;
  } | null;
}

// ── decl.ts ──
export type ColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints";
export interface ColumnDecl {
  readonly name: string;
  readonly type: ColumnType;
  readonly width?: number;
  readonly optional?: boolean;
  readonly ref?: string;
  readonly unit?: string;
  readonly fill?: number | string | null;
  /** 整数格的列：内存里放 f64 的整数格数。这里写的是新建时的格子；装进来的列带文件里的格子。和 unit 不同时写（格子的 unit 就是这一列的单位）。 */
  readonly grid?: Grid;
  readonly meta?: Readonly<Record<string, unknown>>;
}
/** 一列的格子：unit 原样的字（"1e-6 m"），step = 一格多少（递进来的人照 unit 算好），bits = 文件里的整数宽度。 */
export interface Grid {
  readonly unit: string;
  readonly step: number;
  readonly bits: 32 | 64;
}
/** 格子的三样：不合 = 说哪里不合；合 = null。unit 的字不在这里读（文件的语义），只要不空。 */
export declare function gridProblem(g: unknown): string | null;
export interface TableDecl {
  readonly name: string;
  readonly guid: boolean;
  readonly columns: readonly ColumnDecl[];
}
/** 一格的值：数 / 一小串数（width > 1 或 ints）/ 文字 / GUID / null（optional 的「没有」）。 */
export type CellValue = number | readonly number[] | string | null;
/** 列的声明不合 → 抛（说清哪张表哪一列哪一条）。不查 ref 指着的表在不在（那是块一级的事，checkBlockDecls）。 */
export declare function checkColumnDecl(d: ColumnDecl, table: string): void;
/** 一张表的声明不合 → 抛。 */
export declare function checkTableDecl(t: TableDecl): void;
/** 一块里的几张表：表名不重复、ref 指着的表在同一块里（跨块一律用 GUID，施工单第十二节）。 */
export declare function checkBlockDecls(tables: readonly TableDecl[]): void;

// ── doc.ts ──
/** 数据层只认这一种块的分类：工作台（选区这类）。碰它的步不换整份工件的记号；锁着也能写。 */
export declare const WORKBENCH_KIND = "workbench";
export interface DocOptions {
  /** 开发和测试：每次发布、每次开新的一步时做影子比对（答 4 第 4 层）。正式运行关。 */
  readonly devChecks: boolean;
  /** 内核的令牌泄漏报警（令牌没落定 / 取消就被回收）。不给 = 内核默认（console.error）。 */
  readonly onTokenLeak?: (label?: string) => void;
  /** 撤销记录的配额（字节）。不给 = 128 MB（三维现在的数）。 */
  readonly quotaBytes?: number;
  /** 只给测试用的出错口子（第 18 条）：撤销 / 重做时，每张表翻之前调；抛 = 「这张表出错了」。正式运行永远不给。 */
  readonly testFault?: (where: {
    kind: "undo" | "redo";
    table: string;
    nth: number;
  }) => void;
}
export interface CommitProblem {
  readonly block: string;
  readonly table: string;
  readonly row: number;
  readonly why: "still-referenced" | "nan" | "has-but-value";
  readonly column?: string;
}
/** 落定被拒：这一步删掉的行还被指着，或者经成批改写进了不是数的值、标成「没有」的格里写了值。表原样不动，这一步只剩取消。 */
export declare class CommitRefusedError extends Error {
  readonly problems: readonly CommitProblem[];
  constructor(problems: readonly CommitProblem[]);
}
interface CellRec {
  col: Column;
  n: number;
  rows: Int32Array;
  num: Float64Array | Int32Array | Uint8Array | null;
  vals: unknown[] | null;
  has: Uint8Array | null;
}
/** 记号的另一边：翻的时候和列（含「活着」那一列）现在的记号对调。 */
interface ColTok {
  col: Column;
  other: Token;
}
interface TableRec {
  table: Table;
  cols: Column[] | null;
  cells: CellRec[];
  toks: ColTok[];
}
/**
 * 块整份进出（刀 3 改：以前记整张名单、对调整张名单，撤销一步会把那一步之后装载进来的块一起换掉——第 66 条）。
 * 现在只记这一步加了哪几份（came）、拿掉了哪几份（gone）。翻 = 拿掉 came、放回 gone，再把两边对调（自反）。
 */
interface BlocksRec {
  came: Block[];
  gone: Block[];
}
/** 装载一块的数据：每张表几行、每列的数组（Doc.loadBlock）+ 这张表「有哪些行」的记号（文件的戳）。 */
export interface LoadTable {
  readonly rows: number;
  readonly columns: ReadonlyMap<string, LoadColumn>;
  readonly rowsToken: Token;
}
/** 装载的数据过不了自检：整份不要，文件里什么都没多。 */
export declare class LoadRejectedError extends Error {
  readonly issues: readonly Issue[];
  constructor(block: string, issues: readonly Issue[]);
}
export declare class Step<H = unknown> {
  /** 这一步里跑过的指令（第一条 = begin 时给的）。 */
  readonly commands: Command[];
  constructor(doc: Doc<H>, token: WriteToken, command: Command, host: H | undefined);
  /** open = 能写；refused = 落定被拒、只剩取消；closed = 落定或取消过了。 */
  get state(): "open" | "refused" | "closed";
  /** 一步里的又一条指令（描述）。 */
  note(command: Command): void;
  /** 退回这一步开始时的样子，令牌还开着（拖动的每一帧）。返回（也发布）这一下的变动清单。 */
  rewind(): Changes;
  /**
   * 落定，进时间线。写了表、或者 counts（上层明说这一步算数，比如选区变了）→ 进栈；都没有 → 不进栈。
   * hostAfter = 撤销之后再重做时交回去的那一份。返回（也发布）这一步的变动清单。
   */
  commit(opts?: {
    counts?: boolean;
    label?: string;
    hostAfter?: H;
  }): Changes;
  /** 取消：退回去，不留痕迹，令牌关掉。落定被拒之后也走这里。返回（也发布）这一下的变动清单。 */
  cancel(): Changes;
}
type Store = Float64Array | Int32Array | Uint8Array;
export declare class Doc<H = unknown> implements TablesHost, TimelineDocHooks {
  /** 写门：照画画内核，按指令名问。返回原因 = 不让。修改锁不走这里（setLocked）。 */
  writeGate: ((commandName: string) => string | null) | null;
  constructor(opts: DocOptions);
  get blocks(): ReadonlyMap<string, Block>;
  block(id: string): Block | undefined;
  /** 加一块：一组表（比如新建一棵树），走那一步、能撤销。声明不合 / id 重了 = 抛，什么都没动。 */
  addBlock(step: Step<H>, id: string, kind: string, tables: readonly TableDecl[]): Block;
  /** 加一块：只有一份字节（一张画、一份几何的包），走那一步、能撤销。bytes 交进来就归数据层，不许再改。token = 这份字节的戳（lib/file-format 算好递进来）。 */
  addBytesBlock(step: Step<H>, id: string, kind: string, bytes: Uint8Array, token: Token): Block;
  /**
   * 换掉一整块字节（施工单附二第 48 条、第十九节第 1 条）：是一步。旧的那一份整份留在记录里，撤销之后逐字节是原来的。
   * 换上来的是一个新的块对象（id、kind 不变）。还没有这个 id、或者它是一组表 = 抛，什么都没动。
   */
  replaceBytes(step: Step<H>, id: string, bytes: Uint8Array, token: Token): Block;
  /** 删一块：整份交给记录（不拷）。 */
  removeBlock(step: Step<H>, id: string): void;
  /**
   * 装载一块表（第 2 集刀 3、施工单第十六节「统筹先定的几处」）：从现成的数组直接建，不是一步——不进撤销栈、
   * 整份工件的记号和「改过了」都不变（第 66 条）。有没有一步开着都行：它不属于那一步，退回、取消都不拿掉它。
   * 装进来的行号 0..n-1 全活着。整份跑一遍自检，不过 = LoadRejectedError，文件里什么都没多。id 重了 = 抛。
   * token = 这一块的戳；每列、每张表的行的戳在 data 里（第二段乙：装进来那一下和只读的路算好的对得上）。
   * 修改锁不在这里拦（归上层）。
   */
  loadBlock(id: string, kind: string, decls: readonly TableDecl[], data: ReadonlyMap<string, LoadTable>, token: Token): Block;
  /** 装载只有一份字节的块：同上，不是一步。token = 这份字节的戳。 */
  loadBytesBlock(id: string, kind: string, bytes: Uint8Array, token: Token): Block;
  /** 整份工件的记号（工作台不算）。一步开着、这一段写过工件 = 每次问都铸新的（内容在变）。 */
  get token(): Token;
  /** 改过了 = 现在的记号 ≠ markSaved 记下的。 */
  isDirty(): boolean;
  /** 上层确认存好之后调：记下存盘那一刻的记号（lib/file-format 的回执里那个）。有没有一步开着都行。 */
  markSaved(token: Token): void;
  /** 修改锁（工件那一层）。 */
  get locked(): boolean;
  /** 锁上 / 解开。锁着：写工件的块、加删换工件的块 = LockedError（表没动）；撤销、重做翻到碰了工件的步 = LockedError（游标不动）。
   *  有一步开着、这一段写过工件时锁 = 抛（先落定或取消）。 */
  setLocked(locked: boolean): void;
  /** 每次发布都发（落定、取消、退回、撤销、重做）。返回 = 不再听。 */
  onChanges(cb: (c: Changes) => void): () => void;
  get openStep(): Step<H> | null;
  /** 拿令牌。同一个文件同时只有一步开着（第二步 = 当场抛）。写门不让 = WriteRefusedError。 */
  begin(command: Command, host?: H): Step<H>;
    counts?: boolean;
    label?: string;
    hostAfter?: H;
  }): Changes;
  /** 完整自检（开发和测试用；正式运行不在热路径上调）。 */
  selfCheck(): Issue[];
  /** 第 9 条用：现在记账的日志缓冲区占多少字节（不是进程内存）。 */
  debugLogBytes(): number;
  /** 测试用：下一次撤销 / 重做要翻的那一步的记录里有多少（格数、几张表、几处换了列）。没有 = null。 */
  debugRecordStats(dir: "undo" | "redo"): {
    cells: number;
    tables: number;
    structure: number;
    blocks: boolean;
    counts: boolean;
  } | null;
}

// ── table.ts ──
/** 只读的一串数：只有下标读和长度（答 4 第 2 层：没有下标赋值、没有 set / fill）。 */
export interface Numbers {
  readonly length: number;
  readonly [i: number]: number;
}
export type Guid = string;
type Store = Float64Array | Int32Array | Uint8Array;
/** 自检报的一条。code 是固定的英文短名，攻击清单按它预期。 */
export interface Issue {
  readonly code: "dangling-ref" | "ref-count" | "dup-guid" | "nan" | "range" | "has-but-value" | "bad-text" | "free-set" | "column-length";
  readonly block: string;
  readonly table: string;
  readonly row?: number;
  readonly column?: string;
  readonly detail: string;
}
/** 成批改的视图（答 4 第 3 层）。这一段结束（退回、落定、取消）、这张表加了行或删了行（含长大）/ 加列 / 删列 / 又拿了一个视图之后失效（第十三节红三）。 */
export declare class TouchView {
  /** 声明的行，去过重，照给的先后。 */
  readonly rows: Int32Array;
  readonly width: number;
  readonly column: string;
  /** 可以直接写的整列数组，只许写 rows 里的行（写到别的行 = 最晚在下一次发布时被开发模式的比对抓到）。失效之后取它 = 抛。 */
  get data(): Float64Array;
  /** 经句柄写一行（当场查：视图还有效、这一行声明过）。不查 NaN（发布时查，第十二节第 5 条）。 */
  set(row: number, values: number | ArrayLike<number>): void;
/** 一块里的表都在这；表的 ref 只指同一块里的表。 */
export declare class Block {
  readonly id: string;
  readonly kind: string;
  readonly tables: ReadonlyMap<string, Table>;
  /**
   * 只有一份字节的块（一张画、一份几何的包；第 2 集刀 3、施工单第十九节第 1 条）：没有表。
   * 交进来就归数据层，谁都不许再改（开发模式在每次发布时逐字节比，改了 = 抛）；要换 = Doc.replaceBytes，是一步。
   * 一组表的块 = null。
   */
  readonly bytes: Uint8Array | null;
  /** 记号（同记号 ⇒ 同内容）。写过、还没铸 → 现在铸一个新的；这一块的表上有可写的视图开着时，每次都铸新的。存盘时「没变的块从来源抄」看它。 */
  get token(): Token;
  constructor(id: string, kind: string, decls: readonly TableDecl[] | null, host: TablesHost, bornGen: number, bytes?: Uint8Array | null, token?: Token);
}
/** 装载用：一列现成的数组（数值列 = num，按行连着 width 个；文字 / GUID / 一串数 = vals；可以没有的列另给 has）+ 这一列的记号（文件的戳）
 *  + 整数格的列在文件里的格子（声明了 grid 的列必须给；别的列不许给）。 */
export interface LoadColumn {
  readonly num?: Float64Array | Int32Array | Uint8Array;
  readonly vals?: readonly unknown[];
  readonly has?: Uint8Array;
  readonly token: Token;
  readonly grid?: Grid;
}
export declare class Table {
  readonly decl: TableDecl;
  readonly name: string;
  readonly block: Block;
  get end(): number;
  get count(): number;
  /** 这一列的记号（同记号 ⇒ 同内容）。写过、还没铸 → 现在铸一个新的；这一列上有可写的视图开着时，每次都铸新的。「活着」变了每一列都算变了。 */
  token(name: string): Token;
  /** 这张表「有哪些行」的记号（加行、删行就换）。 */
  get rowsToken(): Token;
  /** 整数格的列：它的格子（新建 = 声明里的；装进来 = 文件里的）。别的列 = null。 */
  grid(name: string): Grid | null;
  alive(row: number): boolean;
  hasColumn(name: string): boolean;
  get columns(): readonly ColumnDecl[];
  /** 整列，行号 × width + 分量。0 拷贝；表长大以后要重新取。空位那几格的值没有意义。 */
  col(name: string): Numbers;
  /** optional 列的「有没有」（0 / 1）。 */
  has(name: string): Numbers;
  text(name: string, row: number): string;
  ints(name: string, row: number): readonly number[];
  guid(row: number): Guid;
  /** 某一列（任何类型）的 guid 值。 */
  guidAt(name: string, row: number): Guid;
  /** 这一行现在被几处指着（活着、有值的 ref 格才算）。 */
  refCount(row: number): number;
  /** 加一行，取最靠前的空位。values 里没给的列填 fill；给了不认识的列名 = 当场抛、表没动。GUID 表必须给 guid。返回行号。 */
  addRow(step: unknown, values?: Readonly<Record<string, CellValue>>): number;
  /**
   * 删一行：整行的格都扣进记录（值留在原地，但死掉以后没有意义；复活时从记录里来——第十三节红一），再把「活着」写成 0。
   * 还被指着也可以删，但这一步落定时它必须没人指着（第十二节第 1 条）。这张表交出去的可写视图全部失效（红三）。
   */
  deleteRow(step: unknown, row: number): void;
  /** 改一格。当场查：行活着、类型对、范围对、不是 NaN、没有落单的代理项、ref 指着活着的行。「没有」只能写 null（可以没有的列）。不合 = 抛，表没动。 */
  set(step: unknown, name: string, row: number, value: CellValue): void;
  /** 一次交一批值（整数的列走这条）：先把每一格都查完，全合才写；有一格不合 = 抛，表没动。可以没有的列：写了就是「有」（0 也是有）。 */
  setMany(step: unknown, name: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /**
   * 成批改，只给 f64 列（第十二节第 5 条）：先声明行，表把旧值扣下（重复的行只扣一次），交出可直接写的视图。
   * 要改的行必须活着、这一列有值（第十三节红三），有一行不满足 = 当场抛、表没动；要给没有值的行写值，用 set / setMany。
   * 不是数的值在落定时查碰过的格。这张表上之前拿的视图同时失效（一帧只拿一次）。
   */
  touch(step: unknown, name: string, rows: ArrayLike<number>): TouchView;
  /** 加一列：每个活着的行填 fill（空位填 0）。同名 = 当场抛。非 optional 的 ref 列只能加在空表上。 */
  addColumn(step: unknown, decl: ColumnDecl): void;
  /** 删一列：整列交给记录（不拷）。不存在 = 当场抛；guid 删不了。是 ref 列的话，被它指着的行的数跟着减。 */
  removeColumn(step: unknown, name: string): void;
}

// ── token.ts ──
export type Token = string;
/** 铸一个新的记号：整个进程里不会再出现第二次。 */
export declare function mintToken(): Token;
/** 锁着时碰了工件（家族修改锁标准；施工单第二十一节第 2 条）。抛的那一下什么都没动。 */
export declare class LockedError extends Error {
  /** 被拒的是什么（英文短语，给开发看）。 */
  readonly what: string;
  constructor(what: string);
}

// ════════ lib/file-format ════════

// ── block-codec.ts ──
export interface EncodeOptions {
  readonly what: string;
}
/** 内存里的一块 → .safetensors 的字节。只读，不改表。 */
export declare function encodeTablesBlock(p: Block, opts: EncodeOptions): Uint8Array;
/**
 * 写一份几何的块（整块字节；数组由调的人直接算出来，第十九节第 1 条）。这里只管排法：每个 `<表>.guid` 排最前面、万一要垫就接一个 padding，
 * 别的照官方库的排法接在后面（施工单第二十节第 1 条、第二十六节第 2 条）。省不省列、写什么说明由调的人定，结构由 checkGeometryBlock 查。
 */
export declare function encodeGeometryBlock(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array;

// ── errors.ts ──
/** 这份文件（或其中一块）打不开 / 存不了：明说哪一块、为什么。 */
export declare class FileFormatError extends Error {
  constructor(message: string);
}
/** 一块的 file 有值，那个条目却不在工程文件里（第 58、65 条）。 */
export declare class BlockMissingError extends FileFormatError {
  readonly block: string;
  readonly path: string;
  constructor(block: string, kind: string, path: string);
}
/** 这一块没整块装进来（第 67、69 条）：不是空的，是不知道。 */
export declare class NotLoadedError extends FileFormatError {
  readonly block: string;
  constructor(block: string, what: string);
}
/**
 * 契约的规矩有毛病，这一下做不了：装成能改的（这一块有毛病，第二十八节第 4 条）、开发模式每一步之后、存盘时（这次要重新编码的块，什么都没写）。
 * when = 哪一个时候（报错的开头）。读不因为这个拒（第二十八节第 3 条：毛病进 issues()）。
 */
export declare class ContractError extends FileFormatError {
  readonly issues: readonly ContractIssue[];
  constructor(issues: readonly ContractIssue[], when?: string);
}
/** adopt 的新来源和回执对不上（第二十二节第 5 条）：点名第一条对不上的条目；旧来源照用。 */
export declare class AdoptMismatchError extends FileFormatError {
  readonly path: string;
  constructor(path: string, detail: string);
}

// ── geometry-check.ts ──
/** 曲线参数：一起有、一起没有（第十九节第 2 条，这一刀写死）。 */
export declare const CURVE_HAS_GROUP: readonly string[];
export interface GeometryIssue {
  readonly array: string;
  readonly detail: string;
}
/** 查一份几何的块。bytes = 整份 .safetensors。读不开（头坏了）也是一条。 */
export declare function checkGeometryBlock(bytes: Uint8Array): GeometryIssue[];

// ── omitted.ts ──
export interface Omitted {
  readonly dtype: Dtype;
  /** 去掉行那一维之后的形状：[] = 一行一个数，[3] = 一行三个。 */
  readonly rowShape: readonly number[];
  readonly value: number;
}
/** 写成说明里的那一段文字（同样的内容同样的字节）。 */
export declare function omittedText(o: Omitted): string;
/** 读说明里的那一段文字。不合 = 抛 Error（what = 说是哪一条）。 */
export declare function parseOmitted(text: string, what: string): Omitted;
/** 照说明铺满 rows 行。 */
export declare function fillOmitted(o: Omitted, rows: number): Tensor;

// ── paths.ts ──
/** 契约的号。文件里写的不是它 = 明说打不开（第 28 条）。 */
export declare const CONTRACT = 3;
/** 第二节「约定」：写在清单里，读的时候和这里逐条比（第 64 条）。 */
export declare const CONVENTIONS: Readonly<Record<string, string>>;
export declare const MANIFEST_PATH = "manifest.json";
export declare const THUMBNAIL_PATH = "thumbnail.jpg";
export declare const WORKPIECE_DIR = "workpiece/";
export declare const WORKBENCH_DIR = "workbench/";
export declare const DERIVED_DIR = "derived/";
export declare const COMMON_PATH = "workpiece/common.safetensors";
/**
 * 一块（common 或一棵树）里名单用的数组，排在文件的最前面：取名单只解开头（契约第三稿第三节、施工单第二十节第 1 条）。
 * 先后按每个数的字节数从大到小（第二十七节第 11 条）：place_tree.tree（I32）、entity.guid（U8，每行 16 个）、entity.absent（BOOL），
 * 后面接 PADDING 把别的数组垫到 8 的倍数。
 */
export declare const NAMES_FIRST: readonly ["place_tree.tree", "entity.guid", "entity.absent"];
/** 填充数组的名字（第二十七节第 12 条）：U8 全零，用不着就不写；读的人不理，也不算不认识的东西。 */
export declare const PADDING = "padding";
export type BlockKind = "common" | "tree" | "geometry" | "texture";
/** 资源类的组件里，大块数据在另一个条目里的：file 那一格就是那个条目在工程文件里的路径（路径是数据）。 */
export declare const BLOCK_OWNERS: Readonly<{
  readonly scene: "tree";
  readonly geometry: "geometry";
  readonly texture: "texture";
}>;
/** 新建的块默认的路径（只是默认；块的路径是 common 里 file 那一格的数据）。 */
export declare function defaultBlockPath(kind: "tree" | "geometry" | "texture", guid: string, ext?: string): string;
/** 一块的路径（common 里 file 那一格）：条目路径的写法 + 在 workpiece/ 下面 + 不是 common 自己。合 = null。 */
export declare function pathProblem(p: string): string | null;
/** 桌面的条目（workbench/…、thumbnail.jpg）：数据层不解释，没交回 = 拒存。 */
export declare const isDeskPath: (p: string) => boolean;
/** 派生数据的条目（derived/…）：数据层不解释，没交回 = 丢掉。 */
export declare const isDerivedPath: (p: string) => boolean;

// ── project-file.ts ──
export interface ProjectFileOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。同步、异步都行。 */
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
export interface SaveOptions {
  /** 去处。不能是来源本身（边读边往同一个文件里写会坏；数据层查不了，归上层）。 */
  readonly sink: ByteSink;
  /** workbench/… 和 thumbnail.jpg：字节 = 原样写；null = 明着说删。来源里有、这里没交代 = 拒存、点名（第 76 条）。 */
  readonly workbench: ReadonlyMap<string, Uint8Array | null>;
  /** derived/…：交了就原样写；来源里有、这里没交 = 丢掉，不拒。 */
  readonly derived?: ReadonlyMap<string, Uint8Array>;
  /** 另存一份：锁着也能存（家族标准：另存为永远可以）。 */
  readonly asCopy?: boolean;
  /** 有毛病也照样写（第二十节第 4 条的逃生口）：只许和 asCopy 一起用。毛病列在结果的 issues 里。 */
  readonly writeAnyway?: boolean;
}
export interface SaveReceipt {
  /** 编码那一刻整份工件的记号。markSaved 记的就是它。 */
  readonly token: Token;
  /** 写出去的每个条目（路径、校验码、大小、压过的大小、本地头在哪）。adopt 拿它对新文件。 */
  readonly entries: readonly ZipEntryInfo[];
  /** 每块在编码那一刻的记号，和它在新文件里的路径。 */
  readonly blocks: ReadonlyMap<string, {
    readonly path: string;
    readonly token: Token;
  }>;
  readonly asCopy: boolean;
}
export interface SaveResult {
  readonly receipt: SaveReceipt;
  /** encoded = 重新编码写的；copied = 从来源原样抄的。 */
  readonly stats: {
    readonly encoded: readonly string[];
    readonly copied: readonly string[];
  };
  /** 写出去的块里规矩没过的那几条（只有 writeAnyway 才会不是空的）：上层拿去告诉人。 */
  readonly issues: readonly ContractIssue[];
}
/** 每读一个数组，连同它的记号报一次（算派生数据的人记下读了什么）。 */
export type ReadRecorder = (r: {
  readonly block: string;
  readonly array: string;
  readonly token: Token;
}) => void;
export interface Reads {
  /** 手上有的才给：装着的块里数的那几种列（值、.has），0 拷贝的视图（只到 table.end 那几行，下一次写之前有效）。没装 = NOT_LOADED。 */
  peek(block: string, array: string): {
    readonly data: Numbers;
    readonly token: Token;
  } | typeof NOT_LOADED;
  /** 装着的整块字节（几何、画）。没装 = NOT_LOADED。 */
  bytes(block: string): {
    readonly data: Uint8Array;
    readonly token: Token;
  } | typeof NOT_LOADED;
  /** 从文件拿（装着的块也行，给拷贝）。 */
  take(block: string, arrays: readonly string[]): Promise<Map<string, Taken>>;
}
export declare class ProjectFile {
  readonly doc: Doc;
  /** 打开：只读末尾的目录、清单、common（块的名单）；哪一块都不装。生出来锁着。规矩的毛病不拒开（进 issues()）；块的名单读不出 = 打不开。 */
  static open(source: ByteSource, opts: ProjectFileOptions): Promise<ProjectFile>;
  /** 新的工程文件：不锁；common 是空的、已经装好（建资源要写 common）。 */
  static create(opts: ProjectFileOptions): ProjectFile;
  get locked(): boolean;
  /** 锁上。有一步开着而且写过工件 = 抛（先落定或取消）。装着的块留着（锁只拦写，不卸货）。 */
  lock(): void;
  unlock(): void;
  /** 现在有哪些块（common + 每个带 file 的资源）。common 装了看活的表，没装看来源。 */
  blocks(): BlockInfo[];
  block(id: string): BlockInfo;
  isLoaded(id: string): boolean;
  /** 读的时候、存盘时清理没装的块时没理的东西（第 27 条、第二十节第 2 条）。存的时候不写。 */
  ignored(): readonly string[];
  /** 来源里查出来的规矩的毛病（第二十八节第 3 条；新建的文件 = 空）。 */
  issues(): readonly ContractIssue[];
  /** 来源读了多少（新建的工程文件全是 0）。 */
  readStats(): ReadStats;
  /** 装进来一块、换了来源、查出了规矩的毛病。返回 = 不再听。 */
  onEvent(cb: (e: FileEvent) => void): () => void;
  /** 一块里有哪些数组、各多大。没装的块只解开头（第 70 条）；装了的看它现在的样子。不查规矩。 */
  directory(id: string): Promise<Directory>;
  /**
   * 点名取一块的几个数组（拷贝，文件的写法）。没有这个数组 = 抛（第 68 条）。装着的块照它现在的样子，记号 = 这一列现在的记号；
   * 没装的照来源（第一次取一块整块读、查规矩，见 reader.ts）。
   */
  take(id: string, names: readonly string[]): Promise<Map<string, Taken>>;
  /** 会记账的读（第二十五节第 3 条）：每读一个数组，连同记号报给 record。每次算东西递一个（take 是异步的，全局的「正在算谁」会指错人）。 */
  reads(record: ReadRecorder): Reads;
  /**
   * 把一块整块装进来改。不是一步、不进撤销、不算改过（第 66 条）。锁着 = LockedError。读不了 / 这一块有规矩的毛病 = 抛，什么都没装，再要能重来。
   * 已经装了 = 返回那一个；同一块同时要两次 = 同一个 promise。
   */
  load(id: string): Promise<Block>;
  /** 全部装进来（只给工具和测试）。 */
  loadAll(): Promise<void>;
  /** 装好的块里的一张表。没装 = NotLoadedError（不是空的）。 */
  table(id: string, name: string): Table;
  /** 装好的整块字节（几何的块 = 不压的 .safetensors；画 = 原样的文件）。 */
  bytesOf(id: string): Uint8Array;
  /** 一个 GUID 在 common 里是什么（带哪种资源类的组件；"other" = 住在 common、不是资源）。找不到 = null（断的引用，第 57 条）。 */
  resolve(guid: string): string | null;
  /** 一块用到了外面的谁。没装、也没读过名单 = null。 */
  linksOf(id: string): BlockLinks | null;
  /** 把没装的块的名单读一遍（不装、不查规矩）。返回读了多少。 */
  scanUses(): Promise<ScanStats>;
  /** 谁在用这个 GUID（哪几块的名单里有它）。还有没读过的块 = complete false。 */
  usersOf(guid: string): UsersAnswer;
  workbenchEntries(): readonly string[];
  derivedEntries(): readonly string[];
  readEntry(path: string): Promise<Uint8Array>;
  /** 一行实体在一块里：已经有（住在这里或占位）就返回它，没有就加一行占位的。块要装着。 */
  refRow(step: Step, id: string, guid: string): number;
  /** 新的场景：common 里一行 + 一棵空的树（workpiece/trees/<GUID>.safetensors）。返回 GUID。 */
  addScene(step: Step, opts?: {
    readonly name?: string;
  }): string;
  /** 新的一份几何：先查这一块的结构（不过 = 抛，什么都没动），common 里一行 + 整块字节。 */
  addGeometry(step: Step, kind: string, bytes: Uint8Array, opts?: {
    readonly name?: string;
  }): string;
  /** 整份换掉一份几何（一步、能撤销，旧的整份留在记录里）。要装着（第 69 条）。 */
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void;
  /** 新的一张画 / 原图。ext 不带点（png / ora / jpg …）。 */
  addTexture(step: Step, t: {
    readonly value: string;
    readonly content: string;
    readonly media_type: string;
    readonly ext: string;
    readonly bytes: Uint8Array;
    readonly name?: string;
  }): string;
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void;
  /**
   * 删一个资源：它在 common 里的那一行和全部组件，和它的块（装着的话），同一步。
   * 删之前要知道没人用：usersOf 不完整 = 抛（先 scanUses）；有别的块在用 = 抛。common 自己里面的引用由 lib/undo-tables 落定时拦。
   */
  removeResource(step: Step, guid: string): void;
  /**
   * 存成一份新的工程文件，一段一段写进去处。只读表、不改表（第 62 条）；不记「存过了」（上层拿回执 markSaved）。同时只许一次。
   * 拒存 = 抛，去处一个字节都没写：锁着又不是另存、writeAnyway 没和 asCopy 一起、有一步开着、桌面文件没交代、有一块的条目不在、
   * 两个资源同一个路径、路径不合规矩、要重新编码的块（改过的表的块、没装但头里有不认识的东西的）规矩没过（writeAnyway = 照样写，毛病进结果）。
   * 写到一半来源或去处出错 = 抛，没有回执，「改过了」不变，再存一次照样能存（第 96 条）。
   */
  save(opts: SaveOptions): Promise<SaveResult>;
  /** 上层确认存好之后调：记下回执里的记号。之后「改过了」= 现在的记号 ≠ 它。回执不是这个文件出的 = 抛。另存的那一次记不记由上层定。 */
  markSaved(receipt: SaveReceipt): void;
  /**
   * 新文件成了来源（第二十二节第 5 条）：先读新来源末尾的目录，和回执逐条比路径、校验码、大小、压过的大小、本地头的位置；
   * 对不上 = AdoptMismatchError，旧来源照用。对上了：没装的块从新来源读；装着的块的来源记号换成回执里的（下次存盘没变的从新来源抄）；
   * 桌面、派生的名单换成新文件的。发一份 why: "source"，列出没装的块里戳变了的。
   */
  adopt(receipt: SaveReceipt, source: ByteSource): Promise<void>;
  /**
   * 契约的自检（装着的块；树摆树的圈再看读过名单的块）：角色、摆放、父亲链、路径、块和资源对得上、GUID 不重、几何的块的结构。
   * lib/undo-tables 自己的自检是 doc.selfCheck()。
   */
  check(): ContractIssue[];
}
/** 内存里的一块 → BlockView（rules.ts 的规矩在它上面跑）：只给活着的行。 */
export declare function blockView(p: Block): BlockView;

// ── reader.ts ──
export interface ReaderOptions {
  /** 压缩和解压由调的人递进来（第十九节第 4 条）。同步、异步都行。 */
  readonly codec: ZipCodec;
}
export interface BlockInfo {
  readonly id: string;
  readonly kind: BlockKind;
  readonly path: string;
  readonly loaded: boolean;
  /** 来源里有这一块（没装的块从这里读、存盘时从这里抄）。 */
  readonly inFile: boolean;
}
export interface Directory {
  readonly block: string;
  readonly path: string;
  readonly arrays: readonly {
    readonly name: string;
    readonly dtype: string;
    readonly shape: readonly number[];
    readonly bytes: number;
  }[];
  readonly meta: Readonly<Record<string, string>>;
}
/** 取到的一个数组：普通的数组（拷贝，归拿的人）+ 它的记号。I64 交回 Float64Array（dtype 照文件写 I64）。 */
export interface Taken {
  readonly dtype: Dtype;
  readonly shape: readonly number[];
  readonly data: Float64Array | Int32Array | Uint8Array;
  readonly token: Token;
}
export interface UsersAnswer {
  /** false = 还有没装、也没读过名单的块：「不知道」，不是「没人用」（第 71 条）。 */
  readonly complete: boolean;
  readonly users: readonly string[];
}
export interface ScanStats {
  readonly blocks: number;
  readonly compressedRead: number;
  readonly inflated: number;
  readonly ms: number;
}
/** 读了多少。checkInflated = 第一次取一块时为了查规矩整块解开的字节（第二十八节第 7 条：多读的就在这里面）。 */
export interface ReadStats {
  readonly compressedRead: number;
  readonly inflated: number;
  readonly rawCopied: number;
  readonly directoryBytes: number;
  readonly checkInflated: number;
}
/** 状态变化的单子（不是 Doc 里的变化）。 */
export type FileEvent = 
/** 装进来一块（记号 = 文件的戳，内容没变）。 */
{
  readonly why: "load";
  readonly block: string;
  readonly token: Token;
}
/** 换了来源（adopt）：没装的块里戳变了的那些。 */
 | {
  readonly why: "source";
  readonly restamped: readonly {
    readonly block: string;
    readonly from: Token;
    readonly to: Token;
  }[];
}
/** 查出了规矩的毛病（第二十八节第 3 条）：数据照样给，毛病在这里、也在 issues()。 */
 | {
  readonly why: "issues";
  readonly block: string;
  readonly issues: readonly ContractIssue[];
};
/** 手上没有（没装的块）：peek / bytes 的回答。 */
export declare const NOT_LOADED: unique symbol;
/** 存盘写的清单。 */
export declare function manifestBytes(savedBy: string): Uint8Array;
export declare class ProjectReader {
  readonly source: ByteSource;
  /** 读文件末尾的目录、清单、common。别的不碰。不是 zip / 契约号不对 / 约定不同 / 块的名单读不出来 = FileFormatError；来源读不出来 = SourceReadError。 */
  static open(source: ByteSource, opts: ReaderOptions): Promise<ProjectReader>;
  /** 来源里有哪些块（common + 每个带 file 的资源）。 */
  blocks(): BlockInfo[];
  block(id: string): BlockInfo;
  /** 那一块的条目的戳 "z:<crc>:<长度>"（zip 目录里的，不读数据）。条目不在 = BlockMissingError。 */
  stamp(id: string): Token;
  /** 读的时候没理的东西：不认识的条目、数组、说明、清单里的键（第 27 条）。存的时候不写。 */
  ignored(): readonly string[];
  /** 查出来的规矩的毛病（第二十八节第 3 条）：打开时查了 common；别的块第一次被取数时查。 */
  issues(): readonly ContractIssue[];
  onEvent(cb: (e: FileEvent) => void): () => void;
  readStats(): ReadStats;
  /** 一块里有哪些数组、各多大。只解开头（第 70 条）。不查规矩。 */
  directory(id: string): Promise<Directory>;
  /**
   * 点名取一块的几个数组（拷贝）。没有这个数组 = 抛（第 68 条）。
   * 第一次取一块（common 以外）= 整块读一遍、查规矩（第二十八节第 2 条），从读到的那一份里给；之后只解到最后一个点了名的数组为止。
   */
  take(id: string, names: readonly string[]): Promise<Map<string, Taken>>;
  /** 一个 GUID 在来源的 common 里是什么（带哪种资源类的组件；"other" = 住在 common、不是资源）。找不到 = null（断的引用）。 */
  resolve(guid: string): string | null;
  /** 一块用到了外面的谁。没读过名单 = null。 */
  linksOf(id: string): BlockLinks | null;
  /** 把块的名单读一遍（只解开头，不查规矩）。返回读了多少。 */
  scanUses(): Promise<ScanStats>;
  /** 谁在用这个 GUID（哪几块的名单里有它）。还有没读过的块 = complete false。 */
  usersOf(guid: string): UsersAnswer;
  /** 来源里的桌面条目（workbench/…、thumbnail.jpg）：数据层不解释。存盘时上层要交回或者明着说删。 */
  workbenchEntries(): readonly string[];
  /** 来源里的派生条目（derived/…）：数据层不解释。存盘时没交回 = 丢掉。 */
  derivedEntries(): readonly string[];
  /** 读一个桌面或派生的条目（原样的字节）。 */
  readEntry(path: string): Promise<Uint8Array>;
    header: SafeHeader;
    bytes: Uint8Array;
  }>;
}

// ── rules.ts ──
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
}
/** 解出来的数组（table-arrays.ts decodeTablesBlock）→ BlockView：每一行都活着。 */
export declare function decodedView(tables: ReadonlyMap<string, PlainTable>): BlockView;
export interface ContractIssue {
  readonly code: "absent-with-components" | "duplicate-component" | "two-resources" | "resource-outside-common" | "resource-with-placement" | "tree-component-in-common" | "geometry-and-tree" | "target-kind" | "on-geometry-only" | "no-parent" | "parent-target" | "parent-cycle" | "tree-cycle" | "rotation-angle" | "rotation-axis" | "rotation-180-sign" | "scale-zero" | "scale-negative" | "position-not-integer" | "geometry-kind" | "file-path" | "block-missing" | "block-without-resource" | "duplicate-guid" | "geometry-structure" | "block-format" | "loaded-mismatch";
  /** 哪一块（common 或者块的 GUID）。 */
  readonly block: string;
  /** 说的是哪个实体（GUID）；整块的事没有。 */
  readonly entity?: string;
  readonly detail: string;
}
/**
 * 查一块。common：角色、目标、路径；树：再加父亲链（每个住在本块的实体都有父亲，顺着走到这一块的场景）。
 * 断的引用（占位行在 common 里找不到）不是问题（第 57 条）。
 */
export declare function checkBlock(v: BlockView, ctx: BlockCheckContext): ContractIssue[];
export interface BlockLinks {
  /** 本块的占位行里有人指着的那些 GUID（不含这一块自己所属的场景）。 */
  readonly outgoing: ReadonlySet<string>;
  /** 树：摆了哪些场景（place_tree 指着的占位行的 GUID）。 */
  readonly places: ReadonlySet<string>;
}
/** 从一块的表里数出它用到了外面的谁。common 里的引用也算（材质用贴图、架上的条目）：指着本块不住在别处的行也算「用」。 */
export declare function blockLinks(v: BlockView, kind: "common" | "tree", self: string | null): BlockLinks;
/** 有向图里的圈（每个圈报一次，从最小的那个点起）。块和块之间：树摆树绕圈（第 61 条）。 */
export declare function findCycles(edges: ReadonlyMap<string, readonly string[]>): string[][];

// ── schema.ts ──
/** 一列的格子：unit 原样的字（"1e-6 m"），step = 一格多少米，bits = 文件里的整数宽度（32 = I32、64 = I64）。 */
export interface SchemaGrid {
  readonly unit: string;
  readonly step: number;
  readonly bits: 32 | 64;
}
export interface SchemaColumn {
  readonly name: string;
  readonly type: SchemaColumnType;
  readonly width?: number;
  readonly optional?: boolean;
  /** 引用列指着同一块里的哪张表（行号）。 */
  readonly ref?: string;
  readonly unit?: string;
  readonly fill?: number | string | null;
  /** 整数格的列：内存里放 f64 的整数格数；这里写的是新建时的格子，装进来的照文件。 */
  readonly grid?: SchemaGrid;
}
export interface SchemaTable {
  readonly name: string;
  readonly guid: boolean;
  readonly columns: readonly SchemaColumn[];
}
/** 格子的单位 "<正的有限数> m" → 一格多少米；不合 = null。读文件的 unit.<数组>、建新的格子都经这里（只有这一处）。 */
export declare function cellSize(unit: unknown): number | null;
/** 照 unit 的字造一个格子（unit 不合 = 抛：只给声明和测试用，文件里的不合走 BlockFormatError）。 */
export declare function makeGrid(unit: string, bits: 32 | 64): SchemaGrid;
/** 实体的表：只有 GUID 和「不住在这一块」。 */
export declare const ENTITY_TABLE: SchemaTable;
/** 树里用的（第四节）。 */
export declare const TREE_COMPONENTS: readonly ["parent", "position", "rotation", "scale", "use_geometry", "place_tree", "in_layer", "locked", "hidden"];
/** 资源类的（第七节第 1 条）：一个实体最多带一种，只在 common。 */
export declare const RESOURCE_COMPONENTS: readonly ["scene", "geometry", "material", "layer", "texture", "uv_layout"];
/** 新建的文件里位置的格子：1 微米、32 位（第二十一节第 1 条：明着写进文件；读的时候照文件）。 */
export declare const NEW_POSITION_GRID: SchemaGrid;
export declare const COMPONENT_TABLES: readonly SchemaTable[];
/** 一块（common 或一棵树）的全部表。 */
export declare const BLOCK_TABLES: readonly SchemaTable[];
/** geometry.kind 的名字。 */
export declare const GEOMETRY_KINDS: readonly ["mesh", "brep"];

// ── stamps.ts ──
/** 记号：只能比相等，不解释。同记号 ⇒ 同内容。 */
export type Token = string;
/** 一个条目的戳：crc32 + 解开以后的长度。 */
export declare function stampOf(crc: number, size: number): Token;
/** 手上一份字节的戳（加、换整块字节的块时算一次）。 */
export declare function stampOfBytes(bytes: Uint8Array): Token;
/** 块里一列的戳。 */
export declare function columnStamp(block: Token, table: string, column: string): Token;
/** 块里一张表的行的戳。 */
export declare function rowsStamp(block: Token, table: string): Token;
/** 块的戳拆回 crc 和长度（整块字节的块，记号就是它的字节的戳：存盘时校验码直接用，不再算一遍）。不是块的戳 = null。 */
export declare function parseStamp(t: Token): {
  readonly crc: number;
  readonly size: number;
} | null;

// ── table-arrays.ts ──
/** 这一块的数组读不了 / 存不了：明说哪一块、哪个数组、为什么。是一种 FileFormatError。 */
export declare class BlockFormatError extends FileFormatError {
  constructor(message: string);
}
export declare function guidBytes(g: string): Uint8Array;
export declare function guidText(b: Uint8Array, at?: number): string;
/**
 * 一块的头里有哪些不认识的东西（第 27 条、施工单第二十节第 2 条）：契约里没有的数组（`<数组名>`），不认识的说明（`meta:<键>`；
 * 说的是一个不认识的数组的，那个数组已经点了名，不再另列）。padding 不算。读的时候、存盘前看没装的块的头，都用这一个。只看头，不读数据。
 */
export declare function ignoredInHeader(h: SafeHeader): string[];
export interface PlainColumn {
  /** 数值列：按行连着 width 个（整数格的列 = f64 的整数格数）。 */
  readonly num?: Float64Array | Int32Array | Uint8Array;
  /** 文字 / GUID / 一串数。 */
  readonly vals?: readonly unknown[];
  /** 可以没有的列：每行有没有。 */
  readonly has?: Uint8Array;
  readonly token: Token;
  /** 整数格的列：文件里的格子。 */
  readonly grid?: SchemaGrid;
}
export interface PlainTable {
  readonly rows: number;
  readonly columns: ReadonlyMap<string, PlainColumn>;
  readonly rowsToken: Token;
}
export interface DecodedBlock {
  /** 每张声明了的表都在（零行的也在）。 */
  readonly tables: ReadonlyMap<string, PlainTable>;
  /** 不认识的数组、说明（`<数组名>` / `meta:<键>`）。 */
  readonly ignored: readonly string[];
}
/**
 * .safetensors 的字节 → 每张表的数组。结构不对 = BlockFormatError（说是哪一块、哪个数组）。
 * stamp = 这一块的戳（stamps.ts stampOf；zip 目录里的 crc 和长度）：每一列、每张表的行的记号由它来。
 */
export declare function decodeTablesBlock(bytes: Uint8Array, what: string, stamp: Token): DecodedBlock;
```

## 十三、清单

第二十二节已经排了号的：78、79、80、81、82、83、84（85 先放着）。照上面的提案，第 82 条要多查两样：锁着时撤销到碰工件的那一步被拒、游标不动；锁着时另存一份能存。

改字的三条：

- **22**：撤销之后，被翻的那一步碰过的列、表的行、块、整份工件的记号等于这一步之前的；重做之后等于这一步之后的；没碰过的不变。
- **35**：只碰工作台的步进栈，`doc.token` 不动，不算改过。
- **62**：存一次之后，表逐格不变、记号不动、撤销栈没多出步，**「改过了」也不变**；`markSaved(回执)` 之后才变成没改过。

新加的（号接着 86，统筹定要哪几条）：

| 号 | 做什么 → 应该怎样 |
|---|---|
| 87 | 村庄、城、随机文件存出来：每个数组的起点是它每个数的字节数的整数倍；`padding` 全零；官方库读一遍不报 |
| 88 | 存盘期间又做了一步 → `markSaved(回执)` 之后还是改过了；撤销回编码那一刻的样子 → 没改过 |
| 89 | 随机做、撤销、重做、取消、退回、一段当中要记号，很多步：同一个记号任何时刻对应的内容逐格一样；变了的记号一定不一样；没碰过的不变 |
| 90 | 只读 `take` 给的记号 = 装进来之后同一列的记号；整块字节的块，字节一样记号就一样 |
| 91 | `adopt` 一份和回执对不上的来源 → 拒、旧来源照用；对得上 → 下次存盘没变的块从新来源抄（看来源记下的读了哪些段） |
| 92 | 打开时有 `derived/…`，存盘没交回 → 新文件里没有，不拒；交回 → 逐字节一样 |
| 93 | 同时调两次 `save` → 第二次抛，第一次照常写完 |
| 94 | I64 的位置格数超过 2^53 → 拒装，点名是哪一块哪一行 |
| 95 | `lock()` 时有一步开着、写过工件 → 抛；只写过工作台 → 能锁 |

数据层的随机测试执行器（`attack-runner.ts`）里查「只增」的那两处照 8.3 改。

## 十四、要问统筹的

1. **锁着时另存一份**：提案是锁着时 `save` 拒，除非 `asCopy: true`；`writeAnyway` 只许和 `asCopy` 一起用（现在只是注释里说「给另存用」，没拦）。同意吗？
2. **只读的路的守卫算不算 `import type`**：提案算（更严；`decls.ts` 要拆出 `paths.ts`，代价不大）。
3. **I64 在 `take` 里交回什么**：提案交回 `Float64Array` + `dtype: "I64"`（精确的整数，超 2^53 = 抛）。另一种是照文件给 `BigInt64Array`，用的人自己换。选哪个？
4. **两棵格子不一样的树之间挪东西**：数据层不换算、不拦，由上层明着做。对吗？
5. **块的路径必须在 `workpiece/` 下面**：提案在 `pathProblem` 里拦。还是只当默认、不拦？
6. **存完要不要把记号换成新文件的戳**：提案先不换。代价是改过又存过的表的块，派生数据要到下次打开才认它的落盘结果。下一集落盘的两种（几何的包围盒、贴图的平均色）读的都是整块字节，它们的记号就是 crc + 长度，不受影响。以后要落盘读表的派生数据时，再加一个「换名」的单子。
7. **CRC32 撞上的机会（2^-32）**：派生数据设计稿选的就是这个戳，提案照用。记一笔就行？
8. **同时只许一次存盘**：同意吗？
9. **存盘期间可以接着做步**：快照在编码那一刻拍，要重新编码的块在存盘期间以不压的字节留在内存里。另一种是存盘期间不许开步（简单，但自动保存会让人卡一下）。提案选前者。
10. **装到一半被锁上**：装完那一刻锁着 → 丢掉、`LockedError`。同意吗？
11. **名单数组的先后**：改成 `place_tree.tree`、`entity.guid`、`entity.absent`，再接 `padding`。不改先后的话，`entity.absent` 之后的 `place_tree.tree`（I32）也要垫，就得放两个填充数组。
12. **填充数组叫 `padding`**：不带表前缀，用不着就不写。行吗？
13. **「活着」变了每一列的记号都换**：照现在计数的做法。派生数据那边如果只想在行变了的时候换行的记号、列的记号不动，也做得到，但读的人就必须同时记行的记号。提案按现在的来。
14. **`peek` 只给数的列**：文字、GUID、一串数只走 `take`。够吗？
15. **`lib/undo-tables` 不 import `binary-layout`**：整块字节的记号由 `file-format` 算好递给 `Doc`（`addBytesBlock` / `replaceBytes` / `loadBytesBlock` 多一个参数）。同意吗？
16. **`ProjectReader` 读 `common` 时不跑契约自检**：只读出块的名单和 GUID 表，`common` 坏到读不出名单就明说打不开；整块的自检照旧在装的时候做。行吗？
