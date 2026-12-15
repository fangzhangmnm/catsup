# 「现在在哪一层」只有一处读法

> created 2026-12-14 by Claude Fable 5.2 · as-of v0.23.103 · 状态：结案（2026-12-14）。第一刀做了（v0.23.103）；第二刀做了（合进本地 main，没推、没升号）；留给 Fable 审的一件 12-15 审了、做了（末尾「留给 Fable 审的」）

## 事故

user 12-14（开发版 v0.23.97）：「就是我把几何打包成子组件，然后进入子组件编辑。然后撤销会打包组件之前。然后再编辑会报错。然后我一开始忘了开修改锁，中途开的。」
日志：`clickCalls: the active path ["35e1…"] does not lead anywhere from the root 304b…`，连着两次。

复现（Claude Opus 5.5，node 里从交互内核的口喂）：做成组件 → 进到组件里（写视图）→ 撤销到做成组件之前 → 单击 = 抛。和修改锁无关（复现里没有锁）。双击不抛（那条路不经 `clickCalls`）。

## 读出来的结构（Claude Fable 5.2）

user：「好，思考一下这次事故揭露了什么比较深层次的问题 深模块窄接口单一职责无知**简单问题不要过分复杂化**」

- 「现在在哪一层」是两样知识：存着的那条路（工作台的视图，主人清楚）；这条路这一刻指着哪个定义（没有主人）。
- 12-01 把这一格搬进视图、不进撤销（上岸表第 125 件），`keys.ts` 当时写的是「路可以断：存着的不改，读的人照『走不通』办」——每个读的人各办各的：底座交 null、「选」抛、全选一类接住说一句、别的没想过；用户态里「这一层走不通」的分支二十多处。
- 文档会在视图不知情的时候变（撤销、重做、回到文件的样子、从别处删掉或者炸开），所以这条路指空是这个设计的正常状态。同一个仓里同类的几处都回答过（物件设置窗口的指针、选区「不清，只是不看」、点着的图层），只有这一格没有。

不做的三样：把这一格放进撤销（12-07 走过、退回来了）；在撤销、重做、删除各处顺手改视图（按情况列，会漏）；订阅文档的变动去改写视图。

## 定了的

- user：「好，你做第一刀」。
- 存着的路指空、人被挪到外面一层的那一下，提示行说一句：user「说」。
- 第二刀（工具的上下文里「这一层」不再可能是空）：Fable 说以后碰到顺手删，user：「这个我倒是建议这条线的第二刀修」。

## 第一刀做出来的样子（v0.23.103）

- 读法只有一处 = `src/user-space/interaction/active-path.ts` 的 `readActivePath` / `activePath`：存着的路从根往下走，走得通的最长一段（「走得通」照 `assetAtPath`）。存着的那一格不改写；部件回来了（重做）人又在它里面。
- 交互的组装、动作门、交互内核都问它；总接线经 `interaction.layerPath()` 拿，「现在在哪一层变了」= 这条路和上一次同步点的不一样（视图被写了，或者文档变了）。
- 交互内核：存着的路从通变成不通的那一下说「原来所在的部件不在了，回到外面一层」。
- 「选」不动：递给它走不通的路照旧抛（路是叫的人递的）。
- 测试 `test/active-path.test.ts`：撤销之后在外面一层、单击不抛；重做又在里面；守卫 = 新程序里 `get(ACTIVE_PATH` 只出现在 `active-path.ts`。
- 没测的：回到文件的样子、从大纲窗删掉或者炸开所在的那一层（走的是同一个读法，没有单独的用例）。

## 第二刀的施工单（做了；Claude Fable 5.2 写给施工的会话）

意图：工具、手势、右键的项拿到的上下文（`ToolCtx`，`src/user-space/tools/tool.ts`）里，「场景」和「现在这一层」不再可能是空。第一刀之后，场景读得出来时现在这一层一定走得通；剩下唯一会空的情况是场景本身读不出来，这一种只在底座一处挡住，不交给每把工具各自想。不改行为。

做法：
1. `ToolCtx.scene` 的类型从 `EditorScene | null` 改成 `EditorScene`，`ToolCtx.layer` 从 `Guid | null` 改成 `Guid`。
2. 底座（`src/user-space/tools/base.ts`）的 `ctxOf` 是唯一造上下文的地方：场景读不出来时不造。各个入口（按下、悬停、右键、键、把手、前提、小页）开头问一次「造得出来吗」，造不出来 = 这一下什么都不做，提示行说一句「这里没有能读的编辑器场景」（`default-selection.ts` 现成的那一句，搬到底座，只留一处）。造得出来而 `assetAtPath` 交回 null = 抛（第一刀保证走不到；抛出来说明有人绕过了 `active-path.ts`）。
3. 跑 `npm run typecheck`，编译器指出来的每一处「这一层是空 / 场景是空」的分支（`ctx.layer === null`、`!ctx.layer`、`ctx.layer!`、`ctx.scene!`、`if (!ctx.scene)`……）逐处删掉：留下走得通的那一支。动手前数过的：`actions.ts` 12 处、`default-selection.ts` 8 处、`paint/brush.ts` 4 处、`base.ts` 4 处、`area-select.ts` 1 处，`src/freeform/tools/` 里还有写法不一样的没数。
4. 交互的动作门（`src/user-space/interaction/actions.ts`）自己的 `layerNow()`、`sceneNow()` 同样：进门处查一次场景，里面各个动作不再各说各的「现在这一层走不通」。
5. 提示行里「这一层走不通」「现在这一层走不通」这一类句子，删到只剩底座那一句；`grep -rn "走不通" src/user-space src/freeform/tools` 对一遍（「选」、元婴、老程序里的不动）。

不做的：不动「选」（`src/systems/select/`）和任何系统层的东西；不动 `active-path.ts` 的读法；不顺手整理别的。拿不准一处分支删了行为变不变 = 留着、在工单这一节末尾记一行。

验法：类型检查 + `npm test` 绿；不新写测试（`test/active-path.test.ts` 已经在）。筑基类的整理：`bash scripts/ship-main.sh <分支> --local` 合进 main 就停，不升号、不推开发版。收工时在这一节末尾写一行：跑了哪一档、结果、在哪个提交上。

### 第二刀做出来的样子（2026-12-14，Claude Opus 5.5）

- `ToolCtx.scene` = `EditorScene`，`ToolCtx.layer` = `Guid`。底座 `ctxOf` 读不出场景 = 抛，`assetAtPath` 交回 null = 抛（说有人绕过了 `active-path.ts`）。
- 底座的入口（`pointer`、`enterShortcutTool`、`key`、`confirm`、`secondary`、`context`、`keyItems`、`gestureKey`、`gestureWheel`、`setOption`、`setSnap`、`axisEdit`、`retypeLast`）开头问 `noScene()`：造不出来 = 手势开着就取消、这一下什么都不做、提示行说 `NO_SCENE`「这里没有能读的编辑器场景」（从 `default-selection.ts` 搬到 `base.ts`，导出，全仓只这一个字符串）。把手、小页那一栏（`pullHandles`）造不出来 = 不出。`cancel`、`setTool`、`layerChanged` 不碰上下文，不查。
- 动作门 `actions.ts`：`run` 开头查一次场景（撤销、重做照做），过了门 `sceneNow()`、`layerNow()`、`selNow()` 都有值；各个动作里「现在这一层走不通」的分支和那一句都删了，全选的 try/catch 也删了（`wholeLayerCalls` 只在路走不通时抛）。`layerAsset()`、`optionContext()`、`anySelected()` 是交互内核问的读法，场景读不出来照旧交 null / 空。
- 大纲窗的图层页、UV 的读数在 `layerAsset()` 交 null 时说的那一句换成 `NO_SCENE`（现在 null 只剩场景读不出来这一种）。
- 删掉的分支：`tools/` 里 `default-selection.ts`、`area-select.ts`、`hierarchy-items.ts`、`origin.ts`、`transform.ts`、`paint/brush.ts`、`preselect.ts`、`context-menu.ts`；`freeform/tools/` 里 `create.ts`、`erase.ts`、`extrude.ts`、`inset.ts`、`knife.ts`、`layer-points.ts`、`shrink-fatten.ts`。
- 没动：`LastStepEdit.repeat` 的 `layer: Guid | null`（马后炮模块的口，不在 `ToolCtx` 里）；物件设置窗口自己的读法（注释里还写着「走不通」）；`kernel.ts` 第一刀那一句。
- 验：`npm run typecheck` 过；`npm test`（一分钟那一档）1136 过、0 红、红线守卫过、画画内核 655 过；提交 = 分支 `active-path-2` 合进本地 main 的那一个（下一行）。
- 提交：`fae57dce`（第二刀）。

## 留给 Fable 审的（2026-12-14，user：「先不动，记账让fable审，也许其他地方要用到，或者是我可以留出来的，或者为了完备性」）

- 马后炮「再做一次」（Shift+R）的口，`layer` 参数的类型还是「可以是空」：`LastStepEdit.repeat(values, layer: Guid | null)`（`src/user-space/tools/tool.ts`）、`last-step-edit.ts` 的 `repeat(layer)`、动作门 `ActionDeps.repeatLast`。第二刀之后唯一叫它的地方（动作门 `repeat.last`）传的一定有值，「是空」那一支走不到；各把工具的实现拿它和落定那一刻的那一层比，是空也只是交回「没有能做的」。
  - 要 Fable 定的：收窄成 `Guid`，还是留着。留着的理由 user 提了三种：别的地方以后可能要用（不经动作门叫）；有意留出来的口；为了完备。
  - **审的结论（2026-12-15，Claude Fable 5.2；user：「你现在接一下，看一下变化，然后开始做」）：收窄成 `Guid`，做了。** 依据：① 用户态里「现在在哪一层」只有 `active-path.ts` 一处读法，场景读得出来时一定有值；以后不经动作门的调用处能拿到空的只有场景读不出来这一种，照第二刀在入口挡、说 `NO_SCENE`，不往工具里传。② 空在这个口上没有自己的意思：十处实现都只拿它和落定那一刻的那一层比，空和「换了一层」走同一支，提示行说的是「现在没有能做的选区」，对场景读不出来是错的一句。③ `ToolCtx.layer` 已经是 `Guid`，这个口还写可以空 = 「这一层能不能是空」有两处说法。改的：`tool.ts` 的 `LastStepEdit.repeat` 和它的注释、`last-step-edit.ts` 的 `repeat`、`actions.ts` 的 `ActionDeps.repeatLast`、`transform.ts` / `extrude.ts` / `shrink-fatten.ts` 里三个内部函数的参数；实现一行没动，行为不变。跑了：类型检查过（只动类型标注，没跑全套）；分支 `repeat-layer-narrow`，合进本地 main，没升号、没推。
  - 看到没做的：「换了一层就不能再做一次」在十处实现里各比一次。可以收进马后炮模块、把 `layer` 参数整个拿掉，但那样就定死了「再做一次不跨层」（Blender 的 Repeat Last 换了物体照样对新的选区做）；要不要跨层没有谈过，所以参数留着。
- 物件设置窗口的注释照第一刀、第二刀改了（它问的「现在在哪一层」本来就是 `active-path.ts` 那一处读法），代码没动。
