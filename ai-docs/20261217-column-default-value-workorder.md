# 列的默认值工单

> created 2026-12-17 by Claude Fable 5.2（家族根开的设计会话；只读代码、写工单，没有施工）。as-of 三维仓本地 main `51e2cddcf`，几何类型 mesh 2.0.0，内核 22.0.0。
> **状态：四刀都做了（2026-12-17）：第 1–3 刀验收过（页末第六节）；第 4 刀的设计在页末第七节、施工记录在第五节末尾。**
> 讨论和考古 = `talks/20261217-column-default-value.md`。带【AI 定的】【AI 提的】的 user 没有逐字点头；user 改口以 user 为准。
> 三刀。第 1、2 刀互不相干，可以同时做；第 3 刀等这两刀。绘制工单第 66 刀（面上的密度倍数）排在这三刀后面，它的名字和数据契约另谈。

## 一、定了的（user 2026-12-17）

- 列的声明多一格 `default_value`（「default_value 同意」）= 一格是凭空来的、没有人给值时填什么。值照这一列的宽度明写（「可以」）。和 `inheritance` 并排，不放在 `inheritance` 里面。
- 文件里永远写着（「可以」）。读的时候没有「没写 = 0」。
- 行号列固定 −1，不许配（「可以」）。
- 只许常数，不许函数（「同意，而且慢，而且你说的，可以指令注入。不好」）。
- 声明住的地方照旧（「同意」）：内存里 = 容器的 `ColumnSpec`；文件里 = `geometry.safetensors` 文件头的 `attributes`，一列一条；加列 = `document.asset.add_attribute` 的 `spec`；内置列、真相列 = 几何类型的登记。
- `grown` 的词 `nan` 是历史遗留，一起收（「如果这个是没有default的痛点的话，可以一起收一下历史遗留问题。如果可以少一个attribute列甚至可以跳一个major」）。
- 升 major，老文件用「读旧 major」的代码读、打开时弹一次框（「可以，我们现在内核是慢慢稳定了。major拒开这个制度可以下线」）。
  - 【读法，Claude Fable 5.2】从这一次起，升 major 都配「读旧 major」的代码和弹框，不再把老文件整份拒开、拒读。不追溯：这之前已经拒开的（mesh 1.x、内核 21 以前、整数的契约号）照旧。文件比程序新的 major 照旧读不了。「升 major 先得 user 批」照旧。

## 二、语义（施工照这一节）

1. **`default_value` 只在一格出生、没有人给值的那一下用一次**：加列时已经在的每一行；加行时没给值的列；继承规则说「填默认值」的时候。之后格子里存的就是那个数。改声明里的 `default_value` 不改已有的格（现在也没有改声明的口）。
2. **样子**：一个数组，长度 = 这一列的宽度（宽 1 也写成一个数的数组）。每个分量和格子里存的是同一种数：小数、整数照写；bool 写 0 / 1；enum 写第几个名字的号；行号列每个分量都是 −1。
3. **NaN 写成 `null`**【AI 定的】：声明是普通 JSON（内存里、文件头、命令的 `spec` 三处一样），分量是有限的数或者 `null`；`null` = 这一格凭空时是 NaN（「没有」）。只许写在存小数的两种列上。和 `src/utilities/attribute-tables/` 写表的 JSON 是同一个写法。`ColumnSpec` 里不放真的 NaN（两份声明要能照普通 JSON 比）。
4. **许不许出现 NaN = `default_value` 里有没有 `null`**【AI 提的，user 批了方向】：不另立一格。有 `null` 的列，格里可以写 NaN；别的列照旧只收有限的数；无穷大哪一列都不许。
5. **没写 `default_value` 的声明进门时照类型补上、说一声**：行号列 −1，别的 0。补完写在这一列自己的声明里，和继承规则表同一个做法。程序里自己建列（测试、系统层的命令）没写的，容器整理声明时照同一条补，交出来的 `ColumnSpec` 一定带着。
6. **`grown` 收成两个词**【AI 提的，user 批了方向；第二个词的名字 user 没定】：
   - `neighbour` = 抄挨着的那一个（照旧）。
   - `default_value` = 填这一列的 `default_value`（原来的 `empty`；`empty` 是有 has 的时候留下的词）。
   - `nan` 没有了：`grown: "nan"` = `grown: "default_value"` 加 `default_value` 全是 `null`。
7. **从老面的一条边上长出来的面（挤出的侧面、内插的那一圈）的角，照 `grown` 办**【AI 提的，user 批了方向】：这种面的角算「挨着老角新长出来的」。写了 `neighbour` 的角上的列 = 抄老角；写了 `default_value` 的 = 填 `default_value`。原来的写法是「声明了 `nan` 的列填 NaN，别的列照抄」，行为对上：UV 列（`default_value`）照旧填 NaN；别的角上的列要写 `neighbour` 才照抄。所以 **attributes 列默认的继承规则表里，角上不是行号、不是不认识的种类的列，`grown` 从填默认值改成 `neighbour`**（改这张表的一格，随这一张工单报过）。
8. **不归元婴的照旧不归**：一列不存在时怎么算 = 指派角色的那一家；值合不合理 = 元婴对用户的列不查，读的那一家读到不合理的不做、说一句；抄旁边、夹在中间怎么混 = 继承规则，系统层执行。

## 三、刀表

| 刀 | 做完是什么样 | 等谁 | 谁做 |
|---|---|---|---|
| 1 | **声明多 `default_value`；凡是填空格的地方都读它。行为不变。**（2026-12-17 做了） | — | Opus |
| 2 | **「读旧 major」的路接通到弹框。没有登记任何转换。**（2026-12-17 做了） | — | Opus |
| 3 | **`nan` 拆掉；mesh 3.0.0；登记 mesh 2 → 3 这一条转换；账。**（2026-12-17 做了） | 1、2 | Opus |

三刀都是筑基和文件格式：开 worktree 做、做好合回 main；不跑无头浏览器的探针（第 2 刀的弹框拍一次看一眼可以）；不为它单独推开发版。提交之前类型检查 + `npm test` 一次；改了元婴、文件库，合进 main 之后后台跑一次完整的乱走。**收工时在这一页末尾写一行：跑了哪一档、结果、在哪个提交上。**
施工时发现要改这一页第二节的语义、要开这一页没写的口 = 停下来报，不绕着接。

### 第 1 刀：声明多 `default_value`（加法）

做完：
- 容器 `src/document-model/undo/arrays.ts`：`ColumnSpec` 多 `default_value`；整理声明的那一处（`inheritance` 也在那里查）查样子（第二节 2、3；行号列必须全是 −1；`null` 只许在存小数的两种列上）、没写的照类型补上。`defaultOf`、`fromNothingOf` 换成读声明里那一格的一个函数，容器对外交它。
- 这一刀 `nan` 这个词还在：写了 `grown: "nan"` 的列，`default_value` 必须全是 `null`（没写 = 补成全是 `null`）；`default_value` 有 `null` 而 `grown` 不是 `nan` 的，这一刀先拒（第 3 刀放开）。`nanAllowed` 这一刀不动。
- 另外两处「空格填什么」改成读同一格：自由建模的底座和中层（`src/freeform/kernel/base.ts` 的列的 `default`、`edit-mesh-core.ts`）、修改器带列 `src/systems/modifiers/carry.ts`。守卫：`src` 里（容器之外）不再出现「行号列 −1、别的 0」的手写判断【AI 提的，写得出就写】。
- 文件库 `src/catsup-file/format.ts`、`shapes.ts`：声明读、写 `default_value`（现在会被当成不认识的键带着，改成认识的一栏）；存的时候每一列都写。
- 进门：几何类型的 `tablesAtDoor`（`src/document-model/geometry-type/index.ts`）遇到没写 `default_value` 的列，补上、交一条 `defaultValueDefaulted`；`document.asset.add_attribute` 的 `spec` 没写 = 同一条命令里补、经 `comment` 说一句。怎么对人说 = 文档的生命周期的 `columnNotesSaid` 和 `command-say.ts`（打开时合成一句）。
- 内置列、真相列的声明（`src/document-model/geometry-type/mesh.ts`、Active Selection 的表）明写 `default_value`。
- API：`document.asset.add_attribute` 的 `spec` 多一个可以省的键（`document-model-api.ts` 的参数 schema、说明）。API 的改名那一轮 major 还开着（`api/open-major-round.txt`），号怎么动照 `scripts/api-out-the-door.mts` 说的办。
- 号：mesh 的号这一刀不动（开发版只有 major 动）。
- 账：元婴的契约页开头加一条；不变量登记处「小数列里的数都是有限的数」那一条的例外先不改字（第 3 刀改）。

验法：现成的测试不改期望值全绿（只许改测试里对声明的逐字比较）；存了再开，每一列的 `default_value` 在文件头里；一份没有 `default_value` 的文件（这一刀之前存的）打开 = 补上、提示行一句、存的时候写进去。

### 第 2 刀：「读旧 major」的路接通到弹框

现状：`src/backward-compatibility/tree.ts` 的 `open` 已经有 `conversions: "ask" | "allowed" | "declined"`，有要转的就交 `needs-consent` 和一张单子（`Conversion[]`）；`src/catsup-file/read.ts` 的 `readPackage` 遇到 `needs-consent` 直接抛（「no such conversion is wired」）；登记处 `old-major-readers.ts` 是空的。

做完：
- `readPackage` 多一个可以省的参数（人同意了没有），遇到 `needs-consent` 交回单子、不抛。
- `src/systems/document-lifecycle/document-file.ts`、文档的生命周期：打开一份文件遇到单子 = 经问人的口问一次（一次打开合成一个框）；同意 = 带着「同意了」重读；不同意 = 这一份不打开，文件一个字节不动。硬盘上的文件、图库里的一份、崩溃影子恢复、回到文件的样子、开机回到上次那一份都走这一条。没有人可问的入口（开机自动打开、API 的 `doc.open` 不带回答）= 不打开、说一句【AI 定的】。
- 弹框：两颗钮「转换并打开」「不打开」。正文 = 单子上每一条转换一句人话；这句话由登记转换的那一方交（`OldMajorReader` 多一栏给人看的说明）【AI 提的；这是给 `src/backward-compatibility/` 的登记多一栏，做完披露】。界面照 `ai-docs/20261215-ui-panel-conventions.md`，用现成的对话框。
- 转换只在内存里做。打开之后不算改过；存的时候照现在的样子写（修改锁照旧：锁着不写）。
- 这一刀不登记任何转换。测试里用假的客户和假的转换走通三条路：没有要转的（和现在一样）、同意、不同意。
- 账：三维仓 `CLAUDE.md` 第五节文件协议那几条、文件契约图第二组（判断表里「major 不一样」那两格的做法没变，变的是「以后升 major 都配」）。

验法：`test/backward-compatibility.test.ts`、`test/document-lifecycle.test.ts` 加的几条；现成的全绿。

### 第 3 刀：`nan` 拆掉；mesh 3.0.0；登记转换

做完：
- 容器：`grown` 的词 = `default_value`、`neighbour`（`INHERIT_VALUES`、`inheritanceProblem`）；`nanAllowed` = `default_value` 里有 `null`；第 1 刀留的那条过渡的检查拿掉。
- 文件库：放行 NaN 那一处（`format.ts`）改成看 `default_value`。
- 自由建模的中层 `src/freeform/kernel/edit-mesh-core.ts`：`cellsFor` 里 `fromEdge` 的那几行照第二节 7（`neighbour` = 抄老角，别的 = 填 `default_value`）；`finish` 里收尾的那一段（现在按 `grown !== "nan"` 跳过）照同一条。修改器带列 `carry.ts` 里的 `nan` 同样换掉。
- attributes 列默认的继承规则表（`mesh.ts` 的 `defaultGrown`）：角上的列照第二节 7 改；面上照旧 `neighbour`；别的 = `default_value`。
- 写 UV 列的那一处（`src/systems/paint/commands.ts` 建列）：`grown: "default_value"`、`default_value: [null, null]`。文档、注释里的 `grown: "nan"` 跟着改（`document-model-api.ts` 的说明、`place-on-canvas`、`attribute-tables`、`shapes.ts`）。
- 几何类型 mesh 2.0.0 → 3.0.0（`mesh.ts` 的 `version`；user 12-17 批的 major）。
- 登记一条转换 `src/backward-compatibility/mesh/`：`who` = mesh、`fromMajor` = 2。只改文件头里的声明，数组一个字节不动：
  - 每一列没有 `default_value` 的补上：`grown` 是 `nan` 的 = 全是 `null`；行号列 = −1；别的 = 0。
  - `grown`：`nan` → `default_value`；`empty` → 角上的列 `neighbour`（老的意思 = 侧面的角照抄，换成新的词照旧是这个意思）、别的图元的列 `default_value`；`neighbour` 不动。
  - 给人看的说明【AI 拟的，施工时可以顺字句】：「这份文件是上一版格式存的。打开要改每一列的声明的写法：补上『凭空的值』；『凭空』那一栏的词换成新的。表里的数一个不改。」
- 测试里的声明照新的词改（二十几个文件用到 `grown`）；`test/user-columns-kit.ts` 这类自己建的角上的列，照它原来的行为写 `neighbour` 或者 `default_value`。**除了声明的写法，哪条测试要改期望的行为 = 停下来报。**
- 一份冻住的 mesh 2 的样本文件进测试（带一列 UV、画过、有 NaN）：同意 = 打开之后和照新程序存的那一份逐列一样；不同意 = 不打开。
- 账：文件契约图第 5 组（列的声明的样子）和同名的 `.gen.py`；元婴的契约页；不变量登记处那一条例外的字句；`20261209-paint-data-contract.md` 第二、五节标一句「`grown: "nan"` 2026-12-17 起 = `default_value` 是 `null`」；用语规范的 tsv 加 `default_value`；三维仓 `CLAUDE.md` 第五节（每一格永远有值那一条、列的继承规则那一条）；上岸表第 184 件记做完。
- 名字的登记：`grown` 的词不在「出过门的名字」那张登记里（它是值、不是字段名），不走改名表。

验法：全套绿；公共乱走绿；`node experiments/20261216-paint-rework-4-graphics/run.mjs` 不用跑（没动「一格够不够得着」）；user 手上画过的文件打开弹一次框、同意之后画和 UV 都在（这一条施工的会话用冻住的样本验，不等 user）。

## 四、知道的边角

- 没有说几何是哪一种的定义（没有号）带着表、表里又有 `grown: "nan"` 的列：没有号的客户挂不了「读旧 major」的代码。照现成的做法 = 继承规则的词不认识，整本带着、照默认表办、说一句；这一列里的 NaN 这时不合法 = 这份几何读不懂。现在没有程序会写出这种文件（UV 列只建在 mesh 上）。碰到了报，不为它写东西。
- 老的开发版（mesh 2）打开新存的文件：mesh 的 major 比它新 = 那几个定义的几何拒读、原样带着。

## 五、施工记录

（每刀收工写一行：谁、哪天、跑了哪一档、结果、在哪个提交上。）

### 第 1 刀（2026-12-17，Claude Opus 5.5；分支 `column-default-value-1`）

类型检查过；`npm test`（平时那一档，137 个文件）1435 过、0 红，接在第 2 刀后面跑的，在这一条记录所在的提交上。没跑探针、没推开发版。合进 main 之后在 `a941cffae` 上跑了完整的乱走（`node test/par.mjs --full`）：38 过、0 红。

做出来的样子：
- 「没写时照类型补什么」只写在容器的 `defaultValueByType`；「空格填什么」都问 `cellFromNothing`（`defaultOf`、`fromNothingOf` 没有了）。自由建模的 `OtherColumn.default` 从一个数换成一格。修改器带列从 `AttributeTables.columns()` 的 `default_value` 读；没有声明的列（上一个修改器自己吐的）填 0。守卫在 `test/file-protocol-columns.test.ts` 末尾。
- 打开之前存的文件：每一列一条 `defaultValueDefaulted`，文档的生命周期合成一句「N 列没写 default_value……」。

工单没写到、施工时定的三处：
1. 文件里写着、这个程序不认识的 `default_value`（长度不对、不是数的清单……）：照 `inheritance` 现成的做法，原样带进 `unknown_fields.default_value`、照类型补的那一份办、说一句（`defaultValueNotRecognized`），存的时候原样写回；不当成这份几何读不懂。命令里写错的照旧当场拒。
2. 建 UV 列的那一处（`src/systems/paint/commands.ts`）这一刀就明写了 `default_value: [null, null]`（第 3 刀的单子上有）：不写的话每次新建 UV 列，命令都多说一句 `defaultValueDefaulted`。`grown: "nan"` 没动。
3. 一处行为变了：继承规则写着 `merge: "same"` 又写着 `grown: "nan"` 的列，几行并成一行、值不一样时，以前填 0，现在填 NaN（第二节第 1 条：继承规则说「填默认值」就填 `default_value`）。程序自己没有这样的列（UV 列是 `merge: "first"`）。

测试改了期望值的：列的声明的逐字比较；一条逐字比较「加列时命令说了什么」的（多了 `defaultValueDefaulted`）。手写包的测试辅助 `st` 跟着每一列写 `default_value`。
文件契约图第 5 组没改（第 3 刀的账里一起改）。

### 第 2 刀（2026-12-17，Claude Opus 5.5，分支 `old-major-consent`）

跑了：类型检查 + `npm test` 全套（137 个文件，1426 过、0 红；红线守卫过；画画内核 722 过），在提交「「读旧 major」的路接通到弹框（列的默认值工单第 2 刀）」上。合进 main 之后在 `5610c1e82` 上跑了完整的乱走（`node test/par.mjs --full`）：38 过、0 红。

做出来的样子：
- 登记处 `OldMajorReader` 多一栏 `said`（给人看的说明），跟着 `Conversion` 交到弹框。第 3 刀登记 mesh 2 → 3 时只要在表里加一行，别处不用改。
- `readPackage`、`inspectPackage` 各多一个可以省的参数 `{ consented }`；交回的东西多 `needsConsent`（要转的单子）、`converted`（转了的）。等人同意时 `blocking` 里同时有一条，不看单子的叫法照旧开不了，不会当成空文件打开。
- 问人只在文档的生命周期的 `openBytes` 一处，口 = `ask.convert?(文件名, 几段话)`；几样东西要做同一种转换合成一段、写明几处。
- 没有人可问 = 开机回到上次那一份，或者宿主没递 `ask.convert`。API 的 `doc.open` 在页面里照旧经问人的口弹框（界面点的和脚本叫的走同一个登记处，分不开），在没有这个口的宿主里 = 不打开、说一句。
- 顺手改的两处（这条路带出来的）：转换的代码读不懂旧内容（抛 `Unreadable`）= 这一格算坏了、在门口问丢不丢，不是整份打不开；图库里本机那一份换成了云端的、却没打开成（不同意转换、拒开）时，说清手上这一份还是之前的，以前「处理…」那一处会照报换成了云端的。

测试怎么塞假的转换：往真的登记处里加一行、跑完拿掉（`test/document-lifecycle.test.ts` 最后一组），没有为测试开口子。

没做的、第 3 刀要知道的：
- 一个客户要转、它里面的租客也要转（比如内核和 mesh 同时升 major）时，单子上只有外面那一条，里面那一条同意之后照转、没有问到。第 3 刀只登记 mesh 一条，碰不到。写在 `old-major-readers.ts` 的文件头。
- 弹框的样子在无头浏览器里拍过一次（静态的页面填上这段话；没有在页面上真的打开一份旧文件走一遍，登记处是空的，走不到）。

### 第 3 刀（2026-12-17，Claude Opus 5.5；分支 `column-default-value-3`）

类型检查过；`npm test`（平时那一档，138 个文件）1443 过、0 红（红线守卫过，画画内核 722 过），在这一条记录所在的提交上。合进 main 之后在 `9cee38136` 上又跑了一次平时那一档（1443 过、0 红）和完整的乱走（`node test/par.mjs --full`）：38 过、0 红。没跑探针、没推开发版。

做出来的样子：
- 转换 = `src/backward-compatibility/mesh/from-2.ts`：自己拆 safetensors 的头（这个文件夹不 import 外面的东西），改 `attributes` 那张清单，数那一段原样接回去。头读不懂 = 抛 `Unreadable`（算坏了，在门口问）。声明的骨架不对的那一条原样留着，由读第 3 版的代码说哪里不对。
- 冻住的样本 = `test/fixtures/catsup-file/mesh-2-painted.catsup`，是 v0.23.269（`0019fe3f5`）那一版程序自己存出来的，声明里还没有 `default_value`（开发版上的人手里的文件就是这样）；做法 = `test/mesh-2-sample-kit.ts`。测试 `test/mesh-2-to-3.test.ts`：转过来和现在的程序照同一份配方做的那一份逐列一样、画一样，再挤出、内插还一样；「不同意 = 不打开」从文档的生命周期走的那一条在 `test/document-lifecycle.test.ts`。
- API 的号没另动：改名那一轮的 major 还开着。`names-out-the-door.json` 没动：mesh 3 的真相列升补丁号时由 `bump.sh` 追加。

测试里改了的，除了声明的写法之外三处：
1. `test/file-protocol-columns.test.ts` 默认的继承规则表那一条，角上的期望照第二节第 7 条改成 `neighbour`。
2. 同一个文件「没写 `default_value` 的文件」那一条：以前用的列里有 NaN，靠 `grown: "nan"` 放行；现在没写 `default_value` 又有 NaN = 这份几何读不懂（第二节第 4、5 条推出来的）。那一条换成没有 NaN 的列，另加一句查这一种读不懂。第 2 版的文件不走这里，转换会补上 `null`。
3. 两条守卫跟着放宽、补齐：`src/backward-compatibility` 的 import 守卫认得客户的子文件夹里用 `../` 指回来的；「故意改一列真相列」那一条先照升号那一下登记一遍再改（刚升了 major、还没推出去时，登记里没有这个 major）。

知道的边角（第四节之外的一处）：`geometry_type` 是 `empty` 的定义也可以挂自己的表，它的列要是写着老的词 `empty`、`nan`，不走 mesh 的转换：继承规则原样带着、说一句「这个程序不认识」，数照读（列里有 NaN = 读不懂）。现在没有程序会写出这种文件；没有为它写东西。

### 第 4 刀（2026-12-17，Claude Opus 5.5；分支 `column-default-value-4`）

类型检查过；`npm test`（平时那一档，140 个文件）1466 过、0 红（红线守卫过，画画内核 726 过），在 `e1e6eca6f` 上。合进 main 之后在同一个提交上跑了完整的乱走（`node test/par.mjs --full`）：38 过、0 红。没跑探针、没推开发版。

做出来的样子：
- 修改器交的一列 = `ModifierColumn`（`src/systems/modifiers/modifier.ts`），多可以省的 `declaration`（`inheritance`、`default_value`）。查只在 `carry.ts` 的 `checkColumns`：新造的没交、样子不对，已经有的又交 = 抛，说是哪个修改器、哪一列。行不动的那一种写法（`sameRows`）同一条。
- 后面的修改器带这一列时照声明填、照声明混；「没有 `default_value` = 留着 0」没有了，碰到就抛。

和第七节写的不一样的一处：「现在的三种修改器不用改」不对。存着的表里没有 `sharp_edge` 时（新物体就是这样，默认又带着「按角度平滑」），「按角度平滑」是新造这一列。它改成这时交声明，拿的是几何类型登记着的内置列那一份（`MESH_BUILTIN_COLUMNS.sharp_edge`），没有另写；为此它多 import 了 `src/document-model/geometry-type/`。mirror、细分没动。

工单没写到、施工时定的一处：列名已经有、宽和吃进来的不一样 = 也抛（宽是声明的一部分；以前是照修改器的宽走、丢掉 `default_value`）。

知道的边角：
- 修改器交的一列不说种类，`checkColumns` 只看得到存成什么数：小数的当 `generic_float`、别的当 `generic_int` 去查。新造行号列、枚举列时，「行号列只许 −1」「枚举不超过名字的个数」查不到；新造的行号列也没有地方写它指着哪种图元。现在没有修改器新造这两种列。
- 新造的列不是内置列时，「应用」照旧不做、说 `columnNotDeclared`（声明没有带进 `mesh.replace_all` 的参数）。现在没有修改器走到。

测试改了期望的一条：`test/file-protocol-columns.test.ts` 里「没有声明的列填 0」，换成照声明填、照声明混。

## 六、验收（2026-12-17，Claude Fable 5.2；读施工记录、提交和改动，没有重跑测试）

- 三刀都照第二节的语义做了，没有看到漂移：`grown` 只剩 `default_value`、`neighbour`；许不许 NaN 只看 `default_value` 里有没有 `null`；侧面的角照 `grown`；mesh 3.0.0；转换只改文件头里的声明。施工记录三刀都写了跑的哪一档、结果、提交。
- 施工时定的、工单没写到的几处都在第五节披露了，读下来都说得通，照收。
- 留着的三处（都不挡别的活，碰到再说）：
  1. 〔第 4 刀收了〕修改器自己吐出来、没有声明的列，带列时填 0（`src/systems/modifiers/carry.ts`）。这是程序里剩下的一处没明写的 0；列是算出来的，不进文件。
  2. 一次打开里，外面的客户和它里面的租客都要转时，弹框的单子上只有外面那一条（写在 `old-major-readers.ts` 的文件头）。下一次同时升两级 major 之前要补。
  3. 没有在页面上真的打开一份 mesh 2 的文件走一遍弹框：冻住的样本在 node 里从文档的生命周期走通了，弹框的样子单独拍过。
- 绘制工单第 66 刀可以开；给它的交接写在绘制工单「面的密度倍数」那一节。

## 七、第 4 刀：修改器新造的列必须带声明（2026-12-17 加，Claude Fable 5.2；user：「这个能不能小刀表里加一刀现在做？」；2026-12-17 做了，做出来的样子在第五节）

起因 = 第六节留着的第 1 处。现状（读 `src/systems/modifiers/modifier.ts`、`carry.ts`）：修改器交一列只交 `tuple_size`、`values`、`unit`。列名在吃进来的表里有的，声明照吃进来的那一份；列名是新的 = 没有声明，后面的修改器带这一列时两处靠猜：凭空的行留着 0；夹在几行之间照存成小数还是整数定混不混。现在的三种修改器（mirror、细分、按角度平滑）交的都是已有的列，没有人走到这条路。

做完：
- 修改器交的一列多可以省的声明（继承规则和 `default_value`；样子照容器的 `ColumnSpec` 里那两栏，查样子问容器现成的 `inheritanceProblem`、`defaultValueProblem`）。列名在吃进来的表里没有 = 必须交，没交 = 抛，说是哪个修改器、哪一列。列名已经有的 = 不许交（声明照吃进来的，一列只有一份声明）【AI 定的】。
- 吐出来的表的 `columns()` 交出这一份声明；`carry.ts` 里「没有声明 = 留着 0」「没有声明 = 照存法猜混不混」对新造的列不再走到。真相列照旧不带继承规则，夹在几行之间照旧照存法判（这一刀不管，要动的是「真相列带不带继承规则」，另一件事）。
- 现在的三种修改器不用改。写修改器的规矩加一句进三维仓 `CLAUDE.md` 讲「加一种修改器」的那一处。

验法：测试里一个新造一列的假修改器，后面接一个会凭空造行的（细分），凭空的行填的是声明里的值；没交声明 = 抛；现成的全绿。筑基：开 worktree 做、合回 main，不跑探针、不推开发版。收工在第五节写一行。
