import type { WorkpieceBlob, BlobInside, WritePass } from "../document-model/undo/index.ts";
import { PaintingWorkpiece } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import type { WriteToken } from "../paint/kernel/src/backend/workpiece/workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
export interface PaintingOpts {
    /** 写进 ora 的那一句「谁写的」。 */
    readonly wroteWith: string;
    /** 编、解时的警告往哪说。不许吞。 */
    readonly warn: (msg: string) => void;
}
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
    readonly inside: BlobInside<Bundle>;
    /** 从字节建回来：收着的，不解码。 */
    constructor(ora: Uint8Array, opts: PaintingOpts);
    /** 新的一张空画，已经摊开。 */
    static blank(width: number, height: number, opts: PaintingOpts): Painting;
    get state(): "folded" | "unfolding" | "unfolded" | "released";
    /** 读的面：摊开着才有，别的时候 null。只许读。 */
    get kernel(): PaintingWorkpiece | null;
    /** 这张画现在合成好的样子（给显示用；绘制工单第 4 刀，2026-12-09 Claude Fable 5.2）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。
     *  没摊开 = null。一步开着时 = 含这一步写的。
     *  **过渡的做法**：合成是画画内核的事（只合成、不上屏的 GLBoard；通不通由绘制工单第 7 刀探路，第 11 刀接上）。在那之前这里只认合成等于抄一层的那一种画——
     *  最上面一级只有一个图层、看得见、不透明度 1、普通混合、不是剪贴蒙版：交那一层的像素（没有算术，所以没有另长一份合成）。别的画 = null（显示照白模画）。
     *  第 11 刀接上内核的合成之后，这个口的样子不变，里面整个换掉。 */
    picture(): {
        readonly width: number;
        readonly height: number;
        readonly rgba: Uint8Array;
    } | null;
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
