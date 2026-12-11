# terminology：名字对照表

> created 2026-12-10 by Claude Fable 5.2。as-of 2026-12-10（v0.23.10，主仓 8c1398bf）。

user 2026-12-10：「把三维的文件契约和代码里所有出过门的名字（asset 类型、property、property 里的键、列的种类、命令和参数）列成一张表，每个名字对照图形学、gamedev、Blender 里的标准叫法，标出哪些该改名、改成什么，交给 user 逐个定」「我需要重点整治的就是“行”“块”“带着的”“的东西” 这种表述」「我建议你还是frozen一个snapshot，这样以后我再普查的时候直接看diff」「golden的svg记得写一下命名规范的指导意见」。

这一页只出表，不改名。改不改、改成什么由 user 逐条定，定了写进 `terminology.tsv` 最后一栏 `user`。

| 文件 | 是什么 |
|---|---|
| `terminology.tsv` | 源文件。一行一条，制表符分隔，十一栏：`id`、`section`、`name`（现在的名字）、`what`（它是什么）、`graphics`、`gamedev`、`blender`（三个圈子各叫什么，别的软件也写在 blender 这一栏）、`verdict`（三档：`user定` / `tentative`（user 先这么定，或者等别的决定）/ AI 建议：`建议改`、`拿不准`、`保留`）、`proposal`（改成什么）、`why`、`user`（user 定的，空 = 没定）。`id` 定了不再变。 |
| `guidance.txt` | 命名规范的指导意见。「定」= user 定过的，「议」= 这次普查归纳的建议、user 没定。 |
| `terminology.gen.py` → `terminology.svg` | 给人看的图：指导意见在前，表在后。svg 不手改。 |
| `inventory.gen.py` → `inventory.txt` | 程序里登记着的出过门的名字，一行一个（来源：`src/backward-compatibility/names-out-the-door.json`、`api/commands.md`）。 |
| `param-renames.gen.py` → `param-renames.tsv` | 改名预览：照表里定下来的名字，列出每条命令、每个参数改名前后的样子和档（user定 / tentative / 建议改 / 只改大小写），看 diff 用。规则写在 gen.py 的表里。只出表，不改代码。 |
| `snapshots/yyyymmdd-*` | 每次普查冻的一份 `terminology.tsv` 和 `inventory.txt`，冻了不改。 |

下一次普查：跑 `python3 inventory.gen.py`，把 `inventory.txt` 和 `snapshots/` 里最近的一份 diff，多出来的行 = 新出门的名字；逐个加进 `terminology.tsv`，跑 `python3 terminology.gen.py`，再冻一份新的快照。

2026-12-10 这一次看了的：asset 类型、property 和它们的键、asset 的 JSON 字段、mesh 的 domain 和内置 attribute、attribute 的类型和定义的键、107 条命令和参数、工作台的配置组和视图的子模块、画风的键、规则页和词典和大局图里的中文说法。

没看的：配置组字段的取值（枚举的每个值）、参考窗的目录、派生数据的名字、交互接口 `display.*` 的字段、代码里没出门的类型名和函数名、老程序。`inventory.txt` 里不含画风的键和 mesh 的内置 attribute（这两样不在那两份登记里，是读源码数的）。

2026-12-10 用语整改第一轮（Claude Opus 5.5）：user 逐条定了 33 条、tentative 6 条，guidance 加了五条「定」；讨论和每条的原话 = `ai-docs/talks/20261210-naming-round-1.md`。下半场接着从表里 AI 建议的那些行谈。
