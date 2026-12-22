# 契约：元婴的 API

> created 2026-11-24 by Claude Fable 5.2（Catsup统筹）；同日照 user 1.587–1.590 重写了「规矩」「怎么叫」和写的那一块。as-of 分支 foundation-1、第二十刀之后。**状态：草稿，等 user 逐块批。批之前不照它施工。**
> user 1.586：「我们现在专心干一件事，把api给定好，分写真相的，读真相的，和读derived data的，然后语法糖以后在管，这个不归元婴。」「但是语法糖也是需要我好好设计的而不是你随便乱加的，就是也要我approve，相当于以后我们的契约就是这个api」
> user 1.587、1.590：「如果拆成原子之后中间不保证正确性，就不是糖」「关键是如果拆开来正确性有问题，那么说明你拆的时候用的几个原子也不保证正确性」
> 记号：**现成** = 代码里已经是这样；**新** = 统筹新提的名字或者口，要你批；**拿掉** = 提议从契约里拿掉；**定不了** = 现在还不配进契约，写明等什么。
> 这一页以后是契约本身：加一个口、改一个名字，都先改这一页、你批了再做。

> **部件引擎工单第 2 刀之后（2026-12-05，Claude Fable 5.2；做了，在本地 main）：元婴里一条命令只是「名字 → 程序」。** user 2026-12-05：「我觉得元婴的正确性是对api系统无知的。api的正确性翻译元婴的panic」「参数的样子搬到 APIRegistry 一起做」。每条命令的说明、参数的样子、查参数（说一句 `badArgs`）搬到了系统层的 `APIRegistry`（`src/systems/api`）；元婴的命令登记（`src/document-model/command-registry`）不再认识这些。元婴对外变了的两处：文档的 `commands()` 换成 `commandNames()`（只有名字）；`HISTORY_ACTIONS`（两个动作的说明）搬到 `src/systems/api/document-model-api.ts`。元婴的命令的程序不靠上面有人先查过参数：样子不对的参数要么被拒、要么照元婴自己的规矩写对（红线测试 `test/document-model-bad-args.test.ts`）。下面各节里写着「登记那一层查参数的样子」「登记册先拒」的地方照这一条读：查的是 `APIRegistry`；不经它直接对着文档叫，样子不对的参数是抛，不是说一句。
>
> **列的默认值工单第 3 刀之后（2026-12-17，Claude Opus 5.5；major 是 user 12-17 批的）：`grown` 剩两个词；一格许不许是 NaN 只看 `default_value`。** ① `inheritance.grown` = `default_value`（填这一列的 `default_value`）/ `neighbour`（抄挨着的那一个，没有旁边 = 填 `default_value`）。`empty`、`nan` 没有了，写了 = 当场拒。② 容器放开 NaN 的判据 = `default_value` 里有 `null`（`nanAllowed`），和 `grown` 无关；文件库同一条。`null` 可以只写在几个分量上，放开的是整列。③ 没写 `default_value` 时照类型补的只剩两种：行号列 −1、别的 0；凭空是「没有」的列得自己写 `null`。④ 从老面的一条边上长出来的面的角照 `grown` 办（`neighbour` = 抄老角）；默认的继承规则表里，角上不是行号、不是不认识的种类的列改成 `neighbour`。⑤ 几何类型 mesh 3.0.0，第 2 版的文件有转换（`src/backward-compatibility/mesh/from-2.ts`）。下面几条里写着 `grown` 是 `empty`、`nan` 的地方以这一条为准。
>
> **列的默认值工单第 1 刀之后（2026-12-17，Claude Opus 5.5；形状 user 12-17 批）：一格凭空来时填什么，明写在这一列自己的声明里。** ① 列的声明（容器的 `ColumnSpec`）多一栏 `default_value`：一个数组，长度 = 宽，每个分量一个有限的数或者 `null`（= NaN，只许写在存小数的两种列上）；行号列每个分量都是 −1。建列时可以不写，容器照类型补（行号列 −1，`grown: "nan"` 的列 `null`，别的 0），`columns()` 交出来的一定带着。② `defaultOf` 没有了，换成 `cellFromNothing(声明)`（宽度个数，`null` 已经换成 NaN）；要知道空格填什么的都问它。另外交出 `defaultValueByType`（没写时照类型补的那一份）、`defaultValueProblem`（样子对不对）。③ 命令 `document.asset.add_attribute` 的 `spec` 多这一个可以省的键，没写 = 补上并说 `defaultValueDefaulted`；登记底层命令的钩子多一个 `defaultValue`。④ 几何类型的登记里真相列多一栏必写的 `default_value`；进门多两个代号 `defaultValueDefaulted`、`defaultValueNotRecognized`（写着的这个程序不认识：原样进 `unknown_fields.default_value`，照类型补的那一份办）。⑤ 这一刀 `grown: "nan"` 和「全是 `null`」绑在一起（第 3 刀拆掉了，上一条）。下面两条里写着 `defaultOf`、`fromNothingOf` 的地方以这一条为准。
>
> **绘制工单第 8 刀之后（2026-12-10，Claude Fable 5.2；做了；user 12-10：「改元婴加凭空同意」）：一格是凭空来的，照这一列声明的「凭空」填。** 加列（`addColumn` / `document.asset.addAttribute`）时已经在的每一行、加行（`addRows` / `document.asset.addElements`）时没给值的列：这一列的声明里写了 `grown: "nan"` = 填 NaN；别的照旧填默认值（`defaultOf`：行号列 −1，别的 0）。容器里只有一处（`arrays.ts` 的 `fromNothingOf`）。`grown: "neighbour"` 的列容器照旧填默认值（「旁边」是谁容器不知道，跟旁边由知道的那一层给值）。命令的参数照旧不收 NaN（2026-12-16 起 `document.asset.set_attribute_values` 的 `values` 例外：API 登记处放行，收不收由列的声明判；user 批，绘制返工工单第 10 刀；元婴没改）。下面「每一格永远有值」那一条里的「没给值的格填默认值」照这一条读。
>
> **上岸表第 127 件之后（2026-12-02，Claude Fable 5.2；做了，在本地 main）：每一格永远有值，照 Blender。** user 2026-11-30：「has建议拿掉，太浪费空间了，照着blender来」。下面各节里写着「可以空着的列」「`has(name)`」「`setHas`」「`asset.setAttributeHas`」「`asset.deleteAttributeValues`」的地方都不再成立，以这一条为准：① 列的声明（`ColumnSpec`）没有 `optional` 一栏；② 表的读法没有 `has(name)`，写法没有 `setHas`；`ColumnInit`、`CellsBefore` 没有 `has`；③ 底层命令 `asset.deleteAttributeValues` 退役，`document.asset.addAttribute` 的 `spec` 里没有 `optional`；④ 行号列的一格 = −1（不指着任何一行）或者一个行号；工件自带的规矩 `index`、行号反查、落定时填洞都认 −1；⑤ 加行（`addRows` / `document.asset.addElements`）、加列（`addColumn` / `document.asset.addAttribute`）没给值的格填默认值：行号列 −1，别的 0（bool = false，enum = 第 0 个名字）；容器多一个读默认值的口 `defaultOf(spec)`；⑥ mesh 的内置列（选中、棱、平滑、不画线、藏、接缝）是普通的布尔，0 = 关；Active Selection 的三格没有 = −1；⑦ 列的继承规则的词没改：`grown: "empty"` = 填默认值，`merge: "same"` 不一样 = 填默认值，`merge: "all"` 不是都有 = 取头一个是 0 的那一格；⑧ 文件的契约号 17 → 18：文件头里一列只声明一个数组，契约 17 的整份拒开。第 ⑤ 条（没给值填什么）开工时报给了 user，照 Blender 先做了，user 没逐条回。
>
> **上岸表第 126 件之后（2026-12-02，Claude Fable 5.2；做了；下面四处的形状和名字 user 12-02 批了：「12345同意」）**：① 几何类型的登记（`GeometryTypeEntry`）多一栏 `builtinTables`（内置的表：表名、每一列的声明、建定义时建几行）；`addTruthColumns` 建真相列时一起建内置的表；多一个问法 `builtinTableOf`。② mesh 登记一张内置的表 `active`（三列行号列 `point` / `edge` / `face`，可以空着，建定义时带一行）；读法 `activeSelectionOf(reader, guid)`。③ `mesh.selectShortestPath` 的 `from` 从必给变成可以不给，`mesh.selectNth` 的起点从「正好给一个」变成「最多给一个」：没给 = 读 Active Selection，没有 = 说一句 `noActiveSelection`、什么都不改。④ 不算改过的地方（`STANDARD_UNSTAMPED`）加 `active.point` / `active.edge` / `active.face` 三列。没有新加命令。

> **上岸表第 114、115 件之后（2026-11-30，Claude Opus 5.5；user 当天批）**：① 列的声明（容器的 `ColumnSpec`）多一栏 `inherit`：几行并成一行时取谁（`merge`：all / any / first / same）、凭空挨着长出来时跟不跟旁边（`grown`：empty / neighbour）、并的时候值不一样要不要说（`differ`：say / quiet）。哪种列都可以带，容器只查样子、不解释；跟着声明进文件（文件头 attributes 里多一栏，契约号 15 → 16，15 的整份拒开）。底层命令 `document.asset.addAttribute` 的 spec 跟着多这一栏。② 几何类型的登记多一栏「内置列的声明」`builtinColumns`，加一个读法 `builtinColumnOf(登记, 表, 列名)`；mesh 登记了选中、棱、平滑、不画线、藏（边、面）、接缝、材质槽（`MESH_BUILTIN_COLUMNS`）。加这些列的人都从这里拿声明（user 选的放法：「A」）。③ mesh 的规矩多一条：四张表上除了真相六列，每一列都带 `inherit`（user：「只对自由建模」；别的几何类型不要求，硬表面以后再想怎么对应，原则上尽量无损来回转）。④ 边的规则不照第 115 件原文简化（user 选「A」）：现在的规则就是 Blender 4.5 焊点、溶解点的做法（`BM_elem_flag_merge_ex`）。
> **绘制工单第 3 刀之后（2026-12-09，Claude Fable 5.2；三处 user 12-09 批）**：列的继承规则从三栏变四栏——多 `interpolation`（夹在几个之间时：`linear` 按各占多少混 / `nearest` 取占得最多的那一个）；`grown` 多一个词 `nan`（凭空时填 NaN）。`linear`、`nan` 只许写在 floatWithUnit、genericFloat 两种列上。容器的「小数必须是有限的数」只对声明里写了 `grown: "nan"` 的列放开 NaN，无穷大照旧拒。`inheritanceProblem(继承规则, 列的种类?)` 多一个可以不给的参数。几何类型多一个口 `withInterpolation`（继承规则只缺这一栏的声明进门时照默认表补）。做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第八节。

## 2026-12-18 元婴返工工单第 3 刀加的口（做了，在本地 main；设计 = `20261218-yuanying-rework-workorder.md` 第十一节，user 12-18「先按你定的这个落账」；做出来的样子 = 同一页第十二节）

- 开着的命令：手势上 `runOpen`（跑一段递进来的程序，算一条命令）；文档的票上 `runOpen(assets, program)`；系统层的命令上下文 `openCommand(assets, program)`。名字是工作叫法。
- 程序拿到的把手 `OpenTables`：只绑着点名的 asset 的表；表上加行、删行、加列、先留够地方；列的柄上逐格写（`set` / `setRow` / `setMany`，写和记是同一个函数）、只读的整列 `data`、行号列上绑定的反查。整列写（`writable`）第 4 刀做了（下一条）。
- 程序跑着时：手势的每个口都抛（不套）；派生数据的账取不了；表拒立记号、拒发布。
- 第 4 刀（2026-12-18，Claude Opus 5.5；做出来的样子 = 同一页第十四节）：列的柄上 `writable()` = 整列写：过门、整列抄一份、交回可写的数组，关的时候和表那一级动之前比出来进同一套账；一列在一段里只走一条路；行号列走整列时这一段里反查抛。`runOpen` 之后 `lastComments` 是空的。
- 第 10 刀（2026-12-18，Claude Opus 5.5；user 12-18「批」）：表的把手上 `columns()` = 这张表现在挂着的列的声明，和读的面上那张表的 `columns()` 同一份；这一段里加的列当场在里面。只读声明，没有新的写的口。
- 第 11 刀（2026-12-18，Claude Opus 5.5；改读的约定 user 12-18 批：「甲（建议）：关的时候换内存。同意」）：**读的约定改了**——读的面上的整列（`table(…).column(name)`）、把手上的 `data`，原来「只保到这张表下一次加行、加列之前」，现在也只保到这一列下一次被开着的命令整列写（`writable`）、那一段关了之前：关的时候这一列换一块内存，交出去的那一块作废（开发检查开着时填毒值）。整列写当中，读的面上通用的反查 `referrers` 碰到正在整列写的行号列 = 抛（和绑定的反查同一个规矩）。整列写比一格照位比（−0 和 0 算不一样）。做出来的样子 = 工单第二十四节。

## 2026-12-04 晚 文件协议收尾工单第 2 刀（做了，在本地 main；讨论 = `talks/20261204-remaining-three-file-protocol-workorders.md` 第七、八轮）

- **几何类型的登记里，一列真相列多一个可以不写的口 `restore(read, rows)`**（`TruthColumn`）：写了 = 这一列不是必须有的。打开文件时这一列不在、它那张表在，登记册（`GeometryTypes.tablesAtDoor`）叫它照别的真相列恢复，放进表里，进门说的事多一个代号 `truthColumnRestored`（domain、column）。恢复不了 = 不放，照旧算缺了这一列。mesh 只有角的 `edge` 写了。行为是 user 12-04 定的（「如果这一列丢了可以自愈。我们承诺这个」「自动做，顶多提示里说一下」）；这个口的样子做完报给 user、等 user 回。
- **规矩 `attribute-unit` 拿掉了**（user 12-04：「原样带着」）：标准的登记单里没有这一张了，`ATTRIBUTE_UNIT_RULE` 没了。`src/document-model/attribute-unit` 只剩列的种类的名单和 `quantityOf`（这一列是哪一类量；单位没登记过 = null）。真相列的 `quantity`（点的 `position` 必须是长度）照旧由几何类型查。
- 下面一节里「规矩『带量纲的列写的单位要登记过』照旧」那一句以这一节为准。

## 2026-12-04 文件协议收尾加的口（做了，在本地 main；讨论 = `talks/20261204-remaining-three-file-protocol-workorders.md` 第五、六轮）

头两处 user 12-04 批了（「元婴开口可以」）；后四处是做「没写继承规则的列照默认表补、并且披露」（user 12-04 让做的）时加的，做完报给 user、等 user 回。

- **列的声明多一格 `carried`**（容器的 `ColumnSpec`）：这一列的声明里程序没读懂的键和值，一本 JSON 的字典；容器不解释，原样带着、原样交出来，抄、删、撤销跟着这一列走。里面不许有声明的骨架（`domain`、`name`、`array`）和这一列自己读了的那一栏（认识的种类的 `type`、`of`、`unit`、`names`）。`inherit` 可以两边都有：`carried.inherit` = 文件里那一份这个程序不认识的，`inherit` = 程序照着办的。
- **列的种类多第八种 `unknown`（不认识的种类）**，带一格 `store`（`f64` / `i32` / `u8` / `bool`）：文件里写的那个种类的词程序不认识。照存法当成普通的数带着，加行、删行、并行照常维护（没给值的格填 0），宽 1..64；不查数的意思（`f64` 的不查有限）；那个词放在 `carried.type`。底层命令 `document.asset.addAttribute` 的 `spec` 跟着多 `store`、`carried` 两栏。
- **几何类型的登记多一栏 `defaultInheritance(domain, spec)`**：这种类型的定义上，一列没写继承规则时补什么。mesh 交的是默认继承规则表（`meshDefaultInheritance`，图元 × 列的种类；表在 `src/document-model/geometry-type/mesh.ts`）。登记册多两个问法：`GeometryTypes.defaultInheritance(几何类型的名字, 表, 声明)`、`GeometryTypes.tablesAtDoor(guid, 几何类型的名字, 表)`（一个定义的表进门时把每一列的声明整理成元婴收得下的样子，交回整理过的和要说的事）。
- **底层命令的登记多一个钩子 `defaultInheritance`**（`registerAssetCommands` 的第二个参数里，和 `afterAdd` 并排）：`document.asset.addAttribute` 的 `spec` 没写 `inherit` 时问一次，交回三栏 = 同一条命令里补进声明，并且经 `comment` 说一句 `inheritDefaulted`（domain、column、merge、grown、differ）。标准的登记单接的是几何类型的默认继承规则表。
- **登记单多一栏 `atDoor(读好的一样东西)`**（文档的口）：建文档时，读好的内容放进工件之前，各家可以把它整理成自己的规矩收得下的样子——只许补声明里没写的、挪声明里不认识的，不许改人写的值——交回整理过的那一份和要说的事。现在只有几何类型交。
- **文档的口多一个读法 `document.doorNotes`**：建这份文档时进门说的事的清单（一小块普通数据：代号、哪样东西、几个字段），建好之后不变。代号四个：`inheritDefaulted`、`inheritNotRecognized`、`columnTypeNotKnown`、`columnKeysCarried`。
- 没改的：mesh 的规矩「四张表上真相列之外每一列都带 `inherit`」照旧（进门时补，所以元婴里面照旧成立）；规矩「带量纲的列写的单位要登记过」照旧（对用户的列查不查 user 没定）；引用照旧是恰好一个键 `ref` 的字典。
- 内核的块 `transform`：多出来的不认识的键不算认不出（`parseTransform` 读认识的三样，`rotation` 里面只读 `axis`、`angle`）；user 12-04：「内核里面带着不认识的键，可以」。

## 2026-12-04 加的两处（上岸表第 171 件；user 12-04 批的概念，接口做之前在对话里报过）

- **版本不对拒读的东西**（工件这一层）：一样东西的 JSON 里多一个保留的键 `_not_read`，和 `_type`、`_etag`、`_timestamp` 并排，只有工件写。
  - 整样拒读的东西：`{ _type: 类型的名字（可以不是登记过的类型）, _etag, _timestamp, _not_read: { asset: 一包不看的 JSON } }`，它那包不看的字节放在这样东西的字节的位置上。它占着它的 GUID。
  - 拒读的 property：`_not_read: { properties: { property 名: 一包不看的 JSON } }`。它占着这个名字。
  - 放进来只有读入那一个口（`load.asset` 的内容里带着 `_not_read`）。读：照常读这个键（`notReadOf(reader, guid)`、`isNotReadAsset(reader, guid)` 是两个读它的小函数）。写：往整样拒读的东西上写任何东西、往被占着的名字上写，当场抛。抄、删、撤销整个跟着走。清掉拒读的 property = 底层命令 `document.asset.deleteNotReadProperties`（guid、names；写的面 `deleteNotReadProperties`；文件协议收尾工单第 5 刀，2026-12-04，user「一口气做」）：那包不看的内容整个拿掉、名字空出来，names 里有一个不是被占着的名字 = 拒；撤销 = 原样回来。整样拒读的东西清掉 = `document.asset.delete`。
  - 没有加命令。单独清掉一个被占着的名字的命令归 UX 表第 92 件。
- **登记单多两栏**（文档的口）：`properties`（这一家定义的 property：名字 → 号）、`geometryTypes`（这一家登记的几何类型：名字 → 号）。文档的口把各家交的收成一张表 `document.definitions`，不比号。两家交了同一个名字 = 建文档时抛。几何类型的登记多一个 `version`。

## 规矩

1. 契约就是这一页的 API，分三块：写真相的、读真相的、读算出来的数据的。【你定的】
2. 语法糖不归元婴，以后再管；但加糖也要你设计、你批。【你定的】
3. **什么算原子、什么算糖**【你定的判法；下面的说法是统筹照它写的】
   - **原子**：单独叫一下、单独落定，文档还满足不变量清单上的每一条；或者被拒，什么都没变。
   - **糖**：只用原子拼的。因为每个原子单独都保证正确，拆开之后中间每一步一定是对的。
   - 反过来：一条命令拆开之后中间有不对的样子，它不是糖；而且拿来拆它的那几个也不配叫原子。
   - **生的写**：写的面上的一个动作（放、插、删、加行、写格）。它们只在原子里面用，不对外。正确性是在落定的那一下查的，一步里面两下写之间什么都不保证。
4. **正确性有两种，别混。**【user 1.593：「丢东西和做一半是取决于它的定义是什么呗」；下面是统筹照它写的】
   - **文档的正确性**：一个样子对不对。只看不变量清单，和正在做什么命令没有关系。原子和糖的判法里说的「正确性」是这一种。
   - **命令做没做对**：丢没丢东西、做没做一半，是相对于那条命令自己的定义说的。它靠两样保证：命令的定义写清楚做完是什么样；登记的命令只能在一步里跑、自己落定不了，而一步是原子的——要么全做，要么全不做。
5. **名字统一写宾语。**【你定的，1.591】组名是这样东西（asset、part、history）；动词后面写清动的是它的哪一部分（`setPropertyValues`、`setBlob`）。读的口一律「read 加宾语」【统筹照这条提的】。

## 词【你让定的】

| 词 | 意思 |
|---|---|
| command（命令） | 一个名字加一份参数。结果只看两样：进来时的样子、参数。照同样的参数重跑，结果一样 |
| gesture（手势） | 人的一次连续操作。开着的时候在里面跑命令；最后落定，成为历史里的一条；或者取消，什么都没发生。同一时间只能开一个。**一个手势 = 一步 = 历史里的一条 = 撤销一次退掉的东西** |
| preview（预演） | 手势的一个用法，不是命令的属性：回到最近的记号，再跑一条命令。反复预演，留下的只有最后一次。拖动时每帧一次 |
| mark（记号） | 手势里的一个存档点。可以回到它，它之后跑的都退掉 |
| 一步 | 词典里原有的词：对文档的一次改动，原子的。落定前过规矩 |

手势一直守着一条：任何时候，文档的样子 = 手势开头的样子，依次跑过还算数的那几条命令。

## 第一块：写真相的

**只有一个口：命令。**

### 怎么叫

**用语**【你定的，1.603：「gesture里面是一条一条command」】：**手势里面是一条一条命令。命令只在手势里跑，没有手势外面的命令。** 历史里的一条，是一个落定了的手势。

所以对外只有两种口：对手势的，和手势里面对命令的。

**名字以 user 1.605 为准**（他自己列的）：

| 口 | 现在代码里 | 意思 | |
|---|---|---|---|
| `beginGesture(label)` | `begin` | 开一个手势，里面的命令清单是空的 | 原子 |
| `appendCommand(name, args)` | 手势上的 `run` | 在清单末尾加一条命令并跑它 | 原子 |
| ~~`modifyPreviousCommand(name, args)`~~ | —— | **2026-12-15 退役**（手势工单，2026-12-15，Claude Fable 5.2；user 12-15 批）：文档不留跑过的命令，「新的跑不成、原来那一条还在」做不到了。拖动每帧 = `rollbackToMark` 再 `appendCommand`。`gestureCommands`（读开着的手势里的命令清单）同一刀退役 | —— |
| `insertMark()` | `mark` | 记下现在清单有几条 | 原子 |
| `rollbackToMark(m)` | `backTo` | 退到清单只有 m 条时的样子 | 原子 |
| `publishFrame()` | `flush` | 把这一帧发布出去，让显示跟上。不落定 | 原子 |
| `commitGesture()` | `commit` | 落定 | 原子 |
| `cancelGesture()` | `cancel` | 取消，回到手势开头 | 原子 |
| `runGesture(commands)` | `do` | 一口气做完一个手势：开，依次加这几条命令，落定。抛了就取消 | 糖 |
| `history.undo`、`history.redo` | 历史上的 `undo`、`redo` | 撤销、重做一个手势 | 原子 |
| `createDocument(opts, contents?)` | | 建文档：`contents` 没给 = 空的；给了 = 照一批读好的内容建（每样东西的 JSON、表、表的说明、blob），不查规矩。有一样放不进去 = 抛 `DocumentLoadError`（带着是哪一样）。`opts.types` = 有哪些 asset 类型、每种能不能带表（`tables`）、能不能带内容（`blob`）：`{ 类型名: { tables, blob } }`（标准的 = `STANDARD_TYPES`；上岸表第 117 件，user 2026-11-30 批，原来只是名字的清单）。往不能带的类型上加表、写表的说明、放内容 = 写的面当场抛。不再有 `inspectDocument`、`opts.blobs`、「约定」和「谁写的」：那些是文件的东西，在 app 壳的 `src/app/document-file.ts`（上岸表第 116 件，user 2026-11-30 批；edited by Claude Fable 5.2） | |
| `document.checkpoint` | `Checkpoint` | 检查点（名字 user 2026-11-30 定）：`dirty`、`pending`、`differences()`、`pin()`、`confirm(pin)`、`discard(pin)`。建文档的那一刻是第一个检查点；只动了不算改过的地方不算改过。取代原来的 `document.file`（同一件） | |
| `setWriteLock(fn, passes?)` | `setGate` | 修改门（下面单说）。`passes` = 门不让时照样放行的地方，装门的那一层随门交；没交 = 一处都不放行。和「不算改过的地方」是两张各管各的清单（上岸表第 116 件，user 2026-11-30：「对，算成两件」；edited by Claude Fable 5.2） | |
| `reopenGesture()` | `reopen` | 把历史最上面那个手势重新打开：撤掉它、开一个空的手势，样子 = 那一步做之前（2026-12-15 起不重跑，见下面 reopenGesture 一段）| user 问了要不要（1.605）、又问了没有它会影响什么（1.611；回答在总账 2.609：只影响「做完一下之后改刚才那一下的参数」这一类）；没定；document 上还没有这个口。它拼得出来（撤销，开手势，把原来的命令重新加一遍），是糖 |

**命令和手势的差别**

| | 命令 | 手势 |
|---|---|---|
| 是什么 | 一次改动：名字加参数 | 一步还没落定的草稿，里面依次跑过几条命令 |
| 有没有状态 | 没有 | 有：开着、落定了、取消了；有记号 |
| 能对它做什么 | 只能跑进一个手势里 | 开、立记号、回到记号、落定、取消、重新打开、一口气做完 |
| 在历史里 | 记在它所属的那个手势里 | 历史里的一条 |
| 撤销 | 不能单独撤一条命令 | 撤销一次，退掉一个手势 |

**落定做什么**（回 user 1.601；统筹读核心的落定那一段）：落定是「这一步从现在起算数」的那一下。照先后做五件事：

1. 过规矩。不过 = 这一步照旧开着，什么都没算数。
2. 给改过的东西盖新的戳和时刻。
3. 封成一条记录，进历史。要么每一部分都封成，要么整步取消。
4. 历史里等着重做的那些，丢掉；历史太长，最老的挤掉。
5. 当成一次真的改动发布出去。

没落定的时候（手势开着），这五件都没发生：看得见，不算数。取消 = 回到手势开头，历史一点没动。

**为什么不是「跑一条就落定，不满意就撤销」**：点一下就做完的操作，就是这样，那是 `doCommand`。拖着的时候不行，每一帧都落定的话：

- 取消不干净。第一帧一落定，等着重做的那些就被丢了；按 Esc 也回不来，历史里还会留下一条能「重做」的中间帧。
- 每一帧都过一遍规矩、盖一次戳、进一次历史、当成真的改动发布。慢；自动保存、「改没改过」会把每一帧当真。
- 拖的过程中经过一个不合规矩的位置，落定被拒，画面就停在上一帧。
- 中间帧占历史的额度，可能把真的老历史挤掉，撤销中间帧也挤不回来。
- 要点好几下才算一次的工具（比如刀），会变成点一下一条历史。

**reopenGesture**：它作用在历史最上面那一条上。历史里的每一条本来就是一个落定了的手势（`doCommand` 也是开一个只有一条命令的手势），所以它只能对手势，而且只能对最上面那一个。**2026-12-15 起（手势工单，2026-12-15，Claude Fable 5.2；user 12-15 批）：撤销记录是「这一步做了什么」的唯一真相，历史上不记命令和参数，元婴不重跑。** 它把那一条撤回来，交回一个空的、开着的手势：样子 = 那一步做之前，记号只有 0。之后照常加命令、预演。落定出来换成了新的一步 = 新的一条替掉原来那条；一条都没跑、跑了什么都没变就落定 = 原来那一条原样回来（号不变）；取消 = 原来那一条原样回来。打不开的情况：有手势开着；最上面那一条不是手势落定的；撤的那一下被修改门拒了。要落定时的样子的人（底座的给上一步打数）照自己留着的那一下手势重跑一帧；「上一步是怎么叫的」归叫的那个模块自己记。（这一段 12-15 以前写的是：照原来的参数把原来的命令重跑一遍、参数没变就落定 = 原样回来。）

**setWriteGate**：修改门。壳装进来的一个函数。元婴在两种时候先问它：要写「算改过的地方」之前；要撤销、重做一条「改过东西的」之前。它交回一句原因 = 不让；交回空 = 让。登记成「不算改过」的地方不问它，照写。它是家规里的修改锁在元婴里的那道闸：元婴不认识锁，只认识「有人说不让」。

### 原子：一样东西在不在

| 命令 | 意思 | |
|---|---|---|
| `document.asset.add(guid, type, properties?)` | 新建一样东西 | 现成 |
| `document.asset.delete(guids)` | 删。不连删；用着它的变成找不到 | 现成；现在叫 `asset.remove`。user 1.605：删用 delete |
| `document.asset.copy(from, to)` | 抄一样：property、geometry、几何的说明都抄，**字节也抄**（user 1.611：和表同一个策略；第二十三刀已改，c268b544）。抄出来的还指着原来指着的那些 | 加（user 1.605 列了它）。写的面上有这个动作，第二十一刀登记成命令 |

- **「抄」当原子的好处**（回 user 1.595；统筹读代码）：不是为了正确性——不当原子也拼得出来（新建，再一种一种图元加回去）。好处在两处：① 只有容器自己知道「这是抄那一份」，以后才做得了「先共用、写到才抄」；拼出来的抄法一定是把数读出来再写进去，容器看不出新旧是同一份。**今天还没兑现**：现在的抄是整份抄的。② 一样东西有哪几部分（JSON、表、说明、字节），只有工件知道；抄和删一样，在一处做不会漏。

### 原子：property（JSON）

| 命令 | 意思 | |
|---|---|---|
| `document.asset.setPropertyValues(guid, at, ids, values 或 value, by?, sub?)` | 照路放值。一批目标；一人一个值，或者一个值给全部 | 现成；现在叫 `asset.setValues`，照你说的改名 |
| `document.asset.insertPropertyItems(guid, at, by, items, before?)` | 往带身份的清单里插几项 | 现成；现在叫 `asset.insertItems`，改名 |
| `document.asset.deletePropertyValues(guid, at, ids, by?, sub?)` | 照路删 | 现成；现在叫 `asset.removeValues`，改名 |

这三条单独用保证正确：落定前过规矩（摆出圈、重号会被拒），保留的键写不了，非数进不来。它们能把部件清单写成认不出，那是允许的样子，不传染。

### 原子：字节

【user 1.594：「字节是要加带范围的」。统筹的读法：不能只有整个换，还要能只写一段、只读一段，账里也记到范围。】

| 命令 | 意思 | |
|---|---|---|
| `document.asset.setBlob(guid, format, bytes)` | 放上或者整个换掉这样东西的字节 | 新 |
| `asset.removeBlob(guid)` | 拿掉 | 新 |
| `document.asset.setBlobRange(guid, offset, bytes)` | 只盖写一段：从第几个字节起，盖上这么多。长度不变；超出现在的长度 = 拒 | 新 |

- **范围 = 从第几个字节起、多长。** 元婴不知道字节里面是什么，所以它认识的范围只能是这个。
- 读也带范围（第二块）；账也记到范围（第三块）；撤销只记被盖掉的那一段。
- 这三条单独用都保证正确：字节对元婴是不透明的，只查不越界。
- 现在的样子（统筹读的）：普通的字节是「里面永远不变」的，只能整个换。里面能改的字节已经有一套口（画用的就是它），变了哪几块由那份字节自己说。带范围的普通字节可以做成这套口的又一种，容器不用动。
- 要你定：要不要也能改长度（中间插一段、删一段）。不要的话，改长度 = 整个换。 **→ user 1.611（11-25）：字节可以改长度。命令名统筹提 `document.asset.setBlobLength`，等他点头；「中间插一段、删一段」没定。**
- **画不走这里。** 一张画里面怎么改是画画内核自己的事，范围是它自己的块。它在同一步里改，撤销带得回去，但这一步在历史里没有可以重放的命令。这是现在唯一不经命令的写。

### 原子：geometry 的表这一层

> **这一块的展开 = `20261125-attribute-spec.md`（attribute 的规范）**。user 1.597：attribute 的数据规范写进元婴；行号是一种单独的类型；有免疫系统的地方就在元婴的范围内。

【user 1.594：「几何当然得解决」。】

**上一版说这一块「定不了」，是我把两层的「对」混在了一起。** 几何有两层，各有各的对：

| 层 | 它认识什么 | 什么算对 | 谁保证 |
|---|---|---|---|
| 表（元婴） | 图元的种类、行、列、「这一列指着哪种图元」 | 每个数合它那一列的类型（有限的数、整数的范围）；指着别的图元的列，活着的行里的号都指着活着的一行 | 容器当场拒；落定前的规矩（现成的那一条） |
| 网格（建模那一层） | 点、角、面、边 | 认得出的网格：面的角连成一段一段，不倒退、不越界，活着的面不用死掉的角…… | 下一小节 |

元婴不认识点和面。这是你 11-13 定的：「有哪几类，由几何的种类说了算；属性表这一套不认识具体的类」。

**但不是「只当成数组」**（回 user 1.596）。有一种正确性必须归表这一层守：**行号**。行号是这一层自己的东西——删一行留一个空号、存盘时把空号挤掉重新编号，都是这一层干的。所以一列里的数只要是行号，这一层就必须知道，不然它自己一重新编号，那一列就指错了。

- 现在的做法是声明：哪一列是行号、指着哪种图元，写在几何的说明里。这一层照声明做两件事：落定前查它指着活着的行；存盘时跟着新编号改。它不认识角和点，只认识「这一列声明自己是那种图元的行号」。和数据库的外键是一回事。
- **核出来的一个洞（统筹 11-25 读存几何的代码）**：行号的用法不止「指着一行」，还有「一段到哪为止」——每张面的角是连着的一段，面上记的是这一段到第几个角为止。这种列现在声明不了，存盘时不会跟着改。后果：删过面之后存盘，角重新编了号，面上记的「到哪为止」还是旧的；再打开，面和角对不上。现在没发作，是因为新的线里还没有会删面的操作，存盘也没接到真的文件上。
- **定了（user 1.609）：选乙**，面和角之间只用行号。原来的两条出路：甲、给这一层加第二种能声明的关系「一段到哪为止」，照样守、照样跟着编号改。乙、换一种记法，让面和角之间只用「指着一行」（比如每个角记着自己属于哪张面、下一个角是谁），「每张面有哪些角」变成算出来的表。


照表这一层的「对」核，下面这些单独叫都是「对，或者被拒、什么都没变」，所以是原子：

| 命令 | 意思 | 对着现在写的面上的 |
|---|---|---|
| ~~`asset.addDomain`、`asset.removeDomain`~~ | **不要这两条**（user 1.605 问「有必要吗」；总账里他 11-19 定过「表不需要声明」）。往一种图元里加第一个图元或者第一列，它就有了；细节到 attribute 那一刀定 | |
| `document.asset.addElements(guid, domain, count, values?)` | 加几个图元，可以连值一起给。交回行号 | `addRows` |
| `asset.removeElements(guid, domain, rows)` | 删几个图元。别的行号不变；还有人指着 = 拒 | `removeRows` |
| `document.asset.addAttribute(guid, domain, spec, values?)` | 加一列 | `addColumn` |
| `asset.removeAttribute(guid, domain, name)` | 删一列 | `removeColumn` |
| `document.asset.setAttributeValues(guid, domain, name, rows, values)` | 写一列里的几格 | `set` |
| `asset.setAttributeHas(guid, domain, name, rows, has)` | 可以空着的列：把几格标成有 / 没有 | `setHas` |
| `document.asset.setGeometryNote(guid, key, value)`、`asset.removeGeometryNote(guid, key)` | 几何的说明（单位；哪一列指着哪种图元） | `setTableNote` |

- 都是新的按名字叫的命令（写的面上的动作是现成的）。参数里有一串数，登记册要加这一种样子。
- **整列直接写的快路（`touch`）不是原子，只在命令里面用。** 它交出去的是能写的整列，是存法露得最多的一处。
- 「一种图元」叫什么：你说 Kind 怪。这一页先按 Blender 的 domain 写，等你定。

### 网格这一层：不归元婴的原子，但它的「对」要有人守

单独叫一下「加四个角」再落定，表是对的，网格不对：这四个角不属于任何一张面。照你的话，这说明表的原子不保证网格的对。所以：

- **现在有没有一层认识网格**（回 user 1.595；统筹搜的）：没有。新的线里认识「点、角、面、边怎么拼成面」的只有一个文件，就是显示里读几何的那一个；它是读的人，不是一层。容器、工件、文件库认识的是「一列一列的数」这个壳。老程序里有两个建模内核，和它们共用的一小块属性的规矩（`src/attr`，筑基第一步做的）。长计划单上的「几何的共同地基」就是要把这一层建起来，还没做。
- **网格的原子是网格的操作**，不是表的原子：加点、挪点、分边、分面、并面、并边、建面、删、焊点、拷贝、翻面、搬进来、写值。这张表在属性规程里已经有了，连同每一列的值跟着怎么走。它们归建模那一层，等自由建模搬上来时定进那一层的契约。
- **「认得出的网格」只在一处说。** 现在这些检查写在显示里（它碰到毛病不崩，交回「认不出」）。要搬成网格那一层的一个读法：交回一份网格，或者「认不出」。以后拾取、渲染、导出都问它，不各查各的。
- **网格成不成形，元婴不管**【你定的，1.598：「不用管退化几何。只关心数组里面的数字指的是不是正确的下标」】。下标对、但不成形的网格落得下来；读的人由网格那一层的那个读法接住，交回「认不出」。

### 命令的三种结果，和 `comment` 这条通道（user 1.736 定名；样子是统筹定的，没施工）

> **user 1.752 改成两种**：「有两种，well defined自己不panic的是comment。未知错误还是丢」。命令自己认得、自己处理、不慌的（只做了一部分；这一下做不成而且说得清为什么）走 `comment`，命令照常结束；不认得的错照旧抛。下面表里第三行「做不了 = 抛」只剩不认得的那一种；认得的做不成并到第二行。施工 = 第四十九刀。 user 1.755 再补一句：「检查参数应该是comment」——参数检查不过也走 `comment`，不抛。

> user 1.736：「这个应该走异常通道而不是标准回报通道，叫做comment好了，就是只有需要抱怨的时候才写」。

| 结果 | 怎么说 |
|---|---|
| 成了，没话说 | 什么都不说 |
| 成了，但有要抱怨的（只做了一部分、被夹住了、值不是干净照来历得来的） | `comment` |
| 做不了 | 抛（被拒），一格不写。照旧 |

- **命令里**：`comment(c)`。`c` 是一小块普通数据：一个代号加几个数（比如 `{ code: "skipped", count: 2 }`、`{ code: "clamped", width: 0.012 }`）。不是给人看的句子；每条命令在说明里列出它会说哪几种。
- **调用的人**：`document.gestureComments`——开着的手势里每条命令说过的话，和现成的 `gestureCommands` 一一对着；退回记号时跟着退；落定之后清掉。不进历史，不进文件；重做、重放时命令重跑，话重新说。
- 属性规程第六节的「报告」（哪几列的值不是干净照来历得来的）并进这一条通道，不另立。
- 命令的返回值不拿来带这些。工具从来不看命令的返回值，只看 `comment`（工具接口里 `settled` 拿到的跟着改）。

### 糖（现有十条都在这里；名字是你定过的，留着不动）

| 命令 | 拆开是什么 | 拆开之后中间 |
|---|---|---|
| `document.part.add` | 没有清单就先放一张空的；插一项 | 多一张空清单 |
| `part.remove` | 删几项 | 一下 |
| `document.part.setAsset` | 放一批值 | 一下 |
| `document.part.setProperty` | 有覆盖的放进去；没有的整个放一个 | 一半部件写了 |
| `document.part.revertProperty` | 删一批 | 一下 |
| `document.part.reorder` | 删这一项；插回去 | 这个部件不在了 |
| `document.part.setOwner` | 从原来的主人删；插进新的主人 | 这个部件不在了 |
| `document.asset.remapUsers` | 每个 user 放一次改好的值 | 改了一半 |
| `document.asset.shallowCopy` | 抄一组；再把新的一组里互相指着的改成指着新的 | 新的一组还指着旧的一组 |
| `part.makeUnique` | 抄一样；把这几个部件改指新抄的 | 多一份没人用的 |

> 2026-12-05（Claude Fable 5.2；user 批：「改」）：命令自己说做不了、一格没写时，元婴说的那一句里多一个键 `outcome: "canceled"`（`src/document-model/command-registry` 的 `isCanceledComment` 认它）；做成了的命令说的话里没有这个键。口没有加，交回的照旧是 undefined。

> 2026-12-05（部件引擎工单第 3 刀，Claude Opus 5.5）：`part.makeUnique` 搬出元婴，现在是部件引擎（`src/systems/parts/`）的系统层命令，叫 `document.asset.copy` 和 `document.part.setAsset` 两条；上表留着这一行讲它为什么是糖。

> 2026-12-10（绘制工单第 9 刀，Claude Fable 5.2；user 12-10 看过设计：「可以先试行」）：引用多一种写法 `{ "own": GUID }`（归属的引用），多一条规矩 `one-owner`（一样东西至多被一个归属的引用指着）。`document.asset.shallowCopy` 搬到管引用那一层（`src/document-model/dependency/commands.ts`），多一条要求：这一组得带上每样东西归属的、在的东西，不全 = 不做（`ownedNotCopied`）；带着归属的引用的东西，它不再是糖（先抄、后改指的中间那一刻同一样东西有两个主人），是一条命令里做完的。底层的 `document.asset.copy` 没改：用它抄带着归属的引用的东西被规矩拒。`part.makeUnique` 改叫 `document.asset.shallowCopy`，多一个可以不给的参数 `owned`（旧 → 新）。

每一个中间的样子都是一份合法的文档（过得了规矩），所以照规矩第 3、4 条，这十条都是糖。「这个部件不在了」「改了一半」不是文档不对，是这条命令还没做完；它们要么全做、要么全不做，靠的是整条在一步里跑。前提：`document.asset.copy` 进原子（后两条要用它）。

## 第二块：读真相的

**三句保证，别的都不保证**：读到的是这一刻的样子；只读；下一次写之后作废，拿到的是不是底下那块内存本身不保证。

### 底层的读（和写一一对着）

| 口 | 意思 | |
|---|---|---|
| `hasAsset(guid)`、`listAssets()` | 在不在；有哪些 | 现成；现在叫 `has`、`guids` |
| `readProperty(guid, path)` | 照路读一个值。路和写用的是同一种；类型、戳、时刻也这样读 | 现成；现在叫 `find` |
| `listDomains(guid)` | 它有哪几种图元 | 现成；现在叫 `kinds` |
| `readTable(guid, domain)`（现在叫 `table`） | 一种图元的表，只有读法：`count` 活着几个、`end` 行号到哪为止、`alive(row)`、`columns()`、`column(name)` 一整列、`has(name)` | 现成，但现在交出去的是读写共用的那个对象；要换成只有读法的 |
| `readGeometryNotes(guid)` | 几何的说明 | 现成；现在叫 `tableNotes` |
| `readBlob(guid)` | 字节：`format`、长度、`toBytes()` | 现成；现在叫 `blob` |
| `readBlobRange(guid, offset, length)` | 只读一段字节 | 新 |
| `doc(guid)` | 整份 JSON。等于 `readProperty(guid, 空的路)` | 提议拿掉（它是糖） |
| ~~`modifiedInStep(guid)`~~ **2026-11-29 拿掉了**（**user 1.733 定名**：「不要用touch，用modifiedInStep吧」；代码第四十三刀改过来了，edited 2026-11-26 by Claude Opus 5.5） | 这样东西在现在开着的这一步里，算改过的地方被写过没有。和落定时换不换戳是同一本账、同一个分法。**答「没有」的意思：它算改过的那些地方，就是它的戳说的那一份。** 退回记号退掉了、写了又写回去、只写了不算改过的地方、没有开着的步 = 没有 | 2026-11-26 加（user 1.724 批了这句问法；名字是统筹提的，user 没过目）。用处：照戳留一份算好的数据（`lib/derived` 的 `KeepByStamp`）。欠：问一次要把这一步的账整本翻一遍，第四十一刀开头收成同一个账的状态只翻一次 |

### 各层的解释

读的还是真相，但带着「这一格是什么意思」。每一种意思只有一处说。

| 口 | 它说的是什么 | 统筹的分法 |
|---|---|---|
| `eachRefIn(doc, f)` | 什么算一个引用 | 契约 |
| `partsOf(reader, owner)` | 什么算一个认得出的部件；认不出交回「认不出」 | 契约 |
| `effectiveProperty(reader, owner, part, asset, name)` | 覆盖怎么生效：部件盖了就用部件的，没盖用定义的 | 契约 |
| `walk(reader, root, onObject)` | 物体怎么展开出来 | 契约 |
| `walkAll`、`usesAt`、`inventory`、`orphans` | 上面几样拼出来的 | 糖 |

## 第三块：读算出来的数据的

### 建表的人用的

| 口 | 意思 | |
|---|---|---|
| `openCursor(what)` → `take()`、`close()`（现在叫 `cursor`） | 开一本账。`what` 说要哪几样：JSON、表、字节。问到的时候自己取。三种内容各记到自己的地址：JSON 记到路；表记到哪种图元的哪一列，外加行数变了、列加减了；字节记到范围 | 现成的只记 JSON；表和字节是新的 |
| `onChanges(fn)` | 发布之后的通知。给没人来问、但必须自己动的 | 现成 |
| `registerTable({ name, loadBearing, rebuild, snapshot })` | 登记一张表：名字、承不承重、从头算、拍照 | 现成的只有名字和从头算；承重和拍照是新的 |
| `Derived` | 看护一张表的公共零件：问之前补账，坏了从头算 | 现成 |

### 读表的人用的

> **2026-11-29（上岸表第 78 件，edited by Claude Fable 5.2；user 11-29 同意拿掉）**：下面这一段里的 `addPerAsset`（注册单的 `derived(src)` 钩子上「每样东西照戳留一份」的口）和它用的 `KeepByStamp` 已经拿掉——唯一用它的吸附对象（原来叫能吸的样子）改接 `src/derived-data/base.ts`。读的面上的 `modifiedInStep`、工件上的窄的读法 `narrowReader` 同一天也拿掉了（user 11-29：「拿掉，以后统一走新的机制」）：这一页里讲到它们的地方（读的面那张表里的一行、后面「读的面上 `modifiedInStep`」那一条）都是过去的样子。想知道哪里动过只有一种问法 = `subscribeChanges`。
>
> **2026-11-26 20:5x 再补两处（user 1.753「元婴不是博物馆，是需要积极改变的」；第四十七刀做）**：① 注册单的 `derived(src)` 钩子拿到的 `src` 上加 `addPerAsset`——一个库（元婴的也好、肉身的模块也好）在建文档的那一下，用同一张注册单把命令和「每样东西一份」的数据一起登记上；文档建好之后的 `document.derived.addPerAsset` 拿掉，`document.derived.add` 留给每个视图一份的那种。② `document.derived.get(name)`——照名字拿到注册单的钩子交回的那一样（原来只有三个关死的带类型的槽）。

> **2026-11-26 名单的入口改名、加两个口（user 1.733「进名单」、1.736「table让人不知道是什么，用derived」；第四十三刀做）**：入口 `tables` 改叫 **`derived`**（现成的 `list()`、`photos()` 跟着走）。`derived.add(name, listed)`——登记一样算出来的数据，交回的函数 = 从名单上拿掉；`derived.addPerAsset(name, { compute, photo, loadBearing })`——登记一样「每样东西一份、照戳留着」的数据，`compute` 只拿得到这一样东西里算改过的地方。肉身里留着的数据（能吸的样子、吸附的世界、屏幕索引，之后的邻接、切好的三角形）都经这两个口进同一张名单，乱走时自动对照。

| 表 | 读法 | 承重 | |
|---|---|---|---|
| 谁摆着谁 | `places(owner)`、`placedBy(asset)`、`placeCount(owner, asset)`、`reaches(from, to)` | 是 | 现成 |
| 谁指着谁 | `uses(guid)`、`usedBy(guid)`、`userCount(guid)`、`closure(guid)`；归属的引用另有 `ownedBy(guid)`（谁用归属的引用指着它）、`ownClosure(guid)`（它沿归属的引用走到的全部、只列在的）——2026-12-10 绘制工单第 9 刀加，user 12-10 试行 | 否 | 现成 |
| 改过的名单 | `dirty` | 是 | 现成 |
| 身份 → 那一项 | 没有自己的读法：它藏在「照路读」里，路上按身份找的那一步 | 是 | 现成 |
| 名单 | `listTables()`：每张表叫什么、承不承重、坏没坏 | | 承重那一栏是新的 |
| 历史 | `canUndo()`、`canRedo()`、条目 | | 现成 |

## 开和存

不在三块里，但文档是从这里出生和落盘的。都是现成的，这一页不动它：进门检查（不开的、丢掉就能开的）→ 打开（要丢的逐条点名）→ 改没改过 → 钉一份要写的 → 写成之后回话。

## 要你定的（一次列齐）

已经回了的：「正确性包不包括不丢东西」撤掉（1.593）；字节加带范围的、几何要解决（1.594）。

1. **名字**：`beginGesture`、`commitGesture`、`document.asset.setPropertyValues` 你批了（1.600）；`doCommand` 换成 `runGesture`，你批了（1.604）。同一路的（`cancelGesture`、`reopenGesture`、`runCommand`、`markGesture`、`backToMark`、`document.asset.insertPropertyItems`、`asset.removePropertyValues`）我照同一条规矩用。还没点头的：读的口、开账和登记表的口、字节和几何的原子、`publishFrame`。
1½. **两条糖留不留**：`runGesture`（原来的 `doCommand`）、`previewCommand`。它们都拼得出来。
2. **「一种图元」叫 domain**：查了，Blender 就这么叫（attribute domain）。用它；你还觉得怪再说。
3. **加一条原子 `document.asset.copy`。** 不加的话，「抄」只能在糖里面叫，外面够不着。
4. **`document.asset.copy` 不抄字节**，是不是你要的。抄一张贴图，新的那一份没有图。 **→ user 1.611（11-25）：字节和 attribute 用同一个策略 = 也抄。**
5. **修改门叫 `setWriteGate`** 行不行。
6. **字节带范围：要不要也能改长度**（中间插一段、删一段）。不要的话只有「盖写一段」，改长度 = 整个换。 **→ user 1.611（11-25）：可以改长度。**
7. （已回，1.598）网格成不成形元婴不管，只管下标。剩下一件下标的事没定：「一段到哪为止」那种数怎么办，在 attribute 的规范第六节。
8. **直接写的手势拿掉。** 开手势时要一张通行证就能绕过命令直接写；新的线里没人用。拿掉之后写真的只有一个口。 **→ user 1.630（11-26）：写真相的口收成一个；画的一笔走直接写，收窄成只能写一张画的里面。→ 统筹 11-26 02:3x 定的做法（元婴里面的接线，当轮报 user）：这个手势是撤销库里面的基本动作（开一步、开的人自己拿着通行证），命令和以后画的一笔都建在它上面，所以它不从库里拿掉，而是不出元婴——document 不交出通行证、也不交出里面的手势；产品代码（`lib`、`src`）除了撤销库和手势规矩库自己不许开它（守卫 `test/direct-gesture-guard.test.ts`）。画的一笔 = 接画那一站在 document 上加一个窄口（名字到时候 user 批）：里面开一步，往外只交那一张画的里面，通行证不出 document。原来写的「新的线里没人用」不对：测试里 25 个文件 93 处在用，它们测的是命令底下那几层，照 11-26 的测试规矩是开发用的，不改，随里面的口变动自然删。**
9. **`doc(guid)` 拿掉。** 它等于照空的路读。
10. **「各层的解释」那四个算契约、其余算糖**，认不认。网格的「认不认得出」以后也是这一类。 **→ user 1.684、1.685（11-26）：四样（什么算一个引用、什么算一个部件、部件盖过之后怎么生效、物体怎么一个个展开）是契约，而且归元婴——「它也是在免疫系统里面有正确性的要求」。四个口的名字还没给 user 过目。**


> **11-25 第二十三刀之后（Claude Fable 5.2）**：开账的口（document 上的 `cursor`，名字没定）样子变了——开账时说要哪几样（`{ json?, tables?, blob? }`，至少一样），`take()` 交回「哪样东西 → JSON 写过哪里、哪张表写过什么（整张 / 行 / 列加减 / 写过的列名）、表的说明写没写过、字节写没写过」。`document.asset.copy`、`document.asset.shallowCopy` 现在连字节一起抄；哪一种字节不会抄 = 整条被拒。表和字节的正式命令还没登记（名字等 user）。

> **11-25 夜 user 1.617**：`reopenGesture` 进 document 的口（第二十四刀做：`reopenGesture(): boolean`，交回打没打开）。`document.asset.setBlobLength` 这个名字批了（字节那一组命令到登记时一起做）。列的类型「行号」在代码里叫 `"index"`、带 `of`，文件头里的声明是保留的键 `index_of`——这两个是统筹起的，已报 user。

> **11-26 凌晨 user 1.625、1.627、1.628**：行号列一律可以空着（每行一个字节的「有没有」，行号从 0 数）；「没写的格就是 0」改掉（不可以空着的列加行、加列时必须把值一起给；第二十六刀）。上面几何和字节那两张原子表里的名字照 1.605 改：`removeElements` → `deleteElements`、`removeAttribute` → `deleteAttribute`、`removeBlob` → `deleteBlob`、`removeGeometryNote` → `deleteGeometryNote`；`setAttributeHas` 换成 `deleteAttributeValues`（把几格变成空着；变成有只能靠写值）。这张表 user 说要定（1.628），统筹报了，等他点头。写真相的口收成一个：他说要；画怎么办（收窄成「只能写一张画的里面」的手势，还是一笔做成命令）等他定。

> **11-26 凌晨 user 1.645**：第一批建模命令的十二个名字批了（「命令同意，都做」）：`mesh.addPrimitive`、`mesh.transformPoints`、`mesh.extrudeRegion`、`mesh.cutFace`、`mesh.cutLoop`、`mesh.deleteElements`、`mesh.insetFaces`、`mesh.bevelEdges`、`mesh.mergePoints`、`mesh.fillFaces`、`mesh.setEdgeMarks`、`mesh.flipFaces`。它们是肉身里的上层命令（`src/freeform`），不在元婴里；参数的样子统筹定的，见施工单「第三十刀」。

---

**11-26 04:0x 改一个口（user 1.680 批）**：document 上「每次发布之后交『摆』变了的边」的订阅口 `placeChanges.onSettled(fn)`，换成 `placeChanges.cursor()`（开一本账；`take()` 交上一次取到现在「摆」变了的边，null = 全部重来）。起因是 user 1.678：「专门一个同步点」「脏不脏应该跟归 derived data」——算出来的表也给下游开账，和容器给它开账同一个机制；发布时显示和引擎这一边不干活，到同步点才补。施工 = 施工单「小刀：脏归算出来的表」。

## 说一句的代号怎么起（user 11-26 1.778；Claude Fable 5.2 记）

> user：「错误名字尽量写原因实质而不是意图，比如cannotfill关键是某些几何情况」

- 代号写**当时是什么情况**（这个点上的开口边分叉了、这条边两边都已经有面），不写**想做什么没做成**（补不了面）。
- 一种情况一个代号；相关的行号、条数当字段带上（`CommandComment` 本来就是代号加几个数或字）。
- 给人看的那句话由界面照代号去翻，不放在命令里。

## 11-26 晚 user 批的元婴上的名字（Claude Fable 5.2 记；出处在总账 1.774、1.777、1.779）

| 名字 | 在哪 | 是什么 |
|---|---|---|
| `topHistoryStep()`、`HistoryStepId` | `lib/document` | 撤销历史最上面是哪一步；一步的身份（只在内存里） |
| `CommandCanceled` | `lib/command-registry` | 命令「做不成」时抛的那种错，带一整句 comment；这条命令一格没写 = 登记那一层把那句话说出去、照常结束；写过了 = 原样往外抛 |
| `WritePass.editVersionCounter` | `lib/undo` | 用这张通行证每写一下加一（只读）；比前后两个数就知道中间写过没有。user 1.780 定名（原来叫 `writes`，他说不好理解） |
| `badArgs` | 登记那一层说的代号 | 只用于参数的样子不对（不是字典、多键、少键、样子不对）；命令自己查出来的情况各起各的代号 |

暂定、user 看过那张表没改的：`adjustLastGesture`、`clearHistory`、`alive`、`root`、`InstancedObjects`。

## 号只在两次写之间有效（user 11-26 夜批；Claude Fable 5.2 记）

> user：「如果元婴动了行号的话，那么derived data应该跟上，但是如果工具自己偷偷存了东西怎么办」
> user：「一条规矩：号只在两次写之间有效。 可以，然后守卫不要弄得太复杂或者不必要的多层抽象官僚」

- **规矩（user 批的那一句）：号只在两次写之间有效。** 号 = 元婴交出去的行号和 instance id（点、边、面、角的行号；instanced object 的表的 instance id）。
- 下面是统筹的读法（user 没逐字说）：
  - 要跨过一次写还指着同一个东西，只有三条路：① 写进表里当一列，跟着行走（选区就是这样）；② 用不会变的身份（GUID、路）；③ 登记成名单上的算出来的数据（有账跟着补）。
  - 工具自己变量里的号不在这三条里，只活在一笔里。一笔开着的时候元婴不收别人的写（撤销、重做、清历史、改上一步都要先没有手势开着），这一步里删掉的行号也不重新发出去，所以一笔之内是安全的。
  - 真要跨笔留，就跟历史上的那一步（`HistoryStepId`，改参数的小窗是这样）或者那样东西的戳绑在一起，用之前比一下。元婴不为这个加口。
- 为什么要这条：instance id 带代数，过期了一读就抛；点、边、面的行号不带代数，删掉留洞、下一步里新行先填洞（`lib/undo/arrays.ts`），留过了步的行号会悄悄指到新的东西上。
- **守卫照 user 的话做最省的**：不造新的机制、不给底座加「给工具留东西的位置」这一类新的一层。只做两样，都加在已有的地方：已有的守卫文件里一条按字眼查的；公共乱走里一种捣乱（两笔之间插进撤销和别的写，之后要么照常、要么明着取消）。做之前先看第五十三刀末的事实清单里跨笔留号的地方有几处。排在施工单的收紧一轮（现在是第五十八刀）。

## 11-26 夜：instanced object 的表上的口（Claude Fable 5.2 记；出处在总账 1.783、2.648）

- **user 批删的**（1.783「删」）：`document.placeChanges`、`PlaceChanges`（「摆」变了的边的账）。取代它的是下面这张表自己的账。排在第五十四刀删。
- **暂定、报给 user 过目没回的**（在 `lib/expansion`、`lib/document`）：`document.instances(root)`（按根取表）；`InstancedObjects`（表对外的读法）；`InstanceId`；`root`、`alive(id)`、`instance(path)`、`path(id)`、`parent(id)`、`children(id)`；各列 `part`、`asset`、`matrix`、`hidden`、`locked`、`layer`、`missing`、`looped`；`columns()`（成批读）；`cursor()`，交 `born`、`died`、`diedAsset`、`changed`。
- **表的不变量**（统筹定的，2.648）：一个活着的 instance id，它的 parent、part、asset 一辈子不变；部件改指 = 旧行连同整枝死、新行生。表跟 document 同寿命，不放掉。instance id 不进文件、命令的参数、撤销历史、选区。
- **还要加的一个读法**（第五十四刀）：摆着这样东西的那些行。名字没定，定了报 user。

## 元婴里的状态只有四种去处（user 11-27 批；Claude Fable 5.2 记）

> user 1.794：「123同意」（统筹 01:2x 列的第 3 条 = 这条规矩）。起因：`lib/undo/arrays.ts` 里「这一步删过的行号」那本小账不在记录里，退回记号时没跟着退（c2296077 修）。

- **规矩**：元婴里的每一样状态只能是下面四种之一——
  1. **真相**：读的面读得到的。
  2. **记录**：退回记号、撤销、重做管的那本。
  3. **算出来的数据**：登记在名单上，有账跟着补、有从头算的对照。
  4. **纯提示**：错了只影响快慢，不影响任何结果（从哪里开始找、上一次的缓存位置这一类）。
- **发号用到的状态必须能从真相和记录算出来**（行号、以后别的由容器自己发的号）。「退回记号再照原参数重跑一条命令，结果和第一次一样，连号」是容器的保证，不只是碰巧。
- 统筹 11-27 读了一遍底层容器里不在记录里的状态（没逐行核的标出来）：
  - `arrays.ts`：`_killed`（影响发号；已修成跟着记录走）；`_lo`（找洞从哪开始，纯提示，读下来往回退时只会偏保守）；`_looked`（只给测试用的计数）；按行记「这一段里头一次写」的那几份戳（没逐行核）。
  - `json.ts`：`INDEX`（按清单对象留的身份对照，缓存；跟着最底下加、删、换那几个动作改，写到同名的键就整份作废；撤销走不走同一组动作没逐行核）；`NUMS`、`inBusy`（一次调用之内用完）；`BUILDS`（只给测试用的计数）。
  - `blobs.ts`「这一步里碰过的」、`lib/derived`「这一步里写过 = 现算不留」：都是偏保守的记号（多算不漏）。

## 11-27 凌晨：填洞、接在后面、问锁没锁（Claude Fable 5.2 记；出处在总账 1.804–1.829、2.651；名字都是暂定，等 user 定）

| 口 | 意思 | 备注 |
|---|---|---|
| 命令 `asset.packRows(guid)` | 把一样东西的行号排紧：死行让出来，活行照原来的先后往前挪，行号列跟着改号。交回让出了几个号 | 不算内容变了：不换戳、不进「改过还没存」；存出来的字节填不填都一样。同一步里这样东西的表不许有别的写。填完容量超出一倍就缩 |
| 手势的选项 `joinTopHistoryStep: true`（`beginGesture`、`runGesture`） | 这一笔落定时接在历史最上面那一条后面：撤销一次连它一起退，`topHistoryStep` 不变 | 站在历史中间、或者历史空着 = 交回 `{ refused: "notAtHistoryTop" \| "historyEmpty" }`（类型 `JoinRefused`），不开、不跑、不抛。接着的那一笔不许改内容，改了 = 落定时抛、退回去。重开最上面那一条时接着的几笔先撤掉再扔 |
| `document.writeLocked` | 锁着没有（`setWriteLock` 交了门 = 是） | 只是问。拦是写入的门、落定的门、撤销重做的门各自拦，不靠问的人（user 1.829：「元婴要锁，这个是正确性，而且需要多几层瑞士奶酪」） |

跟着定的几条（定义 = `20261127-rows-only-grow-central-compaction-definition.md` 第八节）：

- **行号只增**：加行接在末尾，删掉的号不让出来，直到填洞。号只在两次写之间有效（上面那一节），填洞是唯一重新编号的动作。
- **一行的数据只有一个住处**：活着在表里；不活着，在让它不活的那条撤销记录里。没有一步开着时，不活的行每一格是 0。
- **一条历史可以串几笔**：撤销倒着逐笔、重做顺着；丢最老的时整条丢。
- **（2026-11-29 拿掉了，下面是过去的样子）读的面上 `modifiedInStep`** = 这一步里这样东西换戳的写过、或者号变过。照戳留着的数据靠它和发布里「号变过」的记号（`packed`、`columnsRenumbered`）知道自己旧了。
- 元婴不知道有自适应的规则（「财政部」，`src/adaptive/`）：它只提供被叫的命令和上面那个选项。

**11-29 改一个名字（user 批：「元婴那边一起改名行不行 可以」；Claude Fable 5.2，v0.19.119，上岸表第 76 件）**：开账的口 `cursor(want)` 改叫 `subscribeChanges(want)`，交回的 `AssetCursor` 改叫 `DocumentChangeSubscription`（`take()`、`close()` 不变）。纯改名，行为不变。账上最小的一笔叫 `DocumentChangeAtom`（user 起的概念名）：哪样东西 → 哪张表的哪一列 / JSON 的哪一处被写过，不到行、不带内容。没改的：实例表对外的 `cursor()` / `InstanceCursor`、撤销库里的 `JsonCursor` / `ArraysCursor`（没问过 user，没动）。

**2026-12-22 订阅可以要到行（BRep 工单第 23 刀，Claude Code；口 user 2026-12-21 批，设计 = `20261221-yuanying-row-level-subscription-design.md`）**：上面那句「不到行」只管没要行号的账，它们不变。

- **怎么要**：`subscribeChanges({ tables: true, rows: true })`。只要 `rows` 不要 `tables` = 抛。整本账一个开关，不点名列、不点名东西。
- **多交什么**：每张表那一份（`TableTouched`）多一栏 `rowsTouched`：`cells(列名)` = 这一列可能写过的行，`alive` = 死活可能变过的行。都是升序、不重的行号。整张换了、列有加删时没有这一栏，整张重看。
- **约定**：可以多报，不许漏。`columns` 里有这一列而行号是 `null` = 太多（或者说不出是哪几行），整列重看；`rows` 是 true 而 `alive` 是 `null` = 整张重看。「太多」= 超过 64 和表行数四分之一里大的那个（试行，写在 `undo/arrays.ts` 一处）。
- **拿到一个行号怎么用**：照现在的表把留着的、关于这一行的东西整行重看。行号可能已经不活、可能在表末尾之外；填洞之后同一个号前后可以是两个元素。新活过来的行只在 `alive` 里报，每一列都要看。只报这一行自己被写过：点挪了，指着它的边不报。
- **开账时当前这一段已经写过东西**：到第一次取账为止行号一律是 `null`，之后就说得出。一段开着的命令里取账照旧抛。
- **derived attributes 往下传**：下游用 `tablesTouched.subscribe({ rows: true })` 要。没有步骤 = 原样；步骤声明了 `elementwise`（吐出来的每一行只看同一张表的同一行）才照列依赖传行号，没声明的那几列交 `null`。
- **第一个用的** = 三角形缓存：只挪点时只看报来的那几个点。

## 追记 2026-11-30（Claude Fable 5.2）：规矩挂在每条指令之后（上岸表第 112 件）

user 2026-11-30 定：「2 说的是 挂在每条指令之后 现在决定这个了」；开口：「那么开吧，都可以，然后做」。这一页里写「落定前过规矩」的地方照下面读。

- **什么时候过规矩**：每条命令跑完过一次，查这条命令碰过的。不过 = 这一条被拒（抛 `RuleRefusedError`），回到这一条之前，手势照旧开着，前面的命令不丢。命令跑出来的一步落定时不再过规矩；直接开的一步（不经命令）照旧在落定前过。
- **「原子」的判法跟着收紧**：单独叫一下，叫完文档就满足不变量清单上的每一条（不用等落定）；或者被拒，什么都没变。
- **新开的两个口**（user 批）：
  - 核心：`Step.changedSinceMark()`——最近一个记号到现在变了什么（组件的 `changes("mark")`）。
  - 规矩：`check(reader, changes, before)` 的第三个参数 `before(guid, domain, column)`——那一段里被动过、那一段开头时活着的格，行号和那时候的值（底下是表的容器的 `cellsBefore`）。
- **跟着加的接法**（不是新命令）：`Gestures` 建的时候可以交 `afterCommand`（工件拿它查规矩）；`registerAssetCommands(reg, { afterAdd })`（标准的登记单接几何类型的 `addTruthColumns`：`document.asset.add` 建完定义，同一条命令里建那种几何类型的真相列）。
- 拖动预演那一段原来写的「拖的过程中经过一个不合规矩的位置，落定被拒」不再会发生：不合规矩的那一帧的命令当条被拒，样子留在上一条。

## 追记 2026-12-10（绘制工单第 11 刀，Claude Fable 5.2；user 12-09 批：「可以，然后有range的话是不是能更高效一点」）：里面能改的内容的两条命令

| 命令 | 做什么 |
|---|---|
| `document.asset.createBlob(guid, format, spec)` | 照格式名找到登记的那一种内容、叫它新建、放到这样东西上（已经有内容 = 整个换）。没有登记这个格式名 = 拒 |
| `document.asset.editBlob(guid, edit)` | 把 `edit` 原样交给这样东西的内容的「改里面」的口，交回它交回的。没有内容、内容没有这个口 = 拒。可以省的 `read`（2026-12-13，绘制工单第 28 刀，user 批；现在的名字 `document.asset.edit_blob { asset, edit, read? }`）= 另外几样东西的 GUID：元婴查它们在这个文件里、有内容、不是被改的那一样、不重复，把它们的内容对象照先后和 `edit` 一起交过去，只读、只在这一条命令里；里面不看。被改的那一样读完不许留着它们。可以省的 `buffers`（2026-12-15，绘制工单第 82 刀，user 批；`document.asset` 2.2.0）= 名字 → 类型化数组的字典：`edit` 照旧是纯 JSON，大块的数走这里。元婴只查它是一个字典、每个值是命令参数里可以夹的数的数组（2026-12-17 起九种，绘制返工工单第 22 刀，user 批，`document.asset` 2.4.0：8、16、32 位整数各有符号、无符号两种，`Uint8ClampedArray`、`Float32Array`、`Float64Array`；之前四种），原样交给内容对象，里面的数、哪些名字、多长不看；内容对象只许读、只在这一次调用里用、不留引用。手势记参数时每个数组整块抄一次，那一份归手势 |

- 元婴知道的照旧是三件：这样东西带着一个 blob、它进撤销、它报自己哪一块变了。`spec`、`edit` 是什么意思归那种内容的主人（它自己查、自己拒）；元婴不看。
- 「格式名 → 这种内容怎么新建」的表：各家在登记单上交 `blobKinds`（`{ 格式名: { create(spec) } }`），文档收成一张，两家交了同一个格式名 = 抛。里面能改的 blob 多一个可以没有的口 `inside.edit(pass, edit)`。
- 现在交了的只有画的包装（格式 `ora`）：`spec` = `{ width, height }`；`edit` = `{ op: "resize", … }` / `{ op: "land", … }`（词在 `src/paint-blob/painting.ts` 的文件头）。
- `document.asset` 模块 1.1.0 → 1.2.0。

## 追记 2026-12-16（绘制返工工单第 1 刀，Claude Fable 5.2；user 12-16：「让钟来管」「加一个口同意」「catsup 绘制返工第一刀 做」）：开着的一步上的参与者

- `registerStepParticipant(p)`：向开着的这一步登记一个不交记录的参与者（合同 = `src/document-model/undo` 的 `StepParticipant`：`name`、`records: false`、`marked(k)`、`rewound(k)`、`unfinished()`、`left(why)`、`visibleChanges()`）。它不是真相：不进历史、撤销重做看不到。这一步结束、或者回到登记它之前的记号时离开名册。
- `stepParticipant(name)`：照名字查开着的这一步的名册。读。
- `markGesture()`：不跑命令，立一个记号。只给 API 登记处用（命令碰过参与者之后）。
- `onVisibleChanges(fn)`：一次发布里真相变了、或者有参与者报了看得见的变化，就叫一次，交 `{ why, truth, participants }`。给显示用；`onChanges` 照旧只看真相。
- `commitGesture()`：有参与者没收尾 = 这一步不落定、整步取消，抛 `UnfinishedParticipantError`。
- 做出来的样子 = `20261216-paint-rework-workorder.md` 第七节。

## 追记 2026-12-16（绘制返工工单第 6 刀，Claude Opus 5.5；user 12-16：「那我们也加上去」「票也批」）：票

- 开一步交回一张票（`DocumentGesture`）；往这一步里插的口都长在票上，文档上没有了。上面表里的口照这张对照读：

| 以前（文档上） | 现在 |
|---|---|
| `beginGesture(label)` 什么都不交回 | 交回票；接在上一步后面被拒照旧交回 `{ refused }` |
| `appendCommand`、`insertMark`、`rollbackToMark`、`publishFrame` | 票上同名的口 |
| `commitGesture()`、`cancelGesture()` | 票的 `commit()`、`cancel()` |
| `registerStepParticipant(p)`、`markGesture()` | 票的 `registerParticipant(p)`、`mark()` |
| `reopenGesture()` 交回 true / false | 交回票 / null |

- 票多一个读的口 `open`：这一步还开着没有。落定被门拒了 = 照旧开着、票照旧能用。
- 这一步结束之后（落定、取消、没收尾整步取消）票作废：再用哪个口都抛，碰不到后来开的那一步。
- 留在文档上的：`gestureOpen`、`runGesture`、`adjustLastGesture`（自己开自己关）、`lastComments`、`stepParticipant`（读）、历史的口。
- 重新打开上一步时听的人抛了：票交不出去，所以文档先取消（原来那一步回来）再抛，不留一步没有主人的。以前是手势开着、再抛。
