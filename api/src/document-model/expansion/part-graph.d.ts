import type { DocumentChangeSubscription, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { type DerivedList } from "../derived/index.ts";
export interface PartReads {
    /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
    places(owner: Guid): readonly Guid[];
    /** 父亲：直接摆着 asset 的那些东西（去过重，照 guid 排）。 */
    placedBy(asset: Guid): readonly Guid[];
    /** owner 的部件摆 asset 几次。 */
    placeCount(owner: Guid, asset: Guid): number;
    /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
    reaches(from: Guid, to: Guid): boolean;
}
/** 部件图建在什么上面：读的面、开账、名单。工件就是一个。 */
export interface PartSource {
    readonly reader: AssetReader;
    /** 只要 JSON 那一栏（第二十三刀第 2 节）。 */
    subscribeChanges(want: {
        readonly json: true;
    }): DocumentChangeSubscription;
    /** 算出来的表的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
    readonly derived: DerivedList;
}
export declare function needPartSource(src: PartSource, who: string): void;
/** 部件图。只在一处被喂：建的时候自己开一本工件的账，问到才补。 */
export declare class PartGraph implements PartReads {
    #private;
    /** 建的时候照现在的样子从头数一遍，之后问到才把账上的补进来。 */
    constructor(src: PartSource);
    /** 补账出过的第一个错（null = 没出过）。 */
    get fault(): {
        readonly error: unknown;
    } | null;
    /** 从头来过。重数抛了 = 读就抛，原样往外抛。 */
    rebuild(): void;
    /** 承重：摆不出圈那条规矩要问它（第二十二刀第 1 节）。 */
    get loadBearing(): boolean;
    get discard(): "never";
    /** 拍照：先补账，交这张表现在的样子。 */
    snapshot(): Json;
    /** 照工件现在的样子从头数一份（不动这张表；认不出的主人整张不算，和读法一样）。 */
    scratch(): Json;
    places(owner: Guid): readonly Guid[];
    placedBy(asset: Guid): readonly Guid[];
    placeCount(owner: Guid, asset: Guid): number;
    reaches(from: Guid, to: Guid): boolean;
    /** 不接工件，照现在的样子算一份（对拍和规矩的「从头查」用）。 */
    static scan(reader: AssetReader): PartReads;
}
