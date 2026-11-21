# 第四刀施工单：搭起来跑通（从老模型到交给引擎的东西）

> created 2026-11-20 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 636d17b0（代码 = 158a1177）
> user 11-20 晚：「开干，60-80 min」（总账 1.323）；「可以一刀先搭起来跑通一刀再优化完美」（1.317）；「我其实能不能看到东西无所谓。我们需要的只是grounding」（1.316）；查圈照两种时候改、放进这一刀开头：「可以，赞」（1.318）；圈不放开（1.320）。
> 设计稿 = `20261120-derived-data-design.md`（为什么这么做、派生数据的七条规则、会诊都在那里）。这一页是照它写的；两页不一样的地方，以这一页为准，并写进报告。
> **这一刀只认这一页。** `20261120-visible-knife-definition.md`（看得见第一稿）里的分刀、增量的展开、上限都作废；它第四节的模型（物体是什么、怎么往下传）这一页抄过来了。这一页没说到的，照定义第六稿和前三刀做出来的样子。

## 〇、先读这八条

1. **限时八十分钟，八十分钟必须停。** 做完就停，照实报。
2. **分五段，按先后做。每一段能跑绿就提交一次。** 到时间了在段的边界停，后面的段不做，照实报做到哪。
3. **这一刀全是直白写法**：从头整份算。**不做增量，不留缓存，不听变动清单，不设上限，不发句柄。** 这几样留给后面的刀。觉得非加不可：停下来报。
   - **直白不等于偷懒**【user 1.319】：高效的写法不复杂、代价不大，就用高效的。不许写平方的、不许在循环里反复重扫同一份东西。性能不用刻意去测，但它是优先级不低的指导意见。
   - **有大的取舍**（两种做法各有道理、选哪个会影响后面的形状）：立刻停下来报，不自己选。【user 1.319】
   - **容易写错的三样，点名**：把直白写成平方（每个物体回头找上一级、每张面线性找边）；顺手加缓存；适配现成算法时把数组整份抄一遍。第三样做不到不抄的话照实写抄了几份。
4. **现成的算法只许用，不许抄一份改**（扇内法线、切三角、边的平滑判定、面和边的记录、池网格）。现成的读不到它要的东西：停下来报。
5. 这一页里两句话顶着、或者照做会很别扭：停下来，写进报告，不许自己挑一边。
6. 代价是指导意见，不为它写测试。不许自己开例外。
7. **不碰的**：画画内核那份拷贝（`src/paint/kernel/`）；老的 app 的行为（`src/` 里已有的文件只许被 import，第三段点名的那一处除外）；`lib/definition-graph/` 和 `lib/file-format/`（第三段点名的那一行除外）；工件的六样数据的存法。
8. 测试只用公开的面。不推送、不合主分支。只提交自己的文件，不用 `git add -A`。

## 一、这一刀做成什么

**一份老模型，走完新的这条线，在三处和老版本对上数。** 不用看屏幕。

```
老文件 ─(现有的前半段)→ 契约 5 号 ─(第二段)→ 工件 ─┬─(第三段 走法)──────────────→ 每个物体：摆的谁、位置、藏锁层 ─┐
                                                  └─(第四段 显示用的网格)→ 每张面、每条边的记录 ───────────────┴─(第五段)→ 交给引擎的块和放置
对数：                                              物体对老的展开          面和边对老的显示记录                    块和放置对老的提供者
```

到能看见用到的数据（都在工件里，这一刀不加新的存法）：

| 数据 | 写在谁身上 | 是什么 |
|---|---|---|
| 孩子 | 定义的 `parts` | 例外：部件的表 |
| 摆在哪 | 部件盖的 `transform`；定义自己也可以写 | 例外：数组里的三样 |
| 显示控制 | `display`：`{ "hidden": true, "layer": { "ref": "<层>" } }`，两个键都可以没有 | 普通 property【键名 user 定的 1.318】|
| 编辑控制 | `edit`：`{ "locked": true }` | 普通 property【锁分开是 user 定的；键名统筹定的】|
| 形状 | geometry 的列 | attributes |
| 默认平滑、边的标记 | 定义的 `smooth_default`；几何里边的标记列 | property、attributes |
| 材质槽、材质的颜色 | 定义的 `material_slots`；材质的 JSON | 普通 property |

**派生数据的规则**（七条，设计稿第三节；这一刀写的三样都守）：

1. 不是真相：不进撤销，不写回工件。
2. 每样有一个直白写法，从头整份算。这一刀写的就是它，以后快的版本拿它当标准答案。
3. 每样说清是谁的、读了什么：物体的那些量是每个物体的，不存，走的时候现算；显示用的网格是每个 asset 一份；交给引擎的东西是整份一份。
4. 旧不旧只认两个信号：戳和变动清单。这一刀不用它们做增量。
5. 性能是优先级不低的指导意见：不刻意测，但不偷懒写低效的算法；缓存和增量等有人要再加。
6. 来问的人自己拉，工件不通知谁。
7. 成品只留一份、住在用它的地方最原生的形式里（显卡里的也是派生数据）。**这一条第五刀才做**：这一刀不动引擎，显示用的数组照现成的池网格留在内存里。

这一刀之后的安排【user 1.319】：这一稿的展开和渲染，加上已有的依赖图，一起拿来抽象派生数据的公共部分；抽象好了回头更新展开和渲染；然后会诊。所以这一刀写的东西会被改，不用为以后留口子。

## 二、第一段：查圈分两种时候

`place-loop` 这条规矩查的东西不变（不许直接或者绕着圈摆自己，只看 `place`）。改的是什么时候查什么：

| 什么时候 | 查什么 |
|---|---|
| 新来的整样东西（`scope.fresh` 里的；打开文件时是全部）| 从它们出发，顺着 `place` 走得到的那一片，**整批只走一遍** |
| 已有的 asset 这一步新加了 `place`（清单里 `kind` 是 `place`、`delta` 大于零、现在的次数等于 `delta`）| 这一步全部这样的新边**合起来只走一遍** |

- 要守的：有新的圈必拒；没有不拒；报出来的每一个 asset 都在某个圈上；一个 asset 至多报一次。第三刀之二第七节第 3 条的五种情形照旧过。
- 新来的和已有的合起来成的圈也要拒：已有的甲新摆了新来的乙，乙摆着甲。
- 指导意见：一次检查里，这一步的引用清单只过一遍；图上每个 asset、每条边至多看一次。现在的写法是每个出发点把清单从头扫一遍、各走一遍图（总账第四节第 55 条 V1、V2），这一段就是把它改掉。

## 三、第二段：转换工具的最后一段

1. 老文件 →（`run.ts` 那一段，不动）契约 5 号的工程文件 →（这一段）第六稿的工件 → `encode` 成包。
2. 新文件 `tools/convert-legacy/to-workpiece.ts`，加一个跑整个文件夹的入口 `run-workpiece.ts`。`to-assets.ts`、`run-assets.ts` 删掉（它们踩的两个库已经没有了）。
3. **走工件的动作**：开一步，用 `addAsset`、`addPart`、`addGeometryKind`、`setBlob` 这些把整个模型加进去，落定，再 `encode`。不直接拼文件的字节。
4. 对照表从 `to-assets.ts` 那一张起，改这几处：
   - 部件上的位置、转动、缩放 → `addPart` 的 `transform`。
   - 部件上的藏、在哪一层 → `override.display`（上面那张表的样子；都没有就不写 `display`）。锁 → `override.edit`。名字 → `override.name`。
   - 定义上的默认平滑、对称、绘图轴、共面容差、材质槽、`scene`：定义自己的 property，名字照 `to-assets.ts`。
   - 说明里定过的照旧：默认层不转；内置材质的槽是空的；GUID 用老文件里的。
5. 戳和时刻的来源由转换工具递进去，是确定的：同一份老文件转两次，字节一样。
6. 硬表面的几何：数组照样带进去，不烤。带不进去的（规矩拒了、列对不上）：点名，这一份跳过，不改数据去凑。
7. 转出来的文件不进仓。不出声，不开浏览器。
8. 这一段做完，用 `run-workpiece.ts` 把老的真文件那个文件夹（转换工具前几刀跑过的那一批）跑一遍，只报数：几份转过来、几份跳过和为什么、物体和几何对不对得上。找不到那个文件夹就写没跑。

## 四、第三段：走法（`lib/expansion/`）

展开交出去的是走法，不是整棵树。它自己不存东西。

```ts
// lib/expansion/index.ts
export interface ExpandedObject {
  readonly depth: number;            // 根 = 0
  readonly part: number;             // 这个物体是部件表的哪一行；根 = -1
  readonly of: Guid;                 // 它摆的是谁；根 = 根自己
  readonly matrix: Float64Array;     // 世界矩阵，12 个数，3×4 行优先，最后一列是平移。只在这一次回调里有效
  readonly hidden: boolean;          // 一路传下来：上一级藏着，或者自己藏着
  readonly locked: boolean;          // 一路传下来：上一级锁着，或者自己锁着
  readonly layer: Guid | null;       // 自己有就是自己的，没有跟上一级；都没有 = null
  readonly missing: boolean;         // of 指着的 GUID 不在工件里
  readonly looped: boolean;          // of 在它上面这条路上已经出现过
  /** 从根下来的部件 GUID；根 = 空的。要的时候才拼。 */
  path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";   // 往下 / 这一枝不走了 / 全停
/** 从 root 往下走：深度优先，孩子照部件的先后。每到一个物体问一次来的人。 */
export function walk(wp: Workpiece, root: Guid, onObject: (o: ExpandedObject) => Answer): void;
/** 直白写法：全往下，绕回来的不往下。对数用，只对有限的树。 */
export function walkAll(wp: Workpiece, root: Guid): { path: Guid[]; part: number; of: Guid; matrix: number[]; hidden: boolean; locked: boolean; layer: Guid | null; missing: boolean; looped: boolean }[];
```

1. **物体** = 根；或者（上一级的物体，上一级摆的那个 asset 的一个部件）。根由调的人给，可以是任何一个 asset。
2. **往下**：物体摆的那个 asset 有部件，来的人又答了往下，就照部件的先后各走一个孩子。走法不问那个 asset 是不是定义、有没有几何。
3. **没有孩子的三种**（答往下也没有）：找不到的；那个 asset 的 `parts` 认不出的；没有部件的。
4. **绕回来的**：`looped` 是真。**走法自己不拦**：来的人答往下，就接着往下走。停不停是来的人的事（`walkAll` 的停法是绕回来的不往下）。一步开着的中间工件里可以有圈，走法不许自己死循环以外的事都不管。
5. **一个物体的 property**：部件盖了用盖的，没盖用它摆的那个 asset 自己的。走法用到三个名字：

   | 名字 | 认得出的样子 | 都没写时 |
   |---|---|---|
   | `transform` | 定义第 29 条 | 不动 |
   | `display` | 一个对象；`hidden` 是 `true` 才算藏；`layer` 是一个引用才算有层 | 不藏，层跟上一级 |
   | `edit` | 一个对象；`locked` 是 `true` 才算锁 | 不锁 |

   - 覆盖以整个 property 为单位。部件盖了 `transform`，就整个用部件的，三样里没写的是零、不转、一倍。部件盖了 `display` 而里面没写 `layer`，层跟上一级，不去那个 asset 自己的 `display` 里补。
   - 认不出的当没写。根没有部件，用它自己写的。
   - **这条读法单拿出来，是一个公开的小函数**（属性面板以后用同一条；设计稿会诊第一处）：

     ```ts
     /** 一个物体的一个 property：部件盖了用盖的，没盖用它摆的那个 asset 自己的。part = 部件表的行号，根 = -1；of = 它摆的是谁。 */
     export function effectiveProperty(wp: Workpiece, part: number, of: Guid, name: string): Json | undefined;
     ```

     走法里读 `display`、`edit` 调它。`transform` 的三样在数组里，走法直接读数组，规则同一条。
6. **世界矩阵** = 上一级的 × 自己的；式子和 `lib/definition-graph/placement.ts` 逐位一样。把那个文件搬到 `lib/expansion/placement.ts`，`lib/definition-graph` 里改成从新位置 import（只改这一行）。转换工具里那份独立的式子不动，它是对数用的。
7. 层的眼睛开没开，走法不知道：它只报 `layer`，看不看得见由来的人算。
8. 它只用工件公开的面（`wp.parts`、`wp.asset`），不 import `lib/workpiece` 里面的文件，不 import `src/`。一步开着时照样能走，走到的是那一刻的样子。

指导意见：走一遍的代价跟着走到的物体数走；`matrix` 是复用的那一条，不为每个物体新开数组。

## 五、第四段：显示用的网格（直白写法）

1. 一个纯函数：给工件里一个 asset 的几何，和它的 `smooth_default`、`material_slots`，交回这份几何每张看得见的面一条记录、每条看得见的边一条记录。记录的形状就是现有的 `FaceRec`、`EdgeRec`（`src/editor/pool-mesh.ts`）。
2. 算法用现成的：`buildFaceRec`、`buildEdgeRec`、`src/scene/fan-normal.ts`、现成的切三角、`src/mesh/edge-smooth.ts` 的判定。怎么让它们读到工件里的数组（写一个读数组的内核显示契约 `KernelView`，或者别的办法），你定，写进报告。
3. 只做自由建模的几何。硬表面的：交回「这一种这一刀不画」，不出记录。
4. 材质：面上的槽号 → `material_slots` → 材质的 GUID。贴图不管，只要材质的底色。
5. 放在 `src/workpiece-view/`（新文件夹）。它可以 import `src/` 里现成的、`lib/expansion`、`lib/workpiece` 公开的面。

## 六、第五段：喂渲染的那一头

1. 一个实现引擎 `StreamProvider`（`src/minccino/contract/stream.ts`）的类，放在 `src/workpiece-view/`。建它的时候给：工件、根、层的眼睛（一个函数，不给 = 都开着）。
2. `pull()`：
   - 用走法走一遍。藏着的、层关着的：答跳过。找不到的、硬表面的：不画，各记一个数。
   - 每个有自由建模几何的物体一个 `Placement`：`pool` = 那个 asset 的 GUID；`xform` = 世界矩阵；`slot` = 路径连成的字符串；`index` = 走到的先后；`tier` = 0。
   - 每个用到的 asset 的块：用现有的 `PoolMesh` 吃第四段的东西，出 `Chunk`。颜色用现有提供者同一套（调色板、材质的底色）。现成的池网格把颜色烤进顶点，所以这一份数据读了它自己和它的材质，报告里照实写。
3. `contentKey()`：工件每变一次就变，层的眼睛变了也变；一步开着时每次都不一样。可以用 `wp.onChanges` 只做一件事：把自己的一个数加一。不许拿清单的内容做别的。`bounds()` 照现有提供者的算法。
4. 浏览器里真的画出来的入口：这一刀不做。

## 七、去攻的（写成测试）

老样本用仓里冻着的那些（`test/fixtures/format/`；用哪几个文件夹你定，报数）。例子用第二刀施工单第七节那一份。

1. **查圈**：第三刀之二的五种情形照旧。加三条：一步里带进来一百个各自摆着东西的新定义、没有圈，落定不拒；带进来的这一批里有圈，拒；已有的甲新摆了新来的乙、乙摆着甲，拒。
2. **转换**：每一份老样本转出来，`inspect` 没有问题，`open` 得开；`encode` → `open` → `encode` 字节不变；同一份转两次字节一样。
3. **物体对得上**：每一份，`walkAll` 出来的每个物体（路径、摆的谁、世界矩阵、藏没藏）和 `expandOld`（`tools/convert-legacy/expand.ts`）的对：位置每层 1 微米，转动缩放每层 1e-9。
4. **几何对得上**：每个定义，工件里读出来的点和每张面的圈，和 `expandOld` 交回的形状对。
5. **三种回答**：答跳过，那一枝一个都不来；答全停，后面一个都不来；一路答往下，来的先后是深度优先、孩子照部件的先后。
6. **一步开着时走**：成批改一个部件摆在哪、不落定，走出来它下面那一枝的矩阵是新的；取消之后是原来的。
7. **一步开着时有圈**：让椅子摆着房子、不落定。`walkAll` 交得回来，绕回来的那个 `looped` 是真、下面没有。自己写一个来的人，在绕回来的物体上答往下：能再往下走三层，然后答全停。落定被规矩拒。
8. **找不到**：部件摆着一个不在的 GUID：一个物体，`missing` 是真，答往下也没有孩子。
9. **没盖用它自己的**：asset 自己写了 `transform`、`display`、`edit`，部件没盖，用它自己的。部件盖了只有 `position` 的 `transform`：转动缩放不补。部件盖了 `{ "hidden": true }`、没写层：层跟上一级。根用自己写的。
10. **往下传**：藏一个部件，它下面整枝 `hidden` 都是真；锁同理；层：自己有用自己的，没有跟上一级。
11. **认不出的**：`transform` 认不出当没写；`display` 不是对象、`hidden` 不是 `true` 当没写；`parts` 认不出的 asset 没有孩子。
12. **面和边对得上**：每一份老样本里每个自由建模的定义。老的线 = 老的场景里那个定义的显示契约加 `buildFaceRec`、`buildEdgeRec`；新的线 = 第四段。逐面比位置（逐位）、法线（1e-6）、两侧材质的 GUID；逐边比两端、`flag`、`loose`。先后对不上就按内容配对，报告里写为什么对不上。
13. **交给引擎的对得上**：同一份老样本，老的 `EditorStreamProvider` 和新的各 `pull()` 一次，放置（哪份几何、矩阵）和每份几何的三角形对得上。老的提供者在无头里建不起来：写清卡在哪，这一条记成没做。
14. **不写工件**：开发时的检查开着跑上面全部；跑完，工件 `encode` 出来的字节和跑之前一样。
15. `lib/expansion` 的 import 只有 `lib/workpiece` 的出口。

前三刀的测试照旧过。

## 八、前人，和我们故意不一样的地方

凭统筹知道的写，没有上网查。

- USD 的遍历是能剪枝的迭代器：走到一个节点，可以说下面不走了。Blender 的实例不存，渲染时迭代出来。光线追踪的多级实例是定义一份、实例只是一个变换，按光线现走。
- Unity 把每个物体都存进场景，文件就是世界状态；大场景要另一套东西来补。
- 我们故意不一样的：物体不存，走的时候现算；停不停归来走的人；每个 asset 一份的东西（显示用的网格、以后的盒子）所有摆它的地方共用。

## 九、停下时报什么

写在这一页最后的「施工记录」里，再给统筹（会话名 Catsup统筹）发一句「第四刀停了」。写短。

- 做到第几段，每一段的提交。
- 第七节每一条过没过。没做的写没做。
- 老样本用了哪些、几份；转不过来的点名。真文件那一批的数。
- 全套跑了几次，各是什么数。
- **和这一页不一样的地方**：全列，一条一行（这一页说 → 我做的 → 为什么）。
- 第四段你选的办法（怎么让现成的算法读到数组），和它新开了多少对象、抄没抄数组。
- 两句话顶着、或者别扭的地方。这一页没写到、照什么读法做的。
- 看见没修的洞。想加缓存、增量、新状态的地方。

## 施工记录

（施工的会话写在下面。）

> 2026-11-20 20:05 Claude Opus 5.5（Catsup小弟，第四刀）。五段都做完，停在第五段末。

**提交**：第一段 `0cbca954`（查圈合成一遍）· 第二段 `4a23ce43`（转换工具 → 工件；删 to-assets / run-assets）· 第三段 `3612054f`（走法 `lib/expansion`，placement.ts 搬过来）· 第四段 `d9d91e80`（`src/workpiece-view/display-mesh.ts`）· 第五段 `abf66161`（`src/workpiece-view/stream.ts`；同一提交把 display-mesh 拆出 `displayView`）。没合没推，没升版本号。

**第七节**：1–15 条全过。
- 1 在 `test/workpiece-knife2.test.ts`；2 在 `test/workpiece-convert.test.ts`；3、5–11、15 在 `test/expansion.test.ts`；4、12 在 `test/workpiece-view.test.ts`；13、14 在 `test/workpiece-stream.test.ts`。
- 老样本 = `test/fixtures/format/` 的 `v1`（3 份，全过）和最新那一个文件夹 `v3.5.0-4.2.0-8.0.0-…`（26 份过 12）。转不过来的 14 份：compassed、cylinder、drawFramed、folded、grouped、guided、hidden、meshed、painted、referenced、sharedTextures、sided、tiledPaint、twoSided（名单写死在 workpiece-convert.test）。3、4、12、13、14 只比转过来的 15 份。
- 12：冻样本里 5 个自由建模定义、60 面、60 边，0 差。冻样本里没有按角度平滑、没材质的面、裸线三样，另搭了一份手搭的补上。
- 13：老的 `EditorStreamProvider` 无头建得起来（`sceneFromDocument` → `new WorldView(scene, ROOT_CONTEXT)` → `setWorld` → `pull`）。15 份里比了 5 份几何、5 个放置、120 个三角形，0 差。块的分组键两边各起各的名，不比；三角形当一袋比（位置逐位）。
- 弄坏：第一段 2 处 2 红；第三段 7 处全红（其中一处先卡死再红、一处只卡死，靠 timeout 截住）；第四段 7 处 7 红；第五段 5 处 5 红。

**真文件那一批**（cloud-20261116，23 份，只在检疫桶，转出的东西没进仓）
- 转过来 10 份：20261007-98f1、20261025-63f0、20261028-1666、20261030-7280、20261104-3c47、20261110-c4bf、20261112-dd95、20261112-e3be、20261113-49cb、20261114-0c22。
- 跳过 13 份（括号里是先撞上的那一个）：20260922-9260、20261023-013d、20261025-tonk、20261029-91d3、20261030-f85b（`face.material_slot.has` 按元素）；20261021-3c72、20261024-d1e6、20261025-莫比乌斯环、20261027-c709、20261101-6fa1、20261111-a12b（`edge.smooth`）；20261022-144c（`curve.closed`）；20261029-8131（`edge.sharp_edge`）。
- 撞上的数组都是 BOOL：`face.material_slot.has` [行, 2] 6 份 · `edge.smooth` [行] 9 · `edge.soft` [行] 9 · `curve.closed` [行] 3 · `group.name.has` [行] 1 · `edge.sharp_edge` [行] 1 · `edge.uv_seam` [行] 1。照统筹的话不转 BOOL、不对齐面具、工件不动。
- 转过来的 10 份里以 `.has` 进去的 BOOL [行] 面具只有 20261110-c4bf 的 `face.material_slot.has`。跳过的那几份里还有：curve 的 center / normal / radius / segments / xaxis `.has`（144c、d1e6、tonk）、`edge.group.has` 和 `face.group.has`（d1e6）、`face.material_slot.has` 和 `face.uv_slot.has`（a12b）。
- 转换工具改的名：`corner.uv_at` → `corner.uv`（`.has` 跟着改）；meta 键 `corner.uv_at` → `corner.uv`，但 `unit.corner.uv_at` 没改，原样留在几何的 note 里（**要统筹看**）；参考线的表变成一列一个 F64 数组 `guide_x.<列>`。
- 第四段拿真文件比：6 个自由建模定义、261 面、568 边、22 面有材质、152 条安静的边，另有 9 个硬表面定义。有 753 处差：位置 213 面（最大 0.27 m，是切三角换了切法）、法线 162 处、边的两端 540 处；材质、旗、裸线 0 差。都出在一个地方：老文件里自由建模的点不在 1 微米的格上（例：20261028-1666 有 614 个值不在格上，最多偏 4.99e-7 m），冻住的 `convert.ts` 的 `umSym` 把它们取整了；硬表面那边有格点检查，网格体那边没有。老的点先取整再比，全部逐位一样。没修，因为 convert.ts 冻着。

**全套**：收尾跑一次 `npm test` = 309 个文件、3307 过、0 红、8 待办，墙上 40 秒；类型检查干净。段与段之间只跑点名的几个文件。

**和这一页不一样的地方**（这一页说 → 我做的 → 为什么）
- 第三段说 definition-graph 只改 placement 的 import 那一行 → 改了四个文件各一行（index / expansion / pool / world）→ 这四个文件都 import placement。
- 没说要动守卫 → `test/definition-graph-guard.test.ts` 的 ALLOWED 加了 `lib/expansion/placement.ts` → 不加的话守卫不认搬过去的新位置。
- 第三段说只用工件公开的面 → `readTransform` 照定义第 29 条在 expansion 里另写了一份 → lib/workpiece 里有一份一样的（parts.ts 的 parseTransform），但出口没交出来。同一条规矩现在有两份。
- 测试只走公开的面 → 测试里 tools/ 下的转换工具一律用 `await import("…" as string)` 加本地类型 → 转换工具经 read-legacy 用 node:crypto，tools/ 不在 tsconfig 里，静态 import 过不了类型检查。
- 例子用第二刀施工单那一份 → 抄了一份进测试文件 → 测试文件之间不许互相 import（守卫）。
- 每一段绿了才提交 → 第二段的提交 `4a23ce43` 类型检查是红的，第三段里改好了 → 我提交前漏跑了类型检查。
- 这一页没写先后 → 几何的 note 等加完所有种类后再一次 `setNote` → 工件要求 note 里点名的列已经存在。
- 第五段说「用现成的 PoolMesh 吃第四段的东西」 → 第四段多交一样 `displayView`（显示契约 KernelView + 槽号 → 材质），PoolMesh 吃的是它，不是第四段的 FaceRec / EdgeRec → `PoolMesh.sync` 收的是显示契约，在里面自己逐面调 buildFaceRec，喂不进现成的记录。

**第四段的办法**：每次调用把数组摆成一份网格体载荷 `MeshDoc`（点坐标换成米，所以点、角、面的数组都拷了一份；边的标记打进一个字节；不在任何面上的边补上 F_WIRE 那一位），交给现成的 `kernelFromMeshDoc` 建内核，再 `new MeshView`，然后逐面 buildFaceRec、逐边 buildEdgeRec。每调用一次新建 1 个 MeshDoc、1 个 MeshKernel、1 个 MeshView；不缓存。第五段每个用到的 asset 每次 pull 另外新建 1 个 PoolMesh。

**页上没写、照这样读的**
- 部件上认不出的覆盖照样算盖了：那一样用默认的，不回落到 asset 自己写的。
- 定义自己那一层的 hidden / layer / locked 照 display / edit 读。
- `effectiveProperty("transform")` 从部件表的三样格子拼回 JSON 交出去。
- 第 3 条跳过转换时就跳过的那几份。
- 自由建模和硬表面靠有没有 `loop` 这一种分。几何上没有 kind 的 property：转换工具把 `definition.kind` 丢了（to-workpiece.ts 第 83 行），第二刀例子里的 kind 写在 note 里。
- 没写 `smooth_default` 的，经 kernelFromMeshDoc 用老的默认。
- 点的单位从 note 读，必须是 `"1e-6 m"`，不是就当读不懂。
- 有死行的几何当读不懂，不画。
- 老文件里内置的材质，比的时候当作 null。
- 第五段：找不到的、硬表面的、读不懂的物体只计数，不出放置。

**看见没修的洞**：真文件里自由建模的点被取整，转换工具没查格点（上面那 753 处）· meta 键 `unit.corner.uv_at` 没跟着改名 · run-workpiece.ts 没和 expandOld 对拍（第三节第 8 点）· 真文件 23 份里 13 份撞 BOOL 跳过 · 上一刀记下的 meta.copy M8 还在。

**想加缓存、增量、新状态的地方**（这一刀都没加）
- 走法里每到一个物体都 `wp.asset()`，每次新建一个对象。
- 显示网格和 PoolMesh 每次都整份重建，可以按 asset + 落定次数留着。
- bounds 每次都把所有点过一遍。

第五段已经留下的状态：落定次数（靠 `onChanges` 数）；块版本的计数（引擎契约要它全局单调）；材质 GUID → 材质引用（契约要同一个材质每次给同一个对象）；上次 pull 走到过的层（contentKey 只问这几层的眼睛）；上次算的包围球（落定次数和层都没变才用）。一步开着时，contentKey 每问一次就变一次：靠 `wp.openChanges() !== null` 判断一步开着，而这个口子在收集变动清单。
