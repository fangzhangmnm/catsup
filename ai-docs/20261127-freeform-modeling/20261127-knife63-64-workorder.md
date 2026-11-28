# 第 63、64 刀施工单：真相五列做完、改名 derivedEditTime；几何规矩不拦落定、中途不排紧

> created 2026-11-27 by Claude Fable 5.2（三维统筹 2 号）。as-of 分支 foundation-1，开工前的提交见刀表第 63 行。
> 施工 = catsup小弟二号（Claude Opus 5.5）。user 11-27 夜（总账 1.923）：「63 30分钟，64 30分钟然后停」。
> 为什么这么做 = 同一个文件夹的设计稿 `20261127-freeform-mesh-design-draft1.md`（第二、五、六、十节）；原来的定义 = `../20261127-mesh-adjacency-in-table-definition.md` 第十节「加一」。
> 写之前读过的：`src/freeform/adjacency.ts` 的导出和规矩那一段、`src/freeform/index.ts` 登记的那几行、`src/adaptive/index.ts` 全文、`lib/asset-workpiece` 里 runtime 出现的位置、小弟二号 11-27 夜读代码的回报（设计稿第十二节）。

## 两刀共同的

- 每刀 30 分钟，到点停在哪报哪。第 64 刀做完就停，不接着做第 65 刀。
- 碰到这一页没写的设计问题：停下来问统筹，不自己定。
- 只提交自己的文件；`lib/` 里的改动单独一个提交。不推远端，不升版本号（这个分支只在本机）。
- 测试只跑：类型检查 + 常驻的三样（公共乱走、存了再开、红线）。不新写测试（下面点名的一条断言除外），不量性能，不做「弄坏了看红不红」。
- 报告只要每刀验收表里的数、提交号、碰到的障碍。施工记录写在这一页最后。

## 第 63 刀（30 分钟）

### 甲、「角属于哪张面」从真相搬进 derivedEditTime

`lib/mesh` 那一半已经做了（真相五列）。自由建模这边要改的：

1. `src/freeform/adjacency.ts`
   - `ADJACENCY_COLUMNS`、`ADJACENCY_SPECS.corner` 加上 `corner.face`（行号 → 面，和别的几列一样是可以空着的那种）。
   - `buildAdjacency`：不再要求真相的角表里有 `face`（第 39 行那张单子去掉它）；从环算出每个角属于哪张面，和别的列一起交回。
   - `photoAdjacency`：把它拍进去。
   - 规矩那一段里查它的地方照旧查（这条规矩第 64 刀才从门里拿出来）。
2. `src/freeform/kernel/edit-mesh-on-asset.ts`
   - `STRUCTURE.corner` 去掉 `face`（它跟着 `ADJACENCY_SPECS` 自动进 `LOOPS.corner`）。
   - 建角表的地方（第 162 行一带）不再把它当真相列建。
   - 写口照旧维护它。它从此「不继承、不许点名写」，和三圈一样。
3. 内存里那一份底座：照旧答得出「角属于哪张面」，不要求它存。
4. 文件：登记成 derivedEditTime 之后存盘自然不写它。文件里带着 `corner.face` 的 = 照现成的规矩在门口拦下这一样东西，不替人扔。**现有的样本、夹具里带这一列的照着重编，不给老样本留路。** 格式号不动。
5. 转接那几处写完之后的从头建照旧；确认它不再把 `face` 当真相列写。

### 乙、改名：这一类列只叫 derivedEditTime

user 1.920：「derivedEditTime 用这个，我起的名字」。和代码里的「运行时的列 / runtime」是同一个意思，只留新名字。

- 指「这一类列」的标识符、名单的行名、报错的英文、注释，一起改：
  `runtime` → `derivedEditTime`，`RuntimeSpec` → `DerivedEditTimeSpec`，`RuntimeCells` → `DerivedEditTimeCells`，`ADJACENCY_RUNTIME` → `ADJACENCY_DERIVED_EDIT_TIME`，名单上的 `runtime:<类型>` → `derivedEditTime:<类型>`，`load.runtime` → `load.derivedEditTime`。注释里的「运行时的列」→「derivedEditTime 列」。
- 范围：`lib/asset-workpiece`、`lib/document`、`lib/catsup-file`、`src/freeform`、用到它们的测试。
- 不动：别的意思的 runtime。`src/paint/kernel/` 是拷来的，一个字不许碰；`src/editor/ops.ts`、`src/app/gallery-host.ts` 里的先看是不是这个意思，不是就不动。
- 先做甲、再做乙。**乙要么整个改完，要么不改**：到点改不完就把乙整个退回，不留一半。
- `ai-docs/` 里的旧名字不用追，统筹加注。

### 验收（报这几个数）

| 项 | 要的 |
|---|---|
| 类型检查、常驻三样 | 绿 |
| 存出来的文件里角表的列 | 没有 `face` |
| 只有五列真相的一份网格 | `lib/mesh` 认得出，自由建模也读得懂、建得出 derivedEditTime（在现成的测试里加一条断言） |
| 重编了几个样本、夹具 | 个数 |
| 改名之后 `lib/` 和 `src/freeform` 里还剩几处 runtime | 个数，每处一句为什么不是这个意思 |
| 乙做完没有 | 做完 / 整个退回 |

## 第 64 刀（30 分钟，做完停）

### 甲、几何规矩从落定的门里拿出来

user 1.920：「不拦，只在开发时查 以及即使管也是编辑引擎管」。

1. `src/freeform/index.ts`：`rules()` 不再把 `ADJACENCY_RULE` 交给落定的门（交回空的）。
2. 开发时的检查靠名单上 `derivedEditTime:<类型>` 那一行：每一步比「表里的 = 从真相从头建的」。确认两件，不对就改：
   - 从头建「建不出来」（真相违反那几条：面上的边没有边的行、一对点两行边、面不到三个角、圈上有重复的点……）时，名单是红的，不是跳过。
   - 这一行在开发和测试时每一步都在跑（公共乱走里走得到）。
3. 原来规矩里那个「只查碰过的行」的检查函数：留着当开发时更快的一遍，或者删掉，哪个省事用哪个，报一句。
4. 跟着作废的测试：断言「绕过底座直接写表，落定被拒」「规矩拒了整步」的，删掉或者改成「开发时名单红」。
5. 这一条不该碰 `lib/`：规矩的机制留着，别的类型还在用。非碰不可 = 停下报。
6. 后果照实写进施工记录：出货后几何代码写错的一步不再被拒，错的 derivedEditTime 会留到下一次从头建。

### 乙、编辑中途不排紧

user 1.921：「填洞 严格按照blender」。Blender 编辑中途从不排紧，只在出编辑和存盘时。

- `src/adaptive/index.ts`：规则 ②（一步落定之后死行过半就排紧，`packIdle`）连同它的配置、说明、测试删掉。只剩规则 ①（离开物体编辑时有死行就排紧）。
- `afterCommit` 这个时刻的名字留着，现在没有规则看它（交回空的）；壳不用动。（统筹定的。）
- 发号的规矩（行号只增、新行接末尾）不动。

### 验收（报这几个数）

| 项 | 要的 |
|---|---|
| 类型检查、常驻三样 | 绿 |
| 名单在「从头建不出来」时 | 原来红不红；现在红 |
| 删掉、改掉的测试 | 各几条 |
| 那个检查函数 | 留 / 删 |
| 有没有碰 `lib/` | 没有（碰了 = 说明） |

## 施工记录

（施工的写在这下面。）

### 第 63 刀（catsup小弟二号，Claude Opus 5.5，2026-11-27 夜）

提交：甲 `b1b26ec7`；乙 `6681d8c2`（只有 lib/）+ `917f8fa0`（src/freeform 和测试）。lib 那一个单独提交编译不过，要和下一个一起（改名拆两半没法避开）。

| 项 | 结果 |
|---|---|
| 类型检查、常驻三样 | 绿。跑的是：document-walk、freeform-walk（公共乱走）；catsup-file-save、document-reopen（存了再开）；redline-guard（红线）；另外跑了碰到的 freeform-atoms、adversarial-scene、catsup-file-door、catsup-file-format、document、derived-guard、workpiece-view-imports-guard |
| 存出来的文件里角表的列 | 没有 `face`：门口照登记的名单查，存方块再开时门口什么都不报（freeform-atoms ④ 里加的那一条） |
| 只有五列真相的一份网格 | lib/mesh 认得出；自由建模重开时建得出 `corner.face`；名单 `derivedEditTime:definitions` 那一行存着的 = 从头建（同一条断言） |
| 重编了几个样本、夹具 | 0：没有一个带 `corner.face`（现有样本是老程序的 glb 和文件库的通用表，自由建模的几何都是测试里用命令现造的） |
| 改名之后 lib/ 和 src/freeform 里还剩几处 runtime | 0。范围外有两处不是这个意思、没动：`src/editor/ops.ts` 注释（指令流的生命周期）、`src/app/gallery-host.ts`（Vue 的类型名 VueRuntime）；测试里的「运行时」都是「运行时 import」那一类，没动 |
| 乙做完没有 | 做完 |

碰到的：
- 守卫 `test/workpiece-view-imports-guard.test.ts`「corner.face 只许出现在 lib/mesh」：这一列不再是真相，从单子上拿掉（只拿这一个名字，corner.next、face.corner 照旧）。
- 加断言时自己写错过一次（`error ?? "no row"` 把 null 当成没有），当场改了。顺带发现 adversarial-scene 第 12 条（还是待办）里找名单行名的写法是对的，只是那条一直没跑。

### 第 64 刀（catsup小弟二号，Claude Opus 5.5，2026-11-27 夜）

提交：甲 `57da6150`；乙 `51c6063d`。

| 项 | 结果 |
|---|---|
| 类型检查、常驻三样 | 绿（同第 63 刀那几份，另跑了 adaptive、tool-base、freeform-atoms、adversarial-scene、document、workpiece-view-imports-guard） |
| 名单在「从头建不出来」时 | 原来：不红，同一步先被落定的门里那条规矩拒了（「refused by rules: freeform.adjacency … corner 0: edge 0 does not go between points 0 and 3」），名单轮不到。现在：红，这一步落定、发布之后开发检查抛「derivedEditTime:definitions: its snapshot differs from a recount from scratch」。试法：临时脚本里方块装着三圈，用底层命令 asset.setAttributeValues 改一条边的两头；脚本跑完删了，没进仓。freeform-walk 开着 devChecks，每次发布后都比这一行 |
| 删掉、改掉的测试 | 甲：删 0、改 0（没有测试断言过自由建模这条规矩）。乙：删 2 条（过半触发一次、没到门槛不填），改 3 处（见提交说明） |
| 那个检查函数 | 删了（ADJACENCY_RULE、touchedRows、checkTouched，约 160 行）。留着要另找地方接成开发时的一遍，不省事；名单那一行本来就每步拿整份从头建来比 |
| 有没有碰 lib/ | 没有 |

后果（照实写）：
- 出货后（devChecks 关着）几何代码写错的一步不再被拒：它照样落定，表里的 derivedEditTime 和真相对不上，会一直留到下一次从头建（重开文件）。开发、测试时这一步会红。
- 名单那一行只在「这样东西装着 derivedEditTime 列」时红：拍照那一边有、从头建那一边是 null，两边不一样。打开时就读不懂、一列没装的东西，真相再怎么坏两边都是 null，名单不出声（底座对它本来就拒写，只有绕过底座的底层命令写得进去）。
- 只剩「离开物体编辑才排紧」：编辑中途内存里的死行一直攒着，直到离开物体编辑；存盘时写出去的文件照旧是排紧的（内存里的表不跟着排）。
