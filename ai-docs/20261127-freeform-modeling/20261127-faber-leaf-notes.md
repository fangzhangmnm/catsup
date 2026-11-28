# faber-leaf：参考笔记

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of faber-leaf 主干 2026-11-27（网格核心 `topo.ts` 最后一次提交 2026-08-30）
> user 11-27：「那它这个 Fiber Leaf 我们到时候可以多参考参考。它是开源的吗？你看一下它的协议是不是一个比较合法的协议」「他自己也在用 AI 写，无所谓，反正就是 Fiber Leaf 我们多参考一下」

## 是什么

- GitHub：`joeedh/faber-leaf`，自述「A 3D digital content creation app with webgpu」，TypeScript。作者 Joseph Eagar（joeedh），BMesh 重构的牵头人之一（他 2020 年在 bf-committers 邮件列表说和 Geoffrey Bantle 一起牵头，核心 API 是 Bantle 写的；只看了搜索摘要）。（11-27 更正：原来写的「BMesh 原作者」说重了。）
- 仓库 2019-07-12 建；网格部分在 `addons/builtin/leafmesh/src/`，核心 `topo.ts`（1408 行）是 2026-08-16 到 08-30 写的（5 次提交）。
- 他 2020 年在 Blender 论坛说「I've since implemented holes in faces in other 3D modelling projects of mine」——指的是不是这个仓库的早期版本，确定不了。

## 协议

- **MIT**（`LICENSE.txt`：「Copyright (c) 2022 Joseph Eagar」）。最宽松的一类：可以读、参考、照搬代码，条件是保留他的版权声明和许可文本。
- 三维仓自己也是 MIT（`LICENSE`：「Copyright (c) 2026 fangzhangmnm」）。
- 对照：同一作者的 UberTopo 没有协议文件 = 保留全部权利，只能读和参考思路，不能照搬代码。

## `leafmesh/src/` 里的文件

`api.ts`、`attrs.ts`（属性层）、`bevel.ts`、`cdt2d.ts`（二维约束三角化）、`draw.ts`、`draw_buffers.ts`、`elem_array.ts`（元素表）、`leafmesh.ts`、`modeling.ts`、`modeling_ops.ts`、`obj.ts`、`obj_read.ts`、`overlay*.ts`、`pick*.ts`、`primitives.ts`、`select_*.ts`、`serialize.ts`、`subdivide.ts`、`toolmode.ts`、`topo.ts`、`transform_geom.ts` 等。

## `topo.ts` 文件头说的（读了源码，原话摘录 + 中文）

- 「The element model is sculptcore's, not BREP's. Five domains — vert, edge, corner, loop, face.」五种元素：点、边、角、圈、面。角 = 一个点在一个圈里出现一次（B-rep 叫 Loop 的那个）；圈 = 面的一条闭合边界。
- 「A face owns a list of loops, so **faces have holes** at the storage level. That support is not a decoration bolted on later; every op below is written knowing a face may have more than one ring.」
- **存进文件的（authoritative）**：`v.co`（点的坐标）、`e.v1/v2`（边的两头）、`c.v`（角的点）、`c.next`（下一个角）、`l.c`（圈的第一个角）、`l.next`（下一个圈）、`f.l`（面的第一个圈），加属性层。
- **现算的（derived）**：点上的边圈（disk）、边上的角圈（radial）、`c.e`（角走的边）、`c.prev`、`c.l`（角属于哪个圈）、`l.size`、`l.f`（圈属于哪张面）、`f.listCount`；`rebuildDerivedTopo()` 从存的那一半全部重建。
- 「Cycles are kept in **canonical ascending index order**」：点上的边按边号排、边上的角按角号排，头是最小的；所以在健康的网格上 `rebuildDerivedTopo()` 真的什么都不改，连法和操作的先后无关。插入是 O(度数)。
- 「Non-manifold is legal. A radial cycle is a list, not a pair; an edge may carry zero, one, two, or many faces, and no op below assumes otherwise.」
- 方向：外圈绕面法向逆时针，每个洞顺时针；面法向 = 外圈的 Newell 法向，所以外圈天然逆时针、不重排；建面时可能重排洞的角；`fixWinding()` 给别处建的面补上这条规矩。
- 「This class is the geometry core only」：外面包它的数据块、画、拾取都在别处；这个文件不 import `scripts/`。

## `topo.ts` 里看到的操作（读了源码的片段）

- 第 461 行：一条边上的面数「0 wire, 1 boundary, 2 manifold, more legal」。
- 第 563–564 行：建面时洞的圈按需要倒过来，变成绕面法向顺时针。
- 第 611 行「Add a hole to an existing face」；第 639 行「Remove a hole. The outer ring cannot be removed — kill the face instead.」
- 第 737–781 行（并面去边）：共用的边可以在一张面的洞圈上——那就把洞和另一张面的外圈合起来，「which is how a face beside a hole is dissolved into it」；两边都是洞圈时不做。
- 第 874、886 行：Newell 法向，退化时用 +Z。
- 第 1128 行：建面前检查输入的圈、给洞排方向，坏输入返回 null。

## 和我们的对照（只记事实）

- 第 62 刀（11-27 喊停）在做的「真相的列 + 运行时的列、打开时从头建」和 faber-leaf 的「authoritative / derived + rebuildDerivedTopo」是同一类做法；第 62 刀「加一」把「角属于哪张面」从真相里拿掉，faber-leaf 里 `l.f`、`c.l` 也是现算的。
- 数据结构的细节对照见 `20261127-data-structures-three-systems.md`。

## 成熟度（user 11-27 1.897 问；事实 = GitHub 接口 2026-11-27 查的）

- 星 3、分叉 0、关注 0；没有发布过版本。最后一次推送 2026-10-16。
- 提交的人：joeedh 1194 次；一个叫 `claude` 的账号 4 次；dependabot 1 次。
- 问题单：全部 36 条都是合并请求（dependabot 23、作者 13），没有外人报过问题。没人报 ≠ 没毛病：没有外面的用户在用。
- 网格部分（`addons/builtin/leafmesh`）：26 次提交，2026-08-16 到 2026-09-12，四个星期；核心 `topo.ts` 是其中头两周写的。仓里有 `CLAUDE.md`（作者用 AI 写）。
- 测试：`tests/unit/leafmesh/` 18 个文件 + 1 个集成测试；`topo.test.ts` 32 条、`holes.test.ts` 10 条、`modeling.test.ts` 20 条、`cdt2d.test.ts` 10 条。
- 它自己写明的限制：约束三角化不加辅助点（点正好压在约束边上就放弃、退回扇形并记下）、内层扫描是平方的、判圆不是精确算术；一圈不许走同一个点两次。

对照：Blender 的 BMesh 2012 年合进主线（2.63），十几年、大量用户在用；面里有洞没做。

## 作者背景（user 11-27 1.898 问「够硬吗」；事实 + 出处）

- GitHub `joeedh`：名字 Joe Eagar，加州 Cameron Park；账号 2013 年起；公开仓 173 个，关注者 29；博客 thegraphicsblog.com。2026-11 这一个月推过的仓很多（UberTopo、coredcc、litestl、implicit-explorer、path.ux、visualnovel 等），基本都是 0 星。（GitHub 接口，2026-11-27）
- BMesh：2012 年合进 Blender 2.63。他 2020 年说自己和 Geoffrey Bantle 一起牵头 BMesh 重构、核心 API 是 Bantle 写的（bf-committers 2020-10「Sculpt Work」，只看了搜索摘要，网页被 Cloudflare 拦）。2020 年 devtalk 原话（读了原文）：「Ten years ago when the mesh system was rewritten there were exactly two of us working on it」「I've since implemented holes in faces in other 3D modelling projects of mine」。
- 雕刻：Blender Sculpt / Paint 模块成员，做过雕刻顶点色、sculpt-dev 分支的一批功能、动态拓扑；拿过 18 个月的开发资助（wiki 上有他 2022、2023 年的周报，只看了搜索摘要）。
- 2023-07-20 Blender 创始人 Ton Roosendaal 在 blenderartists 论坛（读了原文）：「For personal reasons, Joe Eagar, one of the Sculpt/Paint module team members, was asked to step aside. His development grant (which lasted 18 months) will be ended by the end of July as well. From our side, I know that we've made a big effort to make this collaboration work. We've given feedback on how to structure the work, an experienced artist has taken on management of the module, and we've involved different developers for review. … Beyond that, I am not going to comment on private matters in public」。之后模块会议记录：「Joe Eagar's contract ended」，动态拓扑由模块里别的开发者接着收进 Blender。

## 定位和能接住的病态（user 11-27 1.899 问；事实 = 读了原文 / 源码 / 测试）

**定位**（设计稿 `documentation/plans/2026-08-15-0248-leafmesh-design.md`）：
- 「`LeafMesh` is Faber Leaf's built-in geometry type: a small, non-BREP, struct-of-arrays polygon mesh with first-class support for faces with holes and a constrained Delaunay triangulator.」
- 「Non-manifold is allowed. Radial cycles are lists, not pairs. An edge may have 0, 1, 2, or N faces. LeafMesh makes no manifoldness guarantee and no op may assume one.」
- 「No mesh log / delta undo. Snapshot undo; LeafMesh meshes are small by construction, and if a mesh is big enough to need delta undo it belongs in sculptcore.」雕刻、动态拓扑、多级细分都归作者另一个 C++ 引擎 sculptcore；挤出、插入、倒角这些建模工具不在核心里，放在单独的工具插件。核心目标 3500–4500 行。
- 打不开的文件：`validateAndRepair()` 从存的那一半重建圈。

**接得住的**：
- 一条边挂三张以上面（测试「non-manifold is legal: three faces on one edge」）。
- 没有面的边（测试「killFace leaves its perimeter as wire edges」）、孤立的点。
- 面里有洞（`holes.test.ts` 10 条）。
- 推理、没测：背靠背的两张面（同一圈点建两次，边上挂两张面）；位置重合的两个不同的点；三个点不同但共线的面（建面只查点数、重复和死点，不查位置）。

**拒绝的**：
- 一圈里同一个点出现两次（桥、缝、捏住的面）。
- 少于三个不同点的面（两点的面）。
- 自己连自己的边；同两点之间第二条边（`makeEdge` 直接交回已有的那条），BMesh 允许暂时有。

**导入外来模型**（`obj_read.ts`）：少于三个不同点的面整行丢掉（记 `degenerate`）；一圈里重复的点去掉、只留第一次出现（记 `repaired`）；警告最多记 32 条。按家规第 9 条这算替人改数据，读的时候要注意。

## 为什么拒绝「一圈里同一个点两次」（user 11-27 1.900 问）

- faber-leaf 设计稿和代码里**没有写理由**，只有检查（`ringIsUsable`：不少于三个点、不重复、不是死点）和并面时一句注释「Two faces sharing more than one edge would merge into a ring that repeats a vertex. Bail before killing anything.」。Blender 也只有 Trickey 一句「Blender also doesn't want vertices repeated in a face」。
- 别处的理由（UberTopo `03-faces-with-holes.md` 选项 B）：零宽的缝让法向、偏移、点在不在面内、三角化、布尔都要为「同一张面用两次的边」写特例；边上的角圈里同一张面出现两次。统筹的推理：「这张面在点 v 上的那个角」不唯一了，按点找角的问法都要另想。
- 它是**一圈一圈分开查**的，不跨圈 → 见下节实测。

## 实测：小红帽（2026-11-27，统筹 2 号 Claude Opus 5.5；一次性脚本放在会话临时目录，不进仓）

做法：Blender 4.5 无头（`-b --disable-autoexec`，不存盘）打开 `onedrive-3d/2025/20251022_Little Red/20260102_Little Red_v7.blend`，读每个网格物体的**原始网格**（不应用修改器；`LittleRed` 只有一个骨架修改器，不改连法），点、面（原样的多边形）、不属于任何面的边写成 JSON；原件跑前跑后 md5 一样。faber-leaf 的 `topo.ts`、`elem_array.ts`、`attrs.ts`、`triangulate.ts`、`cdt2d.ts` 原样拷出来（只把 import 的 `.js` 改成 `.ts`），node 24 跑。

| 物体 | 点 | 面（三 / 四 / 五边） | faber-leaf 接住 | 拒绝 | 自检问题 | 三角形 |
|---|---|---|---|---|---|---|
| LittleRed | 214 | 248（207 / 39 / 2） | 248 | 0 | 0 | 291（和 glb 那份一样） |
| ShieldProxy | 8 | 6 四边 | 6 | 0 | 0 | 12 |
| SwordProxy | 12 | 10 四边 | 10 | 0 | 0 | 20 |

LittleRed 的连法（另算的）：13 块互不相连的部件；没有两个点位置重合；没有面积为零的面；边上挂的面数 = 1 张的 125 条、2 张的 331 条、3 张以上 0 条（和 Blender 自己数的一样）；125 条开口的边围成 20 圈，开口上每个点正好两条开口边（没有蝴蝶结）；没有不属于任何面的边。**没查**：部件之间互相穿插（几何上的，不是连法上的）。

结论（事实）：小红帽的原始网格在连法上是「带开口的流形、分成 13 块」，faber-leaf 全部接住、自检零问题。

桥和缝的另一种写法（小例子，4×4 的正方形）：

| 写法 | 结果 |
|---|---|
| 缝 = 洞单独一圈、只和外圈共用一个点 | 建面成功，自检 0，三角化 5 个 |
| 桥 = 面里一条不属于任何面的边（连外圈一点和洞上一点） | 建面、建边都成功，那条边挂 0 张面，自检 0，三角化 8 个（桥不参与） |
| 捏住 = 同一圈里走同一个点两次 | 建面被拒 |

## 代码里看出来的依赖：为什么不许同一圈里一个点两次（user 11-27 1.901 再问；事实 = 读了 `topo.ts` 第 736–801 行，推理另标）

- **并面（溶解一条边）只认「两侧是两张不同的面」**：注释原话「Returns `ELEM_NONE` unless `e` has exactly two corners, on two different faces, at most one of them on a hole ring, traversing the edge in opposite directions」。代码按「哪个角属于 f1、哪个属于 f2」挑出这条边上的两个角。桥那条边的两个角属于同一张面，这里直接不做。（推理）要支持桥，得另加一个底层操作：溶解两侧是同一张面的边，把一圈拆成外圈 + 洞（经典里的 KEMR），faber-leaf 的底层操作表里没有。
- **它靠拒绝来守这条规矩**：并面时把两圈接起来，「Two faces sharing more than one edge would merge into a ring that repeats a vertex. Bail before killing anything.」——两张面共享不止一条边时，溶解会被拒绝，而不是做出一张捏住的面。代价：这类溶解做不了。
- （推理，没测）三角化：外圈和洞圈都当约束边、从外面泛洪按「穿过一条约束边就翻一次里外」判。桥是同一条约束边出现两次，穿过时翻两次等于没翻；能不能切对没测。
- 设计稿没说为什么，只说底层操作「intentionally tiny」。（推理）整体看是「为了让每个角的『属于哪张面、在哪个点』唯一、底层操作少」做的取舍；桥和缝要表示时，另有「洞共用外圈一个点」「面里一条孤立的边」两种写法（上节实测能过；设计稿没提它们是不是有意的）。

## 实测：墙上开窗，把 HK 连起来（user 11-27 1.903；一次性脚本，不进仓）

> **更正（11-27，总账 1.908）**：这一节用的是 `makeEdge`，相当于 Blender 的 F（只建边），不是 J（建边并切面）。它只说明「F 不切面」，和 Blender 一样；按 J 的意思重测见下面「重测」一节。

墙 = 一张面，外圈 A T B C K D（T 在上沿、K 在下沿）+ 窗一圈 E H G F。

| 一步 | 面数 | 这张面几圈 | 不属于任何面的边 | 自检 | 三角形 |
|---|---|---|---|---|---|
| 墙带窗 | 1 | 2 | 0 | 0 | 10 |
| 连 H–K（`makeEdge`） | 1 | 2 | 1 | 0 | 10 |
| 再连 F–T | 1 | 2 | 2 | 0 | 10 |

- 两条线连上之后，墙在几何上已经被分成左右两块，faber-leaf 里还是**一张面**；两条线都挂 0 张面，三角化不管它们。
- `joinFaces(墙, 墙, HK)` 交回 −1（两侧要是两张不同的面）。
- faber-leaf 的面是显式的：建边从来不改面，没有「按边自动找面」（我们硬表面 / SketchUp 那种）。它的底层操作表（建 / 删点边面、加 / 删一圈、切边、并面）里**没有「用一条边把面切成两张」**；建模工具（`modeling_ops.ts`：挤出、分离、插入、倒角、细分、环切）里也没有连接两点、刀、溶解。要切开只能自己删面再建两张。

## 重测：按 J 的意思（user 11-27 1.908「再给他一次机会」；一次性脚本，不进仓）

faber-leaf 的建模工具里没有 J。内部有一个沿弦切面的 `chordSplit`（`subdivide.ts` 第 202 行，环切和细分用）：只认外圈上的两个端点、只用外圈建新面；调用它的环切在第 80 行先排除带洞的面（`faceHoleCount(mesh, f) !== 0` 就不走）。

| 试的 | 结果 |
|---|---|
| 1. J 切 H–K（洞上一点连外圈一点）。按 J 的意思，这一刀之后墙还是一张面，但窗和外框经 HK 连成一圈（桥），用 faber-leaf 的建面造这张面 | **建不出来**：这一圈走 H、K 各两次，建面拒绝 |
| 2. 两刀都切完（H–K、F–T），手工删面、建左右两张 | 两张面都建成，每张一圈，自检 0，三角化 10 个 |
| 3. 它真正的环切工具，切一张带洞的四边形 | 不切进这张面：只把起头那条边切了一个点；还是一张面、两圈，自检 0（三角化 8 → 9）。洞没有丢 |

读法（推理）：faber-leaf 的数据能表示「两刀都切完」的结果，**表示不了「只切了第一刀」那一刻**——那一刻按「所见就是真相」，HK 这条线得属于墙这张面（桥），而它只能把 HK 存成一条和面互不认识的线（1.905 user 不接受）。要么一次把两刀一起切完，要么第一刀拒绝。Blender 没有洞，墙带窗本来就要补支撑边切开，也不会碰到这一刻。我们硬表面两种状态都存得下（第一刀之后外圈走 HK 两次，第二刀之后两张面）。
