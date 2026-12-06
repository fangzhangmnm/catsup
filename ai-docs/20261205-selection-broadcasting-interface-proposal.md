# selection-broadcasting 的接口提案

> created 2026-12-05 by Claude Fable 5.2 · as-of 三维本地 main `121c44ff`（部件引擎工单第 3 刀之后）
> 部件引擎工单第 4 刀（`ai-docs/20261204-part-engine-workorder.md`；上岸表第 158 件）。不改程序。
> **状态：提案，user 没批。批之前不照这一页施工。**
> 带引号的是 user 的原话；别的都是 AI 提的。

user 2026-12-03：「part.transform和自由建模.transform当然是两个不同的命令。唯一会一起调用的是对selection进行指令，这个可以单独做一个系统，以后对part+brep也用这个系统进行路由」「selection broadcasting应该是系统层吧，系统之间是可以相互依赖的」。

## 〇、一页看完

selection-broadcasting 是系统层的一家，目录 `src/systems/selection-broadcasting/`。对外交两样：

1. **四条命令**（一个 API 模块，前缀 `selection.`，登记在 `APIRegistry`）：`selection.transform`、`selection.duplicate`、`selection.delete`、`selection.hide`。每条的意思都是「对这一层的 Selection 里的东西做某件事」：读活的 Selection，把这一层选着的直接部件交给部件引擎的命令、把这一层选着的图元照这一层的几何类型交给管那种几何的引擎的命令（现在只有 mesh → 自由建模的 `mesh.*`），再把 Selection 跟着改对（删掉的拿掉、多来的那一份选上）。
2. **两个读法**（普通的函数，不是命令）：这一层的 Selection 里拿着的是哪些东西；它们合起来占多大地方。

```
用户态（工具的底座、交互的动作门、右键）
        │  照名字叫 selection.*（经 APIRegistry）          读：held / extent
        ▼
selection-broadcasting ── 每一家交一份（部件一份、每种几何类型一份）
        │ call "part.*" / "document.part.*"        │ call "mesh.*"
        ▼                                           ▼
     部件引擎                                    自由建模（以后：硬表面）
        └────────────── 文件模型 API（document.*）──────────────┘
```

**要 user 点头的七样**（每样的正文在后面对应的节）：

1. **第一批四条指令的名字和参数**（第二节）。
2. **「现在在哪一层」由叫的人递**：每条命令带 `scene`（编辑器场景）和 `layer`（这一层的路径）两个参数。原因：现在在哪一层住在工作台的视图里，系统层读不到。
3. **`selection.transform` 的变换写成一个 3×4 的矩阵**（这一层的坐标），跟 `mesh.transformPoints` 一样；部件那一边要 `part.transform` 多收一种写法（给矩阵），part 模块升一个 minor。另一种做法 = 跟 `part.transform` 现在一样写成挪、转、缩加一个中心。两种的差别在第二节 2.1。
4. **多来一份时新部件的 GUID 由叫的人给**，叫之前用读法问一声有几个部件。
5. **某一家没有这条指令时**：这一家的东西不动、说一句，别家照做；每一家都做不了 = 整条不做。（现在的例子：藏——mesh 的图元还不能藏。）
6. **selection-broadcasting 也回答读的问题**（拿着的是哪些、占多大地方）；手柄放在哪、变换中心用哪一个这类规矩留在用户态。
7. **只有 mesh 有的做法不过这个口**：软选择带动的没选中的点、沿边滑、溶解、只删面这类，照旧是 `mesh.*` 的命令，由自由建模的工具直接叫，和 `selection.*` 放在同一步里。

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

// ② 变换这一族工具 src/freeform/tools/transform.ts（移动、旋转、缩放、复制）：只认点、边、面
//    读选区：selectedElements(reader, layer, "point" | "edge" | "face") → pointsOf(...)（选中的面、边 → 点）
//    交出去的调用：
//      mesh.transformPoints { guid, points, xform: 12 个数 }       // 3×4，这份几何自己的坐标
//      mesh.movePoints      { guid, points, meters }               // 软选择、沿边滑：每个点自己的新位置
//      mesh.duplicate       { guid, faces?, edges?, points? }      // 抄完全不选、选上抄出来的那一份
//      mesh.duplicateMove   { guid, faces?, edges?, points?, value? }

// ③ 部件引擎 src/systems/parts/（工单第 3 刀）：参数写明主人和哪几个部件，不看 Selection；界面上还没有入口
//      part.transform  { owner, parts, transform: { position?, rotation?: { axis, angle }, scale? }, pivot? }
//      part.duplicate  { owner, parts, guids }
//      document.part.delete { owner, parts }

// ④ 「选」 src/systems/select/index.ts：Selection 怎么改（一下点击、框选、全选 → 一串调用）
export function selectionView(reader, scene, layerPath): { parts; layerPath; face: number[]; edge: number[]; point: number[]; active } | null;
export function clickCalls(reader, scene, layerPath, hit, mode): readonly Call[];
export function activeCalls(reader, scene, layerPath, hit): readonly Call[];
export function wholeLayerCalls(reader, scene, layerPath, op, canSelect): readonly Call[];
export function areaCalls(reader, scene, layerPath, rows, mode): readonly Call[];
```

Selection 住在哪（词典）：图元的 = 那份几何的图元表上的一列 `select`；部件的 = 编辑器场景的 `view_layer.selected`（一串路径）。现在在哪一层 = 工作台的视图（用户态），不在文档里。

## 二、提案（接口头文件）

### 2.0 对外的全部

```ts
// src/systems/selection-broadcasting/index.ts —— 对外只有这三样
import type { ApiModule } from "../api/registry.ts";

/** selection 这个模块：前缀 selection.，layer "system"，号 1.0.0。登记：总接线的 API_MODULES、命令清单脚本的 PRODUCT_API_MODULES 各一行。 */
export const SELECTION_API: ApiModule;

/** 这一层的 Selection 里拿着的是哪些。编辑器场景读不出、这一层走不通 = null。 */
export function held(reader: AssetReader, scene: Guid, layer: readonly string[]): Held | null;

/** 拿着的东西合起来占的地方，这一层的坐标。什么都没拿着 = null。 */
export function extent(reader: AssetReader, held: Held, boundsOfAsset: (asset: Guid) => Box3 | null): Extent | null;

export interface Held {
  /** 这一层摆的那个定义：部件的主人，也是图元所在的那份几何。 */
  readonly owner: Guid;
  /** 这一层选着的直接部件的 guid，照主人的部件清单的先后。 */
  readonly parts: readonly string[];
  /** 这一层选着的图元；这一层没有几何、这种几何类型没有哪一家认 = null。 */
  readonly elements: {
    /** 这份几何的几何类型的名字（现在只会是 "mesh"）。 */
    readonly geometryType: string;
    /** 照 select 列原样读出来的行号（不换维度）。 */
    readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[];
    /** 跟着一起动的点：选中的点，加上选中的边、面上的点（selection cohomology 往低维读一次）。 */
    readonly points: readonly number[];
  } | null;
}
export interface Extent {
  readonly min: Vec3; readonly max: Vec3;
  /** 只拿着一个部件、没有图元时：这个部件在这一层里的摆放（原点和三根轴）；别的 = null。 */
  readonly single: { readonly origin: Vec3; readonly axes: readonly [Vec3, Vec3, Vec3] } | null;
}
```

### 2.1 四条命令

四条共同的两个参数：

```ts
scene: guid            // 编辑器场景（view_layer.selected 住的那一样东西）
layer: list of string  // 现在在哪一层的路径（部件 guid 的一串；根 = 空的）
```

四条共同的做法：先 `held` 读活的 Selection；什么都没拿着 = 不做、说一句（`nothingSelected`）；有东西 = 照下面各条叫别的命令；被叫的一条没做 = 整条不做、说那一句（和部件引擎一样）。

```ts
// ---- selection.transform ----
// 把这一层选着的东西挪、转、缩。
{
  scene, layer,
  xform: numbers<f64>   // 12 个数，3×4 行优先，这一层的坐标，平移的单位是米（和 mesh.transformPoints 同一种写法）
}
//   图元 → mesh.transformPoints { guid: owner, points: held.elements.points, xform }          —— 照矩阵，不走样
//   部件 → part.transform { owner, parts, xform }                                             —— 矩阵乘到每个部件的摆放上，再拆回位置、旋转、缩放；拆不进去的切变丢掉（照 Blender）

// ---- selection.duplicate ----
// 这一层选着的东西各多来一份，叠在原处；做完 Selection = 多来的那一份（照 Blender：抄完选上抄出来的）。
{
  scene, layer,
  partGuids: list of string（不许重）   // 多摆的部件的 guid，一个部件一个，照 held.parts 的先后；个数对不上 = 不做（说 needPartGuids，带着要几个）
}
//   图元 → mesh.duplicate { guid: owner, faces, edges, points }      —— 它自己把图元的 Selection 换成抄出来的
//   部件 → part.duplicate { owner, parts, guids: partGuids }，再把 view_layer.selected 里这一层的直接部件换成 partGuids
// 「复制出一份再挪开」= 同一步里先 selection.duplicate 再 selection.transform（后一条读到的 Selection 已经是多来的那一份）。

// ---- selection.delete ----
// 删掉这一层选着的东西。
{ scene, layer }
//   图元 → mesh.deleteElements { guid: owner, points, edges, faces }
//   部件 → 从 view_layer.selected 里拿掉，再 document.part.delete { owner, parts }

// ---- selection.hide ----
// 藏起这一层选着的东西；unselected = true 藏起没选着的（照 Blender 的 hide(unselected)）。
{ scene, layer, unselected?: boolean }
//   部件 → 从 view_layer.selected 里拿掉，再 document.part.setProperty { owner, parts, name: "hidden", value: { value: true } }
//   图元 → mesh 现在没有藏这件事：不动，说一句（第 5 样）
```

**第 3 样：`selection.transform` 的变换怎么写——两种做法**

- 写成矩阵（上面写的）：工具现在算出来的就是这一层坐标里的 3×4 矩阵，原样交。图元不走样。部件存不了切变，照 Blender 丢掉。要 `part.transform` 多收一个参数 `xform`（和现在的 `transform` + `pivot` 二选一），part 模块 1.1.0 → 1.2.0；折矩阵的算术加在 `placement-math.ts`。
- 写成挪、转、缩加一个中心（`part.transform` 现在的参数）：`part.transform` 不用改；mesh 那一边由 selection-broadcasting 把它拼成矩阵。这一层自己在世界里被不均匀地缩过时，工具在世界坐标里转一下，到这一层的坐标里不再是一个纯的旋转，这种写法写不出来，图元会和现在的结果不一样。

**第 4 样：新部件的 GUID**。仓里的规矩是新的 GUID 由发起的人给（命令重跑一遍结果一样）。叫 `selection.duplicate` 之前，叫的人先用 `held` 问有几个部件、铸那么多个 GUID。

**不给的参数**：没有「只对部件」「只对图元」这种挑一家的开关。要只对一家做，直接叫那一家自己的命令。

**再做一次上一步、马后炮**：`selection.*` 读活的 Selection，所以同一条调用对着现在的 Selection 再叫一次就是「再做一次」；马后炮换参数重做照旧（撤回去之后 Selection 也回到做之前）。

### 2.2 它怎么知道哪样东西归哪一家；加一家引擎改哪里

目录里面每一家交一份，样子相同（下面这个接口不出目录；`Family` 是这一页临时用的名字，不是术语，名字 user 没定）：

```ts
// src/systems/selection-broadcasting/family.ts
interface Family<Things> {
  /** 这一层里选着的、归这一家的东西；没有 = null。 */
  held(reader: AssetReader, at: { scene: Guid; layer: readonly string[]; owner: Guid }): Things | null;
  /** 这些东西占的地方（这一层的坐标）。 */
  extent(reader: AssetReader, owner: Guid, things: Things, boundsOfAsset: (asset: Guid) => Box3 | null): Box3 | null;
  /** 每条指令 → 要叫的命令（一串 { name, args }）。没写 = 这一家没有这条指令。 */
  transform?(owner: Guid, things: Things, xform: readonly number[]): Call[];
  duplicate?(owner: Guid, things: Things, guids: readonly string[]): Call[];
  delete?(owner: Guid, things: Things): Call[];
  hide?(owner: Guid, things: Things): Call[];
}
```

```
src/systems/selection-broadcasting/
  index.ts          对外的三样
  commands.ts       四条命令：读 held → 问每一家要调用 → 照先后 call → 改 Selection
  family.ts         上面的接口 + 路由的表
  families/parts.ts 部件这一家（→ part.* / document.part.*）
  families/mesh.ts  mesh 的图元这一家（→ mesh.*）
```

路由只有一张表，住 `family.ts`：

- 这一层选着的直接部件 → 部件这一家（永远有）。
- 这一层选着的图元 → 看这一层摆的那个定义的几何类型的名字，查表 `{ mesh: families/mesh.ts }`。表里没有（`empty`、不认识的几何类型）= 这一层没有归它管的图元。

**加一家引擎（硬表面）**= 写一个 `families/hard-surface.ts` + 表里加一行；四条命令、对外的三样不改。

**依赖的样子**：selection-broadcasting 对部件引擎和自由建模的依赖是「照名字叫它们的命令」；这一页的设计里它不用 import 这两家的任何文件。它 import 的是：`APIRegistry` 的类型、元婴的读法、编辑器场景的读法、「选」（下面第四节）。守卫怎么写是第 5 刀开工时报的事，这里只说明有这个事实。

### 2.3 一家没有这条指令时（第 5 样）

- 这一家的东西不动；命令说一句（`notSupported`，带着是哪一家、哪条指令）；别家照做。
- 拿着的每一家都没有这条指令 = 整条不做、说一句。
- 现在唯一的例子：`selection.hide` 对着 mesh 的图元。和现在的行为对得上（只选着图元时说「点、边、面还不能藏」；图元和部件都选着时藏部件）。
- 另一种做法 = 只要有一家做不了就整条不做。

## 三、读的问题（第 6 样）

第 6 刀（变换这一族工具对选区下指令）要问三件事：手柄放在哪、变换中心在哪、挪的时候哪些东西是拿着的（拿着的不吸自己）。三件都要先知道「这一层的 Selection 里各家的东西是哪些」——和四条命令用的是同一张路由表。

提案：selection-broadcasting 交事实（`held`、`extent`），规矩留在用户态。

- `held` = 拿着的是哪些（部件的 guid、图元的行号、跟着动的点）。「拿着的不吸」照它算。
- `extent` = 合起来的包围盒；只拿着一个部件时另交这个部件的原点和轴。
- 「只选一个部件 = 用组件原点和它的轴，别的 = 包围盒中心」（user 10-26）这条规矩由工具的底座照 `extent` 交的两样去选，不写在系统层。
- 部件的包围盒要知道它摆的那个定义有多大，这是派生数据；`extent` 让叫的人递一个问法进来（`boundsOfAsset`），selection-broadcasting 自己不 import 派生数据。
- 这两个读法现在是普通的函数。读的 API（给读起名字、登记；上岸表第 161 件）定了之后再照那边的规矩登记，这一页不先起名字。

另一种做法 = selection-broadcasting 只管命令，读的问题由工具的底座自己读两处 Selection 再合。这样路由的知识会有两个住处（系统层一份、底座一份）。

## 四、和「选」、selection cohomology 各管什么

三件都读 Selection，分法：

| 谁 | 管什么 | 不管什么 |
|---|---|---|
| 「选」`src/systems/select/` | Selection 怎么改：一下点击、框选、全选、反选 → 写 `select` 列和 `view_layer.selected`；Active Selection 的三条规矩 | 对选中的东西做事 |
| selection cohomology（上岸表第 142 件） | 读 mesh 的 Selection 时往低维换一次（面 → 边和点，边 → 点）；一个纯函数，只有 mesh 有 | 写 Selection；部件 |
| selection-broadcasting | 读 Selection → 对选中的东西下指令；指令做完 Selection 该是什么样（删掉的拿掉、多来的那一份选上）；回答拿着的是哪些 | 人怎么选；mesh 里面怎么换维度 |

两处接缝：

1. **`view_layer.selected` 怎么写只有「选」一处知道。** selection-broadcasting 要「从 Selection 里拿掉这几个部件」「把这一层选着的部件换成另外几个」时叫「选」交的函数，不自己拼那条 `document.asset.setPropertyValues`。「选」要多交两个函数（现在这段拼法手写在交互的动作门里：`dropFromSelection`）。
2. **selection cohomology 那个纯函数要住在自由建模和 selection-broadcasting 都够得着的地方**（两家都要用：`families/mesh.ts` 算跟着动的点，自由建模的工具和底层动作现在各写了一遍，一共五处）。selection-broadcasting 在自由建模上面，所以不能放在 selection-broadcasting 里。放哪个目录是上岸表第 142 件的事；这一页只要求 `families/mesh.ts` 用那一份、不写第六遍。第 142 件没做之前，第 5 刀先用哪一份开工时报。

顺带看到的（不在这一页里定）：「选」里点、边、面的写法现在也只认 mesh（上岸表第 144 件），以后它也需要「几何类型 → 哪一家」这张表。

## 五、只有 mesh 有的做法（第 7 样）

规矩：`selection.*` 里只收每一家都答得出意思的指令。只有一家有的做法是那一家自己的命令，工具直接叫；要和部件一起动时，和 `selection.*` 放在同一步里。

| 做法 | 怎么过 |
|---|---|
| 软选择 | 选着的东西（图元和部件）= `selection.transform`，照整个变换走；被带动的、没选着的点 = 同一步里再跟一条 `mesh.movePoints`（现在工具算软选择时带动的点本来就不含选着的点，正好分得开）。衰减怎么算留在自由建模的工具里。 |
| 沿边滑 | mesh 自己的手势，只叫 `mesh.*`；部件不参与（Blender 里也是只有编辑网格时有）。 |
| 溶解、只删面、只删边和面（X 的小菜单） | 照旧直接叫 `mesh.dissolve`、`mesh.deleteElements { only }`；`selection.delete` 只做普通的删除。 |
| 复制出一份再转、再缩；阵列 | 同一步里 `selection.duplicate` 接 `selection.transform`，阵列 = 重复 N 次。现在 mesh 这边「先把原来的点摆过去、抄、再摆回来」的写法第 6 刀可以换掉。 |

以后软选择要不要像 Blender 那样成为变换的一个选项（部件也照距离衰减）= 给 `selection.transform` 加一个可以省的参数，那时再谈，第一批不做。

## 六、这一页没放进来的

- **全部显示**（Alt+H）：不是对 Selection 的指令（Blender 里也是另一条 reveal），留在交互的动作门里直接叫 `document.part.setProperty`。
- **这一层锁着不能改**：现在在交互的动作门里查，这一页不搬。
- **现在在哪一层进不进文档**：视图的数据模型是单独的一期（上岸表第 174 件）；到时候 `scene`、`layer` 两个参数可以变成可以省的。
- **做成唯一、创建父物体、做成组件**：只对部件有意思，是部件引擎的命令，右键直接叫（工单第 7 刀），不经 selection-broadcasting。
- **守卫怎么改**（系统之间依赖的方向）、大局图多一格：第 5 刀。

## 七、第 5 刀照这一页做完应该是

- `src/systems/selection-broadcasting/` 五个文件；`SELECTION_API` 登记；命令清单里多四条；公共随机乱走走得到。
- 交互的动作门里的删除、藏起选中的、藏起没选中的改成各叫一条 `selection.*`；`dropFromSelection` 搬进「选」。
- `part.transform` 多收 `xform`（如果第 3 样选矩阵）。
- 变换、多来一份两条登记好、有测试，界面上的入口等第 6 刀。
