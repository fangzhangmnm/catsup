# 第七刀（预演的底座）：施工单

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 2922381c
> user 11-21 晚：「现在开始做预演的底座，45分钟」（总账 1.366）。
> **这一刀只认这一页。** 设计的来历在草稿第三稿 `20261121-knife7-preview-base-definition.md`（背景，可以不读；和这一页打架以这一页为准）。和草稿不一样的地方列在第八节。
> user 定过的（原话在总账 1.311、1.314 到 1.318、1.346、1.347、1.349、1.351）：手势中间真相就是预演的样子；预演的时候不存盘，自动保存要等人；命令必须能重放；画面和展开自己来问；底座只认「一步」和「命令」；被打断照画画软件；刀和复制接着挪可以一步一步退；小表的四种预设可以；历史里给会话做记号要；会话的状态用按名字存 JSON 的小表可以、注意性能；这一刀只搭地基，把老程序的工具接上来是后面的刀。
> 标【统筹定的】的是统筹先定的默认，user 没说过，可以推翻。

## 〇、先读这八条

1. **上限四十五分钟（user 定的）。** 六段，按先后做，每段做完就提交。到点停在段的边界上；做到一半到点，那一半不提交。后面的段没做到，报告里写做到哪。
2. 第二、三节是定义，要守。**两句话顶着**（定义里两条互相矛盾，或者照定义做下去和代码走不通）：停下来报，两句话，不自己挑一边做下去。
3. 第五节是统筹的侦察，**不是全可信的**。读了什么、没读什么写在 5.3。和你读到的不一样，以代码为准，报告里写「侦察哪几处不对、哪几处漏了」。侦察是信息，不是指令。
4. 施工单没写的设计问题（一个口长什么样、一样东西归谁）：停下来问。实现上的事自己定，报告里写。
5. 代价只是指导意见，不写成量时间的测试。可以用撤销库现成的「碰过几格」这类数；公开的面上量不到就报，不另开口。
6. 测试只用公开的面（`lib/commands` 的出口、`lib/workpiece` 的出口）。每段至少故意弄坏两处，看哪几条红。
7. 不碰画画内核那份拷贝（`src/paint/kernel/`）；不用 `git add -A`；只提交自己的文件。
8. 全套最后跑一次，报数。施工记录写在这一页末尾，再发一句话给统筹。

## 一、这一刀是什么

在工件上面加很薄的一层（`lib/commands/`），让「人做一次操作」只有一种做法：工具只说「哪条命令、什么参数」，这一层负责把它跑在开着的一步里、每帧换参数再跑、落定、取消、做完之后再改参数。

| 概念 | 是什么 | 它拿着什么 |
|---|---|---|
| 命令 | 名字对一个函数：给它一步和参数，它往工件里写 | 命令表拿着全部命令 |
| 手势 | 工件上开着的那一步的唯一主人 | 那一步；到现在跑过、还算数的命令；一张小表（别人要动历史、要存盘时它怎么收口） |
| 历史里的一条 | 一个手势落定的结果 | 落定时那几条命令和它们最后的参数；撤销用的旧值；可以有一个会话记号 |
| 会话 | 工具连着做的好几个手势（刀连切、复制接着挪） | 好几条历史，带同一个记号；会话自己的状态放在工作台里 |

手势只有三样原子：**跑一条命令、立保存点、退到某个保存点**；加上落定和取消。「预演」= 退到最近的保存点再跑一条。会话不是底座的对象，是工具的事；底座为它做的只有：历史里的记号、重新打开最上面好几条、放会话状态的地方（工作台）。

```
工具（手怎么动，是它的事）
   │  跑一条命令 / 立保存点 / 退到某个保存点 / 落定 / 取消 / 重新打开上面几条
   ▼
手势 ──（查名字）──▶ 命令表
   │  开一步 / 立保存点 / 退回 / 试查 / 落定 / 取消 / 撤销
   ▼
工件（数据；规矩在落定时查；戳在落定时铸）
   ▲
   │  每帧自己来问「这个版本号之后变了什么」
画面那一头、面板、依赖图                ← 底座不通知任何人
```

**前人是谁、栽过什么**

- **老程序（0.x）。** 预演在影子上跑，落定再跑一遍；每帧整条指令重跑（挤出每帧重做「长出新的」那一半）；两个内核各一套影子；推拉预演和提交差「落地合并」；数值小窗不认的输入会把原来那一手弄丢；刀的落点不在任何一条指令里。
- **画画软件。** 一次手势一张令牌一步；净变化是零不占历史；浮层变换逐条进历史、逐条退；选区和浮层是进撤销不存盘的数据；正画着的一笔被打断就取消；自动保存让路给做到一半的操作，但不让路给一直挂着的预览（它让过，自动保存被饿死，改了的东西永远落不了盘）；人自己按保存前先把挂着的应用掉（没这么做的时候出过「填完色保存，颜色没了」）。它清点全部多步操作得出的定律：同时至多一个开着的事务；事务开着时历史是锁着的；**想要中途能一步一步撤销，就不能挂着事务；挂着事务，撤销键只能先把它收口**。它当年的两条要求：各部件的记录两两可以交换；乱用有写明的结果、在调用的地方响。
- **Blender。** 工具自己记初值、每帧从初值算；做完再调参数是撤销加重做。
- **数据库。** 事务、保存点、照日志重放。

**我们故意不一样的**

1. 预演写进真相，只有一份；落定不重跑。
2. 预演、落定、取消、撤销、保存点在数据这一层只做一次，对部件、property、几何、画、工作台是同一个办法。
3. 历史里两样都有：旧值（撤销用）和命令加参数（重放用）。
4. 钟、随机数、新 GUID、要问人的，都在命令外面。
5. 挂着的预演也在真相里（画画软件放在真相外面）。代价是要存盘时它得让开，所以有那张小表。

## 二、定义之一：工件这一头加的（`lib/workpiece`）

### 2.1 工作台：进撤销、不存盘的数据（工件的第七样数据）

名字用撤销库已经有的词：**工作台（workbench）**（`doc.ts` 的 `WORKBENCH_KIND`、容器的 `workpiece: false`）。草稿里叫 desk，改掉：画画软件里 desk 是不进撤销的桌面状态，是另一样东西。

```ts
// Step 加一个动作（算改数据的动作：做成了 openSeq 加一）
/** 工作台：按名字放一份 JSON。不给值 = 拿掉这个名字。值进门查能不能写成 JSON（查不过 = 抛，什么都没动），拷一份冻住。 */
setWorkbench(name: string, value: Json | undefined): void;

// Workpiece 加两个读法（一步开着时读到的是这一步里现在的样子）
workbench(name: string): Json | undefined;        // 冻住的那一份
workbenchNames(): readonly string[];

// Changes 加一栏；ReportSink 加一个口
readonly workbench: readonly string[];            // 这一段里真变了的名字；没有 = 空的（不是 undefined）
workbench(name: string): void;                    // ReportSink
```

1. 进撤销：撤销、重做、取消、退到开头、退到保存点，都跟着走。
2. 不进文件：`freeze / encode` 不写它；`open` 出来是空的。
3. 不算改过：不换任何 asset 的戳和时刻；`isDirty()` 不看它；清单的 `added / removed / changed / parts / refs` 里没有它。
4. 修改锁锁着时照常能写；只动了工作台的那一条历史，锁着时照常能撤销、重做。
5. 只动了工作台的一步照样进历史，一条；那一条的 `etag`、`at` 是空字符串（`entryOf` 对没有戳的那一条现在就这么交）。
6. 净变化是零（写了又写回原值、加了又拿掉）= 不进历史、清单的 `workbench` 是空的。和别的数据一样。
7. 名字是非空字符串。值里的 GUID **不算引用**：不进依赖图，`repoint / duplicate / removeAsset` 不碰它。指着的东西不在了，是读它的人的事。
8. 性能的四句（user 1.351「注意一下性能」）：一个名字的值占的字节算进撤销的额度（照 property 的估法）；写一个名字只动这一个名字，别的名字的值不拷、不比；清单只报变了的名字；`changesBytes` 里一个名字算 64。
9. **一个名字一个主人**【统筹定的】：底座和工件不认识任何名字。以后哪个模块用一个名字，就由它登记：只许一条命令写它、一个函数读它。选区照这条——以后换成和几何并排的一列时（总账第四节第 60 条，第八刀），只换这一条命令和这一个函数。这一刀只在例子命令里用。
10. 指导意见：一个名字的值在几 KB 以内。更大的不该放这里。

### 2.2 历史里一条的会话记号

```ts
interface HistoryEntry { /* commands、etag、at 照旧 */ /** 属于哪个会话；没写 = undefined。 */ readonly session?: string }
commit(commands?: readonly Command[], opts?: { readonly session?: string }): Changes;      // Step
```

1. `session` 给了 = 非空字符串；不是 = 抛，这一步还开着，什么都没变。
2. 记号跟着这一条历史走：撤销再重做回来还在；`history`、`peekUndo(back)` 都交得出。
3. 不进文件。工件不解释它（不拿它分组，不拿它撤销）。
4. 这一步净变化是零、没进历史：记号没处放，丢掉。

### 2.3 试查规矩

> 第七刀之二改了，见 `20261121-knife7b-reopen-one-workorder.md`（1.2：`Step.check()` 拿掉了）。

```ts
/** 试查：现在落定会不会被规矩拒。不落定、不铸戳、不改任何东西，openSeq 不变。
 *  交回的就是这时落定会装进 RuleRefusedError.problems 的那一份；空的 = 规矩这一关不拒。 */
check(): readonly RuleProblem[];      // Step
```

只管工件的规矩这一关（`commit` 里的第 ①、② 下）。它是给「重新打开好几条」落定之前先试一遍用的（3.5 第 6 条）。

### 2.4 加一样数据不点名（收掉总账第四节第 62 条 M1、第 55 条 V7）

工件里「照固定的先后挨个问每一样数据」的地方不许点名。现在还点着名的三处收掉：

- 发完一份清单之后清各自翻转的记账（`Core.clearFlips`，点了六样的名字）；
- 退到保存点时「只报翻过的」那个开关（`#rewindTo` 里那张六样的名单）；
- `parts.beforeRewind(k)`（工件那一层单叫的）。

办法：`AssetData` 加口，工件照 `data()` 的先后叫，没有的答空。口的签名（名字可以调，报告里写）：

```ts
/** 清掉「最近翻过的」记账。工件在发完一份清单之后、翻一步之前叫。 */
clearFlips(): void;
/** 要退到第 k 个保存点了，撤销库动手之前叫一次；没有要准备的 = 什么都不做。 */
beforeRewind(k: number): void;
/** 上报的口径：true = 只报最近翻过的（退到保存点那一下）；false = 照常。工件设，用完一定设回去。 */
flipsOnly: boolean;
```

工作台是第七样，进 `data()` 那张名单，照同一套口答。**验收**：工作台接进来之后，`workpiece.ts` 里出现它的地方只有：构造时 new 一次、`data()` 名单里一项、它自己的那三个方法（`setWorkbench / workbench / workbenchNames`）；上面三处里不再出现任何一样数据的名字。怎么守（源码守卫或者别的）你定。

## 三、定义之二：底座（`lib/commands/`）

只 import `lib/workpiece` 出口上的东西。不 import 部件、几何、走法、撤销库。

### 3.1 接口

```ts
import type { Command, Json, RuleProblem, Step, Workpiece } from "../workpiece/index.ts";

export type Call = Command;                                    // { name, args? }
/** 命令拿到的一步：类型上没有立保存点、退回、试查、落定、取消。 */
export type CommandStep = Omit<Step, "savepoint" | "savepoints" | "rewind" | "check" | "commit" | "cancel">;
/** 命令能读的工件的面。 */
export type Reader = Pick<Workpiece, "asset" | "assets" | "parts" | "refs" | "workbench" | "workbenchNames">;

export interface CommandDef {
  /** 照参数往这一步里写。结果只看两样：进来时工件的样子、参数。返回值原样交回给调的人（比如新长出来的行号），底座不存。 */
  run(wp: Reader, step: CommandStep, args: Json | undefined): unknown;
  /** exact（缺省）= 照参数重跑得到一模一样的；none = 重放不出来（画画内核里的一笔）。 */
  readonly replay?: "exact" | "none";
}
export class CommandTable {
  define(name: string, def: CommandDef): void;                 // 同名第二次 = 抛
  get(name: string): CommandDef | undefined;
  names(): readonly string[];
}

/** 开手势时带的小表：别人要动历史、要存盘时，这个挂着的事务怎么收口。 */
export interface GesturePolicy {
  /** 撤销键。先收口：取消 / 落定 / 退一级 / 不理；收完要不要接着照常撤销一条。 */
  readonly undo: { readonly close: "cancel" | "commit" | "back" | "none"; readonly thenUndo: boolean };
  /** 重做键：取消自己再重做一条 / 不理。 */
  readonly redo: "cancel-then-redo" | "ignore";
  /** 被打断（指针被系统收走、窗口失焦、页面藏起来、切工具）：取消 / 留着 / 落定。 */
  readonly interrupted: "cancel" | "stay" | "commit";
  /** 空闲的自动保存来了：让它等 / 取消自己让它存。 */
  readonly idleSave: "wait" | "cancel";
  /** 人自己按保存、换文档：落定再存 / 取消再存 / 交给壳去问人。 */
  readonly explicitSave: "commit" | "cancel" | "ask";
}
export const HELD: GesturePolicy;    // 手正按着（拖、一笔）
export const HOVER: GesturePolicy;   // 悬停的预演（可以无限期挂着）
export const PANEL: GesturePolicy;   // 开着小窗调
export const MICRO: GesturePolicy;   // 一串做完了的小动作，还没封口

export interface Gesture {
  readonly label: string;
  readonly policy: GesturePolicy;
  readonly session: string | undefined;
  readonly closed: boolean;
  /** 到现在跑过、还算数的命令，照先后。 */
  readonly calls: readonly Call[];
  /** 现在有几个保存点。 */
  readonly marks: number;
  /** 这个手势已经让空闲的自动保存等了几次。 */
  readonly deferred: number;
  /** 重新打开的手势：原来那几条历史各自的命令（从老到新）；不是重新打开的 = null。 */
  readonly reopened: readonly (readonly Call[])[] | null;
  /** 在现在的样子上跑一条命令。 */
  run(call: Call): unknown;
  /** 立一个保存点，交回它是第几个（第一个是 1）。 */
  mark(): number;
  /** 退到第 k 个保存点刚立好时的样子（0 = 这一步开始时）。那之后跑过的命令不算数了，比 k 晚的保存点作废。 */
  backTo(k: number): void;
  /** 预演 = backTo(marks) 再 run(call)。 */
  preview(call: Call): unknown;
  /** 落定。nothing = 净变化是零、没进历史；restored = 重新打开的手势没改东西，历史和打开之前一样。 */
  commit(): "committed" | "nothing" | "restored";
  cancel(): void;
}

export class Gestures {
  constructor(wp: Workpiece, table: CommandTable);
  readonly open: Gesture | null;
  /** policy 不给 = HELD。已经有一个开着 = 抛。 */
  begin(opts: { readonly label: string; readonly policy?: GesturePolicy; readonly session?: string }): Gesture;
  /** 直接做一次 = 开、跑、落定。抛了 = 什么都没变。交回命令的返回值。 */
  do(call: Call, opts?: { readonly session?: string }): unknown;
  /** 重新打开最上面 n 条（不给 = 1；policy 不给 = HELD）。打不开 = null，什么都没动。 */
  reopen(n?: number, policy?: GesturePolicy): Gesture | null;
  /** 最上面连着几条带同一个会话记号。最上面那条没有记号、或者没有可撤销的 = null。 */
  topSession(): { readonly session: string; readonly count: number } | null;
  /** 把一条条历史的命令照先后重做出来，一条历史一步。 */
  replay(entries: readonly (readonly Call[])[]): void;
  /** 撤销键。有手势开着 = 照它的小表；没有 = 工件的撤销。 */
  undo(): { readonly closed: "cancel" | "commit" | "back" | null; readonly undone: boolean };
  /** 重做键。 */
  redo(): { readonly closed: "cancel" | null; readonly redone: boolean };
  /** 被打断：照开着的手势的小表。交回做了什么；没有手势开着 = null。 */
  interrupt(): "cancel" | "commit" | "stay" | null;
  /** 要存盘了。idle = 空闲的自动保存；explicit = 人按的；leaving = 页面要走。交回 go = 可以存了；wait = 等；ask = 壳去问人。 */
  beforeSave(kind: "idle" | "explicit" | "leaving"): "go" | "wait" | "ask";
}
/** 命令越权（落定、取消、撤销、立保存点、退回了这一步），或者重新打开落定时试查过了真落定却被拒。 */
export class CommandMisuseError extends Error {}
/** 命令的体检（3.8）。 */
export function checkCommand(make: () => { wp: Workpiece; table: CommandTable }, call: Call, other?: Call): Promise<void>;
```

`new Gestures(wp, table)` 对着真的 `Workpiece` 不用转型。

### 3.2 命令的七条

1. 结果只看两样：进来时工件的样子、参数。不读钟，不掷随机数，不铸 GUID，不读屏幕、相机。这些由工具在外面取好、变成参数。
2. 参数是 JSON。`run / preview / do` 进门查一次能不能写成 JSON，查不过 = 抛，什么都没动。命令拿到的和记进 `calls` 的是冻住的：调的人之后改自己手上那份，不影响已经跑过的。
3. 命令是同步的。要等的、要问人的在命令外面做完，答案放进参数。
4. 往工件里写的数，算它的路上只许用加减乘除、`Math.sqrt / abs / floor` 这些每一位都有定论的，和 `lib/exact-math`。
5. 不许靠 `assets()` 交出来的先后；不许把读出来的整列、成批改的视图留到下一次。
6. 拿到的一步上没有立保存点、退回、试查、落定、取消（类型上就没有）。
7. 一条命令是「一条条往上跑」（刷子）、「每帧预演」（拖）还是「直接做一次」（按钮），由用它的工具定。命令自己不用知道。

### 3.3 手势的九条

1. 一个 `Gestures` 同时至多一个手势。**任何时候工件的样子 = 这一步开始时的样子，依次跑过 `calls` 里的每一条。**
2. `preview(c)` = `backTo(marks)` 再 `run(c)`。
3. **预演和落定差的东西必须写在参数里**（「这是落定」「真段数」）。落定的就是最后跑的那一份，底座落定时不重跑。
4. 命令抛了：工件、`calls`、`marks` 回到调这一次之前的样子，手势照旧开着，错原样抛。（`preview` 抛了：回到的是上一次预演还在的样子。）
5. `backTo(k)`：k 不是 0 到 `marks` 的整数 = 抛，什么都没动。
6. 落定：一条命令都不算数 = 取消这一步，交 `"nothing"`。否则把 `calls` 和 `session` 交给工件落定。规矩拒了（`RuleRefusedError`）= 手势照旧开着、样子没变，错原样抛。工件抛了别的 = 底座把这一步取消、手势关掉，错原样抛。
7. 落定、取消之后手势关了，再调它的任何一个动作 = 抛。
8. 手势手上只许有：那一步、还算数的命令和它们各在哪个保存点之后、标签、小表、记号、等了几次、（重新打开的）原来那几条。**不许留工件数据的拷贝，不许留每一帧的记录。**
9. 指导意见：一帧至多预演一次（笔一秒报一两百次，由工具收）。每一段自己成立的（画线的一段、一刀），各落定一条，不要让一个手势开很久。

### 3.4 小表

| 预设 | 撤销键 | 重做键 | 被打断 | 空闲自动保存 | 人按保存 | 照谁 |
|---|---|---|---|---|---|---|
| `HELD` 手正按着 | 取消，不再往下撤 | 不理 | 取消 | 让它等 | 取消再存 | 老程序；画画软件的一笔 |
| `HOVER` 悬停的预演 | 取消，再照常撤一条 | 取消，再重做一条 | 取消 | 取消自己让它存 | 取消再存 | 画画软件的填色预览：能无限期挂着的不许挡存盘 |
| `PANEL` 开着小窗调 | 取消，不再往下撤 | 不理 | 留着 | 让它等 | 落定再存 | 画画软件的「调整」「裁切」 |
| `MICRO` 一串小动作没封口 | 落定，再照常撤一条 | 不理 | 落定 | 让它等 | 落定再存 | 画画软件的面板连点 |

1. `begin` 收到的小表每一格都得是上面类型里的值，`close: "none"` 时 `thenUndo` 必须是 false；不是 = 抛，什么都没动。
2. **撤销键**（`Gestures.undo()`）：没有手势开着 = 工件的撤销，`closed: null`。有：
   - `cancel`：取消手势。`commit`：落定手势（被规矩拒 = 抛，手势还开着，没有撤销）。`none`：什么都不做。
   - `back`（退一级）：`marks ≥ 1` = `backTo(marks − 1)`，手势还开着，交 `closed: "back"`、`undone: false`；`marks === 0` = 取消手势，交 `closed: "cancel"`。
   - 收完之后手势关了、`thenUndo` 是 true：再调一次工件的撤销，`undone` = 它撤没撤成。
3. **重做键**（`Gestures.redo()`）：没有手势开着 = 工件的重做。有：`ignore` = 什么都不做；`cancel-then-redo` = 取消手势，再调工件的重做。
4. **被打断**（`interrupt()`）：`cancel` = 取消；`stay` = 不动；`commit` = 落定，被规矩拒 = 手势留着、交 `"stay"`【统筹定的：被打断时没人可问，不替人把做了的丢掉】。
5. **要存盘**（`beforeSave`）：没有手势开着 = `"go"`。
   - `leaving`：不看小表，开着的一律取消，交 `"go"`。存下来的是不含这半下的样子。
   - `idle`：`wait` = `deferred` 加一、交 `"wait"`；`cancel` = 取消、交 `"go"`。
   - `explicit`：`commit` = 落定、交 `"go"`，被规矩拒 = 手势留着、交 `"ask"`；`cancel` = 取消、交 `"go"`；`ask` = 不动、交 `"ask"`。
6. 底座不读钟。`deferred` 等了多少次之后提醒人、或者当成页面要走来办，是接自动保存的那一刀（第九刀）的事。
7. 工件的撤销、重做自己抛的（锁着时翻碰了工件的那一条 = `LockedError`）原样抛；这时该收的口已经收了。

### 3.5 重新打开最上面 n 条

> 第七刀之二改了，见 `20261121-knife7b-reopen-one-workorder.md`（1.1：重新打开只收一条，`reopen` 没有 n，第 6 条整条删）。

1. 打得开的条件：没有手势开着；n 是 ≥ 1 的整数；最上面有 n 条可撤销的；里面的命令名字都认识、都是 `exact`；撤销这 n 条每一条都撤得动。不满足 = 交 `null`，工件、历史和调之前逐样一样（撤到一半撤不动 = 把撤掉的重做回去）。
2. 打开 = 撤销这 n 条，开一步，把它们的命令照原样、照先后跑上，**每一条命令后面立一个保存点**。这时工件的数据和打开之前一样（戳和时刻除外：开着的这一步还没铸）。`reopened` = 原来那 n 条各自的命令；`session` = 最上面那一条的记号。
3. 取消、被打断时的取消、`beforeSave` 里的取消 = 取消这一步，再把那 n 条重做回来。数据、每个 asset 的戳、`history` 逐条（命令、戳、时刻、记号）都和打开之前一样；重做那一头原来有的也还在。
4. 落定时 `calls` 和原来的逐条相同（名字一样、参数写成 JSON 一样）= 照第 3 条办，交 `"restored"`。
5. n = 1、不同：照平常落定，记号用原来那一条的。被规矩拒 = 手势照旧开着（3.3 第 6 条）。
6. n > 1、不同：照原来的分法落成好几条——原来每条历史里有几条命令，现在还是那几条归它；`calls` 的总条数和原来不一样 = 抛，手势照旧开着。每条用它原来的记号。**要么全落成，要么回到调落定之前**：
   - 先在这一步里试一遍：退到开头，一条历史一条历史地重跑，每跑完一条历史的命令调一次 `check()`。有一处不空 = 把这一步恢复成调落定之前的样子（数据、`calls`、`marks`），抛 `RuleRefusedError`，手势照旧开着。
   - 都空 = 取消这一步，再一条历史一步地真做、真落定。净变化是零的那一条不进历史（和平时一样）。
   - 试查过了、真落定却被拒 = 抛 `CommandMisuseError`（这是有命令不守 3.2 第 1 条）；这时历史里是已经落成的那几条。
7. 小窗开着不等于手势开着【统筹定的】：改一次数（或者拖一次滑块）= 打开、预演、落定各一次。小窗只记着「最上面这几条是我的」（比 `peekUndo` 的命令和 `topSession()`），栈一变就作废。这样挂着的小窗不挡存盘。
8. 常用的拼法（不是底座的动作）：改第 j 条命令 = `backTo(j − 1)`，再把第 j 条和它后面的照新的各 `run` 一遍、各 `mark()` 一次。

### 3.6 重放

`replay(entries)`：有手势开着 = 抛。先查每个名字都认识、都是 `exact`，有不认识的 / `none` 的 = 动手之前抛。然后一条历史一步：照先后跑、落定（命令清单 = 那一条的）。中间哪一条抛了或者被拒：那一步取消，前面已经落成的留着，错里说清是第几条。

### 3.7 乱用的时候（各有写明的结果，在调用的地方响）

> 第七刀之二改了，见 `20261121-knife7b-reopen-one-workorder.md`（「重新打开时最上面那几条」现在只有一条；`reopen` 传数字进来 = 小表不合法、抛）。

| 乱用 | 写明的结果 |
|---|---|
| 已经有手势开着又 `begin / do / reopen / replay` | `begin / do / replay` 抛，`reopen` 交 `null`；什么都没动 |
| 手势关了还调它 | 抛 |
| 命令里把这一步落定、取消了，或者自己撤销、立保存点、退回（转型绕过类型） | 底座发现这一步不开着了、或者保存点的个数和跑之前不一样：能取消就取消这一步，手势关掉，抛 `CommandMisuseError` |
| 命令写了一半抛 | 回到跑它之前（3.3 第 4 条） |
| 名字不认识、参数写不成 JSON | 抛，什么都没动 |
| 手势开着时有人绕开底座直接开工件的一步、撤销、重做 | 工件抛（已经有一步开着） |
| 手势开着时直接调 `freeze` | 工件抛；该走 `beforeSave` |
| 重新打开时最上面那几条不是工具以为的 | 工具先比 `peekUndo` / `topSession()`，不对就不打开 |
| 重放时有不认识的名字、重放不出来的命令 | 动手之前抛 |
| 忘了关手势 | 下一次 `begin` 抛；`beforeSave("leaving")` 一定关得掉 |

### 3.8 命令的体检

`checkCommand(make, call, other?)`：`make()` 每次交一份一样的新工件和命令表（戳和时刻的来源要一样地数，这样两份做同样的事铸出一样的戳）。「一样」= `encode(freeze(wp))` 的字节逐个一样，加上工作台每个名字的值一样。有一处不过 = 抛，说是哪一条：

1. 跑两遍一样：两份各 `do(call)`，一样；返回值一样。
2. 先预演别的再预演它（给了 `other` 才查）：一份 `begin`、`preview(other)`、`preview(call)`、`commit()`；另一份 `do(call)`；一样，历史那一条的命令也一样。
3. 取消无痕：`begin`、`run(call)`、`cancel()`，和开手势之前一样；历史条数、`isDirty()` 没变。
4. 撤销重做：`do(call)`，撤销 = 和做之前一样，重做 = 和做之后一样。
5. 照历史重放一样：一份 `do(call)`，拿它那一条历史的命令，另一份 `replay`；一样。
6. 抛了不留半截：`call` 跑起来抛的，只查这一条——手势里 `run(call)` 抛了之后和调之前一样、手势还开着——别的不查。

## 四、去攻的（写成测试；跟着各段做，到点没写到的列在报告里）

**例子命令**（放在测试旁边，不进产品）：摆一个部件；把部件挪到某处；把部件挪一段（读现在的位置再加，专门抓漏退回）；刷一串实例；改一个 property；加一万行；把某几行挪到位；加行和删行；加、删一个 asset；选区换成这些（只写工作台的一个名字）；写一半再抛；一条重放不出来的。

第一段（工件）
1. 工作台跟着撤销走：一步里写两个名字落定，历史多一条；撤销、重做各对。取消、退到开头、退到保存点各一遍。
2. 工作台不算改过：只写工作台落定——`isDirty()` 不变，每个 asset 的 `etag` 不变，`encode(freeze(wp))` 的字节不变，清单的 `added / removed / changed / refs` 是空的、`workbench` 是那几个名字；那一条历史的 `etag`、`at` 是空字符串。
3. 锁着：写工作台、落定、撤销、重做都成；同一步里再碰一个 asset = `LockedError`。
4. 写了又写回原值、加了又拿掉：不进历史，清单的 `workbench` 是空的。
5. 写一个名字不动别的：放一百个名字、各 1 KB；改其中一个落定。用公开的面上量得到的数核（量不到就报）。
6. 存了再开：工作台是空的。
7. 会话记号：2.2 的四句各一条。
8. 试查：做一件规矩会拒的事，`check()` 交回的和 `commit()` 抛的 `problems` 逐项一样；`check()` 前后 `openSeq`、数据都没变；改好之后 `check()` 空、落定成。
9. 2.4 的验收。
10. 前面几刀的测试全绿。整份比清单的地方只许补 `workbench: []` 这一处。

第二段（命令表和手势）
11. 预演看到的就是落定的：手势里 `run(加一万行)`、`mark()`、`preview(挪三格 a)`、`preview(挪三格 b)`、`commit()`；另一份一样的工件上 `do` 那两条（第二条用 b）。字节一样，历史那一条的命令一样。
12. 每一帧不依赖上一帧：`preview(甲)` 再 `preview(乙)`，和直接 `preview(乙)`，落定后字节、行号一样。用「读现在的位置再加一段」那条。
13. 每帧只做轻的那一半：第 11 条里预演一千次，每次碰的格数不跟着那一万行走。（公开的面上没有这个数就报——保存点那一刀的 M4。）
14. 取消无痕：跑几条、立保存点、预演，`cancel()`；和开手势之前比字节、每个 asset 的 `etag`、历史条数、工作台、`isDirty()`。
15. 净变化是零：挪出去再 `preview` 挪回原处，`commit()` 交 `"nothing"`，历史没多、戳没变。一条都没跑就 `commit()`：`"nothing"`。
16. 命令抛了：已经 `run(甲)`、`mark()`、`preview(乙)`，再 `preview(写一半再抛)`——抛的是原来的错；工件、`calls`、`marks` 和调之前一样（乙还在）；接着 `commit()` 成。
17. 3.7 的表每行一条。
18. 底座手上的不跟着帧数涨：预演一千帧之后手势上数得出的东西和预演一帧一样。

第三段（小表）
19. 四种预设各走一遍：撤销键、重做键、被打断、三种存盘，和 3.4 的表逐格一样（含 `deferred` 的数）。
20. 退一级：三次 `run` 加 `mark` 之后正预演第四下，按撤销——回到第二下刚留下的样子、手势还开着、`marks === 2`；按到 `marks === 0` 再按一次 = 取消。
21. 自动保存饿不死：任何一种预设开着时 `beforeSave("leaving")`，之后 `open === null`、`freeze(wp)` 不抛。`HOVER` 开着 `beforeSave("idle")` 交 `"go"`。
22. 落定被拒时：`PANEL` 开着、现在的样子规矩会拒，`beforeSave("explicit")` 交 `"ask"`、手势还开着、样子没变；`MICRO` 同样的情形 `interrupt()` 交 `"stay"`。

第四段（重新打开、会话、重放）
23. 重新打开一条等于当初就用新参数做：`do(挪到 A)`；`reopen()`、`backTo(0)`、`run(挪到 B)`、`commit()`；和另一份上直接 `do(挪到 B)` 比字节、历史条数、命令。
24. 重新打开不改就落定、或者取消：字节、每个 asset 的 `etag`、`history` 逐条（命令、戳、时刻、记号）和打开之前一样；落定交 `"restored"`。先撤销一条再试一遍：重做那一头原来的那条还在。
25. 重新打开三条、改第一条：三刀（三条历史、同一个记号）；`reopen(3)`、`backTo(0)`、照新落点重跑三条；和从头用新参数做三次比字节；历史还是三条、记号还在。
26. 重新打开三条、第二条照新参数会被规矩拒：`commit()` 抛 `RuleRefusedError`，手势还开着、样子和调之前一样；`cancel()` 之后和打开之前逐样一样。
27. 打不开的五种（3.5 第 1 条）：都交 `null`，什么都没动。
28. `topSession()`：三条同一个记号、上面再做一条没有记号的 = `null`；撤销它之后 = 记号和 3。
29. 重放：拿第 11、25 条做出来的历史的命令，在起点一样的另一份上 `replay`，字节一样。有不认识的名字、`none` 的：动手之前抛，什么都没动。

第五段（体检、随机）
30. 十二条例子命令各过一遍体检。把底座的 `preview` 弄坏成不退回，「读现在的位置再加一段」那条要红。
31. 随机三百步（写死三个种子）：`do`、开手势、`run`、`mark`、`backTo`、`preview`、落定、取消、撤销键、重做键、`reopen` 乱序来。每步之后（没有手势开着时）把 `history` 里每条的命令在起点一样的另一份上 `replay`，比字节和工作台。

第六段（下游）
32. 第 31 条每做一个动作，假引擎（`src/workpiece-view/mirror.ts`）同步一次，和丢了重建一次比。
33. 两个例子照着走一遍：
    - **挤出一张面再拉高**：`begin`、`run(长出新的点和面)`、`mark()`；每帧 `preview(把新的点挪这么高)`；点一下 `commit()`，历史一条、两条命令。中途右键 = `backTo(1)` 再 `commit()`：新的点和面留在原地，历史一条、一条命令。Esc = `cancel()`。
    - **刀连切三刀**：悬着找位置 = `HOVER` 的手势，每帧 `preview`；下点 = `commit()`（带同一个记号），马上开下一个。切到第三刀悬着时按撤销：悬着的取消，再退一刀。收刀之后改第一刀的落点 = `reopen(3)`。

## 五、统筹的侦察（可能有错有漏，自己核）

### 5.1 现成的东西

- `Step.savepoint() / savepoints / rewind(k)`、`commit(commands)`、`Workpiece.peekUndo(back)`：弥补刀和保存点那一刀做的，底座的三样原子直接对上。`rewind` 每次 `openSeq` 加一；`savepoint` 不加。
- `HistoryEntry` 现在是 `{ commands, etag, at }`。时间线的 `TimelineStep` 上有 `label`、`hostBefore / hostAfter` 两处现成能带东西的位置；会话记号放哪你定。
- `commit(commands)` 进门把每条的参数查一遍、`structuredClone` 再冻住。
- 容器写之前问锁的那一句是 `if (this._locked && c.workpiece) throw`（`doc.ts` `containerWrite`）：`workpiece: false` 的容器锁着能写。`Keyed` 里 `workpiece = true` 是写死的。
- `Collector.touched()` 决定给谁换戳；工作台不许进它。
- 假引擎 = `src/workpiece-view/mirror.ts`，测试 `test/workpiece-mirror.test.ts`。

### 5.2 会栽的地方

1. **不能每跑一条命令先立一个保存点。** 保存点拿不掉（退到 k，第 k 个留着），刷子一笔会立几千个；每立一个有两处整张抄（第 62 条 M2）。「命令抛了回到调之前」的出路：退到最近的保存点，把那之后原来还算数的照原样重跑。错的路上贵一点没关系。
2. **「进没进历史」不能靠数条数。** 撤销的额度会把最老的挤掉，落定前后条数可能一样。`history` 每次是新抄的一份。怎么判你定；要在工件上加一个便宜的读法可以加，报告里写。
3. **落定被拒有两种。** 工件的规矩（`RuleRefusedError`：这一步还开着、能接着改）；撤销库自己的（`CommitRefusedError`：这一步只剩取消）。3.3 第 6 条的「工件抛了别的」说的是后一种。`check()` 只管前一种。
4. 只动了工作台的一步「碰没碰工件」（`touchesDoc`）是怎么算的，统筹没核到容器那一路。2.1 第 4 条靠它。
5. 重新打开时撤销可能抛 `LockedError`、`StepFlipError`（已经翻回去）。
6. 立保存点可能抛（嵌着的画里面还开着一步）；`mark()` 原样抛、什么都没动。
7. 整份比清单的旧测试会因为多了 `workbench` 这一栏变红。

### 5.3 统筹读了什么、没读什么

- **读了全文**：`lib/workpiece` 的 `index.ts`、`types.ts`、`workpiece.ts`、`keyed.ts`、`listen.ts`、`report.ts`；`lib/undo-tables/timeline.ts`。
- **只读了几句**：`lib/undo-tables/doc.ts`（容器接口和保存点四个口的注释、`SavePoint`、`Step` 的几个方法、`containerWrite`、和工作台有关的十来行）。
- **没读**：`table.ts`；`parts.ts`、`attributes.ts`、`embedded.ts`、`meta.ts`、`properties.ts`、`blobs.ts`、`refs.ts`、`rules.ts`；`src/workpiece-view`；所有测试。
- 画画仓的事务清点（`ai-docs/20260810-c4-transaction-census.md`）重读了分类表和第三、四、五节。

## 六、分六段

| 段 | 做什么 | 去攻的 |
|---|---|---|
| 1 | 工件这一头（第二节）：工作台、会话记号、试查、三处不点名 | 1 到 10 |
| 2 | 命令表和手势：`run / mark / backTo / preview / commit / cancel`、`do`、乱用的表 | 11 到 18 |
| 3 | 小表：撤销键、重做键、被打断、三种存盘；四种预设 | 19 到 22 |
| 4 | 重新打开、`topSession`、重放 | 23 到 29 |
| 5 | 体检、例子命令过体检、随机三百步 | 30、31 |
| 6 | 对着假引擎；两个例子 | 32、33 |

## 七、停下时报什么

1. 六段各做到哪、各自的提交。
2. 第四节每条过没过、哪些没写到。
3. 全套的数。
4. **侦察哪几处不对、哪几处漏了**（对着第五节逐行说）。
5. 和这一页不一样的地方。
6. 弄坏了哪几处、哪几条红。
7. 工件、撤销库、`AssetData` 各加了哪几个口；新加了哪些状态。
8. 发现的洞（只报，不修）。

## 八、不在这一刀；和草稿不一样的地方

**不在这一刀**

- 把老程序的工具接上来（user：预演的接线是后面的刀）。
- 大选区的存法（第 60 条，第八刀）；`openChanges()` 只问最近一个保存点之后（第 62 条 M8，第八刀）；坐标架（第八刀）。
- 落定时别人跟着写的口（画接回来那一集）；重放的起点带不带行号（建模内核那一集）；命令要用世界矩阵时走法里的 sin、cos 接到数学库。
- 「一次退整个会话」的入口（接界面时）。
- 保存点的两处代价 M2、M3：不修，记着。

**和草稿第三稿不一样的**（都是统筹这一稿改的）

- 底座直接对着 `Workpiece` 和 `Step` 的类型，不做成泛型；命令的 `run` 多一个只读的工件。
- `desk` 改叫工作台（`workbench`）。
- 小表多一格重做键；`interrupt()`、`redo()` 交回做了什么。
- `begin` 收一个对象，带会话记号；多了 `topSession()`、`Gesture.session`、`Gesture.reopened`；`commit()` 多一种结果 `"restored"`。
- 工件多一个 `check()`；重新打开好几条的落定先试一遍。
- 拿掉了：`Gestures.mintGuid()`；`preview` 同一个参数对象连来两次不做（由工具收）；「已经冻住的参数不再查」。

## 施工记录

> 写于 2026-11-21 20:10，Claude Opus 5.5（Catsup小弟，第七刀）。19:41 读到消息，20:08 六段做完，没到四十五分钟的线。分支 foundation-1，只在本地，没合没推。

**1. 六段各做到哪、各自的提交**（六段都做完了）

| 段 | 提交 | 测试文件 |
|---|---|---|
| 一 工件这一头 | 22a8e395 | `test/workpiece-knife7.test.ts` 15 条 |
| 二 命令表、手势、乱用表 | a223ade4 | `test/commands-gestures.test.ts` 14 条；例子命令在 `test/commands-examples.ts`（不叫 .test.ts，几个测试文件共用） |
| 三 小表 | a1667c8e | `test/commands-policy.test.ts` 10 条 |
| 四 重新打开、topSession、重放 | 7a9037b4 | `test/commands-reopen.test.ts` 10 条 |
| 五 体检、随机三百步 | 39fe6cb2 | `test/commands-check.test.ts` 前 17 条 |
| 六 假引擎、两个例子 | 2413e6a8 | 同一个文件后 5 条（随机那一套住在这个文件里，测试文件之间不许互相 import） |

**2. 第四节每条过没过**

- 过：1–12、14–33。
- 没写：第 13 条（每帧碰的格数不跟着一万行走）。公开的面上没有这个数，就是保存点那一刀的 M4。
- 第 5 条量法换了：撤销记录的字节在公开的面上量不到。改成两样：`changesBytes` 那一条是 64；另外九十九个名字的值，对象身份没变。
- 第 10 条：前面几刀的测试全绿。旧测试只改了一处，是 `test/workpiece.test.ts` 钉 Workpiece 公开面的那一行（多了 `historySeq / workbench / workbenchNames`）。没有哪处整份比清单的要补 `workbench: []`。

**3. 全套的数**：`npm test` 3366 过、0 红、5 待办（老的那 5 条），红线守卫过，画画内核那一套 637 过，墙上 33.4 秒。

**4. 侦察对着第五节逐行说**

5.1

- 第 1 行：对。`rewind` 每次加 `openSeq`，`savepoint` 不加。
- 第 2 行：对。会话记号我没放在 `TimelineStep` 上，放在工件的 Core 里一张按历史那一条认的表。
- 第 3 行：对。
- 第 4 行：对，但漏了两处。`workpiece = true` 不只 `Keyed` 写死，`Embedded`、`Parts` 也写死。
- 第 5 行：对。工作台报进 `out.workbench`，不进 `touched()`。
- 第 6 行：对。

5.2

- 第 1 条：对，照做。命令抛了 = 退到最后一个保存点，把那之后还算数的重跑；不立临时保存点。
- 第 2 条：对。工件上加了便宜的读法 `Workpiece.historySeq`：一次落定往历史里加了一条，它才加一。
- 第 3 条：对，两种拒法分开处理。拒法是工件的规矩、这一步还开着：原样抛，手势还开着。别的错：这一步还开着就取消，关手势，再抛。后一条路在公开的面上造不出来，没测到（见第 8 项）。
- 第 4 条：核了，对。容器那一路是 `extra.some(c => c.workpiece)`；锁也看 `c.workpiece`。
- 第 5 条：`LockedError` 测了：撤到一半撤不动 = 把撤掉的重做回去，交 `null`，第 27 条。`StepFlipError` 没造出来，没测。
- 第 6 条：`mark()` 原样抛、什么都没动，代码照这样写了。例子里没有嵌着的画，没测。
- 第 7 条：不对。加了 `workbench` 这一栏之后，没有一个旧测试红。

漏的

- 导入守卫 `test/workpiece-view-imports-guard.test.ts` 钉了 import 的成对关系：lib/workpiece 里新开一个文件去 import 撤销库就红。所以 `Workbench` 住在 `keyed.ts` 里，没有自己的文件。
- `test/workpiece.test.ts` 钉了 Workpiece 的公开面，加口就得改那一行。
- 细节：`Parts` 原来叫 `clearFlip`（单数），这次改成和别家一样的 `clearFlips`。`Attributes` 翻过的记账放在 `attrs.notes` 里，侦察没提。

**5. 和这一页不一样的地方**

工件和撤销那一头

- 第 11 条 B 那一份：页上写「`do` 那两条」，但两次 `do` 铸两个戳，一次落定只铸一个，字节对不上。所以 B 也是一个手势里跑两条、落定一次。
- 重新打开相关的字节比较去掉了戳和时刻：撤销不把铸戳的计数退回去，重新落定会铸新戳。这是照 3.5 第 2 条「戳和时刻除外」。
- 新加的公开面：`Step.open`、`Workpiece.historySeq`、`lib/workpiece` 出口加 `jsonValueProblem`。
- `Changes.workbench` 和 `workbenchNames()` 照名字排。`setWorkbench(name, undefined)` 对一个没有的名字 = 什么都不做。

手势

- 手势的第 k 个保存点就是工件这一步的第 k 个保存点，两边的个数永远相等。
- 越权靠包一层 Proxy 拦：一步上不许碰的六个口、读面上名单以外的口，一碰就标记，抛 `CommandMisuseError`。每跑完一条命令再查三样：标记了没有、这一步还开着没有、保存点个数变没变。命令自己把错吞掉也照样算越权。
- `begin({ policy: null })` 抛。只有完全没给 policy 才用 `HELD`。

重新打开

- 重跑记下来的命令时有一条抛了：抛 `CommandMisuseError`，并把撤掉的重做回去。页上没写这种情况。
- 好几条一起落定：先在这一步里一组一组试查，过了才取消，然后照原来的分组、原来的记号，每组用一个 `HELD` 手势真落定。总条数和原来对不上 = 普通的 `Error`，手势还开着。

体检

- 第 5 条：`replay: "none"` 的命令本来就重放不出来，不查这一条。
- 第 6 条：一步开着时 `freeze` 不了，比不了「和调之前一样」。做法是两份各跑一条只写工作台的哨兵命令再落定，比落定之后的；其中一份先让 `call` 抛一次。哨兵命令往 `make()` 交的命令表里登记，名字是 `"\u0000checkCommand.sentinel"`。
- 返回值的比法：类型化数组当数组比，`undefined` 当 `null`。

第四节几条的做法

- 第 29 条：用的是同一个测试里照第 11、25 条的样子现做的历史，不是第 11、25 条那两个测试本身的历史。
- 第 33 条「挤出」只长了点：例子里的网格只有点那一种，没有角和面。
- 第 32 条：同一个原因，假引擎那边几何是 null（读不了）。只比得到放置矩阵和每块在不在，比不到几何的字节。
- 随机三百步：撤销键只在撤销那一头至少剩三条时才按，搭起来的那条永远不撤（重放的起点就是它；HOVER 按撤销会多撤一条）。

**6. 弄坏了哪几处、哪几条红**（每处都是临时改、跑、改回去，最后对过和备份一字不差）

第一段（10 处，全红）

| 弄坏的 | 红的 |
|---|---|
| 工作台算进工件 | 第 3 条 |
| 清翻过的记账漏了第七样 | 第 1 条 |
| 只报翻过的漏了第七样 | 第 1 条 |
| 记号不存 | 两条记号测试 |
| `check()` 交空 | 第 8 条 |
| 值不抄一份 | 第 6 条 |
| 抄 asset 时带上工作台 | 抄 / 删那条 |
| 工作台当 properties 报 | 第 2 条（第一次没红，加了一个和材质 GUID 同名的工作台名字才红） |
| 净变化为零也存记号 | 净变化那条 |
| 退回时点名 parts | 源码守卫 |

第二段（7 处，6 红）

| 弄坏的 | 红的 |
|---|---|
| 预演不退回 | 第 12、18 条 |
| 抛了不重跑 | 第 16 条 |
| 不看越权标记 | 第 17 条越权那几行 |
| 参数不抄 | 第 17 条参数那行 |
| 净变化为零报 committed | 第 15 条 |
| `backTo` 不丢后面的 | 第 16 条之二 |
| 规矩以外的落定错不取消 | **没红**，见第 8 项 |

另外，导入守卫原来漏了光秃秃的 `import "..."`，改了正则才红。

第三段（7 处，全红）

| 弄坏的 | 红的 |
|---|---|
| HOVER 撤销键不往下撤 | HOVER 那格 |
| 等的时候不数 `deferred` | HELD / PANEL / MICRO 三格 |
| 页面要走时照小表办 | PANEL、MICRO 两格，第 21、22 条 |
| 被打断时落定被拒不留着 | 第 22 条 |
| 退一级退到 0 不取消 | 第 20 条 |
| 人按存盘时落定被拒 = 取消 | 第 22 条 |
| MICRO 被打断 = 留着 | MICRO 那格 |

第四段（10 处，全红）

| 弄坏的 | 红的 |
|---|---|
| 没改就落定不重做回来 | 第 24 条 |
| 取消不重做回来 | 第 24、26 条，PANEL 那条 |
| 不先试一遍 | 第 26 条 |
| 试查不过不恢复 | 第 26 条 |
| 每条命令后面不立保存点 | 第 23–26 条 |
| 撤到一半不重做回去 | 第 27 条 |
| `topSession` 只数一条 | 第 28 条 |
| 重放不先查 none | 第 29 条 |
| 分组落定不带原来的记号 | 第 25 条 |
| 只重开一条、改了不带记号 | 第一次没红，补了一条才红 |

第五段（在 `commands-check` 上）

| 弄坏的 | 红的 |
|---|---|
| 预演不退回 | 十二条里 11 条 + 随机 3 个种子；第 30 条点名的 moveBy 红了。`moveTo` 绿：它整个盖掉位置 |
| `backTo` 不丢后面的 | 随机 2 个种子 |
| 每条命令后面不立保存点 | 随机 1 个种子 |
| 体检第 3 条拿落定当取消 | 12 条 |
| 体检不比工作台 | 第一次没红，补了「只写工作台的外面计数」反例才红 |
| 重放全挤成一条 | 第一次没红，随机补比每条历史的命令才红，3 个种子 |
| 抛了不重跑 / 没改就落定不重做回来 | 这个文件里没红；第二段、第四段各自的测试抓得到 |

第六段（4 处，全红）

| 弄坏的 | 红的 |
|---|---|
| 假引擎增量时不更新放置 | 第 32 条 3 个种子 |
| HOVER 撤销键不往下撤 | 随机 1 个种子 + 刀那条 |
| `backTo` 不丢后面的 | 6 条 |
| 分组落定不带记号 | 刀那条 |

**7. 加了哪几个口、哪些新状态**

- **工件**：
  - `Workpiece.workbench(name)`、`workbenchNames()`、`historySeq`；
  - `Step.setWorkbench(name, value)`、`check()`、`commit(commands?, { session? })`、`open`；
  - `HistoryEntry.session`、`Changes.workbench`、`ReportSink.workbench`；
  - 出口 `jsonValueProblem`。
- **撤销库**（`lib/undo-tables`）：一个口都没加。
- **`AssetData`**：`clearFlips`（Parts 从 `clearFlip` 改名）、`beforeRewind`、`flipsOnly`；`Keyed` 多一个 `workpiece` 字段、构造多第五个参数。
- **新状态**：
  - 工件：Core 上的 `wb`（工作台容器）、`sessions` 表、`historySeq`；`Collector` 的 `_wb`。
  - `lib/commands`：`Gestures` 上开着的那个手势、共用的越权标记；手势上的 `#ran`（每条命令 + 跑的时候有几个保存点）、`#marks`、`#closed`、`#deferred`、`#reopened`。

**8. 发现的洞（只报，不修）**

1. 工件 Core 里的 `stamps`、`sessions` 两张表，在历史那一条被额度挤掉之后不删。`stamps` 原来就这样。
2. 「落定抛了规矩以外的错 → 取消、关手势、再抛」这条路，在公开的面上造不出来：`begin` 已经把记号查过了。没有测试守着。
3. 越权只在命令跑的那一刻拦。命令要是把拿到的那一步存起来，等别的命令跑的时候再往里写，拦不住。3.2 第 5 条说了不许留，但没有机械执法。
4. 第 13 条每帧的代价在公开的面上量不到（M4）。
5. 两件没造出来、没测：一是嵌着的画开着一步时 `mark()` 抛；二是重新打开撤销时 `StepFlipError`。
