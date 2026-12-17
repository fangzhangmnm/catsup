import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { DerivedDataSource } from "../../../systems/api/registry.ts";
import type { Workbench } from "../../workbench/index.ts";
/** 界面循环的一段：每次同步叫 sync。 */
export interface PaintAhead {
    sync(): void;
    close(): void;
}
export declare function openPaintAhead(deps: {
    readonly doc: DerivedDataSource & {
        readonly gestureOpen: boolean;
        subscribeChanges(want: {
            readonly json?: boolean;
            readonly tables?: boolean;
            readonly blob?: boolean;
        }): {
            take(): unknown;
            close(): void;
        };
    };
    readonly wb: Workbench;
    readonly scene: Guid;
    readonly layerPath: () => readonly string[];
}): PaintAhead;
