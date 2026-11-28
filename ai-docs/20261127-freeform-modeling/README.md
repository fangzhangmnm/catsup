# 自由建模：设计和参考资料（文件夹入口）

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of 分支 foundation-1 / 2026-11-27

user 11-27：「我们专门开一个 AI Docs 的文件夹，放我们对自由建模的设计和参考资料」「现在你不要提什么建议，你只是把你收集到的资料都记账」。

所以这个文件夹里目前**只有资料，不带统筹的建议**。哪里写了别人（Blender、UberTopo……）的推荐，那是别人的推荐，照原样记；我们自己的结论只有 user 拍板的那几条。

## 为什么开这个文件夹

user 11-27 晚（总账 1.863）：「让我弄明白自由建模的所有需要的计算几何学算法，然后我定下来数据结构。而不是看到一个性能数据就改一次看到一个需求就改一次」。同一天早些（1.860）：「这里是我唯一没有监管的地方，所以才可能出事」。几何的数据结构由 user 定；统筹负责把算法和资料理清楚讲给 user。

## user 拍板的（原话在总账 1.871、1.872）

- **面里有洞**：「拍板，记账，以后我们支持面里有洞。这样和硬表面互转不需要特殊规则，争取一一对应」「那么我们做面里有洞」
- **旧代码舍弃**：「拍板：自由建模所有旧的代码可以舍弃，不要念旧，我们从头写」
- **faber-leaf 多参考**：「那它这个 Fiber Leaf 我们到时候可以多参考参考」「他自己也在用 AI 写，无所谓，反正就是 Fiber Leaf 我们多参考一下」（Fiber Leaf = faber-leaf，语音）
- **数据结构先拿 faber-leaf 当参考**（总账 1.876）：「我们先按faber leaf的参考。」
- ~~编辑和不编辑时整份转换~~（1.876）——1.896 作废。
- **支持多物体同时编辑**（1.876）：「支持多物体同时编辑」
- ~~编辑时和不编辑时两种格式（EditTime / InertTruth）~~（1.879、1.893）——**1.896 作废**：「edittime inerttruth设计作废，没必要。以后回到之前的定义（mesh vs brep）」。每种几何类型一份数组，编辑态直接落盘。
- **硬表面和自由建模是两种不同的几何类型：mesh 和 brep**（1.893；1.896「回到之前的定义（mesh vs brep）」）：「如果需要处理的话，那么ux的概念上他们就不应该是一个东西，所以是两个不同的几何类型」。两者之间是明着的转换，照旧争取一一对应（1.871）。
- **中间态也用同一个 mesh 接**（1.896）：「可以考虑有一个允许中间态的对象，但是我觉得元婴不在乎。所以用同一个mesh接得住」。
- **元婴 = 编辑时的数组热存储**（1.889）：「元婴负责的就是编辑时的数组热存储，而不是你读一份私有存储」。
- **三角形缓存叫 derivedTriMesh，两种几何类型都用这个名字**（1.885）。
- **几何公理的正确性不归元婴管**（1.884）。
- **行号列的规矩留在元婴；元婴只需要知道类型，不需要知道几何**（1.886，撤回 1.884 的「也许指针也不归」）。

## 讲的顺序（user 1.863 定的五件，一件一件讲）

| # | 问题 | 状态 |
|---|---|---|
| 1 | 全量自由建模一共多少工具，名字列出来（考古旧版 + 参考 Blender） | 讲完 → `20261127-tool-inventory.md` |
| 2 | 完全舍弃我们的代码、没有上下文从零写，会用什么数据结构；优劣；考虑非流形 | 在讲 → `20261127-from-scratch-candidates.md` |
| 3 | Blender 的数据结构（user 11-27 扩成：Blender、faber-leaf、犀牛三家） | 讲完 → `20261127-data-structures-three-systems.md`（第六节 = 半边、半面） |
| 4 | Blender 后悔什么、提了什么、争议和取舍 | 「面带洞」那一块的资料已在 `20261127-faces-with-holes-references.md`；其余没讲 |
| 5 | 我们现在元婴里的真相和派生数据 | 没讲 |

中间插进来讲过的：欧拉操作 → `20261127-euler-operators.md`；面里有洞 → `20261127-faces-with-holes-references.md`。

## 还没定的（只列问题）

1. 不平的面能不能带洞。
2. 洞能不能碰到外圈：缝（洞的一个点落在外圈上）、桥（一条真边把洞连到外圈）、洞里套岛、几个洞共一个点。
3. 「补洞」这个词拆成两个：网格边上的破口，和面里的洞。
4. ~~编辑时的撤销放在哪~~：1.896 之后不成立（没有另一份编辑结构，撤销就是元婴的）。原题：像 Blender 放在 EditTime 那边（元婴只看到进出编辑两头），还是每一刀写回元婴一次。资料 = `20261127-knife-and-yuanying-with-blendermesh.md`。
5. ~~两种建模共用哪一层~~：1.893 定了，各自一套。转换时自由建模这边要不要接住硬表面的桥和缝（一圈走同一个点两次），归第 2 条。

别家各怎么做，记在 `20261127-faces-with-holes-references.md` 第六节。

## 文件

| 文件 | 内容 |
|---|---|
| `20261127-tool-inventory.md` | 第 1 件：工具名单、按「对网格做了什么」分的九类、user 精简的分法和检查结果 |
| `20261127-euler-operators.md` | 欧拉操作是什么、Blender 最底层的操作（源码核过）、碎步子的三处麻烦 |
| `20261127-faces-with-holes-references.md` | 面里有洞：Blender 的源码和开发者原话、工业 CAD、SketchUp、Maya、CGAL、Rhino、UberTopo、faber-leaf；别家的叫法 |
| `20261127-faber-leaf-notes.md` | faber-leaf：是什么、协议、网格核心的结构 |
| `20261127-data-structures-three-systems.md` | 第 3 件：Blender、faber-leaf、犀牛的网格数据结构；半边、半面 |
| `20261127-one-object-two-formats-and-triangles.md` | 硬表面和自由建模当同一种物体：faber-leaf 是不是硬表面的超集、两个选项各碰到什么、以前的原话；Blender 和 faber-leaf 的三角形放在哪 |
| `20261127-bridges-seams-and-yuanying-boundary.md` | 硬表面的桥和缝是什么（画图）、faber-leaf 拒绝的情况、「不合规」是什么、Blender 把读文件 / 管指针 / 查几何的边界划在哪 |
| `20261127-blender-edit-flow-code.md` | Blender 的真实代码：进编辑 → 开刀 → 落定（存一步撤销）→ 出编辑 |
| `20261127-knife-and-yuanying-with-blendermesh.md` | 假设用和 Blender 一模一样的结构（blenderMesh）：照无知原则放哪一层、开一刀要对元婴说哪几步（照 Blender 源码的流程） |
| `20261127-from-scratch-candidates.md` | 第 2 件：从零写有哪几种结构可选、各自的长短、非流形各管得住哪些 |

## 相关的旧文档（旧设计；当资料读，不当标准）

- `../20261114-inner-loops-roundtrip-research.md`：面里的环和硬表面来回（11-14）；其第四节「自由建模带洞：不做」已被 user 11-27 推翻。
- `../20261027-freeform-tools.md`、`../20261127-freeform-old-kernel-inventory.md`：旧工具和老内核的清点。
- `../20261127-mesh-adjacency-in-table-definition.md`：第 62 刀（11-27 user 喊停）。

## 外部资料放在哪

- Blender 5.3 官方手册（离线）：`~/jupyter/third-party/blender-manual/blender_manual_v530_en.html/`
- 源码都在 GitHub 上读的，链接写在各文件里；没有拷进仓。
