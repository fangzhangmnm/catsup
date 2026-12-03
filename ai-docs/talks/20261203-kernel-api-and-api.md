# 讨论：Kernel API 和 API；只能用 API 写；adapter 系统

> created 2026-12-03 by Claude Fable 5.2 · as-of 三维本地 main（v0.19.22x）
> 状态：**两个官方词 user 定了；要求的方向 user 定了；范围四处没定（AI 问了，等回）。**

## user 的原话（2026-12-03，照抄，一条消息三行）

> 「顺便定一个官方词，【Kernel API】，就是元婴的系统往上暴露的。然后这一期完成之后要求是只能用api写，其他直接调用元婴的都写一个需要慢慢消灭的adapter系统
> 与其对立的官方词是【API】，就是非kernel的，比如各种糖，算法，或者用户态操作
> 以后我说的MCP说的也是这个」

## 定了的

- 官方词 **Kernel API**：元婴这个系统往上暴露的那一层。
- 官方词 **API**：和 Kernel API 相对，不是 kernel 的那一层——各种糖、算法、用户态的操作。
- 要求：这一期完成之后只能用 API 写；别的直接调用元婴的，写一个需要慢慢消灭的 adapter 系统。
- 以后 user 说 MCP，说的也是「这个」。

## 现状（AI 读代码，2026-12-03）

- 元婴的契约页（`ai-docs/20261124-yuanying-api-contract.md`，草稿）把 API 分三块：写真相的、读真相的、读派生数据的；「语法糖不归元婴」（user 11-24）。命令登记册里每条命令带一个级：底层（照写的面一一对应）、上层（各部门打包的）。
- 元婴里登记的命令：底层 `asset.*` 十七条；上层的 `asset.shallowCopy`、`asset.remapUsers` 和八条 `part.*`。自由建模登记的 `mesh.*` 四十多条都是上层。
- 元婴外面直接拿写的面（`AssetWriter`，契约页叫「生的写」）的只有自由建模：底座的实现 `src/freeform/kernel/edit-mesh-on-asset.ts`。别的系统、用户态写东西都是交命令的调用。
- 直接 import 元婴去读的文件：派生数据 20 个、用户态 11 个、自由建模的工具 9 个、别的系统 4 个、app 壳 2 个。

## AI 的读法（user 没逐字说）

- 自由建模的底座直接拿写的面，就是「直接调用元婴」的那一类；照 user 的话它该收进 adapter 系统，以后改成只经 Kernel API 写。
- 部件引擎、selection-broadcasting 是新写的，从第一天起只经 Kernel API 写。

## 问了 user、没回的

1. Kernel API 的范围：只算元婴的底层命令和读的口，还是元婴里登记的全部命令（含八条部件的命令、浅拷贝、改指）。
2. 「直接调用元婴」算不算读：只管写（现在只有自由建模一家），还是读表也要过 Kernel API（那样涉及几十个文件）。
3. 「这一期」指哪一期：部件引擎这一批，还是上岸。
4. MCP 指 API、Kernel API，还是两层合起来。

账 = 上岸表第 160 件。

## 第二轮（2026-12-03）：读也做 API；判据；这一期；MCP

user 逐条回的（每行前半是 user 引的 AI 的话，这里只抄 user 自己说的）：

- 对「直接 import 元婴去读的地方多」：「这个也设计一下，我之前说的是写必须用api，但是其实读也可以做一个，这样就和python对齐。我们以后需要维护一张api表的svg」
- 对「Kernel API 的范围」：「解释一下。反正参考blender的做法」
- 对「直接调用元婴算不算读」：「引擎胶水相关的不算，比如读性能状态之类的。但是具体的操作，读，算，反正还是那句话。mcp或者用户想要做的事情」
- 对「这一期指哪一期」：「部件引擎这一期」
- 「MCP 是model context protocol，这一期做好之后ai可以直接用我们的api建模（差一个看的功能）」

**定了的（user 的话）**

- 读也做 API，和 Blender 的 Python API 对齐。以后维护一张 API 表的 SVG。
- 哪些读、算要经 API 的判据：MCP 或者用户想要做的事情。引擎的胶水不算（比如读性能状态这一类）。
- 「这一期」= 部件引擎这一期。
- MCP = Model Context Protocol。这一期做好之后 AI 可以直接用三维的 API 建模，差一个看的功能。

**Kernel API 的范围那一问，AI 的解释**

- 元婴的代码里现在登记着两种命令。① 十七条原子（`asset.*`）：一条对着一个最小的写动作（加一样东西、写一个 property、加一列、写一批格、放一段字节）。② 十条拼出来的：八条部件的（`part.add`、`delete`、`setOwner`、`reorder`、`setAsset`、`setProperty`、`revertProperty`、`makeUnique`）、`asset.shallowCopy`、`asset.remapUsers`。契约页 11-24 把 ② 列成「糖」（每一条拆开都是原子、中间每一步文档都合法），并且记着 user 当时的话「语法糖以后在管，这个不归元婴」；可是这十条的代码一直住在元婴里，是直接拿写的面写的。
- 问的是 ② 算哪一边。算 Kernel API = 留在元婴里不动，部件引擎只放三条新的。算 API = 照「只能用 API 写」要搬出元婴、改成只叫原子：八条部件的搬进部件引擎，另外两条另找住处。
- Blender 的做法（AI 凭记忆，没核源码）：Blender 分 kernel（blenkernel，函数叫 `BKE_…`）和 editors（操作，`…_OT_…`，Python 里是 `bpy.ops`）。往集合里放一个物体、设父子、抄一个数据块、把指着旧的改指新的，这些都在 kernel 里，Python 里是数据类型上的函数（`collection.objects.link(obj)`、`obj.parent = …`、`id.copy()`、`id.user_remap(new)`）——参数写明、不看选区、不进撤销，做完数据是对的。看选区、看模式、进撤销的才是操作（`bpy.ops.object.parent_set`、`object.duplicate`、`object.make_single_user`）。网格的算法另有一层（`bmesh.ops`）：参数写明，不是操作。
- 照 Blender：② 里九条（部件的七条、浅拷贝、改指）是 kernel 这一类，算 Kernel API、留在元婴；`part.makeUnique` 在 Blender 里是操作那一层的（抄一份再改指），算 API，搬进部件引擎。AI 的建议就是照这个分。和 11-24「糖不归元婴」在这九条上不一样，要 user 说一句。
- 不管怎么分，部件引擎的新命令都可以叫现成的 `part.add`、`part.setOwner`（API 可以叫 API，最后都落到原子上）；不许的只有绕过命令直接拿写的面。

**读的 API：AI 的设计（没批）**

- 现状比数出来的好：元婴外面读真相几乎都经同一个只读的入口（`AssetReader`：在不在、有哪些、照路读一个值、一种图元的表和整列、字节、谁指着它），加几样带解释的读法（什么算一个部件 `partsOf`、覆盖怎么生效 `effectiveProperty`、Active Selection、网格的圈 `lib/mesh`、编辑器场景 `lib/editor-scene`）。用户态、工具、系统从元婴 import 的大多是类型。缺的不是门，是这些读没有名字、不在清单上、MCP 叫不到。契约页 11-24 已经有「读真相的」「读算出来的数据的」两块草稿（名字照「read 加宾语」），没批。
- 分法和写的一样：
  - Kernel API 的读：读真相（上面那个入口，一条一个名字）；带解释的读法（部件、覆盖、引用、展开）；读派生数据（谁摆着谁、谁指着谁、每一份摆在世界里哪、外框、三角形、在不在部件树里）；历史能不能撤、改没改过。
  - API 的读：算的那一类（网格里一个点连着哪些边和面、选区往低维的映射、量距离和面积、一条射线打到什么）；用户态的状态（选了什么、Active 是谁、现在在哪一层、相机、手上的工具、配置）——对着 Blender 的 `bpy.context`。
- 怎么暴露：和命令一样登记成有名字的问法（名字、一句说明、参数的样子、交回什么），进同一张生成的清单，MCP 照名字叫。程序里面的人叫的是同一个函数、不过 JSON；整列的数据交数组本身（对着 Blender 的 `foreach_get`），到 MCP 那一头才变成 JSON。
- 不用过 API 的（照 user 的判据，AI 的归类）：派生数据里面读元婴的表、订阅变动、显示和吸附每帧的热路、财政部、撤销库里面、文件库和 app 壳开包存盘。
- 这一期的验收（AI 的读法）：只照名字叫命令和问法、参数全是 JSON，能从一份空文档把一个带部件的模型建出来、再读回来核对。MCP 的壳和「看」（给 AI 一张画面）不在这一期里。

**API 表的 SVG（AI 提的样子）**：脚本从命令的登记册和问法的登记册生成，和 `api/commands.md` 同一个来源。行 = 前缀（asset、part、mesh、history、selection……），列 = Kernel API 写、Kernel API 读、API 写（糖和算法）、API 读、用户态的操作；格子里列名字；还经 adapter 的、没做的各一种颜色。

账 = 上岸表第 160–162 件。
