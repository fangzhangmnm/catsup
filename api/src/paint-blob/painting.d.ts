import type { WorkpieceBlob, BlobInside, BlobKind, WritePass } from "../document-model/undo/index.ts";
import { PaintingWorkpiece } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import type { WriteToken } from "../paint/kernel/src/backend/workpiece/workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import type { Gl2Port, ExternalTexture } from "../paint/kernel/src/common/gl2-port.ts";
/** 在别人的显卡画面上建画画内核的显卡接口（绘制工单第 14 刀：和渲染引擎共用一块画面）。gl 由叫的人给（app 壳从渲染引擎拿：这个文件不碰浏览器的全局）；
 *  新的线里别的文件不 import 内核，所以经这里拿。交回的接口的 wrapExternal 收的是这块画面上的贴图（{ gl: WebGLTexture, w, h, prec: "u8" }）。
 *  textureOf = 内核合成好的一张图背后的贴图对象（宿主直接拿它取样，不读回）。内核每次碰显卡之前自己把依赖的状态设好；宿主那边自己作废它记着的状态。 */
export declare function sharedPaintingPort(gl: WebGL2RenderingContext): {
    readonly port: Gl2Port;
    readonly textureOf: (composited: Composited) => unknown;
};
/** 内核合成好的一张图（显卡接口上的一个帧缓冲；只在这个文件和显卡接口之间过手）。 */
type Composited = Parameters<Gl2Port["readPixels"]>[0];
/** 画布上的一个矩形（格）。 */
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
     *  交回的图只在 free() 之前有效；一次只包一张。 */
    wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number): {
        readonly tex: ExternalTexture;
        free(): void;
    };
    /** 这个显卡接口建在别人的显卡画面上（和渲染引擎共用）才有：内核合成好的一张图在那块画面上的贴图对象。有它 = pictureOnGraphics() 交得出东西。 */
    readonly textureOf?: (composited: Composited) => unknown;
}
export interface PaintingOpts {
    /** 写进 ora 的那一句「谁写的」。 */
    readonly wroteWith: string;
    /** 编、解时的警告往哪说。不许吞。 */
    readonly warn: (msg: string) => void;
    /** 画画内核的显卡接口（第一次要用时才叫）。没给、交回 null = 落不了层、交不出合成好的图。 */
    readonly graphics?: () => PaintingGraphics | null;
}
/** 画布一边最多多少格。 */
export declare const PAINTING_MAX_SIDE = 16384;
/** 文档的登记单：格式是 ora 的内容怎么新建（document.asset.create_blob 照格式名找到这里）。建文档的地方放进 registrations。 */
export declare function paintingRegistration(opts: PaintingOpts): {
    readonly name: string;
    readonly blobKinds: Readonly<Record<string, BlobKind>>;
};
/** 这种 blob 怎么新建（交给文档的登记单的 blobKinds.ora）：spec = { width, height }。 */
export declare function paintingKind(opts: PaintingOpts): BlobKind;
/** 一份记录 = 这一步里封过、还在的那几步打成一捆（旧到新）。 */
interface Bundle {
    readonly steps: readonly UndoStep[];
}
export declare class Painting implements WorkpieceBlob {
    /** 格式名恒为 ora（大刀第五刀第 1 节）。 */
    readonly format = "ora";
    private _state;
    private readonly _opts;
    /** 收着时的字节（折回时还在编 = 那个 Promise）。 */
    private _folded;
    /** 折回时编还没好 / 编失败：拿着定好的样子，再摊开直接用它。 */
    private _foldData;
    private _unfolding;
    private _kernel;
    private _steps;
    private _host;
    private _tok;
    private _tokView;
    private _allow;
    private _loading;
    /** 内核现在停在哪一步（每次挪完照抄 HostedSteps.cursorStepId；封新的一步时它是那一步的前一步）。 */
    private _pos;
    /** 摊开以来每封一步一行：前一步是谁、是不是内容。 */
    private _meta;
    private _open;
    private _marks;
    /** 上一次发布时停在哪；作废过 = 位置的账断了，下一次发布照「内容变了」报。 */
    private _pubPos;
    private _pubUnknown;
    /** 折回之前没发布的那一段（折回清了位置的账）。 */
    private _pubCarry;
    /** 这一步里作废过：这一步的账断了，照「内容变了」报。 */
    private _stepUnknown;
    private _origin;
    private _latest;
    /** 位置的账换了一代（作废 / 折回 / 放掉）：编到一半的那份不记。 */
    private _epoch;
    /** 只合成、不上屏的画板（第一次落层、第一次要合成好的图时才建；放掉内核时拆）。 */
    private _board;
    private _graphics;
    /** 合成好的那一份：在显卡上的那张图（归内核，下一次合成之前有效）和它的号；画面上还没重新合成的那一块（"all" = 整张）。 */
    private _frame;
    private _picSerial;
    private _picDirty;
    /** 读回来的字节留的那一份（不预乘、行从上到下）；合成好的那一份里还没读回来的那一块。只有 picture() 用。 */
    private _pic;
    private _readDirty;
    /** 摘掉挂在显卡接口上的「画面丢了又恢复」的回调。 */
    private _unInvalidated;
    /** 每重读一次记一条：这一次之后是第几份、重读的是哪一块（null = 整张）。 */
    private _picLog;
    readonly inside: BlobInside<Bundle>;
    /** 从字节建回来：收着的，不解码。 */
    constructor(ora: Uint8Array, opts: PaintingOpts);
    /** 新的一张空画，已经摊开。 */
    static blank(width: number, height: number, opts: PaintingOpts): Painting;
    get state(): "folded" | "unfolding" | "unfolded" | "released";
    /** 读的面：摊开着才有，别的时候 null。只许读。 */
    get kernel(): PaintingWorkpiece | null;
    /** 画布多大（格）；没摊开 = null。 */
    size(): {
        readonly width: number;
        readonly height: number;
    } | null;
    /** 这张画现在合成好的样子（给显示用）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。交回的那一份像素是手上留着的，下一次问之前有效，不许改。
     *  没摊开、没有显卡接口、显卡画面丢了 = null。一步开着时 = 含这一步写的。
     *  合成是画画内核的事（只合成、不上屏的 GLBoard；绘制工单第 11 刀接上）。serial = 这一份的号：像素每变一次换一个。 */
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
    /** 从 serial 那一份到现在这一份（最近一次 picture() 交的），画面上变了的矩形。没变 = 空的矩形（w、h 是 0）；说不出来（太久以前的、中间整张变过、大小变过）= null = 整张。 */
    pictureChangedSince(serial: number): PaintingRect | null;
    /** 摊开：解码，建起画画内核的工件。不是改动，不进历史。已经摊开 = 什么都不做。读不了 = rejected，回到 folded。 */
    unfold(): Promise<void>;
    /** 现在能不能折回。能 = null。 */
    foldRefusal(): string | null;
    /** 折回。不能 = 抛，什么都没动。 */
    fold(): void;
    /** 写的面：这一步里要改里面。交回画画内核的令牌；拿着它写内核的组件，画完自己 commit 或 cancel。 */
    begin(pass: WritePass, label: string, opts?: {
        view?: boolean;
    }): WriteToken;
    /** 这张画的状态不可信：里面的步全部作废，整条历史作废。 */
    distrust(why: string): void;
    toBytes(): Promise<Uint8Array>;
    /** 抄一份（大刀第二十三刀第 4 节）：样子 = 调的那一下的样子，格式名一样，新的没有历史、没放进任何 Blobs，新的那一份一律收着。
     *  摊开着 = 照内核现在的样子拷出一份只读数据（exportData 当场拷出像素），新的那一份拿着它收着、不当场建内核（第二十四刀第 0 节）；
     *  收着 / 正在摊开 = 共用收着的那一份（ora 字节交进来之后不再改；还在编的那份数据只读，摊开时内核把像素抄进自己的图块）。
     *  抄不了 = 抛：笔没抬（令牌开着）、已经放掉了。 */
    clone(): Painting;
    memoryBytes(): number;
    release(): void;
    /** 只合成、不上屏的画板：第一次要用时建。没有显卡接口 = null。 */
    private _boardOf;
    /** 内核的图层树 → 合成的输入（每个图层带它现在的像素）。 */
    private _docNodes;
    /** 改里面（document.asset.edit_blob 转进来的）。词见文件头。 */
    private _edit;
    /** 照表搬 texel：一个令牌里叫画画内核的 warpByTable。样子不对 = 抛，一个字节都没写。 */
    private _warp;
    /** 画布长大：每个图层换一份新尺寸的像素、树上的宽高，一个令牌（和画画软件的裁剪同一批动词）。 */
    private _resize;
    /** 落一张薄层：档口的 host 方式，一次 = 内核封的一步。 */
    private _land;
    private _encode;
    private _build;
    /** 放掉内核：图块还给图块池（照 src/paint/board.ts 的 dispose：换 1×1 空根 + 清栈 + 图块账退租）。 */
    private _teardown;
    private _onStep;
    private _onReset;
    /** 翻内核的一步。内核抛（不是我们弄错顺序）= 状态不可信：作废，再抛。 */
    private _flip;
    private _rewindTo;
    private _seal;
    private _swap;
    /** 两个位置之间有没有内容的步；账断了（找不到前一步）= 当有。 */
    private _contentBetween;
    private _heldAt;
    /** 上一次发布以来：null = 没变；不然 = 有没有内容的步。 */
    private _pubDiff;
    /** 不许漏报，可以多报（大刀第四刀第 2 节）：令牌开着（笔没抬）= 两种问法都报变了，算不算画面看这个令牌是不是内容的。 */
    private _changes;
}
export {};
