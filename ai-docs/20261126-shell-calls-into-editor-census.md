# 旧壳叫老编辑器的地方：清点（工具的底座的「用法的表」）

> created 2026-11-26 by Claude Fable 5.2（Catsup统筹）
> as-of 分支 foundation-1，第三十七刀做完之后；数的是老程序的 `src/app`（不在这条分支的编译里）
> user 11-26（总账 1.707）：「我不建议重写ux，这样太重复劳动了」。所以旧壳原样搬、只改接线；它叫老编辑器的这些地方，就是新的线要接住的用法。
> **这是照名字分的第一遍**：数是用搜索数出来的（`editor.<名字>` 在 `src/app` 里出现的次数），每个方法的实现没有逐个读。标 ？的是照名字拿不准的。逐个核实归施工的会话在底座那一刀开工时做。

## 总数

- 旧壳 `src/app`：86 个文件，12271 行。52 个文件（4065 行）不引老的编辑器、场景、内核、网格、格式、渲染。
- 叫老编辑器：856 处，201 个不同的方法。（第一稿写的是 879 处、202 个：多数了 23 处，那是 import 语句里的文件名 `editor.ts`，不是方法；统筹 11-26 更正。）集中在 `main.ts`（2913 行，495 处）和 `session.ts`（1196 行）。
- 旁边两块：控制器那一层 `src/controller`（键位、立场、手感、放置这些表）20 个文件 1781 行，只有 `typed-input.ts` 运行时引了老东西；老的工具模块 `src/editor/tools` 32 个文件 4427 行；老编辑器本体 `src/editor/editor.ts` 4059 行。

## 九类（括号里是出现的次数）

| 类 | 约多少处 | 新的线里接到哪 |
|---|---|---|
| 一、拿东西、问状态 | 248 | 大半已经有：读数据经 document 的 reader 和编辑器场景；渲染器经渲染器的契约；相机和视口归工作台；「变没变」经账 |
| 二、工具和手势 | 224 | **归工具的底座：这一类就是底座对外的面** |
| 三、动作和命令 | 101 | 撤销重做经 document；别的每一条 = 一条命令调用，跟着对应的功能回来 |
| 四、画面和视图 | 88 | 「要一帧」归壳自己的画循环；视图的开关归工作台 |
| 五、选区 | 84 | 读经 `lib/editor-scene`、`src/select`（第三十五刀）；扩选、选成环这些跟着内核那几组回来 |
| 六、网格、参考线、尺度参考 | 40 | 等数据回来（它们现在没有住处） |
| 七、现在在哪一层 | 37 | 编辑器场景的 `active_path`（第三十五刀） |
| 八、文件和文档 | 27 | 文件库和 document；锁经工件的门 |
| 九、画画、材质 | 8 | 等画接回来 |

### 一、拿东西、问状态

sceneRef(91) · renderer(44) · config(34) · cam(27) · docRevision(15) · worldGeom(13) · vp(12) · revision(4) · docEpoch(3) · host(2) · provider(1) · kernel(1) · materials(1)

- `sceneRef` 是最脏的一个：界面直接伸手进老的场景结构里读。91 处要逐处看它读的是什么（层级、名字、种类、数个数），各自改成经 reader 读。
- `config` = 工具的配置表，属于控制器那一层，原样搬。
- 「拿东西」的意思：界面不是让编辑器替它做一件事，是向编辑器要一个东西过来，自己拿着读、自己算。原文里的三个例子（统筹 11-26 翻的）：
  - 层级窗：`const scene = editor.sceneRef, tree = hierarchyTree(scene, …)` —— 拿整个场景，自己走一遍，排出层级树。
  - 物体窗口：`editor.sceneRef.def(def).frame ? "坐标架：另摆了…" : …` —— 拿场景，翻到那个定义，看它有没有另摆坐标架，决定菜单上写哪句话。
  - 画布小窗：`const b = editor.sceneRef.mesh(def); uvBoxes(b.kernel, b.uvSetSlots, g)` —— 拿场景，再伸进那个网格体的内核，自己算贴图上每一块的框。这是伸得最深的一种。
  - 干净的一种：软选择的滑条 `editor.config.get("soft", "radius")` —— 拿配置表读一个数显示出来。

### 二、工具和手势（底座对外的面）

- 现在是哪把工具、哪个工作台：tool(32) · modeId(35) · setTool(9) · modeTools(7) · toolHandler(3) · toolHeld(3) · setMode(2) · modes(2)
- 指针进来：pointerMove(7) · pointerLeave(6) · pointerDown(3) · pointerUp(3) · fingerTap(1) · rightClickInGesture(1) · pressKindAt(1) · pointerHitDistance(1) · setPointerFrame(2)
- 手势在不在、取消：isGestureActive(19) · cancel(10) · abortGesture(4) · gestureInProgress(3) · refreshGesture(3) · escToFinish(1) · finishChain(1) · finishLabel(1) · gesture(1) · startModal(2) · oneStep(6) · lastStep(1)
- 打数和参数：typing(5) · paramPanel(4) · pressParam(3) · typedQuantityTag(2) · vcbState(2) · openParamSession(2) · applyVcb(1) · vcbUnit(1) · setParam(1) · focusParam(1)
- 按住的键和锁：holdChanged(5) · setShiftHeld(4) · axisLock(2) · planeLock(2) · toggleAxisLock(1) · togglePlaneLock(1) · axisPress(1) · axisKeysHeld(1) · axisConstraintNow(1) · clearToolLock(1)
- 个别工具的入口：armLoopCut(1) · armMoveTo(1) · cancelMoveTo(1) · toggleSlideOnce(1) · dropBorrow(1)

### 三、动作和命令

commitOp(14) · runAction(8) · withMenuTarget(8) · commandMenu(5) · undo(4) · redo(4) · canUndo(2) · canRedo(2) · deleteSelection(4) · newChild(3) · copySelection(2) · cutSelection(2) · pasteClipboard(2) · canPaste(1) · makeGroup(2) · makeComponent(2) · canMakeComponent(1) · explodeSelection(1) · explodeGroups(1) · explodeCurveSelection(1) · weldSelection(1) · canWeldSelection(1) · softenSelection(2) · mergeUnderCursor(1) · addPrimitive(1) · addParent(1) · addParentWhy(1) · moveSelectionTo(1) · unwrapRoot(2) · setLoop(1)
镜像：mirrorActive(3) · setMirror(2) · mirrorOf(2) · beginMirror(1) · mirrorIndicator(1)
修复：repairPanelOpen(3) · beginRepairPanel(2) · repairWorth(2)
组件的原点：setComponentOriginToFrame(1) · beginComponentOrigin(1) · canEditComponentOrigin(1) · axesToSelectionCenter(1)

### 四、画面和视图

draw(46) · xray(5) · zoomExtents(4) · isolate(4) · hideSelection(4) · setXray(3) · unhideAll(3) · resize(2) · setView(2) · toggleProjection(2) · zoomTo(2) · lockStyle(2) · batchDraw(1) · beforeRender(1) · afterRender(1) · captureRgba(1) · setIsolate(1) · viewExtras(1) · hiddenCount(1)

### 五、选区

- 问有没有：hasAnySelection(11) · hasActableSelection(11) · hasGeometrySelection(8) · hasPoolSelection(3) · hasPointSelection(2) · hasGroupSelection(2) · hasFaceSelection(1) · hasCurveSelection(1) · hasMeshEdgeSelection(1) · hasHideableSelection(1)
- 读：selectedPoolKeys(4) · selectedMeshFaces(4) · selectionMakeup(2) · selectedPoolPicks(1) · selectionCenter(1) · hitInSelection(1) · describeTarget(3) · pickAt(3)
- 改：selectPools(5) · selectExpand(5) · selectAll(2) · invertSelection(2) · selGrowBegin(2) · selGrowTo(2) · selGrowEnd(2) · deselectAll(1) · selectConnected(1) · selectLinkedAt(1) · selectLoopsOfSelection(1)

### 六、网格、参考线、尺度参考

setGrid(14) · grid(12) · scaleRefs(4) · loadScaleRefs(4) · docGrid(1) · hasGuides(1) · clearGuides(1) · toggleScaleRef(1) · clearScaleRefs(1) · setScaleLadder(1)

### 七、现在在哪一层

context(12) · contextDepth(5) · exitTo(3) · activeKind(3) · exitContext(2) · enterPool(2) · kindOfDef(2) · contextCrumbs(1) · enterSelected(1) · hierarchyTapAt(1) · inComponentRoot(1) · contextNewAllowed(1) · resetContextFrame(1) · noteContextPoint(1) · ownerModeOf(1)

### 八、文件和文档

locked(12) · loadScene(5) · importForeign(3) · commitRecordsStep(3) · exportPicks(1) · registerUndoComponent(1) · recordUndo(1) · dropUndoRecords(1)

### 九、画画、材质

setPaint(5) · paint(2) · materialPick(1)

## 这张表说明什么

1. **底座对外要给的，是第二类那五十来个方法**（224 处）。它们已经按「工具是哪把、指针进来、手势在不在、打数、锁」分成了五组，是老程序长了两个月长出来的形状。新的底座对外的面照这五组定，旧壳的接线改得最少。
2. **最大的一类不是工具，是「拿东西」**（248 处，近三成），其中一半是直接拿场景。这一类不归底座：它们各自改成经 reader、渲染器的契约、工作台去拿。
3. 第五、七类（选区、现在在哪一层，121 处）第三十五刀已经有了底下的东西，差的是一层给界面问的读法（「有没有选中的」「选的是什么」）。
4. 第三类里除了撤销重做，每一条都对应一个功能；功能没回来之前，界面上那一处先暗着。
