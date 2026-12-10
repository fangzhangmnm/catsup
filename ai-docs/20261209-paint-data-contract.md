# 绘制的数据契约（绘制工单第 1 刀）

> created 2026-12-09 by Claude Fable 5.2 · as-of 三维本地 main `b42b3008`（v0.23.1）
> 绘制工单 = `ai-docs/20261209-paint-workorder.md`；这一页把工单第四节落成精确的样子。**是提案，user 看过之前后面的刀不照着施工。**
> 带引号的是 user 的原话；别的都是 Claude Fable 5.2 照大局图、文件契约图和现成的样本推的，每条写了依据。
> user 12-09（这一页写的时候）：「名字可以尽量和blender之类的对齐」「不过uv. paint.这种思路蛮好」。

## 〇、一眼看完

> 2026-12-09 改过一次（Claude Fable 5.2）：「没有位置」从面上另一列开关改成 UV 格子里的 NaN。user：「.placed.UVMap 这个有必要吗，比如用nan或者00行吗。我觉得有点浪费啊」；容器只对声明了 `grown: "nan"` 的列放开 NaN，user：「可以」。

一份带画的 mesh 的定义，文件里多出来的只有三样：

| 多出来的 | 住哪 | 谁定义 | 元婴要不要改 |
|---|---|---|---|
| 一列 UV（角上，两个小数，单位像素；NaN = 没有位置） | 定义的 corner 表 | 普通的一列 attribute，没有人定义 | 见下 |
| 语义表 `image_mapping` | 定义的 property | 绘制系统 | 不改（多一种有定义的 property） |
| 图上的 `pixel_format` | 图这样东西（asset 类型 `images`，原来叫 `textures`）的 property | 绘制系统 | 不改（多一种有定义的 property） |

元婴要开的口三处，user 12-09 都批了：继承规则多一栏 `interpolation`；`grown` 多一个词 `nan`；容器对写了这个词的列放开 NaN。

文件里的号一个都不动；新的两个 property 的号从 1.0.0 起。

## 一、UV 列

```json
{ "domain": "corner", "name": "UVMap", "type": "floatWithUnit", "unit": "px", "width": 2,
  "inherit": { "merge": "first", "grown": "nan", "differ": "quiet", "interpolation": "linear" } }
```

- **是什么**：角上的一列，一格两个数 (u, v)，这个角在画布上的位置。单位像素；整数落在像素的角上；原点在画布左上，u 往右、v 往下；允许小数（user 12-09：「单位像素，然后整数在角上方便像素画，然后允许小数，snap是一个explicit的操作」）。
- **名字**：「开始画」建列时取 `UVMap`（Blender 新建 UV 的默认名）；撞名照 Blender 加 `.001`。列名只是名字，认身份靠语义表里写着（第三节），不靠名字。
- **单位那句话 `px`**：只说这些数是什么。度量衡小库不登记它（没有换成国际单位的算法；12-04 起没登记过的单位那句话照常能加、能开）。
- **继承规则**：并成一个 = 取第一个；凭空 = 填 NaN（第二节）；并的时候不一样不说（接缝两边本来就不一样）；夹在几个之间 = `linear`，按比例混（第五节）。
- 元婴、自由建模、修改器都不认识这一列：照声明带。

## 二、「没有位置」= UV 那一格是 NaN

- **读法**：一个角的 (u, v) 是 NaN = 这个角没有位置。一张面只要有一个角是 NaN，这张面就算没有位置（碰到时整张重铺）。写的人两个数一起写成 NaN。
- **为什么够用**：
  - 凭空长出来的面的角 = NaN（`grown: "nan"`），对上「长出来的面碰到才铺」。
  - 夹在几个之间按比例混，有一个是 NaN 混出来就是 NaN，不用另写规矩。
  - 两张面并成一张，一张有一张没有：并出来的面有的角是 NaN，照读法算没有位置。
  - 文件里 NaN 的意思就是「没有」，不会被读成一个位置。不多占一个字节。
- **(0,0) 当「没有」不行**：(0,0) 是画布上一个真的位置（左上角那个像素的角）；两张面并成一张时认不出来。
- **元婴要开的口**：
  1. `grown` 多一个词 `nan`：凭空时填 NaN。只许写在存小数的两种列上。不认识这个词的程序把整本继承规则带着、照它自己的默认办、说一句（现成的做法）。
  2. 容器的「小数必须是有限的数」只对声明里写了 `grown: "nan"` 的列放开 NaN；别的列、点的 `position` 照旧查，无穷大照旧拒（user 12-09：「可以」）。
- **「开始画」建 UV 列时**，绘制系统把现有的角全部写成 NaN（容器加列默认填 0）。
- **没核的一处**：修改器「应用」时表要过一遍 JSON，JSON 写不了 NaN；第 3 刀施工时看那里怎么过。
- 走过又退回来的：面上另一列开关 `.placed.UVMap`（这一页的第一版）。

## 三、语义表：定义上的 property `image_mapping`

```json
"image_mapping": { "_version": "1.0.0",
  "items": {
    "color": { "texture": { "ref": "<贴图的 GUID>" }, "uv": "UVMap" }
  } }
```

- **是什么**：mesh 的定义上的一个 property。`items` 里一个键 = 一个语义的名字，值 = 这个语义的像素在哪张贴图里、照哪一列 UV 铺。
- **名字 `image_mapping`**（user 12-09 定：「image_mapping 好」）：内容是一张对照（哪个语义 → 哪张图、照哪一列 UV）；定的时候 `textures` 还是 asset 类型的名字（同一天改叫 `images`，第四节）。
- **这张表只管「图跟着几何走」的那一种**（user 12-09：「单品比如角色，hero piece是图片跟着几何走，然后砖墙这些是图片跟着材质走，可以换材质」）：跟着材质走的图由材质自己引用，不进这张表，怎么铺归材质（11-23）；第一期不做。
- **谁定义**：绘制系统（`src/systems/paint/`，名字常量旁边写定义，号 1.0.0，随绘制系统的登记单交给文档的口）。显示经总接线递进来的读法读，不 import 绘制系统。
- **语义的名字**：任何不空的字符串。第一期只有 `color`（颜色；没有材质的面，显示直接读它）。以后的 `roughness`、`normal` 这些名字到材质那一段再定，尽量用 Blender 的 Principled BSDF 上的叫法。
- **`uv` 写的是列的名字**（corner 表）。写着的那一列就是 UV；列的声明里不另写「是 UV」（user 12-09：哪一列是 UV 由人在 property 里指定，不照样子猜）。两个语义可以写同一列（共用一套 UV），也可以各写各的。
- **这一行同时说了坐标的意思**：`uv` 那一列的数是 `texture` 那张图的像素坐标，原点左上、整数在像素的角上。这句话是 `image_mapping` 1.0.0 的定义的一部分。
- **`texture` 是引用**：依赖图照现成的规矩认（恰好一个键 `ref` 的字典，任何深度）。定义没了，贴图成孤儿；同一个定义摆几份，共用一份画。
- **只住定义**：部件的覆盖里写 `image_mapping` 不起作用，写覆盖的命令拒（和 `modifiers` 同一个做法）。
- **读到不对劲的**（不自愈）：
  - `texture` 指着的东西不在、不是贴图 = 这一行断了：显示不画这个语义，物件设置窗口里显示成断的，人自己重新连。
  - `uv` 写的列不在、种类不对 = 同上，断了。
  - 一行里多出不认识的键 = 带着。`items` 里的行都读不懂、`items` 不是字典 = 这个 property 坏了，照文件协议在门口列给人看。
- **画布多大、占着哪里、铺的密度都不存**（user：「画布能不存旧不存」）：多大在贴图的字节里；占着哪里从 UV 列算。

## 四、图这样东西的 JSON（asset 类型 `textures` 改叫 `images`）

- **asset 类型改名**（user 12-09：「贴图这种 asset 类型要不要从 textures 改叫 images 要，需要，blender也是这样的」）：类型的名字、包里的文件夹 `workpiece/textures/` → `workpiece/images/`；主 JSON `texture.json` → `image.json`；字节的文件名照旧是 `image.<后缀>`。`textures` 是出过门的名字，照文件契约进改名表（读的时候认老名字，写的时候写新名字）。程序里的改名在工单第 4 刀做。词典里这样东西的中文叫法跟着第 4 刀一起对。

`workpiece/images/<GUID>/image.json`，旁边是字节 `image.<后缀>`（后缀照字节是什么：画出来的 = `image.ora`）。

```json
{ "_version": "1.0.0", "_etag": "…", "_timestamp": "…",
  "name":  { "value": "颜色" },
  "pixel_format": { "_version": "1.0.0", "data": "color", "colorspace": "sRGB", "alpha_mode": "STRAIGHT" } }
```

- **`pixel_format`**（绘制系统定义，号 1.0.0；这一页前几版叫 `image`，类型改叫 `images` 之后「图上的 image」读着重复，换成这个工作名）：说字节里的像素是哪种数。
  - `data`：`"color"` = 颜色（第一期只做这一种）。留给以后的两个词：`"value"` = 一个数、`"label"` = 标签（到做的时候再定样子；标签照家规要在这里带一张「编号 → 条目的 GUID」的对照表）。
  - `colorspace`、`alpha_mode`：Blender 的 Image 上的两个名字和取值。颜色 = `sRGB`、`STRAIGHT`（不预乘）。写在文件里，不让读的人去翻程序。
  - 不认识的 `data` 的词 = 这张图的像素这个程序读不了：显示不画，图原样带着。
- **`name`**：没有定义的 property，给人看的名字；「开始画」时填语义的名字，人不用起名。
- **字节**：ORA（画画内核读写；图层、蒙版都在里面）。导入的原图（png、jpg）以后同一个位置放，`pixel_format` 的三栏一样。
- 这种 asset 类型的号不动（1.0.0）：改名走改名表，主 JSON 多一个 property 不算它变了。

## 五、继承规则多的那一栏 `interpolation`

```
inherit: { merge, grown, differ, interpolation }
interpolation: "linear" | "nearest"
```

- 这一栏说的是四种来历里「夹在几个之间」那一种怎么取值。user 12-09 批了这一栏；名字：「名字很难懂，宁愿叫interpolation或者interpolation_policy 图形学里面叫什么」→ `interpolation`（GLSL 的 interpolation qualifier、Blender 属性系统的 interp 都是这个词；不加 `_policy`，和旁边三栏一样是一个词）。这一页的第一版叫 `between`、`mix`、`most`。
- **`linear`** = 按各占多少混（来历交的权重；角 = 新角落在老面开始时的样子上的位置算出来的权重）。只许写在存小数的两种列上。
- **`nearest`** = 取最近的那一个，也就是占得最多的那一个；一样多 = 取先写的。（两个词是贴图过滤的那一对；Blender 的图片插值也是 Linear / Closest。）
- 两个词的意思就是修改器的 `carry.ts` 现在照存法判的那两档；第 3 刀之后自由建模的中层和修改器都读声明，一份规矩。
- **默认表多的一栏**（图元四种都一样，只看列的种类）：

| 列的种类 | interpolation |
|---|---|
| floatWithUnit、genericFloat | linear |
| bool、enum、index、intWithUnit、genericInt、unknown | nearest |

- **内置列**：`select`、`sharp_edge`、`smooth`、`soft`、`hide_edge`、`uv_seam`、`hide_poly`、`material_slot` 都是 `nearest`。真相六列不带继承规则，照旧。
- **老文件、老的声明里没有这一栏**：照现成的做法——进门时照默认表补进这一列自己的声明，并且说一声（打开时合成一句）。存的时候四栏都写。
- **不认识第四栏的程序打开新文件**：文件库只把「恰好三栏」认成继承规则，四栏的整本原样带着、照它自己的默认表办、说一句，存的时候原样写回。不丢东西。
- **`grown` 的默认不变**（user 12-09 问「也许这个才是默认？还是0是默认？」；Claude Fable 5.2 答的是 0，user 没回）：默认表里凭空照旧是填 0（面上的小数 = 跟旁边）；`nan` 由建列的人明写。依据：大多数量的「没有」就是 0，只有位置这一类量 0 是真的值；NaN 当默认等于几乎每一列小数都放开 NaN；Blender 新属性填 0。
- 工单第四节第 5 条里写的「凭空时的默认值由声明写」落成 `grown` 的一个词 `nan`（第二节），声明里不另加一栏默认值。

## 六、文件里的号

| 客户 | 现在 | 动不动 | 为什么 |
|---|---|---|---|
| zip 容器 | 2.0.0 | 不动 | 清单没变 |
| 三维内核 | 21.0.0 | 不动 | 目录结构、asset 怎么存没变 |
| asset 类型 definitions、images（原来叫 textures） | 1.0.0 | 不动 | 只是多了 property；改名走改名表 |
| 几何类型 mesh | 1.0.0 | 不动 | 真相列没变；继承规则多一栏在开发版不动号 |
| property `image_mapping`（新） | — | 1.0.0 起 | 绘制系统定义 |
| property `pixel_format`（新） | — | 1.0.0 起 | 绘制系统定义 |

- 依据 = 文件契约图「号什么时候动」：开发版只有 major 会动；发正式版时拿前后两次的登记比，该告诉人的算 minor。新程序读的这套格式还没上过正式版，所以到第一次发正式版时，这些都算在各自的 1.0.0 里。
- UV 列是普通的列，列没有号。

## 七、要 user 点头的（五处都点过了）

1. **元婴开口：继承规则多一栏 `interpolation`**（`ColumnInheritance` 从三栏变四栏；容器查样子；mesh 的默认表多一栏；文件库认三栏或者四栏）。两个词 `linear`、`nearest`，默认表见第五节。user 12-09：「可以」。
2. **元婴开口：`grown` 多一个词 `nan`**（第二节）。user 12-09：「可以」。
3. **容器只对写了 `grown: "nan"` 的列放开 NaN**。user 12-09：「可以」。
4. **语义表的名字** = `image_mapping`。user 12-09 定了。
5. **asset 类型 `textures` 改叫 `images`**。user 12-09 定了（第四节）。

做完说一声就行、不用先批的（文件契约图「谁来批」）：多两种有定义的 property（`image_mapping`、`pixel_format`）；几个工作名（`pixel_format`、`data`）。

记的账：以后看别的情况能不能用 NaN 承担别的列的功能 = 上岸表第 178 件。
