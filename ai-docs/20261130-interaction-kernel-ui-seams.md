# 三维 · 交互内核和界面零件之间的缝（现状统计）

> created 2026-11-30 by Claude Opus 5.5 · as-of 三维仓本地 main 89973c24
> user 11-30：「catsup 做个体力活，整理统计一下交互内核和ui的缝。先看大局图，然后看交互的大局图」「统计好了落ai-docs」。
> 依据：大局图 `ai-docs/20261130-big-picture.svg`（用户态里「交互」「界面」两格）；交互系统的大局图 `ai-docs/20261130-interaction-system-big-picture.svg`（最上一层「界面零件（经一个薄的适配器）」和核心层「交互内核」之间那两根箭头：往外交「界面要显示的状态」，往回收「人在界面上点了什么」）。
> 范围：只算新程序（从 `src/app/boot.ts` 打包进去的 202 个文件；用 esbuild 的 metafile 数的）。只统计、不提改法；哪些算缝、怎么分组是 AI 的整理。

## 〇、一页看完

1. **import 的方向是干净的**：交互那一侧（`src/interface`、`src/controller`、`src/freeform/tools`、`src/view` 的把手）没有一个文件 import 界面零件。反过来，界面那一侧有 7 个文件 import 交互那一侧（第一节）。
2. **那个薄的适配器现在不存在**：接缝全在 `src/app/boot.ts`（513 行）里手接，加上 `src/app/key-actions.ts`、`tool-strip.ts`、`afterthought-panel.ts`、`context-popup.ts`、`view-column.ts` 各自直接拿底座（`openToolBase` 交出来的 `ToolBase`）、工作台、文档。
3. **往外（界面要显示的状态）只有一条路**：底座的 `state`（14 栏）+ `cursor()`（报哪几栏变了），界面零件在同步点（`src/app/ui-sync.ts`，每帧一次）取。这一条路是统一的（第二节）。
4. **往回（人在界面上点了什么）有很多条路**：换工具、改工具选项、改吸附、即时命令、撤销、相机，各自有两到三条并行的路，有的经底座、有的绕过底座直接写工作台或者跑文档的命令（第三节）。
5. 第四节列出十四处「规矩住在壳里或者分了岔」的地方，是以后收适配器时要一处处对的账。

## 一、import 的边（界面 → 交互）

| 界面那一侧的文件 | import 交互那一侧的什么 | 拿来做什么 |
|---|---|---|
| `src/app/key-actions.ts`（18.6 KB） | 工作台的键、配置表、拾取范围、工具的样子、手感常数、`select-extra`；还 import 选的系统、拾取、元婴的 expansion | 键表认出来的动作 → 跑什么（第四节第 10 条） |
| `src/app/tool-strip.ts` | 工作台的键、配置表（`optionEntries` / `optionRow` / `withOption`） | 工具选项那一条 |
| `src/app/afterthought-panel.ts` | `ToolBase` 的类型 | 落定后改参数的小窗 |
| `src/app/context-popup.ts` | `ToolBase`、`SelectionWindowItem` 的类型 | 右键弹出 |
| `src/app/view-column.ts` | 手感常数 `VIEW_GIZMO_DRAG_SLOP_PX` | 右上角那一列自己判点和拖 |
| `src/app/ui/field-control.ts` | 度量衡 `src/controller/units.ts` | 数值格显示单位 |
| `src/app/input-dom.ts` | 输入闸的规则 `src/controller/input-gate.ts` | 弹出菜单登记「面」 |

交互 → 界面：**0 条**。`src/app/boot.ts` 两边都 import（它是总接线，不算在两边里）。

## 二、往外：底座的 state 每一栏谁在读

底座的 `ToolState` 一共 14 栏，`cursor().take()` 报哪几栏变了。

| 栏 | 读它的界面零件 / 壳 | 位置 |
|---|---|---|
| `tool` | 左栏（亮哪格、记「用过」）、工具选项那一条、键表的上下文、笔要不要重按 | `boot.ts:351`、`:358`；`tool-strip.ts`；`boot.ts:179`、`:213` |
| `gesture` | 左栏（借来的那把画空心框）、撤销钮、提示行、壳里各处「手势里不做」的判断、键表的上下文 | `boot.ts:359`、`:385`、`:428`、`:204`、`:213`；`key-actions.ts:216` |
| `locks` | 提示行 | `boot.ts:420` |
| `typing` | 提示行、键表的上下文、Esc 退一层 | `boot.ts:421`、`:213`；`key-actions.ts:251` |
| `hint` | 提示行 | `boot.ts:421` |
| `keys` | 提示行下面那一排键帽 | `boot.ts:413` |
| `snap` | 画面（吸附小球、拾取高亮） | `boot.ts:141`、`:149` |
| `guides` | 画面（锁轴线） | `boot.ts:133` |
| `preselect` | 画面（预选） | `boot.ts:145` |
| `handles` | 画面（gizmo 把手；壳叫 `handleDraw` 按相机算像素） | `boot.ts:151` |
| `area` | 框选 / 套索那一圈（DOM 里的 `#lasso` SVG） | `boot.ts:394` |
| `after` | 落定后改参数的小窗 | `afterthought-panel.ts` |
| `selectionWindow` | 右键弹出 | `context-popup.ts` |
| `once` | 右上角吸附钮（空心）、G G 沿边滑 | `boot.ts:473`；`key-actions.ts:228` |

- 14 栏里 4 栏（`snap`、`guides`、`preselect`、`handles`）是画面上的标记，不进界面零件，由壳翻成画风的辅助几何（`boot.ts:131` 的 `overlay`）。翻的时候用到的颜色角色表、吸附小球的像素数住在壳里（`AXIS_ROLE`、`SNAP_ROLE`、`SNAP_MARKER_PX`，`boot.ts:126–129`）。
- `area` 交互系统的大局图把「框选的框」算画面上的标记，现在是界面零件画的 DOM。

## 三、往回：人在界面上做的事各走哪条路

| 人做的事 | 路 | 经不经底座 |
|---|---|---|
| **换工具** | ① 左栏点一格 / 「…」里选一把 → 写工作台的 `tool` 键（`boot.ts:300`）；② 键表 `tool.key:*` → 写工作台的 `tool` 键（`key-actions.ts:222`）；③ 键盘起手 G / R / S / E… → `base.keyboardStart`（`boot.ts:240`，借） | ①② 不直接经：底座跟着工作台换工具这件事写在**左栏的 `sync()` 里**（`boot.ts:368`） |
| **改工具选项** | ① 工具选项那一条 → 直接写工作台 `tool_options`（`tool-strip.ts`）；② 软选择 O、[ ] → 壳直接写工作台（`boot.ts:276`）；③ 拾取范围 1 / 2 / 3 → 直接写工作台（`key-actions.ts:152`）；④ G G 沿边滑 → `base.setOption`（`key-actions.ts:229`） | 只有 ④ 经底座；①②③ 绕过底座，所以手势里改也是实心（写工作台），不走「手势中 = 空心」那条规矩 |
| **改吸附** | ① 右上角吸附钮 → `base.setSnap`（`boot.ts:474`）；② 键表 `grid.toggle` → 直接写工作台 `snap_lock`（`key-actions.ts:248`） | ① 经，② 绕过 |
| **即时命令（第五类）** | ① 右键弹出点一项 → `context-popup.ts` 自己 `doc.runGesture` + 自己拼提示行的话；② 键表的删除、X 小菜单、造面、选连着的、选相似、藏 / 显示、退一层… → `key-actions.ts` 自己 `doc.runGesture`；③ 扩选 / 缩选、全选 / 全不选 / 反选 → 壳自己 `doc.runGesture`（`boot.ts:254`、`:264`） | 都不经底座；三处各写一份「跑一步、看命令说了什么、提示行说一句、撤销钮刷新」 |
| **撤销 / 重做** | 撤销钮、键表、输入抽象层的两指 / 三指 → 壳的 `undo` / `redo`（`boot.ts:204`）→ `doc.undo()` | 不经；底座自己听历史收小窗（`base.ts:246`） |
| **改落定的那一步** | 落定后改参数的小窗 → `base.changeAfterthought` | 经 |
| **右键** | 不在手势里：输入抽象层的 `onContext` → `base.context` → `state.selectionWindow`；手势里：`rightClickInGesture` → 工具通道 `secondary` | 经 |
| **指针** | 输入抽象层 → 工具通道 → `base.pointer` | 经 |
| **键盘** | 壳自己挂 `window` 的 `keydown`（`boot.ts:215`），一串判断之后才到 `base.gestureKey` / `base.keyboardStart` / `base.key` | 一部分经；顺序见第四节第 2 条 |
| **相机** | ① 画布上转 / 平移 / 缩放 → 输入抽象层的 `cam` → 壳的 `camAct` 写工作台；② 右上角视图方块和拖柄 → `camAct`；③ 缩放到全部 / 选区（键表、放大镜）→ `key-actions.ts` 的 `zoom` → `camAct` | 不经（交互系统的大局图已写明现状如此） |

底座对外的口里，`closeAfterthought` 没有人叫（底座自己听历史收小窗）。

## 四、规矩住在壳里或者分了岔的地方（十四处）

1. **提示行有四个说话的**：底座的 `state.hint`；壳的 `pageNote`（撤销 / 重做、扩缩选、全选、软选择、没做的工具）；`key-actions.ts` 的 `say`；`context-popup.ts` 的 `sayAfter`。底座一说话，`pageNote` 让位（`boot.ts:428`）。
2. **键盘的分派在壳里**：指针经输入抽象层，键盘不经。`boot.ts:215` 的顺序：输入框里的不管 → 拦浏览器缩放键 → 手势里先问工具 `gestureKey` → 查键表 → 撤销 / 重做 → 扩缩选 → 全选类 → 软选择 → 键盘起手 → `key-actions.ts` → 剩下的交 `base.key`。
3. **换工具靠左栏的 `sync()` 转手**：工作台的 `tool` 键变了 → 左栏的同步里叫 `base.setTool`。左栏不在了，键表 `tool.key` 也换不了工具。
4. **「借着哪把」是界面自己推的**：左栏照 `gesture.tool !== tool` 推出借来的那把（`boot.ts:359`）。交互系统的大局图里「借着哪把」是黑箱自己的状态，现在底座没有这一栏。
5. **改工具选项四条路、改吸附两条路**，只有经底座的那几条守「手势中 = 空心」（第三节）。
6. **即时命令三处各跑各的**（第三节）：结果的说法三份（`context-popup.ts` 的 `sayAfter` 认 `selectionUnchanged` / `startNotSelected` / `tooFewElements` / `nothingToMerge`；`key-actions.ts`、壳各认一部分）。
7. **右键菜单在壳里拼**：自由建模挂的命令在 `boot.ts:82` 的 `withCommands` 里接到每把工具的 `context` 后面。
8. **右上角那一列自己判点和拖**：`view-column.ts` 用 `VIEW_GIZMO_DRAG_SLOP_PX` 自己量门槛，不经输入抽象层。
9. **输入闸没装**：`installInputDom()` 新程序里没有人叫；弹出菜单仍往闸上登记「面」（`popup-menu.ts:81`）。弹出菜单开着时的 Esc 由 `key-actions.ts:217` 手接，右键弹出自己挂捕获的 `keydown`（`context-popup.ts`），点外面关菜单用 `dismissPress`。
10. **`key-actions.ts` 住在 `src/app/`，内容是交互**：键表动作 → 拾取、选的系统、命令；同时直接开弹出菜单（删除的小菜单、选相似的菜单）。大局图把键表算在「交互」那一格。
11. **撤销 / 重做在壳里**，`canUndo` / `canRedo` 什么时候重问由撤销钮自己判（文档写过、底座的 `gesture` 变了、自己叫过）。
12. **键表的上下文在壳里拼**，几项写死：`walk: "off"`、`mirrorSession: false`、`lockStyle: "axis"`、`actableSelection` = 有没有选区（`boot.ts:213`）。
13. **工具选项那一条自己看选区**：开文档的账、自己叫 `selectionView` 算选区的样子（`boot.ts:508`），变换那一家额外露朝向那一格也在壳里写（`boot.ts:509`）。
14. **左栏的排法和「用过才长出来」的记录住在左栏零件里**：排法读放置表，「用过」只记在这次会话的内存里；底座没登记的工具画成灰色占位（`boot.ts:289–375`）。

## 五、数

- 开了底座的账（`base.cursor()`）的界面零件：9 个（左栏、撤销钮、提示行、框选、画、右上角那一列、工具选项那一条、落定后的小窗、右键弹出）。
- 往回的路：换工具 3 条、改工具选项 4 条、改吸附 2 条、即时命令 3 处、相机 3 条；经底座的只占其中一部分（第三节）。
- 直接跑 `doc.runGesture` 的界面那一侧的地方：`context-popup.ts` 1 处、`key-actions.ts` 多处（`step` / `selectOp` 等）、`boot.ts` 2 处。
- 不经输入抽象层的输入：键盘全部、右上角那一列的拖、弹出菜单和胶囊的点。
