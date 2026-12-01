# 三维 · 界面的口和适配器（提案）

> created 2026-12-01 by Claude Fable 5.2 · as-of 三维仓本地 main 3e26096b（新程序 v0.19.163）
> user 12-01：「catsup 看一下大局图，交互的大局图，以及家族规矩，然后看一下对交互和UI接口的调查，和blender对标，然后提案一下接口adapter抽象的设计。深模块窄接口，无知和单一职责」
> 状态：**提案，user 没拍，不照它施工**。「界面的口」「字段」「项」「提示」是提案里用的叫法（后三个是大局图和代码注释里已经在用的词），进不进词典由 user 定。
> 依据：大局图 `ai-docs/20261130-big-picture.svg`；交互系统的大局图 `ai-docs/20261130-interaction-system-big-picture.svg`；缝的统计 `ai-docs/20261130-interaction-kernel-ui-seams.md`（as-of 89973c24；之后 UX 表第 19 件拆线删了工具选项那一条和落定后的小窗）；交互的大局 `ai-docs/20261130-interaction-big-picture.md`；讨论日记 `ai-docs/talks/20261130-gesture-base.md` 第二十五到三十九轮；源码 `src/interface/tools/base.ts`、`tool.ts`、`src/app/boot.ts`、`key-actions.ts`、`context-popup.ts`、`src/interface/workbench/`、`src/controller/tool-config.ts`、`keymap.ts`。
> Blender 那一栏：2026-12-01 对着 GitHub 上 `blender/blender` main 分支的源码核过（文件名写在第二节）。

## 〇、一页看完

1. **界面零件和交互内核之间只过三种东西**：字段（一格带声明的值）、项（点一下做一件事）、提示（提示行上的一句话和键帽）。照 Blender：界面代码里的一格只有「属性的一格」和「操作的一格」两种，界面代码不写行为。
2. **界面的口只有四个成员**：`display`（界面要显示的状态）、`cursor()`（哪几栏变了）、`set(主人, 键, 值)`（改一个字段）、`act(项的 id)`（点了一项）。往外沿用现在的「状态 + 账」，往回从「三种落点、十几条路」收成两个动词。
3. **深在 `set` 和 `act` 后面**：值写到哪（配置 / 只管这一下的手势 / 刚落定的那一步）、手势里能不能做、拿还是借、即时命令跑一步、命令说的话翻成一句提示、撤销钮亮不亮，全部在交互内核里，界面那一侧一条都不知道。
4. **适配器是界面那一侧唯一认识口的地方**：把 `display` 的每一栏翻成界面小部件的输入，把小部件的事件翻成 `set` / `act`。适配器里不许有规则。
5. **两条守卫**：界面那一侧不许 import 工作台、文档、系统层、交互内核的内部；口上只过普通数据，不过函数。
6. 缝的统计第四节的十四处逐条对过（第七节）：十处由口收掉，三处不归适配器（键盘的分派、键表的上下文、输入闸，归输入那一侧），一处留在界面那一侧（左栏「用过」的记忆）。
7. 要 user 定的六件在第九节。

## 一、现状里的结构问题（照缝的统计）

- **往外统一，往回分散。** 往外只有一个出口：底座的 `state`（14 栏）加 `cursor()`。往回没有对应的入口：界面零件收到点击，就去够得着的地方直接改，落点三种——底座的口、直接写工作台的键、直接跑文档的命令。
- **值住在工作台，谁都写得到，所以规矩可以被绕过。** 「手势中改 = 空心，只管这一下」只在经底座的那几条路上成立；直接写工作台的那几条路不守。
- **谁跑命令谁说话。** 右键弹出、`src/app/key-actions.ts`、壳各跑各的命令、各往提示行说一句，提示行有四个说话的；「命令说的话 → 一句提示」的对照写了三份。
- **底座的 `state` 里混着两个去处的东西**：9 栏给界面零件，5 栏（`snap`、`guides`、`preselect`、`handles`、`area`）是画面上的标记，去处是画风和渲染引擎，由壳转手。
- **规则住在壳和界面零件里**：换工具靠左栏的 `sync()` 转手、「借着哪把」由左栏自己推、右键菜单在壳里拼。

归到结构上是一句：**交互内核对界面零件没有口**。底座对外是一张宽的脸（`setTool`、`setOption`、`setSnap`、`changeAfterthought`、`context`、`keyboardStart`、`gestureKey`、`pointer`、`key`……），输入、界面、画面三个去处共用，界面零件还另外拿着工作台和文档。

## 二、Blender 对标：界面和内核之间有哪几种来回

| Blender 里的东西（源码里的名字） | 做什么 | 三维现在 | 提案里对应 |
|---|---|---|---|
| 属性的一格：`uiLayout::prop(PointerRNA *ptr, …)`（`UI_interface_layout.hh`） | 界面上的一格绑着「哪样东西的哪个属性」。种类、名字、范围、单位、枚举有哪几项都从属性的声明来；写经属性系统，写完发通知 | 声明 = 配置表的 `OptionDef`；值 = 工作台的 `tool_options`；改的路四条 | 字段 + `set` |
| 操作的一格：`uiLayout::op(opname, …)`，菜单 `uiLayout::menu(…)` | 界面上的一格绑着一个操作的名字和参数；点 = 照名字叫操作 | 右键弹出的项带着 `calls()`，界面零件自己跑 `doc.runGesture` | 项 + `act` |
| 键表项 `wmKeyMapItem`（`idname` + `properties` + 键） | 键 → 操作的名字和参数。键、菜单、钮、搜索最后都是 `WM_operator_name_call` | 键表认出动作 id，之后分在壳的 `keydown` 那一串和 `key-actions.ts` 里做 | 键表认出的动作和 `act` 进交互内核里同一个门（键盘本身归输入那一侧） |
| 操作类型 `wmOperatorType`：`name`、`description`、`poll`、`invoke`、`modal`、`exec`、`cancel`、`ui`、`get_name`（`WM_types.hh`） | 一格叫什么、灰不灰（`poll`）、说明，都从操作的登记来，界面不自己判 | 灰不灰、叫什么分在工具、`key-actions.ts`、`tool-faces.ts` | 项上的 `label`、`disabled`（带原因） |
| 报告和状态栏：`uiTemplateReportsBanner`、`uiTemplateInputStatus`、`WorkspaceStatus::item(…)`（`ED_screen.hh`、`UI_interface_c.hh`） | 操作往一份报告里写；状态栏一处显示：现在能按什么、刚才的结果 | 提示行四个说话的 | 提示，只有交互内核写 |
| 通知：`WM_event_add_notifier`；按属性订阅 `WM_msg_subscribe_rna`（`wm_message_bus.hh`） | 数据变了发通知，界面才重画 | `cursor()` + 同步点（每帧取「哪几栏变了」） | 沿用 |
| 改最后一步：`template_operator_redo_properties`、`WM_operator_repeat_last` | 把最后那个操作的属性再画一遍；改一格 = 撤掉、换参数重做 | 底座的 `after` + `changeAfterthought` | 字段，主人 = 刚落定的那一步 |
| 工具的登记：`bToolRef`（`idname`、`idname_fallback`、`properties`）+ `bToolRef_Runtime`（`keymap`、`gizmo_group`、`cursor`、`keymap_fallback`）；左栏照 `ToolDef` 的清单画，点一格 = 操作 `wm.tool_set_by_id` | 一把工具 = 一条登记；工具的选项存在工具的 `properties` 里；左栏不写行为 | `Tool` 模块 + 配置表 + `tool-faces.ts` + 放置表；换工具 = 左栏写工作台的 `tool` 键 | 左栏的一格 = 项；点 = `act` |
| 右上角的导航：gizmo 组 `VIEW3D_GGT_navigate`，每个 gizmo 用 `WM_gizmo_operator_set` 绑一个操作（`VIEW3D_OT_rotate`、`view_axis`……） | 导航的方块不是界面的钮，是 gizmo；按下去也是叫操作 | `src/app/view-column.ts`（DOM），自己判点和拖，直接改相机 | 先留在界面零件，动作经 `act` 回去（第八节第 4 条） |

**从 Blender 看到的三条规律**

1. 界面代码里的一格只有两种：属性的一格、操作的一格。界面代码不写行为，也不知道一格后面做什么。
2. 所有入口（键、菜单、钮、搜索、gizmo）最后都是「照名字叫一个操作，带参数」，过同一个「能不能做」，结果进同一份报告。
3. 一格叫什么、灰不灰、范围多大，都从登记（属性的声明、操作的登记）来，界面只排版。

**不照 Blender 的两处**

- Blender 的界面代码画的时候直接读上下文和数据。三维的规矩是界面不拿东西：开账，在同步点取变了的那几栏（user 1.709 / 1.710）。所以往外沿用「状态 + 账」，不做成界面去读的口。
- Blender 的操作把改数据（`exec`）和手势（`invoke`、`modal`）合在一样东西里。三维分三层：命令、工具、入口（讨论日记第二十六轮）。所以口上不出现命令：界面交回的是项的 id，照 id 做什么是交互内核的事；运行时没有人读命令的登记（user 11-30：「命令的读：不要这个口」）。

## 三、提案：界面的口

### 3.1 口上过的三种东西

| 东西 | 是什么 | 仓里已有的雏形 | 界面那一侧拿它做什么 |
|---|---|---|---|
| **字段**（field） | 一格带声明的值：主人、键、声明（种类、名字、取值或范围、单位、图标）、现在的值、是不是只管这一下（空心）、是不是只读 | 配置表的 `OptionDef` + 界面小部件 `src/app/ui/field-control.ts`；落定后小窗的 `Afterthought.fields` | 照声明画一格；人改了 = `set(主人, 键, 值)` |
| **项**（item） | 点一下做一件事：id、名字、图标、提示、状态（常驻的那把 / 借来的那把 / 开着）、灰着（带原因）、点开的一组（一层） | 右键弹出的 `SelectionWindowItem` + `src/app/ui/popup-menu.ts`、`capsule.ts`；老程序的 `HudItem`（`src/app/ui/hud-model.ts`：桌面工具栏和 VR 手腕面板吃同一份） | 画成钮或菜单的一行；人点了 = `act(id)` |
| **提示**（status） | 提示行上的东西：一句话、按什么做什么的键帽、锁、打的数 | 底座的 `hint`、`keys`（`KeyHint`）、`locks`、`typing` | 只显示 |

- 屏幕上每一处都是这三种东西的清单：左栏 = 项；工具仪表盘 = 字段（含三个对齐图标、马后炮那一格）；右键菜单、以后的空格搜索 = 项；撤销、重做、保存、缩放到全部这些钮 = 项；提示行 = 提示。
- 一种东西只有一种往回的动词：字段 → `set`，项 → `act`，提示没有往回。

### 3.2 口的四个成员（提案的接口；现状的接口 = `api/src/interface/tools/base.d.ts`）

```ts
// src/interface/interaction/ui-port.ts —— 只有类型，归交互内核。
import type { OptionDef, OptionValue } from "…/tool-config.ts";

export interface Field {
  readonly owner: string;      // 主人：一把工具的 id、一个设置组、刚落定的那一步
  readonly key: string;
  readonly def: OptionDef;     // 声明：种类、名字、取值 / 范围、单位、图标
  readonly value: OptionValue;
  readonly once: boolean;      // 空心：只管这一下
  readonly readOnly?: true;    // 只读（减自由度的那个对齐图标）
}
export interface Item {
  readonly id: string;         // 界面原样交回；界面可以照 id 把一项摆到某个位置，不解释它做什么
  readonly label: string;
  readonly icon?: string;
  readonly hint?: string;
  readonly state?: "held" | "lent" | "on";   // 常驻的那把（实心）/ 借来的那把（空心）/ 开着
  readonly disabled?: string;                // 灰着，写明为什么
  readonly children?: readonly Item[];       // 点开一组，只认一层
}
export interface Status {
  readonly text: string;                     // 工具的提示，或者刚才那一下的结果
  readonly keys: readonly { readonly keys: string; readonly does: string }[];
  readonly locks: { readonly axis: "x" | "y" | "z" | null; readonly plane: "xy" | "yz" | "xz" | null };
  readonly typing: string | null;
}
/** 界面要显示的状态。栏目是第一版的草案；定下来的是「每一栏只由三种东西组成」。 */
export interface UiDisplay {
  readonly rail: readonly { readonly id: string; readonly pinned: readonly Item[]; readonly pool: readonly Item[]; readonly budget: number }[];
  readonly lent: Item | null;                // 左栏底部借来的那一格
  readonly fixed: readonly Item[];           // 常驻的钮：撤销、重做、保存、缩放到全部……
  readonly dashboard: readonly Field[];      // 这一刻手上那把工具的字段 + 对齐
  readonly lastStep: null | { readonly title: string; readonly fields: readonly Field[] };
  readonly popup: null | { readonly n: number; readonly x: number; readonly y: number;
    readonly capsule: readonly Item[]; readonly more: readonly Item[]; readonly menu: readonly Item[] };
  readonly status: Status;
}
export interface UiPort {
  /** 往外：一份算出来的只读数据。 */
  readonly display: UiDisplay;
  /** 往外：开一本账，在同步点取「哪几栏变了」。 */
  cursor(): { take(): ReadonlySet<keyof UiDisplay> | null; close(): void };
  /** 往回：改一个字段。写到哪由交互内核照主人和这一刻的状态定。 */
  set(owner: string, key: string, value: OptionValue): void;
  /** 往回：点了一项。做成没成、说什么，从 display.status 出来。args 只给连续的量用（右上角拖着转视角）。 */
  act(id: string, args?: Readonly<Record<string, number>>): void;
}
```

### 3.3 每个成员后面藏着什么

**`set(主人, 键, 值)` 后面**
- 手势外改 = 实心，写进配置；手势中改的是手势那把工具 = 空心，只挂在手势上，照光标最后的位置补一帧；主人是刚落定的那一步 = 把历史最上面那一步重新打开、换参数、再落定。
- 照声明查值、夹范围；几把工具共用的值转到共用的那一组。
- 值放在哪个家（文件 / 本机 / 库）、什么时候存，归配置。

**`act(id)` 后面**
- 手势里哪些能做、哪些不做。
- 一项是拿一把模式工具、借一把快捷工具，还是一条基于选区的即时命令；借的时候先查合法选区再起手，还是先借着等下一下。
- 即时命令 = 开一个手势、跑、落定，一步进撤销；被拒 = 什么都不变。
- 命令说的话翻成一句提示：全仓一张对照表（现在三份）。
- 撤销、重做也是项；做完之后两颗钮灰不灰跟着 `display.fixed` 变。
- 右键弹出里的项要跑的调用留在交互内核里，照 id 找；弹出什么时候作废由交互内核定。
- 没做的工具回一句「还没做」。

**`display` 后面**
- 「借着哪把」明写在项的 `state` 和 `lent` 里，界面不再自己推。
- 仪表盘上这一刻露哪几个字段（照工具、照选区的样子）由交互内核挑好。
- 右键菜单交出去之前已经拼好（自由建模挂的命令登记进交互内核，壳不拼）。

### 3.4 口上不过的东西

- 命令、命令的调用、文档、读文档的口。
- 工作台的键。
- 函数：现在右键弹出的项带着 `calls()` 交到界面零件手里；口上的项只有数据。
- 画面上的标记（吸附点、引导线、预选、gizmo 的样子、框选的框）：去处是画风，另一个口（第八节第 6 条）。
- 设备事件和键盘：归输入那一侧。
- DOM、像素尺寸、颜色。

## 四、适配器

- **在哪**：`src/interface/ui-adapter/`（讨论日记第三十六轮拍的目录）。对壳只有一个入口：把口和页面上的几个位置递进去，装好全部界面零件。
- **界面那一侧三层**：界面小部件（`src/app/ui/` 的弹出菜单、胶囊、字段、图标……只吃自己的输入和回调）← 适配器（认识口和小部件）← 口。
- **适配器做的事只有两样**：`display` 的一栏变了 → 换成对应零件的输入；零件报了一次点击或改值 → `set` / `act`。同步点（现在的 `src/app/ui-sync.ts`）归适配器。
- **适配器里可以有的**：排版的记忆——这次会话左栏哪几把用过、「…」开没开、弹出的东西摆在光标哪一边、菜单的开和关。
- **适配器里不许有的**：读文档、跑命令、写工作台、判断手势在不在、判断能不能做、拼提示行的话、拼右键菜单的内容。
- **壳（`src/app/boot.ts`）剩下的**：装配——建文档、工作台、交互内核、渲染引擎、输入抽象层，把口递给适配器。
- 以后 VR 的左手调色盘和手腕面板 = 对着同一个口写的第二个适配器，交互内核不改（老程序 `HudModel`「同模型两渲染器」的做法）。
- user 11-30 说的「以后把适配器划给界面零件之后让他优化」：适配器整个可以重写，只要对着口。

## 五、无知和单一职责

**谁认识谁**

| 谁 | 认识 | 不认识 |
|---|---|---|
| 交互内核 | 口的类型（自己定的）、配置、gizmo、拾取、命令的名字 | 适配器、DOM、屏幕上哪个零件在哪、长什么样 |
| 适配器 | 口的类型、界面小部件 | 文档、命令、工作台的键、拾取、手势的规则、值住在哪个家 |
| 界面小部件 | 自己的输入和回调 | 口、交互内核、文档 |
| app 壳 | 都认识，只做装配 | 不写规则 |

**每样知识的主人**

| 知识 | 主人 |
|---|---|
| 点一项之后做什么、能不能做、为什么不能 | 交互内核 |
| 一个值写到哪、是不是只管这一下 | 交互内核（放在哪个家归配置） |
| 提示行说什么 | 交互内核（只有一个说话的） |
| 屏幕上每一处放哪些字段、哪些项 | 交互内核（照放置表、配置表、工具的登记） |
| 一项长什么样、摆在哪、折不折、菜单开没开 | 适配器和界面小部件 |
| 键 → 动作 | 键表（交互内核那一侧）；键盘事件从输入那一侧进 |

## 六、守卫

1. **import 的守卫**（照 `test/workpiece-view-imports-guard.test.ts` 的做法）：`src/interface/ui-adapter/` 和界面小部件只许 import 口的类型文件和界面小部件；不许 import `src/document-model`、`src/systems`、`src/derived-data`、`src/freeform`、`src/interface/workbench`、交互内核别的文件。交互内核不许 import 适配器和 `src/app`。只点名放过装配的 `src/app/boot.ts`。
2. **口上只过普通数据**：`UiDisplay` 的类型里没有函数（类型检查时断言一次）。

有了第 1 条，界面那一侧够不着工作台和文档，第一节的「绕过」在结构上不成立，不靠自觉。

## 七、对照缝的统计第四节的十四处

| 第几处 | 现在 | 提案之后 |
|---|---|---|
| 1 提示行四个说话的 | 底座、壳的 `pageNote`、`key-actions.ts` 的 `say`、`context-popup.ts` 的 `sayAfter` | 只剩 `display.status`；三处的话收成交互内核里的一张对照表 |
| 2 键盘的分派在壳里 | `boot.ts` 的 `keydown` 那一串 | 不归适配器。归输入那一侧：键事件进交互内核，键表认出的动作和 `act` 进同一个门 |
| 3 换工具靠左栏的 `sync()` 转手 | 左栏写工作台的 `tool` 键，再在同步里叫 `base.setTool` | 左栏只 `act(项)`；「手上的工具」由交互内核写配置 |
| 4 「借着哪把」界面自己推 | 左栏照 `gesture.tool !== tool` 推 | `display.lent` 和项的 `state` 明写 |
| 5 改工具选项四条路、改吸附两条路 | 只有经底座的守「手势中 = 空心」 | 界面只有 `set`；键表的动作（O、[ ]、1 2 3、格点开关）在交互内核里走 `set` 的同一份实现 |
| 6 即时命令三处各跑各的 | 右键弹出、`key-actions.ts`、壳 | 只有 `act`；跑一步、读命令说的话、说一句、撤销钮的状态一处做 |
| 7 右键菜单在壳里拼 | `boot.ts` 的 `withCommands` | 交互内核交出 `popup` 之前拼好 |
| 8 右上角自己判点和拖 | `view-column.ts` 自己量门槛 | 零件留在界面那一侧；点和拖的门槛问输入抽象层同一份规则；动作经 `act` 回去 |
| 9 输入闸没装 | 弹出菜单的 Esc 手接 | 不归适配器。归输入那一侧：界面开着要吃键的面时登记，键先问面 |
| 10 `key-actions.ts` 住 `src/app/`，内容是交互 | 界面那一侧 | 搬进交互内核；里面开弹出菜单的两处（删除的小菜单、选相似）改成交出 `popup` |
| 11 撤销、重做在壳里 | 壳的 `undo` / `redo`，钮自己判什么时候重问 | 两个项；灰不灰是项的 `disabled` |
| 12 键表的上下文在壳里拼 | `boot.ts` 的 `keyCtx`，几项写死 | 跟着第 2 处走，交互内核自己有全部状态 |
| 13 工具选项那一条自己看选区 | UX 表第 19 件拆线时已删 | 仪表盘接上时字段由交互内核挑好交出 |
| 14 左栏的排法和「用过才长出来」 | 排法和记录都在左栏零件里 | 每组常驻哪几把、折叠组里有哪几把、露几格由 `display.rail` 交出；「这次会话用过哪几把」是排版的记忆，留在适配器 |

## 八、口以后会长成什么、反映了什么结构

1. **以后加东西 = 加主人、加项、`display` 多一栏，不加成员。** 工具仪表盘（UX 表第 24、30 件）= `dashboard` 里多几个字段；右键菜单分三份（第 23 件）、空格搜索（第 31 件）= 多几张项的清单；借来的那把（第 21 件）= 项的 `state`；保存钮 = `fixed` 里一项；物体的属性面板（第 35 件）= 主人是一个物体的字段，`set` 落成一条命令。
2. **提案的分界**：四个成员和三种东西的形状改动要 user 批；`display` 多一栏、多一个主人、多一项不用批。这一条是规矩，要 user 点头才算。
3. **大清单不走 `display`。** 层级窗口的树、素材架、图库是随模型涨的清单，`display` 是小的、每次整栏换的状态。大清单照「显示」的做法自己订阅派生数据，到做层级窗口那一件时另定口。属性面板的字段接得住，树接不住。
4. **右上角的视图方块**：Blender 里是 gizmo，不是界面的钮。提案的默认是先留在界面零件，拖着转视角经 `act` 带量回去（`args` 现在只有这一个用处）；改成 gizmo 之后 `args` 可以拿掉。
5. **键盘的分派和输入闸不在提案里**，但口的好处要等键盘也进同一个门才完整：现在散开的事（即时命令、换工具）大多从键盘进来（缝的统计第六节规律 4）。
6. **底座对外的脸照去处分成三个口**：输入的口（指针和键进来）、界面的口（这一份）、画面的口（画面上的标记：`snap`、`guides`、`preselect`、`handles`、`area` 加账；壳里的 `overlay` 那一段和颜色角色表搬到画风那一侧）。交互系统的大局图上黑箱四周的每根箭头对应一个口，每个周边只看得见自己的口。
7. **提案不定的**：交互内核里面用注册表还是状态机（口只要求照 id 找得到一项）；设置组分哪几组、吸附和取整共用还是各记；`display` 每一栏最后的样子（user 11-30：显示的状态归 UX，抽象是 UI 那一轮的事——提案只定每一栏由三种东西组成）。

## 九、要 user 定的

1. **口的形状**：往回只有「改一个字段」「点一项」两个动词，界面那一侧只点名、不解释。定了 → 仪表盘、右键菜单分三份、空格搜索、借来的那把都从一个门进；不定 → 每做一个新零件，就多一条绕过底座直接写工作台或者跑命令的路。
2. **import 的守卫**：界面那一侧不许 import 工作台、文档、系统层。定了 → 现在 7 个文件的 import 要改走口，`key-actions.ts` 搬进交互内核；不定 → 口只是约定，绕得过。
3. **哪些改动要批**（第八节第 2 条）：成员和三种东西的形状要批，多一栏、多一个主人、多一项不用批。
4. **右上角的视图方块**：先留在界面零件（默认），还是到 gizmo 那一轮照 Blender 改成 gizmo。
5. **名字**：「界面的口」「字段」「项」「提示」；代码里 `UiPort`、`Field`、`Item`、`Status`。
6. **先后**：提案建议排在 UX 表第 21 件（借来的那把）前面——第 21、23、24、30、31 件每一件都要加往回的路，先有口就只接一次。没有落进 UX 表。

## 十、点头之后的施工先后（草案，不是工单）

1. 立口的类型；交互内核实现 `set` / `act` / `display`：把 `key-actions.ts`、`context-popup.ts` 里跑命令的部分、壳里的撤销、全选、扩缩选、软选择收进去；提示行只剩一个说话的。
2. 立适配器：`boot.ts`「界面零件」那一段、`context-popup.ts`、`view-column.ts` 的接线搬进 `src/interface/ui-adapter/`；装 import 的守卫。
3. 画面上的标记分出去（画面的口）。
4. 键盘的分派搬进交互内核（输入的口），输入闸一起定。

第 1、2 步是界面的口本身；第 3、4 步是另两个口，可以分开排。四步都不改命令、不碰数据基座。
