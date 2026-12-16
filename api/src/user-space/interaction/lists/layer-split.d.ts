import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { PaintLayerColor } from "../../../systems/paint/index.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
/** 给颜色起名的口（app 壳照家族色表给；测试里可以不给 = 名字写 #rrggbb）。 */
export interface ColorNaming {
    /** 能用来起名的几套色名，第一次开弹窗用哪一套。 */
    readonly sets: readonly {
        readonly id: string;
        readonly label: string;
    }[];
    readonly initial: string;
    /** color（"#rrggbb"）在 set 这一套里叫什么。 */
    name(set: string, color: string): string;
}
/** 最多拆几个（画画软件同一个数）。 */
export declare const MOST_PARTS = 8;
/** 上一次拆几个、用哪一套色名：这一份文档开着时记着，不进文件。 */
export interface SplitChoices {
    count: number;
    set: string | null;
}
/** 对着一个图层的「按颜色拆开」要开的弹窗。colorsOf(几种) = 这个图层拆之前的代表色；room = 这张画还放得下拆成几个。拆不了 = 交回一句为什么。 */
export declare function layerSplitEdit(d: {
    readonly asset: Guid;
    readonly semantic: string;
    readonly layer: number;
    readonly layerName: string;
    readonly room: number;
    colorsOf(count: number): readonly PaintLayerColor[];
    readonly naming: ColorNaming | undefined;
    readonly choices: SplitChoices;
}): LastStepEdit | string;
