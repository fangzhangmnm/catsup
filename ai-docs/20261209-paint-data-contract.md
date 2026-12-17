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
- **2026-12-16 补（Claude Fable 5.2）**：一格是左闭右开（x ≤ u < x+1）、一点取哪一格（整数夹）、「每一格归谁」、换成别的原点怎么办 = `ai-docs/20261216-render-correctness-and-precision.md` 第四节，user 12-16 批的。
- **名字**：「开始画」建列时取 `UVMap`（Blender 新建 UV 的默认名）；撞名照 Blender 加 `.001`。列名只是名字，认身份靠语义表里写着（第三节），不靠名字。
- **单位那句话 `px`**：只说这些数是什么。度量衡小库不登记它（没有换成国际单位的算法；12-04 起没登记过的单位那句话照常能加、能开）。
- **继承规则**：并成一个 = 取第一个；凭空 = 填 NaN（第二节）；并的时候不一样不说（接缝两边本来就不一样）；夹在几个之间 = `linear`，按比例混（第五节）。
- 元婴、自由建模、修改器都不认识这一列：照声明带。

## 二、「没有位置」= UV 那一格是 NaN

> 2026-12-17（列的默认值工单第 3 刀，Claude Opus 5.5）：`grown: "nan"` 从这一天起 = `default_value` 是 `null`（UV 列写 `"grown": "default_value"`、`"default_value": [null, null]`）。这一页里写着 `grown: "nan"` 的地方都照这一句读。

- **读法**：一个角的 (u, v) 是 NaN = 这个角没有位置。一张面只要有一个角是 NaN，这张面就算没有位置（碰到时整张重铺）。写的人两个数一起写成 NaN。
- **2026-12-10 补（绘制工单第 8 刀；user：「需要好好处理，但是没有面积这个是我特批的，瑞士奶酪」「没有位置里面你的做法可以」）**：一张面「没有位置」程序里只有一处读法 = 小库 `src/utilities/place-on-canvas` 的 `ringHasPlace`：有一个角是 NaN，**或者这一圈角在画布上围着的面积不到十亿分之一格的平方**（`NO_AREA`；角挤在一个点、一条线上）。UV 系统、「每一格归谁」、交给显示的三角形和线都问它；渲染引擎照旧只认 NaN，由交给显示的三角形和线把没有位置的面整张交成 NaN。文件里写「没有位置」照旧写 NaN；面积那一条是第二层，兜的是 NaN 没写上的（全是 0 的列、被写成挤在一点上的面）。edited by Claude Fable 5.2
- **为什么够用**：
  - 凭空长出来的面的角 = NaN（`grown: "nan"`），对上「长出来的面碰到才铺」。
  - 夹在几个之间按比例混，有一个是 NaN 混出来就是 NaN，不用另写规矩。
  - 两张面并成一张，一张有一张没有：并出来的面有的角是 NaN，照读法算没有位置。
  - 文件里 NaN 的意思就是「没有」，不会被读成一个位置。不多占一个字节。
- **(0,0) 当「没有」不行**：(0,0) 是画布上一个真的位置（左上角那个像素的角）；两张面并成一张时认不出来。
- **元婴要开的口**：
  1. `grown` 多一个词 `nan`：凭空时填 NaN。只许写在存小数的两种列上。不认识这个词的程序把整本继承规则带着、照它自己的默认办、说一句（现成的做法）。
  2. 容器的「小数必须是有限的数」只对声明里写了 `grown: "nan"` 的列放开 NaN；别的列、点的 `position` 照旧查，无穷大照旧拒（user 12-09：「可以」）。
- **「开始画」建 UV 列时**，现有的角全部是 NaN：元婴加列、加行时没给值的格照这一列声明的「凭空」填，声明了 `grown: "nan"` 就是 NaN（绘制工单第 8 刀，2026-12-10；user：「改元婴加凭空同意」）。绘制系统不用另写一遍；命令的参数照旧不收 NaN〔2026-12-16 起 `document.asset.set_attribute_values` 的 `values` 收 NaN，能不能写由元婴照列的声明判；user 批，绘制返工工单第 10 刀〕。〔第 8 刀之前这一条写的是「绘制系统把现有的角全部写成 NaN（容器加列默认填 0）」，那条路过不去：命令的参数不收 NaN。〕
- **没核的一处**：修改器「应用」时表要过一遍 JSON，JSON 写不了 NaN；第 3 刀施工时看那里怎么过。〔第 3 刀，2026-12-09：表的 JSON 里 NaN 写成 `null`、读回来是 NaN，测试里带着 NaN 应用细分走通了。edited by Claude Fable 5.2〕
- **2026-12-09 补（第 5 刀之后，user：「甲乙都要」）**：挤出的侧面、内插的那一圈这类从老面的一条边上长出来的面，角也是 NaN（自由建模的中层判，工单第九节）；另外 `uv.layout` 默认要铺的面里还有「有位置、画布上没有面积」的面。「没有位置」的读法没变，还是只有 NaN。edited by Claude Fable 5.2〔2026-12-10：读法改成上面「2026-12-10 补」那一条，「有位置、画布上没有面积」不再是单独的一类，就是没有位置。〕
- 走过又退回来的：面上另一列开关 `.placed.UVMap`（这一页的第一版）。

## 三、语义表：定义上的 property `image_mapping`

```json
"image_mapping": { "_version": "1.0.0",
  "items": {
    "color":   { "image": { "own": "<图的 GUID>" }, "uv": "UVMap" },
    "tile_uv": { "uv": "UVMap.001" }
  } }
```

- **是什么**：mesh 的定义上的一个 property。`items` 里一个键 = 一个语义的名字，值 = 照哪一列 UV（`uv`，必须写），和这个语义的像素在哪张图里（`image`，可以不写）。
- **名字 `image_mapping`**（user 12-09 定：「image_mapping 好」）：内容是一张对照（哪个语义 → 哪张图、照哪一列 UV）；定的时候 `textures` 还是 asset 类型的名字（同一天改叫 `images`，第四节）。
- **两种行**（user 12-09：「单品比如角色，hero piece是图片跟着几何走，然后砖墙这些是图片跟着材质走，可以换材质」；问砖墙上能不能再画一层自己的东西：「能，就是读几何的image，然后也有自己的另一套uv坐标给砖墙，所以才是图片是语义，但是没有图片的裸uv坐标（也许是自动展开这个modifier生成的，这样可以用同一个窄接口，也是一种语义」）：
  - 带图的一行 = 这个语义的像素在这张图里，照这一列 UV 铺；画的就是这种，UV 的单位是这张图的像素。
  - 不带图的一行 = 这个语义只是一套坐标；材质拿自己引用的图照它铺（图跟着材质走，换材质就换了图）。`tile_uv` 只是举例，名字到材质那一段定。
  - 【读法，Claude Fable 5.2，user 没逐条说】不带图的 UV 的单位是长度（图会换，材质照自己的真实尺寸换算，11-23），写在那一列自己的声明里；这种坐标没有像素依赖它，可以由修改器每次重算（和「自动铺 UV 不算修改器」不打架：那句说的是画用的、存着的 UV）；修改器生成的列不在存着的表里，所以「`uv` 写的列在不在」到 derived attributes 最后那一份上看。
  - 第一期界面上只有 `color` 一行、带图、一套 UV 的入口。
  - **多张图从一开始就在契约里**（user 12-09 晚：「需要一开始数据契约就支持多贴图，不要用123位置来区分，而是image mapping里面排」）：`items` 里任意多行，照语义的名字认，没有「第几张」；程序里每一层（命令的参数、显示、渲染引擎的接口）都照名字带全部的行，不写死一张。
- **谁定义**：绘制系统（`src/systems/paint/`，名字常量旁边写定义，号 1.0.0，随绘制系统的登记单交给文档的口）。显示经总接线递进来的读法读，不 import 绘制系统。
- **语义的名字**：任何不空的字符串。第一期只有 `color`（颜色；没有材质的面，显示直接读它）。以后的 `roughness`、`normal` 这些名字到材质那一段再定，尽量用 Blender 的 Principled BSDF 上的叫法。
- **`uv` 写的是列的名字**（corner 表）。写着的那一列就是 UV；列的声明里不另写「是 UV」（user 12-09：哪一列是 UV 由人在 property 里指定，不照样子猜）。两个语义可以写同一列（共用一套 UV），也可以各写各的。
- **这一行同时说了坐标的意思**：带图的一行里，`uv` 那一列的数是 `image` 那张图的像素坐标，原点左上、整数在像素的角上。这句话是 `image_mapping` 1.0.0 的定义的一部分。
- **`image` 是归属的引用**（2026-12-10 改，绘制工单第 9 刀；`image_mapping` 1.1.0；user 12-10：「好，可以」「叫own吧」）：`{ "own": "<图的 GUID>" }`，恰好一个键。和引用一样进依赖图、保活；多两件事由元婴管引用的那一层守——一样东西至多被一个归属的引用指着（规矩 `one-owner`）；抄一组时归属的东西跟着抄、新的归属新的。所以：同一个定义摆几份，共用一份画；做成唯一之后各画各的；定义没了，图成孤儿（不连带删）。为什么不能共用：「占着哪里」从一个定义的 UV 列算，两个定义指着同一张图会各自铺到同一块空地上。`image` 写成 `{ "ref": … }`（1.0.0 的写法）的行 = 读不懂的一行，不交给显示，原样留在文件里，没有转换。材质指着平铺的图用普通的引用。
- **只住定义**：部件的覆盖里写 `image_mapping` 不起作用，写覆盖的命令拒（和 `modifiers` 同一个做法）。
- **读到不对劲的**（不自愈）：
  - `image` 指着的东西不在、不是图 = 这一行断了：显示不画这个语义，物件设置窗口里显示成断的，人自己重新连。
  - `uv` 写的列不在、种类不对 = 同上，断了。
  - 一行里多出不认识的键 = 带着。`items` 里的行都读不懂、`items` 不是字典 = 这个 property 坏了，照文件协议在门口列给人看。
- **画布多大、占着哪里不存**（user：「画布能不存旧不存」）：多大在贴图的字节里；占着哪里从 UV 列算。**铺的方法和密度是设置，存**（2026-12-10 改，绘制工单第 10 刀；user 12-10：「开始画是一个操作，可以马后炮设置铺的方法，然后记住后面也这样」）：定义上的 property `uv_layout`，UV 系统定义，1.0.0，只住定义——`"uv_layout": { "items": { "UVMap": { "method": "per_face", "density": 64 } } }`。键 = 角上那一列的列名；`method` = `per_face`（每张面一个 chart）/ `manual`（UV 系统不自动 pack）；`density` = 面上每一米对着这一列的多少个单位（`px` 的列 = texel density），可以不写。没有条目的列 = 没有指派，UV 系统不对它自动做任何事。条目不说「这一列是 UV」。读不懂的条目不替人修。主人 = `src/systems/uv/property.ts`。
  - **2026-12-12 改成 `uv_policy`（绘制工单第 15 刀，Claude Fable 5.2；user 12-12：「uv_policy可以」）**：`uv_layout` 退役（文件里还有的话 = 不认识的 property，原样带着），取代它的是 `uv_policy` 1.0.0，只住定义——`"uv_policy": { "items": { "UVMap": { "unwrap": { "method": "per_face", "texel_density": 64 }, "pack": { "margin": 1 } } } }`。键 = UV map 的名字；`unwrap` 一组 = `method`（`per_face` = 每张 face 一个 chart，chart 是什么由它定 / `manual` = UV 系统不 unwrap、不 pack）、`texel_density`（可以不写，不写 = unwrap 不做）；`pack` 一组 = `margin`（UV pack margin，不为负的整数）。条目新建的那一下（UV map 第一次交给 UV 系统管）`pack.margin` 明写成 1，之后读的时候没有「没写 = 某个数」。上面这一段讲 `uv_layout` 的是改之前的样子。

- **`image_mapping` 1.2.0：降采样和 sampler（2026-12-14 定了，没施工；绘制工单第 54–56 刀；讨论 = `talks/20261214-supersampling-and-sampler.md`；Claude Opus 5.5 记）**。user 12-14：「sampler就是image mapping吧，image mapping的本质是用一个图定义一个面到值的映射函数」「scale和downsampling都应该跟着Image mapping，图片不知道自己被降采样了」「downsample_factor 和 downsample_filter 可以」。带图的一行多六个键，平着放：

  ```json
  "color": { "image": { "own": "<图的 GUID>" }, "uv": "UVMap",
    "downsample_factor": 4, "downsample_filter": "box",
    "mag_filter": "nearest", "min_filter": "linear_mipmap_linear",
    "wrap_s": "clamp_to_edge", "wrap_t": "clamp_to_edge" }
  ```

  - **定义改一句（替掉上面「这一行同时说了坐标的意思」那一条）**：带图的一行里，`uv` 那一列的数是**这一行的输出贴图的 texel 坐标**（原点左上、u 往右、v 往下、整数在 texel 的角上）；`image` 那张图的像素 = texel × `downsample_factor`。倍数为 1 时和 1.1.0 一样，所以升 minor。
  - `downsample_factor`：不小于 1 的整数（user：非整数「不值得，用整数」）。图的宽、高要能被它整除；绘制系统查，不整除 = 这一行不交（和读不懂的行一样）。
  - `downsample_filter`：`box`（N×N 块按 α 加权平均 = 画画内核 `areaResampleBytes` 的整数倍情形）/ `nearest`（取块里第 ⌊N/2⌋ 行、第 ⌊N/2⌋ 列 = `nearestResampleBytes` 的公式）。默认 `box`；像素画由人选 `nearest`（照 WeebPaint：缩小默认面积平均，声明是像素画才用最近邻；user：「好，有点纠结，但是确实不是所有的形式都适合像素画」）。
  - `mag_filter`：`nearest` / `linear`。`min_filter`：`nearest` / `linear` / `nearest_mipmap_nearest` / `linear_mipmap_nearest` / `nearest_mipmap_linear` / `linear_mipmap_linear`。`wrap_s`、`wrap_t`：`clamp_to_edge` / `repeat` / `mirrored_repeat`。词照 glTF 的 sampler、转成 snake_case。
  - 新建一行的那一下全部明写：`1`、`box`、`linear`、`linear_mipmap_linear`、`clamp_to_edge`、`clamp_to_edge`。这之前存的行没有这几格 = 照这几个值补、提示行说一句。不带图的行不写这六格。
  - **图上不加东西**：图只有自己的像素和 `color_settings`，不知道自己被降成了多少。一行的输出贴图（图 → 降采样）是这一行的 derived data，不进文件。导出给别的程序 = 输出贴图 → defringe（家规）。
  - **不动的**：`uv_policy` 的 `texel_density`、`pack.margin` 的数和意思（单位照旧是 texel）；UV 系统、auto uv 不知道降采样。知道「图的像素 = texel × 倍数」的只有绘制系统和画的包装；渲染引擎拿到的是输出贴图和四个 sampler 键。〔2026-12-17 照现在的接法改，Claude Opus 5.5：画的包装 = 画的底座。输出贴图由画画的一个只读插件缩（绘制工单第 80 刀），画的底座递、绘制系统照这一行问；显示只转手。做法 = 绘制工单页末「第 78、80 刀：照现在的接法重写」。〕
  - 要知道的两处：图集上开 mipmap，往下几级相邻的 chart 会互相渗色（margin 大约要 2 的级数次方个 texel 才挡得住，默认值照旧 1）；`repeat`、`mirrored_repeat` 只在 uv 跑出整张图时起作用，图集（auto uv pack 的）上看不出效果，在 repeat 的图上画一笔一格会归几个 face，这一条是欠账。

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
  - **alpha 的意思 = 打洞（alpha cutout；绘制工单第 61 刀，2026-12-15）**：一张颜色的图合成好之后，alpha 不到一半的 texel = 表面在这里是洞，不画；不做半透明。一张画（ORA）合成好的 alpha 由它自己的背景定：背景显示着而且有颜色 = 整张不透明；不然 = 没画的地方 alpha 是 0。
  - 不认识的 `data` 的词 = 这张图的像素这个程序读不了：显示不画，图原样带着。
- **`name`**：没有定义的 property，给人看的名字；「开始画」时填语义的名字，人不用起名。
- **字节**：ORA（画画内核读写；图层、蒙版都在里面）。导入的原图（png、jpg）以后同一个位置放，`pixel_format` 的三栏一样。
- 这种 asset 类型的号不动（1.0.0）：改名走改名表，主 JSON 多一个 property 不算它变了。

## 五、继承规则多的那一栏 `interpolation`

> 2026-12-17（列的默认值工单第 3 刀，Claude Opus 5.5）：`grown: "nan"` 从这一天起 = `default_value` 是 `null`；「声明里不另加一栏默认值」那一句以 `default_value` 为准。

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

## 颜色的三级：物体、图元、图（绘制工单第 68 刀；2026-12-17 定，Claude Opus 5.5 记；还没施工，读法 = 第 69 刀，显示 = 第 70 刀）

user 12-17：「sRGB，这个是weebpaint来的家规」「就照「3 个、4 个都收，默认 3 个，三级都叫 color」定，可以」。读法的几条是 user 12-13 定的。

| 级 | 写在哪 | 样子 |
|---|---|---|
| 物体 | 定义上的一个 property `color`；部件可以整个覆盖 | `{ "value": [r, g, b] }` 或者 `[r, g, b, a]` |
| 图元 | 面、点、角的表上叫 `color` 的一列 | 小数，`tuple_size` 3 或者 4 |
| 图 | `image_mapping` 里叫 `color` 的一行 | 现成的，不动 |

- **数的意思**：sRGB，0 到 1。和图、取色面板是同一种数。导出 glTF 时顶点色换算成线性。
- **3 个还是 4 个**：看 `tuple_size`（property 看有几个数）。3 个 = 不透明；4 个 = 第四个是 alpha，不预乘。新建的默认 3 个。别的宽度 = 这一级读不懂，不算数、说一句，不替人修。
- **哪一级算数**：最细的：图 > 角 > 点 > 面 > 物体。颜色和 alpha 是同一个值，一起取那一级的，不乘算、不跨级拼。一级都没有 = 白。
- **物体色和画不冲突**：有画的物体显示的是画；物体色是新填的 texel 的颜色，创建画布之后留着。
- 【AI 提的，施工时报一次】列的种类用 `float_with_unit`、单位那句话写 `sRGB`，这样夹在几个之间时能按比例混；alpha 照现在的打洞走：不到一半 = 洞，不做半透明。
- 没定：面色、顶点色在有画的物体上，要不要也当新 texel 的颜色（第 74 刀开工前问）。
