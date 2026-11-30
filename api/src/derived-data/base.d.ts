import type { Json } from "../document-model/undo/index.ts";
/** 一份订阅（一本账）：从订阅（或上一次 take）到现在，这个输入哪里动过。没动 = null。可以多报，不许漏。close 之后不再记。 */
export interface DerivedDataSubscription<Change> {
    take(): Change | null;
    close(): void;
}
/** 一个输入 = 能在它上面订阅的东西。 */
export interface DerivedDataInput<Change> {
    subscribe(): DerivedDataSubscription<Change>;
}
/** 第三类输入：上层的壳更新的参数。壳 set；和原来相等（same，缺省 Object.is）不算动。读的人不知道是谁放的。 */
export declare class DerivedDataInputParameter<T> implements DerivedDataInput<true> {
    #private;
    constructor(initial: T, same?: (a: T, b: T) => boolean);
    get value(): T;
    set(value: T): void;
    subscribe(): DerivedDataSubscription<true>;
}
/** 留着的一份脏到什么程度：clean = 没关系；patch = 能原地补；rebuild = 得从头算；gone = 这一份没了，放掉。 */
export type DerivedDataDirt = "clean" | "patch" | "rebuild" | "gone";
/** 一样派生数据交给下游的变动：哪几份动过；"all" = 全部。 */
export type DerivedDataKeysChanged<K> = ReadonlySet<K> | "all";
/** listen 的「怎么翻」拿到的记号笔。只许往重里记：已经更脏的不会被记轻。 */
export interface DerivedDataMark<K> {
    /** 这一份脏到 dirt。没留着这一份 = 自己这边什么都不做（没人拿它算过东西），只告诉下游这一份动过。 */
    (key: K, dirt: DerivedDataDirt): void;
    /** 留着的每一份都脏到 dirt。 */
    all(dirt: DerivedDataDirt): void;
    /** 这一份现在留着吗（没留着的不用费事去判）。 */
    kept(key: K): boolean;
}
/** 算的时候读别的派生数据用它：平时 = 上游留着的那一份；拍「从头算的」照片时 = 上游也从头算的。 */
export type DerivedDataRead = <K2, V2>(from: DerivedData<K2, V2>, key: K2) => V2;
/** 名单（DerivedDataSubscribers 就是一个）：登记的是派生数据本身，交回拿掉这一行的函数。名字重了 = 抛（名单自己抛）。 */
export interface DerivedDataList {
    add(derived: DerivedData<any, any>): () => void;
}
/** 派生数据的基类。K = 一份的键（每样东西一份的 = 那样东西的身份；整份只有一份的 = 一个固定的键）；V = 算出来的东西。
 *  问到才补，不问不花。交出去的 V 下一次输入变了之后可能被原地改掉（patch）：拿到就用，不留着。
 *  compute 抛了 = 原样抛给问的人（「读不懂」要当成一种值的，子类自己放进 V）。patch 抛了 / 交 false = 当作补不了，从头算；「怎么翻」抛了 = 留着的全部重算。
 *  后两种抛的第一个错记在名单那一行的 fault 上。 */
export declare abstract class DerivedData<K, V> implements DerivedDataInput<DerivedDataKeysChanged<K>> {
    #private;
    /** name = 名单上的名字。 */
    protected constructor(name: string, list: DerivedDataList);
    /** ① 听谁。构造时每个输入叫一次。how 把这个输入交来的变动翻成「哪几份脏到什么程度」：可以往重里报，不许往轻里报。 */
    protected listen<C>(input: DerivedDataInput<C>, how: (change: C, mark: DerivedDataMark<K>) => void): void;
    /** ② 怎么派生：从头算一份。只许读自己听着的输入；读别的派生数据经 read。 */
    protected abstract compute(key: K, read: DerivedDataRead): V;
    /** 可选：照现在的输入原地补 value，补完必须和从头算的一样。false 或者抛 = 补不了，基类从头算。 */
    protected patch?(key: K, value: V, read: DerivedDataRead): boolean;
    /** 拍成普通 JSON（名单对账用）：同样的内容拍出来逐字一样。 */
    protected abstract photo(value: V): Json;
    /** 名单的照片里这一份的名字（照片照它排）。缺省 String(key)。 */
    protected keyName(key: K): string;
    /** 名单上的名字。 */
    get name(): string;
    /** 补的时候、翻账的时候第一次出的错（null = 没出过）。只读，不清。 */
    get fault(): {
        readonly error: unknown;
    } | null;
    /** 留着的全部扔掉（下一次问到从头算）；下游 = 全部动过。 */
    rebuild(): void;
    /** 拍照：留着的每一份现在的样子（先取账、该补的补）。 */
    snapshot(): Json;
    /** 拍照：留着的每一份，从输入从头算的样子（不动留着的）。 */
    scratch(): Json;
    /** 这一份现在的。 */
    get(key: K): V;
    /** 不看留着的、从输入从头算一份，不留（上游是派生数据的也叫它从头算）。别人拍「从头算的」照片用。 */
    fromScratch(key: K): V;
    /** 别的派生数据拿我当输入：交「哪几份动过」。下游来取账时，我先把自己的账取了、标好脏，不算。 */
    subscribe(): DerivedDataSubscription<DerivedDataKeysChanged<K>>;
    /** 照问法放（上岸表第 111 件）：留着的每一份问一次 keep(键)，答 false 的放掉（下游 = 那几份动过；下一次问到重算）。被叫才做，自己不会叫。
     *  keep 抛了 = 原样抛给叫的人，已经放掉的不回来（扔了只会慢）。代价随留着的份数。 */
    releaseUnless(keep: (key: K) => boolean): void;
    /** 关掉订阅、从名单上拿掉、留着的放掉。之后 get = 抛。叫第二次 = 什么都不做。 */
    close(): void;
}
