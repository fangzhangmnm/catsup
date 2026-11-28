# 第 65 刀施工单：底层动作严格照 Blender

> created 2026-11-27 by Claude Fable 5.2（三维统筹 2 号）。as-of 分支 foundation-1 的 b744af59。
> 施工 = catsup小弟二号（Claude Opus 5.5）。user 11-27 夜（总账 1.934）：「65 给45分钟」。
> user 1.920：「底层动作照 Blender 补齐。严格按照blender做，然后上面的东西都调用底层的」。
> 写之前读过的：Blender 的 `bmesh_core.hh` 里每个底层函数的说明、`bmesh_core.cc` 里拆边的函数体和拆点的注释；我们的 `src/freeform/kernel/base.ts`、`edit-mesh.ts` 的接口、`edit-mesh-on-asset.ts` 的原子清单；第 62 刀定义稿第十节「加二」。

## 规矩

和第 63、64 刀一样（`20261127-knife63-64-workorder.md`「两刀共同的」）：45 分钟到点停在哪报哪；这一页没写的设计问题停下来问；只提交自己的文件，`lib/` 的改动单独提交（这一刀不该碰 `lib/`）；只跑类型检查和常驻三样，另加下面点名的原子测试；不量性能；不推、不升版本号。施工记录写在这一页最后。

## 照下面的先后做，每一段做完都是能留下的状态

### ① 「加二」：底座的原子把边明着收

照 `../20261127-mesh-adjacency-in-table-definition.md` 第十节「加二」原样做：建面、换圈时把边一起交进去（底座不找、不等）；挪边的一头只改这一头和两头的边圈；底座新加「点并进点」`splicePoints`、「边并进边」`spliceEdges`；「等边的角」「暂时重了的边」两张单子和 `leftover` 拿掉；焊点改成这两个动作拼。内存里那一份底座照新签名跟着改。

那一节里只有一句作废：「给上层的接口 `EditMesh` 一个字不变」——见 ②、③。

### ② 「直接给面换一圈」不给上层

`EditMesh.setRing` 从上层接口拿掉；原子清单里「设环」去掉。底座的 `setRing` 留着，只给中层自己用。`test/freeform-atoms.test.ts` 里叫它的两处：改成用别的原子拼出同样的情形，拼不出来就删掉那个情形，报一句。

### ③ 上层接口加两个原子：拆边、拆点

名字是统筹定的，user 可以改。

**拆边 `separateEdges(cuts: { edge, corner }[])`** ← Blender 的 `bmesh_kernel_edge_separate(bm, e, l_sep, copy_select)`

- 前提：这条边上至少两个角（Blender 的 `bm_edge_supports_separate`）；`corner` 在这条边的角圈里。不满足 = 抛，抛之前一格不写。
- 做什么：新建一行边，两头和老边一样；把 `corner` 从老边的角圈摘下，挂到新边上。做完新边的角圈里只有它一个，别的角还在老边上。（Blender 的函数体就是这几步，末尾两句断言：老边的角少了一个、新边正好一个。）
- 新边的值：照老边抄，选中也抄。
- 交回：新边的行号，照 `cuts` 的先后。
- 做完之后同一对点上有两行边。这是一条命令中间允许的状态；叫它的操作要接着拆点（或者别的动作）让两行边的两头不再一样。命令返回时还有一对点两行边 = 开发时对账红。

**拆点 `separatePoints(points: number[])`** ← Blender 的 `bmesh_kernel_vert_separate(bm, v, r_vout, r_vout_len, copy_select)`

- 做什么：把这个点上的边分成几把扇子（两条边在同一把里 = 有一张面在这个点上的角同时用到它们，照这个连下去）。只有一把 = 什么都不做。多于一把：最后一把留在原来的点上，其余每一把新建一个点，位置和值照原来的点抄；这一把的边的那一头、这一把的角的点改到新点上。
- 没有面的边分到哪一把：照 Blender 这个函数的实现办。施工的自己读 `source/blender/bmesh/intern/bmesh_core.cc` 里这个函数，照着做，在施工记录里写一句它是怎么分的。（统筹只读到「顺着边和面一把一把地填」这一层，没读到这一处。）
- 交回：每个输入的点一串行号——原来的点在前，新建的点跟着。

两个原子的新行，来历和继承照现成的「拷贝」那一类带，不加新规则。内存里那一份底座也加上这两个。

**原子测试**（加进 `test/freeform-atoms.test.ts`，一个原子两三个情形就够）：
- 拆边：两张面共一条边 → 拆出来两行边各挂一个角；只有一个角的边 → 抛。
- 拆点：两把扇子只在一个点上碰着（蝴蝶结）→ 变成两个点，各带一把；只有一把扇子的点 → 什么都不变。
- 拆边之后接着拆两头的点：两张面沿这条边分开，命令返回时对账不红。

### ④ 这一刀不做，记进欠账

Blender 最底层还有这两样我们没有：`bmesh_kernel_unglue_region_make_vert`（把一张面从一个点上剥下来，加两个变体）、`BM_faces_join`（一次并一片面）。等有工具要用时再加。

## 对照表：Blender 最底层 ↔ 我们上层接口的原子

| Blender | 我们 |
|---|---|
| `BM_vert_create` | `addPoints`、`copyPoints` |
| `BM_edge_create` | `addEdges` |
| `BM_face_create`（点和边一起交）/ `BM_face_create_verts`（只交点、缺的边补上） | 底座的 `addFaces`（① 之后边一起交）/ `buildFaces` |
| `BM_face_kill`、`BM_edge_kill`、`BM_vert_kill` | `deleteFaces`、`deleteEdges`、`deletePoints` |
| `bmesh_kernel_split_edge_make_vert` | `splitEdges` |
| `bmesh_kernel_join_edge_kill_vert` | `joinEdges` |
| `bmesh_kernel_split_face_make_edge` | `splitFaces` |
| `bmesh_kernel_join_face_kill_edge` | `joinFaces` |
| `BM_vert_splice`、`BM_edge_splice`；塌边 `bmesh_kernel_join_vert_kill_edge` | 底座的 `splicePoints`、`spliceEdges`（①）；上层 `weldPoints` |
| `bmesh_kernel_loop_reverse` | `flipFaces` |
| `bmesh_kernel_edge_separate` | 新：`separateEdges` |
| `bmesh_kernel_vert_separate` | 新：`separatePoints` |
| `bmesh_kernel_unglue_region_make_vert`、`BM_faces_join` | 没有（④） |
| 没有对应的 | `movePoints`（只挪位置）、`dropUnused`（清没人用的点和边）；`setRing` 这一刀从上层拿掉 |

做的时候看到我们的原子和 Blender 对应的那个行为不一样的地方（比如删边时连不连着的面一起删）：**只报不改**，列在施工记录里。

## 验收（报这几个数）

| 项 | 要的 |
|---|---|
| 类型检查、常驻三样、原子测试 | 绿 |
| ① | 做完没有；两张单子和 `leftover` 删了没有 |
| `src/freeform/ops/` 的改动 | 应该是零 |
| ② | `EditMesh.setRing` 拿掉了；测试改了几处、删了几个情形 |
| ③ | 两个原子各做完没有；拆点对没有面的边照 Blender 是怎么分的（一句） |
| 和 Blender 行为不一样、这一刀没动的 | 列出来 |
| 有没有碰 `lib/` | 没有（碰了 = 说明） |

## 施工记录

（施工的写在这下面。）

### 第 65 刀（catsup小弟二号，Claude Opus 5.5，2026-11-27 夜，约 21:15–21:35）

提交：① `61254a5e`；② `50618f1a`；③ `46c0ebcf`。三段各自是能留下的状态（每段提交前都跑过下面那几份）。

| 项 | 结果 |
|---|---|
| 类型检查、常驻三样、原子测试 | 绿。跑的是：document-walk、freeform-walk（公共乱走，后者也走内存那份底座）；catsup-file-save、document-reopen（存了再开）；redline-guard（红线）；freeform-atoms（原子）；另外跑了 adversarial-scene、tool-base、workpiece-view-imports-guard |
| ① | 做完。底座的 `addFaces` / `setRing` 收边（查活着、两头对，不对就抛；不找、不等）；`setEdgeEnd` 只动边圈；新加 `splicePoints`、`spliceEdges`（两份底座都有）。「等边的角」「暂时重了的边」两张单子、`leftover`、登记命令那一层的那一问、原子测试里照着问的 9 行都删了 |
| `src/freeform/ops/` 的改动 | 零（`git diff 61254a5e~1 HEAD -- src/freeform/ops lib` 是空的） |
| ② | `EditMesh.setRing` 拿掉了，原子清单去掉「设环」。测试：删了 1 个情形（随机原子里的 setRing：换成拷贝 / 插一个别的点 / 去掉一个点、面的行不变——别的原子拼不出「面的行和角的行都不变」的同一件事），挑原子的名单里它的两份一起去掉；改了 0 处 |
| ③ | 两个都做完了（上层、中层、两份底座）。没有面的边：Blender 填扇子时只顺着「边上的角 → 同一张面在这个点上的另一条边」走（`if (e->l)`），没有面的边推不出邻居，自己成一把；每一轮从点的边圈头 `v->e` 重新起头，最后一把留在原来的点上，别的每把一个新点。我们照做：没有面的边自己一把，最后一把留下 |
| 有没有碰 `lib/` | 没有 |

怎么分的（施工单没写死、我这么做了，统筹看要不要改）：
- 扇子在中层算一次，两份底座共用；底座只加最底下那一步：`separateEdge(e, c)`（新边、把角摘过去）和 `separatePoint(p, edges, corners)`（把交进来的那一把挪到新点）。另外两份底座都加了两个读口 `cornerEdge` / `edgeCorners`（一对点两行边时按点对找会找错）；内存那份因此开始记「角挂在哪条边上」。中层的 `cornerEdge` 改成问底座。
- 新行照「拷贝」那一类：新边照老边抄全部列（选中跟着抄），新点照原来的点抄、并记成它的拷贝（这一条命令里后面的原子照拷贝推）。
- 随机原子里「拆边」那个情形接着拆两头的点；还分不开（一对点还两行边，比如方块上的边，两头各自还是一把扇子）就删掉挂在新边上的那张面和新边，命令返回时不留两行边。
- 点名的三种情形写成一条只在测试里登记的命令 `atomscript.run`，文档开着开发检查；命令返回时名单 `derivedEditTime:definitions` 那一行对得上。

和 Blender 行为不一样、这一刀没动的：
1. 点并进点：Blender 的 `BM_vert_splice` 当场删掉 v_src；我们把 `from` 留给叫的人删（照定义稿）。Blender 只断言两点不共面；我们是两点之间有边就抛。
2. 拆点从哪一把起头：Blender 每轮从边圈头 `v->e` 起（跟边圈的连接先后有关）；我们从「点上还没走过的边里行号最小的」起。所以有好几把时，哪一把留在原来的点上可能和 Blender 不一样。
3. 拆点、拆边的选中：Blender 有 `copy_select` 开关；我们总是照抄（拷贝那一类本来就抄全部列）。
4. 删边：Blender 的 `BM_edge_kill` 连着走它的面一起删；我们是有面走它就拒（同一对点上还有另一行边时除外）。
5. 前提不满足：Blender 那几处是断言（`BLI_assert`）；我们抛，抛之前一格不写。

顺带看到的（不在这一刀，记一笔）：
- 一条命令当中一对点暂时两行边时，按点对找的几处照旧按点对：上层的 `cornersAcross`、`facesOnPair`、`edgeRowsOfPair`，中层换圈默认取这对点上的第一行边。拆完边、还没拆点的那一小段里，再叫换圈的原子，角可能挂到另一行上；现在没有操作这么叫。
- ④ 照施工单记进欠账：`bmesh_kernel_unglue_region_make_vert`（把一张面从一个点上剥下来）、`BM_faces_join`（一次并一片面）都没做。

## 补：删边、删点照 Blender（user 11-28，总账 1.946：「照着blender改」；统筹给 10 分钟，排在第 66 刀做完之后）

> **2026-11-28 更正（Claude Fable 5.2）：下面「两份底座、中层一起改」的改法被 `20261128-delete-like-blender-design.md` 取代——只改中层，底座不动；删除操作往下清理的范围也在那一页（user 总账 1.949–1.951）。照那一页做。**

你在这一刀报的「和 Blender 不一样」第 4 条，user 定了照 Blender 改。Blender 的三个函数（`bmesh_core.cc`）：

- `BM_face_kill`：只删这张面（和它的角）；边和点留着。
- `BM_edge_kill`：先把走这条边的面一张一张删掉，再删边。
- `BM_vert_kill`：先把这个点上的边一条一条照上面那样删掉，再删点。

我们的 `deleteFaces` 不变；`deleteEdges` 改成先删走它的面、再删边（不再「有面走它就拒」）；`deletePoints` 改成先删它上面的边（连边上的面）、再删点（不再「还有人用就拒」）。两份底座、中层一起改。

上层的操作里原来靠「拒」挡着的地方（比如怕误删面）：列出来，各自现在会多删什么，**只报不改**；测试里断言「拒」的改成断言新的行为。验收：类型检查、常驻三样、原子测试绿；报改了几处、上层哪些操作的行为变了。

