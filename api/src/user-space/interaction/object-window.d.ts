import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import { type InstancedObjects } from "../../document-model/expansion/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { type ObjectWindowDisplay } from "./ui-interface.ts";
export interface ObjectWindowDeps {
    readonly doc: {
        readonly reader: AssetReader;
        readonly dependency: DepReads;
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
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。done = 做成了说的那一句。 */
    step(calls: readonly Call[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
    /** 做成唯一要一个新的 GUID；不给 = crypto.randomUUID。 */
    newGuid?(): Guid;
}
export interface ObjectWindow {
    readonly open: boolean;
    setOpen(on: boolean): void;
    /** 换成盯着 Active Selection 那一份部件（右键点在部件上「物件设置」：弹菜单之前它已经是 Active），并且开窗。这一层没有 Active 的部件 = 说一句、不动。 */
    pointActive(): void;
    /** 换成盯着现在在的这一层（右键空处「物件设置」），并且开窗。 */
    pointLayer(): void;
    /** 上游（文档、现在在哪一层）或者自己的状态从上次问过以后变过没有。 */
    changed(): boolean;
    /** 这一刻的样子；窗没开着 = null。 */
    display(): ObjectWindowDisplay | null;
    /** 改了一格（key = 那一格的 key，或者 OBJECT_PAGE_KEY = 换一页）。 */
    set(key: string, value: OptionValue): void;
    /** 点了窗里的一个钮；不是这扇窗的 id = false。 */
    act(id: string): boolean;
    close(): void;
}
/** 窗里的钮交回的 id。 */
export declare const OBJECT_MAKE_UNIQUE = "object.makeUnique";
export declare function openObjectWindow(d: ObjectWindowDeps): ObjectWindow;
