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
