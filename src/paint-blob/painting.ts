// src/paint-blob/painting.ts —— 画的底座（系统的底座之一；以前叫画的包装）：一张画 = 一个 blob，这个文件是它的唯一写手（大刀第二刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 新线里唯一 import 画画内核的文件（统筹批过的跨世界 import）；出去的 import 只指向 src/document-model/undo/index.ts 和 src/paint/kernel/（守卫在户口名单里）。
//   用内核的哪几个口 = test/paint-kernel-surface.test.ts 里新的线的那张表（绘制工单第 11 刀起两张表：老目录一张冻住，新的线一张）。
//
// 怎么接内核：
//   · 一张画只拿画画的一个装配根 WeebPaintBackend（绘制返工工单第 19 刀，2026-12-17，Claude Opus 5.5；user 12-17：「画的底座一张画只拿一个装配根 必须」）：_build 里照画的数据建一个、_teardown 里放掉。
//       真相（PaintingWorkpiece，树模式）和 PaintingView 都从它那里读，这个文件不自己建。图层数的上限、画布一边的上限建的时候递给它。
//       图层和背景的改法叫装配根的方法（第 18 刀，2026-12-17，Claude Opus 5.5；转手的口 = _ask）：能不能做、做完什么样都是画画的规矩，这里只查参数、转手。
//       画布换大小、调色同样叫它（第 20 刀，2026-12-17，Claude Opus 5.5）。搬 texel 叫插件 warpByRegions，递的是装配根（第 16 刀，2026-12-17，Claude Opus 5.5）。这个文件里没有直接写画画真相的地方了（守卫 test/painting-token-guard.test.ts）。
//       存和开同样叫它（第 24 刀，2026-12-17，Claude Opus 5.5）：从字节开 = open（只收 ORA；ORA 的主版本比这一版的画画新 = 它拒开），拷出一份 = frozen()，编成 ORA = encodeFrozen()；这个文件不碰编解码。
//       拷出一份不拷像素，是拿住这一刻的图块（第 25 刀，2026-12-17，Claude Opus 5.5）：拿着的人用完要 release()。抄一份画 = 两份共用同一批图块，谁先改谁那一块才另开。
//       没动过的图层存的时候用上次编好的 PNG（装配根留着）；合成图每次编的那一下现合成，编完就放。
//       合成、落层同样叫它（第 21 刀，2026-12-17，Claude Opus 5.5）：一张画在显卡上只有一套图块，住装配根里；这个文件不建画板、不装档口。显卡接口写成函数递给它，第一次要用时才问。
//       另拿画画的几样零件（搬 texel、子步、图块池的接线口、算法和常数；工单三十五节）。新的能力先看装配根上有没有，不在这里再接零件。
//   · 步的去处 = 内核的 HostedSubsteps（绘制返工工单第 8 刀，2026-12-16，Claude Opus 5.5）；步的账是装配根建的那一份，HostedSubsteps 认它。元婴那份合同里和撤销有关的八个口
//       （立记号、回到记号、落定、对调、多大、不要了、变了什么）由它答，这个文件只转手。一步里封过哪几步、记号立在哪、两个位置之间走过什么，这里都不记。
//       元婴说的记号 = 它说的子步。落定时一步里的小份并成一份：同一个图块只留最早的那一块。内核自己的 History 不用。
//   · 写令牌全由装配根自己开、自己关：改法都走 _ask（叫装配根的方法，或者叫插件、递装配根），出来之前看一眼令牌关了没有；这个文件不开令牌、拿不到令牌（绘制返工工单第 30 刀，2026-12-17，Claude Opus 5.5：
//       自己开令牌的那个写的口 write 产品里没人叫，删了）。所以立记号、落定的时候画画的令牌一定是关着的；一条命令跑完令牌还开着 = 抛。守卫 test/painting-token-guard.test.ts。
//   · 后门：内核的写门只在 _ask 里面、装载（摊开 / 放掉）的那一下放行；别人直接 kernel.begin() = 内核抛 WriteRefusedError。
//   · 对撤销库说的「写在哪一块」「变了的是哪几块」只有一块 "picture"（三维不写画画的选区，所以不分「只动了选区」；第 30 刀之前分两块）。
// 字节：手上留两份 = 打开（或折回）时那份 + 最近编的那份，各记着是哪个位置的（撤销回到打开时的位置 = 原来那个对象，不再编）。只比位置：中间只动过选区也算换了位置、重编一次（三维现在不写画画的选区）。
//
// 绘制工单第 11 刀（edited 2026-12-10 by Claude Fable 5.2；接口提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第六节，user 12-09 批）：
//   · 这种 blob 怎么新建、怎么改里面，词是它自己的（元婴的 document.asset.create_blob / editBlob 原样转手，不看）：
//       新建的 spec = { width, height, background? }（宽高 = 格，正整数）：一张空白的画，一个图层，已经摊开。
//         background = { color: "#rrggbb", visible }（绘制工单第 61 刀）= 这张画的背景的初值；不给 = 没有背景（不显示、没有颜色；和这之前存的画一样）。
//       改里面的 edit：
//         { op: "resize", width, height } —— 画布换大小，左上角不动：长大 = 多出来的是空白；裁小 = 右边、下面裁掉的 texel 丢掉（绘制工单第 29 刀，2026-12-13 Claude Opus 5.5：
//             重排压紧之后画布裁到占着的范围；原来只许往大长）。和现在一样大 = 什么都不做。
//             落法 = 装配根的 crop（选区、透视辅助线它一起裁；三维的画里现在没有这两样）。
//       大块的数不在 edit 里（绘制工单第 82 刀，2026-12-15，Claude Fable 5.2；user 12-15 定）：edit 是纯 JSON，只写小的、结构化的那一半；大块的数走那条命令并行的 buffers
//         （名字 → 类型化数组），下面每种改法写明它要哪几个名字、各是哪一种。只收类型化数组，种类要对；多出来的名字、少了的名字、长度对不上 = 抛。
//         buffers 只读、只在这一次调用里用：这个文件不写它们、不留着它们的引用（要留的抄一份）。没写要 buffers 的改法 = buffers 得是空的。
//         往画上交一批 texel = 交一张图（或者几个矩形的图），不交带坐标的、一个 texel 一行的表（user 2026-12-17；绘制返工工单 34.15、34.17）。
//         每个名字是哪一种（一张图、每个区一行）登记在 PAINTING_BUFFERS；没有「每个 texel 一行」这一种，守卫 = test/painting-buffers-guard.test.ts。交来的超过 1 MB = 往 PaintingOpts.note 记一句。
//         { op: "land_pseudo_layer", layer } —— 把这个图层的伪图层那一格现在的图落进图层（绘制返工工单第 2 刀；下面「伪图层」），落完那一格是空的。一次 = 内核封的一步。
//             layer = layers() 交的 id。那一格是空的 = 抛。图整个在画布外面 = 只清空，什么也没记。
//         { op: "warp", filter, to, readable, from? } + buffers { to: 区号图, kind: Uint8Array, read: Int32Array, by: Float64Array, readable: 区号图 }（区号图 = Uint8Array / Uint16Array / Int32Array）—— 照区号图搬 texel
//             （绘制返工工单第 16 刀，2026-12-17 Claude Opus 5.5；叫画画的 warpByRegions，规矩在它的文件头；替掉一个 texel 一行的表）：
//             to = 目的的区号图：edit.to 是几个矩形 { x, y, w, h, offset, stride }（互相不叠、不伸出画布），buffers.to 是它们指着的那张整数的图；区号 < 0 = 不动。
//             每个区号一行：kind = PAINTING_WARP_KIND 里的数（不动、清空、整格平移、仿射），read = 仿射读源的哪个区号（−1 = 画布里都可读），by = 六个数（平移 dx, dy；仿射 a … f）。
//             readable = 源的区号图，样子同 to；没有要重采样的区 = 空的（矩形一个没有、数组长度 0）。filter = PAINTING_WARP_FILTERS 里的词，只有仿射用。
//             画的每个图层各做一遍，读的都是做之前的样子；一次 = 内核封的一步。
//             from = { read, layers } = 从另一份画搬进来（绘制工单第 28 刀，2026-12-13 Claude Fable 5.2）：read = 源是那条命令的 read 点名的第几样（document.asset.edit_blob 的 read；元婴递来的内容对象，这里认它是不是一份摊开着的画）；
//             layers = 图层的配对表，一行 { from: 源的图层 id, to: 这份画的图层 id }，都是现成的图层（要新建的由叫的人先用 layer_add、group_add 建好；层次控件工单第 5 刀，2026-12-17，Claude Opus 5.5，这之前 warp 自己能在最上面新建）。
//             图层 id = layers() 交的那个 id。照什么规矩配不归这里（绘制系统的 layer-pairing.ts）。readable 照源那份画的画布。只写配对表里列的目的图层；新值换掉原来的（不是叠上去）。
//             源那份画只读：不开它的令牌、不写它；这次调用之后这份画不留着它的任何引用。
//         { op: "fill", layer, color, to } + buffers { to: Int32Array, regions: Int32Array } —— 照区号图填色（绘制返工工单第 26 刀，2026-12-17 Claude Opus 5.5；叫画画的 fillByRegions，规矩在它的文件头）：
//             to = 区号图，样子同 warp 的 to；regions = 点名的几个区号。区号在里面的 texel 在这个图层上填成 color（"#rrggbb"，不透明），color = null = 清成空白；别的 texel 一个字节不动。
//             锁着不透明度的图层：填色只换颜色、不写空白的 texel；清空不看锁。一次 = 内核封的一步；什么都没变 = 什么也没记。
//             交回 { texels, changed }：点了名的区一共有几个 texel、有没有像素真的变了。不经伪图层，不用显卡。
//         图层的四种改法（绘制工单第 32 刀，2026-12-14 Claude Fable 5.2；叫装配根的方法，内核封几步都行，落定时并成一份；图层 = 树上的一叶，id = layers() 交的那个）：
//         { op: "layer_add", name, above? | into? } —— 新建一个空的图层：above = 排在哪个图层（或者图层组）的正上面、和它同一级；into = 放进哪个图层组、排在组里最上面；都不给 = 整张画的最上面。交回 { layer: 新图层的 id }。
//             内核有图层数的上限（64，只数图层、不数组）；到了 = 抛。
//             带 rect = { x, y, w, h } + buffers { pixels: Uint8ClampedArray | Uint8Array } = 新图层的像素照给的（解好码的位图，矩形里逐行的 RGBA；矩形外空白；
//             矩形整个在画布里、w、h 至少 1，长度 = 4 × w × h，不对 = 抛，不替人裁）。叫画画的 layerAddWithPixels（三维导入工单第一期第 1 刀，2026-12-18 Claude Opus 5.5）。group_add 不收。
//         { op: "layer_remove", layer } —— 删一个图层；最后一个图层不许删 = 抛。给的是图层组 = 连里面的一起删，一个图层都不剩 = 画画那边补一个空的。
//         { op: "layer_set", layer, name?, visible?, opacity?, mode?, clipping_mask?, lock_alpha? } —— 改名、看不看得见、不透明度（0–1）、混合模式（BLEND_MODES 里的一个词）、剪贴蒙版、锁定不透明度（后两样绘制工单第 90 刀；意思归内核：剪到哪一层 = render-plan.ts 的 resolveBases，锁着时落层不改 alpha、橡皮不受它管）：给了哪一样改哪一样；和现在一样的不写。一样都没给 = 抛。
//             图层组也收（层次控件工单第 5 刀）：混合模式多一个 "pass-through"（穿透），没有锁定不透明度（给了 = 抛）。
//         { op: "layer_reference", layer } —— 哪个图层是参考层（一张画至多一个；漫延照它判颜色，见 flood）；null = 没有。规矩是画画的，叫装配根的 setReferenceLayer；进文件、进撤销。（绘制工单第 94 刀，2026-12-17，Claude Opus 5.5）
//         { op: "layer_move", layer, to, into? } —— 换先后：to = 放好之后在那一级里从下往上第几个（0 = 最底下）；into 不给 = 它自己那一级，图层组的 id = 放进那个组，null = 最外面一级。已经在那里 = 什么都不做。组放不进自己里面 = 抛。
//         图层组（层次控件工单第 5 刀，2026-12-17，Claude Opus 5.5；规矩全是画画的，叫装配根的方法）：layer_set、layer_move、layer_duplicate、layer_remove 的 layer 可以是图层组的 id（tree() 交的）。
//         { op: "group_add", name, above? | into? } —— 新建一个空的图层组，排在哪同 layer_add。交回 { layer: 组的 id }。
//         { op: "group_ungroup", group } —— 解组：里面的提到组原来的位置，组没了。
//         { op: "group_merge", group } —— 把组合成一层：原地换成一个图层，名字和设置照组的，看上去不变。交回 { layer: 新图层的 id }。要显卡接口。
//         { op: "group_move_in", layer, group } / { op: "group_move_out", layer } —— 移入组、移出组：落在组里（外）的哪一头由画画定，保持原来的上下。
//         { op: "background_set", color?, visible? } —— 改这张画的背景（绘制工单第 61 刀；下面「画的背景」）：color = "#rrggbb"，visible = 眼睛；给了哪一样改哪一样，
//             和现在一样的不写。一样都没给 = 抛。
//         图层的合并、复制、清空（绘制工单第 88 刀，2026-12-17 Claude Opus 5.5；同一天绘制返工工单第 18 刀起都叫装配根的方法，能不能合、合完什么样 = 画画的规矩）：
//         { op: "layer_duplicate", layer } —— 抄一份，插在原来那个的正上面，设置、名字照抄。交回 { layer: 新图层的 id }。到了图层数的上限 = 抛。
//         { op: "layer_clear", layer } —— 这个图层的 texel 全清成空白，图层和设置留着。本来就是空白 = 什么都不做。
//         { op: "layer_merge_down", layer } —— 合进正下方那个图层：留下的是下面那个（id、名字、看不看得见都是它的），不透明度变成 1、混合模式变成正常；
//             两层原来的不透明度、上面那层的混合模式算进像素；背景不合进去。藏着的也照看得见的合。交回 { layer: 留下的那个的 id }。合不了（mergeDownRefusal 不是 null）= 抛。
//         { op: "layer_merge_all", name } —— 看得见的合成一张、放进一个新的图层，排在最上面（不透明度 1、正常）；原来的图层和组都留着，藏起来。背景不合进去。
//             画画软件界面上叫「合并全部为新层」；合成由这里做（画画那边写在它的界面那一层，欠账表有一行）。交回 { layer: 新图层的 id }。到了图层数的上限 = 抛。
//         两种合并都要画画内核的显卡接口（和屏幕上同一套混合的算式）；没有 = 抛。
//         { op: "filter", layer, filter, params } —— 调一个图层的颜色（绘制工单第 63 刀，2026-12-15 Claude Opus 5.5；算法 = 画画内核的 backend/filters，和画画软件的调色同一份）：
//             filter = 内核滤镜的 id，只收内核自己声明了 perPixel 的（一个 texel 的新值只看它自己的旧值，所以能一个图块一个图块地算，手上不拿整张画布）；怎么算、怎么落 = 装配根的滤镜档口（绘制返工工单第 20 刀）；
//             params = 那个滤镜自己的参数（内核的键名），没写的 = 内核的缺省；多出来的键、类型不对 = 抛。参数只有几个数、几个点，所以不要 buffers。
//             曲线、色带这两种参数是一个对象（第 76 刀），里面的样子由绘制系统的命令查：内核碰到读不懂的会当成不变，这里不重查一遍。
//             空白的 texel（alpha 0）一个字节不动（画画的规矩，在档口里）。交回 { changed: 有没有变 }；一个都没变 = 什么也没记。空白的图层 = 抛。
//             留下来的东西 = 变了的图块的旧样子（最多这一层有的图块，不比画布大）。
//         { op: "layer_split", layer, parts: [{ color: "#rrggbb", name }, …] } —— 把一个图层按颜色拆成几个（绘制工单第 64 刀，2026-12-15 Claude Opus 5.5）：
//             原来的那个图层没有了，原地换成几个新的图层（parts 的先后 = 从下往上），看不看得见、不透明度、混合模式照抄原来的。每个不是空白的 texel 整个（RGBA 一个字节不改）
//             归颜色最近的那一个 part（内核的 partitionByNearest：直接比 sRGB 的三个数），所以几层合起来和原来那一层逐字节一样。没有 texel 归它的 part 不建图层。
//             不到两个 part 有 texel = 没有可拆的：什么也没写，交回空的一串。交回 { layers: [{ part: 第几个, layer: 新图层的 id, texels }] }（从下往上）。
//             拆了之后超过图层数的上限 = 抛。一个图块一个图块地分，手上只留有 texel 的那几块。
//             拆成哪几种颜色归叫的人定；想要一个建议 = 读法 layerColors(图层, 几种)（内核的 clusterColors）。
//       都要画摊开着；样子不对、画还收着 = 抛（那条命令被拒，文档不变）。
//   · 伪图层（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀，2026-12-16，Claude Opus 5.5；词 user 12-16 批）：一个图层一格，格里是这一刻盖在它上面的一张图。
//       pseudoLayer(图层) 交那一格的把手（show、clear），不过元婴；格和包显卡的事都在 ./pseudo-layer.ts，这里只做两件要叫装配根的：合成时照每一格盖（_covers → compositeFrame），land_pseudo_layer 落层（layerLand）；怎么叠是画画的规矩，两处同一种。
//       它不是真相：changes()、记号、落定都不看它；存、抄一份只含图层里的。别的改法照常读写图层，不管上面盖着什么。
//       一笔是什么、盖着的图怎么算出来 = 绘制系统的 src/systems/paint/base/open-stroke.ts，这个文件不知道。
//   · 落层和合成要画画内核的显卡接口：建的时候照口递进来（PaintingOpts.graphics；浏览器里的那一个 = ./painting-graphics.ts，Node 里 = 内核自带的软件的那一个）。这个文件不碰浏览器的全局。
//       没递 = 落不了层（抛）、交不出合成好的图（picture() = null）。
//   · picture() = 装配根合成的那一份（compositeFrame）。合成好的像素在手上留一份，只重读变了的那一块；
//       pictureChangedSince(serial) 答「从那一份到现在画面上变了的矩形」（给显示：只重传改到的那一块）。撤销、重做、画布长大 = 整张。
//   · 和渲染引擎共用一块显卡画面（绘制工单第 14 刀，2026-12-10，Claude Fable 5.2）：递进来的显卡接口带着 textureOf = 它建在别人的显卡画面上。
//       pictureOnGraphics() 交合成好的那张图在那块画面上的贴图：只合成，不读回，手上不留字节。没带 textureOf（Node 里软件的那一个）= null，照旧用 picture()。
//       合成和读回分开记：合成好的那一份的号（serial）两个口共用；字节那一份只在有人叫 picture() 时才重读。
//   · 存成 ORA 时 mergedimage.png（和从它缩的缩略图）= 编的那一刻合成好的整张，和没有盖着伪图层时的 picture() 逐字节一样（绘制工单第 37 刀，2026-12-14，Claude Opus 5.5）：摊开着存、折回、抄一份三处
//       都走 _encode：图层的数据和合成图是同一刻的。抄来的、还没摊开过就要字节的那一份手上没有装配根 = 照拿着的图块合成（_mergedOf）。不 defringe（内核的编码器写之前自己填）；没有显卡接口 = 明写占位那一项、说一句（第 58 刀）。
//       显卡画面丢了又恢复：内核的显卡接口广播（onInvalidated），这里把合成好的那一份记成整张要重合成；内核自己从内存里的图块重建。
//   · 图层栈里可以有这一版的画画内核读不了的节点（绘制工单第 58 刀，2026-12-15，Claude Fable 5.2；内核 v0.15.0 的 ORA 4）：别的程序、更新的版本写的图层和元素。
//       「哪些节点是图层」只问内核的 PaintingView（_viewNow / _readable）：layers()、合成、落层都只走读得了的；这个文件不自己走内核的图层树。
//       读不了的节点 = unreadableNodes()（只读：GUID、元素名、名字、原因、排在它下面的图层有几个）；不能画、不能改，存的时候内核原样写回。
//       给外面看的同级位置（siblingCount、layer_move 的 to）只数读得了的图层和组；换成内核的位置（整个图层栈，连读不了的节点在内）只在 _placeOf。
//       往这个文件加一处要走图层的地方 = 从 _readable() 走。
//   · 画的背景（绘制工单第 61 刀，2026-12-15，Claude Fable 5.2；内核 v0.15.0 的 PaintingBackground；user 12-15：「以画为准，单一真相，三维不写额外的逻辑，就是画给你的是什么就是什么」）：
//       一张画 = 一个不是像素的背景（一个颜色、一个眼睛）+ 图层。背景住内核（进文件、进撤销），这个文件只转手：读 = background()，改 = background_set。
//       合成时垫不垫由装配根定：眼睛开着而且有颜色 = 最底下垫这个颜色，picture() 交出去的整张不透明；不然 = 保留 alpha（没画的地方 alpha 是 0）。
//       这个文件不另传底色。拿到合成好的图的人怎么读 alpha（三维的显示：alpha 不到一半 = 洞）不归这里。
//   · 这个文件是新的线里碰画画内核的唯一一处，所以「一笔的手感」（内核的 StrokeCore、resolveBrush、resolveSmooth；绘制工单第 23 刀）也从这里交出去：
//       文件末尾的 openKernelStrokeFeel。它和一张画没有关系（不认识图层、blob、撤销），只是经这里过手；绘制系统把它换成 paint.stroke 的笔尖（src/systems/paint/stroke-feel.ts）。

import type { WorkpieceBlob, BlobInside, BlobHost, BlobKind, WritePass, Numbers } from "../document-model/undo/index.ts";
import { WeebPaintBackend } from "../paint/kernel/src/backend/weebpaint-backend.ts";
import type { PaintingWorkpiece, PaintingData } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { HostedSubsteps } from "../paint/kernel/src/backend/plugins/hosted-substeps.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import type { PaintingView } from "../paint/kernel/src/backend/workpiece/painting-view.ts";
import type { Gl2Port, ExternalTexture } from "../paint/kernel/src/common/gl2-port.ts";
import { BrowserGl2Port } from "../paint/kernel/src/shell/browser-gl2-port.ts";
import { StrokeCore } from "../paint/kernel/src/backend/stroke-core.ts";
import { resolveBrush } from "../paint/kernel/src/common/resolved-brush.ts";
import { resolveSmooth } from "../paint/kernel/src/common/smooth-defaults.ts";
import { fillByRegions } from "../paint/kernel/src/backend/plugins/fill-by-regions.ts";
import { floodAcrossPieces, FLOOD_MAX_EXPAND, FLOOD_MAX_GAP, type FloodPieces } from "../paint/kernel/src/backend/plugins/flood-across-pieces.ts";
import { warpByRegions, REGION_WARP_FILTERS, REGION_WARP_KIND, type RegionWarpFilter, type RegionWarpLayer } from "../paint/kernel/src/backend/plugins/warp-by-regions.ts";
import type { RegionRect } from "../paint/kernel/src/common/region-map.ts";
import { getFilterKernel } from "../paint/kernel/src/backend/filters/index.ts";
import { BLEND_MODES } from "../paint/kernel/src/common/blend-modes.ts";
import { clusterColors, partitionByNearest } from "../paint/kernel/src/backend/algorithms/color-cluster.ts";
import { defringeAlphaZero } from "../paint/kernel/src/backend/algorithms/defringe.ts";
import { STAMP_FALLOFF_GLSL } from "../paint/kernel/src/backend/gl/stamp-falloff.ts";
import { openHostTilePool } from "../paint/kernel/src/backend/plugins/host-tile-pool.ts";
import { PseudoLayers, onCanvas, unionRect, type PseudoLayer, type WrappedPseudoLayer } from "./pseudo-layer.ts";

/** 在别人的显卡画面上建画画内核的显卡接口（绘制工单第 14 刀：和渲染引擎共用一块画面）。gl 由叫的人给（app 壳从渲染引擎拿：这个文件不碰浏览器的全局）；
 *  新的线里别的文件不 import 内核，所以经这里拿。交回的接口的 wrapExternal 收的是这块画面上的贴图（{ gl: WebGLTexture, w, h, prec: "u8" }）。
 *  textureOf = 内核合成好的一张图背后的贴图对象（宿主直接拿它取样，不读回）。内核每次碰显卡之前自己把依赖的状态设好；宿主那边自己作废它记着的状态。 */
export function sharedPaintingPort(gl: WebGL2RenderingContext): { readonly port: Gl2Port; readonly textureOf: (composited: Composited) => unknown } {
  const port = BrowserGl2Port.fromContext(gl);
  return { port, textureOf: (composited) => port.glTextureOf(composited) };
}
/** 笔尖边缘的曲线的 GLSL（和画画软件的笔同一条，全仓一份）：在显卡上算笔迹缓冲的那一份（src/systems/paint/base/stroke-coverage-graphics.ts）用。 */
export { STAMP_FALLOFF_GLSL };
/** 全部的画在内存里的图块（图层现在的、撤销记录里旧的；画画内核的一个图块池，整页一份）。raw = 没压的，compressed = 压着的，字节。 */
export interface PaintingTiles {
  /** 照建出来的先后压没压的，最多做 budgetMs 毫秒；"more" = 还有没压的。压着的要读时内核自己解开，像素逐字节不变。 */
  compactOldest(budgetMs: number): "done" | "more";
  stats(): { readonly count: number; readonly raw: number; readonly compressed: number };
}
/** 没压的图块最多占多少字节：超了，内核在新建图块的那一下当场压最老的。老程序同一个数（贴图主线 0-3a）。 */
const RAW_TILES_MAX = 128 * 1024 * 1024;
/** 给图块池装上压缩（绘制返工工单第 5 刀；画画软件同一个编码器）。开机叫一次；什么时候压归 app 壳（src/app/painting-tile-compaction.ts）。
 *  没叫过 = 一块都不压、也没有上限。warn = 内核发现一块图块没人还（漏了）时往哪说。 */
export function openPaintingTiles(warn: (msg: string) => void): PaintingTiles {
  return openHostTilePool({ rawQuotaBytes: RAW_TILES_MAX, onLeak: (info) => warn(`painting tiles: ${info}`) });
}
/** 内核合成好的一张图（显卡接口上的一个帧缓冲；只在这个文件和显卡接口之间过手）。 */
type Composited = Parameters<Gl2Port["readPixels"]>[0];

/** 一个图层给外面看的几样（layers()）。id 只在这一份画里有意思；guid = 图层存进文件的身份（画画内核发的，撤销、重做、换先后、存了再开都不变；抄一份出来的是新的）。clippingMask = 剪贴蒙版；lockAlpha = 锁定不透明度。 */
export interface PaintingLayer { readonly id: number; readonly guid: string; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean; readonly lockAlpha: boolean }
/** 一个图层能用的混合模式，照画画软件的先后；名字 = 画画内核的（W3C Compositing and Blending 的词，存进 ORA 的也是它）。"source-over" = 正常。 */
export const PAINTING_BLEND_MODES: readonly string[] = BLEND_MODES;
/** 搬 texel 的几种取样（warp 的 filter；词和算式都是画画的 warpByRegions）：最近邻、双线性、双三次、预滤波 B 样条。 */
export const PAINTING_WARP_FILTERS = REGION_WARP_FILTERS;
/** 搬 texel 时一个区怎么办（warp 的 buffers.kind 里的数）：不动、清空、整格平移、仿射。 */
export const PAINTING_WARP_KIND = REGION_WARP_KIND;
/** warp 的 to、readable 里的一个矩形。 */
export type PaintingRegionRect = RegionRect;
/** 一张区号图收哪几种整数（绘制返工工单第 22 刀起；以前只收 32 位）。前两种没有负数，「不属于任何区」= 一个没人点名的号。 */
const REGION_IDS = [Uint8Array, Uint16Array, Int32Array] as const;
export type PaintingRegionIds = InstanceType<(typeof REGION_IDS)[number]>;
const isWarpFilter = (v: unknown): v is RegionWarpFilter => (PAINTING_WARP_FILTERS as readonly unknown[]).includes(v);
const SAYS_WARP_FILTER = `painting: warp.filter is one of ${PAINTING_WARP_FILTERS.join(", ")}`;
/** 一个图层为什么不能向下合并（mergeDownRefusal；规矩是画画的，这里只换成三维的词）：bottom = 它下面没有图层；belowNotLayer = 正下方是图层组、或者这一版读不了的节点；
 *  belowClipped = 下面那个开着剪贴蒙版、这个没开；blank = 这个图层是空白的。 */
export type MergeDownRefusal = "bottom" | "belowNotLayer" | "belowClipped" | "blank";
const MERGE_DOWN_WORDS: Readonly<Record<NonNullable<ReturnType<WeebPaintBackend["layerMergeDownRefusal"]>>, MergeDownRefusal>> = { bottom: "bottom", "merge-into-group": "belowNotLayer", "clipping-under": "belowClipped", "empty-active": "blank" };
/** 图层栈里这一版的画画内核读不了的一个节点（绘制工单第 58 刀；内核的 ORA 4）：不是图层，不合成、不能画、不能改；存的时候内核原样写回。
 *  group = 它在哪个图层组里（null = 最外面一级）；at = 那一级里排在它下面的图层和组有几个。tag = 文件里那个元素的名字；why = 内核说的原因。 */
export interface PaintingUnreadableNode { readonly guid: string; readonly tag: string; readonly name: string; readonly why: string; readonly group: number | null; readonly at: number }
/** 一张画的背景给外面看的两样（background()）：color = "#rrggbb"，没有颜色 = null（这时眼睛开着也垫不出东西）；visible = 眼睛。 */
export interface PaintingBackgroundView { readonly color: string | null; readonly visible: boolean }
/** 图层树的一个节点（tree()）：有 children = 图层组（lockAlpha 一直是 false），没有 = 图层。孩子从最底下到最上面。 */
export interface PaintingNode extends PaintingLayer { readonly children?: readonly PaintingNode[] }
/** 图层组的混合模式：比图层多一个「穿透」（里面的直接和组下面的混，不先合成一张）。 */
export const PAINTING_GROUP_BLEND_MODES: readonly string[] = ["pass-through", ...BLEND_MODES];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
type Rgb = [number, number, number];
const rgbOfHex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hexOfRgb = (c: Rgb): string => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
/** 一个图层里的一种代表色（layerColors()）：texels = 不是空白的 texel 里归它的有几个。 */
export interface PaintingLayerColor { readonly color: string; readonly texels: number }
/** layer_split 建出来的一个图层：part = 叫的人给的第几个。 */
export interface PaintingSplitLayer { readonly part: number; readonly layer: number; readonly texels: number }
/** 画布上的一个矩形（格）。 */
/** 漫延问的人要答的：另外挨着谁（画画的 FloodPieces，规矩在它的文件头）。 */
export type PaintingFloodPieces = FloodPieces;
/** 容隙最宽几个 texel。 */
export const PAINTING_MAX_FLOOD_GAP = FLOOD_MAX_GAP;
/** 漫延做完之后最多往外长几圈。 */
export const PAINTING_MAX_FLOOD_EXPAND = FLOOD_MAX_EXPAND;
/** 漫延交回的蒙版：ids 里 1 = 在这一片里；to、ids 原样能当 fill 的 to、buffers.to。blankPasses = 空白的 texel 走得过去。 */
export interface PaintingFlood { readonly to: readonly PaintingRegionRect[]; readonly ids: PaintingRegionIds; readonly texels: number; readonly blankPasses: boolean; readonly distanceBytes: number }
export interface PaintingRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** 画画内核的显卡接口，和「一张薄层怎么交给它」（真的显卡和软件的显卡各收一种形态，所以包这一步跟着接口走）。建画的人照口递进来。 */
export interface PaintingGraphics {
  readonly port: Gl2Port;
  /** 把一张薄层包成这个显卡接口上的一张和画布一样大的图。pixels = 矩形 rect 里的像素（预乘 RGBA、每通道 8 位、照行排、第 0 行在上），矩形外面是透明的。
   *  交回的图只在 free() 之前有效；可以同时包着几张（一格伪图层一张）。
   *  put = 把这张图上的一个矩形换成给的像素（同一种格式；伪图层每次只传变了的那一块）。 */
  wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number): WrappedThinLayer;
  /** 把一张已经在这块显卡画面上的贴图（和画布一样大，预乘 RGBA、每通道 8 位）包成同一种图，不抄。贴图归叫的人。收不了贴图的显卡接口（软件的那一个）没有这一样。 */
  readonly wrapTexture?: (texture: unknown, canvasWidth: number, canvasHeight: number) => ExternalTexture;
  /** 这个显卡接口建在别人的显卡画面上（和渲染引擎共用）才有：内核合成好的一张图在那块画面上的贴图对象。有它 = pictureOnGraphics() 交得出东西。 */
  readonly textureOf?: (composited: Composited) => unknown;
}

/** 包好的一张薄层（PaintingGraphics.wrap 交回的）。 */
export interface WrappedThinLayer { readonly tex: ExternalTexture; put(pixels: Uint8Array, rect: PaintingRect): void; free(): void }

export interface PaintingOpts {
  /** 写进 ora 的那一句「谁写的」。 */
  readonly wroteWith: string;
  /** 编、解时的警告往哪说。不许吞。 */
  readonly warn: (msg: string) => void;
  /** 往诊断日志（黑匣子）记一句，不打扰人：一次改法交来的数很大时叫。 */
  readonly note?: (msg: string) => void;
  /** 画画内核的显卡接口（第一次要用时才叫）。没给、交回 null = 落不了层、交不出合成好的图。 */
  readonly graphics?: () => PaintingGraphics | null;
}

/** 一张画最多几个图层：三维自己定的数，只写在这一处，建内核的图层树时递进去（内核的口 = 宿主递上限；递了就不看内核自己的缺省，画画仓改那个缺省不影响这里）。
 *  user 2026-12-14：「我们用我们自己定的上限……host递是最灵活的，我只是怕写两个罢了」。绘制系统的 paint.add_layer 查的是这同一个常量。 */
export const PAINTING_MAX_LAYERS = 64;
/** 画布一边最多多少格。 */
export const PAINTING_MAX_SIDE = 16384;
/** 「从那一份到现在变了哪一块」的账最多留几条；再多 = 更早的那几份答整张。 */
const PICTURE_LOG_MAX = 64;

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
/** 改里面时并行递进来的大块的数（文件头）。 */
type Buffers = { readonly [name: string]: Numbers };
/** buffers 里许有的名字，各是哪一种：一张图（每格一个数，不带坐标），或者每个区一行。没有第三种：一个 texel 一行的表不收（文件头）。加一个名字先在这里登记。 */
export const PAINTING_BUFFERS = Object.freeze({ to: "map", readable: "map", pixels: "map", kind: "row per region", read: "row per region", by: "row per region", regions: "row per region" } as const);
const WARP_BUFFERS = { to: REGION_IDS, kind: [Uint8Array], read: [Int32Array], by: [Float64Array], readable: REGION_IDS } as const satisfies { readonly [K in keyof typeof PAINTING_BUFFERS]?: readonly BufferKind[] };
const FILL_BUFFERS = { to: REGION_IDS, regions: [Int32Array] } as const satisfies { readonly [K in keyof typeof PAINTING_BUFFERS]?: readonly BufferKind[] };
const LAYER_ADD_BUFFERS = { pixels: [Uint8ClampedArray, Uint8Array] } as const satisfies { readonly [K in keyof typeof PAINTING_BUFFERS]?: readonly BufferKind[] };
/** 一次改法交来的数超过这么多字节 = 记一句。 */
const NOTE_BUFFERS_OVER = 1 << 20;
type BufferKind = Float64ArrayConstructor | Float32ArrayConstructor | Int32ArrayConstructor | Uint16ArrayConstructor | Uint8ArrayConstructor | Uint8ClampedArrayConstructor;
/** buffers 里恰好是 kinds 点名的这几个名字、各是点名的那几种类型化数组之一；多了、少了、种类不对 = 抛。 */
function buffersOf<T extends { readonly [name: string]: readonly BufferKind[] }>(what: string, buffers: Buffers, kinds: T): { readonly [K in keyof T]: InstanceType<T[K][number]> } {
  const says = () => `painting: ${what} takes buffers { ${Object.keys(kinds).map((k) => `${k}: ${kinds[k].map((c) => c.name).join(" | ")}`).join(", ")} }`;
  for (const name of Object.keys(buffers)) if (!Object.prototype.hasOwnProperty.call(kinds, name)) throw new Error(`${says()}; there is no ${JSON.stringify(name)}`);
  for (const name of Object.keys(kinds)) if (!kinds[name].some((c) => buffers[name] instanceof c)) throw new Error(`${says()}; ${name} is ${buffers[name] === undefined ? "missing" : `a ${buffers[name].constructor.name}`}`);
  return buffers as unknown as { readonly [K in keyof T]: InstanceType<T[K][number]> };
}
/** edit 里的一串矩形（区号图的那几个）。 */
function regionRectsOf(what: string, rects: unknown): readonly RegionRect[] {
  if (!Array.isArray(rects) || !rects.every((r) => isDict(r) && Object.keys(r).length === 6 && ["x", "y", "w", "h", "offset", "stride"].every((k) => typeof r[k] === "number"))) throw new Error(`painting: ${what} is a list of { x, y, w, h, offset, stride }`);
  return rects as unknown as readonly RegionRect[];
}
/** 区号图里矩形指着的那几截有多少字节：原样递来的大图没有另开内存，不全数。 */
const mapBytes = (ids: PaintingRegionIds, rects: readonly RegionRect[]): number => rects.reduce((sum, r) => sum + ids.BYTES_PER_ELEMENT * r.w * r.h, 0);
const NO_BUFFERS: Buffers = Object.freeze({});
const isSide = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= PAINTING_MAX_SIDE;

/** 文档的登记单：格式是 ora 的内容怎么新建（document.asset.create_blob 照格式名找到这里）。建文档的地方放进 registrations。 */
export function paintingRegistration(opts: PaintingOpts): { readonly name: string; readonly blobKinds: Readonly<Record<string, BlobKind>> } {
  return Object.freeze({ name: "painting", blobKinds: Object.freeze({ ora: paintingKind(opts) }) });
}
/** 这种 blob 怎么新建（交给文档的登记单的 blobKinds.ora）：spec = { width, height }。 */
export function paintingKind(opts: PaintingOpts): BlobKind {
  return Object.freeze({
    create(spec: unknown): WorkpieceBlob {
      if (!isDict(spec) || Object.keys(spec).some((k) => k !== "width" && k !== "height" && k !== "background") || !isSide(spec.width) || !isSide(spec.height)) throw new Error(`painting: spec is { width, height, background? }, width and height whole numbers from 1 to ${PAINTING_MAX_SIDE}`);
      const bg = spec.background;
      if (bg !== undefined && (!isDict(bg) || Object.keys(bg).some((k) => k !== "color" && k !== "visible") || typeof bg.color !== "string" || !HEX_COLOR.test(bg.color) || typeof bg.visible !== "boolean")) throw new Error('painting: spec.background is { color: "#rrggbb", visible: true | false }');
      return Painting.blank(spec.width, spec.height, opts, bg === undefined ? undefined : { color: bg.color as string, visible: bg.visible as boolean });
    },
  });
}

/** 对撤销库说的「哪一块」：只有这一块（文件头）。 */
const AREA_PICTURE = "picture";
const PICTURE_CHANGED = Object.freeze({ areas: Object.freeze([AREA_PICTURE]) });

/** 手上的一份字节：是哪个位置的。 */
interface Held { readonly bytes: Uint8Array; readonly pos: number }

/** 盖在一个图层上的一张图（装配根的 compositeFrame、layerLand 收的那一种）。 */
type Cover = Parameters<WeebPaintBackend["layerLand"]>[0];
/** 拷出来的一份画（装配根的 frozen()）：图层的数据，像素是拿着的图块。画之后怎么改都不影响它；只读；用完 release()。 */
type Frozen = ReturnType<WeebPaintBackend["frozen"]>;
type RootInject = NonNullable<Parameters<typeof WeebPaintBackend.fromData>[1]>;
/** 内核的 PaintingView 交的节点（只用到的那几样）。view.layers = 这一版读得了的图层和组；view.stackNodes、locateNode 的 siblings = 整个图层栈，
 *  里面多一种「读不了的节点」（内核的 ViewUnreadable：isUnreadable = true，不是图层，不合成、不能画、不能改）。 */
type ViewShape = { readonly id: number; readonly guid: string; readonly isGroup: boolean; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean; readonly lockAlpha?: boolean;
  readonly children?: readonly ViewShape[]; readonly pixels?: unknown };
const layerOfShape = (n: ViewShape): PaintingLayer => ({ id: n.id, guid: n.guid, name: n.name, mode: n.mode, opacity: n.opacity, visible: n.visible, clippingMask: n.clippingMask, lockAlpha: n.lockAlpha === true });
type StackShape = { readonly id: number; readonly guid: string; readonly isUnreadable?: true; readonly isGroup?: boolean; readonly stackChildren?: readonly StackShape[];
  readonly unreadable?: { readonly tag: string; readonly why: string; readonly name?: string } };
/** 一个图层（内核的 ViewLeaf，只用到的那几样）。 */
type Leaf = { readonly id: number; readonly lockAlpha: boolean; readonly pixels: { readonly docW: number; readonly docH: number; forEachTile(cb: (tx: number, ty: number, pixels: Uint8ClampedArray) => void): void } };

/** 合并要的一个图层（内核的 ViewLeaf，只用到的那几样）。bbox = 不是空白的 texel 的范围，内核照改动缓存着。 */
type MergeLeaf = ViewShape & { readonly isUnreadable?: true; readonly bboxX: number; readonly bboxY: number; readonly bboxW: number; readonly bboxH: number };

const coverOf = (w: WrappedPseudoLayer): Cover => ({ layerId: w.layer, tex: w.wrap.tex, rect: w.box, erase: w.erase });

const NO_BYTES = new Uint8Array(0);
const msgOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class Painting implements WorkpieceBlob {
  /** 格式名恒为 ora（大刀第五刀第 1 节）。 */
  readonly format = "ora";
  private _state: "folded" | "unfolding" | "unfolded" | "released" = "folded";
  private readonly _opts: PaintingOpts;
  /** 收着时的字节（还在编 = 那个 Promise）。 */
  private _folded: Uint8Array | Promise<Uint8Array> | null;
  /** 折回时编还没好 / 编失败、从摊开着的画抄来的：拿着拷出来的那一份，再摊开直接用它，要字节时从它编。只在收着时有；放手只走 _dropFrozen。 */
  private _frozen: Frozen | null = null;
  private _unfolding: Promise<void> | null = null;
  /** 画画的装配根：摊开着才有（文件头）。 */
  private _root: WeebPaintBackend | null = null;
  /** 这张画在元婴的一步里、在历史里的账：全在这里（内核的子步，文件头）。和 _root 同生同灭。 */
  private _sub: HostedSubsteps | null = null;
  private _host: BlobHost | null = null;
  private _allow = false;
  private _loading = false;
  /** 伪图层的格（文件头「伪图层」）。盖着的样子变了 = 那一块要重新合成。 */
  private readonly _pseudo = new PseudoLayers((rect) => this._redraw(rect));
  /** 折回之前没发布的那一段里变过没有。（折回之后账跟着内核一起没了。） */
  private _pubCarry = false;
  private _origin: Held | null = null;
  private _latest: Held | null = null;
  /** 位置的账换了一代（作废 / 折回 / 放掉）：编到一半的那份不记。 */
  private _epoch = 0;
  /** 显卡接口：第一次要用时才问（_graphicsNow）。 */
  private _graphics: PaintingGraphics | null = null;
  /** 合成好的那一份：在显卡上的那张图（归内核，下一次合成之前有效）和它的号；画面上还没重新合成的那一块（"all" = 整张）。 */
  private _frame: { readonly f: Composited; readonly width: number; readonly height: number } | null = null;
  private _picSerial = 0;
  private _picDirty: PaintingRect | "all" | null = "all";
  /** _frame 合成那一刻的 _clipBasesMark()。 */
  private _frameBases = "";
  /** 读回来的字节留的那一份（不预乘、行从上到下）；合成好的那一份里还没读回来的那一块。只有 picture() 用。 */
  private _pic: { width: number; height: number; rgba: Uint8Array } | null = null;
  private _readDirty: PaintingRect | "all" | null = "all";
  /** 摘掉挂在显卡接口上的「画面丢了又恢复」的回调。 */
  private _unInvalidated: (() => void) | null = null;
  /** 每重读一次记一条：这一次之后是第几份、重读的是哪一块（null = 整张）。 */
  private _picLog: { readonly serial: number; readonly rect: PaintingRect | null }[] = [];
  readonly inside: BlobInside<UndoStep>;

  /** 从字节建回来：收着的，不解码。 */
  constructor(ora: Uint8Array, opts: PaintingOpts) {
    this._opts = opts;
    this._folded = ora === NO_BYTES ? null : ora;
    const self = this;
    this.inside = {
      bind(h) { if (self._host) throw new Error("painting: bound to a blobs twice"); self._host = h; },
      markRefusal: () => this._sub?.refusal() ?? null,
      mark: () => { this._sub?.mark(); },
      rewindTo: (k) => { this._sub?.rewindTo(k); this._picDirty = "all"; },
      seal: () => { const rec = this._sub?.seal() ?? null; return rec && { rec }; },
      swap: (rec) => { this._unfoldedSub("swap").swap(rec); this._picDirty = "all"; return rec; },
      bytes: (rec) => 32 + (this._sub?.bytes(rec) ?? 0),
      dispose: (rec) => { this._sub?.dispose(rec); },
      changes: (since) => this._changes(since),
      edit: (pass, edit, read, buffers) => {
        const out = this._edit(pass, edit, read, buffers);
        if (this._kernel?.tokenOpen) throw new Error("painting: an edit left the kernel's write token open");   // 令牌不许活过一条命令（文件头）
        return out;
      },
    };
  }

  /** 新的一张空画，已经摊开。background = 背景的初值（不给 = 没有背景：不显示、没有颜色）。 */
  static blank(width: number, height: number, opts: PaintingOpts, background?: { readonly color: string; readonly visible: boolean }): Painting {
    const p = new Painting(NO_BYTES, opts);
    const data: PaintingData = { width, height, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }], ...(background ? { background: { color: background.color, visible: background.visible } } : {}) };
    p._build((inject) => WeebPaintBackend.fromData(data, inject));
    return p;
  }

  get state(): "folded" | "unfolding" | "unfolded" | "released" { return this._state; }
  /** 画画的真相：装配根手上的那一个。 */
  private get _kernel(): PaintingWorkpiece | null { return this._root?.wp2 ?? null; }
  /** 读的面：摊开着才有，别的时候 null。只许读。 */
  get kernel(): PaintingWorkpiece | null { return this._state === "unfolded" ? this._kernel : null; }

  /** 画布多大（格）；没摊开 = null。 */
  size(): { readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const v = this._kernel!.layerTree!.view();
    return { width: v.width, height: v.height };
  }

  /** 这张画的图层（树上的每一叶，从最底下到最上面）：id、GUID、名字、混合模式、不透明度、看不看得见。没摊开 = null。只读（绘制工单第 28 刀：绘制系统照它配两份画的图层）。 */
  layers(): readonly PaintingLayer[] | null {
    if (this._state !== "unfolded") return null;
    const out: PaintingLayer[] = [];
    const walk = (ns: readonly ViewShape[]): void => { for (const n of ns) { if (n.isGroup) walk(n.children ?? []); else out.push(layerOfShape(n)); } };
    walk(this._readable());
    return out;
  }
  /** 这张画的图层树：最外面一级的图层和组，从最底下到最上面；组里的在 children。没摊开 = null。只读。 */
  tree(): readonly PaintingNode[] | null {
    if (this._state !== "unfolded") return null;
    const node = (n: ViewShape): PaintingNode => (n.isGroup ? { ...layerOfShape(n), children: (n.children ?? []).map(node) } : layerOfShape(n));
    return this._readable().map(node);
  }

  /** 图层栈里这一版读不了的节点（没有 = 空）。没摊开 = null。只读。 */
  unreadableNodes(): readonly PaintingUnreadableNode[] | null {
    if (this._state !== "unfolded") return null;
    const out: PaintingUnreadableNode[] = [];
    const walk = (ns: readonly StackShape[], group: number | null): void => {
      let at = 0;
      for (const n of ns) {
        if (n.isUnreadable) { out.push({ guid: n.guid, tag: n.unreadable?.tag ?? "", name: n.unreadable?.name ?? "", why: n.unreadable?.why ?? "", group, at }); continue; }
        if (n.isGroup) walk(n.stackChildren ?? [], n.id);
        at++;
      }
    };
    walk(this._viewNow().stackNodes as unknown as readonly StackShape[], null);
    return out;
  }

  /** 这个图层是不是空白的（一个有颜色的 texel 都没有）。没摊开、不是这张画的图层 = true。只读。 */
  layerIsBlank(layer: number): boolean { return this._state !== "unfolded" || !this._kernel!.layerTree!.leafById(layer) || (this._leaf(layer) as unknown as MergeLeaf).bboxW <= 0; }
  /** 这个图层能不能向下合并（文件头 layer_merge_down）：能 = null。只读。 */
  mergeDownRefusal(layer: number): MergeDownRefusal | null {
    if (this._state !== "unfolded") return "bottom";
    const why = this._root!.layerMergeDownRefusal(layer);
    return why && MERGE_DOWN_WORDS[why];
  }

  /** 参考层的 id；没有、没摊开、设的是图层组 = null。只读。 */
  referenceLayer(): number | null { const id = this._state === "unfolded" ? this._viewNow().referenceLayerId : null; return id !== null && this._kernel!.layerTree!.leafById(id) ? id : null; }
  /** 从一个 texel 出发，颜色连着的一片（画画的 floodAcrossPieces）。只读，不过 edit 那道门：在进程里递函数。起点不在任何一块里 = null。 */
  flood(o: { readonly layer: number; readonly x: number; readonly y: number; readonly tolerance: number; readonly gap: number; readonly expand?: number; readonly pieces: PaintingFloodPieces | null }): PaintingFlood | null {
    if (this._state !== "unfolded") throw new Error(`painting: flood while ${this._state}`);
    const got = floodAcrossPieces(this._root!, { layerId: o.layer, start: { x: o.x, y: o.y }, tolerance: o.tolerance, metric: "oklab", gapPx: o.gap, expandPx: o.expand ?? 0, pieces: o.pieces });
    return got && { to: got.map.rects, ids: got.map.ids, texels: got.texels, blankPasses: got.blankPasses, distanceBytes: got.distanceBytes };
  }

  /** 这张画的背景（文件头「画的背景」）。没摊开 = null。只读。 */
  background(): PaintingBackgroundView | null {
    if (this._state !== "unfolded") return null;
    const b = this._viewNow().background;
    return { color: b.color ?? null, visible: b.visible };
  }

  /** id 这个图层（或者组）所在的那一级有几个节点（layer_move 的 to 从 0 到这个数减一）。没摊开、不是这张画的图层 = 0。只读。 */
  siblingCount(id: number): number { return this._state === "unfolded" ? this._placeOf(id)?.siblings.length ?? 0 : 0; }

  /** 这张画现在合成好的样子（给显示用）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。交回的那一份像素是手上留着的，下一次问之前有效，不许改。
   *  没摊开、没有显卡接口、显卡画面丢了 = null。一步开着时 = 含这一步写的。
   *  合成是画画内核的事（装配根的 compositeFrame）。存进 ORA 的合成图不从这里拿（装配根的 mergedImage()，不盖伪图层）。serial = 这一份的号：像素每变一次换一个。 */
  picture(): { readonly width: number; readonly height: number; readonly rgba: Uint8Array; readonly serial: number } | null {
    const frame = this._composited();
    if (!frame) return null;
    const { f, width, height } = frame;
    if (!this._pic || this._pic.width !== width || this._pic.height !== height) { this._pic = { width, height, rgba: new Uint8Array(4 * width * height) }; this._readDirty = "all"; }
    const stale = this._readDirty;
    if (stale !== null) {
      const r = stale === "all" ? { x: 0, y: 0, w: width, h: height } : stale;
      const got = this._graphics!.port.readPixels(f, r.x, r.y, r.w, r.h), rgba = this._pic.rgba;
      for (let y = 0; y < r.h; y++) rgba.set(got.subarray(4 * y * r.w, 4 * (y + 1) * r.w), 4 * ((r.y + y) * width + r.x));
      this._readDirty = null;
    }
    return { width, height, rgba: this._pic.rgba, serial: this._picSerial };
  }
  /** 这张画现在合成好的样子，已经在显卡上（绘制工单第 14 刀）：内容的约定和 picture() 一样（整张画布、sRGB、不预乘、贴图的第 0 行 = 画布最上面一行），不读回。
   *  onGraphics = 显卡接口所在的那块显卡画面上的贴图对象；归内核，下一次问（picture / pictureOnGraphics）之前有效，拿的人只许取样。serial 和 picture() 的是同一个号。
   *  显卡接口不是建在别人的显卡画面上（没带 textureOf）、没摊开、显卡画面丢了 = null。 */
  pictureOnGraphics(): { readonly width: number; readonly height: number; readonly onGraphics: unknown; readonly serial: number } | null {
    if (this._state !== "unfolded") return null;
    const textureOf = this._graphicsNow()?.textureOf;
    if (!textureOf) return null;
    const frame = this._composited();
    if (!frame) return null;
    return { width: frame.width, height: frame.height, onGraphics: textureOf(frame.f), serial: this._picSerial };
  }
  /** 合成好的那一份：有没重新合成的那一块 = 现在合成，换一个号、记进账。没摊开、没有显卡接口、显卡画面丢了 = null。 */
  private _composited(): { readonly f: Composited; readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const root = this._root!, graphics = this._graphicsNow();
    if (!graphics || graphics.port.isLost) return null;
    const v = this._kernel!.layerTree!.view(), width = v.width, height = v.height;
    if (this._frame && (this._frame.width !== width || this._frame.height !== height)) this._picDirty = "all";
    const bases = this._clipBasesMark();
    if (this._picDirty !== null && bases !== this._frameBases) this._picDirty = "all";
    // 伪图层报的矩形可以伸出画布：变了的只算画布里的（读回、报给显示的都照它）。整个在外面 = 没变
    if (this._picDirty !== null && this._picDirty !== "all") this._picDirty = onCanvas(this._picDirty, width, height);
    const dirty = this._picDirty;
    if (dirty !== null || !this._frame) {
      root.compositeInvalidate();
      const f = root.compositeFrame(this._covers(graphics));
      if (!f) return null;
      this._frame = { f, width, height }; this._frameBases = bases;
      this._picDirty = null;
      const rect = dirty === "all" || dirty === null ? null : dirty;
      this._readDirty = rect === null || this._readDirty === "all" ? "all" : this._readDirty ? unionRect(this._readDirty, rect) : rect;
      this._picLog.push({ serial: ++this._picSerial, rect });
      if (this._picLog.length > PICTURE_LOG_MAX) this._picLog.shift();
    }
    return this._frame;
  }
  /** 剪贴蒙版剪到哪一层看下面的图层空不空（内核的 render-plan.ts），所以一个图层从空白变成有画、或者反过来，变的不止画到的那一块。
   *  这里不算剪到谁，只记「哪几个图层有图块」：开着剪贴蒙版的时候它变了 = 整张算变（绘制工单第 90 刀）。没有图层开着 = 空的字。 */
  private _clipBasesMark(): string {
    let clipped = false, mark = "";
    const walk = (ns: readonly ViewShape[]): void => { for (const n of ns) { if (n.clippingMask) clipped = true; if (n.isGroup) walk(n.children ?? []); else if ((n.pixels as { readonly tileCount: number }).tileCount > 0) mark += `${n.id},`; } };
    walk(this._readable());
    return clipped ? mark || "-" : "";
  }
  /** 这张画现在合成好的样子里的一个 texel（sRGB、不预乘）：和 picture() 交的同一个数，只读回这一格，不留一份。没摊开、没有显卡接口、显卡画面丢了、出了画布 = null。 */
  texelOfPicture(x: number, y: number): readonly [number, number, number, number] | null {
    const frame = this._composited();
    if (!frame || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= frame.width || y >= frame.height) return null;
    const px = this._graphics!.port.readPixels(frame.f, x, y, 1, 1);
    return [px[0], px[1], px[2], px[3]];
  }
  /** 从 serial 那一份到现在这一份（最近一次 picture() 交的），画面上变了的矩形。没变 = 空的矩形（w、h 是 0）；说不出来（太久以前的、中间整张变过、大小变过）= null = 整张。 */
  pictureChangedSince(serial: number): PaintingRect | null {
    if (serial === this._picSerial) return { x: 0, y: 0, w: 0, h: 0 };
    const log = this._picLog;
    if (!log.length || !(serial >= log[0].serial - 1) || serial > this._picSerial) return null;
    let out: PaintingRect | null = null;
    for (const e of log) { if (e.serial <= serial) continue; if (!e.rect) return null; out = out ? unionRect(out, e.rect) : e.rect; }
    return out;
  }

  /** 摊开：解码，建起画画内核的工件。不是改动，不进历史。已经摊开 = 什么都不做。读不了 = rejected，回到 folded。 */
  unfold(): Promise<void> {
    if (this._state === "released") return Promise.reject(new Error("painting: unfold after release"));
    if (this._state === "unfolded") return Promise.resolve();
    if (this._unfolding) return this._unfolding;
    this._state = "unfolding";
    const run = (async () => {
      const frozen = this._frozen;
      if (frozen) {
        const bytes = this._folded;
        this._build((inject) => WeebPaintBackend.fromFrozen(frozen, inject));
        this._dropFrozen();
        if (bytes instanceof Uint8Array) this._origin = { bytes, pos: 0 };   // 收着的时候已经编过：没改之前存就是它
        return;
      }
      const sub = this._newSub();
      let bytes: Uint8Array, root: WeebPaintBackend;
      this._allow = true; this._loading = true;   // 装配根建的时候就把画装载进去；这时还没摊开，别的写进不来
      try {
        bytes = await this._folded!;
        root = (await WeebPaintBackend.open(bytes, this._injectFor(sub), { only: "ora" })).backend;
        if (this._state !== "unfolding") { root.dispose(); throw new Error(`painting: ${this._state} while unfolding`); }
      } catch (e) {
        if (this._state !== "unfolding") throw e;
        this._state = "folded";
        throw new Error(`painting: cannot unfold (${msgOf(e)})`, { cause: e });
      } finally { this._allow = false; this._loading = false; }
      this._adopt(root, sub);
      this._origin = { bytes, pos: 0 };
    })();
    this._unfolding = run;
    run.then(() => { this._unfolding = null; }, () => { this._unfolding = null; });
    return run;
  }

  /** 现在能不能折回。能 = null。 */
  foldRefusal(): string | null {
    if (this._state === "released") return "painting: released";
    if (this._state === "unfolding") return "painting: still unfolding";
    if (this._state === "folded") return null;
    if (this._kernel!.tokenOpen) return "painting: a write is still going on";
    if (this._sub!.inStep) return "painting: a step is still open on it";
    if (this._pseudo.shown().length) return "painting: a pseudo-layer is still shown";
    const live = this._sub!.steps.liveCount();
    if (live > 0) return `painting: the history still holds ${live} of its steps`;
    return null;
  }

  /** 折回。不能 = 抛，什么都没动。 */
  fold(): void {
    const why = this.foldRefusal();
    if (why) throw new Error(why);
    if (this._state === "folded") return;
    const held = this._heldAt(this._kernel!.stateVersion);
    if (this._sub!.changes("asked") !== null) this._pubCarry = true;
    if (held) this._folded = held.bytes;
    else {
      const frozen = this._frozen = this._root!.frozen();
      this._encodeFolded(frozen, this._root).then(() => { if (this._frozen === frozen) this._dropFrozen(); }, (e) => this._opts.warn(`painting: encoding on fold failed, keeping the pixels in memory (${msgOf(e)})`));
    }
    this._teardown();
    this._state = "folded";
  }

  /** 写之前：现在能不能写；能 = 告诉元婴要写。 */
  private _enter(pass: WritePass, label: string): void {
    if (this._state !== "unfolded") throw new Error(`painting: write while ${this._state}`);
    if (this._kernel!.tokenOpen) throw new Error("painting: a write is already going on (writes do not nest)");
    if (!this._host) throw new Error("painting: not in any blobs");
    this._host.beforeWrite(pass, AREA_PICTURE, label);
  }

  /** 这张画的状态不可信：里面的步全部作废，整条历史作废。写到一半（令牌开着）不许叫。 */
  distrust(why: string): void {
    if (this._state === "released") throw new Error("painting: distrust after release");
    if (this._kernel?.tokenOpen) throw new Error("painting: distrust in the middle of a write");
    this._sub?.steps.clear();   // → _onReset
    this._host?.voidHistory(why);
  }

  toBytes(): Promise<Uint8Array> {
    if (this._state === "released") return Promise.reject(new Error("painting: toBytes after release"));
    if (this._state !== "unfolded") {
      if (this._folded) return Promise.resolve(this._folded);
      return this._encodeFolded(this._frozen!, null);
    }
    if (this._kernel!.tokenOpen) return Promise.reject(new Error("painting: toBytes in the middle of a write"));
    const pos = this._kernel!.stateVersion;
    const held = this._heldAt(pos);
    if (held) return Promise.resolve(held.bytes);
    const epoch = this._epoch, frozen = this._root!.frozen();
    let encoding: Promise<Uint8Array>;
    try { encoding = this._encode(frozen, this._root); } finally { frozen.release(); }   // 编的时候它自己拿着
    return encoding.then((b) => {
      if (this._epoch === epoch) this._latest = { bytes: b, pos };
      return b;
    });
  }

  /** 交给别的程序的一份 ORA：图层照旧，合成图（mergedimage.png）里 inside 答 false 的格，颜色连 alpha 一起换成最近的 inside 的格的（edge padding，一直填到整张填满）。
   *  inside 的格一个不动，人擦出来的洞还是洞；它们里 alpha 为 0 的 RGB 照旧由内核的编码器填（defringe）。holes = inside 的格里有没有 alpha 不到一半的。
   *  为什么要连 alpha：别的程序取样会压到边外面那一格，alpha 是 0 就成了洞、背景显示着就渗进背景色；只补 RGB 两样都防不住。
   *  要摊开着、合成得了，不然 = rejected。不记成这张画存盘的那一份。（2026-12-30，Claude Code） */
  async bytesForOthers(inside: (x: number, y: number) => boolean): Promise<{ readonly ora: Uint8Array; readonly width: number; readonly height: number; readonly holes: boolean }> {
    if (this._state !== "unfolded") throw new Error(`painting: bytesForOthers while ${this._state}`);
    if (this._kernel!.tokenOpen) throw new Error("painting: bytesForOthers in the middle of a write");
    const m = this._root!.mergedImage();
    if (!m) throw new Error("painting: no graphics to composite with");
    const { w, h } = m, data = new Uint8ClampedArray(m.data), alpha = new Uint8ClampedArray(4 * w * h);
    let holes = false;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const own = inside(x, y);
      if (own && data[i + 3] < 128) holes = true;
      alpha[i] = data[i + 3]; data[i + 3] = alpha[i + 3] = own ? 255 : 0;   // 第四个字节借来记「是不是 inside」：填色只认它
    }
    defringeAlphaZero(data, w, h); defringeAlphaZero(alpha, w, h);
    for (let i = 0; i < data.length; i += 4) data[i + 3] = alpha[i];
    const frozen = this._root!.frozen();
    try { return { ora: await WeebPaintBackend.encodeFrozen(frozen, { merged: { data, w, h }, wroteWith: this._opts.wroteWith, warn: this._opts.warn }), width: w, height: h, holes }; }
    finally { frozen.release(); }
  }

  /** 抄一份（大刀第二十三刀第 4 节）：样子 = 调的那一下的样子，格式名一样，新的没有历史、没放进任何 Blobs，新的那一份一律收着。
   *  摊开着 = 拿住现在的图块（装配根的 frozen()，不拷像素、不合成），新的那一份拿着它收着、不当场建内核（第二十四刀第 0 节）；
   *  收着 / 正在摊开 = 共用收着的那一份（ora 字节交进来之后不再改；拿着图块的那一份只读，两边各自放手）。
   *  抄不了 = 抛：正写到一半、已经放掉了。 */
  clone(): Painting {
    if (this._state === "released") throw new Error("painting: clone after release");
    const p = new Painting(NO_BYTES, this._opts);
    if (this._state === "unfolded") {
      if (this._kernel!.tokenOpen) throw new Error("painting: clone in the middle of a write");
      p._frozen = this._root!.frozen({ apart: true });
      return p;
    }
    if (this._folded instanceof Uint8Array) p._folded = this._folded;
    if (this._frozen) p._frozen = this._frozen.hold();
    else if (!p._folded) throw new Error("painting: clone of a painting with nothing folded");
    return p;
  }

  memoryBytes(): number {
    const f = this._folded instanceof Uint8Array ? this._folded.byteLength : 0;
    if (this._state !== "unfolded") { const d = this._frozen?.data; return f + (d ? d.width * d.height * 4 * d.nodes.length : 0); }
    const k = this._kernel!, v = k.layerTree!.view();
    return f + (this._latest?.bytes.byteLength ?? 0) + v.width * v.height * 4 * k.layerTree!.countLeaves();
  }

  release(): void {
    if (this._state === "released") throw new Error("painting: released twice");
    if (this._state === "unfolded") this._teardown();
    this._state = "released";
    this._dropFrozen();
    this._folded = null; this._origin = null; this._latest = null;
  }

  // ---- 内部 ----

  /** 显卡接口：第一次要用时才问，之后留着。没有 = null（下次再问）。装配根要用时也问这里。 */
  private _graphicsNow(): PaintingGraphics | null {
    this._graphics ??= this._opts.graphics?.() ?? null;
    // 显卡画面丢了又恢复：合成好的那张图没了（装配根自己从内存里的图块重建）。记成整张要重新合成；显示那一头由渲染引擎全部重拿时再问到这里。
    if (this._graphics && !this._unInvalidated) this._unInvalidated = this._graphics.port.onInvalidated(() => { this._frame = null; this._picDirty = "all"; this._pseudo.lost(); });
    return this._graphics;
  }
  /** 装配根手上的 PaintingView（它自己跟着真相的每次改动更新）。画的底座里「哪些节点是图层」只问它，不自己走内核的图层树。 */
  private _viewNow(): PaintingView { return this._root!.view; }
  /** 这一版读得了的图层和组（读不了的节点不在里面）。 */
  private _readable(): readonly ViewShape[] { return this._viewNow().layers as unknown as readonly ViewShape[]; }

  /** 改里面（document.asset.edit_blob 转进来的）。词见文件头。 */
  private _edit(pass: WritePass, edit: unknown, read: readonly WorkpieceBlob[] = [], buffers: Buffers = NO_BUFFERS): null | { readonly layer: number } | { readonly texels: number; readonly changed: boolean } | { readonly changed: boolean } | { readonly layers: readonly PaintingSplitLayer[] } {
    if (this._state !== "unfolded") throw new Error(`painting: edit while ${this._state}`);
    if (!isDict(edit)) throw new Error('painting: edit is { op: "resize" | "land_pseudo_layer" | "warp" | "fill" | "filter" | "layer_add" | "layer_remove" | "layer_set" | "layer_reference" | "layer_move" | "layer_split" | "layer_duplicate" | "layer_clear" | "layer_merge_down" | "layer_merge_all" | "group_add" | "group_ungroup" | "group_merge" | "group_move_in" | "group_move_out" | "background_set", … }');
    if (edit.op === "warp") { this._warp(pass, edit, read, buffers); return null; }
    if (edit.op === "fill") return this._fill(pass, edit, buffers);
    if (edit.op === "layer_add") return this._layerAdd(pass, edit, buffers);
    if (Object.keys(buffers).length) throw new Error(`painting: ${String(edit.op)} takes no buffers`);
    if (edit.op === "resize") { this._resize(pass, edit); return null; }
    if (edit.op === "land_pseudo_layer") { this._landPseudoLayer(pass, edit); return null; }
    if (edit.op === "filter") return this._filter(pass, edit);
    if (edit.op === "layer_remove") { this._layerRemove(pass, edit); return null; }
    if (edit.op === "layer_set") { this._layerSet(pass, edit); return null; }
    if (edit.op === "layer_reference") { this._layerReference(pass, edit); return null; }
    if (edit.op === "layer_move") { this._layerMove(pass, edit); return null; }
    if (edit.op === "layer_split") return this._layerSplit(pass, edit);
    if (edit.op === "layer_duplicate") return this._layerDuplicate(pass, edit);
    if (edit.op === "layer_clear") { this._layerClear(pass, edit); return null; }
    if (edit.op === "layer_merge_down") return this._layerMergeDown(pass, edit);
    if (edit.op === "layer_merge_all") return this._layerMergeAll(pass, edit);
    if (edit.op === "group_add") return this._layerAdd(pass, edit);
    if (edit.op === "group_ungroup") { this._groupUngroup(pass, edit); return null; }
    if (edit.op === "group_merge") return this._groupMerge(pass, edit);
    if (edit.op === "group_move_in" || edit.op === "group_move_out") { this._groupMove(pass, edit, edit.op); return null; }
    if (edit.op === "background_set") { this._backgroundSet(pass, edit); return null; }
    throw new Error(`painting: edit.op ${JSON.stringify(edit.op)} is not "resize", "land_pseudo_layer", "warp", "fill", "filter", "layer_add", "layer_remove", "layer_set", "layer_reference", "layer_move", "layer_split", "layer_duplicate", "layer_clear", "layer_merge_down", "layer_merge_all", "group_add", "group_ungroup", "group_merge", "group_move_in", "group_move_out" or "background_set"`);
  }

  // ---- 图层的四种改法（文件头）：都是经 _ask 叫装配根的一个方法。

  /** 树上 id 这个节点在哪一级、那一级里第几个（从下往上）；没有 = null。
   *  siblings、index 只数这一版读得了的图层和组（给外面看的位置）；stack = 同一级在整个图层栈里的位置，连读不了的节点在内（内核挪图层用的是这一套）。 */
  private _placeOf(id: number): { readonly siblings: readonly StackShape[]; readonly index: number; readonly stack: readonly number[] } | null {
    const loc = this._viewNow().locateNode(id);
    if (!loc) return null;
    const all = loc.siblings as unknown as readonly StackShape[];
    if (all[loc.index].isUnreadable) return null;
    const stack: number[] = [];
    all.forEach((n, i) => { if (!n.isUnreadable) stack.push(i); });
    return { siblings: stack.map((i) => all[i]), index: stack.indexOf(loc.index), stack };
  }
  /** edit.layer 是这张画的一个图层（叶）：交回它的 id；不是 = 抛。 */
  private _layerIn(what: string, e: Dict): number {
    const id = e.layer;
    if (typeof id !== "number" || !this._kernel!.layerTree!.leafById(id)) throw new Error(`painting: ${what}.layer ${String(id)} is not a layer of this painting`);
    return id;
  }
  /** edit 的 key 那一格是这张画的一个图层或者图层组：交回它；不是 = 抛。group = 只收组。 */
  private _nodeIn(what: string, e: Dict, key: "layer" | "group" = "layer", group = false): ViewShape {
    const id = e[key], at = typeof id === "number" ? this._placeOf(id) : null, n = at && (at.siblings[at.index] as unknown as ViewShape);
    if (!n || (group && !n.isGroup)) throw new Error(`painting: ${what}.${key} ${String(id)} is not a layer ${group ? "group" : "or a layer group"} of this painting`);
    return n;
  }
  /** 那一级（group = null 是最外面）里除了 id 之外的节点，从下往上第 to 个位置（只数读得了的）→ 内核的位置（连读不了的节点在内）。位置不对 = 抛。 */
  private _stackPlace(what: string, id: number, group: number | null, to: unknown): number {
    const at = group === null ? null : this._placeOf(group)!;
    const all = (at ? at.siblings[at.index].stackChildren ?? [] : (this._viewNow().stackNodes as unknown as readonly StackShape[])).filter((n) => n.id !== id);
    const stack = all.flatMap((n, i) => (n.isUnreadable ? [] : [i]));
    if (typeof to !== "number" || !Number.isInteger(to) || to < 0 || to > stack.length) throw new Error(`painting: ${what}.to is a whole number from 0 to ${stack.length} (the place among its siblings, from the bottom)`);
    return stack.length === 0 ? all.length : to === 0 ? stack[0] : stack[to - 1] + 1;
  }
  /** 叫装配根的一个改画的方法：令牌由它自己开、自己封。它说做不了 = 抛（带上它说的原因）。一条改法可以叫几次（落定时并成一份）。 */
  private _ask<R extends { readonly ok: boolean; readonly msg?: string }>(pass: WritePass, label: string, picture: boolean, fn: (root: WeebPaintBackend) => R): Extract<R, { readonly ok: true }> {
    this._enter(pass, label);
    this._allow = true;
    let r: R;
    try { r = fn(this._root!); } finally { this._allow = false; }
    if (this._kernel!.tokenOpen) throw new Error(`painting: ${label} left the kernel's write token open`);
    if (!r.ok) throw new Error(`painting: ${label} was not done: ${r.msg ?? "no reason given"}`);
    if (picture) this._picDirty = "all";
    return r as Extract<R, { readonly ok: true }>;
  }
  /** 做一件会换掉内核「现在的那个图层」的事，做完照原样放回去（它还在的话）：那一格不归这个文件用。 */
  private _keepingActive<T>(fn: () => T): T {
    const active = this._viewNow().activeId;
    try { return fn(); } finally { if (active !== null) this._root!.layerSetActive(active); }
  }
  /** layer_add、group_add。layer_add 带 rect + buffers.pixels = 新图层的像素照给的（画画的 layerAddWithPixels；三维导入工单第一期第 1 刀）。 */
  private _layerAdd(pass: WritePass, e: Dict, buffers: Buffers = NO_BUFFERS): { readonly layer: number } {
    const what = e.op as "layer_add" | "group_add", { name, above, into, rect } = e;
    if (Object.keys(e).some((k) => !["op", "name", "above", "into", ...(what === "layer_add" ? ["rect"] : [])].includes(k)) || typeof name !== "string" || name === "" || (above !== undefined && into !== undefined)) throw new Error(`painting: ${what} is { op, name (not empty), above? | into?${what === "layer_add" ? ", rect?" : ""} }`);
    const pixels = rect === undefined ? null : this._pixelsIn(rect, buffers);
    if (pixels === null && Object.keys(buffers).length) throw new Error(`painting: ${what} without rect takes no buffers`);
    const seen = pixels !== null;   // 带像素 = 合成好的图变了；空的图层、组不变
    const add = (root: WeebPaintBackend, at?: "top") => (what === "group_add" ? root.groupAdd(name) : pixels ? root.layerAddWithPixels(pixels, name, at) : root.layerAdd(name, at));
    const under = above === undefined ? null : this._nodeIn(what, { layer: above }).id, group = into === undefined ? null : this._nodeIn(what, { group: into }, "group", true).id;
    return this._keepingActive(() => {
      if (under !== null) return { layer: this._ask(pass, what, seen, (root) => { root.layerSetActive(under); return add(root); }).id };   // 画画的新建插在「现在的那个」的同一级、正上面
      if (group === null && what === "layer_add") return { layer: this._ask(pass, what, seen, (root) => add(root, "top")).id };
      const { id } = this._ask(pass, what, seen, (root) => add(root));
      const stack = group === null ? this._viewNow().stackNodes : (this._nodeIn(what, { group }, "group", true) as unknown as StackShape).stackChildren ?? [];
      const top = (stack as unknown as readonly StackShape[]).filter((n) => n.id !== id).length;
      this._ask(pass, what, false, (root) => root.layerMoveTo(id, group, top));
      return { layer: id };
    });
  }
  /** layer_add 的 rect（画布坐标里整个在画布上的矩形）和 buffers.pixels（矩形里逐行的 RGBA）。不对 = 抛（命令先查过、说过一句）。 */
  private _pixelsIn(rect: unknown, buffers: Buffers): { readonly bytes: Uint8ClampedArray; readonly rect: { x: number; y: number; w: number; h: number } } {
    const { pixels } = buffersOf("layer_add with rect", buffers, LAYER_ADD_BUFFERS), size = this.size()!;
    const r = isDict(rect) ? rect : {}, [x, y, w, h] = [r.x, r.y, r.w, r.h];
    const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
    if (!isDict(rect) || Object.keys(rect).length !== 4 || !whole(x) || !whole(y) || !whole(w) || !whole(h) || w === 0 || h === 0 || x + w > size.width || y + h > size.height) throw new Error(`painting: layer_add rect is { x, y, w, h }, whole numbers, w and h at least 1, inside the ${size.width} × ${size.height} picture`);
    if (pixels.length !== 4 * w * h) throw new Error(`painting: layer_add pixels has ${pixels.length} numbers; rect ${w} × ${h} takes ${4 * w * h} (RGBA, row by row)`);
    const bytes = pixels instanceof Uint8ClampedArray ? pixels : new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length);
    return { bytes, rect: { x, y, w, h } };
  }
  private _layerRemove(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: layer_remove is { op, layer }");
    const { id, isGroup } = this._nodeIn("layer_remove", e);
    this._ask(pass, "layer_remove", true, (root) => (isGroup ? root.groupRemove(id) : root.layerRemove(id)));
  }
  private _groupUngroup(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "group")) throw new Error("painting: group_ungroup is { op, group }");
    const { id } = this._nodeIn("group_ungroup", e, "group", true);
    this._ask(pass, "group_ungroup", true, (root) => root.groupUngroup(id));
  }
  private _groupMerge(pass: WritePass, e: Dict): { readonly layer: number } {
    if (Object.keys(e).some((k) => k !== "op" && k !== "group")) throw new Error("painting: group_merge is { op, group }");
    const { id } = this._nodeIn("group_merge", e, "group", true);
    return this._keepingActive(() => ({ layer: this._ask(pass, "group_merge", true, (root) => root.groupCollapse(id)).id }));
  }
  private _groupMove(pass: WritePass, e: Dict, what: "group_move_in" | "group_move_out"): void {
    const into = what === "group_move_in";
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer" && !(into && k === "group"))) throw new Error(`painting: ${what} is { op, layer${into ? ", group" : ""} }`);
    const { id } = this._nodeIn(what, e), group = into ? this._nodeIn(what, e, "group", true).id : 0;
    this._ask(pass, what, true, (root) => (into ? root.groupMoveInto(id, group) : root.groupMoveOut(id)));
  }
  private _layerSet(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => !["op", "layer", "name", "visible", "opacity", "mode", "clipping_mask", "lock_alpha"].includes(k))) throw new Error("painting: layer_set is { op, layer, name?, visible?, opacity?, mode?, clipping_mask?, lock_alpha? }");
    const now = this._nodeIn("layer_set", e), id = now.id;
    const { name, visible, opacity, mode, clipping_mask: clip, lock_alpha: lock } = e;
    if ([name, visible, opacity, mode, clip, lock].every((x) => x === undefined)) throw new Error("painting: layer_set gives none of name, visible, opacity, mode, clipping_mask, lock_alpha");
    if (name !== undefined && (typeof name !== "string" || name === "")) throw new Error("painting: layer_set.name is a string that is not empty");
    if (visible !== undefined && typeof visible !== "boolean") throw new Error("painting: layer_set.visible is true or false");
    for (const x of [clip, lock]) if (x !== undefined && typeof x !== "boolean") throw new Error("painting: layer_set.clipping_mask and lock_alpha are true or false");
    if (opacity !== undefined && (typeof opacity !== "number" || !(opacity >= 0 && opacity <= 1))) throw new Error("painting: layer_set.opacity is a number from 0 to 1");
    if (mode !== undefined && (typeof mode !== "string" || !(now.isGroup ? PAINTING_GROUP_BLEND_MODES : PAINTING_BLEND_MODES).includes(mode))) throw new Error(`painting: layer_set.mode is one of ${PAINTING_BLEND_MODES.join(", ")} (a layer group also takes pass-through)`);
    if (lock !== undefined && now.isGroup) throw new Error("painting: layer_set: a layer group has no lock_alpha");
    const asked: readonly (readonly ["name" | "visible" | "opacity" | "mode" | "clippingMask" | "lockAlpha", unknown])[] = [["name", name], ["visible", visible], ["opacity", opacity], ["mode", mode], ["clippingMask", clip], ["lockAlpha", lock]];
    for (const [k, v] of asked) if (v !== undefined && v !== now[k]) this._ask(pass, "layer_set", k !== "name" && k !== "lockAlpha", (root) => root.layerSetProp(id, k, v as string | number | boolean));
  }
  private _layerReference(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => !["op", "layer"].includes(k)) || !("layer" in e)) throw new Error("painting: layer_reference is { op, layer: an id | null }");
    const id = e.layer === null ? null : this._layerIn("layer_reference", e);
    if (id !== this._viewNow().referenceLayerId) this._ask(pass, "layer_reference", false, (root) => root.setReferenceLayer(id));
  }
  private _layerMove(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => !["op", "layer", "to", "into"].includes(k))) throw new Error("painting: layer_move is { op, layer, to, into? }");
    const { id } = this._nodeIn("layer_move", e), to = e.to;
    if (e.into !== undefined) {
      const group = e.into === null ? null : this._nodeIn("layer_move", { group: e.into }, "group", true).id, at = this._stackPlace("layer_move", id, group, to);
      this._ask(pass, "layer_move", true, (root) => root.layerMoveTo(id, group, at));
      return;
    }
    const place = this._placeOf(id)!;
    if (typeof to !== "number" || !Number.isInteger(to) || to < 0 || to >= place.siblings.length) throw new Error(`painting: layer_move.to is a whole number from 0 to ${place.siblings.length - 1} (the place among its siblings, from the bottom)`);
    if (to === place.index) return;
    this._ask(pass, "layer_move", true, (root) => root.layerMove(id, place.stack[to] - place.stack[place.index]));
  }

  // ---- 复制、清空、合并（文件头「图层的合并、复制、清空」）。

  private _layerDuplicate(pass: WritePass, e: Dict): { readonly layer: number } {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: layer_duplicate is { op, layer }");
    const { id } = this._nodeIn("layer_duplicate", e);
    return { layer: this._ask(pass, "layer_duplicate", true, (root) => root.layerDuplicate(id)).id };
  }
  private _layerClear(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: layer_clear is { op, layer }");
    const id = this._layerIn("layer_clear", e);
    if (this.layerIsBlank(id)) return;
    this._ask(pass, "layer_clear", true, (root) => root.layerClear(id));
  }
  private _layerMergeDown(pass: WritePass, e: Dict): { readonly layer: number } {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: layer_merge_down is { op, layer }");
    const id = this._layerIn("layer_merge_down", e), place = this._placeOf(id)!, under = place.siblings[place.index - 1];   // 留下的是正下方那个；合不了由装配根说
    this._ask(pass, "layer_merge_down", true, (root) => root.layerMergeDown(id));
    return { layer: under.id };
  }
  private _layerMergeAll(pass: WritePass, e: Dict): { readonly layer: number } {
    if (Object.keys(e).some((k) => k !== "op" && k !== "name") || typeof e.name !== "string" || e.name === "") throw new Error("painting: layer_merge_all is { op, name (not empty) }");
    const name = e.name;
    return this._keepingActive(() => ({ layer: this._ask(pass, "layer_merge_all", true, (root) => root.layerStampAll(name)).id }));
  }
  /** 一个图层里最有代表的几种颜色（最多 count 种），占的 texel 多的在前；空的图层 = 空。只读图层里的：上面盖着的伪图层不算。
   *  颜色 = 内核的 k-means（从不是空白的 texel 里取样，同样的像素、同样的 count 每次一样）；texels 是照 layer_split 同一个分法把每个 texel 都数过的，没有 texel 归它的不交。 */
  layerColors(layer: number, count: number): readonly PaintingLayerColor[] {
    if (this._state !== "unfolded" || !this._kernel!.layerTree!.leafById(layer)) throw new Error(`painting: layerColors: ${layer} is not a layer of this painting`);
    if (!Number.isInteger(count) || count < 1) throw new Error("painting: layerColors: count is a whole number from 1");
    const pixels = this._leaf(layer).pixels;
    let n = 0;
    pixels.forEachTile((_tx, _ty, px) => { for (let o = 3; o < px.length; o += 4) if (px[o]) n++; });
    const solid = new Uint8ClampedArray(4 * n);   // 不是空白的 texel 挨着排：取样不会浪费在空白上（展开图大半是空的）
    let at = 0;
    pixels.forEachTile((_tx, _ty, px) => { for (let o = 0; o < px.length; o += 4) if (px[o + 3]) { solid[at++] = px[o]; solid[at++] = px[o + 1]; solid[at++] = px[o + 2]; solid[at++] = px[o + 3]; } });
    const centers = clusterColors(solid, count).map((c) => c.center);
    if (!centers.length) return [];
    const { texels } = this._partition(layer, centers);
    return centers.map((c, i) => ({ color: hexOfRgb(c), texels: texels[i] })).filter((c) => c.texels > 0).sort((a, b) => b.texels - a.texels);
  }
  /** 一个图层的每个 texel 归哪一种颜色，一个图块一个图块地分：texels = 每种几个；keep 收有 texel 的那几块。 */
  private _partition(layer: number, centers: Rgb[], keep?: (part: number, tx: number, ty: number, side: number, px: Uint8ClampedArray) => void): { readonly texels: number[] } {
    const texels = centers.map(() => 0);
    this._leaf(layer).pixels.forEachTile((tx, ty, px) => {
      const { parts, counts } = partitionByNearest(px, centers), side = Math.sqrt(px.length >> 2);
      counts.forEach((c, i) => { if (c) { texels[i] += c; keep?.(i, tx, ty, side, parts[i]); } });
    });
    return { texels };
  }
  /** 把一个图层按颜色拆成几个（文件头 layer_split）：先一个图块一个图块地分好，再交给装配根换图层（一步）。 */
  private _layerSplit(pass: WritePass, e: Dict): { readonly layers: readonly PaintingSplitLayer[] } {
    const says = "painting: layer_split is { op, layer, parts: [{ color: \"#rrggbb\", name (not empty) }, …] }";
    if (Object.keys(e).some((k) => !["op", "layer", "parts"].includes(k)) || !Array.isArray(e.parts) || !e.parts.length) throw new Error(says);
    const parts = (e.parts as readonly unknown[]).map((p) => {
      if (!isDict(p) || Object.keys(p).some((k) => k !== "color" && k !== "name") || typeof p.color !== "string" || !HEX_COLOR.test(p.color) || typeof p.name !== "string" || p.name === "") throw new Error(says);
      return { color: rgbOfHex(p.color), name: p.name };
    });
    const id = this._layerIn("layer_split", e);
    const tiles = parts.map((): { x: number; y: number; w: number; h: number; data: Uint8ClampedArray }[] => []);
    const { texels } = this._partition(id, parts.map((p) => p.color), (part, tx, ty, side, px) => tiles[part].push({ x: tx * side, y: ty * side, w: side, h: side, data: px }));
    const used = parts.map((_, i) => i).filter((i) => texels[i] > 0);
    if (used.length < 2) return { layers: [] };
    return this._keepingActive(() => {
      const { ids } = this._ask(pass, "layer_split", true, (root) => root.layerExplode(id, used.map((i) => ({ name: parts[i].name, tiles: tiles[i] })), { x: 0, y: 0, w: 0, h: 0 }));
      return { layers: used.map((part, i) => ({ part, layer: ids[i], texels: texels[part] })) };
    });
  }

  /** 改背景（文件头「画的背景」）。 */
  private _backgroundSet(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "color" && k !== "visible")) throw new Error("painting: background_set is { op, color?, visible? }");
    const { color, visible } = e, now = this._viewNow().background;
    if (color === undefined && visible === undefined) throw new Error("painting: background_set gives neither color nor visible");
    if (color !== undefined && (typeof color !== "string" || !HEX_COLOR.test(color))) throw new Error('painting: background_set.color is "#rrggbb"');
    if (visible !== undefined && typeof visible !== "boolean") throw new Error("painting: background_set.visible is true or false");
    if (color !== undefined && color !== now.color) this._ask(pass, "background_set", true, (root) => root.backgroundSetColor(color));
    if (visible !== undefined && visible !== now.visible) this._ask(pass, "background_set", true, (root) => root.backgroundSetVisible(visible));
  }

  /** 调一个图层的颜色（文件头 filter）：这里只查样子，怎么算、怎么落都是装配根的滤镜档口。样子不对、空白的图层 = 抛，一个字节都没写。 */
  private _filter(pass: WritePass, e: Dict): { readonly changed: boolean } {
    if (Object.keys(e).some((k) => !["op", "layer", "filter", "params"].includes(k)) || typeof e.filter !== "string" || !isDict(e.params)) throw new Error("painting: filter is { op, layer, filter, params }");
    const id = this._layerIn("filter", e), kernel = getFilterKernel(e.filter), defaults = kernel.defaults();
    if (!kernel.perPixel) throw new Error(`painting: filter ${e.filter} is not one that changes each texel on its own`);
    if (this.layerIsBlank(id)) throw new Error(`painting: filter: layer ${id} is blank`);
    for (const [k, v] of Object.entries(e.params)) {
      if (!Object.prototype.hasOwnProperty.call(defaults, k)) throw new Error(`painting: filter ${e.filter} has no parameter ${JSON.stringify(k)}`);
      if (typeof v !== typeof defaults[k] || v === null || (typeof v === "number" && !Number.isFinite(v))) throw new Error(`painting: filter ${e.filter}: ${k} is a ${typeof defaults[k]}`);
    }
    const changed = this._ask(pass, "filter", false, (root) => {
      const session = root.filterBegin(id, kernel.id);
      root.filterSetParams(session, e.params as Dict);
      return { ok: true as const, changed: root.filterCommit(session) };
    }).changed;
    if (changed) this._picDirty = "all";
    return { changed };
  }

  /** 照区号图填色（文件头的 fill）：这里只查 JSON 的样子。区号图是引用现成的那一份（每一格归谁），不另开内存，所以不记大小。 */
  private _fill(pass: WritePass, e: Dict, buffers: Buffers): { readonly texels: number; readonly changed: boolean } {
    if (Object.keys(e).some((k) => !["op", "layer", "color", "to"].includes(k)) || !(e.color === null || (typeof e.color === "string" && HEX_COLOR.test(e.color)))) throw new Error('painting: fill is { op, layer, color: "#rrggbb" | null, to }');
    const layerId = this._layerIn("fill", e), b = buffersOf("fill", buffers, FILL_BUFFERS), map = { ids: b.to, rects: regionRectsOf("fill.to", e.to) }, color = e.color === null ? null : rgbOfHex(e.color as string);
    const { texels, changed, rect } = this._ask(pass, "fill", false, (root) => fillByRegions(root, { layerId, map, regions: b.regions, color }));
    if (changed && rect) this._redraw(rect);
    return { texels, changed };
  }
  /** 照区号图搬 texel（文件头的 warp）：这里只查 JSON 的样子，区号图、行、图层的号由画画的 warpByRegions 查。样子不对 = 抛，一个字节都没写。 */
  private _warp(pass: WritePass, e: Dict, read: readonly WorkpieceBlob[], buffers: Buffers): void {
    if (Object.keys(e).some((key) => !["op", "filter", "to", "readable", "from"].includes(key))) throw new Error("painting: warp is { op, filter, to, readable, from? }");
    if (!isWarpFilter(e.filter)) throw new Error(SAYS_WARP_FILTER);
    const filter = e.filter, b = buffersOf("warp", buffers, WARP_BUFFERS);
    const to = { ids: b.to, rects: regionRectsOf("warp.to", e.to) }, readable = { ids: b.readable, rects: regionRectsOf("warp.readable", e.readable) };
    const source = "from" in e ? this._warpSource(e.from, read) : undefined;
    const { width, height } = this.size()!, bytes = mapBytes(to.ids, to.rects) + mapBytes(readable.ids, readable.rects) + b.kind.byteLength + b.read.byteLength + b.by.byteLength;
    if (bytes > NOTE_BUFFERS_OVER) this._opts.note?.(`warp ${(bytes / NOTE_BUFFERS_OVER).toFixed(1)} MB, ${b.kind.length} regions, canvas ${width} x ${height}`);
    const { rect } = this._ask(pass, "warp", false, (root) => warpByRegions(root, { to, rows: { kind: b.kind, read: b.read, by: b.by }, filter, readable, ...(source ? { source } : {}) }));
    if (rect) this._redraw(rect);
  }
  /** warp 的 from：源那一份画的装配根，和图层的配对表。只在这一次调用里用，不留着。 */
  private _warpSource(from: unknown, read: readonly WorkpieceBlob[]): { readonly root: WeebPaintBackend; readonly layers: readonly RegionWarpLayer[] } {
    if (!isDict(from) || Object.keys(from).some((key) => key !== "read" && key !== "layers") || typeof from.read !== "number" || !Number.isInteger(from.read) || !Array.isArray(from.layers)) throw new Error("painting: warp.from is { read, layers }");
    const other = from.read >= 0 && from.read < read.length ? read[from.read] : undefined;
    if (!(other instanceof Painting)) throw new Error(`painting: warp.from.read ${from.read} is not a painting handed in with this edit`);
    if (other === this) throw new Error("painting: warp.from.read is this painting");
    if (other._state !== "unfolded") throw new Error(`painting: the painting to read from is ${other._state}`);
    const layers = (from.layers as readonly unknown[]).map((row): RegionWarpLayer => {
      if (!isDict(row) || typeof row.from !== "number" || typeof row.to !== "number" || Object.keys(row).length !== 2) throw new Error("painting: a row of warp.from.layers is { from, to } of layer ids");
      return { from: row.from, to: row.to };
    });
    return { root: other._root!, layers };
  }

  /** 画布换大小（左上角不动）：叫装配根的裁剪。 */
  private _resize(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "width" && k !== "height") || !isSide(e.width) || !isSide(e.height)) throw new Error(`painting: resize is { op, width, height } of whole numbers from 1 to ${PAINTING_MAX_SIDE}`);
    const v = this._kernel!.layerTree!.view(), w = e.width, h = e.height;
    if (w === v.width && h === v.height) return;
    this._ask(pass, "resize", true, (root) => root.crop(0, 0, w, h));
  }

  /** id 这个图层。不是这张画的图层 = 抛。 */
  private _leaf(id: number): Leaf {
    const view = this._viewNow();
    type V = Leaf & { readonly isGroup?: boolean; readonly children?: readonly V[] };
    const find = (ns: readonly V[]): Leaf | null => { for (const n of ns) { if (n.isGroup) { const got = find(n.children ?? []); if (got) return got; } else if (n.id === id) return n; } return null; };
    const leaf = find(view.layers as unknown as readonly V[]);
    if (!leaf) throw new Error(`painting: ${id} is not a layer of this painting`);
    return leaf;
  }
  /** 画面上这一块要重新合成。 */
  private _redraw(rect: PaintingRect): void { this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect; }
  /** layer 这个图层的伪图层那一格（文件头「伪图层」）。要摊开着；不是这张画的图层 = 抛。不过元婴：它不是真相。 */
  pseudoLayer(layer: number): PseudoLayer {
    if (this._state !== "unfolded") throw new Error(`painting: pseudoLayer while ${this._state}`);
    if (!this._kernel!.layerTree!.leafById(layer)) throw new Error(`painting: pseudoLayer: ${layer} is not a layer of this painting`);
    return this._pseudo.of(layer);
  }
  /** 伪图层那一格现在的图落进图层（文件头 land_pseudo_layer）。落不成 = 抛，那一格照旧盖着。 */
  private _landPseudoLayer(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: land_pseudo_layer is { op, layer }");
    const layer = this._layerIn("land_pseudo_layer", e);
    if (!this._pseudo.shown().includes(layer)) throw new Error(`painting: land_pseudo_layer: nothing is shown on layer ${layer}`);
    const graphics = this._graphicsNow();
    if (!graphics || graphics.port.isLost) throw new Error("painting: no graphics to land a pseudo-layer with (the painting was made without one, or the graphics context is lost)");
    const v = this._kernel!.layerTree!.view(), w = this._pseudo.wrapped(layer, graphics, v.width, v.height);
    if (w) { this._ask(pass, "stroke", false, (root) => root.layerLand(coverOf(w))); this._redraw(w.box); }
    this._pseudo.of(layer).clear();
  }

  /** 合成时盖在图层上的：每一格伪图层（和它落进图层时交给装配根的是同一张）。图层这一刻不在了的那一格 = 不盖。 */
  private _covers(graphics: PaintingGraphics): Cover[] {
    const tree = this._kernel!.layerTree!, v = tree.view(), out: Cover[] = [];
    for (const layer of this._pseudo.shown()) {
      const w = tree.leafById(layer) ? this._pseudo.wrapped(layer, graphics, v.width, v.height) : null;
      if (w) out.push(coverOf(w));
    }
    return out;
  }

  /** 把拷出来的一份编成 ORA（装配根的 encodeFrozen）。合成图 = 同一刻的真相合成的，不盖伪图层，当场合成（root = 拷出它的那个装配根，现在的样子就是它；null = 手上没有）。
   *  没有合成好的字节（没有显卡接口、显卡画面丢了）= 图层照存，合成图和缩略图明写成透明的占位、说一句；不因此存不上（绘制工单第 58 刀）。 */
  private _encode(frozen: Frozen, root: WeebPaintBackend | null): Promise<Uint8Array> {
    const merged = () => {
      const m = root ? root.mergedImage() : this._mergedOf(frozen);
      if (!m) this._opts.warn("painting: no graphics to composite with, so this painting is saved with a transparent placeholder as its merged image and thumbnail; the layers are saved in full");
      return m;
    };
    return WeebPaintBackend.encodeFrozen(frozen, { merged, wroteWith: this._opts.wroteWith, warn: this._opts.warn, whenNoMergedImage: "write-transparent-placeholder" });
  }
  /** 收着的时候从拿着的那一份编：编好了字节留在 _folded，编不成 = 下次要字节再编。 */
  private _encodeFolded(frozen: Frozen, root: WeebPaintBackend | null): Promise<Uint8Array> {
    const p = this._folded = this._encode(frozen, root);
    p.then((b) => { if (this._folded === p) this._folded = b; }, () => { if (this._folded === p) this._folded = null; });
    return p;
  }
  /** 手上没有装配根时的合成图：照拿着的那一份合成（装配根的 mergedImageOf）。没有显卡接口、画面丢着 = null。 */
  private _mergedOf(frozen: Frozen): ReturnType<WeebPaintBackend["mergedImage"]> {
    const port = (this._graphics ?? this._opts.graphics?.())?.port;   // 不经 _graphicsNow：收着的不挂回调
    return port && !port.isLost ? WeebPaintBackend.mergedImageOf(frozen, port) : null;
  }
  private _dropFrozen(): void { this._frozen?.release(); this._frozen = null; }

  private _newSub(): HostedSubsteps {
    return new HostedSubsteps({
      onReset: () => this._onReset(),
      onUnrecoverable: (e) => this.distrust(`painting: the kernel failed to flip a step (${msgOf(e)})`),
    });
  }
  /** 建装配根时递给它的（照数据建、从字节开都是这一份）。 */
  private _injectFor(sub: HostedSubsteps): RootInject {
    return {
      stepHost: sub.host, maxLayers: PAINTING_MAX_LAYERS, maxSide: PAINTING_MAX_SIDE,
      gl: () => this._graphicsNow()?.port ?? null,
      compositorBytes: (nodes, w, h, background, rect) => this._root!.compositeToBytes(nodes, w, h, background, rect),   // 向下合并、存的时候要的合成：用它自己的栅格（和显示同一套）；没有显卡接口 = null
      hooks: {
        writeGate: () => (this._allow ? null : "only through document.asset.edit_blob"),
        onUnrecoverable: (e) => this.distrust(`painting: the kernel could not undo a failed write (${msgOf(e)})`),
      },
    };
  }
  /** 当场摊开：make 照递给它的建一个装配根。 */
  private _build(make: (inject: RootInject) => WeebPaintBackend): void {
    const sub = this._newSub();
    this._allow = true; this._loading = true;   // 装配根建的时候就把画装载进去
    let root: WeebPaintBackend;
    try { root = make(this._injectFor(sub)); } finally { this._allow = false; this._loading = false; }
    this._adopt(root, sub);
  }
  /** 接上建好的装配根：从这里起是摊开的。 */
  private _adopt(root: WeebPaintBackend, sub: HostedSubsteps): void {
    sub.attach(root.wp2, root.hostedSteps!);
    this._root = root; this._sub = sub;
    this._epoch++;
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
    this._state = "unfolded";
  }

  /** 放掉装配根：图块还给图块池。 */
  private _teardown(): void {
    this._pseudo.clear();
    this._allow = true; this._loading = true;
    try { this._root!.dispose(); } finally { this._allow = false; this._loading = false; }   // 放的时候它要换成一张空的：写门得开着
    this._unInvalidated?.(); this._unInvalidated = null;
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
    this._root = null; this._sub = null;
    this._epoch++;
    this._origin = null; this._latest = null;
  }

  /** 内核那边以前的步全部作废了：手上的字节都不认了（位置从头数起）。 */
  private _onReset(): void {
    if (this._loading) return;
    this._origin = null; this._latest = null;
    this._epoch++;
    this._picDirty = "all";
  }

  private _unfoldedSub(what: string): HostedSubsteps {
    if (!this._sub) throw new Error(`painting: ${what} while ${this._state}`);
    return this._sub;
  }

  private _heldAt(pos: number): Held | null {
    for (const h of [this._latest, this._origin]) if (h?.pos === pos) return h;
    return null;
  }

  /** 不许漏报，可以多报（大刀第四刀第 2 节）。上一次发布到现在 = 折回之前没发布的那一段 + 内核这边的。 */
  private _changes(since: "step" | "publish" | "mark"): { areas: readonly string[] } | null {
    const now = (this._sub?.changes(since === "publish" ? "asked" : since === "mark" ? "substep" : "step") ?? null) !== null;
    const carry = since === "publish" && this._pubCarry;
    if (since === "publish") this._pubCarry = false;
    return now || carry ? PICTURE_CHANGED : null;
  }
}

// ───── 一笔的手感（绘制工单第 23 刀，2026-12-12，Claude Fable 5.2）：画画内核的 StrokeCore 过手。和上面的 Painting 没有关系。
// 画画内核定的（stroke-core.ts 文件头，user 定的）：轨迹在屏幕上，笔尖在空间里——平滑（StrokeSmoother）和压感的平滑在屏幕上做；间距、走了多远在空间里量；
//   笔的大小落笔那一刻换成空间里的大小，一笔之内不变（换算归叫的人）。屏幕上平滑好的中心线怎么落到表面上、变成空间里的一条路 = 叫的人给的 placer（打射线、落密、断开都是它的事）。

/** 画画内核的一支笔的预设（和画画软件笔架上的一支是同一种记录：spacing、sizeCoeff、flowCoeff、opaCoeff、pressureGamma、pressureCurve、pressureLPF、taper、smooth……）。
 *  这里不看里面，原样交给内核的 resolveBrush（没写的照内核的缺省）。 */
export type KernelBrushPreset = NonNullable<NonNullable<Parameters<typeof resolveBrush>[0]>["preset"]>;
/** 空间里的一条路（内核 StrokePath 的样子）：count 个点，每个点 3 个坐标和一个压感；前 frozenCount 个点不会再变。 */
export interface StrokeFeelPath {
  readonly dim: 3;
  readonly count: number;
  coord(i: number, k: number): number;
  pressure(i: number): number;
  /** 第 i 个点和它前一个点之间不连（落点跳到了别处）：两头之间不插笔尖、这一段不算进走了多远。 */
  breakBefore(i: number): boolean;
  readonly frozenCount: number;
}
/** 把屏幕上平滑好的中心线落成空间里的一条路（内核 PathPlacer 的样子）。 */
export interface StrokeFeelPlacer {
  readonly dim: 3;
  /** 路的坐标里一个 texel 多大（空间里的长度）：间距最少半个、笔尖最小半个。内核每次走步都重新读，可以一笔当中变短（先叫 place 再读）。 */
  readonly unit: number;
  /** 中心线 = 屏幕上的 count 个点（cx、cy）和压感（cp），前 frozenCount 个不会再变。每次要走步之前叫一次；路上的点可以比中心线上的多。 */
  place(cx: readonly number[], cy: readonly number[], cp: readonly number[], count: number, frozenCount: number): StrokeFeelPath;
}
/** 屏幕上的一个输入点：位置（屏幕像素）、压感（0–1）、时间（毫秒；平滑只用这一个钟，null = 没有钟）。 */
export interface StrokeFeelSample { readonly x: number; readonly y: number; readonly pressure: number; readonly time: number | null }
export interface KernelStrokeFeel {
  add(sample: StrokeFeelSample): void;
  /** 到现在为止的笔尖，照先后：data 一颗 5 个数（x、y、z，直径，浓度 0–1）。前 frozen 颗已经定型：以后每次问（含抬笔之后）这几颗逐位不变。抬笔之后 frozen = count。 */
  tips(): { readonly count: number; readonly frozen: number; readonly data: Float64Array };
  /** 抬笔：平滑收尾、量总长（收笔渐细）。之后不再 add。 */
  finish(): void;
}
/** 开一笔的手感。size = 这一笔在空间里的直径（落笔那一刻定，一笔之内不变）；first = 落笔的那个点。 */
export function openKernelStrokeFeel(o: { readonly preset: KernelBrushPreset | null; readonly size: number; readonly placer: StrokeFeelPlacer; readonly first: StrokeFeelSample }): KernelStrokeFeel {
  if (!(o.size > 0 && Number.isFinite(o.size))) throw new Error(`stroke feel: size is a positive length (got ${o.size})`);
  const b = resolveBrush({ preset: o.preset, color: "#000000" });
  // 这支笔的平滑：一格一格的笔、跟手和防抖都是 0 = 不平滑；不然 = 内核的 resolveSmooth（scale 1：轨迹在屏幕上，死区本来就是屏幕像素）
  const smooth = b.pixelMode || (!b.streamline && !b.stabilization) ? {} : resolveSmooth(b.streamline, b.stabilization, 1);
  const core = new StrokeCore({ ...b, size: o.size }, o.first.x, o.first.y, o.first.pressure, smooth, o.first.time, o.placer);
  let finished = false;
  return {
    add(sample) { if (finished) throw new Error("stroke feel: add after finish"); core.extend(sample.x, sample.y, sample.pressure, sample.time); },
    tips() {
      const t = core.collect();
      if (t.dim !== 3) throw new Error(`stroke feel: the path is ${t.dim}-dimensional, not 3`);
      const data = new Float64Array(5 * t.count);   // 内核一颗 6 个数（x、y、z，直径，浓度，走了多远）：最后一个不交
      for (let i = 0; i < t.count; i++) { data[5 * i] = t.data[6 * i]; data[5 * i + 1] = t.data[6 * i + 1]; data[5 * i + 2] = t.data[6 * i + 2]; data[5 * i + 3] = t.data[6 * i + 3]; data[5 * i + 4] = t.data[6 * i + 4]; }
      return { count: t.count, frozen: finished ? t.count : t.frozenCount, data };
    },
    finish() { if (finished) return; finished = true; core.finish(); },
  };
}
