import type { AssetReader, DocumentChangeSubscription } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "./base.ts";
import { type SnapTargets } from "./snap-target/index.ts";
import { DisplayGeometries } from "./display-geometry/index.ts";
import { GeometryBounds } from "./geometry-bounds/index.ts";
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 这份文档的吸附对象（吸附、拾取读）。 */
export declare function snapTargetsOf(src: Src): SnapTargets;
/** 这份文档交给显示的三角形和线（显示入口读；拾取经显示入口读）。 */
export declare function displayGeometriesOf(src: Src): DisplayGeometries;
/** 这份文档每份几何自己的外框（选中的标记读）。 */
export declare function geometryBoundsOf(src: Src): GeometryBounds;
/** 照问法放（上岸表第 111 件）：这份文档上已经开着的、键是几何的那几样派生数据，各把留着的每一份问一次 keep(几何)，答 false 的放掉。
 *  没开的不为此去开；这份文档一样都没开过 = 什么都不做。先放下游、再放上游（哪个先都对，这样下游不用为马上要放的那一份记一次脏）。 */
export declare function releaseGeometryDerivedData(src: {
    readonly derived: object;
}, keep: (geometry: string) => boolean): void;
export {};
