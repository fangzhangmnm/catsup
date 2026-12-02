/** 打字里的份数：op = 切成几份（/）还是重复几次（*）。 */
export interface TypedRepeat {
    readonly op: "/" | "*";
    readonly n: number;
}
/** 拆开的结果：量的那一半（没打 = null，量照鼠标）、份数（没打 = null）。 */
export interface TypedSplit {
    readonly amount: string | null;
    readonly repeat: TypedRepeat | null;
}
/** 份数最多多少（和倒角的段数上限一样）。 */
export declare const TYPED_REPEAT_MAX = 1000;
/** 把打的字拆成量和份数。份数写了一半（「1m/」）= 份数 null、error 说一句；份数是 0 或者太大 = error。 */
export declare function splitTypedRepeat(text: string): TypedSplit | {
    readonly error: string;
};
/** 照份数拆一个量：交回每一份多少、一共几份。/N = 量 ÷ N、N 份；*N = 量、N 份；没份数 = 量、1 份。 */
export declare function perStep(amount: number, repeat: TypedRepeat | null): {
    readonly each: number;
    readonly steps: number;
};
/** 提示行上的那一截：「，分成 4 节」/「，每节这么多、一共 4 节」。unit = 节 / 圈 / 份。 */
export declare function repeatSay(repeat: TypedRepeat | null, unit: string): string;
