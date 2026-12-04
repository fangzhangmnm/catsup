# 元婴里的「几何类型」这一层：设计稿

> created 2026-11-29 by Claude Fable 5.2；同日晚照 user 的话改成设计稿（注册制、unknown-type、单位另立一层）。as-of：三维仓本地 main，39984681 之后。
> 定了的和原话 = `ai-docs/talks/20261129-geometry-type-layer-in-yuanying.md`。**user 11-29：「不开工，我们就做设计稿，以及做加的工作项，我会排序。」** 工作项 = 上岸表第 97–100 件（2026-11-29 第六次整理之后的号）。形状在施工中变了要回写这一页。
> 标【定了】的是 user 说的；标【提案】的是统筹写的，没定。

## 一、它是什么

- 【定了】位置：元婴里，文档的口下面，和部件和展开并排。
- 【定了】它知道：有哪几种几何类型；每一种的真相是哪几列、每列的数据类型；每一种「表和表之间怎么连才算这种类型」的规矩。
- 【定了】它是这种几何的数据结构的专家，不知道怎么改。怎么改归自由建模。它和自由建模都要用的算法放小库。
- 【定了】几何类型用注册制，可以扩充，不写死（user：「可扩充，不写死，用注册制度」）。现在登记三种：mesh、brep、empty。
- 【定了】它不管：行号指着活着的行（元婴本来就查）；点的位置合不合理、流形不流形（归自由建模）；用户自己挂的列（任何定义都可以挂，比如刷怪区、草高、碰撞类型）；派生数据怎么算；列的单位（另立一层，第六节）。
- 【提案】目录 `src/document-model/geometry-type/`。

## 二、三种登记的类型和 unknown-type

- mesh：真相六列；规矩见第三节。
- 【定了】brep：空壳——名字登记上，真相列单子是空的，没有规矩，没有派生数据的做法，没有编辑。做 brep 的时候再填。
- 【定了】empty：算一种。没有真相列。
- 【定了】unknown-type：定义上这一格没写、或者写的不是登记过的名字 = 自动当成 unknown-type（user：「没写或者写错了自动变成unknown-type」）。它的 attribute 不能写（user：「unknown-type attribute不能写」）；不检查，不改。别的（名字、摆放、property）照常。

## 三、维护的不变量

1. 【定了】`geometry_type` 这一格不能直接改写（换类型只能走明着的转换；转换以后再谈）。
2. 【定了】mesh：真相六列都在，每列的数据类型对；删不掉。
3. 【定了】mesh：每张面从第一个角顺着 next 走回起点；每个活着的角正好在一张面的圈上。
4. 【定了】mesh：角指着活着的边，那条边两头正是这个角的点和下一个角的点。
5. 【定了】mesh：每条边有两头；两头是两个不同的活着的点；一对点最多一行边。

【定了，「先这样」】两种跑法：落定前只查这一步碰过的行，不成立 = 拒这一步（一条命令当中暂时不成立没关系）；打开文件时整份查，不成立 = 读不懂，不自愈。

## 四、对外的口【提案】

```ts
// src/document-model/geometry-type/index.ts

export const GEOMETRY_TYPE_KEY = "geometry_type";          // 原来叫 definition_type

/** 一列真相：哪张表、哪一列、数据类型、宽、是不是行号列（指着哪张表）。 */
export interface TruthColumn {
  readonly domain: string; readonly column: string;
  readonly dataType: "f64" | "i32" | "u8" | "bool";
  readonly width: number; readonly indexOf?: string;
}

/** 一种几何类型的登记：名字、真相列、规矩。规矩的问法和元婴现成的 Rule 一样：
 *  changes = 这一步变了什么（只查碰过的）；null = 从头查全部。 */
export interface GeometryTypeEntry {
  readonly name: string;
  readonly truthColumns: readonly TruthColumn[];
  check?(reader: AssetReader, guid: Guid, changes: AssetChange | null): readonly RuleProblem[];
}

/** 登记册：登记一种；名字重了 = 抛。 */
export interface GeometryTypes {
  register(entry: GeometryTypeEntry): void;
  get(name: string): GeometryTypeEntry | undefined;          // 没登记 = undefined（unknown-type）
  /** 这个定义是哪一种：登记过的那一条；写了没登记的 = "unknown"；不是定义 = undefined。 */
  of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined;
}

/** 交给文档的口的登记单：只交规矩（第三节）。 */
export function geometryTypeRegistration(types: GeometryTypes): Registration;
```

- 元婴现成的规矩的口（`Rule.check(reader, changes | null)`）够用，**不用给元婴开新的口**。
- 【定了】类型的登记归这一层自己管（user：「注册当然geometry-type管」）。

## 五、拿掉的【定了：「都拿掉」】

> 后四条是上岸表第 100 件，2026-11-29 做了（Claude Opus 5.5）；`readMesh` 里留着一个防死循环，等第 109 件（规矩在落定时查还是每条指令之后查）。做了什么看上岸表那一行。

- 工件和文档注册单上的「内置列」`builtinColumns`（一个口，整个拿掉）。
- `src/freeform/kernel/edge-rows.ts`。
- 自由建模底座里抄的真相六列的单子 `STRUCTURE`、自由建模注册单上的 `builtinColumns`。
- 网格小库 `readMesh` 里的检查：只剩把圈读出来。三角形的缓存不再每次重算都查。
- 吸附对象、交给显示的三角形和线里「两头是同一个点的边跳过」。
- 网格小库里的真相六列单子 `MESH_COLUMNS`（改成读这一层的）。
- 读 `definition_type` 的几处（`src/derived-data/of-document.ts` 等）改成问这一层。

## 六、列的单位：另立一层 attribute-unit【做了：上岸表第 97 件，2026-11-29】

> 2026-11-29 回写（Claude Fable 5.2；user：「catsup 97 … 做」）。这一节末「没谈细的」几处开工时这样定了（Claude Fable 5.2 定的，开工时在对话里列给 user 了；user 改口以 user 为准）：
> - 一列是哪一种：写在这一列自己的声明里（`ColumnSpec.type`），和行号列的 `of` 同一处；带量纲的带 `unit`，枚举带 `names`。原来的存法名字（`f64` / `i32` / `u8`）不再出现，一格多大由种类定。
> - 文件里：文件头保留的键 `attributes`，列 → 它的声明；`index_of` 并进去；每一列都要有。契约号 15。
> - 登记册：`src/utilities/units` 的 `UNITS`，三栏 = 单位那句话 / 哪一类量 / 一个国际单位是多少格；现在两条：`1e-6 m`（长度）、`1`（无量纲）。
> - 读点的位置：照这一列写的单位查登记册（`lib/mesh` 的 `pointPositionPerMeter`），要求是登记过的长度；`unit.point.position` 这条表的说明退役。
> - 枚举：代码里原来一列都没有；这次立了种类和「数必须在名字表里」。
> - 这一层在 `src/document-model/attribute-unit/`：规矩 `attribute-unit`（单位必须登记过）、`quantityOf`（这一列是哪一类量，给几何类型要求「必须是长度」用）。
> - 没做：换单位的明着的动作、枚举加名字、`string`。
> 第四节提案里 `TruthColumn.dataType`（`"f64" | "i32" | "u8" | "bool"` 加 `indexOf`）是这之前写的，第 99 件开工时照列的种类改。下面是当时的讨论，留着原样。

user 11-29：「我再反思一下，就是一个数据类型要不要带单位，我觉得要，那么我改口，归元婴，而且不是geometry type，而是加一个attribute-unit的规则，在geometry type下面，也许是和引用 命令这些平行」

- 【定了】列带单位；归元婴；不归几何类型；在几何类型下面，和管引用、命令那一排并排（user：「attribute-unit就放在引用 命令这一排」）。
- 【定了，收束时的版本】列的种类（user 11-29 的名字）：`bool`、`enum`、`index`、`floatWithUnit` / `intWithUnit`、`genericFloat` / `genericInt`，以后可能有 `string`。别人的编程语言是 bool、int、float，我们是这几种。
  - `index`：行号列，指着别的表的行（现在的声明 = `index_of`）。
  - `enum`：一列自带「几号是什么名字」的表。
  - `floatWithUnit` / `intWithUnit`：带量纲的数，必须写一句登记过的单位；无量纲是其中明写的一条。
  - `genericFloat` / `genericInt`：序号、身份证号、句柄这类，不带单位，这一层不管。
  - `bool`：不带单位。
  - 同一晚先说过「每个数字列必须带单位、没写明是错误」，随后放宽成上面这样（user：「这么说我们还是放宽，只有单位列才要单位。枚举类型也同理」）。以这一条为准。
- 【定了】几何类型的真相列能要求单位，要求的是一类量、不是一句死的单位：比如 mesh 说点的位置必须是长度，文件里写哪一句长度单位都合规，读的人照文件写的那句读（user 选的「甲」）。
- 【定了】已经有数的列，单位不能直接改写，要一个明着的动作。
- 【定了】度量衡小库的登记册做成一张表。
- 【定了】单位那句话必须是度量衡小库登记过的。〔2026-12-04 user 改了：单位那句话程序没登记过的列「原样带着」，规矩 `attribute-unit` 拿掉；点的 `position` 必须是长度照旧。见 `talks/20261204-remaining-three-file-protocol-workorders.md` 第八轮。〕
- 现状：只有一列有单位——点的位置，写在表的说明里（键 `unit.point.position`，值 `1e-6 m`，常数在度量衡小库 `src/utilities/units`）；`readMesh` 和三角形的缓存各查一次「不是这句话就读不懂」。
- 现状（回 user 问的「现在登记放在哪，也是 property 吗」）：不是 property。单位写在「表的说明」里：一份几何一本，键值都是文字，存在几何那个文件的文件头里。行号列的声明也在同一个文件头里，是保留的键 `index_of`（列 → 它指着哪张表），工件不许别人用这个键。所以「行号列」和「带单位的整数」现在已经是两种声明。词典第 16 条早写着「geometry 里的列，单位和一格多大写在这一列的说明里」。
- 没谈细的（user：「不用抠的太细，我觉得可以收束了」）：一列是哪一种在文件里怎么写；登记册那张表有哪几栏、先登记哪些单位；选甲之后读点的位置的地方都要照文件里的单位换算；枚举表在代码里现在做到什么程度（这次没核）。动手那一件开工时再定。

## 六½、改名和老文件【定了】

`definition_type` → `geometry_type`。文件契约号 14 → 15，14 的整份拒开，不转换（user 11-29）。

**做了**（上岸表第 98 件，2026-11-29，Claude Opus 5.5）：代码、测试、脚本里的名字全换成 `geometry_type`；契约号用第 97 件已经升好的 15，没有再加号。读它的地方（`of-document.ts`、吸附对象、交给显示的几何）还是直接按键读，改成问几何类型那一层是第 99 件的事。

## 七、动手时可能要报的口

- 第三节第 1 条要知道这一格原来的值。规矩的口现在只给现在的样子和「哪里被写过」，不给旧值。不够的话停下来报。
- 第 3、5 条只查碰过的行时，要问「哪些角指着这个点」「哪些边用着这一对点」，这是元婴的行号反查。规矩里拿不拿得到，动手时核；拿不到停下来报。
- unknown-type 的只读要在落定前拒掉对它的写；规矩的口够不够，动手时核。

## 八、没定的（汇总）

1. attribute-unit 没谈细的几处（第六节末），开工时再定。
6. 「工件落定的门里不查几何规矩」那句要不要作废（user：「也许可以sunset」）。
7. 换类型的明着的转换（user：「以后可以讨论」）。

## 九、做出来的样子（上岸表第 99 件，2026-11-29，Claude Fable 5.2 回写）

第四节的提案施工时变了的地方，以这一节和代码为准（接口头文件 `api/` 重打过）。

```ts
// src/document-model/geometry-type/index.ts
export const GEOMETRY_TYPE_KEY = "geometry_type";
export const DEFINITION_ASSET_TYPE = "definitions";
export const GEOMETRY_TYPE_RULE_NAME = "geometry-type";

/** 一列真相：照 attribute-unit 定的列的种类写；带量纲的列要求的是一类量。 */
export interface TruthColumn {
  readonly domain: string; readonly column: string;
  readonly type: ColumnType; readonly width: number;
  readonly of?: string; readonly quantity?: Quantity;
}
export interface GeometryTypeEntry {
  readonly name: string;
  readonly truthColumns: readonly TruthColumn[];
  /** 交回第一处毛病（一句话），都成立 = null。change = null 整份查。 */
  check?(reader: AssetReader, guid: Guid, change: AssetChange | null): string | null;
}
export class GeometryTypes {
  register(entry: GeometryTypeEntry): this;                 // 名字重了、样子不对 = 抛
  get(name: string): GeometryTypeEntry | undefined;
  names(): string[];
  of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined;   // 不是定义 = undefined
}
export function standardGeometryTypes(): GeometryTypes;      // mesh、brep、empty
export function geometryTypeName(reader: AssetReader, guid: Guid): string | null;   // 写着的名字，原样
export function geometryTypeRule(types: GeometryTypes): Rule;
export function geometryTypeRegistration(types: GeometryTypes): { readonly name: string; rules(): readonly Rule[] };
export const MESH_GEOMETRY_TYPE, BREP_GEOMETRY_TYPE, EMPTY_GEOMETRY_TYPE: GeometryTypeEntry;
```

和提案不一样的地方：

- `TruthColumn` 照第 97 件的列的种类写（`type` 是 `ColumnType`，`indexOf` 改叫 `of`，加 `quantity`）。
- 一种类型的规矩交回一句话（第一处毛病），不是 `RuleProblem` 的清单；规矩的名字只有一个 `geometry-type`。
- 登记册是一个类；多了 `names()`、`geometryTypeName`（派生数据按名字挑自己的做法时问它，不用拿到登记册）。标准的那一本由 `standardGeometryTypes()` 交，装在 `src/document-model/document/standard.ts`。

第七节那三处「可能要报的口」核出来的结果：

1. `geometry_type` 不能直接改写：没有开口。判法是「这一步写过这一格、这样东西又不是这一步整样新放进来的」。写回同一个名字容器不记成写过，所以不拒。
2. 只查碰过的行：读的面上现成的行号反查 `referrers` 够用，除了一种情况——已有的一张面的「第一个角」被改写到别的圈上、原来那一圈还活着，没有旧值找不到原来那一圈。现在这一步只要可能改写了已有的面的第一个角就整份查这一份网格。要不要给规矩的口加旧值，没定（报给 user 了）。圈的那一条为什么只看碰过的行就够，写在 `mesh.ts` 头上。
3. unknown-type 的只读：现成的口够（规矩看这一步的差里这样东西的表动没动）。整样东西是这一步新放进来的可以带着表进来（Claude Fable 5.2 定的，报给 user 了）。

跟着变的：

- 「真相六列都在」是每一步落定时都查的，所以空的 mesh 定义不能单独落定；建定义的那一步要同时建六列。没有加新命令（`asset.add` 加六条 `asset.addAttribute`，或者同一步里跟一条会加几何的 mesh 命令）。
- 「内置列」拿掉之后，真相列在一条命令当中删得掉，落定时没有 = 拒；整张表也拿不掉了（以前不拦）。
- 自由建模的底座只对几何类型是 mesh 的定义开工。
- 第八节第 6 条（「工件落定的门里不查几何规矩」）：这一件做完，mesh 的三条规矩在落定前查，那句话不再成立。

