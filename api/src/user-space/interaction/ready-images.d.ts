import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** unfolded = 能用；unfolding = 正在解开；failed = 解不开；notPainting = 这样东西不在，或者不是一张画。 */
export type ImageState = "unfolded" | "unfolding" | "failed" | "notPainting";
export interface ImageReadier {
    /** 这张图现在怎么样；还收着 = 这一下就叫它解开。 */
    state(image: Guid): ImageState;
    /** 解不开的那一张为什么；没有解不开 = null。 */
    whyFailed(image: Guid): string | null;
    /** 里面有还没解开的 = 叫解开、交回 true，等到都有了结果（解开了或者解不开）叫一次 run；一张都不用等 = 交回 false，run 不叫。
     *  只记最后一次要等的：等的时候又来了一次，前一次的 run 不叫了。 */
    wait(images: readonly Guid[], run: () => void): boolean;
    /** 不再叫任何人。 */
    close(): void;
}
/** settled = 有一张解开了（why = null）或者解不开（why = 为什么）。 */
export declare function openImageReadier(reader: AssetReader, settled: (image: Guid, why: string | null) => void): ImageReadier;
/** 命令说的话里因为还没解开而没做的那几张画：哪一张、哪个定义的、哪个语义（命令没说 = ""）。 */
export declare function imagesNotReady(comments: readonly {
    readonly code: string;
}[]): readonly {
    readonly image: Guid;
    readonly asset: Guid;
    readonly semantic: string;
}[];
