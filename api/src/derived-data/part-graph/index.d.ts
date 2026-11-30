import type { DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { DerivedDataList } from "../base.ts";
import { UnkeyedDerivedData } from "../unkeyed.ts";
import { PlaceBook } from "./place-book.ts";
import type { PlacementTurn } from "../orphans.ts";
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
    /** 派生数据的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
    readonly derived: DerivedDataList;
}
export declare function needPartSource(src: PartSource, who: string): void;
type Account = ReadonlyMap<Guid, AssetTouched>;
/** 部件图：一样派生数据（整份只有一份）。建的时候订阅文档模型的 JSON 那一栏，问到才数、才补。
 *  细账（details，上岸表第 106 件）= 哪几份「有没有部件摆着」翻转了（PlacementTurn）；放孤儿几何的那几样听它（../orphans.ts）。 */
export declare class PartGraph extends UnkeyedDerivedData<PlaceBook, Account, PlacementTurn> implements PartReads {
    #private;
    constructor(src: PartSource);
    protected build(): PlaceBook;
    protected apply(book: PlaceBook, account: Account): void;
    protected photo(book: PlaceBook): Json;
    places(owner: Guid): readonly Guid[];
    placedBy(asset: Guid): readonly Guid[];
    placeCount(owner: Guid, asset: Guid): number;
    reaches(from: Guid, to: Guid): boolean;
    /** 不接工件，照现在的样子算一份（对拍和规矩的「从头查」用）。 */
    static scan(reader: AssetReader): PartReads;
}
export {};
