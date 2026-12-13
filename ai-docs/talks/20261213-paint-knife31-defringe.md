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
