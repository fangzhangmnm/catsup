import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
export declare const byStr: (a: string, b: string) => 0 | 1 | -1;
export declare const EMPTY: readonly never[];
export declare class PlaceBook {
    #private;
    constructor(who: string);
    /** owner 认不出东西（什么都不摆）。 */
    bad(g: Guid): boolean;
    /** owner 摆着谁各几次（认不出的主人也照记着，读的人自己看 bad）。 */
    from(owner: Guid): ReadonlyMap<Guid, number> | undefined;
    /** 谁摆着 asset 各几次。 */
    to(asset: Guid): ReadonlyMap<Guid, number> | undefined;
    photo(): Json;
    /** 照 reader 现在的样子从头数一份照片（不动这一本；认不出的主人整张不算）。 */
    static scratch(r: AssetReader, who: string): Json;
    /** 清掉、照 reader 现在的样子从头数（不交边）。 */
    rebuild(r: AssetReader): void;
    /** asset 现在有没有部件摆着（摆它的主人里至少有一个认得出东西）。 */
    placed(asset: Guid): boolean;
    /** 把账上的补进来（只看 JSON 那一栏；第二十三刀第 2 节）。交回「有没有部件摆着」翻转了的那几样（上岸表第 106 件，照 guid 排）。
     *  算法：动一个主人之前，记下它现在摆着的（认不出东西的主人 = 什么都不摆）；动完再看它摆着的；两头出现过的每一样，第一次碰到时记下补之前有没有人摆
     *  （= 别的主人摆着它，或者这个主人补之前摆着它；别的主人里在这一笔里先动过的，碰过它的话已经记过了）。补完逐个比。代价随账上那几个主人摆着的东西。 */
    apply(t: ReadonlyMap<Guid, AssetTouched>, r: AssetReader): {
        asset: Guid;
        placed: boolean;
    }[];
}
