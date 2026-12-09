import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../../document-model/undo/index.ts";
import { type InstancedObjects } from "../../../document-model/expansion/index.ts";
import type { PickHit } from "../../../systems/pick/index.ts";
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
    /** 点了行上修改器的小图标：看这一份（从根下来的路）的修改器（交互内核递：物件设置窗口盯着它、开「修改器」那一页）。不递 = 点了什么都不做。 */
    showModifiers?(path: readonly string[]): void;
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。说的话：done = 做成了说的那一句。 */
    step(calls: readonly Call[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
    /** 展开着哪些、合不合成一行（工作台的视图；按这个场景记）。 */
    expanded(): readonly string[];
    setExpanded(ids: readonly string[]): void;
    merged(): boolean;
    setMerged(on: boolean): void;
    /** 右键一行：hit = 点中的那一份部件（null = 现在在的这一层自己，同点在空处）；弹出来的钉在 row 那一行上。 */
    context(hit: PickHit | null, row: string): void;
}
export declare function openHierarchyList(d: HierarchyDeps): InteractionList;
