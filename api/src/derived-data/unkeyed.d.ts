import { DerivedData, type DerivedDataInput, type DerivedDataList } from "./base.ts";
/** 那唯一的一份的键（名单的照片里这一格叫 all）。 */
declare const ONE = "all";
/** V = 算出来的东西；A = 输入交来的账；D = 交给下游的一笔细账（不交细账的子类不用管，缺省 never）。 */
export declare abstract class UnkeyedDerivedData<V, A, D = never> extends DerivedData<typeof ONE, V> {
    #private;
    protected constructor(name: string, list: DerivedDataList, input: DerivedDataInput<A>);
    /** 从输入从头算一份。 */
    protected abstract build(): V;
    /** 把一笔账补进 value（照现在的输入）。抛了 = 基类记下第一个错、从头算。要交细账的在这里叫 tell。 */
    protected abstract apply(value: V, account: A): void;
    /** 现在的那一份（先取账、该补的补）。拿到就用，不留着。 */
    protected whole(): V;
    /** apply 里叫：这一笔让 d 动了，记进每个下游的细账。 */
    protected tell(d: D): void;
    /** 细账：下游 listen 它，拿到这期间攒下的那几笔；"all" = 说不出是哪几样。 */
    readonly details: DerivedDataInput<readonly D[] | "all">;
    protected compute(): V;
    protected patch(_key: typeof ONE, value: V): boolean;
    /** 从头算一份、不留（名单拍照用）：不碰记着的账。 */
    fromScratch(): V;
}
export {};
