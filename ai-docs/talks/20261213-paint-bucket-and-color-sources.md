# 油漆桶次纪元：颜色的来源、standard material、图层、名字就是语义

> created 2026-12-13 by Claude Fable 5.2 · as-of 三维本地 main（v0.23.x，绘制工单第 26、29 刀之后）
> 讨论会话，不施工。带引号的是 user 的原话；别的是 Claude Fable 5.2 的说法。**状态一律是没拍**，除非写明。

## 一、user 的提案（第一轮）

- 「catsup 绘制纪元油漆桶次纪元（也许值得一个单独的工单，或者排在绘制之后也方便）」
- 两个现有问题：「除了sketch画风之外，其他画风不显示贴图，其实可以显示，但是有滤镜，可以参考一下shader实验室」「即使是sketch画风，你材质的default color是灰的，所以我即使画了颜色，色彩也不对」
- 油漆桶：「油漆桶可以respect face boundary, seam boundary，以及weebpaint传统的reference layer的像素。所以我们可以一个一个面上色，也可以一次画连续的一块，但是被线约束。然后要不要uv上不连续的连续的面之间跃迁是一个好问题，但是也许一个一个刷没有自动涂色到的也不麻烦。以及可以无脑all，就是L connected face的全量，但是也许也可以respect sharp和uv seam」「油漆桶，一次涂一块地方，是3d建模里面涂装承重的」
- 颜色的来源：「可以用物体色（建模ai会很高兴）和面色/顶点色，在image mapping以外」「四种都是color的语义打架的时候怎么办了：只能有一个color，甚至以后可以说每种语义在attributes和image mapping之间只能有一个」「然后你就是可以转换，比如把面色烤成贴图，或者destructive地烤回来」
- 「我希望物体色不是材质，我不希望material文件夹里面出现几百个纯色的standard shader。所以物体色和面色也都是丢给同一个shader的」「旧的app里面的材质，你是每个色卡专门做了一个material对吧。这样不好，以后就是同一个。但是物体可以有不同的颜色」
- 「default cube就tmd是灰的，上绘制之后会把图烤成灰的。然后你可以把它刷白。不过以后我还是倾向于default cube是纯白的」「如果是sketch画风的shader故意弄灰，那么是我没定义好，改成白的」
- 「我一直在不爽你和sketchup对的太齐，比如蓝色的选择高亮我就一直不大喜欢。这个慢慢纠结，但是关键是你蓝色选择面之后贴图看不到了，这个不能有」

## 二、读代码查到的（Claude Fable 5.2）

- 面的 shader 三条：线稿 = `render3.ts` 的 `FACE_FRAG`（取样 `image_mapping` 的 `color` 行，`mix(面色, texel, alpha)`，面色 = `PALETTE.face` `#d6d6d6`，之后乘光照 0.66–1.0）；纸 = `paper-shader.ts`（不取样贴图；有一段把「等于白模灰」的顶点色认出来换成纸色的过渡写法）；全量 = `pbr-shader.ts`（有贴图 × 顶点色一句，接没接 `image_mapping` 没核）。
- 选中：三条里都是 `#ifdef SEL c = uMark`，整个替换。画风的 `marks` 轴已有 `faces = edges`。
- 新程序里和 material 有关的四处：asset 类型 `materials`（空的）；face 上的列 `material_slot`（没有对照表的编号）；`src/minccino/material/`（10-29 的接口骨架，只有引擎自己 import，`baseColor` 默认 0.84 灰）；分界里的 `material`（读 `material_slot`）。
- 图层：画的包装的改法只有 `resize`、`land`、`warp`；内核里图层树都在；白名单里 `TreeNode`、`isGroupNode` 已列；大纲窗加一页的路现成。

## 三、standard material（第二轮）

- user：「材质纪元的技术债 = 我们根本没有定义material这个概念，可能ai瞎写了一个不是我想要的，我的想法是要不现在统一只有一种standard material，先不进property，只是默认都路由这个」
- Fable：同意。standard material = 一个底色的读法加各画风的滤镜，住渲染引擎，文件里不多一个字。提了四处各自怎么办（`material_slot` 倾向退役、`materials` 类型不动、引擎里的骨架倾向拿掉、分界跟着走），**user 没回**。

## 四、图层（第四轮）

- user：「说到这个layers我们还没做，这个难做吗，应该顺手……layer肯定进hierarchy那个窗，以及哪个paint target以后就layer管了，不用再在顶栏显示。然后自动uv的披露放仪表盘，只读，但是layer里面可以设置」「layer的hierarchy里面最上一层是多幅贴图，甚至——我点名想要——关键帧动画（不过这个可以下一个纪元做，和weebpaint一起做，因为关键帧可以复用layer，我们可以狠狠地抄一下aseprite和procreate，我觉得weebpaint里面关键帧可以和layer是同一个窗口，layer是纵向关键帧是横向……这个以后做」
- Fable：不难。三块：画的包装多几种 `op`、绘制系统几条命令、大纲窗第三页。没定的：active 图层住视图还是住画里；第一期露多少；物件设置窗口的「绘制」页留不留。

## 五、「只能有一个 color」落在哪（第三、五、六轮）

走过又退回来的两个提法（都是 Fable 提的，都收回了）：
1. 往 `image_mapping` 的行里加「读一列」「读一个 property」两种写法。user：「如果你说image mapping管语义的话，那么这个就不是单一职责了，image mapping的单一职责就是一个贴图映射上面这一个对应哪个texel」
2. 另立一个「语义 → 来源」的 property。user：「为什么要这个，这样就有两个真相了，如果只是约束property块 attributes列名字不能撞车，首先这个现在撞车了吗，其次这是一个好的设计吗还是以后会后悔，比如你想挂自定义property的时候装名字，进入元婴设计模式」「也许这里就是display name和name的关系的纠结问题。或者干脆是用户自定义的数据我们也专门弄一个类似monobehavior的东西比如custom property让用户继承吧。还有就是真相六列这种internal的东西要不要加_或者.前缀」「好好考古一下，想一下最大的大局……以及最重要的，我设计的这个数据契约的主要深意是什么」

user 同一串里说的原则：「关键是这个要不要一个机制，是元婴级别的还是哪个系统里面的？深模块窄接口单一职责无知简单问题不用过度复杂化」

考古（要求总账 1.114–1.118、1.207、1.217；12-04、12-10 的记录）之后 Fable 的说法：
- 深意（读法）：文件是不认识任何程序的宿主；读的人靠名字认自己的数据，认不出的带着；所以名字就是语义。11-17 原话：「能不能保留属性块就是看名字的保留字」。
- `color` 按名字认：property 块里叫 `color` 的 = 物体色（部件可以覆盖）；face / point / corner 上叫 `color` 的列 = 面色、顶点色；`image_mapping` 里叫 `color` 的行 = 画。不另立 property，元婴不动。
- 名字现在就撞着、是故意的：`hidden` 是部件的 property 也是 edge、face 上的列；`selected` 在三张表上；`point` 在 corner、edge 上。所以「名字不许撞」做不成规矩。
- 「只有一个」靠读法：几级都有时最细的算数（图 > corner > point > face > 物体；Houdini 的 `Cd` 的规则）；工具用转换命令保证平时只有一级。相乘（glTF）是现在灰底压色的来源，不建议。
- custom property 容器：不建议。「property = component = MonoBehaviour」（11-19）已经是这个位置；另立容器会让退役的官方 property 不能原地变成用户数据。
- 前缀：11-17 定过「保留名要有辨识度」「下划线可以」，做出来的只有工件自己的键带下划线。建议内核的拓扑列和 `selected` 照 Blender 加 `.`（另开一轮、mesh 升 major，要批）；人会读写的官方名字倾向不加（和 11-17 的方向相反，由 user 定）。
- 和 12-10 四句有一处字面冲突，提的分法：同一种东西同时有好几份在用才需要条目去指（UV map）；同一时间只有一份算数的，名字就是指针（color、sharp）。

## 六、油漆桶本身（Fable 第一轮的说法，user 没回）

- 以 face 为单位：区域 = 拓扑上的连选加分界（`mesh.select_linked`、有限溶解的分界现成）；填 = 看来源（面色写几行；图用「每一格归谁」得蒙版整块填）。UV 不连续不影响。
- 以 texel 为单位、被 reference layer 挡住：在画布上漫延；auto uv 是 `per_face`，每条边都是接缝，必须有「接缝两侧 texel 对应」的表交给内核当额外的邻居。给画画内核加能力，要 user 批、在画画仓做。
- 建议顺序：底色的读法、白色默认、选中不替换 → face 为单位的油漆桶 → texel 为单位的油漆桶。

## 七、等 user 定的

1. `color` 按名字认、几级都有时最细的算数。
2. 第五节末尾的分法，12-10 四句补不补一句。
3. 内核的拓扑列和 `selected` 加 `.` 前缀（另开一轮）。
4. 人会读写的官方名字加不加前缀。
5. 物体色的 property 叫什么、值的样子。
6. 擦成透明的 texel 显示成什么。
7. `material_slot`、引擎里的材质骨架怎么办。
8. 图层：active 住哪、第一期露多少、「绘制」页留不留。
9. 油漆桶单立工单还是排在绘制之后。

## 八、user 在第六轮的回答发出之前插的一句

- user：「剧透，我觉得可能不应该有这个约束，保持现状，我待会说我的新想法」
- 「这个约束」指「名字不许撞」还是「只能有一个 color」，没确认。第五节、第七节的提法都搁着，等 user 的新想法。

## 九、第七轮：进入材质纪元的筑基（user 12-13）

user 的原话（照抄）：

> 「对，我后来思路可能和你比较像，你看一下。首先，数据契约层你可以有多个color，然后元婴完全允许，只是系统层的极个别系统会抱怨。然后就是你说的读的时候只读最细的一个。嗯houdini这么做就更有信心了」
> 「不建议乘算。系数是另外一个语义」
> 「然后下一个问题，就是反而我现在回到了要不要专门的一个语义的映射层了……就是会不会有多个color撞车，结果变成color1 color2之类的。其实就是blender里面我们是自己拉面条的，我们这里是根据naming convention，让material自己来取的」
> 「顺便你应该知道我们这里material不是shader吧，考古」
> 「内核里人不该碰的列 可以，我们是可以吃书，这种东西应该尽早做。你觉得用点还是用下划线」「人会读写的官方名字 对，同意」
> 「（四句和按名字认字面上冲突）怎么冲突，是不是旧的obsolete」
> 「（同时有好几份在用才需要条目去指；只有一份算数的名字就是指针）嗯这个和我纠结的有点像。还有一个思路就是都用条目指，不用name magic，甚至真相六列也一样，think critically」
> 「（color 按名字认，几级都有时最细的算数）当然」
> 「（物体色那个 property）嗯如果说语义是ecs可以拆细的，那么确实不应该是一个中心的material property，但是也不对，这样太烦了吧，也许还是专门的一个material property，以后有roughness之类的也都能接，我们需要给语义专门加一个官方词，叫什么好。甚至就是这个property可以管是贴图，顶点色，还是什么，sorry我又回到了中心化的这个刚才我否定的情况了」
> 「think critically about my messy thoughts，以及sorry我们现在是进入材质纪元的筑基环节了，可以先把油漆桶记账一下。然后材质纪元的话还是那句话，长草和扣血我一开始觉得也应该是语义，那么这么说的话不只是display一家在读语义。物理，ai，形而上学都在读，语义的意思就是我们这个surface——以后minecraft还可以是volume——的某个属性，也许这是个哲学的东西。可以看一下下面这段科幻小说的节选。我们的语义应该是这个意思，特别是最后面几段，说白了就是geometry node会读的东西或者diffusion model会读的东西」（后面贴了《希灵帝国》（远瞳，2010）的一段：世界一级一级掉成平涂的模型、低模、方块和圆柱、纸片人、走动的线稿。）

**定了的（user 的话）**：
- 数据上可以有多个 color，元婴完全允许，只有系统层个别系统会抱怨；读的时候最细的算数。
- 不乘算；系数是另一个语义。
- 内核里人不该碰的列加前缀，可以吃书，尽早做（点还是下划线没定）。
- 人会读写的官方名字不加前缀。
- 语义不只显示一家读；语义 = surface（以后 volume）的某个属性。
- 油漆桶先记账（UX 表第 120 件）。

**考古（material 不是 shader）**：10-27「不要给你PBR slots，而是给你语义……然后我们的材质读」「换材质语义还是保留的，比如蜡娃娃变成塑料变成剪纸」「材质系统我的建议是用我的语义机制。而不是shader graph。shader graph可以有但只是用来产出shader的，shader是原子」；10-30「你换了一个shader之后，原来的不用的slot灰但是显示」「复制再删比reassign安全」，送命题拍 = 两列分开、按标签上材质是人点一次的动作；11-10「意思是槽」、通道名开放（长草、刷怪概率）、「我们的标准材质会比pbr，unity和blender的standard shader要uber的多」；11-19 材质是 asset、一种 JSON、不是定义；12-09 语义表住 mesh 的定义、不住材质。三层 = 语义（表面是什么）→ 材质（读语义的一方）→ shader（原子）。

**Fable 的说法（没拍）**：
- 「全部用条目指」做不到：条目自己也靠名字被找到，指针只是多一层间接。内核的拓扑列用指针有害（断了 = 读不了），要的是不撞名，前缀解决；UV map 同时有好几套在用，靠条目指，不动；语义的间接放在读的那一侧（材质里写「我读哪个名字」），数据这一侧载体的名字 = 语义的名字。
- color1、color2：意思不同的是别的语义、叠着的是图层，剩下的只有留着备用的另一版，没在用、灰着。
- 中心的表是算出来的视图（一条 derived query，所有读者共用），不是存着的真相；`color`、`roughness` 各是一个 property（照 12-02 覆盖以整个 property 为单位的判法），在界面上摆成一组。
- 哪些名字算语义 = 给它定意思的那一家登记（名字、值的类型、许可的载体）；没人登记的是用户数据。
- 12-10 四句不是整个过时，AI 当时写过头了（user 的原话是「其实就是houdini的列」，Houdini 靠名字）。拟改：第 1 句 → 列的角色只有两个来处：名字被一个读者认领，或者被一个条目指着；第 4 句 → 两样都没有的列才是一列数。「不照数据的样子猜」留着。
- 前缀建议下划线：文件里下划线已经是「工件自己的」（`_version`、`_etag`、`_not_read`），11-17 定的也是下划线；点在仓里是分隔符。范围：拓扑五列、`selected`、active 表加；`position`、`hidden` 不加。
- 官方词候选：primvar（RenderMan、USD；贴图的像素在 USD 里不算）、field / 场（物理、Geometry Nodes；英文和 `InteractionField` 撞）、channel（和 RGBA 撞，不建议）、slot（指的是映射的那一格）。倾向中文照旧叫语义、英文 primvar。

**等 user 定的**：前缀用哪个和范围；四句改不改；指针只在读者一侧、中心的表是视图；官方词；筑基的先后（数据契约 → 内核架构 → UX 设计 → UX 架构）。第七节第 5–8 条照旧没定。

## 十、第八轮：语义是占位，所有读的人走同一个窄接口（user 12-13）

> 「比如你拉一个cube，打个语义"cat"扔给gpt6，然后你还可以细化cat的品种。而且其实即使在2010年这个想法也不科幻——关卡设计的whitebox，然后说这里是一个房子这里是一个车。丢给美工。是一回事，关键是我们是dcc不是完成品，所以这种语义占位然后不管是美工，gpt6还是脑补，还是shader，是不是都应该走同一个窄接口」

Fable 的说法（没拍）：是同一个接口 = 一个问法（物体 + 名字 → 每一级写着什么、哪一级算数），MCP 对外也是它；对没人登记的名字也成立（登记只管类型检查和界面上认得出）；值至少三种（颜色、一个数、标签，和图的 `color_settings` 留的三个词一样）；读的人也可以是产出的人，产出是人点一次的动作、不自动联动（同 10-30 的送命题）。

等 user 说的：「cat」是语义的名字，还是某个语义的值。

## 十一、第九轮：cat 是值；长草是语义的例子；Houdini 早（user 12-13）

> 「cat是语义的值，就是一句这里画个猫的prompt。如果按照希灵帝国的写法key应该叫ontology之类的，当然我们是dcc的写法，可以叫做hint/prompt/note」
> 「这个其实一点也不抽象。小说里面最后那一档，比如画一个火柴人，或者挂了hint的盒子挂一个修改器直接调用gpt6，是可以做到小说里那个效果的。这个2010-2026年有好多论文都在说这个。你可以好好的grounding一下，以及ml太贵的话geometry node读东西长草」
> 「回到那篇小说，你对一个草地一层层“删除信息”的时候肯定也是会变成一个绿色的mario 64平面的。反正我觉得长草是我们这里语义是什么的最好的一个grounding的例子。顺便你也知道真正要做认真的草地引擎的话你也要去读下面的其他几个数据决定什么草以及颜色混合对吧。」
> 「不过可能其实houdini已经是这么做的吗？houdini早还是远瞳早哈哈哈」

定了的（user 的话）：「cat」是值；键的候选 hint / prompt / note（没选）；长草是语义的例子。

Fable 答的（出处照记得的写，没有逐篇核）：
- Houdini 1.0 = 1996（前身 PRISMS 1987），RenderMan 的 primvar = 1980 年代末，《希灵帝国》= 2010。
- 标签 → 细节：pix2pix（2017）、SPADE / GauGAN（2019）、ControlNet（2023，含 OpenPose 火柴人）、Latent-NeRF 的 Sketch-Shape（2023）、Coin3D（2024）、Set-the-Scene（2023）、ControlRoom3D（2024）、TEXTure / Text2Tex（2023）；Omniverse 的 semantic label、USD 的 semantics labels。
- whitebox → 细化：CGA shape（2006）、CityGML 的 LOD0–LOD4（2008）。
- 长草：Houdini Scatter 读 `density`；Blender Geometry Nodes 的 Distribute Points on Faces；Unreal 的 Landscape Grass（地形材质读 layer weight）；Horizon Zero Dawn（GDC 2017）、Ghost of Tsushima（GDC 2021）读好几张图、远处换成地面同色的贴图。

Fable 的说法（没拍）：
- `hint` 是物体这一级的一个语义，值是文字，不需要新机制。
- 一个读者读的是一组名字，由它自己声明。
- 那个问法多一个参数：在哪个粒度上要（Blender 的 field 在 domain 上求值、Houdini 的 attribute promote、USD 的 interpolation）。
- 读者分两种：纯函数的（撒草）可以是挂着的修改器；不是纯函数的（GPT-6、美工）是人点一次的动作、产出写进文件；接外部服务照家规要进白名单。

## 十二、第十轮：官方词倾向 map（user 12-13）

> 「我其实倾向于带有field语义的map，数学里面的map。吃进去一个复形/element吐出来一个value，反正texture这个词我不太喜欢用就是为了打破这个刻板印象」

状态：user 倾向，没说定。

Fable 的说法（没拍）：合适。定义域 = 这个物体的元素（整个物体、face、edge、point、corner、表面上的一点），值域 = 颜色、一个数、一段文字；逐图元的在代数拓扑里叫 k-cochain（仓里已有 selection cohomology 的说法），map 是连同逐点的 field 的总称；图形学本来就说 density map、height map；UV map、`image_mapping` 是同一家的词；和 `InteractionField` 不撞。要注意：口语里「xx map」常指那张图，用语规范里把定义写死（图只是三种载体之一）；代码里不叫裸的 `Map`；中文不翻译；texture 只留在渲染引擎的接口上。

等 user 确认：官方词定成 map、中文不翻译；UV map 算不算其中一种。

## 十三、第十一轮：语义 = 三次元的词汇；什么土长草的知识归 material（user 12-13，纠正 AI）

> 「长草你没get对，和希灵帝国对齐会是这样的。直接读erosion brush的sediment map，rock, nutrition之类的啊。然后关于什么土壤会长草这个知识是归material的」
> 「然后想一下diorama怎么做草。如果你还是想着几张贴图控制一些好控制的东西那就是我想要steer user away的东西了。不是从能画什么，然后长出接口，然后刷对应的map，那就是specular, diffuse。但是我们bodypaint/material designer用的map都是“corrosion”“有没有上漆”之类的。或者说回到那个小说的例子就是我们可以写一些很fancy的语义，但是引擎因为技术原因没法实现它，最后只能映射到草的长度之类的上面——但是，嗯又回到我那个永生的梦想了——下一代引擎可以读同样的东西做出更真实的画面」
> 「语义的意思就是尽量把图形学的技术词汇给屏蔽掉。变成三次元的词汇」

定了的（user 的话）：map 是三次元的词（sediment、rock、nutrition、corrosion、有没有上漆），不是从引擎能画什么长出来的参数（specular、diffuse）；「什么土壤会长草」这类知识归 material；引擎做不到时落到草的长度之类上，下一代引擎读同一份文件能做得更真。

AI 错的：第九轮把 `grass` 写成「一个数的场，修改器照它撒草叶」，是渲染参数换了个名字。

Fable 的说法（没拍）：
- map = 关于表面的一件三次元的事实；material = 这种状态的物质看起来是什么样的知识，读 map、算出今天的引擎要的技术量；技术量（草的密度和长度、roughness、specular、normal）不进文件、不给人刷；引擎和画风 = 今天做得到多少；没用上、只粗略用上的 map 要披露（照 `lookGaps` 的做法）。
- diorama：人说明地是什么、选一包草粉铺上去；疏密和杂色在草粉里。战锤涂装、Houdini 侵蚀节点的层（sediment、debris、flow、bedrock）同理。
- 改口两处：`src/minccino/material/` 的骨架不先删（它照 10-27、10-29 写的，文件里是语义通道加工艺标签、PBR 的槽只在引擎里，方向一致），设计 material 时当底稿重看；12-09 数据契约里「以后的 roughness、normal……尽量用 Principled BSDF 上的叫法」和这个方向相反。
- 两个问题：词是开放的会散（同一件事 `corrosion` / `rust`），要一份小的官方词表做核心，放什么词由 user 定；判据 = 不懂图形学的模型师听不听得懂、现实里摸不摸得到。

## 十四、第十二轮：Minecraft 是最贴近的；「这里是什么」不是材质（user 12-13）

> （对 AI 写的「定义域是这个物体的元素（整个物体、face、edge、point、corner、表面上的一点）」）「你为什么每次都把minecraft忘了。minecraft是最贴近的，所以它的世界描述能力最强，2010年（是这个年吧）就能做出世界模型了。这里是岩浆，这里是石头，但是不是材质，因为它还可以有 这里是椅子 这里是装了<NBT>的箱子」

定了的（user 的话）：定义域包括体积；Minecraft 是最贴近的例子；「这里是岩浆 / 石头 / 椅子 / 装了 NBT 的箱子」是同一种东西，不是材质。

Fable 答的：Minecraft 2009 首次公开、2010 Alpha 和 Beta、2011 正式版。

Fable 的说法（没拍）：
- 定义域 = 每一维的元素（point、edge、face、体积的格、corner）加规则采样的 texel、voxel；map 的定义里不写「表面」。
- 最上面的 map 是「这里是什么」，在材质的上游；整个物体上的 hint（cat）、face 上的雪 / 钢板（10-30）、体积的格上的岩浆是同一个 map 在不同的定义域上。值要能是登记过的名字带一包数据、或者指着一样 asset；逐格存 = 编号加对照表（Minecraft 的 palette）。
- 读法在可以换的一包里：资源包 ≈ material 的库，光影包 ≈ 画风和引擎；老存档挂新光影包 = 文件永生。
- 第三方的名字带命名空间；一类名字用 tag 归起来，读的一方读 tag（解决 `corrosion` / `rust` 散的问题）；缺模组的方块 = 不认识的带着。
- 要对的一处：10-30 送命题拍的「标签和材质两列分开、按标签上材质是人点一次的动作」是在每张 face 写材质编号的模型下拍的，和「material 自己读这里是什么」怎么摆，等 user 说。

## 十五、第十三轮：词来自手艺；现实是上帝的手艺（user 12-13，让 pin 住）

> （对 AI 写的「map = 关于这块表面的一件三次元的事实……词来自现实和手艺，不来自引擎」）「对，现实和手艺，这个pin住，关键是手艺。不然的话我们会往物理模拟器和世界模型滑，而且接不住N64和stylish，所以如果我非要用diffuse也是可以的，因为它也是一种手艺」
> 「或者说现实也是手艺的一个子类——上帝的手艺」

定了的（user 的话，pin）：map 的词来自手艺，关键是手艺；现实是手艺的一个子类；diffuse 也可以，因为它也是一种手艺；不往物理模拟器和世界模型滑，要接得住 N64 和风格化。

跟着改的（Fable）：
- 第十一轮写的判据「不懂图形学的模型师听不听得懂、现实里摸不摸得到」作废，它只认现实。新的：这个词是不是某一门手艺里做的人会说的词。
- 第十一轮的「技术量不登记成 map」收窄：读的一方为引擎算出来的中间量不进文件；听上去技术的词只要是某门手艺的词（diffuse、roughness）可以是 map。
- 要带用户离开的是出发点（从引擎能画什么长出唯一一套接口），不是这些词。

Fable 的说法（没拍）：material = 懂某一门手艺的读者；词表照手艺分，每门一张小表；风格化是一等的（N64、剪纸各是一门手艺）。

等 user 说的：这次的「手艺」和 `src/minccino/material/` 里 10-29 的「工艺标签」（已上光、铸铜、剪纸、塑料；「工艺 → 槽表」）是不是同一个词。
