# CatsUp 代码流程图（pipelines）

> created 20261026 by Claude Opus 5.5 · as-of v0.14.70 / 2026-10-26
> 家族规矩（根 CLAUDE.md「代码流程图」节；user 2026-10-26「可以维护一个ai docs讲一下pipeline是什么。然后项目claude.md要求改的时候需要更新。不同操作可以走不同的共用pipeline」「要不pipeline规则升级成家族级别吧 反正就是那种代码流程图」「对，理一下你测的那些性能优化里面每一步都干了啥」）：
> **改流程（新动词 / 新共用流程 / 改某一步 / 新工作流亚种 / 性能改动）同一个 commit 更新这份。** 每一步写：干什么 · 碰多少东西（随**整个模型**涨 = O(N)，还是只随**这次改动**涨 = O(改动)）· 实测。
> 实测口径（下文所有数字）：node / 无头 Chromium，本机；「光滑球」= `tmp` 基准脚本造的 UV 球（1472 / 12096 / 48768 三角，导入成一个组件），挪 / 擦赤道附近一个点 / 一条边。

---

## 0. 总图

```mermaid
flowchart LR
  G[手势 / 菜单 / 数值小窗] -->|输入闸先问：面 / 菜单开着不进；演示锁着只读工具照走，改模型的工具挡在门外，编辑器的口再拒一次（见文末追记 v0.18.38）| T[工具模块 ToolHandler<br/>src/editor/tools/*]
  T -->|ctx.commitOp| C[Editor.commitOp<br/>演示锁 / 物件锁检查 · 工作流亚种补参 · step 合成一步]
  C --> H[History 撤销栈<br/>存 Scene 快照 + op 日志]
  C --> A[applyOp<br/>src/editor/ops.ts 按 op 派发]
  A --> K{内核动词<br/>src/kernel/kernel.ts}
  K -->|addEdges / pushPull / moveVertices / followMe / absorb / transformAll| S[① 像表结算机 settle]
  K -->|eraseEdges / eraseFaces| E[② 擦边裁决]
  K -->|fromBrep| L[③ 装载]
  S --> M[④ emit：层 / 卫生 / 增量清理]
  E --> M
  M --> R[⑦ 渲染：WorldView → render3]
  M --> F[⑨ 文件：scene-doc → glb]
  T -.悬停 / 落点.-> I[推断 / 吸附<br/>solver snapPoint]
  T -.拖动中每帧.-> P[⑤ 预演 computeLive]
  P --> R
  C -.做完一步.-> Q[⑥ 马后炮 / 数值小窗]
  Q -->|undoN + 重做| C
```

---

## 1. 哪个操作走哪条流程（+ 工作流亚种参数）

| op（`src/editor/ops.ts`） | 内核动词 | 流程 | 亚种 / 参数 |
|---|---|---|---|
| `addEdges`（画线 / 矩形 / 圆 / 弧 / 偏移出的线） | `addEdges` | ① 结算（手势边 → 无主胞腔可出生） | `harden`（描过软边变硬，DT90）、`layers` / `curve` |
| `pushpull` | `pushPull` | ① 结算（帽 + 侧壁像） | 帽边不带 `CAP_EXCLUDE`（fold）；被推那块的折线先退回普通边 |
| `move`（挪点 / 挪边 / 挪面） | `moveVertices` | ① 结算（被挪膜的像；不平 → 自动折面） | **`creaseLayers`**：折缝 = 硬线（缺省）/ `["fold"]`（`Mode.workflow.autofold = "fold"` 时 commitOp 统一补上） |
| `followme` | `followMe` | ① 结算（扫掠分片组） | 站环 / 末帽不带 fold |
| `absorb`（复制粘贴 / 移动复制） | `absorb` | ① 结算 | — |
| `transformPool` / `applyScale` / `setAxes`（组件原点） | `transformAll` → `moveVertices` | ① 结算（池里全部顶点） | 镜像变换：`transformAll` 先整体互换两侧（DT8） |
| `mirror`（镜像指令） | `src/editor/mirror.ts mirrorGeometry` → `moveVertices` + `addEdges` | ① 结算 | 删对面 / 消中缝 / 融合阈值（马前炮）；组件 = 负变换实例 |
| `eraseEdges` / `eraseFaces` / `eraseSelection` | `eraseEdges` / `eraseFaces` | ② 擦边裁决 | **橡皮亚种**：`Mode.workflow.eraseNonCoplanar` = `burst`（缺省）/ `fold`（→ `Kernel.foldPlan` 分类：折 = `setEdgeLayers fold`、照常 = `eraseEdges`、非流形 = 拒绝） |
| `setEdgeLayers`（软化 / 硬化 / 折线） | `setEdgeLayer` | 不结算，只改层 → ④ | — |
| `weldEdges` / `explodeCurves` | 曲线登记 | 不结算 | 焊边认回圆（DT88） |
| `makeGroup` / `makeComponent` / `explode` / `copyGroup` | 快照搬家（`extractSnapshot` / `transformSnapshot`）+ ③ 装载 + ① absorb | ③ + ① | 建组件马后炮选原点 |
| `eraseInstance` / `rename` / `purgeDefs`（清理没人用的组件，0.18 I10，2026-10-30 Opus） | 场景骨架（定义平表 / 实例表）；`purgeDefs` 先用 `src/scene/resources.ts liveDefs`（从模型根沿「谁摆着谁」走）复核单子全是孤儿，有一个活的整条拒绝 | 不结算（骨架类撤销） | **定义的生死**：只有 `purgeDefs` 删定义（守卫 `test/orphan-defs.test.ts`）；炸开 / 合并 / 删实例都留着定义（v0.18.3 起，以前炸开最后一份会删）。清点 = `census`：随定义数 + 实例数 + 活着组件的面数涨（资源页打开时才算） |
| 换父亲（层级窗拖一行，0.18 I3；身份地基 ID-2 起不走 paste） | `object-tree.ts moveRowOp` → 一条 `moveInstance`（保 GUID，世界位置换算成目标组件本地）→ 窗口用 `editor.oneStep` 把「退到根 → 提交 → 走进新父亲 → 选中」并成一步 | 不结算（骨架类） | 判落点 = 通用 `src/app/ui/tree-drag.ts dropAt`（只吃行深度）；碰的东西 = 这一份实例 + 两个组件的实例表 |
| `importScene` | ③ 装载（op 带提交前装好的膜） | ③ | 上方向 / 文件单位（马后炮重做） |
| 插件指令 `planar`（老名 `makePlanar`）/ 修复指令 | 规划纯函数（`src/editor/repairs/planar/plan.ts` 等）→ `moveVertices` | ① | 作用域：有选区 = 选区，没选 = 整个物体；含子物体（DT85）。拍平（v0.14.63 DT104）：候选 = 弯折小于阈值的边，硬 / 软 / 折线都算；按候选连成片，**整片每张面和目标平面夹角 ≤ 阈值才拍**，不然当曲面（圆柱侧面）→ 退回只按硬边分片、同样过这关，过不了不拍、报片数 |
| 修复指令 `mesh.mergeReversed`（合并重合反向面，v0.18.40） | 规划纯函数 `src/editor/repairs/merge-reversed/plan.ts`（按「这圈点」分桶找成对的 → 定方向 → 每对删一张）→ `meshDelete` | 网格体直接改，不走结算机 | 作用域 = 整个网格体（修复窗对「这一层」说话）；规划 O(面的环长之和)，只在开物件菜单 / 修复板时数；不加 op，撤销、镜像护栏（topo，先问）都是现成的；导入 / 导出 / 转换永远不走这里（user 11-04）。 |
| 插件指令 `gridSnap`（吸到格点 DT4 / 拉正 DT101 合租；老名 `snapToGrid`） | 规划纯函数 `src/editor/repairs/grid-snap/plan.ts planGridSnap`（拉正 = 格子坐标里逐根轴：和轴几乎垂直的边两端点这根轴的坐标拉成一样，连成伙取同一个值，范围外的点当锚；圆 / 弧只沿法向那根轴拉平） → 拷贝上试 `moveVertices` → 会破的面先 `addEdges` 三角化对角线 → 真 `moveVertices` | ① | `creaseLayers` = 软边（缺省）/ 硬边；格子 = 物体自己的坐标架（缺省）/ 世界格点；圆 / 弧整条平移（缺省）/ 逐点；还破 = 整步拒绝 |
| 插件指令 `hierarchy`（恢复层级，DT99；老名 `restoreHierarchy`） | 规划纯函数 `src/editor/repairs/hierarchy/plan.ts`（`piecesOf` 连通块 → `classifyShapes` 形状比对：重心对重心 + 两个「离重心距离最少撞车」的点定旋转 + 整件逐点 / 边 / 面 / 层验）→ 场景层搬家（`extractSnapshot` → `mintGroup` / `mintDef` + `mintInstance`）→ 源池 `eraseFaces` / `eraseEdges` | ②（删源块；块是连通分量，碰不到别人） | `dedupe`（形状一样的合成组件，缺省开）、`mirror`（镜像对上的也算一样 = 负变换实例，v0.14.65 缺省开）；坦克全合并 201 块约 0.7 s；含子物体 = 修复逐池跑、**深的池先跑**；菜单只用便宜数法（块数 + 素组数，400 盒 6 ms），真跑 400 盒 141 ms |
| `setDrawFrame`（坐标架）/ `addGuide` / `paintFaces` / `setHidden` / 层表 | 场景字段 / 面层 | 不结算 | `addGuide` 四种：参考线 / 参考点（卷尺 / 量角器）、参考圆 / 参考球（圆规，DT50）；都住池的参考几何层（`scene/guides.ts`），内核零感知，只进「推断 / 吸附」和 ⑦ 渲染 |

**工作流亚种**（`src/editor/mode.ts Mode.workflow`，缺省 = 硬表面 / SketchUp）：同一套代码按工作台分叉，不另抄一份。现在只有两个口：`eraseNonCoplanar`（破 / 折）、`autofold`（硬线 / 折线）。现有三个工作台（物体 / 硬表面建模 / 表面）全用缺省；自由建模工作台（以后）用折线那一支（那边的工具也不叫橡皮，user 10-26）。

---

## ① 像表结算机（`src/kernel/settle.ts`；立宪页 §3）

一句话：**动词不碰图，只交一张像表（「做完以后每张膜长什么样」的多边形）；机器按坐标认领胞腔。** 每一段的计时 = `perf.last["settle.<段>"]`（常开）。

| 段（计时名） | 干什么 | 碰多少 | 实测（4.9 万三角挪一个点；改前 → 现在） |
|---|---|---|---|
| `identity.pre` | 被消耗的膜出库、记旧环边；在**新线段附近**的边上拍「操作前是否二度共线 / 是否裸线」 | O(改动)（空间网格 `edgesNear`） | 0.4 ms |
| `identity.kept` / `identity.bury` | 随葬第一相：被消耗膜的旧环边若不在任何像上、也没有活膜引用 → 现在就删 | O(改动) | ≈ 0 |
| `insert` | 把手势线 / 裸线 / 折缝 / 像的环段插进图（`insertSegment`，sticky 3 µm），记手势边 / 脏边 | O(改动) | 1 ms |
| `planarize` | 只围绕脏边自愈：交叉切开、骑边合并 | O(改动) | 3.5 ms |
| `touched.planes` | 被碰平面 = 像的平面 + 被消耗膜的平面 + **含任一脏边的平面** | **O(平面数)**（扫全部平面；先用「平面穿不穿过脏边包围盒 ± τ」一次判断筛） | 12 → 1.7 ms（v0.14.47 包围盒先筛） |
| `touched.discover` | 从脏顶点上两两相邻的边张出候选平面，登记进平面表（`PlaneRegistry.ensure`） | O(改动) × 登记 | **52 → 0.6 ms**（v0.14.47 平面表按「规范法向 + 距离」分桶，原来每次登记逐条比全部平面） |
| `touched.scope` | 每张被碰平面上这次要用的边集 S（影响域）：① 脏边 + 被消耗膜旧环 ② 沿裸线可达 ③a 像的盒 + 脏边的盒（± 2τ）③b 手势出生胞腔走出整个外环（+ 它的盒）④ 受影响膜的环 ⑤ 双胞平面跨平面认领补边 | O(改动)（不写死尺度，v0.14.46） | 43 → 8–13 ms（v0.14.47：③a 不再罩裸线可达那一大圈——赤道一圈边恰好在 z = 0 上 → 2 m 的盒；⑤ 每张像只查一次盒） |
| `touched`（τ-flatten 轮） | 同一平面组里 3D 相距 (r, 2τ] 的东西投影后相交 / 骑边 → 并成一个，再 planarize + 重算 S，到不动点 | O(改动) | ≈ 1 ms |
| `regions` | 每张被碰平面在 S 上切胞腔（`groupCoplanar` → `findRegions`），清理被碰而没用了的平面 | O(改动) | 8 → 2 ms（v0.14.47 只删被碰的那几张，原来拼全表保留集 + 整表 prune） |
| `identity.rings` | 受影响膜按顶点 id 读环 = 身份像 | O(改动) | 3 ms |
| `claims` | 每张像按绕数认领胞腔（平行 2.6° 内、代表点离像 ≤ τ，认领不到放宽 3τ） | O(像 × 被碰平面的胞腔) | 0.4 ms |
| `decide` | 逐胞腔裁决：有 XOR 参与 = 认领数奇偶，否则 ≥ 1 即填；身份（一对一保 id / DIVIDE / MERGE / BURST / BIRTH）；无主胞腔外环含手势边 = BIRTH | O(改动) | 0.2 ms |
| `faceLinks` | 只给变了的膜重建「边 → 膜」链接 | O(改动) | 0.1 ms |
| `bury` | 随葬第二相：结算后没膜的边只许是用户画的线 | O(改动) | ≈ 0 |
| `dissolve` | ⑪a 新段打层（含折缝 `creaseLayers`）→ ⑩ 因本次操作变成二度共线的顶点并成一条边 | ⑪a 的 `layerSegs` 那一行**扫全部边**（推拉 / 画线才有）；其余 O(改动) | ≈ 0 |
| `layers` | ⑪ 边层 / 曲线清掉删了的边、⑫ 登记新曲线、断弧规则 | O(改动) | **5.6 → 0.01 ms**（v0.14.47 按删除记录增量清，原来扫全部层） |

合计（光滑球挪一个点）：1.2 万三角 0.2 s → **9–14 ms**；4.9 万三角 1.6–1.9 s → **17–38 ms**（v0.14.46 去 1 m 余量 + v0.14.47 上面几段）。
裁判 = 差分 oracle（`test/settle-differential.test.ts`：同一串随机操作，局部机 vs 全局机逐步比；「冂 封口」四个尺度 + 放大档）。

---

**挪点末尾多一步（v0.15.6，FM80）**：本次挪过的顶点的邻边里，软 + 恰两张不同膜 + 两膜同一平面的 → 走 ② 擦边裁决的 MERGE（局部化后 O(被碰平面)），看不见的 180° 软边不留。硬缝不自愈（FM79）。

## ② 擦边裁决（`Kernel.eraseEdges` → `FaceStore.snapshotEraseVerdicts` / `reconcileErase`）

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 曲线展开 | 擦一段 = 整条曲线 | O(改动) |
| 裁决快照 | 每条要擦的边：从它的 faceLinks 取相邻膜（v0.15.4 前扫全部膜），看它在哪个环上 → 外环 = BURST、洞 = ABSORB、同平面两张共享 = MERGE | O(改动) |
| 删边 | `removeEdge` | O(改动) |
| 重算 | **v0.15.4 局部化（Fable 账单 T2，证明 `proofs/20261027-erase-localization.md`）**：只对「并组成员 / 整理膜所在的平面」切胞腔，输入 = 那张平面 τ 内的全部边（一次扫边挑出）；faceLinks 增量维护。v0.15.4 前 = 全部平面重切 | **O(E × 被碰平面数) + O(被碰平面上的边)**（以前 O(模型) 还略超线性） |

实测：光滑球擦一条边（v0.15.4 前）80 三角 14 ms · 350 三角 37 ms · 1472 三角 184 ms · 12096 三角 11 s；**全合并坦克（32220 面 / 48503 边）擦 50 条软边 76 s → 45 ms，200 条 → 76 ms，1 条 45 ms（v0.15.4，local 与 global 面数 / 边数相同）**。剩下随模型涨的只有那一次扫边（48503 条 ≈ 几毫秒）。

---

## ③ 装载 / 导入

- `Kernel.fromBrep(snapshot)`：按存档的路直接装（平面按存储参数精确注册 `PlaneRegistry.restore`，不结算）。打开文件、撤销到快照、op 带装好的膜（`importScene` / 建组件）都走它。
- 外来 glb：`src/format/gltf-import.ts`（glb → 节点树 / 三角，Y-up → Z-up，上方向 / 单位）→ `src/scene/import-build.ts castImport`（共用网格 = 共用定义）→ `src/kernel/from-triangles.ts`（干净的三角走 fromBrep 快路径；骑边 / 交叉 / 同平面盖住的交给 ① 的 absorb 切）。实测：1.2 万三角 ≈ 1.5 s（v0.14.39 起）。

---

## ④ 每步之后（`Kernel.emit`）

1. 事件进日志；面层按事件血缘走（DIVIDE 子膜继承、MERGE 取首个、BURST 清；`FaceLayers.applyEvents`）。
2. **折线卫生**（DT87）：恰好两张不共面的膜，否则退回普通边。O(折线数)。
3. **增量清理**（v0.14.47）：图 / 膜库记删除记录（`drainRemovedEdges` / `drainRemovedFaces`；id 不复用），边层 / 面层 / 曲线只清这批（`pruneIds` / `pruneEdges`）。原来每步全量扫。守卫 = fuzz 的「层不漏」不变量。

---

## ⑤ 拖动预演（`Editor.computeLive`，每帧）

| 步 | 干什么 | 碰多少 | 实测（无头浏览器拖赤道一个点；1.2 万 / 4.9 万三角） |
|---|---|---|---|
| `live.clone` | 当前池的内核整份拷一份（图 + 膜库 + 平面表 + 层 + 曲线） | **O(池)** | 15 / 75 ms |
| `live.run` | 在拷贝上跑这一帧的动词（走 ①） | O(改动) | 25 / 45 ms |
| `liveWorld` | 合成视图：在手里的那份换成拷贝 | O(槽) | — |
| `poolMesh.sync` | 池网格（`editor/pool-mesh.ts`）跟到这一帧的拷贝：沿克隆族谱找原件、并两边的改动日志（`kernel/change-log.ts`）→ 只重建**改过的面 / 边 + 它们顶点周围一圈**（扇内平滑法线会变） | **O(改动)** | 2–13 ms（4.9 万三角）；坦克 0.5–1.4 ms（node，只碰 39 面 55 边） |
| `poolMesh.upload` | 改过的那几段登记成局部上传（`addUpdateRange`，相隔不远的并成一段） | O(改动) | ≈ 0.1 ms |

以前这一行是 `buildKernelGeom`：渲染把拷贝**整池重建几何**，O(池)，4.9 万三角 0.4 s（v0.14.48 修了并查集平方级之后）；v0.14.52 换成上面两行（DT96 渲染那半）。

剩下的（DT96 内核那半，等周二 Fable 审）：内核事务回滚——预演副本每个手势拷一次，每帧回滚上一帧再做这一帧（各表遍历顺序要原样恢复；对拍「回滚 = 没动过」）。现在一帧的大头 = `live.clone` + `live.run`：整份拷内核在全合并坦克（3.2 万面）上 95–166 ms、分件坦克最大的零件（1.1 万面）25–47 ms（node 本机，v0.14.53 之后；渲染那份每帧 ≈ 1 ms）。

---

## ⑥ 马后炮 / 数值小窗（`src/editor/param-panel.ts afterthought` · `Editor.applyVcb`）

> **新程序（2026-12-02，UX 表第 43 件，Claude Opus 5.5）**：这一节下面写的是老程序。新程序的马后炮一条线：工具的手势落定 → 底座问一次 `ToolGesture.lastStepEdit()`，连同 `doc.topHistoryStep()` 放进 `state.lastStepEdit` → 交互内核取账时转给马后炮模块（`src/user-space/interaction/last-step-edit.ts`）`offer` → `display.lastStepEdit` → 适配器画（`src/user-space/ui-adapter/last-step-edit.ts`）。改一个值 = `ui.set(LAST_STEP_EDIT_GROUP, 键, 值)` → 模块 `change` → 工具的 `changed(新值)` 交回调用 → `doc.adjustLastGesture(那一步, 调用)`（历史条数不变；拒了原样回来）。收起 = 文档变了时 `check()`（最上面不是那一步了）、底座收回（起新手势、换工具）、点关掉。碰多少东西：重跑那一步的命令，跟这一步改动的量走。
>
> **新程序：拖着改一格字段（2026-12-16，UI 预制件工单第 2 刀，Claude Opus 5.5）**：预制块 `emit(值, 手还没松)` → 宿主（一帧最多一次，松手一定交「定了」）→ `ui.set(配置组, 键, 值, 手还没松)` → `field-drag.ts`：头一下 `beginGesture` + `insertMark`，之后每一下 `rollbackToMark` → 那一家的 `set`（物件设置窗口的一节、图层页的抽屉）交一串调用 → `appendCall` → `publishFrame`；「定了」= 再跑一遍、`commitGesture`（历史一步）。取色面板同一条路；指着值里的一部分（色带的一个色标）时，适配器先用 `withPart`（`field-parts.ts`）换出整个值，再照那一格的路 `set`（第 3 刀）。写配置、写视图的格不开手势；弹窗、马后炮走自己的路。碰多少东西：每一下重跑这一格的命令，跟这一步改动的量走。

- 每个工具落定时 `recordLast(上一步)` → `offerLastAfterthought`：变换类（复制 / 变换中心）、圆 / 弧（段数 + 公差说明行，DT95）、建组件（原点）、导入（上方向 / 单位）、修复（含子物体）、改组件原点（现成位置）。
- 改值 = `undoN(这一步占的操作数)` → 按新值重做 → 重新数操作数；之后又提交别的 / 撤销 = 作废。
- **v0.19.9（W-8）**：小窗底下「确定」= `done` → 编辑器 `afterthoughtDone`（关小窗、提示「X：定了」）；指令的重做可以说「这组值做不成」（返回 false、一条没提交）→ 那个数退回原值、按原值再重做一遍（`restoring = true`，指令别写成功的提示）；悬在 / 焦点在某一行 → `Editor.focusParam` → 会话的 `focus`（刀标出那个点）；字段可以带 `off(values)`（这一行灰掉）。刀的小窗：编辑器 `endChain`（「收刀」钮 / 同一处再点 / Esc 都走它）先调工具的 `onEndChain` 再收手势，刀在那里开小窗；重切 = 先在副本上把这一串切一遍（拿新点的编号、切不成就不提交），再提交同一串。环切记录多一个可选的 `cuts`（`mesh/ops/loopcut.ts loopCuts`：每次在剩下那段的第一个均分点切一圈）。碰多少东西：重切 = 这一串的刀数 × 刀本身；环切 = 圈数 × 一圈。
- 数值小窗：`undoN(L.ops)` → 按精确值重做；圆 / 弧的重画（`redrawCircle` / `redrawArc`）和段数马后炮共用。

## ⑦ 渲染（`src/scene/world-view.ts` → `src/editor/render3.ts`；v0.17.5 起 render3 本体 = `src/minccino/backend/three/render3.ts`，编辑器那个文件只是转出口）

- WorldView：每个池（根 / 组 / 组件定义）一个「部分」，按 `kernel.rev` 缓存；每份实例一个槽 = 一个矩阵（同一个定义的几份共享几何）。软边 / 平滑边 / 折线集合在部分里。
- render3：每个池一份**池网格**（`editor/pool-mesh.ts`，v0.14.52 / DT96），每槽一个矩阵；选中 / 悬停 = 覆盖层；轮廓线判定在着色器（`profile-edges.ts` 的 GLSL 镜像）；小三轴（选中组件 / 空组件 / 淡的组件原点）共用一个画法。
- 地面网格（v0.17.64，Claude Opus 5.5）：编辑器每帧交 `FrameInput.grid = { frame, ladder }`（进位表 = 单位制 + 吸附长度，`grid-settings.ts displayLadder`；`null` = 栅格面关）→ render3 按视线目标处一像素多长挑 12 层写进 `uLv`（`minccino/grid-ladder.ts ladderWindow`，O(进位表长度) ≈ 25 次比较 / 帧，不随模型涨）→ 一张同心圈平面的着色器逐像素判线。
- **v0.17.3 起（Tron 第一刀步 3，Claude Fable 5.1）：⑦ 切成两半**——编辑器 `draw()` → `provider.setWorld(view, dimSlots)` → render3 `syncPools()` **拉**一帧流（`EditorStreamProvider.pull`：每槽一个放置 + 每份池网格的块，块直接包 pool-mesh 的大数组、带 `dirty` 段和全局单调版本号）→ `uploadFaces / uploadLines`（版本没变不碰显卡；数组换过 / 长大了重建；否则只传改过的段）→ 槽节点。池网格本体、同一帧同一内核只同步一次、两代释放全在提供者；render3 只剩显卡副本（`chunkGpus`）。每步碰多少东西不变（只随这次改动涨）；截图基线 11 张 0 像素差。契约 = `src/minccino/contract/stream.ts`。
- **v0.17.6 起（步 6a）：叠加层的线段族也切成两半**——编辑器 `overlay-lines.ts` 按 ViewState 算线段 + 线性颜色 + 缓存键（内容），引擎经 `OverlayCtx` 给量尺（一像素多长 / 视野多远 / 相机三轴），后端 `overlay-lines.ts` 按 `LINE_STYLES` 画；key 没变不重建。点 / 标记 / 文字 / 选中高亮还在 render3（6b / 6c）。
- **v0.17.9 起（6c，Claude Fable 5.1）：⑦ 的接缝收成三样**——① 流提供者（`setWorld(view, dimSlots, revision)`；多了 `contentKey()` = 世界身份 + 版本 + 淡出集，没变引擎不重新拉；`bounds()` 场景包围球给远平面）② `frameInput(world, cam, vp, ViewState)`（编辑器 `view-state.ts`）→ 后端 `render(FrameInput)`：相机 / 视口 / XR 近平面 / 地面网格 / 叠加层回调 ③ 叠加层回调里 = 选中高亮（`editor/highlight.ts`：原 rebuildOverlay 逐字搬，键同构、键没变复用）+ 线 / 点 / 标记 / 文字。后端 render3 零内容层 import。每步碰多少东西不变：高亮只随选区 / 悬停 / 版本变重算（O(选中的面)），拉流只随内容键变。截图基线 11 张 0 像素差。
- **v0.17.10 起（Tron 第 1 步，Claude Opus 5.5）：⑦ 多一个亚种「风格」**——预设（`minccino/preset/`）决定这一帧的 pass：白模 = 原来那一条（一次 three 渲染）；像素描边 = ① 模型（第 0 层）画进 1/k 的小图 ② 像素描边全屏一遍 ③ 整数倍放大回画布 + 写回深度 ④ 叠加层那一层（网格、叠加层、X 光线）按原分辨率画上去。随什么涨：①④ 同白模（随画出来的几何）；②③ 随画布像素、和模型大小无关（② 在 1/k² 的小图上）。XR / 缩略图走白模。
- **v0.17.11 起**：剪纸 = 地面一遍全屏（射线打 z = 0）+ 模型换纸的材质 + **遮蔽烘焙**（20 遍画全场景进深度图集；随整个模型涨，所以只在内容变了且停手 0.25 秒后烘一次，拖着改的时候不烘）。每帧着色的遮蔽 = 每个像素读 20 次（随画布像素涨，和模型大小无关）。
- **v0.17.12 起**：CRT Tron = 小图（最多 240 行）里画两遍场景（颜色 / 辉光）+ 12 遍模糊 + 合成 + CRT 放大 + 叠加层那一层。随整个模型涨的 = 两遍场景（都在小图上）；其余随画布像素。
- **v0.17.13 起**：铸铜 = 地面 / 背景一遍（读环境图）+ 模型换表面材质 + 遮蔽烘焙多烘一格太阳（21 遍画全场景，停手才烘）+ 环境图（换风格时烘一次、读回一张 64 × 32 浮点小图算球谐）。每帧着色 = 每像素读遮蔽 20 次 + 太阳 4 次 + 环境图 2 次（随画布像素涨）。
- **v0.23.138 起**：像素天（涂装车间里 `pixel = true` 的配方）= 平涂那份地面背景照一张天空盒画，不管光照是哪一种。天空盒按屏幕的像素密度烘（画面中心一个屏幕像素 = 一格；RGBA8、最近邻、没有 mip），配方、太阳、密度变了才重烘（换全屏、换窗口大小 = 密度变）；每帧背景每像素读它一次。edited by Claude Opus 5.5 2026-12-15
- **v0.17.34 / 35 起（切刀，Claude Opus 5.5；窄接口设计稿 §7.1）：叠加层那一遍取消**——编辑器只交语义项（「这是什么 + 颜色角色」）→ 画风表 `src/look/aux.ts` 翻成 GL 量（线宽 / 深度 / 层 / 颜色值；字 = 折线 `look/stroke-font.ts`）→ 引擎。辅助几何缺省住第 10 层、**和模型同一遍画**：白模那条路照旧一次 three 渲染（相机看 0 / 5 / 6 / 8 / 9 / 10）；风格那条路 = ① 模型 + 辅助几何 + 1 像素网格 / 轴（第 0 / 6 / 7 / 10 层）画进小图（先清成画风背景的 sRGB 原值；细于 2 格的辅助线换 1 像素 GL 线；颜色按 sRGB 原值写）② 描边（深度一起写进描边后那张）或辉光 ③ 整数倍放大。**排在后处理之后的（第 8 层）/ 原分辨率的（第 5 层）只有画风表开了白名单、这一帧真有东西才多画那一遍**（现在白名单是空的 = 不画）；放大那遍只在要画原分辨率那层时才写回深度。第 0 层只放模型（遮蔽烘焙的相机只看它）。随整个模型涨的没变；辅助几何随它自己的段数涨（小）。守卫：`test/aux-look-guard.test.ts`（编辑器无 GL 量 / 颜色值）、`test/overlay-pass-guard.test.ts`（每个画风偏离缺省的行 = 白名单）、探针 `probe-pixel-blocks`（像素描边 ×3 下不成整格的块 = 0）。
- **v0.23.10 起（2026-12-10，Claude Fable 5.2）：走屏幕那条路多两步**——文件里存的画风（`StoredLook`：轴的值 + 设备名）在总接线每帧照设备表填满成轴的值（`src/look/stored.ts` 的 `resolvedLook`，同一份只填一次）再交给引擎；小图 → 描边 / 辉光合成 →（描边那遍末尾）量化：档数、抖不抖、色深 → **残影**（小图那么大的一遍全屏，和上一帧混；屏幕轴的残影是 0 = 不画这一遍）→ 放大（面板、缝 / 回字格、塑料壳）。有残影时画面变过之后总接线接着画 `settleSeconds()` 那么久（约 5 倍衰减时间，最长卡西欧 0.75 秒）才停。碰多少东西：都只随小图的像素数，不随模型涨。
- **v0.23.125 起（2026-12-14，Claude Opus 5.5；绘制工单第 53 刀）：画哪些边、像素描边的结构线**——矢量线（线稿 / 发光）画哪些边在线的顶点着色器里按 `uEdges` 收（只画轮廓 / 轮廓 + 结构线 / 线框），不重建几何。像素描边要结构线时，① 小图之后多一遍：同一个相机把每个摆放的面换成法线材质再画一张法线小图（线、点、网格、地面藏起来）；② 描边那一遍多读法线。碰多少：多的那一遍随画出来的面（和小图那一遍同量级），描边每像素多 ≤ 4 次法线读；不要结构线、或者有辉光时不画这一遍。
- **v0.23.201 起（2026-12-15，Claude Opus 5.5）：线露不露不靠深度偏移**——每次画线之前先把面的平面画一遍（每格 = 深度贴图 + 深度在屏幕上的梯度压成一个 32 位整数，8 字节；小图那条路一个小图像素画 2 × 2 格，画到画布的 1 格；随整个模型涨，这一帧没有线就不画），线、选中的边、预选的高亮、X 光里被挡住的线都在片元里拿同一个点去比（`line-visibility.ts`）；面的深度是真的。像素描边的结构线 = 线稿那一套边照几何画进一张小图（只画线；替掉原来的法线小图）。只有这一条路：没有那张图（VR 还没接）= 当作没有面、线全露（v0.23.203 拆了以前的偏移）。坐标轴、网格问同一张图（接口工单第 2 刀，2026-12-15）：一样深 = 面赢；网格的前后另外照旧问深度缓冲；画的先后 = 面 → 网格 → 坐标轴 → 模型的线；网格开着时这张图每一帧都画。
- **v0.23.206 起（2026-12-15，Claude Opus 5.5；屏幕和画风工单第 72 件）：开放边上标了 `smooth` = 不画轮廓线**——交给显示的线那一步多读边上的 `smooth` 列，只问挨着一张面的边；带上「平滑」那一位，后面画线的着色器不变。随边数涨，和原来同一趟。
- **v0.17.45 起（Claude Opus 5.5；账本 T154 / 总账 A12）：地面网格不再有写死的大小、不再算「画哪一圈」**——一张同心圈平面（单位半径的几何建一次，每帧只改两个 uniform：圆心 = 相机脚下〔正交 = 视线目标下〕、半径 = 2 ×（远裁剪面 + 正交半视口））盖住视锥里的全部地面；画不画、画哪一档（格距 ×1 / ×10 / ×100 / ×1000）每个像素自己判：原分辨率 = 梯度抗锯齿 + 间距 3→9 像素淡入；像素化 = 二值 1 像素细线，梯度用解析雅可比（投影矩阵求导），间距不到 5 个小图像素（点线 8）不画。**每帧 CPU 只碰 2–8 个 uniform、不随场景大小涨**（以前像素那张每次圈 / 格距变了就重建一整份线段几何）；GPU = 一张平面每像素 ≤ 8 次取模。
- **v0.19.17 起（W-14，Claude Opus 5.5 2026-11-11）：贴图面的颜色和纯色面走同一段**——贴图按 sRGB 存（过滤 / 缩小图在线性里做），着色器采样出来是线性的；白模 / 像素风的贴图着色器（`render3.ts TEX_FRAG`）先编码回 sRGB 再乘顶点色和明暗（纯色面的颜色本来就是 sRGB 的值、直接出）；写实（`pbr-shader.ts`）贴图底色先编码回 sRGB 再走纯色面同一个 2.2。以前直接把线性值写出去 = 贴图比字节暗（128 显示成 55）。每一帧的花费没变（每个贴图片元多一次编码）。
  - 追记 2026-11-11（v0.19.38，Claude Opus 5.5；颜色空间约定 `ai-docs/20261111-color-space-convention.md`，统筹 11-11）：**给渲染器的贴图换成不自动解码的 RGBA8**（画的显示图 `live-image.ts`、导入的图 `render3.ts textureFor` 的 `NoColorSpace`）——取样拿到的就是存着的 sRGB 的数，过滤也在这些数上做。白模 / 像素风（`TEX_FRAG`）直接用取样的数，上面那步「编码回 sRGB」去掉；写实（`pbr-shader.ts`）取样之后照旧走纯色面那个 2.2 解成线性。画的显示图的缩小图（自家 2×2）在哪个空间取平均跟画风走：预设多一项 `material.mixSpace`（复古 = srgb，写实 / 铸铜 = linear），换画风 = 活的图整张重拷、冷的合成图缩小图整套重做（冷热仍是同一份算法）。量（`probe-texture-srgb` ④）：1 像素黑白相间的图缩小到最小那一级，白模 128、写实 188、换回白模 128；导入的图白模不打光缩小着看屏幕上 128（以前 ≈ 188 = user 说的偏白）。**还没跟画风走的一处**：导入的图的缩小图是驱动做的（generateMipmap），在 sRGB 的数上平均，写实画风下也是——要跟画风走得把导入的图也交给自家缩小图（交统筹定）。
- **v0.17.51 起（Claude Opus 5.5；账本 T157）：像素描边那遍多一步「清碎屑」**——描完剪影后，紧挨描边、4 邻里没有同色的孤格改成邻格最多的颜色（只在描在物体那侧的画风：像素描边 / 1-bit）；墨线记号 = 画风小图那一遍里 1 像素边的透明通道写 0（render3 `inkMark` 切材质、画完切回）。每像素多 ≤ 4 × 4 次深度读，随屏幕像素涨、不随模型涨。
  - 池网格 = 每张面的三角（+ 扇内平滑法线 + 两侧颜色）、每条看得见的边，直接写进几张大数组（不留 JS 记录；每张面只记环边编号 + 在哪段）：面按块分区（块起点 / 容量对齐 3 = 显卡按三个顶点一个三角读；删了清零 = 退化三角；洞多了字节原样往前搬），线永远挤紧（删一条 = 最后一条搬过来）。位置 32 位浮点、法线 16 位、面颜色 8 位（归一化整数）；全量建完收紧容量。显卡缓冲直接包这些数组，改过哪段传哪段。坦克：缓存 JS 堆 16 MB、显卡数组 5.3 MB。
  - 跟哪个内核：原件 / 预演拷贝 / 撤销快照之间按「克隆族谱 + 改动日志」算差（`diffTo`）；族谱断了、日志说不知道（装载 `fromBrep` 之后）、线稿风格变了、材质槽表不是一边前缀另一边 = 全量（坦克 0.4 s）。
  - 改动日志（`kernel/change-log.ts`）：顶点 / 边 / 膜表和层的集合都换成带记账的 Map / Set，原地改坐标 / 端点 / 环的几处显式记；日志本体 = 一张 Int32Array（一条 4 字节，上限 6.5 万条，多了丢前一半）；
    族谱 = 拷贝 fork 时记「祖先日志的数据 + 分叉那号」最多 16 代，**不引用内核**（v0.14.53；以前的 WeakRef 让导入修复一口气拷的几百份内核在这段同步代码跑完前全放不掉，炮塔零件峰值 770 MB）；守卫 = `test/change-log.test.ts`（变了的都记、没变的不记）+ `test/pool-mesh.test.ts`（增量 = 全量）+ 探针 `probe-pool-mesh.mjs`（逐像素 = 全量、每步都没退回全量）。
  - 淡出（上下文之外）= 同一份几何换一套颜色缓冲（不再是几何变体）。
  - X 光（v0.14.57，DT17；**v0.17.22 刀 d 改**：X 光不再是 pass——编辑器开着 X 光时给每个槽的边块提交 `edgeHidden` 标记，后端用「深度大于才画」的半透明材质把同一份线几何再画一遍，只出被挡住的那段；Tron 隐线同一条路）。旧写法：每个槽的线多挂一份「不做深度测试、35% 不透明」的对象，共用同一份线几何；覆盖层（选中 / 悬停 / 检查）换不做深度测试的材质。拾取：选择工具调 `pickEntity` 时 `xray` = 跳过点 / 边的遮挡判定。
- 不画：软边、折线、隐藏的边。明暗：每个顶点处按硬边分扇、扇内按内角加权（`fanNormal`；硬边在平滑组里也断开）；跨平滑边和折线连续。导出 bake（`smoothNormalsOf`）同一个算法，`test/smooth-normals.test.ts` 对拍「导出的 = 屏幕上的」。

- **v0.18.7（I12，Opus 5.5 2026-10-30）软边的外轮廓**：粗线那条路（线宽 > 1 / Tron）收集边时软边、折线也进线批（`pool-mesh.ts buildEdgeRec(…, contour)`），旗 = 面数 + `CONTOUR_ONLY`（10）；着色器（`profile-line-shader.ts`，CPU 镜像 `profile-edges.ts lineKind`）里旗 ≥ 10 = 只有夹在两张面之间、又正好转成外轮廓才画，否则零宽。画池里粗线的材质（普通 / 淡出 / X 光隐线 / Tron 两种）都用这份着色器，隐线的加粗量 = 0。**代价**：粗线批多出每条软边一条实例（每条 76 字节；光滑的导入模型软边多 = 线批跟着涨，随整个模型涨）。**v0.18.8** 1 像素那条路也进：材质 = `contour-line-material.ts`（片元 three basic 原样、顶点自己写），线批每顶点多 另一头 / 两面方向 / 旗 10 个数（随整个模型涨）。**v0.18.10** 深度：面 polygonOffset factor 1 → 2（`DEPTH.faceSlope`）；1 像素线顶点里沿视线往镜头挪（贴着的面往镜头翘的坡度 × 1 像素，保底 2 像素、封顶距离 2%；`onBeforeRender` 填当前目标的像素高）；像素描边那遍判「前后错开」时让开两侧各一格坡度 × 3 的台阶（每像素多 1 次深度读）。都是每顶点 / 每像素常数，不随模型涨。

- **上岸表第 102 件（2026-11-29，Claude Opus 5.5）：引擎会画网格的点**——几何多一样可选的 `points`（位置 + 点表的行号，上传时转单精度、数组放掉）；标记多一种 `domain: "point"`（槽 `point` / `pointSelected`；不给 rows = 全部的点，给 rows = 那几行，经行号对照换成第几格）；点长什么样每帧问 `FrameInput.pointLook`（画风那一层 `src/look/points.ts`，引擎里不写数），拿到之后和叠加层的点同一个材质函数、同一套量尺（小图里按小图像素）；每个摆放每种槽一个 Points 挂在摆放的节点下（位置的换算 = 摆放的矩阵）；画风表写了排在后处理之后的，进第 8 层、描边 / 辉光之后画。碰多少：标记变了的那个摆放重建一个索引（随标的点数）；不随整个模型涨。显示还没接（第 104 件）。

## ⑧ 修复指令（`Editor.repair(kind, scope)`）

> **v0.18.40（2026-11-06，Claude Opus 5.5）**：修复窗第一次有网格体的指令（`mesh.mergeReversed`）。网格体这边不走 `repairScope` / 修复面板：指令走注册表 `runAction`（mesh 族），修复机器在网格体上只在有得修时露（`machine-window.ts` `when`）。

> **烤（⑨）两条路不合（2026-11-06 量过）**：硬表面 `bakeDefinition`、网格体 `bakeMesh` 各走各的；改走网格那条路慢 2.4–17 倍、烤的部分大 0.85–5 倍，数字见功能账 §5½，脚本 `test/probes/bench-bake-paths.mts`。

> **v0.15.9（2026-10-27 夜，Claude Fable 5.1）**：修复指令改从**指令注册表**取（`src/editor/commands/registry.ts`：`commandById` / `actionById` / `placementsAt`；修复一族的清单 = `repairs/index.ts`，含面板步骤表 `REPAIR_STEPS`）。流程的每一步没变（规划 → 估时 → 提交 → 马后炮），只是「哪条指令」从 `REPAIRS` 数组查改成注册表查，id 从 `weld` 变 `brep.weld`（插件 op 的名字不变，老复现包照开）。浮条上的修复入口 = 放置表 `contextBar` 面上的动作。

**模块化（v0.14.66，user 10-26「这些修复的东西即使可能代码量不大，但是也做成可以扔的模块化的，最好是各种命令都这样」）**：一个修复 = `src/editor/repairs/` 里一个模块（规划 + 参数 + 文案 + 菜单 + 自己那条插件指令的执行），清单 = `repairs/index.ts`（顺序 = 面板里跑的顺序：拉正 → 吸格点 → 清理碎渣 → 焊断口 → 拍平 → 软边变硬 → 补洞 → 改段数 → 恢复层级；改段数 v0.14.69 = 插件指令 `resegment`：现场认回转体（曲线登记的圆 / 网格里的正多边形硬边环）→ 按新段数造快照 → `eraseFaces` + `absorbSnapshot` → 删掉粘的时候多长出来的圈内圆盘；清理碎渣 v0.14.68 = 插件指令 `cleanup` 执行时按顺序再规划（擦悬空线 → 并短边〔拷贝上试、破面整步撤回〕→ 擦同平面硬内线），擦面和面之间的线很慢——坦克实测 `reconcileErase` 每调一次约 95 s、和擦几条几乎无关（50 条 97 s / 800 条 138 s，99% 在 reconcile；周账 F-97 ①）；**v0.14.70 起不为性能跳过**（user「不要因为性能静默不做，宁愿弹警告问yes no。诚实性问题」）：模块报 `erases`，框架按面数平方估时（坦克 3.2 万面 = 95 s 作标尺），≥ 5 s 先弹应用内确认框（做 / 不做；不做照实报），马后炮重做不再问；补洞 v0.14.67 = 只挂一张面的边围成的简单平面环、环外的面不同平面 → 沿环重描走核心 `addEdges`、结算机长面）；编辑器 / 修复面板 / 编辑条照清单遍历，指令层只有插件注册表（`registerOpPlugin`），老指令名在 `ops.ts normalizeLegacy` 里认成插件重放。守卫 `test/repairs-modular.test.ts`：核心只 import 清单和接口、模块只被清单 import。扔一个 = 删它的文件 + 清单一行。

（v0.14.64 加第五种：恢复层级，面板里排最后、默认不勾——它把几何搬进新组，前面几步按池跑，先搬了它们就看不到。）`repairScope`（有选区 = 选区，没选 = 当前物体；含子物体：组件按定义只修一次、锁着的跳过；每个池带「到当前上下文的变换」给世界格点用）→ `repairPlan`（焊断口 / 拍平 / 折得厉害的软边变硬 / 吸到格点）→ 提交（一步）→ 马后炮（含子物体 / 阈值 / 格子 / 坐标架 / 折缝 / 圆弧）。

修复面板（v0.14.56，DT6 + DT9）：编辑条「修复…」→ 右下角马前炮（含子物体 / 检查 / 四步勾选；说明行按现在的样子数每步会碰几处 + 微折软边条数）→ 应用 = 同一步里按固定顺序 吸格点 → 焊断口 → 拍平 → 软边变硬，每步按前一步做完的样子重新规划（`runRepair`，和单条指令共用）→ 马后炮改勾选重做。「检查」= 范围里弯折 ≤ 1° 的软边（折线不算），面板开着时作为 `warnEdges` 进覆盖层画橙色。四步里没有一步修微折软边（拍平从来不碰软边，DT7 拍的）——检查只负责标出来。

吸到格点（v0.14.55）每一步：规划 O(范围里的点)；拷贝上试一遍 = 整份拷池（O(池)，一次性指令不在热路径）；三角化只对会破的面。实测（node）：斜面上随机多边形吸 10 cm 格子，60 个里 58 个不退路就会破（自动折面折不平多边形），三角化退路全救回。

## 推断 / 吸附（`src/editor/solver.ts snapPoint`，悬停和落点每次都走）

一句话：**光标附近长出一堆「约束」（点 / 线 / 面，各带秩和吸附半径），挑选器按秩 → 屏距裁决，两条 1-D 约束可以合成交点。** 每段计时 = `perf.last["snap.<段>"]`（常开）。

| 段 | 干什么 | 碰多少 |
|---|---|---|
| `vertices` | 光标附近的端点（屏幕索引给超集） | O(附近) |
| `edgeTargets` / `nearSeg` / `edges` | 附近的边：线上 / 中点 / 圆心 / 延长线（充能边）… | O(附近) |
| `guides` | 参考线（1-D）/ 参考点（0-D） | O(参考几何) |
| `carriers` | 轴线、对齐线、充能边延长线；两两交点 | O(附近) |
| `guideCurves` | **参考圆 / 参考球（v0.14.62，DT50）**：弯的不进 1-D 合成器，每次只在光标附近产 0-D 点——圆上离光标最近的点、圆 × 参考线 / 附近的边 / 共面的圆、球 ∩ 画图平面那一圈上最近的点、球 × 参考线 / 边、射线先碰到的球面点（秩只比画图平面高一点；在球里面不产）。几何 = `guide-curves.ts` 纯函数 | O(圆球数 ×（参考线 + 附近边）) |
| `nearFace` / `cross` | 附近的面、面 × 面交线 | O(附近) |
| `solve` | 裁决（`solvePoint`）：ε 内的 0-D 候选才做遮挡判定（懒） | O(候选) |

- 吸附半径（`EPS`，基准 8 px 等比缩放）：点 10 / 边 7 / 参考线和参考圆 3.5 / 合成 12。参考圆和参考线同一档（窄，免得画别的东西时老被拽过去）。
- 落点之后编辑器还有一层迟滞（`Editor.applyHysteresis`）：上一帧吸住的，光标在 1.5 倍半径内继续吸住（进窄出宽）。

## ⑨ 文件（`src/format/`）

写：Scene → `scene-doc.ts documentFromScene` → `CatsupDocument` → `write.ts`（`CATSUP_*` 扩展按拍子写 + bake 出别的软件看的网格）→ glb。读：glb → `read.ts` → `migrate/`（每个子结构自己的拍子，`FORMAT` = 唯一 SSoT）→ document → Scene。演示锁住 `CATSUP_desk.locked`（v0.16.53；老 `final / finalRev` 照读照写不起作用）。**加密**（v0.16.55）：图库打开前 `file.isEncrypted()` → `unlock.ts ensureUnlocked`（busy 外弹口令、验尾部 peek）→ `file.open()` 透明解壳；保存时锁着（内存没口令）= 如实拒、改动留内存；加密 / 解除 = `file.encrypt / decrypt`（库：先本地后云 If-Match）。加可选键 = 该子结构 minor +1 + 冻结样本（`scripts/freeze-format-fixtures.mjs`）。

---

## 剩下的随整个模型涨的点（按严重度）

1. ~~**擦边重算全部平面**（② 最后一步）：1.2 万三角擦一条边 11 s。~~ **v0.15.4 局部化，坦克 76 s → 45 ms**；剩一次 O(E) 扫边挑被碰平面上的边。
2. **预演整池拷贝**（⑤ `live.clone`）：4.9 万三角每帧 60–115 ms（渲染那半 v0.14.52 已改成只碰改过的；拷贝那半 = 内核事务回滚，等 Fable 审）。
3. 结算 `touched.planes` 扫全部平面（已用包围盒先筛）：全合并坦克（1.35 万平面）每步 1–3 ms。彻底去掉要给平面加空间索引（多占内存、要维护）——v0.14.58 没加，交 Fable 审（家族周账 F-97½）。`⑪a layerSegs` v0.14.58 改成只看新段附近的边（空间网格），不再扫全部边。同一次量到的推拉大头 = `touched.scope`（影响域：被碰平面上的面）20–33 ms，不是扫全图，但也交 Fable 一起看。
4. OBJ 导入不认折线（Blender 来的不平 n-gon 现在只收边段）。

并到 DT92「初中」（WASM / 数据布局）还是先做，等 user 定。

## 追记 2026-10-27 夜（v0.15.10，Claude Fable 5.1）：mesh 池进渲染 / 拾取 / 吸附

渲染（⑦）和合成视图 / 拾取 / 吸附读内核的那一步改成只认契约 `scene/kernel-view.ts`：`Scene.viewOf(pool)` 派发——brep 池给内核本身（零改动），mesh 池给 `mesh/mesh-view.ts` 的派生视图（表按 rev 缓存 O(n)、改动日志是内核自己的 → 渲染缓存对 mesh 也是增量：挪一个点只重建它周围 3 张面，测过）。mesh 池的渲染多一个分叉：单面 → FrontSide 材质（剔背面）。随模型涨的新点：mesh 视图的派生表重算 O(mesh 大小)（每次 rev 变一次；增量重算 = 以后）。

## 追记 2026-10-27 夜（v0.15.11，Claude Fable 5.1）：文件流程的网格体分叉

保存：mesh 定义 → `meshDocFromKernel`（去空位重编，O(mesh)）→ `encodeMeshItem`（八个 bufferView）+ `bakeMesh`（三角化 O(面数)，给别的查看器）。打开：`decodeMeshItem`（拍子 → 多边形；没 faceStart = 老三角汤 → 每三角一面）→ `kernelFromMeshDoc`（addVertex / addFace O(mesh)；坏环拒开）。brep 定义的那条流程一字没动。

## 追记 2026-10-27 夜（v0.15.12，Claude Fable 5.1）：导入 → 网格体；转换指令

导入（⑨ 文件 / 导入那条）：`castImport` 不再三角形 → 膜，而是每三角一张网格面 + 按角度软 / 平滑（O(三角数)，不再过结算机 = 导入快了）；op 载荷 = 网格载荷；老复现包带膜的照装。新流程「转换」：选中组件 → 物体族指令规划 `castDefinition` → 一步提交；mesh → brep 走 `kernelFromTriangles`（O(三角数)，约 9000 三角 / 秒）+ 共面软边擦边 MERGE（局部化，O(影响域)）；brep → mesh O(面数)。

## 追记 2026-10-27 夜（v0.15.14，Claude Fable 5.1）：预演流程「每帧拷内核」那一步换了

预演（⑤）：以前每帧 `kernel.clone()`（随整个模型涨：9600 膜 66 ms）→ 现在 `Editor.shadowKernel()`：第一帧拷一次，之后每帧 `shadow.rewindTo(真身, mark)`（随上一帧改动量涨：挪一个点 0.32 ms）再跑动词。真身的 rev 变了（提交 / 撤销）或日志丢段 / 全局结算模式 → 重新拷。还随整个模型涨的点：第一帧的那一次 clone。

## 追记 2026-10-27 夜（v0.15.15，Claude Fable 5.1）：提交 / 撤销流程换底子

提交（⑥ 每步之后那条）：以前 = 在真身上 applyOp + 每 8 条整场景 clone。现在 = 拷这个池的内核一份当影子（O(池)）→ op 在影子上跑 → `swapTablesWith`（O(1)）→ `deltaAgainst` 抽触碰集（O(触碰)）→ 记录进栈（+ 一份骨架 O(定义 + 实例)）。结构型 op（建组 / 建组件 / 炸开 / 导入）整份 clone（O(模型)，少见）。撤销 / 重做：差量交换 O(触碰) + 骨架换对象；不再重放。选区变化：0 条 op 的一步。还随整个模型涨的点：提交时那一次拷池（列式后收口）、结构型 op 的整份拷。

## 追记 2026-10-27 夜（v0.15.16，Claude Fable 5.1）：动作路由那条流程 + 网格体的提交记录

- **新共用流程「动作 → 指令调用」**（`Editor.runAction`）：动作 id → 路由表（每种单位一条指令）→ `unitsOf(kind)`（brep / mesh = 活动池 + 几何选区，O(选区)；object = 选中的实例，O(选中数)；perDefinition 的按定义去重）→ 每个单位 `plan`（O(单位的选区)）→ 全部 op 合成一步提交 → 提示 = 各指令的 done 连起来 + 跳过的种类。亚种：只路由 brep 一种 → 修复那条路（作用域 / 含子物体 / 擦线估时）；只路由 object 一种 → 物体那条路（估时 / 去重）。
- **mesh 族的提交**（⑥ 每步之后）：`meshMove` → 拷网格体内核（O(网格)，类型数组）→ 在影子上写位置数组（O(挪的点)）→ swapWith O(1) → 记录 = 旧表；撤销 = 整表互换 O(1)。
- **选区步的记录点变了**：以前在 afterSelect（步深 0 才记）；现在在 step() 结束（没 op 的步才记）——点选 / 框选一次 = 一步 0 op 记录，O(选区) 的快照。
- **进网格体池**：`enterPool` 多一次 KindDef.modes 查表（O(1)）+ 切工作台；选择的点击族在非 brep 池走 `selectExpandView`（KernelView：一下 O(1)、两下 O(环)、三下 O(连通块)）。

## 追记 2026-10-27 深夜（v0.15.17，Claude Opus 5.5）：自由建模工作台的取量型工具（挪 / 转 / 缩 / 拉）

- **预演**（⑤ 那条的网格体亚种）：工具的 `liveMesh` → 编辑器拷一份活动网格体内核（O(网格)，类型数组）→ 在拷贝上跑同一条 op 的算子（挪 / 转 / 缩 = 写 O(目标点) 个坐标；拉 = 挤出 O(区域) + 平移新点）→ `meshViewOf(拷贝)` 当活动槽画（视图派生表按 rev 重算 O(网格)）。brep 那条（影子 + 倒带）不动。
- **提交**：一条 `meshMove` / `meshExtrude` → 撤销记录 = 网格体整表互换（v0.15.16 那条）。拉在提交前先在副本上跑一遍拿新 id（确定性：同一份内核 + 同一组参数 = 同一批 id），提交后用 `ToolCtx.setSelection` 把新几何放进选区。
- 拖动量在「过轴心、垂直视线的平面」上量；锁轴 = 投影（不用 `applyLock` 那条射线–轴线最近点，那条在轴贴近视线时会暴涨）。
- 还随整个模型涨的点：每帧拷整份网格（几千面以内毫秒级；大网格要倒带版，同 brep O1）。工具定义表 = `ai-docs/20261027-freeform-tools.md`。

## 追记 2026-10-27 深夜（v0.15.19，Claude Opus 5.5）：预演的合成视图缓存键加影子 rev；网格 rev 全局时钟

- ⑤ 预演：合成视图（`Editor.worldView`）按「编辑器版本 | 影子身份 | 上下文 | 叠加 | 格子 | 隔离」缓存；v0.15.14 起 brep 影子同一对象每帧倒回复用 → 键里加**影子的 rev**（每帧倒回 + 跑动词都是新号）。不加 = 拖动中一直拿第一帧的视图、渲染器的重建键（视图身份 + 版本）也不变 → 屏幕停在旧帧（user「拖动矩形的时候显示也不对」）。网格体预演每帧新拷一份，身份本来就变。
- 网格内核的 rev 改成全局递增（和 brep 的 revClock 同）：撤销整表互换后再做不会撞旧号，按 (内核, rev) 缓存的视图 / 合成视图 / 渲染不会给旧几何。
- 渲染缓存（`pool-mesh.ts`）：差从「画那一刻存下来的日志族谱」算，不再事后读 src.changes（提交 / 撤销会在内核对象之间整份换日志）。

## 追记 2026-10-27 深夜（v0.15.25，Claude Opus 5.5）：菜单指令带马后炮；改原点的撤销记录

- 「动作 → 指令调用」（`Editor.runAction`）两处改：① **单位只取一次**（`unitsFor` 在步开始时算好，马后炮按新参数重做时用同一批——上一次做完的选区已经换成结果了）；② **从菜单点的、只路由到一条、带参数的指令自动给马后炮**（⑥ 那条：`undoN` 刚才的几条 → 按新参数再 `plan` + 提交）；带参数调用（api / 搜索）不开界面。指令的默认值可以看这次的单位（`Command.defaults(env, units)`；插入的宽度 = 最小面上限的五分之一，O(选中面的边数)）。
- 新指令：`mesh.inset`（右键面 → 插入；`meshInset`，O(选中面的点)）、`mesh.originToSelection`（右键 → 设置原点到选择中心；一条 `setAxes`）。
- `setAxes` 落在定义根上（换组件 / 网格体的原点）：内核层 `retransformDefinition` 多一个网格体分支（每个点乘 M⁻¹，O(网格的点)；每份实例补 M，O(场景实例数)）；**撤销记录从骨架改成整份场景拷**（O(整个场景)，少见操作）——骨架记录共享内核，撤销只换回实例矩阵、几何留在挪过的地方 = 世界里错位（v0.15.15 起的 bug，测试 `test/draw-frame.test.ts` 钉住）。还随整个模型涨的点：这一条的撤销记录（整份拷）；要省就给它做「定义换坐标」的专用自反记录（只记 M）。
- 右键「新建」只在自由建模；硬表面那条「新网格体组件」流程（op `addMeshObject`）撤了。

## 追记 2026-10-28（v0.15.33–34，Claude Opus 5.5）：网格体的默认平滑 + 导出法向

- **「这条边平滑吗 / 画线吗」只问一处** `mesh/edge-smooth.ts`（`edgeSmooth` / `edgeSoft`）：手标优先，没手标的按网格体的「默认平滑」（按角度 / 全部平滑 / 全部是棱）。读它的：`mesh/mesh-view.ts` 的软 / 平滑表（→ 渲染、拾取、吸附）、`bakeMesh`（导出的线和法向）、`scene/kinds.ts` 转换、`import-build.ts` 导入。改默认平滑 = `MeshKernel.setSmoothDefault`：所有边和面记进改动日志、rev 涨 → 视图表重算 O(mesh)，渲染整池重建一次（不是每帧）。
- **导出（⑨ 保存的 bake 那半）**：`bakeMesh` 改成「内核 → 视图 → 每个材质一组」：三角化走 `triangulateFace`（按面自己的绕向，v0.15.33 修一半三角朝里）；每个角的法向 = 渲染同一个分扇函数（`scene/fan-normal.ts`，棱两侧分开、平滑区共用），角按「顶点 + 量化法向」去重 → 每组自己的 POSITION + NORMAL；线 = 画线的边（不平滑的 + 裸线，隐藏的不出）。O(角数)，随这个网格体的大小涨（保存时一次）。
- **右键「手标 ›」「默认平滑 ›」** = 注册表 mesh 族指令 → op `meshEdgeMarks` / `meshSmoothDefault` → 走网格体那条撤销记录（自反交换，O(这个网格体)）。挤出面的帽子 / 区域内部的新边带原来的手标（`extrudeFaces` inheritMarks），插入不带；溶解二度点并出来的边手标取交集。
- **自由建模显示**：正在编辑的网格体的平滑边 = 一层淡线（`render3 softEdges`，键 = 合成视图身份，几何变了才重建，O(这个网格体的边)）；拾取对这个池放开平滑边（`softActive`）。

## 追记 2026-10-28（v0.15.37，Claude Opus 5.5）：倒角

- **倒角** = 网格体 op `meshBevel` / `meshBevelVerts` → `mesh/ops/bevel.ts`：先按原位置算全部新点（每个端点绕一圈排角，O(端点的度)）、再一次性改受影响的面的环、补倒角带和角上的补片、删掉没边的老点。碰的东西 = 倒的边两端那些点的一圈面（随这次改动涨，不随整个网格涨）；撤销走网格体那条记录（自反交换，O(这个网格体)）。
- 入口三个、同一条 op：右键指令（`mesh-edits/` 规划时在副本上倒一遍拿新面 id、算夹宽，带马后炮）/ 插入那一格拖（预演每帧在影子上倒一遍）/ Ctrl+B 键盘起手（同一个工具）。
- 拾取：自由建模点的半径常量（`MESH_VERT_HIT_PX`），挤出 / 插入没选区时只认面（`pickFace`，射线最近的面，O(光标附近的面)）。

## 追记 2026-10-28（v0.15.38，Claude Opus 5.5）：网格体镜像

- **镜像编辑** = 提交口（`Editor.commitIn`）改写 `meshMove`：配对（空间散列，O(这个网格体)）→ 对面的点补进同一条 op（进日志的是改写后的 = 重放一致）。预演：影子上同一道（每帧 O(这个网格体)）。
- **强行对称** = 提交口在这条 op 之后、同一步里补 `meshSymmetrize`：先拷一份「之前」判动了哪边（O(网格体)）→ 已经对称就不补（不乱换另一半的 id）→ 否则删另一半、镜回来（O(网格体)）。撤销一下 = 两条一起撤。随整个网格体涨：每一步一次 O(网格体)，网格大了再说。
- **护栏**：镜像编辑开着、要提交改拓扑的 op → 工具提交口挡下（这一下工具自己的提示 / 选区不作数）→ 应用内确认 → 关掉镜像、新的一步提交同一条 op。右键指令 / 删除在入口问。

## 追记 2026-10-28（v0.15.39，Claude Opus 5.5）：细分

- **细分** = 网格体 op `meshSubdivide` → `mesh/ops/subdivide.ts catmullClark`：先读出全部新点（面点 / 边点 / 点）和新面，再清空、按「点 → 边点 → 面点」的顺序加回来（id 全重编，改动日志照常记）。O(角数)，随整个网格体涨，每次 × 4；面数估到 20 万以上先问（指令的 estimate）。撤销走网格体那条记录。
- 网格体指令的单位：没选区 = 整个网格体（sel = null），指令自己决定要不要选区。

## 追记 2026-10-28 晚（v0.16.5，Claude Fable 5.1）：挪点在镜像下的纪律（设计稿 `20261028-mirror-redo-design.md`；账本 UX31）

- **提交口 `Editor.commitIn` 改写 `meshMove`，两种模式都走**（以前只有镜像编辑改写、强行对称不碰）：`mesh/mirror.ts mirrorMoves(m, moves, axis, mode)` 按挪之前的位置分边 → R1 中缝上的点钉回镜像面 → R3 想穿过去的夹在面上 → R2 落到中缝的点和孪生点（+ 落点处本来就有的中缝点）并成一个 → 镜像编辑另外补对面的点。碰多少东西：配对 O(这个网格体的点)，其余 O(挪的点)。
- **并点 = 同一步里紧跟的 `meshMerge`**（op 加了可选 `to`：并到落点，不是中心），`mirrorMerging` 旗让这几条不各自触发对称化；然后才是整步最后那一次 `meshSymmetrize`（强行对称）。撤销一下 = 挪 + 并 + 对称化全回。
- **预演同一道**（`mirrorPreview`）：影子内核上做同一套钉 / 夹 / 并（`mergeVerts` 在影子上），拖到中缝眼睛看到的就是并好的样子；松手前拖回去 = 影子从真身重算、自然分开。
- **对称化多一步 R4**（`symmetrize` → `removeSeamWalls`）：整张躺在镜像面上、每条边都夹在 ≥ 3 张面之间的面（镜完变成夹层）删掉；孤零零躺在镜像面上的平面不碰。`sideOfChange` 挪到中缝上的点按它来的那一边投票（不然对称化会把这一边删了）。
- **披露**：并了几处 / 夹住几个 / 对面找不到几个进提示行；工具拖动那条路在步结束（`closeStep`）补一条。
- 已知边角（设计稿 §5.5）：落在中缝一条边的中间（不在点上）这版不劈那条边，面会捏一下。

## 追记 2026-10-28 晚（v0.16.6，Claude Fable 5.1）：对称属性进文件

- 「对称」（镜像编辑 / 强行对称 + 镜像面）= `Scene.meshMirrors`（按定义 id；克隆共享 = 不进撤销）→ 写文件时进 mesh 项 `mirror`（`CATSUP_mesh` 1.1 → 1.2，可选键；老读者提示一次照开）→ 读回来填表。改设置 = `Editor._revision++`（存盘钮亮）。碰多少东西：O(网格体定义数)。

## 追记 2026-10-28 晚（v0.16.8，Claude Opus 5.5）：⑨ 文件分成「工程」和「模型」两条（导出设计稿 `20261028-export-design.md`；账本 UX39）

- **工程**（保存 / 另存 / ☰「导出工程文件」）= 同一条：`Session.encode()` → `writeCatsup`，后缀 **`.catsup`**（老 `.glb` 工程照开、改名保留后缀；认工程靠内容 `CATSUP_document`）。「导出工程文件」= `encode()` 逐字下载，永不清脏。碰多少东西：照旧（随整个模型）。
- **模型**（☰「导出模型…」模态 sheet → glb）= `writeGltfModel(doc, { textures, lines, only? })`：只写 glTF 2.0 core——只烤够得着的定义（整个模型 = 从根往下；选中的物体 = 从那几份往下）、节点树、材质（贴图可关）、LINES 可关；不写 `CATSUP_*` / 缩略图 / 参考牌组 / 携带键 / B-rep 流。bake 加 `BakeOptions.lines`。碰多少东西：随导出范围。OBJ 照旧走 `obj-io.ts`（整个模型）。
- 名字：`src/app/doc-names.ts`（`docSuffixOf` / `bareName` / `fullName(dir, stem, ext = .catsup)`）；云库种类表两行同一个 kind（`.catsup` 新、`.glb` 老，`app-store.ts DOC_KINDS`）；新名字查占用时同主干的 `.glb` 也算（不造双胞胎）。

## 追记 2026-10-28 晚（v0.16.9，Claude Opus 5.5）：放置表吃左柱和 ☰

- 左柱 / ☰ 的「放哪、第几」= `src/controller/placement.ts` 一张表（纯数据，node 直测）；`main.ts renderSlots` / ☰ 的 `items` 按表画、`menuRow(id)` 给每行长相。每次渲染 O(表长)，和以前一样。注册表的放置面加了「谁画」的登记（`SURFACE_RENDERERS`）。

## 追记 2026-10-28 晚（v0.16.10，Claude Opus 5.5）：自由建模按下三分法

- 「按下作用在什么上」（`tools/selecting.ts pressTarget`）多一次按下处拾取（有选区时也拾，O(1) 一次 pick）+ 「在不在选区上」判定（O(选中面的点 / 边)）；换选区不在按下时做，挪到三把工具的落定里（`adoptPress` → 同一步里先换选区再 commitOp）。

## 追记 2026-10-28 晚（v0.16.11，Claude Opus 5.5）：套索

- 框选那条路的命中换成「区域」（`marquee.ts ScreenArea` = 框 | 套索，`areaTest`）：每个顶点投影一次 + 区域判断（框 O(1)、套索 O(轨迹点数)，轨迹 3 px 一个点）；遮挡判定同框选。随模型涨的点没变（还是全体顶点投影一遍）。


## 追记 2026-10-29（v0.16.49，Claude Opus 5.5）：软编辑笔刷

- **走哪条**：⑤ 预演的网格体亚种（`liveMesh` → 拷活动网格体 → 写位置数组）+ ⑥ 提交 `meshMove`（和挪 / 转 / 缩同一条，镜像编辑在提交口改写）。笔刷自己只管「这一笔碰了哪些点、现在在哪」（`MeshBrushTool.stroke.pos`）。
- **每一下（dab）**：打光标下的面（拾取 O(屏幕索引那一格) + 那张面扇形三角求交）→ 半径里的点（**扫整个网格体 O(V)**，按现在的位置量）→ 按种类算新位置（鼓起 / 压平要点的法向 = 连着的面 Newell，O(邻面)；抹平要邻接表，第一下建一次 O(E)）。一次拖动事件按 ¼ 半径的间距可能刷好几下。
- **还随整个模型涨的点**：每一下扫全部点找半径里的（O(V)）；每帧预演拷整个网格体（O(V)）。几千点无感；上万点再按屏幕 / 空间索引筛（先量再优）。

## 追记 2026-11-03（v0.18.20，Claude Opus 5.5；家族工单 C）：开机 / 醒来的闸门 + 换字节的罩子

- **开机（挂了库）**：`cloudGate.run("boot", { before: localBoot })` = 罩住（第一帧就有「先离线用」）→ 口令 + 本地恢复（零网络）→ `renewSilently`（首次 initAuth + 静默续签）→ `session.checkCloudOnce`（干净 → `pullIfClean`；有没传的改动 → `open()` = 回执自愈 + 真分叉才弹面）→ 放行 / 闸「网盘没连上」。没挂库 = 老路（本地恢复 → initAuth），零闸。碰多少东西：一次 token + 一次 meta，不随模型涨；拉取时随文件大小。实测（无头，假 Graph）：开机罩子约 90 ms、醒来约 5 ms；问云端硬超时 8 s。
- **醒来**（`visibilitychange` + `pageshow`）：同一套；30 s 内刚核对过 = 不罩（`recheckMs`）；已选离线 = 不罩、静默试一次重连。回前台的 `refreshOpenDoc` 和闸门共用一趟（`refreshRun`，闸门加入并等它）。
- **换字节的罩子**（同步闸门，`ui/sheets.ts openSyncGate`）：`pullIfClean` 的 `onReplaceStart` + 冲突面选「云端覆盖本地」（`conflictGate.onTakeCloud`）两个入口；罩到整份重载完。半路「先离线用」= 画布改挂分叉（`forkCanvas`，复用 lazy：没改不产生文件），加密件放下画布（分叉会写明文）。
- **离线继续**：`user-offline.ts` 一个内存布尔接进库的 `isOnline`，库一条网都不打；回来 = `dirty.pushAll`（If-Match，撞上的留脏进「要处理的」）→ 老的 `afterCloudReachable`。设计稿 = 家族根 `ai-docs/20261103-cloud-gate-design.md`；报告 = `ai-docs/20261103-rulebook-adoption-report.md`。

## 追记 2026-11-03（v0.18.21，Claude Opus 5.5；家族工单 C2）：崩溃影子这一帧写什么 + 黑匣子总闸 + 封面作废 + 全部导出

- **崩溃影子**（`tick` 空闲 30 s 且手上没有一下没收 / `flushForHide` / `prepareForRedirect` → `session.snapshot`）：不叠（`snapRun`，封口要跑 7z；redirect 帧等前一帧落完）→ `encode()` O(模型) → `shadowFrame`（`shadow-seal.ts`，这里决定写什么）：普通模型 = 原字节；解开的加密件（`seal`）= 同一口令封成容器（7z，O(模型)；小模型实测 419 ms，主线程）；口令忘掉了 = 这一拍不写，这一版记过不再试，说一次 → `crashStore.put`（session 里只此一处，守卫核）。
- **恢复**（`crash-recovery` → `adoptRecovered`）：字节是容器 → 问口令（取消 = 记录放回）→ 解开后只当临时模型、带着 `seal`，**不走** `<名>-恢复` 进图库。不是容器 → 照旧。
- **黑匣子**（`debug-log.ts` 的 `record` / `note`）：写入前一律过 `noCoords`（三元组和 JSON 的 x/y/z）；`traceLine` 的失败行 = 动词 + 条数 + 大致字节数，不序列化 op。复现钥匙留在内存的 repro 盒。
- **加密 / 解除**（`encryptCurrent` / `decryptCurrent` 成功后）→ `thumbChanged` → `galleryHost.invalidateThumb`：图库没挂也先挂上再清（否则空操作，明文封面留在缩略库）。图库卡片菜单的加密走库自己的动词，库本来就清。
- **全部导出**（图库顶上披露条，没登录时才在）：`export-all.ts` 走 `watchFolder` 第一帧逐夹列（跳过纯云端的）→ 加密件 `getEncryptedBlob` 原样搬、明文件 `open` → 打成一个 zip（`level: 0`，O(全部模型字节)，全在内存）→ `deliverFile`。拿不到的进名单，回执照实说。
- **手腕状态行**（`hud.status` → `withSyncStatus`）：只有 VR 读；不在线且登录过 → 前缀「离线 · 还有 N 份没传上去」；份数是 `paintOfflineBar` 里异步取的那份。
- **还随整个模型涨的点**：解开的加密件每次留影子都全量 7z（空闲时才做，但会占主线程）；全部导出吃内存 = 整个图库本地字节。

## 追记 2026-11-03（v0.18.22，Claude Opus 5.5；家族工单 C3）：什么时候推

| 时机 | 走哪条 | 落本地 | 推 |
|---|---|---|---|
| 空闲 30 s 且脏且手上没有一下没收（`tick`；「手上」= `controller/hand-busy.ts` 的名册：编辑器的手势、画画的一笔，2026-11-11） | `save({ implicit })` | ✓ | 在线且登录 |
| 切走窗口 / 切后台（`flushForHide`） | `save({ implicit })`，脏或待推才做 | ✓ | 在线且登录（**C3 起**；以前只落本地） |
| 待推没推成（`tick` + `shouldRetryPush`） | `save({ implicit })` | 重写一遍 | 页面可见、在线、登录、没有真分叉；节奏 30 s，推成或刚回线清零（**C3 起**） |
| 点「有新版本」/ 强制更新（`flushBeforeReload`） | 脏 → `save({ implicit, localOnly })`（不设时限）→ 待推 → `save({ implicit })` 最多等 5 s | 脏才写 | ✓（**C3 起**）；干净的模型什么都不做（以前无条件写，干净的也标脏） |
| `pagehide`（`flushForPageHide`）/ `beforeunload` | `save({ implicit, localOnly })` | ✓ | **不推**（页面要走了；守卫核） |
| 人点保存（`smartSave`） | `save()` | ✓ | 不脏也推（「让时间戳走字」，没动） |

- 自动的这几条（`implicit`）撞上云端都不弹模态面，横幅接手；只有人点保存 / 处理… 才弹。
- **每条推都是 O(模型)**：`encode()` 全量 + 整份上传。切走窗口时脏才做，所以不随切换次数涨；网络失败的重试 30 s 一次。
- 没做：开机补传一次（等 user）。所以页面走的时候没推完的那份，下次开机还是「没同步好」，人在面里选。

追记 2026-11-11（v0.19.31，Claude Opus 5.5；统筹审过两轮）：**人要离开（图库里点新建 / 打开别的，`leaveGate`）** = `save({ implicit, leaving })`。先等正在存的那一次存完；问和说照人点保存（丢过东西 = 先问三选、锁着 / 写盘出错 = 说一句、撞上云端 = 弹面）；推不推照心跳（人说过先别传的不替他传）；存成了不多说。丢过东西选「另存一份再走」：明文 = 存成同一个文件夹里的「<名>（副本 时间）」，**库回执 + 读回来字节数对得上才放人走**（`copyIntoGallery`）；加密件 = 下载副本，再问一次走不走。写盘出错的原始报错只进调试日志，人话那句照弹。碰多少东西：照旧 O(模型)（一次 encode；另存多一次 encode + 一次读回）。探针 `probe-leave-gate`。

## 追记 2026-11-03（v0.18.24，Claude Opus 5.5；家族工单 C4）：回来问一次 + 加密作品出门

- **回来问一次**（`offerPushLocalOnly`；规则书 §1 第 15 条）：开机登录好 / 网回来 / 从离线回来 → `afterCloudReachable`（快进 → 排空删除队列）→ 开着的这份先推（心跳那一下）→ 还有没传的 → 面「有 N 份没传上去，现在传？」（`lockSyncGate`，Esc = 稍后，一页一次）→ 现在传 = `dirty.pushAll`（全仓唯一调用点，守卫核；O(没传的份数 × 每份大小)）→ 没传成的带名单带「去处理」。稍后 = 留在「要处理」。平时的心跳推（上面「什么时候推」那张表）不变。
- **加密作品出门**（`chooseExitForm`）：导出工程 / 另存到磁盘先问形式，默认容器。图库家 = 把没落本机的落下，搬 at-rest 容器（O(文件)，不解不封）；解开的本地件 = 同一口令 7z 封（O(模型)）。加密文件家写回只写容器，口令忘掉就不写。glb / OBJ / 复现包 = `confirmPlainExit`，下载前明说，取消不导。
- **更新重载**：面开着不计时，关了再给 ≤ 5 s（`isAnyFaceUp` / `faceGeneration` / `whenFacesClosed`）。强制更新仍是 4 s 上限（人是来解卡死的）。

## 追记 2026-11-04（v0.18.27，Claude Opus 5.5；功能账 §3 第一节）：图库的家 + 搬家

- **挂库**：开机只有一条路——名册里上次是文件夹（`gallery-home.ts bootFolderEntry`，没选过文件夹的设备不开名册库）→ 只查权限 → `app-store.ts attachFolderHome`（folder provider，dbId 一源一库）；否则照旧（`gallery-attached` → 网盘那个库）。换家 = 记名册 → `location.reload()`，不热切换。文件夹家不走闸门、不走登录路；「这次推不推」统一问 `canPushNow()`（文件夹 = 权限在不在）。
- **入口**：点「图库」→ `openGalleryFromUi` → 等登录探测（≤ 3 s）→ 数一遍浏览器里的旧模型 → `currentHomeState()`：没有家 = 选家面（不建 store），有家 / 还有没搬的 = 开图库。
- **搬家**（`main.ts runMove` → `home-move.ts moveToHome`，每份）：读旧库 at-rest 字节（随旧库份数涨）→ 先读夹里同名（同字节 = 算写好）→ `mode:"new"` 写 + 推进夹（撞名换「 (n)」）→ 从夹里真的读回、逐 4 MB 块比 → move 类才 `trash()` 旧库那份（旧库实例永远离线：不会排云端删除）。开销 = 每份两次夹内读 + 一次写，和库里别的模型无关。
- **数旧模型**（`legacyScan`）：文件夹家时另开一个离线旧库实例走遍文件夹的本地帧再 dispose（随旧库份数涨；退役后不再开）。
- **Fable 审后补（同日）**：搬完 → `carryVerifier`（有加密件才看；源库 app-state 读一条 → 新家 app-state 和夹里对一次 → 没有才原样写 + 再对一次推进夹 + 落本机）。退出登录：`flushLocal` → 关图库 → `auth.signOut()`（库还活着，清云端列表缓存）→ `disposeStore` → `session.detachFromGallery()`（家 → 临时，内存里的模型不动）→ 锁 + 忘。

## 追记 2026-11-04（v0.18.29，Claude Opus 5.5）：文件流程的身份换算（⑨）

- **读**：`read.ts` 先读材质（铸 / 收 GUID）→ `migrateExtension("CATSUP_definitions", …, { materialGuids })`（6.x 走 `migrate/definitions.ts`：先按旧 id 去重，再铸 GUID、把序号换成 GUID）→ 定义 → 素材架（引用悬空的丢掉、记一笔）。
- **文件 → 运行时**（`scene-doc.ts sceneFromDocument`）：GUID → 数字句柄现发（定义、组、实例按文件顺序；材质 = 表下标）；槽表的值 GUID → 材质下标。句柄只活这次会话。
- **运行时 → 文件**（`documentFromScene`）：反过来；**撤销栈、op、拾取、结算、合成视图一律还是数字句柄，这条热路径零改动**（计划书提案 P1）。
- **写**：`write.ts` 内部按 `definitionIndex(doc)` 查表给烘焙排 mesh，下标不进文件。
- 还随整个模型涨的点没变；多的只有读写时每条目一次 Map 查找。

## 追记 2026-11-04 老文件怎么走

打开 6.x 文件：GUID 现铸、不标脏、不写云（`probe-update-conflict` 场景 1：更新后网盘写 0 次、eTag 不变）；用户真改了、存了才定下来，同一份老文件两台设备各铸各的，只有真存了才算改动，走库的正常冲突面。

## 追记 2026-11-04（ID-2b，Claude Opus 5.5）：单面 / 双面第四版

面的每一侧存一个值 = 材质 / 默认正面（槽缺）/ 默认背面（槽表值 −2，文件里内置 GUID）。规矩和为什么 = 计划书 `20261104-identity-foundation-plan.md` §2.9 / §9。

| 操作 | 走哪条 | 亚种参数 |
|---|---|---|
| 工具画线 / 矩形 / 圆 / 偏移，VCB 改尺寸 | `editor.withFront`（`op-locks.ts`）→ `commitIn` → `addEdges` → `kernel/face-sides.ts settleNewFaceSides` | `front` = 从视线算的方向（池本地；桌面 / VR 同一个 `PointerFrame.viewDir`） |
| 工具推拉，VCB 改距离 | 同上 → `pushpull` | `front` + `seed` = 被推的面：底面没朝向时先定它再灌 |
| 跟随、挪点 | `applyOp` 里 `sideNewFaces` | 只看邻面，不带 `front` |
| 修复的造面（补洞）、OBJ 导入喂线段、老复现包 | `commitIn` 直走 | 没 `front`：有邻面跟邻面，没有 = 不写 |
| 自由建模 F 造面（`mesh.makeFace`，v0.19.101） | 注册表动作 → `meshFill` / `meshMakeFace` | 朝向在计划里定（邻面 / 眼睛），写进点序；指令只照点序造、再核一遍会不会坏（挂三张面 / 共线 / 已有） |
| 粘贴、炸开、镜像、导入 | 不走这条 | 载荷自带的层原样（有意的两面都出不被改） |
| 涂默认背面 / 默认正面 | `paintFaces`（`material: −2` / `null`） | `sides` |
| 翻面 / 统一朝向 / 自动朝外 | `repairs/orient/` 规划 → `flipFaceSides` + `paintFaces` | 用户点了才跑，一步撤销 |

- **新面两侧**：`settleNewFaceSides`。碰的是这批新面和它们一圈邻面（O(新面 × 环边)），不随整个模型涨。按轮推：同一轮一起定，和遍历顺序无关。
- **并面**：`faceLayers.backSlot` 由 `poolOf` 在每条指令前告诉内核；`MERGE` 时朝向跟第一张有朝向的面，不产生双背面。
- **屏幕**：`pool-mesh` 把两侧颜色烤进顶点。默认背面 = `PALETTE.faceBack`（灰蓝）；演示锁（`editing = false`）/ 风格预览（画风不是线稿）颜色给负值 = 着色器丢弃，两侧都丢的面不进缓存。`env.backLook` 变 = 全量重建，O(模型)，只在切换看法时发生。内置有自己的 uid，所以把一侧从默认正面改成默认背面会走增量重画。没做：AO 的深度那一遍仍看得见被剔的面。
- **烤（⑨）**：`bakeDefinition` 按侧出，`sideOut` 一处判。一张面最多两组三角，O(面数)。没平滑组的默认正面还走省流档（共享顶点，靠绕向）。
- **转网格体**：`brepToMesh` 按侧出面，两层共用点（和导入焊点一致），不再跑 `recalcNormals`。两层的边挂 4 张面，环切 / 平滑跨不过去，转换提示里写了个数。**转回硬表面**：`carryMeshSides` 按三角形认回膜（内核按三个点去重，重合反向的两张自然成一张），先落两侧再并共面。
- **导出表单**：`exportSideCounts` 先 `documentFromScene`，O(模型)，每个范围只算一次、打开表单才算。选择跟文件走（desk 1.4），改了不标脏。
- **还随整个模型涨的点**：导出表单的说明行（上面）；切换看法时的全量重建；`planOutward` 全池跑一遍（用户点了才跑）。

## 追记 2026-11-04（v0.18.32，Claude Opus 5.5）：预演 = 同一条指令在影子场景上跑（身份地基 ID-2c C1）

⑤ 预演改了入口，上面 ⑤ 和网格体亚种里写的「工具在拷贝上调动词」「`liveMesh`」「`mirrorPreview`」都已退役：

1. 工具 `live(ctx, preview)`：造这次手势会提交的那条 op（`opFor`，和提交同一段代码），交给 `preview`。碰多少：O(这次手势)。
2. `Editor.previewApply`：`withFront` → `prepareOp`（工作流亚种 + 镜像改写，和 `commitIn` 同一段）→ 锁检查（锁着 = 不画、提示行说）→ `previewableIn` 硬门 → `previewVariant`（唯一差别：推拉落地不湮灭）。
3. 影子场景 `Scene.shadowOf(池, 影子内核)`：骨架拷贝（定义 / 实例 / 组 / 槽表，O(定义 + 实例 + 组)，**随模型涨，和合成视图同一个量级**）+ 活动池换影子内核（硬表面 = 拷一次每帧倒回 O(触碰)；网格体 = 每帧拷一份 O(V)，没变）。
4. `applyOp(影子场景, op)`：走 ①，带 `sideNewFaces` = 预演也算两侧。按坐标寻址：`resolveVertex` O(1)、`resolveFace` 只看第一个角上的面（以前全表扫 O(面)，每帧走就成了新的「随模型涨」）。
5. 网格体多两步，和提交同一套：并点 `mergeOp`、强行对称 `meshSymmetrize`（劈不开 = 预演照原样）。
6. 画：`WorldView` 的 scene 用影子场景，provider 从它取材质 = 预演开的默认背面槽就在它的槽表上，没有临时号。预演开了槽、松手取消 = 那具身体的槽表签名变短 = 池网格全量重建一次（只在这个定义第一次出现默认背面时）。

镜像会话（`beginMirror`）的预演同一条路：`mirror` op，组件走副本槽。实测见计划书 §13。

## 追记 2026-11-04（v0.18.34，Claude Opus 5.5）：跨文件粘贴和素材架（身份地基 ID-3，计划书 §15）

**哪个操作走哪条**

| 操作 | 流程 | 亚种 |
|---|---|---|
| 粘贴（同文件 / 跨文件 / 撤销过头后） | `transfer.extract` → 剪贴板 → `trimClosure` + `localize` → `paste` | 同一条：闭包里全有 = 剪成空、和以前一样；不在的按闭包建（v0.18.35 起见文末「身份层」追记） |
| 从别的模型导入素材 | 读文件（加密先解）→ `importCandidates` → 挑 → `shelfImportOp` = `batch[纯合并 paste（带 shelve）]` | 和粘贴同一个 paste，只是没有摆放、`closure.roots` = 挑中的 |
| 打开文件 | `read.ts` → `sceneFromDocument` → `materializeDefinitions` | 和粘贴装定义是同一份代码 |
| 上架 / 取下 / 文件夹 | 六条 `shelf*` 指令，骨架级撤销 | 没起名先问名字在动作层 `app/shelf-actions.ts` |

**拷贝（`extract`）每一步**

1. 散几何 / 组：O(选区)，没变。
2. 闭包：选中的实例往下走到底（`reachableDefs`），每个定义 `definitionToDoc`（`toBrep` / `meshDocFromKernel`）：**O(闭包里的几何)，以前 O(1)**。实测（node 中位）：网格体 1 万面 8 ms、4 万面 31 ms；硬表面 2500 面 16 ms。不随整个模型涨，只随拷的东西涨。

**粘贴（`paste`）每一步**

1. 编辑器：`pasteWouldCycle` 查环（走闭包）；`trimClosure` 只留真要新建的定义，指令流不攒闭包。
2. （v0.18.35 起 = `planPaste` → `plan(KEEP)`，同一个走法）从摆放（或 roots）往下走，碰到场景里已有的就停；O(定义数)。
3. `materializeDefinitions`：新建的定义 `fromBrep` / `kernelFromMeshDoc`；材质 / 层用到才加。O(新建的几何)。同文件粘贴这一步是空的。实测：跨文件第一次贴网格体 1 万面 27 ms、4 万面 76 ms；硬表面 2500 面 159 ms；同文件 0.1 ms 量级。
4. 摆放：现铸 GUID，和以前一样。
5. 撤销：`paste` 走 scene 级（整份场景拷，**随整个模型涨**，这条没变），闭包新建的条目一起回去。
6. 提示行：`pasteBefore / pasteReport / pasteSay`，O(定义 + 材质)。

**重放**：`History` 提交时录下每条指令铸的 GUID（`guid.ts recordMints`），`stateAt` 按序放回（`replayMints`）：指令里按 GUID 认条目（paste 的闭包、素材架），重放必须同 GUID。很小，和指令流同寿。

**生死**：`liveDefs` 的根 = 模型根 + 架上的组件（`shelvedDefs`，O(定义 + 架子)）；`purgeDefs` 自然拒上架的；文件的素材架是更新版写的（`shelfFrozen`）= 看不见架上收着谁，清理直接拒。

**还随整个模型涨的点**：粘贴的撤销记录（整份场景拷，以前就是）。

## 追记 2026-11-04（v0.18.35，Claude Opus 5.5）：身份层（ID-4，设计书 `20261104-identity-layer-design.md`）

**把东西从一张图搬到另一张图 = 同一条路**：载荷 → 包（`paste-plan.payloadBundle`）→ `frontier`（要不要问）→ `plan(决定)` → `applyPlan`（`format/scene-store.ts`）→ 摆放。

| 操作 | 走哪 | 亚种 |
|---|---|---|
| 同一次打开里贴 | `plan(KEEP)` | 不比内容、永不问；走到有的就停 |
| 跨打开贴，内容一样 / 没有 | `pasteConflict` 没有 differ → `plan(KEEP)` | 不问；没有的带原 GUID 新建 |
| 跨打开贴，内容不一样 | `pasteConflict`（前沿算一次 + 三种处理各查走不走得通）→ `host.resolvePaste(rows, ways)`（`app/paste-actions.ts` 弹窗：走不通的灰掉写原因、默认第一个走得通的）→ `preparePaste`（接着用那份前沿，问的期间 `revision` 变过就重算；`pasteBlocked` 再查一遍）→ `paste` 带 `merge` | 更新 = 原地换身体；留这里的 = KEEP；断开 = 铸新 + 上层；取消 = 不贴；三种都走不通 = 不弹窗，提示行说原因（v0.18.36） |
| 导入素材 | 同一个预查 + 同一个弹窗（站在哪 = 编辑器现在站的，贴进哪 = 根）→ `importBlocked` 再查一遍 → `shelfImportOp` | 没摆放；站在要更新的组件里只有更新灰（落在根，留这里的 / 断开不会贴进它自己）；上架在 `paste` 里按落地之后的 GUID 做；一次导入也只比一次内容 + 指令里那一次 |
| 打开文件 | `materializeDefinitions` 直接装 | 同一份落地；整张表原样、不走 plan |
| 做成唯一 | `uniqueCopy`：`definitionToDoc` → 声明的 `rewrite + remintOwned` → `materializeDefinitions` | 断开的同一份声明 |
| 清理 / 资源页 | `scene/resources.ts` 这层壳 → `closure(sceneStore, roots)` + `usage` | 组件按图上的活死；材质按面数（槽表占位不算有人用）；贴图按几个材质指着它 + 素材架（v0.19.4） |

**每一步**

1. `frontier`（只在跨打开时）：从包的根走，这边有的 `docOf`（`toBrep`）+ 两边 `canon` + 结构比。**O(闭包里的几何)，不随整个模型涨。** 实测：402 面 10.35 ms（JIT 冷）、4002 面 71 ms。
2. `plan(KEEP)`：O(闭包定义数)，不序列化；0.01 ms 量级，同一次打开走这个。
3. `plan(update / detach)`：`frontier` + 断开时往上传（一次记忆遍历）。一贴比两次（弹窗前算一次、三种处理和提交前都接着用这一份；指令里再算一次，重放时没有别人算好的）。v0.18.35 是三次（弹窗前、提交前、指令里）。
4. `applyPlan`：新建 O(新建的几何)；更新 = `resetDefinition` + 同一份落地，O(被更新定义的几何)；材质原地换条 O(1)。
5. 撤销：`paste` 是 scene 级（整份场景拷，**随整个模型涨**，这条没变），更新连带的所有份一步回去。
6. 重放：`replayMints` 读完校验（铸得比录的多 / 少 = 抛；重放只走校验路径）。

**普查**（`sceneStore.refsOf / usage`，不序列化）：200 定义 + 3000 实例 `liveDefs` 3.2 ms、`census` 6.6 ms。随定义 + 实例 + 面数涨，不碰 `toBrep`。店是一次性的视图，建的时候拍下 GUID → 句柄。

**还随整个模型涨的点**：粘贴的撤销记录（同上，没变）。

## 追记 2026-11-05（v0.18.38，Claude Opus 5.5）：输入 → 闸 → 编辑器

所有输入进场景（编辑器 + 走路）之前过同一条流程，设计 = `20261105-input-gate-design.md`。每一步都不随模型涨：名册 / 理由各十来行，每个输入事件现问一次。

1. **门口**（`app/input-dom.ts guard`，window 捕获阶段，开机第一个装）：Esc → `gate.escape()` 给最上面肯接的面；否则 `gate.blocks()`：写了 root 的模态面地盘外的一切吞掉，菜单开着地盘外的键盘吞掉。程序发的事件、Tab / 刷新不吞。
2. **消费者自检**：`main.ts` 键盘入口、`flat-input.ts`、`gestures.ts`、`vr.ts` 扳机各问 `gate.admits(source)`。
3. **键盘**：键表 `resolveKey` → `runKeyAction`；**指针**：手势路由 → 工具指针 / 相机。
   - 新页面 2026-12-02 起（UX 表第 36 件，Claude Fable 5.2）：键盘只在 `src/interface/input-abstraction/keyboard.ts` 听（输入法、文本框、开着的面在这里分走，给不给浏览器也在这里定）→ `kernel.input.key`（`src/interface/interaction/kernel.ts`）：弹出的东西只接 Esc → 手势里的工具 `base.gestureKey` → 键表 `resolveKey` → `actions.ts` 的 `run` → 都不接的交底座 `base.key`。〔2026-12-11 输入模块施工单第 15 刀：回车、Esc 不再走这一条。中心化抽象层（`src/user-space/input-abstraction/confirm-cancel.ts`）把它们换成「确定」「取消」音位 → `kernel.input.confirm` / `cancel`：旁边的小窗不接 → 菜单开着时取消 = 关菜单 → 马后炮亮着时确定 = 收起 → 键表 `resolvePhoneme`（取消 = 退一层）→ 底座 `base.confirm` / `base.cancel`。多步手势小页的「完成」「取消」钮走同一条。edited by Claude Opus 5.5〕工具指针：`dom.ts` → `press.ts` 分点和拖 → `kernel.input.pointer` 补上相机和视口 → `base.pointer`。右键（2026-12-11 输入模块施工单第 16 刀）：`dom.ts`（鼠标右键没拖成视角、长按）→ `kernel.input.rightClick`：手势开着 = `base.secondary`，没有 = `base.context`（弹菜单）；不经 `press.ts`。〔2026-12-17 输入模块施工单第 27、28 刀，Claude Opus 5.5：一下键的先后换了 = `input-devices/keyboard-input-router.ts`（输入法 → 容器的键 → 超然的面）→ `input-abstraction/index.ts` 的 `keyDown`（文档的键 `kernel.input.documentKey`，除非输入捕获递了条子 → 打字的框、菜单自己收 → 交互内核自己的捕获 → 指着的浮窗自己的键表 → 没指着 = `kernel.input.key` / `confirm` / `cancel`）。上面写的「旁边的小窗」没有了；两指、三指轻点也走 `documentKey`。〕下面一行里「`boot.ts` 查键表 → `kernel.keyAction`」是 12-02 之前的样子，别的照旧。滚轮（2026-12-02，Claude Opus 5.5，分支 `wheel-in-gesture`）：`dom.ts` 折单位 → `wheel.ts` 数格子 → `kernel.input.wheel`：手势开着先问 `base.gestureWheel` → 这一下的工具 `ToolGesture.wheel`（倒角和创建圆的段数），认了 = 补一帧、不缩放；工具不认 = 手上那把工具在配置表里标着 `wheel` 的那一格（环切的几刀，`ui.set` 同一条：手势外常驻、手势里空心；没有手势时也走这一步）；工具不认、手势那把工具读软选择且开着 = `actions.ts` 的软选择半径（同 `]` `[`）；都不是 / 没有手势 = 相机缩放。下面表里「滚轮 1-2（相机，不到 4）」是这之前的样子：手势里工具认了的滚轮走到 4。
   - 快捷工具（UX 表第 40 件，2026-12-02）：键表 `modal:<工具类型>` → `actions.ts` → 底座 `enterShortcutTool(工具类型, 光标最后的位置)`。照这个工具类型的快捷工具的变体明写的种类（`ToolClass.shortcut.kind`，`src/interface/tools/tool.ts`）：`selection-based` = ③，先查这一层有没有选区（没有 = 进不去、说一句），有 = 问变体的 `start`、在光标处起手、手势进「等着」、按下落定；`direct-command` = ④，只记 `state.shortcutTool`，悬停问同一个工具类型的模式工具的变体的 `hover`，下一下按下只问它的 `begin`（不认 = 接着等）。退出 = 手势落定或取消、Esc、右键、点左栏任何一格（交互内核先叫 `exitShortcutTool`）。每一步不随模型涨。
     ②b 立即选择指令式的点一下（UX 表第 45 件，2026-12-02，Claude Fable 5.2）：底座 `pressGoesTo` 里点一下（`at.motion = "tap"`）归默认选择行为，不问工具的 `begin`（变体写了 `tapBegins` 的除外：环切）；按住拖照旧先问工具。把手：手上的模式工具写了 `handles`、这一层有选区就出（`handlesNow`），不读配置里的开关；点把手 = 换朝向。
     钉在三维位置上的页（UX 表第 74 件，2026-12-02，Claude Fable 5.2）：工具的变体的 `page(ctx)` / 右键、小菜单弹的那一刻 → 底座 `state.page` / 交互内核的 `popup.at`（世界里的钉子）→ 交互内核 `pinOf`（照相机、视口算屏幕上的圆；工作台的视图变了、视口大小变了重算）→ `display.page` / `display.popup.pin` → 适配器 `context-popup.ts` 的两个零件 → `PinnedPage.setPin` → `placePinnedPage`（规则）→ 页的 left / top。点小页上的钮 = `act("page:<动作>")` → 动作的门。
     两种范式（UX 表第 41 件，2026-12-02，Claude Opus 5.5）：入口递起手那一下的设备（快捷键 = 键盘；右键菜单、长按菜单里「快捷工具」那一组 = 打开菜单那一下的设备），底座问输入抽象层 `shortcutParadigmOf`。键盘、鼠标 = 上面那样；笔、手指 = gizmo 范式：③ 不起手，出助残 gizmo（快捷工具的变体的 `handles`，不写用模式工具的变体的），下一下拖把手 = 问 `start`（`ctx.grip` 带锁）、松手落定退出；点把手 = 换朝向；点 / 拖在把手以外 = 退出。没把手的（插入、倒角）= 下一下拖从按下那一点起手。④ 不变。
     改轴（UX 表第 76 件，2026-12-03，Claude Opus 5.5）：Ctrl + . / 仪表盘的改轴钮 → `actions.ts axis.edit` 或 `kernel.set(AXIS_EDIT_GROUP)` → 底座 `axisEdit()` 进「等着改轴」；下一下按下 → 底座 `axisEditPress`：点 = 问工具的 `handles.alignTo`（自由建模 `freeformAlignTo` 读网格：点 / 边 / 面）、拖中心 / 环 = 底座开一个不交命令的手势（`g.axisBefore`）。改过的轴住底座（`custom`），经 `ToolCtx.customFrame` 交给 `freeformGizmo`（把手、X / Y / Z 键、变换绕的那一点同一个口）；落定 / 换选区 / 换工具 / 没手势时 Esc = 丢。碰的东西：点一下 = 一次拾取 + 那一个点、边或面；每次画把手照旧。旋转、缩放起手时多算三套朝向的轴（给马后炮换朝向用，随选区涨）。
   - 新页面 2026-12-01 起（UX 表第 33 件，Claude Fable 5.2）：`src/app/boot.ts` 查键表 `resolveKey` → `kernel.keyAction`（`src/interface/interaction/kernel.ts`）→ `actions.ts` 的 `run`：撤销 / 重做、扩缩选、全选、软选择、键盘起手、换工具、删除和 X 的小菜单、造面、选连着的、1 / 2 / 3、藏和显示、缩放、格点吸附、藏窗、Esc 退一层；它不接的交底座。界面零件点一个交互操作项 = `ui.act(id)`，进的是 `actions.ts` 同一个门；右键弹出的项要跑的调用留在 `kernel.ts`，照 id 找。每一步跑完照 `command-say.ts` 那一张对照表往提示行说一句，提示行只有交互内核一个说话的。界面零件读 `ui.display`、开 `ui.cursor()`，不读文档和工作台。下面一行是 12-01 之前的样子。
   - 新页面（`src/app/boot.ts`，2026-11-29 Claude Opus 5.5）：没装门口的闸；键表 `resolveKey` → boot 自己接撤销 / 重做、扩缩选、软选择、全选、键盘起手（快捷工具只挂在这一个手势上，不写工作台的 `TOOL`、不改底座的模式工具；落定或取消就回到模式工具，UX 表第 1 件，2026-11-30）→ 剩下的交 `src/app/key-actions.ts`（换工具、删除和 X 的小菜单、造面、选连着的 `mesh.selectLinked`、1 / 2 / 3、藏和显示物体、缩放到全部 / 选区、格点吸附、藏窗、Esc 退一层；还没做的说一句）→ 都不要的交底座（锁轴、打数、回车、Esc 取消）。
   - 新页面的指针（2026-11-30 Claude Opus 5.5）：画布上的事件照 `src/interface/input-abstraction/dom.ts`（原 `src/app/pointer-route.ts`）分工具指针 / 相机；工具指针的按下 / 移动 / 抬起经 `input-abstraction/press.ts` 分成悬停 / 按下 / 点 / 开始拖 / 拖 / 松手再给底座（点和拖、连击、笔的轻重、抬笔宽限只在这一处；UX 表第 2 件）。2026-12-11 起分两层（施工单 `ai-docs/20261211-input-module-workorder.md`）：`dom.ts` 等进 `input-abstraction/hardware-driver/`；笔的样本先过笔的硬件模型 `hardware-driver/pen.ts`（判重按在哪、这支笔报不报压感），再进中心化抽象层 `central/press.ts`（点和拖、连击、照交互内核答的音系挑轻按算不算按下、抬笔宽限）；每一步不随模型涨；另在 window 上收鼠标 / 笔的移动，记光标最后的位置（键盘起手在这一点起手）。键盘起手的手势开着、没有按着的工具指针时，光标在画布上面盖着的工具条、面板上的移动也递给工具底座。没在手势里的移动 = 工具的 hover，选、移动、旋转、缩放、推拉、插入 / 倒角、删除都交预选（`src/interface/tools/select.ts preselectHit`），画风画（`src/view/preselect-aux.ts`）。每一步不随模型涨，一次移动拾取一次。2026-12-17 起（屏外的输入，Claude Opus 5.5）：`dom.ts` 不看屏的边界，屏外的一下照样递；底座没有手势开着时先问这一点有没有格（`src/systems/pointer-frame/aim.ts` 的 `onScreen` → `screen-layout.ts` 的 `cellAt`），没有 = 到此为止；手势开着 = 照收，拾取、吸附自己交「没打中」。画笔：每个中心线上的点各自问打没打中，第一次打中之前不交 `paint.stroke`、打中时定笔的大小。
   - 编辑器块的键（输入模块施工单第 30 刀，2026-12-17 Claude Opus 5.5）：按下落在一块上 → `attachInput` 的 `onAnyPress` → 输入闸 `press`（浮窗里 = 记住这一块；别处打字的框放手）；之后一下键 → 键盘路由 → `keyDown`（文档的键、打字的框、菜单先分走）→ 输入闸 `blockKeyDown`：这一块声明了 = 它的 `keyboard.key`（→ `host.emit` → `set`，同拖动那一条），没声明 = 接着问窗的键表。抬起同路 `blockKeyUp`。碰的东西和模型多大无关。
4. **编辑器的口**：`host.editHold()` → 闸的 `held()`。演示锁拦全部（含程序提交 `commitIn`、换改模型的工具）；正在问只拦人的入口（撤销 / 重做 / 数值小窗 / 键盘起手 / 预演 / 改模型工具的按下），导入、粘贴这些问完才落定的程序提交照走。

表（哪个输入问哪几步）：键盘 1-2-3-4 · 鼠标 / 笔 / 手指 1-2-3-4 · 滚轮 1-2（相机，不到 4）· 头显扳机 2-4（不走网页事件）· 界面钮、右键菜单、测试钩子 只有 4（被面盖住时 1 也挡）。

## 追记 2026-11-09（v0.18.41，Claude Opus 5.5）：强行对称选边多一道「空的那半不当准」（计划书 `20261109-audit-fixes-plan.md` §3 第 0 层）

- **三处选边同一道收尾**：打开强行对称（`symmetrizeNow`：选区那边 → 上一次的边 → +）、每步之后（`mirrorForceAfter`）和预演（`previewApply`）都先算「想要哪半」，再过 `mesh/mirror.ts pickSide`：想要的那半没有面 → 换另一半；两半都没有 → 这一步不对称化（提示行说）。每步之后和预演共用 `editor/mirror-force.ts forceSideFor` → `mesh/mirror.ts forceSide`（以前两处各抄一份表达式）。「想要哪半」的顺序（v0.18.47，2026-11-10 Claude Fable 5.2）= 人这一步在哪半干活：挪了的旧点（按距离，`sideOfMoved`）→ 指令点名的在哪边 → 新长的 / 删掉的在哪边（`sideOfChange`）→ 上一次的边 → +。
- **挡的是**：「看不出动的是哪边、默认 +」碰上「+ 那半是空的」= 删掉另一半、镜过来 0 张 = 整个模型删光（11-09 真 app：模型整个在 −X 那半时打开强行对称 6 → 0；换原点后挪中缝上的点 6 → 1）。换了边的那一步提示行说「+X 那半是空的，按 −X 那半为准」。
- 碰多少东西：`pickSide` 扫一遍面找第一张碰到那半的，最坏 O(网格体)，和已有的 `isSymmetric` 同量级；不对称时才走到这里。
- 「这一半有没有东西」和对称化「带过去什么」必须是同一件事：现在对称化只镜面，所以只看面；以后对称化也镜裸线 / 孤点（第 5 层），`sideHasFaces` 同一处跟着加。


## 追记 2026-11-09（v0.18.45，Claude Opus 5.5）：强行对称的「每步之后」改成看内核版本号（计划书 `20261109-audit-fixes-plan.md` §3 第 1–5 层）

- **提交前**（`commitIn` → `mirror-force.ts forceSnapshot`）：每个开着强行对称的网格体记内核 `rev`；指令冲着的那个（`op.def` / 落点池 `at` / 合并的目标）拷一份。碰多少东西：O(强行对称网格体数) + 一份 O(那个网格体) 的拷贝（以前只有名字以 mesh 开头的指令才拷，现在冲着它的指令都拷）。
- **换原点 / 应用缩放**先过 `originNeedsAsk`：整份场景拷一份试做（O(场景)，只在这两种指令 + 强行对称开着时），不对称就不提交、问一句。
- **改写**（`prepareOp` → `mirrorRewrite`，提交 / 预演共用）：强行对称下删除 / 翻面、两种模式下的标记，指令里补上对面那份（O(网格体) 配对 + 面按点集查表）。
- **提交后**（`forceAfter`）：`rev` 变了、`isSymmetric` 说不对称的，`forceSide` 选边（顺序见上「三处选边同一道收尾」；v0.18.47 起点名的排在新长的前面：把面推过镜像面 = 在中缝切开、和对面焊上，不再和盒子脱开）→ 拷贝上试 `symmetrize` → 同一步补一条 `meshSymmetrize`。`isSymmetric` 现在多查朝向 / 材质 / 边标记（O(网格体)，同量级）。
- 预演：活动池是开着强行对称的网格体就同样走 `forcesOn` / `forceSideFor` / `meshSymmetrize`（和提交同一段）。

## 追记 2026-11-10 深夜（v0.18.51，Claude Opus 5.5；白模第一批 W-5）：压平；缩放锁轴那一档和它共用一段

- 新指令 `mesh.flatten.x / y / z / normal / mirror`（`src/editor/mesh-edits/index.ts`）走「动作 → 指令调用」（`Editor.runAction`）：右键「压平 ›」或缩放工具右下角「压平…」（弹的是同一份子菜单，`app/context-menu.ts openSubmenuAt`）→ 规划 = 选区的点（O(选中的点)）→ 方向（X / Y / Z = 网格体自己的轴；「这圈的朝向」= 最贴合平面的法向，`mesh/ops/flatten.ts bestFitNormal`，O(点)）→ 每个点 `scaleAlong(p, 中心, 方向, 0)` → **一条 `meshMove`、一步撤销** → 马后炮（方向 / 压到平均位置还是最后选中的点；镜像那条没有参数）。镜像编辑开着时和挪一样由提交那一步补对面（镜像分类表：直接做）。
- `scaleAlong`（`mesh/ops/flatten.ts`）= 缩放手势锁轴那一档原来那一行算式搬下来（`tools/mesh-transform.ts`，结果逐位不变）：压平和「S X 0」是同一段。
- 数值小窗的快捷值（`app/vcb.ts`，缩放手势中锁了轴才出：0 / ½ / 2 / −1）= 往「正在打的字」（`controller/typed-input.ts`）里打这个数再回车，和键盘打数同一条路；没在等下一点的拖（按着没松）照旧松手才定。

## 追记 2026-11-10 深夜（v0.19.0，Claude Opus 5.5；贴图主线 0-1）：画画内核是拷来的，正本在画画仓

- `src/paint/kernel/` = 画画仓（WeebPaint）内核的**原样拷贝**：`src/backend/`（先不含 `timelapse/`）、`src/common/`、`src/shell/browser-gl2-port.ts`、它们用到的第三方库文件、内核自己的测试。相对位置原样（`src/paint/kernel/` 当一个小「仓根」），内核文件里的 import 一个字没改。
- **怎么来的**：`bash scripts/pull-paint-kernel.sh <画画仓提交>` → 按提交读画画仓里的 `test/kernel-tests.json`（拷什么的名单）→ `git archive` 那个提交（不读那边的工作目录）→ 解进 `src/paint/kernel/` → 写 `KERNEL-MANIFEST.json`（来源提交、画画版本、每个文件的 sha256）。v0.19.0 拉的是 WeebPaint v0.14.69 @ 5c8f9f0（163 个文件，约 2 MB）；**v0.19.1 重拉 WeebPaint v0.14.70 @ 0eecc80**（165 个文件：多了 zip.js 的许可证和来历说明；显卡实现多了 `BrowserGl2Port.fromContext(gl)`，能建在 three 的画面上，共用时每个碰 GL 的入口先归位、画到屏幕抛，0-4）。
- **守**：`test/paint-kernel-guard.test.ts`：每个文件的哈希对清单、不多不少（手改 = 红）；`src/` 里只有 `src/paint/` 能 import 内核。画画仓那边 `test/kernel-boundary.test.mjs` 守内核的 import 边界、界面全局和名单不过时。
- **测**：`npm test` 末尾跑 `node --expose-gc src/paint/kernel/test/run-kernel.mjs`（62 个文件 549 条、约 4 秒、末尾查图块句柄泄漏）。拷来的测试不做类型检查（`tsconfig` exclude `src/paint/kernel/test`，画画仓自己也不查测试）；内核源码照常查。
- **进包**：现在没有任何地方 import 它，包不变大。往后经 `src/paint/` 里自己的接缝用（施工方案的「空间层」），内核的改动只在画画仓做，这边重新拉。

## 追记 2026-11-10 深夜（v0.19.2，Claude Opus 5.5；白模第一批 W-4 / W-6 + W-5 的两处补丁）：锁跟着工具记；压平的「这圈的朝向」改严格解

- **锁不再随「每步之后」解**：以前 `endStepGesture` 落定时把方向锁 / 面锁清掉（SU 同款）、`cancelGesture` 也清、`setTool` 把手势外按好的锁带到新工具。现在锁住在 `editor/tool-locks.ts`（按工具名一份），编辑器读写都经 `this.lk` / `locks.set(this._tool, …)`：落定不清、换工具不清；唯一清的地方 = 键盘 Esc（和左下芯片的「取消」同一条）走 `editor.clearToolLock()`，只清当前这把。例外一条：不吃锁的工具（选择）上先按好的锁，`setTool` 时交给下一把、这边不留（「先按 Y 再按 G」）。碰的东西 = 一张小表，不随模型涨。
- **锁的入口**：右上角吸附 / X 光下面三行钮（`main.ts renderLockRows`，跟 `syncUi` 一起刷），点 = `toggleAxisLock` / `togglePlaneLock`。左下芯片的锁那一槽（`controller/chips.ts`）、吸附钮菜单里锁的那一段撤了。
- **压平第 2 步「这圈的朝向」**（`mesh/ops/flatten.ts bestFitNormal`）：以前取协方差矩阵伴随阵行列式最大的那一行就交；现在拿它当起点，再用伴随阵乘、每遍归一（反幂迭代），收敛为止、最多 64 遍。每遍 9 次乘法，比算协方差（每个点一遍）便宜得多，选中再多也看不出来。和 Jacobi 严格解对照（`test/flatten.test.ts`）：新写法四种圈都是 0 偏差；旧写法 轻微起伏 0.014°、胳膊那一圈 0.22°、上下乱得很 10.7°。
- **v0.19.3（Fable 审后三处）**：Esc（`main.ts` escape）= 没在做手势、这把工具锁着 → 只 `clearToolLock()` 就返回；做手势时 = 取消这一下并且解锁（同前）。`Editor.loadScene`（打开 / 新建）= `locks.clearAll()`。`renderLockRows`：不吃锁的工具上有交接中的锁 → 也出三行（六颗）。

## 追记 2026-11-10 深夜（v0.19.4，Claude Opus 5.5；贴图主线 1-0½）：贴图成为独立的条目——「涂一张图」这一路

一张图 = 贴图表（`Scene.textures`，GUID → 一行，文件里 `CATSUP_textures` 1.0）里的一行；材质不装图，`channels.color` 指它。**问「这个材质用哪张图」只有一个口**：`format/document.ts colorMapIn`（场景里 = `Scene.colorMapOf`），查表、不扫表（每张面都问）。

| 一步 | 干什么 | 碰多少东西 |
|---|---|---|
| 蘸图 → 涂 | 编辑器 `materialIndexForPick` → `editor/paint-material.ts materialForPick`：先找**同一份字节对象**、同尺寸的贴图（没有 = `addTexture`，GUID 写在指令里），再找同名、颜色那一槽指它的材质（没有 = `addMaterial { channels }`），然后 `paintFaces`；三条在同一步（撤一次全回去，重做 GUID 不变） | 扫一遍贴图表和材质表（几十行量级），不随模型涨 |
| 吸色 / 色板 | `pickOfMaterial`（问那个口） | 一个材质 |
| 渲染 | `stream-provider.refOf`：材质 + 它的图 → 契约 `MaterialRef { color, map?: TextureRef }`，按对象记住（同一个材质同一张图 = 同一个对象）；槽表签名里材质的号带上图的号（图换了 = 那个池重建）。`render3`：解码按 `TextureRef` 缓存（两个材质同一张图只解一次），着色器按 `MaterialRef` 缓存 | 每张面问一次口（查表）；解码 = 每张图一次 |
| 写盘 | `write.ts`：一张图的字节只落一次，贴图表那一行和标准那一半的 `images[]` 指同一个 bufferView；两个材质用同一张图 = 一条 image；材质扩展写 `channels` + `sizeM`（给老读者的回声）；表空不写扩展、太新原样写回 | 贴图数 + 材质数 |
| 读盘 | `read.ts`：先读贴图表（`texture-table.ts readTextureRow`），再读材质：有 `channels` 照它（指着表里没有的 = 空、记一笔）；没有、标准那一半有图 = 老文件，现铸一行（`migrate/material.ts`） | 同上 |
| 粘贴 / 导入素材 | 载荷多带 `textures`（材质指着的那些）；身份层的包里有它们，材质的引用走到它们；`applyPlan` 先落贴图再落材质；`trimClosure` 只留计划要用的 | 走到的条目数 |
| 清理 | 资源页「贴图」一节 + `purgeTextures`（全家唯一删贴图的地方；被材质指着 / 架上收着的不许删）。清材质不顺手清图 | 贴图数 + 材质数 |


## 追记 2026-11-10 深夜（v0.19.6，Claude Opus 5.5；贴图主线 1-2）：角上的一列数 + 面的来历

网格体内核（`mesh/mesh-kernel.ts`）可以带几列「角上的数」（一列 = GUID + 每角几个数 + 和 `loopVert` 平行的 `Float32Array`，没值 = NaN；一张面在一列上要么每个角都有值、要么都没有，`check()` 的 M7）。贴图坐标以后就是其中一列。**新面 / 新环的角上的数从哪来，只看调用方给的「来历」**，`addFace(ring, mat, origin)` / `setFaceRing(f, ring, origin)` 的第三个参数必填：

| 来历 | 谁用 | 角上的数 |
|---|---|---|
| 一块 `piece`（可带取样处表 `from`） | 劈边、劈面、刀、环切、倒角缩小的原面、细分、内缩（里面那张 + 中间一圈） | 正好是原角 → 原值逐位照抄；不是 → 在原面「显示时那套三角形」（旧位置）上取最近点插值 |
| 一份 `copy` | 复制、翻面（倒过来）、挤出搬走的原面、强行对称镜过去的面、消点 | 按对应表照抄 |
| 新长出来的 `grown` | 挤出侧面、挤出边的墙、倒角带和角上补片 | 每列都没值 |
| 并成的 `joined` | 并面、并点（去重 / 剪刺之后） | 公共点上值一样才算数；这一列有一个角对不上 → 整张没值，内核记「丢了几张」（`takeDroppedFaces`） |
| 凭空来的 `fresh`（可直接给值） | 装载、基本体、整张面搬到另一个内核（分成新物体、合进别的物体） | 每列都没值，或照给的值 |

- **插值全仓只有一份**：`mesh/corner-columns.ts writeCorners`（守卫：`src/mesh` 里别处不碰列的数组、不另写取样；`fresh` 只许出现在 10 个文件的白名单里，只许变短）。
- 面的旧样子（`FaceShape`）在改面之前记（`shapeOf`）；**内核一列都没有时只记材质，`writeRing` 一进来就返回**——没贴图的模型几乎不多花时间。
- **速度（改前 → 改后，torus 网格，没有列）**：环切 6400 面 2921 → 1952 ms、倒角 6400 面 2763 → 1996 ms（噪声，慢的是老内核本身）；细分 1600 面 2673 → 3272 ms（+22%）；细分 6400 面老内核就要 44–54 s（劈边 / 删面每次重建邻接，O(n²)），这是老问题，不是这一步带来的。
- 撤销：`clone` / `swapWith` 带列；文件：`toSnapshot` 有列才写 `columns`。列进 glb 是下一步（1-3），这一步不动文件格式。

## 追记 2026-11-10 深夜（v0.19.8，Claude Opus 5.5；白模 W-10）：细分的「清空旧网格」那一步一批删

细分（`mesh/ops/subdivide.ts catmullClark`）= 读（三种新点的位置、新面的环、旧样子）→ 清空 → 按「点 → 边点 → 面点」加回来。清空原来是逐张 `removeFace` + 逐个 `removeVertex`：网格体内核的邻接表是一整张、懒重建，**每删一张都把它标脏、下一次查「这条边还有面吗」就整张重建**，空闲编号表每放回一个还整张排一次序——这一步随面数平方涨。改成内核的两个一批删的原语 `removeFaces` / `removeVertices`：邻接表只查一次、空闲编号只排一次序，结果逐位一样（空闲编号表本来就一直排着序，之后分到的编号也一样；样本 `test/mesh-subdivide-golden.test.ts`，8 个网格体用改之前的代码冻的）。

- **实测（环面，没有列，各三遍取中）**：1600 面 2283 ms → 42 ms；6400 面 44–54 s → 123 ms。256 面细分一次邻接表重建 785 次 → ≤ 4 次（测试钉住）。
- **还随整个模型涨的同类点**：别的算子里「改一下、查一下邻接」交替的循环（劈边 / 劈面 / 环切 / 倒角 / 删面 `ops/delete.ts`）每一步仍会整张重建邻接表；环切、倒角 6400 面约 2 秒就是这个。根治 = 邻接表增量维护，是另一张单子。

## 追记 2026-11-10 深夜（v0.19.10，Claude Opus 5.5；白模 W-11，等 Fable 看过才合）：网格体的邻接改成增量维护

网格体内核（`mesh/mesh-kernel.ts`）的邻接（每个点连着哪些边、每条边挨着哪些面）以前是一整张、懒重建：任何改拓扑的操作都把它标脏，下一次查询整张重建（四万面约 0.13 秒）。劈边、劈面、刀、环切、倒角、删很多面这些「改一下、查一下」交替的循环，每一步都整张重建一次——随整个网格体涨。改成挂在扁平数组上的两套单链表（点 → 边：每条边两个格子挂在两端的链上；边 → 面：面上的每一段挂在那条边的链上），增删一条边 / 一张面只碰它自己的几个格子；查询把链取出来按编号从小到大排好、返回一份新数组——和以前整张重建出来的逐项、先后都一样。

- **主门**：`check()` 的 M8 = 当场按以前的做法从头重建一份，和增量的逐项、含先后比（`MeshKernel.check`，`(M8)` 那一段）。随机操作链每一步都过（`test/mesh-adjacency-golden.test.ts`）；故意不挂新环 → 当场点名。
- **样本**：7 种底子 × 3 个种子 × 25 步随机操作，改之前的代码冻的（单独一个提交），改完逐位相同（含每个点连着的边、每条边挨着的面的先后、之后分到的编号）。
- **拷贝 / 撤销 / 快照**：`clone` 跟着拷这几张表、`swapWith` 跟着换、`fromSnapshot` 走 `addVertex` / `addFace` 自然建好。
- **实测（6400 面环面，各三遍取中）**：环切 2118 → 2 ms、倒角 2238 → 3 ms、删 800 张面 4547 → 13 ms、劈 200 条边 3874 → 2 ms。四万面把所有点和边各问一遍：以前改完第一次要整张重建 126 ms、之后 4–6 ms；现在 8–14 ms、不再重建。
- **内存**：四万面网格体 11.0 → 14.0 MB（多的是三张跟着 loopVert 长的表 + 点、边各一张头 / 下一个；loopVert 只往后接，这几张跟着长，以后谁给 loopVert 做整理，必须连它们和列一起挪）。

## 追记 2026-11-10 深夜（v0.19.11，Claude Opus 5.5；贴图主线 1-3a）：网格体的三角形只从一处来；铺法、格子归属表、落点（纯计算）

- **网格体的一张面切成哪几个三角形只从 `MeshKernel.faceTriangles(f)` 来**：内核 `triangles()` 由它拼；视图契约 `KernelView.faceTriangles?`（网格体视图给，硬表面不给）；合成视图 `GeomView.faceTriangles` 转回那个池的视图问（问到哪张切哪张，不在合成视图里整份预切——那样拖动时每帧要把整个网格体重切）；画面 `pool-mesh.ts buildFaceRec`、选中高亮 / OBJ `face-triangles.ts` 有就用它。以前屏幕上那条路用视图的平面自己切，长方形面两条对角线一样好，两条路选得相反（反证测试红在长方体第 0 张面）。截图基线只有 `mesh-xray-dots` 差 1 像素，Fable 同意重冻那一张。碰多少东西：一张面 O(它的点数)，只在画那张面时切。
- **`src/paint/layout.ts` 铺法**：一张面一块（朝向 + 最长边摆平、纵向倒过来不镜像、左上角对齐整格），块按高从大到小一行行排；没给密度 = 1024 见方里二分最大整数密度；超上限不铺、说原因；`layoutAppend` 给新面补一块、已有的不动、不够就往下加高。纯函数，返回值不改内核。
- **`src/paint/texel-table.ts` 格子归属表（Fable 裁定 B）**：单位 = 画布多边形（一张面在画布上的多边形，贴图坐标完全相同的面并成一块，不管环的起点和方向）；每格归最近的那块；取样点 = 中心或多边形上最近的一点；一格在某张面上的位置 = 这张面自己显示的三角形里离取样点最近的那个的公式。只看贴图坐标：挪点不变。建表按行扫每块的包围盒——随所有块的面积涨：1024 张面、1024 见方 37 ms。
- **`src/paint/surface-pick.ts` 落点**：均匀格子（三维仓之前没有空间索引）+ 逐格往前走；一千条射线一万个三角形 4.4 ms、四万个 3.3 ms（不随三角形数涨），建格子 48 / 134 ms（模型改了才重建）。

## 追记 2026-11-11（v0.19.13，Claude Opus 5.5；贴图主线 1-3b，等 Fable 看过才合）：开始画和新面自动铺

```
startPaint（一步撤销；editor/paint-ops.ts）
  查：网格体？活着的面？三个 GUID 都没有过？1-3a layoutFaces 铺得下？——任何一样不过 = OpRejected，什么都没改
  做：内核 addColumn(uvSet, 2) → 每张面 setFaceValues → body.uvSets 加一行 {宽, 高, 密度}
      → 贴图表加一行（layered、ora = null、layout = {definition, uvSet}）→ 材质表加一个（color → 这张贴图）→ meshPaintFaces 那一段换材质
meshPaintFaces（网格体换材质，startPaint 第 5 步同一段）：查面 / 材质 / 「别的定义的画」→ slotFor → setFaceMat；从画换走角上的数留着
每一步做完的收尾（editor/paint-upkeep.ts，编辑器 commitIn 里和强行对称同一处）
  提交前：upkeepRewrite（强行对称下 startPaint 只留留着那半的面）→ upkeepSnapshot（强行对称那份 + 每个网格体内核的 rev 和改动日志的号）
  提交后：upkeepAfter
    ① 并面丢了画的张数先拿走（kernel.takeDroppedFaces；后面补进同一步的指令会把这个数换掉）
    ② 强行对称的网格体（mirror-force.ts forceAfter + ForcePaintHook）：形状不对称、或有走画没位置的面 → 选边 → 留着那半补位置（meshLayoutPaint）
       → 丢掉的那半还有走画没位置的 / 形状不对称 → meshSymmetrize（镜过去的面照抄位置）；对称化做不成 = 两半都补
    ③ 别的改过的网格体：改动日志里这一步动过的面 → 走画但没位置的 → meshLayoutPaint（1-3a layoutAppend 的 partial：放不下的留着没值）
    ④ 数：补完还没位置的 = 放不下；接到提示行（和强行对称那几句同一个出口）
  预演（影子）不走这里
存盘：documentFromScene 碰到带 uvSets 的网格体 = 抛（1-2½ 前）；writeTextureRow 碰到没字节的画 = 抛（1-8 前）
```

| 操作 | 走哪条 | 亚种 |
|---|---|---|
| 开始画 | startPaint（只有测试 / 探针 / 重放够得着，入口是 1-7） | 强行对称：先改写成只铺留着那半，提交后对称化让另一半照抄 |
| 网格体换材质 | meshPaintFaces（表面工作台的油漆桶，W-12 v0.19.14：editor.paintFaces 在网格体那一层走它，一侧、单 / 双 / 三击三档） | 换成画的材质：收尾补位置；强行对称：现成的对称化跟着 |
| 任何改网格体的指令 | 收尾 | 有画的网格体才有事做 |
| 并物件 / 分成新物件 / 变成独立的 / 炸开网格体组件 / 网格体转硬表面 / 拷贝 / 粘贴 | scene/paint.ts paintMoveBlocked | 一摞面里有走画的 = 拒；整个定义带着贴图坐标（不管现在有没有面走画）= 拒；粘贴：散面走画、这一贴要新建（跨文件 / 「断开」铸新）或更新的定义槽表里有画、要被「更新」换掉身体的定义带着贴图坐标 = 拒（审后补）。拷贝 = 提示行，剪切因此也不会先删 |

每一步碰多少东西（11-11 量，node，一块网格 n × n 平面，全部开始画之后挤出一张面 = 多四张走画没位置的侧面）：

| | 一万面 | 四万面 | 随什么涨 |
|---|---|---|---|
| 开始画（全部面） | 382 ms | 739 ms | 面数（1-3a 二分找密度） |
| 找「走画没位置」的面（改动日志给 5 张） | 0.2 ms | 0.0 ms | 这一步动过的面 |
| layoutAppend（列上的包围盒 + 粗格子占位 + 找空） | 9 ms（其中包围盒 2 ms） | 25 ms（6 ms） | 面数（收集已有的块）；找空本身随画布大小 |
| 补位置那条指令进撤销（History 网格体那一档拷整个内核） | 20 ms（拷内核 6 ms） | 33 ms（19 ms） | 面数（每条网格体指令本来都付一次） |
| 整步收尾（挤出一张面 / 十张面） | 12–26 / 19 ms | 41–42 / 58 ms | 同上两项 |

- 补面找空原来（1-3a）每补一张面把每块的右边 / 下边当候选全排一遍、逐块比：四万面补十张 193 ms；这一张改成粗格子（宽 / 256 一格）+ 每行「往右连着几格空」：同样的十张 8–10 ms（单测 `test/paint-layout.test.ts` 照过）。
- **还随整个模型涨的点**：① 收尾里收集已有的块（每张有值的面一个包围盒，`layoutAppend`）；② 补位置那条指令进撤销时 History 拷整个内核（网格体那一档每条指令本来就付一次，收尾又多付一次）。「找没位置的面」那一项不涨。四万面一步收尾约 40–60 ms。**Fable 11-11 定：不追**——收尾只在建模动作长出新面时跑一次，不在一笔里跑，这个数可以接受。
- `definitionToDoc`（定义 → 文件形状）不带贴图坐标；它的调用点是一张白名单（整份写盘 / 条目仓库按引用取一条 / 变成独立的），守卫 `test/paint-start-guard.test.ts` ⑥：新加调用点先想清楚带着贴图坐标的定义走这条路会不会悄悄丢。

## 追记 2026-11-11（贴图主线 1-4a，Claude Opus 5.5，等 Fable 看过才合）：空间里的一笔（计算的那一半）

```
SpaceStroke（paint/space-stroke.ts；目标名单 + 相机两个函数 + 内核 StrokeCore + 笔）
  按下 / 移动 → 还没打中：攒着 ── 第一次打中：定大小（屏幕直径 × 落点那里一个像素多大）、路的单位、步长上限 = max(半径 / 2, 单位)
                              → new StrokeCore(笔, 第一个攒着的点, …, SpacePathPlacer) → 把攒着的点按原来的时间补进去
  取笔尖 tips() → core.path() = SpacePathPlacer.place（paint/space-path.ts）
                    定型的中心线点：射线打一次就记着；定型的相邻对：落成的路记着（只增不减）；尾巴：每次重算
                    相邻两点：屏幕上对半分（两头中 + 世界距离 ≤ 上限 = 一段；分到 1/256 像素还远 = 断；一中一不中 = 分到 1/256 像素、断在最后打中的点；两头不中 > 2 像素 = 分着找）
                    每条射线 = space-target.ts rayHit：世界射线换进各项的定义坐标 → 1-3a castRay → 取最近 → 不走画 / 被名单外的东西挡 = 没打中
               → core.forEachTip（内核走步）→ 每颗笔尖：tipReach（paint/tip-reach.ts）从夹着它的两个路上的点打中的三角形起，沿公共边找和球相交（+ 余量）的那一片 → 按画布多边形分
  标准答案 strokeTruth（paint/tip-truth.ts）：每颗笔尖 × 每块画布多边形 × 每一格 → 各张面上的位置取最近 → 内核 stampFalloff × 浓度 → 取最大 / 叠加
```

- 每一项目标建一次（`buildTargetGeo`：1-3a 的格子 + 归属表 + 世界三角形 / 法向 / 格长 + 相邻表），网格体变了才重建：随三角形数涨（一万个三角形 230 ms）。
- 一帧：打射线随这一帧要分的屏幕段（平面正对 0° → 89° 斜着看同一条 80 像素的线：112 → 161 → 648 → 1036 条，测试 2）；每条射线随格子里那一格的三角形数（一万个三角形的模型一帧 40 条 0.08 ms）。
  - 追记 2026-11-11（v0.19.39，Claude Opus 5.5；1-4d 第 7 条）：**对半分的中点：两头打中同一个三角形、屏幕上 ≤ 2 像素 = 只和那个平面求交**（`space-path.ts SAME_TRI_MAX_PX`、`space-target.ts rayHitTri` = 和 `rayHit` 同一个求交 `surface-pick.ts rayTriangle`，打中时逐位相同），不打整条射线；路上的点逐点不变（还是照样对半分）。整条射线：60° 161 → 43、85° 648 → 46、89° 1036 → 48（单测量）。漏看的只有屏幕上窄于 2 像素、挡在同一个三角形上两点之间的东西。
- 每颗笔尖找名单随它碰到的三角形数（一千颗、每颗约 56 个：23 ms）。标准答案不求快（1-4b 显卡对拍用）。
- **还随整个模型涨的点**：建目标（每次网格体变了）；收尾那一步不在这里。斜着看时射线条数 ∝ 世界里的长度 ÷ 步长上限（平的地方其实不用分这么细，省法留给 1-6）。

## 追记 2026-11-11（贴图主线 1-3c，Claude Opus 5.5，等 Fable 看过才合）：画显示到模型上

- **画板**（`src/paint/board.ts`）= 一张贴图的画：画画内核的一份作品（画布 = 那一套贴图坐标的宽高）+ 自己的 `GLBoard`（0-5 的「只合成、不上屏」）。**登记处**（`src/paint/boards.ts`）按贴图 GUID 登记；整个程序一个内核的显卡接口，第一次建画板时建在渲染器的画面上（`BrowserGl2Port.fromContext`）。这一张只有调试钩子 `__catsup.paint` 建画板。
- **每次拉流**（`EditorStreamProvider.pull`）先 `paint.sync(场景)`：换了文件（`editor.docEpoch`）全部销毁；画没了那块销毁；跟着那一套坐标的画布改大小（加高跟着长；缩回去要砍的全空白才砍，有内容就留着、记一笔——统筹 11-11 裁定）。画板签名（谁、多大）进内容键和用到画的池的材质槽签名（放最前面，变了 = 那个池整份重建）。
- **池网格**（`pool-mesh.ts writeFace`）：一张面走画（`Scene.facePaint`）、那张画有画板、角上在那一套坐标里都有位置 → 进「`paint:<贴图 GUID>`」组，每个三角顶点的贴图坐标 = 它那个角上的数 ÷ **画板实际**宽高（`FaceRec.corner` 记三角顶点是第几个角），顶点色白；差一样 = 照旧（底色 / 原图）。流提供者给这一组的材质引用 = `{ color: 白, map: 活的图 }`（契约 `LiveImage`）。
- **渲染器**（`render3.ts` → `providers/three/live-image.ts`）：每帧开画之前问一遍用到的活的图 `current()`——画板这时候才合成（内容 / 底色 / 大小 / 恢复次数没变 = 交上一次那张，不合成）；版本变了 = 一遍小着色器把内核那张拷进专用显示图（SRGB8_ALPHA8、解成线性写进去由显卡再编码、生成缩小图、放大最近邻、夹边），问完统一 `renderer.resetState()` 一次。three 那边用 `ExternalTexture` 包显示图（不改 vendor）。**一张活的图都没有 = 连那一套都不建，每帧不多做事。** 没有块再用的活的图在拉流时放掉显示图；显卡画面丢了忘掉原始 GL 对象、恢复后重建重拷，内容从内核内存里的图块重建。
  - 追记 2026-11-11（v0.19.35，Claude Opus 5.5；1-4d 第 6 条三维这一半）：**只拷变了的那一块**。活的图多一个口 `changedSince(版本)`（画画 = `paint/board.ts` 合成图的变化史：只有薄层报的块能说「只变了这一块」，落定的内容变了 / 换了一片薄层 / 内核档口 invalidate / 不带块的 overlayChanged = 整张；薄层的块 = 上一帧的尾巴 ∪ 这一帧新定型的 ∪ 这一帧的尾巴，`space-layer.ts takeChanged`）。显示图第 0 级只拷那一块（scissor），缩小图每一级只重做牵涉到的格子（自己的 2×2 平均着色器代替 generateMipmap，整张和一块同一个着色器）。碰多少东西：一笔当中随这一帧画的那一块涨（2048 见方、一长笔：中位一块 1480 格），不随画布涨；抬笔那一帧落定的内容变了 = 整张一次。实测（软件显卡，前后读回一格当同步）：每帧拷显示图 中位 42 → 2 毫秒。证明 = 探针 `probe-live-region`（增量 = 整张重拷，逐字节，第 0 / 1 / 3 / 6 / 最后一级）。内核那张合成本身还是整张（内核那一半等统筹定形状）。存盘用的合成图（`composeBytes`）不走这条，永远整张重合。
  - 追记 2026-11-11（v0.19.36，Claude Opus 5.5；1-4d 第 6 条整条，内核 v0.14.79–80）：**合成也只合改到的那些格，块按脏格子位图记**（统筹 11-11 定的形状）。
    - 薄层（`space-layer.ts`）：每颗笔尖在每块多边形上的方框直接标进内核的脏格子位图（`DirtyCells`，8 格见方；上一帧的尾巴、这一帧新定型的、这一帧的尾巴都标）；`space-paint.ts` 每帧把它的行段报给外来薄层的 `markChanged`、再交给画板的变化史。
    - 画板（`board.ts`）：只在落定的内容变了时 `markContentDirty`（抬笔落层、撤销、装载、改大小、换底色、画面恢复）；薄层变化不再作废整棵。变化史每版存一张位图（"all" = 整张），`changedSince` 把中间各版或起来。
    - 内核（`GLBoard.composite` 签名不变）：外来薄层报过块、别的什么都没变（计划签名、缓存段全命中、层像素没变、没有浮层 / 替身、同一片薄层叠法不变、方框只长）→ 就地只在那些脏格的行段里重合（上一张当底、每个 pass 一次实例化画、结果拷回）；过半 / 条件不满足 = 整张。
    - 渲染器（`live-image.ts`）：第 0 级拷那些行段、缩小图每一级的脏格 = 上一级 `half()`；每一级一次实例化画完。契约 `ChangedCells`（结构上 = 内核的 DirtyCells，引擎不 import 内核）。
    - 碰多少东西：一笔当中只随这一帧碰到的格子涨（真模型、跨片长笔：每帧中位 0.8–2.2% 的画布，一个方框会是 48–69%）；还随画布涨的：抬笔那一帧（落定的内容变了 = 整张一次）、存盘的合成图（规矩：永远整张）、一笔的第一帧（薄层刚换上 = 整张）。
    - 证明：内核随机测试（增量 = 整张，逐像素，含奇数 / 非 8 倍数画布）+ 显卡冒烟（真 WebGL）；三维 `probe-live-region`（跨片的一笔：41 帧全走增量、内核那张 = 强制整张重合逐字节、显示图 = 整张重拷逐字节）；`paint-board.test.ts`（存盘的合成图永远整张）。
    - 内核 v0.14.81（发版前 `probe-space-rules`「预览 = 结果」抓到，main 上绿）：底色 [0.3, 0.5, 0.7] 在显卡 32 位浮点里乘 255 正好落在半格上，整张（清屏）往上取整、增量（fill 着色器）往偶数取整 → 只在底色上差 1。修 = 底色进累积器前量化成 8 位。**规矩：同一个值经两条不同的显卡路写进去，先量化成目标的精度再写**（以后铺透明、铺别的底照办）。同版修了画画软件的老毛病：纯色换纯色不让缓存段作废（CatsUp 换底色时自己报整张，没露过）。内核显卡冒烟现在多跑「薄层在最底下那层」的形状（= CatsUp，底色在增量里现铺）。
  - 追记 2026-11-11（v0.19.37，Claude Opus 5.5；统筹 11-11 两条消息定的）：**真机上自己查自己**。读数角标那一组（画画工作台工具条，读数开着才露；只在这次打开里，`paint/display-diag.ts`）：
    - 「走法」三档：自动 = 上面那条（正式）；强制整张 = 画那一侧报整张（`space-paint` 照样标格、但 `markChanged(0, 0, W, H)`、`overlayChanged()` 不带格）+ 渲染器 `liveMips("full")`（同一个着色器每帧全做）；测量用 = 同样报整张 + `liveMips("driver")`（缩小图交给驱动的 generateMipmap = 改之前那条路，只为量会不会负优化，角标写明远看颜色可能差一点）。换档 = 下一帧整张重拷（两种缩小算法不混在一张图里）。不设画布大小门槛：所有画一条路（统筹 11-11 定稿）。
    - 角标里「拷到显示图」和「做缩小图」分两行（`frame-meter.ts` 多一段 `mips`；`live-image.ts frameMipsMs`）。
    - 「核对」：每 30 帧 + 每次抬笔之后（`space-paint` 落层时置 `displayDiag.penUp`），`PaintBoards.verifyFull`（内核那张读回 → 强制整张重合 → 读回逐字节比；完了把「准备好的」换成整张那张）+ `liveVerify`（显示图每一级读回 → 整张重拷 → 读回逐字节比；比法 = 契约 `pixel-diff.ts`）。对不上 = 调试日志一行「核对：」（哪张画 / 内核还是显示图 / 哪一级 / 范围 / 差几个像素 / 走法）+ 角标亮 1.5 秒；核对之后画的那一帧标出来、不算进读数。
    - 证明：`probe-live-region` 多笔种（笔的种类表 `paint/brush-kinds.ts` 每种五支：最小的硬笔 / 滑条最大的软笔 / 比一张面大的笔 / 贴着画布边 / 贴着岛边，384 张碎面的方盒子，画到一半和抬笔后各核一次）+ 自动 vs 强制整张逐字节 + 故意丢报格时核对必须说对不上（内核和显示图都说；它抓到过核对自己的一个洞：内核整张重合换了一张图，显示图那边还拿帧头那张比）。结构守卫 `test/brush-kinds.test.ts`：种类表 ↔ 探针、往脏格子位图里记东西只在真画的那段、`markChanged` 只在 space-paint。
- 量（软件显卡 SwiftShader，只作参考）：1024×256 的画板合成一次约 5.4–6.8 ms；内容变了的那一帧（合成 + 拷贝 + 缩小图 + 画）约 6 ms，不变的一帧约 0.8 ms。随：合成随画板大小和图层数；拷贝 + 缩小图随画板大小；不随模型。

## 追记 2026-11-11（贴图主线 1-4b，Claude Opus 5.5，等 Fable 看过才合）：空间里的一笔（显卡的那一半）

```
编辑器每帧 draw → beforeRender → PaintBoards.prepare（统筹 B：在拉流 / 渲染之前明着调一次）
  ① sync（换文件全销毁、画没了销毁、跟大小）
  ② 这一帧的准备活（onPrepare 登记的；正在画的那一笔 = SpacePaintStroke.prepare）
       取新笔尖：SpaceStroke.tips(已定型画过的颗数) → 只给没画过的那几颗算碰到哪些三角形（tip-reach）
       SpaceLayer.update(新给的, 这一帧定型的颗数)（paint/space-layer.ts，三维自己的显卡接口 OffscreenGpu）
         每颗笔尖 × 它碰到的每块画布多边形 = 一个实例；实例方块 = tipUvBox（球心投到每个三角形平面上的贴图坐标 ± 半径 / smin）放块边一圈、夹进多边形
         新定型的画进定型层（只画一次）→ 定型层拷到当帧那张（只拷这一帧标过的格 = 上一帧尾巴 ∪ 新定型的 ∪ 这一帧尾巴，copyRects 一次实例化画；v0.19.42 起，以前拷整笔的外接框）→ 尾巴画在当帧那张上
           每次画（drawItems）：按先后切成连续的几批，每批的实例表 / 笔尖表 / 面单子（R32F 数据图，各自从 0 编号，笔尖表只放这一批用到的那一段）都放得下上限，
           一批一次 draw（先后不变 = 叠出来一样）、用完放掉；一般一批（v0.19.40 起，1-4d 第 4 条：以前放不下 = 取消这一笔）
         程序 SPACE_TIP 一对：GLSL（每格查 RGBA16UI 每格的表 u_cell：画布多边形 + 取样点偏移，1-4c 起；块边取样点表 u_samp 退役）/ JavaScript = 1-4a 标准答案 tipCellsInPoly（读 job.items = 这一批）
       交给档口：StrokeSession("host").setHostLayers([当帧那张经 wrapExternal 包成内核的纹理对象，范围])
  ③ 合成：每块画板 compose（内核 GLBoard.composite 把档口的薄层垫在那一层上）→ 内容变了 = touched → renderer.resetState()
→ 渲染器问活的图 → 拷进显示图（1-3c）→ three 画一帧
抬笔：收路 → 定型层清掉、整笔重画一次（收笔渐细这时才知道总长）→ 档口 end（内核落层 = 一步撤销）→ SpaceLayer.dispose（两张离屏图、紧凑表都放掉）
  落层只读回这一笔碰过的格（v0.19.43 起，内核 v0.14.82–83，1-4d 第 8 条）：整笔重画那一帧 SpaceLayer 把画进去的 item 另记一份（strokeCells，resetFrozen 起），交档口时带上 cells；
    落层那一遍合成只合这一笔的方框外扩到图块边（v0.19.60 起，内核 v0.14.88，K2）：以前整张合一遍。前提是这一遍逐点（内核测试 bake-scope 守着）；外扩到图块边是因为变了的图块整块拷进图块池。真显卡 2048 上合成那一遍 1.5–2.0 → 0.9–1.2 ms（256 上外扩后就是整张，不变）；抬笔那一帧的差别在噪声里。
    内核：region-load 取这一层存着的字节 → 一张暂存图（格子 + 核对片）→ 一次读回 → 按段写进图层；核对片（报的格以外合出来的和存着的不一样，前后都全透明不算）有 = 照旧读整个方框、画板记一行日志
      「前后都全透明不算」的依据（2026-11-11 核过）：app 里会读底下像素的笔都先预乘、合成预乘、锁 α 在 α = 0 处换完还是 α = 0 = 全透明像素存的颜色看不见；出 app 的文件里还带着（.catsup 里的图层原样存，别的软件按直值缩放会出色边 = 家族周账 F-255 防白边那件，不是这一步带来的）
    落层中途出错（哪一段抛都算）= 档口取消令牌、已写的回滚 = 整笔不落；space-paint 收干净、提示行说「这一笔没能落进画里，已经整笔撤掉」
    取笔尖：内核 forEachTip 从已经定型的那一颗开始回调（from，v0.14.82），不再每帧把定型的全回调一遍
取消：档口 cancel（零痕迹）→ dispose
```

- 哪个操作走哪条：画、橡皮（交档口时 erase = true）、取消都是这一条；落笔第一下建画板（登记处 ensure）、建这一笔的薄层（紧凑表 + 三角形公式 + 两张离屏图）。
- 每一步碰多少东西（随什么涨）：取新笔尖 = 每帧从头数一遍笔尖位置（随整笔长度，很便宜）+ 只给新的那几颗找三角形（随这一帧新增的）；画薄层 = 随这一帧新增的笔尖 × 每颗碰到的格子；拷定型层 = 随这一笔的范围；内核合成 = 随画板大小 / 图层数（不随笔画）；落笔建表 = 随画板格数（紧凑表）+ 三角形数；抬笔 = 随整笔（只这一次）。
- 实测（软件显卡 SwiftShader，测量模式里每段等显卡做完才算；`test/probes/probe-space-measure.mjs`）：1024×768 的画板、4013 颗笔尖的长笔画——第 1 帧 / 第 500 颗 / 第 1000 颗 / 第 4000 颗附近每帧：取笔尖 + 找面 2.2（含第一次的预热）/ 0.18 / 0.23 / 0.58 ms，画薄层（等显卡做完）4.1 / 1.3 / 1.4 / 2.1 ms，内核合成 13.7 / 12.0 / 10.8 / 11.2 ms，整帧（含 three 画 900×700 的画面）66–74 ms；落笔建表 31 ms；抬笔 234 ms（整笔重画 18.5 ms、落层 148.5 ms）。
- 改前 → 改后：实例方块从「整块画布多边形的格子范围」改成 tipUvBox 之后，同一笔（836 颗）的范围 670×336 → 468×134；每帧上传的从「到现在的全部实例」改成「这一帧的」；拷定型层从整张改成这一笔的范围。
- **还随整个模型 / 整笔涨的点**：每帧从头数一遍笔尖位置（内核 StrokeCore.forEachTip 没有「从第几颗起」的口）；落笔建紧凑表随画板格数（2048 见方 178 ms）；内核合成每帧整张合成（随画板大小，不随笔画）。
- **换手的规矩**（统筹 11-11）：共用一个显卡画面的三方（three、画画内核、三维的离屏接口），**进门的人自己把要用的状态全设好，不假设别人留下了什么**；three 因为有状态缓存，别人动过之后要叫它作废（离屏接口每个动作结尾、画板合成之后各 `renderer.resetState()` 一次）。画画内核合成之后会留着第 0 个贴图槽和顶点缓冲的绑定——照这条规矩是允许的：**不许假设第 0 个贴图槽是空的**。离屏接口的进门 = `offscreen-gpu-gl.ts enter()`（开关、颜色写、上传 / 读回缓冲和开关；画的时候贴图槽上的采样器解开）；探针 `probe-space-rules` ⑤′ 把状态弄脏再画、逐字节对干净时画的。

## 追记 2026-11-11（施工单十五，Claude Opus 5.5）：开始画——选画布大小、连成片、留格跟着画布

```
上方正中主按钮「开始画…」（app/primary-button.ts；改模型的行先问输入闸）
  → 面板（canvas-size-picker.ts，openRowsSheet）：五档各按「连成片 + 留格」真铺一遍（layoutFaces，只算不改）→ 一格多大；open-memory.ts → 打开占多少显存
     物件已有画、选了没进画的面：多几行「加进已有的画」（layoutAppend 照补面的铺法试一遍，只算不改）
  → 选了一行：新开 = runAction("mesh.startPaint", { canvas, arrange: "patches" }) → applyStartPaint：layoutFaces(base = canvas, gap = gapForCanvas(canvas), style)
               加进 = runAction("mesh.paintAddFaces", { tex }) → meshPaintFaces → 画的维护那一步 layoutAppend(gap = gapForCanvas(那张画布的宽))
layoutFaces(style = patches)：patchesOf（种子按面积、一样大看面心位置；**离种子近的先试**（堆；施工单十六改，以前先进先出按编号）；每个三角形和 e × t 的夹角 < 45°；压平不叠 = 分离轴 + 格子哈希；
    **收了之后片不太空**：压平面积 ÷ 包围盒 ≥ PATCH_MIN_FILL 0.5（施工单十六）；两张面以上的片最后转到包围盒最小的方向 = tightFrame：凸包 × 每条外沿边的方向）
  → 每个密度：每片 flattenAll（和一张面一块同一串算式）→ 按包围盒一行一行排（pack）→ 二分找 base 见方里放得下的最大密度
```

- 碰多少东西：分片一次 O(面 + 边)（叠没叠用格子哈希，只比附近的三角形；离种子近的先试多一个堆 = O(面 log 面)；转方向 = 每片一次凸包 + 外沿边数 × 凸包点数）；每个密度 O(角数)；二分 ~log(密度) 次。面板五档 = 五次（大模型上一行一行填，不挡面板）。
- 实测（软件显卡这台电脑，2021 的 7835 张面）：面板五档填完肉眼一两秒；数在施工单十五的施工记录里。
- **还随整个模型涨的点**：开始画那一下的铺法随面数（只在开始画 / 换大小时做一次，不在落笔路径上）。

## 追记 2026-11-11（贴图主线 1-4c，Claude Opus 5.5，小弟自己合）：画画的准备 + 每格的表定长

1-4b 那一条（上一节）改了三处，别的不变：

```
进画画工作台（1-7；调试钩子 / 探针没有工作台 = 钩子自己先做这一步、量出来单独报）
  → SpacePrep.ensure(这个物件上这几张画的每份摆放)（paint/space-prep.ts）
       键 = 网格体（对象身份）+ 修改号 + 摆放 + 那一套贴图坐标 + 画布宽高 + 间隔；键对上 = 什么都不做
       对不上（第一次 / 改过模型 / 撤销到建模那几步 / 换了显卡接口）→ 旧的放掉 → buildTargetGeo（整份几何：1-3a 格子、归属表、世界角、相邻）
         → checkLayerLimits（只跟物件和画布有关的上限：画布边长、块数、每张面三角形 ≤ 1024、面表 / 三角形表放得进数据图；超了 = 记下那句人话，不抛）
         → uploadCellTable（每格 8 字节 RGBA16UI：块号 + 1 的低 / 高 16 位、取样点偏移 x / y，1/1024 格）
  只留这次给的那几份（同一时间只有正在画的那个物件占着显卡）
落笔 SpacePaintStroke：prep.take（不现成 = PrepPendingError「画布的表还在准备」/ 建不了 = 那句人话，这一笔不开始）→ SpaceStroke(…, geos 借来的) → SpaceLayer(…, cells 借来的)
  落笔那一下还现做的：这一笔的三角形公式表（每个三角形 15 个数，减去落笔点；O(三角形)）+ 两张离屏图
每帧：同上一节；着色器每格读 uvec4（块号拼起来比、取样点 = 中心 + 偏移 / 1024），三角形公式钉在它自己的第一个角上（q = 取样点 − 角）
换文件：每帧开画前 prep.checkEpoch()（文档号变了 = 全放）；离开画画工作台 = release()
```

- 哪个操作走哪条：画 / 擦 / 取消照旧走上一节那条；「准备」是新的一条，进工作台、撤销到建模之后（工作台下一帧）各走一次，键对上就是空操作。
- 碰多少东西：准备 = 随整个模型（几何）+ 整张画布（每格的表）涨，**只在进工作台 / 改过模型时做一次**；落笔 = 随这个物件的三角形数（公式表）；每帧照旧随这一帧新增的笔尖。
- 实测（swiftshader 无头，这台机器；`test/probes/probe-paint-scale.mjs`，数在 `20261111-paint-workorders-11.md` 1-4c 施工记录）：改前每落一笔现建几何 + 每格的表（6144 张面 211 + 57 ms 再加上传，24576 张面 437 + 73 ms）；改后落笔只剩三角形公式表（6144 张面约 20 ms、24576 张面约 48 ms），准备挪到进工作台（6144 张面约 310 ms、24576 张面约 630 ms）。
- 改前 → 改后（每格的表）：RG16UI（4 字节）+ 只存块边格子的取样点表（16 位编号，默认密度 96 张面就溢出）→ RGBA16UI 定长 8 字节，没有第二张表；1024² = 8 MB、4194304 格 = 32 MB。
- **还随整个模型涨的点**：准备里的整份几何（6144 张面约 230 ms、24576 张面约 540 ms，统筹 11-11：记下、这一张不追）；落笔时的三角形公式表（同上，24576 张面约 48 ms）；每格的表随画布格数（1024² 约 80 ms、4194304 格约 200 ms 含上传）。

## 追记 2026-11-11（贴图主线 1-2½，Claude Opus 5.5，等 Fable 看过才合）：贴图坐标进文件

```
存：documentFromScene → 先查「内核里有一列、贴图坐标表里没有那一行」= 内部出错、抛（不悄悄丢）
    → definitionToDoc（网格体）→ meshDocFromKernel(内核, 表的每一行)：每一套从内核里同 GUID 的列取，和 loopVert 同序，这一套没值的面写 NaN
    → encodeMeshItem：有 uvSets = 盖 CATSUP_mesh 2.0 + uvSets[{ guid, name, width, height, pxPerM, loopUv: bufferView }]；没有 = 照旧盖 1.2（逐字节和以前一样）
读：decodeMeshItem → migrateExtension（2.x 以上 = 拒开；1.x → 2.0 空迁移）→ readUvSets 收口（坏的部分按没有处理、记进 readNotes.uvDropped）：
      整个 uvSets 不是列表 / 一项不是对象 / 一套的身份号、宽高、密度、loopUv 不对 → 这一整套不认；同一个网格体里重号 → 这几套都不认；
      一张面一半有数一半 NaN、无穷大、落在画布外面 → 这张面在这一套上整面写成 NaN
    → readDocument 末尾 paintReadChecks：别的定义借用单品的画 → 那一格当没有材质；layout 指不到 → 孤儿；走画的面没有位置 → 记一笔
    → sceneFromDocument：表的行 + kernelFromMeshDoc 每一套建一列、整面有值才给（读进来的一定过 paintIssues 自检）
    → Session.noteFormat → formatNotesSay：每一条一个通知（哪个物件、哪一套、几张面、为什么；坏数据那几条说明「再存盘会把这些坏的部分去掉」）
比内容（粘贴对账）：canonMesh 每张面的角上的数跟着面一起转（从最小下标起）、按面排序；套按身份号排
```

- 碰多少东西：存 / 读都随「角数 × 套数」涨（一遍扫），不随画板大小涨；收口那一遍同样一遍扫。
- 实测（node）：`uvPainted` 样本 11 KB（12 张面、一套 1024×256、一张两层的画 2.3 KB），来回一趟和再存都逐字节一样。
- 拿旧版本真代码读新文件：`node scripts/old-reader-check.mjs [--n 200] [--seed 1] [提交…]`（默认 v0.18.50 = 53878ec、v0.19.18 = 609bff1；各读 17 份 golden + 200 份随机）。
- **还随整个模型涨的点**：没有新的（贴图坐标跟着网格体本来就整份存）。

## 追记 2026-11-11（贴图主线 1-8a，Claude Opus 5.5，等 Fable 看过才合）：撤销加上画（画的每一步进三维的撤销栈）

```
一笔：调试钩子 / 以后的笔 → SpacePaintStroke 抬笔 → 档口 end（内核落层、封一步）→ HostedSteps.onStep → 画板登记处 pending
      → commitStep → Editor.commitRecordsStep(画一笔 / 擦一笔, pending) → History.commitRecords：一条空的 batch 记号指令 + 「画」记录（不拷场景）；文档算改过
      （什么都没改的一笔 = 内核不封步 = 不长一步）
改模型：Editor.commitIn → History.commit（影子换真身）→ 收尾（补位置 / 强行对称）→ host.afterCommit：PaintBoards.follow（画板跟着贴图坐标改大小，内核封一步）
      → takePending → History.record("paint", …) 挂在这条指令的那一步上（同一步：撤销一起退）。「准备」里不再改大小。
撤销 / 重做：host.beforeHistoryMove → 开着的那一笔取消（零痕迹）→ History.undo / redo = 整步事务：
      ① 每种成分问一遍（画 = 画板在不在、有没有一笔开着、内核 directionOf 认不认这个方向；同一张画只问它这一步里第一条）→ 有一条说不能 = 什么都不碰、提示行「撤销没做成：…」
      ② 翻：撤销 = 指令倒着、记录倒着（一条指令里先翻画、再翻模型）；重做 = 正着。中间抛了 = 翻过的倒着再翻；翻回去也抛 = 那张画 distrust（内核 clear → onReset → dropRecords 摘掉它的全部记录、通知用户）
丢一步（截断重做段 / 额度驱逐）：成分的 dispose → 内核 drop（那一步的图块还池），画板的内容不动；画没了（物件删了 / 开始画被撤销）= 画板歇着（不合成），留到关文件（0-3a 改判）
扔画板（只在换文件时）：先取消开着的一笔 → 内核换 1×1 空根（现在的图块还池）→ 装载顺手清栈（HostedSteps.clear 逐步释放；这时的 onReset 不往三维的栈里摘）→ 图块账退租 → GLBoard.dispose（显卡上建的纹理全删、借的离屏图全还）→ 扔光了 port.clearPool
```

- 碰多少东西：一笔的记录 = 内核那一步（图块的差量，内核自己的账）；三维这边一条记录、一个数。撤销一步 = 挨个问 + 挨个翻，O(这一步的记录数)；不画画时多一圈「问」（没有 check 的成分跳过）。
- 实测（node，同一串 300 步挪点；main vs 这条分支，各跑五遍取中位）：撤到头每步约 3–9 µs（两边在噪声里，分支不慢）、撤销记录 633 KB 两边一样。
- **还随整个模型涨的点**：没有新的。摘记录（dropRecords）扫整个栈一遍，只在「这张画以前的步全作废」时发生。
- **审查补（同日）**：扔画板以前不还图块（只记个「扔了」），现在还；测试 `test/paint-undo-leak.test.ts` 量内核图块池回到开始之前。
- **0-3a 内存的额度接上（同日，统筹定）**：
  ```
  开机（第一块画板之前）：initPaintTileJobs → 图块池额度 128 MB（池上的 setRawQuotaBytes，只设一次）+ 压缩编码器 + 泄漏上报（调试日志）
  只在有画板时（第一块建出来起、换文件全扔了停；画板登记处 active → TileJobsDriver.setActive）：
    每 250 ms：停够 1 / 5 / 30 秒 → compactOldest(5 / 15 / 50 ms)（画画仓 background-sync-jobs 同一张表；有输入归零）
    切到后台：compactAll
  没压缩的图块超额度：落层时内核当场压最老的（宁卡不爆）
  三维撤销栈：每次提交 evictToQuota → usageBytes 一次（「画」= volatileBytes：现问内核，压缩后记压缩后的大小、没压缩记 0）→ 超额从最老端整步驱逐、驱逐一步减一步
  ```
  碰多少：空闲压一次 = 给的毫秒数 + 最多一块图块（实测 node 每块 3–6 ms）；全压 = 随没压缩的块数；提交时的 usageBytes 随栈里的记录条数（以前驱逐每一圈都全扫一遍，现在只扫一次）。实测和曲线在施工单十二末尾「0-3a」那一节。
  画板寿命改判：只在换文件时扔（「歇着且记录数为零就扔」会丢画）。显卡那份在 `probe-paint-gpu-release` 里数（建的 = 删的）。

## 追记 2026-11-11（贴图主线 1-8b，Claude Opus 5.5，等 Fable 看过才合）：⑨ 文件加上画——存盘的钉点、读回来的冷的画

```
存盘（写家 / 安家 / 导出 / 崩溃快照 都走这一条；session.ts freeze → finish）
  记 revAtStart ─┐ 同步一口气（钉点；中间不 await）
  documentFromScene（新拷的）+ 桌面态 / 参考窗 / 缩略图
  PaintSaver.freeze（src/paint/save.ts）：每张分层的画定来源
    有画板 + 缓存同版本 → 缓存（分层字节 + 合成图）
    有画板 + 版本变了   → 内核 exportData（冻结拷贝）+ 当场合成读回（composeBytes：整张重新合、不带宿主的薄层、垫材质底色；不用显示那张增量合出来的）+ 裁高
      一笔当中存（切后台 / 失焦、关页、人按保存；2026-11-11 量过）：exportData 和 composeBytes 都只看落定的 = 存的是这一笔之前那一版，合成图里没有半笔；
      存完显示下一帧整张重合（带薄层）。名册每个来源一条这样的检查 = probe-mid-stroke-save（守卫 test/hand-busy.test.ts 扫 hand-save-check 标记）
    没画板 + 行里有字节（冷的）→ 原样
    没画板 + 没字节（没画过）→ 空白分层（按宽高编一次），不存合成图
  ─┘
  finish（异步）：内核编码分层（encodeDocToOra）、PNG 编合成图 → 进缓存 → 冻结那份文档的贴图行换成新行 → writeCatsup
  库的写最后一次写完；savedRevision = revAtStart（编码期间的改动让它仍算改过）；编码出错 = 这一轮整个没成、提示行说是哪张画
  崩溃快照：mode = snapshot，不现编（缓存 / 行里的 / 空白），画板比缓存新 = paintStale（恢复时说「画可能少了最后几笔」）
  后台先编：不单开定时器——自动保存的节奏（file / transient 家拍快照之前 refresh）+ 切后台（flushForHide）

读回来（冷的画）
  读：贴图行带着分层字节 + 合成图（CATSUP_textures 1.1 composite），不建画板
  每帧准备 sync → syncCold：合成图的记号（长度 + 校验和）和底色对得上、PNG 头的宽高合法 → board() 给一张 TextureRef（paint: { base }）
    渲染器解码（createImageBitmap，不翻）→ 显示图归活的图那个模块建（`live-image.ts fromBitmap`：位图原样进第 0 级、缩小图走同一个 `mips()`、夹边、放大最近邻、缩小三线性、不跟画风）→ 和热的显示逐像素相同
      追记 2026-11-11（v0.19.36，Claude Opus 5.5）：v0.19.35 起热的那张缩小图换成自家 2×2 平均，冷的还用 three 的 generateMipmap → 缩小着看时冷热差一点（`probe-paint-scale` B / C / D「冷的 = 热的」红，main 上复现）。
      规矩：一张画只许有一份缩小算法，冷热、大小都一样；显卡画面丢了从留着的位图重传。显存读数把画的显示图算进去（ExternalTexture 没有 image，以前数不到）。
      还随打开过的画涨：解码缓存 texCache 从来不删（冷的变热之后旧的合成图显示图还在），归内存账（流畅第 11 条）。
      追记 2026-11-12（施工单十九第 1 刀，Claude Opus 5.5）：不再涨。缓存的命跟着内容：提供者给 `retained()`（文档材质表里每个材质交出去的材质引用和图 + 画板现在的图，可见不可见都算），
        渲染器每次重拉内容（syncPools 开头 releaseUnretained）把不在里面的放掉——解码缓存 texCache、贴图 uniform texU、贴图材质 texMats、铸铜那组材质（pbr.dropMap）、冷的画的显示图（live.dropStatic）。
        碰多少：材质表 + 缓存条数，随文档里的材质 / 贴图数涨，不随模型涨；只在内容变了时做。撤销掉的图 = 放掉（重做回来再解）；换文件 / 新建 = 全清；藏起来的物件的图不放。
    合成图没有 / 作废 → 照底色；只是底色变了 → warm() 自己热一次重新合成
  落笔：stateOf = cold / warming → 这一笔不开始、提示行「这张画还在打开」、warm()；view-only → 说为什么
  warm()：内核解开分层字节（主线程一整块）→ 查宽高 → 建画板（大小 = 分层的）灌进去 → 热（留到关文件）；不对 / 解不开 = 只能看不能画
  ensure() 碰到冷的画 = 抛 ColdPaintError（绝不建空白画板：存盘时空白的会盖掉它）
```

- 碰多少：钉点 = 每张改过的画一次 exportData（随这张画的图块数）+ 一次合成读回（随画布大小，真显卡上会等显卡做完）；没改过的画零成本（缓存）；冷的画零成本（原字节）。finish = 每张改过的画一次编码（桌面 node：1024 × 1280 两层 135–339 ms，随画的内容）+ 合成图 PNG 编码。读回来 = 冷的画零解码（PNG 交给浏览器异步解）；变热 = 一次解开（19–113 ms）。
- 实测（无头 swiftshader，探针 probe-paint-save ⑦）：存盘时主线程最长一次没空 18–118 ms（画了一笔再存、要重编那张画时在上沿）。冷的十张画：画板 0、图块池 0、渲染器每张一份显示用的图。
- 还随整个模型涨的：存盘时 documentFromScene / writeCatsup（以前就有）；画只随改过的那几张涨。

## 追记 2026-11-11（贴图主线 1-7，Claude Opus 5.5）：画画工作台

```
进网格体 → 工作台下拉「画画」（modes/paint.ts；只对网格体）
  每帧准备之前 PaintWorkbench.tick()：换了工作台 / 正在编辑的物件 → 三角格子算好 + 这个物件上冷的画 warm()（1-8b）
  　　　　　　　　　　　　　　　　　　 然后每帧 keepPrepared：新建的画建画板、热的画的每份摆放 SpacePrep.ensure（键对上 = 空操作；撤销改了模型 = 这一帧重建，1-4c）；出了画画工作台 = SpacePrep.release()
  开始画（没画 / 选中了没画的面）：右下「开始画」= 动作 mesh.startPaint → startPaint 指令（一步撤销）
笔 / 橡皮（编辑器的工具只交「哪把、哪个阶段、在哪」：ToolCtx.paint → 宿主）
  down：射线打正在编辑的这个物件（surface-pick）→ 面 → 它走的画 → 门（1-8b：冷的 = 不开始 + 解开；只能看不能画 = 说）
        → SpacePaintStroke（1-4b；落点只认这一份摆放；笔 = tool-config 的大小 / 浓度 / 硬度 + paint-color 的颜色）
  move：一个点一帧；一笔当中相机不动（gestures cameraLocked）
  up：落层 → commitRecordsStep（1-8a）；一格都没碰到 = 不封步 = 不进栈
  建这一笔的表出错（比如格子超过紧凑表上限）：这一笔取消（零痕迹）+ 提示行说人话（不在每帧的「准备」里抛）
吸管：点一处 → 画过的面 = 显示那张合成图那一格（PaintBoard.pixelAt；冷的先热）、没画的面 = 材质颜色 → paint-color.set → 回到上一把笔
颜色：只有一个入口（paint-color.ts）：色块（家族色表）/ 填颜色代码（#rrggbb）/ 吸管
```

- 碰多少：tick = 比一个键；换物件那一下 = 三角格子（随这个物件的面数）+ 冷的画各解开一次。落笔 = 建这一笔的表（随画布格子数，见 1-4b）。不进画画工作台 = 一点不多做。
- 实测（无头 swiftshader）：24576 张面、画布 1024²，切进来 261 ms；存了重开等画热好 1408 ms（解开 1024² 的分层字节）。

## 追记 2026-11-11（施工单十六，Claude Opus 5.5）：画布小窗、按一格多大开始画、按总大小的画不长大

```
画布小窗（app/canvas-window.ts；关着什么都不做）
  界面例行刷新 syncUi → canvasWin.sync()：物件 / 画 / 选区变了才动；线的键 =（物件、画、那一套坐标、宽高、网格体修改号）变了才 atlasOutline 重算
  每帧开画之前 beforeRender → … → paintBoards.prepare → canvasWin.frame()：比一次「落定的内容的键」（PaintBoard.committedKey，不含薄层）
     一笔当中不变 = 什么都不做；抬笔 / 撤销 / 装载 = composeBytes 读回一次 → 小窗的 2D 画布（只是显示）
  小窗里悬停 → ViewState.peekFaces（editor.viewExtras）→ highlightMarks 当悬停画；小窗里点 → editor.selectExpand（一步）
开始画「按一格多大」→ runAction("mesh.startPaint", { density }) → op { density, fit: "density" }
  → layoutFaces(squarish)：宽 128 / 256 / 512 / 768 … 挨个试（留格跟着宽），排完的高 ≤ 宽 = 定 → 那一套记 fit = density
补面（画的维护那一步 meshLayoutPaint）→ layoutAppend(grow = fit === "density")：按总大小的画不长大，放不下的先没位置（照底色），提示行说「这张画定的是 W × H」
```

- 碰多少东西：小窗开着、一笔当中每帧 = 一次字符串比较（不读回、不重算线）；读回一次 = 画布大小（只在抬笔之后）；线重算 = 这张 atlas 上的面 + 每张面在画布上的面积（盖住 / 共用按格子中心数）。按一格多大开始画 = 试几个宽、每个宽排一次（2048 以内最多 9 个宽）。
- 实测（probe-canvas-window，盒子两张画 256 见方）：开着小窗画一笔 25 个点，一笔当中读回 0 次、线重算 0 次，抬笔之后读回 1 次。
- **还随整个模型涨的点**：小窗的线重算随这张 atlas 上的面数（只在模型 / 画变了时）；「每格归谁」随画布大小（只在打开那个开关、画变了时）。

## 追记 2026-11-12（施工单十九第 3 刀，Claude Opus 5.5；等统筹看 diff）：画板睡和醒——每帧准备只醒着正在编辑的
- 用到的内核口：v0.14.85 的 `GLBoard` 睡和醒 + `createSharedTilePool`。一份文件一个合用池：登记处建第一块画板时建，`disposeAll` 里画板全扔了之后才退。
- 每帧（`main.ts beforeRender`）：`paintWb.tick` → `boards.setEditing(这个物件上的画；不在画画工作台 = 空)` → `boards.prepare`：
  1. sync、这一帧的准备活（不变）；
  2. 每块不歇着的画板：睡着、显示的那版还对（`displayStale` 假）、渲染器没说要（`want`）、又不该醒 = 跳过，不碰显卡；否则 `compose`（睡着的在这里经 `gpu()` 叫醒），交出新版本记 `freshAt`；
  3. 末尾 `sleepIdle`：不在编辑、没开着一笔、这一帧没交新版本（或者歇着）的 → `beforeSleep`（`PaintSaver.prime`：缓存旧了就同步钉一份，即导出分层 + 整张合成读回，后台编码）→ `board.sleep()` → `prepared = null`。
- 渲染器（`live-image.ts update`）：`current()` 空 = 接着显示自己那份拷贝；手里没有拷贝（第一次、画面丢过、回收过、换了缩小图做法）→ `want()` → 下一次准备合一次。
- 随什么涨：醒着的只有正在编辑的那几块（加上这一帧要刷新的）→ 内核那一半（图块池、索引小图、合成目标）不随物件个数涨；渲染器的显示图每张画一张（随画数涨，这是最小的那一份）。
  实测（`probe-ten-objects` M，10 个 512² 物件各画一笔）：每多一个画过的物件，显卡 +5 张 18.3 MB → +1 张 1.33 MB；10 个一共 188.3 → 35.3 MB；帧缓冲 +1 → 0。
- 睡着时的写：撤销翻步 / 跟大小 / 装载只动内存 → `displayStale` → 下一帧醒来合一次 → 再下一帧睡回去（醒一次 = 一次整张合成 + 渲染器一次整张重拷）。
  存盘读回 / 吸色走 `borrowGpu`（同一个同步段里醒、用、睡回去）。核对（`diag.check`）把睡着的也叫醒核一下（换了版本记 `freshAt`），下一帧睡回去。
- 来回切两个物件（`probe-ten-objects` W）：每轮池收走 11–14 片（是睡下那块把自己的片让出来）、上传 3–6 片、重建 0 次，池停在 64 片。

## 追记 2026-11-12（施工单二十 1a，Claude Opus 5.5）：画画的一笔——笔从表里来，压感和时间从指针来
- 指针（`app/gestures.ts tp`）：`ToolPointer` 带上 `at`（PointerEvent.timeStamp，抬笔结算那次就有）和 `pressure`（这次加的）。
- 编辑器拖动时（`trackGesture`）把这一下的指针递给工具：`ToolHandler.track(ctx, s, travel, ev?)`。只有画画工具看它；悬停、点两下取点、抬笔结算那几处不递。
- 画画工具（`modes/paint.ts`）把压感和事件时间放进 `PaintPointer`，交给画画控制器（`app/paint-workbench.ts`）。
- 画画控制器：
  - 起笔的笔 = 笔的表那一行 + 旋钮（大小、浓度、硬度）→ 内核 `resolveBrush` → `ResolvedBrush`（`paint/brush-kinds.ts resolvedBrushOf`），取代以前调试钩子那支 `hookBrush`。叠法、是不是橡皮也从记录算（`compositeMode`、`tool`）。
  - 一笔的时钟和压感（`controller/stroke-clock.ts`）：落笔那一下的事件时间像样（和抬笔结算同一个判据 `eventTimeUsable`）就整笔按事件时间，不然整笔按处理时刻；不往回走。压感只信笔的，鼠标 / 手指一律 1。
- 这一版两支笔的数和 v0.19.54 一模一样（压感系数 0、不收尖、不跟手、间距 0.1），所以画出来逐字节相同（门：钉死事件时间的合成笔事件，压感故意在 0.2–0.9 之间变）。临时把普通笔的压感系数改成 0.6，同样几笔就画得不一样了（墨 1011 → 746 像素），说明压感真的传到了一笔里。
- 调试钩子 `paint.stroke` 照旧用 `hookBrush`（探针的笔），不走这条。

## 追记 2026-11-12（施工单二十 1b，Claude Opus 5.5）：挑笔、每支笔的旋钮、平滑
- **笔的表**搬进 `paint/brush-records.ts`（不引用三维的东西，只引用画画内核；以后搬进内核）：四行 = 普通笔、橡皮、草稿笔（照画画软件「铅笔」）、勾线笔（照「勾线」）。`paint/brush-kinds.ts` 留三维这边的对照（每支笔归哪把工具、擦不擦、怎么叠、走哪条路、这把工具拿的是哪支）。
- **挑笔**：工具条的「笔」下拉 = 工具配置 `paintPen.brush`（选项从笔的表生成）。
- **每支笔的旋钮**（`app/paint-brushes.ts`）：活的旋钮照旧住工具配置（左栏滑条 / 工具条读写它）；换笔 = 手上这组存回上一支、套上新的那支（记过的用记的，没记过的用记录里的初值），大小夹到新那支的上限 `size.max`；左栏大小滑条的上限也问它。碰多少：换笔一次 = 三个数；不换笔不多做事。
- **起笔**（`app/paint-workbench.ts`）：笔 = 这把工具现在拿的那支（`brushOf`）+ 旋钮 → `resolvedBrushOf`；**平滑** = `strokeSmoothOf` → 内核 `resolveSmooth(跟手, 防抖, 1)`（画画仓 v0.14.86 收成的那一个函数）→ `SpacePaintStroke` 的 `smooth` → 内核 `StrokeCore` 的平滑器；跟手、防抖都是 0（普通笔、橡皮）= 不递 = 和以前一样不平滑。抬笔时 `core.finish()` 收平滑的尾巴（本来就有）。
- **跟文件走**（桌面态 1.6）：载入 = `paintBrushes.apply`（每支笔的旋钮 + 每把工具拿的哪支）；换笔 / 改旋钮 = `toDesk` 写回 `brushes` / `active`（从上一份起步：本版没有的笔、别的 tool 原样留着；没碰过的笔不写）。不标脏、不进撤销。1.5 的 `tools` 读成普通笔 / 橡皮的旋钮、不再写。
- **门**：普通笔 / 橡皮和 v0.19.55 逐字节一样（钉死事件时间和压感的三笔普通笔 + 一笔橡皮，经画画控制器；两边各两次同一个哈希）；同样几笔换草稿笔 / 勾线笔就不一样（墨 21864 → 13299 / 12390 像素），各自两次一样。门的脚本是临时的，没进仓。
- 调试钩子 `paint.stroke` 带 `kind` = 走笔的表 + 平滑（和画画工作台同一个解析；普通笔 / 橡皮解出来 = 以前的 `hookBrush`），不带 = 照旧 `hookBrush`。`probe-live-region` 按路一组：越叠越浓的笔、橡皮、取最浓的笔（草稿笔代表，勾线笔同一条路）。

## 追记 2026-11-12（施工单二十一第 1 刀，Claude Opus 5.5）：画板的二维落笔口（还没有界面）
```
画布上的一笔（第 1 刀只有调试钩子 paint.stroke2dOpen / stroke2d；第 2 刀小窗接上手走同一个口）
  落笔的门（main.ts paintStrokeGate：锁 / 冷的 / 只能看不能画）
  → PaintBoards.openBrushStroke(贴图, 笔, 第一个点, {erase, smooth})：登记成开着的一笔（撤销 / 重做 / 扔画板之前 cancelOpen 取消）
    → PaintBoard.openBrushStroke：问锁 → 档口（StrokeSession，overlay 方式；同一个令牌 wp.begin）+ 内核的 BrushEngine.beginStroke
  move（画布像素、压感、一笔里的毫秒）→ session.extend → 这一版按变了算（每下都算，见下）
  每帧准备：compose 把这一笔的笔尖单子（collectStamps）当 overlay 垫进合成（内核对它整张重合）；存盘的 composeBytes 不垫 = 一笔当中存的是落定那一版
  up → session.end → commitStamps：问锁 → gpu().commitBrushStroke（bakeStamps 写回链，照画画仓后端）；没落成 / 抛 = 档口取消令牌、整笔回滚
     → 封的步进同一个 HostedSteps → commitRecordsStep（一笔 = 编辑器撤销里的一步，和模型上的笔同一串）
```
- 碰多少：一笔当中每帧 = 引擎出笔尖 + 内核整张重合一次（随画布大小涨，不随模型涨）；显示那一侧这一版按整张拷。抬笔 = 一次落层（读回碰过的那块）。「只重做改到的那一块」第 2 刀再量。
- 带平滑的笔：平滑器攒着的那段尾巴每动一下都变、引擎不一定报脏区，所以每动一下都让版本往前走（只看脏区 = 合成拿旧图交差，mid-stroke-save V12 抓到过）。
- 名册：「画画的一笔」= 画画工作台按着一笔 ∨ 哪块画板开着一笔（PaintBoards.anyStrokeOpen）。
- 内核 v0.14.87：档口落笔尖单子那一步抛 = 先取消令牌再抛（以前漏了，令牌一直开着挡住下一笔）。

## 追记 2026-11-12（施工单二十一第 2 刀，Claude Opus 5.5）：在画布小窗里画
```
小窗的画布（ui/image-view.ts，不认识三维）
  按下：手指 = 看（挪、缩）；笔 / 鼠标左键 → 问宿主 stroke.wants（画画工作台 + 手上是笔 / 橡皮 / 吸管 + 小窗里有一张画）
    要 → 之后的移动（含合并的事件）/ 抬起都交给宿主（格坐标），不挪不点；画着时别的指针不理
    不要 → 照旧：拖 = 挪、点 = 在三维里选面；鼠标中键拖 = 挪；滚轮 = 缩
  canvas-window.ts → main.ts canvasPaintPort：
    笔 / 橡皮：落笔的门（锁 / 冷的 / 只能看不能画）→ 这支笔在画布上能不能用（brush-records CANVAS_HOST）→ 手上那支 + 旋钮（大小 = 画布像素）+ 颜色
              → PaintBoards.openBrushStroke（第 1 刀的口）；时钟 / 压感 = StrokeClock（同 1a）；抬笔 = 一步（commitRecordsStep）
    吸管：显示的合成图那一格（PaintBoard.pixelAt；冷的先热）→ 颜色 → 回到上一把笔（PaintWorkbench.pen）
小窗的图（canvas-window frame，每帧准备之后）
  有一笔开着（小窗里画的或模型上画的）→ 跟着变：compose 版本变了 → 变化史 changedSince → 读回变了的那块的外包框（PaintBoard.shownBytes）→ 贴进小窗那张图
  没有一笔开着 → 照旧：落定的内容变了才整张读回一次（composeBytes）
```
- 碰多少：模型上的笔（小窗开着）一笔当中每帧读回变了的那块（256 的画上平均约 3000 格，整张 65536）；小窗里的二维笔显示那侧按整张报（统筹 11-12 定先不动，见施工单二十一第 2 刀的数），所以每帧整张读回。以前「一笔当中小窗不读回」那条改成了「一笔当中跟着变」。
- 还随整个画布涨的点：二维笔一笔当中每帧内核整张重合 + 小窗整张读回（≤256 不用管；1024 以上真机看得见卡再先量是哪一半）。

## 追记 2026-11-12（抬笔那一帧 + 二维笔只报变了的格，Claude Opus 5.5；统筹 11-12）
- **读数**（画画工作台工具条「读数」）：多两段——「抬笔落层」（模型上的笔 = 收路 + 落层，整笔重画薄层算在画薄层那几段里；画布上的二维笔 = 落层）、「画布上的笔」（二维笔每一下走步出笔尖）。角标单独留一行「上一次抬笔那一帧 X（落层 · 内核合成 · 拷显示图 · 缩小图 · 画场景）· 后一帧 Y」，一直显示到下一次抬笔。
- **二维笔每一下**（`PaintBoard.stampsMoved`）：比上一下和这一下的笔尖单子，从第一颗不一样的往后，两边每颗笔尖的外框（半径 × 椭圆长短比 + 2 格）标进脏格子 → 显示那一侧只拷这些格。一颗都没变 = 版本不动。内核那一侧对笔尖单子照旧整张重合。
- **抬笔落层**（两条路）：落层时画板记下「这一次落层碰过的格」（二维笔 = 落下去那份笔尖单子每颗的外框；模型上的笔 = 宿主薄层报的格，没报 = 外框）+ 落层前后的内容键；下一次合成如果落定内容只变了这一下（版本正好往前一格），显示那一侧只拷这些格 ∪ 拿掉薄层 / 笔尖单子的格；别的（撤销、装载、改大小、换底色、画面恢复、落层失败）照旧整张。档口的重渲通知、`SpacePaintStroke.finish` 落成之后不再补「整张作废」。内核那一侧照旧整张重合（markContentDirty）。
- 对不对：node `paint-2d-stroke` ②″（每一下 + 抬笔，前后显示图变了的像素都在报的格里；缩小外框就红）、probe-live-region（模型上和画布上各条路各种极端，画到一半和抬笔后显示图每一级 = 整张重拷）。
- **还随整个画布涨的点**（内核里，没动）：① 二维笔一笔当中每帧内核整张重合；② 落层那一遍合成是整张画布（`bakeStamps` 的 `comp.begin(docW, docH)`，之后只读回外框 / 报的格）；③ 落层后内核整张重合（F-257）。

## 追记 2026-11-12（施工单二十一第 3 刀，Claude Opus 5.5）：平铺的画

```
新建（小窗「…」→「新建平铺的画…」；调试钩子 paint.newTiled 走后半段）
  表单（像素 16–256、在模型上一张 0.25–4 米）→ 锁着 = 不建
  → PaintSaver.blankOra(px, px)（存盘编空白的同一个编码器；那一层带 id 1、选中 1）
  → editor.commitOp(addTiledPaint)：贴图行（分层 + sizeM、没有 layout）+ 指着它的材质 = 一步
  → 小窗 showTiled：切过去、冷的先变热（好直接画）
显示
  画板登记处问 boardPlaceOf（uv | tiled）：tiled 的变热不查坐标大小；冷的合成图 / 活的图都带平铺标记
  stream-provider.refOf：平铺的画 + 画板有图 = 那张图 + 白；mapOf 只给 sizeM → 池网格照自由的图投影坐标（按 sizeM）
  渲染器：活的图模块按标记建显示图——重复平铺（REPEAT）、过滤跟画风（setTileFilter，和自由的图一样）；冷热同一套 → 逐像素一样
画（只在小窗里）
  小窗落笔 = 和铺在坐标上的画同一个口（canvasPaintPort → paintStrokeGate → 画板的二维笔 → 一笔一步）
  模型上（画画工作台 aim）：面的材质是平铺的画 = 不画、提示行说原因
存盘 / 撤销 / 锁：和别的画一样走（存盘钉点、画板的撤销成分、锁四层）；新建这一步走场景记录
```
- 碰多少：显示那一侧和别的画一样（只拷变了的格）；平铺的画没有轮廓、没有面表，小窗里不算线。
- 顺带修的两个老毛病（从 1-8b 起）：存盘器编的空白分层字节那一层没 id（再打开画不上）；合成图底色按完全相等比（白底的画每次打开都被解开）。
- 已知缺口：导出给别的软件（glb / OBJ）时，平铺的画只出底色（写盘烘焙只认原图）；「在模型上一张多大」只有几个档，没有自由输入。

## 追记 2026-11-12（v0.19.63，Claude Opus 5.5；施工单二十二第 1 刀 A / B）：边标记跟着拓扑操作走 + 接缝的显示

- **拓扑操作对边标记怎么走，只查一处** `src/mesh/edge-mark-rules.ts`：一起搬家的那组（`MOVING_MARKS` = 棱 / 平滑 / 软 + 接缝；倒角另有带隐藏的 `MOVING_MARKS_WITH_HIDDEN`）、并边按位怎么合（`JOIN` 表 → `joinFlags`：手标两条都有才留、接缝 / 隐藏有一条就留）、每个 `src/mesh/ops/*.ts` 一行说明（`OPS` 表）。拓扑操作里不再自己列位。**新加一位边标记 = `JOIN`、`MOVE` 各填一格；新加一个拓扑操作 = `OPS` 加一行**，不填守卫红（`test/edge-mark-rules.test.ts`）。行为上唯一的变化：挤出的帽现在也带接缝（以前只带三位，接缝丢）。
- **标 / 清接缝**：右键「接缝 ›」（自由建模）= 注册表 mesh 族指令 `mesh.markSeam` / `mesh.clearSeam` → 和「手标 ›」同一条 op `meshEdgeMarks`（`mark: "seam" | "unseam"`），设位走 `edge-smooth.ts markBits` 一段代码、撤销走网格体那条记录。选面 = 标这片面的外沿（`mesh-edits/index.ts seamEdges`）。「清掉手标」只清手标三位，不碰接缝。文件格式不变（`edgeFlags` 本来就有接缝这一位）。
- **⑦ 渲染多一个开关**：画不画接缝 = 工作台声明的 `Mode.showsSeams`（自由建模、画画 = 画）∧ 有正在编辑的那一层（演示锁里不画）∧ 这个定义是网格体。编辑器把它递给流提供者（`EditorStreamProvider` 第三个参数）→ `PoolMeshEnv.seams` → `buildEdgeRec(k, eid, seams)`：画的时候接缝进线批、不加 `CONTOUR_ONLY`（软边上的接缝也一直画）、带 `seam` → `edgeColor(loose, seam)` 换成 `PALETTE.edgeAccent`（引擎调色板里叫标记线，不认识「接缝」这个词）。**开关变了 = 那个池网格全量重建**（和 `backLook` 同一种：换工作台 / 锁上解锁才变，次数少）；内容键带 `:seam`，引擎重新拉。只标 / 清几条接缝 = 内核 `setEdgeFlags` 记了改动日志 = 增量，只重建那几条边。
- **画布小窗**：`atlasOutline(…, seamAt)` 把接缝上的边单独放进 `seam`（不进细 / 粗），小窗用同一种红画（`image-view.ts setLines` 的 `accent`；小窗那一半仍然不认识三维）。一条接缝在画布上出现几次（两边各在一片上）就几段。
- 量：没测性能（只在换工作台时多一次全量重建，标接缝是增量）。截图基线 28 个场景和主目录 v0.19.62 的构建对照：线稿 / 网格体 / 硬表面的 23 个逐像素数一样，另 5 个带影子 / 辉光的画风场景两边都在浮动（老的不确定）。

## 追记 2026-11-12（v0.19.64，Claude Opus 5.5；施工单二十二第 1 刀后半）：自动标接缝

- 入口两个：物件菜单（工作台下拉左边「物件」钮）「接缝 › 自动标接缝…」= 整个网格体；自由建模右键「接缝 ›」同一项 = 有选区时用（选了面 = 只管那几张，否则整个网格体）。指令 `mesh.autoSeams`（马后炮：折痕角度，默认 60°）→ 规划时调纯函数 `src/mesh/auto-seams.ts autoSeams` → 一条 op `meshEdgeMarks`（`mark: "seam"`，只列新补的边）= 一步撤销；规划结果带 `select` = 做完选中补的那几条（亮出来）。镜像分类 = 只改标记、直接做。
- `autoSeams` 每一步碰多少：① ② 范围里每条边一次（非流形 / 二面角，面法向按面缓存）；③ 并查集分片 + 每片切开后的欧拉数（`chartTopology`：每个点绕一圈分份）= 随范围里的面和边涨；④ 只对不是盘的片：Kruskal 对偶树（排序 = 片里的边数 × log）+ 粘回悬空切口（每条边进出队列常数次）；封闭没把手的壳多两次 Dijkstra（这一片的边）。最后再算一遍 `chartTopology` 报片数。全部随范围涨，不随整个场景涨。
- 实测（node 单线程，这台机器，检疫桶 user 的三个模型，一次性脚本不进仓）：小红帽 291 三角形 4–7 ms；wip2020 4556 三角形 58–95 ms；wip2021 15534 三角形 238–291 ms（30° / 60° / 90° 三档）。三个模型三档补完以后每一片切开的欧拉数都是 1（一张盘）。

## 追记 2026-11-12（v0.19.65，Claude Opus 5.5）：照顾旧东西的代码只住在门口（user 11-13「backward compatibility的税不应该太重，而且需要严格隔离，而不是渗透进每一个运行时逻辑」；统筹转、user 说「现在就可以挪」）

- **⑨ 文件 → 编辑器那一下多了一个门**：`app/session.ts` 打开时 `settingsNow(doc.settings)`（`src/format/migrate/settings.ts`）把文件里的 settings 换成现在的形状（单位制、吸附长度一定有且合法；尺度参考是现在的 id、旧的单选键已经并进来），编辑器的 `gridFromSettings` / `scaleRefsFromSettings` 只收这个形状（类型逼着先过门）。存盘时 `settingsFromGrid` 交给写的门 `settingsForFile`：给老读者照写 displayUnit / gridPreset / gridStep / gridSubdiv = 1、去掉旧单选键，键的先后照旧。文件读进来的那份 `CatsupDocument.settings` 原样留着（老文件原样写回字节不变）。
- **网格体进内核那一下**：`mesh/mesh-doc.ts kernelFromMeshDoc` 一律按 `format/migrate/mesh.ts smoothDefaultOf` 设默认平滑（文件缺 = 老文件 = 全是棱）；内核里只有「新建的网格体」的默认（`SMOOTH_DEFAULT_NEW`，值没变），没有「老文件的默认」。`MeshDoc` 本身不填（写回去字节不变）。
- **指令**：`applyOp` / `describeOp` 只认现在的名字；搬成插件之前的指令名（makePlanar / snapToGrid / restoreHierarchy）只在读复现包的 `scripts/replay-repro.mjs` 换（它顺手装上修复模块，插件指令重放得了了——以前一条都重放不了）。
- **贴图的三个问法**：`colorMapIn` / `paintIn` 不再查「另一个键也在不在」（这种行读文件拒开、进场景抛、写文件抛，运行时见不到）。
- 守卫 `test/legacy-at-door.test.ts`：`src/format/` 和画画内核拷贝以外，名字带 legacy 的只剩名单三项（旧文件后缀的声明 / 旧图库搬家 = 同步那一头不动 / 开机换旧设备偏好），只许减；搬走的旧键旧名门口以外不再出现。对拍 `test/settings-door.test.ts`：v0.19.64 的旧写法冻在测试里，3000 份随机老形状 settings 打开逐项一样、存盘 JSON 逐字节一样。
- 量：不涉及性能（打开时多一次对象拷贝）。冻样本 414 份用 main（v0.19.64）和新代码各读写一遍、各走一遍「打开 → 存」（随机数换成同一个种子），字节全一样。

## 追记 2026-11-12（施工单二十二第 2 刀，Claude Opus 5.5）：片的工作副本 + 展开

- `src/mesh/chart-mesh.ts chartsOf(网格体, 面, 切口)` = 自动标接缝和展开共用的一份工作副本（点按扇面拆开、朝向统一、边界串圈、χ / 亏格）。每片碰的东西随这片的面数涨；两遍（自动标接缝前后各一遍）。
- `src/mesh/unwrap.ts unwrap(…)`：每片 = 三角形（显示用的那套）→ 补洞（除最长那圈外，每圈一把虚扇面）→ Tutte（外圈摆圆上、里面解一次拉普拉斯，共轭梯度）→ SLIM 每轮：每个三角形 2×2 奇异值分解（随三角形数）+ 一次加权最小二乘（共轭梯度，每次乘 = 三角形数，最多 300 次）+ 最大不翻步长（随三角形数）+ 退步（每试一次 = 能量一遍 + 边界交叉一遍，边界段数的格子哈希）。随这一片的面数涨，不随整个模型涨；多少轮看片的形状（实测 3–10 轮）。还没有调用的人（第 3 刀接进「开始画」，放 worker）。
- 实测见施工单二十二第 2 刀施工记录（八个模型）。

## 追记 2026-11-12（v0.19.67，Claude Opus 5.5）：提交 / 撤销流程——一步全有或全无（起因 = user 的 a12b：带画的面点「建组件」，状态栏说「建了组件」、其实什么都没做；统筹审过两轮）
- **拒绝一个口**：`commitIn` 里三种拒绝（护栏 `OpRejected`、物件锁、演示锁）都走「这一步整个不算」：已提交的回滚（`rollbackStep`）、后面的不再做、第一次失败的原因记在 `stepReason`。以前锁着的两种只跳过那一条，一步里好几条时会**落半步**。
- **收尾写原因**：`closeStep` 走失败那一支：会话退回这一步之前 → 状态栏写 `stepReason`（这一步里谁写过成功都不作数）。
- **重做尾巴**：`History.commit` 清重做挪到「应用成功之后」；在一步里（编辑器传 `inStep`）第一条成功的提交只把原来的重做**停放**（`parkRedo`），成功收尾 `discardParkedRedo`、失败回滚 `restoreParkedRedo`（先丢这一步被撤回的半截，再放回）。不在一步里（单独用 History）= 当场丢。开一步 / 撤销 / 重做 / 装载前 `checkParked`：停放的不空 = 漏了一步（丢掉、`parkedLeaks` 计数、黑匣子一条；撤销随机串和 `probe-step-atomic` 断言 0）。
- **两个号**：`revision`（只增；画面、碰撞等缓存按它认场景，照旧）和 `docRevision`（只给 session 判断「有没有改动」/ 自动保存 / 崩溃快照用）：一步之内换场景先记着，成功收尾才加一并通知一次；失败的步不加（收尾时退回会话那一下也不算）。一步做到一半 session 看不到半截（不会因为半截就自动保存、或给空白新文件「安家」）。
- 钉住 = `test/probes/probe-step-atomic.mjs`（守卫、平时那一档）。

## 追记 2026-11-12（v0.19.68，Claude Opus 5.5；统筹 11-12 裁定，清点页 `ai-docs/20261112-save-faithfulness-audit.md`）：存盘忠实度三件

- **「算不算改过」= 文档改动号 + 设置改动号**：`Editor.docRevision` = 场景那一半（一步之内先记着、成功收尾才算，失败退回）+ 设置那一半（`_settingsRev`：住在文件 settings 里、不进撤销的网格五项 / 尺度参考）。设置那一半失败的步退不回、也不该退。`setGrid` 只在**文件那一份**真变了（`grid-settings.ts gridDocChanged`）且不是读盘 / 新建时升；自由建模自己那份吸附开关不进文件、不升；`toggleScaleRef / clearScaleRefs` 升。自动保存、崩溃影子（`snapDue`）、离开前那一问（`leaveGate`）都只看 `dirty()` = 改动号，所以跟着对了。桌面态（画风 / 屏幕 / 参考窗位置 / ☰ 停留页）照旧不算（契约 §5.7）。碰多少：O(1)。
- **读：悬空引用记账**：材质槽指着不在的材质（R1）、组 / 实例的上一层指着不在的组（R2）——修法照旧（当没有），记进 `readNotes.danglingMaterialSlots / danglingParents`，打开时说一句、算会丢（第一次存盘前要点头）。老格式 v6 → v7 升级时序号越界走同一个记账口（`MigrationCtx.dangling`）。`read.ts` 挂不挂 readNotes 改成按值判（以前手写键名单，新键没补 = 记了等于没记）。
- **写：兜底留痕**：`definitionToDoc / documentFromScene` 多一个可选回调 `onDrop`（实例的定义没了 W2 / 槽号指不到材质 W3；槽缺 −1 是正常写法不报）。只有整份存盘（`session.freeze`）传：记调试日志 `save`、状态栏如实说、`freeze()` 的结果带 `dropped` 数。已知的路走不到这两种。

## 追记 2026-11-12（Claude Opus 5.5）：笔尖找面的规矩写明
- 笔尖碰得到、沿面走得到的都画，**一条边上有几张面都一样**（user 11-13「这反而是正确的行为吧」）：邻接表把同一条边上的所有三角形两两连成邻居（`space-target.ts`），面片的边长在实心上时三张面互为邻居，笔会跨过去；只是贴着 / 插进去 / 叠着、没有共用点的走不过去。「拐角」限制代码里有（`tip-reach.ts maxAngleDeg`），界面不开。想改先找统筹。

## 追记 2026-11-12（Claude Opus 5.5；统筹 11-12 定的规矩）：合进 main + 推 = `scripts/ship-main.sh <分支>`
- 不再手敲「merge + push」命令串（v0.19.67、v0.19.68 两次：快进失败被管道吞掉、照推了）。脚本：任何一步不对就停；main 上有别人的提交 → 只碰文档 / 测试 / 脚本就先接上（rebase）再合，碰了随 app 发出去的东西就停；改了随 app 发出去的东西 → 版本号必须比远端新、升号之后不许再改、index.html 指着的包在树里；github 的 main 比本地新 = 停。`--check` = 只核对不合不推。红线组照旧另跑（`scripts/probe-sweep.mjs --redline --at=<提交>`）。

## 追记 2026-11-12（v0.19.69，Claude Opus 5.5；统筹 11-12 裁定、user「没问题」）：普通笔 = 平涂
- 笔的表里 `pen` 那一行改抄画画软件的 default-brush-fill「平涂」（工具条下拉里叫「平涂」，id 不动）：50 / 上限 800、硬度 0.9、压感全管大小（gamma 1.2、低通 50）、wash、间距 0.06、起笔收尖 0.5、跟手 0.1 / 稳定 0.2。鼠标 / 手指按满压（`controller/stroke-clock.ts`），不特殊处理。
- **走的路变了**：平涂是 wash = 「取最浓」那条路（和草稿笔、勾线笔同一条），起笔多了平滑（`strokeSmoothOf` = 内核 resolveSmooth）。「越叠越浓」那条路这一版没有内置的笔在用了（橡皮另一条路），代码留着；`probe-live-region` 的笔组按路一组，草稿笔那组并进平涂那组。
- 大小是旋钮、跟文件存：存过这支笔旋钮的老文件照旧；没存过的从 50 起。

## 追记 2026-11-12（Claude Opus 5.5；统筹 11-12 裁定，做人物那一趟的清点第 3 条）：rev() 拆成两个明着的入口
- 规矩：**文档改动号变 ⟺ 写出去的文件会变**（不算桌面态、缩略图、版本串）。`Editor.docChanged()` = 场景改动号 + 文档改动号（一步之内的先记着）；`viewChanged()` = 只让画面缓存作废。拿不准用 docChanged（多算安全、少算丢东西）。
- 只作废画面的四处：会话还原时换了上下文、撤销 / 重做纯选区（History 的 `undo` / `redo` 报 `doc`：这一步里有不是空 batch 的指令、或带了撤销记录 = 动了文档）、进组件、出组件。别的（提交、失败回滚、马后炮重做、读盘、画一笔的记录）都是 docChanged。守卫 `test/save-faithfulness.test.ts` 钉住这四处，新加一处 = 红。
- 探针 `probe-doc-revision` 两个方向都钉：每样动作做完比改动号和存盘字节，必须一致（v0.19.69 上 8 红 = 进出组件、撤销重做纯选区；新代码 44 绿）。已知多算（偏安全）：提交一条什么都没改的指令（把已经是接缝的边再标一次）改动号照样走，探针只打出来。

## 追记 2026-11-12（v0.19.71，Claude Opus 5.5；user 11-12 做 3D 打印小零件，统筹定的原则）：吸附的两种不许再混 + 推拉先改
- **原则（统筹 11-12；user「但吸附只在整厘米附近几个像素才咬 这里数学确实应该完全错了」）**：
  - 吸到一个具体的东西（点、边、另一张面的高度、停靠点）：目标是孤立的，按「光标离它几个屏幕像素」判。
  - 吸到整格（吸附长度的整数倍）：目标铺满整条线，运算是取整 `h := s · round(h / s)`，对任何 h 都做，没有「够不够近」，结果不随缩放变。
  - 两种都在：光标正指着具体的东西（几个像素以内）= 它优先；否则取整。按住 Shift = 不取整；键入的数不取整。
  - 拖出来的东西「动没动」按屏幕像素判（`gesture-consts.ts gestureMinLen` = 拖动门槛像素换成这一点的世界长度）；吸到的、取整出来的、键入的数只要几何上成立（不是 0）。
- **v0.19.71 只改了推拉**：开着吸附一律取整；求解器在被推拉那张面自己平面上给的格点 / 整数长度候选（高度一律是 0）从源头不收（意图门是第二层）；手势动没动问 `gestureMinLen`；取整得 0 = 不长东西、提示「不到半格（…），再拖远一点」、松手不提交；预演那一行由推拉的 `live()` 交出「推拉 … ｜整数长度 …」（以前交空串，被「预览：诞生 面…」盖掉）。探针 `probe-pp-snap`（画小面 → 适应窗口 → 推拉；1 厘米 / 1 毫米；适应窗口和缩小 8 倍同一个世界高度结果一样）。
- **开着吸附时，拖出长度 / 位置的工具现在怎么对待吸附长度**（v0.19.71；下一版按原则收成一处，`MIN_GESTURE_LEN` 那四十处同一版分类换掉）：

| 工具 | 现在 |
|---|---|
| 推拉 | **一律取整**（v0.19.71 起） |
| 移动（锁了轴 / 锁了面） | 一律取整（沿轴 / 面落到绝对格，编辑器 lockToAxis / lockToPlane） |
| 移动 / 缩放的手柄（transform.ts） | 靠近才咬（屏幕像素） |
| 旋转矩形的长度 | 靠近才咬 |
| 偏移 | 靠近才咬（2026-10-25 v0.14.19 起；以前一律取整。那次改动的提交说明引了 user「snap to incremental应该还要有一个捕捉阈」——要不要改归 user） |
| 卷尺（平行参考线的偏移） | 靠近才咬（同上那次） |
| 画线 / 矩形 / 圆 | 走求解器：格点 / 整数长度候选（求解器的「整数长度」= 没吸到别的时沿锚点方向取整，有捕捉阈） |
| 角度 15° 一档（旋转、量角器、弧、旋转矩形的角度） | 靠近才咬（屏幕上转过的弧长 ≤ 吸附像素）；按原则它也是「整格」那一种（铺满整圈），同样出自 10-25 那句 |

## 追记 2026-11-12（v0.19.72，Claude Opus 5.5；统筹 11-12 B 的前一半）：手势「动没动」按屏幕像素，几何只看几何容差
- **规矩**：工具里不许写死世界长度的门槛。
  - 拖出来的东西「动没动」（意图门死区、预演出不出、松手提交不提交）问 `gesture-consts.ts gestureMinLen(ctx, p)` = 拖动门槛像素 `eps.drag` × 这一点上一个像素多长；没有屏幕投影的帧（VR）退回 `MIN_GESTURE_LEN`（1 厘米，唯一白名单）。
  - 「够不够长」统一问 `longEnough(ctx, at, len)`：这一下吸到了具体的东西（`ctx.currentSnap()?.kind`）只看几何——`GEOM_MIN_LEN = STICKY_R`（内核身份分辨率 3 µm）；没吸到看 `gestureMinLen`。取整出来的、键入的数同样只看几何。
  - 结果不能随缩放变的（`opFor` 造指令、马后炮、键入）只用 `GEOM_MIN_LEN`；纯几何的 `tape-geom.ts tapeResult` / `axes-geom.ts frameFrom3` 缺省只看几何（3 µm），工具在手势里把 `gestureMinLen` 传进去。
  - 守卫 `test/gesture-thresholds.test.ts`：`src/editor` 里（除 `gesture-consts.ts`）不出现 `MIN_GESTURE_LEN` / `TAPE_MIN` / `AXES_MIN`；工具代码（`tools/`、`*-geom.ts`）里不许另起 `XXX_MIN = 0.0…` 这种写死的门槛。修复窗的参数默认值（如「短于 1 毫米的边并成点」）是人在面板里改的数，不归这条管。
- **换了的地方**：画线 / 圆（预演、提交、圆的 `opFor`）、移动（意图门、提交前先算 `moved`）、偏移（意图门、`opFor`、预演 / 提交）、旋转矩形（长度钳到 `gestureMinLen`）、弧、旋转（带吸附种类）、缩放（按屏幕距离 ≥ `eps.drag`；长度钳 `gestureMinLen`）、移动 / 缩放手柄（`transform.ts`）、卷尺、坐标架；自由建模「插入 / 倒角」宽度下限从 1 毫米改成 `GEOM_MIN_LEN`。`editor.ts` 不再转出 `MIN_GESTURE_LEN`。
- **探针 `probe-gesture-px`**：吸附关、4 毫米的方面、俯视。放大（满屏高 6 毫米）：1 毫米的线、半径 1 毫米的圆、移动 1 毫米、偏移 0.5 毫米都做得成（v0.19.71 上这四条全红）；缩小（一个像素约 1 厘米）：同样四种手势拖 2 像素 = 模型不变（旧版也是绿的——指针路由本来就把 2 像素当点一下——留着当回归守卫）。
- **这一版没做**（统筹 11-12 排到收同步库之后、毫米单位制之前）：整格吸附收成一个入口、推拉以外的「靠近才咬」一律改取整（user 11-13 确认：10-25 那句里的「15」说的是旋转 15 度，不是像素；「一律取整同意」）。上面那张「拖出长度 / 位置的工具现在怎么对待吸附长度」的表仍是现状。

## 追记 2026-11-12（v0.19.75，Claude Opus 5.5；统筹 11-12 / user 11-13）：整格吸附一律取整，收成一个入口 gridSnap
- **来历**：10-25 v0.14.19（提交 f136eb13）引了 user 两句——「15是grid合理」（这个 15 一直是 **15 度**，`increments.ts INCREMENT_DEG = 15`，没有「15 个像素」）和「snap to incremental应该还要有一个捕捉阈」——后一句落成了「靠近才咬」：长度 = 屏幕像素吸附圈（`ctx.snapPx()`），角度 = 同一个吸附圈或 1.5° 的角度窗（旋转 `ANGLE_SNAP_DEG`、量角器 `detent`）。11-12 统筹定原则、user 11-13 确认这是数学错了（「我当时说的十五应该是十五度就是旋转的话十五度……然后一律取整同意」）：**10-25 的「靠近才咬」作废**。
- **唯一入口** `src/editor/increments.ts gridSnap`：`length(v, g)` = 吸附长度的整数倍；`angle(rad, g)` = 15° 的整数倍；`g = ctx.grid()`（有效开关 = 右上锁钮 XOR Shift）。取整得 0 = 不动、提示 `gridSnap.zeroHint`（「不到半格（…），再拖远一点」）。键入的数不走它。
- **「具体的东西」优先**：吸到点、边、停靠点、和坐标轴平行（角度窗）照旧按像素 / 窗判、优先于取整。**不算具体的**由 `snapIsGridOnly(kind)` 一处说：没吸到 / 格点 / 整数长度 / 只是落在面上——工具拿光标真实的位置去取整（以前求解器给的「整数长度」被旋转、量角器当成具体的东西，开着吸附时 15° 档根本轮不到；偏移缩小视图时先被它挪走再取整，差一格——probe-grid-snap 抓到的）。
- 守卫 `test/grid-snap.test.ts`（数学 + tools/ 不许 import nearestStep / INCREMENT_DEG、不许自带 15° 档，白名单 = 自由建模「拉出」按住 Shift 15° 一档）；探针 `probe-grid-snap`（偏移 / 卷尺线模式 / 旋转：适应窗口和缩小 3 倍结果一样、Shift 不取整、取整得 0 不偏移；v0.19.74 上 4 红）。

| 工具 | 现在（v0.19.75） |
|---|---|
| 推拉 | 一律取整（v0.19.71 起；改成问 gridSnap） |
| 偏移 | 一律取整（距离从边量、取的是光标真实距离） |
| 卷尺线模式（平行参考线的偏移） | 一律取整；取整得 0 = 不留线（不是「共线参考线」） |
| 旋转矩形：第二边长度 / 立起来的角度 | 一律取整 / 一律 15° |
| 移动手柄 | 一律取整 |
| 缩放手柄 | 预设倍率（×0.5 / ×2 …）= 具体的东西、按像素；没指着时抓点到变换中心的长度一律取整，取整得 0 = ×1 |
| 旋转手柄、旋转、量角器、弧的扫角 | 一律 15°（1.5° 的窗去掉；和坐标轴平行的窗照旧） |
| 移动（锁了轴 / 锁了面） | 一律取整（编辑器 lockToAxis / lockToPlane，本来就是） |
| **画线 / 矩形 / 圆的自由落点（求解器）** | **靠近才咬，待定**（同时有绝对格点、沿方向的整数长度、15° 方向三套，先定哪套说了算；每一笔都感觉得到，统筹去问 user） |
| **移动不锁轴时落 3D 格点** | **靠近才咬，待定**（同上） |
| 自由建模「拉出」按住 Shift | 15° 一档（Blender 式，和格点开关无关，不归整格吸附） |
- 顺手修的 v0.19.72 回归：缩放工具（`tools/scale.ts`）面心柄的「这根轴上盒子厚度为 0 就不给」在 v0.19.72 按统筹 11-12 的裁定改成了按屏幕像素（统筹 11-13 认了是那次裁定改错的），正视图里前后两个面心叠在一点，那对柄被丢了（probe-transform ② 红）；改回几何容差 `GEOM_MIN_LEN`。**规矩（统筹 11-13）：屏幕上的投影距离只许用来判「光标离某个东西近不近」，不许用来判「某个东西存不存在 / 给不给」**——沿视线方向会塌成 0，真实厚度再大正视图里也被当成 0；「柄离锚点太近、拖一个像素倍数就飞」是手感的事，由起拖下限（`t0` 至少 `gestureMinLen`）管。

## 追记 2026-11-13（v0.19.76，Claude Opus 5.5）：「单位」页搬回右上渲染窗当第二页
- user 11-13「单位还是移动到右边的和渲染窗口合租成分页」：☰ 页签剩「文件 / 设置 / 帮助」；右上渲染窗（视图浮窗）两页「渲染 | 单位」，单位页四行（单位制 / 吸附长度 / 栅格面 / 尺度参考）= `placement.ts VIEW_UNIT_ROWS`，行的样子还是 `main.ts menuRow`，点了照旧分给 `onGridPick` / `onRefPick`。吸附锁长按「单位设置…」= `openViewMenu("units")`。只搬家：行为、文件都不变（单位制这些本来就存在文件的 settings 里；两个窗停在哪页照旧跟 desk 走）。

## 追记 2026-11-13（v0.19.77，Claude Opus 5.5）：单位制一张表 + 毫米单位制（补记）
- 单位制的一切（名字、显示、不带单位的数按什么、网格进位表、吸附几档和默认档、给旧版本照写的旧键）住 `src/format/unit-systems.ts` 一行；对外函数（grid-settings / units）签名不动、里面查表。加一个单位制 = 加一行 + 读写门口认它。
- 毫米那一行：读数一律 mm、吸附 0.1–100 mm、默认 1 mm；写盘门口不写 displayUnit / gridPreset（旧版本见到按公制开）。探针 `probe-unit-mm`；守卫 `test/unit-systems.test.ts`。

## 追记 2026-11-13（v0.19.78，Claude Opus 5.5）：油漆桶 + 新文档的 settings 生下来就是现在的形状
**油漆桶**（绘制工作台左栏第四格；统筹 11-13 批的方案，user 的叫法）：
```
按下（工具 modes/paint.ts，和笔同一个「按住拖」处理器）→ 宿主 PaintWorkbench.bucket
  → 落点（aim：射线打当前物件的网格，同笔）→ 面 + 它走的画
  → 同一道门 gate（锁 / 冷的 / 只能看不能画）
  → SpaceFillStroke（paint/space-fill.ts）：借画画的准备里现成的归属表（prep.take，不现建）
  → fillAimOf(归属表, 面)：这张面在哪块画布多边形 / 没排进画布 / 一格都没分到（后两种：不填、提示行说为什么）
  → add(块)：只记下；下一次「准备」里画：每块多边形的行段（polyRunsOf：owner 按行扫一遍，缓存在表对象上，表重建 = 新对象 = 自然重算）
     每个行段 = 一个实例 → 离屏小程序 space-fill（一对：GLSL + JavaScript）画实心矩形、取最大 → 薄层
     → 交给档口（PaintBoard.openStroke，开一笔问锁）setHostLayers + markChanged（只报画进去的行段）
拖：每进一张新面就 add（只认按下那张面的画；别的画上的面说一句、不填）
松手：没画的画进去 → 档口落层（commitHost 再问一次锁；只读回碰过的格）→ commitStep("fill") = 三维撤销一步「油漆桶」
取消 = 档口取消（零痕迹）
```
- 碰多少：取格 = 只看这几块多边形的行段（随填的面积涨）；行段表第一次用到时扫整张归属表一遍（随画布涨，2048² 十来毫秒），同一张表以后不再扫。
- 没给内核加任何口：用的是笔的那个档口、那条落层、那个撤销入口。填色程序住三维这边（`paint/space-fill.ts`）。
- 两张面在画布上连着排时，公共边上那一排格只归一边（归属表：一样近归编号小的），另一张面的边上看着会有最多半格邻色 = 格子分辨率决定的，不算溢出。
- 悬停 / 拖的时候光标下那张面亮着 = 编辑器现成的 `setHoverFace`。
- 守卫：`test/paint-bucket.test.ts`（行段 = 归属表逐格、只算一次、填色程序软件版 = 正好那几块的格）、`test/brush-kinds.test.ts`（markChanged 只在 space-paint / space-fill、报的就是画的行段）、`test/paint-pixel-writes.test.ts`（SpaceFillStroke 每个公开口表态）；探针 `probe-paint-bucket`。

**新文档的 settings**（统筹 11-13）：`DEFAULT_SETTINGS` = 写盘门口给公制、默认吸附、吸附关着写出来的那一份（单位制写明、吸附长度是主的）；读文件不再把它垫在文件里的 settings 下面（文件里写着什么就是什么，怎么认只归读的门口 `settingsNow`）。414 份冻结样本都写着吸附长度，读出来一个数不变。
**笔的出厂值**：工具配置表里笔 / 橡皮的大小、硬度出厂值改成读「默认那支笔」的记录（以前另写 12 / 0.8，新文件一律套笔的初值，那两个数从来用不到）。

## 追记 2026-11-13（v0.19.79，Claude Opus 5.5；施工单十八第 0 刀）：一颗笔尖下同一块的面不设上限
- 薄层着色器（`paint/space-layer.ts`）外圈「这块多边形挂的每张面」从「常数 8 + break」改成按这一块的面数循环（GLSL ES 3.00 允许变量上界）；`MAX_FACES` 退役（CPU 那边超过 8 张就报错的那句删了）。花费照旧随这一块挂的面数涨。复制 = 合用之后一排复制出来的东西会超过 8，施工单十八要的。探针 `probe-space-gpu` 第二段：64 张面共用一块，真显卡 = 软件版。

## 追记 2026-11-13（施工单十八第 1 刀，Claude Opus 5.5；合之前 diff 发统筹）：排法表搬到场景这一层、网格体上是角上的列

```
内存：Scene.uvSets（排法的 GUID → 一行 { name, width, height, pxPerM, fit, freed?, extra? }）；cloneSkeleton / clone 都拷这张表（撤销的 scene 记录跟着翻宽高）
      网格体身上不再有 uvSets；位置 = 内核里 kind = "uv" 的列（arity 2，值是 1/1024 格的整数倍；内核自检 M7½ 查）
走画（Scene.facePaint）：面的材质 → paintIn → layout = { uvSet } → 表里有这一行 ∧ 这个网格体有这一列 → 走画；有没有位置 = 这张面在那一列上有没有值。不再看「画属于哪个物件」
paintPlaceOf(画)：有那一列的定义里号最小的那个（画板宽高、补面、小窗、笔的目标都从这里拿；第 2 刀改成按排法看所有定义）
startPaint：表里加一行（fit = density / size）→ 内核 addColumn(uv, kind "uv") → 每张面 setFaceValues（铺法 layout.ts 最后一步 quantizeUv）→ 贴图行 layout = { uvSet } → 材质 → 换材质
补面（meshLayoutPaint）：读 s.uvSets 那一行；fit 不认识 / 行里有不认识的 freed = 这套排法什么都不自动动（uvSetAutoPlaces）
存：documentFromScene → doc.uvSets = 表 + 每个网格体 columns = 内核所有列（按 kind；写的门口查：uv 列在表里没有那一行 = 内部出错、抛）
    → encodeMeshItem：有列 = 盖 CATSUP_mesh 3.0 + columns；没有 = 照旧 1.2（逐字节和以前一样）
       uv 列打包成通道（packUvChannels；统筹 11-13 改，原来一套排法一列）：每张面把它有位置的排法按 GUID 字典序排，第 k 个进第 k 个通道；
       通道 = { kind: uv, arity: 2, sets（这个通道里出现的 GUID，字典序；空列的 GUID 进第 0 个通道）, faceSet（每面 int32 下标，−1 = 没有）, data（每角 int32 ×1024，没有 = −2³¹） }；
       通道数 = 一张面同时在几套上的最大值（平时 1）。别的种类的列 = { guid, kind, arity, data（float32）, …不认识的键 }，照内存的先后
    → 顶层 CATSUP_uvsets 1.0 { list }（表空 = 不写，extensionsUsed 也不列）；贴图表的拍子按内容盖：有挂在排法上的画 1.3 / 有平铺的画 1.2 / 别的 1.1
读：CATSUP_uvsets 比这一版新 = 拒开；readUvSetRows：坏的一行、同号的几行不认，记 uvSetRowsDropped
    → decodeMeshItem → readColumns：别的种类整列不认 / 整面没有；uv 通道 readUvChannel 展开回按排法分的列（sets 里每个 GUID 一列、有面引用就填值）——
      通道坏 = 这个通道不认；下标越界 / sets 那一项不是 GUID、「有没有位置」和角上对不上、同一张面同一套写两次 = 那张面没有；都记 uvDropped。
      以前的 uvSets 键（2.x）= 不带回、记 oldUvColumns（门口只这一处；没有「2.x 按老的算」）。读回来内核里 uv 列按 GUID 字典序建（存之前是开始画的先后；先后不是语义）
    → paintReadChecks：uv 列在表里没有那一行 → 这一列不认；角落在画布外 → 这张面在这一列上写成没有；画挂的排法不在表里 → 孤儿；
      贴图行还是以前的 { definition, uvSet } → 这一版不当画、原样带回、记 oldPaintFormat；走画的面没位置 → 记一笔
    → sceneFromDocument：表进 Scene.uvSets、列原样进内核（读进来的已经是整格的 1/1024）
    → 提示：oldPaintFormat「这份文件里有 N 张旧存法的画，这一版读不了，按底色显示」（不丢：贴图行原样带回）
           oldUvColumns「有 M 个物件上记着画在面上的位置（旧存法），这一版读不了；保存之后不再保留」（算会丢：第一次存盘前要点头）
           存过一次再打开：只剩前一句、不用点头
身份层：新条目种类 UVSET（entry-kinds.ts uvSetRef；粘贴不覆盖目标的行）；贴图 / 定义的引用里加上它；比内容按列（entry-canon.ts）
```

- 碰多少东西：存 / 读随「角数 × 通道数」涨（平时一个通道；打包时每张面排一下它在的几套），排法表随行数；不随画板大小涨。量化是铺法输出和取样各一步乘除，不加遍数。
- 拿旧版本真代码读新文件（`scripts/old-reader-check.mjs`，默认读者加了 v0.19.79 = 2d62e36a；判「带不带贴图坐标」改成看排法表 / uv 列，「认不认识」改成和这一版的网格体大版本比）：三个旧读者都过——v0.19.79：带画 105 份全部拒开（格式太新，报 CATSUP_mesh 3 > 2）、不带的 116 份打开再存逐字节一样（换种子 400 份：205 / 216 同样）。
- **还随整个模型涨的点**：没有新的。

## 追记 2026-11-13（属性地基轮第一步 = 施工单十八第 1½ 刀，v0.19.81，Claude Opus 5.5；内核那一刀统筹审过）：内核对属性无感、贴图坐标收成两列、文件门口同形

规程 = `ai-docs/20261112-attribute-protocol.md`（第七½节 E 是这一刀的接口）。行为不变；**取代**上面 11-10 追记里「角上的一列数」那张表的「并成 = 整张没值、内核记丢了几张（takeDroppedFaces）」和「插值只有 corner-columns.ts」两句，以及收尾 ① 那一行。

```
列（mesh/columns.ts，内核只认声明）：ColumnDef { id = 名字, on（这一刀只做 corner / face）, type（角上 floats:n / 面上 int）, continuous, fill, quantum?, followNeighbor?, merge }
  五种来历照旧（piece / copy / grown〔可带 neighbor〕/ joined / fresh），取值全仓只有 columns.ts writeColumns 一份：
    piece 不是原角 → 连续的插值（取整到 quantum）、离散的取权重最大的旧角；切不出三角形 = 填 fill、报 missing
    joined → 按 merge（first / firstNonDefault / defaultIfMixed）取；来源不一致一律进报告（面上的带各来源的值，角上的记 mixed / missing）
  内核不清空任何东西；报告 takeReport 拿走即清；「对不上」的标记跟着来历传给同一步里的新面

贴图坐标（scene/uv.ts，全仓只有这里知道这两列的意思；守卫 test/paint-start-guard.test.ts ⑦）：
  网格体的速查表 MeshBody.uvSetSlots（短代号 → 排法 GUID）+ 面上一列「uv-set」（代号，缺省 −1，并成不一致 = 引擎自己回 −1）
  + 角上一列「uv-at」（每角两个数，格，quantum 1024，缺省 0，并成取最前的）
  写位置只有 placeFace / unplaceFace；读坐标的那几块（铺法、每格的表、笔的目标、拾取、小窗的线、渲染）经 uvMesh 视图问

每一步的收尾（editor/paint-upkeep.ts）：
  提交前 upkeepSnapshot：先把每个网格体内核上一步没人取的报告丢掉（规程第六节的寿命）
  提交后 upkeepAfter ①：一开始就 takeReport（后面补进同一步的指令在影子内核上跑、换回来时报告跟着换）→ uvLosses：
      代号来源不一致（引擎已给 −1）→ 只数；代号一样但角上坐标 mixed / missing → 判成没有位置
      → 有要拿掉的：先补一条只拿掉、不铺的 meshLayoutPaint { faces: [], drop }（进同一步，撤销一起撤）
  ②③④ 照旧（拿掉的面在 ②③ 里当「还没有位置」补位置；和 v0.19.80 内核当场清掉之后的顺序一样）

文件门口（format/）：
  存：definitionToDoc → meshDocFromKernel（跳过那两列）+ uvDocOf → MeshDoc.uv { sets, faceSet, data }（和文件通道同形）
      → encodeMeshItem → packUv：sets 按 GUID 字典序换号、坐标 × 1024、没有位置写 −2³¹ → 永远一个通道（一张面一套时和 v0.19.80 逐字节一样）
  读：readColumns → 第一个 uv 通道 readUvChannel → MeshDoc.uv；后面的通道 = extra-channel（有位置的面数记一笔，算会丢的）
      → paintReadChecks（排法表没有那一行 = 整套去掉；角落在画布外 = 那张面没有位置；dropUvSets 换号）
      → sceneFromDocument：kernelFromMeshDoc + applyUvDoc（速查表接上 sets、两列写回）
  比内容（entry-canon）：把 MeshDoc.uv 展开成「每套一列、每张面有值或 null」，和以前同一个结构（速查表的先后、代号不影响）
```

- 碰多少东西：每列每面一个取值；收尾里读报告随这一步动过的面涨；存 / 读随角数涨（一个通道）。不随模型其余部分涨。
- 验证：邻接对拍（加一列「有没有值」+ 每步照收尾的做法清掉对不上的面）和 v0.19.80 的内核逐位相同；文件对拍、内存对拍、探针见施工记录。
- 这一刀顺手修的两处悄悄失效（没发出去过）：渲染那边 `stream-provider paintOf` 和画画工作台的拾取以前强转着拿内核问，改成经 `uvAt` / `uvMesh`；守卫 ⑦ 钉住。
- **还随整个模型涨的点**：没有新的。

## 追记 2026-11-13 夜（属性地基轮第二步 = 合并点原子，v0.19.82，Claude Opus 5.5；统筹审过）：合并点一条共用流程，报告多一栏「没了的面」

规程 = `ai-docs/20261112-attribute-protocol.md` 第七¾节第二稿 + 第 7½ 节。**取代**上面网格体「并点」那几处说的 `mergeVerts` 手搓（挤角挑一个照抄、重叠按点集删、几条边并成一条留幸存点那条的标记、重复点去重丢半边环、都不报告）。

```
谁走这条：ops/merge.ts mergeVerts（右键「合并」到中心 / 到第一个点；镜像落到中缝 = 先把第一个点挪到落点、再合并到第一个点）
          ops/cleanup.ts removeDoubles（去重点：所有组一次交进去）
  → MeshKernel.mergePoints(groups)     groups = [{ verts, to: "first" | { weights } }]，同一个点在两组里 = 抛
      规划 mesh/merge-points.ts planMerge（只读内核）：
        点：每组剩第一个点；位置 = 第一个点 / 按权重（等权先加后除；加的先后按点的编号，和组的先后无关）
        受影响的面和边 = 组里的点挂着的边、这些边挂着的面（编号从小到大）
        面：挤角（相邻合并到同一个点 = 一个角，记它由原环哪几个角挤成）→ 不同的点不到 3 = 塌了
            → 同一个点出现两次 = 剪圈（≥ 3 角成面；原来的编号给角最多的、一样多给环上靠前的；每圈从原环最靠前的角起；2 角 = 刺）
        边：两头合并成同一个点 = 删；按合并后的那对点分桶，桶里编号最小的留下，标记按 EDGE_FLAG_RULES 并
      角上的数 columns.ts mergeCornerValues（一伙角一起走，见规程第 3 条；离散的列取权重最大的角）
      改拓扑（内核）：① 摘环 ② 删塌掉 / 并掉的边（一批，空位表排一次）+ 留下的边 relinkEdgeEnd 换端点、写并好的标记
                    ③ 删被合并掉的点（removeVertices 一批）④ 写面：主圈原地重写、别的圈 addFace（来历 copy）、塌了的进报告 collapsed
                    ⑤ 刺打裸线位 ⑥ 删不挂面又不是线的边 ⑦ 同一圈点（同向或反向）的面留编号最小的、别的 removeFaceReported(overlap, with) ⑧ 挪点
  报告：takeReport() → { odd, gone }；gone = 列表（原因 GoneWhy = collapsed / overlap / seam-wall、with、没了之前的样子），跟着 swapWith 换、clone 不带
        强行对称删夹层面（mirror.ts removeSeamWalls）也走 removeFaceReported(seam-wall)

边标记怎么并 = 「标记 → 规则名」纯数据（mesh/merge-points.ts EDGE_FLAG_RULES；规则名同 ColumnDef.merge；合并的代码只调 columns.ts mergeScalar；2026-11-14 筑基第一步刀 1 起并成的规矩住 attr/merge.ts）：
  棱 / 平滑 / 不画线 / 隐藏 = defaultIfMixed（都有才留）；接缝 / 裸线 = firstNonDefault（有一个就留）。并边（JOIN 表）同一套，守卫钉住两张一致。
  行为改动：隐藏以前「有一条就留」→ 看得见的赢（统筹 11-13，和硬表面 layers.ts 第④条一致）。边上的位住 mesh/edge-bits.ts（内核转出）。

每一步的收尾（editor/paint-upkeep.ts upkeepAfter）：
  一开始每个网格体 takeReport 一次；收尾自己补进同一步的每一条（补位置 / 对称化）提交完再拿一次（编辑器里它们自己的收尾先拿到就是空的，不数两遍）
  → 原有的 ①②③④ 照旧 → 最后按原因说没了的面：「合并之后有 N 张面塌掉了、被去掉」「有 N 张面和别的面完全重叠、被去掉」
     「强行对称去掉了 N 张躺在镜像面上的夹层面」+「（其中 M 张上有画）」（M = 面上的排法代号 ≥ 0 的张数，0 不接）
  UPKEEP_OPS（meshLayoutPaint / meshSymmetrize）自己提交时也走收尾，只说没了的面（人点「强行对称：开」的话接在它那句提示后面）
```

- 碰多少东西：受影响的面 / 边（组里的点挂着的）+ 每张面每列一次取值；重叠只在碰过的面的第一个点周围找（先比角数和点、再比一圈）。不随模型其余部分涨。
- 实测（一次性脚本，同一台机器同一次，v0.19.81 → 这一版）：在 1 万 / 16 万面的平面网格上合并一条边 0.17 / 0.16 → 0.29 / 0.37 ms 一次（多出来的是记每张受影响面的样子、算一伙角）；去重点 10201 组（4 万面）1.7 → 1.6 s（大头在 removeDoubles 自己按格子分组那段，没动）。第一版逐个 removeVertex / removeEdge 每次都排空位表 = 一万组时 3.0 s，改成一批删、排一次。
- 验证：5622 次随机合并和 v0.19.81 逐次对拍、邻接金样 21 条链找第一次分岔，逐类清单 = 施工单十八页末；18 条哈希重冻（统筹放行）。
- **还随整个模型涨的点**：没有新的（removeDoubles 的分组本来就随点数涨）。

## 追记 2026-11-13 夜（属性地基轮第三步 3a = v0.19.83、3b = v0.19.84，Claude Opus 5.5；3a 统筹审过）：边上的列、造边按来历填值；面上的隐藏 / 材质槽号成了带保留名的列

规程 = `ai-docs/20261112-attribute-protocol.md` 第九½节。

```
3a 造边（mesh-kernel.ts makeEdge，全仓一处）：
  addEdge(a, b, 来历)  只造新边；已经在 = 抛（对已经在的边申报来历不算数）
  ensureEdge(a, b)     有就原样返回；没有 = 新长（边上的列全是缺省值）
  addFace / setFaceRing 顺手补的环上缺边 = 新长
  → 先算值、核过（columns.ts edgeColumnValues，全仓给边上的数取值一处）→ 再分配编号、挂邻接、写列（全有或全无）
  合并点：几条边并成同一对点 = 每列照自己的 merge 取，不一样进 report.oddEdges（和面同形）
3b 面上的两列（mesh/reserved-columns.ts，核心不认名字）：
  〔2026-11-14 筑基第一步刀 1，Claude Opus 5.5：声明、并成、「之间」的混法、在多边形上取值、保留名表搬进两个内核共用的 src/attr/；保留名的声明住 attr/reserved.ts 一张表（两个种类），
   mesh/reserved-columns.ts 按名字取出自由网格那一份、留自由网格的读写小函数。纯搬家：流程和每一步的开销不变，对拍 722 项逐字节一样。〕
  hide_poly（布尔，都藏才藏，新长不跟旁边）、material_index（整数，缺省 −1，并成取最前的，新长跟旁边）
  有才有：第一次写非缺省值才建这一列；读没有的列 = 缺省值；热路径拿 hiddenColumn / materialColumn 那个列对象
  addFace(环, 来历)：不再带材质参数，材质、隐藏照来历走（一块 / 一份 = 照抄；并成 = 照各自的 merge；新长 = 旁边 / 缺省；凭空来的 = givenFaceValues 给值）
  挤出的侧面 = 新长、旁边 = 被挤的那张（带内缩的 = 原面的一块）；倒角带 / 补片 = 新长、旁边 = 原来挨着的面；挤出边的墙 = 旁边是那条边唯一挨着的面
  文件门口（mesh/mesh-doc.ts）：形状不变——存 = 两列塞回面的整数 faceMat、面的字节 faceFlags 第 1 位；读 = 拆开（字节里有不认识的位 = 抛「读不了」，不悄悄丢）
```

- 碰多少东西：每张新面每列一个值；读材质 / 隐藏多一次按名字找列（≤ 几列），热路径拿列对象。不随模型其余部分涨。
- 验证：640 份文件对拍（v0.19.82 → 3a、v0.19.83 → 3b）字节 / 内存（含每张面的材质、隐藏）/ 提示全一样；邻接金样、细分金样不变；逐操作对拍见施工单十八页末。
- **还随整个模型涨的点**：没有新的。

## 追记 2026-11-13 深夜（属性地基轮第三步 3c = v0.19.85，Claude Opus 5.5）：边上的五个标记成了带保留名的列，来历在建边那一刻申报

规程 = `ai-docs/20261112-attribute-protocol.md` 第九½节（含末尾「文件里不认识的标记位」那条裁定）。

```
3c 边上的五列（mesh/reserved-columns.ts，核心不认名字）：
  sharp_edge / smooth / soft / hide_edge = 布尔、都有才留（defaultIfMixed）；uv_seam = 布尔、有一条就留（firstNonDefault）
  裸线位不是列：内核自己的结构位（edgeWire；isWire / setWire）
  有才有：第一次写「有」才建这一列；读没有的列 = 没有（edgeMark）
建边时申报来历（不在事后补写）：
  一份 piece   劈边 / 环切 / 细分的两半（split.ts、subdivide.ts：先建好两半再改面）
  照抄 copy    挤出的帽、倒角时挨着的边换成的新边、复制（Shift+D）、镜像（ops/ring-edges.ts declareRingEdges：按环的顺序先把缺的边建好）
  并成 joined  溶解二度点（join.ts：先建边再改面）；那对点之间已经有边 = MeshKernel.absorbIntoEdge(那条, 被并的几条)——合并点同一个入口
  新长 grown   ensureEdge、面里切出来的、侧墙、补洞 / 桥接
操作本意按名字写（不是继承）：倒角圆角中间标平滑（markEdges smooth）、手标指令、硬表面转过来（kinds.ts）、导入（tri-soup.ts）、读文件 / 粘贴（unpackEdgeByte）
  裸线位按拓扑定：没有面 = 线（劈边、溶解、删面留边、复制选中的边、基本体的圈）；劈边和镜像照旧连带原来的裸线位
文件 / 剪贴板门口（mesh/mesh-doc.ts、editor/transfer.ts）：形状不变——存 = packEdgeByte 把五列 + 裸线位打回那个字节，只列不是 0 的边
  读 = 读的门口（format/mesh-payload.ts → mesh-doc.ts dropUnknownMarks）先去掉这一版不认识的位（面 2–128、边 64 / 128），记 notes.unknownMarks
       （打开时说一句「有 N 张面、M 条边带着这一版不认识的标记……保存之后不再保留」；算会丢的 = 第一次存盘要人点头；导入素材那条路也说）
       → unpackEdgeByte 拆回列；真坏了（环越界、表长对不上）照旧抛
```

- 碰多少东西：每条新边每列一个值；读一个标记多一次按名字找列（≤ 七列）。不随模型其余部分涨。
- 验证：640 份文件对拍（v0.19.84 → 3c）字节 / 内存（含每条边打包回的字节）/ 提示全一样；邻接金样、细分金样不变；逐操作对拍见施工单十八页末。
- **还随整个模型涨的点**：没有新的。

## 追记 2026-11-13 深夜（属性地基轮第三步 3d，Claude Opus 5.5）：每条边都问的地方成批读；按环造边碰到已有的边核值；探针列

```
判一条边平不平滑 / 画不画线（mesh/edge-smooth.ts，唯一判定）：
  单条问：edgeSmooth(m, e) / edgeSoft(m, e)          —— 每次按名字找三回列（拾取、擦、手标指令这种一次几条的）
  成批问：look = edgeLookOf(m)；look.smooth(e) / look.soft(e)  —— 三列 + 默认平滑和阈值一次拿在手里，只在这一趟用（内核改了要重拿）
          一列：reserved-columns.ts edgeMarkReader(k, 列)
  成批的用处：网格体视图重建线（mesh-view.ts tables）、导出画线（bake.ts）、转硬表面画线（kinds.ts）、导入数平滑边（import-build.ts）、平滑组泛洪（surface-assign.ts）
  两条路共用同一段判定（autoSmoothAt），测试逐条边对拍
按环造边（mesh/ops/ring-edges.ts declareRingEdges）：
  缺的边 = 照来历造；已经在、又给了来历 = 照这个来历算该有的值（columns.ts edgeColumnValues，和内核造边同一个函数）逐列比，不一样 = 抛（哪一对点、哪一列）
```

- 实测（一次性脚本，同一台、同一次、取中位；16 万面平面网格 = 32 万条边，三列手标都有；v0.19.84 → 3c → 3d）：重建线 1141 → 1211 → 1121 ms；导出 4547 → 4801 → 4566 ms；整模型判平滑 57 → 72 → 59 ms（成批）；整模型判画线 58 → 82 → 60 ms（成批）。没有标记列时：判平滑 73 → 85 → 78、判画线 73 → 90 → 78 ms。
- 核值的代价（v0.19.85 → 3d）：复制全部面 4 万面 283 → 349 ms、16 万面 1459 → 1627 ms；对称化 1 万面 854 → 883 ms。两张面共用的每条新边多算一次该有的值。
- **还随整个模型涨的点**（老的，这次量出来、没动）：对称化逐个删点 / 边 / 面，内核每删一个把整张空位表重排一遍（vFree / eFree.sort）→ 2500 面 70 ms、1 万面 860 ms、16 万面要几分钟。合并点 v0.19.82 已经是一批删完排一次；对称化、删面、整理还是逐个删。已报统筹。

## 追记 2026-11-13 深夜（快慢补丁 = v0.19.87，Claude Opus 5.5；行为零改动）：空出来的编号表换小顶堆；按环造边核值做省

```
空出来的编号（mesh/free-ids.ts，内核的 vFree / eFree / fFree）：
  以前：从大到小排好的数组，放回一个就整张重排、取最后一个（= 最小）
  现在：小顶堆，放回 / 取都是 log n，取的还是最小的那个 → 分到的编号逐位一样（邻接金样、细分金样、640 份对拍都没变）
  拷贝 = 克隆堆；影子互换 = 换引用；要比两份空位表按集合比（sorted()），堆里的摆法不唯一
按环造边碰到已有的边核值（ops/ring-edges.ts → MeshKernel.edgeDisagrees）：
  一对点的键 = 数字（小 × 2^26 + 大，和内核的边索引同一种）；一份 / 一块 / 新长直接拿列数组里的值比，不新开对象；并成 / 凭空来的走 edgeColumnValues
```

- 实测（同一台、同一次、中位；平面网格，带一列手标）：对称化（重建一半）v0.19.86 → 这一版：2500 面 76 → 23 ms；1 万面 888 → 53 ms；16 万面 357 秒（一次）→ 885 ms。剖面上原来的大头是 removeEdge / removeVertex / removeFace 里的整张重排。
- 复制全部面 v0.19.85（3c，还没核值）→ 这一版：4 万面 305–335 → 299 ms；16 万面 1547–1601 → 1327–1344 ms（比 3c 还快：配对表的键不再拼字符串）。
- **还随整个模型涨的点**：上一条追记里记的「对称化逐个删、每删一个重排」没了（删面、整理、合并点一起受益）。

## 追记 2026-11-13 夜（施工单十八第 2 刀 a，Claude Opus 5.5）：空出来的地方（`freed`）进每一步的收尾；「走不走画」只看面

```
一步开始（Editor.step 深度 0 → 1）：freedBaseline = History 走到哪一条 + 每个网格体改动日志的号
每条指令（commitIn）：… → 收尾 upkeepAfter
    补位置（layoutIn）之前：env.freedNow() = freedOp（到这一刻为止）→ 有要改的就先提交 setFreed（同一步）→ 再提交 meshLayoutPaint
        meshLayoutPaint 的 layoutAppend 当占着的 = 这个定义自己有位置的面 + placementBlocked（freed + 别的定义在这一套上的面）
    提示行：有放不下的面 → 那几套排法上 freed 减去现在占着的还剩几块（freedOpenAreas → openPieces），不是 0 就说一句
一步最外层收口之前：freedOp 再跑一次（已经记过的不再改 = 没有要改的就不提交）
freedOp：每个步开始就在的网格体 —— History.meshBefore（这一步之前那份，只读）和现在比（lostPlaces：同一个编号之前有位置、之后不在 / 没位置 / 换了一套 / 坐标不一样 = 丢了）
         + 这一步新出现的定义：它的面全算「现在占着的」（heldAll）
         → 丢了的框整个被这一步动过的面现在占着的格合起来盖住 = 不记 → mergeFreed 并进那一行的清单
```

| 一步 | 碰多少东西 | 实测（bench-freed.mts，node，这台机器） |
|---|---|---|
| 比前后（lostPlaces） | 改动日志给的这一步动过的面；那两列加 / 删了、定义没了 = 那个定义全部面 | 一步删 4 万张画过的面：记空位 31 ms（删面那条指令提交 139 ms） |
| 筛「盖住」（RectIndex.covers） | 丢了的框 × 附近格子里的框 | 同上 |
| 并清单（mergeFreed） | 新框先查是不是已被清单盖住（RectIndex）；框数 > 512 先按 22 × 22 粗格子归拢（线性）；再挑最省的并（每个框记着和谁并最省） | 旧 → 新：300 个框 75 → 18 ms、600 个 885 → 14 ms、1000 个 4266 → 11 ms；4 万个 = 31 ms 整段 |
| 再跑一次（整步最后那次） | 同上，新框全被清单盖住 = 不加 | 49 ms，没有要改的 |

还随整个模型涨的点：整列加 / 删、定义没了时按那个定义的全部面比（一次，线性）；`freedOpenAreas` 要收这一套上所有定义的面的框（只在提示行真有放不下的面时算）。
「走不走画」：`Scene.facePaint` 只看面的材质 → 画 → 排法在表里，不再看网格体的速查表；渲染、开始画（`facesToStart`）、画画工作台「还没开始画」（`anyFaceWalksPaint`：先按材质槽筛、工作台按编辑器版本号记一次）同一个问法。
统筹审后补（同一版）：进索引 / 进清单的框一律先和那套画布能到的范围取交集（`paint/freed.ts clampToReach` / `format/uvset-table.ts freedReach`：宽 = 行宽，高 = 行高和 4096 里大的；NaN / 空 = 不记）；文件里的 freed 出了这个范围 = 形状不对、带回、不自动找地方。之前那份的代号用一步开始时拷的速查表翻（`FreedBase.slots`），`History.meshBefore` 只给内核。

## 追记 2026-11-13 夜（施工单十八第 2 刀 b，Claude Opus 5.5）：按排法看所有物件

```
「这套排法上谁占着哪里」= paint/uvset-occupancy.ts uvSetOccupancy(场景, 排法)：每个定义的面 → 多边形 + 占的格（cellRect），按内核对象 + 修改号 + 速查表缓存
  补面当占着的 placementBlocked = freed + 别的定义的框    空地 freedOpenAreas = freed − 所有定义的框（查这张表）
  空间里的笔 paintTargets：画在哪几个物件上（paintDefsOf）× 每份摆放一项；每项 others = 别的物件的多边形（参加每格归谁，归了它们的格 = −1）
    → buildTargetGeo → buildTexelTable(自己的面, gap, others)    准备的缓存键多了 others.key（别的物件的内核 + 修改号）
  画板 follow：每张画按它自己挂的那行排法跟（两张画挂一套排法 = 两块都跟）
  画布小窗：自己的面 = 轮廓；别的物件的面 = 淡；空地 = 红虚线框
```

花的时间：表按内核修改号缓存，每个定义只在它变了之后重算一次（O(那个定义在这套排法上的面)）；准备（每格的表）只在 others.key 变了才重建，别的物件没变 = 和以前一样不重建。还随整个模型涨的点：同一套排法上的物件多了，每格归谁要扫它们所有的块（只在重建准备时）。


## 追记 2026-11-13（笔的设计稿第七节第 2 步，Claude Opus 5.5）：重按——输入层从笔的压力里判
- 指针（`app/gestures.ts`）：笔的**工具指针**（按着的笔；悬空的笔、鼠标、手指不喂）每个样本——落笔那一下 + 之后每个移动，浏览器合并掉的样本（`getCoalescedEvents`）也喂——进 `controller/hard-press.ts`（纯函数 `pressDown` / `pressMove`，状态放在这根指针的 `Tracked.press` 上，抬笔跟着指针一起丢）。
- 判到一次 → 只带在**这一下**递给编辑器的 `ToolPointer.press` 上（点 = 压力猛升之前那一刻的位置，不是这一下的 x / y）；`lastTool` 不带（相机动了会重放它，重按不许递第二遍；守卫在 `test/hard-press.test.ts`）。同时告诉宿主 `onHardPress` → `main.ts` 查 `stance.ts penPressOf`：表里的工具笔尖闪一圈（`app/ui/press-pulse.ts`）+ 黑匣子一行（底 → 判到时的压力，调判法的数看它），不在表里什么都不做。
- 这一版表是空的、编辑器还没有工具读 `press`：用户看到的没变。第 3 步刀第一个进表、第一个读。
- 碰多少东西：每个笔的样本一次 O(窗口里的样本数)（100 ms 窗口，120 Hz ≈ 12 个）；和模型无关。

## 追记 2026-11-13（笔的设计稿第七节第 3 步，Claude Opus 5.5）：刀 = 要先找位置的（seek）
- 哪把工具走这条：`stance.ts PEN_PRESS`（现在只有自由建模的刀 = seek）。
- 输入层（`app/gestures.ts`）：
  - 笔松开时，这支笔报压感（`hard-press.ts pressureKnown` 见过一次，整个会话记住）= 抬笔：递给编辑器的那一下带 `lift`。
  - 现在的工具在表里 = 先压着「抬笔宽限」（`feel.ts LIFT_GRACE_MS` 50 毫秒，设置「抬笔宽限」一行能换档，按设备记）。其间笔又落下 = 接着那一下走：同一份指针状态、同一份重按状态，编辑器只看到一次移动。别的指针落下 = 先交压着的那一下。
- 工具那头（`editor/seek-input.ts`）：底座照旧按 direct 递 down / track / up，这里翻成三个动词：
  - 找位置：移动、悬空、轻按。
  - 下点：带 `press` = 在压力猛升之前那一点下；没带 `lift` 的点一下 = 在按下时找到的标记上下。
  - 抬笔：带 `lift`。刀 = `endChain`（和 Esc、左下「收刀」同一段）。
- 碰多少东西：每个指针事件 O(1) 加上工具自己的找位置（刀 = 拾取 + 吸附，和以前一样）；和模型大小的关系不变。

## 追记 2026-11-13（笔的设计稿第八节，Claude Opus 5.5）：刀在面中间拐弯 = 沿折线劈面 + 切之前验一道
- 内核：`mesh/ops/split.ts`。
  - `splitFaceAlong(k, f, vIn, vOut, inner)` 是全仓唯一劈面的原子。以前的 `splitFace` = 零个面里点的特例，收进来了，环切、镜像劈中缝都改调它。
  - `knife(k, f, path)` 一刀 = 「环上一点 → 面里的点… → 环上一点」。先 `knifeCheck`（只读：拼出两个环，各投自己的拟合平面，查自交 / 出面 / 绕向 / 零面积 / 面里的点离面多远），拦 = `KnifeRefused`，真身不动；过了 = 劈边 + `splitFaceAlong`。
  - 指令层 `meshKnife` 把 `KnifeRefused` 翻成 `OpRejected`，进提示行。
- 工具（`tools/mesh-knife.ts`）：
  - 有起点之后，笔 / 光标在面中间 = 拾取只给了面：射线打这张面画出来的三角形（`faceTriangles`），重心坐标换回定义坐标。
  - 下点 = 记进拐弯（只在工具里，不进撤销）。切到环上 = 整条路径一条指令。预演和刀线颜色用同一个 `knifeCheck`。
- 碰多少东西：
  - `knifeCheck` = O(这张面的点数 × 刀线段数)，和模型大小无关。
  - 工具每帧：面里的点按光标现算一次（这张面的三角形）；刀线颜色每帧一次 `knifeCheck`。
- 量过（统筹第八节第 6 条最后一项）：一张三角形的面连切 50 刀，空出来的地方清单只剩原来那一个框。
  - 直刀：切成 40、拦 10（全是「切出来的面没有面积」），零面积面 0。以前 1 + 14 个一格框，那 14 个就是零面积薄片。
  - 拐弯：切成 28、拦 22（随机拐点：出面 18、自交 4），零面积面 0。

## 追记 2026-11-13（笔的设计稿第七节第 6 步，Claude Opus 5.5）：笔轻 = 选、重 = 抓（移动 / 缩 / 转 / 沿法线 / 挤出 / 变换 / 插入·倒角）
- 只对报压感的笔、只对 `stance.ts PEN_PRESS = grab` 的工具：`app/gestures.ts` 落笔时给这一下配一个 `controller/grab-relay.ts GrabRelay`。之后按下 / 移动 / 重按 / 抬笔（宽限之后）都交给它。
- 它把轻重翻成编辑器现成的 steps 语法要的「按下（带 intent）→ 拖 → 松手」（或者作废这一下）。编辑器那一套一行不改。
- 要问的：`Editor.pressKindAt`（把手 / 东西 / 空处，纯读）、`gestureInProgress`、`hasActableSelection`。
- 碰多少东西：落笔和每次重按各一次拾取（和点一下一样）；移动照旧。

## 追记 2026-11-13（统筹「藏面藏边」那一刀，Claude Opus 5.5）：自由建模的藏、全部显示、转回硬表面带上藏面
- **藏（自由建模 H / Shift+H，右键「隐藏」「隐藏没选中的」）**：`Editor.hideSelection(others)` → `hideMeshIn` → `mesh/hide-plan.ts planHide`（纯计算：藏哪些面、哪些边）→ 一条 `setHidden { meshFaces, meshEdges }`（网格体的编号；硬表面照旧 `faces / edges` 坐标寻址）。撤销记成网格体那一档（`history.ts opTier`），一步。
  - 边跟着面（Blender 同款）：挨着的面这一下之后全藏着的边一起藏；挨着露着的面就留着。点不单独藏、跟着边（`vertHidden` = world-view 的 hiddenVerts 同一条）。只选了点 = 说一句、不做。
  - 碰多少东西：`planHide` 扫一遍这个网格体的面和边（O(面 + 边)），用户按一下才跑。
- **全部显示 / 数藏了几样**：两处都只走 `scene/hidden.ts`（`hiddenCount` / `showEverything`，每种身体一个分支、`Record<BodyKind>` 让类型检查逼着新身体登记）。以前 editor 和 ops 各写一遍「只看硬表面」= 网格体的藏面数不到、放不回来。O(所有定义的面 + 边)，视图菜单每次画都数一遍（和以前硬表面一样）。
- **转回硬表面（`meshToBrepWith`）**：藏着的面照转（以前不转 = 悄悄少）；`carryMeshSides` 落到一张膜上的网格面全藏 = 膜藏，有藏有露 = 露着、数进 `mixedHidden`；`carryHiddenEdges` 按两头的点（量化后）认藏边，切开的按线段认，对不上的数进 `lostHiddenEdges`；并共面三角形时藏没藏不一样的不并、藏着的边不并掉。
  - 「转回硬表面体」转之前 `meshToBrepCheck`：网格体上一张藏面、一条挨面的藏边都没有 = 直接 0；有 = 照转一遍只要数（转两遍的代价只落在藏了东西的网格体上），两个数有一个不是 0 就弹框，点了「照样转」才转；慢的照样走顶边进度条。
  - 还随整个模型涨的点：有藏东西时这一次多转一遍。

## 追记 2026-11-13（统筹「共面软边自动并掉」那一刀，Claude Opus 5.5）：能不能并只问 `Kernel.flatSoftMergeable`
- 挪点之后的 180° 自动并（`moveVertices` 末尾，只看挪过的点的邻边）和转回硬表面并共面三角形（`meshToBrepWith`，全部边）都调这一个判定：软边、恰两张不同的膜、同一平面、两侧材质相同、藏没藏相同、边本身没藏。
- 碰多少东西不变：每条候选边多比两侧材质和藏没藏（常数次查表）。
- `setHidden` 里物件和面 / 边写在同一条 = 拒（撤销分档看到 instance 只记骨架）。

## 追记 2026-11-13（锁的一轮第二步「自由建模接上」，Claude Opus 5.5）：动作里的轴键
- **按键**：键表手势层 `axis.press:<键>[:shift]`（只在自由建模、动作里；X / Y / Z / N / T）→ `main.ts` → `Editor.axisPress` → `editor/axis-keys.ts AxisKeys.press`（解析方向：X / Y / Z = 上下文坐标架；N = `pickFace`（看得见的世界）那张面的法线；T = `pickAt` 只拾边）→ 语法模块 `controller/axis-constraint.ts axisPress` → `refreshGesture`（预演马上跟着变）。碰多少东西：一次拾取（屏幕索引那一格）+ 常数，不随模型涨。取不到面 / 边 = 状态不变、说原因。
- **工具要约束**：`ctx.axisConstraint()` = `Editor.axisConstraintNow()` = 轴键那份 ?? 按钮锁那份（`lock-guide.ts lockConstraint`）→ 工具按自己那一族读（`controller/axis-apply.ts`：移动 / 挤出 = moveLock、旋转 = rotateLock、缩放 = scaleLock）→ 工具原来认的 `{ axis, plane }` 那一对 → `dragDelta` / 绕轴转 / `scaleAlong` 一行没改。硬表面的工具这一步还走老的 `applyLock`（第三步换）。
- **寿命**：取消手势 / 一子步做完 / 键盘起手时明着丢；直接语法的工具落定不经过那几处，所以 `now()` / `note()` 每次先问动作还在不在，不在当场丢（下一个动作带不过去）。
- **画**：`lockGuide` → `constraintLines`（线和坐标架某根轴平行 = 那根轴的颜色；锁住的方向不平行 = `axisDir` 品红；面里撑开的另一根不平行 = 中性）。提示行：`axisDescribe` 那句挂在手势读数后面（`computeLive` 拼提示行时取 `AxisKeys.note()`）。
- **动作外 X**：键表自由建模层 `delete.menu` → `main.ts`（光标位置 = 画布 pointermove 记的 client 坐标）→ `context-menu.ts openDeleteMenuAt`（删除；网格体里选着边 / 点时多一项溶解）→ `Editor.deleteSelection(dissolve)` → 网格体 `meshDelete`（`dissolve` 旗，和橡皮 Shift 同一条）。
- **拿掉的**：键表操作工具层（`TOOL_OPS`）、自由建模层的 Y / Z / 方向键先锁、`Editor.armLock`、`setTool` 里把选择上的锁交给下一把的那段；`ToolCtx.axisLockDir / planeLockNormal` 换成 `axisConstraint`。

## 追记 2026-11-13（锁的一轮第三步「硬表面接上」，Claude Opus 5.5）：锁是最后一道
- **硬表面一维工具（画线 / 移动 / 卷尺）每帧求点的顺序**（改了顺序，统筹 11-13 规矩「套完锁之后不许再有任何一步换点」）：
  求解器（全量吸附，排序不动）→ 意图门（反方向的候选不合法；**以前移动工具在套锁之后过**，锁出来的点被换成自由点再按方向推断轴 = 锁着 X 往垂直方向拖沿 Z 走）→ 粘性（hysteresis）→ **套锁**（`editor.ts applyLock`：约束 = 轴键 ?? 按钮锁，照一维那族读 moveLock；指着具体的东西〔`increments.ts snapIsGridOnly` 说不是只有格子；求解器从起点猜的方向 axis-* 锁着时作废〕= 投影，否则光标射线 + `gridSnap` 取整）→ 结束（锁着时移动工具不再推断方向、不再另外取整；卷尺不再另算整格偏移）。充能（`ctx.charge`）拿套锁之前那个点：充的是光标真压着的东西，不换点。
- **先定平面的工具**（矩形 / 圆 / 弧 / 旋转矩形 / 圆规 / 旋转 / 量角器）：首点之后的面 = `lockedPlaneThrough(过首点, 族)`：二维 = `axis-apply.ts shapePlane`（面 / 面 + 第一条边的方向 / 含这条线且最正对视线的面），旋转那一族 = `rotatePlane`。按轴键之后编辑器用最后一次指针事件重算一遍（同按住 Shift），面马上换。
- **按轴键**（两个建模工作台都是）：`main.ts axis.press` → `Editor.axisPress`：先问 `ToolHandler.lock`（不吃 = 不记、提示一句）→ `AxisKeys.press`（N / T 拾动作开始前的世界：`pickFace` / `pickEntity` 只拾边，不拾正在画、正在挪的预演）→ 语法模块 → 重算。一步提交了东西 = 轴键丢掉（连着画的线一段算一下）。
- 碰多少东西不变：每帧多一次常数级的约束读法；N / T 按键那一下一次拾取。守卫 = `probe-lock-last`（按 lock 字段现列工具，锁着往各方向拖，结果都在锁的线 / 面上）。

## 追记 2026-11-13（锁的一轮第四步，Claude Opus 5.5）：N / T 拾眼前的东西 + 按钮锁的寿命
- **N / T 拾哪个世界**（改第三步那句「拾动作开始前的世界」）：`AxisKeys` 的两个端口拾 `liveWorld()`（眼前画出来的：被挪 / 被转的照现在的位置朝向），先算一张「这一下新生的」判定 `editor/born-this-gesture.ts bornThisGesture(动作开始前的世界, 眼前的世界, 预演的面事件)`，交给 `pickFace(…, skip)` / `pickEntity({ skipFace, skipEdge })`：新生的不参赛、遮挡也跳过（对 N / T 透明）。面 = 编号在动作开始前就有 → 原有；没有 → 顺着预演的 DIVIDE / MERGE / ABSORB 往上追到原有的面 → 原有（切开的碎片）；追不到 = 新生。边 = 编号原有，或两个端点都落在某条原有边现在的位置上 → 原有；否则新生。碰多少东西：只在按 N / T 那一下；面 = 这一下预演事件的条数，边 = 光标附近那几条新编号的边 × 原有边的条数（按键一次，不在每帧里）。
- **按钮锁的寿命**：一份 `Editor.btnLock`（不再按工具记），手势落定不解；`setTool` 换到另一把（含借用、借完回去）、工作台切换真换了工具、换文件 = 清；再点手里这把不清。手势里 Esc 只取消这一下（`main.ts escape` 不再先解锁），手势外锁着 Esc = 只解锁。右上三行锁钮：按钮锁 `.on` 实心、这一下按着的轴键 `.once` 空心框（`Editor.axisKeysHeld()` ← `AxisKeys.keys()`）。守卫 = `probe-tool-locks`（重写）+ `probe-axis-live-pick`。

## 追记 2026-11-29（上岸表第 96 件，Claude Fable 5.2）：新的线上，一份几何怎么到显卡

写表（命令落定）→ 元婴记「哪里被写过」（只记，不跑别人的代码）→ 画的引擎每帧开头向显示入口取账（`src/workpiece-view/scene-source.ts` 的 cursor）→ 显示入口取两样派生数据的账：

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| 交给显示的三角形和线取元婴的账（`src/derived-data/display-geometry`） | 留着的那几份里，它读的表 / 列 / property 被写过的标成要重算；整个加了、没了、种类换了的不管留没留着都报给下游 | 这一次写过的东西的个数 |
| 它再取三角形的缓存的账 | 三角形动过的那几份标成要重算 | 动过的几何的份数 |
| 摆放表取实例表、层的眼睛的账 | 哪几份几何的摆放动过 | 动过的行 |
| 显示入口把两本合成「几何要重拿的」「位置表要重拿的」交给引擎 | 不算东西 | 报上来的份数 |
| 引擎对每份要重拿的几何问 `geometry` | 派生数据从头算这一份：读三角形的缓存（只挪点时缓存只补碰到的面）+ 藏没藏、平滑的法向、照材质分段、线；算的当中沿每张面的圈数一遍「每条边被哪几个圈上位置走过」，算完丢 | 这一份几何的角数和边数（整份，不随改动量） |
| 引擎把它传上显卡 | | 这一份几何 |

没动过的几何再问 = 交留着的那一份，不重算。还随整份几何涨的点：只挪一个点，交给显示的那一份也整份重算（没有原地补）。

## 追记 2026-11-29（上岸表第 103 件，Claude Opus 5.5）：新的线上，选区怎么变成画出来的选中

选中的部件不再整份涂选中色，改成画一个外框（user 11-29：「改成不涂选中色而是画外框吧」）；这一层自己选着的面、边照旧换材质槽。选中的标记从显示（`src/workpiece-view`）搬进派生数据（`src/derived-data/selection-marks`），接基类、上名单。

写表（命令落定）→ 壳每一帧问 UI 部件（`src/app/boot.ts` 的 drawPart）：

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| 壳取文档的账（JSON、表），文档写过就叫选的系统 `selectionView` 读一次选区，set 进选中的标记的参数 `selection` | 选区和上次一样 = 不算动 | 编辑器场景 + 这一层选着的行 |
| 壳取选中的标记的账（选区、这个根的摆放表、几何的外框哪一样动了） | 动了 = 要重画 | 不算东西 |
| 几何的外框（`src/derived-data/geometry-bounds`）取交给显示的三角形和线的账 | 动过的那几份几何标成要重算；几何不在了 = 放掉 | 动过的几何的份数 |
| 画的时候问选中的标记 `current()`，动过就整份重算：每个选中的部件，在摆放表那棵树上从那份摆放往下走（不画的行连同下面都不走；绕回来的行下面没有孩子），画着的每一份几何的外框换到那份摆放自己的坐标里取并集，再乘回世界 = 八个角；「现在在哪一层」那份摆放上选着的面、边出带行号的标记 | | 选中的部件下面画着的行数 + 这一层选着的行数 |
| 外框交叠加层画线（画风的线 `selectionBox`，颜色角色「选中」）；面、边的标记交引擎（`FrameInput.marks`） | | 选中的部件数 |

还随场景涨的点：选中根的时候，选中的标记每重算一次要走一遍整个场景画着的行（和引擎每帧走一遍摆放同一个量级）；拖东西时摆放表每一帧都动，所以每一帧都要重算。

## 追记 2026-11-29（上岸表第 104 件，Claude Opus 5.5）：新的线上，点怎么到显卡

点和面、边走同一条路，不另开一条。两半：点在哪（跟着几何走），画不画、画成哪一种（跟着选中的标记走）；点长什么样归画风。

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| 交给显示的三角形和线（`src/derived-data/display-geometry/from-mesh.ts`）算一份几何时顺手带上点 | 每个活着的点一格，位置抄三角形的缓存里照点表行号排的那一份；每格记它是点表的哪一行 | 这一份几何的点数（整份，和三角形、线一起算） |
| 显示入口照旧把这一份交给引擎的 `geometry`；引擎把点的位置传上显卡，留下「行号 → 第几格」的对照 | | 这一份几何的点数 |
| 选中的标记（`src/derived-data/selection-marks`）重算时：「现在在哪一层」那份摆放（画着的）出一条点的标记「全部的点」（不带行号）；选区里有点再出一条「选中的点」（带行号） | 别的摆放不出点的标记 = 不画点；修改锁没接（上岸表第 134 件），接上之后锁着的不出 | 这一层选着的点数 |
| 壳画一帧时把标记交引擎（`FrameInput.marks`），把画风的点样子交引擎（`FrameInput.pointLook`；2026-12-16 起 = 画风的函数 `src/look/ux/` 的 `enginePointLooks`，以前是 `src/look/points.ts` 的 `pointLooks`） | 引擎按摆放的矩阵画；选中的点叠在普通的点上面 | 这一层的点数 |

还随整份几何涨的点：只挪一个点，交给显示的那一份整份重算（点也跟着整份抄一遍；和第 96 件那一段说的同一处）。

## 追记 2026-11-29（上岸表第 110 件，Claude Opus 5.5）：正在编辑的那一层的点和软边淡线归画风，标记只留给选中的

user 11-29：「淡线归画风」「以后显示相关的都尽量归画风」「只有selected才用编辑标记」「画风能识别在编辑的那一层（不包括它的孩子）」。上面第 104 件那张表的第三、四步改成：

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| 选中的标记重算时：「现在在哪一层」那份摆放（画着的）交成 `editingLayer`（哪一份几何的哪一个摆放，不含孩子）；选区里有点出一条「选中的点」（带行号）；不再出「全部的点」 | 修改锁没接（上岸表第 134 件），接上之后锁着的不算正在编辑 | 这一层选着的点数 |
| 〔2026-12-16 接口工单第 4 刀起，这一行和下一行、上面讲 `FrameInput.pointLook` 的那一行是之前的样子：编辑线、全部点、软边淡线、选中的点 = `src/look/edit-overlay.ts` 交的词，经 `translateUx` 翻成引擎的 `OverlayPlacementEdges` / `OverlayPlacementPoints`，从 `FrameInput.overlay` 进，引擎在 `placement-overlay.ts` 里画；一帧输入上没有 `pointLook`、`softEdgeLook`、`editLineLook`、`editOverlay`，`render3.ts` 里没有 `syncPoints`、`syncSoftEdges`。Claude Fable 5.2〕壳画一帧时交引擎：标记（`FrameInput.marks`）、正在编辑的那一层（`FrameInput.editing`）、画风的点样子和软边淡线样子（2026-12-16 起从画风的函数 `src/look/ux/` 拿：`enginePointLooks`、`engineSoftEdgeLook`；以前是 `src/look/points.ts` 的 `pointLooks`、`softEdgeLook`） | 引擎在那一层画全部的点（样子 `point`），选中的点叠在上面 | 这一层的点数 |
| 引擎画软边淡线（`render3.ts syncSoftEdges`）：换了一层、或者那份几何重拿时，向上游再要那份几何的线，挑出旗 ≥ 10 的（软边），旗减 10 拷一份 1 像素线挂在那个摆放下；颜色每帧照画风给的写 | 画风交回 null = 不画；别的摆放的软边照旧只在转成外轮廓时画 | 重建：这一份几何的线数；每帧：不算东西 |


## 追记 2026-11-30（上岸表第 111 件，Claude Fable 5.2）：新的线上，派生数据什么时候放

派生数据自己只保新鲜（订阅变动、问到才补）；放不放不由派生数据判断。两层：

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| 自律的一层：一样东西被删了 | 每样派生数据在自己的「怎么翻」里看到「那样东西不在了」→ 当场放掉留着的那一份 | 随这一次的变动 |
| 壳每帧看一眼：文档写过、而且没有手势开着 | 告诉财政部「一步落定了」（`src/app/boot.ts` 的 `resourcePart` → `src/systems/resource-management`）；命令落定、撤销、重做之后各一次 | 常数 |
| 财政部过一遍 | 经 `src/derived-data/of-document.ts` 的 `releaseGeometryDerivedData`，对已经开着的五样（几何的外框、交给显示的三角形和线、吸附对象、三角形的缓存、derived attributes）各叫一次基类的 `releaseUnless`（照问法放） | 随这四样留着的份数（人按一下的事，不在每帧的路上；没量） |
| 问法 | derived query「在不在部件树里」（`src/derived-data/in-part-tree`）：这个根的实例化物体的表 `instancesOf` 交回的行是不是空的；不存任何东西 | 每问一次查一次索引，不随场景大小 |
| 放掉之后 | 下游收到「那几份动过」；撤销回来、重新摆上之后，谁问到谁重算 | 随问到的份数 |

第 106 件的做法（四样各自订阅部件图的细账）拿掉了：派生数据目录里没有为了释放的订阅（守卫在 `test/workpiece-view-imports-guard.test.ts` 最后一组）。

## 追记 2026-11-30（Claude Fable 5.2）：新程序里规矩在哪一步查（上岸表第 112 件）

新程序（`src/document-model`）里一条命令走的路：`appendCommand` → 跑命令（写真相）→ **每条命令之后的门：照「最近一个记号到现在」查全部规矩**（碰多少：随这条命令碰过的行；mesh 的规矩碰到一个角要走完它那一圈；整张表加上、拿掉时过一遍整样东西）→ 过了才立记号；不过 = 回到这一条之前、抛给叫的人。
落定：命令跑出来的一步不再查规矩（门里只剩「锁着不让」和补写戳），然后封账、填洞、进历史、发布。直接开的一步照旧在落定前照「这一步开头到现在」查。打开文件时整份查照旧。

## 新程序「选」的预选和选择小窗（2026-11-30，Claude Opus 5.5）

- **预选**：指针动（没按下）→ 底座问「选」的 `hover` → 拾取一次 → `ctx.preselect(hit)` → 底座 `state.preselect`（每次 hover 重设，别的工具没有 hover = 没有预选；起手势 / 换工具 / 移出画布 = 清）→ boot 的叠加层叫 `src/view/preselect-aux.ts` 从拾取的世界取那一个图元的世界坐标 → 画风表 `preselect` 那几行（点 / 线 / 淡面）。碰的东西：一次拾取 + 那一个图元（部件 = 它底下的几何的点，算外框）。不走渲染引擎的「标记」。
- **点和拖**：「选」按在图元上 → 没走出点按容差（`TAP_RULES[设备].slop`，笔 6、鼠标 / 手指 4）= 点（选区那一档照旧）；走出了 = 框选 / 套索（`area-select.ts`，空处拖也改用同一个容差）。
- **点中已选着的**、不按修饰键 → 这一下不改选区。
- **右键（同日 user 改：「以后右键就是上面是胶囊下面是上下文菜单」）**：画布 contextmenu（不在手势里、没拖成环绕）→ 壳 `onContext` → 底座 `context(at)` → 手上的工具的 `context`（没写 = 装配时递的「选」那一份）交 `{ first, capsule, menu }`（first = 弹之前先跑的一步：右键点在没选中的上先只选它） → 底座 `state.selectionWindow`（带序号 n）→ 交互内核把这一份换成只有数据的 `display.popup`（UX 表第 33 件）→ 适配器 `src/interface/ui-adapter/context-popup.ts`（UX 表第 34 件，2026-12-02 从 `src/app/` 搬来）看 n 变了画在光标右下（上面胶囊、下面菜单）→ 点一项 = `ui.act(项的 id)` → 交互内核那一刻才算它的调用 → `doc.runGesture` 一步、进撤销；`action`（全选 / 全不选 / 反选）进交互内核里和键表同一个门。胶囊里的钮点完留着；胶囊的「…」和下面的菜单都用 `ui/popup-menu.ts`（一层子菜单）。弹出开着时按画布 = 只关（dismissPress，不清选区）。手势里的右键照旧走 `secondary`。
- **选择那一类的命令入口（同日，合进 select-commands 之后）**：Ctrl+点（「选」里、点在这一层的图元上）→ `mesh.selectShortestPath`，起点 = 选区里同种图元中离点中的最近的（没有活动元素、工具不留跨手势的东西）；Shift+G → 光标处弹选相似（按选区里有的几种图元分节）；Ctrl+Shift+Alt+M 非流形、Ctrl+Shift+M 镜像（`key-actions.ts`）；右键菜单 = 选相似、隔一个取消（从点中的起）、尖锐边、非流形、镜像、随机（选相似的表在 `src/interface/tools/select-extra.ts`，Shift+G 和右键共用）。缩选：一种图元再缩就空了 = 那一种不动（和 Blender 不一样）。Ctrl / ⌘ + = + - 0 一律不交给浏览器缩放。都是一步、进撤销。

## 追记 2026-12-02（上岸表第 131 件，Claude Fable 5.2）：新程序开一份文档、关掉这一份

总接线 `src/app/boot.ts`。整页只有一份、不跟着文档换的：画布、渲染引擎、显示按键、页面上的位置。

| 动作 | 步骤 | 碰多少东西 |
|---|---|---|
| 新建 `newDocument()`（开机走它） | 关掉开着的那一份 → 建文档（一个编辑器场景、一个根、根里一个方块；清空撤销历史）→ 开这一份 | 新文档的大小是固定的 |
| 开一份文档 `openDocument(doc)` | 找文档里的那一个编辑器场景 → 工作台 → 显示入口交给渲染引擎 → 选中的标记 → 交互的组装 → 输入抽象层接到交互内核 → 适配器 → 同步点开始转 | 装的这一步不随文档的大小涨；装好之后第一帧渲染引擎整份取一遍（随文档的大小涨） |
| 关掉这一份 `closeDocument()` | 同步点停（每个界面零件、画面的账、财政部的账各自关）→ 输入抽象层摘掉 → 交互关（开着的手势取消）→ 渲染引擎不再拿这一份的源、显示入口关 | 不随文档的大小涨；文档本身没有别处拿着，由垃圾回收收走 |

## 追记 2026-12-02（Claude Fable 5.2）：新程序里的复制（Blender 的 Duplicate / Add Duplicate）

user 12-02：「同一个mesh内部图元的的duplicate为什么需要外面的设计？应该就是自由建模引擎的事情啊。这个做好做干净，参考blender，命令名字接口也参考blender」。同一份网格里复制点、边、面是自由建模自己的命令，和跨物体、跨文件的复制粘贴（口岸、表怎么合并）不是一件事，不等那边的设计。

- **Shift+D** → 键表 `modal:copy` → 交互内核进快捷工具（工具类型 `copy`，基于选区的快捷工具）→ `src/user-space/tools/transform.ts` 的 `startXform("move", …, duplicate = true)`：和 G 移动同一份量法（锁轴、吸附、打数、Shift 微调），不带软选择、不沿边滑。
- 每一帧交两条命令（2026-12-05 部件引擎工单第 6 刀起）：**`selection.duplicate`**（抄出来的那一份在 Selection 里）接 **`selection.transform`**；选着的部件和图元一起复制。`mesh.duplicateMove` 这条命令还在，工具不再叫它。底座照旧每帧先退回记号再跑，落定 = 一步撤销。右键 = 抄出来的叠在原处留下；落定后马后炮改 X Y Z。
- 命令（`src/freeform/commands.ts`）：`mesh.duplicate` = Blender 的 `MESH_OT_duplicate`；`mesh.duplicateMove` = Blender 的 `MESH_OT_duplicate_move`（那个宏：复制接平移）。两条共用一份：开几何引擎 → 算法 → 胶水写选区（先全不选整份网格，再选上抄出来的）→ Active Selection 跟到抄出来的那一个 → 挪抄出来的点。
- 算法（`src/freeform/ops/duplicate.ts`，照 `bmo_dupe.cc` 的 `bmo_mesh_copy`）：给的点 → 给的边（带两头）→ 给的面（带一圈点和边），各抄一份；点、边、面、角上的列照抄；只有一张面的边照 `use_edge_flip_from_face` 定两头写的先后。
- 碰多少东西：算法只随给的图元涨；「先全不选」那一下读选中那一列，随整份网格的行数涨（Blender 的 `EDBM_flag_disable_all` 也是整份）。
- 没接的：左栏「复制」那一格的模式工具的变体（UX 表第 46 件）；移动里打 `*N`、`/N` 的阵列（UX 表第 44 件）；右键菜单和搜索里的入口（上架清单里这两条命令在「没上架」）。

## 追记 2026-12-02（Claude Opus 5.5）：打数里的份数「量 /N」「量 *N」；落定后回车打开马后炮（UX 表第 44 件）

- **拆字**：底座照旧把打的字攒在 `state.typing`，每一帧问手势的 `typed(ctx, 字, 这一刻的光标)`（第三个参数这次加的：只打份数时量照鼠标）。各把工具先叫 `src/user-space/tools/typed-repeat.ts` 的 `splitTypedRepeat` 拆成「量」「份数」，份数是什么意思各自定。
- **挤出** → 一条 `mesh.extrudeRegion` / `mesh.extrudeFaces`，多带 `steps`（照 Blender 的 Extrude Repeat：命令里连挤 steps 次，每次从上一次长出来的那份接着挤、挪同样的量）。/N = 每节 = 量 ÷ N。碰多少东西：随 steps × 挤的图元涨。
- **插入** → 同一组面连交 N 条 `mesh.insetFaces`（插完原来的面还在里面、行号不变）。**倒角** → 一条命令，`segments` = N。
- **移动 / 旋转 / 缩放 / 复制** → N 次「`mesh.movePoints` 把原来的点摆到第 i 份的位置（绝对坐标）→ `mesh.duplicate`」，最后一条 `mesh.movePoints` 摆回读到的原坐标。挪的是原来的、留下的是抄出来的（抄出来的行号交命令时不知道）；最后一份在选区里。碰多少东西：随 N × 动的点涨，外加每次复制「先全不选」那一下随整份网格涨（见上一节），所以是 N × 整份。
- **回车打开马后炮**：没有手势、马后炮亮着时按回车 → 交互内核 `kernel.input.key` 的 ②¾ → `last-step-edit.ts` 的 `typeInto()` 换一个更大的序号 → `display.lastStepEdit.typing` → 适配器 `ui-adapter/last-step-edit.ts` 看到序号变大，打开条上第一格的打字框（和人点那一格一样）；框里的键归浏览器，回车照常 `set`。

## 追记 2026-12-02（Claude Fable 5.2）：左栏的复制、再做一次上一步（Shift+R）

- **左栏「复制」** = 工具类型 `copy` 的模式工具的变体（②b）：按下（拖）→ 底座判这一下归谁 → `startXform("move", …, duplicate = true)` → 每帧 `mesh.duplicateMove`。点一下不拖 = 工具不认 → 默认选择行为。
- **Shift+R** → 键表 `repeat.last` → 交互的动作门 → 马后炮模块 `repeat(现在在哪一层)`：历史最上面还是记下的那一步 → 问那一份的 `repeat(现在的参数, 层)`（工具读活的选区拼调用）→ `runGesture` 接一步新的 → 记下的那一步换成新的这一步、马后炮收起。碰多少东西：读一遍选中那一列（随这一层的行数涨）+ 那条命令自己的。

## 追记 2026-12-02（上岸表第 134 件，Claude Fable 5.2）：新程序的修改锁（无地的一半）

同一晚照 user 改的定义重写过：**锁只管文件，不管内存。**「这一份锁着吗」只有 `src/systems/document-lifecycle/edit-lock.ts` 回答（文档的生命周期拿着它）：家是硬盘上的文件、这一次打开没解 = 锁着；还没有家 = 不管。元婴写入的门、工具的底座、交互内核都不为这把锁拦东西。

| 动作 | 走哪 | 锁着时 |
|---|---|---|
| 打开一个拿得到句柄的文件 | 文档的生命周期 `install`：`lock.reset()`、换家 | 默认锁着 |
| 改模型（工具的手势、命令、撤销重做） | 和没锁时同一条路 | 照常，改的是内存里的这一份 |
| 「接着改」（牌子上的钮、☰） | 适配器 `act("doc.unlock")` → 交互内核原样交给文档的口 → 生命周期 `unlock` | 解到关掉这一份、换开别的为止；锁着时改过的成了改过没存的 |
| 「锁上（先不改了）」（☰） | `act("doc.lock")` → 生命周期 `lockUp`：改过没存 = 先 `home.save()`，写成了才锁 | 没存成 = 不锁，说为什么 |
| 保存 | 生命周期 `save` → 家的 `save` 开头问 `locked()` | 交回 `locked`：一个字节都不写（工作台的三个文件也不写），提示行说、牌子闪一下 |
| 导出一份副本 | 生命周期 `exportCopy` | 照常，跟着眼前的样子 |
| 新建、打开别的、关页、崩溃影子 | 生命周期的 `unsaved()` | 锁着 = 一律当没改过：不问、不拍（没解锁就离开 = 文件没动过） |
| 回到文件的样子（revert） | 2026-12-09 做了，见文末「接线的一摊」追记 | 锁着、解着都给 |

界面：交互内核把文档的口的 `lock`、`lockFlash` 算进 `display.document`（`lock`、`door`、`lockFlash`、☰ 里多一项）；适配器只照这一栏摆牌子、让牌子闪。

## 追记 2026-12-02（上岸表第 135 件，Claude Fable 5.2）：新程序的崩溃影子

规矩（什么时候拍、什么时候删、哪几帧算上次留下来的）只在 `src/systems/document-lifecycle/crash-shadow.ts`；一帧怎么放进 IndexedDB 在 `src/app/crash-store.ts`；文档的生命周期只在三处叫它；钟、「页面到后台了」、行李牌拿在哪个窗口手里、开机的提示在 `src/app/document-page.ts`。崩溃影子是附加层：整个坏了，改过没存的标记、关页的挽留框、存 = 回家照常。

| 时机 | 走哪 | 碰多少 |
|---|---|---|
| 一秒一次的钟 | `document-page` 的 `setInterval` → 生命周期 `shadowTick` → 崩溃影子 `tick`：问「文档写过没有」（生命周期开在文档上的一本 `subscribeChanges` 的账）、「改过没存」、文档多久没再写 | 不拍的时候 O(1) |
| 拍一帧 | 改过没存、上次拍过之后又写过、已经 30 秒没再写（`SHADOW_IDLE_MS`）、没有一步开着、没有新建打开保存做到一半 → `DocumentFile.copy`（不钉、不动检查点）→ `packageBytes` → `crashStore.put`（这一份文档的行李牌，一张牌只留最新的一帧） | 整份（和存一次一样；user 12-02：文件大了花多久不归这一件） |
| 页面到后台了 | `visibilitychange: hidden` → `shadowFlush`：同上，不等 30 秒 | 整份 |
| 存成了（写回、存成新文件、下载或者分享了） | 家的 `onSaved` → 崩溃影子 `saved`：删这张牌的帧 | O(1) |
| 换开别的（新建、打开、恢复；人同意离开之后） | 生命周期 `install` → `followShadow` → 崩溃影子 `follow`：上一份的帧删掉、放掉旧牌、铸一张新牌拿着 | O(1) |
| 改过没存不再成立（撤销回到存的那一刻、锁上了） | 钟的下一下：删这张牌的帧 | O(1) |
| 没存就关了页面、页面崩了 | 什么都不做：帧留着，行李牌浏览器自己放 | — |
| 开机 | `document-page` 的 `askLeftovers` → 生命周期 `leftovers`：库里 `crash` 态、不是这一页的、别的窗口没拿着的帧，新的在前 → 一次一条提示：恢复、丢弃、这次不管 | 帧的个数 |
| 恢复 | 生命周期 `recover`：取走那一帧（取和删同一下）→ 照打开的路走（改过没存先问、进门检查、整份拒开照常）→ 装成一份还没有家的文档，算改过没存到第一次存成 → 马上拍一帧。没成 = 那一帧放回去 | 整份 |

## 三种部署方式：官网、itch、备用版（上岸表第 136 件，2026-12-02，Claude Fable 5.2）

同一个包三种装法。认部署方式只在叶子文件 `src/deployment.ts`；别的模块问开关表 `src/deployment-policy.ts` 或者问叶子文件「被套在别人页面里没有」。

| 时刻 | 走哪里 | 碰多少东西 |
|---|---|---|
| 打包 itch 版 | `scripts/pack-itch.mjs` → `pack-site.mjs`：照 index.html 用到的文件、加上运行时才读的（`RUNTIME_FILES`：7-Zip）拷一份 → 烤 `<meta name="deployment" content="itch">` → 自检（itch 的上限）→ zip | 整站（2026-12-28：14 个文件，约 6.5 MB） |
| 打包备用版 | `scripts/pack-local.mjs`：同上拷一份 → 主程序内联进 index.html、页面安全策略里加它的哈希、烤 `local` 标记、去掉 manifest → `7zz.wasm` 换成旁边的 `7zz.wasm.data.js`（base64 一行）→ 自检 → zip | 整站 |
| 第一次加密、解密 | `src/crypto/sevenzip.ts` 载 `7zz.umd.js` → `src/resources.ts` 的 `getBytes`：官网、itch = fetch，备用版 = 插 `.data.js` 取完就删 → 核源码里钉的哈希 → 起 7-Zip。起不来 = 打开时照实说是 7-Zip 的事，不说口令不对（`assertSevenZip`）（2026-12-28，Claude Code） | 7-Zip 那 1.7 MB，一次打开的页面只取一次 |
| 开机 | 总接线 `boot.ts` → `site-hint.ts` 的 `showHintLines(deployment(), deviceKvPersistent())`：开关表说要说官网 = 一句提示（15 秒自己收）；本机键值存不住 = 一句常驻的提示 | O(1) |
| 存 | `local-file.ts` 问叶子文件 `embedded()`：被套着、或者浏览器不给保存框 = 下载的面板；否则系统的保存框、写回原文件 | 整份 |
| 按在画布上 | 输入抽象层 `dom.ts` 的 `onDown`：这一页没有键盘焦点（被套在别人页面里）= 先要焦点 | O(1) |
| 本机键值读写 | `device-kv.ts`：浏览器不给 localStorage = 留在内存里（这一次打开之内一致） | O(1) |


## 位置调整十条（UX 表第 47 件第一轮，2026-12-02，Claude Opus 5.5）

十条命令（`mesh.flatten` 拍平 / `mesh.straighten` 拉直 / `mesh.makeCircle` 成圆 / `mesh.toSphere` 变成球 / `mesh.spaceEvenly` 等距 / `mesh.curve` 曲线 / `mesh.relax` 松弛 / `mesh.smoothPoints` 光滑点 / `mesh.smoothLaplacian` 拉普拉斯光滑 / `mesh.randomize` 随机）走同一条共用流程，按算法分叉，只挪点、不改连法。界面那一半（右键「位置调整 ▸」、马后炮）还没接。

| 步骤 | 走哪 | 碰多少（k = 给的点数，N = 这份几何的点数） |
|---|---|---|
| 查参数 | `src/freeform/commands.ts`：行号、选项、力度 0–1 | O(k) |
| 收成块 / 成环 | `ops/position-adjust/shared.ts` 的 `groupsByEdges` / `chainsOfEdges`（LoopTools 的走法）；成圆另把给的面的边算进来、单点收它外面那一圈；曲线顺着网格走穿过给的点的环（碰到不是三、四条边的点停） | 二向箔、拉直、等距、松弛 O(k)；曲线 = 环有多长走多长 |
| 算新位置 | 各自的算法文件：拟合平面 / 直线（3×3 特征分解）、拟合圆（Gauss–Newton）、三次样条、邻点平均、余切权重的稀疏方程组（BiCGSTAB） | 拉普拉斯：方程 k 行，保体积开着 = 整个网格的面过两遍 O(N)；别的 O(k) |
| 落点 | `shared.ts` 的 `applyMoves`：照力度插，按微米比没变的不写，一次 `movePoints` | O(k) |
| 说话 | 一个点没挪 = `nothingMoved`；有块跳过 = `groupsSkipped { count }`；拉普拉斯解不出来 = `solverFailed` | O(1) |

k≈N（全选再做）：除拉普拉斯外都是整份过一遍；拉普拉斯是 N 行的稀疏方程组，迭代次数看网格，没量。

## 桥接、放样（上岸表第 163 件，2026-12-03，Claude Opus 5.5）

两条命令：`mesh.bridgeEdgeLoops` 桥接（照 Blender 4.5 的 Bridge Edge Loops）、`mesh.loft` 放样（NURBS 蒙皮）。都只有命令，界面没接（user 12-03「这一轮只做api system，交互我之后设计」）。两条共用前三步。

| 步骤 | 走哪 | 碰多少（k = 给的边数，n = 一圈的点数，K = 圈数） |
|---|---|---|
| 查参数 | `src/freeform/commands.ts` | O(k) |
| 选了面：哪些边当边环、哪些面要挖 | `ops/bridge.ts` 的 `loopInput`（edbm_bridge_tag_boundary_edges） | O(k) |
| 找边环、算中心、排先后 | `ops/edge-loops.ts` 的 `findEdgeLoops` / `calcCenter` / `calcOrder`（bmesh_edgeloop.cc） | 找 O(k)；排先后 O(K²) |
| 查能不能做（不够两圈、成对要偶数、焊要一样长；放样：点数一样、开闭一样） | 同上两个文件；不行 = 说一句，一格不写 | O(K) |
| 挖面 | `ops/bridge.ts` 的 `removeInside`（DEL_FACES_KEEP_BOUNDARY） | 挖的面数 |
| **桥接** 一对一对对齐、建面 | `ops/bridge.ts` 的 `orientPair` + `bridgePair`（bridge_loop_pair）；闭的找起点 `bestRotation` | 每对 O(n)；起点 O(n²)（Blender 同） |
| 桥接：点数不一样 | `ops/beautify.ts`：四边形照「好看」切三角，再按折角翻边（只翻成连着两圈的） | 切 O(n)；翻边现在每次在待翻的里面线性找最好的那条 = O(n²)（Blender 用堆，O(n log n)） |
| 桥接：焊 | `weldPoints` 一次 | O(n) |
| 桥接：切几刀 | `ops/subdivide-edgering.ts`（bmo_subdivide_edgering.cc）：找边沿、配对、切边、连面、按直线 / 路径 / 曲面摆点 | O(n × 刀数) |
| **放样** 对齐 | 第一对 `orientPair`（含绕向），之后每圈只对着前一圈 | O(K × n)；闭的加起点 O(K × n²) |
| 放样：截面直接给（`sections`，口子） | `ops/loft.ts` 的 `loftThrough`：只查个数一样、点没给两次，不挖面、不排先后、不对齐，直接进下一步 | O(K × n) |
| 放样：插值、取点 | NURBS 小库 `src/utilities/nurbs/`：每一列（K 个点）共用一组参数和节点做三次插值，截面之间按参数均分取点 | 每列开的 O(K)、闭的 O(K³)；取点 O(K × 刀数 × n) |
| 放样：建面 | 一次 `buildFaces` | O(K × 刀数 × n) |
| 选区 | 命令层 `selectOnly`：先全不选（这份几何选着的），再选新面连带边和点（Blender 同） | 选着的个数 + 新面数 |

k≈N（整个物体的边都给进来）：找边环、挖面都是整份过一遍；桥接、放样本身只跟圈的点数和刀数走，不跟物体里别的东西走。没量。

## 追记 2026-12-03（上岸表第 165 件，Claude Fable 5.2）：新程序的包换成文件协议的样子——打开、存

包的样子（文件协议大局图 `golden/文件契约.svg` 第一组）：`manifest.json`（zip 容器的清单：容器的号、转租出去的每个客户一行）、`workpiece/kernel.json`（内核的头：谁写的、约定、每种 asset 类型的号）、`workpiece/<类型>/<GUID>/<主 JSON>`（开头一张小表 `_needs`：每个 property 一行、带几何的加几何类型的一行）、`workbench/<模块>.json`（`{ version, content }`）、注册的目录、没人认领的路径。

**打开**

| 步骤 | 走哪 | 碰多少 |
|---|---|---|
| 拆 zip、每个文件读一遍 | `src/systems/document-lifecycle/document-file.ts` 的 `packageSource` → 文件库 `readPackage` | 整个包 |
| 从容器往里走，每一格照号判断：读、读并说一句、封着带走、整份不开 | `src/backward-compatibility/tree.ts` 的 `open`，判断只有 `judge.ts` 一个函数；每个客户（`src/catsup-file/container.ts`、`kernel.ts`，`src/user-space/workbench/files.ts`）只交结构和现在的号 | 整个包 |
| 每个客户的内容拆开时照改名和退役的表换名字：租客的名字在客户的 `part` 里过一遍换名字的函数，字段在 `part` 之后换；表现在是空的（2026-12-04，文件协议收尾工单第 4 刀） | `src/backward-compatibility/tree.ts` 的 `open`、`name-changes.ts` | 整个包 |
| 读不懂、不认识的 | 一律带着（`Carried`）：没人认领的路径、不认识的客户和字段、号对不上的、样子不对的；离不了的（容器、内核）封着 = 整份不开 | 带着的那些 |
| 几何的文件头里每一列的声明（2026-12-04 文件协议收尾） | 文件库 `src/catsup-file/format.ts`：骨架（哪种图元、叫什么、数在哪个数组、数组自己写的类型和形状）读不懂 = 这份几何读不懂；不认识的键、不认识的种类的词、样子不认识的继承规则放进这一列的 `carried`；不认识的种类照数组的类型定存法 | 列数 |
| 读好的内容进门（2026-12-04） | 文档的口 `finish` 里各家登记单的 `atDoor`：现在只有几何类型（`GeometryTypes.tablesAtDoor`）——继承规则的词容器不认识的挪进 `carried.inherit`；没写继承规则的列照 mesh 的默认继承规则表补进声明；要说的事收进 `document.doorNotes`；这种几何类型的一列真相列不在、登记里写了怎么恢复（mesh 的角的 `edge`）= 照别的真相列恢复、放进表里（2026-12-04 晚） | 列数 |
| 建试的文档、问规矩、人选丢掉哪些 | `inspectPackage`（过不了元婴规矩的那几样东西才问人）；进门说的事交成 `door.columnNotes` | 整份 |
| 装上：工作台的值交给总接线读进工作台，注册的目录的文件交给主人 | `src/systems/document-lifecycle/document-lifecycle.ts` 的 `install` | 工作台、那几个目录 |
| 说话 | 带着的每一样、文件比程序新的每一格：提示行一句，每一条进控制台；列进门时补上的继承规则、带着的不认识的种类和键另说一句（同一张表的同一列合成一条），每一条进控制台 | 带着的条数 |

**存**（每次整个包；原来「只写改过的」那一种没人用，拿掉了）

| 步骤 | 走哪 | 碰多少 |
|---|---|---|
| 钉：检查点钉一份；同一下把每样东西的 property 拷一份、几何排成字节、内容叫 `toBytes` | `DocumentFile.freeze` → 文件库 `snapshot` | 整份文档 |
| 等内容的字节、工作台的值、注册的目录的文件 | `Snapshot.files()` | 那几样 |
| 写出去：认识的由客户写（认识的字段全部明写），带着的原样放回原来的格子、号不动；一格里带着东西 = 客户写的让给带着的 | `tree.ts` 的 `save`；让开的格子在 `Snapshot.skipped()`，文档里的说一句 | 整个包 |
| 容器的号写进清单、打成 zip、写回家 | `stamp` → `packageBytes` → 家 | 整个包 |

## 追记 2026-12-04（上岸表第 171 件，Claude Fable 5.2）：打开、存这两条流程照 12-04 定的改了

上一条追记（12-03）里的两张表还成立的是步骤的先后；下面是变了的几步。

**打开**

| 步骤 | 走哪 | 碰多少 |
|---|---|---|
| 每一格的号从哪来 | 号在自己内容里的客户自己读（容器读 `manifest.json` 的 `container`、内核读 `kernel.json` 的 `kernel`、一样东西读小表的 `type`、工作台读 `workbench.json`、模块读自己的文件）；成员（property、几何类型、配置组）的号由装着它的客户从自己的表里取；没有号的概念的客户（注册的目录）不判断 | 每个客户自己的头 |
| 每一格怎么办 | `src/backward-compatibility/tree.ts`：读 / 读并说一句 / 拒读（号不认识、号读不出来、不认识是谁）/ 坏了（号对得上、内容读不懂） | 整个包 |
| 版本不对拒读的东西放哪 | 作品里整样拒读的东西、拒读的 property：内核和 asset 类型的客户自己拿着（`keeps`），文件库原样交出来，`src/systems/document-lifecycle/document-file.ts` 翻成元婴里的样子（工件的 `_not_read`）放进文档；别的由 app 壳带着 | 拒读的那些 |
| 坏了的 | 不带着。作品里的 = 丢掉就能开的，和过不了规矩的一起列给人；工作台里的 = 说一句 | 坏了的那些 |
| 每个 property 的号对着谁判断 | 文档的口从各家的登记单收的那张表（`document.definitions`）；表里没有的名字 = 公共的，不判断 | 表的大小 |

**存**

| 步骤 | 走哪 | 碰多少 |
|---|---|---|
| 钉 | 同 12-03；多一件：整样拒读的东西、拒读的 property 从元婴里取回来（`sourceOf`），原样交给文件库 | 整份文档 |
| 写出去 | 每个客户把自己的号写进自己的内容（`join` 收到的 `needs`）；成员的号由装着它的客户写进自己的表；客户自己拿着的没读的格子原样放回（`verbatim`）；坏了的不放回去 | 整个包 |

## 追记 2026-12-04 夜（文件协议收尾工单第 5 刀，Claude Fable 5.2）：带着的单子

**看和清**（☰「带着的东西…」→ 动作 `doc.carried` → 文档的生命周期 `carriedList`）

| 步骤 | 走哪 | 碰多少 |
|---|---|---|
| 现算单子 | `DocumentFile.carried()`：每样东西读保留的键 `_not_read`、每张表读每一列的声明；加上 app 壳带着的那一份的单子（`listCarried`） | 东西的个数 × 列的个数（不看行） |
| 给人看、等人点一行 | 文档的生命周期拼每一行的话 → `src/app/document-page.ts` 的面板 | 最多 30 行 |
| 清元婴里的 | `document.runGesture`：`document.asset.delete` / `document.asset.deleteNotReadProperties` / `document.asset.deleteAttribute`，一步，进撤销 | 那一样东西 |
| 清 app 壳带着的 | `DocumentFile.clearCarried(id)`：只记一个 id，算改过没存；`restoreCarried(id)` 放回去 | 一个 id |

**存**多一步：钉的时候 app 壳带着的那一份先去掉清掉的（`withoutCarried`）再交给文件库；写成了（`confirm`）才真的从 `DocumentFile` 手里拿掉。

**2026-12-10 改（Claude Opus 5.5）**：看和清不再是 ☰ 的面板。大纲窗「读不了的数据」那一页（`src/user-space/interaction/lists/carried.ts`）窗开着时每拍问文档的口 `carried()`（= 文档的生命周期 `carriedRows()`，同一张现算的单子，不截 30 行），点行尾的钮 = `carriedToggle(id)`（清掉 / 放回，一次一样，照旧在 `exclusive` 里）。动作 `doc.carried` 和问人的 `ask.carried` 没了。窗开着时每拍现算一次单子：随东西的个数 × 列的个数涨。

## 追记 2026-12-05（部件引擎工单第 2 刀，Claude Fable 5.2）：新程序里叫一条命令走的路

用户态（工具的底座、交互的动作门、马后炮模块、文档的生命周期、开局放方块）叫命令只经 `APIRegistry`（`src/systems/api/registry.ts`；总接线 `src/app/boot.ts` 一份文档建一个，递给交互之前用 `commandsThroughApi` 把文档的手势和历史的口换成它的）。

0. 开一步 = `APIRegistry.beginGesture`，交回票（`ApiGesture`；绘制返工工单第 6 刀，2026-12-16，Claude Opus 5.5）。加命令、退回、发布一帧、落定、取消都是票上的口，登记处和文档上没有；登记处自己拿着元婴的票。命令跑完，它的 `ctx.call`、`ctx.participants` 作废。
1. 票的 `appendCommand(名字, 参数)`：照名字找登记 → 照参数的样子查（不对 = 说一句 `badArgs`、不跑）。碰的东西：这一份参数。
2. 文件模型 API 的命令：交给文档的 `appendCommand` → 元婴跑程序、每条命令之后查规矩（上面 11-30 那一条追记）。（2026-12-18 元婴返工工单第 6 刀之前，自由建模的 `mesh.*` 是 adapter、也走这一条；现在走第 3 条。）
3. 系统层的命令：跑它的程序；程序里每 `call` 一条回到第 1 步；要像数组一样读写点名的几样东西的表 = `ctx.openCommand`（元婴里算一条命令：跑完查规矩、立一个记号；里面不许 `call`、不许读派生数据），自由建模的 `mesh.*` 每条都开一段、底座在把手上逐格写。`call` 交回做没做成（2026-12-05）：做成了 = `{ done: true, out }`；那一条没做（第 1 步样子不对、它自己说做不了）= `{ done: false, said }`，认法 = 说的那一句里带 `outcome: "canceled"`（元婴的命令登记加的）。程序抛了、里面有一条被元婴拒了 = 文档退回到这一条之前（元婴的记号），原样往外抛；程序抛 `CommandCanceled` = 同样退回，说它带的那一句。
4. 记号：每张票记着「人叫了 k 条之后元婴的记号是多少」，`rollbackToMark(k)` 数的是人叫的条数。
5. 马后炮 = `APIRegistry.adjustLastGesture`：重新打开最上面那一步 → 退到开头 → 照新的一串走第 1–3 步 → 落定。

读、听变动、检查点、修改门照旧直接问文档。

## 追记 2026-12-05（部件引擎工单第 3 刀，Claude Opus 5.5）：部件引擎的四条命令走的路

四条都是系统层的命令（`src/systems/parts/`），走上一节第 3 步：程序先把要用的全读一遍、查一遍（主人在、部件在清单里、新的 GUID 没人用、摆放读得懂），不过 = 抛 `CommandCanceled`、一格没写；过了才 `call` 文件模型 API。碰的东西随给的部件数，不随整个模型。

| 命令 | 读 | 叫的文件模型 API |
|---|---|---|
| `part.transform` | 主人的部件清单；每个部件现在用的那一块摆放（自己的覆盖，没有 = 它摆的定义自己的） | 一条 `document.part.setProperty`（transform，每个部件一个值） |
| `part.duplicate` | 主人的部件清单（每放一份重读一次，找原来那一份后面是谁） | 每个部件一条 `document.part.add`（插在原来那一份后面） |
| `part.createParent` | 主人的部件清单；新父亲带摆放时每个部件的摆放 | `document.asset.add`（empty 的定义）→ `document.part.add`（插在第一个部件原来的位置）→ 每个部件一条 `document.part.setOwner` →（新父亲带摆放时）一条 `document.part.setProperty` |
| `part.makeUnique` | 主人的部件清单；摆的那一样在不在 | `document.asset.copy` → `document.part.setAsset` |

摆放的算术只在 `src/systems/parts/placement-math.ts`（纯算术）：挪转缩 = 先缩（沿主人的轴）、再转、再挪，绕同一个中心；缩放照 Blender 不存切变。创建父物体时孩子的新摆放 = 新父亲的逆 × 原来的，带切变、镜像、缩放 0 = 拒。

## 追记 2026-12-05（部件引擎工单第 5 刀，Claude Fable 5.2）：对 Selection 的四条指令走的路

四条都是系统层的命令（`src/systems/selection-broadcasting/`），每条三步：问「选」（`selectionAt`：这一层摆的那个定义、选着的直接部件、选着的点 / 边 / 面的行号）→ 照路由的表叫别家的命令 → 让「选」把 Selection 改对。什么都没选着、这一层走不通 = 一格没写、说一句；被叫的一条没做 = 整条退回。

| 命令 | 图元（这一层的几何类型是 mesh） | 部件 | Selection |
|---|---|---|---|
| `selection.transform` | `mesh.transform`（选着的点、边、面的行号原样交；同一块变换） | `part.transform`（同一块变换） | 不动 |
| `selection.duplicate` | `mesh.duplicate`（它自己把图元的 Selection 换成抄出来的） | `part.duplicate`（新的 GUID 叫的人给） | 这一层选着的部件换成多来的（`replacePartsCalls`） |
| `selection.delete` | `mesh.deleteElements` | `document.part.delete` | 删之前把部件从 Selection 里拿掉（`dropPartsCalls`） |
| `selection.hide` | 没有这条指令：不动，说 `notSupported` | `document.part.setProperty`（hidden） | 藏之前把部件从 Selection 里拿掉 |

碰多少东西：读 Selection 那一步扫这一层三张图元表的 `select` 列（随这一层的图元数涨）；后面各条随选着的东西涨。

变换这一族工具（变换、移动、旋转、缩放、复制、挪；`src/user-space/tools/transform.ts`；2026-12-05 部件引擎工单第 6 刀）每一帧走的：

1. 量：照光标（或者打的数）量出世界里的一下变换（挪多少 / 绕哪根轴转多少 / 沿哪根轴缩多少、绕哪一点）。只碰拿着的那些点和部件的原点。
2. 换成这一层的坐标里的挪、转、缩（`selection.transform` 的参数）。这一层自己被不均匀地缩过、换不成：只选着图元 = 照矩阵交 `mesh.transformPoints`；选着部件 = 这一帧不交、提示行说原因。
3. 交调用：换选区的（按在没选着的东西上）→ `selection.duplicate`（复制、阵列才有）→ `selection.transform` → 软选择带动的那些没选中的点 `mesh.movePoints`（开着才有）。
4. `selection.transform` 在系统层分成 `mesh.transform`（选着的点、边、面）和 `part.transform`（选着的部件）；`part.transform` 遇到会带切变的缩放拒 = 整条 `selection.transform` 不做，底座把这一帧命令说的话交给工具的 `said`，工具说进提示行。
5. 阵列（打 *N、/N）= 第 3 步的「`selection.duplicate`、`selection.transform` 走一段」重复 N 次。随选着的东西和份数涨，不随整个模型涨（软选择按下那一刻算一次每个点离选区多远，那一下随这一层的点数涨）。

用户态那一边：交互的动作门里的删除（Delete）= 一条 `selection.delete`；藏起选中的（H）= 一条 `selection.hide`。溶解、藏起没选中的、全部显示不是每一家都有的，照旧直接叫 `mesh.dissolve`、`document.part.setProperty`。变换、多来一份的工具还没接（工单第 6 刀）。

## 追记 2026-12-06（部件引擎工单第 9 刀，Claude Fable 5.2）：duplicate 带 dest 走的路

同一份文件里，内容从一个定义抄进另一个定义。三条现成的 duplicate 各多一个可以省的 `dest`；不给 = 上面写的路，一步没变。

| 命令 | 读 | 写 |
|---|---|---|
| `selection.duplicate` 带 `dest` | 两层各自的 Selection（`selectionAt`）；两条路径分岔之后每一层的部件清单和摆放（读出路线，不算） | 目标那一层放不下这种图元时一条 `part.addChild` → 管那种几何的那一家的 `duplicateElements`（带 `dest`、`route`）→ `part.duplicate`（带 `dest`、`route`）→ 目标那一层选着的部件换成抄过去的（`replacePartsCalls`） |
| `part.duplicate` 带 `dest` | 两个主人的部件清单；每个部件现在用的那一块摆放；部件图（会不会摆出圈） | 每个部件一条 `document.part.add`（接在 `dest` 的清单末尾） |
| `mesh.duplicate` 带 `dest` | 点名的图元带着谁一起走（`duplicateClosure`）；这些行每一列的值；两边每张表的列的声明；`dest` 里选着的行 | `dest` 的四张表：缺的列加上 → 加行 → 每一列写值（行号列照「老行 → 新行」）→ 点的位置（照路线，经 `dest` 的接口）→ `select` 列 |

碰多少东西：`mesh.duplicate` 带 `dest` 随抄的行数和列数涨；多出来的两处随整份涨——读 `dest` 里选着的行（扫 `dest` 三张表的 `select` 列）、给 `dest` 加一列（那一列整列填默认值）。`part.duplicate` 带 `dest` 随给的部件数和路线的段数涨；查会不会摆出圈顺着部件图走，最坏走到 `dest` 上面的每一样东西。

## 追记 2026-12-06（部件引擎工单第 10 刀，Claude Fable 5.2）：做成组件、炸开走的路

两个操作都是拿上一节的 duplicate 带 `dest` 拼的，没有新的写法。

| 命令 | 读 | 写（照先后） |
|---|---|---|
| `selection.createParent` | 这一层的 Selection（`selectionAt`）；这一层的几何类型 | `part.createParent`（选着部件）或者 `part.addChild`（没选着部件）→ 管那种几何的那一家的 `duplicateElements`（`dest` = 新的定义，`route.down` = 新的那一份的摆放）→ 它的 `deleteElements` → 这一层选着的部件换成新的那一份 |
| `part.explode` | 主人的部件清单；每个要炸开的部件摆着的定义的部件清单、几何类型、有没有表；这一份的摆放 | 每个部件：`part.duplicate`（定义的直接部件，`dest` = 主人，`route.up`）→ `duplicateAll`（主人放不下这种几何 = 先 `part.addChild`）；最后一条 `document.part.delete` |
| `selection.explode` | 这一层的 Selection | `part.explode` → 这一层选着的部件换成炸出来的 |
| `mesh.duplicateAll` | 和 `mesh.duplicate` 带 `dest` 一样，点名的换成全部的点、边、面 | 同左 |

碰多少东西：做成组件随选着的东西涨（`deleteElements` 照它自己的那一条）；炸开随被炸开的定义整份涨（它的全部部件和全部几何），再加 `mesh.duplicate` 带 `dest` 本来就随整份涨的那两处。


## 追记 2026-12-06（部件引擎的 UX 尾巴，Claude Opus 5.5）：合并、双击部件、拿着部件时的吸附

| 操作 | 读 | 写（照先后） |
|---|---|---|
| 右键「合并进这个」→ `part.mergeInto` | 主人的部件清单；留下的那一份和其余几份的摆放；其余几份摆着的定义的部件清单（数出来的部件要几个 GUID，界面那一侧数） | 其余几份 `document.part.setOwner` 挪进留下的那一份摆的定义 → `document.part.setProperty` 写换算过的摆放（世界里不动，`underParent`）→ `part.explode`（在那个定义里炸开，走上一节那条路）→ 选区换成只选着留下的那一份 |
| 双击部件 / 右键「选当前层级下所有同一定义」→ `sameAssetCalls`（「选」） | 这一层的部件清单；吸附的世界（哪几份画着、没锁定选择） | 一条写 `view_layer.selected` / `active` 的调用 |
| 拿着部件挪、转、缩时的吸附 → `freeformSnap` 带 `held` | 吸附的世界里不在拿着的部件下面的每一份（原来只看层级档 0） | 不写 |
| 自由建模的吸附里点和线的先后（2026-12-07）| 点的圈不超过它连着的线在屏幕上长度的三分之一：吸到的点是一条线在屏幕上的端点、光标的落点在这条线中间三分之一 = 交回线（`src/systems/snap/freeform.ts`）| 只看指针附近的格里的线段 |
| 自由建模的吸附里线和面的先后（2026-12-07）| 线的圈不超过它挨着的面在屏幕上宽度的三分之一：光标打到的面把吸到的线当成自己的一条边、光标离这条线不小于面的宽度（屏幕上的面积 ÷ 线长）的三分之一 = 交回面（`src/systems/snap/freeform.ts`）| 只看指针附近的格里的线段；面的环整圈投一遍 |

碰多少东西：合并随其余几份摆着的定义整份涨（同炸开）；双击部件随这一层的部件清单和吸附的世界的份数涨；拿着部件时的吸附随整个场景画着的份数涨（原来只随这一层自己的几何涨），屏幕索引照旧只看指针附近的格。

### 层级窗口（2026-12-06，Claude Fable 5.2）

界面：树形列表（2026-12-07 起在界面零件库 `@internal/workbench-elements` 的 `mountTreeList`，只画看得见的行）→ 适配器（`src/user-space/ui-adapter/hierarchy.ts`）→ 接口的 `list(层级, 动作)` → 交互里层级那一张清单（`src/user-space/interaction/lists/hierarchy.ts`）。往回：清单重排 → `display.lists` → 适配器把行交给树形列表。

| 动作 | 读什么 | 写什么 |
|---|---|---|
| 排成行（窗开着、文档、「现在在哪一层」、视图里展开着哪些 / 合不合成一行变过才排） | 实例化物体的表里展开着的那几枝；每一行的定义的 `name`、几何类型；每一份自己的 `hidden` / `select_locked`；Selection 的路径；视图里那两个键 | 一路展开到新出来的、进了别的一层时写视图里展开着哪些（不进撤销） |
| 点一行 → `partClickCalls` / `sameAssetCalls`（「选」） | 这一层的部件清单 | 行不在现在这一层 = 先写视图（不是命令）；一条写 `view_layer` 的调用，一步 |
| 行尾的格子（眼睛 / 锁 / 锁定选择）→「选」的 `partFlagCalls` → `document.part.setProperty`（`hidden` / `locked` / `select_locked`） | 这一份（合起来的一行 = 那几份）自己的那一格 | 藏起、锁定选择的时候先从 Selection 里拿掉（锁不拿）；一步。H / Shift+H / Alt+H、`selection.hide` 走同一个函数（2026-12-07） |
| 右键一行 → 底座的 `context`（点中的是什么由清单交：`partHit`，不在画布上拾取）→ 和画布上右键同一套项 | 同画布右键 | 现在这一层的孩子 = 没选着先只选它（一步）；合起来的一行 = 先选上每一份；现在在的这一层那一行 = 同点在空处；弹出来的钉在那一行上（`display.popup.anchor`） |
| 小三角 / 「×N」/ 标题栏「合成一行」开关 | 视图里那两个键 | 写视图（跟着文件走，不进撤销）（2026-12-07） |
| 改名 → `document.asset.setPropertyValues`（`name`） | 定义的 `name` | 一步 |
| 拖到别的行底下 → `part.setParent` | 两条路径分岔之后每一层的摆放（「选」的 `routeBetween`）；这一份的摆放 | 换主人、摆放写成这一份的覆盖、Selection 里的路径跟着换（`movedPartCalls`）；一步。展开着的、「现在在哪一层」跟着换路径（不进撤销） |
| 同一个父亲底下拖 → `document.part.reorder` | 主人的部件清单 | 一步 |

碰多少东西：排成行随展开着的行数涨（不随整个场景）；别的各随一份部件、一条路径的层数。

### 物件设置窗口（2026-12-07，Claude Fable 5.2）

界面：字段的预制块（表 `src/app/ui/field-control.ts`，一块一个文件在 `src/app/ui/field-controls/`，容器经宿主挂、值变了只更新）→ 适配器（`src/user-space/ui-adapter/object-window.ts`）→ 接口的 `set(OBJECT_GROUP, 那一格, 值)` / `act(那一项)` → 交互里物件设置窗口的模块（`src/user-space/interaction/object-window.ts`）。往回：模块重排 → `display.object` → 适配器重画窗里的几节（有一格正在打字时等打完再画）。

修改器工单第 7 刀（2026-12-07）：模块只分发——这一页的节 = 出在这一页的几家节的来源（`src/user-space/interaction/object-sections/`）照先后交的；改一格、点一个钮照先后问每一家。「修改器」那一页：改一格 → `modifier.set`、「拿掉」→ `modifier.remove`、「加」→ `modifier.add`，各是一步；`modifiers` 这个 property 被写过 → derived attributes 重算 → 显示、吸附对象跟着变。

| 动作 | 读什么 | 写什么 |
|---|---|---|
| 排成几节（窗开着、文档或者「现在在哪一层」变过才排） | 盯着的那一个（指针：现在在的这一层，或者一份部件的路径）在实例化物体的表里的那一行；定义的 `name`、几何类型；这一份自己的 `hidden` / `locked` / `select_locked` / `transform`（没盖 = 定义自己的）；依赖图里指着这个定义的那几样东西的部件清单 | 不写 |
| 点左上的钮 / 窗上的 × → `act(OBJECT_WINDOW)` | — | 开关窗（这扇窗的视图态，不进撤销、不进文件） |
| 右键部件「物件设置」→ `object.pointActive`；右键空处「物件设置」→ `object.pointLayer` | Selection 的 Active（弹菜单之前已经设成点中的那一个）/ 现在在哪一层 | 换指针、开窗（视图态；不是命令，不写 Selection） |
| 改名字那一格 → `asset-name.ts` 的 `renameAsset` → `document.asset.setPropertyValues`（`name`） | 定义的 `name` | 一步（和层级窗口改名同一份） |
| 藏起 / 锁定 / 锁定选择 →「选」的 `partFlagCalls` → `document.part.setProperty` | 这一份自己的那一格 | 藏起、锁定选择的时候先从 Selection 里拿掉；一步（和层级窗口行尾的格子同一份）。指针不动：窗口还盯着它 |
| 位置 / 旋转（轴、角度）/ 缩放的一格 → `part.setPlacement` | 这一份现在用的那一块摆放 | 给的那一样换掉，别的不动；写成这一份的覆盖；旋转照给的轴和角度原样存；一步 |
| 做成唯一 → `part.makeUnique` | 这一份摆的定义 | 定义抄一份、这一份改摆新的；一步 |

碰多少东西：排成几节随指着这个定义的东西的个数和它们的部件清单的长度涨；别的各随一份部件。


## 追记 2026-12-07（Claude Fable 5.2）：分离成同级、炸开之后的自动焊接、马后炮上的一句

| 操作 | 走哪条 | 多的一步 |
|---|---|---|
| 分离成同级（右键点在点、边、面上 › 层次编辑；P） | 做成组件的同一条 `selection.createParent`，多给 `dest` = 这一层的主人那一层 | 新的那一份建好之后 `part.setParent` 换主人、世界里不动；这一层的直接部件选区清空，`dest` 那一层选上新的那一份 |
| 炸开，马后炮开了自动焊接 | 炸开的同一条 `selection.explode`，多给 `weld`（米） | `part.explode` 之后：这一层现在选着的图元（炸出来、抄进这一层自己的几何的）交给管这种几何的那一家的 `weldElements`（网格 = `mesh.weldOnto`）：点名的点只并到没点名的点上；整个网格的点过一遍 |
| 马后炮上的一句（并掉了几个点、焊掉了几个点） | 命令说 `merged`（带几个）→ 马后炮模块在落定时、每改一次值之后问来路的 `LastStepEdit.note` → `display.lastStepEdit.note` → 字段条标题后面的小字 | 不多跑命令 |

## 追记 2026-12-07（Claude Opus 5.5）：自动焊接收成一条——炸开、合并进这个都经 `part.explode` 的 `weld`

上一节「炸开，马后炮开了自动焊接」那一行作废：焊接不再在 `selection.explode` 里照「这一层现在选着的图元」认炸出来的东西（合并进这个的几何进的是另一个定义，那个认法接不上；炸开之前就选着点、边、面时也认不出）。

| 操作 | 走哪条 | 多的一步 |
|---|---|---|
| 炸开，马后炮开了自动焊接 | `selection.explode` 带 `weld` → 原样交给 `part.explode` 的 `weld` | 见下面 `part.explode` 一行 |
| 合并进这个（Ctrl+J、右键），马后炮开了自动焊接 | `part.mergeInto` 带 `weld` → 原样交给它里面那一条 `part.explode` | 同上；焊到留下的那一份摆的定义的几何上 |
| `part.explode` 带 `weld` | 每一份：几何抄进主人自己的几何（`duplicateAll`，交回抄进来的行号）之后，那几行的点交给管这种几何的那一家的 `weldElements`（网格 = `mesh.weldOnto`），焊到主人里此刻别的点上 | 一份里面自己的点不互相焊；一份一份照给的先后做，后面的也焊到前面抄进来的上；装进新建子物体的不焊；这种几何没有 `weldElements` = 说 `weldSkipped` |
| 马后炮的样子 | 两项共用 `src/user-space/tools/auto-weld.ts`（「自动焊接」开关 + 「焊接距离」+ 标题后面那一句） | 不多跑命令 |
| 马后炮上那一句读的话 | `APIRegistry.lastComments()`：`runGesture` / `adjustLastGesture` 之后 = 那一串每一条说的（以前只算最后一条：合并进这个后面还跟着换选区的调用，并掉了几个点读不到）；`appendCommand` 照旧 = 那一条说的 | 不多跑命令 |

碰多少东西：每一份焊一次，`mesh.weldOnto` 每次把主人网格的点整个过一遍（同按距离合并），所以随「份数 × 主人网格的点数」涨。


## 追记 2026-12-07（Claude Fable 5.2）：回车 = 确定；给上一步打数（反引号）走的路

UX 表第 101、103 件。给上一步打数不另开一条流程，复用手势那一条，只多一个入口：

1. 手势落定（底座 `endGesture`）：落定成了、这个手势收打数（写了 `typed`）= 把这一下手势连同落定那一刻的光标、锁的轴、打的字、历史里的号、当时在哪一层留着（`kept`）。起新手势、换工具 = 丢。
2. 反引号 → 键表 `lastStep.retype` → 动作的门 → `base.retypeLast()`：历史最上面还是那一步、还在那一层 → 经 APIRegistry 的 `reopenGesture` 把那一步重新变成开着的手势（样子 = 那一步做之前；元婴不留命令、不重跑，手势工单 2026-12-15）→ 底座把留着的那一下装回去（光标冻住、带着 `again`）、马上照它重跑一帧（`rerun()`），画面 = 落定时的样子。
3. 打一个字 / 按 X、Y、Z / 退格：和手势里同一段——退回这一步的开头 → 问工具的 `typed`（或 `frame`，光标是冻住的那一点）→ 跑命令 → 发布一帧。碰多少东西 = 同原来那一下手势的一帧。
4. 回车 / 按下 → 票的 `commit`：换成了新的一步 = 顶替原来那一步（历史条数不变），照常问 `settled`、`lastStepEdit`，马后炮换成新的；重新打开之后什么都没动就确定 = 底座当取消办；跑出来什么都没变 = 原来那一步原样留在最上面（元婴的手势自己重做回来）；打了一样的数 = 照做一遍、换一个新的号（没有东西可比）。Esc / 右键 / 再按一次反引号 → `cancelGesture` = 原来那一步原样回来。
5. 没有手势、马后炮亮着时的回车：交互内核直接叫马后炮模块收起（同点那个勾），不碰文档。F9 = 马后炮模块的 `typeInto`（界面打开第一格的输入框），不碰底座。

## 追记 2026-12-07（修改器工单第 1 刀，Claude Fable 5.2）：存着的 attribute 到读几何的三样派生数据之间多一站 derived attributes

行为和这一刀之前一样；变的是谁读谁。上面 11-29 那张表里「交给显示的三角形和线取元婴的账」「三角形的缓存」两行，表的那一半现在经 derived attributes。

| 步 | 干什么 | 随什么涨 |
|---|---|---|
| derived attributes（`src/derived-data/derived-attributes`，一个定义一份）取元婴的表的账 | 这一刀没有步骤：留着的那一份 = 把读的面拼成一份只读的表（`src/utilities/attribute-tables`），读到的就是存着的；表被写过 = 换一份新拼的 | 这一次写过的东西的个数（拼表不看行数） |
| 它把表的账原样往下传（`tablesTouched`） | 三角形的缓存、吸附对象、交给显示的三角形和线听这一本账（哪张表、哪几列、加删过行没有），各自分「没关系 / 能补 / 得重来」；种类那一格和 property 的账三样照旧直接向元婴取 | 这一次写过的东西的个数 |
| 三样算的时候读 derived attributes 交的表 | 三份做法（`from-mesh.ts`）吃这份表，不再拿读的面自己去读元婴；「只挪点时只补碰到的面」照旧 | 和以前一样 |
| 哪种几何类型用哪份读法 | 总接线在建文档时递（`configureGeometryReading`；产品的表 = `src/app/geometry-readings.ts`），不再写死在 `of-document.ts` 里；没递就来问 = 抛 | 建文档时一次 |

以后（第 2 刀起）：修改器的步骤插在第一行里——有步骤的定义照清单一步一步算，交出去的表是算出来的；下游三样不用改。

## 追记 2026-12-07（修改器工单第 2 刀，Claude Fable 5.2）：修改器——存着的 attribute 到别人看到的 attribute 之间的一串步骤

哪个操作走哪条：

| 操作 | 走的流程 |
|---|---|
| 右键「加对称」「拿掉修改器」；`modifier.add` / `modifier.remove` / `modifier.set` | 命令（经 APIRegistry）→ 修改器系统查参数 → 文件模型 API 写 `modifiers` 这个 property（一步、进撤销）→ 下面「读」那一条 |
| 任何写了带修改器的定义的表的命令（挪点、挤出……） | 命令照旧只写存着的表 → 下面「读」那一条 |

读（一个带修改器的定义，被显示、吸附、拾取问到时）：

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| derived attributes 取账 | 表写过、`modifiers` 或者 `geometry_type` 写过 = 这一份重算；往下游报成每张表整张换了 | 随写过的东西 |
| 把 property 读成一步一步（修改器系统交的「清单从哪来」） | 读 `modifiers.items`，每个条目问登记册这一刻算不算（type 认不认识、号读不读、作用域、几何类型、参数、开着没有）；算的 = 一步 | 随条目数 |
| 照清单跑 | 每一步吃上一步吐的表：修改器交行、来历、自己算的列；别的列有人读到时才照来历抄。每一步的来历合成一层（指回存着的行） | 每一步随整份几何（整串从头算，不补） |
| mirror 这一步 | 点：那个坐标恰好是 0 的共用，别的照一份；边：两头共用的共用；面、角都照一份，圈倒着走；中线上只有一张面用、没标成棱的共用边写成「不画线」 | 随整份几何 |
| 三角形的缓存、吸附对象、交给显示的三角形和线 | 和没有修改器时同一份做法，吃的是算过的表；交出去的行号照来历翻回存着的行号（同一个行号可以出现两次） | 随整份几何（带修改器的定义每次整份重算；「只挪点时只补碰到的面」只对没有修改器的定义成立） |
| 拾取、选 | 点中镜出来的那一半 = 点中存着的那一行；选中一行，两半一起亮 | — |

还随整个模型涨的点：带修改器的定义每写一次表，上面这一整条从头算一遍（照 12-02「物体这一级先照整批设计」）。


## 追记 2026-12-07（修改器工单第 3、4 刀，Claude Fable 5.2）：在修改器算出来的那一半上起手

哪个操作走哪条：

| 操作 | 走的流程 |
|---|---|
| 在 mirror 镜出来的那一半上按住拖：挪、复制、挤出、插入、倒角、环切、橡皮 | 下面「起手」那一条，之后和在存着的那一半上同一条手势流程（每一帧退回记号 → 问工具 → 跑命令 → 发布） |
| 刀、创建、画面在那一半上按下 | 「起手」第 2 步拦下：不起手，提示行说一句 |
| 点、框选在那一半上 | 不经这一条：拾取交的行号本来就是存着的行号 |

起手：

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| 拾取 | 点中的那一次出现不是存着的那一行 = `PickHit.motion` 带着它的位移换算（吸附对象里现成的 12 个数） | 一次拾取 |
| 工具的底座判 | 点中的是这一层自己的、带位移换算的：工具的变体写了 `movedRows` 才问它 `begin` | — |
| 这一下手势里的矩阵 | `ctx.activeMatrix()` = 这一层摆在世界里的矩阵 × 位移换算（`src/systems/to-stored`） | 一次矩阵乘 |
| 工具照常算 | 存着的几何经这个矩阵落在点中的那一半上；吸附、锁轴、取整在真实的位置上；结果经它的逆回到存着的坐标，命令写存着的表 | 和平常的手势一样 |

位移换算怎么来的：修改器交（mirror = 镜出来的行是一个反射）→ derived attributes 把整串的乘起来 → 吸附对象照行号取。带修改器的定义每写一次表，位移换算跟着整份重算（和表一起）。

## 追记 2026-12-08（对称的切开和夹住，Claude Fable 5.2）

做出来的样子 = `ai-docs/20261207-modifier-workorder.md` 第十四节。

| 操作 | 走哪条 |
|---|---|
| 右键「加对称」、物件设置窗口「加对称」 | 一步两条命令（`addModifierCalls`）：`mesh.bisect`（自由建模：切边 → 切面 → 清掉不留的那一侧；碰整份几何）→ `modifier.add`（上一条追记） |
| 任何挪现成的点的命令（挪、转、缩、挤出、插入、倒角、位置调整、焊点落位……），定义的清单里有交了坐标面的修改器 | 命令开引擎（`meshOf`）时问一次「这样东西夹在哪几个面上」（总接线递的 `modifierClipPlanes`：读 `modifiers` 这个 property，只跟清单的长度涨）→ 引擎每一下 `movePoints` 先读被挪的那几个点挪之前的位置、照三条改要挪到的位置、再写（只跟被挪的点数涨）→ 夹住了几下说一句 `pointsClipped` |
| `mesh.transformAll` | 开引擎时明写不夹，照旧 |
| 区域挤出，定义有夹住的面 | 多一步：要挤的面的边里只有一张面走、两头恰好在夹住的面上的不长侧面（只跟要挤的面的边数涨） |

## 追记 2026-12-08（修改器工单第 5 刀「应用」，Claude Opus 5.5）

做出来的样子 = `ai-docs/20261207-modifier-workorder.md` 第十五节。

| 操作 | 走哪条 |
|---|---|
| 物件设置窗口「修改器」那一页一个条目的「应用」；右键「应用修改器」（应用最后一个这一刻算的）；`modifier.apply` | 下面这一条，一步、进撤销 |

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| 修改器系统查 | 条目在、读得懂、这一刻算（关着的、不算的 = 没做）；这种几何类型声明了 `replaceAll` | — |
| 算到这一个 | 存着的表起，照先后跑清单里这一刻算的、从头到这一个为止的那几步（和 derived attributes 同一份「一步」，`runningItems`） | 随整份几何 × 步数 |
| 交给管几何的那一家 | 结果拍成 JSON（`tablesToJson`），叫 `mesh.replaceAll { guid, tables }` | 随整份几何（参数里带整份表） |
| `mesh.replaceAll` | 和存着的逐行对（`tableEdits`）：加列（只认网格的内置列）→ 末尾加行 → 只写不一样的格子 → 删行；一条元婴的命令里写完，网格的规矩写完之后查一次 | 随整份几何 |
| 拿掉条目 | 文件模型 API 删掉算过的那几个条目；关着的、不算的留着 | 随条目数 |
| 之后 | `modifiers`、表都写过 → derived attributes 重算；应用前看到的 = 应用后存着的，看到的不变 | 同「读」那一条 |

## 追记 2026-12-08（修改器工单第 6 刀，Claude Fable 5.2）：细分；两份表不一样时读的人分成两拨

清单里有「有新造的行」的步骤（细分 `subdivision`）的定义，derived attributes 交的两份表不再是同一个对象。没有这种步骤的定义（没有修改器、只有 mirror）和以前一样，只切一次三角形。

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| derived attributes 照清单跑 | 走到头一个「有新造的行」的步骤之前的结果 = 回得到存着的那一份；清单走完 = 最后那一份。细分那一步：小库 `src/utilities/subdivision` 的 Catmull–Clark 分 `levels` 级，修改器系统照来历带别的列（照抄 / 按权重混 / 凭空填默认值，`src/systems/modifiers/carry.ts`，一列到有人读才算） | 随整份几何 × 4 的级数次方 |
| 三角形的缓存 | 两个缓存各切一份：照最后那一份的（细的）、照回得到存着的那一份的（粗的） | 细的随细分之后的面数，粗的随存着的（镜过的）面数 |
| 吸附对象 | 读粗的那一份和它的三角形：点得中、吸得到的是粗笼子 | 随粗的那一份 |
| 交给显示的三角形和线 | 做法叫两次：三角形和材质的分段取细的那一次的，线和点取粗的那一次的；行号各照自己那一份的来历翻回存着的行号（细的每个三角形都回得到存着的那张面） | 两份都过一遍 |
| 选中的标记、几何的外框 | 不变：照行号找格子（选一张面 = 它分出来的那一片一起亮） | 同以前 |

换先后 `modifier.move`：文件模型 API 删掉那个条目、再插到给的条目前面（不给 = 最后），一步；`modifiers` 写过 → derived attributes 重算。加修改器 `modifier.add`：每一行都回得到存着的行的那一种排到头一个「有新造的行」的前面，别的排最后。

## 追记 2026-12-09（修改器和对称的收尾，试行，Claude Opus 5.5）

做出来的样子 = `ai-docs/20261207-modifier-workorder.md` 第十七节。

| 操作 | 走哪条 |
|---|---|
| 任何新长出点的自由建模命令（创建、画面、刀、复制、拷贝过来……），定义的清单里有交了坐标面又说了留哪一侧的修改器（mirror 的 `keep`） | 命令照常跑完 → 命令收尾（`def` 包的那一层，在说夹住了几下之前）读这条命令新长出来的点（`book.born`，只跟新长的点数涨）→ 严格在不留那一侧的连成块（只跟这几块连着的面、边涨）→ 整块在那一侧 = 点反号（这一下不夹）、面翻过来；跨着面 = `bisectPlane` 清掉那一侧（碰整份几何，只在有跨着的时候）→ 说一句 `bornKeptSide` |
| 挤出各自的面，定义有夹住的面 | 多一步：每张面上两头都在夹住的面上的边不长侧面，删掉原来的面之后成了空线的那条边和没人用的点删掉（只跟要挤的面的边数涨） |
| 物件设置窗口改对称的轴、留哪一半、从关着打开 | 一步两条：`mesh.bisect`（清掉不留的那一半）→ `modifier.set`（`setModifierCalls`） |
| 刀的一下按下（刀点） | 拾取 → 底座交这一处画在世界里用的矩阵（`occurrenceMatrix`：这一层的矩阵，算出来的那一半乘过位移换算）→ 刀点换回存着的坐标；两个刀点矩阵不一样 = 两头各在自己的矩阵里走面、在同一条边上接上 |
| 拖一个点、吸附开着 | 吸附多一个目标：镜像面（总接线递的 `snapPlanes`，读 `modifiers`）——点、线都没吸到时，光标射线打到镜像面、落在这一层几何的外框里（只跟这一层的点数涨），和打到的面比谁近 |

## 追记 2026-12-09（Claude Opus 5.5）：接线的一摊——回到文件的样子、图库里的作品的锁、加密、开机回到上次那一份、还原出厂、卡片的缩略图

都是文档的生命周期（`src/systems/document-lifecycle/document-lifecycle.ts`）现成的几条路上多几步；同步库那一侧的口在 `src/app/library.ts` 的 `deps`，口令在 `src/app/passwords.ts`。

| 动作 | 走哪 | 碰多少 |
|---|---|---|
| 回到文件的样子（☰ 在锁那一项下面） | `act("doc.revert")` → 文档的口 → API 的 doc 模块 → 生命周期 `revert`：问人（回 / 先导出一份副本再回 / 取消）→ 硬盘上的文件 = 句柄 `getFile` 重读 → `openBytes(… keepLock)`；图库里的 = `openLibraryBytes`（同步库在本机的那一份） | 整份读一遍（和打开一样） |
| 「接着改」图库里的作品 | 生命周期 `unlock`：家在图库里 → `deps.locks.unlock` = 同步库 `files.unlock`（这台设备、一天） | O(1) |
| 「存一版再改」「存一版」 | `doc.unlockWithVersion` / `doc.saveVersion` → `deps.locks` → 图库包 `saveVersionThenUnlock` / `saveVersion`（同夹复制一份、生来锁着；开着的那一份先经 `VerbDoc.flush` = `libraryFlush` 落本机） | 整份复制一次 |
| 锁着没有 | `edit-lock.ts`：家在图库里 = 同步库 `lockByDefault ∧ !unlockOf(身份)`；解锁变了（过期）= 同步库 `watchUnlocks` → 生命周期 bump | O(1) |
| 加密保护 / 解除加密 | `doc.encrypt` / `doc.decrypt` → 生命周期：图库里的 = 先落本机、`deps.crypt.encrypt`（同步库：先本机后云端）；硬盘上的文件、还没有家的 = `sealed` 打上、算改过，下次存的时候整份写成容器 | 图库里的整份重包一次 |
| 存、下载、导出、崩溃影子的那一帧（加密的） | 字节排好之后经 `d.seal.pack`（手上的口令）包成容器；图库里的一份交明文、同步库自己包（手上没口令 = 同步库拒写） | 整份包一次 |
| 打开一个加密的容器 | `openBytes` 开头 `seal.isContainer` → `seal.open`（手上的口令不对就问人）→ 明文照平常读 | 整份解一次 |
| 开着的换家 | 家的 `onHome` → `deps.remember`（本机键值 `last-open`：图库里的身份，别的 = null） | O(1) |
| 开机回到上次那一份 | `library.ts` 挂上图库 → 试记着的口令 → `reopenLast(身份)`：开着的是一笔没动的新文档才开（不问口令） | 整份读一遍 |
| 还原出厂（☰「开发者」） | 页面的口（`InteractionKernelDeps.pageMenu`）→ `src/app/reset-to-factory.ts`：说明 → 逐字确认 → 放掉同步库 → `wipeAppNamespace` → 删自家四个库 → 本机键值 → 自家的 SW 和缓存 → 带标记刷新；开机第一件事再删一遍 | 和这台设备上的数据一样多 |
| 图库卡片的缩略图 | 图库包的缩略图缓存没有 → `policy.thumbs.fetch`：本机有 = 整份 Blob；纯云端 = 从头拉不超过 4 MB → `packageThumbnailOf`（只读 zip 的目录、清单、那一张图） | 本机：读目录 + 一张图；纯云端：最多 4 MB |

## 追记 2026-12-09（绘制工单第 4 刀，Claude Fable 5.2）：新程序的显示多一条「图」的路

新程序里一份几何从文档到屏幕（⑦ 渲染在新的线上的样子：派生数据 → 显示入口 → 渲染引擎来拉），这一刀多了带图的那一半：

```
定义的 property image_mapping ─┐
角上的 UV 列（derived attributes 最后那一份）─┤→ 交给显示的三角形和线（DisplayGeometry：imageMapping 每一行 + uvs 每一列）
                               │→ 显示入口 geometry()：UV 列挂成三角形的属性 "uv:" + 列名，行原样交 → 渲染引擎上传（名字是 color 的那一行）
图的字节（画的包装，ora）──→ 绘制系统 openPaintImagePixels：pixels(图) / 一本账 ──→ 显示入口 texture() / SceneDelta.textures → 渲染引擎换贴图
```

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 读 `image_mapping`、带 UV 列 | 定义的 property 或者角那张表的任何一列被写过 = 这份几何的显示整份重算（和几何变了同一条路） | 随这个定义的三角形数 |
| 显示入口交几何 | 带图的几何多包一层（UV 的数组不抄） | 随行数 |
| 一张图的像素 | 显示问到才叫收着的画摊开（异步）；摊开好了、文档里写过这张图 = 记进账，渲染引擎整张重拿 | 随这张图的像素数（整张；只重拿改到的那一块等第 7、8 刀） |
| 渲染引擎上传 | 每个三角形看一遍三个顶点的 UV 有没有 NaN；每画一个槽的面之前把这份几何的贴图换进面材质 | 随三角形数；随槽数 |

还随整份涨的点：一张图每次整张重拿；`Painting.picture()` 每次把整层抄一份（过渡的做法，第 11 刀换成内核的合成）。

## 追记 2026-12-09（绘制工单第 5 刀，Claude Fable 5.2）：新程序多一条「铺」的路

做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第九节。现在只有命令，没有界面入口（第 11 刀由绘制系统照名字叫）。

| 操作 | 走哪条 | 亚种参数 |
|---|---|---|
| `auto_uv.unwrap_pack` | 命令（经 APIRegistry）→ auto uv 读定义的 property `uv_policy` 里这个 UV map 的条目 → 给了的方法和密度写进条目 → 照名字叫 `uv.unwrap_pack`（参数明写）（2026-12-13 绘制工单第 26 刀：读政策的这一段从 UV 系统搬来） | `faces`（不给 = 没有位置的面全部）；`method`、`texel_density`（给了 = 照做并写进条目，条目新建时 `pack.margin` 明写成 1；不给 = 照条目里记着的；没有条目、`manual` = 不做、说一句） |
| `auto_uv.pack` | 命令 → auto uv 读条目 → 照名字叫 `uv.pack`（方法、margin 照条目） | `faces`（不给 = 有位置的面全部 = 全部重排压紧，从空的 atlas 排；没点名的钉住） |
| `auto_uv.receive` | 命令 → auto uv 读条目 → 点名的面里有位置的那几张（问小库 place-on-canvas）→ 照名字叫 `uv.pack` 点名它们（2026-12-13 绘制工单第 29 刀） | `faces`（必填：从别的定义搬来的；没有位置的不铺、交回在 `left`） |
| `paint.repack` | 命令 → 绘制系统 `remapBefore` → `auto_uv.pack` 不点名 → `remapTexels`（整格平移、逐字节）→ 照「每一格归谁」的宽高 `document.asset.edit_blob` 把每张图裁小（2026-12-13 绘制工单第 29 刀；物件设置窗口「绘制」页的「重排」） | 只有 `asset`、`uv_map` |
| `uv.unwrap_pack` | 命令 → UV 系统读存着的表 → 摊平 → 小库找空地 → 文件模型 API 写角上的那一列（2026-12-12 绘制工单第 15 刀取代 `uv.layout` 的 keep；第 26 刀起不读 `uv_policy`） | `faces`（不给 = 没有位置的面全部）；`method`、`texel_density`、`margin` 必填 |
| `uv.unwrap` | 同一条路，只走到摊平：写 chart 的形状，不找空地（叠在 atlas 的左上角） | `faces`；`method`、`texel_density` 必填 |
| `uv.pack` | 命令 → UV 系统读这一列 → 点名的 chart 交给小库找空地（只平移整数个 texel）→ 文件模型 API 写挪了的角（取代 `uv.layout` 的 move） | `faces`（不给 = 有位置的面全部；没点名的钉住）；`method`（chart 是什么）、`margin` 必填 |
| `uv.snap` | 命令 → UV 系统读这一列 → 取整 → 文件模型 API 写动了的角 | `faces`（不给 = 有位置的面全部） |

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| 读 | 这个定义每张活着的面的一圈角、这一列现在的值（哪些面有位置：问小库 `place-on-canvas`，绘制工单第 8 刀） | 随这个定义的角的个数（整份） |
| 密度 | 没给时：每张有位置的面算自己的密度，取中位数 | 随有位置的面数 |
| 摊平 | 每张要铺的面投到自己的平面上，最长的边横着 | 随要铺的面的角的个数 |
| 找空地（小库 `uv-packing`） | 占着的面把轮廓线顶上去，要铺的照高矮排好一块一块放；照六个宽度各铺一遍留最好的 | 要铺的面数 × 轮廓线的段数 × 6；keep 时另加占着的面数 |
| 写 | 一条 `document.asset.setAttributeValues`：铺的那些面的角 | 随铺的面的角的个数 |

还随整份涨的点：每叫一次都把这个定义的面整份读一遍（人按一下的事）。第 11 刀里一笔碰到没有位置的面时叫它，是每一笔一次、不是每帧一次。

**追记 2026-12-10（绘制工单第 8 刀，Claude Fable 5.2）：「没有位置」只有一处读法。** 一张面在一列 UV 上有没有位置 = 小库 `src/utilities/place-on-canvas` 的 `ringHasPlace`（有角是 NaN、或者围着的面积不到 `NO_AREA` = 没有位置）。三条流程各有一步问它，都是原来就有的那一步里多问一句，随面的角的个数：`uv.layout` / `uv.snap` 的「读」；「每一格归谁」从头算时每张面取多边形；交给显示的三角形和线带 UV 列时（没有位置的面的每个顶点交 NaN，渲染引擎照旧只认 NaN）。元婴加列、加行没给值的格照这一列声明的「凭空」填（写了 `grown: "nan"` = NaN）。

## 追记 2026-12-09（绘制工单第 6 刀，Claude Fable 5.2）：两条读的路——每一格归谁、最后那一份上的落点

做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第十一节。现在没有人读（第 11 刀的绘制系统、第 17 刀的画笔工具读）。

| 问法 | 走哪条 | 亚种参数 |
|---|---|---|
| `texelOwnersOf(文档).of(定义, 列名)` | 派生数据「每一格归谁」：留着的那一份干净 = 直接交；只挪过点 = 补；别的 = 从头算 | 列名（一个定义的一列一份） |
| `finalSurfaceHit(文档, 定义, 射线)` | derived query：读照最后那一份切的三角形的缓存，每个三角形求一次交，留最近的；再读 derived attributes 的来历翻出存着的面 | — |

| 步骤 | 干什么 | 碰多少东西 |
|---|---|---|
| 每一格归谁 · 从头算 | 每张面的一圈角在这一列上围出一块多边形（一样的并成一块）；每块过一遍它的外框里的格，定归谁 | 随这个定义最后那一份的角的个数 + 画布上占着的面积（整份） |
| 每一格归谁 · 补 | 换手里的三角形和这一列，格子不动 | 不随大小 |
| 每一格归谁 · 问一格的取样点、一点的空间位置 | 这一块多边形的边 / 这一张面的三角形过一遍 | 随这一张面的角的个数 |
| 落点 | 最后那一份的三角形全过一遍 | 随这个定义最后那一份的三角形数（整份；每问一次） |

还随整份涨的点：落点每问一次过一遍全部三角形——画的时候每个采样点问一次，是每帧的事（内核架构提案第七½节第 2 条报过，加不加三角形的索引等 user 定）。「每一格归谁」改了 UV、长了面之后从头算一次，是人按一下的事。

## 追记 2026-12-10（画风工单第 2 刀，Claude Opus 5.5）：画风 = 视图里八条轴的值，引擎只收轴的值

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 视图 | 工作台的视图里 `look@编辑器场景` 那一格（`src/user-space/workbench/keys.ts` 的 `LOOK`）；读文件时 `src/look/check.ts` 查 | 一份值 |
| 总接线画一帧 | `src/app/boot.ts` 的 `draw` 先 `renderer.setLook(视图里那一格)`；那一格变了 = 重画 | 不算东西 |
| 引擎收值 | `render3.ts setLook`：同一个对象 = 不做；值一样（JSON 比）= 不重翻；不一样 = `compileLook` 翻成旋钮（`Recipe`）、记下画不出来的几样、换一份就重穿衣服 | 换画风那一下：一份值的大小 + 重穿衣服（随摆放数） |
| 这一帧 | XR = 引擎自己的那一份（`ENGINE_PLAIN_LOOK`）；拍缩略图照画风（2026-12-10 起；走屏幕那条路的画风按 `captureRgba` 的 `dpr` 小一号画、每格原样放大）；别的照收进来的旋钮排 pass（`recipePasses`）、递交常驻表（`residentsOf`）。叠加层的量尺 `OverlayCtx` 带 `look`（轴的值）和 `lookKey`（缓存键），画风那一层（`src/look/aux.ts`、`points.ts`）照轴推颜色 | 同以前的「风格」亚种 |

以前的「⑦ 亚种「风格」」（引擎里按画风名字查 `minccino/preset/` 那张表、屏幕另选）以这一节为准：表搬到用户态的入口树（`src/look/tree.ts`），屏幕并进像素、屏幕两条轴。


## 追记 2026-12-10（画风工单第 3 刀，Claude Opus 5.5）：视图设置那扇窗、X 光、选中色

三条路，都不另开共用流程，接在现成的路上：

| 步 | 干什么 | 碰多少东西 |
|---|---|---|
| 换画风（点一片叶子 / 我存的一份 / 改像素、屏幕） | 适配器 `src/user-space/ui-adapter/view-settings.ts` 交回 `act` / `set` → 交互内核转给 `src/user-space/interaction/view-settings.ts` → 写视图的 `look@编辑器场景`（整份换、或者只换 `pixel` / `screen` 那一条轴，别的格原样带着）→ 之后照第 2 刀那一节：总接线看到 `look@…` 变了 = 要重画，`setLook` 翻旋钮 | 一份画风的值；重穿衣服随摆放数 |
| 窗里「没照着画的」那一句 | 交互内核算 `display.viewSettings` 时叫 `src/look/check.ts` 的 `lookGaps`（引擎的纯函数 `lookGapsOf` = `compileLook` 的 `gaps`），和引擎 `setLook` 之后 `lookGaps()` 是同一份话 | 每算一次 display 翻一次值（只在窗开着时） |
| X 光 | 右上角的钮 / Alt+Z = 动作 `view.xray` → 写视图的 `xray@编辑器场景` → 总接线看到变了 = set 进选中的标记的参数 `xray` → 选中的标记重算：开着 = 画着的每一份摆放各一条不带行号的 `edgeHidden` 标记（和有没有选区无关）→ 引擎照这个标记把被挡住的那段淡淡地再画一遍。拾取没跟着透过去 | 开关那一下：走一遍整个场景画着的行（同选中的标记重算的量级）；开着时每次重算都多走这一遍 |
| 选中色 | 窗里那一格是真的用户配置字段：`set("display", "selection_color", id)` → 配置（住本机，改了就写本机那一家）→ 总接线的同步点看到配置变了 = 要重画，`draw` 照 id 查 `src/look/choices.ts` 的那一套、翻成数，拿画风的函数（`uxLookOf`，一组画风 / 选中色 / X 光只算一次）；选中的边、点、面的颜色都从它来；画风标了 `keep` 的在函数里不换。引擎没有选中色的口（接口工单第 5 刀） | 换那一下重建选中那几行的材质 |
| 涂的选中的面、外面变淡（接口工单第 6 刀，2026-12-16；引擎的标记没了，上面别处写面的标记、`faceDim` / `edgeDim` 的是之前的样子） | 选中的标记（`marks` 的面、`outside`）→ `editOverlayAux` / `outsideAux` 交词 → 画风的函数答颜色、涂多浓、洞盖不盖 → `translateUx` 翻成 `OverlayPlacementFaces`、`OverlayPlacementEdges`（`content`）→ `placement-overlay.ts`：共用内容的几何（点名的 = 自己的索引），露不露问面的平面那张图，画在面之后、网格和线之前（变淡的线在内容的线之后） | 选中的面的三角形；外面的摆放数 |
| 选中的面画成边（画风的线发光 = 函数答一圈边，现在只有 Tron） | 选中的标记 → `editOverlayAux` 交「这几行的面」→ 画风的函数答 `outline` → 照一份摆放画的边（`aroundFaces`），引擎照几何交的 `faceEdges` 找是哪几条边（接口工单第 5 刀） | 选中的面的边数 |
| X 光下被挡住的点（2026-12-28，Claude Code，v0.24.2） | 编辑辅助的表说「编辑叠加层、点线面的选区」这两族跟 X 光 → 画风的函数对线和点都答 `faint`（线 0.35、点 0.7）→ `translateUx` 翻成 `occludedAlpha` → `placement-overlay.ts` 同一份点几何再挂一个节点，深度大于才画、半透明；选中的点从「全部点」的那一遍里踢掉，不叠着画 | 正在编辑的那一层的点数；有选中的点时重建一份索引 |
| X 光下的拾取（2026-12-10 接上） | 工具的底座调 `pickAt` / `pickArea` 时带 `xray`（总装交互递的口，读视图的 `xray@编辑器场景`）；按 L 选连着的一块同样带上。开着 = 拾取不判遮挡 | 同拾取 |

## 追记 2026-12-10（绘制工单第 11 刀，Claude Fable 5.2）：新程序多两条「画」的路

> 2026-12-10 晚补：这两条命令问「每一格归谁」、读最后那一份的表面 = 从命令的上下文的 `derivedData` 拿这份文档的派生数据（`src/systems/api/registry.ts`）；别的系统层的命令要读派生数据走同一处。

做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第十七节。现在只有命令（脚本、测试叫），没有界面入口（画笔工具是第 16、17 刀）。

| 操作 | 走哪条流程 | 亚种参数 |
|---|---|---|
| `paint.addImage` | 命令（经 APIRegistry）→ 绘制系统 → 文件模型 API 加列 → `auto_uv.unwrap_pack`（上面「铺」的那条路，整份）→ 问「每一格归谁」要这一列占着的范围 → 文件模型 API 加图、`document.asset.createBlob`（画的包装新建一张空白的画）、写 `image_mapping` | `uv`（照哪一列；不给 = 已有的头一列 / 新建）；`method`、`density`（原样递给 `uv.layout`） |
| `paint.stroke` | 命令 → 绘制系统：读 `image_mapping` 的那一行 →（笔尖碰到没有位置的面；图层锁着不透明度 = 不铺、说一句，橡皮除外）`auto_uv.unwrap_pack` 点名：这些 face 要位置 →（要的话）`document.asset.editBlob` 画布长大、清新面落到的格 → 「每一格归谁」+ 小库 `tip-coverage` → `document.asset.editBlob` 落层 → 画的包装 → 画画内核的档口 | `brush.erase`（橡皮）、`brush.pixel`（像素笔）、`brush.accumulate`（max / over） |
| `paint.fill`（2026-12-15，第 65 刀；2026-12-17 绘制返工工单第 26 刀换了后半段；油漆桶，点一下就落定） | 命令 → 绘制系统 →（有没有位置的面；图层锁着不透明度 = 不铺、说一句；清空 = 不铺）`auto_uv.unwrap_pack` 点名、清新面落到的格、画布长大（和 `paint.stroke` 同一份 `layFaces`、`growToUvMap`）→「每一格归谁」里这几张 face 是哪几块 → `document.asset.edit_blob` 的 `fill`（`buffers`：区号图原样递，点名的块号一块一个数）→ 画的底座转给画画的 `fillByRegions`。不开一笔、不经伪图层、不用显卡 | `faces`（哪一片由工具挑：`ToolCtx.faceRegion`）；`erase` = 清空；碰多少 = 这几块的外框（一个或者两个矩形），临时的内存只有一个图块；留下来的 = 变了的图块的旧样子。马后炮改一格 = 撤掉这一步、换参数重做 |
| `paint.hue_saturation`、`paint.color_balance`、`paint.curves`、`paint.gradient_map`（2026-12-15，第 63、76 刀；图层行「…」里的调色弹窗） | 弹窗改一格 = 回到记号（退掉上一组值写的图块）→ 命令 → 绘制系统找到这一层、查范围 → `document.asset.edit_blob` 的 `filter`（纯 JSON，几个数、几个点，没有 `buffers`）→ 画的底座：转给画画的装配根的滤镜档口（2026-12-17，绘制返工工单第 20 刀），它逐个图块算、空白的 texel 不碰、变了的图块才写 | 哪个滤镜、它的参数；碰多少 = 这一层有的图块全过一遍（随这一层的面积，整份，改一格一次）；留下来的 = 变了的图块的旧样子 |
| `paint.split_layer_by_color`（2026-12-15，第 64 刀；图层行「…」里的「按颜色拆开…」弹窗） | 弹窗改一格 = 回到记号 → 换了「拆几个」：读法 `paintLayerColors`（画的包装把不是空白的 texel 挨着排 → 内核 `clusterColors` 取样挑颜色 → 每个 texel 数一遍归哪一种；同一个数只算一次）→ 起名 → 命令 → `document.asset.edit_blob` 的 `layer_split`（纯 JSON：颜色和名字）→ 画的包装：开着的一笔先落层，逐个图块 `partitionByNearest`，一个令牌里图层树 `explodeLeaf` 换成几个空的图层、写有 texel 的图块 | 哪几种颜色、各叫什么；碰多少 = 这一层有的图块全过一遍（随这一层的面积，改一格一次）；留下来的 = 原来那一层的图块和新图层的图块 |
| 显示重拿这张图 | 元婴的账（这张图的字节写过）→ 绘制系统的图的像素的读法 → 画的包装 `picture()`（内核合成、读回变了的矩形）→ 显示入口 `texture()` → 渲染引擎只重传那一块 | 撤销、重做、画布长大 = 整张 |

`paint.stroke` 每一步碰多少东西：

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 找笔尖碰到的面 | 最后那一份的每张面先比外框，近的再对每个三角形 × 每颗笔尖算最近的一点 | 面的外框 = 随这个定义最后那一份的面数（整份）；细算 = 笔尖附近的三角形 × 笔尖颗数 |
| 铺没有位置的面 | `auto_uv.unwrap_pack` 点名（它下面叫 `uv.unwrap_pack`） | 随这个定义的角的个数（整份；只在碰到没有位置的面的那一笔发生） |
| 每一格归谁 | 派生数据：只重算变了的那几块的外框里的格（2026-12-16 绘制返工工单第 12 刀；以前这一列被写过就从头算） | 没铺 = 不重算；铺了 = 新铺的那几张面的面积；画布撑大 = 表拷一次 |
| 取格、算吃多少 | 每颗笔尖 × 它碰到的三角形在画布上的方框，裁到这张面自己的多边形、并起来，每块多边形扫一遍；小库算每一格对每颗笔尖 | 笔尖附近的格 × 笔尖颗数（只随这一笔） |
| 交给画的包装（一笔的一段） | 只取总数比开着的一笔已经攒的大的 texel，一条 `document.asset.edit_blob`：`edit` = 纯 JSON（图层、颜色、橡皮、哪支笔），`buffers` = `texels`（`Int32Array`，(x, y) 两个一行）+ `coverage`（`Float32Array`）。不分块、不摊成矩形。手势记参数时两个数组各整块抄一次；画的包装查范围和并进开着的一笔是同一个循环（2026-12-15，绘制工单第 82 刀） | 涨了的 texel 数（只随这一笔） |
| 落层 | 这一步收口、换了笔时：开着的一笔落进图层，内核只换这张薄层盖到的小块 | 这一笔碰到的小块（只随这一笔） |
| 显示重拿 | 内核合成（只重画变了的格），读回变了的矩形，渲染引擎重传这一块 | 变了的矩形（只随这一笔） |

还随整份涨的点：找笔尖碰到的面时把面的外框全过一遍（和落点同一件账：三角形的索引记了账、没加）；碰到没有位置的面的那一笔整份铺一次、「每一格归谁」从头算一次；撤销、重做之后显示整张重拿。上面第 4 刀那一条追记里写的「`Painting.picture()` 每次把整层抄一份」「一张图每次整张重拿」这一刀改掉了。

## 追记 2026-12-10（绘制工单第 14 刀，Claude Fable 5.2）：浏览器里一张图交给显示的路换成共用显卡画面

做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第十八节。上面「绘制工单第 4 刀」「第 11 刀」两节里「一张图的像素」「渲染引擎上传」那两步，浏览器里换成下面这一条；Node 里照旧。

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 画一笔（`paint.stroke`） | 落层在渲染引擎的那块显卡画面上做（画画内核建在上面）；这张图记进图的读法的账 | 随这一笔碰到的格 |
| 渲染引擎取账、问这张图 | 显示入口原样转手；图的读法问画的包装的 `pictureOnGraphics()`：有没合成的那一块 = 现在合成（内核只重合成变了的块），交合成好的那张图在显卡上的贴图 | 随变了的块；不读回 |
| 渲染引擎收下 | 让自己的贴图壳指向那一张；不上传。问完把自己记着的显卡状态作废 | 常数 |
| 画一帧 | 带图的面取样那一张（每一格的正中） | 随屏幕上的像素 |

还随整份涨的点：撤销、重做、画布长大 = 内核整张重新合成（不读回、不上传）。

## 追记 2026-12-13（Claude Fable 5.2）：face 到了另一个定义之后，画跟过去（绘制工单第 30 刀）

做出来的样子 = `ai-docs/20261209-paint-workorder.md` 第三十四节。合并进这个、炸开、做成组件、分离成同级、带 dest 的多来一份，几何那一步之后多一段；这一段只有一条共用的流程，五个入口都走它。

| 哪个操作 | 统筹的命令 | 几何那一步 | 之后 |
|---|---|---|---|
| 合并进这个 | `part.join` → `part.explode` | `duplicateAll`（网格 = `mesh.duplicate_all`） | 照声明逐家叫，`moved` = false；然后才焊 |
| 炸开 | `selection.explode` → `part.explode` | 同上（主人放不下 = 抄进新建的子物体） | 同上 |
| 做成组件、分离成同级 | `selection.create_parent` | `separateElements`（网格 = `mesh.separate`） | 照声明逐家叫，`moved` = true |
| 多来一份到另一层 | `selection.duplicate` 带 `dest_path` | `duplicateElements` 带 `dest` | 照声明逐家叫，`moved` = false |

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 统筹的系统照声明叫（`src/systems/api/faces-arrived.ts`） | 问 API 的登记处有哪几家声明了；每家一条命令，参数 = 从哪个定义、到哪个定义、到了之后的 face 的行号、原来那边还在不在、`arrival_options` 里给这一家的那一份 | 随声明的家数（现在两家） |
| `modifier.faces_arrived` | `options.new_modifiers` 给了 = `modifier.copy_all`；没给 = 不做 | 随修改器的条数 |
| `paint.faces_arrived`：配 image | 两边的 `image_mapping` 照语义的名字配；目的没有的新建一张 image、写一行 | 随语义的个数 |
| 每个 UV map：`remapBefore` → `auto_uv.receive` → `remapTexels` 带 `from` | 到来的 chart 整格平移到空地上（这边没有政策 = 把那边的条目抄来）；归它们的 texel 从源 image 逐字节抄，图层照名字配 | 随 dest 这个 UV map 的画布（「每一格归谁」过一遍整张）；抄的 texel 随到来的 face |
| `moved`：原来那个定义 `paint.repack` | 全部 chart 从空的 atlas 重排、画照整格平移跟着、画布裁小 | 随原来那个定义的画布 |

还随整份涨的点：每到一次都过一遍 dest 的「每一格归谁」（炸开几份 = 几遍）。没量。

## 追记 2026-12-16（接口工单第 8–11 刀，Claude Opus 5.5）：把手、点线面怎么到屏上

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 交词 | 交互外围、`editOverlayAux`、外框各交 `UxItem`；编辑辅助的表 `draws(词)` 筛掉这一刻不画的 | 随标记的项数 |
| 画风的函数答 | `translateUx` 每一项问一次 `answer`：档（人选的，或者「自动」= 把手占几格 / 屏多少格）→ `pass`；只有深浅的屏又选了「像素化并量化」= 靠形状那一套 | 随项数 |
| 跟内容一起（`with_content`） | 画进小图，过描边、量化 | 随那几项的几何 |
| 量化之后（`after_quantize`） | 描边那一遍之后画进同一张小图；单色的面板、或者有照底下深浅挑颜色的 = 先把小图拷一份；要镶边的先单独画一张小图、镶好再盖上 | 拷贝、镶边随小图的格数 |
| 屏幕之后（`after_screen`） | 有才画：照画布分辨率多画一遍面的平面，放大时把它的深度写回画布，再在屏的矩形里画这一层 | 面的平面随整份几何 |
| 闪 | 小的只有深浅的屏上选中的：总接线照 `blinks(词)` 定，只在翻的那一下多画一帧（0.7 秒、0.2 秒轮着） | 一秒多画两三帧 |

## 追记 2026-12-16（texel 的映射第 1 刀，Claude Opus 5.5）：取哪个 texel 只有一处算法

定义 = `ai-docs/20261216-render-correctness-and-precision.md` 第四节丙。

```
角上的 UV 列（64 位小数，最后那一份）─→ 小库 texel-range：每个三角形占着的 texel 的范围（四个整数）
   ├→ 交给显示的三角形和线（uvTexels）→ 显示入口（属性 "texels:" + 列名）→ 渲染引擎 aTexels → faceTexel()：floor(uv) 夹在范围里
   └→ 绘制系统 texelInTriangle：像素笔（tips-on-surface.ts 的 landingsOf）、吸管（surfaceTexelAt）
```

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 交给显示的三角形和线带 UV 列 | 每个三角形多算四个整数，三个顶点写一样的 | 随这个定义的三角形数（和带 UV 列同一趟） |
| 渲染引擎上传 | 不再自己算 uv 的范围，四个整数原样传 | 随三角形数 |
| 像素笔、吸管取格 | 现算落点那一个三角形的范围 | 一个三角形 |
| 「每一格归谁」从头算 | 够得着一格的判法换成重叠的面积大于零（第 2 刀）；步骤没变 | 同以前 |

第 6、7、8 刀（2026-12-16，Claude Opus 5.5）改的步骤：

| 步 | 干什么 | 碰多少 |
|---|---|---|
| 像素笔的一段笔尖（`coverTips`） | 每颗找落点（最近的三角形）→ 那一格一定吃满；比 1 格大的再照落点那里一个 texel 的实际长度换半径，重新找碰到的面、照球算 | 笔尖数 × 碰到的面的三角形；换了半径的多过一遍全部面的外框 |
| 「每一格归谁」从头算 | 先照来历把小面归到存着的面（一块），再逐张小面过它外框里的格；`samples` 头一次问到一块时把这一块的小面分成几份 | 同以前；分份随这一块的小面的边数 |
| `paint.pack_remap`、`paint.repack`、`paint.faces_arrived` | `uv.pack` 交回每张面平移几格（`shifts`）→ auto uv 转手 → `remapTexels` 照它抄，不比两份 uv | 少了逐个角比的那一趟 |

## 追记 2026-12-16（绘制返工工单第 12、14、15 刀，Claude Opus 5.5）：铺新面、撑画布、下第一笔

上面几节讲「每一格归谁」从头算、`samples` 分份、搬 texel 过整张画布的几行，以这一节为准。

| 步骤 | 干什么 | 随什么涨 |
|---|---|---|
| 每一格归谁 · 补 | 每张小面的新多边形和手上的比；变了的块新旧两个外框里的格重算，还有谁够得着问粗格子的索引（64 格一桶） | 每个角比一次（整份，只比数）+ 变了的块的面积 |
| 每一格归谁 · 范围变了 | 表换一张，拷一次 | 画布的面积 |
| 每一格归谁 · 从头算 | 头一次问、面的行数变了、来历变了、要重算的格比整张还多 | 画布上占着的面积 |
| 搬 texel | `remapBefore` 只拷点了名的几块；`remapTexels` 一块一块过它外框里的格；只清不搬 = 不交整张画布的区号 | 点了名的块的面积；真的要搬时另加画布的面积（内核要的区号） |
| 进绘制模式、换 paint target | 交互外围 `paint-ahead.ts` → `prepareToPaint` → 笔迹缓冲 `prepare`：编程序、开一对和画布一样大的图；模型上有还没位置的面才再问一次「每一格归谁」（第 17 刀，第 22 刀收窄；手上没有才从头算，替财政部暂放） | 画布的面积，一次 |
| 一笔当中画布长大 | 换一对大的图，画过的那一块在显卡上照搬，接着攒 | 画布的面积，不随笔尖的个数 |

显卡画面：渲染引擎交 `{ gl, generation() }` → 总接线递 → 画的底座（`painting-graphics.ts`）、绘制的底座（`stroke-coverage-graphics.ts`）。

## 追记 2026-12-28（Claude Code）：同一个定义里 face 换了，画跟上；删除一个 UV map

起因 = user 12-28 报的「突然白一块，有时候白了之后填色也填不了」。和「face 到了另一个定义」（`src/systems/api/faces-arrived.ts`）是一对：那边 = 换了定义，这边 = 还在同一个定义里。
要成立的一句话（每张面一块 chart 的 UV map）：一张面的 uv 是一块不折起来的 chart，一格 texel 只归一张面。

| 哪个操作 | 走哪条 | 亚种参数 |
|---|---|---|
| 自由建模每条改 face 的命令（溶解、有限溶解、挤出带 `dissolve_ortho`、复制……）、应用修改器（`mesh.replace_all`） | `runFreeform` 做完 → `announceFacesChanged`（`src/systems/api/faces-changed.ts`）→ 照声明逐家叫，现在只有 `paint.faces_changed` | `born` = 新长的 face；`joined` = 并出来的 face 和它是哪几块并成的（命令开始时的角、位置、角上的列） |
| 右边窗里「删除」 | `paint.delete_uv_map` → 拿掉 `image_mapping` 里照它的行 → `auto_uv.delete_policy` → `document.asset.delete_attribute` | `uv_map`；image 留着，归「清理没人用的」 |

| 步（`paint.faces_changed`，每个有画的 UV map 一遍） | 干什么 | 碰多少 |
|---|---|---|
| 并出来的面折没折 | 几块在平面上连不连成一片（共着两个点以上、uv 一样）；连着 = 不动 | 随并掉的块 |
| 折了的：`auto_uv.unwrap_pack` → 搬画 | 重铺一块；每个新 texel → 空间里的位置 → 最近的那一块 → 老的 uv，取最近的一格；没有 uv 的一块 = 空白 | 随这几张面的 texel；找空地随全部 chart |
| 抄出来的面：`paint.pack_remap` | 和别的面占着同一块 uv 的，chart 整格平移到空地、texel 逐字节抄；同一张 image，画布只往大长 | 比 uv 随全部面；抄的 texel 随抄出来的面 |

手动的 UV map、这个程序画不了的图 = uv 和画都不动，说 `paintNotFollowed`。图还没解开 = 整条命令不做。
拖着复制时每一帧整条重做（手势的规矩），找空地和比 uv 那两步随全部面涨。
