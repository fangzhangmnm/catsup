# 三家的网格数据结构：Blender、faber-leaf、犀牛

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of 2026-11-27（Blender 主干、faber-leaf 主干、openNURBS 8.x 分支）
> user 11-27：「我们到第2步，是说 Blender 和 Fiber Leaf 还有犀牛，它们的数据结构是什么？」
> 只记资料、不带建议。每条注明：**读了源码**（字段名照抄）/ **照记忆**（没在这次读的源码里核到）。

读的文件：
- Blender：`source/blender/bmesh/bmesh_class.hh`、`source/blender/makesdna/DNA_mesh_types.h`
- faber-leaf：`addons/builtin/leafmesh/src/{topo.ts, elem_array.ts, attrs.ts}`
- 犀牛（openNURBS，McNeel 公开的读写 .3dm 的库）：`opennurbs_mesh.h`、`opennurbs_brep.h`、`opennurbs_subd.h`

## 〇、先对词：五样东西，各家叫法不一样

| 我们说 | 是什么 | Blender 编辑态 | Blender 存盘态 | faber-leaf | 犀牛 B-rep |
|---|---|---|---|---|---|
| 点 | 一个位置 | BMVert | point / vertex | vert | vertex |
| 边 | 两个点之间 | BMEdge | edge | edge | edge（带一条三维曲线） |
| 角 | 一个点在一张面的一圈里出现一次 | **BMLoop** | corner | corner | **trim**（一条边被一个圈用一次，带一条二维曲线） |
| 圈 | 面的一条闭合边界 | 没有（带洞开关打开时才有 BMLoopList） | 没有 | **loop** | **loop** |
| 面 | | BMFace | face | face | face（带一张底层曲面） |

**最容易读错的一处**：Blender 的 loop 是「角」；faber-leaf 和犀牛的 loop 是「圈」。

## 一、Blender：两套结构，进出编辑模式时互相转

照记忆：按 Tab 进编辑模式 = 把存盘态整份转成编辑态；出来再转回去。下面两节的字段是读了源码的。

### 1.1 编辑态 BMesh（读了源码 `bmesh_class.hh`）

每个元素是一个独立的小对象，互相用指针指着：

- `BMVert { head; co[3]; no[3]; e }`：坐标、法向、随便一条连着的边。
- `BMEdge { head; v1, v2; l; v1_disk_link, v2_disk_link }`：两头的点、随便一个用着它的角；`disk_link {next, prev}` 把「同一个点上的所有边」串成一个圈（点上的边圈）。
- `BMLoop { head; v; e; f; radial_next, radial_prev; next, prev }`（角）：这个角的点、从它出发的边、属于哪张面；`next/prev` = 同一张面上的下一个、上一个角；`radial_next/prev` = 「同一条边上的所有角」串成的圈（边上的角圈）。注释：角没有 `BMFlagLayer`，和别的元素不一样。
- `BMFace { head; l_first; len; no[3]; mat_nr }`：第一个角、几条边、法向、材质号。带洞开关打开时 `l_first` 换成 `totbounds`（= 1 + 洞数）和一串圈 `loops`。
- `head`（BMHeader）：照记忆是属性数据块的指针、一个序号、几个标志位；序号在编辑过程中会过期，要用时重排。

三个圈（照记忆，Blender 文档叫 disk / radial / loop cycle）：点上的边圈、边上的角圈、面上的角圈。每个底层操作都同时改这三个圈。

非流形：边上的角圈里有几个角就挂几张面，0、1、2、3 都行（照记忆；结构上没有上限）。

### 1.2 存盘态 Mesh（读了源码 `DNA_mesh_types.h`）

一排一排的平的数组，不存指针：

- 四个数：`verts_num`、`edges_num`、`faces_num`、`corners_num`。
- `face_offset_indices`：每张面的第一个角在角数组里的位置；第 $i$ 张面的角 = 从第 $i$ 个到第 $i+1$ 个数之间那一段。注释：「Each face is a contiguous chunk of face corners」。
- 边：`".edge_verts"` 属性，每条边两个点号。注释：只有三角形、四边形的简单网格，边可以从面和 `corner_edge` 算出来。
- 角：`".corner_vert"`（这个角是哪个点）、`corner_edges`（从这个角出发的是哪条边）。
- 别的全是按四个域挂的有名字的属性：`vert_data`、`edge_data`、`face_data`、`corner_data`（`CustomData`）和 `attribute_storage`；例如 `"material_index"`。坐标的属性名照记忆叫 `"position"`。
- 谁挨着谁（点上有哪些面等）不存，照记忆是用到时算、缓存在 `MeshRuntime` 里。
- 一张面只能是一段连续的角 = 一张面只有一圈，不能带洞。

## 二、faber-leaf（读了源码；协议 MIT，见 `20261127-faber-leaf-notes.md`）

### 2.1 怎么存（`elem_array.ts`）

- 每种元素一张表，表里一列一个类型数组（「Struct-of-arrays」），元素用 32 位整数号指，不用对象指针。
- **删除只打记号**（`freemap[i] = 1`），号进空闲表重用；所以号在编辑过程中一直不变，工具、选区、撤销可以直接拿号。
- 只有 `compact()` 会挪元素、返回新旧号对照表；注释：「nothing may call it implicitly」。
- 按 512 个一页分配。

### 2.2 五张表的列（`topo.ts`）

| 表 | 列 |
|---|---|
| 点 vert | `co`（3 个 f32）、`no`（3 个 f32）、`e` |
| 边 edge | `v1`、`v2`、`c`（边上角圈的头）、`d1n` `d1p` `d2n` `d2p`（两头的点上边圈的前后） |
| 角 corner | `v`、`next`、`prev`、`e`、`l`（属于哪个圈）、`radialNext`、`radialPrev` |
| 圈 loop | `c`（第一个角）、`next`（同一张面的下一个圈）、`size`、`f`（属于哪张面） |
| 面 face | `l`（第一个圈；注释「loop 0 is the outer ring, the rest are holes」）、`listCount` |

- **存进文件的**只有：点的坐标、边的两头、角的点、角的下一个、圈的第一个角、圈的下一个、面的第一个圈，加属性层。其余（三个圈、角走哪条边、角属于哪个圈、圈属于哪张面、几个圈）都是 `rebuildDerivedTopo()` 从存的那一半重建的。
- 圈里的元素按号从小到大排（文件头「canonical ascending index order」），所以同一个网格不管经过什么操作得到，派生的那一半都一样。
- 和 BMesh 比，多了「圈」这一层：角 → 圈 → 面，走两步才到面。

### 2.3 属性层（`attrs.ts`）

- 五个域都能挂：`VERT`、`EDGE`、`CORNER`、`LOOP`、`FACE`。
- 注释两条约定：贴图坐标挂在**角**上，不挂在点上（「a seam occurs where two corners of one vertex disagree」，接缝处不用把点拆开）；选中、隐藏是普通的布尔层，不是元素上的标志位（「no code may add a sixth flag bit and quietly break undo」）。
- 注释说词汇和作者另一个项目 sculptcore 一致，层在两边之间是整列拷贝、不用转换。

## 三、犀牛：三套不同的东西

### 3.1 网格 ON_Mesh（读了源码 `opennurbs_mesh.h`）

给显示、分析、导出用的网格。

- 点：`m_V`（单精度点数组）、`m_dV`（可选的双精度一份）。
- 面：`m_F`，每张面 `ON_MeshFace { int vi[4] }`：只有三角形和四边形；三角形 = `vi[2]==vi[3]`。
- 按点挂的可选数组：法向 `m_N`、贴图坐标 `m_T`、颜色 `m_C`、隐藏 `m_H`、曲率 `m_K`；面法向 `m_FN`。
- **n 边形是叠在上面的一层**：`m_Ngon` 一串 `ON_MeshNgon { m_Vcount; m_Fcount; m_vi; m_fi }` = 外沿的点号 + 由哪几张三角形、四边形拼成；`m_NgonMap` = 每张小面属于哪个 n 边形。
- `ON_MeshNgon::Orientation(…, bool bPermitHoles)`：参数注释「true if the ngon is permitted to have interior holes」，返回值注释里也提到 n 边形「may … have holes」。n 边形怎么存洞（`m_vi` 只有一串点），这次没读到。
- 拓扑另算：`ON_MeshTopology` 里有 `m_topv`、`m_tope`、`m_topf`（点、边、面的拓扑表）。照记忆：用到时才建；位置相同的点在这里并成一个拓扑点。

### 3.2 边界表示 ON_Brep（读了源码 `opennurbs_brep.h`）

犀牛建模的主体（NURBS 曲面拼成的模型）。所有元素放在数组里，用整数号互相指：

- 几何：`m_S`（曲面）、`m_C3`（边用的三维曲线）、`m_C2`（剪裁用的二维曲线，画在曲面的参数域里）。
- 拓扑：`m_V`、`m_E`、`m_T`、`m_L`、`m_F`。
- 点 `ON_BrepVertex`：`m_ei`（连着的边号）、`m_tolerance`。
- 边 `ON_BrepEdge`：`m_c3i`（哪条三维曲线）、`m_vi[2]`、`m_ti`（**用着这条边的所有 trim，一串**）、`m_tolerance`。
- trim `ON_BrepTrim`（角）：`m_c2i`（哪条二维曲线）、`m_ei`（哪条边）、`m_vi[2]`、`m_bRev3d`（和边的方向反不反）、`m_type`、`m_iso`、`m_li`（属于哪个圈）、`m_tolerance[2]`。
  - `m_type`：`boundary`（这条边只有它一个 trim）、`mated`（边上还有别的 trim）、`seam`（同一张面的接缝，比如圆柱展开的那条线）、`singular`（曲面退化成一个点的那一侧，比如球的极点，没有边）、`crvonsrf`、`ptonsrf`、`slit`（注释「reserved for future use」）。
- 圈 `ON_BrepLoop`：`m_ti`（按顺序的 trim 号）、`m_type`、`m_fi`（属于哪张面）。`m_type`：`outer`、`inner`、`slit`（注释「used internally during splitting operations」）、`crvonsrf`、`ptonsrf`。
- 面 `ON_BrepFace`：`m_li`（圈号，注释「outer loop is m_li[0]」）、`m_si`（哪张曲面）、`m_bRev`（朝向反不反）、材质通道、`m_face_uuid`（每张面一个 GUID）、包围盒、参数域。
- 面里的洞 = `inner` 型的圈。

### 3.3 细分曲面 ON_SubD（读了源码 `opennurbs_subd.h`）

犀牛 7 起的细分建模。元素是指针连着的对象：

- 点 `ON_SubDVertex`：`m_vertex_tag`、`m_edge_count`、`m_face_count`（各自带容量）、`m_P[3]`（双精度位置）。
- 边 `ON_SubDEdge`：`m_edge_tag`、`m_face_count`、`m_face2[2]`（**前两张面直接存在边里**）、`m_facex`（多出来的面放另一块）、`m_sharpness`。
- 面 `ON_SubDFace`：`m_edge_count`、`m_edge4[4]`（**前四条边直接存在面里**）、`m_edgex`（多出来的放另一块）、贴图打包用的 `m_pack_id` 等、`m_level_zero_face_id`。
- 「常见的个数直接放进对象、多的另放」：边多数挂两张面、面多数是四边形。结构上一条边可以挂多于两张面。
- 文件里出现「hole」的地方只在补边上的破口的选项（`PatchStyle`），没看到面里带洞。

## 四、几样并排看（只摆事实）

| | Blender 编辑态 | Blender 存盘态 | faber-leaf | 犀牛网格 | 犀牛 B-rep | 犀牛细分 |
|---|---|---|---|---|---|---|
| 怎么连 | 指针 | 平的数组 | 整数号 + 类型数组 | 整数号 | 整数号 | 指针 |
| 面里有洞 | 没有（开关关着） | 没有 | 有（一张面几个圈） | n 边形有个「允许洞」参数，存法没读到 | 有（inner 圈） | 没看到 |
| n 边形 | 有 | 有 | 有 | 叠在三角形、四边形上的一层 | 面是曲面 + 剪裁线 | 有（多于四条边另放） |
| 一条边挂多张面 | 可以 | 可以 | 可以 | 拓扑表另算 | 可以（`m_ti` 一串） | 可以（`m_facex`） |
| 存什么、算什么 | 全存，每步一起改 | 只存点、边、面的角；挨着谁现算 | 明着分两半，另一半整套重建 | 存点和面，拓扑另算 | 全存 | 全存 |
| 删除 | 照记忆：内存池回收，序号会过期 | 照记忆：数组重排 | 打记号，号不变，`compact()` 才挪 | 没查 | 照记忆：打记号，`Compact()` 才挪 | 没查 |
| 贴图坐标挂在 | 角 | 角 | 角 | 点 | 曲面的参数域 | 面的打包区 |

## 五、协议（只记事实）

- faber-leaf：MIT。
- openNURBS：GitHub 标的是「Other」；协议文本开头「Copyright (c) 1993-2018 Robert McNeel & Associates. All Rights Reserved.」，接着是免责条款。这次只读了头文件当资料。
- Blender：GPL（照记忆）。

## 六、半边、半面，和上面几家的关系（user 11-27 问：「为什么没有半面和半边，blender是怎么做的」）

- **半边**（half-edge；照记忆，CGAL、OpenMesh 用的）：一条边拆成方向相反的两半，两侧的面各拿一半。每个半边记：出发的点、对面那一半（twin）、同一张面上的下一个和上一个、属于哪张面；点记一条从它出发的半边，面记一条半边。「对面那一半」只有一个 → 一条边最多两张面；绕一个点转一圈靠「对面 → 下一个」走，两把扇子只在一个点上相碰时只走得到一把。
- **Blender 的角（BMLoop）= 半边改了两处**（读了源码注释：`radial_next` 的说明「a circular list … Every loop in this radial list has the same value for #BMLoop.e」）：
  - 「对面那一半」换成边上的角圈，几个角就几张面；
  - 「绕点走」换成直接存的点上的边圈（边里的 `disk_link`）。
  - 「同一张面上的下一个、上一个」= 半边原来就有的那个。
- faber-leaf 的角同样（`radialNext`、`radialPrev`，边上的 `d1n` 等）。
- **半面**（half-face）：一张面拆成两侧，每侧一个元素。用在要管面两侧空间的结构里：体网格（照记忆，OpenVolumeMesh，四面体、六面体的格子），Weiler 的 radial edge（每张面两个 face-use，连带 loop-use、edge-use 都成对）。
- UberTopo 评述（读了原文 `08-critique-and-recommendation.md` 第一节）：把 radial edge 的「两侧各存一整套 use」列为不要学的：「~2× memory for information a side **bit** encodes (Lee & Lee)」，换成「One coedge per face-edge incidence + side bit; `region[2]` on the face」；他们的推荐里「Each face has **two sides**, each naming a region」，边上的角圈「angularly ordered」（按绕边的角度排）。他们要管房间、声学的空间，所以要记每侧是哪个空间。
- 上面几家（Blender、faber-leaf、犀牛）都没有半面：面只有一份，正反靠法向定；两侧各存不同的值（比如硬表面的正反两面材质）是挂在面上的属性。
- 同一节里 UberTopo 还列了：「Pointer-based edit structure separate from the storage/eval structure | Blender BMesh vs. Mesh | Conversion becomes the bottleneck | One columnar layout with frozen/editable *modes*」。user 11-27 定了编辑、不编辑时整份转换（总账 1.876），这条是反方资料。faber-leaf 本身是一套列：存盘的那一半就是编辑时那几列的一部分，打开时重建另一半。

## 七、BMesh 每种小对象几个字段、多大（user 11-27 1.911「先看看每个对象都有几个字段」；事实 = `bmesh_class.hh` 原文，大小 = 照原字段写 C 结构、gcc x86-64 实算）

共用的头 `BMHeader`（16 字节）：`data`（指向这个元素的属性块，所有属性层挤在一块里）、`index`（序号，注释：会过期，要看 `elem_index_dirty`）、`htype`（是点 / 边 / 角 / 面）、`hflag`（8 个位：选中、藏、接缝、平滑、两个工具临时标记、贴图编辑里选中、内部标记）、`api_flag`（内部用）。

| 对象 | 字段（头之外） | 字节 | 带工具标记 |
|---|---|---|---|
| 点 `BMVert` | `co[3]` 位置、`no[3]` 法向、`e` 随便一条连着的边 | 48 | 56 |
| 边 `BMEdge` | `v1` `v2` 两头、`l` 随便一个用它的角、`v1_disk_link` `v2_disk_link`（各 next / prev）= 绕两头的边圈 | 72 | 80 |
| 角 `BMLoop` | `v` 点、`e` 出发的边、`f` 面、`radial_next` `radial_prev` 绕边的角圈、`next` `prev` 面上的下一个 / 上一个 | 72 | 没有 |
| 面 `BMFace` | `l_first` 第一个角、`len` 几条边、`no[3]` 法向、`mat_nr` 材质号 | 48 | 56 |

工具标记 = 每个点 / 边 / 面多一个指针 `oflags`（`BMVert_OFlag` 等），编辑模式建 BMesh 时开着（`EDBM_mesh_make_from_mesh` 里 `use_toolflags = true`）。

量级（推理，按封闭四边形网格：边 ≈ 2 × 点、面 ≈ 点、角 ≈ 4 × 点）：BMesh 每个点摊下来约 48 + 2×72 + 4×72 + 48 = 528 字节（带工具标记再加 32），还不算属性块；Blender 存盘态 Mesh（位置 12、边 2×8、角两列 4×8、面偏移 4）约 64 字节。差八倍上下。

哪些是真相、哪些算得出来（推理；依据 = Blender 开发者文档「the core "first principle" data … from maps like "which face is this corner a part of?" that can always be recreated」，和存盘态 Mesh 只存的那几列对照）：

| 对象 | 真相 | 算得出来 |
|---|---|---|
| 点 | 位置、属性块 | 法向、`e`（边圈的头） |
| 边 | 两头 | `l`、两头的边圈 |
| 角 | 点、`next`（面上的先后） | `e`（由自己的点和下一个的点定）、`f`、`prev`、绕边的角圈 |
| 面 | 第一个角、材质号 | 边数、法向 |

`hflag` 里的选中、藏、接缝、平滑是人做的状态（真相），两个工具临时标记和内部标记不是。

## 八、例：三维十字架在 BMesh 里怎么存（user 11-27 1.912，贴了截图；统筹讲的，结构照 `bmesh_class.hh`，没跑）

形状：中心 O，±X、±Y、±Z 六个点；三个互相垂直的方片各切 4 个三角形 (O, a, b)。7 点、18 边（6 根辐条 O–轴点 + 12 条外沿）、12 面、36 角；点 − 边 + 面 = 1。

- 病态：每根辐条挂 4 张面（两片方片各两张）= 非流形边；O 周围 12 张面围不成一把扇子 = 非流形点；外沿 12 条各挂 1 张 = 开口。
- 点 O：`e` 指一根辐条；绕 O 的边圈 = 6 根辐条（只管有哪些，不管扇子）。
- 辐条 O–+Z：`l` 指一个角；绕边的角圈 = 4 个角（来自 4 张三角形），源码注释没说按角度排（UberTopo 把「按角度排」列为自己的改进）。外沿边的角圈只有 1 个、指自己。
- 每张三角形：`l_first` + 3 个角串成一圈，角记点、出发的边、所属的面。
- 大小：7×48 + 18×72 + 36×72 + 12×48 = 4800 字节。半边结构接不住（「对面那一半」只有一个）。
- 存盘态 Mesh：位置 7、边两头 18 对、面偏移 [0,3,…,36]、角的点 36、角的边 36；谁挂在辐条上不存，用时现算。

真相和反查（事实）：BMesh 两样都存、每个操作当场一起改，不分家；存盘态 Mesh 只存真相，反查用时现算、缓存、改了作废（开发者文档「Lazily Caches」：包围盒、点法向、面法向、开口边；「maps like "which face is this corner a part of?" that can always be recreated from the basic data」）。

## 九、BMesh 里谁有顺序；每种图元和拓扑有关的字段（user 11-27 1.913；事实 = 读了源码）

### 9.1 顺序

- **有顺序的只有面上的角**（`next` / `prev`，绕向定朝向）。
- **绕点的边圈不排**：`bmesh_structure.cc` 第 139 行 `bmesh_disk_edge_append`——新边插在 `v->e` 的前一个（圈的「末尾」），按加进来的先后。
- **绕边的角圈不排**：第 377 行 `bmesh_radial_loop_append`——新角插在 `e->l` 后面、再把 `e->l` 改成它，按加进来的先后。
- **流形也一样不排**：流形边的角圈只有两个；流形点要按扇子的先后走，靠角来走——`bmesh_query.cc` 第 473 行 `BM_vert_step_fan_loop`：从点上的一个角出发，跨过它的下一条边（`l->e` 或 `l->prev->e`），**只有那条边是流形（`BM_edge_is_manifold`）才继续**，交回那条边上的另一个角；碰到不是流形的边就停。

### 9.2 每种图元和拓扑有关的字段

存盘态 Mesh（`DNA_mesh_types.h`，属性名照注释）：

| 图元 | 和拓扑有关的 | 个数 |
|---|---|---|
| 点 | 没有（位置是几何） | 0 |
| 边 | `.edge_verts`（两个点号） | 1（宽 2） |
| 角 | `.corner_vert`（哪个点）、`.corner_edge`（出发的边） | 2 |
| 面 | `face_offset_indices`（第一个角在哪；不是属性，单独一排） | 1 |

开发者文档：边和 `corner_edge` 是「tautological relationship」——边要显式存才写得下没有面的边，但两者「must match」。

编辑态 BMesh（`bmesh_class.hh`）：

| 图元 | 和拓扑有关的 | 个数 | 真相 / 算得出来（推理，同第七节） |
|---|---|---|---|
| 点 | `e` | 1 | 算得出来 |
| 边 | `v1` `v2`；`l`；`v1_disk_link.next/prev`、`v2_disk_link.next/prev` | 7 | 两头 = 真相；其余 5 个算得出来 |
| 角 | `v`；`e`；`f`；`radial_next` `radial_prev`；`next` `prev` | 7 | `v`、`next` = 真相；其余 5 个算得出来 |
| 面 | `l_first`；`len` | 2 | `l_first` = 真相；`len` 算得出来 |

合计：存盘态 4 排，编辑态 17 个字段（其中真相 5 个：边的两头、角的点、角的下一个、面的第一个角）。

## 十、把 BMesh 机械地改成「一列列数组 + 编号」会是什么样（user 11-27 1.916 问；统筹的推理，没写代码）

user 的提法：「把编辑态的对象从array of dict变成dict of array，然后指针变成index」。大体照搬得过来（faber-leaf 和第 62 刀走的就是这条路）；照不过来的四处：

1. **头那 16 字节拆散**：`index` 就是行号本身，没有「过期」一说；`htype` 变成「在哪张表」；`data`（每个元素一块属性）拆成每个属性一列；`hflag` 里人做的状态（选中、藏、接缝、平滑）各变成一列布尔，工具临时标记和 `api_flag`、`oflags` 不进表、归操作自己的草稿。
2. **面要带洞**（1.871）：Blender 默认的 BMesh 一张面只有一圈，要照它注释掉的那版（`USE_BMESH_HOLES`：面上 `totbounds` + 一串圈，`BMLoopList { next, prev, first, last }`），多一张「圈」表。
3. **两个圈的顺序不能照搬**：Blender 按加进来的先后串；我们有不变量「快同步的结果 = 慢同步的结果」（不变量页第 98 行），要一个只看数据的顺序（比如按编号从小到大，等 user 定，见总账 1.914）。连带「随便一条边 / 随便一个角」要定成「圈的头 = 编号最小的那个」。
4. **空指针、悬空指针**：空指针 = 行号列空着（元婴要求行号列是可以空着的那种）；指着删掉的元素 = 指着死行，元婴的行号规矩在落定时拦下。删掉留空号（1.911 拍允许空号），对应内存池回收。

照搬出来的列（「真相」= 存盘写的，「派生」= derivedEditTime，进编辑时建、编辑时维护、出编辑扔掉；推理，同第七、九节）：

| 表 | 真相 | 派生 |
|---|---|---|
| 点 | 位置；选中、藏 | 绕点的边圈的头 |
| 边 | 两头（宽 2）；选中、藏、接缝、平滑 | 绕边的角圈的头；绕两头的边圈前后（宽 2 × 2） |
| 角 | 哪个点；面上的下一个；（贴图坐标等属性） | 出发的边；属于哪一圈；面上的上一个；绕边的前后 |
| 圈（新） | 第一个角；同一张面的下一圈 | 属于哪张面；几个角 |
| 面 | 第一圈；材质号；选中、藏 | 几圈；法向 |
