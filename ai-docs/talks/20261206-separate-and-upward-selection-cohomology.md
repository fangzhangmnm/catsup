# 分出来（mesh.separate）和往高维的 selection cohomology

> created 2026-12-06 by Claude Fable 5.2 · as-of 2026-12-06
> 带引号的是 user 的原话；别的是 AI 读代码、查别家软件的说法。

## 一、起因

user 12-06：「如果我只全选了连着的边，或者点或者线，然后打组，会怎么样，然后这个规则有一个中心化的定义吗，应该就是一个选择内容推断」。

当时的样子（AI 读代码）：做成组件（`selection.createParent`）对图元分两步——`mesh.duplicate` 带 dest（边带两头，面不跟着），再 `mesh.deleteElements`（删除菜单的删法：删边带走边上的面）。只选着边或者点时，新组件里只有线或者散点，原处的面被删掉。「选着的内容 → 命令作用在哪些点、边、面上」没有一处中心化的定义。

## 二、user 说的

- 「那么我们来修复一下这个问题。看一下golden里面的大局图，然后对标一下blender和sketchup的行为」
- 「这里有一个细节是点出来和复制在这里面的行为会不一样。就如果你选了点和线复制的话，你肯定不想带上面，对吧？但是如果是点出来的话，你也知道 Blender 和 SketchUp 它都是自动推断的，我们却不是这样。你可以看一下和我们行为比较像的建模软件有什么。」（语音；「点出来」AI 读作分出来。）
- 「整张被围住才带上」
- 「自由建模相应加一条命令 mesh.separate 为什么不是推断然后copy？不过也许seprate好，更加有语义」
- 「共用吧。是否应该放拓扑小库？小库应该是对数据结构无知的」

## 三、别家怎么做（AI 查的）

| 软件 | 只选着边或点时分出来 | 没选着的面会不会被删 | 出处 |
|---|---|---|---|
| Blender | Separate 抄走选中的点、边、面；面是选的时候就由 selection flush 推出来的（一张面的边全选中 = 面选中） | 不会：`delete … context=DEL_FACES` 只删选中的面，和留下来的面不再要的边、点 | 本机源码 `~/jupyter/third-party/blender-source/delete-cleanup/` 的 `editmesh_tools.cc`（`mesh_separate_tagged`）、`bmesh_delete.cc`；flush 的规矩凭记忆 |
| SketchUp | 组里得到边的拷贝，面留在原处 | 不会：留下来的面还要的边留一份 | 论坛里开发者的说法，不是官方文档 |
| 3ds Max | Detach 把挨着的面一起带走 | 不会 | 官方帮助 Detach Dialog |
| Maya（有点、边、面混选的模式） | 没有自动推断；换维度是人自己点的命令：To Faces（挨着的面）、To Contained Faces（整张被围住的面） | 没查到 | 官方帮助 Convert Selection |
| Modo | 没查这一项。复制点得到点、复制边得到两点的线，都不带面 | 没查到 | 官方帮助 Cut/Copy/Paste |

两种往高维的规矩：整张被围住才带上（Blender、Maya 的 To Contained Faces）；挨着就带上（3ds Max、Maya 的 To Faces）。

## 四、定了的

- **复制照字面**（`mesh.duplicate` 不变，只往低维带）；**分出来往高维推，规矩 = 整张被围住才带上**（user）。
- **命令 = `mesh.separate`**（user 倾向：「也许seprate好，更加有语义」）。不是「推断再 copy」的原因（AI 的说法）：抄走那一半确实就是推断加 `mesh.duplicate` 带 dest；差在原处的删法，现成的 `mesh.deleteElements` 删边会带走旁边没选着的面。
- **往高维的读法共用，放拓扑小库**（user：「共用吧」；小库对数据结构无知）：`src/utilities/topology/` 的 `containedCells`，进去的是四个问法（全部的边、全部的面、一条边的两头、一张面的边）和三串编号。
- 规矩的细处（AI 照 Blender 定的，user 没逐字说）：一条边的两头都是选着的点 = 边带上；一张面的每条边都带上 = 面带上；选着的边不让它的两头算成选着的点（两条选着的边夹着的第三条边不带上）。
- 带上了东西，命令说 `facesCameAlong` / `edgesCameAlong`，提示行说带了几个（AI 加的披露）。
- 这一处推断只在命令里做，不写回 Selection 的三列；12-02 定的「不做选择模式、不做每次选完都做的 selection cohomology」不变。

## 五、做出来的样子

- `mesh.separate { guid, points?, edges?, faces?, dest, route? }`（mesh 模块 1.6.0）：往高维推 → 抄进 dest → 原处照 Separate 的删法删（`src/freeform/ops/delete.ts` 的 `separateRemove`）→ 原处这几样里留下来的不再选着。
- 管几何的那一家能声明的事多一件 `separateElements`；`selection.createParent` 的图元改叫它（selection 模块 1.3.1）。
- 在一个方块上跑过（用完就扔的脚本）：全选 12 条边、全选 8 个点 = 整块过去，原处空；只选一条边 = dest 里一条线，原处完好；只选两个不相连的点 = dest 里两个散点，原处完好；选一张面 = dest 里一张面，原处剩五张面、12 条边、8 个点。每种撤销之后回到原样。

## 六、没做的

- `Ctrl+G`（`group.make`）还没接到做成组件上。
- 别的读 Selection 的命令（挤出、倒角……）没有改成问 `containedCells`；出现第二个要往高维推的命令时问同一份。
