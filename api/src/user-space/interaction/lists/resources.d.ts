import type { AssetReader } from "../../../document-model/asset-workpiece/index.ts";
import type { DepReads } from "../../../derived-data/dependency-graph/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { YesNoQuestion } from "../../tools/tool.ts";
import type { InteractionList } from "./list.ts";
export interface ResourcesDeps {
    readonly doc: {
        readonly reader: AssetReader;
        readonly dependency: DepReads;
        readonly gestureOpen: boolean;
        subscribeChanges(want: {
            readonly json?: boolean;
        }): {
            take(): unknown;
            close(): void;
        };
    };
    /** 读不了的数据，一样一行。 */
    carried(): readonly {
        readonly id: string;
        readonly label: string;
        readonly note: string;
        readonly blocked: string | null;
        readonly cleared: boolean;
    }[];
    /** 清掉 / 放回一样。 */
    toggle(id: string): void;
    /** 做之前问一句。 */
    ask(q: YesNoQuestion, run: () => void): void;
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
}
export declare function openResourcesList(d: ResourcesDeps): InteractionList;
