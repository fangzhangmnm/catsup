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
