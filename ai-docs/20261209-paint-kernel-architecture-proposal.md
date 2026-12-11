# 绘制的内核架构（绘制工单第 2 刀）：接口提案

> 〔2026-12-10：绘制工单重排过，这一页里没做的刀的号照新号改了——旧 13→8、旧 15→9、旧 8→11、旧 14→12、旧 12→14、旧 9→15、旧 10→16、旧 11→17；新 10、13 是新加的。〕

> created 2026-12-09 by Claude Fable 5.2 · as-of 三维本地 main `b7754d60`（v0.23.1）
> 绘制工单 = `ai-docs/20261209-paint-workorder.md`；数据契约 = `ai-docs/20261209-paint-data-contract.md`（第 1 刀，user 看过）。不改程序。
> **状态：user 2026-12-09 看过，第七节三处都批了（元婴多两条 blob 的命令、渲染引擎的接口多贴图、画画内核的显卡接口进白名单）；多张图照名字排、渲染引擎那一侧用游戏开发的标准叫法，都照改了。第 3–7 刀照这一页做了，第 11 刀照这一页和工单第四节施工；第八节列的是留给各刀回答的。**
> 带引号的是 user 的原话；别的都是 Claude Fable 5.2 照大局图、数据契约和现成的样本推的，每样写了依据。标【事实】的读代码核过。

## 〇、一页看完

第一期（毕业 = 第一笔）系统层和以下多出来的东西：

| 住哪 | 多出来的 | 对外交什么 |
|---|---|---|
| 系统层 `src/systems/uv/` | UV 系统 | 两条命令 `uv.layout`、`uv.snap` |
| 系统层 `src/systems/paint/` | 绘制系统 | 两条命令 `paint.addImage`、`paint.stroke`；两个 property 的定义（`image_mapping`、`pixel_format`）；给显示的两份读法；一笔的手感（给画笔工具用的算法，不是命令） |
| 派生数据 `src/derived-data/texel-owners/` | 每一格归谁 | 一个定义的一列一份 |
| 派生数据 `src/derived-data/final-surface-hit/` | 最后那一份上的落点 | 一条 derived query（不存东西） |
| 小库 `src/utilities/uv-packing/` | 铺法 | 一个纯函数 |
| 小库 `src/utilities/tip-coverage/` | 笔尖的标准答案 | 一个纯函数 |
| 显示、渲染引擎的接口 | 一份几何照 `image_mapping` 的名字带全部的行：每一行的贴图、那一列的 UV 坐标 | 第四节 |
| 元婴 | 文件模型 API 多两条 blob 的命令（第六节） | 要 user 点头 |

一笔怎么走（每一步后面是这一步的主人）：

```
画笔工具（用户态）：屏幕上的轨迹 + 相机 → 射线（定义自己的坐标）
   │ 问 derived query「最后那一份上的落点」            → 落在哪张面、哪一点
   │ 交给绘制系统的「一笔的手感」（画画内核的平滑、间距、压感）→ 笔尖的单子
   ▼
paint.stroke { guid, semantic, tips, brush }           ← 人叫的一条命令，一步撤销
   │ ① 读 image_mapping 的那一行                      → 哪张图、哪一列 UV            绘制系统
   │ ② 笔尖碰到的面里没有位置的 → call uv.layout（增量） → UV 列写好                   UV 系统
   │ ③ 比铺之前和之后的 UV：新面落到的格清成空白；画布不够大就长大               绘制系统
   │ ④ 读「每一格归谁」；笔尖 × 每一格的空间位置 → 每一格吃多少（一笔的引擎）     小库 / 显卡版
   │ ⑤ call document.asset.editBlob：这张薄层落进图层                             画的包装 → 画画内核
   ▼
显示：这张图的像素变了 → 渲染引擎重拿这张图
```

每样东西知道什么、不知道什么，和工单第三节那张表一样，这一页没有改。

## 一、UV 系统 `uv.*`

目录 `src/systems/uv/`；API 模块前缀 `uv`，号 1.0.0，`layer: "system"`。样本 = 部件引擎、修改器系统：只拿读的入口和「叫一条命令」，写只经文件模型 API（`document.asset.setAttributeValues`）。

```ts
// uv.layout —— 铺：给面在画布上找位置，写进这一列。
//   吃的是这一列现在的 UV；交的是写好的 UV 列（user 12-09：「为什么不是已经有的uv，然后交的是新铺的uv，可以选择不动已经有的，也可以动」）。
{
  guid: Guid,                    // 哪个定义（mesh）
  column: string,                // 角上的哪一列（宽 2 的小数）
  faces?: number[],              // 要铺哪几张面（存着的面的行号）。不给 = 这一列上没有位置的面全部（有角是 NaN 的、画布上没有面积的；判法只在小库 place-on-canvas，绘制工单第 8 刀）
  existing?: "keep" | "move",    // keep（默认）= 增量：没点名的面一格不动，点名的面躲开现在占着的地方
                                 // move = 重排：有位置的面也可以挪
  density?: number,              // 一米铺多少格。不给 = 照这一列上已经有位置的面的密度（每张面自己的密度的中位数；第 5 刀定的）；一张有位置的面都没有 = 这条不做，说 noDensity
}
// 交回 { placed: number[] }（这一次写了位置的面）。像素它不管：叫它的人拿铺之前和之后的 UV 自己比。

// uv.snap —— 取整到格点（user 12-09：「snap是一个explicit的操作」）。
{ guid: Guid, column: string, faces?: number[] }   // 不给 faces = 这一列上有位置的面全部。交回 { snapped: number[] }（有角动了的面；第 5 刀定的）
```

- 读的是存着的表，不读 derived attributes：UV 是存着的列，镜出来的、细分出来的那一份由修改器照列的声明带。
- 一张面「没有位置」= 它有一个角是 NaN，或者它的一圈角在画布上围着的面积不到门槛（数据契约第二节「2026-12-10 补」；唯一的读法 = 小库 `src/utilities/place-on-canvas`，绘制工单第 8 刀）。
- 这一列不在、不是角上宽 2 的小数 = 这条不做，说一句。它不问这一列是不是谁的 UV。
- **铺法在小库** `src/utilities/uv-packing/`：

```ts
/** 已经占着的多边形和要铺的多边形进，位置出。不认识元婴、面、UV 的意思。 */
export function pack(occupied: readonly Float64Array[], toPlace: readonly Float64Array[], opts: { readonly gap: number }): readonly Float64Array[];
//   occupied、交回的 = 平面上的多边形 [x0, y0, x1, y1, …]；toPlace = 每张面摊平之后的样子（已经照密度换成格）。
//   第一期最笨的铺法：每张面一块，角落在整数上（工单第 5 刀）。
//   第 5 刀做出来的：交回的第 i 个 = toPlace 的第 i 个平移整数格（形状不动；多边形的角原来在整数上，铺完还在）；gap = 块和块之间至少隔几格。
```

- 一张面怎么摊平（三维的一圈点 → 平面上的多边形）住 UV 系统，不住小库：它要读面的一圈点。
- **第 5 刀做了（2026-12-09）**：做出来的样子、要知道的三处（挤出的侧面和内插的那一圈有位置但画布上没有面积；API 的参数的样子不收 NaN；洞不回填）= 工单第九节。
- 不知道：像素、图、`image_mapping`、笔、谁叫它。

## 二、绘制系统 `paint.*`

> **第 11 刀做了（2026-12-10，Claude Fable 5.2）：两条命令、两条 blob 的命令、内核的合成、只交改到的那一块。做出来的样子和这一页不一样的地方 = 工单第十七节**（`paint.addImage` 那一步就铺、多 `method`、`density` 可以省；`paint` 模块一份文档一个、读法由总接线递——这一处 12-10 晚改了：读法从命令的上下文拿、模块是固定的一个；一笔的引擎没有做成口；`openStrokeFeel` 没做；内核的口多 `BrowserGl2Port`、`ExternalTexture`）。下面是 12-09 的提案原文。

目录 `src/systems/paint/`；API 模块前缀 `paint`，号 1.0.0，`layer: "system"`。

### 2.1 定义的两个 property

`image_mapping`（住定义）、`pixel_format`（住图），样子 = 数据契约第三、四节。名字常量旁边写定义，随登记单交给文档的口；`image_mapping` 进 `definitionOnly`（样本 = 修改器系统的 `MODIFIERS_REGISTRATION`）。

### 2.2 两条命令

```ts
// paint.addImage —— 开始画：建一张空白的图、image_mapping 里加一行、没有这一列就建 UV 列。一步。
{
  guid: Guid,            // 哪个定义（mesh）
  image: Guid,           // 新的图的 GUID（叫的人给，样本 = part.duplicate 的 guids）
  semantic?: string,     // 语义的名字。默认 "color"
  uv?: string,           // 照哪一列。不给 = 这个定义的 image_mapping 里已经有的头一列；一列都没有 = 新建 "UVMap"（撞名加 .001）
  density: number,       // 一米铺多少格：记不进文件（「画布能不存旧不存」），只在这一条里用——定这张图一开始多大
}
// 这一行已经有图 = 不做，说 semanticTaken。
// 新建的 UV 列：声明照数据契约第一节，现有的角全部写成 NaN。这一条不铺任何面（「长出来的面碰到才铺」对一开始的面同样成立）。

// paint.stroke —— 一笔。
{
  guid: Guid,            // 哪个定义
  semantic?: string,     // 默认 "color"
  tips: Float64Array,    // 笔尖的单子，照先后，一颗 5 个数：x y z（这个定义自己的坐标，米）、半径（米）、浓度（0–1）
  brush: {
    color: [number, number, number],   // sRGB，0–1
    hardness: number,                  // 0–1
    accumulate: "max" | "over",        // 一笔之内怎么攒：取最大（淡彩）/ 叠加（叠色）；画画内核的那两种
    erase?: boolean,                   // 橡皮
    pixel?: boolean,                   // 像素笔：一格要么吃满要么不吃
  },
}
```

- **参数是笔尖在空间里的单子，不是屏幕上的轨迹。** 依据：系统层不知道相机和屏幕（无头骑士）；像素由这份参数和几何、UV 唯一定下来，脚本和 MCP 能原样重放；「轨迹在屏幕上、笔尖在空间里」里屏幕那一半是用户态的事。
- **坐标是定义自己的**，和 `mesh.*` 把 `guid` 写在参数里同一种写法：同一个定义摆几份共用一份画；镜出来的那一半的位置本来就在最后那一份表里。
- `paint.stroke` 里面的五步见第〇节的图。别的规矩：
  - `image_mapping` 那一行断了（图不在、列不在）= 不做，说一句，不替人重连。
  - 图还收着（没解开）= 不做，说 `imageNotReady`（解开是异步的，见 2.4）。
  - 第 ③ 步里画布长大：只往大长（「画要什么数据」第八节第 6 条）。
  - 一格有几个主人（mirror）= 对每个主人各算一次，取吃得多的。
- **手势里的预览走现成的做法**【事实：工具的底座每一帧 = `rollbackToMark` → 重叫工具交的命令】：笔每挪一下，退回记号、带着到这一刻为止的整份单子重叫 `paint.stroke`。所以落定的那一步和预览是同一条命令算出来的。**花费**：每挪一下重算整条，一笔的总花费跟笔尖颗数的平方涨。要不要加「接着上一下往下算」的口，由第 7 刀（探路）回答，要加 = 那时报。

### 2.3 给显示的两份读法（不是命令；总接线递给显示，显示不 import 绘制系统）

```ts
/** 一个定义的 image_mapping 读成一行一行（断了的行不交）。递给「交给显示的三角形和线」。 */
export const PAINT_IMAGE_MAPPING: { readonly keys: ReadonlySet<string>;   // = { "image_mapping" }
  read(properties: Readonly<Record<string, unknown>>): readonly { readonly name: string; readonly uv: string; readonly image: Guid | null }[] };

/** 一张图现在合成好的样子。递给显示入口。还收着、读不了 = null。 */
export function paintImagePixels(reader: AssetReader, image: Guid): { readonly width: number; readonly height: number; readonly rgba: Uint8Array } | null;
//   rgba：sRGB、不预乘、行从上到下（pixel_format 1.0.0 写的那三样）。
```

### 2.4 给画笔工具的两样（不是命令）

```ts
/** 一笔的手感：落点一个一个进，笔尖的单子出。里面是画画内核的平滑、间距、压感（和画画软件同一套）。不碰浏览器。 */
export function openStrokeFeel(brush: BrushFeel): {
  add(sample: { readonly at: Vec3; readonly pixelSize: number; readonly pressure: number; readonly time: number }): void;
  tips(): Float64Array;   // 到这一刻为止的整份单子（paint.stroke 的 tips）
  close(): void;
};
/** 把一张图解开（异步）。画笔工具进这把工具时叫；解开好了显示会重拿这张图。 */
export function readyImage(reader: AssetReader, image: Guid): Promise<void>;
```

- 「笔的大小按屏幕」：`pixelSize` = 落点那里一个屏幕像素在空间里多大，画笔工具从相机算了交进来；一笔的手感只管把它乘成半径。
- 不知道：位置是怎么铺出来的、修改器、材质、相机。

## 三、派生数据

### 3.1 每一格归谁 `src/derived-data/texel-owners/`

一个定义的一列一份（键 = 定义 + 列名）。继承 `DerivedData`；听 derived attributes 的账（这一列、面的一圈角、点的位置）。读的是最后那一份表。

```ts
export interface TexelOwnersOf {
  /** 这一列占着的范围（从这一列的数算的；不是画布多大）。 */
  readonly width: number; readonly height: number;
  /** 平面上的多边形：每张面在这一列上的那一块；数完全一样的面并成一块（mirror 的两半）。 */
  readonly polygons: readonly Float64Array[];
  /** 每一块的主人：最后那一份的面的行号。可以有几个。 */
  readonly polygonFaces: readonly (readonly number[])[];
  /** 每一格归哪一块；−1 = 没人。 */
  readonly owner: Int32Array;
  /** 这一格的取样点（平面上的位置）；没人 = null。 */
  samplePoint(x: number, y: number): readonly [number, number] | null;
  /** 平面上这一点在这张面上的空间位置（定义自己的坐标）；这张面不在这一块里 = null。 */
  positionOn(face: number, u: number, v: number): readonly [number, number, number] | null;
}
```

- 它不认识 `image_mapping`、图、像素：对它来说这是「角上一列宽 2 的数，当成平面上的位置」。哪一列由问的人给（绘制系统从 `image_mapping` 读了列名来问）。
- 照「画要什么数据」第八节第 1 条：归属按面的多边形认，不按三角形认。第 2 条（取样点的定义写死，标准答案、显卡版、落点用同一个）：定义写在这个目录的文件头，第 6 刀定字样。
- 有角是 NaN 的面不占任何格。
- 一处没核的：基类的键现在都是一个 GUID；两段的键基类收不收，第 6 刀开工时核，收不了 = 报。**第 6 刀核了（2026-12-09）：收，键是一个字符串（GUID + `/` + 列名），基类没有改。**
- **第 6 刀做出来的样子（2026-12-09，回填）**：问法 = `texelOwnersOf(文档).of(定义, 列名)`，交回上面这个样子的一份，或者 null（不是形状、列不在、算不了）。取样点、归属、空间位置的定义写在 `src/derived-data/texel-owners/index.ts` 的文件头（六条），工单第十一节抄了一遍。

### 3.2 最后那一份上的落点 `src/derived-data/final-surface-hit/`

**提成 derived query，不存东西**（工单和大局图上写的是派生数据）：

```ts
/** 一条射线（定义自己的坐标）打在这个定义最后那一份的哪里。读三角形的缓存（照最后那一份切的那一个）。没打中 = null。 */
export function finalSurfaceHit(doc: Src, asset: Guid, ray: { readonly origin: Vec3; readonly dir: Vec3 }): {
  readonly face: number;          // 最后那一份的面的行号
  readonly storedFace: number;    // 存着的哪张面；回不到 = −1
  readonly at: Vec3;              // 落点（定义自己的坐标）
  readonly corners: readonly [number, number, number];   // 打中的三角形的三个角（最后那一份的角的行号）
  readonly weights: readonly [number, number, number];   // 落点在三个角上各占多少
} | null;
```

- 依据：「为了性能要加派生数据先上报、不自己加」。现在每问一次把这个定义的三角形过一遍；空间索引是为性能存的东西，user 说卡了再提。
- 它不认识 UV：要落点的 UV，问的人拿 `corners`、`weights` 去那一列上自己混。
- 屏幕上一点 → 射线、是哪一份部件、别的东西挡没挡着，是画笔工具的事（第 16 刀）。
- **第 6 刀做了（2026-12-09）**：样子和上面一样。`doc` = 文档；方向不用归一；面的两面都打得中；藏起来的面照样打得中（三角形的缓存不认识藏没藏）。

## 四、显示从 `image_mapping` 读图的口

user 12-09：「需要一开始数据契约就支持多贴图，不要用123位置来区分，而是image mapping里面排」。所以每一层都照名字带全部的行，没有一处写死「一份几何一张图」（这一页的第一版写的是一张图、一个 `uv`，改了）。三处各多一点，知识的主人不变：

```ts
// ① 交给显示的三角形和线 src/derived-data/display-geometry/
export interface DisplayGeometryKind { /* 现有的不动 */
  /** 这个定义有哪几个语义带着图或者坐标（总接线递绘制系统的 PAINT_IMAGE_MAPPING）。不给 = 没有。 */
  readonly imageMapping?: { readonly keys: ReadonlySet<string>; read(properties: Readonly<Record<string, unknown>>): readonly { name: string; uv: string; image: Guid | null }[] };
}
export interface DisplayGeometry { /* 现有的不动 */
  /** image_mapping 里的每一行（照名字；先后不作数）：这一行的图（没有 = null）、照哪一列。 */
  readonly imageMapping: readonly { readonly name: string; readonly image: Guid | null; readonly uv: string }[];
  /** 上面写到的每一列：每个三角形顶点的 UV 坐标（NaN = 这个角没有位置）。几行写同一列 = 只带一份。 */
  readonly uvs: Readonly<Record<string, DisplayAttribute>>;
}

// ② 渲染引擎的接口 src/minccino/contract/scene-source.ts
export interface PoolGeometry { /* 现有的不动；tris.attributes 里每一列 UV 一个属性，名字 = "uv:" + 列名（2） */
  /** 这份几何带着的每一行：语义的名字、图（可以没有）、照 tris.attributes 里的哪一个。接口里没有「第几张图」。不给 = 白模。 */
  readonly imageMapping?: readonly { readonly name: string; readonly texture?: TextureId; readonly uv: string }[];
}
export interface SceneSource { /* 现有的不动 */
  texture(id: TextureId): { readonly width: number; readonly height: number; readonly rgba: Uint8Array } | null;
}
export interface SceneDelta { /* 现有的不动 */
  readonly textures: readonly TextureId[];   // 像素要重拿的贴图
}

// ③ 显示入口 src/workpiece-view/scene-source.ts：
//    每一行都原样交给渲染引擎；哪一行画成什么是渲染引擎和以后的材质的事——
//    第一期没有材质：渲染引擎把名字是 "color" 的那一行画成面的颜色，别的行带着不画（「没有材质的面 = 显示直接读颜色这个语义」）；
//    图的像素 = 总接线递进来的 paintImagePixels；哪张图要重拿 = 元婴的账上这样东西的 blob 被写过。
```

- 有角是 NaN 的面、图读不了的时候 = 照白模画。
- 第一期整张重拿；只重拿改到的那一块、和画画内核共用显卡画面（不经 CPU 的字节）由第 7 刀探路，通了再提这个口怎么改。
- 贴图放大时用最近的那一格还是混，第一期 = 最近的那一格（像素画看得清）；以后归材质 / 画风。

## 五、一笔的引擎

```ts
// 小库 src/utilities/tip-coverage/ —— 笔尖的标准答案。纯函数，Node 里能跑。不认识元婴、UV、图。
export interface CoverageCells {
  readonly count: number;
  readonly cell: Int32Array;        // 一格两个数：列、行
  readonly position: Float64Array;  // 一格三个数：这一格的空间位置。一格有几个主人 = 这一格出现几次
}
export interface TipShape { readonly hardness: number; readonly accumulate: "max" | "over"; readonly pixel: boolean;
  /** 笔尖边缘的曲线：到球心的距离、半径、硬芯 → 0–1。绘制系统递画画内核的那一条（和二维同一条）。 */
  readonly falloff: (distance: number, radius: number, core: number) => number }
/** 每一格吃多少（0–1），照 cells 的先后；同一格出现几次的取大的、只交一次。 */
export function tipCoverage(cells: CoverageCells, tips: Float64Array, shape: TipShape): Float32Array;

// 一笔的引擎 = 这个函数的样子。绘制系统里用哪一个由总接线递：
export type StrokeEngine = typeof tipCoverage;
//   没递 = 小库的标准答案（脚本、测试、Node）。
//   显卡版 = 用户态写一个同样子的，总接线递给绘制系统的登记（样本 = FREEFORM.registrationWith）。
```

- 标准答案是 CPU 版；显卡版要和它逐位一样（「画要什么数据」第八节第 2 条）。吃多少在交出去之前取整到几位才对得上，是第 7 刀要回答的。
- **第 7 刀回来的（2026-12-09，Claude Fable 5.2；结论 = `ai-docs/20261209-paint-7-stroke-engine-findings.md`）**：做成的小库和上面的口有四处不一样——`TipShape` 没有 `falloff`（曲线写进了定义：吃多少从头到尾是 0–32768 的整数，显卡版靠这个逐位一样，不靠取整）；一颗笔尖 5 个数（球心、半径、浓度）；`tipCoverage` 多一个可以不给的 `from`（接着上一次的结果攒）；多交 `prepareTips`、`groupCells`、`coverageUnits`。以小库的文件头为准。
- 显卡版交回的是 CPU 上的数（读回笔尖碰到的那一小块）。读回够不够快、不够时薄层能不能留在显卡上直接交给画画内核，是第 7 刀要回答的；要改口 = 那时报。

## 六、绘制系统怎么写像素；用画画内核的哪几个口

### 6.1 现在缺的一段【事实】

- 系统层的命令拿到的只有读的入口和「叫一条命令」，没有元婴的写入口。
- 文件模型 API 里 blob 的命令只有 `document.asset.setBlob` / `setBlobRange` / `setBlobLength` / `deleteBlob`，写的都是「一段字节」那一种 blob。
- 画是另一种 blob（画的包装 `Painting`，里面能改）：改它要元婴的通行证（`Painting.begin(pass, …)`），通行证只有元婴里的命令的程序拿得到；建一张空白的画也没有命令（`setBlob` 建出来的是一段字节，不是画）。
- 所以现在没有一条从系统层的命令走到「改一张画的像素」的路。

- **一张图的像素现在怎么更新**（user 12-09 问「blob高效吗，现在是怎么更新的」；【事实】，表在大局图 `ai-docs/golden/绘制子系统.svg` 第三节）：画一笔，内核只改薄层盖到的小块（256 格见方）；撤销记的是这一步换下来的小块；存盘时没动过内容的画原样写回，动过的那一张整张编成 ORA（异步）；画的包装往外只报「画面」「选区」两块，不说是画面上的哪一块。

### 6.2 提的做法：文件模型 API 多两条命令，元婴照旧不看 blob 里面

```ts
// 建文档时多递一张表：格式名 → 这种 blob 怎么建。元婴只存这张表、照格式名找，不看里面。
interface BlobKind { create(spec: Arg): WorkpieceBlob }      // 同步；spec 的意思归这种 blob 自己
// 里面能改的 blob 多一个口：
interface BlobInside { /* 现有的不动 */ edit?(pass: WritePass, edit: Arg): unknown }

document.asset.createBlob { guid, format, spec }   // 这样东西上放一个新建的 blob（照格式名找 BlobKind）
document.asset.editBlob   { guid, edit }           // 把 edit 原样交给这样东西的 blob 的 inside.edit；没有这个口的 blob = 拒
```

- 元婴知道的还是那三件：这样东西带着一个 blob、它进撤销、它报自己哪一块变了。`spec`、`edit` 是什么意思归这种 blob 的主人。
- 画的包装实现这两个口，词是它自己的（第 11 刀定字样）：`spec` = 宽、高；`edit` = 落一张薄层（哪个矩形、每一格吃多少、颜色、橡皮）、清掉几格、画布长大。
- 绘制系统只照名字叫这两条命令，不拿通行证。

**别的做法**（平着列）：

- 照自由建模那样做成 adapter：`paint.*` 的程序登记在元婴里、直接拿元婴的写入口。元婴一个口不加；和「新写的系统层的命令不许这么登记」「adapter 要慢慢消灭」相反。
- 每条写像素的事各立一条文件模型 API 的命令（`document.asset.paintLayer` 之类）：元婴要认识画的词，和「元婴不解释 blob」相反。

### 6.3 用画画内核的哪几个口

新程序里 import 画画内核的还是只有画的包装一个文件（`src/paint-blob/painting.ts`；搬不搬进 `src/systems/paint/` 第 11 刀开工对一遍时定）和绘制系统里「一笔的手感」一个文件。白名单从现在用着的四样起，多的每一样写了为什么：

| 口 | 谁用 | 为什么 |
|---|---|---|
| 一份作品 `PaintingWorkpiece`、`PaintingData` | 画的包装 | 现在用着：一张画 = 内核的一份作品 |
| 宿主管撤销 `HostedSteps`、`UndoStep`、`StepOrderError` | 画的包装 | 现在用着：内核封的每一步交给三维的撤销 |
| 写的令牌 `WriteToken` | 画的包装 | 现在用着 |
| ORA 的读写 | 画的包装 | 现在用着 |
| 档口 `StrokeSession`、`HostLayerInput`（宿主画好的薄层那一种） | 画的包装 | 把一张薄层落进图层：混合、橡皮、选区和蒙版挡着都是内核的规矩，不在三维重写 |
| 内核的显卡接口的类型 `Gl2Port` | 画的包装 | 档口要一个；浏览器里 = 建在渲染引擎的画面上的那一个，Node 里 = 内核自带的软件的那一个，都由 app 壳照口递进来 |
| 只合成、不上屏 `GLBoard` | 画的包装 | 交给显示的那张合成好的图 |
| 笔尖边缘的曲线 `stampFalloff` | 绘制系统（递给小库） | 标准答案和二维的笔尖用同一条 |
| 一笔的手感 `StrokeCore`、`resolveBrush`、`resolveSmooth` | 绘制系统的「一笔的手感」 | 平滑、间距、压感和画画软件同一套 |

- 档口、显卡接口、合成这三样在新的线上通不通（Node 里、浏览器里和渲染引擎共用画面），是第 7 刀探路的范围；这张表里这三行第 7 刀回来再定。
- 不要的：内核自己的撤销栈、界面、圈选区和蚂蚁线、内核的二维笔 `BrushEngine`。

## 七、要 user 点头的三处（2026-12-09：三处都批了）

1. **元婴开口：文件模型 API 多两条 blob 的命令 `document.asset.createBlob`、`document.asset.editBlob`，建文档时多递一张「格式名 → 这种 blob 怎么建」的表，里面能改的 blob 多一个 `edit` 的口**（第 6.2 节）。不开的话，绘制系统没有一条合规矩的路写像素；别的两种做法写在第 6.2 节。**user 12-09 晚：「可以，然后有range的话是不是能更高效一点」。** 矩形：编辑里本来带着薄层的矩形，内核的档口只读回这一块【事实】；缺的是往外的那一半——画的包装只报「画面变了」。做法：画的包装多记「上一次被问到现在，画面上变了的矩形」，绘制系统给显示的读法照它只交那一块（`SceneSource.texture()` 多一个可以省的矩形）；元婴的账不用改。第 11 刀做。
2. **渲染引擎的接口多贴图：三角形上每一列 UV 一个属性、一份几何照名字带的 `imageMapping`、`SceneSource.texture()` 和 `SceneDelta.textures`**（第四节；照 user 12-09 多张图那句重写过）。渲染引擎现在的接口里没有贴图。**user 12-09 晚：「可以，但是不要用在图上的位置这种奇怪的名字，就用gamedev圈的标准叫法」。** 名字照这句改了：每个顶点带的 = UV 坐标（属性 `uv:<列名>`）；交给渲染引擎的 = 贴图（texture）；清单和 property 同名 `imageMapping`（第一版叫 `surfaces`）。元婴里那样东西照旧叫 images（照 Blender，user 12-09 定的）。
3. **系统层以下的白名单多一样浏览器的东西：画画内核的显卡接口**（浏览器里建在渲染引擎的画面上；由 app 壳照口递进来，系统层的文件里不碰浏览器的全局）。显卡版的一笔的引擎同样是用户态写、总接线递。**user 12-09：「白名单可以」。**

做完说一声、不用先批的：两家新的 API 模块（`uv` 1.0.0、`paint` 1.0.0；API 总的号 1.3.0 → 1.4.0）；两个新的小库；「最后那一份上的落点」从派生数据提成 derived query（大局图那一格跟着改）；命令的名字（`paint.addImage`、`uv.layout` 这几个是工作名，攒一批一起修）。

## 七½、验收时查到的（2026-12-09 夜，Claude Fable 5.2；user：「12做好了，你验收下」）

两页和这几轮 user 定的话、大局图的分层对得上。查到两处：

1. **第一笔时铺的密度没有来处。** `paint.addImage` 收了 `density` 但不铺任何面、也不存；`paint.stroke` 没有密度的参数；`uv.layout` 在这一列上一张有位置的面都没有时说 `noDensity`、不做。所以照这一页原样做，第一笔做不成。
   - **user 2026-12-10 定了：「开始画照着密度铺可以啊」；密度和铺的方法另记成 UV 系统定义的一个 property（工单第 10 刀）。** 当时推的做法：`paint.addImage` 那一步就照它的 `density` 把这个定义现有的面铺上（叫 `uv.layout`），图一开始多大照铺出来的范围定；之后长出来的面碰到才铺，密度照已经有位置的面。依据：这是 12-09 讲给 user 的样子（工单第四节：「铺新面的密度照旁边的面；第一次铺 = 开始画的参数」）；user 说的「长出来的面碰到才铺」说的是长出来的面，第 2.2 节把它推广到一开始的面是这一页自己加的。
   - 别的做法：一开始的面也碰到才铺，`paint.stroke` 多一个可以不给的 `density`（只在这一列上还没有面有位置时用）。好处是从来没画过的面不占画布；代价是画布边画边长，每一笔都可能带着一次铺。
2. **落点每问一次把这个定义最后那一份的三角形全过一遍（第 3.2 节）。** 画的时候每个采样点问一次，是每帧的事；大局图的全局规矩写的是「人按一下的事可以过一遍整个网格，每帧的事不行」。第 3.2 节照「为了性能加派生数据先上报」没有加索引，写的是卡了再提。这里就是上报：当时推的做法 = 第 6 刀带一样派生数据，最后那一份的三角形的索引。**user 2026-12-10：「这个可以先记账」= 先不加**（工单第五节第 2 条）。**user 2026-12-10：记账，先不加（「这个可以先记账」）；第 6 刀没有带索引。记的内容（为什么提、内存估多少、什么时候再看）= 工单第十一节「要知道的」第 1 条。**
3. 没有 user 逐条点头、第一期也用不到的一处读法照旧标着：不带图的那种 UV 单位是长度、可以由修改器每次重算（数据契约第三节）。

## 八、这一页没有回答、留给后面的刀的

| 问题 | 哪一刀 |
|---|---|
| 修改器「应用」时表过 JSON、NaN 怎么过 | 第 3 刀（数据契约第二节记的） |
| 收着的画解开好了，怎么通知显示重拿 | 第 4 刀 |
| 「每一格归谁」的键带两段，基类收不收；取样点的定义的字样 | 第 6 刀（答了：收；定义在工单第十一节） |
| 细分开着时，笔碰到的最后那一份的面没有位置，要铺的是存着的哪几张面（照来历找；细分那一步交的来历够不够） | 第 6 刀（答了：够，`finalSurfaceHit` 交的 `storedFace` 就是） |
| 吃多少取整到几位；显卡版读回够不够快；每挪一下重算整条的花费；档口和合成在新的线上通不通 | 第 7 刀 |
| 「开始画」怎么把现有的角全部写成 NaN（API 的参数的样子只收有限的数；工单第九节「要知道的」第 2 处）。刚加的列全是 0，`uv.layout` 现在也会把这种面当成要铺的，所以「开始画」可以不写 NaN、直接叫铺——用不用这条路第 11 刀定 | 第 11 刀 |
| 画的包装的 `spec`、`edit` 的字样；画的包装搬不搬目录；挪了位置的面搬像素（第一期只有增量铺，用不到） | 第 11 刀 |
| 屏幕到射线、别的东西挡着、摆放带缩放时笔尖的半径怎么换 | 第 16 刀 |
| 物件设置窗口里改 `image_mapping` 的命令、取色的读法 | 第 16 刀 |
