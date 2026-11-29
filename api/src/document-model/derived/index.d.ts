import type { Json } from "../undo/index.ts";
/** 两头都能查的次数表：a → { b: 次数 }，b → { a: 次数 }。只记，不知道意思。 */
export declare class PairCounts<A, B> {
    #private;
    constructor(who: string);
    /** a → b 的次数加 d。掉到零以下 = 抛（表的毛病）；到零 = 那一对拿掉。 */
    bump(a: A, b: B, d: number): void;
    /** a 那一行（没有 = undefined）。交的是表里那一份：只读，下一次改表之后跟着变。 */
    from(a: A): ReadonlyMap<B, number> | undefined;
    /** 反着：谁 → b。 */
    to(b: B): ReadonlyMap<A, number> | undefined;
    /** 照 a 交出每一行 [a, 那一行]（拍照用；第二十二刀补第 1 件）。只读、不排序。空的行、次数是零的格不交——到零就拿掉了，「减到零了」和「从来没有过」一样。 */
    rows(): IterableIterator<readonly [A, ReadonlyMap<B, number>]>;
    clear(): void;
}
/** 什么时候扔（名单只登记，不替人扔；扔的是登记的人或者用的人）：
 *  never = 登记着就一直留着；leaveEditTime = 只给在编辑态的东西装，一样东西出了编辑态，它那一份就没有了（「编辑态」是工件的词，名单不认识它的意思）；
 *  anytime = 随时能扔，下次用到再算（两步之间叫它的 rebuild() 就是扔）。 */
export type Discard = "never" | "leaveEditTime" | "anytime";
/** 名单上的一张表：能从头重算、记着第一次坏的错、说得出承不承重和什么时候扔、拍得出两张照片。 */
export interface Listed {
    rebuild(): void;
    readonly fault: {
        readonly error: unknown;
    } | null;
    /** 承不承重：规矩或者写之前要问它 = true。 */
    readonly loadBearing: boolean;
    /** 什么时候扔。 */
    readonly discard: Discard;
    /** 拍照：这张表现在规范的样子（先把账上的补进去）。普通的 JSON；同样的内容拍出来逐字一样（键、清单都排好）。 */
    snapshot(): Json;
    /** 从真相从头算一份照片。不动这张表；不读别的表；不读这张表自己记着的任何东西。 */
    scratch(): Json;
}
/** photos() 的一行：哪张表拍的时候抛了 = error 记下、两张照片给 undefined。 */
export interface Photo {
    readonly name: string;
    readonly loadBearing: boolean;
    readonly discard: Discard;
    readonly snapshot: Json | undefined;
    readonly scratch: Json | undefined;
    readonly error: unknown | null;
}
/** 算出来的表的名单。平时只登记、只被问：表是问到才自己补的，名单不驱动刷新。
 *  只有一个口叫表做事：rebuildAll，坏了（比如整条历史作废）、全部整张重来时用。 */
export declare class DerivedList {
    #private;
    /** 登记一张表。名字重了 = 抛。交回拿掉这一行的函数（大刀第四十三刀）：只拿掉自己登记的那一行；叫第二次、那一行已经换成别的表 = 什么都不做。 */
    add(name: string, table: Listed): () => void;
    /** 有哪些表、各自承不承重、什么时候扔、坏没坏过（照名字排）。 */
    list(): readonly {
        readonly name: string;
        readonly loadBearing: boolean;
        readonly discard: Discard;
        readonly fault: {
            readonly error: unknown;
        } | null;
    }[];
    /** 照名字的先后，每张表拍两张（snapshot、scratch）。哪张抛了，error 记下（抛的是 null / undefined 也换成一个说明的错）、两张照片给 undefined，接着拍下一张。名单自己不比。 */
    photos(): readonly Photo[];
    /** 坏了、全部整张重来：照名字的先后把名单上每张表 rebuild() 一遍；哪张抛了，记下它的错、接着做下一张。
     *  交回每张的结果（error = null 是重算成了；抛的是 null / undefined 也算没成，换成一个说明的错）。平时的补账不经这里。 */
    rebuildAll(): readonly {
        readonly name: string;
        readonly error: unknown | null;
    }[];
}
/** 照戳留一份的问法：这样东西现在的戳（没有 = null）；它在开着的这一步里算改过的地方写过没有（工件读的面上的 modifiedInStep）。 */
export interface StampQuery<K> {
    stamp(key: K): string | null;
    modifiedInStep(key: K): boolean;
}
/** 照戳留一份（小刀「留着的数据照戳认」，edited 2026-11-26 by Claude Opus 5.5）：每样东西留一份算好的，记着留的时候它的戳。
 *  compute 在构造时给一次（大刀第四十三刀）。get(key)：这一步里写过 = 现算、不留，原来留着的那份不动；没写过、戳和留的时候一样 = 交回留着的；戳不一样或者没留过 = 算、留下；
 *  戳是 null = 现算、不留。只用传进来的问法，不读别的；不知道留的是什么。
 *  靠的是工件的承诺：没写过 = 算改过的地方就是戳说的那一份。所以 compute 只许读算改过的地方（不算改过的地方变了，戳不换，留着的会旧）。
 *  代价（指导意见）：问一次 = 问一次 modifiedInStep + 读一次戳；留着的随用到的东西涨。东西没了什么时候放掉归用的人（document 的 addPerAsset：每次发布之后，edited 2026-11-26 by Claude Opus 5.5，第五十一刀第三处）。 */
export declare class KeepByStamp<K, V> {
    #private;
    constructor(query: StampQuery<K>, compute: (key: K) => V);
    get(key: K): V;
    /** 留着的是哪几样（拍照用：照它们拍 get 现在交的、和从头算的）。一份拷贝。 */
    keys(): K[];
    clear(): void;
    /** 放掉这一样留着的（没留着 = 什么都不做）。之后 get 它 = 照常算、照常留。 */
    forget(key: K): void;
}
/** 一张表的看护。take = 交出账上的并清账（没有 = null）；apply = 把它补进表；rebuild = 从头重算（先清表）。问表之前叫 fresh()。 */
export declare class Derived<T> {
    #private;
    constructor(who: string, take: () => T | null, apply: (t: T) => void, rebuild: () => void);
    /** 补的时候第一次出的错（null = 没出过）。只读，不清。 */
    get fault(): {
        readonly error: unknown;
    } | null;
    /** 把账上的补进表。补的时候抛了 = 记下第一个错、从头重算；重算也抛 = 这张表读不了，fresh() 抛，直到下一次重算成。 */
    fresh(): void;
    /** 明着从头重算（坏了手动重来、测试用）。账上的一起清掉。抛了 = 读不了，原样往外抛。 */
    rebuild(): void;
}
