# 交接：定义里「摆着别的定义的那一项」该叫什么（parts / instances / 别的）

> created 2026-12-11 by Claude Opus 5.5。写给 Claude Fable 5.2：user 12-11「你写一个handoff我发给fable求助」。
> as-of 主仓 main（用语整改第三场之后）。这一页是交接，不是规矩；名字最后由 user 定。

## 要请 Fable 想的问题

一份定义（`definitions` 里的 asset）可以把别的定义摆进来，摆一次是定义里一张清单的一项：`{ guid, asset, override }`——自己的 GUID、摆的哪个定义、盖掉了哪些 property。**这一项叫什么？** 清单叫什么、命令前缀叫什么、管这一层的系统叫什么，都跟着它。

user 的卡点，原话：

- 「parts好还是instance occurnace好」（第一场提出）
- 「part太口语化了。而且语义太宽」
- AI 提 instances 之后：「但是游戏引擎里面我还是希望叫instance…反正先这么定」→ 第三场批了
- 看到「instance 引擎」：「instance, document.instance., instance引擎 这么说反而觉得怪怪的……」
- AI 提 assembly：「assembly更误导和难受了，我有点想回滚回parts，帮我好好想一下」
- 最后：「**关键是instances还是和实例的概念根深蒂固，而不是蓝图**」

也就是说：instance 这个词在大家（尤其程序员）脑子里是「运行时从蓝图造出来的那个东西」，而这一项恰恰是**蓝图里的一行**，不是运行时的东西。

## 两层，已经定了的

| 层 | 是什么 | 现在的名字 | 状态 |
|---|---|---|---|
| 甲：定义里的一项 | 存在文件里，住在它的 owner 那份定义的清单里；指着一份定义、带覆盖 | `parts`（property）、部件、`part.` / `document.part.*`、部件引擎 `src/systems/parts/` | **这一页要想的** |
| 乙：展开的那一次 | 从根沿一条路展开、载进内存的那一份；路不同就是不同的一个 | 词典第 138 行 instanced object | **定了 = occurrence**（user 12-11 批）；地址 = occurrence path（定了） |
| 甲所在的那份定义 | — | owner（词典第 102 行，user 11-24 定） | user 12-11：「用instance就owner，用childern才parent」 |

所以甲的名字**不能是 occurrence**（那是乙），**不能是 instanced object**（乙的旧名）。

## 已经看过、被推掉的

| 候选 | 为什么不行 |
|---|---|
| parts | 口语、语义宽（user）；CAD 里 part 是单个零件的**定义**，正好反着 |
| instances | 「和实例的概念根深蒂固，而不是蓝图」（user）。AI 之前的论据：SketchUp ComponentInstance、Unity prefab instance、USD、glTF node 都存在文件里，所以三维这一行 instance 主要指「存着的一次摆放」——user 没被说服 |
| assembly | 「更误导和难受」（user）；CAD 里 assembly 是装着 instance 的那份定义，不是那一项 |
| children | 关系词，说不出「指着一份定义、带覆盖」；别家的 children 是展开后场景树的父子（乙那一层）。user 不反对它 naive，「用 children 才 parent」 |
| component | SketchUp 的 Components 面板里是定义；Maya 里 component = 点边面 |
| occurrence | 是乙 |

## 约束（用语规范里 user 定的，`ai-docs/golden/用语规范.md` 最上面）

- 专业的名字优先，先后：图形学 > gamedev > Blender > 其他软件；user 定的术语和昵称在前；找不到才描述，描述用长的、精确的词。
- 同一个生态位用最知名的名字；有差别的用模式、选项或限定词明着标。
- 同一个命名空间一个词一个意思；跨命名空间、意思不相干的撞词不用避。
- 过边界的名字一律 snake_case；命令前缀是单数（user 12-03：「操作前缀是单数，用part. 和blender对齐」）。
- 中文昵称可以留（user 定的昵称在前）：现在系统的中文叫「部件引擎」。

## 跟着这个名字走的东西（定了之后一起改，现在表里都是 tentative）

`用语规范.tsv` 的 B07（清单的 property）、E31（命令前缀、系统、目录）、E32（`revert_property_override` 等的参数）、E40（`document.part.add` 里装整条记录的那个参数，AI 建议叫 `item`）、H10（「多摆一份」）。改名预览 `golden/用语规范/param-renames.tsv` 里 tentative 的 36 行就是这一串。

## 可能有用的线索（AI 没想透的）

- 蓝图类的叫法：USD 在 prim 上的 **reference**（「这里引用那份」）、prototype；Unreal 的 **child actor component**；Houdini 的 **packed primitive**；建筑 BIM（Revit）里的 family **instance** / type；SketchUp 内部是 **ComponentInstance** 但界面上就叫「组件」。
- 一种拆法：数据名照专业的（存着的 = 蓝图里的一行），界面和中文昵称照 user 顺口的；两边可以不同。
- 另一种：用「描述」而不是一个词（家规允许长而精确的描述），比如 placement（摆放；CAD 里 placement 是位姿，user 12-10 已经把「摆放」退役给 transform 了，要注意）。

## 读什么

1. `ai-docs/golden/用语规范.md`（指导意见 + 每条一行）。
2. `ai-docs/talks/20261210-naming-round-1.md` 第一场第 3 节、第三场的讨论（user 原话都在）。
3. 词典 `ai-docs/20261119-two-kinds-of-data-definition.md` 第 101、102、138、140 行（部件、主人、instanced object、路）。

## 交付

在对话里给 user 一个推荐和理由（照家规：先回应、人话、不用代号），user 定了再改 `用语规范.tsv` 的那几行、跑 `golden/用语规范.gen.py` 和 `golden/用语规范/param-renames.gen.py`。只定名字，不改代码。
