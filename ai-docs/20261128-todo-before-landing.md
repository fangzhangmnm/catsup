# 上岸之前要做的事（集中的一张表）

> created 2026-11-28 by Claude Fable 5.2。as-of 分支 foundation-1 的 32055c40。
> user 11-28：「帮我系统的整理到小红帽为止有多少事情没做，开一个中心化的上岸之前的代办事项表」「整理之前先看一下大局图」。
> **这一页只有一个用处：一眼看到还有几件事、哪些做了。** 每件事只写一句；怎么做在「看哪」那一栏指的文件里。做完一件，做的人把「做了没」改掉。新冒出来的事加在对应那一站的末尾。
> **怎么来的**：照 11-27 凌晨的大局图（`20261127-code-and-design-map.svg`）一个系统一个系统过了一遍，加上欠账页（`20261123-v2-debt-ledger.md`）、旧的活的总表末尾、总账里 user 定的次序。**没有逐条对代码**；11-27 凌晨之后做的（照 Blender 的那批底层动作）可能已经改了其中几行，标了「没核」。
> **什么叫上岸，user 自己判断**（总账 1.329 一带：「什么叫上岸我自己判断。你不要催」）。这张表不替他划线，只按他定过的次序排成几站。

## 小红帽是什么（账上的说法）

- 完整的那条路（user，总账 1.474）：保存、带对称、画一笔、转硬表面再转回来、视口画风切换、能编辑、复制进去复制出来——七样。
- 先后（user，总账 1.497）：**第一站** = 自由建模做好、小红帽的白模，不要贴图，尽快做出来；**第二站** = 贴图；**第三站** = 设计修改器（对称、细分靠它）；**第四站** = 把硬表面接回来。
- 复制进出、画风切换、导入导出在这一轮被砍掉了（欠账页），没排进哪一站；放在下面「七样里剩下的」。

## 现在站在哪（大局图上的样子）

新的程序（新页面）现在能：画布、转视角、工具栏、撤销重做、吸附的标记；自由建模的工具有选、移动、旋转、缩放、删除、拉出。**不能**：保存、菜单、任何面板、图库、同步。自由建模的命令（现在 19 条）都写在新的底层动作上，不再借老内核（11-28 改）。硬表面、画画、修改器在新的线上都没有。

## 数一下

> 2026-11-28 edited by Claude Opus 5.5：加了第 45–47 件（user「这三个问题记账」，总账 1.962）、第 48 件（总账 1.963），合计照改。
> 2026-11-28 edited by Claude Fable 5.2：第 10 件（三角形的缓存）做了，数照改。
> 2026-11-28 edited by Claude Fable 5.2：第一站「自由建模的数据怎么存」八件都做完了，下面的数和那张小表照改；别的行没重核。
> 2026-11-28 edited by Claude Opus 5.5：加第 51 件（倒角全量照 Blender，user 要交给下一个 agent）；第 12 件做了；顺手把第一站的数对上（第 11 件做了以后没改过数），1–12 都做了 = 12。
> 2026-11-28 edited by Claude Opus 5.5：第 51 件做了（user「catsup 倒角全量做完」），数照改。
> 2026-11-28 edited by Claude Opus 5.5：第 13 件做了（user「catsup 切割、环切重写 参考blender，旧设计也许过时，开始执行」），数照改。
> 2026-11-28 edited by Claude Fable 5.2：第 14 件做了前一半和转接（user「catsup 合并点、溶解重写」）；选成环、扩选、软选择没做，这一件仍算没做，数不改。
> 2026-11-28 edited by Claude Fable 5.2：第 14 件里合并、溶解、删除的命令补齐（并到没给的点上、有限溶解、溶解退化的、只删不清、删松散的）；选成环、扩选、软选择仍没做，数不改。
> 2026-11-28 edited by Claude Opus 5.5：第 14 件剩下的选成环、扩选、软选择做了（user「catsup: 加上选成环、扩选、软选择」），这一件算做了，数照改（合并、溶解那几条命令在新页面上还没有入口，写在那一行里）。
> 2026-11-28 edited by Claude Opus 5.5：加第 52 件（新命令改用数学小库）、第 53 件（每条面边都要有一行），user「记账」；数照改。
> 2026-11-28 edited by Claude Opus 5.5：第 52 件做了（数学小库 + 守卫第 25 条），数照改。
> 2026-11-28 edited by Claude Opus 5.5：加第 54 件（清扫新的线对老内核的依赖），user「记账」；数照改。
> 2026-11-28 edited by Claude Fable 5.2：第 54 件做了（新的线自己的切三角；到老内核的 import = 0），数照改。

| 站 | 一共几件 | 做了 | 没做 |
|---|---|---|---|
| 第一站：白模小红帽 | 28 | 17 | 11 |
| 第二站：带贴图 | 5 | 0 | 5 |
| 第三站：修改器 | 4 | 0 | 4 |
| 第四站：硬表面 | 4 | 0 | 4 |
| 七样里剩下的 | 3 | 0 | 3 |
| 上岸前多半还要的（算不算 user 定） | 10 | 0 | 10 |
| **合计** | **54** | **17** | **37** |

「有设计」一栏：有 = 写明了做成什么样；薄 = 只有几句；没有 = 要先设计。「批了」= user 点过头可以做。

## 第一站：白模小红帽（在新的程序里用手做出一个自由建模的白模，能存、能再打开）

### 自由建模的数据怎么存（9 件；看 `20261127-freeform-modeling/20261128-plan-from-knife66.md`）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 1 | 最底下那一层自己记「谁指着这一行」 | 做了（11-28） | 有 | 批过（先后重排过，没点头） |
| 2 | 自由建模不再自己存反查，九列变一列 | 做了（11-28） | 有 | 批过 |
| 3 | 派生的东西不进撤销记录 | 做了（11-28） | 有；用哪种办法到时候报 | 批过 |
| 4 | 编辑态只跟着「当前编辑到哪一层」走，不跟手势 | 做了（11-28） | 有 | user 指出的 |
| 5 | 不在编辑态不能改拓扑 | 做了（11-28） | 有 | 批过 |
| 6 | 步与步之间表里没有死行；旧的整样排紧退场 | 做了（11-28） | 有 | 批过 |
| 7 | 删边、删点照 Blender | 做了（11-28） | 有 | 批过 |
| 8 | 缓存的名单上记「什么时候扔」 | 做了（11-28） | 有 | 批过 |
| 53 | 「表里没有那一行的面边也算边」这条规矩要不要拿掉，改成和 Blender 一样每条面边都必须是边表里的一行：这条是照老内核读表时补「看不见的边」继承来的，转接删了之后不再非留不可（`src/freeform/ops/make-face.ts` 头上写着）。改 = 动格式和读表的地方，按 11-27 的约定先用人话给 user 讲、他看过才动。user 11-28：「记账，会讨论」「这个我马上会弄，记账」 | 没做 | 没有 | 没批（要讨论） |

### 自由建模的操作（9 件；看旧的活的总表 `20261121-big-knife-workorder.md` 末尾第 69–74 行）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 9 | 照新的底层动作写一个「插入」，和 Blender 的真实代码并排给 user 看（筑基的验收样板） | 做了（11-28：各自 + 区域都照 Blender，`mesh.insetFaces` 换到新的底层；中层加了拆角、拷贝边、并点；并排 = `20261127-freeform-modeling/20261128-inset-side-by-side.md`）。新页面上的插入工具没做（归第 12 件） | 有 | user 11-28 叫做 |
| 10 | 三角形的缓存：显示、吸附、拾取共用一份，只挪点时只补碰到的面 | 做了（11-28，Claude Fable 5.2：服务 = `src/derived-tri-mesh`，自由建模交的那一份 = `src/freeform/tri-mesh-kind.ts`，名单上 `DerivedTriMesh:mesh`；记录在计划页第七节）。性能上没做到的记在欠账页第三节「欠着的最大一块性能」下面（远期，不排） | 有（旧稿第七节重新审视过，两处改了，见记录） | user 11-28 叫做 |
| 11 | 底层动作补齐（大局图上记着十六个里七个是空壳；之后做了并点、并边、拆点、拆边，还剩几个**没核**） | 做了（11-28 核：十六个都有实现、两份底座都过测试；空壳里「设环」照 Blender 拿掉了，别的六个做了。中层五个和 Blender 逐个对过，并边两处、焊点一处对不上，照 Blender 改了；存法、列的值上的差别没改。记录 = `20261127-freeform-modeling/20261128-mid-level-vs-blender.md`） | 有 | user 11-28 叫做 |
| 12 | 挤出、插入、倒角在新的底层动作上重写；操纵手柄的挤出、键盘起手的三个键接上 | 做了（11-28：插入见上一版；挤出 = Claude Opus 5.5 照 Blender 的 bmo_extrude_face_region，`src/freeform/ops/extrude.ts` + 工具 `src/freeform/tools/extrude.ts`（左柱「挤出」、E 起手、手柄 pull 那一家、右键原地留下），探针 `scripts/probe-extrude-shot.mjs`；倒角 = 倒边 + 倒点，`src/freeform/ops/bevel.ts` + `src/freeform/tools/bevel.ts`（Ctrl+B / Ctrl+Shift+B、插入那一格里选边 / 点再拖），探针 `scripts/probe-bevel-shot.mjs`。倒角照「选项一」：Blender 的骨架、常见情形；三条以上倒边、段数 > 1 的角上补一张面，不是 Blender 那种细分的圆顶；夹宽度的量法不一样——都写在文件头。顺手修了新页面手势里右键递不到底座。没改的、看到的记在第 12 件的报告里） | 有 | user 11-28 叫做 |
| 13 | 切割、环切重写 | 做了（11-28，Claude Opus 5.5；旧设计没沿用，照 Blender 4.5 源码重写，源码拷在 `~/jupyter/third-party/blender-source/knife-loopcut/`）。**环切** = `src/freeform/ops/subdivide-edges.ts`（照 bmo_subdivide_edges_exec：图样、网格填充、平滑 + 衰减）+ `src/freeform/ops/loop-cut.ts`（走边环照 BMW_EDGERING、切照 ringsel_finish、切完边滑）；命令 mesh.cutLoop 换到新算法（t 换成 Blender 边滑的 factor，加 smoothness / falloff，选区照 SUBDIV_SELECT_LOOPCUT）。**刀** = `src/freeform/ops/face-split-edgenet.ts`（照 BM_face_split_edgenet + connect_islands，面中间孤立的一圈自动补线连出去，同 Blender）+ `src/freeform/ops/knife.ts`（照 knife_make_cuts）；老内核的 mesh.cutFace（只切一张面）换成 mesh.knife（一张刀网，可以跨面）。**新页面工具** `src/freeform/tools/knife.ts`：左柱「切割」= 一下一下点、点和点之间沿屏幕直线穿过相连的面，回车落刀（整串一步撤销，笔抬起也落），Esc / 右键不要；K 换到切割；Ctrl+R = 环切，点一下切，小窗改几刀 / 滑 / 平滑度。顺手修了中层分面：同一条命令里先分过边、再分面时，新的一半抄角上的值以前会空着。测试 test/freeform-loop-cut.test.ts 10 条、test/freeform-knife.test.ts 9 条（手算）；探针 scripts/probe-knife-shot.mjs 绿。没搬 / 和 Blender 不一样的、照搬下来 Blender 也有的毛病，写在各文件头和这一次的报告里 | 有（Blender 源码） | user 11-28 叫做 |
| 14 | 合并点、溶解重写；选成环、扩选、软选择；之后把借老内核的那层转接删掉 | **做了**（11-28，Claude Fable 5.2；user「catsup 合并点、溶解重写」；旧设计没沿用，照 Blender 4.5 的 bmo_removedoubles.cc / bmo_dissolve.cc，源码在 `~/jupyter/third-party/blender-source/bmesh-operators/`）。**合并点** = `src/freeform/ops/merge.ts`：到一个位置（mesh.mergePoints：中心 / 第一个 / 最后一个 / 坐标）、塌缩（新命令 mesh.collapseEdges）、按距离（新命令 mesh.mergeByDistance）。**溶解** = `src/freeform/ops/dissolve.ts`：溶解点 / 边 / 面，带 Blender 的选项（连带溶点、先切成尖、撕边界、角度）；从删除命令的开关拆成新命令 mesh.dissolve，mesh.deleteElements 的 dissolve 开关没有了；一样都溶不了说一句 nothingToDissolve。删除工具按住 Shift 改叫 mesh.dissolve。**中层加了「并一片面」** joinFaceRegions（Blender 的 BM_faces_join）：并两张面改成它的两张面的情形，两张面共着一串边时整串和中间的点一起去掉（以前拒，溶解点、溶解面都要用）。**转接删了**：`kernel-bridge.ts` 和命令表里跟着它的小函数没有了，新的线里没有文件再 import `src/mesh/`（守卫名单那一组拿掉，钉的数 15 → 12）。测试 test/freeform-merge-dissolve.test.ts 27 条（手算）；公共乱走带上四条新命令、文档版和内存版对拍；「溶解悄悄什么都没做」那条待办拿掉；全套绿；探针 scripts/probe-dissolve-shot.mjs 绿。和 Blender 不一样的、没搬的写在两个文件头。**同日又补（Claude Fable 5.2；user「按距离合并里并到没选中的点上那个选项。有限溶解、溶解退化的面。以及删除相关的其他东西做完。没有ux可以先不接，先把指令做完」）**：只做了命令，界面都没接。① mesh.mergeByDistance 加 unselected（接口加了一问 allPoints = 所有活着的点）；② 新命令 mesh.dissolveLimited（`src/freeform/ops/dissolve-limit.ts`，照 bmesh_decimate_dissolve.cc）、mesh.dissolveDegenerate（`ops/dissolve-degenerate.ts`，照 bmo_dissolve_degenerate_exec）；③ mesh.deleteElements 加 only（Blender 的 Only Faces / Only Edges & Faces）、新命令 mesh.deleteLoose（Clean Up › Delete Loose）；删边环不另加命令（Blender 里就是 mesh.dissolve 的边带 useVerts + faceSplit）。测试 test/freeform-delete-more.test.ts 21 条（手算），公共乱走带上、文档版和内存版对拍。记录在计划页第七节末。**选成环、扩选、软选择（同日又做，Claude Opus 5.5；user「catsup: 加上选成环、扩选、软选择」）**：照 Blender 4.5.0（editmesh_select.cc、bmesh_walkers_impl.cc、bmo_utils.cc、transform_*.cc，新下的拷在 `~/jupyter/third-party/blender-source/select-transform/`）。命令 mesh.selectLoop（边环 / 边界换着来 / 非流形的环 / 面环 / 边圈）、mesh.selectMore / selectLess（Face Step）、mesh.movePoints（软选择每个点各挪各的）；算法 `src/freeform/ops/select-walk.ts`、`select-more.ts`、`proportional.ts`。界面：选择工具 Alt 点 / Shift+Alt 翻 / Ctrl+Alt 边圈；Ctrl+小键盘加减（或 Ctrl+= / Ctrl+-）扩选缩选；移动 / 旋转 / 缩放读软选择那一组共用设置（配置表加了「几把工具共用一个值」），O 开关、[ ] 半径。测试 test/freeform-select.test.ts 15 条（手算）、探针 scripts/probe-select-shot.mjs 绿。记录在计划页第七节末。**还没有入口的**：新页面上合并、有限溶解、溶解退化的、删松散的、只删不清都没有入口（没有菜单），溶解只有删除工具按住 Shift | 有（Blender 源码） | user 11-28 叫做 |
| 15 | 零碎：吸附的底不写死成鼠标；工具配置表搬全；只给截图脚本用的口拿掉；数学库接全；移动点和删除变慢的原因查一次 | **做了**（11-28，Claude Opus 5.5；user「catsup: 零碎……」）。① **吸附的底**：规矩收进立场表 `controller/stance.ts snapsNow(设备, 锁钮, Shift)`（user「规矩放进现有的立场表，输入层保持无知，新加的只有锁钮那一个键」）；底座照这一下的样本问它，工具只问 `ctx.snaps(at)`（`ToolCtx.config.snapBase` 没了）；工作台加 `snap_lock` 键 = 右上角那颗吸附锁钮（跟文件走、新文件开着，照旧设计的 grid.on；user「ux上面已经有一个钮了，应该就是那个」），钮的界面随 UX 接。第一版让底座记「最近一次的设备」是错的，已改（27700e7e → 27685fa4）。② **工具配置表搬全**：老表 21 行全进 `src/controller/tool-config.ts`，不再引老东西（user「做彻底……老程序唯一的意义就是给你写的时候参考用的」）；画画笔的出厂值写成数、`test/tool-base.test.ts` 对着 `src/paint/brush-records.ts` 核；老表 soft 一行作废；pick、slide、空处拖改成 share。接上的：选区「自动 / 替换 / 多选」（自动 = 立场表 `multiSelectNow` 按设备）、拾取范围点 / 边 / 面（底座 `ctx.pick` 过滤）、删除 / 溶解开关、**框选 / 套索**（`src/pick pickArea`、`src/select areaCalls`、`src/tools/area-select.ts`；选择工具空处拖、移动 / 旋转 / 缩放没选区空处拖；合法归立场表 `areaModeNow`；页面画现成的 #lasso）、**沿边滑**（`src/freeform/tools/transform.ts`，照老的 solveSlide）。③ **截图口**：页面上的 `__boot` 整个拿掉（user「清理掉，做彻底」）；七个截图脚本的开头收成 `scripts/shot-kit.mjs`，只读页面上看得见的（提示行、工具栏、撤销钮），三维点 → 屏幕在脚本这边用同一个相机类算；数据核对归单元测试。七个脚本重跑全绿。④ **数学库接全**：第 52、54 件已经做完，守卫第 25 条绿；这次新写的一处（框选的拖开判定）被守卫抓到、改了。⑤ **变慢查了一次**（一万面的球，scratchpad 里临时脚本量的，没进仓）：挪全部点一次 3.4–6.5 ms（11-26 是 4.0 → 5.3）；约两成花在行号查两遍——命令层查一遍「整数、活的、不重复」，接口的 `movePoints`（`edit-mesh-on-asset.ts checkRows`）再查一遍，各建一个近一万项的集合；这就是 11-26 小弟猜的「经接口逐行查死活」，坐实了，没改（动接口归 user）。另有约一成在撤销记录（diff / buildRec / noteMany）、7% 垃圾回收；连着挪 200 下呈锯齿（每二十来下一次 11–17 ms），像撤销历史涨上去后的大回收，没深查。删除：5 张面 2–3 ms、100 张 5–6 ms、1000 张约 35 ms，随删的量涨、没有一处独大（删面、清孤点、反查的维护、落定排紧、封撤销记录各一到两成）；11-26 的 23.8 → 30 那次量的是什么没留下，对不上号。撤销一次 7–12 ms 和删多少无关：撤销后 `#reinstallDerived` 整份重建邻接（第 3 件定的「对调之后重装」，设计第 2 条允许人按一下的事过整个网格）。热路径里还有 GUID 正则检查约 3%。没做：减掉点时连着的边、面不跟着取消（Blender 会）；G G 临时开一次沿边滑（键位）；锁钮的界面 | 有 | user 11-28 叫做 **追记（11-28，Claude Fable 5.2）**：「同一批行号查好几遍」user 定了——命令层是边境、元婴的容器是免疫系统的边界、中间的接口算体内；接口成批写口的检查拿掉，重复改成抱怨（去重照做，说一句 rowsGivenTwice），行号从小到大时不建集合。规矩和做了的 = `ai-docs/20261127-freeform-modeling/20261128-handoff-row-checks-immune-boundary.md` 第八节。没有重新量。 |
| 51 | 倒角全量照 Blender 的 bmesh_bevel.cc 搬（user 11-28：「倒角我会交给下一个agent全量做blender的」）。现在的 `src/freeform/ops/bevel.ts` 是「选项一」：Blender 的骨架 + 常见情形，文件头写了和 Blender 不一样的三处——三条以上倒边、段数 > 1 的角只补一张面（Blender = build_vmesh 细分的圆顶）、夹宽度的量法（Blender = clamp_overlap）、只有一种截面（没有 profile / miter / 几种宽度量法）。命令 mesh.bevelEdges / mesh.bevelPoints 和工具 `src/freeform/tools/bevel.ts` 已接好，换算法不用动它们；手算测试 test/freeform-bevel.test.ts、探针 scripts/probe-bevel-shot.mjs。另：倒角时工具条还露着插入的开关（同一格），一起看 | 做了（11-28，Claude Opus 5.5）：`src/freeform/ops/bevel.ts` 换成照 Blender 4.5.0 bmesh_bevel.cc 逐个函数搬（函数名后注 Blender 原名），截面 `bevel-profile.ts`、几何小函数 `bevel-math.ts`，源码拷在 `~/jupyter/third-party/blender-source/bmesh-tools/`。三处差别都补上了：角上的细分圆顶（adj_vmesh / cubic_subdiv / tri_corner / 方块角 / 管子 / square_out / square_in / cutoff）、clamp_overlap（默认关，同 Blender）、全部截面和宽度量法、斜接、沿边滑和宽度统一、标接缝 / 标硬边、边的值照 Blender 抄（命令层按名字写）。没搬：倒角权重 / 顶点组、加硬法向 / 面强度、贴图坐标插值（网格没有这几样列）；自定义截面只有折线。命令 mesh.bevelEdges / mesh.bevelPoints 收 Blender 的全套参数，落定后的小窗全套。测试 test/freeform-bevel.test.ts 23 条（方块 1–4 段的点边面个数和 Blender 一样、球面误差 < 1 cm 等），公共乱走随机带上新参数，全套绿；探针 scripts/probe-bevel-shot.mjs 绿。工具条：user 11-28 定「让工具条跟着这一下要做的事换」= 配置表选项多一句 forSelection（选区的样子：有面 / 没面有边 / 只有点 / 空），插入那一格有面、空露插入的五个，有边露倒边一套、只有点露倒点一套（倒角设置拖之前就生效） | 有（Blender 源码） | user 11-28 说要做 |
| 52 | 自由建模的命令改用数学小库：`src/freeform` 里约一百处直接用 Math 的开方、三角函数（倒角、内插、溶解、软选择、刀、加基本体、显示几何……），所以同一个操作在不同设备上算出来不保证逐位一样；以前说「等老内核重写」，老内核 11-28 不借了，原因换成了新命令（和第 15 件里「数学库接全」相关）。user 11-28：「这个我马上会弄，记账」 | 做了（11-28，Claude Opus 5.5；user「catsup: 新命令改用数学小库。做完之后再彻查一下还有什么别的用了不同机器上可能不一样的数学」「这些写法以后做一个守卫」）：`src/freeform` 22 个文件的 hypot / sin / cos / pow / atan2 / acos / asin / log 全换成 `lib/exact-math`，`(…) ** 2` 换成乘法；彻查之后把新的线（tsconfig 收的 + 它 import 到的）里别的也换了：相机、吸附、轴锁、量角器、变换手柄、单位刻度、触屏手势判定、一开始的相机（这个存进文件）、`lib/expansion` 里的 `2 ** 26`。守卫 = `test/exact-math-switch.test.ts` 第 25 条：范围从 tsconfig 的 include 出发顺着 import 走，豁免只有数学小库自己、渲染引擎 `src/minccino`、画画内核拷贝、老的自由建模内核 `src/mesh`、第三方，外加点名的 `src/kernel/geom.ts`、`src/kernel/cdt.ts`（经 `src/format/triangulate.ts` 借来切三角，只进显示和吸附形状；它们改引小库会撞翻译层守卫的「不许自己加往里的 import」，留给 user 定）。随机也统一了（user 11-28「随机也全家统一一下」「我说的是三维仓新代码」「和之前守卫的范围一致」）：新的线里唯一的随机来源 = `lib/exact-math/random.ts seededRandom`（mulberry32，带种子、每台机器一样），自由建模变换的随机衰减从它取（种子写死 0x5eed）；守卫第 25 条加拦 `Math.random`（GUID、盐用 crypto，不拦），第 26 条钉生成器的位。全套 558 绿；探针没跑 | 做了 | 有 | user 11-28 说要做 |

### 新的程序的壳、存盘、收尾（5 件）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 16 | 存盘之前先收掉「做得出来却存不出去」的七种状态（大局图文件库那一格记的） | 没做 | 没有（只有清单） | 没批 |
| 17 | 接持久化：新建、打开、保存进菜单；接图库和网盘（先和写歌、画画对「有库」「没库」两种模式） | 没做 | 薄（旧总表第 75 行） | 没批 |
| 18 | 测试收紧一轮（随机乱走改成抽奖等；统筹要先系统地找收紧的机会写给 user） | 没做 | 没有 | 没批 |
| 19 | 收尾：守卫并成一份；老的壳、老的自由建模内核、没人用的库清掉 | 没做 | 薄（旧总表第 76 行） | 没批 |
| 46 | 自由建模里「前提由谁查」定一个主人：现在「这一行还活着吗」「给了两遍」「参数的样子」三类在命令、中层、底座三层都查，拓扑前提有几条中层和底座各查一遍；每加一个底层动作就照抄一遍（2026-11-28 记，总账 1.962；查错的七类见那一条） | 没做 | 没有 | 没批 |
| 47 | 自由建模底座的注释过时：`base.ts`、`edit-mesh-in-memory.ts`、`edit-mesh-on-asset.ts` 头上还写「行号只增」「反查走三圈」，八件事做完之后都不是了（2026-11-28 记，总账 1.962） | 没做 | 不用 | 没批 |
| 49 | 列的继承规则从程序里那张按列名的表（`src/freeform/kernel/provenance.ts`）搬进每一列自己的声明（跟着这一列进文件）；中层和几何算法不再认识任何列名，只说几何上的来历（user 11-28，总账 1.964；计划页第二节第 11 条）。没有声明的列怎么办、声明放在文件哪里，做之前问 user | 没做 | 薄 | 方向 user 定了，做没批 |
| 50 | 边的继承规则照 Blender 简化（Claude Opus 5.5 11-28 的推荐，user 让记账，「改不改由你定，现在先不动」）：照抄只管「照着一个」、本来不用规则；规则只在三种情况用得上——几条并成一条、凭空挨着长出来、夹在几个之间。边不会夹在之间、新长的边一律空着，所以边只剩「并成一条」：照 Blender，留下的那条保留自己的值，几条不一样就说一声；现在棱 / 平滑 / 不画线 / 藏的「都有才算」、接缝的「有一个就算」可以退场，声明里边的那一栏可以没有。离不开声明的只有两样：角上的连续数（UV）要不要按比例混；凭空挨着长出来时跟不跟旁边（材质跟、藏的标记不跟）。和第 49 件一起做 | 没做 | 薄 | 没批（user 先不动） |
| 48 | 显示用的几何搬出自由建模引擎（user：「显示用的几何不应该归自由建模引擎管」）：现在 `src/freeform/display-geometry.ts` 270 行 + `display.ts` 33 行（切三角、法向、平滑、交给引擎的线）住在引擎里；它原来在 `src/workpiece-view/`，是 11-26 第 47 刀「几何引擎收窄·下」搬进来的。和第 10 件（三角形的缓存，显示、吸附、拾取共用、两种建模都用）是一回事的两面，搬到哪、怎么分归 user 定（2026-11-28 记，总账 1.963） | 没做 | 没有 | 没批 |
| 54 | 清扫新的线对老内核的依赖（user 11-28：「记账，我马上应该把对老内核的依赖好好的清扫一下」）。起因 = 第 52 件：新的线给凹的面切三角走 `src/format/triangulate.ts`（翻译层登记册 #4），它借老内核的 `src/kernel/geom.ts`（planeBasis / planeOfRing / projectToPlane）和 `src/kernel/cdt.ts`（delaunayFlips），这两份又带进 `src/kernel/exact/predicates.ts`、`lattice.ts`。geom.ts、cdt.ts 里还有原生的 `Math.hypot` / `Math.atan2` / `** 2`（凹面切法在两台机器上极少数情况下可能不同；三角形只进显示和吸附形状，不进文件不进命令）；它们改引数学小库 = 老程序往新的线多两条 import，翻译层守卫（`test/workpiece-view-imports-guard.test.ts` 往里那一组）不许自己加，所以 11-28 没换，在数学守卫（`test/exact-math-switch.test.ts` 第 25 条 EXEMPT）里点名豁免了这两个文件。清扫时：切三角搬进库（#4 的去向）或换成新的线自己的，用数学小库；做完把 EXEMPT 里这两行删掉、翻译层 #4 那一组降到 0。顺带一起看：往外还剩 #3（渲染引擎的接口，正经接缝）、#5（画画内核），往里 #7（老程序引控制器的 43 个文件），和第 19 件「老的自由建模内核 `src/mesh` 删掉」（数学守卫也豁免着它） | 做了（11-28，Claude Fable 5.2；user「catsup 清扫新的线对老内核的依赖 然后剩下的数学小库和随机库该接的也接一下，先勘探，为什么还会有依赖」）。勘探：新的线到老内核只剩这一条链；留下的原因 = 11-26 抄向量小函数时只抄了一半（求平面、投影、翻边没抄，精确定向判定抄了没开放），而老的那两份两个世界共用、谁也改不了。做法：新的线自己立一份 `src/freeform/kernel/triangulate.ts`（耳切 + 翻边照老的算法；开方、定向判定从数学小库拿；法向由面几何给，不再自己求平面；只有一个环，没有洞），`lib/exact-math/vec3.ts` 的 `orient2dD` 对外开放；老的 `src/format/triangulate.ts`、`src/kernel/geom.ts`、`cdt.ts` 一字没动，留给老程序。数学守卫第 25 条的两行点名豁免删了；翻译层 #4 清零，多一条 #10「第三方的耳切」（新的切三角直接引 vendored earcut，总数 12 不变）；tsconfig 不再收 `src/format/triangulate.ts`。测试里自抄的随机数五份（`undo-contract.ts`、`document-walk-kit.ts`、`catsup-file-walk`、`freeform-atoms`、`undo-touch-reference`）改用 `seededRandom`。测试 `test/freeform-triangulate.test.ts`。没动的：#3、#5、#7 和第 19 件照旧；老测试 `knife-bend.test.ts`、探针 `probe-undo-fuzz.mjs` 里自抄的随机数没换（老程序那一头的） | 薄 | user 说他马上弄 |

## 第二站：带贴图的小红帽

（要什么数据做过预检：`20261123-texture-paint-data-needs.md`——十四样里新地基已有位置的六样。）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 20 | 材质和贴图这两样东西放进新的地基；属性怎么进材质（材质纪元从这里起头，user 定的） | 没做 | 没有 | 没批 |
| 21 | 展开贴图（UV） | 没做 | 旧的线上有，新的没有 | 没批 |
| 22 | 画画接到新的线：一笔落到贴图上、进撤销（画画内核是从画画软件拷来的，不改） | 没做 | 旧的线上厚，新的没有 | 没批 |
| 23 | 抄一样东西时带上它那块字节（现在带着画的贴图抄不全） | 没做 | 没有 | 没批 |
| 24 | 新的程序里画画的工具和界面 | 没做 | 没有 | 没批 |

## 第三站：修改器（对称、细分靠它）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 25 | 修改器的设计（user 做，统筹不先设计；已定的只有：对称只有一半是真的、分两层） | 没做 | 没有 | — |
| 26 | 对称：镜像编辑、强行对称、对称对齐（要什么数据预检过：`20261123-mirror-data-needs.md`） | 没做 | 没有 | 没批 |
| 27 | 细分 | 没做 | 没有 | 没批 |
| 28 | 贴图跟着模型自动重新展开 | 没做 | 没有 | 没批 |

## 第四站：硬表面接回来

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 29 | 硬表面的几何在表里怎么放（要先和 user 谈；预检说十三样里五样放不进现在的表：`20261123-hard-surface-data-needs.md`） | 没做 | 没有 | — |
| 30 | 硬表面直接在新的表上写（老内核只当对标） | 没做 | 没有 | 没批 |
| 31 | 自由建模和硬表面来回转（七样之一） | 没做 | 没有 | 没批 |
| 32 | 硬表面的对齐、推理引擎接上（自由建模的吸附已接） | 没做 | 有预检 | 没批 |

## 七样里剩下的（这一轮砍掉了，没排进哪一站）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 33 | 画风切换：「现在用哪种画风」住在哪（画风的数据在引擎里都在） | 没做 | 没有 | 没批 |
| 34 | 复制、粘贴：一部分几何搬进另一个物体时表怎么合并、号怎么重新对 | 没做 | 没有 | 没批 |
| 35 | 口岸：把别的文件里的东西带进来、更新、变成自己的；导入导出别的软件的格式（蓝本有，底层有四处已知接不住） | 没做 | 有蓝本 | 没批 |

## 上岸之前多半还要的（算不算在「上岸」里，user 定）

| # | 事 | 做了没 | 有设计 | 批了 |
|---|---|---|---|---|
| 36 | 摆放的工作台和物体的面板（九条部件的命令有了，界面没有） | 没做 | 旧的线上有 | 没批 |
| 37 | 「现在在哪一层、选中了谁、层的眼睛」这些状态的住处（现在不跟着撤销走） | 没做 | 没有 | 没批 |
| 38 | 修改锁接上（底层的门有了） | 没做 | 家族标准有 | 没批 |
| 39 | 老程序里有的界面搬到新的壳：层级窗口、物体窗口、右键菜单、视图挂件、尺规、修复、参考窗、崩溃恢复…… | 没做 | 旧的线上有 | 没批 |
| 40 | 步行和 VR 接到新的线 | 没做 | 新的线上没有 | 没批 |
| 41 | 欠账页第二节「省事的写法」十条里还没还的 | 没做 | 各条不一 | 没批 |
| 42 | 文件格式下一版（开之前要问 user 三件） | 没做 | 没有 | 没批 |
| 43 | 上一代留下的三个库删掉（约六千五百行） | 没做 | 不用 | 没批 |
| 45 | 自由建模底座的第二份实现（纯内存那份，244 行，只有公共乱走和照 Blender 删除两份测试在用，拿来对拍）删不删：**user 定了白模上岸之后再考虑**（2026-11-28，总账 1.962） | 没做 | 不用 | 等白模上岸 |
| 44 | 合回主线、发开发版 | 没做 | — | 到时候问 |

## 不在这张表上的（记着，上岸之后）

把 three 换成自己写的；动画、绑骨、表情；大世界和跨文件引用；愿望单（高斯泼溅、三维里的笔迹、体素）。

性能的远期账（user 11-28 让记；2026-11-28 Claude Fable 5.2）：拖动时显示和吸附还有哪几处随整个网格走，七条，在欠账页 `20261123-v2-debt-ledger.md` 第三节「欠着的最大一块性能」下面。

## 这张表自己的毛病（整理的人照实说）

- 是照图和账整理的，没有逐条对代码。第 11、16、41 三行里的数是别的文件里记的，没重新数。
- 第二站往后每一件都很粗，一件里面可能是好几个想法；到了那一站要重新拆。
- 「有设计」一栏是整理的人看文件有没有判断的，不是 user 认可的意思。
