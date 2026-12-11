# 讨论：绘制工单第 12 刀（挪 point 时 corner 上的值）；remap 原子

> created 2026-12-10 by Claude Fable 5.2。as-of 2026-12-10（主仓 7f9098c0，v0.23.39）。
> 用语照 `ai-docs/golden/terminology/` 第一轮定的（point、corner、face、attribute、domain、element、uv）；代码里的名字没有改。
> 状态（收束时）：第 12 刀的设计定了，等 user 说开工；remap 单立成第 13 刀（设计是 Claude Fable 5.2 提的，那一刀开工时再谈）；合并改成第 18 刀；slide 工具记在 UX 表第 109 件。施工没有开始。

## 一、第 12、13 刀合不合

user：「首先这两刀可以合租吗 应该一起设计还是分开来设计」「好，所以是我们先设计12，然后开新session设计13对吧？」

定的：分开设计、分开施工。第 12 刀 = 自由建模的中层，不认识任何 attribute；第 13 刀要认识 `image_mapping`、图、uv。AI 一度说两刀在「没有位置」的判法上有交点，自查之后收回：第 13 刀跨 definition 搬 face 是整行抄 attribute，不经过「照着老 face 建 face」。

## 二、第 12 刀

### user 的话（照先后）

- 「听起来是一个比较小的改动，我回忆起来了。你先看一下golden里面的大局图，深模块窄接口单一职责无知简单问题不要过分复杂化，自查一下」
- （投回平面再取）「虽然不理想，但是可以」
- 「内插没问题环切没问题」「move/nudge不开吗？」
- 「对我原则就是如果拖成degenerate了，再拖回来能挪回来，想一下能不能争取一下这个性质」
- 「其实就两种情况吧，一个是auto mapping(但是可能是从之前的manual来的），需要一直能画，不出bug（nan,0，degenerate，overlap，）（撕扯可能随缘，因为可以点重新投影修（想一个官方名，还是我们有？） 一个就是手动做的mapping，不要乱动动坏了，比如突然有一块跑到nan 或者00了」
- （看了两句规矩）「听起来不错，但是如果在面的边缘的话还是希望好好插值的，就是相当于投影到三角形内部？」

### 现在的设计（Claude Fable 5.2 写的；user 看的是对话里的要点）

命令多一个可以省的参数 `correctFaceAttributes`（Blender 的 Correct Face Attributes）。开着时：

1. 命令做完那一下，每个被挪过的 point 上的 corner，在声明了 `linear` 的 attribute 上，到命令开始时自己那张 face 上按 point 最后的位置取值。point 不在平面上就沿法向投回去。
2. 新位置不在自己那张 face 里面时：同一个 point 上、开始时值一样的 corner 里，有一张 face 包含新位置，就取那张 face 上的值（Blender 的 Keep Connected，不做成开关）。
3. 一张都不包含时：在这几张 face 里找离新位置最近的那一点，取那一点的值。取不出有限的数，值不动。

- 权重 = mean value coordinates，小库 `src/utilities/geometry/ring-weights.ts` 已经有。自动 pack 的 uv 是位置的线性函数，结果精确；手动拉过的四边形上是近似的。
- 主人 = 自由建模的中层 `src/freeform/kernel/edit-mesh-core.ts` 一处；开关是开编辑引擎时递的选项，和 `ClipPlane` 同一条路；操作的代码不改。新记的一样 = 这条命令里新建的 face 照着哪张老 face 建的。
- 「从一条 edge 上长出来的 face 填 NaN」的判法字面不改，判的时刻从建 face 那一下挪到命令做完那一下（被修正的 corner 是按位置取的，不是照抄）。内插厚度是 0、只抬高时 uv 围出的面积是零，由小库 `place-on-canvas` 读成没有位置。
- 命令：`mesh.cutLoop`、`mesh.insetFaces` 默认开；`mesh.transform`、`mesh.transformPoints`、`mesh.movePoints` 带参数、默认关（照 Blender）。刀、对切、倒角不挪已有的 point，不加；挤出不加；调位置的一族先不加。
- `mesh` 模块升 minor；文件格式不动。工具仪表盘上的开关归第 15、17 刀。

### 照 user 的两种情况自查

- 自动铺的 uv：NaN、uv 上没有面积的 face 由笔碰到时自动铺接住（第 11 刀）；三句规矩取的值都落在命令开始时已经占着的地方里，不会重叠；拉伸随缘。
- 手动的 uv：没有一处写默认值；「取不出有限的数，值不动」保证有值的 corner 不被写成 NaN；全新的 face（挤出的侧面）是 NaN、等人展。

### 拖到退化再拖回来

同一次拖动里、撤销、马后炮改量：回得来。另起一条命令拖回来：那条命令开着修正才回得来（靠第 2 句：图集上的 texel 没动过，退化的 face 从连着的邻居取回值）；关着修正回不来。AI 没有提议把退化之前的 uv 另存一份。

### 讨论中去掉的

「取值用的位置共线才填 NaN」的几何判法；「落在老 face 外面值不动」（换成第 3 句）；给十六条命令加参数。

### 移动默认关（user 定）

user：「关，然后我们能开对吧，其实GG是开的，这个应该叫slide. nudge也关，然后开一个slide的开关？」→ `mesh.transform`、`mesh.transformPoints`、`mesh.movePoints` 带参数、默认关。参数名还是 `correctFaceAttributes`，不叫 slide（slide 是沿 edge 滑的那个工具）；移动工具的仪表盘上露不露开关归第 15 刀。

## 三、「重新投影」的名字；remap 原子

user：「关键是你考古一下，我们的设计是绑着贴图的uv, unwrap的时候是会带着贴图一起动的才是默认行为，自己的需要手动unlink或者传一个bool，所以这里我更倾向于叫remapping之类的，但是也许是应该猜成两个原子，re-unwrap给一个new, 然后你用old和new remapping一下，有一个专门的remapping原子，是这样吗，好好设计一下」

### 考古到的

- `ai-docs/20261111-paint-moves-design.md` 第五节「一个底层动作：按面把画搬过去」，五个用处（换大小、重新铺紧、合成一张图、给几张 face 单独的画布、改贴图坐标时连画一起挪）。user 11-11：换地方存可以静默，重采样必须用户手动。
- `ai-docs/talks/20261209-painting-planning.md` 第七节，user 12-09：「为什么不是已经有的uv，然后交的是新铺的uv，可以选择不动已经有的，也可以动，就是相当于是增量还是重采样。这样不是更无知吗」→ UV 系统只管 uv，texel 跟不跟归绘制系统。
- 代码：绘制系统只做了「新得到位置的 face 落到的 texel 清成空白」；「挪了位置的 face 搬 texel」没做。
- 「默认带着贴图动，不带要手动解开或者传布尔值」这句原话在 ai-docs 里没找到（没有查对话语料）。

### 设计（Claude Fable 5.2；user 没回）

- 原子一 = UV 系统的 `uv.layout`（已有），不知道图和 texel。
- 原子二 = 绘制系统的 remap（新的，命令名照 user 的倾向 `paint.remap`；Blender 里同一件事叫 bake）：把一批 face 的画从（一张图，一个 uv attribute）搬到（一张图，另一个 uv attribute）。每张 face 自己判断：新位置只是老位置平移整数个 texel = 原样拷贝；否则重采样，取样方式是参数。每个图层各做一遍。源和目的可以是同一张图或者两张图。
- 默认的入口 = 绘制系统的一条命令：新加一个 uv attribute → `uv.layout` 铺进去 → remap → `image_mapping` 改指新的、删掉老的。不带画的做法 = 直接叫 `uv.layout`，不另加布尔参数。入口的命令名第 15 刀定。
- 和各刀的关系：第 12 刀不包含它；第 13 刀的核心是 remap 的跨图用法。AI 取 remap 单立一刀、排在第 13 刀前面；user 没定。

## 四、收束（2026-12-10）

user：「remap可以单立，如果我说的旧13刀让ai记得提醒我」「edge ring可以gg slide吗，也许再加一个工单，专门做一种slide工具，也包括左栏，最好slide shrink expand可以合租」「讨论快收束了吗」

- remap = 绘制工单第 13 刀；合并 = 第 18 刀。user 说「第 13 刀」指合并时提醒。
- slide 工具 = UX 表第 109 件（只记账）。选 edge ring 时 Blender 的边滑动怎么反应，Claude Fable 5.2 拿不准，那张工单开工时查。
