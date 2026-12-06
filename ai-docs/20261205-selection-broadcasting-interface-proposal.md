# selection-broadcasting 的接口提案

> created 2026-12-05 by Claude Fable 5.2 · as-of 三维本地 main `121c44ff`（部件引擎工单第 3 刀之后）
> 部件引擎工单第 4 刀（`ai-docs/20261204-part-engine-workorder.md`；上岸表第 158 件）。不改程序。
> **2026-12-05：照这一页做了（部件引擎工单第 5 刀）；做出来的样子以三维仓 `CLAUDE.md` 第五节「selection-broadcasting」一条为准。user 同日：四条的名字和前缀「可以」；`mesh.transform`「对，越对齐越公正越好」；`scene`、`layer` 由叫的人递，和 `mesh.*` 把 `guid` 写在参数里是同一种写法（Blender 是从 `bpy.context` 拿对象）。**
> **状态：提案第三版。方向 user 12-03 定；第 3 样 user 12-05 批；别的是照定义和样本推出来、AI 定的。第 5 刀照这一页做。**
> 带引号的是 user 的原话；别的都是 AI 提的。
> 2026-12-05 第二版（同一天，Claude Fable 5.2）：user 看了第一版：「看上去还行。看一下大局图，api图，以及各个svg，检查一下，深模块窄接口，单一职责无知，不要把简单问题弄复杂了」。对着大局图和 API 表核过，收掉了三样（第八节）。

user 2026-12-03：「part.transform和自由建模.transform当然是两个不同的命令。唯一会一起调用的是对selection进行指令，这个可以单独做一个系统，以后对part+brep也用这个系统进行路由」「selection broadcasting应该是系统层吧，系统之间是可以相互依赖的」。

## 〇、一页看完

selection-broadcasting 是系统层的一家，目录 `src/systems/selection-broadcasting/`。**对外只交一样：四条命令**（一个 API 模块，前缀 `selection.`，登记在 `APIRegistry`）：

`selection.transform`、`selection.duplicate`、`selection.delete`、`selection.hide`

每条命令做三步，别的什么都不做：

1. 问「选」：这一层的 Selection 里有哪些部件、哪些图元。
2. 部件交给部件引擎的命令；图元照这一层的几何类型交给管那种几何的引擎的命令（现在只有 mesh → 自由建模的 `mesh.*`）。
3. 让「选」把 Selection 改对（删掉的拿掉、多来的那一份选上）。

```
用户态（工具的底座、交互的动作门、右键）
        │ 照名字叫 selection.*（经 APIRegistry）        │ 读 Selection：问「选」
        ▼                                               ▼
selection-broadcasting ───── 读、改 Selection ────────▶ 「选」
        │ call "part.*" / "document.part.*"      │ call "mesh.*"
        ▼                                         ▼
     部件引擎                                  自由建模（以后：硬表面）
```

对着 API 表：这一家在「对选区下指令」那一档，表上已经留着四格（变换选中的、选中的多来一份、删除选中的、藏起选中的），这一页给它们起了名字、定了参数；「上面一层只叫下面的层」对得上（`selection.*` 只叫 `part.*`、`mesh.*`、`document.*`）。

**每一样照哪条定义定的**（第三版，2026-12-05：user：「我觉得不应该有那么多我拍的，首先大局图的功能划分我已经定义的很仔细了，然后只有建模和部件引擎也都已经有样本了」。下面每一样都是照现成的定义和样本推出来的，AI 定了；和定义对不上的地方 user 指出来再改）：

| 定成什么 | 依据 |
|---|---|
| 四条命令叫 `selection.transform` / `duplicate` / `delete` / `hide`，模块 `selection` 1.0.0 | 命名的规矩（user 12-03、12-04）：前缀 = 对哪一种东西做，单数；API 表「对选区下指令」那一档留着的四格；号从 1.0.0 起（user 12-05） |
| 每条带 `scene`、`layer` 两个参数 | 大局图：现在在哪一层住用户态的工作台，系统层以下不知道用户态；视图的数据模型是虚框 |
| `selection.transform` 的参数 = `part.transform` 的那一份（挪、转、缩加一个中心） | 存法（总账 1.29、1.55、1.56）；user 12-05「对的」 |
| 图元那一边叫新加的 `mesh.transform`：收点、边、面的行号，参数同上 | 单一职责：面上有哪些点、挪转缩怎么作用到点上是 mesh 的知识，住自由建模；样本 = `mesh.deleteElements`、`mesh.duplicate`（点、边、面三样都收）。selection-broadcasting 对两家交同一份参数，里面没有算术。上岸表第 142 件（selection cohomology 收到一处）跟着落在自由建模里 |
| `selection.duplicate` 带 `partGuids` | 样本 = `part.duplicate` 的 `guids`：新的 GUID 由发起的人给 |
| 一家没有这条指令 = 这一家的东西不动、说一句，别家照做 | 现在的行为（图元和部件都选着时按 H 藏部件）；不改行为 |
| 只有一家有的做法不过这个口 | user 12-03：「唯一会一起调用的是对selection进行指令」——不是一起调用的就不在这里 |
| 读、改 Selection 都问「选」；「选」多交三个函数 | 大局图「选」那一格；用户态往下「发命令；问 3d 的拾取基座、选、各家的吸附」 |
| 接线 = 总接线的 `API_MODULES` 加一行；对别家照名字叫命令；路由的表住 selection-broadcasting 里面 | 样本 = 部件引擎的登记；`APIRegistry` 是整个 API 中心化的登记；无知原则：下面两家不知道上面有它，所以各家不向它报到 |
| 守卫：selection-broadcasting 进「各家系统互相不 import」的名单，另加一句「它 import 的系统只有 `APIRegistry` 和「选」」 | 它对部件引擎、自由建模只照名字叫命令，import 上没有依赖，现有的规矩不用松 |
| 大局图系统层加虚框（同一个提交加了），第 5 刀换成实框 | 大局图上没做、位置定了的系统都是虚框 |

## 一、现状（接口头文件）

对选区下指令现在散在四处，没有一处同时认识部件和图元。

```ts
// ① 交互的动作门 src/user-space/interaction/actions.ts（用户态；里面的函数，不出文件）
//    删除：手写的两家一起叫——全仓唯一的一处
function remove(kind: "delete" | "dissolve"): void;
//      图元 → { name: "mesh.deleteElements" | "mesh.dissolve", args: { guid: layer, points, edges, faces } }
//      部件 → 先从 view_layer.selected 里拿掉，再 { name: "document.part.delete", args: { owner: layer, parts } }
//    藏：只管部件；选着图元时说「点、边、面还不能藏」
function hide(which: "selected" | "others" | "showAll"): void;
//      → 从 view_layer.selected 里拿掉 + { name: "document.part.setProperty", args: { owner, parts, name: "hidden", value: { value: true } } }
//    同一个文件里手写的两小段：选着的这一层的直接部件（directParts）、从 Selection 里拿掉几个部件（dropFromSelection）

// ② 变换这一族工具 src/freeform/tools/transform.ts（移动、旋转、缩放、复制）：只认点、边、面
//    交出去的调用：
//      mesh.transformPoints { guid, points, xform: 12 个数 }       // 3×4，这份几何自己的坐标
//      mesh.movePoints      { guid, points, meters }               // 软选择、沿边滑：每个点自己的新位置
//      mesh.duplicate       { guid, faces?, edges?, points? }      // 抄完全不选、选上抄出来的那一份
//      mesh.duplicateMove   { guid, faces?, edges?, points?, value? }

// ③ 部件引擎 src/systems/parts/（工单第 3 刀）：参数写明主人和哪几个部件，不看 Selection；界面上还没有入口
//      part.transform  { owner, parts, transform: { position?, rotation?: { axis, angle }, scale? }, pivot? }
//      part.duplicate  { owner, parts, guids }
//      document.part.delete { owner, parts }

// ④ 「选」 src/systems/select/index.ts：读 Selection、Selection 怎么改（→ 一串调用）
export function selectionView(reader, scene, layerPath): { parts; layerPath; face: number[]; edge: number[]; point: number[]; active } | null;
export function clickCalls(reader, scene, layerPath, hit, mode): readonly Call[];
export function activeCalls(reader, scene, layerPath, hit): readonly Call[];
export function wholeLayerCalls(reader, scene, layerPath, op, canSelect): readonly Call[];
export function areaCalls(reader, scene, layerPath, rows, mode): readonly Call[];
```

Selection 住在哪（词典）：图元的 = 那份几何的图元表上的一列 `select`；部件的 = 编辑器场景的 `view_layer.selected`（一串路径）。现在在哪一层 = 工作台的视图（用户态），不在文档里。

## 二、提案（接口头文件）

```ts
// src/systems/selection-broadcasting/index.ts —— 对外只有这一样
import type { ApiModule } from "../api/registry.ts";
/** selection 这个模块：前缀 selection.，layer "system"，号 1.0.0。登记：总接线的 API_MODULES、命令清单脚本的 PRODUCT_API_MODULES 各一行。 */
export const SELECTION_API: ApiModule;
```

四条共同的两个参数：

```ts
scene: guid            // 编辑器场景（view_layer.selected 住的那一样东西）
layer: list of string  // 现在在哪一层的路径（部件 guid 的一串；根 = 空的）
```

四条共同的做法：这一层什么都没选着 = 不做、说一句（`nothingSelected`）；被叫的一条没做 = 整条不做、说那一句（和部件引擎一样）。下面 `owner` = 这一层摆的那个定义（部件的主人，也是图元所在的那份几何）。

```ts
// ---- selection.transform：把这一层选着的东西挪、转、缩 ----
{ scene, layer,
  transform: { position?, rotation?: { axis, angle }, scale? },   // 和 part.transform 的同一个样子：挪多少、绕哪根轴转多少度、沿三根轴缩几倍；不给的那一样不做
  pivot?: [x, y, z] }                                              // 转和缩的中心，这一层的坐标（默认这一层的原点）
//   部件 → part.transform { owner, parts, transform, pivot }   —— 原样交
//   图元 → mesh.transform { guid: owner, points, edges, faces, transform, pivot }   —— 新加的一条 mesh 命令（mesh 模块升一个 minor）：自己把边、面换成点，自己把挪转缩作用到点上

// ---- selection.duplicate：这一层选着的东西各多来一份，叠在原处；做完 Selection = 多来的那一份（照 Blender）----
{ scene, layer,
  partGuids: list of string（不许重） }   // 多摆的部件的 guid，一个部件一个，照主人的部件清单的先后；个数对不上 = 不做（说 needPartGuids，带着要几个）
//   图元 → mesh.duplicate { guid: owner, faces, edges, points }      —— 它自己把图元的 Selection 换成抄出来的
//   部件 → part.duplicate { owner, parts, guids: partGuids }，再让「选」把这一层选着的部件换成 partGuids
// 「复制出一份再挪开」= 同一步里先 selection.duplicate 再 selection.transform（后一条读到的 Selection 已经是多来的那一份）。

// ---- selection.delete：删掉这一层选着的东西 ----
{ scene, layer }
//   图元 → mesh.deleteElements { guid: owner, points, edges, faces }
//   部件 → 让「选」把它们从 Selection 里拿掉，再 document.part.delete { owner, parts }

// ---- selection.hide：藏起这一层选着的东西 ----
{ scene, layer }
//   部件 → 让「选」把它们从 Selection 里拿掉，再 document.part.setProperty { owner, parts, name: "hidden", value: { value: true } }
//   图元 → mesh 现在没有藏这件事：不动，说一句（第 5 样）
```

**第 3 样：变换写成挪、转、缩加一个中心（user 2026-12-05 批）**

- 来历（要求总账 1.29、1.55、1.56，2026-11-16 夜到 11-17）：摆放的位置、旋转、缩放分开存，旋转存成轴加角度、角度用度。user：「弧度的话有个问题，就四十五度、九十度这些东西存的都不干净，但是如果用三百六十度就会比较干净」「轴角可以，感觉这样的话，把毕达哥拉斯丢到水里的场景，反而比欧拉角要少一点」。
- 所以人给的「绕哪根轴、多少度、缩几倍」要原样传到 `part.transform`：给了 45 度、部件原来没转过，存的就是那根轴和 45。中间过一遍矩阵再拆回来，存进去的是 44.99999999999999 这类数。第一、二版把矩阵写成推荐，是没查这段来历。
- `part.transform` 不用改，part 模块不升号。
- 写不出来的一种情况：这一层自己在世界里被不均匀地缩过，工具又在世界坐标的轴上转，到这一层的坐标里不是纯的旋转。这时工具对图元照旧直接叫 `mesh.transformPoints` 交矩阵（属于第五节「只有 mesh 有的做法」）；部件在这种情况下怎么办 = 第 6 刀谈。

**第 4 样：新部件的 GUID。** 仓里的规矩是新的 GUID 由发起的人给（命令重跑一遍结果一样）。叫的人先问「选」这一层选着几个部件，铸那么多个。

**第 5 样：一家没有这条指令时。**

- 提案：这一家的东西不动，命令说一句（`notSupported`，带着是哪种东西、哪条指令），别家照做；选着的每一种东西都做不了 = 整条不做。和现在藏的行为对得上。
- 另一种做法 = 只要有一样做不了就整条不做。

**路由住在哪。** 「部件 → 部件引擎；图元 → 看几何类型的名字」这张表只在 selection-broadcasting 里面一处。加一家引擎（硬表面）= 表里加一种几何类型、每条指令写上叫它的哪条命令；对外的四条不改。目录里面分几个文件、用不用统一的接口，是里面的事，不写进这一页。

**依赖。** selection-broadcasting 对部件引擎和自由建模的依赖是「照名字叫它们的命令」，不用 import 这两家的文件。它 import 的只有 `APIRegistry` 的类型和「选」。

**没有的东西**：没有「只对部件」「只对图元」的开关（要只对一家做，直接叫那一家的命令）；没有藏起没选着的（见第五节）。

**再做一次上一步、马后炮**：`selection.*` 读活的 Selection，同一条调用对着现在的 Selection 再叫一次就是「再做一次」，不用另外设计。

## 三、读的问题：归「选」，不归 selection-broadcasting

第 6 刀的工具要问：选着的是哪些（数个数、拿着的不吸自己）、手柄和变换中心放在哪。

- 「这一层的 Selection 里有哪些部件、哪些图元」已经有主人：「选」（`selectionView`）。selection-broadcasting 不再交一份读法；它自己也是问「选」。
- 手柄放在哪、变换中心用哪一个（user 10-26：只选一个部件 = 组件原点和它的轴，别的 = 包围盒中心）是用户态的规矩，由工具的底座拿「选」交的清单和派生数据去算。系统层不知道这条规矩。
- 「选」现在的 `selectionView` 是给画选中的标记用的样子（部件交的是路径，还按「站在里面的不整个标」筛过）。给下指令的人用，「选」要多交一个读法：这一层摆的那个定义、这一层选着的直接部件的 guid（照部件清单的先后）、选着的点 / 边 / 面的行号。它替掉交互的动作门里手写的 `directParts`。函数的名字第 5 刀定。

## 四、和「选」、selection cohomology 各管什么

| 谁 | 管什么 | 不管什么 |
|---|---|---|
| 「选」`src/systems/select/` | Selection 住在哪、怎么读、怎么写：一下点击、框选、全选、反选；从 Selection 里拿掉几个部件、换成另外几个；Active Selection 的三条规矩 | 对选中的东西做事 |
| selection cohomology（上岸表第 142 件） | 读 mesh 的 Selection 时往低维换一次（面 → 边和点，边 → 点）；一个纯函数，只有 mesh 有 | 写 Selection；部件 |
| selection-broadcasting | 一条对 Selection 的指令分给哪一家的哪条命令；指令做完 Selection 该是什么样（决定是它的，写法是「选」的） | Selection 住在哪；人怎么选；mesh 里面怎么换维度 |

两处接缝：

1. **`view_layer.selected` 怎么写只有「选」一处知道。** 「选」多交两个函数（交回一串调用，和它现有的几个一样）：从 Selection 里拿掉这一层的几个部件；把这一层选着的部件换成另外几个。前一个现在手写在交互的动作门里（`dropFromSelection`），搬过去。
2. **selection cohomology 住自由建模里。** selection-broadcasting 把选着的点、边、面的行号原样交给 `mesh.transform`，自己不换维度。上岸表第 142 件的五处收成自由建模里的一处，第 5 刀加 `mesh.transform` 时用那一处。

顺带看到的（不在这一页里定）：「选」里点、边、面的写法现在只认 mesh（上岸表第 144 件），以后它也要按几何类型分。

## 五、不过这个口的

规矩：`selection.*` 里只收每一家都答得出意思的指令。只有一家有的做法是那一家自己的命令，工具直接叫；要和部件一起动时，和 `selection.*` 放在同一步里。

| 做法 | 怎么过 |
|---|---|
| 软选择 | 选着的东西（图元和部件）= `selection.transform`，照整个变换走；被带动的、没选着的点 = 同一步里再跟一条 `mesh.movePoints`（工具现在算软选择时带动的点本来就不含选着的点，正好分得开）。衰减怎么算留在自由建模的工具里。 |
| 沿边滑 | mesh 自己的手势，只叫 `mesh.*`；部件不参与。 |
| 溶解、只删面、只删边和面（X 的小菜单） | 照旧直接叫 `mesh.dissolve`、`mesh.deleteElements { only }`；`selection.delete` 只做普通的删除。 |
| 复制出一份再转、再缩；阵列 | 同一步里 `selection.duplicate` 接 `selection.transform`，阵列 = 重复 N 次。 |
| 藏起没选着的、全部显示 | 对的不是选着的东西；现在只有部件有。留在交互的动作门里直接叫 `document.part.setProperty`。mesh 的图元能藏了之后再谈要不要收进来。 |
| 做成唯一、创建父物体、做成组件 | 只对部件有意思，右键直接叫部件引擎（工单第 7 刀）。 |

## 六、这一页没放进来的

- **这一层锁着不能改**：现在在交互的动作门里查，这一页不搬。
- **现在在哪一层进不进文档**：视图的数据模型是单独的一期（上岸表第 174 件，大局图和 API 表上的虚框）；有了它，`scene`、`layer` 两个参数可以变成可以省的。
- 大局图的虚框换成实框、API 表上四格换成名字：第 5 刀。

## 七、第 5 刀照这一页做完应该是

- `src/systems/selection-broadcasting/`：`SELECTION_API` 登记；命令清单里多四条；公共随机乱走走得到。
- 自由建模多一条 `mesh.transform`；选中的面、边换成点的读法在自由建模里收成一处。
- 「选」多交三个函数（一个读法、两个改 Selection 的）；交互的动作门里的 `directParts`、`dropFromSelection` 没了。
- 交互的动作门里的删除、藏起选中的改成各叫一条 `selection.*`。
- 变换、多来一份两条登记好、有测试，界面上的入口等第 6 刀。

## 八、第二版收掉了什么（2026-12-05）

对着大局图（「选」那一格：选区怎么改；用户态往下「只有两条路：发命令；问 3d 的拾取基座、选、各家的吸附」）和 API 表核出来的：

1. **读法 `held`、`extent` 拿掉了。** 「这一层选着哪些」已经有主人（「选」），第一版又立了一份 = 一样知识两个住处。`extent` 里「只拿着一个部件时另交原点和轴」是在替用户态的规矩备料，系统层不该知道；它还要叫的人递一个问派生数据的函数进来。
2. **每一家交一份的接口（第一版的 `Family`）和五个文件的排法拿掉了。** 两家、四条指令，一张表就够；里面怎么排不属于对外的接口。
3. **`selection.hide` 的 `unselected` 参数拿掉了。** 藏起没选着的对的不是选着的东西，现在只有部件有。

对外从「四条命令 + 两个读法 + 两个类型」收成四条命令。

同一天稍后：第 3 样从矩阵改成挪、转、缩加一个中心（user 批），见第二节。
