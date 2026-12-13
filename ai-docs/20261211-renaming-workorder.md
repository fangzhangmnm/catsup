# 改名施工工单（用语规范落到代码和文件里）

> created 2026-12-11 by Claude Fable 5.2。as-of 2026-12-11（开工时 main = 99332d39，v0.23.39）。
> 名字以 `ai-docs/golden/用语规范/用语规范.tsv` 的 `user` 一栏和 `param-renames.tsv` 为准；这一页只记施工的先后、user 批了什么、做到哪。

## user 批了的（2026-12-11）

- **内核升 major**（「好，升major」）：这之前开发版存的文件整份拒开；不留 remapping。依据：新程序的文件格式没有上过正式版（正式版 = v0.19.114 老程序），user：「我新版本没有做任何有意义的模型」「我又不想留一大堆很脏的remapping，尤其是如果有swap的话」。
- **改名表（NAME_CHANGES）清空、名字的登记（names-out-the-door.json）从这个 major 重新记**；改名表的机制留着。
- **九个 API 模块各升 major**；**内核下面名字变了的客户各升自己的 major**（几何类型 mesh、画风的子模块、工作台的配置和各配置组；需要的话加上容器）（「好」）。
- 五处补定：modifier 命令的 `guid` → `modifier` / `new_modifier`；attribute 的类型换成 snake_case；带连字符的名字全部换成下划线；`proportional.proportional` → `enabled`；`mesh.movePoints` 的 `new_positions` 不动。
- 在哪做：Fable 在同一个会话里做，直接在 main 上；别的活都停着（绘制工单第 13 刀的设计讨论停在一半，改完之后在绘制工单里留一段给它）。

## 先后

1. **persistence**：存进文件的名字全部换掉（asset 类型、property、attribute、attribute 定义的键和类型、模块名、配置组和字段、画风的键和值），内核和下面的客户升 major，清改名表和登记，文件契约大局图跟着改。类型检查和全套测试绿，升补丁号。
2. **API**：命令名和参数照 `param-renames.tsv` 用脚本改，九个模块升 major，`api/commands.md` 重新生成。类型检查和全套测试绿，升补丁号。
3. 收尾：golden 的图、三维仓 `CLAUDE.md` 里写着老名字的地方、绘制工单里给第 13 刀的一段。

## 开工之后补定的

- attribute 定义的键 `inherit` → `inheritance`（user 12-11：「可以」）。

## 这一轮不做的（不是改名，是重新设计，另排）

- `mesh.mergeEach`、`mergePoints`、`mergeByDistance`、`weldOnto` 并成一条 `mesh.merge`（规范 E11、E12）：四条命令并成一条带选项的，行为要设计。这一轮四条各自只换成 snake_case。
- 硬表面的推拉 `new_starting_face`（E33）：brep 施工时做。

## 做到哪

- **第 1 段（persistence）做完**（2026-12-11，Claude Fable 5.2）。全套 = 开工前的基线（953 过；红的 4 条开工前就红：自由建模随机走 3 条、一条 import 守卫，和改名无关）。
  - 号：容器 3.0.0（清单里写的 who 换成了下划线，所以容器也升了）、内核 22.0.0、几何类型 mesh 2.0.0、配置 2.0.0、键换过的配置组 2.0.0（pick、snap、proportional、bevel、create、copy、move、rotate、scale、transform）、视图的子模块 camera / float_windows / look 2.0.0、AppState 的子模块 tool 2.0.0。名字也变了的（import_replicas、color_settings、inset、extrude_freeform……）是新的客户，从 1.0.0 起。
  - 改名表清空；名字的登记从空的重新生成（67 个客户）；新守卫：声明的名字一律 snake_case（`test/name-changes.test.ts` 末尾）。
  - **工具选项在代码里的键没有改**（披露）：一把工具的选项在代码里是平铺的一行，几组共用的选项和工具自己的并排，所以代码里的键带着组名（`proportionalSize`、`bevelClamp`）。存进文件的键名写在每个选项的声明里（`stored`，`src/controller/tool-options.ts`），读写配置之前过 `storedKey`。要把代码里的键也改掉 = 把平铺的一行改成按组取，是另一件事。
  - 工具的 id 是存进文件的值，直接改了：extrude、inset、follow_me、loop_cut、poly_build、edge_mark、dissolve_erase、weld_erase、soft_erase、erase_face、brush_*、paint_pen、paint_eraser、paint_bucket。**没有 user 的决定、没动的缩写**：rrect、crect、eyedrop。
  - 推拉的配置组拆成 extrude_freeform（mode、even）和 extrude_hard_surface（mode）；工具位叫 extrude，它自己的配置组没有键。
  - 画风：`edge_style` 是 `{}`（画）或者 null（不画）；DeviceFill、DEVICE_BLOCKS 里的 glow 跟着叫 bloom；引擎里面的结构（recipe、overlay）没有动。
  - 老程序的目录（src/editor、src/kernel、src/scene、src/format、src/mesh、src/attr）没有动。
- **第 2 段（API）做完**（2026-12-11，Claude Fable 5.2）。v0.23.40。全套 = 开工前的基线加一条新守卫（954 过；红的 4 条和开工前一字不差）。无头浏览器里开过一次新打的包：开机、选面、G 挪一下、撤销，控制台没有报错（只验了这几下）。
  - 号：API 总的号 2.0.0；document.asset、document.part、mesh、modifier、paint、part、selection、uv、doc 各 2.0.0；history 没变（1.0.0）。去向表 = `src/systems/api/name-changes.ts`（184 行，从改名预览生成；判断照旧在 `src/backward-compatibility/api-surface.ts`，那个文件夹不认识真的命令，所以表搬到了 API 登记这一侧、由升号的脚本递过去）。
  - 命令名的格式检查（`src/systems/api/registry.ts`、`outside-document.ts` 的 `NAME_RE`）改成只认小写加下划线：以后登记驼峰的命令名 = 当场抛。
  - 怎么改的：`ai-docs/golden/用语规范/param-renames.gen.py`（多出一份带层级的 `param-renames.json`；递一个参数 = 对着改名之前的命令清单生成：`git show 4e5694b1:api/commands.md`）；替换脚本是一次性的，没有进仓（照语法树改命令名、声明里的参数、读参数的地方、调用处的参数；先拼好再传的参数是手改的）。
  - **和改名预览不一样的四处**（披露）：
    1. 公用的变换参数（`TransformArg`，`src/systems/api/transform-shape.ts`）整个改成 `translation`、`scale_axes_rotation`，所以 `mesh.transform_all`、`part.add_child`、`part.create_parent`、`selection.create_parent` 的 `transform` 里也是 `translation`（预览只列了名字里带 transform 的三条）。路线的一段、`part.set_transform` 是摆放（`PlacementArg`），照旧 `position`。
    2. `part.make_unique` 新铸的那个 GUID 叫 `new_asset`（预览照通用规则写成了 `asset`；规则补进了预览脚本）。
    3. 存在参数里的驼峰取值也换了：`inverse_square`、`circle_loop`、`square_loop`、`best_fit`、`mesh.select_similar` 的 `type`（`point_normal`、`edge_length`……）。
    4. property `uv_layout` 条目里的 `density` 跟着改叫 `texel_density`（和 `uv.layout` 的参数同一个词），`uv_layout` 升到 2.0.0。
  - **没动的**（披露）：命令说话时带的细节里的键（`cancel(…, { guid, column, geometryType })`、`comment` 的 code）还是老写法；测试自带的命令（`test_cols.*`、`testkit.*`、`blob.*`）只换了命令名、参数没动；老程序的目录没动；`api/command-shelf.md`、`api/src` 重新生成了。
  - 施工中踩到、修掉的两处：替换脚本拿普通对象当查表，把字符串 `"constructor"` 换成了 `"undefined"`（一处，`test/document.test.ts`，改回了）；按文字换注释里的老命令名时误伤了 5 处同名的方法调用（`mesh.movePoints(` 这种，跟着类型检查改回了）。
- 第 3 段（收尾）：三维仓 `CLAUDE.md` 和 golden 各图的生成脚本里的老名字换过、图重新生成了；绘制工单里给第 13 刀留了一段。**没做**：`CLAUDE.md`、词典、各工单正文里的中文说法（行、列、块、带着的……）没有清理——照 user 12-11 之前的安排，新写的文字照规范，不搞一次性清理。

## 复查（2026-12-11，Claude Fable 5.2；user：「你能不能再检查一下你这个不是特别好、特别理想的修法，会不会有一些隐患或者修错的东西」）

做法：① 静态对账——源码、脚本、测试里每一处写着命令名的调用，参数的键对命令清单里声明的参数（779 处）；② 运行时对账——跑全套时把 APIRegistry 每一次「参数的样子不对」记下来看原因；③ 从测试里取一份真存出来的包，扫所有 JSON 的键和取值；④ 无头浏览器里试倒角；⑤ 看整轮改动落在哪些目录。

查出来、修掉的（提交在本地 main，**还没升号、没推**：倒角的参数从 `tuple_size` 改回 `width`，照升号的规矩是 mesh 这个模块又一次 major，要 user 批；升号的脚本停在这里了）：

1. **倒角的 `width` 被误改成了 `tuple_size`**（真毛病，v0.23.40 的开发版上倒角工具点不动）。原因：预览里 `width → tuple_size` 那条规则写成了对所有命令生效，本意只是 attribute 定义里的那个键。声明、读的地方、测试一起被改了，所以测试是绿的；倒角工具自己拼参数、传的还是 `width`。改回来了；规则收窄到 `document.asset.add_attribute`。无头浏览器里试过：「倒角了 4 条边」。
2. **三处把摆放（`position`）当变换（`translation`）传**，命令被拒成 badArgs、测试没有因此变红：`part.set_origin` 往回挪几何和子部件的那两条（改原点不动）；`part.explode` 把几何放进新子物体时给 `part.add_child` 的 `transform`；层级菜单「做成组件 › 原点在这个部件」算出来的那一档。都改成了 `translation`。
3. **开发页和六个探针脚本**（`scripts/engine-view/`、`scripts/probe-*.mts`、`scripts/document-drag-measure.mts`、`test/probes/lib/display-points-entry.ts`）只换了命令名、没换参数（第 2 段收尾时替换脚本在这几个文件上中途报错退出，没有留意）。补上了。

查过、没有问题的：源码里字面量命令名的调用处参数全对得上；运行时除了测试故意写错的，没有因为参数的样子被拒的；存出来的包里键和取值都是下划线写法（清单、内核的头、定义、编辑器场景、配置、视图、AppState、几何文件头）；样式和页面里没有按工具 id 找东西的地方；改动没有碰老程序的目录、vendor、画画内核。

**这次复查盖不到的**（如实说）：
- 命令名是变量的调用（几何指令、工具里先拼好再传的）静态对不了，只能靠跑到。上面第 2 条的三处就是这一类，是运行时对账抓到的；全套测试跑不到的界面路径里还可能有同类的。
- 存出来的那份包里没有画风的值（那份测试文档没设过画风）；画风的键靠 `test/look-axes.test.ts`（每片叶子过读文件的检查、过 JSON 来回）。
- 无头浏览器里只试了开机、选面、挪、撤销、倒角、内插。
- `test/probes/lib/display-points-entry.ts` 第 48 行往 attribute 定义里写了一个 `optional`，是这之前就有的，不是这一轮带来的，没动。

这三类隐患都出在同一个地方：命令的参数没有类型。交接页 = `ai-docs/20261211-handoff-typed-api.md`。

### 第二遍复查：用语言服务（2026-12-11，同一天；user：「你能不能用语言服务检查一下之前做的正确性」）

三种查法，脚本是一次性的、没有进仓：

1. **有类型的改名，新旧对拍**：在改名之前的提交（99332d39）和现在各起一个 TypeScript 语言服务，对 42 个改了名的字段（attribute 定义的键、真相列的声明、公用变换参数、编辑器相机、mesh 的内置 attribute、画风的各块），老的那边问老名字的引用、新的那边问新名字的引用，按文件比数量。**40 个逐文件对上**；2 个多出来的是有意的（`TransformArg.translation` 在 selection-broadcasting 和层级菜单里多了 3 处读——复查时把那两处从摆放改成了变换；`ground_radius` 在渲染引擎翻画风的地方多 1 处——原来是展开，改成了逐个键写）。
2. **类型担保不了的地方，列全**：对现在的代码，把所有名字是老名字的属性读写逐个问类型检查器；有声明担保的 2216 处，**担保不了的源码里 295 处**（无类型的读、没有上下文类型的对象字面量），逐条看过。
3. **逐条命令查处理函数里的字符串**：处理函数里有没有以字符串形式读这条命令的老参数名。

又查出来、修掉的：

- **`mesh.dissolve` 的三个选项被悄悄当成默认值**：处理函数里是 `flag("faceSplit")`、`flag("boundaryTear")`、`flag("useVerts")` 这样按字符串读的，声明改成了 `face_split`、`boundary_tear`、`use_points`，读的地方没跟上。不报错、不拒，只是选项不生效。
- **层级菜单三项拼的参数还是老名字**（先拼好再传，命令名离得远）：「做成组件 / 新建父物体」（`layer`、`asset`、`part`）、「炸开」（`layer`、`partGuids`、`childAssets`、`childParts`）、「合并进这个」（`guids`、`childAssets`、`childParts`）。在 app 里点这三项会被拒成 badArgs；全套测试跑不到层级菜单。
- 五处报错的话里写的参数名是老的（`to`、`childAssets`、`childParts`），换成了新的。

这一遍之后还盖不到的：295 处里判断成「内部的结构、和命令的参数无关」的那些（画的宽高、点的 position、工具内部的 `frame`、`rows`、`layer` 这些通用词）是人看的，没有机器担保；界面路径没有逐项点过。

### 第三遍复查：逐词对账（2026-12-11；user：「你能分析一下错误模式找一下类似的错误吗」）

错误模式五种：① 规则写宽了、撞上同名不同义的词（倒角的 `width`、`mesh.movePoints(` 这种方法调用）；② 无类型的地方漏改（先拼好再传的参数、按字符串读的选项）；③ 一个词其实是两个概念（摆放的 `position` 和变换的 `translation`）；④ 脚本中途报错没留意；⑤ 替换脚本自己的毛病（`"constructor"`）。②③ 前两遍查过；这一遍补 ①⑤。

做法：把改名之前（99332d39）和现在的 180 个文件逐词对齐（TypeScript 的词法扫描，不含注释），收集每一处被换掉的词——标识符 2145 处、字符串 1516 处、结构上的改动 300 处，归成 616 种「老词 → 新词」。
- 标识符里纯换写法的 82 种（390 处）过了一眼；换了词的 69 种（1755 处）逐处问类型检查器和命令清单：有声明担保的 323 处、是某条命令声明过的参数的 1123 处、局部变量 37 处，剩下 272 处逐条看了。
- 字符串里不是纯换写法、也不是命令名对照的 50 种，逐种看；最容易撞同名的 8 种（`"select"`、`"camera"`、`"full"`、`"bands"`、`"offset"`、`"glow"`、`"kind"`、`"pp"`）逐处看了上下文。
- 结构上的改动（多词换多词、数字、符号）全部看了。

查出来一处：`scripts/engine-view/shot.mjs` 里两处 `toolSet("select")`（工具的 id）被补探针脚本时的规则改成了 `"selected"`，改回了（开发页的截图脚本，不进产品）。别的都对得上。

没逐条看的：97 处长字符串（命令的说明、报错的话）里的改动。

要不要从旧代码用语言服务重做一遍：不必。语言服务的重命名只管有类型的符号，那一半第二遍已经用新旧引用对拍验过（40 / 42 逐文件对上，2 个是有意的）；出错的都在无类型的那一半，重做也够不着。

### 更正上了开发版：v0.23.41（2026-12-11）

user 12-11：「有问题的都修啊」「整个改名只允许用一次major」「好，那么width修，然后类似的也修」。

- 三遍复查查出来的都在这一版里：倒角的 `width`、改原点、炸开进子物体、层级菜单的做成组件 / 炸开 / 合并、溶解的三个选项、报错里的参数名、开发页和探针脚本。无头浏览器里开过这一版：开机、选面、倒角（「倒角了 4 条边」）、内插，控制台没有报错。
- **mesh 留在 2.0.0，没有再升 major。** 做法：`api/open-major-round.txt` 记着这一轮开工之前的提交（4e5694b1）；这个文件在的时候，升补丁号的检查（`scripts/api-out-the-door.mts`）对着那个提交的命令清单比，所以这一轮里的更正都算在同一次 major 里。**这一轮收口 = 删掉这个文件**（复查做完、user 说可以的时候）；之后照常一次一次比。

### 第四遍：无头点菜单、静默没接线的、文字狱中枪的（2026-12-11；user：「做，然后再找找静默没接线的有办法吗，然后还有就是文字狱的容易中枪的地方也好好思考一下」）

**无头逐项点右键菜单**（临时打了一个带记录的包，记下每条被叫的命令、被拒的调用、工具读不到的选项键；包和改动没有提交）：选着面、边、点、一个部件、两个部件、什么都没选六种情况，一共 150 项，每一项在一张新页面上点一次再落定。**没有被拒的调用，没有控制台报错。** 做成组件 / 创建父物体、炸开、合并进这个、原点复位、倒角、溶解、合并四条、环切、加对称、加细分都真叫到了命令。
- 记到的「读不到的选项键」只有 `select.orient`、`select.pivot`：选择工具那一行本来就没有这两个键，底座问所有工具的把手设置时会问到它，改名之前就是这样（代码里的键没有改过）。
- 没点到的：还有下一层的子菜单（选相似的、随机选）、「做成唯一」（要两个部件摆同一个定义）、「改原点」、层级窗口里的行（拖动换父亲）、物件设置窗口里改数、绘制。

**静默没接线的**（不报错、不拒，只是不生效的那一类）怎么查的：
- 逐条命令的处理函数（123 条）：读的每个参数是不是声明过的；没有把整本参数交给别的函数的那 66 条，声明的每个参数有没有人读。两样都是 0（溶解那三个选项是上一遍这样的查法抓到的）。
- 命令文件里所有读参数的写法（含处理函数外面的辅助函数）：键名是不是任何一条命令声明过的。没有。
- 规范里 user 定了的条目对着代码过了一遍，查出一条没落地：**边标记命令的取值 `hide`、`seam` 应该是 `hidden`、`uv_seam`（E27）**，补上了。
- 规范里 user 定了、这一轮没做的（不是漏，是没排）：命令说明里的英文（canvas、cell、row、tables → atlas、texel、index、domain；E24、E29，命令清单里还有 106 处）；`instanced object → occurrence`（D21，代码里的类型名）；四条合并并成 `mesh.merge`（E11、E12）；硬表面推拉的 `new_starting_face`（E33）。

**文字狱容易中枪的地方**，想到的和查的结果：
1. **user 原话的引号里的词**：整轮改动里查到一句被改了（「没写或者写错了自动变成unknown-type」「unknown-type attribute不能写」），改回了。
2. **讲历史的句子**（「A 改名 B（user 定）」「原来是 X」）：B、X 被换成了今天的名字，记载就不对了。查到九处，改回当时的写法。**没有逐条看的**：各模块的版本记录那种注释（「1.3.0 = 加了 selection.create_parent」）里的命令名现在是今天的写法，当时不叫这个名字；这一类没有改回。
3. **同名不同义的词**：`select`（工具 / attribute）、`width`（倒多宽 / 分量个数）、`position`（摆放 / 变换）、`frame`、`base`、`glow`、`kind`、`layer`、`offset`、`camera`、`full`——第三遍逐处看过，出过事的是 `width`（倒角）和 `select`（截图脚本里的工具名）。
4. **范围外、长得像的东西**，都没被动到：同步库的 collection 名 `app-state`（故意跳过）、本机键值的键、冻结样本和 `test/fixtures`、老程序的目录、vendor、画画内核、图标的 id、样式和页面。
5. **替换脚本拿普通对象当查表**：`"constructor"` 那一处（已修）；别的原型上的名字（`toString`、`valueOf`……）在改动里没有出现。

## 第五遍：四个 Opus 子代理扫回来的，和这一批修的（v0.23.43，2026-12-11，Claude Fable 5.2）

user 12-11：「做好之后子agent再扫一圈」。四份报告合起来，主会话前四遍漏掉的真毛病三条：

1. **E / I / Ctrl+R 三个快捷键不起手**：键表（`src/controller/keymap.ts`）里还是老的工具 id（`modal:pp`、`modal:offset`、`modal:loopCut`），认 id 的三处正则不认下划线。修：id 换成 `modal:extrude`、`modal:inset`、`modal:loop_cut`，正则认下划线；右键菜单上的快捷键提示跟着换。新加一条守卫（`test/tool-base.test.ts`「键表和工具的 id 对得上」）。无头按 E、I、Ctrl+R 各做一下，三把工具都起手、落定（截图看过）。主会话第四遍无头里按过 E 和 I，没有看出什么都没发生。
2. **插入（inset）落定之后改开关，`edge_rail`、`select_outer` 两个丢了**：`src/freeform/tools/inset.ts` 里把工具选项（驼峰）原样摊进参数。修：明写一个 `flagArgs`。主会话第三遍把这一处判成「前后一致」，判错了。
3. **不认识的种类的报错和文档里的词被改成了 `unknown_type column`**：这是英文句子里的形容词，不是出过门的名字。改回 `unknown-type column`。

文字没跟上的：

- 命令说明（doc）和报错里还写着老参数名的（`guids`、`to`、`name`、`dest`、`density`、`rows x width`、`verts`…），照现在的参数名改了；`api/commands.md` 重新生成。
- 天和表面配方的名字 `sky-sea`、`sand-cast` 是存进视图的值，照「连字符换下划线」改成 `sky_sea`、`sand_cast`（文件名没动）；`test/look-axes.test.ts` 跟着改。
- 工具选项 `sharpDeg` 补了存进文件的名字 `sharp_deg`。
- 讲现状的注释里的老名字（画风契约、UV property、文件库的 `width`、容器和内核的号、几何指令的 `guid`、`select 列`、工具 id…）换成现在的。
- 被替换脚本改掉的历史记载（带日期的「某天做了什么」那种注释）25 处，改回当时的名字。
- `src/systems/api/name-changes.ts` 补了两条备注：`document.asset.add_attribute` 的 spec 里面改了什么；`mesh.set_edge_marks` 的 mark 取值改了什么。

测试：全套 955 过，红的还是改名之前就红的那 4 条。

没动、等 user 定的（在对话里列给 user 了）：这台设备上的工作台配置那一格的号；三条新建命令的 `transform` 是不是该叫 placement；`mesh.replace_all` 的表里的 `width`；`mesh.dissolve_limited` 的 `delimit` 取值；`paint.add_image` 交回来的键、工具 id `rrect` / `crect` / `eyedrop`；用语规范里定了还没排的几条（E24、E29、D21、合并四条并成一条、`new_starting_face`）；这一轮 major 什么时候收（删 `api/open-major-round.txt`）。

## 第六批：user 12-11 逐条定的（v0.23.44，2026-12-11，Claude Fable 5.2）

user 12-11 的原话（一条消息）：「不回退号，然后也不用说，因为只有我一个人的设备，我又还没有正式开始用，然后它也不是作品，而只是一些看法。第二个当然要改，改成正确的写法。第三个也要改。第四个也要对齐。……然后没排进施工的几条也一起做下，但这次能不能用正确的方式做，就语言服务之类的方式？对，然后不想看到二十几，说别一直升，但是本来已经二十几的，那也没办法。收的话，我建议是等这个做完之后再稳定一段时间再收，甚至是等整个绘制纪元做完再收都可以。然后顺带看到的，嗯。三条新建命令没读，它这个东西可以修一下。……然后 optional 写错了位置也随便修一下。」

做了的：

1. **设备上的配置那一格**（`src/user-space/workbench/files.ts` 的 `deviceConfigPort`）：大号比这个程序老的 = 照默认、不说、下次写的时候换成这一版的。大号比这个程序新的照旧（照默认、说一句、那一格不动）。测试加在 `test/name-changes.test.ts` 末尾。
2. **三条新建命令收一份 placement**：`part.add_child`、`part.create_parent`、`selection.create_parent` 的参数 `transform`（TRANSFORM_SHAPE，里面 `translation`）改成 `placement`（PLACEMENT_SHAPE，里面 `position`），和 `part.set_transform` 同一个样子。placement 里没有 `scale_axes_rotation`，「收了没读」那一条跟着没有了。
3. **整份几何的表里 `width` 改 `tuple_size`**（`AttributeTablesJson`，`mesh.replace_all` 的 `tables`）；内存里那两个接口（`AttributeTables.columns()` 交回的、修改器一步的结果 `columns`）同一个词，也改了。
4. **`mesh.dissolve_limited` 的 `delimit`**：`seam` 改 `uv_seam`（和边上那一列同名）；`sharp` 本来就同名；`material`、`normal` 不是列名，没动。
5. **四条合并并成 `mesh.merge`**（E11、E12）：`group` = `all` / `connected` / `by_distance`；`target`（只给 all；默认 center）；`distance`、`unselected`、`only_unselected`（只给 by_distance；`only_unselected` = 原来的 `mesh.weld_onto`）。点、边、面三样都收。算法没动；现在没有算法的组合（connected 配中心以外的 target、by_distance 配 target）拒。API 的登记里 weldElements 这件事定死的参数多了 `group: "by_distance"`、`only_unselected: true` 两样（`src/systems/api/registry.ts` 的说明、`part.explode` 里叫的那一处）。命令从 111 条变成 108 条。
6. **`new_starting_face`**（E33）：工具选项「推拉」那一格（配置组 `extrude_hard_surface`）从 enum `mode`（heal / ring）改成开关 `new_starting_face`（默认关）。新程序里现在没有人读这一格；「按住 Ctrl 临时开」以后接硬表面的推拉时重做。出过门的名字的登记里这一组的 `mode` 手改掉了（登记是只增的；这一轮 major 还开着、这个组这一轮已经是 2.0.0）。
7. **occurrence**（D21）：`src/derived-data/instanced-objects` → `src/derived-data/occurrences`；`InstancedObjects` → `Occurrences`、`InstanceId` → `OccurrenceId`、`InstanceChanges` / `InstanceCursor` / `InstanceColumns` / `InstanceTables` → `Occurrence…`；表上的 `instance(path)` → `occurrence(path)`、`instancesOf` → `occurrencesOf`；文档和各处接口上的 `instances(root)` → `occurrences(root)`。词典第 138、141 行、代码架构大局图、三维仓 `CLAUDE.md` 里的路径跟着改。老程序（`src/editor`）里的 instance 和显卡的 instancing 没动；局部变量名没有逐个改。
8. **命令说明里的词**（E24、E29）：row → index / element，table → domain，column → attribute；UV 那两条和绘制两条：canvas → atlas，cell → texel，面在图集上的位置 → UVs，那一列 → UV map，block → chart，image_mapping 的 row → entry。74 条说明。没动的：`mesh.replace_all` 的表里的键 `rows`、`columns`（是 JSON 的键，不是说明里的词）、`paint.stroke` 交回的 `cells`、loft 的 rows（一排一排的四边面）、row major（矩阵）。
9. `test/probes/lib/display-points-entry.ts` 里退役的 `optional: true` 拿掉；`test/mesh-def-kit.ts` 里一处 `width:` 改 `tuple_size:`（`as never` 盖住了，类型检查看不见）。

怎么做的：有类型的名字（接口的字段、类型、类、方法）用 TypeScript 语言服务的重命名（等于 F2；脚本在会话的草稿目录，没进仓），一共 28 次、三百处左右。语言服务够不着的三种，照类型检查的报错补：`.map(...)` 里现拼的对象字面量、字符串当键（`DERIVED_SLOTS`）、没有类型联系的结构性声明（各处各写一遍的 `instances(root)`，逐个声明各改一次）。命令参数现在没有类型（`ai-docs/20261211-handoff-typed-api.md`），照调用处逐个改、类型检查和全套测试把关。命令说明照语法树只改 `doc` 的字面量。

验收：类型检查过；全套 957 过，红的是改名之前就红的 4 条。无头：右键「合并」四项（到中心、分别合并、按距离、按距离含没选的）、「新建子物体」两项、「做成组件」都做成，没有报错。

顺带看到、没修的：`test/freeform-atoms.test.ts` 在出题器的骰子次数变了的时候红过一次（`splitEdges refused (atoms.ring: points 3 and 6 have no edge row) but wrote`）——骰子次数改回和以前一样之后不红。是一条换一组随机数才露出来的毛病，不是这一批带进来的；在哪一组数上露出来没有留下。

这一轮 major 没有收（`api/open-major-round.txt` 还在）：user「等这个做完之后再稳定一段时间再收，甚至是等整个绘制纪元做完再收都可以」。

## 第七批：三把工具的 id（v0.23.45，2026-12-11，Claude Fable 5.2）

user 12-11：「三把工具也按照用语规范重命名一下」「改名的时候记得一定要用语言服务」。

- `rrect` → `rotated_rectangle`（SketchUp 的 Rotated Rectangle）；`crect` → `center_rectangle`（CAD 的 Center Rectangle）；`eyedrop` → `eyedropper`（Blender、画图软件）。依据 = 指导意见的「不缩写」「published 的名字一律 snake_case」「取同一个生态位里最知名的名字」。名字是 AI 照指导意见起的；用语规范的表里加了 F09、F10、F11 三行。
- 只改新程序这一侧（`src/controller/ids.ts` 的 `Tool`）。老程序那一侧（`src/editor/tool-ids.ts`，还写着 `pp`、`offset`）没动。
- 做法：语言服务的重命名改了 8 处（`Tool` 的声明、`keymap.ts` 的 `TOOL_CYCLES`、`placement.ts`）。字符串字面量的类型它只认得出直接标成 `Tool` 的地方；对象的键（`stance.ts` 3 处、`second-mode.ts` 2 处）和数组里的字符串（`tool-faces.ts` 2 处）是照类型检查的报错和查找补的。
- 工具 id 存在工作台视图的 `tool` 那一格（这一轮已经是 2.0.0）；没有转换。
- 类型检查过；全套 957 过，红的是原来那 4 条。

没动、同一类的：`rect`（rectangle 的缩写，和这三把同一组）user 没点名，没改。

## 挂着的：绘制第 13 刀带出来的改名（2026-12-11 记账，Claude Opus 5.5；user：「在那一个明天开fable的时候要改名的记账里面把这个的resume也挂上去」）

绘制工单第 13 刀（remap）的设计讨论停在一半，里面带出一处改名，user 还没定：

- **`uv.layout` 拆成两条**：`uv.unwrap`（把 face 摊平并在 atlas 上找位置；Blender 的 Unwrap，方法 `per_face` 相当于 Lightmap Pack）、`uv.pack`（不改形状重排 atlas；Blender 的 Pack Islands，Maya 的 Layout UVs）。现在 `uv.layout` 两样都做（`existing: "move"` 是 pack）。用语规范表 E22 那一行照这个改成了「建议改」。
- **带着画做同一件事的叫 `paint.unwrap`、`paint.pack`**；把画从一个 UV map 搬到另一个叫 `paint.remap`。这三条是第 13 刀新加的命令，不是改名。
- 拆不拆要 user 定；定了可以并进这一轮还开着的 major（`api/open-major-round.txt` 还在，user：「整个改名只允许用一次major」），不另升。
- `uv_layout` 这个 property 跟不跟着改名没谈到。

**续接**：讨论日记 `ai-docs/talks/20261210-paint-12-correct-face-attributes-and-remap.md` 第五节（12-11 这个会话谈的三轮、user 的原话、归档时查到的更正），从「五·七 续接」起手。绘制工单第四节「第 13 刀 remap」有同样的指路。

> **2026-12-12 结案（Claude Fable 5.2）**：第 13 刀的设计定了（绘制工单第四节「第 13 刀：uv 变了，画跟着」）。带出来的改名并进这一轮还开着的 major：`uv.layout` → `uv.unwrap`、`uv.pack`、`uv.unwrap_pack`；property `uv_layout` → `uv_policy`（条目的样子也变了）。施工 = 绘制工单第 13b 刀，这一页不另排。

