# 文档模型和加速数据结构：各家引擎怎么分工

> created 2026-11-24 by Claude Fable 5.2（Catsup统筹）。user 1.580：「比喻其实供给的就是一个aha，我们现在看一下document model vs 加速数据结构，各大引擎是怎么干的。比如blender的光追，是怎么实时更新的，每次修改之后重新建立吗？」
> 查了七处（来源在最后）。标了「没查」的是照我知道的写的。Blender 开发文档那一页我取不到原文（403），用的是搜索给的摘录和源码提交。
> 词：**加速结构** = 为了查得快另建的一份索引，比如 BVH（把三角形按包围盒一层层装起来的树）。**refit** = 树的形状不动，只把每个盒子改合身。

## 一、Blender 的光追（Cycles）是不是每次修改都重建

**不是整个重建。** 查到的：

- Cycles 手里是它自己的一份场景，不直接读 Blender 的数据。Blender 的依赖图每一轮给出「哪些数据块变了」的清单；Cycles 的同步代码走这张清单，按类型给自己那边对应的东西打上「要重新同步」的记号。实际更新另做，可以推迟。
- 2021 年加了一个总开关：这一轮什么都没变，就整个不同步。在这之前它每次都白做很多事。
- 加速结构是**两层**的：每个网格各建一棵树；上面再有一棵树，把这些网格当实例摆。文档说，两层就是为了实例和动态更新。
- 「如果没有新加物体或三角形，就不整个重建，而是用新坐标 refit。」代码里有一个「要重建」的记号：拓扑变了才打；没打就走 refit。2021 年一次改动报告，动画场景平均快 3 倍。
- 显卡后端（OptiX）的 refit 是 2020 年加的，当时只在视口里能用。

合起来是三档：

| 改了什么 | 重做什么 |
|---|---|
| 只挪了物体 | 只重做上面那一层（这一行是照两层结构推的，没查到原话） |
| 点动了，拓扑没变 | 那一个网格的树 refit |
| 拓扑变了（加减面） | 只重建那一个网格的树，再重做上面那一层 |

别的网格的树都不动。每次同步之后，视口的画面从头累积采样（没查到出处，照我知道的写）。

## 二、Blender 自己的网格（不是渲染器）

- 网格上挂着一批算出来的缓存：法线、三角化、BVH、包围盒、松散的点和边。都是懒算的。
- 改网格的代码改完之后，要自己调一个「打记号」的函数（比如「点的位置变了」）。打了记号的缓存，下次有人要时才重算。
- 点的位置变了，BVH 缓存是直接扔掉、下次要时重建，不 refit。
- 记号打多少，靠每一段改网格的代码自己判断。查到的例子：2022 年有一次提交，专门为「整体平移时不必把法线和三角化打脏」做优化。
- 打漏了，缓存就旧了。这一类 bug 我没专门去查（没查）。

## 三、显卡光追的通用做法（NVIDIA、Arm 的建议）

- 两层：下层每个网格一棵；上层是实例的清单加变换。
- **上层**：NVIDIA 建议每帧直接重建，不 refit，理由是好管，省的那点不值得。Arm 的样例相反（有旧的就更新）。两家说法不一。
- **下层**：小变形用 refit，便宜得多；大变形、拓扑变了要重建。refit 多了质量会掉，要隔一阵重建一次。
- 只更新看得见的。每帧建和更新的总时间有预算（NVIDIA：至多 2 毫秒）。
- 微软 2026 年 10 月预告了「分区的上层结构」：大世界里只更新变了的那一片。

## 四、别的几家

- **Embree**（CPU 上的光追库，Cycles 的 CPU 后端）：建造质量分档。低档是给动态场景的，建两层索引，支持快速的局部更新，每个几何体可以单独设档（含 refit）。提交场景的那一下才真的建。Cycles 给动态的树用「动态标志加低档」。
- **Unreal**：下层的重建和三角形数成正比；refit 只在拓扑不变时用；更新出来的质量可能比重建的差很多。一个真的 bug（UE-358780）：没在动的骨骼网格，每帧还在更新下层结构，白花 1 毫秒多，原因是蒙皮缓存每帧都触发了更新。上层多久重建，没查到。
- **Unity**：两种管理方式。自动：引擎自己把场景里的东西加进去、删掉，每帧开头更新变换。手动：自己加实例、自己更新变换；几何改了要自己调一个函数打脏，然后自己建。
- **USD 的 Hydra**：场景是真相。Hydra 维护一份「渲染索引」，是场景拍平之后的样子。变化记成每个图元的脏位；渲染前有一步「同步」，只处理脏的那些。新一代（Hydra 2.0）换成一串「场景索引」加通知。论坛上一个真的故障：渲染代理在同步阶段里又去打脏图元，崩了。
- **物理引擎的宽相**（没查）：动态的包围盒树，逐个插入删除，盒子留余量，小动不改树。这是真正逐项维护的那一路。

## 五、共同的规律（统筹归纳）

1. **文档模型不认识加速结构。** 文档只管一件事：说出什么变了（更新清单、脏位、通知）。加速结构归用它的那一方（渲染器、物理、拾取）自己拥有、自己建。
2. **主流是中间那一档：按块作废，块内重算。** 没有一家每次整个重建，也很少有真正逐项维护的。块 = 一个网格、一个实例。两层结构就是为了让块小：上层便宜到每帧重来，下层按网格各管各的。
3. **「什么变了」分得很粗**，通常只分三种：只挪了位置；点动了、拓扑没变；拓扑变了。因为加速结构正好有三种便宜程度：改上层、refit、重建。
4. **多报只费时间，漏报才出错。** 所以大家都宁可多报（Unreal 那个 bug 是多报的代价：白花 1 毫秒，数据没错）。
5. **懒。** 打了记号不马上算，等要用的时候（渲染前的同步、有人来查）才算。
6. **毛病都出在同一处：谁负责打记号。** Blender 的网格缓存靠每段改代码自己调；Unity 手动模式靠用的人调；Hydra 靠场景代理报对脏位。

## 六、对我们的意思（统筹的看法，没定）

- **打记号这件事，我们比 Blender 的网格缓存强一处**：记号是写的口自动记的（每一下写都记进账），上层的命令想漏也漏不了。这是写的口窄换来的。
- **我们多出来一种各家渲染器没有的风险：承重的表。** 渲染器的加速结构错了只是画错。我们的「谁摆着谁」被规矩在落定前问，它错了能放进一个圈。业界和它对应的不是 BVH，是数据库里的唯一索引（约束靠它）。所以承重的那几张，该照数据库索引的标准对待；别的照渲染器的加速结构对待。
- **「三种变化」我们不用让底层懂。** 账说的是「写过哪一处」。位置是一列，面是另一张表，摆放是部件的一格。拥有加速结构的那一方自己看写的是哪一处，就知道该改上层、refit 还是重建。
- **我们的模型天然是两层**：部件（摆在哪）是上层，每样几何是下层。
- **同步阶段不许再写**（Hydra 那个故障）：我们的表是问到才补的，补的时候只读。这一条现在成立，以后各部门自己的表也要守。

## 来源

- [Blender 开发文档：Cycles BVH](https://developer.blender.org/docs/features/cycles/bvh/)（原文没取到，用的搜索摘录）
- [Cycles: Avoid unnecessary data updates in viewport（2021）](https://developer.blender.org/rB97f1e4782a6)
- [Cycles: add support for BVH refit in OptiX（2020）](https://lists.blender.org/pipermail/bf-blender-cvs/2020-November/149464.html)
- [Blender：Mesh: Add an explicit "positions changed" function](https://projects.blender.org/archive/blender-archive/commit/54182e4925de)、[Mesh: Don't tag normals and triangulation dirty when translating（2022）](https://lists.blender.org/pipermail/bf-blender-cvs/2022-November/180669.html)
- [NVIDIA：Best Practices for Using NVIDIA RTX Ray Tracing](https://developer.nvidia.com/blog/best-practices-for-using-nvidia-rtx-ray-tracing-updated/)、[Arm：ray tracing acceleration structure](https://learn.arm.com/learning-paths/mobile-graphics-and-gaming/ray_tracing/rt04_acceleration_structure/)
- [Embree：rtcSetSceneBuildQuality](https://man.archlinux.org/man/rtcSetSceneBuildQuality.4embree4.en)
- [Unreal：Ray Tracing Performance Guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/ray-tracing-performance-guide-in-unreal-engine)、[UE-358780](https://issues.unrealengine.com/issue/UE-358780)
- [Unity：RayTracingAccelerationStructure.ManagementMode](https://docs.unity3d.com/ScriptReference/Rendering.RayTracingAccelerationStructure.ManagementMode.html)
- [OpenUSD：HdChangeTracker](https://openusd.org/docs/api/class_hd_change_tracker.html)、[HdDirtyList](https://openusd.org/docs/api/class_hd_dirty_list.html)、[论坛：同步阶段打脏导致崩溃](https://forum.aousd.org/t/hydra-render-delegate-crash-in-usdview-when-updated-to-24-05-rc1/1457)
