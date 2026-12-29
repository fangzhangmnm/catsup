interface Said {
    readonly code: string;
}
/** 画跟没跟上那几句以外的话（auto uv 说「不归它管」的那一句已经在 paintNotFollowed 里了，也算画的）。 */
export declare function withoutPaintFollowed<T extends Said>(comments: readonly T[]): readonly T[];
/** 半句；没有要说的 = 空。 */
export declare function paintFollowedText(comments: readonly Said[]): string;
export {};
