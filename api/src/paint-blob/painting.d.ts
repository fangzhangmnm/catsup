import type { WorkpieceBlob, BlobInside, BlobKind } from "../document-model/undo/index.ts";
import type { PaintingWorkpiece } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import type { Gl2Port, ExternalTexture } from "../paint/kernel/src/common/gl2-port.ts";
import { resolveBrush } from "../paint/kernel/src/common/resolved-brush.ts";
import { type FloodPieces } from "../paint/kernel/src/backend/plugins/flood-across-pieces.ts";
import type { RegionRect } from "../paint/kernel/src/common/region-map.ts";
import { STAMP_FALLOFF_GLSL } from "../paint/kernel/src/backend/gl/stamp-falloff.ts";
import { type PseudoLayer } from "./pseudo-layer.ts";
/** 在别人的显卡画面上建画画内核的显卡接口（绘制工单第 14 刀：和渲染引擎共用一块画面）。gl 由叫的人给（app 壳从渲染引擎拿：这个文件不碰浏览器的全局）；
 *  新的线里别的文件不 import 内核，所以经这里拿。交回的接口的 wrapExternal 收的是这块画面上的贴图（{ gl: WebGLTexture, w, h, prec: "u8" }）。
 *  textureOf = 内核合成好的一张图背后的贴图对象（宿主直接拿它取样，不读回）。内核每次碰显卡之前自己把依赖的状态设好；宿主那边自己作废它记着的状态。 */
export declare function sharedPaintingPort(gl: WebGL2RenderingContext): {
    readonly port: Gl2Port;
    readonly textureOf: (composited: Composited) => unknown;
};
/** 笔尖边缘的曲线的 GLSL（和画画软件的笔同一条，全仓一份）：在显卡上算笔迹缓冲的那一份（src/systems/paint/base/stroke-coverage-graphics.ts）用。 */
export { STAMP_FALLOFF_GLSL };
/** 全部的画在内存里的图块（图层现在的、撤销记录里旧的；画画内核的一个图块池，整页一份）。raw = 没压的，compressed = 压着的，字节。 */
export interface PaintingTiles {
    /** 照建出来的先后压没压的，最多做 budgetMs 毫秒；"more" = 还有没压的。压着的要读时内核自己解开，像素逐字节不变。 */
    compactOldest(budgetMs: number): "done" | "more";
    stats(): {
        readonly count: number;
        readonly raw: number;
        readonly compressed: number;
    };
}
/** 给图块池装上压缩（绘制返工工单第 5 刀；画画软件同一个编码器）。开机叫一次；什么时候压归 app 壳（src/app/painting-tile-compaction.ts）。
 *  没叫过 = 一块都不压、也没有上限。warn = 内核发现一块图块没人还（漏了）时往哪说。 */
export declare function openPaintingTiles(warn: (msg: string) => void): PaintingTiles;
/** 内核合成好的一张图（显卡接口上的一个帧缓冲；只在这个文件和显卡接口之间过手）。 */
type Composited = Parameters<Gl2Port["readPixels"]>[0];
/** 一个图层给外面看的几样（layers()）。id 只在这一份画里有意思；guid = 图层存进文件的身份（画画内核发的，撤销、重做、换先后、存了再开都不变；抄一份出来的是新的）。clippingMask = 剪贴蒙版；lockAlpha = 锁定不透明度。 */
export interface PaintingLayer {
    readonly id: number;
    readonly guid: string;
    readonly name: string;
    readonly mode: string;
    readonly opacity: number;
    readonly visible: boolean;
    readonly clippingMask: boolean;
    readonly lockAlpha: boolean;
}
/** 一个图层能用的混合模式，照画画软件的先后；名字 = 画画内核的（W3C Compositing and Blending 的词，存进 ORA 的也是它）。"source-over" = 正常。 */
export declare const PAINTING_BLEND_MODES: readonly string[];
/** 搬 texel 的几种取样（warp 的 filter；词和算式都是画画的 warpByRegions）：最近邻、双线性、双三次、预滤波 B 样条。 */
export declare const PAINTING_WARP_FILTERS: readonly ["nearest", "linear", "bicubic", "spline"];
/** 搬 texel 时一个区怎么办（warp 的 buffers.kind 里的数）：不动、清空、整格平移、仿射。 */
export declare const PAINTING_WARP_KIND: Readonly<{
    keep: 0;
    clear: 1;
    shift: 2;
    affine: 3;
}>;
/** warp 的 to、readable 里的一个矩形。 */
export type PaintingRegionRect = RegionRect;
/** 一张区号图收哪几种整数（绘制返工工单第 22 刀起；以前只收 32 位）。前两种没有负数，「不属于任何区」= 一个没人点名的号。 */
declare const REGION_IDS: readonly [Uint8ArrayConstructor, Uint16ArrayConstructor, Int32ArrayConstructor];
export type PaintingRegionIds = InstanceType<(typeof REGION_IDS)[number]>;
/** 一个图层为什么不能向下合并（mergeDownRefusal；规矩是画画的，这里只换成三维的词）：bottom = 它下面没有图层；belowNotLayer = 正下方是图层组、或者这一版读不了的节点；
 *  belowClipped = 下面那个开着剪贴蒙版、这个没开；blank = 这个图层是空白的。 */
export type MergeDownRefusal = "bottom" | "belowNotLayer" | "belowClipped" | "blank";
/** 图层栈里这一版的画画内核读不了的一个节点（绘制工单第 58 刀；内核的 ORA 4）：不是图层，不合成、不能画、不能改；存的时候内核原样写回。
 *  group = 它在哪个图层组里（null = 最外面一级）；at = 那一级里排在它下面的图层和组有几个。tag = 文件里那个元素的名字；why = 内核说的原因。 */
export interface PaintingUnreadableNode {
    readonly guid: string;
    readonly tag: string;
    readonly name: string;
    readonly why: string;
    readonly group: number | null;
    readonly at: number;
}
/** 一张画的背景给外面看的两样（background()）：color = "#rrggbb"，没有颜色 = null（这时眼睛开着也垫不出东西）；visible = 眼睛。 */
export interface PaintingBackgroundView {
    readonly color: string | null;
    readonly visible: boolean;
}
/** 图层树的一个节点（tree()）：有 children = 图层组（lockAlpha 一直是 false），没有 = 图层。孩子从最底下到最上面。 */
export interface PaintingNode extends PaintingLayer {
    readonly children?: readonly PaintingNode[];
}
/** 图层组的混合模式：比图层多一个「穿透」（里面的直接和组下面的混，不先合成一张）。 */
export declare const PAINTING_GROUP_BLEND_MODES: readonly string[];
/** 一个图层里的一种代表色（layerColors()）：texels = 不是空白的 texel 里归它的有几个。 */
export interface PaintingLayerColor {
    readonly color: string;
    readonly texels: number;
}
/** layer_split 建出来的一个图层：part = 叫的人给的第几个。 */
export interface PaintingSplitLayer {
    readonly part: number;
    readonly layer: number;
    readonly texels: number;
}
/** 画布上的一个矩形（格）。 */
/** 漫延问的人要答的：另外挨着谁（画画的 FloodPieces，规矩在它的文件头）。 */
export type PaintingFloodPieces = FloodPieces;
/** 容隙最宽几个 texel。 */
export declare const PAINTING_MAX_FLOOD_GAP = 64;
/** 漫延做完之后最多往外长几圈。 */
export declare const PAINTING_MAX_FLOOD_EXPAND = 32;
/** 漫延交回的蒙版：ids 里 1 = 在这一片里；to、ids 原样能当 fill 的 to、buffers.to。blankPasses = 空白的 texel 走得过去。 */
export interface PaintingFlood {
    readonly to: readonly PaintingRegionRect[];
    readonly ids: PaintingRegionIds;
    readonly texels: number;
    readonly blankPasses: boolean;
    readonly distanceBytes: number;
}
export interface PaintingRect {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}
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
export interface WrappedThinLayer {
    readonly tex: ExternalTexture;
    put(pixels: Uint8Array, rect: PaintingRect): void;
    free(): void;
}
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
export declare const PAINTING_MAX_LAYERS = 64;
/** 画布一边最多多少格。 */
export declare const PAINTING_MAX_SIDE = 16384;
/** buffers 里许有的名字，各是哪一种：一张图（每格一个数，不带坐标），或者每个区一行。没有第三种：一个 texel 一行的表不收（文件头）。加一个名字先在这里登记。 */
export declare const PAINTING_BUFFERS: Readonly<{
    readonly to: "map";
    readonly readable: "map";
    readonly pixels: "map";
    readonly kind: "row per region";
    readonly read: "row per region";
    readonly by: "row per region";
    readonly regions: "row per region";
}>;
/** 文档的登记单：格式是 ora 的内容怎么新建（document.asset.create_blob 照格式名找到这里）。建文档的地方放进 registrations。 */
export declare function paintingRegistration(opts: PaintingOpts): {
    readonly name: string;
    readonly blobKinds: Readonly<Record<string, BlobKind>>;
};
/** 这种 blob 怎么新建（交给文档的登记单的 blobKinds.ora）：spec = { width, height }。 */
export declare function paintingKind(opts: PaintingOpts): BlobKind;
export declare class Painting implements WorkpieceBlob {
    /** 格式名恒为 ora（大刀第五刀第 1 节）。 */
    readonly format = "ora";
    private _state;
    private readonly _opts;
    /** 收着时的字节（还在编 = 那个 Promise）。 */
    private _folded;
    /** 折回时编还没好 / 编失败、从摊开着的画抄来的：拿着拷出来的那一份，再摊开直接用它，要字节时从它编。只在收着时有；放手只走 _dropFrozen。 */
    private _frozen;
    private _unfolding;
    /** 画画的装配根：摊开着才有（文件头）。 */
    private _root;
    /** 这张画在元婴的一步里、在历史里的账：全在这里（内核的子步，文件头）。和 _root 同生同灭。 */
    private _sub;
    private _host;
    private _allow;
    private _loading;
    /** 伪图层的格（文件头「伪图层」）。盖着的样子变了 = 那一块要重新合成。 */
    private readonly _pseudo;
    /** 折回之前没发布的那一段里变过没有。（折回之后账跟着内核一起没了。） */
    private _pubCarry;
    private _origin;
    private _latest;
    /** 位置的账换了一代（作废 / 折回 / 放掉）：编到一半的那份不记。 */
    private _epoch;
    /** 显卡接口：第一次要用时才问（_graphicsNow）。 */
    private _graphics;
    /** 合成好的那一份：在显卡上的那张图（归内核，下一次合成之前有效）和它的号；画面上还没重新合成的那一块（"all" = 整张）。 */
    private _frame;
    private _picSerial;
    private _picDirty;
    /** _frame 合成那一刻的 _clipBasesMark()。 */
    private _frameBases;
    /** 读回来的字节留的那一份（不预乘、行从上到下）；合成好的那一份里还没读回来的那一块。只有 picture() 用。 */
    private _pic;
    private _readDirty;
    /** 摘掉挂在显卡接口上的「画面丢了又恢复」的回调。 */
    private _unInvalidated;
    /** 每重读一次记一条：这一次之后是第几份、重读的是哪一块（null = 整张）。 */
    private _picLog;
    readonly inside: BlobInside<UndoStep>;
    /** 从字节建回来：收着的，不解码。 */
    constructor(ora: Uint8Array, opts: PaintingOpts);
    /** 新的一张空画，已经摊开。background = 背景的初值（不给 = 没有背景：不显示、没有颜色）。 */
    static blank(width: number, height: number, opts: PaintingOpts, background?: {
        readonly color: string;
        readonly visible: boolean;
    }): Painting;
    get state(): "folded" | "unfolding" | "unfolded" | "released";
    /** 画画的真相：装配根手上的那一个。 */
    private get _kernel();
    /** 读的面：摊开着才有，别的时候 null。只许读。 */
    get kernel(): PaintingWorkpiece | null;
    /** 画布多大（格）；没摊开 = null。 */
    size(): {
        readonly width: number;
        readonly height: number;
    } | null;
    /** 这张画的图层（树上的每一叶，从最底下到最上面）：id、GUID、名字、混合模式、不透明度、看不看得见。没摊开 = null。只读（绘制工单第 28 刀：绘制系统照它配两份画的图层）。 */
    layers(): readonly PaintingLayer[] | null;
    /** 这张画的图层树：最外面一级的图层和组，从最底下到最上面；组里的在 children。没摊开 = null。只读。 */
    tree(): readonly PaintingNode[] | null;
    /** 图层栈里这一版读不了的节点（没有 = 空）。没摊开 = null。只读。 */
    unreadableNodes(): readonly PaintingUnreadableNode[] | null;
    /** 这个图层是不是空白的（一个有颜色的 texel 都没有）。没摊开、不是这张画的图层 = true。只读。 */
    layerIsBlank(layer: number): boolean;
    /** 这个图层能不能向下合并（文件头 layer_merge_down）：能 = null。只读。 */
    mergeDownRefusal(layer: number): MergeDownRefusal | null;
    /** 参考层的 id；没有、没摊开、设的是图层组 = null。只读。 */
    referenceLayer(): number | null;
    /** 从一个 texel 出发，颜色连着的一片（画画的 floodAcrossPieces）。只读，不过 edit 那道门：在进程里递函数。起点不在任何一块里 = null。 */
    flood(o: {
        readonly layer: number;
        readonly x: number;
        readonly y: number;
        readonly tolerance: number;
        readonly gap: number;
        readonly expand?: number;
        readonly pieces: PaintingFloodPieces | null;
    }): PaintingFlood | null;
    /** 这张画的背景（文件头「画的背景」）。没摊开 = null。只读。 */
    background(): PaintingBackgroundView | null;
    /** id 这个图层（或者组）所在的那一级有几个节点（layer_move 的 to 从 0 到这个数减一）。没摊开、不是这张画的图层 = 0。只读。 */
    siblingCount(id: number): number;
    /** 这张画现在合成好的样子（给显示用）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。交回的那一份像素是手上留着的，下一次问之前有效，不许改。
     *  没摊开、没有显卡接口、显卡画面丢了 = null。一步开着时 = 含这一步写的。
     *  合成是画画内核的事（装配根的 compositeFrame）。存进 ORA 的合成图不从这里拿（装配根的 mergedImage()，不盖伪图层）。serial = 这一份的号：像素每变一次换一个。 */
    picture(): {
        readonly width: number;
        readonly height: number;
        readonly rgba: Uint8Array;
        readonly serial: number;
    } | null;
    /** 这张画现在合成好的样子，已经在显卡上（绘制工单第 14 刀）：内容的约定和 picture() 一样（整张画布、sRGB、不预乘、贴图的第 0 行 = 画布最上面一行），不读回。
     *  onGraphics = 显卡接口所在的那块显卡画面上的贴图对象；归内核，下一次问（picture / pictureOnGraphics）之前有效，拿的人只许取样。serial 和 picture() 的是同一个号。
     *  显卡接口不是建在别人的显卡画面上（没带 textureOf）、没摊开、显卡画面丢了 = null。 */
    pictureOnGraphics(): {
        readonly width: number;
        readonly height: number;
        readonly onGraphics: unknown;
        readonly serial: number;
    } | null;
    /** 合成好的那一份：有没重新合成的那一块 = 现在合成，换一个号、记进账。没摊开、没有显卡接口、显卡画面丢了 = null。 */
    private _composited;
    /** 剪贴蒙版剪到哪一层看下面的图层空不空（内核的 render-plan.ts），所以一个图层从空白变成有画、或者反过来，变的不止画到的那一块。
     *  这里不算剪到谁，只记「哪几个图层有图块」：开着剪贴蒙版的时候它变了 = 整张算变（绘制工单第 90 刀）。没有图层开着 = 空的字。 */
    private _clipBasesMark;
    /** 这张画现在合成好的样子里的一个 texel（sRGB、不预乘）：和 picture() 交的同一个数，只读回这一格，不留一份。没摊开、没有显卡接口、显卡画面丢了、出了画布 = null。 */
    texelOfPicture(x: number, y: number): readonly [number, number, number, number] | null;
    /** 从 serial 那一份到现在这一份（最近一次 picture() 交的），画面上变了的矩形。没变 = 空的矩形（w、h 是 0）；说不出来（太久以前的、中间整张变过、大小变过）= null = 整张。 */
    pictureChangedSince(serial: number): PaintingRect | null;
    /** 摊开：解码，建起画画内核的工件。不是改动，不进历史。已经摊开 = 什么都不做。读不了 = rejected，回到 folded。 */
    unfold(): Promise<void>;
    /** 现在能不能折回。能 = null。 */
    foldRefusal(): string | null;
    /** 折回。不能 = 抛，什么都没动。 */
    fold(): void;
    /** 写之前：现在能不能写；能 = 告诉元婴要写。 */
    private _enter;
    /** 这张画的状态不可信：里面的步全部作废，整条历史作废。写到一半（令牌开着）不许叫。 */
    distrust(why: string): void;
    toBytes(): Promise<Uint8Array>;
    /** 交给别的程序的一份 ORA：图层照旧，合成图（mergedimage.png）里 inside 答 false 的格，颜色连 alpha 一起换成最近的 inside 的格的（edge padding，一直填到整张填满）。
     *  inside 的格一个不动，人擦出来的洞还是洞；它们里 alpha 为 0 的 RGB 照旧由内核的编码器填（defringe）。holes = inside 的格里有没有 alpha 不到一半的。
     *  为什么要连 alpha：别的程序取样会压到边外面那一格，alpha 是 0 就成了洞、背景显示着就渗进背景色；只补 RGB 两样都防不住。
     *  要摊开着、合成得了，不然 = rejected。不记成这张画存盘的那一份。（2026-12-30，Claude Code） */
    bytesForOthers(inside: (x: number, y: number) => boolean): Promise<{
        readonly ora: Uint8Array;
        readonly width: number;
        readonly height: number;
        readonly holes: boolean;
    }>;
    /** 抄一份（大刀第二十三刀第 4 节）：样子 = 调的那一下的样子，格式名一样，新的没有历史、没放进任何 Blobs，新的那一份一律收着。
     *  摊开着 = 拿住现在的图块（装配根的 frozen()，不拷像素、不合成），新的那一份拿着它收着、不当场建内核（第二十四刀第 0 节）；
     *  收着 / 正在摊开 = 共用收着的那一份（ora 字节交进来之后不再改；拿着图块的那一份只读，两边各自放手）。
     *  抄不了 = 抛：正写到一半、已经放掉了。 */
    clone(): Painting;
    memoryBytes(): number;
    release(): void;
    /** 显卡接口：第一次要用时才问，之后留着。没有 = null（下次再问）。装配根要用时也问这里。 */
    private _graphicsNow;
    /** 装配根手上的 PaintingView（它自己跟着真相的每次改动更新）。画的底座里「哪些节点是图层」只问它，不自己走内核的图层树。 */
    private _viewNow;
    /** 这一版读得了的图层和组（读不了的节点不在里面）。 */
    private _readable;
    /** 改里面（document.asset.edit_blob 转进来的）。词见文件头。 */
    private _edit;
    /** 树上 id 这个节点在哪一级、那一级里第几个（从下往上）；没有 = null。
     *  siblings、index 只数这一版读得了的图层和组（给外面看的位置）；stack = 同一级在整个图层栈里的位置，连读不了的节点在内（内核挪图层用的是这一套）。 */
    private _placeOf;
    /** edit.layer 是这张画的一个图层（叶）：交回它的 id；不是 = 抛。 */
    private _layerIn;
    /** edit 的 key 那一格是这张画的一个图层或者图层组：交回它；不是 = 抛。group = 只收组。 */
    private _nodeIn;
    /** 那一级（group = null 是最外面）里除了 id 之外的节点，从下往上第 to 个位置（只数读得了的）→ 内核的位置（连读不了的节点在内）。位置不对 = 抛。 */
    private _stackPlace;
    /** 叫装配根的一个改画的方法：令牌由它自己开、自己封。它说做不了 = 抛（带上它说的原因）。一条改法可以叫几次（落定时并成一份）。 */
    private _ask;
    /** 做一件会换掉内核「现在的那个图层」的事，做完照原样放回去（它还在的话）：那一格不归这个文件用。 */
    private _keepingActive;
    /** layer_add、group_add。layer_add 带 rect + buffers.pixels = 新图层的像素照给的（画画的 layerAddWithPixels；三维导入工单第一期第 1 刀）。 */
    private _layerAdd;
    /** layer_add 的 rect（画布坐标里整个在画布上的矩形）和 buffers.pixels（矩形里逐行的 RGBA）。不对 = 抛（命令先查过、说过一句）。 */
    private _pixelsIn;
    private _layerRemove;
    private _groupUngroup;
    private _groupMerge;
    private _groupMove;
    private _layerSet;
    private _layerReference;
    private _layerMove;
    private _layerDuplicate;
    private _layerClear;
    private _layerMergeDown;
    private _layerMergeAll;
    /** 一个图层里最有代表的几种颜色（最多 count 种），占的 texel 多的在前；空的图层 = 空。只读图层里的：上面盖着的伪图层不算。
     *  颜色 = 内核的 k-means（从不是空白的 texel 里取样，同样的像素、同样的 count 每次一样）；texels 是照 layer_split 同一个分法把每个 texel 都数过的，没有 texel 归它的不交。 */
    layerColors(layer: number, count: number): readonly PaintingLayerColor[];
    /** 一个图层的每个 texel 归哪一种颜色，一个图块一个图块地分：texels = 每种几个；keep 收有 texel 的那几块。 */
    private _partition;
    /** 把一个图层按颜色拆成几个（文件头 layer_split）：先一个图块一个图块地分好，再交给装配根换图层（一步）。 */
    private _layerSplit;
    /** 改背景（文件头「画的背景」）。 */
    private _backgroundSet;
    /** 调一个图层的颜色（文件头 filter）：这里只查样子，怎么算、怎么落都是装配根的滤镜档口。样子不对、空白的图层 = 抛，一个字节都没写。 */
    private _filter;
    /** 照区号图填色（文件头的 fill）：这里只查 JSON 的样子。区号图是引用现成的那一份（每一格归谁），不另开内存，所以不记大小。 */
    private _fill;
    /** 照区号图搬 texel（文件头的 warp）：这里只查 JSON 的样子，区号图、行、图层的号由画画的 warpByRegions 查。样子不对 = 抛，一个字节都没写。 */
    private _warp;
    /** warp 的 from：源那一份画的装配根，和图层的配对表。只在这一次调用里用，不留着。 */
    private _warpSource;
    /** 画布换大小（左上角不动）：叫装配根的裁剪。 */
    private _resize;
    /** id 这个图层。不是这张画的图层 = 抛。 */
    private _leaf;
    /** 画面上这一块要重新合成。 */
    private _redraw;
    /** layer 这个图层的伪图层那一格（文件头「伪图层」）。要摊开着；不是这张画的图层 = 抛。不过元婴：它不是真相。 */
    pseudoLayer(layer: number): PseudoLayer;
    /** 伪图层那一格现在的图落进图层（文件头 land_pseudo_layer）。落不成 = 抛，那一格照旧盖着。 */
    private _landPseudoLayer;
    /** 合成时盖在图层上的：每一格伪图层（和它落进图层时交给装配根的是同一张）。图层这一刻不在了的那一格 = 不盖。 */
    private _covers;
    /** 把拷出来的一份编成 ORA（装配根的 encodeFrozen）。合成图 = 同一刻的真相合成的，不盖伪图层，当场合成（root = 拷出它的那个装配根，现在的样子就是它；null = 手上没有）。
     *  没有合成好的字节（没有显卡接口、显卡画面丢了）= 图层照存，合成图和缩略图明写成透明的占位、说一句；不因此存不上（绘制工单第 58 刀）。 */
    private _encode;
    /** 收着的时候从拿着的那一份编：编好了字节留在 _folded，编不成 = 下次要字节再编。 */
    private _encodeFolded;
    /** 手上没有装配根时的合成图：照拿着的那一份合成（装配根的 mergedImageOf）。没有显卡接口、画面丢着 = null。 */
    private _mergedOf;
    private _dropFrozen;
    private _newSub;
    /** 建装配根时递给它的（照数据建、从字节开都是这一份）。 */
    private _injectFor;
    /** 当场摊开：make 照递给它的建一个装配根。 */
    private _build;
    /** 接上建好的装配根：从这里起是摊开的。 */
    private _adopt;
    /** 放掉装配根：图块还给图块池。 */
    private _teardown;
    /** 内核那边以前的步全部作废了：手上的字节都不认了（位置从头数起）。 */
    private _onReset;
    private _unfoldedSub;
    private _heldAt;
    /** 不许漏报，可以多报（大刀第四刀第 2 节）。上一次发布到现在 = 折回之前没发布的那一段 + 内核这边的。 */
    private _changes;
}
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
export interface StrokeFeelSample {
    readonly x: number;
    readonly y: number;
    readonly pressure: number;
    readonly time: number | null;
}
export interface KernelStrokeFeel {
    add(sample: StrokeFeelSample): void;
    /** 到现在为止的笔尖，照先后：data 一颗 5 个数（x、y、z，直径，浓度 0–1）。前 frozen 颗已经定型：以后每次问（含抬笔之后）这几颗逐位不变。抬笔之后 frozen = count。 */
    tips(): {
        readonly count: number;
        readonly frozen: number;
        readonly data: Float64Array;
    };
    /** 抬笔：平滑收尾、量总长（收笔渐细）。之后不再 add。 */
    finish(): void;
}
/** 开一笔的手感。size = 这一笔在空间里的直径（落笔那一刻定，一笔之内不变）；first = 落笔的那个点。 */
export declare function openKernelStrokeFeel(o: {
    readonly preset: KernelBrushPreset | null;
    readonly size: number;
    readonly placer: StrokeFeelPlacer;
    readonly first: StrokeFeelSample;
}): KernelStrokeFeel;
