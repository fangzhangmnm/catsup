# 第六刀施工单：显示重写（读列的显示几何、交给引擎的那道接口的上游一半、只补动过的、新的线不再踩老东西）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 dd473a63（第五刀在做，代码还是 05a57193）
> **状态：草稿，没有发。第五刀停了、统筹读完、user 说开才发。** 第五刀做出来的样子如果和这一页假设的不一样，发之前照它改。
> user 11-21 定的（总账 1.327 到 1.329）：「留着老内核这条路 no」；现成的显示算法改写成读新格式列的新函数、老的当标准答案：「可以」；邻接「好，做呗。不用留内存吧」；「现在可以先sunset颜色」；「现在先把重写的接口定好」；放置「平舒服」；老的定义图库「确定没人用了删」。
> 接口为什么长这样、每个决定的理由、没接的东西的账 = `20261121-render-seam-design.md`。老东西的清单 = `20261121-old-code-under-new-line.md`。
> 写之前重读了老的那条线：`src/editor/pool-mesh.ts` 的面和边的记录、`src/scene/fan-normal.ts`、`src/mesh/edge-smooth.ts`、`src/mesh/mesh-view.ts`、`src/format/triangulate.ts`、`src/editor/profile-edges.ts` 里往面里走的方向；第四刀的 `src/workpiece-view/{display-mesh,stream}.ts`、`lib/expansion/index.ts`。
> **11-21 会诊过**（六科，统筹一个人分科做，没有开子代理；总账 2.358）：照它改了七处——顶点的位置带一个原点；「哪些变了」的表加两行；放置的数组每次新开；线的面数和零长的角照老的写清；随机一百步加四种动作和写死的种子；点名要弄坏的几处；写明一次拉取里工件不变。
> **这一刀只认这一页。**

## 〇、先读这八条

1. **限时六十分钟**【统筹提的，开刀时 user 定】。做完就停，照实报。
2. **分五段，按先后做。每一段类型检查干净、点名的测试绿了才提交。** 到时间了在段的边界停。
3. **新的线跑起来时不许再 import 老东西。** 做完之后 `src/workpiece-view` 里不是测试的文件，能 import 的只有：`lib/workpiece` 和 `lib/expansion` 的出口、第一段新写的接口文件、第二段点名的纯数学。**测试里**可以 import 老的那条线，拿它当标准答案。
4. **老的显示算法是标准答案，不是要搬的代码。** 面和边的记录、扇内法线、平滑判定：照下面写的结果重写成读列的函数，不 import、不照抄结构。切三角是纯数学，不重写，见第二段。
5. **不留成品，不留邻接。** 显示几何每次现算，交出去就不是你的了。上游留着的状态只许是第三段点名的那三样。想多留一样：停下来报。
6. **多答不算错，少答才算错。** 「哪些变了」拿不准的时候宁可多答、或者答「说不清」；但第三段点了名的那几种动作不许多答到别的几何上去。
7. 两句话顶着、或者照做会很别扭：停下来，写进报告，不许自己挑一边。有大的取舍立刻停下来报。
8. 不碰画画内核那份拷贝、老的 app 的行为、引擎现在的实现。测试只用公开的面。不推送、不合主分支。只提交自己的文件，不用 `git add -A`。代价是指导意见，不为它写测试。

## 一、这一刀做成什么

```
工件 ─(走法)──────────────────────────→ 每份几何的全部放置（矩阵排成数组）─┐
     └─(显示几何：读列，现算)→ 每份几何的三角形和线（不带颜色）────────────┴─ SceneSource ─→ 引擎（以后重写）
                                                                              └→ 对账用的假引擎（这一刀写，测试用，也是引擎该怎么拉的样板）
```

| 段 | 做什么 |
|---|---|
| 一 | 接口落成一个类型文件 |
| 二 | 显示几何：读列的新函数 |
| 三 | 上游的那一头：实现 `SceneSource` |
| 四 | 对账用的假引擎，和随机一百步 |
| 五 | 收尾：删第四刀那两个踩老东西的文件、名单守卫、删老的定义图库 |

## 二、第一段：接口

新文件 `src/minccino/contract/scene-source.ts`。只有类型，不 import 任何东西（引擎只认自己的类型；GUID 在这里就是 `string`）。

```ts
export type PoolId = string;   // 一份几何 = 一个 asset 的 GUID

/** 上游给引擎的全部内容。引擎来拉；上游不通知谁。 */
export interface SceneSource {
  /** 现在是第几号。内容每变一次加；一步开着时每记一次变动也加；层的眼睛变了也加。没变 = 引擎这一帧什么都不问。从 1 起。 */
  readonly revision: number;
  /** 第 since 号之后变了什么。since 等于 revision = 两个空的。说不清（隔太久、since 是 0）= null，引擎全部重拿。 */
  changedSince(since: number): SceneDelta | null;
  /** 现在要画的几何 = 放置不是零个的那些。全部重拿时用。 */
  pools(): readonly PoolId[];
  /** 一份几何的顶点数据。现算；交出去之后上游不留、不再碰。这个 asset 现在画不了 = null。
   *  origin = 引擎挑的一个原点（这份几何自己的坐标，米）：位置是在双精度里减掉它之后再变成单精度的。不给 = 几何自己的原点。 */
  geometry(pool: PoolId, origin?: readonly [number, number, number]): PoolGeometry | null;
  /** 一份几何的全部放置。零个 = 这份几何不画了，引擎可以放掉。 */
  placements(pool: PoolId): PoolPlacements;
  /** 第 i 个放置是哪个物体：从根下来的部件 GUID。 */
  pathOf(pool: PoolId, i: number): string[];
}
export interface SceneDelta {
  /** 顶点数据要重拿的。 */
  readonly geometry: readonly PoolId[];
  /** 放置要重拿的。不再画的也在这里面：重拿回来是零个。 */
  readonly placements: readonly PoolId[];
}
export interface AttrArray { readonly array: Float32Array | Int8Array | Int16Array | Uint8Array | Uint16Array; readonly size: number; readonly normalized?: boolean }
export interface PoolGeometry {
  /** 三角形，每个三个顶点，不共用顶点。属性按名字带，每顶点一格。这一刀有 position（3，米，相对 origin）和 normal（3）。 */
  readonly tris: { readonly count: number; readonly attributes: Readonly<Record<string, AttrArray>> };
  /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
  readonly groups: readonly { readonly slot: number; readonly start: number; readonly count: number }[];
  /** 线段，一条边一段。属性按名字带，每段一格。这一刀有 a、b（各 3）、w1、w2（各 3）、flag（1）、seam（1）。 */
  readonly lines: { readonly count: number; readonly attributes: Readonly<Record<string, AttrArray>> };
}
export interface PoolPlacements {
  readonly count: number;
  /** 世界矩阵，每个 12 个双精度（3×4 行优先）。先后 = 走法走到的先后。每次交回新开的数组。 */
  readonly matrices: Float64Array;
}
```

和设计稿第一稿比，改了一处：线也按名字带属性（原来只有「哪一种线」）。老的线记录里有两侧的面往面里走的方向和挨着几张面，引擎画外轮廓、软边只在成为轮廓时出现，靠的是它们；只交「哪一种」以后接不上。

## 三、第二段：显示几何（读列，现算）

新文件 `src/workpiece-view/display-geometry.ts`。一个纯函数：

```ts
export type DisplayResult =
  | { readonly kind: "drawn"; readonly geometry: PoolGeometry }
  | { readonly kind: "unreadable"; readonly detail: string };
/** geo = 一个自由建模的 asset 的几何；smoothDefault = 它的 property smooth_default，原样给。 */
export function displayGeometry(geo: Geometry, smoothDefault: Json | undefined, origin?: readonly [number, number, number]): DisplayResult;
```

它只管自由建模这一种几何。是不是自由建模由调它的人照 `definition_type` 判，它不猜。

**读什么。** 图元四种：`point`、`corner`、`face`、`edge`。必须有的列：`point.position`（宽 3，说明里的单位必须是 `1e-6 m`，算之前乘 1e-6 换成米；法线、切三角、平滑都照没减原点的米算，只有交出去的位置和线的端点在最后一步减掉 `origin` 再变成单精度）、`corner.point`、`face.corner_end`、`edge.point`（宽 2）。可以有的列：`face.material_slot`、`face.hide_poly`，边上的 `soft`、`smooth`、`sharp_edge`、`hide_edge`、`uv_seam`。标记的列是 `u8` 或者 `bool` 都认，不是零就算标着；可以没有值的列，没有值当没标。缺必须的列、单位不对、`smooth_default` 认不出：`unreadable`，说是哪一样。

**死行。** 死的面不出三角形，死的边不出线。活的面用到了死的角或者死的点、活的边用到了死的点：`unreadable`。

**面。**
1. 一张面的环 = 它的那一段角，照先后。面的法向 = 环的 Newell 法向（环的绕向就是正面）。
2. `face.hide_poly` 标着的不出。
3. 切三角：三个角直接是一个三角形；多于三个，用现成的 `triangulateFace`（`src/format/triangulate.ts`）。**这一样不重写**：它是纯数学，只吃一串点，不认得任何内核；重写一遍只会多出一份会打架的。它和它踩着的两个纯数学文件、vendor 的 earcut，是这一刀唯一留着的老 import，在名单守卫里单列一行。
4. 三角形的绕向 = 面的绕向（绕法向逆时针）。
5. 分段：照 `face.material_slot`（没有值 = -1）从小到大；段里面照面的行号、面里面照切出来的先后。

**边平滑不平滑。**
- 手标优先：`sharp_edge` 标着 = 不平滑。否则 `smooth` 标着 = 平滑。
- 都没标，照 `smooth_default`（`{ "mode": "hard" | "smooth" | "angle", "angle": 度 }`；没写 = 老的默认，值你从 `src/mesh/` 里查到写进报告）：`hard` = 不平滑；`smooth` = 这条边恰好挨着两张不同的面就平滑；`angle` = 恰好挨着两张不同的面，而且两张面法向点乘的绝对值 ≥ cos(度) − 1e-12，就平滑。
- 只挨一张面、挨三张以上：不平滑。

**边安静不安静**（安静的线只在成为外轮廓时画）：`soft` 标着 = 安静；否则 `sharp_edge` 或者 `smooth` 标着 = 不安静；三样都没标 = 照上面「都没标」那一条，算出来平滑就安静。

**每个角的法线**（扇的规矩）。面 F 在点 v 上的那个角：
1. 从 F 出发，在 v 这个点上往两边走：跨过一条挨着 v 的边到它另一边的面。只有这条边平滑、而且它恰好挨着另外一张面（不算 F 自己那张）才跨；否则这一边停。走到已经到过的面也停。每边最多走 256 步。
2. 走到的每张面（连 F 自己），拿它的法向乘上它在 v 这个角的内角（三维里量的；挨着的边长是零的角当 0），加起来。
3. 跨一条边时对朝向：两张面沿这条边走的方向相反 = 朝向一致，法向照原样加；方向相同 = 朝向相反，法向反过来加。一路跨下来的正负连乘。
4. 一条边都没跨过：就是 F 的法向。加出来的长度小于 1e-12：也用 F 的法向。否则归一，再翻到和 F 的法向同一侧。

**线。** 每条活的、`hide_edge` 没标着的边一段：
- `a`、`b`：两个端点，照 `edge.point` 那一行的先后。
- 挨着的面：环上有相邻两个角正好是这两个点的那些面。取面的行号最小的两张。
- `w1`、`w2`：第一张、第二张面从这条边往面里走的方向 = σ ×（那张面的法向 × (b − a)），σ = 沿 a 到 b 走时面在左是 +1、在右是 −1。没有面 = 零。只有一张面 = `w2` 等于 `w1`。不归一。
- `flag` = 挨着的面数（封顶 3；同一张面在这条边上出现两次算两次，照老的），安静的再加 10。
- `seam` = `uv_seam` 标着是 1，否则 0。
- 先后 = 边的行号。面用到、而边的表里没有的边：补在后面，当成什么都没标，先后照面的行号和角的先后。样本里有没有这种边，报告里写。

**不留。** 邻接（哪条边挨着哪几张面、绕着一个点有哪些角）在函数里现算，返回之后一样都不留。交出去的数组是新开的。

指导意见：整份的代价跟着点、角、边的个数走，一趟。容易写错的：每张面线性找它的边、每个角回头扫整张表、按「两个点 → 边」查的时候拿文字当键。

## 四、第三段：上游的那一头

新文件 `src/workpiece-view/scene-source.ts`。

```ts
export class WorkpieceSceneSource implements SceneSource {
  /** eye = 这一层开着吗；null = 物体没有层。不给 = 都开着。 */
  constructor(wp: Workpiece, root: Guid, eye?: (layer: Guid | null) => boolean);
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void;
  /** 上一次全部走一遍时没画的，各几个物体。 */
  readonly skipped: { readonly missing: number; readonly notMesh: number; readonly unreadable: number };
}
```

1. **哪些 asset 画。** 走法走到的物体：藏着的、层关着的，答跳过；找不到的不画、照样记数。物体摆的那个 asset 的 `definition_type` 是 `mesh` 才出放置；`brep`、`empty`、没写、别的值：不出，记数，照样往下走。绕回来的不往下。几何读不懂的 asset：`geometry()` 是 null，放置照出。
2. **`placements(pool)`**：这份几何的全部放置，先后是走法的先后。**只走通到它的那几枝**：一个物体下面走不到 `pool` 的，答跳过。「谁下面走得到谁」从依赖图或者部件的表现问，不记账。
3. **`pathOf(pool, i)`**：照同一条走法数到第 i 个，交回它的路径。不记账。
4. **`geometry(pool)`**：调第二段的函数，现算。
5. **`pools()`**：全部走一遍，交回出了放置的那些 asset。
6. **`revision` 和 `changedSince`**：跟着工件的 `changeSeq`、`openSeq`（第五刀做的）和 `eyesChanged()`。每一种动作至少要答到的：

   | 工件里变了什么 | `geometry` 里要有 | `placements` 里要有 |
   |---|---|---|
   | 一个 asset 的几何（行、格子、列、说明）| 它 | |
   | 一个 asset 的 `smooth_default` | 它 | |
   | 一个 asset 的 `definition_type` | 它 | 它 |
   | 一个 asset 自己写的 `transform`、`display`、`edit` | | 它，和它下面走得到的 |
   | 一个部件摆在哪、它盖的 `display`、`edit` | | 它摆的那个 asset，和下面走得到的 |
   | 「摆」多了或者少了一次（清单里引用的变动，`kind` 是 `place`）| 新出现在场景里的 | 被摆的那个 asset，和下面走得到的 |
   | 一个定义的孩子的先后变了 | | 它下面走得到的（放置的先后是走法的先后，变了就要重拿）|
   | 一个 asset 加进来、或者没了（清单的 `added`、`removed`；原来找不到、现在找到了也是这一种）| 它 | 它，和它下面走得到的 |
   | 层的眼睛 | | 全部 |
   | 别的（材质、贴图、层自己的 property，`material_slots`，名字）| | |

   - 「下面走得到的」只算会出放置的（`definition_type` 是 `mesh` 的）。
   - 不在场景里的东西变了：可以不答。
   - **一步开着时**：这一次要答的 = 上一次被问时这一步碰过的，加上这一次碰过的。退回再跑时，上一帧碰过、这一帧没碰的东西已经回到原样，也要让引擎拿回去。落定、取消之后那一次同理。
   - 工件的清单接不上（`changesSince` 是 null）：答 null。
   - 第 6 条开头那张表里空着的格，不许多答：改一个部件摆在哪，`geometry` 必须是空的；改一个点，`placements` 必须是空的。
7. **留着的状态只许三样**：看到工件的第几号（连同开着的那一步上次碰过谁）；最近若干号各变了哪些（为了答 `changedSince`，留多少你定、报告里写）；层的眼睛的号。不许留：每个物体的任何东西、任何顶点数据、任何矩阵。
8. `matrices` 每次交回新开的数组，不复用（复用的那一条会跟着个数最多的那份几何涨，和第 7 条顶着）。
9. 一次拉取（引擎从问 `changedSince` 到拿完这一批）中间工件不会变：都是同步的调用。

指导意见：`placements(pool)` 的代价跟着「通到这份几何的路」走，不跟着整个场景；`changedSince` 的代价跟着这一段里变了的东西走。

## 五、第四段：对账用的假引擎

新文件 `src/workpiece-view/mirror.ts`。它是测试用的，也是引擎该怎么拉的样板（引擎第一版照它的次序写）。

```ts
/** 照接口拉、把拿到的东西拷下来留着。不碰显卡。 */
export class SourceMirror {
  readonly geometry: Map<PoolId, PoolGeometry | null>;
  readonly placements: Map<PoolId, Float64Array>;   // 拷下来的
  /** 拉一次：照 changedSince 补；拿到 null 就全部重拿。返回这一次重拿了哪些。 */
  sync(src: SceneSource): { readonly geometry: readonly PoolId[]; readonly placements: readonly PoolId[]; readonly all: boolean };
  /** 当作显卡丢了：全扔掉，号清零。 */
  lose(): void;
}
```

放置是零个的几何，它从两张表里都拿掉。`sync` 是一口气做完的同步调用，中间不让出去。

## 六、第五段：收尾

1. 删 `src/workpiece-view/display-mesh.ts`、`stream.ts` 和只测它们的测试。它们的对数挪到第七节的新测试里。把新格式的几何摆成老的载荷的那一段，挪进测试的工具文件（只有测试用）。
2. **名单守卫**：一条测试，读 `lib/workpiece`、`lib/expansion`、`src/workpiece-view` 里不是测试的文件的 import，出了这三个文件夹的只许是名单上的。名单写死在测试里，分三组：数据层的库（`lib/undo-tables`、`lib/binary-layout`）；画画内核那份拷贝里的那三个文件；这一刀留着的纯数学和接口文件。测试里另钉一个数：名单有几行。**只许减不许增。**
3. **删老的定义图库** `lib/definition-graph`，连同只测它的测试。删之前确认：`lib`、`src`、`tools` 里不是测试的文件没有一个 import 它。还有人 import：不删，报是谁。删了的话，在 `ai-docs/20261121-old-code-under-new-line.md` 第三节那一行记下它最后在的那个提交。测试文件里既测它又测别的：只去掉测它的那几条，报告里列出来。

## 七、去攻的（写成测试）

老样本和第四刀同两个文件夹，加上第五刀之后转得过来的。

1. **显示几何对老的那条线**：每个 `definition_type` 是 `mesh` 的定义。老的线 = 把几何摆成老的载荷 → 老内核 → 老的面和边的记录（只在测试里）。比：三角形按槽号分开，当成一袋比，位置逐位（单精度）、法线每个分量差不超过 1e-6；线当成一袋比，`a`、`b` 逐位，`flag`、`seam` 相等，`w1`、`w2` 每个分量差不超过 1e-6。
2. **手搭的一份补冻样本没有的**：按角度平滑（有的边过门槛、有的不过）；手标的棱压过默认平滑；手标平滑压过 `hard`；软边；不在面上的线；三张面共一条边；没有材质槽的面；藏着的面；藏着的边；一个点上一圈面被两条棱切成两个扇。同样对老的那条线。
3. **死行**：删一张面的行，那张面不出三角形，别的面的法线照剩下的面算；活的面指着死的点：`unreadable`。
4. **认不出**：缺 `corner.point`；单位不是 `1e-6 m`；`smooth_default` 是个数：各自 `unreadable`，话里说得出是哪一样。
5. **不留**：同一份几何连调两次，交回的数组不是同一个；调完之后改交回的数组，再调一次结果不受影响。
6. **照种类画**：`definition_type` 是 `brep` 的定义带着一份自由建模样子的几何：不出放置，记在 `notMesh` 里；没写的同理。
7. **放置对走法**：每一份样本、每份几何：`placements` 的第 i 个矩阵，等于用走法全部走一遍、摆着这份几何的第 i 个物体的矩阵；`pathOf` 交回的路径等于那个物体的路径。
8. **放置对老的提供者**：同一份老样本，老的提供者的放置（哪个定义、矩阵）和新的当成一袋比。
9. **只走通到它的那几枝**：一个场景里一千个摆着别的东西的部件、一个摆着椅子的部件。自己写一个数走法回调次数的办法（比如包一层工件、数 `asset()` 被问了几次）：问椅子的放置时，被问到的 asset 的个数不跟着那一千个涨。做不到不改公开的面就数的话，这一条写没做、说卡在哪。
10. **表里的每一行**：第四节第 6 条那张表，一行一条：做那个动作，`changedSince` 里该有的有；点了名不许多答的两格是空的。
11. **随机一百步**（这道接口的另一半）：挪部件、藏、换层、加部件（摆已有的、摆新的）、删部件、改点、改默认平滑、改种类、撤销、重做、开着一步退回再跑、取消、关开层的眼睛、一步里改了又改回原值、改孩子的先后、摆一个还不在的 GUID 之后再把它加进来、被规矩拒了的一步。至少三个写死的种子，报告里写是哪三个。两个假引擎：甲每步 `sync`，乙每步 `lose` 再 `sync`。每步之后甲和乙逐份比：有哪些几何、每份的顶点数据逐位、每份的放置逐位。另有丙每七步才 `sync` 一次，来的那一步也和乙比。
12. **说不清答 null**：隔得比留着的远，`changedSince` 是 null，不是一份不全的。`changedSince(0)` 是 null。
13. **显卡丢了能重建**：`lose()` 之后 `sync`，和丢之前逐份一样。
14. **上游的状态不跟着物体数涨**：同一把椅子摆一百处和摆一万处，各做同样的十步，上游对象里留着的东西（数组的总长度、表的项数）一样多。
15. **一步开着时**：开一步、挪一个部件、不落定：`revision` 变了，`changedSince` 里有它下面的放置；退回：再问，那几份放置还在里面，拿回来的是原来的矩阵。
16. **不写工件**：开发时的检查开着跑上面全部；跑完，工件 `encode` 出来的字节和跑之前一样。
17. **名单守卫**（第六节第 2 条）。
18. 前五刀的测试照旧过（删掉的那几个除外，报告里列出来）。
19. **原点**：一份几何有一个点在 1000 米外，旁边另一个点离它 1 微米。原点给在那附近：交回的两个位置分得开，差是 1 微米。不给原点：分不开。两句都写成断言（后一句是为了钉住为什么要有这个口）。法线不受原点影响。

## 八、前人，和我们故意不一样的地方

凭统筹知道的写，没有上网查。

- three.js 这一类：内存里一份、显卡上一份；显卡丢了靠内存那份重传，所以内存那份扔不掉。我们：成品只在显卡上，丢了从真相现算。
- Unity、Unreal：交给显卡的是每份网格一张平的实例表，层级在上面一层摊平、只重算脏的那几枝；靠脏标记往下传。我们也是平的，但不标脏：一个号加「这之后变了哪些」，说不清就全部重来。
- 脏标记的场景图最常见的毛病是忘了标。我们把这个风险收成一处：`changedSince` 答得对不对，由随机一百步守着。
- Blender 的平滑：按角度自动平滑加手标的棱，法线按面的角加权，在棱上切开。我们的规矩和它同一类，细节照老的那条线（它是这一年里调出来的）。

## 九、停下时报什么

写在这一页最后的「施工记录」里，再给统筹（会话名 Catsup统筹）发一句「第六刀停了」。写短。

- 做到第几段，每一段的提交。
- 第七节每一条过没过。没做的写没做。
- 全套跑了几次，各是什么数。
- 老样本和真文件：几个自由建模的定义、多少面多少边，和老的那条线差几处；有差的写原因，原因要带「把它去掉之后对得上」的证据。
- **和这一页不一样的地方**：全列，一条一行（这一页说 → 我做的 → 为什么）。
- 第二段里现算的邻接是什么样的、开了多少临时的东西；没写 `smooth_default` 时老的默认是什么。
- 第三段你至少弄坏这三处、各自红了哪条：去掉第四节第 6 条表里任意一行的回答；去掉「上一次被问时这一步碰过的」；孩子的先后变了不答。
- 第三段留着的状态一样一样列；`changedSince` 留了多少号；哪些动作你多答了、多答到什么程度。
- 名单守卫里最后有哪几行。老的定义图库删了没有、最后在的提交。
- 两句话顶着、或者别扭的地方。这一页没写到、照什么读法做的。
- 看见没修的洞。想加缓存、增量、新状态的地方。

## 施工记录

（施工的会话写在下面。）
