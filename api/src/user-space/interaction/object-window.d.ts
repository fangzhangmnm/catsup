import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { type ObjectWindowDisplay } from "./ui-interface.ts";
import type { ObjectSectionDeps, ObjectSectionSourceOf } from "./object-sections/source.ts";
export interface ObjectWindowDeps extends ObjectSectionDeps {
    readonly doc: ObjectSectionDeps["doc"] & {
        instances(root: Guid): InstancedObjects;
        subscribeChanges(want: {
            readonly json?: boolean;
            readonly tables?: boolean;
        }): {
            take(): unknown;
            close(): void;
        };
    };
    /** 现在在哪一层（工作台的视图）。 */
    layerPath(): readonly string[];
    /** 窗里的节由谁交，照先后。 */
    readonly sources: readonly ObjectSectionSourceOf[];
}
export interface ObjectWindow {
    readonly open: boolean;
    setOpen(on: boolean): void;
    /** 换成盯着 Active Selection 那一份部件（右键点在部件上「物件设置」：弹菜单之前它已经是 Active），并且开窗。这一层没有 Active 的部件 = 说一句、不动。 */
    pointActive(): void;
    /** 换成盯着现在在的这一层（右键空处「物件设置」），并且开窗。 */
    pointLayer(): void;
    /** 换成盯着这一份（从根下来的路；根 = []），开窗，换到给的那一页（层级行上修改器的小图标；2026-12-09）。 */
    pointPath(path: readonly string[], page?: string): void;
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
/** 第一行后面修改器的小图标点了 = 换到「修改器」那一页。 */
export declare const OBJECT_SHOW_MODIFIERS = "object.showModifiers";
export declare function openObjectWindow(d: ObjectWindowDeps): ObjectWindow;
