# 绘制第 31 刀：防白边（defringe / dilation）、margin、透明

> created 20261213 by Claude Opus 5.5 · as-of v0.23.95 / 2026-12-13

## 第一轮（2026-12-13）

AI 列了五件要定的：margin 默认几格；chart 外面连 alpha 一起填；放进画画内核要批；ORA 合成图填不填；规矩的字句和放处。

user 的回话（原话）：
- 「Substance Painter 默认把 chart 外的空地全部填满（dilation 填到底） 我想要这个，只要不伤性能，做彻底。为什么你倾向于小的？以及压缩的时候这个应该不伤体重，应该只是低频率复读」
- 「只补 RGB、alpha 留 0 我说的是这个意思」
- 「嗯，或者alpha也dilation，话说dilation和defringe到底有什么区别？」
- 「然后透明当然是可以擦出来的。这么说的话一开始的白底是怎么实现的？然后还有就是不小心橡皮蹭了一下，然后进transparency，还要排序，很贵。我大部分gamedev的时候都是用alpha cutout的，但是据说cutout可能也比不discard贵？就是这个开关放哪里。因为我一开始是想让不懂图形学的用户尽量的不用管细节。但是确实默认橡皮会擦出一个洞确实不对。所以也许默认还是opaque，但是这种时候存的到底是不是带alpha的，这个是weebpaint欠的设计债务」
- 「放在画画内核里，需要 user 批 下一轮我换成fable审查一下。」
- 「ORA 里合成好的那张预览图填不填 填。combined.png当然填，thumb也可以顺手填一下，如果不太伤大小的话，thumb还是体重敏感的，但是我倾向于填」
- 「「透明的地方要填 RGB」这条规矩的字句和放在哪一页 重新想一下，我说的只是defringe/dilation，你的那个问题想多了，但是这个问题确实值得讨论」

定了的：
- 空地全部填满（dilation 填到底）。
- 只补 RGB、alpha 留 0 → 一次 defringe 同时盖住 chart 外面和 chart 里没画到的格，不读「每一格归谁」；上一轮「蒙版 + RGB / RGBA 两种」的合并函数不要了。
- combined.png 填；缩略图倾向于填。
- 画画内核那一处：下一轮 Fable 审。

AI 的说法（对话里，没拍）：
- margin 和填满是两件事：margin 管开到第几级 mipmap 邻居 chart 才混进来；代价在 atlas 面积（显卡内存），不在文件。
- 做法：一笔当中只重填改到的矩形外扩一圈，落定时整张 Jump Flooding 一次。
- 只补 RGB 的残留：开了平滑取样 / mipmap 后 UV 缝上 alpha 被平均，画到 chart 边上淡出、露出 face 的颜色；现在逐格取样看不到。
- 三维现在没有白底：shader `mix(面的颜色, 画.rgb, 画.a)`（render3.ts:240），橡皮擦回 face 的颜色，不打洞、不排序、不 discard。
- 表面打不打洞是材质的 alphaMode（OPAQUE / MASK / BLEND，glTF 放在材质上），默认 OPAQUE；cutout 在 tile-based 显卡上比 OPAQUE 贵、一般比 BLEND 便宜。
- 导出模型时要把 face 的颜色垫进贴图（第三方 OPAQUE 无视 alpha，否则没画到的地方显示 defringe 的颜色）——记到导出那一刀。
- 规矩重拟：「出门给别人取样的图（合成好的、导出的、交给显卡的），alpha 为 0 的 texel 的 RGB 用最近的不透明颜色填满（defringe / dilation）；项目文件里人画的图层不填。」

没定：margin 默认 2 还是 4；规矩放家族根还是只放三维；WeebPaint 白底和合成图存不存 alpha 没查。

## 第二轮（2026-12-13）

user 的回话（原话）：
- 「margin 2. 我抠。但是这个是auto pack可以调的。以后我们优化pack算法轮（记账wishlist）的时候做」
- （UV 缝上 alpha 被平均、画到 chart 边上淡出）「这个当然要修，记账」
- （三维没有白底，shader `mix(面的颜色, 画.rgb, 画.a)`）「这个不是要整改吗……我们现在的定义应该不是这个」
- （开关放在材质上，默认 OPAQUE）「材质而不是图吗……先tentative，材质纪元再好好看。我们现在先默认alpha cutout?这个最universal，到时候我想认真做小红帽/宝可梦的时候确实是需要alpha cutout的，但是不需要transparent」
- 「先记一下，我马上换fable」

定了的：
- margin 默认 2（`DEFAULT_PACK_MARGIN` 1 → 2，第 31 刀施工时改）；优化 pack 算法那一轮 = 愿望单第 18 件。
- 默认 alpha cutout（tentative）；不做 transparent（BLEND）。

记账、没定的（交给 Fable）：
- **UV 缝上 alpha 被平均、画在 chart 边上淡出露出 face 颜色**：要修（user：「当然要修」）。只补 RGB 的 defringe 修不了这一条；怎么修（chart 外面的 alpha 也 dilation、还是别的）没定。
- **「画盖在 face 颜色上」（render3.ts:240 的 mix）不是现在的定义，要整改**。现在的定义是什么，这一轮没去查数据契约（`ai-docs/20261209-paint-data-contract.md`），Fable 对一下。和「默认 alpha cutout」连着：cutout 下擦掉的地方是洞，不是 face 颜色。
- 透明的开关放材质还是放图：tentative，材质纪元再定。
- 规矩放家族根还是只放三维：没回。

## 第三轮（2026-12-13，Claude Fable 5.2 审）

user：「fable来审一下，深模块窄接口，单一职责无知，简单问题无需过度复杂，weebpaint不在乎3d」

审的结论（对话里）：
- 字节上的填色内核里现成（`defringeAlphaZero`，BFS 填到整张满 = dilation 填到底）；出门的图都是字节 → 画画内核不加东西，内核那一处不批。
- 显卡上那一份不填：shader 取 texel 的正中（render3.ts:240），填了画面不变；那张贴图归内核、不留第二份。平滑取样、mipmap 开的那一刀由渲染引擎照预乘的颜色取样；UV 缝上 alpha 淡出同一刀修。
- 「alpha 是什么意思」数据契约没写过（只有 `STRAIGHT`；「画盖在面的颜色上」是第 4 刀施工时写的）→ 单立一刀，三处要定：face 第一次拿到位置时填什么、橡皮擦出什么、开关放材质还是图。cutout 的定义和 glTF 的 MASK 对得上，导出不用垫面的颜色。
- 第 31 刀剩：margin 2；ORA 的 combined.png 和缩略图过现成的 defringe（画画仓的活，投便条）；规矩进家族根。

user：「好，拆刀，然后我待会切成opus来实现。opus做实现够了对吧」

定了的：照审的结论拆——第 31 刀缩小、新立第 32 刀（先设计讨论）、平滑取样记账（工单第五节第 14 条）。规矩放家族根 user 没单独回，随「拆刀」当作同意、写进第 31 刀。第 31 刀 Opus 实现；第 32 刀先和 user 谈。

## 第四轮（2026-12-13，Claude Opus 5.5 施工中查出来的）

- 施工时查出：三维存进 ORA 的合成图一直是空的（包装没交 `mergedBytes`，内核静默写透明占位）。
- user：「不批，统一用三维的机制」（不加 `defringeAlphaZero` 到白名单）→「等等，空的是什么意思。我的意图是defringe只有一个人负责。」→「三维存画时应该交，但是为什么要defringe」→「我是说我没有给你开这个后处理的时候，为什么它的图是空的？……然后还有就是说，为什么是三维仓要递过去，而不是画画仓自己合成？」
- AI 答：编码器自己不合成（合成要显卡），没交就静默写透明图；画画自己有「先合成再编码」的入口 `WeebPaintBackend.encodeOra`，三维的包装接错了一层。
- user：「你把这里的所有没解决的待办的问题都统一加到这个刀表里面，然后我到时候会让 Fable 排下序，然后重新好好的想一下你一下3维和2维2个仓的关系和职责划分。这个有点乱，我是想开一个新的session重新理一下。」
- 落账 = 绘制工单第 33–36 刀（没排序）。
