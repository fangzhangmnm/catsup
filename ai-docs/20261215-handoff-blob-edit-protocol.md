# 交接给 Fable：绘制系统往画里送数据的协议整改（绘制工单第 82 刀）

> created 2026-12-15 by Claude Opus 5.5（第 59 刀的会话）；as-of v0.23.198（`f2d77ac2`）。
> user 12-15：「这个是接口协议的问题对吧, escalate fable给我加一刀然后写一个handoff……就是我们给weebpaint内核送数据的协议是什么，为什么是这种很低效的，我会专门整改，然后等我回来我们做234」。
> 「234」= 第 83 刀的三样（下面第六节）。协议怎么改由 user 和 Fable 定；这一页给事实和要答的问题，标【推测】的没有核过。

> **2026-12-15 第 82 刀做了**（Claude Fable 5.2）：做出来的样子 = 绘制工单末尾「第 82 刀做出来的样子」；第二节的 ②④⑦ 不再逐个数地查和抄，⑤ 是每个数组整块抄一次。第四节没有再量。

> **2026-12-15 协议谈定了**（Claude Fable 5.2 和 user）：施工范围 = 绘制工单「第 82 刀」一节（`20261209-paint-workorder.md`）；第六节的第 3 问（历史）单开了手势工单 `20261215-gesture-record-workorder.md`。这一页留作事实和量到的数。

## 一、要解决什么

笔画一段，「每个 texel 吃多少颜色」从绘制系统交到画的包装，走的是普通的 JSON 数组，一个数一个数地查、抄。大笔一帧十几万个数，这一段搬运约占一帧里 CPU 那一半的一半。
协议要重新定：一大串数怎么过这个口。不只是笔，搬 texel 的表、油漆桶也走同一个口。

## 二、现在的协议（一笔的一段，从上到下）

| 段 | 交的是什么 | 在哪 |
|---|---|---|
| ① 绘制系统算出 coverage | 小库交 `Float32Array`（0–1，本来是 0–32768 的整数） | `src/utilities/tip-coverage/index.ts` |
| ② 照 256 见方分块，每块摊成一个 `number[]`（宽 × 高，没画到的填 0） | 普通数组 | `src/systems/paint/commands.ts` 的 `land` |
| ③ 叫 `document.asset.edit_blob { asset, edit }`，`edit = { op: "land", …, coverage }` | JSON | 同上 |
| ④ API 登记处查参数：`edit` 的 schema 是 `json`，逐个数走一遍，确认里面没有类型化数组 | 查一遍 | `src/systems/api/parameter-schema.ts` 的 `hasNumbers` |
| ⑤ 手势记命令：逐个数查是不是 JSON、抄一份、深冻 | 抄一遍 | `src/document-model/undo/gestures.ts` 的 `#admit` → `json.ts` 的 `copyArgs` / `take` |
| ⑥ 元婴把 `edit` 原样递给这样东西的内容 | 不看 | `src/document-model/asset-commands/index.ts` |
| ⑦ 画的包装再逐个查 0–1，并进开着的一笔（`Float32Array`，256 见方一块） | 查一遍、抄一遍，另抄一份原来的数给退回记号用 | `src/paint-blob/painting.ts` 的 `_coverageOf`、`_land` |
| ⑧ 画的包装 → 画画内核：一张和画布一样大的薄层（预乘、每通道 8 位），只传变了的矩形 | 显卡贴图 | `painting.ts` 的 `_bake` 一带、`src/app/painting-graphics.ts` |

**慢的是 ②–⑦，在三维自己这一侧；画画内核的口（⑧）已经是贴图，不是 JSON。** 所以这一刀按现在看到的不用改画画内核；真要改，照家族规矩在画画仓做、报 user。

## 三、为什么会是 JSON

- 设计稿里不是只收 JSON。`ai-docs/20261209-paint-kernel-architecture-proposal.md` 第 6.2 节写的是 `edit(pass, edit: Arg)`、`create(spec: Arg)`。`Arg` = JSON，任何一层还可以夹 `Float64Array` / `Int32Array` / `Uint8Array`（`json.ts`；2026-11-26 给几何命令的参数立的）。user 12-09 批的是这一份。
- 施工时（第 11 刀，`345d4b8f`）`edit_blob` 的 `edit` 登记成了 schema `json`，而 `json` 这一种明确不收类型化数组；类型也写成了 `Json`。提交说明、工单第十七节、欠账表里没有找到为什么收窄。欠账表只记了一句「一次一张 JSON 的薄层」，说等定薄层留不留在显卡上时一起看。
- 底下的手势（`copyArgs`）本来就支持那三种类型化数组，整块抄。挡住的只有 API 登记处的 schema、TS 类型、画的包装自己的 `Array.isArray`。

## 四、量到的

Node.js、CPU profile，1536 张 face 的模型，照界面的样子一帧两条 `paint.stroke`（留下的、尾巴），不含合成和显示：

| 笔的半径（texel） | 一帧 |
|---|---|
| 26 | 50 ms |
| 51 | 115 ms |
| 102 | 203 ms |

花在哪（四种笔大小合在一起）：⑤ 抄 23%；② 摊成数组 11%；⑦ 并进去 10%、查 3%；④ 查 8%。合计约 55%。iPad 上、显卡合成那一半没量。

## 五、同一个口上还有这几处

1. **搬 texel 的表**（`src/systems/paint/remap.ts`，`op: "warp"`）：`dst`、`src`、`ofRow`、`clear`，还有 `ofTexel`——整张画布每个 texel 一个数。一律普通数组，随画布面积涨。画的包装收到之后再转成类型化数组交给内核的 `warpByTable`。
2. **油漆桶**（`src/systems/paint/fill.ts`）：走同一个 `land`，coverage 全是 1，也是一个一个交。
3. **历史一直留着这些数**：手势落定时每条命令的参数原样记在那一条历史上（`gestures.ts` 的 `makeMeta`）。一笔里留下的每一段 coverage 因此一直住在撤销历史里，而且不算进历史的额度（欠账表「历史的额度没算命令的参数」，11-26 记的，写着「到接画……之前看」）。画已经有自己的撤销（内核的图块）。这一份是为了重新打开上一步、退回记号之后重跑用的。
4. 以后要走这个口的：调色、按颜色拆图层（第 63、64 刀）、漫延的邻居表（第 72 刀）、画布开大（第 78 刀）。

## 六、定协议时要一起答的

1. 一大串数在 `edit` 里怎么写：整个 `edit` 放开成 `Arg`，还是大块的数单列一个参数、`edit` 照旧是 JSON。哪几种类型化数组（现在三种，没有 `Float32Array`、`Uint16Array`；coverage 本来是 15 位整数）。
2. 每一段谁查、谁抄。现在四处各走一遍。照「无知」「瑞士奶酪，但不应该每一层都检查」，哪一层承重。类型化数组冻不住，递过去之后谁许改、谁许留着。
3. 历史里要不要留这些数：留、留但算进额度、还是这类命令的参数不进历史。牵到「重新打开上一步」和退回记号之后重跑的不变量（`gestures.ts` 文件头）。
4. **给显卡版留位置**：第 83 刀可能把「吃多少」整个搬到显卡上算，那时过这个口的是显卡上的一张图，既不是 JSON 也不是一串数，也没法重跑、没法进历史。现在定的样子别把这条路堵死；值不值得先定成「过口的是一份有主人的东西，JSON 只描述它」由这一刀答。老程序的做法：薄层全程在显卡上（第 7 刀结论页、流程图里有）。
5. 脚本、MCP 还要不要能直接用 JSON 数组叫 `edit_blob`（现在能）。
6. 版本：改的是 `document.asset` 模块（2.1.0）的参数。参数放宽、收窄各算哪一级，照 `api-out-the-door.mts` 和家族规矩；升 major 要 user 批。开元婴的口、改 schema 也要 user 批。

## 七、验收怎么算

- 画出来逐字节不变。现成的测试：`test/paint-11-paint-system`、`paint-16-remap`、`paint-23-stroke-gesture`（续成一笔、退回记号、撤销重做逐字节比）、`paint-28-across`、`paint-32-layers`；叫 `paint.fill` 的测试用 grep 找。
- 同一种量法下 ②–⑦ 不再逐个数地查和抄。
- 大局图、`ai-docs/20261026-pipelines.md` 的 `paint.stroke` 一节、`painting.ts` 文件头的词跟着改。

## 八、做完之后 = 第 83 刀

回到 Opus 的会话做三样，先后到时候和 user 定：
1. 尾巴少重算：没定型的那一截每帧画上去、下一帧退掉重画。
2. 每个 texel 的空间位置存下来（多一样派生数据，要 user 批）。
3. 「哪些 texel、各吃多少」搬到显卡上，要用到第 2 样。

【推测，没核过】显卡那一半可能还有一处：一笔碰到的 chart 在画布上是散开的，画的包装把它们并成一个外接矩形（`painting.ts` 的 `unionRect`）去传、去合成，可能接近整张画布。第 83 刀先在 iPad 上量。

**和第 58 刀的关系**：三维收画画内核 v0.15.0 那一刀 2026-12-15 已经合进本地 main（`7c457dc6`，写这一页时还没推开发版），它也动了 `src/paint-blob/painting.ts`；上面二到五节读的是它之前的代码，函数名核过都还在。
