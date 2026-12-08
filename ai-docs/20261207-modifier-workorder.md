# 修改器工单

> created 2026-12-07 by Claude Fable 5.2 · as-of 三维本地 main（v0.20.21）
> user 2026-12-07：「先排工单吧，有自己的一个独立的列表」「你负责设计路线图，我会让其他的agent执行」「目的是把镜像快点上线」。
> 修改器这一摊各件的先后和状态以这一页为准；上岸表第 25–27 件留着当出处。
> 带引号的是 user 的原话；标【AI 提的】的 user 没逐条批，施工的人照着走，开始碰到时报一次，不逐个细节问。
> 设计的来历（七轮讨论，每轮的原话）= `ai-docs/talks/20261206-modifier-design.md`。以前的考古 = `ai-docs/talks/20261123-modifier-two-layers.md`（两层）、`ai-docs/20261123-mirror-data-needs.md`（镜像要什么数据）、`ai-docs/20261130-blender-modifier-and-geometry-nodes-architecture.md`（Blender 的做法）、`ai-docs/20261114-symmetry-discussion-summary.md`（11-14 对称那一天定的）。

## 〇、开工之前

- **升小号：做了。** user 2026-12-07：「catsup 修改器纪元 bump minor 然后开worktree做 做好合」；问了要不要先推正式版，user：「不用，往下做」。v0.20.21 → v0.21.0。下面是原来的提醒。user 12-06：「开始进入施工之前提醒我不要忘了bump minor」。修改器纪元的第一个改程序的提交之前升小号；升之前照家规问 user 一句：现在的开发版要不要先推正式版。两件都要 user 说话，施工的人不自己做。
- 在主仓 main 还是 worktree 做，user 每次定；user 没说 = main。同一时间有别的会话在 main 上提交：提交只点名自己改的文件。
- 第 1 刀牵到的文件（第四节列着）开工前看一眼有没有别的会话正在改。

## 一、要做成什么

给一个定义挂一串修改器。存着的 attribute 照这一串算出别人看到的 attribute；显示、吸附、拾取、以后的画画读算出来的；命令改的永远是存着的。这一期两个修改器：mirror 和细分（user 12-06：「现在只需要mirror和subdiv。subdiv我估计会很少用，只是用来和mirror并排帮助你看出形状的」）。

做完之后的用法：只建左半边，右半边跟着出来；开细分看光滑的形状，编辑的还是粗的那一份；右半边点得中、选得中、吸得到，在右半边上也能动手。

## 二、定了的（user 的话）

1. **原理**：「吃进去图元吐出来图元」。11-23：「你存的 attribute 和别人看到的 attribute 不一样，然后这中间是一个纯函数」。
2. **数据**：「如果property是一个dict的话，那么修改器里面放的就是一个list of dicts. 对顺序敏感，可以重复」。
3. **只有一半是真的**（11-23：「内存里两半都是真的 这个也sunset了，一半是真的好做」）。
4. **名字**：新的那一样派生数据叫 **derived attributes**（12-07：「叫 derived attributes，简单一点」）。
5. **登记**：修改器的函数不写死在派生数据的目录里。派生数据这一侧「哪种几何类型用哪份做法」写死的那一处，「会在修改器纪元的一开始进行整改」。
6. **中心化的修改器系统加一个基类**（12-07：「登记设计一个中心化的修改器系统啊，然后不同的修改器基于这个，建议我们有一个基类。修改器都实现这个。基类要够抽象，够窄」）。
7. **作用域**：「关键是修改器的作用域是attributes还是parts，后者有hierarchy复杂性」「你需要报告是哪种，也有图标展示。现在先做第一种，以后可以升级成第二种。顺便说吐instance的就是第二期。先做第一期」。
8. **能点的那一份**用 Blender 的 cage 那种做法（「cage确实比较适合我的偏好」）；基类不认识 cage（12-07：「为什么基类要认识cage，think critically」）。
9. **绑骨在这一串里占一步**（「应该没问题」）；绑骨、骨骼动画、表情不是修改器照旧（11-14）。以后要有绑着骨的时候编辑：「现在先确定我们的架构支持，就是对称，细分，动画全开」。
10. **跨过中线的动作**：「和blender先对齐，但是有些不理想的也可以优化，但是关键问题是，当时spiral就是改这个的时候，所以我们希望算法和数据结构能分开」。
11. **instance 图元表**够格（普通的图元表，种类和列开放，真相里能放，修改器吐出来也是它；`parts` 不动）。归第二期。「我强调了几百遍图元表必须要有自定义列」。
12. 11-14 对称那一天定的、和做法无关的照旧成立：镜像面是物体自己坐标架的坐标面；人不用记哪一半是真的，两边都能编辑；在中线上 = 恰好为零，不要容差；中线焊上、不留硬边缝；人自己画在中线上的是硬线，程序造出来的中线不算线；不把笔的坐标换到另一半去（对齐、轴锁、网格都按真实世界算）；对称在细分之前；硬表面没有这个开关。
13. 画画和 UV（11-10）：画画只认最后显示出来的那套三角形；mirror 的两半共用同一块像素；细分时贴图区域照样一分四、不做平滑，笔贴在光滑的表面上；想左右画得不一样先应用 mirror 再分开两半。
14. 一千只 Miku、矮人论文（每个实例的 animator controller 在不同的 state）、smart component 是思想实验，拿来量结构，不是这一期要做的东西（「不要当成硬标准……都是思想实验」）。parts 的 override 制度「也许……可以好好想一下」，没定，不在这一期。

## 三、设计（【AI 提的】，第六节的接口是它的精确版）

### 3.1 数据怎么流

```
元婴（真相）
  定义的表（存着的那一半）   property：modifiers   以后：角色的姿势
        └───────────────┬───────────────┘
                        ▼
        derived attributes（一个定义一份）
           照清单一步一步算；没有步骤 = 原样递过去
           交两份表：「回得到存着的那一份」、最后那一份
           两份表的每一行带来历（存着的哪一行；回不到 = −1）
                        │
          ┌─────────────┴─────────────┐
          ▼                           ▼
   三角形的缓存                 三角形的缓存
  （回得到存着的那一份）         （最后那一份）
          │      │                    │
          ▼      └──线和点──┐         ▼ 三角形
      吸附对象              └──▶ 交给显示的三角形和线
          │                           │
          ▼                           ▼
   吸附的世界、屏幕索引        显示 → 渲染引擎
          │                    几何的外框、选中的标记
          ▼                    以后：画画的落点
   拾取、吸附引擎 → 工具
```

- **同一样派生数据**：整串在 derived attributes 里面一步一步算，每一步是一个函数，不是每一步各立一样派生数据。有步骤的定义每次整串从头算（照 Blender；12-02「物体这一级先照整批设计」）。
- **往下游交的行号一律是存着的行号**。现在吸附对象的 `row`、显示的 `face` / `edge` / `point`、`ElementRef.row` 本来就是存着的表的行号；derived attributes 把来历翻好再交，所以拾取、选、选中的标记、工具、命令不用改。新增的只有两点：同一个行号可能出现两次（存着的和镜出来的）；行号可能是 −1（回不到，点不中）。
- **两份表**用 derived attributes 自己的词定义，不用「编辑」「cage」这些读的人的词：
  - 最后那一份 = 清单走完的结果。
  - 回得到存着的那一份 = 从头数，每一步给的来历都是「行原样不动」或者「每一行照着一个」的最长那一段的结果。
  - 建模的工具（选点线面、吸附）读后一份——Blender 管这个选择叫 cage；显示的三角形、以后的画画读前一份；显示的线和点读后一份（粗笼子的线框）。
  - 两份一样时（没有「有新造的行」的步骤）只有一份三角形的缓存，和现在一样。没有任何步骤的定义原样递过去，「只挪点时只补碰到的面」的路照旧。
- 这会改掉现在的一条性质：现在三角形的缓存一份、显示和吸附共用，「画出来的 = 吸得到的 = 点得中的」。开了细分的定义从此画的是光滑的，点得中、吸得到的是粗的那一份。
- 键：一个定义一份。部件的覆盖里写 `modifiers` 不生效（和现在 `smooth_default` 一样）；要「这一份开、那一份不开」先做成唯一。键留成以后能加参数的样子（smart component 那个思想实验），这一期不做。

### 3.2 谁知道什么

| 谁 | 住哪 | 知道 | 不知道 |
|---|---|---|---|
| 元婴 | — | `modifiers` 是一个 property（真相，进文件、进撤销） | 它是什么意思。这一期元婴里不加任何东西 |
| derived attributes | `src/derived-data/derived-attributes/` | 「一步」的形状；照清单跑、合成来历、交两份表 | 修改器、`modifiers` 这个名字、cage、编辑、任何一种几何 |
| 修改器系统 | `src/systems/modifiers/` | `modifiers` 这个 property 的样子和号；登记册；命令；把 property 读成一步一步；照来历带列 | 显示、吸附、工具、谁读结果 |
| 一个修改器 | 修改器系统里一个文件 | 自己的五样声明和一个函数 | 元婴、撤销、命令、文件、别的修改器、它没点名的列 |
| 读几何的做法（三角形、吸附对象、显示） | 不搬，还在 `src/derived-data/*/from-mesh.ts` | 吃一份表，交自己的那一样 | 这份表是存着的还是算出来的 |

- 「元婴里有多深」：这一期是零。mirror 不摆出定义自己的部件没摆的 asset，部件图不变。以后有修改器能摆出别的定义时，摆不出圈的规矩把修改器设置里的引用算进去——读引用就够，元婴不跑修改器的函数（第二期之后的事）。
- 「回得到存着的那一份」读的人以外，没有任何模块需要知道 cage 这个词。

### 3.3 算法和数据结构分开

- **数据结构，定了就不动**：真相 = 存着的一半加 `modifiers`；derived attributes 交出来的形状 = 表加来历。
- **写这一条路完全不知道修改器**：命令只认存着的行号和存着的坐标。没有哪条命令里出现「如果开着对称」；老程序里「每条操作归哪一类」的表（`src/mesh/mirror-ops.ts`）、提交前改写指令的那一段不许回来。
- **算法只有两处，各是一个可以换的模块**：
  1. 每一步的函数（mirror 怎么镜、中线怎么焊；细分怎么分）。
  2. 「从回得到存着的那一份回到存着的」：工具把一次动手（点中了谁、落在哪、拖了多少）交给它，它交回存着的行号和存着的坐标（第 4 刀）。不装这个模块 = 另一半只能选不能跟手，一切照常；跨中线的一刀怎么算、以后怎么优化，只动这一个模块。
- 照 11-14「不把笔的坐标换到另一半去」：吸附、锁轴先在真实的位置上算完，翻回去的是结果，不是把光标翻过去。

### 3.4 `modifiers` 这个 property

```json
"modifiers": {
  "items": [
    { "guid": "…", "type": "mirror", "scope": "attributes", "enabled": true, "params": { "axis": "x" } },
    { "guid": "…", "type": "subdivision", "scope": "attributes", "enabled": true, "params": { "levels": 1 } }
  ]
}
```

- property 的值是字典，清单放 `items`（和 `parts` 同一个写法）。有先后；同一种可以放两个。
- 每个条目一个 `guid`（家规：文件里条目的身份用 GUID，不用序号；换先后之后命令还指得准）。
- `scope` 明写在条目里，不靠「没写就是 attributes」（家规硬规则 #9：以后同一种修改器升级到 parts，老文件里的条目意思不变）。
- 修改器自己的参数放 `params` 里，和系统的那几格（`guid`、`type`、`scope`、`enabled`）分开，不会撞名。每一格都明写，没有「没写 = 默认」。
- `modifiers` 是有定义的 property：定义（名字 → 号）写在修改器系统的文件里、名字常量旁边，随修改器系统的登记单交给文档的口。每种修改器的 `params` 的号归那一种修改器自己管，写在条目里（`_version`，内部的号用下划线）。
- 不认识的 `type`、号对不上的条目：带着、原样写回、这一步不算、说一句；别的条目照算。
- mirror 的参数只有 `axis`（定义自己坐标架的 x / y / z）。没有合并的距离（在中线上 = 恰好为零）。
- 细分的参数只有 `levels`。不设硬上限；面数会很大时照「慢的事先问」弹一句。

## 四、路线

user 2026-12-07：「目的是把镜像快点上线」。排法照这一句：先走到「镜像上开发版」最短的路；只有细分才用得着的东西（两份表、读的人分成两拨、来历带权重、和自由建模共用底座）不挡在镜像前面。

**第一期：作用域是 attributes 的。**

| 刀 | 是什么 | 做完看到什么 | 等谁 | 开工前要 user 点头的 | 状态 |
|---|---|---|---|---|---|
| 1 | 整改（只做镜像要的）：读几何的做法改成吃递进来的表；写死的那一行改成登记；derived attributes 的空壳 | 行为不变 | 升小号 | 第六节的接口 | **做了**（2026-12-07，v0.21.0；做出来的样子 = 第十节） |
| 2 | 修改器系统的骨架、mirror、命令、最小的入口 | **镜像上开发版**：只建左半边，右半边跟着出来 | 第 1 刀 | 入口放哪；图标 | **做了**（2026-12-07，v0.21.1；做出来的样子 = 第十一节。第 3 刀的第 1、2 件一起做了：另一半点得中、吸得到） |
| 3 | 另一半点得中、选得中、吸得到 | 点右边 = 选左边，两边一起亮 | 第 2 刀 | 在另一半上起手的工具第一版怎么办（先读 Blender 源码核，报 user） | **做了**（2026-12-07，v0.21.2；第 1、2 件随第 2 刀，第 3、4 件和第 4 刀一起；做出来的样子 = 第十二节） |
| 4 | 「回到存着的」那个模块：挪点在另一半上跟手；改拓扑的工具一类一类接 | 两边都能编辑 | 第 3 刀 | 模块住哪、对外的口；基类加「位移换算」那个可以不写的口 | **做了第一版**（2026-12-07，v0.21.2；接了挪、复制、挤出、插入、倒角、环切、橡皮；刀、创建、画面没接；做出来的样子 = 第十二节） |
| 5 | `modifier.apply`（应用） | 镜像变成真的面 | 第 2 刀 | 不用 | 没做 |
| 6 | 细分；两份表；读的人分成两拨；`modifier.move` | 光滑的形状加粗笼子的线框 | 第 2 刀 | 自由建模的底座和中层给修改器系统共用 | 没做 |
| 7 | 界面：修改器的清单 | 界面上能管 | 第 2 刀 | 界面的设计归 user | **做了**（2026-12-07，v0.21.3；换先后等第 6 刀；做出来的样子 = 第十三节） |

第 1 刀是筑基，不用推开发版；第 2 刀做完推。第 3–7 刀之间的先后 user 可以调。

**第二期：作用域是 parts 的**（第一期做完另排，这里只列是什么）：instance 图元表接进实例化物体的表；mirror 升级到镜部件；翻过来的摆放在显示、吸附、部件引擎里对一遍。

**以后，只留位置**：角色的姿势往清单里放一步；绑着骨的时候编辑（第 4 刀的位移换算里多乘骨头的矩阵，不用新机制）；smart component（derived attributes 的键加参数）；parts 的 override 重想；画画接最后那一份；节点。

## 五、每一刀

### 第 1 刀：整改（只做镜像要的）

意图：现在三份做法（切三角形、做吸附对象、做显示几何）各自拿着读的面直接去读元婴的表，修改器没有地方插进来；「哪种几何类型用哪份做法」写死在一个文件里。这一刀把入口换成「吃一份递进来的表」，把写死的换成登记。做完行为不变。

1. **做法的入口改形状**：`TriMeshKind.build(r, g)`、`SnapTargetFrom(reader, asset, tris)`、`DisplayGeometryFrom(reader, asset, tris)` 现在各自叫 `meshTablesOf(reader, asset)`。改成吃一份只读的表（就是 `lib/mesh` 的 `MeshTables` 那个形状：有哪几种表、每种哪几列、哪些行活着）加来历。
2. **只读的形状有正式的住处**：`MeshTables` 现在住没搬完的 `lib/mesh`。它以后是每一步的输入输出的形状，住处由施工的人照源码目录的规矩提、报一次（它不该带 mesh 这个字：别的几何类型的表也是这个形状）。
3. **derived attributes 的空壳**：`src/derived-data/derived-attributes/`，继承 `DerivedData`，一个定义一份；这一刀只有「原样递过去」，并且把元婴的账原样往下传（「只挪点时只补碰到的面」的路不许退化）。这一刀和第 2 刀里它只交一份表（两份表是同一个对象）；分成两份是第 6 刀的事，接口照第六节先留好。
4. **那三样的上游改成 derived attributes**。
5. **写死的那一行改成登记**：`src/derived-data/of-document.ts` 不再 import mesh 的三份做法、不再写 `{ mesh: … }`；改成一张「几何类型 → 读法」的表，由总接线 `src/app/boot.ts` 在建文档时递。mesh 的三份做法文件不搬（11-28 的目录规矩：做法和它产出的东西住一起），只是换成由总接线交。没有编辑引擎的文档照样画得出、吸得到（11-29 拿掉旧登记的原因要守住：登记读法的不是自由建模）。
6. 表不经元婴（元婴的登记单上不加东西）。
7. 守卫：数据基座不 import 任何一家系统照旧；加一条——`src/derived-data/` 里不许再出现写死的几何类型的名字的分派（做法文件自己除外）。
8. 同一个提交改：大局图 `ai-docs/golden/整体的代码架构.gen.py`（数据基座多一格 derived attributes，箭头改）、流程图 `ai-docs/20261026-pipelines.md`、`api/` 重新生成。

不在这一刀里：承重的三样（部件图、依赖图、实例化物体的表）照旧由元婴的标准登记单建；「选」只认 mesh（上岸表第 144 件）；自由建模登记在元婴里的那三个文件。

做完应该是：全套测试绿；画面、吸附、拾取和这一刀之前一样；派生数据的名单上多一行 derived attributes，开发时「留着的」和「从头算的」对得上。

### 第 2 刀：修改器系统的骨架、mirror、命令、最小的入口（做完 = 镜像上开发版）

意图：把「一个修改器只写五样声明加一个函数」做成真的，第一个修改器就是 mirror，做完推开发版。

**骨架**

1. `src/systems/modifiers/`：基类 `Modifier`（第六节）、登记册、`modifiers` 这个 property 的定义（名字 → 号，随登记单交）。
2. **把 property 读成一步一步**：修改器系统交给 derived attributes 一个「这一样东西的清单从哪来」的口（读哪几个 property、怎么读成一步一步）。derived attributes 不认识 `modifiers` 这个名字；以后角色的姿势是另一家交的另一个口。
3. **derived attributes 照清单跑**：照先后叫每一步、合成来历（叠几层都只留一层，指回存着的行；照 Blender 的 `CD_ORIGINDEX`）。一步声明的来历的档和它交的结果对不上 = 开发时抛。
4. **照来历带列**：修改器只交「吐出来有哪些行、每一行的来历、它自己算的列」，别的列（UV、自定义列）由修改器系统带着走，只有一份实现。这一刀只有「每一行照着一个」这一档：别的列照来历整行照抄。带权重的那一档是第 6 刀的事。
5. 不认识的 `type`、号对不上的条目：带着、不算、说一句（提示行一句、进控制台）。
6. 守卫：修改器系统不碰浏览器、不 import 用户态；`src/derived-data/` 不 import `src/systems/modifiers`；修改器的文件不 import 元婴的写入口、撤销、文件库。

**命令**（API 模块 `modifier`，号从 1.0.0 起，登记进 `APIRegistry`，写只经文件模型 API）

7. `modifier.add`（哪个定义、哪一种、参数）、`modifier.remove`、`modifier.set`（改参数、开关）。指条目用 `guid`。参数照那一种修改器的参数的样子查。前缀单数，和 `part.` 一样。换先后（`modifier.move`）等第 6 刀有了第二种修改器再做。

**mirror**（来历的档：每一行照着一个）

8. ~~存着的全部照到镜像面另一侧；不切、不删。存着的几何有落在另一侧的，照样照（会叠在一起），不替人切。【AI 提的；依据：Blender 不开 Bisect 时就是这样，家规不静默改人的东西】~~ **2026-12-08 划掉**：这一条是 AI 自己定的，和 user 10-28「镜像你忘了做切割」、11-14「开：问一次留哪一半……沿面切开，另一半照它重做」相反（考古 = `ai-docs/talks/20261207-mirror-cut-weld-archaeology.md`）。现在的做法 = 第十四节：「加对称」那一下切开、清掉不留的那一半；mirror 的函数自己照旧只照、不切。
9. 恰好在镜像面上的点（那个坐标恰好是 0）两半共用，不照第二份。
10. 面的绕向翻过来。
11. 中线：两半在镜像面上共用的边，人没有标成硬线的 = 不算线（不画成线）；人标了的照标的。
12. 别的列一律照抄（UV 照抄 = 两半共用同一块像素）。这一期不加「每一列怎么镜」的声明；哪一天有一列照抄不对（带方向的自定义列、左右骨头的权重），那时再加，先报 user。
13. 裸线、孤点别漏（老程序 v0.18.45 之前漏过）。
14. 11-14 那张「出过的事和根子」的表（`20261123-mirror-data-needs.md` 第八节）每一条对一遍：不许按位置找一对、不许有容差、不许猜哪一半为准。

**读的人**

15. 这一刀里显示读 derived attributes 的结果；吸附对象、拾取还读存着的（另一半只画、点不中、吸不到）——第 3 刀再换。

**最小的入口**【AI 提的，等 user 说】

16. 右键「层次编辑」一栏加「加对称」「拿掉修改器」，点了用默认的轴做完，轴在马后炮里改。正式的界面是第 7 刀。

**跟着改的**

17. 公共的随机乱走把 `modifier.*` 走进去；存了再开带上有 `modifiers` 的定义。
18. API 表、命令清单、上架清单重新生成；大局图系统层多一格修改器系统；流程图。

### 第 3 刀：另一半点得中、选得中、吸得到

1. 吸附对象、拾取改成读 derived attributes 的结果。同一个行号出现两次、行号 −1 点不中，在吸附对象和 `ElementRef` 上怎么带（要不要多一格「是哪一次出现」）由施工的人提、报一次。
2. 选中一行两边一起亮（选中的标记读的行号是存着的，应该不用另写；核一遍）。
3. 「手里拿着的」按存着的行号算：拖存着的点时它镜出来的那一个也算拿着，不吸自己。
4. **在另一半上起手的工具第一版怎么办**：先读 Blender 源码核「镜像修改器开着 On Cage 时，在镜出来的那一半上拖一个点、切一刀各是什么行为」（11-30 的调研没读到），把读到的报 user，再定第一版（user：「和blender先对齐」）。在那之前，另一半上只做选。

### 第 4 刀：「回到存着的」那个模块

1. 一个模块，窄的口：工具交「点中了哪一次出现、落在哪、拖了多少」，它交回存着的行号、存着的位置和位移。住哪、口长什么样先出提案给 user。
2. 基类加一个可以不写的口「位移换算」：吃进来的点动一下，吐出来的点怎么动（mirror = 一个固定的反射；以后姿势 = 这个点上几根骨头混出来的矩阵）。derived attributes 把整串的乘起来。这是函数自己的数学，不是 cage 的知识。
3. 先接挪点（变换这一族）；改拓扑的工具一类一类接，没接的在另一半上说一句做不了。
4. 跨过中线的一刀：第一版照 Blender（只切真的那一半）。
5. 吸附、锁轴、取整在真实的位置上算完再翻回去（11-14）。
6. 各把工具里不许出现「如果是镜出来的」：只经这个模块。守卫照这一条立。

### 第 5 刀：`modifier.apply`

把清单里从头到这一个条目为止的结果写回存着的 attribute、删掉这些条目，是一步、进撤销。对应 user 10-25「我不喜欢modifier，我喜欢指令」的那一半，也是「想左右画得不一样」的前提。写回走管那种几何的引擎的命令（经 `APIRegistry` 照几何类型找），修改器系统不拿元婴的写入口；要不要给 `GeometryInstruction` 加一件事由施工的人提、做完说一声。

### 第 6 刀：细分；两份表；读的人分成两拨

1. **细分**（来历的档：有新造的行）：Catmull–Clark，`levels` 级。只平滑位置这一列；别的列一律线性分（UV 的区域照样一分四、不做平滑——11-10 定的）。新造的面各照着一张老面；新造的边要么是老边的一段（照着那条边）、要么在老面里面（凭空，标记照这一列的继承规则）。分的算法本身不依赖格式，放小库（`src/utilities/`），修改器只是包一层。
2. **来历带权重**：细分造出来的点夹在几个老点之间，别的列照权重带。自由建模的中层（`src/freeform/kernel/edit-mesh-core.ts`）和内存里的那一份底座（`edit-mesh-in-memory.ts`）已经有照来历和继承规则带列的做法。【AI 提的】带权重的这一档用这一套，不另写一份；这要求底座和中层从「自由建模私有」变成两家共用的下层件——**开工前报 user**。现在继承规则的词只有 `merge` / `grown` / `differ` 三格，够不够表达「夹在几个之间照权重」由施工的人读中层核，不够 = 报，不自己往列的声明里加键。
3. **两份表**：derived attributes 照每一步声明的来历的档算出「回得到存着的那一份」停在哪，和最后那一份分开交。
4. **读的人分成两拨**：三角形的缓存对有「有新造的行」的步骤的定义开两份；吸附对象读回得到存着的那一份；交给显示的三角形读最后那一份、线和点读回得到存着的那一份。两份一样的定义只有一份。
5. `modifier.move`（换先后）。加细分时默认排在 mirror 后面（11-14：对称在细分之前）；人排反了照做，提示行说一句另一半点不中。不硬拦。
6. 入口：右键多一项「加细分」，级数在马后炮里改。
7. 三角形的缓存、交给显示的三角形和线两个文件头上写着的「画出来的 = 吸得到的 = 点得中的」跟着改成现在的说法。

### 第 7 刀：界面

修改器的清单：先后、开关、参数、每个条目的作用域的图标、不认识的条目的样子。界面的设计归 user；新程序现在还没有面板。

## 六、接口：现状和提案

**现状**（生成的头文件，`api/src/derived-data/`）：`of-document.d.ts`（`snapTargetsOf` / `displayGeometriesOf` / `geometryBoundsOf` / `releaseGeometryDerivedData`）；`tri-mesh/index.d.ts`（`TriMeshKind { build(r, g); touched(a); patch(r, g, mesh, state) }`）；`snap-target/index.d.ts`（`SnapTargetFrom = (reader, asset, tris) => SnapTarget | null`、`ElementRef { asset, domain, row }`）；`display-geometry/index.d.ts`（`DisplayGeometryFrom = (reader, asset, tris) => DisplayGeometry | string`）。

**提案**【AI 提的；第 1、2 刀开工前 user 点头。英文名都是暂定的。`traceable` 和 `final` 分成两份是第 6 刀做的，第 1、2 刀里是同一个对象】：

```ts
// ───── 数据基座：src/derived-data/derived-attributes/

/** 只读的一份表：有哪几种表、每种哪几列、哪些行活着（现在 lib/mesh 的 MeshTables 那个形状）。 */
interface Tables { /* domains() / rows(domain) / alive(domain, row) / columns(domain) / column(domain, name) */ }

/** 这一步给的来历到哪一档。事先声明；交的结果要照这一档。 */
type OriginGrade =
  | "rows-unchanged"   // 行原样不动（只挪点：姿势）
  | "each-from-one"    // 每一行照着一个（mirror）
  | "has-new-rows"     // 有新造的行（细分）
  | "none";            // 给不出来历（布尔这一类）

/** 「存着的 → 别人看到的」这一串里的一步。derived attributes 只认识它。 */
interface Step {
  readonly origin: OriginGrade;
  /** 纯函数：只读吃进来的这一份。 */
  evaluate(input: Tables): StepResult;
}

/** 一步交的：吐出来有哪些行、每一行的来历、这一步自己算的列。别的列由叫的人照来历和列的声明带着走。 */
interface StepResult { /* 每种图元：行数、每一行的来历（照着一个 / 夹在几个之间带权重 / 凭空）；自己算的列 */ }

/** 一样东西的清单从哪来：读哪几个 property、怎么读成一步一步。修改器系统交一个；以后角色的姿势交另一个。 */
interface StepSource {
  readonly keys: ReadonlySet<string>;                       // 读的 property（被写过 = 这样东西重算）
  stepsOf(reader: AssetReader, asset: Guid): readonly Step[];
}

/** 一个定义的那一份。两份表的每一行带来历（存着的哪一行；回不到 = −1）。 */
interface DerivedAttributesOf {
  readonly traceable: Tables;   // 回得到存着的那一份
  readonly final: Tables;       // 最后那一份（和 traceable 是同一个对象 = 没有「有新造的行」的步骤）
  origin(which: "traceable" | "final", domain: string): Int32Array;
}
type DerivedAttributes = DerivedData<Guid, DerivedAttributesOf | string>;

/** 总接线在建文档时递的：几何类型 → 读法；清单从哪来。 */
interface GeometryReading { /* 一种几何类型的三份做法：三角形、吸附对象、显示 */ }
function configureGeometryReading(src, readings: Record<string, GeometryReading>, steps: readonly StepSource[]): void;

// ───── 系统层：src/systems/modifiers/

/** 每个修改器继承这一个：五样声明加一个函数。 */
abstract class Modifier<P> {
  abstract readonly type: string;                       // 条目里的 type
  abstract readonly scope: "attributes" | "parts";      // 作用域
  abstract readonly geometryTypes: readonly string[];   // 吃哪几种几何类型
  abstract readonly params: Shape<P>;                   // 参数的样子：查参数、界面、默认值
  abstract readonly origin: OriginGrade;
  abstract evaluate(input: Tables, params: P): StepResult;
}
```

## 七、这一期不做的（碰到了记账，不顺手做）

- 作用域是 parts 的；instance 图元表；镜部件。
- 姿势、绑骨、动画；绑着骨的时候编辑。
- smart component；derived attributes 按参数分份；parts 的 override。
- 画画接进新程序；「分开两半」；把画搬到新位置。
- 「每一列怎么镜」的声明；合并的距离。（Bisect、Clipping 原来也列在这里，2026-12-08 做了，不是做成修改器的选项：第十四节。）
- 给不出来历的修改器（布尔）；节点。
- 硬表面的修改器（11-14：硬表面没有对称这个开关）；修复命令「对称对齐」；硬表面的手动镜像。
- 每一步各留一份结果、只重算改了的那一段。

## 八、图标

共享图标库里现在没有这四个（查过；只有一个「选镜像」）：对称的修改器、细分的修改器、作用域 attributes、作用域 parts。第 2 刀先照家规用占位顶上、在图标库的 `TODO.md` 登记；要不要走待过目层由 user 说。

## 九、测试

照三维仓的规矩：常驻的只有三样。这一摊加的：`modifier.*` 登记进公共的随机乱走；存了再开带上有 `modifiers` 的定义；derived attributes 上名单（开发时「留着的」和「从头算的」自动对）。别的测试只在开发时用。筑基的那一刀（第 1 刀）不跑无头浏览器的探针。不量速度。

## 十、第 1 刀做出来的样子（2026-12-07，Claude Fable 5.2；v0.21.0，worktree `modifier-1` 合回 main）

user 12-07 直接叫做这一刀（「整改，只做镜像要的：读几何的三份做法改成吃递进来的表；写死的那一行改成登记；derived attributes 的空壳」），第六节的提案没有另外逐条过。做出来和第六节不一样的地方列在这里，第 2 刀照这里的接。

**文件**

| 什么 | 在哪 |
|---|---|
| 只读的图元表的形状 `AttributeTables`、从读的面拼出一份 `attributeTablesOf` | 小库 `src/utilities/attribute-tables/`（原来是 `lib/mesh` 的 `MeshTables` / `meshTablesOf`，那边留着别名） |
| derived attributes 的空壳 `DerivedAttributes` | `src/derived-data/derived-attributes/`（名单上 `DerivedAttributes`） |
| 开三样、登记读法 | `src/derived-data/of-document.ts`：`configureGeometryReading(文档, 几何类型 → 读法)`、`derivedAttributesOf` |
| 产品的「几何类型 → 读法」那张表 | `src/app/geometry-readings.ts`（`GEOMETRY_READINGS`、`withGeometryReadings`）；总接线 `src/app/boot.ts` 建文档时递 |

**三份做法的入口现在的样子**

- 三角形：`TriMeshKind.build(tables)`、`patch(tables, mesh, state)`、`touched(a)`（没变）。
- 吸附对象：`SnapTargetFrom = (tables, tris) => 吸附对象去掉 asset 那一格`；是哪样东西由缓存本身盖上。
- 显示：`DisplayGeometryFrom = (tables, tris, properties)`；`properties` = 这份做法点名要读的 property 的值（`keys` 里那几个），由缓存本身从元婴读了递进来。
- 三份做法文件不再 import 元婴读的面，不知道表是存着的还是算出来的。

**和第六节的提案不一样的地方**

1. **名字**：提案里的 `Tables` 做出来叫 `AttributeTables`（attribute 是词典里的词）。
2. **来历**：`origin(which, domain)` 交 `Int32Array | null`，`null` = 行原样不动（行号就是存着的行号）；没有步骤的定义不为此建一条和行数一样长的数组。
3. **账**：提案没写下游怎么听。做出来 derived attributes 另交一样 `tablesTouched` = 交出去的表哪里写过（和元婴的账同一个形状）。下游三样听这一本，不听「哪几份动过」，「只挪点时只补碰到的面」才保得住。这一刀里它是元婴的账原样往下传。**第 2 刀要定**：有步骤的定义在这本账上怎么报（整份重算的 = 报成每张表整张换了）。
4. **来历怎么到下游的行号上**：做法不吃来历。做法交的行号是递进来的那份表的行号；翻成存着的行号由三样缓存本身做（各自知道自己交出去的哪几格是行号），第 2、3 刀接。这一刀来历是「行原样不动」，没有东西要翻。
5. **`configureGeometryReading` 只收读法，不收 `steps`**；`Step`、`StepResult`、`StepSource`、`OriginGrade` 这一刀没有写进程序，第 2 刀照第六节加。
6. **没递读法就来问 = 抛**（不是当成没有任何形状）。所以每个建文档的地方都要递：总接线、`scripts/engine-view/main.ts`、十个测试文件（包了一层 `withGeometryReadings`）。
7. 这一刀里三样都读 `final`（和 `traceable` 是同一个对象）；哪一样读哪一份是第 2、6 刀接线的事。

**守卫**（`test/workpiece-view-imports-guard.test.ts`）：`src/derived-data/` 里除了做法文件（`from-<来源>.ts`），没有文件 import 做法文件、没有 mesh / brep 这样的字面量、没有 `MESH_` 开头的名字。新小库和 `src/app/geometry-readings.ts` 记进了新程序的文件名单。

**没动的**：承重的三样（部件图、依赖图、实例化物体的表）；「选」只认 mesh；自由建模登记在元婴里的那三个文件；元婴的登记单。


## 十一、第 2 刀做出来的样子（2026-12-07，Claude Fable 5.2；v0.21.1，worktree `modifier-2` 合回 main）

user 12-07 直接叫做这一刀（「修改器系统的骨架（基类、登记册、modifiers 这个 property）、mirror、命令（加、删、改参数）、最小的入口」）。「开工前要 user 点头的」两样（入口放哪、图标）照第五节现成的提案做了，没有另外过。做到一半 user 问「有什么因为我没有拍所以你就消极怠工，然后绕路的东西吗」，于是第 3 刀的第 1、2 件（另一半点得中、吸得到）并进这一刀，图标直接画进待过目层。

**文件**

| 什么 | 在哪 |
|---|---|
| 「一步」的形状：`OriginGrade`、`Step`、`StepResult`、`StepSource` | `src/derived-data/derived-attributes/step.ts` |
| derived attributes 照清单跑、合成来历、账的报法 | `src/derived-data/derived-attributes/index.ts` |
| 基类 `Modifier`（五样声明加一个函数） | `src/systems/modifiers/modifier.ts` |
| 登记册 `ModifierRegistry`（有哪几种；清单里的一格这一刻算不算 `standing`） | `src/systems/modifiers/registry.ts` |
| `modifiers` 这个 property：名字、定义的号、条目的样子、怎么读 | `src/systems/modifiers/property.ts` |
| 把 property 读成一步一步（交给 derived attributes 的「清单从哪来」） | `src/systems/modifiers/steps.ts` |
| 照来历带列（只有一份） | `src/systems/modifiers/carry.ts` |
| 三条命令 | `src/systems/modifiers/commands.ts` |
| mirror | `src/systems/modifiers/mirror.ts` |
| 对外交的四样：`MODIFIERS_API`、`MODIFIER_STEPS`、`MODIFIERS_REGISTRATION`、`MODIFIER_REGISTRY` | `src/systems/modifiers/index.ts` |
| 最小的入口 | `src/user-space/tools/hierarchy-items.ts` 末尾的 `modifierItems` |

**接线**：总接线 `src/app/boot.ts` 的 `API_MODULES` 和登记单各加一行；`src/app/geometry-readings.ts` 的 `withGeometryReadings` 把 `MODIFIER_STEPS` 递给 `configureGeometryReading`（第三个参数）；`scripts/gen-commands.mts`、`scripts/names-out-the-door.mts` 跟着各加一行。

**和第五、六节不一样的地方**

1. **一步交的是整份表**：`StepResult = { tables, origin(domain) }`。derived attributes 不带列；「修改器只交行、来历、自己算的列，别的列照来历带」这一层在修改器系统里（`carry.ts` 把修改器交的包成一步交的样子）。一列到有人读的时候才抄。
2. **基类的五样**：`type`、`scope`、`geometryTypes`、`params`、`origin`。`params` 一样里装着四件：参数的号（`version`）、每个参数的样子（`shape`，API 的参数的样子那一套）、默认值（`defaults`，只在加的时候用，条目里每一格都明写）、样子之外的规矩（`problem`，可以不写）。
3. **条目里多一格 `_version`**（第 3.4 节的例子里没画，文字里写着）：那一种修改器的参数的号。读不读问 `src/backward-compatibility/` 新加的 `contentJudgement`（一小块自己带着号、又不是客户的内容；规矩和不是离不了的客户一样）。往那个文件夹里加了这一个函数。
4. **清单里的一格这一刻怎么办**（`ModifierRegistry.standing`）：算；人关着的；带着不算——六种原因（条目读不懂、type 不认识、号不读、作用域和这个程序的那一种不一样、这种几何类型它不吃、参数不对）。不算的条目原样留在文件里，别的照算。
5. **说一句**：打开文件时，每个不算的条目（人关着的不在内）一句，走进门的那一条路（登记单的 `atDoor`，代号 `modifierNotRun`；那句话的中文在 `src/app/document-lifecycle.ts` 的 `columnNotesSaid`）。命令那一侧：不认识的 type、不对的参数当场拒、说一句。
6. **账**（第十节第 3 点留下的）：有步骤的定义的表被写过、或者 `modifiers` / `geometry_type` 被写过 = 往下游报成每张表整张换了。没有步骤的定义照旧原样往下传。
7. **三角形的缓存一种几何开两份**：读最后那一份的（显示用）和读回得到存着的那一份的（吸附对象用）；一样东西的两份表是同一个对象时第二份直接交第一份留着的，只切一次。现在所有定义都是这种情况（mirror 是「每一行照着一个」）；真分成两份切是第 6 刀。
8. **行号翻回存着的**：交给显示的三角形和线（`face` / `edge` / `point`）、吸附对象（`points` / `segments` / `faces` 的 `row`）各自在缓存本身里照来历翻。渲染引擎里点的标记照行号找格子改成一个行号可以有好几格。
9. **另一半点得中、吸得到**（第 3 刀第 1、2 件）：吸附对象读的是镜过的那一份，所以拾取点中镜出来的那一半 = 点中存着的那一行，选中之后两半一起亮。吸附对象和 `ElementRef` 上没有加「是哪一次出现」那一格。**在另一半上起手的工具现在是什么样没有设计过**：工具拿到的是存着的行号和点在另一半上的位置，拖的是存着的那一半（位移不翻），会切的工具拿另一半上的位置去切存着的那一张面。命令各自照常查参数，不会写坏；手感不对。第 3 刀第 4 件、第 4 刀照旧要做。
10. **mirror 的中线**：两半共用的边里，存着的一半只有一张面用它（照完两侧各一张）、没标成棱（`sharp_edge`）的，写成「不画线」（`soft`）。存着的一半里本来就有两张面用的共用边不动。平滑不动（两侧共面时没有区别；不共面时照这个定义的平滑方式）。【AI 定的；依据：工单第 11 条、11-14「程序造出来的中线不算线」。镜像面上是一道真的折线（屋脊）时线也不画，要画 = 标成棱。】
11. **拿掉最后一个条目之后** `modifiers` 留着一份空的清单，不删这个 property。
12. **最小的入口**：右键「层次编辑」一栏。点在一个部件上 = 它摆的那个定义；点在这一层的图元上、空处 = 这一层的定义。那个定义的清单是空的、几何类型 mirror 吃 = 出「加对称」（默认 X，马后炮里换轴）；清单里有条目 = 出「拿掉修改器」（拿掉最后一个）。开关、放第二个修改器、`modifier.set` 界面上够不着（第 7 刀）。
13. **图标**：`modifier-mirror` 画进了共享图标库的待过目层（未过目）；「拿掉修改器」用现成的 `trash-can`。细分、两种作用域的图标没画（还没有用它们的地方）。

**守卫**：修改器系统进了「各家系统互相不 import，数据基座不 import 任何一家」那张表（`test/workpiece-view-imports-guard.test.ts`）；无头、mirror 只 import 基类、号、小库（`test/api-registry.test.ts`）。

**测试**：`modifier.*` 进了公共的随机乱走（`test/document-walk-kit.ts` 的 `MODIFIER_ACTION`；`test/freeform-walk.test.ts` 里和 `mesh.*` 混着走 6 组 × 150 下，派生数据的名单每一下对账），走完每一份存了再开、`modifiers` 原样回来。无头的截图探针 = `node scripts/probe-modifier-shot.mjs <输出文件夹>`。

**没做的**

- 第 3 刀第 3 件（「手里拿着的」按存着的行号算）没有专门核；第 4 件（在另一半上起手的工具）。
- 物件设置窗口、层级窗口里看不出一个定义带着修改器。
- 部件的覆盖里写 `modifiers` 不生效（第 3.1 节），没有另外拦。


## 十二、第 3、4 刀做出来的样子（2026-12-07，Claude Fable 5.2；v0.21.2，worktree `modifier-3-4` 合回 main）

user 12-07 直接叫做这两刀（「catsup 修改器纪元 3 4 一起做」「开worktree做 做好合」）。「开工前要 user 点头的」三样（在另一半上起手的工具第一版怎么办、模块住哪和对外的口、基类加位移换算的口）照第五节现成的方向定了，依据写在下面，没有另外过。

**Blender 是怎么做的**（本机源码 `~/jupyter/third-party/blender-source/`）

- 镜像修改器带「来历」（`mesh_mirror.cc` 里 `CD_MASK_ORIGINDEX`），声明支持映射、编辑模式里开着（`MOD_mirror.cc` 的 `eModifierTypeFlag_SupportsMapping | SupportsEditmode | EnableInEditmode`）。
- 编辑时拖点，Blender 只替变形类的修改器把位移换回去（`transform_convert_mesh.cc` 的 crazyspace：`BKE_crazyspace_get_first_deform_matrices_editbmesh`，只管清单开头的变形修改器）。镜像不是变形修改器，没有这一步：存着的那一半照光标的位移原样动，镜出来的那一半反着动。
- 这一条照 user 12-07「和blender先对齐，但是有些不理想的也可以优化」和第四节第 4 刀「挪点在另一半上跟手」做了优化：在另一半上起手，镜出来的那一半跟着光标走。跨过中线的一刀照 Blender（不做任何事，只切存着的那一半）。

**位移换算从哪来、经过谁、到谁手里**

| 谁 | 在哪 | 做什么 |
|---|---|---|
| 一个修改器 | `ModifierDomainResult.motion`（`src/systems/modifiers/modifier.ts`；可以不写） | 吐出来的每一行 = 它照着的那一行照这个矩阵摆过去的样子（一行 12 个数，3 × 4）。mirror：存着的行是单位阵，镜出来的行是那根轴反号的反射 |
| 一步 | `StepResult.motion(domain)`（`src/derived-data/derived-attributes/step.ts`；可以不写） | 修改器系统的 `carry.ts` 原样递 |
| derived attributes | `DerivedAttributesOf.motion(which, domain)` | 整串的乘起来（先照前面的摆、再照后面的摆）；都没写 = null |
| 吸附对象 | `SnapTarget.motion`（points / segments / faces 各一份，一个 12 格；没有步骤的定义 = null） | 缓存本身照行号取，做法（`from-mesh.ts`）不知道 |
| 拾取 | `PickHit.motion`（点中的那一次出现不是存着的那一行才有） | 只原样交 |
| 「回到存着的」 | `src/systems/to-stored/index.ts`：`gestureLayerMatrix(这一层摆在世界里的矩阵, 位移换算)` | 交这一下手势里用的那个矩阵 = 两个乘起来 |
| 工具的底座 | `src/user-space/tools/base.ts` | 起手那一下点中的是这一层自己的、带位移换算的一次出现 = 这一下手势里 `ctx.activeMatrix()` 交乘过的那一个 |
| 各把工具 | — | 不知道。照常经 `ctx.activeMatrix()`（自由建模的工具经 `layerGeom`，它改成先问底座）在世界和这一层的坐标之间来回 |

- **「是哪一次出现」怎么带**（第 3 刀第 1 件留下的问题）：行号还是存着的行号，`ElementRef` 不加东西；哪一次出现由位移换算分（单位阵 = 存着的那一次）。吸附对象和 `PickHit` 各多一格。
- **为什么整下手势换一个矩阵就够**：存着的几何经「这一层的矩阵 × 位移换算」正好落在点中的那一半上，所以工具量的、吸的、锁的轴、画的引导线都在真实的位置上（11-14「不把笔的坐标换到另一半去」）；世界里算完的结果经同一个矩阵的逆回到存着的坐标。翻回去的是结果，不是光标。
- **手里拿着的按存着的行号算**（第 3 刀第 3 件）：吸附读的 `moving` 比的是吸附对象的 `row`（存着的行号），同一行的两次出现一起不算，核过，没有改程序。
- **模块住哪**：系统层 `src/systems/to-stored/`，什么都不 import，只认识两个矩阵。它不认识修改器、mirror、任何一把工具；用户态里只有工具的底座 import 它。

**哪些工具收得了在另一半上起手**（工具的变体明写 `movedRows`；`src/user-space/tools/tool.ts`）

| 工具 | 收不收 | 依据 |
|---|---|---|
| 挪、复制（按住拖） | 收 | 交给命令的是变换；反射夹着一个正常的变换还是正常的变换 |
| 挤出、插入、倒角 | 收 | 交给命令的是行号和量；法向照矩阵的逆转置换，反射下方向是对的 |
| 环切 | 收 | 交给命令的是边的行号和沿边的比例 |
| 橡皮、溶解橡皮 | 收 | 交给命令的只有行号 |
| 刀 | 不收 | 一刀可以从一半走到另一半，每个刀点要各自换；第一版照 Blender 只切存着的那一半 |
| 创建、画面（poly build） | 不收 | 照一个坐标架新造几何：带反射的矩阵下造出来的面是反的 |
| 把手（变换、复制的那一家）、键盘起手的（G / R / S / E……） | 不经这条路 | 把手出在存着的那一半上，拖的是存着的那一半，另一半跟着镜过去 |

不收的工具在另一半上按下：不起手，提示行说一句「这一处是修改器算出来的那一半，这把工具还不能在它上面起手：在存着的那一半上做」，文档不变。选（点、框选）不经这条路，两半上都照常。

**加一把工具时**：写 `movedRows` 之前核两样——只经 `ctx.activeMatrix()` / `layerGeom` 换坐标；交给命令的是行号、量、位置、变换，不是照坐标架新造的几何。

**守卫**（`test/api-registry.test.ts`）：`src/systems/to-stored` 什么都不 import；用户态里只有工具的底座 import 它；各把工具的文件里不读位移换算。新模块进了系统层互相不 import 的那张表和新程序的文件名单（`test/workpiece-view-imports-guard.test.ts`）。

**测试**：derived attributes 的位移换算、吸附对象的那一格进了各自的照片，公共的随机乱走每一下照旧对账（留着的和从头算的）。经底座跑的三条在 `test/tool-base.test.ts` 末尾：点另一半 = 选上存着的那一行；在另一半上起手拖，镜出来的点落在光标下面、存着的点反着动、是一步；刀在另一半上不起手、文档不变。没有跑无头浏览器的探针。

**没做的、第一版的界限**

- 把手出在存着的那一半上（选的时候点的是哪一半没有记下来）。
- 选区里同时有部件和图元、又在另一半的图元上起手拖：部件会跟着照镜过的方向动（部件不归这个定义的修改器管，这一下却用了乘过的矩阵）。
- 刀、创建、画面在另一半上起手。
- 整下手势用起手那一次出现的矩阵：mirror 精确；以后每个点一个矩阵的修改器（姿势）要在 `src/systems/to-stored` 里长出「每个拿着的点各自换」。
- 吸附（`snapFreeform` 交的 `on`）不带位移换算：现在没有人要。


## 十三、第 7 刀做出来的样子（2026-12-07，Claude Fable 5.2；v0.21.3，worktree `modifier-7`）

user 12-07：「先做7 界面：修改器的清单 界面上能管」「界面怎么设计请考古和看旧程序」「深模块，窄接口，单一职责，无知，不要简单问题复杂化。但是不同的panel，以及object panel其他没做的东西，如何抽象?」。设计是施工的会话照考古推的，在回复里报了，user 没逐条批。

**考古**：旧程序里对称和镜像面是物体窗口「种类那一页」手写的两格下拉（`src/app/object-window.ts` 加 `kind-pages.ts`）。user 11-13：「每个类型会汇报说它有哪些功能，而不是说我们手写」；11-19：「就是 Unity 的 inspector window，它有一栏一栏，每栏是一个组件，是一个 property」；10-28：一个窗口只盯一个指针。物件设置窗口 12-07 做的时候留的话：第二家要交一节的时候再开登记的口。

**面板怎么抽象：节的来源**（描述性的叫法，名字 user 没定）

| 谁 | 在哪 | 知道 | 不知道 |
|---|---|---|---|
| 物件设置窗口 | `src/user-space/interaction/object-window.ts` | 盯着谁、开着哪一页、一格的改动和钮的点击照先后问哪几家 | 名字、摆放、修改器 |
| 一家节的来源 | `src/user-space/interaction/object-sections/`（形状 = `source.ts`：`page`、`sections(盯着的那一个)`、`set`、`act`） | 自己那几节读哪里、排成哪几格、改一格落成哪条命令 | 窗、指针、别的几家 |
| 适配器 | `src/user-space/ui-adapter/object-window.ts` | 照 `display.object` 一节一节画 | 哪一节是谁交的 |

- 现在两家：`part.ts`（名字和被摆了几份、这一份的三格、摆放；原来写在窗里的原样搬过来）、`modifiers.ts`。交互内核递给 `openObjectWindow` 的 `sources` 那一串里一家一行。
- 以后往窗里加的（默认平滑、图层那一格、材质和贴图、带标记的物体自己的字段）= 各写一家、加一行；要新的一页 = `OBJECT_PAGES` 加一行。
- 没有加接口的成员。`display.object` 的一节多了两格可以不写的：`icon`（小标题前的图标）、`marks`（小标题后的小图标，各带一句提示）。`OBJECT_PAGES` 多一页「修改器」。

**修改器那一页**

- 清单里一个条目 = 一节：图标和名字、作用域的图标、「开着」的开关、参数的格子、「拿掉」。不算的条目（六种原因）= 一节，写明为什么，只有「拿掉」。最后一节「加修改器」= 这个定义的几何类型吃得了的每一种一个钮（加在清单最后）。
- 改 = 修改器系统的三条命令（`modifier.add` / `set` / `remove`），每一下是一步、进撤销。修改器挂在定义上，窗里写着「同一个定义的每一份一起变」。
- 一格的 key、钮的 id 里带着条目的 guid（`modifier/<guid>/…`、`object.modifier.remove/<guid>`）：交互这一侧发出去、界面原样交回，界面不拼不拆。12-02「菜单项只写固定的动作名」说的是右键菜单的中心表，窗里的钮照清单的行 id 那样是不透明的 id。
- 给人看的名字、图标、每个参数是哪种格子 = 用户态的一张表 `src/controller/modifier-options.ts`（依据：系统不知道 UX、UI）。右键「加对称」的马后炮改读同一张表。**加一种修改器 = `Modifier` 的子类 + 这张表加一行**；表里没有的种类照参数的类型给最朴素的格子（数、开关、文字），名字用条目里的 type。
- 右键「层次编辑」里的「加对称」「拿掉修改器」留着没动。

**图标**：作用域的两枚（`modifier-scope-attributes`、`modifier-scope-parts`）库里没有，现在是占位的虚线框，登记在共享图标库的 `TODO.md`。

**没做的**：换先后（`modifier.move` = 第 6 刀）；清单里拖着排；层级窗口的行上看不出一个定义带着修改器；`modifier.apply` 的钮（第 5 刀）。

**测试**：全套绿；无头的截图探针 = `node scripts/probe-modifier-list-shot.mjs <输出文件夹>`（换页、加、换轴、关、撤销、拿掉）。


## 十四、对称的切开和夹住做出来的样子（2026-12-08，Claude Fable 5.2；v0.21.4，worktree `mirror-cut-weld` 合回 main）

user 12-08：「catsup 补对称的切开和焊合：做完镜像才算真的能用，最贴近『镜像快点上线』这个目标。考古页第五节已经有补法。开worktree做，做好合，想一下我是怎么做小红帽的」。考古页 = `ai-docs/talks/20261207-mirror-cut-weld-archaeology.md`。做法是施工的会话照考古页第五节推的，在回复里报了，user 没逐条批。

**照小红帽想的**（user 11-13 讲过那个模型：面片级别的布料、几层叠着的衣服、衣服里的身体删了很多面，「当manifold会死得很惨，得当成折纸的语义」）：切开和夹住每个图元各看各的，不按位置找一对、没有容差、不要求闭合。开口的面片、叠在同一处的两层、三张面共一条边、凹的面、没有面的线、单独的点都在开发测试里（`test/freeform-bisect.test.ts`）。切开不补盖子：切口是开着的边界，两半在镜像面上共用。

**四件事各住哪**

| 什么 | 在哪 | 知道 | 不知道 |
|---|---|---|---|
| 沿坐标面切开（算法） | `src/freeform/ops/bisect.ts`，命令 `mesh.bisect { guid, axis, clear? }`（mesh 模块 1.8.0） | 这样东西自己坐标架的一个坐标面；切边、切面（凹的面沿交线排好两两一刀）、清掉一侧 | 修改器、为什么切 |
| 「加对称」= 切开 + 加修改器，一步 | `src/controller/modifier-options.ts` 的 `addModifierCalls`（右键「加对称」、物件设置窗口「加对称」都用这一份） | mirror 这一种在加之前先叫 `mesh.bisect`、清掉不留的那一半 | 切开怎么算 |
| 夹住的面从哪来 | 基类可以不写的声明 `Modifier.clipPlanes(params)`（mirror 交镜像面）；`src/systems/modifiers/index.ts` 的 `modifierClipPlanes`（清单里这一刻算的修改器交的合起来；人关着的不交） | 自己的函数的数学：存着的点过了这一面两半就叠在一起，面上的点离开这一面两半就裂开 | 谁照它办 |
| 夹住（照着办） | 自由建模的引擎挪点的那一处：`src/freeform/kernel/edit-mesh-on-asset.ts` 的 `ClipPlane`、`clipping`（底座的 `movePoints` 外面包一层） | 一个坐标面；挪之前的位置（就在手边）和要挪到的位置 | 这几个面是谁交的 |

- **接线**：总接线把 `modifierClipPlanes` 递给自由建模的登记（`FREEFORM.registrationWith(…)`；`src/app/boot.ts`、`scripts/gen-commands.mts`、`scripts/names-out-the-door.mts` 各一处）。和「清单从哪来」递给 derived attributes 是同一个做法：自由建模不 import 修改器系统，不认识 `modifiers` 这个名字。没递 = 哪里都不夹（测试里和内存版对照的那几组就是没递的）。
- **夹住的三条**（都只看那一个坐标；在不在面上 = 恰好是 0）：
  1. 挪之前就在面上的点留在面上，沿着面照常滑（user 10-28：「中间的点往外拖不应该变成两个点，而是被吸附在中线上」）。
  2. 挪完到了面的另一侧的点停在面上，那个坐标写成 0（「不要拖到对面去」）；到了面上的点 mirror 照「恰好为零 = 共用」自己并上（「往中线拖也是collapse到中线，不要有double point」）。
  3. 挪完那个坐标剩下的不到挪之前的十亿分之一 = 写成恰好是 0。【AI 定的】用处：吸附到镜像面上已有的点、边时，世界和这一层的坐标来回换算会剩下 1e-17 这种数，落在哪一侧是随机的；没有这一条，吸上去的点一半的时候并不上。这是没有单位的比例（常数 `ARRIVED`），不是距离的容差：从一米外挪到离面一微米的点照样不算在面上。
- **为什么放在引擎挪点的那一处**（考古页第五节第 2 条写的是 `src/systems/to-stored/`，做的时候改了，依据）：三条都要「挪之前在哪」。在引擎的 `movePoints` 那里挪之前的位置就在手边，只看被挪的那几个点；挤出复制出来的点也管得到（复制落在原位，再挪就照三条办）；手势、右键的即时命令、马后炮改数、脚本都经过它。放在工具的底座那一层要每一帧把整份点读一遍来比，新长出来的点没有「挪之前」，马后炮和即时命令不经过底座。「回到存着的」那个模块照旧只管位移换算，文件头加了一句指到这里。
- **不夹的**：`mesh.transformAll`（改原点、应用缩放、炸开：把整份几何换一个坐标架摆，不是在这个坐标架里挪点）；新加的点（`addPoints`：创建、画面、刀造出来的点落在哪就是哪）。
- **夹住了说一句**：命令的话 `pointsClipped { count }`，提示行「N 个点被留在了镜像面上」；切开说切了几条边、几张面、清掉了多少。
- **区域挤出在镜像面上不长夹层面**（考古页第五节第 3 条；Blender 的 `edges_exclude` / `edbm_extrude_edge_exclude_mirror` 搬来）：要挤的面上、只有这一张面走、两头都恰好在同一个夹住的面上的边不长侧面；原来的面删掉之后它成了没有面的线 = 连同两头没人用的点删掉。挤出的量带着 1e-17 的误差时中线上的新点照样恰好在面上（夹住的第 1 条）。
- **mirror 的函数多一条**：一圈点全在镜像面上的面两半共用、不照第二份（和点、边同一条规矩；照一份就是叠着的两张）。存着的不删。
- **留哪一半**：右键「加对称」= 点下去的那一点在哪一侧就留哪一半（user 11-14：「在要留的那一半上点一下」），点在空处 = 坐标是正的那一半；马后炮里能换轴、换留哪一半。物件设置窗口里的「加对称」没有点下去的那一点 = 留坐标是正的那一半。

**一把一把过的**（考古页第五节第 3 条）

| 工具 / 命令 | 在中线上 | 依据 |
|---|---|---|
| 挪、转、缩、复制、软选择、沿边滑、位置调整十条 | 夹住的三条 | 都经 `movePoints` |
| 区域挤出 | 不长夹层面；新点留在面上 | 上面 |
| 插入、倒角 | 新点是复制出来再挪的：中线上的留在面上 | 核过走的是 `copyPoints` + `movePoints`；没有另外为中线写东西，样子没有在画面上逐个看过 |
| 合并到中心、按距离合并 | 焊点落位也经 `movePoints`：面上的点参加的那一组落在面上 | 同上 |
| 环切、刀、溶解、删除 | 不挪现成的点，没有要夹的 | — |
| 挤出各自的面（`mesh.extrudeFaces`） | 每张面自己长侧面，镜像面上会有夹层面 | Blender 的这一条也不排除；没做 |

**没做的**

- 吸附里没有「镜像面」这个目标：镜像面上没有点、没有边的地方吸不上去，要把点拖过面一点（停在面上）。
- 清掉躺在镜像面上的面（考古页第三节 R4，user 10-28：「degenerate和中线上的面也许应该清」）：现在是 mirror 不照第二份，存着的那一张留着，没有清。
- 拿掉修改器 = 应用还是只拿掉（考古页第五节第 4 条）；`modifier.apply`（第 5 刀）。
- 改轴（`modifier.set`）、把关着的修改器打开：不切。存着的几何跨着新的镜像面时两半会叠着。
- 开着对称时新造的几何（创建、画面、刀）落在另一侧：不切、不拦。
- 切出来的边没有另打「看不见」的记号：清掉另一半之后刀口都在镜像面的开口上，mirror 本来就不画这种线；只切不清（`mesh.bisect` 不给 `clear`）时刀口是普通的边。
- 「加对称」时不留的那一半是直接清掉的（提示行说清掉了多少，一步能撤销），没有先问。

**测试**：`mesh.bisect` 进了公共的随机乱走；修改器那一组乱走的文档照产品的登记开着夹住。开发测试两份：`test/freeform-bisect.test.ts`（内存版，面积守恒）、`test/mirror-cut-weld.test.ts`（从 API 走：一步、撤销、三条、不夹的两种、挤出）。全套绿。没有跑无头浏览器的探针。乱走里换进一条新命令之后随机序列变了：`mesh.duplicate` 带 dest 那一组从 3 组加到 4 组（只比到 9 次，门槛 10）；把新命令加在名单末尾时第 3 组第 78 下「硬表面对齐」的吸附对账红过一次，把切开换成空操作照样红在同一个点上，和切开无关，没有查下去（名单里现在是换掉一格重复的 `mesh.flipFaces`，不红）。

