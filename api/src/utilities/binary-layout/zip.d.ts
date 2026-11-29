import type { ByteSink, ByteSource } from "./source.ts";
type MaybePromise<T> = T | Promise<T>;
/** 递进来的压缩和解压（都是 raw deflate，没有 zlib / gzip 的头）。同步、异步都行。 */
export interface ZipCodec {
    /** 压一份。同样的输入要给同样的字节（存盘「同样的内容写出同样的字节」靠它）。 */
    deflateRaw(data: Uint8Array): MaybePromise<Uint8Array>;
    /** 整个解开。size = zip 目录里写的解开后的大小（可以拿来一次分配）；解出来多了少了，这一层会再核。 */
    inflateRaw(src: Uint8Array, size: number): MaybePromise<Uint8Array>;
    /** src 是一段压过的流的开头，可能没完：能解出来的都解出来（不够不算错）。 */
    inflateRawPartial(src: Uint8Array): MaybePromise<Uint8Array>;
}
export interface ZipEntryInfo {
    readonly path: string;
    readonly method: 0 | 8;
    readonly crc32: number;
    /** 解开以后多大。 */
    readonly size: number;
    readonly compressedSize: number;
    /** 本地头在整个 zip 里从哪开始。 */
    readonly headerAt: number;
}
/** 读了多少：目录、压过的字节、解出来的字节、原样抄走的字节。 */
export interface ZipReadStats {
    directoryBytes: number;
    compressedRead: number;
    inflated: number;
    rawCopied: number;
}
/** 来源读不出来：哪个条目（目录 = "(end record)" / "(central directory)"）、哪一段。原来的错误在 cause。 */
export declare class SourceReadError extends Error {
    readonly path: string;
    readonly offset: number;
    readonly length: number;
    constructor(path: string, offset: number, length: number, cause: unknown);
}
/** 什么时候用 zip64：条目数 ≥ entries；条目的大小 ≥ size；本地头的位置、目录的大小和位置 ≥ offset。 */
export interface Zip64Limits {
    readonly entries: number;
    readonly size: number;
    readonly offset: number;
}
/**
 * 中央目录里 p 处的第 i 项：照目录写的读出条目（写满的那几项去 zip64 扩展里读）、本地头多长（按这一项猜）、下一项从哪开始。
 * 这一项自己说不通 = 拒；和别的项、和目录的位置比的那几样由 open 查。
 */
declare function readCentral(cd: Uint8Array, p: number, i: number, dec: TextDecoder): {
    e: ZipEntryInfo;
    head: number;
    next: number;
};
/** 读 zip：只认上面那种写法能写出来的形状（没有注释、没有加密；zip64 只认我们写的那种）。 */
export declare class ZipReader {
    readonly source: ByteSource;
    readonly stats: ZipReadStats;
    private readonly _codec;
    private readonly _entries;
    /** 本地头多长（按中央目录猜：30 + 名字 + 大小写满了的 20 字节 zip64 扩展）。 */
    private readonly _headLen;
    /** 中央目录从哪开始（数据不许越过它）。 */
    private readonly _cdAt;
    /** 读过本地头的条目：数据从哪开始。 */
    private readonly _dataAt;
    private readonly _inflight;
    private constructor();
    /** 只读文件末尾：最后 98 个字节（够装老的结尾 + zip64 的定位和结尾）+ 中央目录，两次读。 */
    static open(source: ByteSource, codec: ZipCodec): Promise<ZipReader>;
    /** 中央目录里的先后。 */
    entries(): readonly ZipEntryInfo[];
    has(path: string): boolean;
    info(path: string): ZipEntryInfo;
    /**
     * 库里用（ZipWriter.copy 也用；不算对外的口子）：这个条目压过的那一段的 [from, from + length)（相对数据开头）。
     * 第一次碰这个条目时连本地头一起读。不记读了多少（调的人记）。
     */
    _compressed(path: string, from: number, length: number): Promise<Uint8Array>;
    /** 整个条目解开，核 CRC。同一个条目同时被要两次只读一次（后来的拿一份拷贝）。 */
    read(path: string): Promise<Uint8Array>;
    private _readWhole;
    /** 开头至少 n 个字节（n ≥ 整个条目 = read，核 CRC；不然解到够了就停，不核 CRC——没解完核不了）。 */
    readPrefix(path: string, n: number): Promise<Uint8Array>;
    private _readPrefix;
}
/** 从本地头读到的一个条目：目录里那几样（照本地头写的）+ 数据从哪开始、下一个本地头从哪开始。 */
export interface ZipLocalEntry extends ZipEntryInfo {
    readonly dataAt: number;
    readonly next: number;
}
/** 从本地头一个一个往后走（文件头注释「从本地头走」）。不碰中央目录。 */
export declare class ZipWalker {
    readonly source: ByteSource;
    readonly stats: ZipReadStats;
    private readonly _codec;
    /** 每个条目（按本地头的位置）已经读到手的压过的字节，从数据开头起。 */
    private readonly _have;
    constructor(source: ByteSource, codec: ZipCodec);
    /**
     * at 处的本地头。顺手把数据的开头多读 lead 个字节（少一次来回）。
     * 不是本地头、用了数据描述符或加密、压法不认识、名字不是 UTF-8、数据越过文件末尾 = null。来源读不出来照样抛（SourceReadError）。
     */
    entryAt(at: number, lead?: number): Promise<ZipLocalEntry | null>;
    /** 这个条目压过的前 k 个字节：读过的不再读，只补读后面那一段。 */
    private _upTo;
    /** 整个条目解开，核大小和 CRC。 */
    read(e: ZipLocalEntry): Promise<Uint8Array>;
    /** 开头至少 n 个字节（n ≥ 整个条目 = read，核 CRC；不然解到够了就停，不核 CRC）。压过的一段不够就翻倍补读。 */
    readPrefix(e: ZipLocalEntry, n: number): Promise<Uint8Array>;
}
/** 本地头：两个大小有一个装不下 = 两个都写满、带 0x0001 扩展（解开的大小、压过的大小），解开要 4.5。装得下 = 和以前逐字节一样。 */
declare function localHeader(name: Uint8Array, method: 0 | 8, crc: number, csize: number, usize: number, lim: Zip64Limits): Uint8Array;
/** 中央目录的一项：装不下的那几项写满、各带一个进 0x0001 扩展（先后照标准）；带了扩展的解开要 4.5。都装得下 = 和以前逐字节一样。 */
declare function centralHeader(name: Uint8Array, e: ZipEntryInfo, lim: Zip64Limits): Uint8Array;
/**
 * 目录后面的结尾：条目数 ≥ entries、目录的大小或位置 ≥ offset = 先写 zip64 的结尾记录（56 字节，不带扩展数据）+ 定位记录（20 字节），
 * 紧挨着中央目录；老的结尾记录里装不下的那几项写满，装得下的照实写。都装得下 = 只有老的 22 字节，和以前逐字节一样。
 */
declare function endRecords(n: number, cdSize: number, cdAt: number, lim: Zip64Limits): Uint8Array;
/** 测试用（不对外，index.ts 不转出）：头的编码和解码，拿 2^40 这种造不出真文件的数单测。 */
export declare const _zipInternals: {
    readonly localHeader: typeof localHeader;
    readonly centralHeader: typeof centralHeader;
    readonly endRecords: typeof endRecords;
    readonly readCentral: typeof readCentral;
    readonly LIMITS: Zip64Limits;
};
/** 一段一段写 zip。条目的先后照调的先后；同一个路径两次 = 抛。 */
export declare class ZipWriter {
    private readonly _sink;
    private readonly _codec;
    private readonly _chunk;
    private readonly _entries;
    private readonly _names;
    private readonly _seen;
    private _offset;
    private _finished;
    private _busy;
    private readonly _enc;
    private readonly _lim;
    /**
     * chunk = 抄压过的字节时每段多大（默认 1 MiB）。
     * _zip64 = 测试用的内部口子，不对外：把用 zip64 的门槛调小（每一项 1 到真门槛之间的整数），小文件上也走得到 zip64 那几条路。
     */
    constructor(sink: ByteSink, codec: ZipCodec, opts?: {
        readonly chunk?: number;
        readonly _zip64?: Partial<Zip64Limits>;
    });
    private _begin;
    private _write;
    private _done;
    /** 压好写一段（store = 不压）。crc 给了就不再算。 */
    add(path: string, data: Uint8Array, store: boolean, crc?: number): Promise<ZipEntryInfo>;
    /** 从另一份 zip 原样抄一个条目压过的那一段，一段一段，不解开、不核 CRC（as = 换个路径）。 */
    copy(from: ZipReader, path: string, as?: string): Promise<ZipEntryInfo>;
    /** 写中央目录和目录的结尾。之后不能再写。 */
    finish(): Promise<{
        readonly entries: readonly ZipEntryInfo[];
        readonly size: number;
    }>;
}
export {};
