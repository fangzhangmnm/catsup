# Active Selection 的住处：定义上一张只有一行的表（上岸表第 126 件的计划书）

> created 2026-12-02 by Claude Fable 5.2
> as-of 2026-12-02，本地 main `481251a9`，v0.19.166
> **状态（2026-12-02 晚，Claude Fable 5.2）：做了，本地 main，没推开发版。做出来的样子、和这份计划不一样的地方、每条选择命令之后 Active Selection 变成什么 = 第八节。**
> 给接手施工的会话。讨论的经过和原话 = `ai-docs/talks/20261201-selection-as-table.md` 第五、六轮。

## 一、这一件要做成什么

Active Selection（词典里的词；Selection 里被单独指着的那一个，Blender 的 active）现在没有住处。`mesh.selectNth`、`mesh.selectShortestPath` 要叫的人自己给起点。

做完之后：一份 mesh 的定义上记着 Active Selection 指着哪一个点、哪一条边或者哪一张面；它是真相，进文件、跟核心撤销；要起点的命令没给起点时读它。

## 二、user 定了什么（2026-12-02）

- 住处：「定义上加一张只有一行的表，三列行号列（各指着点、边、面），最多一格有值。 好，这么做，写计划书，我让下一个agent做。」
- 不为它在点、边、面的表上加列：「这样的话确实加一列也亏」。
- 一份网格只有一个 Active Selection：user 让核 Blender，核的结果是一份网格一个（下一节），这张表的形状就是照这一点定的。
- 不放 property：「放properties里面，非常不优雅，我真的讨厌，而且容易被删」。
- bool 的 attribute 合租成位不在这一件里（愿望单第 12 件）。「Selection 改成单独的表」不做（12-02 定）。

## 三、Blender 的做法（4.5 源码，核过）

- `BM_mesh_active_elem_get`（`bmesh_marking.cc`）：返回选择清单 `bm->selected` 的最后一项，可以是点、边或者面。一份网格一个。
- 另有单独的 `act_face`：清掉选择时也留着，给贴图用。**这一件不做 `act_face`。**
- 存进文件：`Mesh.mselect`（一排「行号 + 种类」）、`Mesh.act_face`。注释写明清单里的每一项都应该是选中的（`BKE_mesh_mselect_validate`）。
- 选择清单（先后）这一件不做。以后要做，放开「只有一行」就是，不换结构。

## 四、设计

下面标【提案】的是写计划书的 AI 定的默认，user 没逐条说；施工前在回复里报给 user 一次，user 改口以 user 为准。

### 4.1 表和列【名字是提案，要 user 批】

- 表名 `active`，挂在 geometry_type 是 mesh 的定义上，和 point、corner、face、edge 四张表并排。
- 三列，都是行号列（`type: "index"`，宽 1，可以空着）：
  - `point`，`of: "point"`
  - `edge`，`of: "edge"`
  - `face`，`of: "face"`
- 没有 Active Selection 的两种样子都合法：没有这张表；有一行、三格都空着。第一次设的时候才加表、加行（和 select 列「第一次选的时候才加」一样）。
- 声明的主人 = 几何类型的登记（`src/document-model/geometry-type/mesh.ts`）。现在的登记只有「真相列」和「内置列」两栏，内置列的继承规则（并成一条、凭空长出来）对这张表没有意义。怎么登记（内置列里多一张表，还是登记里多一栏「内置的表」）施工的人定，定之前报 user：这是几何类型登记的形状要动。

### 4.2 不变量（进 `ai-docs/20261124-invariants.md`，落在 mesh 这种几何类型的规矩里）

1. `active` 这张表最多一行活着。
2. 那一行最多一格有值。
3. 有值的那一格指着的行，`select` 是选中的。（照 Blender：清单里的每一项都是选中的。）
4. 有值的格指着活着的行——工件自带的规矩 `index` 已经保证，不用另写。

规矩每条命令之后只查这条命令碰过的：`active` 表动过、或者三张表的 `select` 列动过，才查；查的是一行一格，不扫整份。

### 4.3 行号跟着变（不用新做）

- 落定时填洞会搬行。`src/document-model/undo/arrays.ts` 的填洞照行号的反查把指着被搬行的格改过去，`active` 的三列是普通的行号列，自动跟着。
- 撤销、重做、抄一份定义：表是定义的一部分，照常带。

### 4.4 指着的那一行被删、被取消选中时【提案】

工件自带的规矩 `index` 和 4.2 第 3 条都会拒掉「删了行、取消了选中，而 `active` 还指着」的命令。所以清那一格必须和删行、取消选中在同一条命令里。

- 默认的做法：放在自由建模内核把改动写回定义的那一处（`src/freeform/kernel/edit-mesh-on-asset.ts`），不放在每条命令里各写一遍。写回时看：`active` 指着的行这一条命令里死了、或者 `select` 变成没选了 → 把那一格清空。
- 另一个做法（没选）：给行号列加一种声明「指着的行死了就清空」，由表的容器照反查自动清。这是元婴加语义，要 user 批；这一件先不走这条。施工时发现默认的做法接不上，停下来报，不绕着接。

### 4.5 谁设 Active Selection

- 只经命令写（和 select 一样）。照 Blender 逐条定，施工的人对着 Blender 的手册（`~/jupyter/third-party/blender-manual/`）和源码核：
  - 点选一个（替换）：选中的那一个成为 Active Selection。
  - 加选一个（shift）：新加的那一个成为 Active Selection；把 Active Selection 那一个点掉：清空。
  - 全部取消：清空。全选、框选、反选：照 Blender 核了再定。
  - `mesh.selectShortestPath`：做完之后终点成为 Active Selection（Blender 的 Ctrl+点）。
  - 别的选择命令（selectLoop、selectLinked、selectAround、selectSimilar、selectNth、selectRandom、selectMirror……）逐条核。
- 做完交一张表给 user：每条选择命令之后 Active Selection 变成什么、和 Blender 一样不一样。
- 不新加命令。要新加（比如单独设 Active Selection 的命令）先报 user。

### 4.6 谁读

- `mesh.selectNth`：起点没给时读 Active Selection；没有 Active Selection = 说一句、什么都不改（现在的 `startNotSelected` 那种说法）。给了起点的照旧。
- `mesh.selectShortestPath`：起点没给时读 Active Selection。
- 这两条是改命令的参数（必给变成可以不给），属于元婴的 API 契约，做之前报 user。
- 把 Active Selection 画出来（Blender 里是偏白的那一个）是用户态的事，这一件不做；做完在 UX 表记一件。

### 4.7 不算改过、只读时能不能写

- Selection 现在是「不算改过的地方」（`src/document-model/document/standard.ts` 的 `STANDARD_UNSTAMPED`）。`active` 的三列照样加进去：动 Active Selection 不换戳、进撤销、进文件。
- 只读时放行的清单是另一张（装门的那一层交）；修改锁接上时（上岸表第 130 件）把这张表和 Selection 一起放行。这一件里不用做。

### 4.8 文件

- 文件库读的时候只照文件头里每一列的声明认，表名不是写死的四个——**施工时先核这一句**（`src/catsup-file/`）。成立的话文件库不用改，「存了再开」的常驻测试会走到。
- 老文件里没有这张表 = 没有 Active Selection，照样读，不转换、不升契约号（格式只加不改）。要是核出来必须升契约号，停下来报。

### 4.9 和别的件的关系

- 上岸表第 127 件（拿掉空格）：做了之后「空着」变成 −1。这张表跟着改，不用特别照顾，谁后做谁对一下。
- 两份 mesh 并成一份（以后的 join）：留哪一边的 Active Selection，到做 join 时定。
- 物体那一级的 Active（视图层的 `active`）早就有住处，这一件不碰。

## 五、施工顺序（建议）

1. 核 4.8 的那一句；核填洞确实会改 `active` 三列（写一条开发时的小测试，跑过就丢）。
2. 几何类型登记里声明这张表；mesh 的规矩加 4.2 的三条。报 user：登记的形状、表名和列名。
3. 自由建模内核：读 Active Selection 的口、设的口；写回时清空的那一处（4.4）。
4. 选择命令逐条接（4.5）；`selectNth`、`selectShortestPath` 的起点（4.6）。
5. `STANDARD_UNSTAMPED` 加三列。
6. 账：不变量登记处、元婴的 API 契约、词典里 Active Selection 那一行补上住处、`api/commands.md` 重新生成、上岸表第 126 件写结果、UX 表记「把 Active Selection 画出来」。

## 六、测试和提交

- 照三维仓 `CLAUDE.md` 第四节：提交前类型检查加全套跑一次；常驻的三样（公共的随机乱走、存了再开、红线）不用为这一件加新的常驻测试，乱走会走到选择命令；开发时的核对跑过、报数、不留。
- 不量速度。不跑无头浏览器的探针。
- 直接在主仓 main 上做（元婴手术那条线和它的 worktree 12-02 取消了）。提交只点名自己改的文件。
- 这一件改了选择命令的行为。推不推开发版、升不升补丁号：做完报 user，由 user 说。

## 七、不做的

- 选择的先后（Blender 的 `mselect` 整排）。
- `act_face`。
- bool 的 attribute 合租成位（愿望单第 12 件）。
- 把 Active Selection 画出来、以它为轴的变换（用户态，另记）。

## 八、做出来的样子（2026-12-02 晚，Claude Fable 5.2）

> as-of 2026-12-02，本地 main，v0.19.166（没升补丁号、没推开发版）。全套测试 610 过、0 红。

### 8.1 住在哪、谁声明

- 表 `active`，三列 `point` / `edge` / `face`（行号列，宽 1，可以空着）。名字是这份计划第 4.1 节的提案，等 user 批。
- 声明在 `src/document-model/geometry-type/mesh.ts`（`MESH_ACTIVE_TABLE`）；读法 `activeSelectionOf(reader, guid)`。
- 几何类型的登记多一栏「内置的表」（`GeometryTypeEntry.builtinTables`：表名、每一列的声明、建定义时建几行）。等 user 批。
- 三条规矩在 mesh 的规矩里（`activeProblem`），登记在不变量登记处「上岸表第 126 件之后」那一段。

### 8.2 和这份计划不一样的两处

1. **表和那一行在建定义时就建好**（第 4.1 节写的是第一次设的时候才加表、加行）。原因：加表、加行一律算改过，写入的门不让时也放行不了；只有写格可以登记成「不算改过」、让修改锁放行。`test/tool-base.test.ts` 的「锁着时能选」在照计划做的那一版上是红的。定义上没有这张表的（别处来的文件），第一次设的时候补建，那一下算改过。
2. **点选、全选、全不选、反选、框选不是自由建模的命令**，是选择系统（`src/systems/select/index.ts`）排出来的一串底层命令，每条之后都查规矩。第 4.4 节说的「写回时清」只管得到自由建模的命令（落在 `src/freeform/commands.ts` 的 `def` 里，每条命令跑完叫一次胶水的 `active.settle`）。选择系统这边靠排先后：先清 Active Selection 那一格 → 取消选中 → 选中 → 再设。

后果：别的人直接用底层命令取消 Active Selection 指着的那一行的选中、或者删那一行，而没有先清那一格，那条命令被拒（说法：`active points at face 1, which is not selected`）。

### 8.3 每条选择命令之后 Active Selection 变成什么

核的是 Blender 4.5.0 的 `editmesh_select.cc`、`editmesh_path.cc`、`bmesh_marking.cc`。Blender 留着一排选择的先后，Active 是最后一项；这里只记一个，所以 Blender 里「退到前一个」的地方这里都是清空。

| 操作 | 做完之后 Active Selection | 和 Blender |
|---|---|---|
| 点选一个（替换） | 点中的那一个 | 一样 |
| 加选一个（Shift 点没选着的） | 新加的那一个 | 一样 |
| 把 Active Selection 那一个点掉 | 清空 | Blender 退到前一个选的；这里没有先后，清空 |
| 点掉别的 | 不变 | 一样 |
| 点在已经选着的图元上、不按修饰键 | 不变（这一下选区也不变，user 11-30 定的） | 不一样：Blender 里点中的那一个成为 Active。记在 UX 表第 60 件 |
| 点空处（替换） | 清空 | 一样 |
| 全选 | 不变 | 一样（`EDBM_flag_enable_all` 不动选择清单） |
| 全不选 | 清空 | 一样 |
| 反选 | 清空 | 一样（它被取消选中，`BM_select_history_validate` 拿掉） |
| 框选、套索（替换） | 清空 | 一样（先全不选，选择清单跟着清；框进来的不进清单） |
| 框选（加） | 不变 | 一样 |
| 框选（减） | 框掉了它 = 清空；没框到 = 不变 | 一样 |
| `mesh.selectLoop`（选成环，选上的时候） | 点中的那条边、那个点、那张面 | 边一样；点：Blender 取那条边上离鼠标近的一头，这里是点中的点；面：Blender 取那条边旁边选着的面里离鼠标近的，这里是点中的面 |
| `mesh.selectLoop`（翻掉一圈） | 它在那一圈里 = 清空；不在 = 不变 | 一样 |
| `mesh.selectShortestPath` | 终点做完之后是选中的 = 终点；不是 = 照下面一行 | 一样（`track_active`） |
| `mesh.selectMirror`、`mesh.selectNonManifold`（不加选） | 清空 | 一样（先全不选） |
| 别的选择命令（`selectLinked`、`selectAround`、`selectMore`、`selectLess`、`selectSimilar`、`selectNth`、`selectSharpEdges`、`selectRandom`，加选的镜像和非流形）和别的自由建模命令（删、溶解、挤出、插入……） | 不设；它指着的行没了、或者不再是选中的 = 清空；不然不变 | 选择命令一样；挤出、插入这类 Blender 有的会另设 Active，这里没有逐条核 |
| 撤销、重做 | 跟着回去 | 一样 |

### 8.4 谁读

- `mesh.selectShortestPath`：`from` 没给 = 读 Active Selection（要和 `kind` 是同一种）；没有 = 说一句 `noActiveSelection`、什么都不改。
- `mesh.selectNth`：点、边、面一个都没给 = 读 Active Selection；没有 = 同上。右键菜单里的「隔一个取消（从这一个起）」照旧给起点。
- 「选」工具的 Ctrl+点：有同一种图元的 Active Selection = 从它连到点中的那一个；没有 = 当普通的点（照 Blender）。原来是从选区里离得最近的那一个连，这一条改了手感。

### 8.5 没做的

- 画出来、在选着的图元里换 Active Selection = UX 表第 60 件。
- 修改锁放行这三列 = 上岸表第 130 件（接修改锁的时候把 `STANDARD_UNSTAMPED` 交给门就带上了）。
- 挤出、插入这类命令做完之后 Blender 设不设 Active，没有逐条核。
- 大局图、代码流程图没动：层与层的接法没变。

