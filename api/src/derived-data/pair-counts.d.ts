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
