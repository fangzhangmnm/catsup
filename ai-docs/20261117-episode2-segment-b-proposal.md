# 第 2 集刀 3 第二段乙 · 接口提案

> created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
> as-of 分支 foundation-1 3bb4c3f5 / 2026-11-17
> 状态：提案，**一行代码没写**，等统筹看。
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

### 12.2 提案

```ts
// ════ lib/binary-layout（谁也不 import）════

// source.ts / sink.ts
export interface ByteSource { readonly size: number; read(offset: number, length: number): Promise<Uint8Array> }
export declare function memorySource(bytes: Uint8Array): ByteSource & { readonly reads: readonly (readonly [number, number])[] };
export declare function blobSource(blob: Blob): ByteSource;
export interface ByteSink { write(chunk: Uint8Array): Promise<void> }
export declare function memorySink(): ByteSink & { bytes(): Uint8Array; readonly writes: readonly number[] };

// safetensors.ts
export type Dtype = "F64" | "I64" | "I32" | "U8" | "BOOL";
export type TensorData = Float64Array | BigInt64Array | Int32Array | Uint8Array;
export interface WriteOptions {
  readonly first?: readonly string[];
  /** 给了名字：first 那几个之后放一个这个名字的 U8 全零数组，把后面的垫到 8 的倍数（用不着就不放）。 */
  readonly padAfterFirst?: string;
}
// writeSafetensors / headerSize / parseHeader / tensorAt / readSafetensors 签名不变

// zip.ts
type MaybePromise<T> = T | Promise<T>;
export interface ZipCodec {
  deflateRaw(data: Uint8Array): MaybePromise<Uint8Array>;
  inflateRaw(src: Uint8Array, size: number): MaybePromise<Uint8Array>;
  inflateRawPartial(src: Uint8Array): MaybePromise<Uint8Array>;
}
export interface ZipEntryInfo {
  readonly path: string; readonly method: 0 | 8; readonly crc32: number;
  readonly size: number; readonly compressedSize: number;
  /** 本地头在整个 zip 里从哪开始。 */
  readonly headerAt: number;
}
export declare class SourceReadError extends Error {
  readonly path: string; readonly offset: number; readonly length: number;
}
export declare class ZipReader {
  /** 只读文件末尾：目录的结尾 + 中央目录。 */
  static open(source: ByteSource, codec: ZipCodec): Promise<ZipReader>;
  readonly source: ByteSource;
  readonly stats: ZipReadStats;
  entries(): readonly ZipEntryInfo[];
  has(path: string): boolean;
  info(path: string): ZipEntryInfo;
  /** 整个条目解开、核 CRC。同一个条目同时被要两次只读一次。 */
  read(path: string): Promise<Uint8Array>;
  /** 开头至少 n 个字节（n ≥ 整个条目 = read）。 */
  readPrefix(path: string, n: number): Promise<Uint8Array>;
}
export declare class ZipWriter {
  /** chunk = 抄压过的字节时每段多大（默认 1 MiB）。 */
  constructor(sink: ByteSink, codec: ZipCodec, opts?: { readonly chunk?: number });
  /** 压好写一段（store = 不压）。crc 给了就不再算。 */
  add(path: string, data: Uint8Array, store: boolean, crc?: number): Promise<ZipEntryInfo>;
  /** 从另一份 zip 原样抄一个条目压过的那一段，一段一段，不解开。 */
  copy(from: ZipReader, path: string, as?: string): Promise<ZipEntryInfo>;
  /** 写中央目录。 */
  finish(): Promise<{ readonly entries: readonly ZipEntryInfo[]; readonly size: number }>;
}
export declare function crc32(data: Uint8Array): number;
// 退役：ZipFile、writeZip、packEntry、ZipRaw、ZipEntryIn

// ════ lib/undo-tables（只 import 画画内核那三个文件，不变）════

export type Token = string;
export declare class LockedError extends Error { readonly what: string }
export interface ColumnDecl {
  /* name / type / width / optional / ref / fill / meta 不变 */
  readonly unit?: string;
  /** 整数格的列：内存里放 f64 的整数格数。这里写的是新建时的格子；装进来的列带文件里的格子。 */
  readonly grid?: { readonly unit: string; readonly bits: 32 | 64 };
  // fileAs 退役
}
export interface Grid { readonly unit: string; readonly step: number; readonly bits: 32 | 64 }
export interface LoadColumn { num?; vals?; has?; readonly token: Token; readonly grid?: Grid }
export interface LoadTable { rows: number; columns: ReadonlyMap<string, LoadColumn>; readonly rowsToken: Token }

export declare class Doc<H = unknown> {
  writeGate: ((commandName: string) => string | null) | null;    // 不变：留给上层的那张表
  // ── 修改锁（工件那一层；只有一处回答）──
  get locked(): boolean;
  /** 锁着：写工件的块 / 加删换块 = LockedError（表没动）；撤销、重做翻到碰工件的步 = LockedError（游标不动）。有一步开着并且写过工件时锁 = 抛。 */
  setLocked(locked: boolean): void;
  // ── 装 ──
  loadBlock(id, kind, decls, data: ReadonlyMap<string, LoadTable>, token: Token): Block;
  loadBytesBlock(id, kind, bytes: Uint8Array, token: Token): Block;
  addBytesBlock(step, id, kind, bytes: Uint8Array, token: Token): Block;
  replaceBytes(step, id, bytes: Uint8Array, token: Token): Block;
  // ── 记号、改过了没有 ──
  get token(): Token;                    // 整份工件；取代 version / contentId
  isDirty(): boolean;                    // token ≠ 记下的
  markSaved(token: Token): void;         // 上层给存盘那一刻的记号；不再要求没有开着的步
  onChanges(cb: (c: Changes) => void): () => void;
  /* begin / 撤销栈 / selfCheck / debug* 不变 */
}
export declare class Block {
  /** 表的块：任何一列、任何一张表的行变了就换；整块字节的块 = 递进来的那个。 */
  get token(): Token;                    // 取代 version
}
export declare class Table {
  /** 写过、还没铸 → 现在铸一个新的。 */
  token(column: string): Token;          // 取代 columnVersion
  get rowsToken(): Token;
  grid(column: string): Grid | null;
  // get version 退役；读写的口子不变
}
export interface TokenChange { readonly block: Block; readonly table: string | null; readonly column: string | null; readonly from: Token; readonly to: Token }
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly tables: ReadonlyMap<Table, TableChanges>;
  readonly blocksAdded: readonly Block[];
  readonly blocksRemoved: readonly Block[];
  readonly tokens: readonly TokenChange[];
  readonly docToken: { readonly from: Token; readonly to: Token } | null;
}

// ════ lib/file-format/read-only.ts（不碰 lib/undo-tables，守卫）════

export type Token = string;
export const NOT_LOADED: unique symbol;
export interface ReaderOptions { readonly codec: ZipCodec }
export interface Taken { readonly dtype: Dtype; readonly shape: readonly number[]; readonly data: Float64Array | Int32Array | Uint8Array; readonly token: Token }
export interface BlockInfo { readonly id: string; readonly kind: BlockKind; readonly path: string; readonly loaded: boolean; readonly inFile: boolean }
export declare class ProjectReader {
  /** 读文件末尾的目录、清单、common。别的不碰。契约号不对 = FileFormatError。 */
  static open(source: ByteSource, opts: ReaderOptions): Promise<ProjectReader>;
  readonly source: ByteSource;
  blocks(): readonly BlockInfo[];
  block(id: string): BlockInfo;
  /** 那个条目的戳 "z:<crc>:<长度>"。 */
  stamp(id: string): Token;
  directory(id: string): Promise<Directory>;
  /** 只解到最后一个点了名的数组为止；省掉的照说明铺满；I64 交回 Float64Array（精确，超 2^53 = 抛）。 */
  take(id: string, arrays: readonly string[]): Promise<Map<string, Taken>>;
  resolve(guid: string): string | null;
  scanUses(): Promise<ScanStats>;
  linksOf(id: string): BlockLinks | null;
  usersOf(guid: string): UsersAnswer;
  workbenchEntries(): readonly string[];
  derivedEntries(): readonly string[];
  readEntry(path: string): Promise<Uint8Array>;
  readStats(): ReadStats;
  ignored(): readonly string[];
}
export declare function checkGeometryBlock(bytes: Uint8Array): GeometryIssue[];   // 原 checkGeometryPackage

// ════ lib/file-format/index.ts（全部；能改的那条路）════

export interface ProjectFileOptions {
  readonly codec: ZipCodec; readonly savedBy: string; readonly devChecks?: boolean;
  readonly doc?: Omit<DocOptions, "devChecks">; readonly mintGuid?: () => string;
}
export interface SaveOptions {
  readonly sink: ByteSink;
  readonly workbench: ReadonlyMap<string, Uint8Array | null>;   // workbench/… + thumbnail.jpg；没交代 = 拒
  readonly derived?: ReadonlyMap<string, Uint8Array>;          // derived/…；没交 = 丢掉
  readonly asCopy?: boolean;
  readonly writeAnyway?: boolean;                               // 只和 asCopy 一起
}
export interface SaveReceipt {
  readonly token: Token;
  readonly entries: readonly ZipEntryInfo[];
  readonly blocks: ReadonlyMap<string, { readonly path: string; readonly token: Token }>;
  readonly asCopy: boolean;
}
export interface SaveResult {
  readonly receipt: SaveReceipt;
  readonly stats: { readonly encoded: readonly string[]; readonly copied: readonly string[] };
  readonly issues: readonly ContractIssue[];
}
export declare class AdoptMismatchError extends FileFormatError { readonly path: string }
export type ReadRecorder = (r: { readonly block: string; readonly array: string; readonly token: Token }) => void;
export interface Reads {
  peek(block: string, array: string): { readonly data: Numbers; readonly token: Token } | typeof NOT_LOADED;
  bytes(block: string): { readonly data: Uint8Array; readonly token: Token } | typeof NOT_LOADED;
  take(block: string, arrays: readonly string[]): Promise<Map<string, Taken>>;
}
export type FileEvent =
  | { readonly why: "load"; readonly block: string; readonly token: Token }
  | { readonly why: "source"; readonly restamped: readonly { readonly block: string; readonly from: Token; readonly to: Token }[] };

export declare class ProjectFile {
  /** 打开：锁着。 */
  static open(source: ByteSource, opts: ProjectFileOptions): Promise<ProjectFile>;
  /** 新建：不锁；common 是空的、已经装好。 */
  static create(opts: ProjectFileOptions): ProjectFile;
  readonly doc: Doc;
  // ── 锁 ──
  get locked(): boolean;
  lock(): void;
  unlock(): void;
  // ── 读（锁着也行）──
  blocks(): BlockInfo[]; block(id: string): BlockInfo; isLoaded(id: string): boolean; ignored(): readonly string[];
  readStats(): ReadStats;
  directory(id: string): Promise<Directory>;
  take(id: string, arrays: readonly string[]): Promise<Map<string, Taken>>;
  reads(record: ReadRecorder): Reads;
  resolve(guid: string): string | null; linksOf(id: string): BlockLinks | null;
  scanUses(): Promise<ScanStats>; usersOf(guid: string): UsersAnswer;
  workbenchEntries(): readonly string[]; derivedEntries(): readonly string[];
  readEntry(path: string): Promise<Uint8Array>;
  onEvent(cb: (e: FileEvent) => void): () => void;
  // ── 装（要解锁）──
  /** 同一块同时要两次 = 同一个 promise。读失败 = 点名这一块，什么都没装，再要能重来。 */
  load(id: string): Promise<Block>;
  loadAll(): Promise<void>;
  table(id: string, name: string): Table;
  bytesOf(id: string): Uint8Array;
  // ── 改（经一步；锁着时 Doc 拦）── 签名不变
  refRow(step: Step, id: string, guid: string): number;
  addScene(step: Step, opts?: { readonly name?: string }): string;
  addGeometry(step: Step, kind: string, bytes: Uint8Array, opts?: { readonly name?: string }): string;
  replaceGeometry(step: Step, guid: string, bytes: Uint8Array): void;
  addTexture(step: Step, t: { /* 不变 */ }): string;
  replaceTexture(step: Step, guid: string, bytes: Uint8Array): void;
  removeResource(step: Step, guid: string): void;
  // ── 存 ──
  /** 不记「存过了」。同时只许一次。 */
  save(opts: SaveOptions): Promise<SaveResult>;
  markSaved(receipt: SaveReceipt): void;
  /** 新文件成了来源：先对目录，对不上 = AdoptMismatchError，旧来源照用。 */
  adopt(receipt: SaveReceipt, source: ByteSource): Promise<void>;
  check(): ContractIssue[];
}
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
