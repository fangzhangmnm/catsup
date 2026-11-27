# 设计：物体，和实例名单（第二稿，照工业界的做法）

> written 2026-11-26 21:2x by Claude Fable 5.2（Catsup统筹）。as-of 分支 foundation-1。
> user 1.762「这个表……它干什么的我还没想清楚。我觉得可能这个概念混乱，可能本身已经说明了一些比较大的设计问题」、1.763「物体表用工业界的方法做。」
> 第一稿（`20261126-expanded-objects-table-design.md`）已撤回。这一稿等 user 点头，点头之后写成第五十三刀的单子。

## 一、查实的工业界做法（这次是查的，出处在最后）

| 谁 | 怎么做 |
|---|---|
| 皮克斯的场景格式（USD） | 同一样东西摆很多处时，共用的那一份叫原型，只有一份、不在文件里、内部生成。实例下面的东西是**虚的**：路写在实例底下，但并没有真的那一个，它「表现得像」原型里对应的那个，只读，能映回原型。原型里可以再有实例（套着摆）。文档明说：共用的活（比如算包围盒）对原型**只做一次**，每个实例复用；要实例的上下文时才用那些虚的。实例下面的东西不能按实例单独改，要改就把这个实例拆出来 |
| 它的渲染那一层（Hydra） | 有专门的一层把「往下传的状态」（位置、看不看得见这些）算到叶子上，给渲染器用。成批的实例，位置和看不看得见不抄到每一份上，写在「实例器」上 |
| Blender | 交给渲染器的是一张**摊平的实例单**，实例是临时的物体，带着指回原来那个的链接。新的那套实例是有层次的（几何的引用加位置），现在也是先转成摊平的那一张再给渲染器 |
| 光线追踪 | 标准是两级：每份几何一个结构，只建一次；顶上一个结构，每个实例一条，只有位置和「指着哪份几何」。实例很多时顶上那个更新太慢，办法是分区或者实例里套实例（查到的例子：九百万个实例，改成分区之后更新快了约 7 倍） |
| SketchUp | 一个物体就是一条路（从根到它的每一层容器）。它的世界位置 = 沿路把每层的位置乘起来。点中的结果是一条路；进到某一层里编辑时，把「现在这一层的路」接在前面 |
| Unreal | 渲染那边另有一份给渲染线程用的镜像。成批实例的那种，每个实例有一个**不变的编号**，不是靠第几个 |

## 一½、user 1.764 之后定的和改的（以这一节为准，下面写得不一样的地方照这里读）

> user 1.764：「对，然后就用object和children这两个最普通的词」「物体是否应该有自己的guid」「以及叫object还是instance。我们这里应该是最普通叫object？」

- **名字**：物体 = `object`；两句问法叫 `object`（给一条路，答这个物体）和 `children`（一个物体下面有哪些）；那张表叫物体表（object table）。下面写「实例名单」的地方都读成物体表。
- **叫 object，不叫 instance**（统筹的回答，user 倾向 object）：instance 在别家说的是「把一份共用的东西摆了一次」，在我们这里那是部件（part）的角色；人看到的、点到的那个东西叫 object 最普通，Blender 也这么叫。
- **物体不另铸 GUID**（统筹的回答，等 user 点头）：
  - 有 GUID 的是**部件**（摆了一次）。一样东西只被摆了一次时，它里面的一个部件在世界里就只出现一次，这个部件的 GUID 就是这个物体的身份，已经有了。
  - 只有套着摆时（部件所在的那样东西被摆了好几次），同一个部件在世界里出现好几次，光它的 GUID 分不清是哪一次，要加上「从哪条路下来的」。所以物体的身份 = 从根下来的那一串部件的 GUID。每一段都是铸出来就不变的，不靠序号，别处增删也不变。
  - 另铸一个就得把「哪条路 → 哪个编号」存在某处，等于把每一次出现都存成一条，文件里存的就从设计变成了世界的状态。USD 的文档写明：实例下面的东西不能按实例单独改，要改就把这个实例拆出来变成真的（我们对应的是 `part.makeUnique`）。
  - 别的东西要指着某一个物体（以后的约束、相机的目标），存这条路。算出来的数据里要一个短的钥匙，可以从路算一个，不存、不叫 GUID。
- **更正第二稿第二节第 3 条**：表里不是「只列带几何的」，是**这个根下面所有的 object，只当容器的也在**。理由（统筹）：问一个容器在世界的哪（把一组东西一起拖、进到它里面编辑时都要问）和问一个带几何的，应该是同一句问法走同一条路，不该一种查表、一种现走；别家算好的场景里也是所有的东西都有算好的世界位置，渲染器只取带几何的。渲染和拾取读的是其中带几何的那些。和第一稿在表的形状上是一样的；不一样的是概念分清了（物体 = 路；表 = 一个根下面所有物体算好的样子）、身份用路、每样东西一份的活留在每样东西上。
- **套着摆很多层**：照实展开，每个 object 一行。量大到撑不住时，改成每样东西自己的那一段只存一次、表里套着引（USD 的做法），那是大场景的事。

## 一¾、user 1.765：object 和 instance 是两个概念（**现在以这一节为准；A、B、C 三处 user 1.766 定了；user 1.768 定了 object 这个词不留——下面表里 object 那一行读成「路」；单子 = 施工单「第五十三刀：instance 的表」**）

> user 1.765：「好，object instance children parent。object和instance是两个概念。实例化之后有guid但是不保证每次被offload之后重新实例化的一样，然后用ecs。这样设计合理吗」「还是gta和星际公民的大场景串流加载的想象」

**统筹的读法（已报给 user，等他对）**

| 词 | 是什么 | 身份 | 能不能存 |
|---|---|---|---|
| object | 设计里的那个东西：根自己，或者某个部件在某一条路上的那一次 | 从根下来的那一串部件的 GUID | 能：文件、命令的参数、撤销历史、选区都只认它 |
| instance | 一个 object 载进内存之后的那一份，表里的一行 | 运行时的编号；卸掉再载进来可以不一样 | 不能 |
| parent、children | instance 之间的上下级 | | |

- 那张表 = instance 的表，照 ECS 的排法：一个 instance 一行，数据按列放（世界位置、藏、锁、层、是哪样形状、parent、它是哪个部件）。
- 一行不存整条路，只存 parent 和「我是哪个部件」；要 object 的身份就顺着 parent 往上串。
- **表里只有实例化了的**，不承诺「这个根下面所有的」。今天全部都载着，两者一样多。这一条取代第一½节「表里是所有的 object」和「套着摆很多层照实展开」那两条：照实展开撑不住的问题，答案是没走近的不实例化。
- 命令只改设计（定义和部件），不碰 instance；instance 整张表是算出来的数据。

**统筹的回答：合理。** 把第二稿揉在一起的两样（地址；载进来的那一份）分开了。

**三处等 user 定**

- **A. 会变的编号不叫 GUID。** 家规里 GUID = 铸出来不变、能写进文件。统筹建议照 ECS 的做法：一个下标加一个代数，卸掉之后旧编号一查就知道死了，不会悄悄指到后来占了同一格的另一个 instance 上。名字归 user（统筹建议叫 instance 的 `id`；Unity 的原名是 entity）。
- **B. 硬规矩**：instance 的编号不许进文件、命令的参数、撤销历史、选区。点中的结果拿到的是 instance，当场换成 object 再往下传。会红的检查：公共的随机乱走里随时把这张表整个丢掉重建、编号全换，之后一切照旧。和「从头重建」对照时按 object 对，不按编号对。
- **C.「用 ECS」的范围**：统筹读成取它的排法（行、列、谁要挂自己的数据就加一列、层次是 parent 这一列），不另引调度器和查询语言；每一列谁算、什么时候重算归「算出来的数据的名单」。

**查实的（2026-11-26 21:15 查的；出处在第六节后面补的那几条）**

- Unity 的 ECS：实体的编号 = 下标加版本，版本「用来判断这个编号还指不指着一个活着的实体」；文档写明连它的 EntityGuid 也「不足以跨会话保持」。
- Unreal 的大世界：一层套一层的关卡实例，运行时的编号是「它自己的 GUID 和所有上级的 GUID 一起算出来的哈希」；容器的编号由「上级容器的编号加下一级的 GUID」造出来。也就是能存的身份 = 一串 GUID。
- 下标加代数：销毁时代数加一，旧编号对不上就判死，查一次是固定的时间；没有代数时，占了同一格的新东西会被旧编号悄悄读到。
- 星际公民：没人靠近的东西冻起来存进数据库，靠近了再从数据库恢复；每个东西的状态在一张图数据库里。**编号怎么给的没查到。**
- GTA 的脚本句柄：没查，不当依据。

**user 1.766 定了**：「会变的编号别叫 GUID可以，按照ecs，可以就是instance id，不进文件可以 ecs的态度可以」→ A：不叫 GUID，照 ECS（下标加代数），名字 = instance id。B：不进文件（命令的参数、撤销历史、选区同一条是统筹的读法）。C：ECS 只取排法。

**user 1.767 问**：「那么object是什么，和definition是否重复了」。**统筹的回答（等 user 定）**：

- 不和 definition 重复：definition 是一样东西，只有一份；世界里的那一个有很多个。
- 但 object 没有自己的数据。是什么问 definition；摆在上一级的哪问 part；在世界的哪问 instance。它只剩「指着哪一个」，也就是一串部件的 GUID，代码里已经叫路。
- 别家的 object（Blender 的 Object、Unity 的 GameObject、Unreal 的 Actor）对应的是我们的 part（凭记忆，没现查）。
- **统筹建议**：系统里的名词只留 definition、part、instance；地址叫路；「物体」留给界面上对人说（人点到的那一个 = 一个 instance）。理由：object 成了正式的名词，就会有人往它上面加数据，每一次出现都得存一条。
- 这一条定之前，上面那张表里 object 那一行、和两句问法叫什么，都先不当定了的；物体表的单子不写。

**user 1.768 定了**：「嗯你理解对了，object是这里该有一个，但是可能没加载，instance是内存里的物化的东西。所以object是一个概念，或者只是ecs的逻辑就是一个路径身份，只有instance，大概这样？」「那么object不留吧」；1.769：「如果需要一大堆抽象的justification就说明这个概念比较可疑」。→ 系统里的名词 = definition、part、instance；地址 = 路。11-24 定过部件所在的定义叫 owner、不叫 parent；现在的 parent、children 是 instance 之间的，两样不冲突。

**user 1.770**：「关键是游戏引擎场景里面就只有instance 因为可能车一开，轮子一掉，就脱离definition的定义了」「那么应该叫instanced object」。→ 名字 = instanced object（说短了 = instance；编号照 1.766 叫 instance id）。统筹的读法：它是场景里真的东西，实例化之后可以脱离 definition，所以 parent 是这一行自己的列、一行可以没有 part；今天编辑器里每一行都还跟着设计、整张表能从设计重走出来，是今天的事实，不是表的定义。脱离之后的东西没有路，它的身份怎么存，这一稿没有设计。

**两层的词（user 11-26 1.771：「definition part owner」「instancedobject parent children」）**：设计那一层 = definition、part、owner；场景那一层 = instanced object（类型名 `InstancedObject`）、parent、children。owner 和 parent 分属两层，不混用。

## 二、我们照着做成什么样（第二稿原文；和第一½、一¾节不一样的地方以那两节为准）

**1. 物体 = 一条路，是虚的，不存。**

- 身份就是从根下来的那一串部件编号（选区现在就是这么存的）。对应 USD 的虚的那一种、SketchUp 的那条路。
- 在「定义和部件」那一层给它一个正式的入口，两句：给一个根和一条路，答它摆的是哪样东西、在世界的哪、藏没藏、锁没锁、在哪个层；一个物体下面有哪些孩子。
- 现在散在各处的「自己走一遍、自己比两条路一样不一样」都换成问它。

**2. 每样东西一份的，留在每样东西上。**

- 已经有的：切好的网格、显示用的几何、能吸的几何。都是照戳留着、只算一次。这就是「对原型只做一次」。
- 这一刀不加新的。

**3. 一份「实例名单」，一个根一份。**

- 只列**带几何的、摆出来的**那些。每一条：它的路、是哪样形状、世界位置、藏、锁、层。只当容器的物体不占行。
- 渲染和拾取、吸附读**同一份**。渲染按形状分组取位置；拾取、吸附取整份。现在引擎留一份、吸附留一份，合成这一份。
- **看不看得见只算一处**：一个函数，名单加「哪些层的眼睛开着」，答每一条画不画。
- **身份用路，不用「这份形状的第几个」。** 点中的结果、选中的标记都认路。
- 只补变了的：一个部件的位置变了，它下面的那些条原地改；部件增删了，换掉那一段。
- 进名单，乱走时和「从根整个重走一遍」自动对照。

**4. 套着摆很多层时**，名单里照实列到每一个带几何的实例。这是工业界渲染和拾取的基线（Blender 交给渲染器的那张单、光线追踪顶上那个结构都是每个实例一条）。量大到撑不住时用分区或者名单套名单，那是大场景的事。

## 三、和撤回的第一稿差在哪

| | 第一稿 | 这一稿 |
|---|---|---|
| 物体住在哪 | 表里的一行 | 不存，是一条路；要它的位置就问一句 |
| 表里有什么 | 每一个物体，连只当容器的 | 只有带几何的实例 |
| 身份 | 第几行 | 路 |
| 每样东西一份的活 | 没提 | 明说留在每样东西上，只做一次 |

## 四、放在哪、换掉什么

- 物体的那两句问法、实例名单：放在元婴里「定义和部件」那一层。名单是一张新的算出来的表，要 user 批。
- 换掉：吸附自己留的那一整份；引擎那边靠「第几个」认物体的地方；显示从根走全部的两处；拉出工具和别处自己顺着路走的地方。

## 五、分刀

- **第一刀（估 45 分钟）**：物体的两句问法；实例名单加只补变了的加对照；看不看得见的那个函数；吸附、拉出工具改成读它。
- **第二刀（估 35 分钟）**：显示那一层和引擎改成读实例名单，身份换成路；显示那一层不再自己走。

## 六、出处

- OpenUSD 文档 Scenegraph Instancing：https://openusd.org/dev/api/_usd__page__scenegraph_instancing.html
- OpenUSD 文档 HdFlatteningSceneIndex：https://openusd.org/dev/api/class_hd_flattening_scene_index.html
- Blender 开发文档 Instances（两套实例、交给渲染器的摊平的单）：https://developer.blender.org/docs/features/objects/instances/ （这一页直接取不到，用的是搜索结果里的摘要）
- 光线追踪两级结构、九百万实例的例子：Intel 的文章 https://community.intel.com/t5/Blogs/Tech-Innovation/Client/Path-Tracing-Massive-Dynamic-Geometry-in-Jungle-Ruins/post/1691062 ；Arm 的说明 https://learn.arm.com/learning-paths/mobile-graphics-and-gaming/best-practices-for-hwrt-lumen-performance/2-acceleration-structure/
- SketchUp 论坛（一条路的位置怎么算、编辑时接上现在这一层的路）：https://forums.sketchup.com/t/retrieving-global-position-of-face-or-edge-in-nested-components-groups/293586
- Unreal 文档（实例数据带不变的编号）：https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FISMCInstanceDataSceneProxy
- Unity Entities 文档 Entity.Version：https://docs.unity3d.com/Packages/com.unity.entities@1.0/api/Unity.Entities.Entity.Version.html ；EntityGuid：https://docs.unity3d.com/Packages/com.unity.entities@1.3/api/Unity.Entities.EntityGuid.html
- Unreal 文档 FLevelInstanceID：https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FLevelInstanceID ；FActorContainerID：https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FActorContainerID
- 下标加代数（讲这个做法的一页）：https://root-11.github.io/intro-book-python/trunk/10_stable_ids_and_generations.html
- 星际公民的串流：https://starcitizen.tools/Object_Container_Streaming ；开发者问答 https://api.star-citizen.wiki/comm-links/18397
