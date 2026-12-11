# 用语规范（源文件）

> created 2026-12-10 by Claude Fable 5.2（原名 `golden/terminology/`）。2026-12-11 Claude Opus 5.5 改名、把图和给 AI 查的版本搬到 golden 根下（user 12-11：「terminology改名用语规范，然后guidance的指南也打在用语规范的最上面，合一个svg，仿照golden的根下面，其他的东西放在适合的地方…然后也留一个ai查的方便的表，以及guildeline」）。as-of 2026-12-11。

看的入口在上一层：**`../用语规范.svg`**（给人看，指导意见在最上面）、**`../用语规范.md`**（给 AI 查：指导意见 + 一条一行）。两样都由 `../用语规范.gen.py` 从这里的源文件生成，不手改。

| 文件 | 是什么 |
|---|---|
| `指导意见.txt` | 起名、改名的指导意见。一行一条：「定」= user 定过的（带出处），「议」= AI 归纳的建议，user 没定。 |
| `用语规范.tsv` | 名字表，一行一条，制表符分隔，十一栏：`id`、`section`、`name`（现在的名字）、`what`、`graphics`、`gamedev`、`blender`（三个圈子各叫什么）、`verdict`（三档：`user定` / `tentative`（user 先这么定，或者等别的决定）/ AI 建议：`建议改`、`拿不准`、`保留`）、`proposal`（改成什么）、`why`、`user`（user 的原话；空 = 没定）。`id` 定了不再变。 |
| `param-renames.gen.py` → `param-renames.tsv` | 改名预览：照表里定下来的名字，列出每条命令、每个参数改名前后的样子和档（user定 / tentative / 建议改 / 只改大小写），看 diff 用。规则写在 gen.py 的表里。只出表，不改代码。 |
| `inventory.gen.py` → `inventory.txt` | 程序里登记着的出过门的名字，一行一个（来源：`src/backward-compatibility/names-out-the-door.json`、`api/commands.md`）。 |
| `snapshots/yyyymmdd-*` | 每次普查冻的一份表和 `inventory.txt`，冻了不改（2026-12-10 那一份的表还叫 `terminology.tsv`）。 |

改了指导意见或者表：跑 `python3 ../用语规范.gen.py`。命令清单变了或者表里定了参数的名字：跑 `python3 param-renames.gen.py`。

下一次普查：跑 `python3 inventory.gen.py`，把 `inventory.txt` 和 `snapshots/` 里最近的一份 diff，多出来的行 = 新出门的名字；逐个加进 `用语规范.tsv`，跑 `../用语规范.gen.py`，再冻一份新的快照。

用语整改分很多场（2026-12-10 起）：讨论和每条的原话 = `ai-docs/talks/20261210-naming-round-1.md`，一场一节。表里 verdict 还是 AI 建议（建议改、拿不准、保留）的行就是还没审的。

没普查过的：配置组字段的取值（枚举的每个值）、参考窗的目录、派生数据的名字、交互接口 `display.*` 的字段、代码里没出门的类型名和函数名、老程序。`inventory.txt` 里不含画风的键和 mesh 的内置 attribute（这两样是读源码数的）。

## 2026-12-11：名字落到代码和文件里了

改名施工做完了（v0.23.40；账 = `ai-docs/20261211-renaming-workorder.md`）。`api/commands.md` 里现在是新名字，所以 `param-renames.gen.py` 不带参数跑出来的是「新名字对新名字」；要看改名前后的对照，递改名之前的那一份命令清单：`git show 4e5694b1:api/commands.md > /tmp/old.md && python3 param-renames.gen.py /tmp/old.md`。仓里的 `param-renames.tsv`、`param-renames.json` 是这样生成的那一份。added by Claude Fable 5.2 2026-12-11
