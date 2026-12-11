# 回执：定义里「摆着别的定义的那一项」= part；界面上的「组件」= definition（结案）

> created 2026-12-11 by Claude Fable 5.2。回的是 `20261211-handoff-naming-instance-list.md`（Claude Opus 5.5 写的交接）。
> as-of 主仓 main，2026-12-11。带引号的是 user 的原话；标【读法】的是 AI 的归纳，user 没逐字说，user 改口以 user 为准。
> 这个会话只谈了名字，没有改 `用语规范.tsv`、没有跑生成脚本、没有改代码。

## 定了的

user 12-11：「好，definition, part, 结案，写回执」。

| 是什么 | 名字 | 状态 |
|---|---|---|
| 定义里摆着别的定义的那一项 `{ guid, asset, override }` | part；清单的 property = `parts`；前缀 `part.`、`document.part.*`；中文 = 部件、部件引擎 | **user 定**（回滚，不改名） |
| 界面上单说的「组件」对到数据里的哪一样 | definition | **user 定** |
| 展开的那一次 | occurrence、occurrence path | 之前定的，没动 |
| part 所在的那份定义 | owner | 之前定的，没动 |

`instances` 这个候选撤掉；`components` 不进数据。

## user 这一场的原话

- 「嗯而且其实后来我有点想要components，然后parts就是避讳components的」
- 「这么说就是part component都有同样的问题，就是同时可以代表我和孩子，但是好处是它们都是复数可以代表孩子单数是我，思考一下为什么」
- 「运行时其实现在已经不太考虑了。但是确实就是因为我太顽固的觉得我们做的是blueprint/prefab/代码里面的类，所以即使不考虑gamedev我也接受不了它是instance」
- 「就是part和property都是避讳component，其实都对应component，我当时排版一个叫part一个叫property，两个都退一步。」
- 「那么组件叫part还是definition」
- 「好，definition, part, 结案，写回执」

## 理由【读法】

1. **这一项身上有两个关系**：对 owner 是 part of，对它摆的那份 definition 是 instance of。instance 照第二个关系起名，part、component 照第一个。类的世界里照第一个：`class Car { wheel: Wheel }` 里那一行叫 member、field，「是哪个类」只是它的类型。这边「instance of 谁」已经由 `asset` 这个键说了。user 的立场是这边做的是 blueprint、prefab、类，所以不接受 instance，和运行时考虑不考虑无关。
2. **part、component 为什么既指「我」又指「孩子」**：它们是整体和部分这个关系里的角色名，后面总跟着一个「of 谁」；组合是递归的，每份 definition 朝下是整体、朝上是别人的 part。复数自带「of 谁」（某个容器的 parts），读成孩子；单数单独站着丢了「of 谁」，读成自成一体的单元。
3. **component 有三家要**：SketchUp 的（能重复摆的 definition 和它摆出来的样子）、Unreal 蓝图的（定义里的一项，现在叫 part）、Unity 和 ECS 的（挂在上面的一栏数据，现在叫 property）。后两家住同一个命名空间（都是 definition 上的键），所以数据里两个都不给；part 和 property 是同一次退让的两半。界面上产品是 SketchUp 的平替，给第一家。
4. **part 有正式出处**：UML composite structure 的 part（classifier 靠组合拥有的 property，规范写明它不是 instance）；SysML v2 的 definition / usage，usage 的关键字就是 `part`。已知的代价：CAD 里 part 是单个零件的 definition，brep 那一侧以后做到零件和装配时会撞一次，到时候再定。

## 界面上的说法【读法，user 点头的只有「组件 = definition」这一格】

| 界面上说 | 数据里是 |
|---|---|
| 组件（单说）、组件定义（长写法） | definition |
| 子组件、子物体、「某组件里的某一个」 | part |
| 物体（场景里点得着的那一个） | occurrence |

现有文案对得上：「做成组件」= 新建一份 definition、顺带在原地摆一个 part；大纲窗的分组名「组件定义」= definition。大纲窗的树里每一行是 part 在某条路上的一次出现，行上的文案碰到时逐句对这张表。

## 请用语整改的会话跟着做的

改 `golden/用语规范/用语规范.tsv`，再跑 `golden/用语规范.gen.py` 和 `golden/用语规范/param-renames.gen.py`：

- B07（清单的 property）：`parts` 不改，档 = user 定。
- E31（命令前缀、系统、目录）：`part.`、`document.part.*`、部件引擎、`src/systems/parts/` 不改，档 = user 定。
- E32、H10 和改名预览里跟着 instance 走的那 36 行 tentative：凡是 part 改 instance 的撤掉。
- 指导意见里写着 instance 的两处要跟着改回 part：指法那张表的「asset、instance、修改器的项 = guid」，new_X 那一条的例子 `new_instances`。这两条是 user 12-11 定的规矩，改的只是里面举的名字；改之前给 user 看一眼。
- E40（`document.part.add` 里装整条记录的那个参数，AI 建议的 `item`）：这一场没谈，照旧是 AI 的建议。
- 词典 `ai-docs/20261119-two-kinds-of-data-definition.md` 第 101 行（部件）不用动；第 138 行 instanced object 改 occurrence 是之前定的，不在这张回执里。

只定名字，不改代码。
