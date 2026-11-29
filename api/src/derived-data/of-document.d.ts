import type { AssetReader, DocumentChangeSubscription } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "./base.ts";
import { type SnapTargets } from "./snap-target/index.ts";
import { DisplayGeometries } from "./display-geometry/index.ts";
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
export {};
