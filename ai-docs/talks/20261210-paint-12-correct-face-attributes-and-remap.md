# 讨论：绘制工单第 12 刀（挪 point 时 corner 上的值）；remap 原子

> created 2026-12-10 by Claude Fable 5.2。as-of 2026-12-10（主仓 7f9098c0，v0.23.39）。
> 用语照 `ai-docs/golden/用语规范/` 第一轮定的（point、corner、face、attribute、domain、element、uv）；代码里的名字没有改。
> 状态（12-10 收束时）：第 12 刀的设计定了，等 user 说开工；remap 单立成第 13 刀（设计是 Claude Fable 5.2 提的，那一刀开工时再谈）；合并改成第 18 刀；slide 工具记在 UX 表第 109 件。施工没有开始。
> 状态（2026-12-11 归档，Claude Opus 5.5）：**第 12 刀做了**（v0.23.39 之后合回 main，做出来的样子 = 绘制工单第十九节；参数改名之后叫 `correct_face_attributes`）。**第 13 刀 remap 的设计谈到一半**：第五节是 12-11 这个会话谈的三轮，末尾「五·七」列了定了的、等 user 的、明天怎么起手。这一页下面第一到四节是 12-10 写的，里面的命令名、参数名是改名之前的（`correctFaceAttributes`、`column`、`density` 等），对照 = 绘制工单第四节「给第 13 刀（remap）的会话」那一段。
>
> **明天接着谈第 13 刀的会话：先读第五节「五·七 续接」，再读绘制工单第四节「第 13 刀 remap」和它上面那一段改名对照。**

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

## 五、第 13 刀 remap 的设计讨论（2026-12-11，同一个会话；前两轮 Claude Fable 5.2，归档 Claude Opus 5.5）

> 这一节照对话的先后记。会话在第 12 刀做完之后接着谈第 13 刀；中间仓里做了一轮改名施工（v0.23.40，账 = `ai-docs/20261211-renaming-workorder.md`），所以这一节里新旧名字混着，五·六写了对照。

### 五·一 开场

user：「12刀做好了，我们是不是可以讨论13了，还是开一个新的讨论更好？」——AI 先提醒号（现在的第 13 刀 = remap，合并 = 第 18 刀），取在这个会话里接着谈。user：「对，新的13刀，我知道原来的移动到18了」。

### 五·二 AI 读了现状（Claude Fable 5.2），和设计有关的三件事

1. **「比较铺之前和之后的 uv」已经有一半**：`paint.stroke` 在一条命令里先记下 uv，叫 `uv.layout`，再比较，把新得到位置的 face 落到的 texel 清成空白（`src/systems/paint/commands.ts` 的第 ③ 步）。缺的是「挪了位置的 face 搬 texel」。
2. **画的包装只有两种改法**（`src/paint-blob/painting.ts` 的 `_edit`）：`resize`（画布长大）、`land`（落一张薄层 = 一种颜色乘一张「每个 texel 吃多少」的表）。没有「把画上一块像素换成另一块像素」的改法，也没有按图层读像素的口。
3. **元婴没有「复制一个 attribute」的命令，写 attribute 值的命令不收 NaN**：所以「先把老的 uv 抄到一个临时 attribute，再铺，再搬」经元婴走不通，除非给元婴开口。

### 五·三 第二轮设计（Claude Fable 5.2；user 没有逐条回，回的是五·四那一段）

**一个内部的做法，两条命令。**

- **内部的做法：照两份 uv 搬画**（绘制系统里的函数，不是命令）。
  - 输入：一张图、一批 face、每张 face 老的 uv 和新的 uv。
  - 对新位置里的每个 texel，算出它在 face 上是哪一点（派生数据「每一格归谁」的 `samplePoint` / `positionOn`，和 `paint.stroke` 同一套），再算出那一点在老的 uv 上的坐标，得到一张「目的 texel → 源坐标」的表。
  - 把这张表交给画的包装的一种**新改法**（`_edit` 多一个 `op`），由画的包装对每个图层各做一遍；绘制系统照旧不知道图层。
  - 源坐标正好落在 texel 中心（新位置只是老位置平移整数个 texel）时取出来的就是原来那个 texel，无损；不为「整格平移」和「重采样」分两条路。
  - 取样方式是参数：最近的一个 texel（保持硬边）、平滑。
  - 源和目的重叠时读的都是搬之前的样子。
  - face 搬走之后老位置上的 texel 留着不清，等别的 face 铺到那里时清（12-09 定的规矩，不变）。
- **命令一 `paint.remap`**：这个语义的画现在照 uv attribute 甲画着，搬到 uv attribute 乙上，`image_mapping` 里这个语义改指乙。参数：定义、语义、乙、取样方式（施工时照现在的命名规矩起参数名）。甲和乙都是已经在的 attribute，乙是谁铺的不关心。一张 face 在乙上没有位置 = 画不带过去、说一句；在甲上没有位置 = 乙上那块清成空白。画布不够大就长大。
- **命令二 带着画重新铺**（默认的入口）：和 `paint.stroke` 同一个路子——命令里先记下铺之前的 uv，叫 `uv.layout`，再照前后两份 uv 搬画。不用临时 attribute，不给元婴开口。参数原样转给 `uv.layout`（哪些 face、动不动已经有位置的、方法、密度），加一个取样方式。不带画 = 直接叫 `uv.layout`。
- **每样知识的主人**：怎么铺 = UV 系统（不知道图）；目的 texel 对应 face 上哪一点、对应老的 uv 上哪里 = 绘制系统；照源坐标的表搬像素、每个图层各做一遍、取样 = 画的包装的新改法；图层、像素块 = 画画内核。
- **范围**：只做同一张图里的搬。11-11 列的五个用处里四个够用（换密度、重新铺紧、改 uv 时连画一起挪，以及「给几张 face 单独的画布」= 先把图整张复制一份再在那一张里搬）。两张不同的图之间的搬不做——两张图的图层不一样多时哪一层对哪一层，是第 18 刀（合并）自己的设计问题，到那时给新改法加一个「源是另一张图」的参数。画布裁小不做。
- **当时列给 user 看的三处**：① 画的包装多一种改法（家规许可，做完披露），可能要用画画内核白名单之外的名字——白名单里已经有 `LayerPixels`，够不够施工开头读内核才知道，不够先报 user；② 默认取样 = 最近的一个 texel（依据 user 11-11 一直用 128、256 的小图，硬边不能糊）；③ 命令一叫 `paint.remap`，命令二的名字第 15 刀定。没有要给元婴开的口，文件格式不动，`paint` 模块升 minor。

### 五·四 user 的回复（原话，一条消息）

「对，有两种情况，一个是pixel perfect的，可以静默
一个是需要插值的，这个不同情况，比如像素化，用户可以插值
甚至是创建画布的时候就应该写好插值的规则（或者更加语义化，这个画布是像素还是非像素？）还是remap的时候用户选？也许后者更好？我不知道
为什么叫layout不叫unwrap，看一下golden里面的用语修改。然后blender里面两个叫什么，我觉得我们有好几个概念，尽量用专业行话。我们有重排atlas，有unwrap，然后remap是我们特有的，然后还有就是一个一条龙的打包，以及不remap光重画uv要不要允许或者报错」

读法（Claude Fable 5.2）：三件事——① 搬画分 pixel perfect（可以静默）和要插值（看图是不是像素风）两种；取样规矩写在建画布时（图的性质）还是 remap 时选，user 倾向后者、说了「我不知道」，没定；② 命名：layout / unwrap、Blender 的叫法、四个概念（重排 atlas、unwrap、remap、一条龙）尽量用行话；③ 不 remap、只重写 uv，允许还是报错。

### 五·五 第三轮回答（Claude Fable 5.2；user 没回，会话就切去归档了）

**① 名字：Blender 里的叫法。**

| Blender | 做什么 |
|---|---|
| Unwrap（同类：Smart UV Project、Lightmap Pack、各种投影） | 从几何算出 uv（把 face 摊平） |
| Pack Islands | 不改形状，把已有的 UV island 在图集上重新摆开、互不重叠，带 margin |
| Bake（从一套 UV 烘到另一套） | 把画搬到新的 uv 上；Blender 没有专门的命令，用烘焙做 |

现在的 `uv.layout` 一条命令里混着前两样：点名 face、或者 face 没有位置时是 unwrap（方法 `per_face` 相当于 Lightmap Pack）；`existing: "move"` 时是 pack。

建议照行话拆成四个概念：

| 概念 | 名字 | 画跟不跟 | 无损吗 |
|---|---|---|---|
| unwrap：把 face 摊平并找位置 | `uv.unwrap` | 不跟 | — |
| pack：不改形状，重排 atlas | `uv.pack` | 不跟 | — |
| remap：把画从一个 `uv_map` 搬到另一个 | `paint.remap` | 是画在动 | 看两份 uv |
| 一条龙 | `paint.unwrap`、`paint.pack` | 跟 | pack 无损；unwrap 一般要插值 |

一条龙不另起名字：动词相同，模块不同——`uv.*` 只动 uv，`paint.*` 带着画做同一件事。user 记得的「不带画要手动解开或者传一个布尔值」落在这里：界面默认接 `paint.*`，不带画的是 `uv.*`，不另加布尔参数。user 说的两种情况正好对上：`paint.pack` 只平移整数个 texel，pixel perfect，可以静默、可以自动做；`paint.unwrap` 形状或密度变了，要插值，只在人点的时候做（对上 user 11-11「换地方存可以静默，重采样必须用户手动」）。

**② 取样的规矩写在哪。** 现状：渲染引擎对所有的图都用最近的一个 texel 取样，写死的（`src/minccino/providers/three/render3.ts` 的 `NearestFilter`）；图上没有「是不是像素风」的设置。行业里：Unity、Godot 记在贴图这个 asset 上（Filter Mode：Point / Bilinear）；Blender 记在材质里引用图的节点上（Interpolation：Closest / Linear）；都不是搬画时才问。建议：
- 这一刀：`paint.remap`、`paint.unwrap` 带一个可以省的取样参数，默认最近的一个 texel（和现在显示的一致），人每次能选。
- 「这张图是不是像素风」是图自己的性质，照 gamedev 记在图上（filter mode），同时管显示、remap 的默认、导出。现在显示只有一种取样，单为 remap 加这个设置没有别人读它；等做材质和贴图那一摊、显示要支持平滑取样时加，到时 remap 的默认跟图走，参数照旧能盖过它。

**③ 不 remap、只重写 uv：允许，不报错。** UV 系统不知道 `image_mapping` 和图（大局图上写着），没法知道这个 `uv_map` 上有没有画，拒不了；user 12-10 定的「列没有角色」四句里有「程序只查合不合法，不查合不合常理」。后果是那几张 face 的画对不上，是直接叫 `uv.*` 的人自己的选择；界面默认接 `paint.*`，平常碰不到。

**当时列给 user 定的三处**：`uv.layout` 拆成 `uv.unwrap` 和 `uv.pack`（当时写的是「`uv` 模块要升 major，先得 user 批准」——这句在五·六更正）；一条龙叫 `paint.unwrap`、`paint.pack`；取样这一刀做成参数、默认最近的一个 texel，「图是不是像素风」留到材质和贴图那一摊。不批第一处 = 照旧叫 `uv.layout`，一条龙只做一条命令，别的不变。

### 五·六 归档时查到的更正（2026-12-11，Claude Opus 5.5）

1. **「layout 不是行话」说得不对。** 用语规范表 E22 那一行写着 Maya 的 Layout（Layout UVs）就是这个意思，在 Maya 里指 pack。准确的说法：Blender 把这两样分成 Unwrap 和 Pack Islands 两个命令，Maya 的 Layout 对应的是 pack 那一半；现在的 `uv.layout` 两样都做，所以照 Maya 读只对了一半。拆成两条的理由不变。
2. **拆 `uv.layout` 不用另升 major。** 改名施工这一轮九个 API 模块已经升到 2.0.0，`api/open-major-round.txt` 还在（这一轮没收口），user 12-11：「整个改名只允许用一次major」「等这个做完之后再稳定一段时间再收，甚至是等整个绘制纪元做完再收都可以」。所以在收口之前把 `uv.layout` 拆成 `uv.unwrap`、`uv.pack` 可以并进这一轮。拆不拆照旧要 user 定（是改命令的名字和参数的样子），只是不再多花一次 major。
3. **改名施工之后的名字**（五·三、五·五里有的写的是老名字）：`paint.addImage` → `paint.add_image`；参数 `guid` → `asset`、`column` → `uv_map`、`density` → `texel_density`；`correctFaceAttributes` → `correct_face_attributes`；property `pixel_format` → `color_settings`；`uv_layout` 条目里的 `density` → `texel_density`；`document.asset.setAttributeValues` → `document.asset.set_attribute_values`（`indices`）。全表 = `api/commands.md`；老 → 新 = `src/systems/api/name-changes.ts`。`uv.layout`、`uv_layout` 这两个名字这一轮没有动。
4. `uv_layout` 这个 property 要不要跟着命令改名（比如照 unwrap 的方法改叫别的），这次没有谈到。

### 五·七 续接（给明天接着谈第 13 刀的会话）

**定了的（user 说过的）：**
- remap 单立成第 13 刀（12-10）。名字倾向叫 remap / remapping（12-11 前一轮，user：「我更倾向于叫remapping之类的」）。
- 两个原子：unwrap 给一份新的 uv，remap 照老的和新的 uv 搬画（user 提的结构，AI 第二、三轮照这个写）。
- 两种情况：pixel perfect 的可以静默；要插值的看情况、用户可以选插值（12-11）。
- user 11-11 定的线照旧：换地方存可以静默，重采样必须用户手动。

**AI 提了、user 还没回的：**
1. `uv.layout` 拆成 `uv.unwrap`（摊平并找位置）和 `uv.pack`（不改形状重排 atlas）——可以并进还开着的改名 major 轮。
2. 一条龙叫 `paint.unwrap`、`paint.pack`，不另起名字；`paint.remap` 是第三条。
3. 取样：这一刀做成命令的参数、默认最近的一个 texel；「图是不是像素风」（filter mode，记在图上）留到材质和贴图那一摊。user 自己的倾向是「remap 的时候用户选」，和这条一致；「建画布时写好」user 说了不知道，没定。
4. 不 remap、只重写 uv：允许，不报错。
5. 画的包装多一种改法（照源坐标的表搬像素、每个图层各做一遍）；画画内核的白名单够不够，施工开头读内核才知道，不够先报 user。
6. 只做同一张图里的搬；两张图之间的搬留给第 18 刀；画布裁小不做。

**明天起手**：把上面 1–6 在对话里列给 user（user 在 iPad 上，打在回复里，不叫 user 翻这一页），拿到回复之后把定了的写进绘制工单第四节「第 13 刀 remap」和表里第 13 行，再开 worktree 施工。第 1 条定了的话，改名那一半记进改名施工单（`ai-docs/20261211-renaming-workorder.md` 末尾「挂着的：绘制第 13 刀带出来的改名」），和第 13 刀的施工谁先谁后到时候定。

## 六、第 13 刀重新谈，设计定了（2026-12-12，家族根开的设计会话，Claude Fable 5.2）

> 第五节末尾「五·七 续接」的六条到这里结案；定了的样子在绘制工单第四节「第 13 刀：uv 变了，画跟着」。这一节只留 user 的原话和每句话改了什么。

user 开场：「我们开始重新谈一下」。AI 先照五·七重摆了一遍，user：「看一下golden把命名规范统一一下，然后重新说。不只是命名，可以看一下别人的概念划分」。

**别人的划分（AI 照记忆写的，没上网核对）**：图形学三步 = chart segmentation、parameterization、atlas packing；Blender = Mark Seam、Unwrap（自带 pack）、Pack Islands；Maya = Cut / Sew、Unfold、Layout；xatlas = ComputeCharts、PackCharts。像素一侧两件事：gamedev 的 atlas packing（矩形连像素整数平移，无损，自动）和 bake / texture transfer（重采样，手动，带 filter 和 margin）。取样方式各家都记在贴图或 sampler 上（filter mode），不是搬画时才问。

**user 的话和各自定了什么（照先后）**：

- 「（拆 `uv.layout`）可以」「uv.pack 好还是packisland好，我觉得叫pack」→ 拆，叫 `uv.pack`。
- 「（`filter` 省了就拒绝重采样）这个有毒，因为省略反而会带来不同行为路径。不如强制要求输入」→ `filter` 必须填。
- 「unwrap不包括pack，三步是三个step」「支持partial」「pack要求是可以钉住以前的东西的」「就是我们的unwrap和pack都是可以Partial的，适合增量绘制」。
- 「remap要跟所有的贴图，可能多个贴图用同一个uv，这个谁管」→ 绘制系统（只有它认识 `image_mapping`）；remap 的单位是 UV map。
- 「『整格平移可以静默，重采样必须手动』落在哪 不落在参数上，落在两处结构上。对，pack必须整数，所以只有unwrap会重新采样」。
- 「remap当然是before after」「现在是一串命令的时候旧的before怎么办，还是这些东西可以单独存在的？关键是他们是attributes啊」→ AI：两种来源（两个 UV map；同一个 UV map 在命令开头和结尾的值）。user：「来源有两种，两种都要 赞」。
- 「uv.unwrap uv.pack都是无视texture的原子，paint.remap就是只动texture的原子，对吗？然后这样的话我觉得另外两个给长名字更稳妥」「uv.unwrap_pack 好，就用笨起名，最稳」→ `uv.unwrap_pack`、`paint.pack_remap`、`paint.unwrap_pack_remap`。
- 「这么说的话其实有时候unwrap是不是也需要pack aware，假设有这种算法，留什么口子？」→ AI 推翻了自己上一轮「unwrap + pack 不立命令」：立成 UV 系统的一条命令，绘制系统不依次叫两个原子。
- 「顺便pack policy可以和unwrap policy合租吗，然后统一叫unwrap?…也许可以配置，然后加default。我们肯定要做unwrap和pack的优化的」→ 合住；AI：名字不用 unwrap（和原子撞词）。user：「同意」「uv_policy可以」。
- 画画内核：「画画是这样的，我们以后加功能必然要改画画内核，这个可以单独算一个工作，就是我们会连带着画画内核的开发，然后开发的时候要考虑合回weebpaint的可能性。所以不用外面加一大堆体外循环」→ 照表搬 texel 做进内核（现在的第 13 刀，在 WeebPaint 仓做）。

**走过又退回来的**：`filter` 可以省、省了只许无损（user 否）；带画的全家桶叫 `paint.unwrap` / `paint.pack`（和 `uv.*` 同动词，user 要长名字）；property 叫 `uv_unwrap` / `uv_unwrap_policy`（pack 的 policy 合住之后改 `uv_policy`）；unwrap + pack 不立命令（pack-aware 的口）；画的包装自己逐层读写 texel（user：不要体外循环）。

**拆成三刀；user：「不要用13a 13b 13c，而是插，然后后面的往后顺延」→ 第 13 刀画画内核、第 15 刀 UV 系统、第 16 刀绘制系统，原来的 15–18 顺延成 17–20（这一页第六节之前写的号是改之前的）。**

