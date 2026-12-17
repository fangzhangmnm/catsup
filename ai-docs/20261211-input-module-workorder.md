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
| 10 | **刷选的面：刷到看得见的任何地方就算**（单独的工单 `ai-docs/20261211-workorder-circle-select-faces.md`） | `src/systems/pick`、`area-select.ts` | 做了（12-11，v0.23.54；验收见第七节） |
| 11 | **目录平铺 + 只从抽象层取**：硬件驱动层搬出来成 `src/user-space/input-devices/`（名字照 gamedev，Unity Input System 的 device layer；user 12-11「我们用 device 和游戏对齐」），`device-model.ts`（输入设备模型 = 两层的接口）跟着它；`input-abstraction/central/` 里的东西搬回 `input-abstraction/` 根下，`central/` 不再有。唯一入口 `attachInput` 留在 `input-abstraction/index.ts`（上层引下层，设备层不认识交互内核）。做完立一条规矩：`input-abstraction/`、`input-devices/` 以外的代码只从 `input-abstraction` 取（user 12-11「等以后做好之后，可以就是定个规则，只能从这个 abstraction 里面取东西」），配一条守卫测试 | `src/user-space/input-abstraction/**`、新 `input-devices/`、引用路径、golden《输入模块的定义》、提案头文件 | 做了（12-11，v0.23.56，5cc1a720；入口守卫 `test/input-module-entry-guard.test.ts`） |
| 12 | **第 9、10 刀验收的两处尾巴**（第七节）：`tools/base.ts` 文件头里被改掉的 user 原话改回原样；拾取里 `rule` 改名后剩下的 `touch` 变量名和 `TOUCH_SAMPLE_PX`、`TOUCH_EDGE_SAMPLES_MAX` 跟着叫 crossing | `tools/base.ts`、`systems/pick/index.ts` | 做了（12-11，v0.23.57，ea2a7349） |
| 13 | **摄像机模块**（原第 8 刀）：硬件驱动层交「视角」音位（英文对 Unity 的 Look；带怎么按的、修饰键、dx / dy、捏、那一点），不再自己定转 / 平移 / 缩放；新的摄像机模块 `src/user-space/camera/` 定转、平移、缩放并读写相机（不归输入模块，user 12-11）；交互内核只定交不交给摄像机模块 | `input-devices/dom.ts`、`input-abstraction/index.ts`、`kernel.ts`、新 `camera/` | 做了（12-11，v0.23.58，cd813033） |
| 14 | **立场表 `PEN_PRESS` 改成每把工具自己声明音系**（原第 5 刀） | `stance.ts`、各工具 | 做了（12-11，af64d0f6） |
| 15 | **确定、取消成为音位，各交一次**：中心化抽象层把回车交成「确定」、Esc 交成「取消」，不再当键交；交互内核照 golden 第七节的先后认（旁边的小窗 → 菜单开着 → 手势里问工具 → 马后炮 → 键表 → 底座），底座收「确定」「取消」而不是认 Enter / Escape 这两个键名；界面上的「完成」「取消」钮直接走同一条路，不再假装按键。键表里写着 Enter、Escape 的那几行改认音位 | `input-abstraction/`、`input-devices/keyboard-input-router.ts`、`interaction/kernel.ts`、`tools/base.ts`、键表 | 做了（12-11，v0.23.60，b9be784f） |
| 16 | **右键一个口**：右键这个音位只交一次（现在手势外走 `context()`、手势里走 pointer 的 `secondary`）；手势外弹菜单、手势里问工具，由交互内核分。设备层定「右键按下就是右键，还是拖成视角」时照旧问 `gestureInProgress()` | `input-abstraction/index.ts`、`input-devices/dom.ts`、`kernel.ts`、`tools/base.ts` | 做了（12-11，v0.23.61，8aafe0b2） |
| 17 | **菜单开着时点外面归交互内核，只有一处**：设备层把每一下指针按下（不管落在视口上还是界面元素上）报给中心化抽象层，带上落在哪；菜单开着时这一下只关菜单、被吃掉，由交互内核定。收掉现在的五处：输入闸里 menu 那一类挡指针、`ui-adapter/context-popup.ts`、`app/ui/popup-menu.ts`、`app/ui/nav-menu.ts`、`app/ui/choice-layer.ts` 各自在 document 上挂的 pointerdown。Esc 关菜单走第 15 刀的「取消」。**同一刀顺带**（user 12-11「你随便放在哪个刀里面让他一起做了」）：`app/ui/field-strip.ts` 在自己的钮上另写的那份长按计时（长按 = 右键菜单）收掉，长按怎么判只留输入模块一份 | `input-devices/dom.ts`、`input-abstraction/`、`kernel.ts`、`controller/input-gate.ts`、上面四个界面零件、`app/ui/field-strip.ts` | 做了一半（12-11，v0.23.62，11d3f107）：点外面关菜单收成一处了；**Esc 关菜单没走「取消」**，见第九节。剩下的一半 12-11 晚改了做法，挪到第 25 刀（第十七节；第四次整理前叫第 24 刀） |
| 18 | **显示按键从输入模块拿**：`app/ui/key-cast.ts` 不再自己在 window 上听 keydown、在画布上听 pointerdown；输入模块给一个只看不拿的口（交出去的键和按下抄一份给它），显示按键订这个口 | `app/ui/key-cast.ts`、`input-abstraction/index.ts`、`boot.ts` | 做了（12-11，v0.23.63，6798aaa3） |
| 19 | **上第二层守卫**：从 `src/app/boot.ts` 走得到的文件里，`input-devices/`、`input-abstraction/` 以外不许在 window、document、画布上监听指针、键盘、滚轮、右键事件（在自己的界面元素上监听可以；输入框里的回车、Esc 可以）；现有守卫「键盘只在输入抽象层听」（`interaction-ui-interface.test.ts`，只扫 `boot.ts`、`ui-adapter/`、`interaction/`）并进这一条 | 新守卫测试 | 做了（12-11，v0.23.64，77aa18cb；`test/input-listen-guard.test.ts`，没有例外） |
| 20 | **现在做 · 把 12-11 晚定的写进 golden《输入模块的定义》第七节**：焦点（暂定）、Esc 一层一层关、马后炮收起后剩马前炮、菜单开着时快捷键 = 按了菜单上的一颗钮、回车不选高亮（第十七节甲） | `ai-docs/golden/输入模块的定义.gen.py` / `.svg` | 做了（12-11，worktree `input-20-22`，v0.23.67；第十八节） |
| 21 | **现在做 · 交互内核：Esc 收起马后炮；视口菜单开着时快捷键先关菜单再照做**（第十七节乙） | `interaction/kernel.ts`、测试 | 做了（12-11，同上；第十八节） |
| 22 | **现在做（暂定的规矩）· 键盘归哪一块：有悬停的看指针在哪，没有悬停的看最后按在哪**；先只管参考窗、画布小窗（第十七节丙） | `input-devices/`、`input-abstraction/index.ts`、`boot.ts`、`app/canvas-window.ts` 的输入闸登记 | 做了（12-11，同上；第十八节）：参考窗换了；画布小窗只在老程序里，没换 |
| 24 | **现在做（插队）· 笔的长按要先重按；手指的长按在所有工具里都算右键**（第十七节辛） | `input-devices/`（笔的硬件模型、长按计时）、`input-abstraction/`、`tools/select.ts`、各工具的 `phonology`、golden 第五、六节 | 做了（12-11，同上；第十八节）：音系里长按那一格拿掉了（user「拿掉」）；特效默认「第一个光圈排满」，两种的截图给了 user，12-16 选了另一种 → 第 25 刀 |
| 25 | **笔重按后停住的光圈换一种**：数的时候什么都不画，到点那一刻外面突然出现一圈；「第一个光圈排满」删掉（第二十节） | `src/app/ui/press-pulse.ts` | 做了（12-16，Claude Opus 5.5，worktree `input-25`，v0.23.253；第二十节末尾） |
| 26 | **焦点的归属：设计**（第二十节、第二十一节） | 只动文档 | 做了（12-17，Claude Fable 5.2）：定义 = golden 第八节（重画过，没有渲成图看过）；讨论 = `ai-docs/talks/20261217-focus-ownership-and-ui-taxonomy.md`；第 27–30 刀照第二十一节 |
| 27 | **立模块：输入闸长成焦点的模块**（第二十一节） | `controller/input-gate.ts` → `input-abstraction/`、`input-devices/dom.ts`、键盘输入路由、`boot.ts`、浮窗的壳 | 做了（12-17，Claude Opus 5.5，worktree `input-27-28`，v0.23.262；第二十三节） |
| 28 | **键先问焦点所在的控件，再问常驻窗口，都不要才给三维**（第十九节；原第 26 刀） | 键盘输入路由、输入闸、`interaction/kernel.ts` 的 ⓪、参考窗的登记、零件库里拿键的控件 | 做了（同上）。做的内容以第二十一节为准，不是这一格的旧标题 |
| 29 | **菜单和弹窗的深模块**：上下文菜单、下拉、弹窗一个模块、一份规矩（第十九节；原第 23、25 刀） | `input-abstraction/menu-layers.ts`（新）、`input-gate.ts`、`app/ui/menu-layer.ts`（新）、四个菜单零件、`interaction/kernel.ts`、右键页的适配器 | 做了（12-17，Claude Opus 5.5，worktree `input-29`，v0.23.264；第二十五节） |
| 30 | **编辑器块声明自己要的键**（第二十一节） | `app/ui/field-controls/`、界面零件库的 `value-control` | **做完**（2026-12-17，v0.23.263，第二十四节）；零件库出的是补丁号 0.9.10 |
| 31 | **每一下指针带上采到那一刻的相机**（第二十二节；UX 表第 139 件） | `input-abstraction/index.ts`（`InputReceiver.viewport`、样本）、`interaction/kernel.ts` 的 `raw` | **做了**（2026-12-17，Claude Opus 5.5，v0.23.261）；做出来的样子在第二十二节末尾。接口 user 12-17 批了 |

**第一次整理**（2026-12-11，Claude Opus 5.5，照 `ai-docs/20261129-reordering-work-items-rules.md`；user：「应该从十一号开始把没有做的都递增排一下」）：做了的 1、2、3、4、9、10 不动；没做的从 11 起照施工顺序重新给号。对照：新第 11、12 刀是这次新加的；原第 8 刀 → 第 13 刀；原第 5 刀 → 第 14 刀；原第 6 刀 → 第 15 刀；原第 7 刀 → 第 16 刀。旧号 5、6、7、8 不再用。
先后的原因：第 11 刀先做，后面几刀都写在新目录里，免得刚写完又搬；第 12 刀很小、碰的文件和第 11 刀不重，可以同时发；第 13 刀改驱动层和入口，等第 11 刀定了路径；第 14 刀和第 13 刀不碰同一块；第 15 刀要先谈；第 16 刀等 VR。顺序 user 没点头。

**第二次整理**（2026-12-11，Claude Opus 5.5，照排序规则；user：「重新排一下剩下的刀表，从15开始，要求是最后可以上守卫。然后vr不用管，专门归vr纪元做」）：做了的 1–4、9–14 不动；没做的从 15 起重新给号。对照：原第 15 刀（菜单、小窗归交互内核）拆成新第 15、16、17 刀；新第 18、19 刀是这次新加的（来源：12-11 查「是不是所有东西都从输入抽象拿」，见下面第八节）；原第 16 刀（VR：抓住 / 抓拽 / 放开、球形 query）出这张表，归 VR 纪元，不再用这个号。
先后的原因：第 15 刀先做，「确定」「取消」成了音位，后面关菜单（Esc）、右键都照它走；第 16 刀和第 15 刀改同一个接口（`InputReceiver`），接在后面免得两刀打架；第 17 刀要用第 15 刀的「取消」关菜单；第 18 刀不碰同一块，可以和 15–17 并行；第 19 刀是收口，前面四刀都做完、绕过的地方都收掉了，守卫才能不带例外地上。顺序 user 没点头。

**第三次整理**（2026-12-11 晚，Claude Opus 5.5，照排序规则；user：「排一下工单，从之前的编号开始，分值得现在做的和以后未定的」）：做了的 1–4、9–16、18、19 不动；第 17 刀记成做了一半、号不动，剩下的一半照 12-11 晚的讨论改了做法，成了新第 24 刀。新第 20–26 刀都是这次新加的（来源：12-11 晚谈视口、菜单、小窗，第十七节）。20–22 = 现在做（规矩定了，不等视口菜单的深模块）；23–26 = 以后（等 user 定第十七节「没定的」）。
先后的原因：第 20 刀只动文档，随时；第 21 刀改交互内核，第 22 刀改设备层和接线，不碰同一块，可以并行；第 23 刀定了视口菜单归谁，第 24 刀才知道名册怎么拆；第 25 刀要先有第 22 刀的「键盘归哪一块」；第 26 刀单独谈。顺序 user 没点头。

**第四次整理**（2026-12-11 晚，Claude Opus 5.5，照排序规则；user：「对，笔的长按需要重按，然后手指也有这个问题吗，到时候怎么修，我们插队24刀，我会让agent到时候一起做」）：新第 24 刀是这次插队加的（笔、手指的长按，第十七节辛），归「现在做」，和第 20–22 刀一起发。对照：原第 24 刀（界面菜单）→ 第 25 刀；原第 25 刀（窗先说吃哪些键）→ 第 26 刀；原第 26 刀（画画小窗）→ 第 27 刀。上面第三次整理那一段里的号是那时的号。
先后：第 24 刀改设备层的长按和音系，和第 22 刀都碰 `input-devices/`、`input-abstraction/index.ts`，两刀要么一个会话做、要么先后合，不同时开两个 worktree 改同一块；和第 21 刀（交互内核）不碰同一块。

**第五次整理**（2026-12-16，Claude Opus 5.5，照排序规则；user：「把刀表给我」）：做了的不动（第 17 刀剩的一半并进第 29 刀）；没做的从 25 起重新给号。对照：原第 23、25 刀 → 第 29 刀；原第 26 刀 → 第 28 刀；原第 27 刀挪去「图片和UV编辑」工单；原第 28 刀（调色改成常驻）挪去 UX 表第 136 件；新第 25、26、27 刀是这次加的。第十七、十八节里写的是旧号，照对照读。
先后的原因：第 25 刀和别的不碰同一块，随时；焦点归谁先定，第 28 刀才有地方问；菜单开着也拿键，第 29 刀接在同一个模块上。

## 三、留在原处的（有意的，不是漏的）

- **抬笔宽限留在中心化抽象层**：只在「轻按 = 悬停」的音系里、报压感的笔才等。要等不等由音系定，驱动层不认识音系，所以放中心化抽象层。宽限里笔又落下 = 接着这一下，接线那一处（`index.ts` 的通道）把这一下落笔照「按着在动」交给笔的硬件模型，重按判定不重来。
- **`gestureInProgress()` 留着**：驱动层要用它定「右键按下就是右键，还是拖成视角」、相机动了要不要补一帧、取消要不要发。它说的是交互内核的状态，不是音系；收不收进音系，等第 6 刀谈右键时一起定。
- **摄像机（user 12-11 问「摄像机操作怎么办，归谁」）**：硬件驱动层判这一下是不是摄像机操作（鼠标右键 / 中键拖、Shift 拖；触屏见过笔之后的单指、双指，笔按着时双指改转；手掌不算），交出动了多少；中心化抽象层交「视角」音位（现在是原样转手：`dom.ts` 直接叫 `InputReceiver.camera`）；交互内核定意思、交给相机（`kernel.ts` 的 `camAct`）。滚轮是另一个音位，手势里工具认就给工具、不认才缩放，也由交互内核定。VR 头显 = 摄像机这个设备本身，头的位姿直接写视图，不经音系。「画画的一笔当中视角不动」「步行模式」现在是驱动层问交互内核（`cameraLocked`、`look`）。这几刀不改这一路。〔第 13 刀改了这一路（2026-12-11）：驱动层只交视角音位、不问交互内核，`cameraLocked` / `look` 拿掉，转 / 平移 / 缩放归摄像机模块；见第十节。〕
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

## 七、第 9、10 刀的验收（2026-12-11，Claude Opus 5.5；本会话只读代码、跑测试，不改代码）

- **第 9 刀（c0c6f915，v0.23.55）过**。对着第六节逐条：闪一圈搬进接线（`openToolChannel` 的 `onHard`，笔的驱动交的 `hardAt` 加上这支笔报压感就报，不问音系、不问工具）；交出去只剩一格 `hard`（= 原 `hardPress`），`Contact.hard` 改叫 `lightHovers`，轻按是悬停的音系里不带；`PALM_DRAG_GUARD_MS = 150` 单独一个数，轻点照旧 600；五处改名都做了，`shortcutEntry()` 交 `"atCursor"` 的地方和原来交 `"keyboard"` 的地方一一对上。施工会话报的对拍：两万串、118 万下，除这两格一个不差，新 `hard` 处处等于老 `hardPress`。
- **第 10 刀（341c761d，v0.23.54；d5544df3 只改注释）过**。面：区域盖到的每 1 px 一格打射线，最前面的三角形是哪张面就算（和单击拾面同一个判法）；边：沿边投到屏幕上每 1 px 取一点，两头的包围盒和区域不沾就不取；X 光照面心。新测试 6 条（施工会话说前三条在改之前是红的）。worst case 写在提交和工单里：面 = 格数 × 每格的三角形数（给了屏幕索引才不随全场涨；手势那一路总是给）。没核的：Blender 源码里刷选在实体模式下走不走选择缓冲区（施工会话照实写了没核）。
- **本会话核的**：类型检查过；`pick-circle-select`、`press-pulse-flag`、`input-pen-channel`、`tool-base`、`interaction-ui-interface` 五个文件 57 条全过。全套没重跑（施工会话报 975 过、4 红照旧）。真机没测。
- **两处尾巴 → 第 12 刀**：
  1. `src/user-space/tools/base.ts` 文件头「两种进法」那一段里，user 11-30 的原话被跟着改了词：原话是「快捷工具的两种范式由起手那一下的设备定 对的」，现在写成「两种进法」。原话要照原样引，说明文字可以用新词。
  2. 拾取 `src/systems/pick/index.ts` 里 `const touch = opts.rule === "crossing"` 的变量名，和常数 `TOUCH_SAMPLE_PX`、`TOUCH_EDGE_SAMPLES_MAX`，还叫 touch（施工会话照实写了没改）。一个概念一个名字，跟着叫 crossing。

## 八、第 11 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-11`，v0.23.56）

- **目录**：`input-abstraction/hardware-driver/` 整个搬成 `src/user-space/input-devices/`（八个文件，`device-model.ts` 在里面）；`central/press.ts`、`central/phonology.ts` 搬到 `input-abstraction/` 根下，`central/`、`hardware-driver/` 都没了。`git mv`，内容只改了相对路径和注释里的路径。
- **入口**：`input-abstraction/index.ts` 照旧是唯一入口，引设备层、把设备层给外面用的东西转出；设备层不引抽象层。文件头写了两个目录各管什么和这条规矩。
- **规矩 + 守卫**：`test/input-module-entry-guard.test.ts`（登记在 `test/run.mjs`）三条：两个目录以外（`src`、`test`）的相对 import 只许指到 `input-abstraction/index.ts`；设备层不 import 抽象层、交互内核、工具；旧目录不再有文件。原来绕过入口的只有一处：`test/keyboard-whitelist-vs-keymap.test.ts` 直接引 `keyboard-input-router.ts`，改成从 `index.ts` 取（`returnedToBrowser` 本来就转出了）。三维 `CLAUDE.md` 输入抽象层那一条下面加了一行。
- **跟着改的**：`test/workpiece-view-imports-guard.test.ts` 新的线的名单加 `src/user-space/input-devices`；注释里的旧路径（`feel.ts`、`kernel.ts`、`tools/base.ts`、几个测试）；golden《输入模块的定义》的 `.gen.py` 改路径、重新生成；`api/` 重打。提案头文件里没有写目录，没动。
- 验收：类型检查过；全套 978 过、4 红（照旧那 4 个）；行为没改（只搬文件、改 import）。

## 九、第 12 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-12`，v0.23.57）

- `src/user-space/tools/base.ts` 文件头「两种进法」那一段：user 11-30 的原话改回「快捷工具的两种范式由起手那一下的设备定 对的」（第 9 刀之前的原文）；说明文字照旧用「两种进法」。
- `src/systems/pick/index.ts`：局部变量 `touch` → `crossing`，常数 `TOUCH_SAMPLE_PX` → `CROSSING_SAMPLE_PX`、`TOUCH_EDGE_SAMPLES_MAX` → `CROSSING_EDGE_SAMPLES_MAX`，同一个概念的函数 `edgeTouched` → `edgeCrossed`（工单没点名，一起改了）。`AreaRule` 注释里「由 "inside" / "touch" 改名」是历史，留着旧名字。刷选面的工单（`ai-docs/20261211-workorder-circle-select-faces.md`）里的常数名跟着改。
- 只改名字和注释，行为不变。类型检查过；全套 978 过、4 红（照旧那 4 个）。

## 十、第 13 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-13`，v0.23.58）

- **设备层只交「视角」音位**：`input-devices/dom.ts` 原来按下时就定了转还是平移（角色 `orbit` / `pan`），挪的时候直接叫相机；现在两个角色并成 `look`，挪一下交一个 `LookPointer`（怎么按的：鼠标 / 一根手指 / 两根手指；鼠标按着的那颗；这根指针按下那一刻的修饰键；dx / dy；两指的捏 = 上一下指距 / 这一下指距，量不准 = null；那一点；这一刻有没有工具指针按着）。哪一下算视角手势、手掌、幽灵指针、笔按着时双指没动够之前不算——这些归类照旧在这里。
- **入口**：`input-abstraction/index.ts` 把它原样转成 `LookInput` 交 `InputReceiver.look`。`InputReceiver` 的 `camera`（orbit / pan / zoomAt 三个口）换成 `look`，成员数不变（还是 10 个；守卫 `test/interaction-ui-interface.test.ts` 的名单跟着改）。
- **摄像机模块** `src/user-space/camera/index.ts`（`openCamera({ camAct, vp })`）：视角音位 → 转 / 平移 / 缩放（鼠标按下时 Shift = 平移、不然转；一根手指 = 转；两根手指 = 有工具指针按着时转、平时平移，有捏就朝质心缩放）；没人认领的滚轮 → 朝光标缩放；右上角三个拖柄 → 转 / 平移 / 缩放。相机经 `camAct` 读改写（工作台的视图），模块不认识工作台、不认识输入模块的设备层。原来在交互内核的 `ZOOM_PER_PX` 跟着搬来。
- **交互内核**：`input.look` 只定交不交（现在一律交），滚轮的最后一档和 `drag` 的三个拖柄都叫摄像机模块。
- **拿掉的**：设备层原来问交互内核的三个口 `look`（步行）、`walking`、`cameraLocked`（画画的一笔当中相机不动）。新程序没有递过；要的时候在交互内核的 `input.look` 里认领。老程序用的是自己那份 `src/app/gestures.ts`，没动。
- **跟着改的**：提案头文件（`InputReceiver.look`、`LookInput`）、golden《输入模块的定义》第六节第 9 行、`phonology.ts` 头上的对应表、三维 `CLAUDE.md` 输入模块那一条下面加一行、守卫名单加 `src/user-space/camera`、`api/` 重打。
- **验收**：类型检查过；全套 986 过、4 红（照旧那 4 个）；新测试 `test/camera-module.test.ts` 8 条（每种翻法和原来直接叫相机的那几下对拍，结果一样）。无头浏览器里拿真的指针事件跑同一串手势（右键拖、Shift + 右键拖、中键拖、滚轮、两指平移加捏、单指），和 main 上的 v0.23.57 逐张截图比：三维画面一个像素不差，差的只有版本号和显示按键的小牌子。真机没测。
- **没做的**：右上角那排拖柄之外，交互内核的「看全部」「标准视图」「切透视」（`actions.ts` 经 `camAct`）还是直接改相机，不经摄像机模块——它们是动作、不是视角音位，要不要也收进来没定。

## 十一、第 14 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-14`，v0.23.59）

- **工具的类型多一格**：`ToolClass.phonology?: Partial<Phonology>`（`src/user-space/tools/tool.ts`），只写和默认音系不一样的格子，不写 = 默认。底座多一个口 `ToolBase.phonologyOf(id)` = 默认音系盖上那把工具的声明（没登记的工具 = 默认）。
- **声明了的**：刀、环切（`freeform/tools/knife.ts`）、面（`poly-build.ts`）、拉出（`create.ts`）、移动、旋转、缩放、复制（`user-space/tools/transform.ts`，一个 `PEN_HOVER`）写 `{ penLight: "hover" }`；选择工具写 `{ longPress: "rightClick" }`。变换、挪、挤出、插入、倒角、膨胀、删除不写。出处（user 的原话）跟着搬到各自那一行。
- **交互内核**（`kernel.ts` 的 `input.phonology`）：照手上那把工具（手势里 = 起手势的那一把，快捷工具里 = 那把快捷工具）的 `phonologyOf` 答；长按在手势里、快捷工具里照旧一律不认。不再 import 立场表。
- **立场表 `PEN_PRESS` 留着**：老程序（`src/app/main.ts`）还在读（`seek` / `grab` 两族只有老程序分）；注释写明新程序不读。
- **行为不变**：新测试 `test/tool-phonology.test.ts` 3 条——新程序登记的每把工具，声明盖上默认之后的 `penLight` 和改之前立场表答的一样（悬停的正好是 copy create knife loop_cut move poly_build rotate scale），长按 = 右键只有 select，没写的照默认。
- **跟着改的**：提案头文件（音系那一节下面一句怎么答）、golden《输入模块的定义》第五节「现在」那一句（改 `.gen.py` 重新生成）、`phonology.ts`、`press.ts`、`index.ts`、`press-pulse.ts` 注释里的「立场表 PEN_PRESS」（`press-pulse.ts` 那句第 9 刀之后就过时了：现在所有工具按重了都闪）、三维 `CLAUDE.md` 输入抽象层那一条、`api/` 重打。
- **验收**：类型检查过；全套 989 过、4 红（照旧那 4 个）。真机没测（行为不变）。


## 八、「是不是所有东西都从输入抽象拿」（2026-12-11 查，Claude Opus 5.5；只读代码）

- **模块之间 import**：彻底了。第 11 刀的守卫 `test/input-module-entry-guard.test.ts` 管着：两个目录以外只从 `input-abstraction/index.ts` 取；设备层不 import 抽象层、交互内核、工具。
- **谁自己听事件**：从 `boot.ts` 走得到的文件里，输入模块以外有 24 个文件挂了监听。
  - 合定义的：界面元素在自己身上听点击、按下（钮、菜单项、工具栏、拖动手柄、树形列表……）；输入框里的回车、Esc（`field-control`、`sheets` 的输入框、参考窗的 Esc 让焦点回画布）。
  - 不合定义的 → 第 17、18 刀：「菜单开着时点外面就关」在 document 上挂了四份（`ui-adapter/context-popup.ts`、`app/ui/popup-menu.ts`、`app/ui/nav-menu.ts`、`app/ui/choice-layer.ts`），加上输入闸一共五处；显示按键（`app/ui/key-cast.ts`）在 window 上听 keydown、在画布上听 pointerdown。
  - 由 user 定、不挡守卫的：`app/ui/field-strip.ts` 在自己的钮上另写了一份长按计时（长按 = 右键菜单），同一个判法有两份。 → user 12-11 定收掉，放进第 17 刀。

## 十二、第 15 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-15`，v0.23.60）

user 12-11：「catsup 输入15 确定和取消变成音位，各交一次……开worktree做，做好合」。

- **抽象层**：新文件 `src/user-space/input-abstraction/confirm-cancel.ts`（`PHONEME_OF_KEY`：回车 = 确定、Esc = 取消；`confirmCancelOf`）。`attachInput` 收键的那一处照它分：是这两个键 = 交 `receiver.confirm` / `cancel`（按下、不是连发才交；抬起的不交），别的键照旧 `receiver.key`。`InputReceiver` 从十个成员变成十二个（`confirm`、`cancel`，带 `ConfirmCancelInput { beside? }`）。设备层的键盘路由没动：Esc 先给最上面的面（输入闸），焦点在能打字的控件上的回车、Esc 归控件，这两样本来就在它前面分走。
- **交互内核**（`kernel.ts` 的 `confirm` / `cancel` 两个函数）照 golden 第七节的先后：① 旁边的小窗（beside）不接；② 菜单开着时取消 = 关菜单；③ 工具的 `gesture.key` 只认键，不问这两个音位；④ 没有手势、马后炮亮着时确定 = 收起；⑤ 键表 `resolvePhoneme`（键叫出来的小菜单开着时确定不查键表，同以前）；⑥ 底座 `base.confirm()` / `base.cancel()`。`key()` 里认 Escape、Enter 的两行拿掉了。
- **多步手势小页的「完成」「取消」钮**调同两个函数（以前是给底座造一下 Enter / Escape 的键）。
- **底座**（`tools/base.ts`）：`ToolBase` 多 `confirm()`、`cancel()`，`key()` 里 Escape、Enter 两段搬进去，内容不变。
- **键表**（`src/controller/keymap.ts`）：和弦 `escape` → `cancel`、`enter` → `confirm`（全局的「取消 / 退一层」、镜像会话的应用、步行的三条），按键查表（`resolveKey`）查不到这几行；新 `resolvePhoneme` 查音位（打数层的「*」不算）。给人看的写法 `PHONEME_CHORDS`（全称 Esc / Enter，短记号 ⎋ / ↵），和抽象层那张表对着。动作名 `escape` 改叫 `cancel`（`actions.ts`、右键菜单「退一层」的键）。老程序的状态芯片 `chips.ts` 镜像会话那一格跟着查音位。
- **全局「取消 / 退一层」那一行加了 `!c.gesture`**：以前手势里 Esc 先被打数层的「*」吃掉、落到底座；现在音位不进「*」，靠这个条件让手势里的取消照旧交底座。
- **和以前不一样的三处**（有意的）：① 按住回车、Esc 不放，连发不再算又一下（以前按住 Esc 会一层层往外退）；② 带修饰键的回车、Esc 也是确定、取消（以前 Shift+Esc 不退一层、Shift+回车不收马后炮）；③ 回车、Esc 的抬起不再交（底座只看 Ctrl、Alt 的抬起）。
- **测试**：类型检查过；全套 989 过、4 红，红的四条（随机乱走的吸附数、`scripts/probe-paint-display.mts` 撞 import 守卫）在 main 上一样红，和这一刀无关。`keymap.test.ts`、`chips.test.ts` 不在全套里，点名跑：6 红，在 main 上一样 6 红（老程序键表的几条）；改出来的「镜像会话：确认 = Enter」修好了。底座测试的 `key("Enter")` / `key("Escape")` 改成叫 `confirm()` / `cancel()`。没在浏览器里按过。
- **没做的**：golden 第七节的图文字没改（还写着「AI 拟，等 user 看」，user 这次照它做了，是否算看过没问）；单指轻点 = 取消（golden 第六节第 7 行）还没接（`dom.ts` 的 `fingerTap` 照旧交 false）；老程序 `main.ts` 里认 `escape` 动作的那段跟着失效（老程序不进编译）。

## 十三、第 16 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-16`，v0.23.61）

user 12-11：「catsup 输入 16 右键只走一个口。现在手势外和手势里各走一个口，改成只交一次，弹菜单还是问工具由交互内核分 开worktree做，做好合」。

- **接口**：`InputReceiver.context(at)` → `rightClick(at)`（名字照用语规范 H32：右键 = RightClick），成员数不变（十二个）。`RawKind`、`InputKind` 里去掉 `secondary`：右键不是工具指针的一下，不再经工具指针的通道、不进 `press.ts`。
- **设备层**（`dom.ts`）：`RouteTarget.rightClickInGesture` 拿掉；`GestureOpts.onContext` 改名 `onRightClick`。鼠标右键没拖成视角 = 交一次 `onRightClick`，不先问手势开着没有；笔、手指长按照旧走自家的计时器、交同一个口。触屏的系统 contextmenu 事件一律不认（触屏的右键只认长按计时器）。
- **抽象层**（`index.ts`）：`onRightClick` 照旧把工具指针最后的一下换上右键那一点，交 `receiver.rightClick`。
- **交互内核**（`kernel.ts` 的 `rightClick`）：手势开着 = `base.secondary(at)`；没有 = 记下打开菜单的设备、`base.context(at)`。小页上「照手势的 secondary 落定」那颗钮（`GESTURE_SECONDARY`）也叫 `base.secondary`，不再造一下 pointer 的 secondary。
- **底座**（`tools/base.ts`）：`ToolBase` 多 `secondary(at)`（给上一步打数时 = 原来那一步原样回来；不然问 `ToolGesture.secondary`，内容和以前 pointer 里那一段一样）；`pointer` 里 `secondary` 那两处拿掉。
- **设备层还问 `gestureInProgress()` 的地方**：光标在画布外挪时照不照样递（`onWindowMove`）、相机动了补一帧（`retrack`）、取消要不要发（抽象层的 `cancel`）。右键按下就是视角拖（鼠标左键以外的键按下一律是视角，动够了就不交右键），本来就不问它；表里「定右键还是拖成视角时照旧问」那句和代码对不上，照代码。
- **和以前不一样的两处**（有意的）：① 手势里的右键带的是右键那一点，以前带的是工具指针最后的一下（鼠标在画布上时两者就是同一点）。② 触屏的系统 contextmenu 事件以前在手势里会当成手势里的右键（安卓上手势里按住一根手指转视角，到时间会把手势原地留下或者取消），现在不认。还有一处细节：以前手势里的右键经通道会先交出笔的抬笔宽限里压着的那一下抬起，现在右键不经通道，压着的那一下照宽限到点再交。
- **测试**：类型检查过；全套 989 过、4 红，红的四条和第 15 刀记的一样（随机乱走的吸附数、`scripts/probe-paint-display.mts` 撞 import 守卫），和这一刀无关。底座测试的右键改成叫 `base.secondary`；`interaction-ui-interface.test.ts` 的成员名单 `context` → `rightClick`。没在浏览器里按过。
- **顺手**：golden 第七节表里「现在」那一栏，第 15 刀做完的两行（一下键、「完成」「取消」钮）和这一刀的右键一行改成「做了」；节头「AI 拟，等 user 看」没动。

## 十四、第 17 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-17`，v0.23.62）

user 12-11：「catsup 输入 17 点外面关菜单只留一处，归交互内核。设备层把每一下按下都报上来，带上落在哪里。菜单开着时，这一下只关菜单、被吃掉。现在管这件事的五处都收掉：输入闸，加上 4 个界面零件各自挂在 document 上的监听。以及一个顺便的小活 开worktree做，做好合」。

- **设备层**（`dom.ts`）：document 的捕获阶段挂一个 pointerdown（排在画布自己的监听前面），每一下都交 `GestureOpts.onAnyPress`，带 `AnyPress { onViewport, where }`：落在画布上没有、落点 = 这一下的 composedPath（原样，不透明）。答 true = 当场停住（不传给画布、不起工具指针、不转视角）。输入闸的门口在它前面（window 捕获），模态面开着时外面的按下到不了这里。
- **抽象层**（`index.ts`）：原样转成 `InputReceiver.pressAnywhere(PressAnywhereInput)`，成员从十二个变成十三个（`interaction-ui-interface.test.ts` 的名单跟着改）。
- **交互内核**（`kernel.ts` 的 `pressAnywhere`）：没菜单开着（自己弹出的那一份、网页上的菜单）= 不管；落在开着的菜单的地盘里 = 不管；不然把这一下外面的菜单都关掉（自己弹出的那一份 `setPopup(null)`，网页上的经口关），落在画布上 = 吃掉，落在别的界面元素上 = 不吃（钮照常，一下就换到那颗钮，同以前）。新口 `InteractionKernelDeps.menus`（`OpenMenusPort`：`open` / `inside` / `closeOutside`），装配 `assembly.ts`、总接线 `boot.ts` 递。
- **开着的菜单的名册**：新文件 `src/app/ui/open-menus.ts`（什么都不 import）。弹出菜单（`popup-menu.ts`；地盘 = 菜单、打开它的钮、带 `data-popup-child` 的下一层）、下拉层和子菜单（`choice-layer.ts`）、多级菜单（`nav-menu.ts`）、右键弹出那一页（`ui-adapter/context-popup.ts`）开的时候登记、关的时候退名册；各自的 document 监听、「下一拍再挂」的 setTimeout 都拿掉了。画好了才登记（画抛了名册上不留一行）。
- **跟着拿掉的**：`src/app/input-dom.ts` 的 `dismissPress`；交互接口的保留 id `POPUP_DISMISS`（`popup.dismiss`，只有右键弹出那一页按在外面时交回，现在交互内核自己关，没人用了；交互接口的形状少了一样，披露）。
- **输入闸**：查了代码，菜单那一类（`kind: "menu"`）本来就不挡指针（`blocks` 只吞地盘外的键，`admits` 放指针），设计稿第 56 行也写着「键盘不放，指针放（外点关菜单）」；表里「输入闸里 menu 那一类挡指针」和 golden 第七节「菜单开着时挡指针的是输入闸」和代码对不上，照代码。闸里菜单那两行照旧，只管键盘和 Esc（第 15 刀的事）。golden 第七节「指针按下」那一行改了。
- **顺带的小活**：`app/ui/field-strip.ts` 盒子总开关钮上那份长按计时（450 ms，长按 = 弹出这一盒的其余几格）收掉。现在弹出 = 小三角、右键（浏览器的 contextmenu：鼠标右键，安卓上长按也是它）；iPad 上没有 contextmenu，只剩小三角。左栏 `tool-rail.ts` 也有一份同样的长按计时（450 ms），这一刀没点名，没动。
- **和以前不一样的**：① 菜单开着时，落在画布上的那一下不再交给工具：以前也是，只是由四个零件各自判；② 开菜单的那一下：以前外点监听下一拍才挂，现在名册当场登记，开菜单的 pointerdown 早就过去了，结果一样；③ 两个菜单同时开着（不常见）时，按在其中一个里面 = 哪个都不关（以前各管各的：按在 ☰ 里会关掉右键弹出那一页）。
- **测试**：类型检查过；全套 987 过、4 红（照旧那 4 条：随机乱走的吸附数三条、`scripts/probe-paint-display.mts` 撞 import 守卫）。`workpiece-view-imports-guard` 把新文件 `open-menus.ts` 加进新的线（新写的，不是翻译层）。无头浏览器在构建出来的页面上按了一遍（开发用的探针，不进仓）：没菜单点画布 = 画布收到；右键弹出后点画布 = 弹出关了、画布没收到，再点一下画布收到；☰ 开着点画布 = 关了、画布没收到；再点 ☰ = 收起；点 ☰ 里的页签 = 不关；☰ 开着点右上角「视图设置」= ☰ 关了、视图设置那扇窗开了、画布没收到；页面没报错。多级菜单、下拉层没在浏览器里点。

## 十五、第 18 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-18`，v0.23.63）

user 12-11：「catsup 输入 18 显示按键改成从输入模块拿。 输入模块给它一个只看、不拿走的口，它不再自己在 window 和画布上听 开worktree做，做好合」。

- **只看的口**：`attachInput` 的 opts 多一样 `watch?: InputWatch`（`src/user-space/input-abstraction/index.ts`）。两样都可以不给：`key(e: KeyEvent)` = 键盘路由交给输入模块的每一下键，原样抄（按下、抬起、连发都抄；回车、Esc 是换成「确定」「取消」之前的那一下）；`press(e: WatchedPress)` = 落在视口上、`pressAnywhere` 没吃掉的每一下指针按下（设备、哪颗键、修饰键）。先交收的那一方，再抄给看的；看的答不了话、改不了这一下往哪走。不是 `InputReceiver` 的成员（成员照旧十三个）。
- **设备层多交的两样**：键盘路由的 `KeyEvent` 多 `meta`（⌘ 按着；`mods.ctrl` 照旧是 Ctrl 或 ⌘）；第 17 刀的 `AnyPress` 多 `device`、`button`、`mods`（Ctrl 和 ⌘ 分开）。`PressAnywhereInput` 没变，交互内核看不到这几样。
- **显示按键**（`src/app/ui/key-cast.ts`）：`mountKeyCast(host)` 不再收画布、不挂任何监听，交回 `{ watch, dispose }`。总接线 `boot.ts` 每次装输入模块（跟着文档重装）递同一个 `keyCast.watch`；显示按键照旧整页一份。显示的规矩没变（一个组合一格、×N、最多 5 格、2.5 秒淡掉；只显示鼠标的键，笔和手指不显示）。
- **和以前不一样的**（都是「输入模块没交出来的就看不到」）：① 模态的面开着时按的键不显示（以前 window 上听，照样显示）；② 输入框里打的字照旧不显示，判法换成键盘路由的「焦点在能打字的控件上」（以前看事件落在 `input` / `textarea` 上）；③ ⌘ 和 Ctrl 一起按着时只显示 ⌘（路由交的 `mods.ctrl` 把 ⌘ 算进去了，分不出另一颗 Ctrl 按没按）；④ 菜单开着时按在画布上只关了菜单的那一下不显示（第 17 刀之后本来就不显示：document 捕获阶段停住了，画布收不到）。
- **测试**：类型检查过；全套 989 过、4 红（照旧那 4 条：随机乱走的吸附数三条、`scripts/probe-paint-display.mts` 撞 import 守卫），和这一刀无关。没在浏览器里按过：无头浏览器的探针这次被这台机器的权限拦下了。
- 第 19 刀（上第二层守卫）前面的四刀到这里都做完了。


## 十六、第 19 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-19`，v0.23.64）

user 12-11：「catsup 输入 19 上第二层守卫。输入模块以外，从 boot.ts 能走到的代码，不许在 window、document、画布上听指针、键盘、滚轮、右键。在自己的界面元素上听可以，输入框里的回车、Esc 也可以。现有那条「键盘只在输入抽象层听」的守卫并进来 开worktree做，做好合」。

- **守卫** = `test/input-listen-guard.test.ts`（登记在 `test/run.mjs`）：顺着相对 import 从 `src/app/boot.ts` 走（第三方的 `vendor/` 不看），`input-devices/`、`input-abstraction/` 以外，去掉注释之后找 `addEventListener` 和 `on<事件> =`：事件是指针（含 mouse、touch）、键盘、滚轮、右键、点，对象是 window、self、globalThis、document（和它的 body、documentElement）、ownerDocument、defaultView、不写对象的、名字里带 canvas 的 = 红。事件不是字面量的（循环里递的）挂在这些对象上也算。挂在自己元素上的不管，所以界面元素听自己、输入框听自己的回车和 Esc 都不用写例外。头一条测试是认法本身的对照（几段写好的代码认不认）。没有例外名单。
- **并进来的**：`test/interaction-ui-interface.test.ts` 里「键盘只在输入抽象层听」那一条拿掉了，留一行注释指过来。老的那条在 `boot.ts`、`ui-adapter/`、`interaction/` 里连「在自己元素上听 keydown」都不许；新的照 user 的定义，在自己元素上听可以。
- **唯一撞上的：输入闸的门口**（`src/app/input-dom.ts` 的 `installInputDom`：window 捕获阶段听按下、键盘、滚轮、右键，问闸、吞不吞）。新程序从没装过它（只有老程序 `src/app/main.ts` 叫；新程序里问闸的是 `attachInput` 的 `gate`），但 `boot.ts` 引 `input-dom.ts` 拿闸的实例，代码走得到。改成：门口那段原样搬进老程序 `src/app/main.ts`（不导出），`input-dom.ts` 只剩闸的实例 `inputGate`。新程序的行为不变。`test/cloud-gate.test.ts` 里查门口吞哪几种事件的那一条改读 `main.ts`。
- **守卫看不到的**（不在这个仓的代码里）：内部库自己在整页上听的——界面零件库的 `tree-drag`（拖的时候 window 上听 pointermove / up / cancel、keydown）、`popup-menu`（document 上听 pointerdown、keydown），图库包的图库页（document 上听 pointerdown / up / cancel）。新程序用没用到零件库那两样没核。拖文件进来（`document-page.ts` 的 window dragover / drop）、参考窗的 window paste 不算输入的事件，守卫不管。
- **测试**：类型检查过；全套 990 过、4 红（照旧那 4 条：随机乱走三条、自由建模模块的边一条）。反证：把 main 上的 `input-dom.ts` 放回去，守卫红在 `src/app/input-dom.ts：type @ window`。`api/` 重打（`input-dom.d.ts` 少了 `installInputDom`）。
- 这张表的 15–19 刀到这里都做完了。

## 九、第 15–19 刀的验收（2026-12-11，Claude Opus 5.5；本会话只读代码、跑测试，不改代码）

- 五刀都进了 main（v0.23.64，最后一个合并 b7b4a2ab），**没推远端**。类型检查过；全套 990 过、4 红（freeform-walk 三个、workpiece-view-imports-guard 一个，照旧）。真机没测。
- 重扫「从 `boot.ts` 走得到、输入模块以外、谁自己听事件」：window、document、画布上的一个都没有了；剩下四个都挂在自己的元素上，合定义（参考窗的 Esc 让焦点回画布、两处输入框的回车和 Esc、`field-strip` 钮上的桌面右键开自己的菜单；钮上的长按计时已经拿掉）。新程序里没有地方再按 Enter / Escape 这两个键名认。
- `InputReceiver` 现在 13 个成员：key、confirm、cancel、pointer、cursor、pressAnywhere、rightClick、look、wheel、multiFingerTap、gestureInProgress、phonology、viewport。
- **没做完的（第 17 刀那一半）**：弹出菜单、下拉层和子菜单、多级菜单（`app/ui/popup-menu.ts`、`app/ui/choice-layer.ts`、`app/ui/nav-menu.ts`）开着时，还在输入闸的名册上登记成 menu 一类、把键盘整个拿走；Esc 关它们是设备层的键盘路由问输入闸 `escape()`、由菜单自己的 esc 关掉（`input-devices/keyboard-input-router.ts` 91 行）——设备层做了事，也没经过交互内核的「取消」。交互内核的 `cancel` 只关它自己的 `popup`（右键弹出的那一页）。施工单第 17 刀写的「Esc 关菜单走第 15 刀的『取消』」没做到；golden 第七节「输入闸只留给不归交互内核的面（图库页、对话框）」也还不成立。现在的守卫只管「谁在 window、document、画布上听」，管不到这一处。
- **文档要跟上的**：golden《输入模块的定义》第七节「现在」那一栏四处都已经改掉了，图没更新；提案头文件 `ai-docs/20261211-input-module-proposal.d.ts` 里的 `InputReceiver` 还是第 3 刀时的样子（`context`、`camera`，没有 confirm / cancel / pressAnywhere / rightClick / look）。
- 还留着的 worktree：`input-phonemes`、`input-15` 到 `input-19`，分支都已经合进 main。

## 十七、视口、菜单、小窗：第 20–27 刀（2026-12-11 晚，Claude Opus 5.5；设计会话，只写工单）

### user 12-11 晚定的（原话）

- 视口菜单要一个深模块：「我们需要一个深模块管视口的菜单，但是窗口和工作条应该不需要担心吧」「就是输入和工具都和这个深模块交互 右键弹出肯定算，基本就是3d里面弹出来的东西」。
- Esc：「esc先后一层一层关，先右键」「马后炮esc收之后变成马前炮（仪表盘）」。
- 菜单开着时按快捷键：「右键菜单开的时候快捷键，相当于这个快捷键是菜单上一个实体按钮，然后用户按了它。所以应该就是右键菜单关掉。回车这里不用选中高亮，我们没有joystick navigation」。
- 两种菜单：「右下一堆可以一个规矩，但是视口的菜单和ui的菜单可能还是两回事，好好想一下」。
- 撤销：「ctrl z是我们全局共通的，除了reference 小窗也许有自己的ctrl z节拍，所以可以问一下窗子吃不吃ctrl z，不吃就放给共同的undo system」「画画和我们的ctrl z是共通的。」
- 焦点：AI 提「有悬停的（鼠标、近屏的笔）：看指针在哪；没有悬停的（手指）：看最后按在哪」，user：「可以 先这样tentative吧，以后再改」；「这个也许可以进输入图而不是单开一张」。

### AI 拟、user 没拍的读法（第 23、25 刀照它写，施工前先问）

- 两种菜单规矩相同的部分：Esc 关最上面一层、按在外面就关、快捷键 = 按了菜单上的一颗钮（关掉、照做）。同一时间只开着一串菜单（开一个会关掉别的），Esc 的先后不用跨两种排。
- 不同的是主人和什么时候作废：视口菜单的内容来自工具、选区，钉在三维里的一点，换工具、起手势、选区变了、撤销就作废，按在视口上的那一下要吃掉；界面菜单的内容来自界面零件，钉在一颗钮上，钮所在的窗关了就作废。
- 所以：「Esc、按外面、快捷键」那套规矩做一份放界面零件库，两种菜单共用；视口菜单的深模块管「视口上现在开着什么、什么时候作废」，界面菜单不进它。

### 甲、第 20 刀：写进 golden 第七节（现在做，只动文档）

- 第七节「一下输入走到哪」加 user 12-11 晚定的五条，每条标 user 定；焦点那条标「暂定」。
- 「视口菜单的深模块」「窗先说吃哪些键」「画画小窗」各画一个虚框，写「没定，第 23、26、27 刀」。画画小窗进这张图，不单开一张（user）。
- 验收：渲一眼 svg。不跑测试。

### 乙、第 21 刀：Esc 收起马后炮；视口菜单开着时快捷键先关菜单（现在做）

- **取消的先后**（`kernel.ts` 的 `cancel`）：①旁边的小窗不接 → ②交互内核的弹出开着 = 关它 → **③新：没有手势、马后炮亮着 = 收起马后炮（`lastStep.dismiss()`），收起之后右下只剩工具仪表盘** → ④键表（退一层）→ ⑤底座。右键页里开着的选择层现在由输入闸在设备层先关（菜单 300），再按一次才到②，已经是一层一层；这一刀不动。
- **快捷键**（`kernel.ts` 的 `key` 第③步）：右键弹出的那一页开着（`popup.fromBase !== null`）、键表认出了动作 = 先 `setPopup(null)`，再 `runAction`。认不出动作的键照旧往下走（数字、修饰键怎么办见「没定的」第 3 条，这一刀不改）。
- **不改的**：键叫出来的小菜单开着（`fromBase === null`）时照旧不查键表（它的项有没有自己的键，没核；要改先问 user）。确定（回车）照旧：不选高亮项。右键页里开着选择层时键被输入闸拿走、到不了交互内核，这一刀不管（归第 23、24 刀）。
- 验收：交互内核的单元测试——马后炮亮着按取消 = 收起、文档不变、再按取消 = 走键表；右键页开着时按一个键表里的键 = 页关了、动作做了；手势里马后炮的那一格不挡取消手势。类型检查 + 全套；升补丁号。

### 丙、第 22 刀：键盘归哪一块（现在做，规矩是暂定的）

- **规矩**（user 暂定）：有悬停的设备（鼠标、近屏的笔）= 键盘归指针底下那一块；没有悬停的（手指）= 归最后按在哪一块。焦点在能打字的控件上照旧先给浏览器（打字不跟着指针走）。
- **范围**：只换参考窗、画布小窗现在「有没有拿着键盘」的判法（`boot.ts` 的参考窗登记 `referenceHost.hasFocus()`、`app/canvas-window.ts` 的 `win.el.contains(document.activeElement)`），别的窗照旧（层级窗口、物件设置窗口没进输入闸，键照常进三维）。
- **做法要守的**：「键盘现在归哪一块」由输入模块答（设备层看得到每一下移动和按下，第 17 刀已经在 document 捕获阶段报每一下按下），经 `input-abstraction/index.ts` 交出去；输入闸无头，`root` 照旧不透明，判断「在不在这块地盘里」归宿主。不在别处另挂监听（第二层守卫）。
- **先核一件**：浏览器焦点的做法下，点过参考窗里的钮再点视口，键是不是还留在窗上、进不了三维（推断，没实测）。是的话写进提交说明，算这一刀顺带修掉的。
- 验收：无头浏览器按一遍——鼠标在参考窗上按键 = 归窗（空格翻页），移回视口 = 归三维；点过窗里的钮、鼠标在视口上 = 归三维；模拟触屏最后按在窗上 = 归窗。类型检查 + 全套；升补丁号。可以和第 21 刀并行（不碰同一块）。

### 辛、第 24 刀：笔的长按要先重按；手指的长按在所有工具里都算右键（现在做，插队）

- **为什么**：设备层看到的「笔尖贴着屏、没动、过了一段时间」，在用户那里可能是要右键，也可能是停着瞄准（等吸附、看准了再拖）。两件事硬件信号一样，设备层量不出意思。v0.23.46 的修法是长按只在选择工具里当右键（第 14 刀起由工具声明 `phonology.longPress`），所以变换这类工具里笔、手指都长按不出菜单（user 12-11 在 v0.23.66 上问到）。
- **user 12-11 定的**：「笔的长按需要重按」——轻贴着停多久都不算右键（留给瞄准），重按之后停住才算。
- **手指（AI 拟，照下面做；user 问了「手指也有这个问题吗」，没逐条点头）**：手指在新程序里一律转视角、进不了工具，没有停着瞄准这回事；撞的是「按住、停一下、再拖着转视角」被长按截走。照 iOS 的惯例认了：手指的长按照现在的计时，在所有工具里都算右键。
- **做法**：
  1. 设备层：笔的长按计时只在这一下判到重按之后起算（笔的硬件模型已经交 `hardAt`），从重按那一点算没挪开、停够长按的时间 = 报右键；没重按 = 不报。手指照旧。计时的长度照现在的，不另调。
  2. 交互内核答音系时不再按工具分长按：所有工具都是「长按 = 右键」。
  3. **要先问 user 的**：这样一来 `Phonology.longPress` 那一格没人用了，拿掉（音系只剩 `penLight`），`tools/select.ts` 的那一行跟着删。这改了第 3、14 刀定的接口（golden 第五节、提案头文件跟着改）；user 说可以才拿，不然留着、所有工具写同一个值。
- **特效**（user 12-11：「重按长按也需要一个特殊的特效，比如第二个光圈，或者干脆是第一个光圈排满」）：重按之后到报右键之间，让人看见「在数长按」——第一个光圈（重按时笔尖闪的那一圈）接着慢慢排满，满了 = 右键；或者另起第二个光圈。两种都做出来截图给 user 选，默认先用「第一个光圈排满」。挪开、抬起 = 光圈收掉。计时在设备层，所以特效照重按闪一圈的那一路走：设备层交出「长按开始数了 / 数到几成 / 作废了」，画法在 app 壳（和重按的闪那一处放一起），交互内核和工具不认识它。手指的长按要不要同一个特效，没问，先不加。
- **施工时要核的**：手势里笔重按本身可以是落定（底座问工具的 `more`）。重按落定之后笔没抬、停住，不许再变成右键（手势里的右键 = 原地留下、取消）。设备层照旧问「手势开着没有」，长按计时在手势开着时不起；核一遍落定的那一下之后计时是不是还在跑。
- **验收**：设备层的单元测试（构造笔事件）：轻贴着停 2 秒 = 不报右键；重按后停住 = 报右键；重按后挪开 = 不报；手指在变换工具里长按 = 报右键；手势里重按落定后停住 = 不报右键。类型检查 + 全套；升补丁号；golden《输入模块的定义》第五、六节、《交互的规则》第三节「长按只在选择工具里开」那一句跟着改。

### 丁、第 23 刀：视口菜单的深模块（以后）

- 管：视口上现在开着哪几层（右键页、键叫出来的小菜单；跟着选区的小页、选择层算不算见「没定的」）；钉在三维哪一点；什么时候作废（换工具、起手势、选区变了、撤销）；按在视口上那一下吃掉。交互内核里的 `popup` 搬进来；交互内核只说「在这里弹、弹这些」。不认识输入设备、不认识工具。
- 输入和工具都跟它打交道（user）。Esc、按外面、快捷键照第 25 刀那一份共用的规矩。

### 戊、第 25 刀：界面菜单一份规矩、名册拆开（以后；第 17 刀剩下的一半）

- 界面零件库里一份：Esc 关最上面一层、按在外面关、快捷键 = 关掉照做。弹出菜单、下拉层和子菜单、多级菜单（`app/ui/popup-menu.ts`、`choice-layer.ts`、`nav-menu.ts`）用它。
- 开着的菜单的名册（`app/ui/open-menus.ts`）拆开：视口菜单归第 23 刀，界面菜单归这一份。输入闸里菜单那一类去留在这一刀定。
- 要守的老毛病：图库开着、菜单盖在图库上时，Esc 只关菜单、不关图库（`test/input-gate.test.ts`「菜单盖在图库上：只关菜单」）。第 17 刀想把菜单从输入闸拿掉时撞的就是这一条。

### 己、第 26 刀：窗先说吃哪些键（以后）

- Ctrl+Z：先问键盘现在归的那扇窗吃不吃（参考窗可能有自己的撤销节拍），不吃 = 交给共同的撤销。替掉现在「旁边的窗只放存、打开」那一句（`kernel.ts` 的 ⓪）。
- 推不推广到存、打开、切工具的键 = 「没定的」第 6 条。

### 庚、第 27 刀：画画小窗的输入（以后）

- 定了的：画画和三维共用一本撤销（user）。画进 golden 输入模块那张图（第 20 刀留虚框）。
- 没定的：笔在小窗里时三维的快捷键收不收（「没定的」第 7 条）；小窗里画画的工具快捷键（比如 B）给谁。

### 没定的（第 23、25–27 刀等这几条）

1. Esc 关完弹出、收完马后炮之后再按，交给工具（退出快捷工具、取消这一下）——现在就是这样，算不算定了。
2. 跟着选区的小页：Esc 关不关它；算视口菜单的一层，还是像仪表盘一样常驻。
3. 右键页开着时按了不是动作的键（数字、修饰键）：吞掉、关菜单、还是不管。
4. 右键页开着时滚滚轮、转视角：留着跟着那一点走，还是关掉（现在只有按下才关）。
5. 界面菜单开着时按快捷键：是不是也「关掉、照做」。
6. 「窗先说吃哪些键」推不推广到存、打开、切工具。
7. 画画小窗：笔在小窗里时三维的快捷键是不是一律不收，只放撤销、存这类全家共通的。

## 十八、第 20、21、22、24 刀做出来的样子（2026-12-11，Claude Opus 5.5，worktree `input-20-22`，v0.23.67）

user 12-11：「catsup 输入 20-22刀 开worktree做，一口气做完，然后合」；中途：「做好之后24刀的紧急修复一起做一下」。四刀一个版本号。

- **第 20 刀**：golden《输入模块的定义》第七节加了「键盘归哪一块」一行、「user 12-11 晚定的」一框（每条标 user 定；焦点那条标暂定；第 24 刀那条也写进去了），三个虚框 = 视口菜单的深模块（第 23 刀）、窗先说吃哪些键（第 26 刀）、画画小窗（第 27 刀）。刀号照第四次整理。
- **第 21 刀**（`interaction/kernel.ts`）：取消 = ② 弹出开着关它 → ③ **没有手势、马后炮亮着 = 收起** → ⑤ 键表 → ⑥ 底座；手势里不走 ③。键：右键页开着（`fromBase !== null`）、键表认出了动作 = 先 `setPopup(null)` 再 `runAction`。常驻测试 `test/kernel-cancel-and-keys.test.ts`（照总接线装 `assembleInteraction` + 自由建模，从输入的口喂；这是交互内核第一份行为测试）；拿掉改动时其中两条变红。
- **第 22 刀**：键盘归哪一块由输入模块答——设备层（`dom.ts`）在整个窗口的挪动（有悬停的设备）和 document 捕获阶段的每一下按下（所有设备）报落点（composedPath，不透明），手势开着时不报；`attachInput` 交回 `keyboardPlace()`、可选 `onKeyboardPlace`（新类型 `InputAttachment`）。总接线认「在不在参考窗里」，输入闸的 refwin 那一行照它 `up`，浏览器的焦点跟过去（库自己的空格、逐帧、粘贴照焦点认；焦点留在窗上而键归三维 = 一下键两边都收，所以每次报都对一遍）；焦点在能打字的控件上不动。**先核的那一件是真的**：main 上点过参考窗的窗身、再在视口上点，键一直留在窗上进不了三维（画布的鼠标按下 preventDefault，焦点不挪）；这一刀顺带修掉。无头浏览器按验收的三种情形都过（鼠标在窗上 / 移回视口 / 点过窗身再点视口、触屏最后按在窗上 / 视口；拿 Alt+Z 的 X 光钮当三维收没收到的信号）；同一个脚本跑 main 的包，后三条鼠标的红。画布小窗（`app/canvas-window.ts`）只有老程序 `main.ts` 装，新程序里没有，没换。
  - 施工时加的一条（规矩没写到，AI 定的）：手势开着时落点不挪——G 拖着经过参考窗，打数、回车照旧进这一下。
- **第 24 刀**：长按的计时搬进 `input-devices/long-press.ts`（`LongPressTimer`，纯的，能用构造的事件测），`dom.ts` 用它。笔：按下先等重按（笔的驱动经 `openToolChannel` 的 `onHard` → `attachGestures` 交回的 `penHard`），从重按那一点起算，挪开超过点按容差、抬起 = 作废；手指：按下就起算；鼠标：不算；不分工具。手势开着时不起算：重按在分点和拖之前报，所以手势里重按落定的那一下起不了；**另外加了一条**：笔落下那一刻手势开着（快捷工具等着时一碰就落定）= 这一下整个不等重按，不然落定之后再重按、停住会变成右键。`Phonology.longPress` 拿掉了（user 选「拿掉」），选择工具那一行声明、交互内核答音系那一行、`index.ts` 的 `longPressEnabled` 跟着删；golden 第五、六节、《交互的规则》第三节、提案头文件跟着改。
  - 特效：设备层交「起算 / 到点 / 作废」（`LongPressCount`，只交笔的），app 壳 `src/app/ui/press-pulse.ts` 的 `longPressRing` 画（和重按的闪一处）；两种：`fill` = 第一个光圈的位置上一圈黄色排满（默认），`second` = 外面另起一圈大一点的排满。截图给了 user，定了之后删掉另一种（`LONG_PRESS_LOOK`）。
  - 常驻测试 `test/input-long-press.test.ts`：笔走真的笔的驱动（构造压力）→ 重按 → 计时；轻贴着停 2 秒不报、重按后停住报、重按后挪开 / 抬起不报、手势里重按落定后停住不报、手势等着时一碰落定之后重按停住不报、手指按下就报、手势开着时手指不起算、鼠标不算。
  - **没测到的**：真的笔（压力）在浏览器里走一遍；无头浏览器给不了压力。特效只截了静止的图，动起来的样子没看。
- 全套：1008 过、4 红；4 条 main 上一样红（自由建模随机走 3 条；自由建模模块边界守卫 1 条，拦的是 `scripts/probe-paint-display.mts`），和这一版无关。中途数学小库开关红过一次（新文件用了 `Math.hypot`），改成小库的 `hypot`。

## 十九、菜单、窗口和快捷键：12-16 定的（第 28、29 刀）（Claude Opus 5.5；设计会话，没施工）

定义 = golden《输入模块的定义》第八节「菜单、窗口和快捷键」。第十七节丁、戊、己、庚和「没定的」跟这一节不一样的地方，以这一节为准。

**分类**（user 12-16）：「视口菜单 界面菜单 分类方法错了」「考古一下VR，我们分常驻窗口和上下文菜单/弹窗，我是建议后者长得不像菜单的弹窗也算菜单」「然后小按钮是gizmos，vr里面会用别的representation，比如一个3d实体按钮。不是菜单」「比如我们的右键的快捷按钮就是等价与对着选区按右键」。
考古：12-12 定过（绘制工单第 18 刀那一段「窗分三类，各有主人」）：浮窗 = 非模态、能开很多；弹窗 = 编辑器里面的模态；图库、冲突面 = 超然于编辑器之外。「视口菜单 / 界面菜单」是 AI 12-11 按「从哪弹出来」拟的，作废。

**原来「没定的」七条**：

| 条 | 结果 |
|---|---|
| 1 Esc 关完弹出、收完马后炮再按交给工具 | AI 提照现状算定，user 没说到 |
| 2 跟着选区的小页 | 是 Gizmo，不是菜单。user：「它们的身份是Gizmos！只是画在2D。这个记账。以后有心思可以专门收一轮架构」→ UX 表第 135 件 |
| 3 菜单开着时按没有动作的键 | AI 提照现状（什么都不发生），user 没说到 |
| 4 菜单开着时滚滚轮、转视角 | 保持现状：滚轮不关、跟着那一点走；在视口上按下去先关。user：「可以」 |
| 5 下拉、☰ 开着时按快捷键 | 关掉、照做；上下键、回车留给菜单。user：「可以」。画风不进撤销，画风下拉开着按 Ctrl+Z 撤的是模型的上一步；上下键换画风时不关（user：「对的」） |
| 6 窗先说吃哪些键 | 常驻窗口只声明自己要的（空格、左右键、粘贴这类），别的全部放给三维，包括撤销、存、切工具；窗之前先问焦点所在的控件。user：「可以」「可以」 |
| 7 画画小窗 | 挪出这张工单。user：「对，这个开一个新的工单，叫做图片和UV编辑，不算绘制纪元」 |

**填参数的弹窗**（调色、按颜色拆图层、创建画布、炸开和合并时问图层怎么并）：照现状，回车、Esc 之外的键不接，因为开着 = 文档里一个开着的手势。其中调色、按颜色拆图层像遥控器，本来该算常驻窗口；现在开窗就开手势，所以先算弹窗，等改成拖动才开手势，窗的类型一起改（UX 表第 136 件，不归这张工单）。user 12-16：「先按弹出算，然后记账是等到时候手势变了之后窗户的类型也变」。

**先后**：见第二节末尾「第五次整理」。

**第 28 刀**
- 来由：鼠标停在参考窗上 Ctrl+Z 没有反应；滑条有焦点时按 PageUp，手上环切这类工具标着滚轮的那一格也会跟着变；曲线、色带上 Delete 是删一个点，现在只在弹窗里（弹窗开着三维不收键），以后放进常驻窗口会连模型一起删。三处都是读代码得出的，没实际按过。
- 指针停在窗上按 G 从哪里算起、控件的焦点管到什么时候：归第 26 刀（第二十节）。

**第 29 刀**
- 一个模块管：开着哪几层、钉在哪、什么时候收；登记由它统一做。分类下拉 12-14 到 12-16 漏登记过，点外面收它的那一下会清掉选区（UI 预制件工单第 7 刀补的）。
- 右键钮不动：对着最后一次点的位置按右键，不是对着选区。user 12-16：「右键钮目前对着最后一次点击的位置而不是选区 这样更好，是我没记清楚」。
- 要守的老毛病照第十七节戊：图库开着、菜单盖在图库上时，Esc 只关菜单、不关图库。

## 二十、焦点的归属（第 26、27 刀）；光圈（第 25 刀）（2026-12-16，Claude Opus 5.5 记）

**第 26 刀：要谈的**
user 12-16：「这是一个比较大的架构问题！就是焦点的归属现在没有一个专门的中心化的东西管。建议先开一刀fable讨论，opus施工」；指针停在参考窗上按 G 从哪里算起：「这是同一个病」。

现在「这一下归谁」分在几处答（读代码，没实际按过）：
- 浏览器的焦点（`document.activeElement`）：能打字的控件、滑条和曲线这类控件自己收的键。
- 键盘归哪一块（`keyboardPlace`，设备层；第 22 刀）：只有参考窗读它。
- 输入闸的名册：图库页、对话框、各种菜单。
- 交互内核自己的状态：右键弹出、填参数的弹窗、拖着的一格字段、手势开着没有。
- 交互内核记着的最后一下指针：按键起手的快捷工具从那里算起。

定了的：指针（鼠标、近屏的笔）还在那扇窗上时，控件才先拿键；移回画面全归三维；手指看最后按在哪（user：「可以」）。一下键先问谁 = golden《输入模块的定义》第八节。
没定的：
1. 这个模块住哪一层、叫什么，对外答哪几个问题；上面五处各自留下什么。
2. 指针停在窗上按 G：AI 提先起手、东西不动，指针进到画面那一刻开始算；user 没说可不可以，归到这里一起谈。
3. 手势开着时焦点挪不挪（现在不挪）。
4. 浏览器的焦点跟着它走，还是它跟着浏览器的焦点走。
5. 以后 VR 没有浏览器的焦点，手柄指着哪扇窗就归哪扇，这个模块要接得住。

**第 25 刀**
user 12-16：「我比较喜欢另外一个，以及读条的时候不要有动画，只有超时的时候才突然有视觉反馈」。「另外一个」= `LONG_PRESS_LOOK` 的 `second`（外面另起一圈大一点的）。做完：重按之后停住，数的时候什么都不画；到点（右键报出去的那一刻）外面那一圈一下子出现，然后收掉；半路挪开、抬起 = 什么都没出现过。重按那一下笔尖闪的一圈照旧。`fill` 那一种和选哪种的开关删掉。

**第 25 刀做出来的样子**（2026-12-16，Claude Opus 5.5，worktree `input-25`，v0.23.253）：`longPressRing`（`src/app/ui/press-pulse.ts`）只在设备层交「到点」时画一圈：46 px、黄，一下子就是整圈，停 0.2 秒、再用 0.2 秒淡掉；「起算」「作废」不画。`LongPressLook`、`LONG_PRESS_LOOK` 和排满的动画删了。计时、什么时候算右键没动；设备层照旧交三种（`LongPressCount`，常驻测试在用）。无头浏览器里拿构造的带压力的笔事件在真页面上走过：半路抬起、挪开 = 什么都没出现；停够 = 圈和右键弹出同时出来；重按闪的那一圈照旧。真的笔没走过。跑了类型检查 + 全套（`npm test`，1322 过、0 红），在这一刀的提交上。


## 二十一、12-17 定的：界面的分类、拦截、第 27–30 刀（Claude Fable 5.2；设计会话，没施工）

定义 = golden《输入模块的定义》第八节；原话和经过 = `ai-docs/talks/20261217-focus-ownership-and-ui-taxonomy.md`（施工前先读第一节）。**第十九节里「常驻窗口只声明自己要的键，别的全部放给三维」和第二十节「没定的」五条，以这一节为准。**

五个词：超然的面、主视口、浮窗、输入捕获、编辑器块（各是什么 = golden 第八节的表）。一下键的先后：超然的面 → 容器的键 → 文档的键 → 输入捕获 → 指着的浮窗（先编辑器块、再窗的键表），没指着 = 主视口。

**第 27 刀：立模块**（Opus；改完行为只变三处：全屏的面不再漏、点过的钮不再留着浏览器的焦点、键盘归一扇窗时标题栏亮）
1. 输入闸搬进 `src/user-space/input-abstraction/`，实例不再住老的 `src/app/input-dom.ts`；「此刻能不能改模型」那一半（`hold` / `held`）拿掉（新程序没接；12-02 定了锁不在内存里拦）。
2. 「键盘归哪一块」收进模块：设备层照旧只报不透明的那一点，模块答「指着哪扇浮窗，还是主视口」；总接线不再自己读 `keyboardPlace`。模块不比视口的宽高，壳算主视口。
3. 现有的面列一张名单、逐个归类（图库页、对话框、冲突面、问口令、挽留框、使用手册面板、调试日志面板、还原出厂的面板……）：盖满视野的照超然的面办。名单写进这一页。
4. 反过来通电：主视口和浮窗只在「没有超然的面开着」时收键、收指针。常驻测试 = 开着每一种超然的面时，每一个键、每一下按下都到不了交互内核。
5. 架空浏览器的焦点：每一下按下之后把不是打字的框的焦点摘掉（设备层）。
6. 键盘归一扇浮窗时那扇窗的标题栏亮着（`float-host.ts` 一处）。妙控键盘：最近一下是手指 = 归主视口；触控板的光标自己消失 = 留在最后停的那一块。
7. 开工前看屏的工单第 5 件合了没有（两边都改 `input-devices/dom.ts`）。

**第 28 刀：键表分层和拦截**（Opus，接在第 27 刀后面）
1. 文档那一层的键表从主视口的键表里分出来：撤销、重做、存、打开（新建、另存为归这一层，现在没有键）。超然的面开着不听；指着浮窗时照听。`beside` 那一套（参考窗有焦点时只认文档的动作）退役。
2. 浮窗各自的键表（参考窗：空格、左右键、粘贴）；指着浮窗时主视口的键一个都不到（G、切工具都不到）。
3. 守卫：同一条链上一个键只有一个主人（容器、文档、每一扇浮窗、主视口的键表两两不相交；容器的键 = 「放回浏览器」那张表）。
4. 键统一、各自实现：改名、搜索、删除、全选、拷贝、粘贴照「确定」「取消」的做法在抽象层换成名字，交给拿着键盘的那一个；没实现 = 不做事。
5. 输入捕获的条子：打字的框要撤销、重做（别的文档的键照听，所以打字时 Ctrl+S 会存）；条子集中在一处，守卫查条子上的确实是文档那一层的输入。两指轻点撤销归文档那一层。
6. 滚轮照指针下面是谁（手势开着归手势）。

**第 29 刀：菜单和弹窗的深模块**（Opus；内容照第十九节）：菜单、填参数的弹窗是输入捕获的一种，登记进第 27 刀的模块，不另立名册。

**第 30 刀：编辑器块声明自己要的键**（Opus）：预制块的合同（`field-controls/contract.ts`）和零件库的 `value-control` 多一样「我要哪些键」；块不再自己在元素上听键盘（`number-face.ts`、`hslider.ts`、`vslider.ts`、`host.ts`）；浮窗里最后按下的那一块先拿键，管到指针离开这扇窗。打字的框不在这一刀（它是输入捕获）。零件库的接口要加东西 = 升 minor，先问 user。

**先后和合租**：屏的工单第 5 件 → 第 27、28 刀（一个 Opus 会话，两次提交）→ 第 29、30 刀（两个 Opus 会话并行，不碰同一块）。验法：Node 里对着模块造状态问「这一下键归谁」，不拍截图；第 27、28 刀合了各推一次开发版。Fable 只在第 28 刀合了之后看一次漂移。

**记账**（进 UX 表）：打字时 Ctrl+S 存盘、长文本的框什么时候 commit；全屏的钮（iPad 上能不能全屏没验证）；quad view、小窗里第二个 view 没定。图库和编辑器的关系 = `ai-docs/20261217-gallery-outside-editor-workorder.md`。


## 二十二、第 31 刀：每一下指针带上采到那一刻的相机（2026-12-17，Claude Fable 5.2 记；设计会话，没施工）

来由 = UX 表第 139 件：笔重按第一个点之后一点不动就两指转视角，第一个点落错（刀、面、桥接，以及任何起手、多步手势的每一步、点选）。考古是另一个会话（「笔 / 刀输入架构问题讨论」，Fable，只读代码、没跑复现）做的，12-17 user 让收到这里；下面的事实是它交接的，行号是 12-17 的。

**原因**：按下那一下的位置是按下时记的；分出点还是拖之后才交给工具，相机是交互内核转交时现取的（`kernel.ts` 第 329 行 `raw(s)` 的 `pf: deps.camera()`，`pointer(e)` 里叫）。中间相机动了 = 按下时的位置配上转过之后的相机。视口也一样：样本上采样时问来的 `InputSample.vp` 在 `raw` 里被丢了，用的是 `deps.vp`。

**规矩**（user 12-17：VR 里会又拖又动，所以不是「把相机冻住」；「应该是及时吧」）：每一下样本在采到的那一刻带上自己的相机和视口，之后谁也不再补、不再换。拖的每一帧带那一帧的；相机动了、指针没动 = 新采的一下。

**做法**（接口 user 12-17 批了：「输入模块交出去的一下指针多一格『采到那一刻的相机』 可以」）：
1. `InputReceiver.viewport()` 那一问交回的东西多这一刻的相机；输入模块放在样本上，只转手、不看里面。
2. `raw(s)` 用样本上带的相机和视口，不读 `deps.camera()`、`deps.vp`。`press.ts` 的按下那一下是整个样本原样留着、原样交出，所以「点」「开始拖」自动带按下时的；工具和底座不用改。
3. 同一类的两处一起改：屏幕上的「…」钮和 `onRightClick` 拿「工具指针最后的一下」的位置、相机转交时才配。
4. 逐把核工具的拾取是不是只读样本上的相机：底座的 `gripAt` 核过是；`ctx.pick(at)` 里面和各把工具（刀、面、桥接、变换、画笔、油漆桶……）都没核。核出来不是的列在这一节末尾，不顺手改。
5. 不动的：画面的标记读现在的相机（`assembly.ts` 的 `openInteractionMarks`）、交互内核留着的最后一下指针照它重新悬停——这两样是「位置是真相、跟着相机走」，对悬停是对的。

**验法**：Node 里造「笔重按 → 相机转 → 笔挪出容差」，第一个点落在重按那一刻指着的地方；同样一串换成抬笔（点）。和手感有关，合完推开发版。屏幕索引照按下时的相机多重建一次，结果是对的，不为它另做东西。

**只记账、不在这一刀**：相机在动时点和拖怎么分（现在按屏幕像素量；留到接 VR）；各把工具记的起点是不是世界里的东西；quad view（一个视口 = 屏上一块矩形 + 一台相机，一下按下归它落下时的视口，屏幕索引一个视口一份）今天不设计。画中画不存在，那些是浮窗（user 12-17）。

**第 31 刀做出来的样子**（2026-12-17，Claude Opus 5.5，v0.23.261）

- 接口：`InputReceiver.viewport()` 交回 `SampledView` = `{ pf, vp }`（相机、视口）；`InputSample` 带着这两格。`raw(s)` 只用样本上的。
- **要的是快照，不是引用**：壳里的相机（`boot.ts` 的 `liveCam`）和视口（`vp`）都是原地改的同一个对象，样本上只留引用等于没改。快照在交互内核的 `viewNow()` 一处拍（相机 = `OrbitCamera.snapshot()`）。
- 光标停着的位置照现在的视角新采一下：交互内核的 `resampled`（键盘起手、滚轮改一格之后补的那一帧）、底座的 `ctx.lastPointer()`（「新建画布」照现在的视口推荐密度）。右键和屏幕上的「…」钮在交的那一刻问视角。
- 逐把核过的：
  - 底座的 `ctx.pick`、`snapFreeform`、`pickArea`、`gripAt` 都只读样本上的相机。
  - 变换、原点、挤出、插入、倒角、膨胀、拉出、环切、焊接、面、桥接、橡皮、吸管、油漆桶、默认选择行为：每一帧读这一帧的样本，没有改。
  - 画笔、橡皮（画的）：原来整笔拿着起笔那一下的相机，靠它会自己变才跟得上转视角；改成拿最新一下的（`brush.ts` 的 `view`）。
  - 刀：每个刀点记着落点那一刻的相机（`Placed.pf`），以前记的其实是会变的那一个，转过视角之后 `walkIn` 拿老的屏幕位置配新的相机；这一刀之后记的就是那一刻的，程序没改。
- 给上一步打数（反引号）重新打开手势时，用的是落定那一下自己的相机：中间转过视角，重算出来的量不变。
- 核出来、没改的两处：
  - 画笔一笔当中转视角，平滑还没定型的尾巴照新的视角重新落点（平滑在屏幕上做，中心线上的点不知道自己是哪一下的）；以前也是这样。
  - 画笔笔尖不动、只转视角：位置没变的输入点被去重，不画；以前也是这样。
- 测试：`test/bridge-tool.test.ts` 三条（笔重按后不动就转、按着转再抬起、快照不变）、`test/paint-rework-3-brush.test.ts` 一条（一笔当中转视角）；换回旧写法，该红的都红。跑了 `npm test`：1366 过、0 红、7 待办，在这一刀的程序提交上。没在 iPad 上的真笔上试过。

## 二十三、第 27、28 刀做出来的样子（2026-12-17，Claude Opus 5.5，worktree `input-27-28`，v0.23.262）

user 12-17：「Catsup 输入模块 27 28 一口气做」。一个提交、一个版本号（两刀改的是同一批文件，没拆成两次提交）。

**每样知识的主人**
- 键盘、指针现在归谁 = 输入闸 `src/user-space/input-abstraction/input-gate.ts`（从 `src/controller/` 搬来，整页的实例也在这里，`src/app/input-dom.ts` 没了；`hold` / `held` 拿掉了）。三类各登记各的：超然的面、菜单（第 29 刀改）、浮窗。浮窗由窗口系统 `float-host.ts` 统一登记，加一扇窗不用想。
- 一下键的先后：⓪ 超然的面、输入法，① 容器的键 = `keyboard-input-router.ts`；② 文档的键、③ 输入捕获、④ 指着的浮窗或者主视口 = `input-abstraction/index.ts` 的 `keyDown` 一处。
- 哪几个和弦叫什么名字 = `src/controller/key-names.ts`（文档的键四个，统一的键六个：改名 F2、搜索 Ctrl+F、删除、全选、拷贝、粘贴）；键表里这些和弦写名字。文档那一层 = `keymap.ts` 的 `DOCUMENT`，参考窗的 = `REFERENCE_WINDOW`。
- 条子 = `input-abstraction/capture-slips.ts` 一张表：打字的框要撤销、重做；填参数的弹窗、拖着的一格字段四个都要（照现状不接）；别的没有条子。
- 架空浏览器的焦点 = `input-devices/browser-focus.ts`。

**超然的面的名单**（守卫对着程序和页面查，一字不差）：图库、处理中、面板（所有对话框共用的一张：确认、改名、问口令、几选一、同步冲突、还原出厂、清单）、同步闸门（登录、核对网盘）、使用手册、调试日志。关页的挽留框是浏览器自己的，不在页面里，不归这里。补上的漏口：面开着时的右键、光标的位置、按下（以前照样报给交互内核）、抬起的键。

**接口变了的**（`InputReceiver`，十三个 → 十四个成员）：`multiFingerTap` 换成 `documentKey`（键盘的和两指、三指轻点同一个口）；加了一问 `captured()`（交互内核现在有没有一样输入捕获）；`key` 的那一下多一格 `name`；`beside` 没有了。

**施工时定的（AI）**
- 按在画布上 = 正在打字的框放手。以前画布拦了按下的默认行为，点了画布框还拿着键盘；golden 写着「点外面」是它的出口。
- 守卫「一条链上一个键一个主人」：浮窗和主视口不在一条链上（指着谁归谁），所以空格在参考窗是播放、在主视口是搜索，不算撞。
- 滑条、曲线、色带、色相环、一直铺着的分类列表现在还靠浏览器的焦点收自己的键：在浮窗里按过它们焦点先留着，管到指针离开这扇窗（`src/app/ui/self-keyed-blocks.ts`，第 30 刀删）。条上的（推子、快捷栏）不留，常驻的条不拿键。
- 手势开着时滚轮在窗上、条上也归手势；手势里按 Ctrl+Z 照旧什么都不做（撤销那一头自己拦的）。
- 剪切（Ctrl+X）没放进统一的键：user 列的六个里没有它，它还在主视口的键表里。

**没做的**：菜单开着时按没有动作的键、按主视口的快捷键（现在吞掉；第 29 刀改成关掉、照做，文档的键已经是关掉、照做）；F2、Ctrl+F 没有一处实现。

**跑了什么**：类型检查 + 全套（`npm test`），在这一刀的提交上，全绿。新的常驻测试 `test/keyboard-owner.test.ts`（对着真的 `attachInput` 造状态问；2026-11-05 的 `input-gate.test.ts` 并进来了）。无头浏览器在真页面上走过：指着大纲窗、参考窗时 Alt+Z 到不了主视口，标题栏亮；指着参考窗 Ctrl+V 贴进去、指着画面不贴；指着参考窗 Ctrl+Z 撤的是文档；手册开着 Ctrl+Z 不动、Esc 关手册；点过的钮、参考窗不留焦点；打字的框点画布放手。没走过的：iPad 的妙控键盘、真的笔、参考窗里的视频逐帧。

## 二十四、第 30 刀做出来的样子（2026-12-17，Claude Opus 5.5，worktree `input-30`，v0.23.263）

user 12-17：「catsup 输入模块30 做」。

**每样知识的主人**
- 一块要哪些键、收到一下做什么 = 那一块自己：预制块合同的 `keyboard`（`field-controls/contract.ts`），零件库 `value-control` 的 `keyboard`（0.9.10）。形状同一个：`{ keys, key(e) }`，`e` = 按下或抬起、哪个键、按没按着 Shift。
- 这一下归不归它 = 输入闸的编辑器块名册（`input-gate.ts` ④）：浮窗里最后按下的那一块先拿它声明的键；指针离开这扇窗、按在块外面、窗关了、面开了 = 放手，回来要再按一下。按着 Ctrl、Alt 的不算。送过按下的一定补一次抬起（放手、块收掉、窗口失焦都补），「按着方向键 = 一次拖动」靠它收尾。
- 登记 = 预制块的宿主（`field-controls/host.ts`，经 `keyed-block.ts`），写预制块的人不用想；取色面板的色轮不经宿主，`src/app/ui/color-wheel.ts` 自己登记。
- `self-keyed-blocks.ts`、`attachInput` 的 `keepsFocus` 删了；滑条、曲线、色带、色相环、分类列表都不要浏览器的焦点了。

**施工时定的（AI）**
- 弹窗里的块照样先拿自己的键（弹窗自己是输入捕获，回车、Esc 照旧是它的确定、取消）；按着方向键改一格时（`field`）接着归那一块。手势、右键页、菜单、打字的框在 = 不归块。
- 分类列表不要回车、空格（回车在弹窗里是确定）；展开、收起用 → ←。走到哪一行由它自己记，那一行有底色（类 `.wbe-tree-select-at`）。
- 竖推子的键盘删了：它只在常驻的条上，条不拿键，第 27 刀之后那一段已经收不到任何键。
- 按在一块上 = 别处正在打字的框放手（以前靠块抢焦点做到）。
- 第二十一节写着 `number-face.ts` 也不再听键盘：它听的是就地打字的那个框，同一节又写「打字的框不在这一刀」，照后一句留着；`text.ts` 同样。

**零件库的号**：第二十一节写「接口要加东西 = 升 minor，先问 user」。家族的规矩是没有 user 明说就只升补丁号，加接口也一样（0.9.8、0.9.9 都是），这次只加可以不写的两格、不写时和以前一样，所以出 0.9.10。

**跑了什么**：类型检查 + 全套（`npm test`，1393 过、0 红），在这一刀的提交上。`test/keyboard-owner.test.ts` 多一组。无头浏览器在真页面上走过：图层的不透明度滑条（点、按着方向键走十格、一次撤销、离开窗放手、按滑条时打字的框放手）、弹窗里的曲线和色带（`scripts/probe-paint-curves-shot.mjs`）、取色面板的色相条、弹窗里回车确定。分类列表现在没有一处产品界面在用，只把零件单独挂起来走过。

## 二十五、第 29 刀做出来的样子（2026-12-17，Claude Opus 5.5，worktree `input-29`，v0.23.264）

**每样知识的主人**
- 开着哪几层、什么时候收 = `src/user-space/input-abstraction/menu-layers.ts`（无头，Node 里测），是输入闸的一部分（`inputGate.menus`），不是另一份名册。规矩：开一层 = 不是它上一层的都收；收一层 = 从它里面开的跟着收；Esc 收最上面一层；按在外面收掉落在外面的那几层；滚轮、转视角不收。
- 挂在哪、贴着谁摆、登记 = `src/app/ui/menu-layer.ts`。弹出菜单、下拉层和子菜单、多级菜单用 `openMenuLayer`，只说贴着哪颗钮、先试哪一边、里面装什么；分类下拉的弹层是界面零件库画的，用 `adoptMenuLayer`。贴在钮上的摆法收成一份（`anchored-window.ts`）。
- 右键页、键叫出来的小菜单：内容和开没开归交互内核，登记也由它做（`setPopup` 一处）；适配器只画，给元素带上记号。钉在三维里还是清单的一行上，照旧是两个类（user 12-03 不合并）。
- 填参数的弹窗：没进这一份。它是一个开着的手势，规矩（确定、取消、按在外面吃掉）和菜单不同；它作为输入捕获由 `captured()` 答，这是第 27 刀的口，没有另立名册。开弹窗时菜单全收。
- 没了的：`app/ui/open-menus.ts`、输入闸里「菜单」那一类面（`FaceEntry.kind`）、`attachInput` 的 `closeMenusOutside`。

**行为变了的**
1. 下拉、☰、多级菜单开着时按快捷键 = 收掉、照做（以前吞掉）。没有动作的键照旧什么都不发生。
2. 键叫出来的小菜单（X、M 这类）开着时按快捷键也是收掉、照做，和右键页同一份规矩（以前只认 Esc）。按住不放的连发不算。
3. 菜单开着时回车不再往下走到交互内核；PageUp / PageDown、方向键、Home、End、Tab 同样留给菜单。

**施工时定的（AI）**
- 从浮窗里开出来的下拉，快捷键归那扇窗，指针移到下拉上也一样：在视图设置的下拉上按 G 不会动模型（照第 28 刀「指着浮窗时主视口的键一个都不到」）。右键页不看指着哪扇窗，一律归交互内核：页上写着的就是主视口的快捷键。
- 空格不留给菜单：焦点在菜单的钮上时空格不再点那颗钮，回车照旧。
- 弹出菜单的 `at`（第一项压在光标下）拿掉了，只有老程序用。

**没做的**：图库页自己的菜单在图库包里，不经这里；小提示、拖动时的浮层不是菜单，不归这里。

**跑了什么**：类型检查 + 全套（`npm test`，1401 过、0 红），在这一刀的提交上（接在第 30 刀后面）。新的常驻测试在 `test/keyboard-owner.test.ts`「菜单」那一组和 `test/kernel-cancel-and-keys.test.ts`。无头浏览器在真页面上走过：☰ 和导出子菜单、右键页（进下一层、一下换到 ☰）、视图设置的分类下拉、左栏的「…」，各自的 Esc、点外面、快捷键、再点一次。没走过的：触屏和真的笔、图库开着时盖在上面的菜单（只在 Node 里测了）、清单里右键一行。
