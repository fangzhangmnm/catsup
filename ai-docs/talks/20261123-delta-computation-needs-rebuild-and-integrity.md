# 讨论日记：只照差来补的东西，天生要配「从头重建」，检查它对不对也不便宜（2026-11-23 中午）

> created 2026-11-23 by Claude Fable 5.2（Catsup统筹）· 状态：**user 的观察，没有立成规矩**；统筹补的几点都标着，是统筹的看法
> 背景：第十四刀（工件发布时直接交「引用的差」，依赖图、部件图只照差加减）刚发给小弟。统筹在比较两种做法时写了一句「算出来的表从此全靠底层的账对；差是一路加减的，错了不会自己好」。

## user 原话（11-23 中午，总账 1.531）

> 「算出来的表从此全靠底层的账对。 账错一处，差就错一条。差是一路加减的，错了不会自己好，一直错到从头重算。底层这一块正是昨晚出毛病的地方。 其实问题在于我们现在直接跳到了3.0就是做差量计算。其实一开始说内存只是干平方，没想到逼出了这个，只能硬着头皮做吧。只是差量计算就会需要一个重建的情况，但是检查integrity也不便宜。
> 这个是一个比较高层次的meta很大的架构设计观察」

（前半是引统筹的话。「干平方」统筹没读出来，按「起因只是内存那件小事」读的，没和 user 对过。）

## user 说的（照原话拆）

1. 现在是直接跳到了 3.0：做差量计算。
2. 起因只是内存，没想到逼出了这个。只能硬着头皮做。
3. 差量计算就会需要一个重建的情况。
4. 检查 integrity 也不便宜。
5. 这是一个高层次的、meta 很大的架构设计观察。

## 接着早上的那一条（总账 1.491、2.5xx）

user 早上问过「衍生数据是不是比较像 V3.0 的特征」，统筹答的是分三档：现算现扔；留着、脏了整份重算；留着、只补变了的。第三档才是 3.0 的特征。这一刀就是把「谁指着谁」「谁摆着谁」从第二档半（留着一份旧记录、每次把碰过的重读来比）推到了第三档。

## 统筹的看法（没定）

1. **跳过去的那一档是什么**：以「一样东西」为单位，它被写过就把它那一行整个从真相重算。不要差，不要旧值，每碰一次自己纠正。代价随那样东西自己的大小——十万个部件住在一样东西里，挪一个就要重数十万项。所以它够不到大的量级，这是跳过它的理由。
2. **重建不是另一种情况，它就是这张表的定义。** 表 = 从真相从头算出来的结果；照差来补只是得到同一个结果的快办法。所以每张这样的表天生有两条路（从头算、照差补），测试守的是「两条路结果一样」。硬表面内核的结算机就是这么守的（局部的结果等于全局的结果，有一台全局的对照机）。
3. **全量的检查和从头重建一样贵**，所以不单做「检查」这个动作，只有三种便宜的或者值得的：
   - 只查这一次碰过的地方（随改动的大小）；
   - 干脆从头算一遍换掉（出了错的时候；打开文件的时候）；
   - 改数据之前从头数（找孤儿、整批改指已经是这样）。
4. **错了最多错到哪**：这些表不进文件，每次打开都是从头算的，所以错不过一次打开；会改数据的动作又都从头数。剩下的是这一次打开期间面板上的数和规矩的判断可能不对。
5. 现在这几样东西散在各处（两张图各自的重建、规矩的「从头查」、找孤儿、随机走的对拍）。要不要说成一条规矩，归 user。

## 工业界怎么做（user 同一个中午：「可以看一下工业界是怎么做的」「直接做v3.0差量计算没关系的」；总账 1.532、1.533）

> Claude Fable 5.2（Catsup统筹），2026-11-23 中午。查了六处（来源在最后）。标了「没查」的是照我知道的写的。
> 看三件事：差由谁算；重建的路怎么留；检查对不对怎么省。

### 一、差由谁算

**数据库：由引擎算，用的人不写比对。**
PostgreSQL 的增量物化视图（pg_ivm）：一条语句改完表，引擎把这条语句「删掉的行」和「新加的行」交出来，视图在同一个事务里照这两份更新。不照差补的那条路是 `REFRESH MATERIALIZED VIEW`，整个重算。

这和你定的一样：差由下面一层算。「删掉的行、新加的行」就是我们说的「这一处从什么变成了什么」。

**专门做增量计算的那一套（DBSP、Differential Dataflow）：差的形状就是「加一次、减一次」。**
数据一律写成「每样东西带一个正负次数」的集合。加一行是 +1，删一行是 −1。每个查询都能机械地变成「吃差、吐差」的版本。

我们的「椅子减一次、桌子加一次」是同一个形状。

**Blender：每一处手写，靠打开文件时重算兜底。**
查到的：打开文件时把每个数据块的「用户数」从头重算一遍；2020 年把读文件代码里零散的逐个加减，换成了「连完之后统一重算一次」；bug 库里有一串「用户数不对，存盘重开就好了」的报告。
没查的：平时这个数是在每一处赋值的地方各自加一减一的。

这就是你说的「上面每个手写」的下场：一串 bug，靠重开文件自己好。

### 二、重建的路怎么留

- **数据库**：增量和全量并存。视图有整个重算，索引有 `REINDEX`。全量那条路是定义，增量是快办法。
- **USD（皮克斯的场景格式）**：通知分两种。「信息变了」= 某个属性的值变了，只更新那一处。「重同步」= 这样东西被加、删、改名，或者它的组成变了：它整棵子树的缓存作废重建。
  这和这一刀部件图的切法一样：某一项摆的是谁变了，照差补；整张清单被换，把那个主人重数一遍。
- **Blender**：打开文件就是重建。
- （没查）Excel 有「全部重算」和「重建依赖关系再全部重算」两个键；Unity 有「全部重新导入」。重建的路是直接摆给人用的。

### 三、检查对不对怎么省

- **PostgreSQL 的 amcheck**（专门查索引对不对的工具）：轻的一种只查索引自己的结构。重的一种要核对表里每一行都在索引里，会挡住写，不建议在生产库上跑。文档还说：查出不对要找根因，重建不一定治本。
  全量检查在工业界也是贵的、手动的、不常跑的。
- **Unity 的 ECS：干脆不算精确的差。** 每一块数据带一个版本号。有人以「要写」的身份碰过这一块，号就加一，哪怕值没变。听的人比版本号，变了就把整块重算。会多算，不会漏。
  这是中间那一档：不照差补，按块作废。它拿「多算」换掉了「差错了不会自己好」。
- （没查）Unreal 的派生数据缓存、Unity 的资源导入：拿「输入的哈希」当钥匙。输入变了钥匙就变，旧结果自然用不到，没有「作废」这回事。

### 对我们的意思

1. **你定的两件和工业界一致**：差由下面一层算（数据库引擎的做法）；差是加一次减一次（DBSP 的形状）。
2. **「整张换了就重数，单处变了照差补」** 是 USD 的做法。
3. **兜底靠「打开时从头算」** 是 Blender 的做法。我们这些表不进文件，本来就是每次打开从头算。
4. **全量检查，大家都当成贵的、手动的。** 常驻的防线是测试里对拍：照差补出来的结果，等于从头算的结果。
5. **一处别家有、我们没有的**：Unity 那种按块的版本号。便宜，不会漏，只会多算。以后哪张表的差难算对，可以退到这一档，不必硬做差。

### 来源

- [pg_ivm（PostgreSQL 增量物化视图扩展）](https://github.com/sraoss/pg_ivm)
- [PostgreSQL wiki: Incremental View Maintenance](https://wiki.postgresql.org/wiki/Incremental_View_Maintenance)
- [DBSP: Automatic Incremental View Maintenance for Rich Query Languages](https://arxiv.org/abs/2203.16684)（「照差补的结果等于整个重算」是这篇论文的主张；那一句原文我没取到）
- [OpenUSD: UsdNotice::ObjectsChanged](https://openusd.org/dev/api/class_usd_notice_1_1_objects_changed.html)
- [Blender #73630: Remove ID refcounting handling from readfile.c](https://projects.blender.org/blender/blender/issues/73630)、[#59930 Incorrect number of users](https://developer.blender.org/T59930)、[#66290](https://developer.blender.org/T66290)
- [PostgreSQL 文档: amcheck](https://www.postgresql.org/docs/18/amcheck.html)
- [Unity Entities: Version numbers](https://docs.unity3d.com/Packages/com.unity.entities@1.2/manual/systems-version-numbers.html)、[ArchetypeChunk.DidChange](https://docs.unity3d.com/Packages/com.unity.entities@1.2/api/Unity.Entities.ArchetypeChunk.DidChange.html)

## user 又说了一句（11-23 下午，第十四刀做完、统筹问下一刀怎么排之后；总账 1.534）

> 「不是这一刀，而是说我们这次长跑为什么跑得那么累？是因为实际上差值应该是三点零，二点零是一个比较好的撤销框架。但反正我们把这个东西给逼出来了也没事，好好的做。」

- user 说的：这次长跑累，是因为差值（照差来补）其实应该是 3.0 的事；2.0 是一个比较好的撤销框架。逼出来了也没事，好好做。
- 统筹对得上的事实（读账数的）：撤销框架自己（`lib/undo`）从第七、八刀之后一直是稳的、绿的；这两天出的毛病和三次改设计都在「撤销框架之上、照差来补」这一条线上——第十刀的摆放索引、第十二刀的减出负数、第 90 条倒回去多通知一下、第十三刀的两个起点和预演的帧、第十四刀的变慢。

## 带不带「原来的值」：别家怎么做（user 11-23 下午：「我觉得是每个人记自己的？就是乙？你想一下通知的情况，或者和工业软件对标一下」「你看一下别人是怎么做的？」；总账 1.544）

> 查了六处（来源在这一节最后）。Unreal 那一条搜到的不全，标了「照统筹知道的」。

**四种做法**

1. **只说「谁、哪一类变了」，不带内容；听的人各自重算自己的那一份。** 做编辑器和引擎的几家都是这样。
   - Blender：每次更新之后，对每样数据给三个真假——位置变了、几何变了、着色变了。没有原来的值。
   - Unity 编辑器：事件只有种类（结构变了、属性变了、整棵被毁了……）加上那样东西的号。被毁的东西到事件发出时已经找不到了。
   - Unreal（照统筹知道的；搜到的只确认了「改完之后叫、带一个改动种类」）：属性改完叫一声，带的是哪条属性、哪一种改动；另有一声「要改了」在改之前叫。
2. **删之前先说一声。** Qt 的表格模型：删行有两声——「要删了」和「删完了」。第一声时那几行还在，要内容的人自己去读。Qt 自己的代理模型就靠第一声。
3. **带原来的值，但要听的人开口要。**
   - 浏览器的 MutationObserver：不特地打开那个选项，「原来的值」就是空的。
   - PostgreSQL 的逻辑复制：默认只带旧行的主键；设成 FULL 才带整行旧值，代价是每次更新的日志大约翻倍。
4. **一律带前后。** 数据库的触发器、增量物化视图（上一节查过）。

**同一个软件里两种都有：USD**（后补查的）

- 最底下管数据的那一层（Sdf）：改动清单里每个字段带一对（原来的值，现在的值）。
- 往上给场景那一层的听的人（上一节查过的 ObjectsChanged）：只有路，分「信息变了」和「重同步」，不带值。
- 就是说：原来的值只走到紧挨着数据的那一层，再往上只说「哪里、哪一类」。

**对我们的意思**

- user 倾向的乙（每个人记自己的）= 第 1 种，是做编辑器和引擎那几家的做法。
- 核了代码：依赖图本来就记着每样东西「指着谁、各几次」和反过来的「被谁指着」，部件图也按主人记着一行。乙要的「自己那一行」已经在了，不用另存。
- 乙不会让数据存很多份：每个人记的是自己算出来的那张表（本来就要有；十万个部件只摆十种形状时，依赖图就十来行），不是原数据的副本。重数的时候读的是真相。存很多份的是第十三刀那种——为了比出差，自己另留一份「每个部件原来摆的是谁」。
- 带内容的滑坡 user 说得对：写带了，删也得带，换也得带，最后就是甲那一整套。别家的答案是不带；真有人要被删掉的东西的内容，用第 2 种「删之前先说一声」。我们现在没有人要（两张图自己那一行就够），不加；记着这是以后的门。
- 撤销（user：「关键是undo的情况」）：乙下面撤销就是又一次发布——说「这些东西有结构的写」，听的人把那一行重数，结果一定对。要信的只有两样：撤销时「哪些地方被写了」报全了；「纯数值」的记号没有把结构的写说成数值的。统筹看了代码：记号是每一下写的时候当场判的（换下来的值和换上去的值都是纯数值才算），并的时候只许从「是」变「不是」；撤销、重做报的是落定时记下的那一份，数值的写反过来还是数值的写，结构的反过来还是结构的。

**来源**

- [Blender API: DepsgraphUpdate](https://docs.blender.org/api/current/bpy.types.DepsgraphUpdate.html)、[Application Handlers](https://docs.blender.org/api/current/bpy.app.handlers.html)
- [Unity: ObjectChangeKind](https://docs.unity3d.com/ScriptReference/ObjectChangeKind.html)
- [Unreal: FPropertyChangedEvent](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/CoreUObject/FPropertyChangedEvent)
- [Qt: QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)、[QTBUG-39279](https://bugreports.qt-project.org/browse/QTBUG-39279)、[KDE D11613](https://phabricator.kde.org/D11613)
- [OpenUSD: SdfChangeList::Entry](https://openusd.org/dev/api/struct_sdf_change_list_1_1_entry.html)、[changeList.h](https://openusd.org/dev/api/change_list_8h_source.html)
- [MDN: MutationRecord.oldValue](https://developer.mozilla.org/en-US/docs/Web/API/MutationRecord/oldValue)
- [PostgreSQL 逻辑复制的消息格式](https://www.postgresql.org/docs/17/protocol-logicalrep-message-formats.html)、[Xata: REPLICA IDENTITY FULL 的代价](https://xata.io/blog/replica-identity-full-performance)

## 十万个部件是照毛病用的；哪些东西在循环点名；成熟的做法（user 11-23 14:2x，总账 1.546）

**user 的话（要点；逐字在总账）**

- 十万个部件住在一样东西里，生产里不会出现，是为了看出算法里的问题。它的优先级低于架构健康，不能为了它的性能打很多洞（房子要抗十级地震，但首先得能住人）。
- 「随着文件大小涨」指总的对象数；单个对象的孩子数线性，有些躲不掉。
- 要常数只有 attribute，在 JSON 上追常数等于做了两个东西。JSON 慢但灵活好改，别太差，不要反反复复地数。
- 「我们现在做的基建实际上就是一个数据库」，看成熟的做法。

**统筹读代码列的：拖动一帧谁把十万项挨个过了一遍**（十万个部件住在一样东西里、挪一个；毫秒是小弟分段量的）

| 谁 | 过的是什么 | 毫秒 | 为什么 |
|---|---|---|---|
| 挪部件的命令 | 整张部件清单两遍：查每一项认不认得出；自己编一张身份 → 部件的对照表，顺便查重号 | 约 22 | 只为找到要改的那一个 |
| 底层算差 | 整张旧清单编一遍索引 | 约 18 | 把旧的每一项和新的对上 |
| 显示 | 走主人的整张清单，同一种形状的位置整张重拿 | 约 11 | 引擎的接口是「这种形状的位置表整张重拿」 |

加、删一个部件另外多：底层的身份 → 位置对照表整张重编；「不许重号」的规矩落定时过一遍；不带原来的值时两张图各重数一遍。

**根子**：「在一张清单里按身份找到一项」没有主人，三层各编一张对照表、用完就扔。数据库里索引只归存储引擎。

**成熟的做法（查了四处）**

- PostgreSQL 的 JSON 文档：建议每份文档是一个不能再分开改的原子，大小可控。
- MongoDB：不封顶的数组放进一份文档是反模式（一份文档上限 16 MB），多了拆到另一个集合。
- USD 的点实例（PointInstancer）：位置、朝向、用哪个原型各一个数组，「几十万个重复很紧凑」。
- Unreal 的实例化网格组件：每个 Actor 有固定的花销，很多个同样的网格并成一个组件，位置是一个数组。

**来源**

- [PostgreSQL: JSON Types](https://www.postgresql.org/docs/current/datatype-json.html)
- [MongoDB: Avoid Unbounded Arrays](https://www.mongodb.com/docs/manual/data-modeling/design-antipatterns/unbounded-arrays/)
- [NVIDIA Learn OpenUSD: Introduction to Point Instancing](https://docs.nvidia.com/learn-openusd/latest/asset-modularity-instancing/authoring-point-instancing/point-instancing-intro.html)、[OpenUSD: UsdGeomPointInstancer](https://openusd.org/dev/api/class_usd_geom_point_instancer.html)
- [Unreal Engine: Instanced Static Mesh Component](https://dev.epicgames.com/documentation/unreal-engine/instanced-static-mesh-component-in-unreal-engine)

## 造一张真的 dict：放哪、别家怎么放、有没有现成的库（user 11-23 14:4x，总账 1.548）

**user**：「你是不是一直在逃避造dict？有了 dict 就没那么多问题了。」问 dict 放在每个物件上、每个物件的每一层、还是总的一张；要不要数据结构的辅助库；有没有成熟的工业方案和库。

**现状（统筹读代码）**：没有一张真正的 dict，有三张临时的——底层容器的（清单进出一项就整张扔掉重编）、命令每次自己编的、算差再编的。

**别家怎么放**

| 谁 | 孩子怎么存 | 先后怎么存 | 对照表归谁 |
|---|---|---|---|
| USD 的数据层 | 一张按路径为键的表（路径 = 父亲的路径 + 孩子的名字） | 每个父亲一个有序的孩子名字清单（`primChildren`） | 数据层 |
| Figma | 每个对象按身份存；父亲写在孩子身上 | 每个孩子带一个表示次序的分数 | 存储那一层 |
| Redux Toolkit（entity adapter） | `entities`：身份 → 那一项 | `ids`：身份的数组 | 库 |
| MobX-State-Tree | 活的树 | 数组 | 库：全树一张身份的对照表 |
| TinyBase | 表、行按身份 | — | 库：索引、关系都是它维护 |
| Blender | 每种数据一条链表 | 链表的先后 | 后来才补了名字对照表：复制一万个方块 8.7 秒 → 1.9 秒 |

共同点：孩子按身份存取；对照表归存储那一层，跟着数据一起维护，上面不自己编。

**统筹的看法（归 user 定）**：每一层一张，归底层容器；真相还是数组（user 1.306 定过先后用数组存）；对照表记「身份 → 那一项」，容器在插、删、整张换时跟着改，不扔；读的面加「找一项」。

**来源**

- [OpenUSD: SdfAbstractData](https://openusd.org/dev/api/class_sdf_abstract_data.html)、[data.h](https://openusd.org/dev/api/data_8h_source.html)
- [How Figma's multiplayer technology works](https://madebyevan.com/figma/how-figmas-multiplayer-technology-works/)、[Realtime editing of ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/)
- [Redux: Normalizing State Shape](https://redux.js.org/usage/structuring-reducers/normalizing-state-shape)、[Redux Toolkit: createEntityAdapter](https://redux-toolkit.js.org/api/createEntityAdapter)
- [MobX-State-Tree: Identifiers and references](https://mobx-state-tree.js.org/concepts/references)
- [Yjs](https://github.com/yjs/yjs)
- [TinyBase](https://tinybase.org/)
- [Blender: Speedup ID unique name assignment（7f8d05131a）](https://developer.blender.org/rB7f8d05131a)

## 状态

- user：观察，认了要硬着头皮做；同一个中午又说「直接做v3.0差量计算没关系的」。没有立规矩。
- 统筹没加进第十四刀的那道防线（开发检查开着时，每次发布之后把碰过的东西从头数一遍来对）记在欠账页，归 user 定。
