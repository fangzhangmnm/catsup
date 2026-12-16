// src/paint-blob/painting.ts —— 画的包装：一张画 = 一个 blob（大刀第二刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 新线里唯一 import 画画内核的文件（统筹批过的跨世界 import）；出去的 import 只指向 src/document-model/undo/index.ts 和 src/paint/kernel/（守卫在户口名单里）。
//   用内核的哪几个口 = test/paint-kernel-surface.test.ts 里新的线的那张表（绘制工单第 11 刀起两张表：老目录一张冻住，新的线一张）。
//
// 怎么接内核：
//   · 内核的工件 = PaintingWorkpiece（树模式）；步的去处 = HostedSteps（内核封好的一步交给我们，我们记成这一步里这张画封过的一步）。内核自己的 History 不用。
//   · 令牌由包装开、包装手里拿着一份：取消 = 令牌自己 cancel。
//   · 后门：内核的写门只在包装自己开令牌、装载（摊开 / 放掉）的那一下放行；别人直接 kernel.begin() = 内核抛 WriteRefusedError。
//   · 一步算不算内容，看内核封的那一步碰了哪些组件：只碰了选区 = 看法，别的 = 内容。
//   · 对撤销库说的只有「写在哪一块」（大刀第八刀第 2 节，edited 2026-11-23 by Claude Opus 5.5）：两块，"selection" 和 "picture"。
//     看法的令牌写之前报 "selection"，别的报 "picture"；变了的：只有选区 = ["selection"]，别的 = ["picture", "selection"]（分不清选区动没动，多报）。
//   · 变没变按位置算：内核现在停着的那一步，和这一步开头（或上一次发布）停着的是不是同一步；两个位置之间有没有内容的步。
//     位置之间的路要知道每一步的前一步和它是不是内容：自己记一张（_meta，摊开以来每封一步一行；作废 / 折回 / 放掉时清）。
// 字节：手上留两份 = 打开（或折回）时那份 + 最近编的那份，各记着是哪个位置的（撤销回到打开时的位置 = 原来那个对象，不再编）。
//
// 绘制工单第 11 刀（edited 2026-12-10 by Claude Fable 5.2；接口提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第六节，user 12-09 批）：
//   · 这种 blob 怎么新建、怎么改里面，词是它自己的（元婴的 document.asset.create_blob / editBlob 原样转手，不看）：
//       新建的 spec = { width, height, background? }（宽高 = 格，正整数）：一张空白的画，一个图层，已经摊开。
//         background = { color: "#rrggbb", visible }（绘制工单第 61 刀）= 这张画的背景的初值；不给 = 没有背景（不显示、没有颜色；和这之前存的画一样）。
//       改里面的 edit：
//         { op: "resize", width, height } —— 画布换大小，左上角不动：长大 = 多出来的是空白；裁小 = 右边、下面裁掉的 texel 丢掉（绘制工单第 29 刀，2026-12-13 Claude Opus 5.5：
//             重排压紧之后画布裁到占着的范围；原来只许往大长）。和现在一样大 = 什么都不做。裁小之前开着的一笔先落进图层（它攒的 coverage 可能在裁掉的那一块里）。
//             这张画现在不拿选区（三维里没有写画画选区的地方）；以后有了，裁小要像画画软件的 crop 一样把选区一起裁（selection.croppedTo）。
//       大块的数不在 edit 里（绘制工单第 82 刀，2026-12-15，Claude Fable 5.2；user 12-15 定）：edit 是纯 JSON，只写小的、结构化的那一半；大块的数走那条命令并行的 buffers
//         （名字 → 类型化数组），下面每种改法写明它要哪几个名字、各是哪一种。只收类型化数组，种类要对；多出来的名字、少了的名字、长度对不上 = 抛。
//         buffers 只读、只在这一次调用里用：这个文件不写它们、不留着它们的引用（要留的抄一份）。没写要 buffers 的改法 = buffers 得是空的。
//         稀疏的一批 texel 的地址一律 = (x, y) 两个一行的 Int32Array（画布坐标：列、行）。不用「y × 画布宽 + x」的一维序号过口：一笔当中画布可以长大，
//         长大之后同一个 texel 的序号就变了。一维序号只留在这个文件交给内核的 warpByTable 的那一步里面。整张画布的一张图（ofTexel）照行排，不算稀疏的一批。
//         { op: "land", layer, color, erase, pen } + buffers { texels: Int32Array, coverage: Float32Array } —— 一笔的一段（绘制工单第 23 刀，下面「开着的一笔」）：
//             layer = 落在哪个图层（layers() 交的 id；绘制工单第 32 刀起每一段点名，这个文件不读内核的 activeId）；texels = 这一段提到的 texel，两个一行；
//             coverage = 一个 texel 一个，这一笔到现在为止在那个 texel 上的总数（0–1）。没提到的 texel = 不变；提到了而总数不比已经攒的大 = 也不变（留大的）。
//             一段一条，不照图块分（图块是这个文件里面的事）。color = [r, g, b]（sRGB，0–1），erase = 橡皮，pen = 哪一支笔（一个字符串，叫的人自己的词，这里只比一不一样）。
//             没有一个 texel 的总数涨了 = 什么都不做。范围的检查（texel 在不在画布里、coverage 在不在 0–1）和并进去是同一个循环；查出不对 = 已经并进去的照原样退回、抛。
//         { op: "warp", filter } + buffers { dst: Int32Array, src: Float64Array, ofRow: Int32Array, clear: Int32Array, ofTexel: Int32Array } —— 照表搬 texel
//             （绘制工单第 16 刀，2026-12-12 Claude Opus 5.5；转给画画内核的 warpByTable，规矩在它的文件头）：
//             dst = 目的 texel，两个一行；src = 每一行的源坐标 (x, y)，两个一行，texel 中心 = 整数 + 0.5；ofRow = 每一行的区号；
//             clear = 清成空白的目的 texel，两个一行；ofTexel = 画布上每个 texel 的区号（长度 = 宽 × 高，照行排）；filter = "nearest" / "linear"。
//             一行只读区号和它一样的 texel。画的每个图层各做一遍，读的都是做之前的样子；一次 = 内核封的一步。表是空的 = 什么都不做。
//             表里有搬的行（dst 不是空的）= 开着的一笔先落进图层（它攒的 coverage 是照搬之前的位置记的）；只有清的（dst 是空的）= 不碰开着的一笔
//             （一笔当中笔碰到没有 uv 的 face：新得到位置的 texel 清成空白，这一笔接着画）。
//         { op: "warp", filter, from } + buffers { dst: Int32Array, src: Float64Array } —— 从另一份画照表搬进来（绘制工单第 28 刀，2026-12-13 Claude Fable 5.2；画画内核 warpByTable 的 source，规矩在它的文件头）：
//             from = { read, layers }：read = 源是那条命令的 read 点名的第几样（document.asset.edit_blob 的 read；元婴递来的内容对象，这里认它是不是一份摊开着的画）；
//             layers = 图层的配对表，一行 { from: 源的图层 id, to: 这份画的图层 id }，或者 { from, new: { name, mode, opacity, visible } } = 在这份画最上面新建一层再搬进去
//             （新建和搬是同一个令牌 = 内核封的一步；现在的那个图层不换）。图层 id = layers() 交的那个 id。照什么规矩配不归这里（绘制系统的 layer-pairing.ts）。
//             dst（两个一行）照这份画的画布，src（两个一行）照源那份画的画布（两份的大小可以不一样）；源坐标落在源的画布外面 = 那个目的 texel 成空白。没有 ofRow / ofTexel / clear：
//             要清别的图层上的这些 texel，叫的人先叫一次只有清的 warp。只写配对表里列的目的图层；目的 texel 的新值换掉原来的（不是叠上去）。
//             源那份画只读：不开它的令牌、不写它；搬走的是值，这次调用之后这份画不留着它的任何引用。源那份画有开着的一笔 = 抛（那一笔还没落进图层，读到的会少一笔）。
//         图层的四种改法（绘制工单第 32 刀，2026-12-14 Claude Fable 5.2；转给画画内核图层树现成的写法，一次 = 内核封的一步；图层 = 树上的一叶，id = layers() 交的那个）：
//         { op: "layer_add", name, above? } —— 新建一个空的图层：above = 排在哪个图层（或者图层组）的正上面、和它同一级；不给 = 整张画的最上面。交回 { layer: 新图层的 id }。
//             内核有图层数的上限（64）；到了 = 抛。
//         { op: "layer_remove", layer } —— 删一个图层。最后一个图层不许删 = 抛。开着的一笔先落进图层（它可能正落在这一层上）。
//         { op: "layer_set", layer, name?, visible?, opacity? } —— 改名、看不看得见、不透明度（0–1）：给了哪一样改哪一样；和现在一样的不写。一样都没给 = 抛。
//         { op: "layer_move", layer, to } —— 换先后：to = 在它那一级里从下往上第几个（0 = 最底下）。已经在那里 = 什么都不做。
//         { op: "background_set", color?, visible? } —— 改这张画的背景（绘制工单第 61 刀；下面「画的背景」）：color = "#rrggbb"，visible = 眼睛；给了哪一样改哪一样，
//             和现在一样的不写。一样都没给 = 抛。一次 = 内核封的一步（进撤销）。
//         第一期不露：混合模式、剪贴蒙版、锁透明、图层组（内核都有；老的 ORA 里带着的照原样合成、原样存）。
//         { op: "filter", layer, filter, params } —— 调一个图层的颜色（绘制工单第 63 刀，2026-12-15 Claude Opus 5.5；算法 = 画画内核的 backend/filters，和画画软件的调色同一份）：
//             filter = 内核滤镜的 id，只收 TEXEL_FILTERS 里的（一个 texel 的新值只看它自己的旧值，所以能一个图块一个图块地算，手上不拿整张画布）；
//             params = 那个滤镜自己的参数（内核的键名），没写的 = 内核的缺省；多出来的键、类型不对 = 抛。参数只有几个数、几个点，所以不要 buffers。
//             曲线、色带这两种参数是一个对象（第 76 刀），里面的样子由绘制系统的命令查：内核碰到读不懂的会当成不变，这里不重查一遍。
//             空白的 texel（alpha 0）一个字节不动；alpha 都不动。开着的一笔先落进图层（要读这一层的像素）。交回 { texels: 变了的 texel 有几个 }；一个都没变 = 什么也没记。
//             留下来的东西 = 变了的图块的旧样子（最多这一层有的图块，不比画布大）。
//         { op: "layer_split", layer, parts: [{ color: "#rrggbb", name }, …] } —— 把一个图层按颜色拆成几个（绘制工单第 64 刀，2026-12-15 Claude Opus 5.5）：
//             原来的那个图层没有了，原地换成几个新的图层（parts 的先后 = 从下往上），看不看得见、不透明度、混合模式照抄原来的。每个不是空白的 texel 整个（RGBA 一个字节不改）
//             归颜色最近的那一个 part（内核的 partitionByNearest：直接比 sRGB 的三个数），所以几层合起来和原来那一层逐字节一样。没有 texel 归它的 part 不建图层。
//             不到两个 part 有 texel = 没有可拆的：什么也没写，交回空的一串。交回 { layers: [{ part: 第几个, layer: 新图层的 id, texels }] }（从下往上）。
//             拆了之后超过图层数的上限 = 抛。开着的一笔先落进图层。一个图块一个图块地分，手上只留有 texel 的那几块。
//             拆成哪几种颜色归叫的人定；想要一个建议 = 读法 layerColors(图层, 几种)（内核的 clusterColors）。
//       都要画摊开着；样子不对、画还收着 = 抛（那条命令被拒，文档不变）。
//   · 开着的一笔（绘制工单第 23 刀，2026-12-12，Claude Fable 5.2；工单第四节「第 23 刀」和末尾「第 23 刀做出来的样子」）：
//       同一步里 pen 一样、layer 一样的几条 land 续成一笔。这一笔攒着的 coverage 在这个文件手上（画布坐标，256 见方一块），每个 texel 留大的——
//       叫的人交的是「到现在为止的总数」（绘制系统先用 strokeCoverageAt 读已经攒了多少、接着攒，只交涨了的 texel），总数只会涨，所以留大的 = 换成新的总数。这里不认识 max、over。
//       两条命令之间内核的令牌不开着、档口不开着：画布长大（resize）、清 texel（只有清的 warp）随时能做；开着的一笔只盖在显示上（合成时当一张薄层递给内核，和档口预览同一种输入）。
//       封口 = 落进图层，内核封的一步（档口的 host 方式；混合、橡皮都是画画内核的规矩）：这一步收口（seal）时；来了 pen 不一样、layer 不一样的 land 时；抄一份（clone）之前。
//       退回记号 = 照账退（每条 land 记着它改了的 texel 和原来的数）；退到这一步开头 = 这一笔没有了，图层没被写过。
//       往这里加一种会读图层的像素、会挪 texel 的改法 = 开头先 _flushStroke()（开着的一笔先落进图层）；长大的 resize、只有清的 warp 不用。
//   · 落层和合成要画画内核的显卡接口：建的时候照口递进来（PaintingOpts.graphics；浏览器里的那一个由 app 壳建，Node 里 = 内核自带的软件的那一个）。这个文件不碰浏览器的全局。
//       没递 = 落不了层（抛）、交不出合成好的图（picture() = null）。
//   · picture() = 内核合成的那一份（只合成、不上屏的 GLBoard），不再是「只认一层、抄那一层」的过渡做法。合成好的像素在手上留一份，只重读变了的那一块；
//       pictureChangedSince(serial) 答「从那一份到现在画面上变了的矩形」（给显示：只重传改到的那一块）。撤销、重做、画布长大 = 整张。
//   · 和渲染引擎共用一块显卡画面（绘制工单第 14 刀，2026-12-10，Claude Fable 5.2）：递进来的显卡接口带着 textureOf = 它建在别人的显卡画面上。
//       pictureOnGraphics() 交合成好的那张图在那块画面上的贴图：只合成，不读回，手上不留字节。没带 textureOf（Node 里软件的那一个）= null，照旧用 picture()。
//       合成和读回分开记：合成好的那一份的号（serial）两个口共用；字节那一份只在有人叫 picture() 时才重读。
//   · 存成 ORA 时 mergedimage.png（和从它缩的缩略图）= 编的那一刻 picture() 的字节（绘制工单第 37 刀，2026-12-14，Claude Opus 5.5）：摊开着存、折回、抄一份三处
//       都在内核还在手上时抄一份（_mergedNow），和拷出的数据一起拿着。不 defringe（内核的编码器写之前自己填）；没有显卡接口 = 明写占位那一项、说一句（第 58 刀）。
//       显卡画面丢了又恢复：内核的显卡接口广播（onInvalidated），这里把合成好的那一份记成整张要重合成；内核自己从内存里的图块重建。
//   · 图层栈里可以有这一版的画画内核读不了的节点（绘制工单第 58 刀，2026-12-15，Claude Fable 5.2；内核 v0.15.0 的 ORA 4）：别的程序、更新的版本写的图层和元素。
//       「哪些节点是图层」只问内核的 PaintingView（_viewNow / _readable）：layers()、合成的输入、档口的那一层都只走读得了的；这个文件不自己走内核的图层树。
//       读不了的节点 = unreadableNodes()（只读：GUID、元素名、名字、原因、排在它下面的图层有几个）；不能画、不能改，存的时候内核原样写回。
//       给外面看的同级位置（siblingCount、layer_move 的 to）只数读得了的图层和组；换成内核的位置（整个图层栈，连读不了的节点在内）只在 _placeOf。
//       往这个文件加一处要走图层的地方 = 从 _readable() 走。
//   · 画的背景（绘制工单第 61 刀，2026-12-15，Claude Fable 5.2；内核 v0.15.0 的 PaintingBackground；user 12-15：「以画为准，单一真相，三维不写额外的逻辑，就是画给你的是什么就是什么」）：
//       一张画 = 一个不是像素的背景（一个颜色、一个眼睛）+ 图层。背景住内核（进文件、进撤销），这个文件只转手：读 = background()，改 = background_set。
//       合成时把内核的背景原样递给 GLBoard.composite：眼睛开着而且有颜色 = 最底下垫这个颜色，picture() 交出去的整张不透明；不然 = 保留 alpha（没画的地方 alpha 是 0）。
//       这个文件不另传底色（composite 的 docBg 一直是 null）。拿到合成好的图的人怎么读 alpha（三维的显示：alpha 不到一半 = 洞）不归这里。
//   · 这个文件是新的线里碰画画内核的唯一一处，所以「一笔的手感」（内核的 StrokeCore、resolveBrush、resolveSmooth；绘制工单第 23 刀）也从这里交出去：
//       文件末尾的 openKernelStrokeFeel。它和一张画没有关系（不认识图层、blob、撤销），只是经这里过手；绘制系统把它换成 paint.stroke 的笔尖（src/systems/paint/stroke-feel.ts）。

import type { WorkpieceBlob, BlobInside, BlobHost, BlobKind, WritePass, Numbers } from "../document-model/undo/index.ts";
import { PaintingWorkpiece, type PaintingData } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { HostedSteps, StepOrderError } from "../paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { WriteToken } from "../paint/kernel/src/backend/workpiece/workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import { encodeDocToOra, paintingDataToEncodeDoc, decodeOraToPainting } from "../paint/kernel/src/backend/ora.ts";
/** 交给 ORA 编码器的合成好的字节（编码器的 mergedBytes 那一格的样子）。 */
type OraMerged = { readonly data: Uint8ClampedArray; readonly w: number; readonly h: number };
import { StrokeSession, type StrokeSessionDeps } from "../paint/kernel/src/backend/stroke-session.ts";
import { PaintingView } from "../paint/kernel/src/backend/workpiece/painting-view.ts";
import { GLBoard } from "../paint/kernel/src/shell/gl-board.ts";
import type { DocNode } from "../paint/kernel/src/backend/gl/gl-doc-bridge.ts";
import type { Gl2Port, ExternalTexture } from "../paint/kernel/src/common/gl2-port.ts";
import { BrowserGl2Port } from "../paint/kernel/src/shell/browser-gl2-port.ts";
import { StrokeCore } from "../paint/kernel/src/backend/stroke-core.ts";
import { resolveBrush } from "../paint/kernel/src/common/resolved-brush.ts";
import { resolveSmooth } from "../paint/kernel/src/common/smooth-defaults.ts";
import { warpByTable } from "../paint/kernel/src/backend/plugins/warp-by-table.ts";
import { getFilterKernel } from "../paint/kernel/src/backend/filters/index.ts";
import { clusterColors, partitionByNearest } from "../paint/kernel/src/backend/algorithms/color-cluster.ts";

/** 在别人的显卡画面上建画画内核的显卡接口（绘制工单第 14 刀：和渲染引擎共用一块画面）。gl 由叫的人给（app 壳从渲染引擎拿：这个文件不碰浏览器的全局）；
 *  新的线里别的文件不 import 内核，所以经这里拿。交回的接口的 wrapExternal 收的是这块画面上的贴图（{ gl: WebGLTexture, w, h, prec: "u8" }）。
 *  textureOf = 内核合成好的一张图背后的贴图对象（宿主直接拿它取样，不读回）。内核每次碰显卡之前自己把依赖的状态设好；宿主那边自己作废它记着的状态。 */
export function sharedPaintingPort(gl: WebGL2RenderingContext): { readonly port: Gl2Port; readonly textureOf: (composited: Composited) => unknown } {
  const port = BrowserGl2Port.fromContext(gl);
  return { port, textureOf: (composited) => port.glTextureOf(composited) };
}
/** 内核合成好的一张图（显卡接口上的一个帧缓冲；只在这个文件和显卡接口之间过手）。 */
type Composited = Parameters<Gl2Port["readPixels"]>[0];

/** 一个图层给外面看的几样（layers()）。id 只在这一份画里有意思。 */
export interface PaintingLayer { readonly id: number; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean }
/** 图层栈里这一版的画画内核读不了的一个节点（绘制工单第 58 刀；内核的 ORA 4）：不是图层，不合成、不能画、不能改；存的时候内核原样写回。
 *  above = 整个图层栈照合成的先后摊平之后，排在它下面的图层有几个（0 = 在所有图层下面）。tag = 文件里那个元素的名字；why = 内核说的原因。 */
export interface PaintingUnreadableNode { readonly guid: string; readonly tag: string; readonly name: string; readonly why: string; readonly above: number }
/** 一张画的背景给外面看的两样（background()）：color = "#rrggbb"，没有颜色 = null（这时眼睛开着也垫不出东西）；visible = 眼睛。 */
export interface PaintingBackgroundView { readonly color: string | null; readonly visible: boolean }
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
type Rgb = [number, number, number];
const rgbOfHex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hexOfRgb = (c: Rgb): string => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
/** 一个图层里的一种代表色（layerColors()）：texels = 不是空白的 texel 里归它的有几个。 */
export interface PaintingLayerColor { readonly color: string; readonly texels: number }
/** layer_split 建出来的一个图层：part = 叫的人给的第几个。 */
export interface PaintingSplitLayer { readonly part: number; readonly layer: number; readonly texels: number }
/** 画布上的一个矩形（格）。 */
export interface PaintingRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** 画画内核的显卡接口，和「一张薄层怎么交给它」（真的显卡和软件的显卡各收一种形态，所以包这一步跟着接口走）。建画的人照口递进来。 */
export interface PaintingGraphics {
  readonly port: Gl2Port;
  /** 把一张薄层包成这个显卡接口上的一张和画布一样大的图。pixels = 矩形 rect 里的像素（预乘 RGBA、每通道 8 位、照行排、第 0 行在上），矩形外面是透明的。
   *  交回的图只在 free() 之前有效；可以同时包着几张（开着的一笔一直包着一张，中间还会包别的）。
   *  put = 把这张图上的一个矩形换成给的像素（同一种格式；开着的一笔每一段只传新碰到的那一块）。 */
  wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number): WrappedThinLayer;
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
  /** 画画内核的显卡接口（第一次要用时才叫）。没给、交回 null = 落不了层、交不出合成好的图。 */
  readonly graphics?: () => PaintingGraphics | null;
}

/** 一张画的图块在显卡上最多几块（画画内核的图块池惰性增长的顶；一块 256 格见方、每格 4 个字节，1024 块 = 256 MB）。 */
const BOARD_MAX_TILES = 1024;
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
type BufferKind = Int32ArrayConstructor | Float32ArrayConstructor | Float64ArrayConstructor;
/** buffers 里恰好是 kinds 点名的这几个名字、各是点名的那一种类型化数组；多了、少了、种类不对 = 抛。 */
function buffersOf<T extends { readonly [name: string]: BufferKind }>(what: string, buffers: Buffers, kinds: T): { readonly [K in keyof T]: InstanceType<T[K]> } {
  const says = () => `painting: ${what} takes buffers { ${Object.keys(kinds).map((k) => `${k}: ${kinds[k].name}`).join(", ")} }`;
  for (const name of Object.keys(buffers)) if (!Object.prototype.hasOwnProperty.call(kinds, name)) throw new Error(`${says()}; there is no ${JSON.stringify(name)}`);
  for (const name of Object.keys(kinds)) if (!(buffers[name] instanceof kinds[name])) throw new Error(`${says()}; ${name} is ${buffers[name] === undefined ? "missing" : `a ${buffers[name].constructor.name}`}`);
  return buffers as unknown as { readonly [K in keyof T]: InstanceType<T[K]> };
}
const NO_BUFFERS: Buffers = Object.freeze({});
/** 改法 filter 收的内核滤镜：都是一个 texel 的新值只看它自己的旧值（一个图块一个图块地算，结果和整张一起算一样）。
 *  往这里加一种之前先看它的 bake 是不是这样：马赛克、网点的格子是照整块区域的左上角排的，不能按图块算，不许直接加。 */
const TEXEL_FILTERS: ReadonlySet<string> = new Set(["hsb", "colorBalance", "curves", "gradientMap"]);
const isSide = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= PAINTING_MAX_SIDE;
const unionRect = (a: PaintingRect, b: PaintingRect): PaintingRect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

/** 一张薄层的像素：矩形 rect 里每个 texel 的 coverage（at：矩形里的列、行）乘上颜色，预乘、每通道 8 位、照行排。 */
function thinLayerPixels(rect: PaintingRect, color: readonly number[], at: (cx: number, cy: number) => number): Uint8Array {
  const px = new Uint8Array(4 * rect.w * rect.h), r = color[0], g = color[1], b = color[2];
  for (let cy = 0; cy < rect.h; cy++) for (let cx = 0; cx < rect.w; cx++) {
    const c = at(cx, cy), o = 4 * (cy * rect.w + cx);
    px[o] = Math.round(r * c * 255); px[o + 1] = Math.round(g * c * 255); px[o + 2] = Math.round(b * c * 255); px[o + 3] = Math.round(c * 255);
  }
  return px;
}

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

/** 两块的名字，和变了的两种报法。 */
const AREA_SELECTION = "selection", AREA_PICTURE = "picture";
const ONLY_SELECTION: readonly string[] = Object.freeze([AREA_SELECTION]);
const PICTURE_TOO: readonly string[] = Object.freeze([AREA_PICTURE, AREA_SELECTION]);
const areasOf = (content: boolean) => ({ areas: content ? PICTURE_TOO : ONLY_SELECTION });

/** 这一步里这张画封过的一步。 */
interface Seen { readonly step: UndoStep; readonly content: boolean }
/** 一份记录 = 这一步里封过、还在的那几步打成一捆（旧到新）。 */
interface Bundle { readonly steps: readonly UndoStep[] }
/** 手上的一份字节：是哪个位置的。 */
interface Held { readonly bytes: Uint8Array; readonly pos: number }

/** 开着的一笔攒着的 coverage 一块多大（texel）；一块的名字 = 行 × STROKE_TILE_KEY + 列。 */
const STROKE_TILE = 256, STROKE_TILE_KEY = 65536;
/** 开着的一笔（文件头）。 */
interface OpenStroke {
  readonly pen: string;
  /** 落在哪个图层（叶的 id）。 */
  readonly layer: number;
  readonly color: readonly [number, number, number];
  readonly erase: boolean;
  /** 攒着的 coverage：一块 STROKE_TILE 见方，照行排。 */
  readonly tiles: Map<number, Float32Array>;
  /** 有 coverage 的 texel 围着的矩形。 */
  box: PaintingRect | null;
  /** 包在显卡上的那一张（和画布一样大；没有 = 下一次要用时照 box 整块包）、包的时候画布多大、还没传上去的那一块。 */
  wrap: WrappedThinLayer | null; wrapW: number; wrapH: number;
  stale: PaintingRect | null;
}
/** 这一步里开着的一笔的账（退回记号照它退）：开了一笔；一条 land 改了的 texel（at：两个一行，这个文件自己的一份）、它们原来的数（prev）、围着它们的矩形和原来的 box；一笔封口了（内核那一步由 _open 的账退）。 */
type StrokeLog =
  | { readonly t: "start" }
  | { readonly t: "land"; readonly rect: PaintingRect; readonly at: Int32Array; readonly prev: Float32Array; readonly box: PaintingRect | null }
  | { readonly t: "flush"; readonly stroke: OpenStroke };
/** 一条 land 并进去的头 count 个 texel 退回原来的数（at：两个一行；prev：一个 texel 一个）。倒着退：同一个 texel 提到两次时回到最早的那个数。 */
function restoreCoverage(tiles: Map<number, Float32Array>, at: Int32Array, prev: Float32Array, count: number): void {
  for (let i = count - 1; i >= 0; i--) {
    const x = at[2 * i], y = at[2 * i + 1], tile = tiles.get(Math.floor(y / STROKE_TILE) * STROKE_TILE_KEY + Math.floor(x / STROKE_TILE));
    if (tile) tile[(y % STROKE_TILE) * STROKE_TILE + (x % STROKE_TILE)] = prev[i];
  }
}
/** 合成时盖在图层上的一张薄层（内核 GLBoard.composite 收的那一种）。 */
type Overlay = NonNullable<Parameters<GLBoard["composite"]>[3]>[number];
/** 内核的 PaintingView 交的节点（只用到的那几样）。view.layers = 这一版读得了的图层和组；view.stackNodes、locateNode 的 siblings = 整个图层栈，
 *  里面多一种「读不了的节点」（内核的 ViewUnreadable：isUnreadable = true，不是图层，不合成、不能画、不能改）。 */
type ViewShape = { readonly id: number; readonly isGroup: boolean; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean;
  readonly children?: readonly ViewShape[]; readonly pixels?: unknown };
type StackShape = { readonly id: number; readonly guid: string; readonly isUnreadable?: true; readonly isGroup?: boolean; readonly stackChildren?: readonly StackShape[];
  readonly unreadable?: { readonly tag: string; readonly why: string; readonly name?: string } };
/** 档口要的一层（只用到的那几样）。 */
type Leaf = { readonly id: number; readonly lockAlpha: boolean; readonly pixels: { readonly docW: number; readonly docH: number; forEachTile(cb: (tx: number, ty: number, pixels: Uint8ClampedArray) => void): void }; applyRegionDiff(x: number, y: number, w: number, h: number, px: Uint8ClampedArray): { tx: number; ty: number }[] };

const BLANK_1x1: PaintingData = { width: 1, height: 1, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }] };
const NO_BYTES = new Uint8Array(0);
const msgOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class Painting implements WorkpieceBlob {
  /** 格式名恒为 ora（大刀第五刀第 1 节）。 */
  readonly format = "ora";
  private _state: "folded" | "unfolding" | "unfolded" | "released" = "folded";
  private readonly _opts: PaintingOpts;
  /** 收着时的字节（折回时还在编 = 那个 Promise）。 */
  private _folded: Uint8Array | Promise<Uint8Array> | null;
  /** 折回时编还没好 / 编失败：拿着定好的样子，再摊开直接用它。 */
  private _foldData: PaintingData | null = null;
  /** 和 _foldData 同一刻合成好的字节（编进 ORA 的 mergedimage.png；绘制工单第 37 刀）。那一刻没有显卡接口 = null。 */
  private _foldMerged: OraMerged | null = null;
  /** 内核的 PaintingView（_viewNow；跟着内核换）。 */
  private _view: { readonly k: PaintingWorkpiece; readonly view: PaintingView } | null = null;
  private _unfolding: Promise<void> | null = null;
  private _kernel: PaintingWorkpiece | null = null;
  private _steps: HostedSteps | null = null;
  private _host: BlobHost | null = null;
  private _tok: WriteToken | null = null;
  private _tokView = false;
  private _allow = false;
  private _loading = false;
  /** 内核现在停在哪一步（每次挪完照抄 HostedSteps.cursorStepId；封新的一步时它是那一步的前一步）。 */
  private _pos = 0;
  /** 摊开以来每封一步一行：前一步是谁、是不是内容。 */
  private _meta = new Map<number, { readonly prev: number; readonly content: boolean }>();
  private _open: Seen[] = [];
  private _marks: number[] = [];
  /** 开着的一笔；这一步里它的账；每个记号立的时候账有多长（和 _marks 一样长）；上一次发布以来它动过。 */
  private _stroke: OpenStroke | null = null;
  private _log: StrokeLog[] = [];
  private _logMarks: number[] = [];
  private _strokePub = false;
  /** 上一次发布时停在哪；作废过 = 位置的账断了，下一次发布照「内容变了」报。 */
  private _pubPos = 0;
  private _pubUnknown = false;
  /** 折回之前没发布的那一段（折回清了位置的账）。 */
  private _pubCarry: boolean | null = null;
  /** 这一步里作废过：这一步的账断了，照「内容变了」报。 */
  private _stepUnknown = false;
  private _origin: Held | null = null;
  private _latest: Held | null = null;
  /** 位置的账换了一代（作废 / 折回 / 放掉）：编到一半的那份不记。 */
  private _epoch = 0;
  /** 只合成、不上屏的画板（第一次落层、第一次要合成好的图时才建；放掉内核时拆）。 */
  private _board: GLBoard | null = null;
  private _graphics: PaintingGraphics | null = null;
  /** 合成好的那一份：在显卡上的那张图（归内核，下一次合成之前有效）和它的号；画面上还没重新合成的那一块（"all" = 整张）。 */
  private _frame: { readonly f: Composited; readonly width: number; readonly height: number } | null = null;
  private _picSerial = 0;
  private _picDirty: PaintingRect | "all" | null = "all";
  /** 读回来的字节留的那一份（不预乘、行从上到下）；合成好的那一份里还没读回来的那一块。只有 picture() 用。 */
  private _pic: { width: number; height: number; rgba: Uint8Array } | null = null;
  private _readDirty: PaintingRect | "all" | null = "all";
  /** 摘掉挂在显卡接口上的「画面丢了又恢复」的回调。 */
  private _unInvalidated: (() => void) | null = null;
  /** 每重读一次记一条：这一次之后是第几份、重读的是哪一块（null = 整张）。 */
  private _picLog: { readonly serial: number; readonly rect: PaintingRect | null }[] = [];
  readonly inside: BlobInside<Bundle>;

  /** 从字节建回来：收着的，不解码。 */
  constructor(ora: Uint8Array, opts: PaintingOpts) {
    this._opts = opts;
    this._folded = ora === NO_BYTES ? null : ora;
    const self = this;
    this.inside = {
      bind(h) { if (self._host) throw new Error("painting: bound to a blobs twice"); self._host = h; },
      markRefusal: () => (this._tok?.open ? "painting: a stroke is still open (lift the pen first)" : null),
      mark: () => { this._marks.push(this._open.length); this._logMarks.push(this._log.length); },
      rewindTo: (k) => this._rewindTo(k),
      seal: () => this._seal(),
      swap: (rec) => this._swap(rec),
      bytes: (rec) => { let n = 32; if (this._steps) for (const s of rec.steps) n += this._steps.bytes(s); return n; },
      dispose: (rec) => { if (this._steps) for (const s of rec.steps) this._steps.drop(s); },
      changes: (since) => this._changes(since === "mark" ? "step" : since),   // 最近一个记号到现在：照这一步开头到现在答（多报，不漏；上岸表第 112 件）
      edit: (pass, edit, read, buffers) => this._edit(pass, edit, read, buffers),
    };
  }

  /** 新的一张空画，已经摊开。background = 背景的初值（不给 = 没有背景：不显示、没有颜色）。 */
  static blank(width: number, height: number, opts: PaintingOpts, background?: { readonly color: string; readonly visible: boolean }): Painting {
    const p = new Painting(NO_BYTES, opts);
    p._build({ width, height, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }], ...(background ? { background: { color: background.color, visible: background.visible } } : {}) });
    return p;
  }

  get state(): "folded" | "unfolding" | "unfolded" | "released" { return this._state; }
  /** 读的面：摊开着才有，别的时候 null。只许读。 */
  get kernel(): PaintingWorkpiece | null { return this._state === "unfolded" ? this._kernel : null; }

  /** 画布多大（格）；没摊开 = null。 */
  size(): { readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const v = this._kernel!.layerTree!.view();
    return { width: v.width, height: v.height };
  }

  /** 这张画的图层（树上的每一叶，从最底下到最上面）：id、名字、混合模式、不透明度、看不看得见。没摊开 = null。只读（绘制工单第 28 刀：绘制系统照它配两份画的图层）。 */
  layers(): readonly PaintingLayer[] | null {
    if (this._state !== "unfolded") return null;
    const out: PaintingLayer[] = [];
    const walk = (ns: readonly ViewShape[]): void => { for (const n of ns) { if (n.isGroup) walk(n.children ?? []); else out.push({ id: n.id, name: n.name, mode: n.mode, opacity: n.opacity, visible: n.visible }); } };
    walk(this._readable());
    return out;
  }

  /** 图层栈里这一版读不了的节点（没有 = 空）。没摊开 = null。只读。 */
  unreadableNodes(): readonly PaintingUnreadableNode[] | null {
    if (this._state !== "unfolded") return null;
    const out: PaintingUnreadableNode[] = [];
    let below = 0;
    const walk = (ns: readonly StackShape[]): void => { for (const n of ns) {
      if (n.isUnreadable) out.push({ guid: n.guid, tag: n.unreadable?.tag ?? "", name: n.unreadable?.name ?? "", why: n.unreadable?.why ?? "", above: below });
      else if (n.isGroup) walk(n.stackChildren ?? []);
      else below++;
    } };
    walk(this._viewNow().stackNodes as unknown as readonly StackShape[]);
    return out;
  }

  /** 这张画的背景（文件头「画的背景」）。没摊开 = null。只读。 */
  background(): PaintingBackgroundView | null {
    if (this._state !== "unfolded") return null;
    const b = this._viewNow().background;
    return { color: b.color ?? null, visible: b.visible };
  }

  /** id 这个图层所在的那一级有几个节点（layer_move 的 to 从 0 到这个数减一）。没摊开、不是这张画的图层 = 0。只读。 */
  siblingCount(id: number): number { return this._state === "unfolded" ? this._placeOf(id)?.siblings.length ?? 0 : 0; }

  /** 这张画现在合成好的样子（给显示用）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。交回的那一份像素是手上留着的，下一次问之前有效，不许改。
   *  没摊开、没有显卡接口、显卡画面丢了 = null。一步开着时 = 含这一步写的。
   *  合成是画画内核的事（只合成、不上屏的 GLBoard；绘制工单第 11 刀接上）。serial = 这一份的号：像素每变一次换一个。 */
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
    if (!this._graphics) this._graphics = this._opts.graphics?.() ?? null;
    const textureOf = this._graphics?.textureOf;
    if (!textureOf) return null;
    const frame = this._composited();
    if (!frame) return null;
    return { width: frame.width, height: frame.height, onGraphics: textureOf(frame.f), serial: this._picSerial };
  }
  /** 合成好的那一份：有没重新合成的那一块 = 现在合成，换一个号、记进账。没摊开、没有显卡接口、显卡画面丢了 = null。 */
  private _composited(): { readonly f: Composited; readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const board = this._boardOf();
    if (!board || this._graphics!.port.isLost) return null;
    const v = this._kernel!.layerTree!.view(), width = v.width, height = v.height;
    if (this._frame && (this._frame.width !== width || this._frame.height !== height)) this._picDirty = "all";
    const dirty = this._picDirty;
    if (dirty !== null || !this._frame) {
      board.markContentDirty();
      const f = board.composite({ layers: this._docNodes(), width, height, background: this._viewNow().background }, null, [], this._overlays());   // 背景原样递（文件头「画的背景」）；底色不另传
      if (!f) return null;
      this._frame = { f, width, height };
      this._picDirty = null;
      const rect = dirty === "all" || dirty === null ? null : dirty;
      this._readDirty = rect === null || this._readDirty === "all" ? "all" : this._readDirty ? unionRect(this._readDirty, rect) : rect;
      this._picLog.push({ serial: ++this._picSerial, rect });
      if (this._picLog.length > PICTURE_LOG_MAX) this._picLog.shift();
    }
    return this._frame;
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
      let data = this._foldData, bytes: Uint8Array | null = null;
      if (!data) {
        try {
          bytes = await this._folded!;
          const d = await decodeOraToPainting(new Blob([bytes as BlobPart]));
          data = (d as { data?: PaintingData }).data ?? (d as unknown as PaintingData);
        } catch (e) {
          if (this._state === "unfolding") this._state = "folded";
          throw new Error(`painting: cannot unfold (${msgOf(e)})`, { cause: e });
        }
      }
      if (this._state !== "unfolding") throw new Error(`painting: ${this._state} while unfolding`);
      this._build(data);
      if (bytes) this._origin = { bytes, pos: 0 };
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
    if (this._tok?.open || this._stroke) return "painting: a stroke is still open";
    const live = this._steps!.liveCount();
    if (live > 0) return `painting: the history still holds ${live} of its steps`;
    return null;
  }

  /** 折回。不能 = 抛，什么都没动。 */
  fold(): void {
    const why = this.foldRefusal();
    if (why) throw new Error(why);
    if (this._state === "folded") return;
    const held = this._heldAt(this._steps!.cursorStepId());
    const carry = this._pubDiff();
    if (held) { this._folded = held.bytes; this._foldData = null; this._foldMerged = null; }
    else {
      const data = this._kernel!.exportData(), merged = this._mergedNow();
      this._foldData = data; this._foldMerged = merged;
      const p = this._encode(data, merged);
      this._folded = p;
      p.then((b) => { if (this._folded === p) { this._folded = b; this._foldData = null; this._foldMerged = null; } }, (e) => this._opts.warn(`painting: encoding on fold failed, keeping the pixels in memory (${msgOf(e)})`));
    }
    this._pubCarry = carry === null ? this._pubCarry : (this._pubCarry ?? false) || carry;
    this._teardown();
    this._state = "folded";
  }

  /** 写的面：这一步里要改里面。交回画画内核的令牌；拿着它写内核的组件，画完自己 commit 或 cancel。 */
  begin(pass: WritePass, label: string, opts?: { view?: boolean }): WriteToken {
    if (this._state !== "unfolded") throw new Error(`painting: begin while ${this._state}`);
    if (this._kernel!.tokenOpen) throw new Error("painting: a token is already open (commit or cancel it first)");
    if (!this._host) throw new Error("painting: not in any blobs");
    const view = opts?.view === true;
    this._host.beforeWrite(pass, view ? AREA_SELECTION : AREA_PICTURE, label);
    let t: WriteToken;
    this._allow = true;
    try { t = this._kernel!.begin(label); } finally { this._allow = false; }
    this._tok = t; this._tokView = view;
    return t;
  }

  /** 这张画的状态不可信：里面的步全部作废，整条历史作废。 */
  distrust(why: string): void {
    if (this._state === "released") throw new Error("painting: distrust after release");
    const inStep = !!this._tok?.open || this._open.length > 0 || this._marks.length > 0 || this._log.length > 0;
    if (this._tok?.open) this._tok.abandon();
    this._tok = null;
    this._forgetStroke();
    if (this._steps) this._steps.clear();   // → _onReset
    if (inStep) this._stepUnknown = true;
    this._host?.voidHistory(why);
  }

  toBytes(): Promise<Uint8Array> {
    if (this._state === "released") return Promise.reject(new Error("painting: toBytes after release"));
    if (this._state !== "unfolded") {
      if (this._folded) return Promise.resolve(this._folded);
      return this._encode(this._foldData!, this._foldMerged);
    }
    if (this._tok?.open || this._stroke) return Promise.reject(new Error("painting: toBytes while a stroke is open"));
    const pos = this._steps!.cursorStepId();
    const held = this._heldAt(pos);
    if (held) return Promise.resolve(held.bytes);
    const epoch = this._epoch;
    return this._encode(this._kernel!.exportData(), this._mergedNow()).then((b) => {
      if (this._epoch === epoch) this._latest = { bytes: b, pos };
      return b;
    });
  }

  /** 抄一份（大刀第二十三刀第 4 节）：样子 = 调的那一下的样子，格式名一样，新的没有历史、没放进任何 Blobs，新的那一份一律收着。
   *  摊开着 = 照内核现在的样子拷出一份只读数据（exportData 当场拷出像素），新的那一份拿着它收着、不当场建内核（第二十四刀第 0 节）；
   *  收着 / 正在摊开 = 共用收着的那一份（ora 字节交进来之后不再改；还在编的那份数据只读，摊开时内核把像素抄进自己的图块）。
   *  抄不了 = 抛：笔没抬（令牌开着）、已经放掉了。 */
  clone(): Painting {
    if (this._state === "released") throw new Error("painting: clone after release");
    const p = new Painting(NO_BYTES, this._opts);
    if (this._state === "unfolded") {
      if (this._tok?.open) throw new Error("painting: clone while a stroke is open (lift the pen first)");
      this._flushStroke();   // 抄的是含这一笔的样子：开着的一笔先落进图层
      p._foldData = this._kernel!.exportData(); p._foldMerged = this._mergedNow();
      return p;
    }
    if (this._foldData) { p._foldData = this._foldData; p._foldMerged = this._foldMerged; }
    else if (this._folded instanceof Uint8Array) p._folded = this._folded;
    else throw new Error("painting: clone of a painting with nothing folded");
    return p;
  }

  memoryBytes(): number {
    const f = this._folded instanceof Uint8Array ? this._folded.byteLength : 0;
    if (this._state !== "unfolded") return f + (this._foldData ? this._foldData.width * this._foldData.height * 4 * this._foldData.nodes.length : 0);
    const k = this._kernel!, v = k.layerTree!.view();
    return f + (this._latest?.bytes.byteLength ?? 0) + v.width * v.height * 4 * k.layerTree!.countLeaves();
  }

  release(): void {
    if (this._state === "released") throw new Error("painting: released twice");
    if (this._state === "unfolded") this._teardown();
    this._state = "released";
    this._folded = null; this._foldData = null; this._foldMerged = null; this._origin = null; this._latest = null;
  }

  // ---- 内部 ----

  /** 只合成、不上屏的画板：第一次要用时建。没有显卡接口 = null。 */
  private _boardOf(): GLBoard | null {
    if (this._board) return this._board;
    if (!this._graphics) this._graphics = this._opts.graphics?.() ?? null;
    if (!this._graphics || this._graphics.port.isLost) return null;
    this._board = new GLBoard(this._graphics.port, BOARD_MAX_TILES);
    // 显卡画面丢了又恢复：合成好的那张图没了（内核的画板自己从内存里的图块重建）。记成整张要重新合成；显示那一头由渲染引擎全部重拿时再问到这里。
    this._unInvalidated = this._graphics.port.onInvalidated(() => { this._frame = null; this._picDirty = "all"; if (this._stroke) this._stroke.wrap = null; });   // 开着的一笔包着的那一张跟着没了：下一次照手上的 coverage 重包
    return this._board;
  }
  /** 内核的图层树 → 合成的输入（每个图层带它现在的像素）。 */
  private _docNodes(): DocNode[] {
    const conv = (ns: readonly ViewShape[]): DocNode[] => ns.map((n): DocNode => {
      if (n.isGroup) return { isGroup: true, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, children: conv(n.children ?? []) } as DocNode;
      return { isGroup: false, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, pixels: n.pixels } as DocNode;   // pixels：这个图层没有像素 = 内核抛
    });
    return conv(this._readable());
  }
  /** 内核的 PaintingView：一个内核一份（它自己跟着内核的每次改动更新）。画的包装里「哪些节点是图层」只问它，不自己走内核的图层树。 */
  private _viewNow(): PaintingView {
    const k = this._kernel!;
    if (!this._view || this._view.k !== k) this._view = { k, view: new PaintingView(k) };
    return this._view.view;
  }
  /** 这一版读得了的图层和组（读不了的节点不在里面）。 */
  private _readable(): readonly ViewShape[] { return this._viewNow().layers as unknown as readonly ViewShape[]; }

  /** 改里面（document.asset.edit_blob 转进来的）。词见文件头。 */
  private _edit(pass: WritePass, edit: unknown, read: readonly WorkpieceBlob[] = [], buffers: Buffers = NO_BUFFERS): null | { readonly layer: number } | { readonly texels: number } | { readonly layers: readonly PaintingSplitLayer[] } {
    if (this._state !== "unfolded") throw new Error(`painting: edit while ${this._state}`);
    if (!isDict(edit)) throw new Error('painting: edit is { op: "resize" | "land" | "warp" | "filter" | "layer_add" | "layer_remove" | "layer_set" | "layer_move" | "layer_split" | "background_set", … }');
    if (edit.op === "land") { this._land(pass, edit, buffers); return null; }
    if (edit.op === "warp") { if ("from" in edit) this._warpFrom(pass, edit, read, buffers); else this._warp(pass, edit, buffers); return null; }
    if (Object.keys(buffers).length) throw new Error(`painting: ${String(edit.op)} takes no buffers`);
    if (edit.op === "resize") { this._resize(pass, edit); return null; }
    if (edit.op === "filter") return this._filter(pass, edit);
    if (edit.op === "layer_add") return this._layerAdd(pass, edit);
    if (edit.op === "layer_remove") { this._layerRemove(pass, edit); return null; }
    if (edit.op === "layer_set") { this._layerSet(pass, edit); return null; }
    if (edit.op === "layer_move") { this._layerMove(pass, edit); return null; }
    if (edit.op === "layer_split") return this._layerSplit(pass, edit);
    if (edit.op === "background_set") { this._backgroundSet(pass, edit); return null; }
    throw new Error(`painting: edit.op ${JSON.stringify(edit.op)} is not "resize", "land", "warp", "filter", "layer_add", "layer_remove", "layer_set", "layer_move", "layer_split" or "background_set"`);
  }

  // ---- 图层的四种改法（文件头）：都是「开一个令牌、叫内核图层树的一个写法、收口」。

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
  /** 一个令牌里做一件事；抛了 = 令牌取消、再抛。picture = 合成好的图变没变。 */
  private _inToken<T>(pass: WritePass, label: string, picture: boolean, fn: () => T): T {
    const token = this.begin(pass, label);
    let out: T;
    try { out = fn(); } catch (err) { token.cancel(); throw err; }
    token.commit();
    if (picture) this._picDirty = "all";
    return out;
  }
  private _layerAdd(pass: WritePass, e: Dict): { readonly layer: number } {
    if (Object.keys(e).some((k) => k !== "op" && k !== "name" && k !== "above") || typeof e.name !== "string" || e.name === "") throw new Error("painting: layer_add is { op, name (not empty), above? }");
    const tree = this._kernel!.layerTree!, name = e.name, above = e.above;
    if (above !== undefined && (typeof above !== "number" || !tree.nodeById(above))) throw new Error(`painting: layer_add.above ${String(above)} is not a layer or a group of this painting`);
    const active = tree.view().activeId;
    try {
      return this._inToken(pass, "layer_add", false, () => {
        if (above !== undefined) tree.setActive(above);   // 内核的 addLayer 插在「现在的那个」的同一级、正上面
        const leaf = above !== undefined ? tree.addLayer(name) : tree.addLayerTop(name);
        if (!leaf) throw new Error("painting: this painting cannot hold another layer");
        return { layer: leaf.id };
      });
    } finally { if (active !== null && tree.nodeById(active)) tree.setActive(active); }   // 内核的「现在的那个」不归这个文件用，照原样放回去
  }
  private _layerRemove(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer")) throw new Error("painting: layer_remove is { op, layer }");
    const id = this._layerIn("layer_remove", e), tree = this._kernel!.layerTree!;
    if (tree.countLeaves() <= 1) throw new Error("painting: the last layer of a painting cannot be removed");
    this._flushStroke();   // 开着的一笔可能正落在这一层上：先落进图层
    this._inToken(pass, "layer_remove", true, () => { if (!tree.removeLayer(id)) throw new Error(`painting: layer ${id} could not be removed`); });
  }
  private _layerSet(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => !["op", "layer", "name", "visible", "opacity"].includes(k))) throw new Error("painting: layer_set is { op, layer, name?, visible?, opacity? }");
    const id = this._layerIn("layer_set", e), tree = this._kernel!.layerTree!, now = tree.leafById(id)!;
    const { name, visible, opacity } = e;
    if (name === undefined && visible === undefined && opacity === undefined) throw new Error("painting: layer_set gives none of name, visible, opacity");
    if (name !== undefined && (typeof name !== "string" || name === "")) throw new Error("painting: layer_set.name is a string that is not empty");
    if (visible !== undefined && typeof visible !== "boolean") throw new Error("painting: layer_set.visible is true or false");
    if (opacity !== undefined && (typeof opacity !== "number" || !(opacity >= 0 && opacity <= 1))) throw new Error("painting: layer_set.opacity is a number from 0 to 1");
    const writes: (readonly ["name" | "visible" | "opacity", unknown])[] = [];
    if (name !== undefined && name !== now.name) writes.push(["name", name]);
    if (visible !== undefined && visible !== now.visible) writes.push(["visible", visible]);
    if (opacity !== undefined && opacity !== now.opacity) writes.push(["opacity", opacity]);
    if (!writes.length) return;
    this._inToken(pass, "layer_set", writes.some(([k]) => k !== "name"), () => { for (const [k, v] of writes) if (!tree.setLayerProp(id, k, v)) throw new Error(`painting: layer ${id} could not be changed`); });
  }
  private _layerMove(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "layer" && k !== "to")) throw new Error("painting: layer_move is { op, layer, to }");
    const id = this._layerIn("layer_move", e), tree = this._kernel!.layerTree!, place = this._placeOf(id)!, to = e.to;
    if (typeof to !== "number" || !Number.isInteger(to) || to < 0 || to >= place.siblings.length) throw new Error(`painting: layer_move.to is a whole number from 0 to ${place.siblings.length - 1} (the place among its siblings, from the bottom)`);
    if (to === place.index) return;
    this._inToken(pass, "layer_move", true, () => { if (!tree.moveLayer(id, place.stack[to] - place.stack[place.index])) throw new Error(`painting: layer ${id} could not be moved`); });
  }

  /** 一个图层里最有代表的几种颜色（最多 count 种），占的 texel 多的在前；空的图层 = 空。只读：开着的一笔还没落进图层的不算。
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
  /** 把一个图层按颜色拆成几个（文件头 layer_split）：先分好，再一个令牌里换图层、写像素。 */
  private _layerSplit(pass: WritePass, e: Dict): { readonly layers: readonly PaintingSplitLayer[] } {
    const says = "painting: layer_split is { op, layer, parts: [{ color: \"#rrggbb\", name (not empty) }, …] }";
    if (Object.keys(e).some((k) => !["op", "layer", "parts"].includes(k)) || !Array.isArray(e.parts) || !e.parts.length) throw new Error(says);
    const parts = (e.parts as readonly unknown[]).map((p) => {
      if (!isDict(p) || Object.keys(p).some((k) => k !== "color" && k !== "name") || typeof p.color !== "string" || !HEX_COLOR.test(p.color) || typeof p.name !== "string" || p.name === "") throw new Error(says);
      return { color: rgbOfHex(p.color), name: p.name };
    });
    const id = this._layerIn("layer_split", e), tree = this._kernel!.layerTree!;
    this._flushStroke();
    const tiles: { readonly part: number; readonly tx: number; readonly ty: number; readonly side: number; readonly px: Uint8ClampedArray }[] = [];
    const { texels } = this._partition(id, parts.map((p) => p.color), (part, tx, ty, side, px) => tiles.push({ part, tx, ty, side, px }));
    const used = parts.map((_, i) => i).filter((i) => texels[i] > 0);
    if (used.length < 2) return { layers: [] };
    const active = tree.view().activeId;
    return this._inToken(pass, "layer_split", true, () => {
      const made = tree.explodeLeaf(id, used.map((i) => ({ data: new Uint8ClampedArray(0), name: parts[i].name })), { x: 0, y: 0, w: 0, h: 0 });   // 先换成几个空的图层，像素下面一块一块写
      if (!made) throw new Error("painting: this painting cannot hold that many layers");
      const ids = made.map((l) => l.id), leaves = ids.map((x) => this._leaf(x));
      for (const t of tiles) leaves[used.indexOf(t.part)].applyRegionDiff(t.tx * t.side, t.ty * t.side, t.side, t.side, t.px);
      if (active !== null && active !== id) tree.setActive(active);   // 内核的「现在的那个」不归这个文件用：还在就照原样放回去
      return { layers: used.map((part, i) => ({ part, layer: ids[i], texels: texels[part] })) };
    });
  }

  /** 改背景（文件头「画的背景」）：一个令牌里写内核的背景部件。开着的一笔不用先落进图层（背景不是图层的像素）。 */
  private _backgroundSet(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "color" && k !== "visible")) throw new Error("painting: background_set is { op, color?, visible? }");
    const { color, visible } = e, bg = this._kernel!.background, now = bg.view();
    if (color === undefined && visible === undefined) throw new Error("painting: background_set gives neither color nor visible");
    if (color !== undefined && (typeof color !== "string" || !HEX_COLOR.test(color))) throw new Error('painting: background_set.color is "#rrggbb"');
    if (visible !== undefined && typeof visible !== "boolean") throw new Error("painting: background_set.visible is true or false");
    const setColor = color !== undefined && color !== now.color, setVisible = visible !== undefined && visible !== now.visible;
    if (!setColor && !setVisible) return;
    this._inToken(pass, "background_set", true, () => { if (setColor) bg.setColor(color as string); if (setVisible) bg.setVisible(visible as boolean); });
  }

  /** 调一个图层的颜色（文件头 filter）：先逐个图块算好，有变了的才开令牌写。样子不对 = 抛，一个字节都没写。 */
  private _filter(pass: WritePass, e: Dict): { readonly texels: number } {
    if (Object.keys(e).some((k) => !["op", "layer", "filter", "params"].includes(k)) || typeof e.filter !== "string" || !isDict(e.params)) throw new Error("painting: filter is { op, layer, filter, params }");
    if (!TEXEL_FILTERS.has(e.filter)) throw new Error(`painting: filter.filter ${JSON.stringify(e.filter)} is not one of ${[...TEXEL_FILTERS].join(", ")}`);
    const id = this._layerIn("filter", e), kernel = getFilterKernel(e.filter), defaults = kernel.defaults();
    for (const [k, v] of Object.entries(e.params)) {
      if (!Object.prototype.hasOwnProperty.call(defaults, k)) throw new Error(`painting: filter ${e.filter} has no parameter ${JSON.stringify(k)}`);
      if (typeof v !== typeof defaults[k] || v === null || (typeof v === "number" && !Number.isFinite(v))) throw new Error(`painting: filter ${e.filter}: ${k} is a ${typeof defaults[k]}`);
    }
    const params = { ...defaults, ...e.params };
    this._flushStroke();
    const leaf = this._leaf(id), changed: { readonly tx: number; readonly ty: number; readonly side: number; readonly out: Uint8ClampedArray }[] = [];
    let texels = 0, mask: Uint8Array | null = null, out: Uint8ClampedArray | null = null;
    leaf.pixels.forEachTile((tx, ty, px) => {
      const n = px.length >> 2, side = Math.sqrt(n);
      if (!mask) mask = new Uint8Array(n);
      if (!out) out = new Uint8ClampedArray(px.length);
      for (let i = 0; i < n; i++) mask[i] = px[4 * i + 3] ? 255 : 0;   // 空白的 texel 不碰：不然调对比会往空白里写颜色
      kernel.bake(px, out, params, mask, side, side);
      let m = 0;
      for (let o = 0; o < px.length; o += 4) if (out[o] !== px[o] || out[o + 1] !== px[o + 1] || out[o + 2] !== px[o + 2] || out[o + 3] !== px[o + 3]) m++;
      if (m) { changed.push({ tx, ty, side, out }); out = null; texels += m; }
    });
    if (changed.length) this._inToken(pass, "filter", true, () => { for (const t of changed) leaf.applyRegionDiff(t.tx * t.side, t.ty * t.side, t.side, t.side, t.out); });
    return { texels };
  }

  /** 照表搬 texel：一个令牌里叫画画内核的 warpByTable。样子不对 = 抛，一个字节都没写。 */
  private _warp(pass: WritePass, e: Dict, buffers: Buffers): void {
    const k = this._kernel!, v = k.layerTree!.view(), W = v.width, H = v.height, N = W * H;
    if (Object.keys(e).some((key) => key !== "op" && key !== "filter")) throw new Error("painting: warp is { op, filter } with buffers { dst, src, ofRow, clear, ofTexel }");
    const filter = e.filter;
    if (filter !== "nearest" && filter !== "linear") throw new Error('painting: warp.filter is "nearest" or "linear"');
    const { dst, src, ofRow, clear, ofTexel } = buffersOf("warp", buffers, { dst: Int32Array, src: Float64Array, ofRow: Int32Array, clear: Int32Array, ofTexel: Int32Array });
    if (dst.length & 1 || clear.length & 1) throw new Error("painting: warp's dst and clear are two whole numbers (x, y) per texel");
    const moved = dst.length >> 1, cleared = clear.length >> 1, rows = moved + cleared;
    if (src.length !== dst.length) throw new Error("painting: warp's src is two finite numbers per row of dst");
    if (ofRow.length !== moved) throw new Error("painting: warp's ofRow is one region per row of dst");
    if (ofTexel.length !== N) throw new Error(`painting: warp's ofTexel is one region per texel of the canvas (${W} x ${H})`);
    if (rows === 0) return;
    // 交给内核的那一份表（一维序号只在这里）：搬的行在前，清的行在后（源坐标 NaN、区号 −1）。范围的检查折在这一个循环里；这时还没开令牌，抛了 = 一个字节都没写。
    const D = new Int32Array(rows), S = new Float64Array(2 * rows), R = new Int32Array(rows);
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < rows; i++) {
      const from = i < moved ? dst : clear, j = i < moved ? i : i - moved, x = from[2 * j], y = from[2 * j + 1];
      if (x < 0 || y < 0 || x >= W || y >= H) throw new Error(`painting: warp row ${i}: texel (${x}, ${y}) is outside the canvas (${W} x ${H})`);
      D[i] = y * W + x;
      if (i < moved) {
        const sx = src[2 * i], sy = src[2 * i + 1];
        if (sx - sx !== 0 || sy - sy !== 0) throw new Error(`painting: warp row ${i}: the source (${sx}, ${sy}) is not two finite numbers`);
        S[2 * i] = sx; S[2 * i + 1] = sy; R[i] = ofRow[i];
      } else { S[2 * i] = NaN; S[2 * i + 1] = NaN; R[i] = -1; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (moved) this._flushStroke();   // 有搬的行：开着的一笔攒的 coverage 是照搬之前的位置记的，先落进图层。只有清的 = 不碰它（文件头）
    const token = this.begin(pass, "warp");
    try { warpByTable(k, { dst: D, src: S, regions: { ofTexel, ofRow: R } }, filter); }   // ofTexel 原样递：内核只在这一次调用里读它
    catch (err) { token.cancel(); throw err; }
    token.commit();
    const rect: PaintingRect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect;
  }

  /** 从另一份画照表搬进来（文件头 warp 的 from）。样子不对 = 抛，一个字节都没写。源那份画只在这个函数里用，不留着。 */
  private _warpFrom(pass: WritePass, e: Dict, read: readonly WorkpieceBlob[], buffers: Buffers): void {
    const k = this._kernel!, v = k.layerTree!.view(), W = v.width, H = v.height;
    if (Object.keys(e).some((key) => !["op", "filter", "from"].includes(key))) throw new Error("painting: warp from another painting is { op, filter, from } with buffers { dst, src }");
    const { filter, from } = e;
    if (filter !== "nearest" && filter !== "linear") throw new Error('painting: warp.filter is "nearest" or "linear"');
    const { dst, src } = buffersOf("warp from another painting", buffers, { dst: Int32Array, src: Float64Array });
    if (dst.length & 1) throw new Error("painting: warp's dst is two whole numbers (x, y) per texel");
    if (src.length !== dst.length) throw new Error("painting: warp's src is two finite numbers per row of dst");
    const moved = dst.length >> 1, D = new Int32Array(moved);   // 交给内核的一维序号只在这里
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < moved; i++) {
      const x = dst[2 * i], y = dst[2 * i + 1], sx = src[2 * i], sy = src[2 * i + 1];
      if (x < 0 || y < 0 || x >= W || y >= H) throw new Error(`painting: warp row ${i}: texel (${x}, ${y}) is outside the canvas (${W} x ${H})`);
      if (sx - sx !== 0 || sy - sy !== 0) throw new Error(`painting: warp row ${i}: the source (${sx}, ${sy}) is not two finite numbers`);
      D[i] = y * W + x;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (!isDict(from) || Object.keys(from).some((key) => key !== "read" && key !== "layers") || typeof from.read !== "number" || !Number.isInteger(from.read) || !Array.isArray(from.layers)) throw new Error("painting: warp.from is { read, layers }");
    const other = from.read >= 0 && from.read < read.length ? read[from.read] : undefined;
    if (!(other instanceof Painting)) throw new Error(`painting: warp.from.read ${from.read} is not a painting handed in with this edit`);
    if (other === this) throw new Error("painting: warp.from.read is this painting");
    if (other._state !== "unfolded") throw new Error(`painting: the painting to read from is ${other._state}`);
    if (other._tok?.open || other._stroke) throw new Error("painting: the painting to read from has a stroke open");
    const sourceLeaves = new Set(other.layers()!.map((l) => l.id)), ownLeaves = new Set(this.layers()!.map((l) => l.id)), taken = new Set<number>();
    type Row = { readonly from: number; readonly to: number | null; readonly fresh: { readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean } | null };
    const rows: Row[] = [];
    for (const row of from.layers as readonly unknown[]) {
      if (!isDict(row) || Object.keys(row).some((key) => key !== "from" && key !== "to" && key !== "new") || ("to" in row) === ("new" in row)) throw new Error("painting: a row of warp.from.layers is { from, to } or { from, new }");
      if (typeof row.from !== "number" || !sourceLeaves.has(row.from)) throw new Error(`painting: warp.from.layers: ${String(row.from)} is not a layer of the painting to read from`);
      if ("to" in row) {
        if (typeof row.to !== "number" || !ownLeaves.has(row.to)) throw new Error(`painting: warp.from.layers: ${String(row.to)} is not a layer of this painting`);
        if (taken.has(row.to)) throw new Error(`painting: warp.from.layers: layer ${row.to} of this painting is listed twice`);
        taken.add(row.to); rows.push({ from: row.from, to: row.to, fresh: null });
      } else {
        const n = row.new;
        if (!isDict(n) || Object.keys(n).some((key) => !["name", "mode", "opacity", "visible"].includes(key)) || typeof n.name !== "string" || typeof n.mode !== "string" || typeof n.opacity !== "number" || !(n.opacity >= 0 && n.opacity <= 1) || typeof n.visible !== "boolean") throw new Error("painting: warp.from.layers: new is { name, mode, opacity (0 to 1), visible }");
        rows.push({ from: row.from, to: null, fresh: { name: n.name, mode: n.mode, opacity: n.opacity, visible: n.visible } });
      }
    }
    if (moved === 0 || rows.length === 0) return;
    if (new Set(D).size !== moved) throw new Error("painting: warp's dst lists a texel twice");
    this._flushStroke();   // 开着的一笔先落进图层（文件头：会读图层的像素、会挪 texel 的改法）
    const tree = k.layerTree!, active = v.activeId;
    const token = this.begin(pass, "warp");
    try {
      const pairs: { from: number; to: number }[] = [];
      for (const row of rows) {
        if (row.to !== null) { pairs.push({ from: row.from, to: row.to }); continue; }
        const leaf = tree.addLayerTop(row.fresh!.name);
        if (!leaf) throw new Error("painting: this painting cannot hold another layer");
        if (row.fresh!.mode !== leaf.mode) tree.setLayerProp(leaf.id, "mode", row.fresh!.mode);
        if (row.fresh!.opacity !== leaf.opacity) tree.setLayerProp(leaf.id, "opacity", row.fresh!.opacity);
        if (row.fresh!.visible !== leaf.visible) tree.setLayerProp(leaf.id, "visible", row.fresh!.visible);
        pairs.push({ from: row.from, to: leaf.id });
      }
      if (active !== null && tree.view().activeId !== active) tree.setActive(active);   // 新建图层会把「现在的那个图层」换成新的那一层：换回去（笔照旧画在原来那一层）
      warpByTable(k, { dst: D, src }, filter, { painting: other._kernel!, layers: pairs });   // src 原样递：内核只在这一次调用里读它
    } catch (err) { token.cancel(); throw err; }
    token.commit();
    this._picDirty = rows.some((r) => r.to === null) ? "all" : this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }) : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /** 画布换大小（左上角不动）：每个图层换一份新尺寸的像素、树上的宽高，一个令牌（和画画软件的裁剪同一批动词）。 */
  private _resize(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "width" && k !== "height") || !isSide(e.width) || !isSide(e.height)) throw new Error(`painting: resize is { op, width, height } of whole numbers from 1 to ${PAINTING_MAX_SIDE}`);
    const k = this._kernel!, v = k.layerTree!.view(), w = e.width, h = e.height;
    if (w === v.width && h === v.height) return;
    if (w < v.width || h < v.height) this._flushStroke();   // 裁小：开着的一笔攒的 coverage 可能落在裁掉的那一块里，先落进图层
    const token = this.begin(pass, "resize");
    try {
      k.layerTiles.resizeAllLeaves((_id, lp) => lp.cropped(0, 0, w, h));
      if (w !== v.width) k.layerTree!.setTreeProp("width", w);
      if (h !== v.height) k.layerTree!.setTreeProp("height", h);
    } catch (err) { token.cancel(); throw err; }
    token.commit();
    this._picDirty = "all";
  }

  /** id 这个图层（档口要的那一层）。不是这张画的图层 = 抛。 */
  private _leaf(id: number): Leaf {
    const view = this._viewNow();
    type V = Leaf & { readonly isGroup?: boolean; readonly children?: readonly V[] };
    const find = (ns: readonly V[]): Leaf | null => { for (const n of ns) { if (n.isGroup) { const got = find(n.children ?? []); if (got) return got; } else if (n.id === id) return n; } return null; };
    const leaf = find(view.layers as unknown as readonly V[]);
    if (!leaf) throw new Error(`painting: ${id} is not a layer of this painting`);
    return leaf;
  }
  /** 一笔的一段：并进开着的一笔（文件头「开着的一笔」）。pen 和开着的那一笔不一样 = 开着的那一笔先落进图层。 */
  private _land(pass: WritePass, e: Dict, buffers: Buffers): void {
    if (Object.keys(e).some((key) => !["op", "color", "erase", "pen", "layer"].includes(key))) throw new Error("painting: land is { op, layer, color, erase, pen } with buffers { texels, coverage }");
    const layer = this._layerIn("land", e);
    const color = e.color, erase = e.erase, pen = e.pen;
    if (!Array.isArray(color) || color.length !== 3 || color.some((c) => typeof c !== "number" || !(c >= 0 && c <= 1))) throw new Error("painting: land.color is [r, g, b], each from 0 to 1");
    if (typeof erase !== "boolean") throw new Error("painting: land.erase is true or false");
    if (typeof pen !== "string") throw new Error("painting: land.pen is a string");
    const { texels, coverage } = buffersOf("land", buffers, { texels: Int32Array, coverage: Float32Array });
    const n = coverage.length;
    if (texels.length !== 2 * n) throw new Error("painting: land's texels is two whole numbers (x, y) per number of coverage");
    if (n === 0) return;
    if (!this._boardOf()) throw new Error("painting: no graphics to land a stroke with (the painting was made without one, or the graphics context is lost)");
    if (!this._host) throw new Error("painting: not in any blobs");
    const open = this._stroke, joins = !!open && open.pen === pen && open.layer === layer;
    if (joins && (open!.erase !== erase || open!.color.some((c, i) => c !== color[i]))) throw new Error("painting: land with the pen of the open stroke but another color or erase");
    this._host.beforeWrite(pass, AREA_PICTURE, "stroke");
    // 并进去：续着开着的那一笔 = 写在它的图块上；不然 = 写在一份新的图块上，查完了、有涨了的 texel 才换上去（那时开着的那一笔才落进图层）。
    //   范围的检查折在这一个循环里（工单第 82 刀）：查出不对 = 已经并进去的照 at / prev 退回、抛，和没叫过一样。at / prev 是这个文件自己的，记进账里；buffers 不留。
    const v = this._kernel!.layerTree!.view(), W = v.width, H = v.height;
    const tiles = joins ? open!.tiles : new Map<number, Float32Array>(), at = new Int32Array(2 * n), prev = new Float32Array(n);
    let m = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, lastKey = -1, tile: Float32Array | undefined, wrong: string | null = null;
    for (let i = 0; i < n; i++) {
      const x = texels[2 * i], y = texels[2 * i + 1], c = coverage[i];
      if (x < 0 || y < 0 || x >= W || y >= H) { wrong = `painting: land texel ${i}: (${x}, ${y}) is outside the canvas (${W} x ${H})`; break; }
      if (!(c >= 0 && c <= 1)) { wrong = `painting: land coverage ${i}: ${c} is not a number from 0 to 1`; break; }
      const key = Math.floor(y / STROKE_TILE) * STROKE_TILE_KEY + Math.floor(x / STROKE_TILE), j = (y % STROKE_TILE) * STROKE_TILE + (x % STROKE_TILE);
      if (key !== lastKey) { tile = tiles.get(key); lastKey = key; }
      const old = tile ? tile[j] : 0;
      if (!(c > old)) continue;
      if (!tile) tiles.set(key, tile = new Float32Array(STROKE_TILE * STROKE_TILE));
      tile[j] = c; at[2 * m] = x; at[2 * m + 1] = y; prev[m] = old; m++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (wrong !== null) { if (joins) restoreCoverage(tiles, at, prev, m); throw new Error(wrong); }
    if (m === 0) return;
    let s = open;
    if (!joins || !s) {
      if (open) this._flushStroke();
      s = this._stroke = { pen, layer, color: [color[0] as number, color[1] as number, color[2] as number], erase, tiles, box: null, wrap: null, wrapW: 0, wrapH: 0, stale: null };
      this._log.push({ t: "start" });
    }
    const rect: PaintingRect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    this._log.push({ t: "land", rect, at: m === n ? at : at.slice(0, 2 * m), prev: m === n ? prev : prev.slice(0, m), box: s.box });
    s.box = s.box ? unionRect(s.box, rect) : rect;
    s.stale = s.stale ? unionRect(s.stale, rect) : rect;
    this._strokePub = true;
    this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect;
  }

  /** 开着的、落在 layer 这个图层上的 pen 这一笔在这些 texel 上已经攒了多少 coverage（0–1；cells = 一个 texel 两个数：列、行；照 cells 的先后）。没有开着的一笔、开着的不是这支笔、不在这一层 = 全是 0。只读。
   *  给接着攒的人用（绘制系统：读出来当小库 tip-coverage 的 from，算出来的总数再 land 回来）。 */
  strokeCoverageAt(pen: string, layer: number, cells: ArrayLike<number>): Float32Array {
    const n = cells.length >> 1, out = new Float32Array(n), s = this._stroke;
    if (!s || s.pen !== pen || s.layer !== layer) return out;
    for (let i = 0; i < n; i++) {
      const x = cells[2 * i], y = cells[2 * i + 1];
      if (!(x >= 0 && y >= 0)) continue;
      const tile = s.tiles.get(Math.floor(y / STROKE_TILE) * STROKE_TILE_KEY + Math.floor(x / STROKE_TILE));
      if (tile) out[i] = tile[(y % STROKE_TILE) * STROKE_TILE + (x % STROKE_TILE)];
    }
    return out;
  }

  /** 把一张包好的薄层落进 layer 这个图层：档口的 host 方式，一次 = 内核封的一步。begin = 令牌怎么开。 */
  private _bake(tex: ExternalTexture, rect: PaintingRect, erase: boolean, layer: number, begin: (label: string) => WriteToken): void {
    const k = this._kernel!, v = k.layerTree!.view(), W = v.width, H = v.height;
    const board = this._boardOf();
    if (!board) throw new Error("painting: no graphics to land a stroke with (the painting was made without one, or the graphics context is lost)");
    const leaf = this._leaf(layer);
    const deps: StrokeSessionDeps = {
      begin,
      tokenChanged: (lid) => k.layerTiles.tokenChanged(lid),
      tokenBeforeImage: (lid) => k.layerTiles.tokenBeforeImage(lid),
      getSelection: () => null,
      commitStamps: () => false,
      invalidate: () => { board.markContentDirty(); },
      setShadows: () => {},
      openRegion: () => { throw new Error("painting: no region strokes here"); },
      setRegions: () => {},
      commitRegion: () => false,
      setHostOverlays: () => {},
      commitHost: (ov) => board.commitBrushStroke(ov.layerId, leaf.pixels as never, ov, W, H, (bytes, bx, by, bwid, bhei) => leaf.applyRegionDiff(bx, by, bwid, bhei, bytes)),
    };
    const engine = { extendStroke() {}, endStroke() { return null; }, cancelStroke() {}, flushDirty() { return null; } };
    const session = new StrokeSession(deps, engine as never, [leaf as never], { historyType: "stroke", finalize: true }, "host");
    try { session.setHostLayers([{ tex, bx: rect.x, by: rect.y, bw: rect.w, bh: rect.h, layerId: leaf.id, opacity: 1, erase, blendMode: "source-over" }]); session.end(); }
    catch (err) { session.cancel(); throw err; }
    this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect;
  }

  /** 开着的一笔在显卡上的那一张（没包 = 照 box 整块包；包着 = 只传还没传的那一块）。没有开着的一笔、它还是空的 = null。要显卡接口在（叫之前 _boardOf() 过）。 */
  private _strokeWrapped(): { readonly s: OpenStroke; readonly box: PaintingRect; readonly wrap: WrappedThinLayer } | null {
    const s = this._stroke;
    if (!s || !s.box) return null;
    const v = this._kernel!.layerTree!.view(), W = v.width, H = v.height;
    const at = (r: PaintingRect) => (cx: number, cy: number): number => {
      const x = r.x + cx, y = r.y + cy, tile = s.tiles.get(Math.floor(y / STROKE_TILE) * STROKE_TILE_KEY + Math.floor(x / STROKE_TILE));
      return tile ? tile[(y % STROKE_TILE) * STROKE_TILE + (x % STROKE_TILE)] : 0;
    };
    if (s.wrap && (s.wrapW !== W || s.wrapH !== H)) { s.wrap.free(); s.wrap = null; }   // 画布长大了：重包
    if (!s.wrap) { s.wrap = this._graphics!.wrap(thinLayerPixels(s.box, s.color, at(s.box)), s.box, W, H); s.wrapW = W; s.wrapH = H; }
    else if (s.stale) s.wrap.put(thinLayerPixels(s.stale, s.color, at(s.stale)), s.stale);
    s.stale = null;
    return { s, box: s.box, wrap: s.wrap };
  }
  /** 合成时盖在图层上的薄层：开着的一笔（和它落进图层时交给内核的是同一张、同一种输入）。 */
  private _overlays(): Overlay[] {
    const w = this._strokeWrapped();
    if (!w) return [];
    const leaf = this._leaf(w.s.layer), b = w.box;
    return [{ kind: "host", tex: w.wrap.tex, bx: b.x, by: b.y, bw: b.w, bh: b.h, layerId: leaf.id, opacity: 1, erase: w.s.erase, blendMode: "source-over", lockAlpha: leaf.lockAlpha, selMask: null }];
  }
  /** 开着的一笔落进图层（内核封的一步），记进账。没有开着的一笔 = 什么都不做。落不成 = 抛，这一笔照旧开着。 */
  private _flushStroke(): void {
    const s = this._stroke;
    if (!s) return;
    if (s.box) {
      if (!this._boardOf()) throw new Error("painting: no graphics to land the open stroke with (the graphics context is lost)");
      const w = this._strokeWrapped()!;
      this._bake(w.wrap.tex, w.box, s.erase, s.layer, (label) => this._beginInner(label));
    }
    s.wrap?.free(); s.wrap = null; s.stale = null;
    this._log.push({ t: "flush", stroke: s });
    this._stroke = null;
    this._strokePub = true;
  }
  /** 开内核的令牌，不向撤销库报（开着的一笔落进图层时用：写在哪一块，这一笔的每条 land 已经报过）。 */
  private _beginInner(label: string): WriteToken {
    if (this._kernel!.tokenOpen) throw new Error("painting: a token is already open (commit or cancel it first)");
    let t: WriteToken;
    this._allow = true;
    try { t = this._kernel!.begin(label); } finally { this._allow = false; }
    this._tok = t; this._tokView = false;
    return t;
  }
  /** 开着的一笔的账退到只剩 to 条。 */
  private _rewindLog(to: number | undefined): void {
    if (to === undefined) throw new Error("painting: no mark for the open stroke");
    if (this._log.length > to) this._strokePub = true;
    while (this._log.length > to) {
      const e = this._log.pop()!;
      if (e.t === "flush") { this._stroke = e.stroke; continue; }   // 内核的那一步由 _open 的账退掉了：这一笔回到开着（下一次要用时重包）
      const s = this._stroke;
      if (!s) throw new Error("painting: the open stroke's log is out of step");
      if (e.t === "start") { s.wrap?.free(); s.wrap = null; this._stroke = null; continue; }
      const r = e.rect;
      restoreCoverage(s.tiles, e.at, e.prev, e.prev.length);
      s.box = e.box;
      s.stale = s.stale ? unionRect(s.stale, r) : r;
    }
  }
  /** 开着的一笔和它的账都不要了（作废、放掉内核）。 */
  private _forgetStroke(): void {
    if (this._stroke || this._log.length) this._strokePub = true;
    this._stroke?.wrap?.free();
    this._stroke = null; this._log = []; this._logMarks = this._logMarks.map(() => 0);
  }

  /** 现在合成好的样子，抄一份交给 ORA 的 mergedimage.png（绘制工单第 37 刀）：和 picture() 同一份、逐字节，不 defringe。
   *  没有显卡接口、显卡画面丢了 = null：_encode 明写占位那一项、说一句（绘制工单第 58 刀）。 */
  private _mergedNow(): OraMerged | null {
    const pic = this.picture();
    return pic ? { data: new Uint8ClampedArray(pic.rgba), w: pic.width, h: pic.height } : null;
  }
  private _encode(data: PaintingData, merged: OraMerged | null): Promise<Uint8Array> {
    // 没有合成好的字节（没有显卡接口、显卡画面丢了）= 图层照存，合成图和缩略图明写成透明的占位、说一句；不因此存不上（绘制工单第 58 刀）。
    if (!merged) this._opts.warn("painting: no graphics to composite with, so this painting is saved with a transparent placeholder as its merged image and thumbnail; the layers are saved in full");
    return encodeDocToOra(paintingDataToEncodeDoc(data), { wroteWith: this._opts.wroteWith, warn: this._opts.warn, mergedBytes: merged, ...(merged ? {} : { whenNoMergedImage: "write-transparent-placeholder" as const }) })
      .then(async (x: Blob | Uint8Array) => (x instanceof Uint8Array ? x : new Uint8Array(await x.arrayBuffer())));
  }

  private _build(data: PaintingData): void {
    const steps = new HostedSteps({ onStep: (s) => this._onStep(s), onReset: () => this._onReset() });
    const k = new PaintingWorkpiece({ undo: steps, tree: { width: data.width, height: data.height, maxLeaves: () => PAINTING_MAX_LAYERS } });
    k.writeGate = () => (this._allow ? null : "only through Painting.begin");
    this._allow = true; this._loading = true;
    try { k.load(data); } finally { this._allow = false; this._loading = false; }
    this._kernel = k; this._steps = steps;
    this._pos = this._pubPos = steps.cursorStepId();
    this._meta = new Map(); this._open = []; this._marks = [];
    this._stroke = null; this._log = []; this._logMarks = [];
    this._epoch++;
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
    this._state = "unfolded";
  }

  /** 放掉内核：图块还给图块池（照 src/paint/board.ts 的 dispose：换 1×1 空根 + 清栈 + 图块账退租）。 */
  private _teardown(): void {
    const k = this._kernel!;
    if (this._tok?.open) this._tok.abandon();
    this._tok = null;
    this._forgetStroke();
    this._allow = true; this._loading = true;
    try { k.load(BLANK_1x1); } finally { this._allow = false; this._loading = false; }
    k.layerTiles.dispose();
    this._unInvalidated?.(); this._unInvalidated = null;
    if (this._board) { if (!this._board.disposed) this._board.dispose(); this._board = null; }
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
    this._kernel = null; this._steps = null; this._view = null;
    this._meta = new Map(); this._open = []; this._marks = [];
    this._epoch++;
    this._origin = null; this._latest = null;
  }

  private _onStep(step: UndoStep): void {
    if (this._loading) return;
    const content = step.entries.some((e) => e.c.kind !== "selection");
    if (this._tokView && content) {
      // 声明了只动看法的令牌改了内容：翻回去、丢掉、抛（画和没画一样）
      this._steps!.flip(step); this._steps!.drop(step);
      throw new Error(`painting: a view-only token (${step.label ?? "?"}) changed content; undone`);
    }
    this._meta.set(step.id, { prev: this._pos, content });
    this._pos = step.id;
    this._open.push({ step, content });
  }

  private _onReset(): void {
    if (this._loading) return;
    // 作废：位置的账从这一下重新算起；这一步里之前的改动回不去了
    this._open = [];
    this._marks = this._marks.map(() => 0);
    this._forgetStroke();
    this._meta = new Map();
    this._pos = 0; this._pubPos = 0; this._pubUnknown = true;
    this._origin = null; this._latest = null;
    this._epoch++;
    this._picDirty = "all";
  }

  /** 翻内核的一步。内核抛（不是我们弄错顺序）= 状态不可信：作废，再抛。 */
  private _flip(step: UndoStep, want: "undo" | "redo"): void {
    let dir: "undo" | "redo";
    try { dir = this._steps!.flip(step); }
    catch (e) {
      if (e instanceof StepOrderError) throw e;
      this.distrust(`painting: the kernel failed to flip a step (${msgOf(e)})`);
      throw e;
    }
    this._pos = this._steps!.cursorStepId();
    this._picDirty = "all";
    if (dir !== want) throw new Error(`painting: flipped a step the wrong way (${dir}, wanted ${want})`);
  }

  private _rewindTo(k: number): void {
    if (this._tok?.open) this._tok.cancel();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`painting: no mark ${k}`);
    while (this._open.length > to) { const s = this._open.pop()!; this._flip(s.step, "undo"); this._steps!.drop(s.step); }
    this._rewindLog(k === 0 ? 0 : this._logMarks[k - 1]);
    this._marks.length = k; this._logMarks.length = k;
    this._picDirty = "all";
  }

  private _seal(): { rec: Bundle } | null {
    if (this._tok?.open) this._tok.commit();   // 收口：开着的令牌落定进这一步
    this._flushStroke();   // 开着的一笔落进图层（内核封的一步，进 _open）
    const open = this._open;
    this._open = []; this._marks = []; this._stepUnknown = false;
    this._log = []; this._logMarks = [];
    if (!open.length) return null;
    return { rec: { steps: open.map((s) => s.step) } };
  }

  private _swap(rec: Bundle): Bundle {
    const s = rec.steps, last = s[s.length - 1];
    const undo = this._steps!.cursorStepId() === last.id;
    if (!undo && this._steps!.directionOf(s[0]) !== "redo") throw new StepOrderError(`painting: bundle is neither at the cursor nor right after it`);
    if (undo) for (let i = s.length - 1; i >= 0; i--) this._flip(s[i], "undo");
    else for (const st of s) this._flip(st, "redo");
    return rec;
  }

  /** 两个位置之间有没有内容的步；账断了（找不到前一步）= 当有。 */
  private _contentBetween(a: number, b: number): boolean {
    if (a === b) return false;
    const up = new Map<number, boolean>();   // a 往上每个位置 → 从 a 到它这一段有没有内容
    let x = a, c = false;
    up.set(x, false);
    while (x !== 0) { const m = this._meta.get(x); if (!m) return true; c = c || m.content; x = m.prev; up.set(x, c); }
    let y = b, d = false;
    while (!up.has(y)) { const m = this._meta.get(y); if (!m) return true; d = d || m.content; y = m.prev; }
    return d || up.get(y)!;
  }

  private _heldAt(pos: number): Held | null {
    for (const h of [this._latest, this._origin]) if (h && !this._contentBetween(h.pos, pos)) return h;
    return null;
  }

  /** 上一次发布以来：null = 没变；不然 = 有没有内容的步。 */
  private _pubDiff(): boolean | null {
    if (!this._steps) return null;
    const cur = this._steps.cursorStepId();
    if (this._pubUnknown) return true;
    if (cur === this._pubPos) return null;
    return this._contentBetween(this._pubPos, cur);
  }

  /** 不许漏报，可以多报（大刀第四刀第 2 节）：令牌开着（笔没抬）= 两种问法都报变了，算不算画面看这个令牌是不是内容的。 */
  private _changes(since: "step" | "publish"): { areas: readonly string[] } | null {
    const tok = this._tok?.open ? !this._tokView : null;
    if (since === "step") {
      if (this._stepUnknown || this._stroke || this._log.length) return areasOf(true);   // 开着的一笔、这一步里退掉过的一笔：照「画面变了」报（多报，不漏）
      if (tok !== null) return areasOf(tok || this._open.some((s) => s.content));
      return this._open.length ? areasOf(this._open.some((s) => s.content)) : null;
    }
    const d = this._pubDiff(), carry = this._strokePub ? true : this._pubCarry;
    if (since === "publish") {
      this._pubCarry = null; this._pubUnknown = false; this._strokePub = false;
      if (this._steps) this._pubPos = this._steps.cursorStepId();
    }
    if (d === null && carry === null && tok === null) return null;
    return areasOf((d ?? false) || (carry ?? false) || (tok ?? false));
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
  /** 路的坐标里一个 texel 多大（空间里的长度）：间距最少半个、笔尖最小半个。 */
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
