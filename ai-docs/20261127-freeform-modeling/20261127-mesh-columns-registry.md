# 自由建模网格的列：登记册

> created 2026-11-27 by Claude Fable 5.2（三维统筹 2 号）
> as-of 分支 foundation-1 的 917f8fa0（第 63 刀做完之后）/ 2026-11-27 夜
> user 11-27（总账 1.932）：「我们需要一个专门记录各种列的文档，现在你就做」。
> **这一页照代码写**：每一列都是从登记它的那处代码抄的，出处在各节开头。和代码不一样时信代码，然后改这一页。
> **以后加一列、删一列、把一列从一类搬到另一类：同一个提交改这一页。**

一个自由建模的网格 = 一样东西（一个 GUID）名下的四张表：点、边、角、面。下面的「列」都是这四张表里的列。

## 〇、一共几类列

| 类 | 是什么 | 进不进文件 | 现在几列 |
|---|---|---|---|
| **真相** | 形状本身。别的都能从它算出来 | 进 | 5 |
| **derivedEditTime** | 从真相算得出来的反查，给编辑用的（以前叫「运行时的列」） | 不进 | 9 |
| **有保留名字的属性** | 人做出来的状态：棱、平滑、藏、接缝、材质槽、选中 | 进（选中另说，见第三节） | 8 个名字，11 列 |
| **别的属性** | 用户以后自己加的列 | 进 | 现在没有 |
| **每张表自带的** | 这一行活不活；可以空着的列每格「有没有」 | 文件里是排紧的，没有死行 | — |

## 一、真相（5 列）

出处：`lib/mesh/index.ts` 的 `MESH_COLUMNS`；`src/freeform/kernel/edit-mesh-on-asset.ts` 的 `STRUCTURE`。

| 表 | 列 | 类型 | 意思 | Blender 编辑态里叫 |
|---|---|---|---|---|
| 点 | `position` | 3 个 f64，单位微米（表的说明里写着 `unit.point.position = "1e-6 m"`） | 位置 | `BMVert.co` |
| 边 | `point` | 行号 → 点，宽 2 | 两头 | `BMEdge.v1`、`v2` |
| 角 | `point` | 行号 → 点 | 这个角在哪个点 | `BMLoop.v` |
| 角 | `next` | 行号 → 角 | 这张面上的下一个角 | `BMLoop.next` |
| 面 | `corner` | 行号 → 角 | 这张面的第一个角 | `BMFace.l_first` |

- 谁写：只有底座（`edit-mesh-on-asset.ts`）。上层的操作叫底座的动作，不直接写这几列。转接（`kernel-bridge.ts`，老内核那座桥，以后删）也写。
- 进文件；存盘时空号排紧，行号列跟着改号。
- 切、并时怎么带：底座自己算，不走继承规则。

## 二、derivedEditTime（9 列）

出处：`src/freeform/adjacency.ts` 的 `ADJACENCY_COLUMNS`、`ADJACENCY_SPECS`。全部是可以空着的行号列。

| 表 | 列 | 类型 | 意思 | Blender 编辑态里叫 |
|---|---|---|---|---|
| 点 | `edge` | 行号 → 边 | 这个点上随便一条边（边圈的入口） | `BMVert.e` |
| 边 | `disk_next` | 行号 → 边，宽 2 | 绕第一个点、绕第二个点的下一条边 | `v1_disk_link.next`、`v2_disk_link.next` |
| 边 | `disk_prev` | 行号 → 边，宽 2 | 同上，上一条 | `…_disk_link.prev` |
| 边 | `corner` | 行号 → 角 | 这条边上随便一个角（角圈的入口） | `BMEdge.l` |
| 角 | `edge` | 行号 → 边 | 从这个角出发的那条边 | `BMLoop.e` |
| 角 | `radial_next` | 行号 → 角 | 绕这条边的下一个角 | `BMLoop.radial_next` |
| 角 | `radial_prev` | 行号 → 角 | 同上，上一个 | `BMLoop.radial_prev` |
| 角 | `prev` | 行号 → 角 | 这张面上的上一个角 | `BMLoop.prev` |
| 角 | `face` | 行号 → 面 | 这个角属于哪张面（第 63 刀从真相搬来的） | `BMLoop.f` |

- **住在哪**：和真相在同一张表里（内存里的 asset）。不进文件；文件里出现这些名字的列 = 门口把这样东西拦下，不替人扔。
- **谁写**：只有底座，每个动作顺手改好。上层不许点名写，切、并时不走继承规则。
- **怎么建**：`buildAdjacency` 从真相从头算。
- **什么时候建、什么时候扔（现在）**：打开文件时每样东西都建；建了不卸。
- **撤销**：格子的改动和别的列一样进撤销记录，跟着这一步退。
- **对账**：名单上 `derivedEditTime:<类型>` 一行（承重），开发时每步比「表里的 = 从真相从头建的」，只比集合不比圈里的先后。
- **要变的（定了方向、还没做）**：只在编辑时装（第 68 刀）；元婴自己记行号的反查之后，这九列里哪些不要了（第 66 刀的定义要回答）。

## 三、有保留名字的属性

出处：`src/freeform/kernel/provenance.ts` 的 `INHERITANCE_RULES`（一列一行，带「切、并时怎么带」）。类型出处：`src/freeform/kernel-bridge.ts` 的 `CARRIED`。都是可以空着的列：空着 = 没标。

| 表 | 列 | 类型 | 意思 | 并的时候取谁 | 凭空长出来时 | Blender 里对应（照记忆） |
|---|---|---|---|---|---|---|
| 边 | `sharp_edge` | 布尔 | 棱 | 都有才算 | 空着 | `sharp_edge` |
| 边 | `smooth` | 布尔 | 平滑 | 都有才算 | 空着 | 没有同名的 |
| 边 | `soft` | 布尔 | 不画线 | 都有才算 | 空着 | 没有同名的 |
| 边 | `hide_edge` | 布尔 | 藏 | 都有才算 | 空着 | `.hide_edge` |
| 边 | `uv_seam` | 布尔 | 贴图接缝 | 有一个就算 | 空着 | `uv_seam` |
| 面 | `hide_poly` | 布尔 | 藏 | 都有才算 | 空着 | `.hide_poly` |
| 面 | `material_slot` | i32 | 材质槽 | 取第一个 | 跟旁边 | `material_index` |
| 点、边、面 | `select` | （没核类型） | 选中 | 有一个就算；不一样不抱怨 | 空着 | `.select_vert` / `.select_edge` / `.select_poly` |

- 谁写：命令点名写（比如「标成棱」）；切、并、建新行时由底座上面那一层照上表带过去。
- `select` 是「不算改过」的那一类：写它不换戳、不算改过还没存（代码里叫 `STANDARD_UNSTAMPED`；这一条照 `kernel-bridge.ts` 的注释写，没去核那张清单）。
- 边上「棱 / 平滑 / 不画线」三档互斥：开一档，另两档清掉（`src/freeform/commands.ts`）。

## 四、别的属性（表外的列）

出处：`provenance.ts` 的 `DEFAULT_RULE`。

- 上面没列名字的列，一律照默认规则带：并的时候几行一样就留、不一样就空着；凭空长出来时空着；不一样时记一句抱怨。
- 现在新的线里没有这样的列（贴图坐标、顶点色等以后进来时登记在这一页）。

## 五、不是列、但挨着的

| 东西 | 住在哪 | 出处 |
|---|---|---|
| 这一行活不活 | 每张表自带的一格；删掉留空号 | `lib/undo/arrays.ts` |
| 可以空着的列的「有没有」 | 每格一个 | 同上 |
| 位置的单位 | 表的说明（`unit.point.position`） | `lib/mesh/index.ts` |
| 默认平滑（全是棱 / 全平滑 / 按角度） | 这样东西的 JSON 属性 `smooth_default`，不是列 | `src/freeform/display-geometry.ts` |
| 三角形（derivedTriMesh） | asset 外面，现算；现在每个三角形只记位置、法向、来自哪张面 | `src/freeform/display-geometry.ts` |
| 能吸的样子 | asset 外面，照戳留 | `src/freeform/snap-shape.ts` |

## 六、编辑态：元婴现在有什么（user 1.932 让查的）

- **没有**「这样东西在不在编辑」的字段。最接近的是「这样东西的表里现在有没有 derivedEditTime 列」（`lib/asset-workpiece` 里的 `derivedEditTimeNow`）：有 = 装了。
- 装的入口只有一处：打开文件时对每样东西叫 `load.derivedEditTime(guid)`（`lib/catsup-file/options.ts`）。没有「卸」。
- 「进了、离开物体编辑」只有壳知道；壳在离开时把这个时刻交给排紧的规则（`src/adaptive/index.ts` 的 `leaveObjectEdit`）。
- 派生数据的名单（`lib/derived` 的 `Listed`）每张表登记五样：怎么重建、坏没坏、承不承重、现在的样子、从头算的样子。**没有「什么时候扔」。**
- user 11-27 夜的方向（总账 1.928–1.931）：元婴知道一样东西是编辑时还是不在编辑；不在编辑时加速用的数据可以丢；每种派生数据要有「要不要扔」的规则；照无知原则定放在哪一层；难点是加速查询用的表。设计在第 66 刀的定义里做。
