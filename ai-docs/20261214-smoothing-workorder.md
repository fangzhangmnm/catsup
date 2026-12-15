# 平滑工单

> created 2026-12-14 by Claude Opus 5.5 · as-of v0.23.131 / 2026-12-14
> 来历：家族根开的会话，user 12-14：「CatsUp 麻烦死了，加一个auto smooth的修改器麻烦吗……以及default smooth model, 画风的勾线的那一大坨问题，现在到底欠了多少」→ 一轮讨论 →「可以，现在出一个小刀表」。
> 号 = 「平滑工单第 N 刀」。每刀收工在状态栏写一行：跑了哪一档、结果、在哪个提交上（家族根「验收不重跑」）。

## 一、定了的（user 12-14 的话）

1. **边上两个概念**：棱的手标（三态）、`auxiliary`。user：「边上两个概念（棱的手标三态、「不是线」） 对」「自动硬平滑同意」。
2. **棱的手标 = `sharp`、`smooth` 两列，三个状态：自动（都不标）/ 硬（`sharp`）/ 平滑（`smooth`）**。user：「所以我建议还是sharp smooth」。
3. **`soft` 拿掉，意思并进 `smooth`**。user：「sketchup里面的橡皮也是soft，我们soft就等于smooth不行吗，都是起形的」「soft也是一个坏词，我们可以改一次。不用bump major。因为现在还没有模型用」。
4. **`auxiliary` = 只为定义洞而存在的边（刀补的桥）；不是一等公民，是带着标记的普通边**。user：「ghost只有一个用就是处理洞！我建议auxiliary，因为它原则上不应该出现，只是我们的数学引擎不够给力罢了」「它不是第一公民，而就是一个顺便带着的东西，只是为了brep互转，所以得用edge label来编辑，平时就无视当成普通的soft边就行了」「就是带flag的普通软边。甚至mark sharp remove soft也不会改变它，只有变回去的时候如果不是共面的话会提示然后变成普通的边之类的，不过本来也就有兜底，所以只是一个hint，简单吧」。编辑时照常点得中（user 排除了「类似 hidden 弄不到」）。
5. **软边橡皮在自由建模里只写平滑**（结构线没了、线框里还在，Blender 的习惯）。user：「先这个做」。
6. **新建的物体在修改器清单里明写一条「按角度平滑 30°」**。user：「同意，虽然我一般开60或者120」。
7. **入口两处、同一个条目**：右键「着色 ›」+ 物件设置窗口修改器页的块。user：「可以，所以物件设置和修改器联动对吧，我喜欢」。
8. **线的标记（Blender 的 `freestyle_edge`）先不做**，线只用画风算的轮廓和结构线。user：「freestyle_edge 先不做，就用画画的轮廓线，不然管理太麻烦了，可以以后加」。
9. **互转（brep ↔ mesh）这一轮不管**，只把数据结构做好。user：「互转你不用管……把数据结构做好就行」。
10. 显示只问一件事：最后那份表里这条边是不是棱（修改器写进 `sharp`）。user：「这不是要多copy一轮吗?但是确实应该这么做……我建议一次做干净」「确实可以把显示给弄干净，我觉得值得」。

【读法，Claude Opus 5.5】结构线 = 棱；线框 = 所有边；轮廓跟着视角算；「转折多急才画线」是画风的参数（像素描边已有 `crease_deg`）；明暗交界线归表面着色，不进边的数据。

## 二、刀表

| 刀 | 做什么 | 做完看得到 / 守什么 | 前置 | 推不推 | 状态 |
|---|---|---|---|---|---|
| 1 | **边的标记收口（数据）**：网格的内置列拿掉 `soft`、加 `auxiliary`（边、布尔）；标 `sharp` 的命令清 `smooth`、反过来一样（两个都标着读的时候照硬）；刀补的桥（`src/freeform/ops/knife.ts` 的 `bridges`）写 `auxiliary`；mirror 不再往中线写（`src/systems/modifiers/mirror.ts` 中线那一段）；软边橡皮（`src/freeform/tools/soft-erase.ts`）「光滑」那一档只写 `smooth`，Shift 清 `sharp`、`smooth`；`auxiliary` 谁都不清（只有边标注工具以后改它） | 老文件里的 `soft` 列 = 不认识的列原样带着，不转换；不升 major（user 12-14）；mesh 模块升 minor | — | 只合 main（`--local`） | 做了（2026-12-15，Claude Opus 5.5）：类型检查 + `npm test` 全套绿（三条红是测试里写死的 mesh 号，跟着改成 2.1.0）；另用临时测试核过刀补的桥写 auxiliary、标 sharp / smooth 互清，核完删了。mesh 模块 2.1.0。显示那边 `soft` 不再读，平滑的边照 `smooth` 或者按角度判（第 3 刀再收） |
| 2 | **修改器「按角度平滑」**：`Modifier` 的子类（参数 `angle`，度）；只吐边那一种的 `sharp` 列：手标 `sharp` = 硬，手标 `smooth` = 不碰，没标的二面角大于 `angle` = 硬；`modifier.add` 把它排到最后（照 mirror 排到细分前面的做法）。先核修改器系统「行不变、只换几列」时会不会把边上别的列照来历抄一遍，会就在系统里补这一条路（框架的事，修改器不管） | 公共乱走走得到；modifier 模块升 minor | 1 | `--local` | 做了（2026-12-15，Claude Opus 5.5）：类型检查 + `npm test` 全套绿（smoothing-2 分支上，合进 main 之前）。核的结果：修改器系统以前会抄——修改器只要交了边这一种，边上没点名的列在有人读时都照来历整列抄一份；补了一条路 `ModifierDomainColumns`（`sameRows: true` + 只交自己算的列）：没点名的列原样交出吃进来的那一份、来历 null（`src/systems/modifiers/carry.ts`）。修改器 = `src/systems/modifiers/smooth-by-angle.ts`（type `smooth_by_angle`，参数 `angle` 度 0–180、默认 30；手标 sharp 照硬，手标 smooth 不碰，没标的二面角大于 angle = 硬，挨着三张以上面的 = 硬，开口和线 = 不硬）。「排在最后」= 基类多一样声明 `Modifier.last`：`modifier.add` 加在最后、别的加在它前面；`modifier.move` 挪完它不在最后 = 拒（`modifierStaysLast`）；`modifier.copy_all` 抄来的别的条目插在 dest 的它前面。读的时候照文件里写的先后算，不重排。modifier 模块 2.3.0。开发测试 `test/modifier-smooth-by-angle.test.ts`（进了 `test/run.mjs`）；公共乱走每第 4 次新加的修改器是它。留给后面的：物件设置窗口「加修改器」里现在写的是 `smooth_by_angle` 这个名字（中文名、图标、角度那一格 = 第 5 刀）；分离成同级、做成组件抄修改器时 dest 要是已经有一条（第 4 刀新物体自带）会变成两条，第 4 刀定 |
| 3 | **显示收成一个问题**：交给显示的几何（`src/derived-data/display-geometry/from-mesh.ts`）只读最后那份表的 `sharp`：明暗在棱上断开，结构线 = 棱；删掉角度那一段和 `isSmooth` / `isQuiet` 两条判法；`default_smooth_mode` 退役（登记单拿掉、改名表一行 `retired`）。没有这条修改器的物体 = 没标的边都平滑（`sharp` 这一列自己的意思，不是藏起来的默认） | 倒角（`bevel-edges.ts`）照旧跟着线的 flag 走；预览脚本、熊的打包脚本里写 `default_smooth_mode` 的换成加这条修改器 | 2 | `--local` | 做了（2026-12-15，Claude Opus 5.5）：类型检查 + `npm test` 全套 1162 过 0 红（分支 smoothing-3）；另用临时测试核过方块没修改器 = 12 条边都平滑、加 30° 之后都是棱，核完删了。显示的规矩 = 文件头：平滑 = 没标 `sharp`、挨着正好两张不同的面（开口、三张以上、没有面的边不算平滑，照旧是轮廓 / 非流形线）。`smooth` 列显示不再读。交给引擎的线 flag 原来两位 `QUIET`（安静的线）、`SMOOTH`（着色上平滑）现在是同一个事实，收成一位 `SMOOTH`（= 4），渲染引擎的契约 `LINE_FLAG` 同一个提交改，读它的两处（软边淡线、shader 的 +10）换读 `SMOOTH`。`default_smooth_mode`：显示那张登记单（`MESH_DISPLAY_REGISTRATION`）删了，改名表每种 asset 类型一行 `retired`（和 `uv_layout` 同样的主人），老文件里的值 = 不认识的 property 原样带着。预览脚本换成加这条修改器 30°，熊的打包脚本只写手标的 sharp、不加修改器（Blender 里全部面光滑）。`test/modifier-tails.test.ts` 里「只认定义上的 property」那条改用 `image_mapping`。**留下的一处**：开着细分时线和点从「回得到存着的那一份」来（修改器工单第 6 刀），那一份不经过排在最后的「按角度平滑」，所以细分过的物体结构线只有手标的 `sharp`，明暗那一半照最后那份表断开；要不要让线也看到修改器写的 `sharp`，第 6 刀接画风时一起看。这一刀之后、第 4 刀之前，新建的物体没有这条修改器 = 全平滑（只合 main、不推） |
| 4 | **新物体明写这条修改器（30°）**：建新文档的方块、`part.add_child` 建 mesh、别的新建 mesh 定义的命令（施工时列全）；分离成同级、做成组件照旧抄修改器（已有） | 文件里看得见、能拿掉 | 2 | `--local` | 做了（2026-12-15，Claude Opus 5.5）：类型检查 + `npm test` 全套 1162 过 0 红（分支 smoothing-4，合进 main 之前）；另用临时测试核过新文档的根带一条 `smooth_by_angle`、`angle` 明写 30、12 条棱都是 sharp，`part.add_child` 后接 seed 的那一份也带一条，核完删了。**生来带什么住总接线**：`src/app/new-object-template.ts` 的 `newObjectSeed(几何类型, 定义)` = mesh 交一条 `modifier.add`（角度明写 `NEW_OBJECT_SMOOTH_ANGLE_DEG` = 30），别的几何类型交空；部件引擎（`part.add_child`）、自由建模、修改器系统都不认识这件事。用的两处：`src/app/boot.ts` 的 `seedNewDocument`（方块那一步里接上）、右键「新建子物体 › 网格」（`NewChildType` 多一格可以省的 `seed`：菜单项建好时叫一次，交回的调用接在 `part.add_child` 后面、同一步；总接线递 `newChildTypes` 时给网格那一种配上）。**列全的结果**：人从无到有建一份 mesh 定义的入口只有这两处；系统层里新建 mesh 定义的地方有三处——`selection.create_parent` 选着图元（做成组件、分离成同级）= 照旧经 `arrival_options.modifier` 抄原来那个定义的清单，`part.add_child` 自己不加，所以第 2 刀说的「抄的时候会变成两条」不会发生；`selection.duplicate` 带 `dest_path`、目标那一层不是 mesh 时新建的子物体，`part.explode` 炸进 empty 的主人时新建的子物体 = 不带修改器（全平滑），**留着没动**：要跟就由叫的人在只新建子物体时递 `arrival_options.modifier.new_modifiers`（目标本来就是 mesh 时递了会抄进已有的清单、变两条，所以得先能分开这两种情形），等 user 定。脚本（`scripts/probe-*.mts`、`engine-view`）照旧自己写，不走这张表 |
| 5 | **入口**：右键「着色 › 平直 / 平滑 / 按角度」= 设这条修改器的角度 0° / 180° / 30°（没有就加），点一下做完、角度在马后炮改（中心表 `CONTEXT_TABLE` 加一行，排在「修改器」那一栏）；物件设置窗口修改器页里就是这条修改器的块（`src/controller/modifier-options.ts` 加一行） | 新图标需求要报 user（「着色」三档、修改器图标） | 2、4 | 推开发版 | 做了（2026-12-15，Claude Opus 5.5）：类型检查 + `npm test` 全套 1162 过 0 红，在提交 b60c3ecb（分支 smoothing-5）上；无头截图看过（右键 › 着色 三格、平直、平滑、物件设置窗口修改器页同一条、马后炮「着色：平滑 · 角度」）。右键那一项 = `src/user-space/tools/hierarchy-items.ts` 的 `shadingItem`（清单里有 `smooth_by_angle` = `modifier.set` 角度，关着的顺手 `enabled: true`；没有 = `modifier.add`），三档的角度在 `src/controller/modifier-options.ts` 的 `SHADING_CHOICES`；中心表 `shading` 一行在修改器栏（`grid`）。修改器栏 `rows` 1 → 2：多了「着色」之后五格，一行放不下，「拿掉修改器」会被挤进「更多」。物件设置窗口：`MODIFIER_FACES` 加 `smooth_by_angle`（按角度平滑、角度 0–180°、单位 °）。图标：图标库 PENDING 三个（AI 画的）`shade-flat`、`shade-smooth`、`shade-auto-smooth`（修改器那一块也用 `shade-auto-smooth`）；图标库提交 80693c5 |
| 6 | **画风那边接回**：绘制第 53 刀「平滑做好之前结构线两条判法一起看」拆掉；屏幕和画风工单第 24 件（全平滑的熊、小红帽把所有屏重拍） | 截图 `scripts/probe-screen-preview.mts` | 3 | 推开发版 | 做了（2026-12-15，Claude Opus 5.5，v0.23.180）：类型检查 + `npm test` 全套 1162 过 0 红（分支 smoothing-6，改名和显示改完之后、文档记账之前）。**名字**（user 12-15「还是和blender对齐吧，叫sharp_edge 然后就是改说法」）：边的手标列 `sharp` 改回 `sharp_edge`（Blender 同名）；修改器求值后写进同名列。两份靠说法分：**original**（存着的、手标）/ **evaluated**（修改器全部求值之后 = 原来说的「最后那份表」），用语规范 D06、D06a。老文件里的 `sharp` 列 = 不认识的列原样带着（列名不进改名表）。命令参数的取值 `sharp`（Mark Sharp、按硬边分界）照 Blender 不改。**唯一真相 = evaluated `sharp_edge`**（user：「sharp smooth,角度，三个修改器出唯一真相」）：① 像素描边的「结构线的角度」`crease_deg` 退役（look 子模块 2.16.0；面板那一格拿掉；老文件里写着的不理），描边只认法线断开（`CREASE_EPS` 只滤浮点误差），法线只在 evaluated `sharp_edge` 上断开。② 顺手修了一个 bug：描边那一遍给 `uNormal` 赋值的那一句被写进了注释里，法线小图从没交给 shader——v0.23.125 起像素描边的结构线一直没画出来。③ 开着细分的物体：线读的粗笼子那一份「平滑」那一位照来历问 evaluated 那一份（`display-geometry/index.ts` 的 `hardFromFinal`：由同一条存着的边长出来的有一条是棱 = 棱）。④ GB、GBA、Nokia 5110 改成轮廓 + 结构线（user「可以先换成结构看一下效果」），Tron 本来就是。截图：熊、小红帽 × GB、GBA、Nokia、Tron、NDS、文曲星（用 `scripts/pack-test-model.mts` 从第三方桶里的 Blender 导出重新打的包，新列名；网盘里那两份是旧列名，打开后手标的硬边不认、全平滑，要重新打包替换）。NDS、文曲星要不要换等 user 看图 |

## 三、以后的账（不排期）

- **线的标记**（Blender `freestyle_edge`，画风把它算进结构线）：二次元低模的线稿要。user：「可以以后加」。
- **`auxiliary` 的退场**：面能带洞之后，桥就没有了，这一列跟着退。
- **边标注工具改 `auxiliary`**（UX 表第 46 件里灰着的那一格）。
- **转回 brep 时 `auxiliary` 两边不共面 = 提示、当普通边**：互转那一摊的事。
- 矢量线的「转折多急才画」参数（像素描边已经有 `crease_deg`）。
