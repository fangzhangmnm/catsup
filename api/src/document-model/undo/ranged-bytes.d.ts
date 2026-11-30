import type { BlobHost, BlobInside, WorkpieceBlob } from "./blobs.ts";
import type { WritePass } from "./core.ts";
/** 它里面那一块的名字。 */
export declare const RANGED_BYTES_AREA = "bytes";
export interface RangedBytesChanges {
    readonly areas: readonly string[];
    readonly lengthBefore: number;
    readonly lengthAfter: number;
    /** 两边都有的那一段里，哪些范围的字节不一样了：照偏移排、不重叠、挨着的并起来。可以多报，不漏。 */
    readonly ranges: readonly {
        readonly offset: number;
        readonly length: number;
    }[];
}
type Blk = Uint8Array | undefined;
/** 一份记录：对调时把这些块放回去、长度放回 len。 */
interface Rec {
    readonly len: number;
    readonly blocks: Map<number, Blk>;
}
export declare class RangedBytes implements WorkpieceBlob, BlobInside<Rec> {
    readonly format: string;
    readonly inside: BlobInside<Rec>;
    private readonly _max;
    private _blocks;
    private _len;
    private _host;
    private _released;
    private _open;
    private _segs;
    private _mine;
    private _pubBlocks;
    private _pubLen;
    /** 抄进来：之后改交进来的那份不影响它。maxLength 默认 2147483647。format 不查（放进 Blobs 时查）。 */
    constructor(bytes: Uint8Array, format: string, opts?: {
        readonly maxLength?: number;
    });
    /** 现在多长。 */
    get length(): number;
    /** 读一段，交回抄出来的一份。越界 = 抛。release 之后 = 抛。 */
    read(offset: number, length: number): Uint8Array;
    /** 写一串段：第 i 段从 offsets[i] 起写 pieces[i]。每段都得整个在现在的长度以内；重叠 = 后面的盖前面的；先查后做。写进去的是抄的。 */
    write(pass: WritePass, offsets: ArrayLike<number>, pieces: readonly Uint8Array[]): void;
    /** 改长度：变长 = 后面补 0；变短 = 截掉。0 到 maxLength 之间的整数。 */
    setLength(pass: WritePass, length: number): void;
    /** 调的那一下把样子定下来（拿住当时的块，不抄整个文件），交回新的一份。 */
    toBytes(): Promise<Uint8Array>;
    /** 抄一份（大刀第二十三刀第 4 节）：块的单子抄一份，块本身两边共用（谁再写谁抄那一块）；同一个 maxLength。
     *  新的那一份没有历史、没放进任何 Blobs。release 之后 = 抛。 */
    clone(): RangedBytes;
    /** 块的个数 × 4096。抄出来的几份共用块时各算各的（会多算）。 */
    memoryBytes(): number;
    release(): void;
    bind(host: BlobHost): void;
    markRefusal(): string | null;
    mark(): void;
    rewindTo(k: number): void;
    seal(): {
        rec: Rec;
    } | null;
    swap(rec: Rec): Rec;
    bytes(rec: Rec): number;
    dispose(_rec: Rec): void;
    changes(since: "step" | "publish" | "mark"): RangedBytesChanges | null;
    private _alive;
    private _writable;
    private _begin;
    /** 这一步开头每块是哪一份（各段最早记的那一份）。 */
    private _stepBase;
    /** 换掉第 i 块：这一段第一次换它就记下原来那份（log = false：回到记号、对调时不记）；发布那本也记。 */
    private _setBlock;
    private _setLen;
    /** 第 i 块能原地改的那一份：这一段抄过就是它，没抄过现在抄。 */
    private _own;
}
export {};
