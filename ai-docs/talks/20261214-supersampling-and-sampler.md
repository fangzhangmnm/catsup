# 画布开大、贴图降采样；sampler 归 image_mapping 的一行（2026-12-14，讨论中）

> created 2026-12-14 by Claude Opus 5.5（家族根开的会话）。带引号的是 user 原话；状态写在每节末尾。文件契约是 tentative，没进数据契约、没施工。

## 起因

user：「catsup 设计一下，这个你觉得算材质还是贴图，我觉得算贴图，应该就是文件契约加一个字段吧」「就是比如画小红帽的时候，我可能希望画的时候画布分辨率开大一点，但是渲染的贴图是下采样的像素。以及不同的插值策略是不是也这里做。以及这个也会影响pack margin」。

## 拍了的

- **UV 的数照输出贴图的 texel 算，另写一个整数倍数**。user：「同意」。UV 系统、auto uv、`uv_policy`（`texel_density`、`pack.margin`）都不用知道画布。
- **倍数只许整数**。Opus 查的结果：非整数会让整格平移不再是逐字节拷贝（auto pack 要重采样画布，违反「整格平移可以静默、重采样必须人手动」），chart 边上的 texel 会被 margin 渗进来；要修得把倍数存成分数 p/q、pack 每次挪 q 格。user：「不值得，用整数」。
- **下采样默认 box（面积平均，α 加权），用户声明是像素画时才用最近邻**。考古：WeebPaint 缩小默认用 `areaResampleBytes`（user 当时的原话：「缩到像素图也得鲁棒」），导入时选低平滑 = 最近邻。user：「好，有点纠结，但是确实不是所有的形式都适合像素画。」坑：1 px 的细线，面积平均后变成 25% 的 α，最近邻要么留下、要么整条丢掉；家族里没有众数这类方法。
- **sampler 放进 image_mapping 的那一行**。user：「sampler就是image mapping吧，image mapping的本质是用一个图定义一个面到值的映射函数」。Opus 讲了图形学为什么分开（硬件上 sampler 是另一种状态对象，同一张图可以有不同取法，数据和函数分开）：三维里一张图只被一行用 `own` 指着，用法和这张图一对一，可以合。user：「对」。
- **倍数和下采样方法也归那一行，不归图**。user：「等等等，为什么canvas跟着image，scale和downsampling都应该跟着Image mapping，图片不知道自己被降采样了」。Opus 第一版放在图上，改了。好处：同一个 UV map 上颜色 4 倍、粗糙度 1 倍各写各的。
- **扁平，不包一层 `sampler`**。user：「为什么sampler需要专门包一个而不是扁平？尤其是wrap规则」。包一层是照抄 glTF 能共用的 sampler 对象，三维里没有可以共用的对象；`wrap_s`、`wrap_t` 各管一个轴（风之杖那种单向镜像）。
- **glTF sampler 的取值全部收**（mipmap 的四个 min_filter 词、repeat、mirrored_repeat）。user：「契约里面另外两个sampler可以都一起做了吗」（Opus 读作这两样）。
- **画画仓开显卡上的面积平均**。user：「weebpaint可以开显卡上的面积平均的口子，这个到时候fable审就行了。可以先做，但是深模块窄接口单一职责无知简单问题不必过分复杂中心化单一真相。我觉得可以做一个专门管缩放的？不过也许不一定对，显卡和shader是另外一回事」。Opus 的说法（没拍）：WeebPaint 的 `src/backend/algorithms/resample-bytes.ts` 已经是重采样的深模块，CPU 版当定义，显卡版是孪生实现、住 `src/backend/gl/`、逐位对齐（双三次和 warp 取样器的先例），不另立管缩放的系统。

## 文件契约 tentative（第二版）

`images` 上不加东西。`image_mapping` 1.1.0 → 1.2.0，带图的一行：

```json
"color": {
  "image": { "own": "<GUID>" }, "uv": "UVMap",
  "downsample_factor": 4, "downsample_filter": "box",
  "mag_filter": "nearest", "min_filter": "linear_mipmap_linear",
  "wrap_s": "clamp_to_edge", "wrap_t": "clamp_to_edge"
}
```

- 定义改一句：uv 的数 = 这一行的输出贴图的 texel 坐标；图的像素 = texel × `downsample_factor`。倍数为 1 时和 1.1.0 一样，所以升 minor。
- `downsample_factor`：不小于 1 的整数；图的宽、高要能被它整除（绘制系统查，不整除 = 这一行不交）。
- `downsample_filter`：`box` / `nearest`（取块里第 ⌊N/2⌋ 行、第 ⌊N/2⌋ 列，照 WeebPaint 的公式）。
- `mag_filter`：`nearest` / `linear`；`min_filter`：再加四个带 mipmap 的；`wrap_s`、`wrap_t`：`clamp_to_edge` / `repeat` / `mirrored_repeat`。
- 新建的那一下全部明写（1、`box`、`linear`、`linear_mipmap_linear`、`clamp_to_edge` × 2）；不带图的行不写这几格。
- 输出贴图是这一行的 derived data，不进文件；导出 = 输出贴图 → defringe。

- **名字**：`downsample_factor`、`downsample_filter`（user 问「为什么一个叫supersampling一个叫downsample filter，好奇怪哈哈哈」，Opus 提这一对：同一个名词开头、和 `mag_filter`、`min_filter` 并排）。user：「downsample_factor 和 downsample_filter 可以」。
- **扁平的论证**（user：「然后扁平没问题对吧，论证一下」）：值得包一层只有三种情况——这一组被几处按引用共用（glTF 的 `samplers[]`）、这一组整个被盖掉整个继承、这一组有自己的号；三样都不成立（覆盖以整个 property 为单位，号在 `image_mapping` 的 `_version`）。界面上摆成一组是界面的事。wrap 两个轴互相独立。user 回的是「可以」「定了对吧」。
- 图上一样不加；核对过，图上现在只有 `name`、`color_settings` 和像素内容。

**状态（12-14）：定了，没施工。** 契约写进 `../20261209-paint-data-contract.md` 第三节末尾；刀 = 绘制工单第 54–56 刀。

## 没定的

- wrap 的键用 S/T（照 GL、glTF）还是 U/V，没对过用语规范。
- 图集开 mipmap，往下几级相邻的 chart 会互相渗色（margin 大约要 2 的级数次方个 texel）；margin 默认值照旧是 1。
- 在 `repeat` 的图上画一笔，一格归好几个 face（欠账）。
- 显示这一路先走 CPU 缩再上传，还是等显卡版（施工那一刀定）。
