# 中层五个现成动作和 Blender 对一遍（上岸表第 11 件）

> created 2026-11-28 by Claude Opus 5.5 · as-of 提交见 git（分支 foundation-1）
> user 11-28：「中层五个你核对一下，然后改成做了」。规矩 = 计划页第 8 条「几何规则和底层动作严格照 Blender……对不上时以 Blender 为准、报上来」。
> Blender 那边：4.5.0 源码，`bmesh_core.cc`、`bmesh_mods.cc`（之前就拷了），这次加拷 `bmo_dissolve.cc`、`bmo_removedoubles.cc`，都在 `~/jupyter/third-party/blender-source/bmesh-operators/`。只读代码对，没拿真 Blender 跑。

## 结论

拓扑上三处对不上，**照 Blender 改了**（都在并边、焊点里）。另外几处是「哪一行留下来」「第一个角是哪个」这种存法上的差别，计划页说存法是我们自己的，**没改**。还有几处是列的值怎么继承，归上岸表第 49、50 件，**没改**。

## 逐个

| 我们 | Blender | 拓扑 | 改了什么 |
|---|---|---|---|
| 分边 `splitEdges` | `BM_edge_split` → `bmesh_kernel_split_edge_make_vert` | 对得上：新点在 t 处、挨着的面各多一个角、新边照原边抄 | 没改。t 从边的第一个点量、原来那一行留给第一个点那一半；Blender 是叫的人给一个点 v 和比例，原来那条留给另一头。等于 Blender 拿第二个点当 v、比例 1 − t，只是说法不同 |
| 分面 `splitFaces` | `BM_face_split` / `BM_face_split_n` → `bmesh_kernel_split_face_make_edge` | 对得上：原面留 a 顺着环到 b 那一半，新面照原面抄，刀口的点从 a 往 b 排，a、b 相邻且中间没点 = 不做 | 没改。存法差别：Blender 尽量保住原面的第一个角，我们留下的那一半从 a 起 |
| 并面 `joinFaces` | 内核 `bmesh_kernel_join_face_kill_edge`；溶解边走 `BM_faces_join_pair` | 对得上：两张面绕这条边同向 = 先翻后一张再并（`BM_faces_join_pair`）；内核拒的三种（共了别的边、不止一条共边、除两头外还碰着点）我们都归「两张面还碰着别的点」 | 没改。留行小的那张（Blender 留叫的人给的第一张）；`edit-mesh.ts` 里注释还写着「同向并不了」，删了 |
| 并边 `joinEdges` | 溶解点 `bm_vert_collapse_edge_and_merge` → `BM_vert_collapse_edge(…, kill_degenerate_faces = true, kill_duplicate_faces = true)` → `bmesh_kernel_join_edge_kill_vert` | **两处对不上** | **改了**：① 点在三角形上：以前拒（`inTriangle`），Blender 照溶，三角形剩两个角就删掉 → 照 Blender，`inTriangle` 这个代号去掉。② 溶掉之后某张改过的面和别的面成了同一圈点：以前不管，Blender 删掉改过的那张 → 照 Blender。删了面记一句抱怨 `joinEdges.facesGone`（点、几张剩两个角、几张重复）。存法差别没改：两头的邻居已经连着时我们留原来那条边，Blender 留挪过去的那条 |
| 焊点 `weldPoints` | `bmo_weld_verts_exec`（`remdoubles_splitface` + `remdoubles_createface`） | **一处对不上** | **改了**：环上两处焊到同一个点时，Blender 只在其中一处本来就是那个点时剪开；两处都是焊过来的、那个点本来不在这张面上 = 做不出这张面，删掉。以前我们一律剪成几圈 → 照 Blender，`goneFaces` 多一个原因 `selfTouch`。存法差别没改：Blender 把碰到的边都重新建一条（换身份），我们留原来的行；剪开时 Blender 留哪一半跟着 `BM_face_split`，我们留最长的那圈 |

## 列的值（归第 49、50 件，这次没动）

- 分边的新点、分面刀口的新点和新角：Blender 按位置混（点上的列在两头之间按比例，角上的列从原面插值）；我们离散的列取占得多的那头、刀口凭空。现在表里没有连续的列（UV 这类），第一列来时要照 Blender 写。
- 并面、并边、焊点并成一个时：Blender 大多留一边的值、只合并隐藏标记；我们照每一列的继承规则并。第 50 件已经记了「照 Blender 简化」的推荐，user 说先不动。

## 测试

- 新加 `test/freeform-mid-blender.test.ts` 四条：三角形上溶点删面、溶点后删重复面、焊到面上本来就有的点照旧剪开、焊到面上本来没有的点删面。
- 公共乱走（表上一份、内存一份对拍）照跑；类型检查、全套 444 条过、0 红。
- 现在只有测试在用这五个（刀、环切、溶解还没换到新底座上），所以这次改动没有工具的行为跟着变。

## 2026-11-28 补：并一片面（Claude Fable 5.2，上岸表第 14 件前一半）

上面那张表里并面对的是 Blender 内核最底下的 `bmesh_kernel_join_face_kill_edge`。溶解用的不是它，是上面一层的 `BM_faces_join`（`BM_faces_join_pair` = 方向不一致先翻，再叫它）：一片面的外沿连成一圈就并，片里面的边、里面的点一起去掉。差在一种常见的情形——两张面共着一串边（中间夹着只连两条边的点）：最底下那个动作拒，`BM_faces_join` 把整串和中间的点去掉。溶解点（把一个点周围一圈面并起来，并到最后一张时正是这种情形）和溶解面都要它。

改了：中层加 `joinFaceRegions` / `whyNotJoinFaceRegion`；`joinFaces` 改成它的两张面的情形（一份实现）。留行最小的那张面的行、值照继承规则并，这两样和以前一样；新圈上每个位置留的角 = 走那条外沿边的那张面在这个点上的角（Blender 抄角的值时找的那一个）。并成的和别的面同一圈点 = 留本来就在的那张（`BM_face_find_double`），说一句 `joinFaces.duplicate`。

和 Blender 不一样的一处：里面的边上还有片外的面时，Blender 不删那条边，老面和新面一起留着；我们拒（`notManifold`）。
