# 翻译层的户口（登记册）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 0916a3d8
> user 11-21 晚：「翻译层有户口 这个制度现在就设立，包括ora的翻译层的问题，这个可以当作一个监测指标」（总账 1.377）
> 这一页是给人看的。机器看的那一份是守卫测试里写死的名单（`test/workpiece-view-imports-guard.test.ts`，第七刀之三把它扩到整条新的线）。两边对不上，以守卫为准、这一页跟着改。

## 规矩

1. **什么算翻译层**：同时知道两个世界的代码。「新的线」是一个世界；老程序、画画内核的拷贝、老的文件格式库、引擎，各是一个世界。
2. **新的线是这十七个文件夹**：`lib/document`、`lib/asset-commands`、`lib/command-registry`、`lib/derived`、`lib/undo`、`lib/commands`、`lib/expansion`、`lib/exact-math`、`lib/binary-layout`、`src/workpiece-view`、`src/paint-blob`、`lib/gesture-policy`、`lib/asset-workpiece`、`lib/catsup-file`、`lib/dependency`（和户口守卫里的 `LINE` 一一对上；edited 2026-11-23 by Claude Opus 5.5，Catsup小弟；edited 2026-11-24 第二十刀加 `lib/asset-commands`；edited 2026-11-25 第二十一刀加 `lib/document`）。
3. **每一处都要有户口**：住哪、两头各是谁、多少行、去向。没有户口的跨世界 import，守卫红。
4. **新增一处不许自己加**：施工的会话停下来报，统筹转给 user。
5. **监测指标**：下面那张表的条数和行数。每一刀的报告里带一句「户口有没有变」。

## 现在在册的（11-21 夜，大刀第零刀之后）

| # | 是什么 | 住哪 | 两头 | 多大 | 去向 |
|---|---|---|---|---|---|
| 3 | 喂引擎的那一头 | `src/workpiece-view/scene-source.ts`、`display-geometry.ts`（大刀第四十七刀搬到 `src/freeform/display-geometry.ts`，同一条 import），2 条 import（`mirror.ts` 第三十一刀搬去 `test/source-mirror.ts`）（第三十二刀加的转接 `stream-adapter.ts` 第三十三刀删了） | 工件 ↔ 引擎的接口（`src/minccino/contract/scene-source.ts`，42 行） | 530 行 | 正经的接缝，留着 |
| ~~4~~ | ~~老的切三角~~ | 2026-11-28 拿掉（上岸表第 54 件，Claude Fable 5.2）：新的线有了自己的一份 `src/freeform/kernel/triangulate.ts`（耳切 + 翻边，开方和定向判定都从数学小库拿），不再 import `src/format/triangulate.ts`，也就不再带进老内核的 `geom.ts` / `cdt.ts` / `exact/*`。老的那几份原样留给老程序，老程序删的时候一起走 | — | 0 条 | 没了 |
| 10 | 第三方的耳切 | `src/freeform/kernel/triangulate.ts` 的 1 条 import（2026-11-28 上岸表第 54 件：以前经老的切三角间接用，现在直接用；Claude Fable 5.2 登记，已告诉 user） | 新的线的切三角 → `src/vendor/earcut/earcut.js`（第三方库，只有加减乘除和比较） | 1 条 | 正经的接缝，留着 |
| 5 | 画进撤销库 | `src/paint-blob/painting.ts`，5 条 import | 画（撤销库里的一个 blob）↔ 画画内核的拷贝（工件、封步、令牌、撤销步、ora 编解码，五个文件） | 349 行 | 施工单第二刀批的这一处（新的线里唯一 import 内核的文件）；长期留着（设计里定的唯一一处 import 画画内核的地方） |
| ~~6~~ | ~~老的自由建模内核~~ | ~~`src/freeform/kernel-bridge.ts`~~ | ~~新的表 ↔ 老内核 `MeshKernel`~~ | 0 | **2026-11-28 退了**：转接删掉，新的线里没有文件再 import `src/mesh/`（上岸表第 14 件）。老内核本身留给老程序，老程序清掉时一起删 |
| 7 | 老程序引控制器的表 | 老的 `src/app`、`src/editor` 里 21 个文件（往里；11-26 `src/app/input-dom.ts` 进了新的线，22 → 21） | 老程序 → `src/controller`（键位、立场、手感、放置……这几张表，大刀第三十八刀进了新的线） | 22 个文件 | 老程序的文件、不在编译里；以后要么搬进新的线、要么删掉，降到 0（统筹 11-26 定） |
| 8 | 老程序引接过来的界面零件 | 老的 `src/app` 里 16 个文件 + `src/store-ui.ts`，共 17 个（往里；2026-11-26 小刀「改工具选项的那一条界面」） | 老程序 → 新的线接过来的七个界面零件：`src/app/ui/` 的 field-control、select-field、notice、popup-menu、choice-layer、icon 和 `src/app/input-dom.ts`。零件原地不动、不拷，算新的线的文件（统筹 11-26 定：总账「界面零件用现成的，只换中间的编辑器」）；field-control 原来引老编辑器的两行（类型、单位）改引新的线里那一份（`src/controller/tool-config.ts`、`src/controller/units.ts`），页面上只有一份单位状态 | 17 个 | 老程序搬进新的线或删掉，降到 0 |

不在新的线里、记一笔的：老程序里 `src/paint/`（4,521 行）是老程序和画画内核之间的那一层；测试里拿老版本当标准答案的那些。

## 变动记录

- 2026-11-21：建册，五处。
- 2026-11-21 晚：补第 6 处。建册时统筹漏了它，小弟做守卫时查出来的（第七刀之三）。它不是新写的代码。守卫现在的数：往外 11 条 import，往里 16 个文件。守卫里第 6 处那一组的组名还写着「登记册上还没有」，下一刀顺手改。
- 2026-11-21 夜：第 5、6 处跟着那两个目录删了（大刀第零刀：`tools/convert-legacy/`、`lib/file-format/`；Claude Opus 5.5，Catsup小弟）。剩四处，全是往外的。守卫现在的数：往外 11 条 import，往里 0 个文件。
- 2026-11-22：`lib/undo`（大刀第一刀新写的撤销库）进新的线，八个文件夹；守卫名单跟着加（大刀第一刀的账 ⑧；Claude Opus 5.5，Catsup小弟）。它不 import 文件夹外面的任何东西，也没有外面的文件 import 它，所以没有新的一处，表不变。守卫的数不变：往外 11 条 import，往里 0 个文件。
- 2026-11-22：`src/paint-blob`（大刀第二刀新写的「画」）进新的线，九个文件夹；第 5 处是新的一处，施工单第二刀第 5 节定的（Claude Opus 5.5，Catsup小弟）。守卫现在的数：往外 16 条 import，往里 0 个文件；另加一条：`src/paint-blob` 往外只许指向 `lib/undo/index.ts` 和 `src/paint/kernel/`。内核那边的两条守卫（`paint-kernel-guard` ②、`paint-kernel-surface` 白名单）也只放行这一个文件、多三个名字。
- 2026-11-22：`lib/asset-workpiece`（大刀第四刀新写的三维的工件）进新的线；它往外只 import `lib/undo/index.ts`（线里），没有外面的文件 import 它，所以没有新的一处，表不变（Claude Opus 5.5，Catsup小弟）。守卫的数不变：往外 16 条 import，往里 0 个文件；另加一条：`lib/asset-workpiece` 往外只许指向 `lib/undo/index.ts`（施工单第四刀第 6 节）。
- 2026-11-22：`lib/catsup-file`（大刀第五刀新写的文件库）进新的线；它往外只 import `lib/undo/index.ts`、`lib/asset-workpiece/index.ts`、`lib/binary-layout/index.ts`（都在线里），没有外面的文件 import 它，所以没有新的一处，表不变（Claude Opus 5.5，Catsup小弟）。守卫的数不变：往外 16 条 import，往里 0 个文件。
- 2026-11-22：户口守卫多四条（大刀第五刀第 5 段）：`lib/catsup-file` 往外只许那三个 `index.ts`；`lib/` 和 `src/` 里 import `lib/binary-layout` 的只许 `lib/catsup-file` 和老的 `lib/workpiece`；`lib/catsup-file` 的禁词；`test/catsup-file*.ts` 不碰老样本、只经 `index.ts`（写明的例外一个：`test/catsup-file-format.test.ts`，只许减）。表不变，守卫的数不变（Claude Opus 5.5，Catsup小弟）。
- 2026-11-23：`lib/dependency`（大刀第十二刀新写的「引用这一组服务」）进新的线，十三个文件夹；施工单这一刀漏写「进名单」，统筹 11-23 补定（Claude Opus 5.5，Catsup小弟）。它往外只 import `lib/asset-workpiece/index.ts`（只要类型）、`lib/undo/index.ts`（只要类型）、`lib/expansion/index.ts`（只拿 `partsOf`），都在线里；没有线外的文件 import 它，所以没有新的一处，表不变。守卫的数不变：往外 16 条 import，往里 0 个文件。它自己往外只许哪几个出口由 `test/dependency.test.ts`（这一刀测试第 6 条）管，户口守卫里不另加一条。顺手：规矩第 2 条以前停在九个（第三、四、五刀进线的 `lib/gesture-policy`、`lib/asset-workpiece`、`lib/catsup-file` 只记了变动记录、没补进这一条），这次照守卫的 `LINE` 补齐。
- 2026-11-23：`lib/derived`（大刀第十六刀新写的算出来的表的公共零件：两头能查的次数表、表的看护）进新的线，十四个文件夹；它往外只 import `lib/undo` 的类型，`lib/dependency`、`lib/expansion` import 它，都在线里，没有新的一处。当时漏记，11-24 补（Claude Fable 5.2）。
- 2026-11-24：`lib/asset-workpiece` 往外多 import 一样 `lib/derived/index.ts`（大刀第十七刀：工件带一张算出来的表的名单）。线里的，没有新的一处；守卫 `test/workpiece-view-imports-guard.test.ts` 已经放进去（小弟）。
- 2026-11-24：`lib/command-registry`（大刀第十八刀新写的命令的登记册）进新的线，十五个文件夹；它往外只 import `lib/undo/index.ts` 和 `lib/asset-workpiece/index.ts`（拿 `isGuid`），`lib/expansion`、`lib/dependency` 对它只 import 类型，都在线里，没有新的一处。守卫的名单小弟第 1 段加的。
- 2026-11-24：`lib/asset-commands`（大刀第二十刀新写的底层命令：照工件写的面一一对应，`asset.remove` 从 `lib/dependency` 搬来）进新的线，十六个文件夹；它往外只 `import type` 工件和登记册，测试和 `scripts/gen-commands.mts` import 它，没有新的一处。守卫的名单和「只许 import type」那一条小弟第 3 段加的（Claude Opus 5.5）。
- 2026-11-25：`lib/document`（大刀第二十一刀新写的唯一的装配口：照登记单造命令表、规矩、表，再经文件库造工件；手势的八个口）进新的线，十七个文件夹。它往外只 import 线里别的库的出口（`lib/asset-workpiece`、`lib/undo`、`lib/command-registry`、`lib/catsup-file`、`lib/dependency`、`lib/expansion`、`lib/asset-commands`、`lib/derived`），没有新的一处；**线里别的库不许 import 它**，`lib/`（除了它和 `lib/catsup-file`）、`src/`、`scripts/` 里不许自己 `new PartGraph(` / `new DependencyGraph(`、叫 `partRules(`，三个量的脚本（`scripts/json-batch-profile.mts`、`scripts/json-in-place-measure.mts`、`scripts/scene-drag-measure.mts`）这一刀不搬、点名放过。线外 import 它的现在有测试和 `scripts/gen-commands.mts`。守卫在 `test/workpiece-view-imports-guard.test.ts` 末尾那一组，小弟第 4 段加的（Claude Opus 5.5）。
- 2026-11-26：新的一处 #6 = `src/freeform/kernel-bridge.ts`（大刀第二十九刀：老的自由建模内核接到新的表上），`src/freeform` 进新的线，十九个文件夹。往外两条 import：`src/mesh/mesh-kernel.ts`（老内核 `MeshKernel`）、`src/mesh/reserved-columns.ts`（按名字读写保留名的小函数；统筹 11-26 定：不直接问内核的列）；老内核的操作（`src/mesh/ops/`）只有测试 import。统筹的定义第 1 节点名「照画的那个先例登记进守卫的名单」；守卫往外的数 16 → 18。去向：留着，`src/mesh` 搬家另说。（Claude Opus 5.5，Catsup小弟）
- 2026-11-26：#6 再加两条往外（大刀第三十刀，施工单定的十二条 mesh.* 命令各跑一条现成的老内核操作）：`src/freeform/commands.ts → src/mesh/ops/index.ts`（操作的总出口）、`src/freeform/commands.ts → src/mesh/edge-smooth.ts`（老的边标记规矩 markEdges / isMarked）；往外的名单 18 → 20 条。老内核和这两个文件一行没改。（Claude Opus 5.5，Catsup小弟）
- 2026-11-26：#6 再加四条往外（大刀第三十四刀，统筹 11-26 点头；Claude Opus 5.5，Catsup小弟）：相机的数学和指针的度量原样 `git mv` 进 `src/view/`，`src/view`、`src/pick` 进新的线，二十一个文件夹。它们借的照旧引：`src/view/camera.ts → src/kernel/geom.ts`（向量小函数）、`src/view/camera.ts → src/scene/xform.ts`（纯矩阵，follow 用）、`src/view/camera.ts → src/kernel/kernel.ts`、`src/view/pointer-frame.ts → src/kernel/kernel.ts`（都只是 Pt3 的类型）。去向：统筹记在欠账页，内核重写完之后清点旧代码时一起处理。`src/pick` 往外没有。
- 2026-11-26：#6 再加十一条往外（大刀第三十六刀，施工单「第三十六刀」点名许可；Claude Opus 5.5，Catsup小弟）：吸附和对齐写进 `src/snap/`（能吸的样子、摆放、硬表面对齐 `align/`、自由建模 `freeform.ts`，`increments` / `intent` / `hysteresis` 原样搬来），`src/snap` 进新的线。十一个文件各引 `src/kernel/geom.ts`（向量小函数、平面、`COPLANAR_TOL_DEFAULT`、`Pt3` 的类型），一个文件一条。去向同第三十四刀那一组：内核重写完之后清点旧代码时一起处理。要是想收成一条，可以让一个文件转出、别的都从它拿——这一刀没这么做（等统筹定）。
- 2026-11-26：大刀第三十一刀删了 `lib/workpiece`、`lib/commands`、`lib/undo-tables`、`lib/gesture-policy`（只有测试在用）；第 1 行（嵌着的画）、第 2 行（撤销库踩着画画内核）跟着库没了，往外的名单 20 → 13 条。edited by Claude Opus 5.5（Catsup小弟） 第三十一刀戊又把 `src/workpiece-view/mirror.ts` 搬去 `test/source-mirror.ts`（只有测试用），往外 13 → 12 条。
- 2026-11-26：大刀第三十二刀加转接 `src/workpiece-view/stream-adapter.ts`（#3 往外 12 → 15 条；显示那一头出文件夹 7 → 10 行，出口多两个：块流、几何的类型）。过渡用，接口重写时删。统筹 11-26 同意登记。
- 2026-11-26：大刀第三十三刀删了转接 `stream-adapter.ts`（渲染器直接拉 `SceneSource`），#3 往外 15 → 12 条，显示那一头出文件夹 10 → 7 行。edited by Claude Opus 5.5（Catsup小弟）
- 2026-11-26：`src/controller`、`src/tools` 进新的线（大刀第三十八、三十九刀，统筹 11-26 定；Claude Opus 5.5，Catsup小弟）。往外 #6 加四条 `src/kernel/geom.ts`（`src/controller/lock-drag.ts`、`src/tools/{base,tool,transform}.ts`），27 → 31 条；`src/controller/units.ts → src/format/unit-systems.ts` 不登记，`unit-systems.ts` 原样拷进 `src/controller`（它不 import 任何东西，老的那一份老程序清掉时删）。新的一处 #7 = 往里 22 个文件，0 → 22，只许降。
- 2026-11-26：大刀第三十九刀「页面起来」，统筹 11-26 定；Claude Opus 5.5，Catsup小弟。产品的新总接线 `src/app/boot.ts`、界面的同步点 `src/app/ui-sync.ts`、手势路由 `src/app/pointer-route.ts`、工作台 `src/workbench/` 进新的线（名单上可以写单个文件）。#3 往外加三条：boot.ts → 引擎的渲染器、标记契约、叠加层类型（31 → 34），和开发页 `scripts/engine-view/main.ts` 同一个角色。「document 是唯一装配口」只放过 boot.ts 一个文件，因为 document 是从这里递进去的。
- 2026-11-26：#6 少一条往外（大刀第四十刀；Claude Opus 5.5，Catsup小弟）：`mesh.setEdgeMarks` 换成新内核的「写值」（`src/freeform/kernel/atoms.ts`），手标三档的规矩原样搬进 `src/freeform/commands.ts markValues`，`src/freeform/commands.ts → src/mesh/edge-smooth.ts` 这一条没了，往外的名单 34 → 33 条。`mesh.fillFaces` 的规矩（填洞 / 造一张面 / 顺着填）原样搬进 `src/freeform/kernel/make-face.ts`，只问原子。新写的 `src/freeform/kernel/`（邻接、原子、来历、填面规矩）只 import 线里的 `lib/mesh`、`lib/undo`、`lib/asset-workpiece`，不往外。`src/freeform/commands.ts → src/mesh/ops/index.ts` 留着，给还走转接的七条命令和溶解用。
- 2026-11-26：#6 再加两条往外（大刀第四十刀之二「拉出」，统筹 11-26 批，同第三十八、三十九刀那四条：借老内核里纯向量的小函数；Claude Opus 5.5，Catsup小弟）：`src/controller/protractor-geom.ts`、`src/tools/create.ts` 各引 `src/kernel/geom.ts`，33 → 35 条。另外三样是原样拷来、不登记（拷来的只 import `src/kernel/geom.ts` 或什么都不 import，老的那一份老程序清掉时删）：工具的选项表和 `ToolConfig` 类 → `src/controller/tool-config.ts`（表里只有 create 一行）；量角器的 `angleAbout` / `axisAlignAngle` → `src/controller/protractor-geom.ts`；`worldPerPx` → `src/view/camera.ts`。基本体的人话名字和尺寸换算（老的 `src/mesh/ops/primitives.ts`）拷进 `src/tools/create.ts` 文件里。统筹记的欠账：清点旧代码那一刀把 `src/kernel/geom.ts` 里纯向量的那部分拷进新的线，这一类登记一起清零。
- 2026-11-26：#6 少二十一条往外（小刀「向量小函数接上数学小库」，统筹 11-26；Claude Opus 5.5，Catsup小弟）：`src/view`、`src/snap`、`src/controller`、`src/tools` 借老内核 `src/kernel/geom.ts` / `src/kernel/kernel.ts` / `src/scene/xform.ts` 的向量小函数、`Pt3`、矩阵那三样，改引新写的 `lib/exact-math/vec3.ts`（线里；照老的同名抄，开方从数学小库拿；`pointInRing` 牵着的精确判定一起拷进来）。往外 35 → 14 条，#6 只剩 `src/freeform` 那三条。
- 2026-11-26：第 8 处「老程序引接过来的界面零件」（往里；小刀「改工具选项的那一条界面」，统筹 11-26 定：界面零件是拿来用的那一份，原地接进新的线、不拷）。新的线多了 `src/app/tool-strip.ts` 和七个界面零件；`src/app/ui/field-control.ts` 改两行 import（老编辑器的类型、单位 → 新的线里那一份）。往外照旧 14 条（零件往外只引 `src/controller`，在线里）；往里 22 → 38：`src/app/input-dom.ts` 进了线、离开 #7（21），引这七个零件的老文件 17 个进 #8。守卫的往里条数照旧只许降，加一条例外：接过来一个现成零件时可以涨、组名写明是哪个零件（Claude Opus 5.5，Catsup小弟）。
- 2026-11-26：画风那一层 `src/look`（`aux.ts` + `stroke-font.ts`）原地接进新的线（大刀第四十二刀「操纵手柄」第 1 步，统筹 11-26 定路、同意户口；Claude Opus 5.5，Catsup小弟）。#3 往外加两条（`src/look/aux.ts`、`src/look/stroke-font.ts` → `src/minccino/index.ts`：叠加层的类型、调色板、画风预设），14 → 16；第 9 处「老编辑器引接过来的画风那一层」（往里五个：`src/editor` 的 highlight、overlay-lines、overlay、view-state、world-labels），38 → 43，老编辑器删掉时降到 0。
- 2026-11-27：#3 少一条往外（大刀第五十四刀第 4 条，统筹 11-27；Claude Opus 5.5，Catsup小弟）：选中的标记那一份从 `src/app/boot.ts` 搬进 `src/workpiece-view/selection-marks.ts`（`HeldSelectionMarks`，名单上一行），boot 不再引 `src/minccino/contract/render-provider.ts` 的 `Mark` 类型。往外 16 → 15 条。
- 2026-11-28：#6 整组退了（Claude Fable 5.2，上岸表第 14 件前一半：合并点、溶解换到新的底层动作，`src/freeform/kernel-bridge.ts` 和命令表里引老内核的三条删掉；守卫往外 15 → 12）。这一行当时没跟着改，同日补记；新代码注释里拿「转接」当参照的几处一起改掉。edited by Claude Opus 5.5 2026-11-28
- 2026-11-29：#3 多一条往外（上岸表第 102 件「渲染引擎会画网格的点，点的样子归画风」，user 11-28 夜「同意，做」；Claude Opus 5.5）：画风那一层新写的点的画法表 `src/look/points.ts` → `src/minccino/index.ts`（引擎的 `PointLook`、`PointSlot`、`OverlayCtx` 类型），和 `aux.ts` 同一种接缝。往外 11 → 12 条。登记之后报给 user。
