# 刀 3 第三段提案：自定义属性块（只写，不动实现）

> created 2026-11-17 by Claude Opus 5.5（Catsup小弟）· as-of foundation-1 6b4d3414 · 施工单 `20261117-episode2-base-workorder.md` 第三十五节第 2 条、第三十六节

第三十六节要交四样。统筹 11-17 夜又来消息：第 2 样（改名对照表）先不做，因为 user 在问能不能都不用下划线，改成在块里写明哪些名字是人加的。所以这里交三样：

- 第一节：接口提案。凡是要分「程序的名字 / 人的名字」的地方，都写成一个判断的口子，不写死下划线。
- 第二节：材质槽里的「空」怎么写。
- 第三节：数据层的测试现在各花多少秒。

第四节是第三十六节没写、要统筹定的事。我没有替这些事做决定，有推荐的只写推荐。

---

## 一、接口提案

### 1.1 现在卡在哪（读代码看到的，这一段没改代码）

- **读块时每个数组都解开。** `decodeTablesBlock` 调 `readSafetensors`，它对每个数组都调 `tensorAt`。`tensorAt` 只认 F64 / I64 / I32 / U8 / BOOL，碰到 F32 这类就抛，整块报读不懂。BOOL 查 0 和 1 也在 `tensorAt` 里，所以不认识的 BOOL 数组也会被查。容器那一层（`parseHeader`）本来是好的：safetensors 认的类型全收，洞和叠都查（`binary-layout/safetensors.ts` 第 122–132 行）。
- **几何块的自检查所有数组。** `checkGeometryBlock` 会对每个数组查类型、行数、`.has`、`ref.`、`range.`，不认识种类的说明也记成毛病。第十九节第 5 条定的是「照文件里的说明来，不按种类写死」，所以库里没有一份几何的保留名单，那份名单只在 `tools/convert-legacy/verify.ts`（MESH_ARRAYS / BREP_ARRAYS / GUIDE_ARRAYS）。
- **存盘不带不认识的东西。** `encodeTablesBlock` 只照内存里的表写，碰到不在契约里的表直接抛。清单每次存盘都用 `manifestBytes(savedBy)` 重写，不认识的键就没了。不认识的条目进 `ignored()`，存盘不抄。
- **内存表的名字有规矩。** `lib/undo-tables` 的表名、列名必须匹配 `/^[a-z][a-z0-9_]*$/`，不许有点。人起的列名（中文、大写、带点）进不了内存表。
- **已经有、可以直接用的：**
  - 一列的加和删本来就是能撤销的一步（`Table.addColumn` / `removeColumn`）。
  - `Doc.loadBlock` 每一块各自给声明，可以每块不一样。
  - 引用列在落定时查「指着的行还活着」，所以删了实体、挂在它上面的行没删，这一步会被拒，不会悄悄留下断的引用。
  - 第 56 条判「没人指着的占位行」用的是内存表的被指着计数。人的表里那一列只要声明成引用，就自动算进去。

### 1.2 名字归谁：一个口子（新文件 `lib/file-format/names.ts`）

```ts
/** 一个名字是程序的还是人的，只在这里判。规矩（下划线，还是块里写明）等统筹的名字那一条定；别的文件只问这里。 */
export interface NameSeam {
  /** 这个数组名是契约定义的（这一版程序认识的）。表的块 = schema 展开的名字 + padding；几何块 = 库里一份几何的保留名单（新的，见问题 13）。 */
  isReserved(kind: BlockKind, name: string): boolean;
  /** 文件写明这个名字是人的。写法等名字那一条定；在那之前恒为 false。 */
  isDeclaredCustom(header: SafeHeader, name: string): boolean;
  /** 人的表里「挂在哪个实体上」那一列叫什么（现在的提议是 `<表>._entity`；不用下划线就换一个写法）。 */
  entityHookOf(table: string): string;
}
export type Owner = "reserved" | "custom";
/** 两个都说是（文件写明是人的，这一版程序也认识这个名字）：谁赢等统筹定（问题 1）。 */
export function ownerOf(kind: BlockKind, header: SafeHeader, name: string): Owner;
```

规矩的检查、解不解开、带不带着，都只看 `ownerOf`：

- `reserved`：解开，查规矩，写错了算毛病（第 4 条保证）。
- `custom`：不解开，不查，照第 1.4 节分成几种带着。

### 1.3 读容器：不解不认识的数组（`lib/binary-layout`）

```ts
/** 解得开的种类（契约用的）。不变。 */
export type Dtype = "F64" | "I64" | "I32" | "U8" | "BOOL";
/** 头里认得的种类（safetensors 认的全部）。parseHeader 现在就是按这张表收的，只是类型写成了 string。 */
export type AnyDtype = Dtype | "I8" | "I16" | "U16" | "U32" | "U64" | "F16" | "BF16" | "F32" | "F8_E4M3" | "F8_E5M2";
export interface ArrayInfo { readonly name: string; readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly begin: number; readonly end: number }

/** 新：一个数组的字节。不解、不查、不拷（subarray）。 */
export function rawAt(bytes: Uint8Array, h: SafeHeader, name: string): Uint8Array;

/** 新：原样写的数组。写的时候只查「长度 = 元素数 × 每个几字节」，不查 0 / 1。 */
export interface RawTensor { readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly raw: Uint8Array }
export function writeSafetensors(tensors: ReadonlyMap<string, Tensor | RawTensor>, meta: Readonly<Record<string, string>>, opts?: WriteOptions): Uint8Array;

// readSafetensors（全部解开）留给工具和测试。lib/file-format 不许再调它：守卫加一条。
```

- BOOL 查 0 和 1 照旧留在 `tensorAt` 和写 `Tensor` 的路上。lib/file-format 只对 `reserved` 的名字调 `tensorAt`，这样第 35 节那一处（0 和 1 只对保留的数组查）就自然成立。
- 「容器不合法」的界线不变：头不是合法的说明、数据段对不上（洞、叠、长度和形状不符）、类型不是 safetensors 认的。这几种照旧整块读不懂。

### 1.4 自定义的东西怎么认、怎么带（新文件 `lib/file-format/custom.ts`，纯函数，只看头）

```ts
export type CustomKind =
  | "table-column"   // 程序的表里不认识的列：跟着那张表增删行，新行补零
  | "person-table"   // 人的表的一列：跟着实体走
  | "other-array"    // 上面两种都对不上：一个字节不动
  | "metadata"       // 不认识的说明（种类不认识，或者说的是自定义的数组）
  | "manifest-key"   // 清单里不认识的键
  | "entry";         // 不认识的条目
export interface CustomItem {
  readonly block: string | null;      // 块的 id；清单的键、条目 = null
  readonly name: string;              // 数组名 / 说明的键 / 清单的键 / 条目路径。变长的一对记成一项，name = 去掉后缀的名字
  readonly kind: CustomKind;
  readonly table?: string;            // table-column / person-table：哪张表
  readonly dtype?: AnyDtype;
  readonly shape?: readonly number[];
  readonly bytes: number;
  readonly note: string;              // 降成 other-array 的原因；带 ref. / range. 说明的提醒（问题 7）；变长的是哪两个数组
}
/** 一块的头 → 自定义的东西分好类 + 存盘时怎么带。rowsOf = 程序的表各有几行（从解开的保留数组来）。 */
export function classifyBlock(kind: BlockKind, header: SafeHeader, seam: NameSeam, rowsOf: (table: string) => number): { items: CustomItem[]; carry: CarryPlan };
```

认法（表的块）：

- 名字没有点 → `other-array`。
- 点前面是程序的表、这一列不认识 → 候选 `table-column`。
  - 定宽：第一维等于那张表的行数。
  - 变长：`<名>.end` 是一维 I32、行数对、不往回走，最后一个等于 `<名>.data` 或 `<名>.bytes` 的元素数，而且那一个数组在。
  - 不合 → `other-array`，note 写原因（例：「12 行，表 _name 有 7 行」）。
- 点前面不是程序的表，而且有 `entityHookOf(表)` 那一列 → 候选 `person-table`。
  - 那一列要是一维 I32，每个值都在实体的行数以内。
  - 这张表别的列和那一列行数一样，变长的照上面认。
  - 那一列不合 → 整张表降成 `other-array`。这一处和第 4 条保证打架，见问题 5。
- 都不是 → `other-array`。
- 说明：只解释说保留数组的那些（unit. / ref. / range. / omitted.）。说自定义数组的、种类不认识的，都是 `metadata`，原样带着，不解释（问题 7）。

几何块：只列，不跟着改。第三十六节写的是「跟着改动走归以后的几何内核」。几何块整块是字节，换几何就是整块换，所以自定义的数组今天能读进来、不绊倒检查；但 app 的内核下一次重写这一块时，带不带它们要由内核来做。记账。

### 1.5 内存里怎么放（`lib/undo-tables`）

统筹问的「要不要加一种不解释的定宽列」：**定宽的不用加新类型。** 用现有的 `u8` 列，`width` = 每行几个字节，`decl.meta.custom = { dtype, rowShape, fileName }`。内存表不解释字节；lib/file-format 写回时照 meta 还原成原来的类型和形状。加行补零、删行、撤销、被指着的计数，全走现有的路。

要改的是这几样：

```ts
// 1) 变长：问题 3。推荐加一种：
//    "bytes" = 每格一个 Uint8Array（交进来就不许改，只许整格换；新行 = 空）。
//    写回时 .data = 各行接起来，.end = 每行累计的元素数（字节数 ÷ 每个几字节）。
//    另一条路是用现有的 "ints" 装字节值，不加类型，但内存是字节数的 8–16 倍。

// 2) 删一整张表（人的表），是一步、能撤销；被它指着的行的计数跟着改：
Block.removeTable(step: unknown, name: string): void;

// 3) 原样带着的东西（别的数组、不认识的说明）：每块一个键值袋子。内存表不看值，值交进来就不许改；
//    改了这一块的记号就变，存盘时这一块就会重写：
Block.extras: ReadonlyMap<string, unknown>;
Block.setExtra(step: unknown, key: string, value: unknown | null): void;   // null = 删；能撤销

// 4) 名字的规矩 /^[a-z][a-z0-9_]*$/：人起的列名进不来。问题 2。
```

人的表：装载时照 `classifyBlock` 的结果当场生成声明。挂实体那一列是 `{ type: "i32", ref: "entity" }`，别的列照上面写成不解释的列。声明和程序的表一起递给 `Doc.loadBlock`。这样：

- 实体的行号在存盘时排紧，那一列跟着重排（`encodeTablesBlock` 的 remap 本来就按 ref 走）。
- 删实体时没删挂在它上面的行，这一步落定会被拒。
- 第 56 条判「没人指着」时，人的表的引用自动算进去。

### 1.6 名单和删除（`ProjectReader` / `ProjectFile`）

```ts
/** 换掉 ignored()。读每一块的头（不读数据）；清单的键、条目打开时就知道。 */
custom(): Promise<readonly CustomItem[]>;

/** 删块里的一项（table-column / person-table 的一列或整张表 / other-array / metadata）：一步、能撤销。
 *  块要先装进来（没装 = NotLoadedError）。删一个数组时，说它的说明一起删（问题 8）。几何块里的：问题 12。 */
dropCustom(step: Step, item: CustomItem): void;

/** 清单的键、条目：这一次存盘不写，不进撤销（「条目的删除在下一次存盘生效」）。 */
interface SaveOptions { /* …现有的… */ readonly drop?: readonly string[] }   // "manifest:<键>" / "file:<路径>"

/** 删一个实体：这一块里挂在它上面的行（程序的表 + 人的表）一起删，然后删实体那一行。removeResource 改用它。 */
deleteEntity(step: Step, block: string, row: number): void;
```

### 1.7 存盘怎么带

- **没改过的块**：照旧从来源原样抄，里面的东西自然都在。
- **改过的表的块**（`encodeTablesBlock`）：
  - 保留的照旧写：零行的表不写（第 26 条），省缺省的列。
  - `table-column`、人的表的列：用 `RawTensor` 写，只写活着的行，不省列。
  - 挂实体那一列：写 I32。
  - 袋子里的别的数组原样写，不认识的说明原样写。
  - 先后：保留的在前（名单那几个最前），自定义的照来源文件里原来的先后（问题 14）。
- **清单**：`manifestBytes(savedBy, carried)`，不认识的键原样带着（问题 9、10）。
- **不认识的条目**：每次存盘照「没改过的块」的抄法原样抄，压法照原来的。
  - 新块要用的路径正好被一个不认识的条目占着 → 拒存、点名（问题 11）。
  - `workbench/`、`derived/` 的规矩不变：没交回就拒存，或者丢掉。

### 1.8 规矩的检查

- `rules.ts` 不用改：它只读解开的保留表。
- `checkGeometryBlock(bytes, seam)`：所有检查都只对 `reserved` 的名字做；不认识种类的说明不再记成毛病，归 `metadata`。要在库里放一份几何的保留名单，现在那份只在转换工具里（问题 13）。
- 第 35 节并过来的三处，进那一条综合的攻击测试：数据段的洞和叠只在容器层判；0 和 1 只对保留的数组查；表的块里一个保留的数组又写又省算毛病。说自定义数组的 `omitted.` 不解释，照问题 7 来。

### 1.9 只读的路

```ts
interface Directory { arrays: readonly { name; dtype: AnyDtype; shape; bytes; owner: "reserved" | CustomKind }[]; meta }
/** 自定义的数组：原样的字节，不解释。保留的名字照旧用 take()。 */
takeRaw(id: string, names: readonly string[]): Promise<Map<string, { dtype: AnyDtype; shape: readonly number[]; raw: Uint8Array; token: Token }>>;
```

### 1.10 拿掉的

- `ignored()`（ProjectReader / ProjectFile）
- `_ignore` / `_ignored` / `_commonIgnored`
- `ignoredInHeader`
- `DecodedBlock.ignored`

清单第 27、74、98–100 条照新规矩翻。转换工具的验收从「没理的东西是零」改成「自定义的东西是零」。

### 1.11 动到哪些文件（估）

- `lib/binary-layout/safetensors.ts`：rawAt、RawTensor、AnyDtype。
- `lib/file-format/`：新 `names.ts`、`custom.ts`；改 `table-arrays.ts`、`block-codec.ts`、`geometry-check.ts`、`reader.ts`、`project-file.ts`、`read-only.ts`、`paths.ts`（约定里加一两句）。
- `lib/undo-tables/`：`table.ts`、`doc.ts`、`decl.ts`（removeTable、extras、问题 2 和问题 3）。
- 测试：一条综合的攻击测试，外加 CRC 标准值和每类条目的压法；改第 27、74、98–100 条；守卫加「lib/file-format 不调 readSafetensors」。
- 转换工具：只改验收那一句，加去掉内置材质（第二节）。

---

## 二、材质槽里的「空」怎么写（第三十五节第 2 条）

**现在的写法**（几何块，第一稿第五节）：

- 网格体：`face.material_index` 是 I32 [面]，旁边一个 `face.material_index.has`，BOOL [面]。
- 硬表面体：两个都是 [面, 2]，第 0 列是法向那一侧，第 1 列是另一侧。
- `material_slot.guid` 列出用到的材质的 GUID，`ref.face.material_index = material_slot`。

**提议：「没上材质」= 那一格的 `.has` 是 false，值写 0**（几何自检现有的规矩：没有值的格里值必须是 0）。

- `material_slot` 只列真材质，也就是公共的块里材质表有的那些。
- 一个面一个材质都没用 → 这三个数组都不写（转换工具现在就是这样）。
- 硬表面体正面、背面各自可以空；网格体只有一侧。空的面画成什么样归画风，文件不说。
- 契约第三稿「内置的东西换成固定 GUID」那一格，材质的部分删掉。默认层不动。
- 约定里可以加一句（统筹定要不要）：`no_material: "a face side whose material index has no value (.has = false) has no material; how it looks is up to the viewer"`。

**转换工具要改的**：

- `builtins.ts` 里的 `BUILTIN_FRONT`、`BUILTIN_BACK`、`BUILTIN_NOT_IN_COMMON` 和老 GUID 对照表里那两行拿掉。
- 老文件材质槽里出现老的内置正面 / 背面 GUID → 那一格写成空。
- `verify.ts` 的对照照这个改：老文件里是内置材质的，新文件里应该是空。

**这 22 份真文件里一处都没碰到**（数了转换后的文件）：

| | 第 0 侧有材质 | 第 0 侧空 | 第 1 侧有材质 | 第 1 侧空 | 指着内置材质的 |
|---|---|---|---|---|---|
| 硬表面体（29 块，11 块有材质） | 158 | 125 | 160 | 123 | 0 |
| 网格体（13 块，3 块有材质） | 49 | 0 | — | — | 0 |

**要统筹知道的一处**：老 app 把硬表面体转成网格体时，背面会单独变成一张面，它的材质就是「内置背面」，所以老的看起来是背面色。照这个提议，这种面就成了空，画风会按没上材质的正面来画，看起来会变。这 22 份里没有这种面，别的文件也许有。第三十五节说「画成什么样归画风」，我照这个写，没有加任何补偿。

---

## 三、数据层的测试各花多少秒（2026-11-17 夜，这台机器，16 核，负载 0.25）

**常跑的那一套**：每份文件单独起一个 node，测的是 import 加跑完，各三次，取中间的。

| 文件 | 条数 | 秒 | 说明 |
|---|---|---|---|
| `undo-tables-attacks.test.ts` | 50 | 0.20 | |
| `undo-tables-guard.test.ts` | 2 | 0.14 | |
| `file-format-attacks.test.ts` | 60 | **3.43** | 慢的是 5 条，见下表；别的 55 条合计约 0.4 秒 |
| `file-format-guard.test.ts` | 7 | 0.05 | |
| `binary-layout.test.ts` | 13 | 0.10 | |
| `paint-zip-guard.test.ts` | 3 | 0.04 | |
| **合计** | 135 | **约 4.0** | 提议的额度「数据层 10 秒以内」：在里面 |

`file-format-attacks` 里慢的 5 条，每条都造一份约 3.9 MB 的文件来量读写了多少：

| 条 | 秒 |
|---|---|
| #101 只改一小块再存（按段原样抄 3.9 MB） | 0.84 |
| #77 名单只解开头 | 0.60 |
| #87 带 padding 的块 | 0.51 |
| #81 一段一段写（最大一段 1 MB） | 0.48 |
| #78 打开只读 4 段 | 0.46 |

它们量的是读写了多少字节，不是坏文件。「坏文件那一类 3 秒以内」不受它们影响：坏文件那些条合计不到 0.4 秒。这 5 条要是共用同一份大文件，估计能省 2 秒左右。这是估的，没量，也没改。

经并行跑法（`node test/par.mjs --files=…`，每份另起进程，含起进程的开销）：`file-format-attacks` 1.7–3.6 秒（机器忙的时候慢），别的 0.12–0.31 秒。

**不在常跑那一套里的**（改到这三个库时才跑）：

| 什么 | 秒 |
|---|---|
| `node test/file-format-random.ts`（默认跑 3 秒） | 3.3 |
| `node test/undo-tables-random.ts`（默认跑 3 秒） | 3.3 |
| `node test/file-format-scale.ts`（村庄 + 城） | 8.8 |
| `tools/convert-legacy/run.ts`（22 份真文件，转、读回、核对） | 0.7 |
| `check-official.py`（官方 safetensors 库 + Python zipfile） | 0.2 |
| `selftest-mutations.ts`（改坏 50 处 + 拆矩阵 4005 对） | 1.3 |

**顺带量到的**：整个软件的串行全套（`node test/run.mjs`）三次是 83–91 秒；并行全套（`npm test`）之前量的是约 31 秒。「全软件一分钟」按并行算在里面，按串行算不在。

---

## 四、第三十六节没写、要统筹定的事

1. **两个口子都说是的时候谁赢**：文件写明「这个名字是人的」，而这一版程序也认识这个名字（比如人先起了个名字，后来程序也用上了）。推荐文件写明的赢（当成人的，不解释、不查），名单里注明「和程序的名字撞了」。这一条跟名字怎么定是一起的。
2. **人起的名字进内存表**：内存表的名字现在只许小写英文、数字、下划线，不许有点。两条路：放宽成「不空、没有控制字符」；或者自定义的列在内存里换一个内部名，文件里的名字放在声明里。推荐放宽：一个名字只有一个写法，少一层对照。
3. **变长的自定义列在内存里**：加一种 `bytes`（每格一段字节），还是用现有的 `ints` 装字节值（不加类型，内存是 8–16 倍）。推荐加 `bytes`。
4. **复制、粘贴一个实体时，人的表里挂在它上面的行**跟着复制，还是不跟？第三十六节只说了删。
5. **人的表里「挂在哪个实体上」那一列写错了**（不是 I32，或者值超出实体的行数）：第三十六节的表说「对不上就降成别的数组，永远不记成毛病」；但那一列是程序定意思的列，按第 4 条保证写错了就算毛病，有毛病的块不能装进来改。两句打架，选哪个？降成别的数组，这一块还能改，只是那张表不再跟着实体走；记成毛病，这一块就不能改了。
6. **零行的时候**：
   - 人的表一行都没了（实体都删了）：照写零行，还是不写？推荐照写。不写的话，这张表有哪几列就悄悄没了，这不是人自己清的。
   - 程序的表零行、但带着不认识的列：零行的程序表照第 26 条不写，那几列也写成零行还是不写？
7. **说自定义数组的说明**（`unit.health.hp`、`ref.health.target`、`omitted.health.hp`）：推荐一概不解释、原样带着。
   - 得到的：说 `omitted.` 的那一列，行数本来就跟着它那张表，增删行以后照样对。
   - 代价：说 `ref.` / `range.` 的，行一变就指错。这正是第三十六节写的「不兜底」，但名单上要不要注一句「带着行号的说明，改过这块以后可能指错」？推荐注。
8. **删一个自定义数组时，说它的说明**（`unit.<它>` 等）一起删吗？推荐一起删，名单上那一项连带着列出来。
9. **清单里不认识的键怎么「原样」**：照文字原样（存那一段 JSON 原文），还是解成值再写出去？解了再写，大整数会丢精度，写法也会变（比如 1.0 变成 1）。推荐照原文。
10. **清单 `conventions` 里不认识的约定**：原样带着打开，还是打不开？约定是语义；不认识的约定不理，可能把数据读成别的意思。推荐打不开、明说是哪一条。这一条和「清单里不认识的键原样带着」不一样，所以单列出来。
11. **新块的路径被一个不认识的条目占着**（或者改了一块的路径，正好撞上）：推荐拒存、点名两边，不替人删那个条目。
12. **几何块里的自定义数组现在能不能删**：推荐这一段只列不删，删和跟着改动走一起归几何内核。
13. **几何块的保留名单住在库里**：要让检查只读保留的名字，库就得知道几何块哪些名字是保留的。这和第十九节第 5 条（几何自检照文件里的说明来，不按种类写死）的做法不一样。现在这份名单只在转换工具里，要搬进 `lib/file-format`，一份给检查和转换共用。另一条路是检查照旧查所有「没写明是人的」数组，但那样的话，别的版本的程序写的、这一版不认识的数组又会绊倒检查。
14. **自定义数组写回时的先后**：推荐照来源文件里原来的先后（程序不会凭空造自定义数组），保留的照旧在前。这样同一份内容存两次逐字节一样。
15. **名单读多少**：`custom()` 会读每一块的头，每块一次小读。1000 棵树就是 1000 次小读。推荐这样做，名单才全；不愿意的话，也可以只报已经读过的块，名单上写明「还有 N 块没看」。

**名字那一条**（统筹说等消息）：改名对照表没做。现在要分「程序的 / 人的」的地方都走 1.2 那个口子。名字定下来以后，只用填 `isReserved`、`isDeclaredCustom`、`entityHookOf` 这三个，再看契约号要不要变、22 份文件要不要重出。
