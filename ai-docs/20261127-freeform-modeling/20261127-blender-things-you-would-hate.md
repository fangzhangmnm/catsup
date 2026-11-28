# Blender 里你多半会烦的东西（按撞上你哪条规矩分）

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of Blender 5.3 离线手册（`~/jupyter/third-party/blender-manual/blender_manual_v530_en.html/`）+ Blender 主干源码（2026-11-27 拉的）
> user 11-27（总账 1.907）：「blender做几何规则的authority参考 … 然后blender里面有哪些我会觉得烦的东西？」
> 「烦」是统筹拿 user 已经定的规矩去对出来的猜测，不是 user 说的。标注：**手册** / **源码** = 读了原文；**照记忆** = 这次没核到原文。

## 一、撞「所见就是真相」（总账 1.906）

1. **建边不切面**（手册）：F「If only two vertices are selected, creates an edge instead」；切面是另一个操作 J「splitting that face in two」。用错键就得到一条压在面上、和面互不认识的线。
2. **两个点摞在一起不会自己合**（手册）：Auto Merge 是开关，「When enabled, as soon as a vertex moves closer to another one than the Threshold setting, they are automatically merged. This option affects interactive operations only」；不开就得事后跑 Merge by Distance。Collapse 页原话：「If two vertices are near to each other but are not connected by an edge, they will not be merged」。看着是一个点，其实是两个。
3. **不平的 n 边形照样存**（手册 + 推理）：清理菜单里有 Make Planar Faces、Split Non-Planar Faces，说明不平的面是合法状态；它怎么弯、怎么显示，取决于看不见的三角化（推理）。
4. **编辑结构里允许其余地方不认的中间态**（源码 `bmesh.hh`）：两点之间多条边、两个点的面，「should only occur temporarily during editing operations」。

## 二、撞「不许悄悄改、不许悄悄丢」（家规硬规则 #9；元婴「没人用的不自动清，清理由人点」）

5. **没人用的数据块存盘时直接不写**（手册 `files/data_blocks.html`）：「Blender follows the general rule that unused data is eventually removed … This works by skipping zero user data-blocks when writing blend-files … Since zero user data-blocks are not saved」，要留得手动点盾牌（Fake User）。
6. **删除有好几种、连带删的东西各不一样**（手册 `delete.html`）：Edges「Orphaned vertices are deleted too」；Faces「Orphaned vertices and edges are deleted too」；Only Edges & Faces「Orphaned vertices are left behind」；另外还有 Dissolve、Limited Dissolve、Collapse、Edge Loops。

## 三、撞「条目身份用 GUID，不用序号」（家族规矩 10-30）

7. **网格里的点、边、面靠存储序号认**（手册 `sort_elements.html` + 照记忆）：「Sort Elements … Changes the internal storage order of the selected mesh elements」；改连法之后序号会变（照记忆）。源码里 `UndoMesh` 的注释（ideasman42）就是形态键靠序号、编辑模式和物体模式混着做时「the old index will be out of sync」。

## 四、撞「编辑模式和物体模式混着做会出错，不能接受」（总账 1.891）

8. **两份结构、要来回转换**（源码）：进编辑整份转成 BMesh、出编辑整份转回；编辑期间物体的 Mesh 是旧的（`em->needs_flush_to_id = 1`），存盘、渲染前要先写回（`ED_editors_flush_edits`）。
9. **物体的缩放和网格数据是两回事**（手册 `apply.html`）：要「Apply ‣ Scale」才「Scale values are reset to 1.0. The geometry itself is adjusted」。没应用时，倒角、加厚这类按长度算的东西在网格自己的坐标里算（照记忆），看到的大小和算的大小对不上。

## 五、其余（照记忆，没核原文）

10. 选点 / 边 / 面三种模式之间会互相带：一张面的边全选上，这张面也算选上了。
11. 边上的标记很多（接缝、锐边、折痕、倒角权重、Freestyle），各给不同的东西用；我们 11-14 定的是三样（是不是线、平滑、藏），以硬表面的意思为准。
12. 修改器开着时，编辑看到的是算完的结果，手里改的是笼子（原始网格）。
