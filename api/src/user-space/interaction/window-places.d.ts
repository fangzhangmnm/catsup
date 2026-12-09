import type { KeyStore } from "../workbench/index.ts";
import { type FloatWindowState } from "../workbench/keys.ts";
import type { WindowPlaceDisplay } from "./ui-interface.ts";
type Own = NonNullable<FloatWindowState["own"]>;
/** 交互内核自己开关的一扇窗。 */
export interface KernelWindow {
    open(): boolean;
    /** 这扇窗自己的几样（存进视图的 own）；没有 = undefined。 */
    own(): Own | undefined;
    /** 照存着的开关；own = 存着的那几样（读不懂的自己不理）。 */
    restore(open: boolean, own: Own | undefined): void;
}
/** 壳里的窗（经浮窗的口）。 */
export interface ShellWindows {
    ids(): readonly string[];
    state(id: string): FloatWindowState;
    restore(id: string, s: FloatWindowState): void;
}
export interface WindowPlaces {
    restore(): void;
    follow(): void;
    moved(window: string, field: "left" | "top", n: number): void;
    /** 交互内核自己开关的窗上次摆在哪（display.places）。 */
    display(): {
        readonly [window: string]: WindowPlaceDisplay;
    };
}
export declare function openWindowPlaces(d: {
    readonly view: KeyStore;
    readonly kernel: {
        readonly [window: string]: KernelWindow;
    };
    readonly shell?: ShellWindows;
}): WindowPlaces;
export {};
