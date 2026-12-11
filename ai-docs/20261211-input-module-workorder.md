# 输入模块施工单（两层 + 音位 + 音系）

> created 2026-12-11 by Claude Opus 5.5 · as-of v0.23.49 · worktree `.claude/worktrees/input-phonemes`（分支 `input-phonemes`）
> 设计 = golden《输入模块的定义》（`ai-docs/golden/输入模块的定义.svg`）；讨论 = `ai-docs/talks/20261211-pen-input-logic-model.md`。
> 目标接口 = `ai-docs/20261211-input-module-proposal.d.ts`（提案头文件；施工里形状变了回写它）。
> user 12-11：「今天没有其他事情，反而可以把交互做了，没有其他问题就开始推进吧，记得开worktree」。

## 一、现在的样子（读代码得出的）

- 现在的输入抽象层已经就是那个「通用抽象设备」：交出去的 = 悬停、按下、点、开始拖、拖、松手、右键、滚轮、多指轻点、视角、键（第二十七轮）。
- `dom.ts` 本来就是硬件驱动层：接线、手指归类（工具 / 视角 / 手掌）、幽灵指针、长按（长按认成右键之后这一下余下的标成 `hold`，已经归它）。
- `press.ts` 两层混着：笔的重按判定、「这支笔报不报压感」是硬件驱动层的；点和拖、连击、按音系挑轻按算不算按下、抬笔宽限是中心化抽象层的。
- 输入模块问交互内核的口有三个：`penPress()`、`longPressMenu()`、`gestureInProgress()`。前两个都是「这一刻的音系」，分成两个口。

## 二、几刀（每一刀行为不变，现有测试照绿；手感靠 user）

| 刀 | 做什么 | 碰的文件 | 状态 |
|---|---|---|---|
| 1 | **两层分目录**：`hardware-driver/`（dom、键盘路由、右键那一半、能打字的控件、滚轮折格、笔）和 `central/`（分点和拖、认设备推交互范式、音位和音系的类型）；`index.ts` 照旧是唯一入口，只做接线 | `src/user-space/input-abstraction/**` | 做了（12-11） |
| 2 | **笔的硬件模型从 `press.ts` 拆出来**：新 `hardware-driver/pen.ts` 管重按判定（调 `controller/hard-press.ts`，老程序也用它，不搬）和「这支笔报不报压感」；中心化抽象层只收「这一样本判到重按在哪一点」「这支笔报不报压感」两样特征，不再碰压力的数 | `press.ts`、新 `pen.ts`、`index.ts` | 做了（12-11）；拿老 `press.ts` 对拍两万串构造的笔事件，交出的一个不差；新测试 `test/input-pen-channel.test.ts` |
| 3 | **音系一个口**：`penPress()` + `longPressMenu()` → `phonology()`，交回 `{ penLight, longPress }`；交互内核照立场表答 | `index.ts`、`kernel.ts`、测试 | 做了（12-11）；`InputReceiver` 从 11 个成员变成 10 个 |
| 4 | 交互范式出机制（user 11-30「这个是用户模型，而不是一个程序里面的机制」，12-11 重申「纯概念不进机制」）：删掉交互范式的类型；快捷工具的两种范式（看起手那一下的设备）搬进立场表；工具能看的只有这一下的设备和用户手上有什么，按设备分的规则只住立场表；手指照现状跟着笔走（user 12-11）。golden 同改 | `central/paradigms.ts`（删）、`stance.ts`、`base.ts`、golden | 做了（12-11） |
| 9 | **重按的整改 + 改名**（12-11 user 定，详见第六节） | 见第六节 | 做了（12-11，v0.23.55；第六节末尾「做出来的样子」） |
| 10 | **刷选的面：刷到看得见的任何地方就算**（单独的工单 `ai-docs/20261211-workorder-circle-select-faces.md`） | `src/systems/pick`、`area-select.ts` | **可以并行发**，不碰输入模块 |
| 8 | **摄像机模块**：驱动层交「视角」（怎么按的、修饰键、dx / dy、捏、那一点），`src/user-space/camera/` 定转 / 平移 / 缩放并读写相机，交互内核只定交不交 | `dom.ts`、`index.ts`、`kernel.ts`、新 `camera/` | **可以发**（第 9 刀之后；也碰 `index.ts`、`dom.ts`） |
| 5 | 立场表 `PEN_PRESS` 改成每把工具自己声明音系 | `stance.ts`、各工具 | 等另一个会话的「笔重按多选」做完再排（同一块） |
| 6 | 菜单、小窗归交互内核（回车不既当键又当确定、点菜单外面那一下吃掉） | `kernel.ts`、输入闸 | 下一轮，和「快捷键、小窗、右键」的讨论一起 |
| 7 | VR：抓住 / 抓拽 / 放开、球形 query | — | 接 VR 时 |

## 三、留在原处的（有意的，不是漏的）

- **抬笔宽限留在中心化抽象层**：只在「轻按 = 悬停」的音系里、报压感的笔才等。要等不等由音系定，驱动层不认识音系，所以放中心化抽象层。宽限里笔又落下 = 接着这一下，接线那一处（`index.ts` 的通道）把这一下落笔照「按着在动」交给笔的硬件模型，重按判定不重来。
- **`gestureInProgress()` 留着**：驱动层要用它定「右键按下就是右键，还是拖成视角」、相机动了要不要补一帧、取消要不要发。它说的是交互内核的状态，不是音系；收不收进音系，等第 6 刀谈右键时一起定。
- **摄像机（user 12-11 问「摄像机操作怎么办，归谁」）**：硬件驱动层判这一下是不是摄像机操作（鼠标右键 / 中键拖、Shift 拖；触屏见过笔之后的单指、双指，笔按着时双指改转；手掌不算），交出动了多少；中心化抽象层交「视角」音位（现在是原样转手：`dom.ts` 直接叫 `InputReceiver.camera`）；交互内核定意思、交给相机（`kernel.ts` 的 `camAct`）。滚轮是另一个音位，手势里工具认就给工具、不认才缩放，也由交互内核定。VR 头显 = 摄像机这个设备本身，头的位姿直接写视图，不经音系。「画画的一笔当中视角不动」「步行模式」现在是驱动层问交互内核（`cameraLocked`、`look`）。这几刀不改这一路。
- **从设备推交互范式（原 `paradigmsOf` / `possibleParadigms`）拿掉了**：没有哪一处读，而且把虚拟鼠标当成了交互范式。`Devices` 照旧记见过哪些设备（硬件驱动层）；交互范式的类型换成 user 定的五种（`central/paradigms.ts`）。要用时照五种重写，手指算哪一种先问 user（第四节）。
- **`hard-press.ts` 不搬**：老程序（`src/editor`、`src/app/gestures.ts`、`controller/grab-relay.ts`）也用它。

## 四、user 12-11 定的

- 交互范式纯概念、不进机制；工具认这一下的设备和用户手上有什么（「比起交互范式，不如判断用户有什么，每次开机判断」）。手指不变（「你完全没法判断。键鼠的时候你也会用触控屏的」）。
- 摄像机：照滚轮的先例，驱动层不自己转相机；另立摄像机模块，不归输入管。音位名照「只给摄像机用叫 LookX，其他鼠标语义叫 MouseX」：现在只有摄像机用，叫 Look，中文沿用「视角」。

## 五、验收

- 每刀：类型检查 + 全套测试（照旧有的 4 个红：`freeform-walk` 三个、`workpiece-view-imports-guard` 一个，和这一轮无关）。
- 接口头 `api/` 重打。
- 合回 main 之前先和另一个会话的提交对一下（它在改同一块的笔）。

## 六、第 9 刀：重按的整改 + 改名（12-11 user 定）

> 本会话 12-11 起禁止施工（user「该session禁止施工！！！！！！」），这一刀交施工会话。基线 = main be6fbe94 之后（v0.23.53）。
> 每一项照「行为不变」做的，用对拍或测试守住；行为有意改变的（1、3）在下面写明。

1. **重按的闪烁归硬件驱动层**（user 12-11「重按的闪烁应该是设备驱动层的事情」）。
   - 现在：中心化抽象层在交出去的一下上带 `hard`（只有轻按是悬停的工具里有），`attachInput` 看到 `e.hard` 才叫 `opts.onHardPress`。
   - 改成：接线（`index.ts` 的 `openToolChannel`）里，笔的驱动交回的特征 `hardAt` 不是 null 就当场报（给 `openToolChannel` 加一个 `onHard(at)`；`attachInput` 换成 client 坐标再叫 `opts.onHardPress`）。不问音系、不问工具。
   - **行为有意改变**：所有工具里按重了都闪（以前只在刀、环切、面、创建、移动、旋转、缩放、复制里闪）。
   - 测试 `test/press-pulse-flag.test.ts` 改：两种音系里重按都闪（数 `onHard` 叫了几次、在哪一点）；轻按、不报压感的笔不闪。
2. **交出去的两格 `hard`、`hardPress` 并成一格**（user 12-11「两个 hard 你帮我修一下，整改一下」）。
   - 留下的那一格叫 `hard`，意思 = 原来的 `hardPress`：笔的轻按算点选的音系里（`penLight = "press"`），这一下在分出点还是拖之前判到过重按；按下、点、开始拖、拖、松开都带。
   - 原来的 `hard`（只给闪烁用）拿掉——第 1 项之后没人读。
   - **轻按是悬停的音系里不带**：那里每一下点选本来就是重按，轻重的区别已经用在「悬停 / 点选」上；带了的话，环切里双击会被默认选择行为当成加选（`default-selection.ts` 把它当 Shift）。
   - 中心化抽象层 `central/press.ts` 里 `Contact.hard`（这一下照「轻按是悬停」走）改个不撞的名字（例如 `lightHovers`），`Contact.hardPress` 改叫 `hard`。
   - 读的地方跟着改：`kernel.ts` 的 `pointer`（`hardPress` → `hard`）、`tools/tool.ts` 的 `PointerSample.hardPress`、`tools/default-selection.ts` 三处。
   - 验收：拿改之前 main 的 `central/press.ts` + 接线对拍构造的笔事件（施工单第 2 刀用过的那种：轻按、猛升、按住当中再猛升、抬笔宽限里又落下、宽限里换鼠标按下），交出的每一下除了这两格以外一个不差，新的 `hard` 和老的 `hardPress` 处处相等。
3. **掌触门恢复一段时间，改短**（user 12-11「首先是恢复那个防触的时间，但是改短一点，比如说三百或者一百五……先默认开了，把时间改短点试试看」）。
   - 现在（bf7d7e24）：手指落下时只看笔在不在屏上。
   - 改成：笔在屏上，或者笔最后一次活动（落、移、抬）不到 `PALM_DRAG_GUARD_MS` = 当手掌（hold）。手感表 `src/controller/feel.ts` 新加 `PALM_DRAG_GUARD_MS = 150`，单独一个数，不和轻点的 `PALM_PEN_GUARD_MS`（600，照旧只挡多指轻点、单指轻点）合用。
   - 背景（user 原话）：三维里画的时候是写字的姿势，不太容易碰到；而且三维常常是拖好之后马上转视角，所以门要短。
4. **改名**（user 12-11「Pen Model 改 Pen Driver 可以」「几个名字都按照你的提议改一下」；提议见 `ai-docs/20261211-review-afternoon-sessions.md` 第三节）：
   - `PenModel` → `PenDriver`（`hardware-driver/pen.ts`、`index.ts`）。
   - `RawSample` → `DeviceSample`（输入设备模型的一下；对上提案头文件；`device-model.ts`、`central/press.ts`、`pen.ts`、`index.ts`、`test/press-pulse-flag.test.ts`）。
   - `ShortcutParadigm` / `shortcutParadigmOf`（`controller/stance.ts`）→ `ShortcutEntry` / `shortcutEntryOf`，值 `"keyMouseShortcut" | "gizmo"` → `"atCursor" | "gizmo"`；底座的 `shortcutParadigm()`（`tools/base.ts`，交 `"keyboard" | "gizmo" | null`）→ `shortcutEntry()`，交 `"atCursor" | "gizmo" | null`；读它的 `kernel.ts` 368 行跟着改。注释里的「键鼠快捷范式 / gizmo 范式」改成「在光标处马上起手 / 出把手」，并留一句出处（user 11-30 的叫法）。
   - 接线里的 `settle` → 直说意思的名字（例如 `endPenStrokeIfOver`：笔这一下在中心化抽象层那边结束了就丢掉笔的状态）。
   - 拾取的 `AreaRule = "inside" | "touch"` → `"window" | "crossing"`（CAD 通用的叫法：整个进来才算 / 碰到就算；`systems/pick/index.ts`、`tools/area-select.ts`、`tools/tool.ts`）。
   - **不改，等 user 定**：目录名 `central/`、`input-abstraction/`；音位名 `repress`。
5. 版本号：照家规升一个补丁号（user：「版本号其实无所谓，到时候你合一下就行了」）。接口头 `api/` 重打；golden《输入模块的定义》里写到 `hard` / `hardPress` / 闪烁 / 掌触门的地方同改（施工会话可以改 golden 的 `.gen.py` 再生成）。

### 第 9 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-9`，v0.23.55）

- **闪烁**：`openToolChannel` 多一个可以不给的 `onHard(at)`；笔的驱动交回的特征 `hardAt` 不是 null、这支笔报压感，就在交给中心化抽象层之前当场报。`attachInput` 换成 client 坐标叫 `opts.onHardPress`。中心化抽象层不再为闪烁带任何东西。
- **一格 `hard`**：`Classified.hard?: true` = 原来的 `hardPress`；`Contact.hard` → `lightHovers`，`Contact.hardPress` → `hard`。读的地方：`kernel.ts` 的 `pointer`、`tools/tool.ts` 的 `PointerSample.hard`、`tools/default-selection.ts` 三处。
- **对拍**：拿 main e4ed6379 的接线 + `central/press.ts` 和改之后的喂同一串构造的事件（两万串、118 万下：轻按、猛升、按住当中再猛升、抬笔宽限里又落下、宽限里换鼠标按下、取消；两种音系各一半），交出的每一下除了这两格以外一个不差；新的 `hard` 和老的 `hardPress` 处处相等；老的闪烁点新的全都闪。对拍脚本不留进仓（开发时用）。
- **掌触门**：`feel.ts` 加 `PALM_DRAG_GUARD_MS = 150`；`hardware-driver/dom.ts` 手指落下时笔在屏上、或者 `now - lastPenActivity < 150` = 手掌。`lastPenActivity` 记的是笔落下、按着动、抬起（悬空的笔不算），和原来一样。轻点那两处照旧 600。
- **改名**：`PenModel` → `PenDriver`（注释里「笔的硬件模型」→「笔的驱动」）；`RawSample` → `DeviceSample`；`ShortcutParadigm` / `shortcutParadigmOf` → `ShortcutEntry` / `shortcutEntryOf`（`"keyMouseShortcut"` → `"atCursor"`），底座 `shortcutParadigm()` → `shortcutEntry()`（交 `"atCursor" | "gizmo" | null`），注释里「键鼠快捷范式」「gizmo 范式」「两种范式」→「在光标处马上起手」「出把手」「两种进法」，出处写在 `stance.ts`；`settle` → `endPenStrokeIfOver`；`AreaRule` `"inside" | "touch"` → `"window" | "crossing"`。
- 测试：`test/press-pulse-flag.test.ts` 改成数 `onHard`（两种音系都闪两次、点和轻按是悬停时的按下 / 重按同一点；一直轻按、不报压感的笔不闪；`hard` 只在轻按算点选时有）。全套 969 过、4 红（照旧那 4 个）。
- 回写：提案头文件（`Classified.hard`、`onHardPress`）、golden《输入模块的定义》（归类触摸、归类笔、点选那一行）、`api/` 重打。
- 第 10 刀（刷选的面）先合进了 main（v0.23.54），这一刀接在它上面（v0.23.55）：`pick/index.ts` 的冲突照第 10 刀的代码留、只换名字，`test/pick-circle-select.test.ts` 的 `rule: "touch"` 改成 `"crossing"`。第 10 刀的常数 `TOUCH_SAMPLE_PX`、`TOUCH_EDGE_SAMPLES_MAX` 和局部变量 `touch` 没改名。
