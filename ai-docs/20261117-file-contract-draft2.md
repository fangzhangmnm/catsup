# 文件的数据契约 · 第二稿

> created 2026-11-17 by Claude Fable 5.2（统筹）
> as-of 分支 foundation-1 caf865a0 / 2026-11-17
> 状态：第二稿，等 user 过目。没有一行实现；转换工具和第 2 集的刀 3 还是照第一稿，要跟着改。
> 和第一稿（`20261116-file-contract-draft1.md`）的关系：这一稿改的是「场景这一层怎么存」。约定、压缩、几何的包里每一列怎么写，没改的地方照第一稿，这里只列改动。第六节是两稿的对照。
> 依据：总账 `20261116-foundation-requirements-ledger.md` 1.39 到 1.43、2.50 到 2.54；第 2 集施工单 `20261117-episode2-base-workorder.md` 第十二节。
> 记号：**定** = user 定过的（括号里是总账的节号）；**提案** = 统筹写的，user 没点头。
> 怎么读：user 只看第一节。

## 一、一页看完

### 1.1 四个词

| 词 | 意思 |
|---|---|
| 实体 | 有身份的东西，就是一个号。别的什么都不带（定，1.40、1.42） |
| 组件 | 挂在实体上的一组数据。一种组件一张表，一行 = 一个实体带着它 |
| 物体 | 有「父亲」这个组件的实体，在一棵树上，父亲被删它跟着被删（定，1.40、1.42） |
| 资源 | 被别的实体拿来用的实体：几何、材质、贴图、脚本、预制体（定：资源也是实体，1.43） |

没有父亲、又不是资源的实体是**独立的东西**：管理器、公共服务。它可以被明着删，比如进出战斗时刷新的战斗管理器（定，1.43）。

### 1.2 生死只有两条规矩

- 有父亲的：跟着父亲死。删一个物体 = 把整棵子树一起删（定，1.42）。
- 没有父亲的：只能被明着删；还被别的实体用着时删不掉。
- 没人用的资源是孤儿。清孤儿要人同意，不由程序自己做（定，1.43）。没人指着的独立的东西是正常的，不算孤儿。

### 1.3 实体的表只有身份

| 数组 | 意思 |
|---|---|
| `entity.guid` | 身份，每行 16 个字节 |
| `entity.absent` | 真 = 占位的行：这个东西不在这个文件里（断掉的引用；以后的跨文件引用） |

位置、父亲、名字、几何……全是组件，都可以没有。剧情管理器就是一个什么组件都没有、或者只带着自己那种标记的实体。

### 1.4 引擎自带的组件（提案）

每种组件的每一行都有一列 `entity`，写的是实体的表里的行号。

| 组件 | 除了 `entity` 还有什么 | 谁会带 |
|---|---|---|
| `parent` | `parent`：父亲是哪个实体 | 物体。归属；位置也相对它 |
| `transform` | `matrix`：12 个数，米 | 有位置的东西 |
| `name` | `text` | 起了名字的任何实体，物体和资源都一样 |
| `use_geometry` | `geometry`：用哪份几何 | 物体 |
| `place_model` | `model`：摆的是哪个预制体 | 物体 |
| `in_layer` | `layer`：在哪一层 | 物体；没有 = 跟父亲 |
| `locked`、`hidden` | 没有别的列，带着就是 | 物体 |
| `model` | 没有别的列，带着就是 | 预制体的根。场景本身也是一个预制体 |
| `geometry` | 种类、对称、默认平滑、多近算同一个平面、画图坐标架 | 一份几何（资源）；属性表在它的包里 |
| `material` | 颜色、用哪张贴图 | 一个材质（资源） |
| `layer` | 看不看得见 | 一个层（资源） |
| `texture` | 表示什么、是原图还是画、文件类型、尺寸、排在哪套排法上 | 一张贴图（资源）；字节在它自己的文件里 |
| `layout` | 宽、高、每米几格、怎么排、空出来的地方 | 一套排法（资源） |
| `script` | 是哪个文件、什么语言 | 一个脚本（资源） |

做游戏的人自己定的表（触发器、刷怪点、派系……）也是组件，同一种东西，只是由他们声明（定，1.30）。

### 1.5 文件

```
某个模型.catsup                 （zip）
├─ manifest.json               约定、契约的号、哪一版程序存的、整份文件的设置、场景是哪个预制体
├─ scene.safetensors           实体的表，加引擎自带的所有组件（一个文件，数组名 = 组件.列）
├─ components/<用途>.json       做游戏的人自己定的组件；很规整、行数很多的可以是 .safetensors
├─ geometry/<GUID>.safetensors 一份几何的属性表
├─ textures/<GUID>.ora / .png  一张画、一张原图
├─ scripts/…                   脚本，一篇一个文件
├─ workbench/…                 桌面的状态、参考窗（不是内容）
└─ thumbnail.jpg               缩略图（衍生的）
```

- 第一稿的六张表（实体、几何、材质、层、贴图、排法）并成一个 `scene.safetensors`。小文件少五个文件的固定开销。
- 零行的组件、零行的那一类数组整个不写（定，1.32）。

### 1.6 要你看的

1. 1.1 的四个词和 1.2 的两条规矩，有没有说错你的意思。
2. 1.4 那张组件的单子：名字和分法。
3. 第七节的几条「角色不许混」的规矩。

## 二、约定

和第一稿第二节一样，没有改：右手、+Z 朝上；长度用米，位置列存整数格数、一格是多少写在包里；位置矩阵 3×4 按行；角度用度；颜色原样存 sRGB、透明度直通；贴图坐标左上角起；编号从 0 起。

「没有」的写法变了：实体这一层，没有就是那种组件的表里没有这个实体的行，不再用旁边一列真假。几何的包里可以没有的列，照旧用 `.has`。

## 三、写法上的改动（别的照第一稿第三节）

- **引用**：`scene.safetensors` 里指着别的实体，一律写实体的表里的行号。只有这一种引用。包指着外面的东西照旧在包里带一张 GUID 的对照表。
- **占位的行**只在实体的表里有（`entity.absent`）。占位的实体不带任何组件。第一稿「每张表都有一列 `absent`」取消。
- **一个实体带同一种组件最多一行**（做游戏的人自己定的组件可以声明成能带好几行）。
- **省列**（第 2 集施工单第十二节第 7 条）：零行的不写；有行、整列是同一个值的可以不写，说明里留 `omitted.<数组名>` = 那个值；有行、没写、也没有 `omitted` 的，读的时候报错。
- **自己加的列**：每份几何的包里一张小表 `column`，一行一个（名字、挂在哪一类上、类型、每行几个数、缺省值、并的时候怎么取）。
- **行的位置不是内容**。人摆出来的先后要单独一列；素材架的条目加一列 `order`。
- **整份文件的设置、场景是谁**：写在 `manifest.json` 里。内存里它们是场景加工件里一张只有一行的表，改它是一步，能撤销。

## 四、组件的列（提案；没写的照第一稿第四节同名的列）

- `parent`：`entity`、`parent`。
- `transform`：`entity`、`matrix`（64 位小数 × 12，`unit` = `1 m`）。
- `name`：`entity`、`text`。
- `use_geometry`：`entity`、`geometry`。
- `place_model`：`entity`、`model`。
- `in_layer`：`entity`、`layer`。
- `locked`、`hidden`、`model`：只有 `entity`。
- `geometry`：`entity`、`kind`（`mesh`、`brep`、`instances`）、`mirror.mode`、`mirror.axis`、`mirror.has`、`smooth_default.mode`、`smooth_default.angle`、`smooth_default.has`、`coplanar_tolerance`、`coplanar_tolerance.has`、`draw_frame`、`draw_frame.has`。
- `material`：`entity`、`color`、`color_texture`、`color_texture.has`。
- `layer`：`entity`、`visible`。
- `texture`：`entity`、`value`、`content`、`media_type`、`size`、`size.has`、`layout`、`layout.has`。
- `layout`：`entity`、`width`、`height`、`cells_per_meter`、`fit`、`freed.data`、`freed.end`。
- `script`：`entity`、`file`、`language`。
- 素材架：`shelf_folder`（`entity`、`parent_folder`、`parent_folder.has`）、`shelf_item`（`entity`、`kind`、`target`、`folder`、`folder.has`、`order`）。

同一种组件里可以没有的列还用 `.has`，因为那是「这一栏没填」，不是「没有这种组件」。

## 五、几何的包

照第一稿第五节（包括第十一节定的那些：法向原样收、圈的方向、默认背面写在对照表里、列名用下划线）。改动只有三条：

- 包里可以多一张 `column` 表（第三节）。
- 省列照第三节那一条。
- 实例群的包：一行一份，`instance.matrix`，加 `instance.model`（代号）和对照表 `model.guid`（预制体的根的 GUID）。只记概念。

## 六、和第一稿的对照（给小弟）

| 第一稿 | 第二稿 |
|---|---|
| `tables/entity.safetensors`：一行一个物体，带 `parent`、`transform`、`geometry`、`model`、`layer`、`name`、`locked`、`hidden` 和各自的 `.has` | 实体的表只有 `guid`、`absent`；那些列各变成一种组件 |
| `tables/geometry`、`material`、`layer`、`texture`、`layout` 各带一列 `guid`、一列 `absent` | 各变成一种组件，`guid` 换成 `entity`；每个资源在实体的表里占一行 |
| 资源的名字是各自表里的一列 | 统一成 `name` 组件 |
| 模型的根 = 没有父亲、又不是场景的根的实体 | 模型的根带 `model` 组件；场景 = 清单里写的那个模型 |
| 每张表一列 `absent` | 只有实体的表有 |
| 六个表文件 | 一个 `scene.safetensors` |
| 老文件的转法（第一稿第六节） | 不变：定义的 GUID、摆放的 GUID 怎么分照旧；多出来的是每个资源也要一个实体的行，用它原来的 GUID |

## 七、角色不许混（提案；由场景那一层和自检来守，不是表的形状）

1. 资源类的组件（`geometry`、`material`、`layer`、`texture`、`layout`、`script`）一个实体最多带一种。
2. 带资源类组件的实体不许有 `parent`，也不许带 `transform`、`use_geometry`、`place_model`。它不是世界里的东西，只是被用。
3. 物体的内容至多一样：`use_geometry` 和 `place_model` 不同时有。
4. `use_geometry` 指着的实体必须带 `geometry`；`place_model` 指着的必须带 `model`；`in_layer` 指着的必须带 `layer`；别的引用同理。
5. 预制体的根带 `model`，没有 `parent`。它可以带 `use_geometry`，可以有孩子。预制体里面不许绕成圈。
6. 「资源不许有父亲」是资源的一个特征，不是它的定义（user，1.43）。定义是：它是被别的实体拿来用的。因为被好几处用着，它不能属于其中任何一个，所以才没有父亲。

## 八、留着没定的

- 归属和「位置相对谁」现在是同一个 `parent`。它们有分开的时候（一场战斗拥有一批坦克，但坦克的位置不相对战斗）。要不要拆成两种关系，场景那一集定。
- 独立的东西有孩子时，这些孩子算不算在场景里、画不画，场景那一集定。
- 引擎自带的组件一个文件装（`scene.safetensors`）；量大了要不要分，以后看。
- 第一稿第九节里的：跨文件引用、组、给老硬件的导出，照旧。
