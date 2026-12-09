import type { CrashStore, LuggageTag } from "./ports.ts";
/** 文档多久没有再写才拍（毫秒）。 */
export declare const SHADOW_IDLE_MS = 30000;
/** 开着的那一份文档，崩溃影子要问的几样。文档的生命周期递。 */
export interface ShadowSubject {
    /** 改过没存。 */
    unsaved(): boolean;
    /** 上次问过之后文档写过没有（问一次清一次）。 */
    written(): boolean;
    /** 现在能不能拍：一步开着、新建打开保存做到一半 = 不能。 */
    ready(): boolean;
    /** 和保存同一份字节（加密的 = 包好的密文）。不钉、不动检查点。null = 这一拍拍不了（加密的、手上没口令：不留明文），文档下一次写过再试。 */
    bytes(): Promise<Uint8Array | null>;
    /** 带后缀的文件名（给恢复时看的，不是身份）。 */
    name(): string;
    home(): "file" | "none";
}
export interface ShadowPorts {
    readonly store: CrashStore;
    mintTag(): LuggageTag;
    /** 现在的时刻（毫秒）。 */
    now(): number;
    /** 这一页拿着这张行李牌，拿到页面没了为止（页面崩了、关了，浏览器自己放）。不给 = 不分辨别的窗口。 */
    hold?(tag: LuggageTag): void;
    release?(tag: LuggageTag): void;
    /** 这张行李牌现在别的窗口拿着吗。 */
    heldElsewhere?(tag: LuggageTag): Promise<boolean>;
    report(what: string, e: unknown): void;
}
/** 上次留下来的一帧（不带字节）。 */
export interface Leftover {
    readonly tag: LuggageTag;
    readonly name: string; /** 拍的时刻（毫秒）。 */
    readonly at: number;
    readonly home: "file" | "none";
}
export interface CrashShadow {
    /** 换了一份文档（null = 没有开着的）：上一份的帧删掉，这一份铸一张新的行李牌。unshot = 这一份一装上就有没拍过的东西（恢复出来的）。 */
    follow(subject: ShadowSubject | null, opts?: {
        readonly unshot?: boolean;
    }): void;
    /** 隔一会儿叫一次（一秒）：照文件头的规矩拍或者删。 */
    tick(): Promise<void>;
    /** 页面要到后台了：不等空闲，该拍就拍。 */
    flush(): Promise<void>;
    /** 存成了：删。 */
    saved(): void;
    /** 开机：上次留下来的帧，新的在前。别的窗口拿着的、这一页自己的不算。读不出来 = 空的。 */
    leftovers(): Promise<readonly Leftover[]>;
    /** 取走一帧的字节（取和删是同一下，两个窗口只有一个拿得到）。不在了 = null。 */
    take(l: Leftover): Promise<Uint8Array | null>;
    /** 取走了但是没恢复成：放回去，下次开机再问。 */
    putBack(l: Leftover, bytes: Uint8Array): Promise<void>;
    /** 人明说丢掉。 */
    discard(l: Leftover): Promise<void>;
}
export declare function createCrashShadow(ports: ShadowPorts): CrashShadow;
