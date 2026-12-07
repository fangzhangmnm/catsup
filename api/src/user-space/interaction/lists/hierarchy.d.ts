import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../../document-model/undo/index.ts";
import { type InstancedObjects } from "../../../document-model/expansion/index.ts";
import type { InteractionList } from "./list.ts";
export interface HierarchyDeps {
    readonly doc: {
        readonly reader: AssetReader;
        instances(root: Guid): InstancedObjects;
        subscribeChanges(want: {
            readonly json?: boolean;
            readonly tables?: boolean;
        }): {
            take(): unknown;
            close(): void;
        };
    };
    readonly scene: Guid;
    /** 现在在哪一层（工作台的视图）。 */
    layerPath(): readonly string[];
    setLayerPath(path: readonly string[]): void;
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。说的话：done = 做成了说的那一句。 */
    step(calls: readonly Call[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
}
export declare function openHierarchyList(d: HierarchyDeps): InteractionList;
