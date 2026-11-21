# 老程序的用户操作清点：按几下、预演什么、什么时候提交、取消退到哪

> created 2026-11-21 by Claude Opus 5.5（Catsup小弟），统筹点名的清点。
> as-of foundation-1 ebe53ddf（第六刀做完那一版），只读代码，没跑任何东西。
> 只记事实。「没读到」= 这次没读到那段代码，不是说没有这回事。判断只写在最后「别扭的」一节。
> 上限二十五分钟，到点就停。没清点到的列在第三节。

## 〇、所有操作共用的底座（下面各条不再重复）

- **一个指针事件 = 一步撤销**：`editor.ts:3714 / 3803 / 3979` 的 `pointerDown`、`pointerMove`、`pointerUp` 各包一个 `step()`。同一步里提交的几条指令合成一步（`commitIn`：`join = stepDepth>0 && stepHasOp`，`editor.ts:1228`）。
- **提交那一段（`commitIn`，`editor.ts:1209`）每条指令都经过这些**：
  - `prepareOp`：镜像改写。网格体里 `meshMove` 碰到中缝会被钉住、夹住、并成一个点；强行对称下，`meshEdgeMarks`、`meshDelete`、`meshFlip` 会补上对面那一半（`editor.ts:1115`）。
  - `upkeepRewrite`：强行对称下「开始画」只铺留着的那一半。
  - 锁：锁着时整步拒收、回滚（`refuseStep`）。
  - `forceOriginAsk`：会先问人，问了就交回空。
  - `history.commit`。抛错时整步回滚（`rollbackStep`），这一步后面的指令都不再执行。
  - 镜像并点：在同一步里接着提交几条 `meshMerge`。
  - 强行对称：在同一步里补一条对称（`mirrorForceAfter`）。
  - 最后调 `host.afterCommit`，画板跟大小的那几步挂进这一步。
- **预演**：工具的 `live(ctx, preview)` 交出它要提交的同一条指令。编辑器在影子场景上跑它（`previewApply`，`editor.ts:3538`），也走同一个 `prepareOp`。和真提交只差一处：`op-locks.ts previewVariant`，推拉落地时不湮灭（照 CatsUp `CLAUDE.md` v0.18.32 那条，这次没读 `op-locks.ts`）。
  - 例外一：组和物件的整体挪、转、缩不在影子上跑，而是渲染时套一个变换（`setLiveOverride`、`previewXform`）。
  - 例外二：复制出来的副本画在副本槽里。
- **「点几下」的语法（steps，`editor.ts:3719–3760`、`3980–4010`）**：
  - 第一下按下 = `H.down`。工具还在手势里，就记下 `armed=false`、`canArm=ev.armable`。
  - 松手时分三种：
    - 有 `tap` 的工具，按下去没拖开 = 「点一下 = 选」（`H.tap`），不进手势。
    - 能 arm 且没拖开 = 进「移动预览，再点一下落定」。
    - 拖开了 = 拿抬笔结算的那个样本取这一子步（`settle`）。
  - 等下一点时按下：
    - 离锚点在 `max(点按容差, 吸附半径)` 之内 = 「同一处又点了一下」，不取这一子步。工具声明了 `sameSpotEnds` 才算「收」。
    - 否则先 `track` 再 `down` 取下一子步。
- **direct 语法**：按下 `down`，拖着 `track` 加 `live`，松手 `up(ctx, ev, settle)`。`settle` = 抬笔结算帧（`editor.ts:3985`）。
- **取消的几个口**：
  - Esc 走 `Editor.cancel`（`editor.ts:794`）：
    - 镜像会话里 = 取消镜像，选区留着。
    - 改组件原点时 = 取消，选区留着。
    - 别的情况：在一步（标题「取消选择」）里清选区，再 `cancelGesture`。也就是说，**硬表面里 Esc 把手势和选区一起清掉**。
    - 自由建模里「Esc 只取消这次操作、选区留着」（`CLAUDE.md` v0.16.26）。那条分支在哪一段代码里，没读到。
  - 手势中右键 = `rightClickInGesture`（`editor.ts:3133`）：先试 `commitInPlace`，不成就 `abortGesture`。
  - 左下「收」钮 = `finishChain` → `endChain`：先 `onEndChain`，再 `cancelGesture`（`editor.ts:3717`）。
  - 换工具、撤销键中途的处理：没读到。
- **数值小窗**（`applyVcb`，`editor.ts:2935`）：
  - 整个是一步。
  - 前提：`last` 存在，已经松手，没锁，`last.at` 和现在的活动池相同。
  - 做法：`undoN(L.ops)` 撤掉上一手的那几条，按新值重新提交，`last` 换成新的。
  - 撤的时候装回那一步之前的会话，所以选区不丢（`editor.ts:3114`）。
  - 输入它不收（「这一步不收这种输入」）= 把 `last` 清掉、报错。这时那几条已经撤掉了，没有重新提交。从代码看是这样，没跑过。
- **马后炮**（`offerAfterthought`，`editor.ts:2833`）：开参数小窗，记着 `nOps` 和 `undoN`。
  - 改一个数：撤 `nOps` 条，再调工具给的 `redo(vals)`。
  - `redo` 交回 `false` = 这个数退回原值。
  - 失效条件：`stackKey` 是撤销栈的位置加深度，栈一变就作废。换工具、点选也会作废（`CLAUDE.md` v0.15.30）。
- **工具在两步之间可以拿着的东西**：
  - `anchor` 和 `setAnchor`（编辑器的 `anchor3`）；
  - 充能（`charge`）：只活到下一次按下或落定，`consumeCharges`；
  - `last`：上一手的 `LastGesture`，给数值小窗用；
  - 马后炮会话；
  - 工具对象自己的字段。
  - 这些都不进撤销栈。进撤销的只有指令，和步尾封进去的会话（选区、上下文）。

## 一、每种操作

格式：① 名字和文件　② 按几下　③ 两步之间预演什么、怎么预演　④ 什么时候提交、几条、是不是一步　⑤ 预演和提交是不是同一条指令、同样的参数　⑥ 中途取消退到哪　⑦ 事后改参数　⑧ 两步之间工具拿着什么　⑨ 提交时顺带改了什么　⑩ 要等的、要问人的

### 硬表面：画的

**画线**
1. 工具 id `line`，`tools/draw.ts`，steps。
2. 点首点，再点下一点（或按住拖、松手）。之后自动连着画：上一笔的终点就是下一笔的锚点。
3. 影子上的同一条 `addEdges`。太短的不预演（`longEnough`）。
4. 每点一下 = 一条 `addEdges{harden:true}`，一步。连着画 N 段 = N 步。
5. 同一条指令（`opFor`），参数一样。
6. 收笔有三个口：同一处再点一下（`sameSpotEnds`）、Esc（提示行写的是「Esc 收笔」）、左下「收」钮。三个口都走 `endChain`。已经落下的段都留着，正在拉的那一段丢掉。没有「退一段」。
7. 数值小窗改这一段的长度：撤 1 条、按方向重画，然后接着连画（`vcbContinue`，`editor.ts:2953`）。没有马后炮。
8. 锚点，和 `last`（`kind:"line"`，带 a、b）。
9. 出膜（交回的面事件不为空）= 自动停下、不再连画（`draw.ts:121`）。
10. 无。

**矩形 / 中心矩形**
1. `rect` / `crect`，`tools/draw.ts`。
2. 两下：首点，对角。按住 Ctrl = 临时从中心起画。
3. 影子上的同一条 `addEdges`（四段）。还有「正方形 / 黄金分割」这些工具自带的推断目标。
4. 一条 `addEdges`，一步。
5. 同。
6. 没读到。
7. 数值小窗输「宽, 深」，撤掉重画（`editor.ts:2959`）。
8. 锚点、平面、`last`（`kind:"rect"`，带 anchor、corner、plane、from）。
9. 没读到。
10. 无。

**旋转矩形**
1. `tools/rrect.ts`。
2. 三下：第一条边、第二下定角度、第三下定宽（`editor.ts:2966` 的注释）。
3. 没读到细节。
4. 一条 `addEdges`。
5. 同（`opFor`）。
6. 没读到。
7. 数值小窗：角度和宽。
8. a、b、c。
9. 没读到。
10. 无。

**圆**
1. `tools/draw.ts`。
2. 首点（顺便定平面）、半径点。
3. 影子上同一条指令。
4. 一条，一步。
5. 同。
6. 没读到。
7. 数值小窗：半径（`editor.ts` 里 `case "circle"`，重画用 `redrawCircle`）。马后炮：段数（`offerSegmentsAfterthought`，`editor.ts:2862`）。
8. 没读到。
9. 没读到。
10. 无。

**三下弧**
1. `tools/arc.ts`，steps。
2. 三下。
3. 影子上同一条（`arcOp`）。
4. 一条，一步。
5. 同。
6. 没读到。
7. 数值小窗（`case "arc"`，`redrawArc`）。马后炮：段数。
8. `last`（`kind:"arc"`）。
9. 没读到。
10. 无。

**偏移**
1. `tools/offset.ts`，steps。
2. 没读到细节。
3. 影子上同一条 `addEdges`。
4. 一条，一步。
5. 同。
6. 没读到。
7. 数值小窗：距离（`case "offset"`）。
8. `last`（ring、plane、d、circle）。
9. 没读到。
10. 无。

**跟随**
1. `tools/followme.ts`，direct。
2. 没读到细节（按在面上，沿路径）。
3. 没读到。
4. 一条 `followme{face, path, closed…}`。
5. 没读到。
6. 没读到。
7. 没有 `recordLast`，所以数值小窗不能改它。
8. 没读到。
9. 没读到。
10. 无。

### 硬表面：尺规

**卷尺**
1. `tools/tape.ts`，steps。
2. 两下。
3. 量线和候选参考线：是工具自己画的线，还是指令预演，没读到。
4. 一条 `addGuide`：可能是一条线，也可能是一个点，也可能只量、不提交（`res.make` 决定）。一步。
5. 没读到。
6. 没读到。
7. 数值小窗：距离（`case "tape"`）。
8. `last`（a、dir、d、make）。
9. 没读到。
10. 无。

**量角器**
1. `tools/protractor.ts`，steps。
2. 三下：圆心、参考方向、角度。
3. 预演复用旋转的量角器圆环，是叠加层（`CLAUDE.md` v0.11.3）。
4. 一条 `addGuide{line}`，一步。
5. 没读到。
6. 没读到。
7. 数值小窗：度数（`case "protractor"`）。
8. `last`（center、axis…）。
9. 没读到。
10. 无。

**圆规**
1. `tools/compass.ts`，steps。
2. 没读到细节。
3. 影子上同一条（`compassOp`）。
4. 一条，一步。
5. 同。
6. 没读到。
7. 数值小窗输半径。`5x` / `/5` = 一次提交好几个半径，全在同一步里（`editor.ts:3038–3042`）。
8. `last`（center、n、r、sphere）。
9. 没读到。
10. 无。

**坐标架（三下定轴）**
1. `tools/axes.ts`，steps。
2. 三下：原点、X、Y。
3. 把候选的帧直接当成上下文的轴显示出来，不是指令预演（`CLAUDE.md` v0.11.2）。
4. 一条 `setAxes`。还有一条单点的路（`axes.ts:46`）没读细节。
5. 没读到。
6. 没读到。
7. 没有 `recordLast`。
8. 没读到。
9. 根上换原点时视角跟着平移（`commitIn` 里特判了 `setAxes`，`editor.ts:1247`）。
10. 无。

### 硬表面：改的

**推拉**
1. `tools/pushpull.ts`，steps。
2. 点面、拉、再点（或按住拖、松手）。
3. 影子上同一条 `pushpull`。
4. 一条 `pushpull{face, dist, keepRing?}`，一步。
5. 指令是同一份（`opFor`）。差在 `previewVariant`：预演落地时不湮灭（见〇节）。
6. 没读到。
7. 数值小窗：距离（`case "pp"`）。
8. `last`（face、h、hl、keepRing）。
9. 没读到。
10. 无。
- 双击重复推上一次的距离：`pushpull.ts`、`editor.ts`、`tools/` 里都没 grep 到。没读到。
- Ctrl = `keepRing`，也就是「加边」，不自愈（`pushpull.ts:161`）。是在提交那一刻读修饰键：预演和提交各读一次 `mods()`。

**移动（含复制、阵列）**
1. `tools/move.ts`，steps。
2. 点参考点，拖过去或再点一下放下。
3. 两种：
   - 散几何：影子上的指令。
   - 组和物件：渲染时套变换（`setLiveOverride`）。
   - 复制 = 副本槽。
4. 不复制：`commitXform`。复制：`commitCopies`。几条要看里面有几样（顶点走 `move`，子池走 `transformPool` / `transformInstance`；`editor.ts:3121` 的注释）。都在一步里。
5. 散几何同指令；组和物件的预演是变换，不是指令。
6. 没读到。
7. 数值小窗：
   - 输距离 = 撤掉、按新的位移重做。
   - `5x` = 原件不动、放 5 份；`/5` = 内分 5 份。全部从撤销之后的内核算，一步（`editor.ts:3057–3066`）。
8. `last`（froms、pools、delta、copy、entities）。工具字段 vids、pools、copy、entities。
9. 没读到。
10. 无。
- 复制开关 = `ev.copy` XOR 底部条「复制」（`move.ts:54`），按下那一刻读。

**旋转**
1. `tools/rotate.ts`，steps。
2. 三下：中心、参考方向、角度。
3. 有 `previewXform`，是渲染时的变换。
4. `commitXform`，或复制时 `commitCopies`，一步。
5. 预演是变换，提交是指令。
6. 没读到。
7. 数值小窗：角度。输 `x` 或 `/` 会先按原角度重做，再报「旋转不做 *n /n 阵列」（`editor.ts:3076`）。
8. `last`（center、axis、angle、copy、entities）。
9. 没读到。
10. 无。

**缩放**
1. `tools/scale.ts`，direct。
2. 按住包围盒上的柄拖，松手。
3. `previewXform`，柄跟着动。
4. 一次 `commitXform`，一步。
5. 预演是变换，提交是指令。
6. 没读到。
7. 数值小窗：倍率。阵列 `x` = 第 k 份是 f^k；`/` 带负倍率时拒（`editor.ts:3084–3094`）。
8. `last`（anchor、axis、f、dirs）。
9. 没读到。
10. 无。

**变换（箭头、环、轴心一起）**
1. `tools/transform.ts`，direct。
2. 抓哪个把手做哪种。
3. `previewXform`。
4. `commitXform` 或 `commitCopies`。
5. 同上。
6. 没读到。
7. `recordLast` 记成 `kind:"move"`（`transform.ts:305`）。
8. 没读到。
9. 没读到。
10. 无。

### 硬表面：擦和涂

**橡皮（刮）**
1. `tools/erase.ts`，底座 `tools/scrub.ts`，direct。
2. 按住拖，刮过的边都进刮集；抬笔结算一次。
3. 刮集高亮，按整条曲线连坐。是工具自己的高亮，不是指令预演（`scrub.ts` 头注释）。
4. 抬笔时提交。看到的有 `eraseGuides`，加上 Shift 时的 `softenEdges(…, false)`（硬化）。擦边那一条在哪，没读到。
5. 预演和提交不是同一样东西（预演是高亮）。
6. 没读到。
7. 没有 `recordLast`。
8. 刮集。
9. 没读到。
10. 大物体上擦线可能先弹「做 / 不做」（`CLAUDE.md`「慢的事先问」那条）。具体在哪一段，没读到。
- Ctrl：普通橡皮不用（`erase.ts` 头注释）。Shift = 硬化。

**软边橡皮 / 焊边橡皮 / 擦面**
- 软边橡皮（`soft-erase.ts`）：`setEdgeMarks`，或 `batch{softErase}`（里面带 `eraseEdges`）。
- 焊边橡皮（`weld-erase.ts`）：`explodeCurves` 和 `dissolveVertices` 打成 `batch`。
- 擦面（`erase-face.ts`，`previewOnHover`）：一条 `eraseFaces`。
- 都是抬笔时一条（或一个 batch），一步。其余九问没读到。

**油漆桶 / 刮涂（硬表面的表面模式）**
- `surface-assign.ts` 和 `paint-flood.ts` 都没读。
- 只看到 `ctx.paintFaces`、`pickMaterialOf` 这两个口。
- 没读到。

### 自由建模（网格体）

**挤出（E），右键原地留下，再接着挪**
1. `tools/mesh-pull.ts`，steps。有 `tap`：点一下 = 选。有 `startModal`：E 键起手。
2. 两种起法：拖着挤；或者按 E 跟着鼠标走、点一下落定。可以打数（`typedQuantity`）。
3. 影子上同一条 `meshExtrude`。
4. 一条 `meshExtrude{along | offset}`，一步。
5. 同（`opFor`）。
6. 两种：
   - 右键：在手势里时走 `commitInPlace`。先 `cancel()`，再在克隆上跑 `extrudeAndOffset` 拿新的 id，然后提交 `meshExtrude{offset:0}`，选区换成新长出来的（`mesh-pull.ts:178–190`）。这一下是提交，不是取消。
   - Esc：自由建模里只取消这次操作。代码位置没读到。
7. 没有 `recordLast`，所以数值小窗不能改，只能在手势里打数。
8. `t`（挤什么）、`adopt`（三分法按在哪）。
9. 提交那一刻：`adoptPress` 改选区（按在选区外的东西上 = 选区换成它），原地留下时再 `setSelection`，都在同一步里。
10. 无。
- 「接着挪」= 人再按 G，另起一次 `startModal("move")`，是另一步。

**挪 / 转 / 缩 / 沿法线（G / R / S / Alt+S）**
1. `tools/mesh-transform.ts`，steps，有 `tap`、`startModal`、`typedQuantity`。
2. 两种起法：键盘起手 = 光标处开始、跟着走、点一下落定；或者按下拖、松手 / 再点一下。
3. 影子上同一条 `meshMove`（每个点写绝对坐标，`mesh-transform.ts:174`）。
4. 一条 `meshMove`，一步（`:316`）。
5. 同一份 moves。镜像开着时，`prepareOp` 在预演和提交两边都改写。
6. 没读到细节。
7. 没有马后炮，没有 `recordLast`。
8. 选区目标、轴心、轴锁（`axisKeys`，新起手会 `drop`，`editor.ts:3248`）、手柄（`mesh-handles.ts`）。
9. 没读到。
10. 无。
- 轴锁：X / Y / Z 或方向键；先锁好再起手也算数。
- Shift：挪 = 开吸附；转 = 15°；缩 = 0.1 一档。

**复制并接着挪（Shift+D）**
- `main.ts:1719`：`runAction("mesh.duplicate")` 返回大于 0，就接着 `startModal("move")`。
- 复制是一步（`mesh.duplicate` 先在克隆上跑拿新 id，再提交，新的进选区）；后面挪是另一步。一共两步撤销。
- 挪的时候取消：复制那一步留着，副本叠在原地。从代码推的，没跑。

**插入 / 倒角（I、Ctrl+B、Ctrl+Shift+B）**
1. `tools/mesh-inset.ts`，steps。有 `startModal`（按 variant 分）、`tap`、`typedQuantity`、`offerAfterthought`。
2. 键盘起手，或拖。
3. 影子上同一条（`opFor` 交 `meshInset` / `meshBevel` / `meshBevelVerts`）。
4. 一条，一步（`:149`；倒角带段数时走 `:159`）。
5. 预演给的段数是 1（`opFor(…, dL, 1)`，`:149`）；提交时有一条带 `seg` 的路（`:159`）。两条分别在什么时候走，没读细节。
6. 没读到。
7. 马后炮：宽 / 段数。几条、失败了怎样，没读到。
8. job（inset / bevel / verts）。
9. 没读到。
10. 无。

**刀（连着切好几刀、收刀）**
1. `tools/mesh-knife.ts`，direct。输入属于「要先找位置的」：笔轻按着滑 = 找位置，重按 = 下点。
2. 第一个点之后，每下一个点就和上一个点切一刀；两个点得在同一张面上。
3. 影子上同一条 `meshKnife`（`:205`）。
4. 每下一个点 = 一条 `meshKnife` = 一步（头注释）。连切 N 刀 = N 步。
5. 同（同一个 `plan.face`、`plan.path`）。
6. 两次 Esc：
   - 第一次 Esc（`escFinishes`）、抬笔（报压感的笔，宽限 0.05 秒）、左下「收刀」钮：都走 `endChain`，已经切好的留着，还没切到的那一段丢掉。
   - 第二次 Esc = 取消。
7. 收刀时开马后炮（`onEndChain`）。
   - 每个落在边上的点一行，值是 0–1 的位置。
   - 改一行 = 撤掉这一串的 `nOps` 条，先在克隆上按新位置全部重切；成了才重新提交全部（`:258–261`）。
   - 切不成或拖到端头 = 交回 `false`，这个数退回原值，原来的切法不动。
   - 悬在某一行上 = 在模型上标出那个点。
8. 这一串 `chain`（每刀的 face、path、verts）。不进撤销。
9. 没读到。
10. 无。

**环切（Ctrl+R / 右键「环切」）**
1. `mesh-knife.ts`，`armLoop`。
2. Ctrl+R，再点一条边。
3. 影子上同一条 `meshLoopCut{edge, t, cuts?}`（`:196`）。
4. 一条，一步（`:224`）。切出来的那圈边进选区。
5. 同。
6. 没读到。
7. 马后炮：位置 / 圈数。
8. 没读到。
9. 选区（头注释）。
10. 无。
- 「同一条边点两下 = 环切」已经撤掉了（`mesh-knife.ts` 头注释，W-2）。

**拉出（两步：拖大小、转朝向）**
1. `tools/mesh-create.ts`，direct，两段（`phase`）。
2. 三种：
   - 点一下 = 用工具条「点一下的尺寸」直接建，朝向不转。
   - 按住拖 = 大小；松手进「转朝向」；鼠标绕环转，或笔再按下拖着转；点一下 / 松手 / 回车（`awaitsClick`）= 落定。
   - 可以打角度。
3. 第一段：影子上 `ctx.primitiveOp(kind, …, size, spin=0, aspect)`。第二段：同一条，带上 spin。量角器环是叠加层（`viewExtras`）。
4. 落定时提交，和右键新建同一条（`Editor.addPrimitive`）。几条没读到。
5. 同一个 `primitiveOp`。
6. 三种：
   - Esc = 不建。
   - 右键 = 按起始朝向落定（`commitInPlace`）。这是提交，不是取消。
   - 笔点一下没挪开容差 = 不转、落定。
7. 马后炮：对齐（法向 / 世界 / 物体）、尺寸、段数、朝向（`addPrimitive`）。
8. phase、start、size、aspect、frame、spin、base、refAng、pressing、turning。都不进撤销。
9. 新的那个留在选区里。
10. 无。

**笔刷（抓 / 鼓起 / 抹平 / 压平）**
1. `tools/mesh-brush.ts`，direct。
2. 按住刷，松手。
3. 影子上同一条 `meshMove`（`:162`）。
4. 松手时一条 `meshMove`，一步（`:171`）。
5. 同。
6. 没读到。
7. 无。
8. 刷过累积的位移。
9. 没读到。
10. 无。
- Shift = 临时抹平；鼓起时 Ctrl = 压。

**删除（网格体）**
- `tools/mesh-erase.ts`，direct。一条 `meshDelete`（Ctrl = 溶解），一步。
- 镜像编辑开着时，改拓扑的动作先过 `mirrorGateEntry`，弹「关掉镜像，照做」。其余没读到。

**软选择**
- `mesh-transform.ts` 带软选择开关（O）、半径（`[ ]`、左栏 dial、`softRing`）。
- 提交仍然是同一条 `meshMove`。权重怎么进 moves，没读。

### 键盘起手、轴锁、打数（自由建模）

- `startModal`（`editor.ts:3237`）的前提：在自由建模、不在手势里、有 `lastPtr`、工具在这个工作台的工具表里。
- 起手：`setTool(tool, "borrow")`，再调工具的 `startModal`，然后 `armed=true`、`canArm=true`、`hold.noteModal()`，立刻 `computeLive`。
- 锁着时返回 true，意思是「调用方别再切工具」。
- 打数：`typing` = `createTypedInput`，`gestureQuantity` 只在手势里给工具的 `typedQuantity`。回车走 `confirmGesture`（`editor.ts:3284`，没读本体）。
- 打的数由工具用 `ctx.typed()` 读。拉出的转角就是 `typed() ?? spin`。

### 选区、上下文

- **只改选区的步**：`selectAll` 是一步，标题「全选」（`editor.ts:3757`）。点选、框选都在指针那一步里改选区；选区由步尾 `sealStep` 封进撤销栈（`CLAUDE.md` v0.15.30）。没读细节。
- **进出组件**：`enterPool`、`exitContext`、`hierarchyTapAt`（手指双击）。函数体没读。

### 剪贴板

- **拷贝**（`copySelection`，`editor.ts:1868`）：不进撤销，只写剪贴板（记着来源模型 `docEpoch`）。
- **剪切**（`cutSelection`）= 拷贝 + `deleteSelection()`。删不掉时照拷贝算，提示一句。删除那一步是不是自己单独一步，没读 `deleteSelection` 本体。
- **粘贴**（`pasteClipboard`，`editor.ts:1888`），按顺序：
  1. 网格体里先过 `mirrorGateEntry`，镜像开着就先问。
  2. `transferAccept`：种类对得上就直接 `pasteNow`。对不上就异步弹 `host.confirm`（「转成 X 再贴吗」），点了才 `pasteNow(castPayload)`。没法问（没有 confirm）就不贴、说一句。
  3. 问的期间场景可能已经变了（`CLAUDE.md` 身份层那条说要看 `editor.revision`）。这一段代码里有没有看，没读到。
- **同一个 GUID、内容不一样**：弹窗（更新 / 留这里的 / 断开）住 `app/paste-actions.ts`，这次没读；`pasteCommit(p, Decision, Frontier)` 收那个决定。几条指令、是不是一步，没读到。

### 物件动词

- **合并**：鼠标压着的那个（Ctrl+J，`mergeUnderCursor`），或者右键点的那个，记成 `pointed`。然后 `runAction("mergeInto")`，走物件那条路（`runObjectCommand`，本体没读）。每个被并的单位出一条 `mergeObject{target, source, cast?}`（`objects/verbs.ts:38`）。
  - `CLAUDE.md` v0.16.45 写的是「宏：贴 → 炸 → 删，一步撤销」，现在代码里是一条 `mergeObject` 指令。
  - 种类对不上时 `ask` 先问（`askCast`）。
- **做成唯一**：每个摆了两份以上的单位一条 `makeUnique`。
- **炸开（跨种类）**：先问「转成 X 再炸 / 不做」（`CLAUDE.md` v0.16.45）。代码没读。
- **细分**：右键「细分（Catmull-Clark）…」，马后炮改次数（`CLAUDE.md` v0.15.39）。代码没读。
- **注册表动作的共同路**（`runAction`，`editor.ts:2134`）：
  - 整个是一步。
  - 每条路由按单位出 ops，全部提交。
  - 只有一个单位给了 `select` 时才换选区。
  - 只有一条计划、没带参数、而且有字段时才开马后炮；马后炮里改数 = `go(v)` 重跑。
  - 只有一条硬表面路由时改走 `repair`（`repairNow`，自己的一步，马后炮带「含子物件」）。
  - 网格体镜像开着、动作在 `MIRROR_TOPO_ACTIONS` 里 = 先问。

### 镜像

- **硬表面镜像会话**（`beginMirror`，`editor.ts:2685`）：
  - 只在硬表面里。
  - 开会话之前用提交那把尺查锁。
  - 开会话 = `cancelGesture`，挂一个 gizmo。
  - 预演：选中的组件用 `cmdGhosts` 按反射变换画出来；几何部分怎么预演，没读到。
  - 小窗：删掉对面 / 缝上自愈 / 融合阈值 / 防碎距离 / 组件也镜；钮 X / Y / Z / 翻转 / 取消 / 应用。
  - 应用 = 一条 `mirror` 指令。
  - Esc = 取消会话，选区留着。
- **网格体镜像编辑时单条指令被改写**：见〇节 `prepareOp`。改写在预演和提交两边都做。并点在同一步里多出几条 `meshMerge`；强行对称多出一条对称。提示行写上「钉住 / 夹住 / 并了几处」。

### 修复面板

- 「修复面板…」+ 九条修复，点了就跑（`machine-window.ts`）。
- 编辑器这边走 `repair` → `repairNow` 一步，马后炮「修复」（`editor.ts:2413`）。
- 里面几条指令、要不要先问慢，没读到。

### 在模型上画

**一笔**
- `app/paint-workbench.ts`、`paint/space-paint.ts`。
- 按下：开一笔 `SpacePaintStroke`。准备没好（刚撤销改了模型）或撞到容量上限 = 不开始，说一句人话。
- 移动：喂点。
- 松手：`st.up()`。真落下了才 `commitStep("stroke" | "erase")` → `editor.commitRecordsStep(标签, 画板攒着的记录)` = 编辑器撤销里的一步（`main.ts:2659`）。
- 取消：`st.cancel()`，零痕迹。撤销 / 重做之前，开着的那一笔先取消（`boards.trackOpen`）。
- 中途建表出错或锁上：这一笔取消、告诉宿主。
- 预演：画在画板的叠加层上（`overlayChanged`），不是指令。
- 预演和提交是同一份像素，但提交的是记录（`PAINT_UNDO_KIND`），不是指令。

**油漆桶（画）**
- `paint/space-fill.ts` `SpaceFillStroke`，一样走 `commitStep("fill")`。
- 按下就填光标下那张面。其余没读。

**套索填充**
- 在 `src/paint/*.ts` 和 `src/app/paint-*.ts` 里 grep「套索 / lasso」都没找到。没清点到；也可能还没有这个功能，这个没核实。

## 二、别扭的（这一节是我的判断）

拿「一次操作 = 一步里的几条指令，每条指令 = 参数进去、变换出来」去对，对不上的有：

- **画线连画、刀连切**：一次操作（从第一点到收笔 / 收刀）拆成 N 个撤销步。收刀的马后炮又要把这 N 步当成一串一起撤、一起重做。
- **刀的马后炮**：重做之前先在克隆上整串试切，成了才提交。「这次操作的参数」是一串点的位置，不在任何一条指令里。
- **挤出时右键**：叫「取消」的口实际是提交，而且提交前另跑一次克隆，只为拿新 id 去设选区。
- **拉出时右键 / 笔点一下**：同样是取消口做了提交。
- **Shift+D**：一个键是两步，中间挪的时候取消，复制那一步留着。
- **推拉**：预演和提交的指令不一样（落地湮灭不湮灭）；Ctrl 在预演和提交各读一次修饰键。
- **组和物件的挪 / 转 / 缩**：预演是渲染时的变换，提交才是指令，两套东西。
- **橡皮刮**：预演是工具自己的高亮，提交时才算出指令。
- **镜像编辑**：提交那一段会改写指令、往同一步里加 `meshMerge` 和对称，所以人做的那条指令不是最后进日志的那几条。
- **数值小窗不认的输入**：撤掉之后不重做，`last` 也清掉。从代码推的：一步里只有撤，原来那一手没了。
- **旋转的数值小窗输阵列**：先按原角度重做，再报错，成了一步「撤了又做回来」。
- **合并**：文档写的是三条指令的宏，代码里是一条 `mergeObject`；两处说法对不上。
- **粘贴、跨种类炸开、合并**：参数要等异步弹窗回答才定，问之前场景可能已经变了。
- **硬表面 Esc**：取消手势和清选区在同一个口、同一步里。
- **画一笔**：进撤销的是画板记录，不是指令。
- **硬表面镜像会话**：参数在会话小窗里改；几何的预演怎么做，我没读到，判断不了。

## 三、没清点到的

- 圆规、偏移、跟随、旋转矩形的按法细节；
- `scale.ts`、`transform.ts` 的取消；
- `select.ts`、`selecting.ts`（三分法、框、套索选）；
- 硬表面的油漆桶 / 刮涂（`surface-assign.ts`、`paint-flood.ts`）；
- `confirmGesture` / `abortGesture` / `cancelGesture` 本体；
- 自由建模 Esc 只留选区的那条分支；
- 换工具中途、按撤销键中途怎么处理；
- `deleteSelection` 是不是自己单独一步；
- `app/paste-actions.ts`（同 GUID 弹窗）、`pasteCommit`；
- `runObjectCommand`、炸开、细分、`enterPool` / `exitContext` 本体；
- 修复的十条模块；
- 软选择的权重；
- `op-locks.ts previewVariant` 本体；
- `history.ts`；
- 镜像会话里几何的预演；
- 套索填充（没找到）；
- 各工具的 ⑨ 顺带改动，大多数没核。
