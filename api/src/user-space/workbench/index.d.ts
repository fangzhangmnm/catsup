import type { Version } from "../../backward-compatibility/index.ts";
import { type Config, type ConfigDevicePort, type ConfigDropped, type ConfigGroupDecl } from "./config.ts";
/** 键的值：普通的 JSON（存文件时原样写出去）。 */
export type Json = null | boolean | number | string | readonly Json[] | {
    readonly [k: string]: Json;
};
export type Home = "file" | "device" | "library";
export interface WorkbenchKey<T> {
    readonly name: string;
    readonly home: Home;
    readonly initial: T;
    check(v: unknown): v is T;
}
/** 视图、AppState 里的一个子模块：一组一起升号的键。name = 存进文件的名字；version = 这个子模块现在的号（三个数的意思照文件协议：
 *  加键 = minor；改一个键的意思又不换名字 = 换新名字，或者升 major——升了 major，老文件里的这个子模块拒读、带着，别的子模块照读）。 */
export interface WorkbenchSubmodule {
    readonly name: string;
    readonly version: Version;
    readonly keys: readonly WorkbenchKey<unknown>[];
}
/** 读存着的时候没读的一样：哪个键（带 scope 的写「键@scope」；整份 = ""）、为什么。 */
export interface KeyDropped {
    readonly key: string;
    readonly why: string;
}
export interface WorkbenchCursor {
    take(): readonly string[] | null;
    close(): void;
}
export interface KeyStore {
    get<T>(key: WorkbenchKey<T>, scope?: string): T;
    set<T>(key: WorkbenchKey<T>, value: T, scope?: string): void;
    cursor(): WorkbenchCursor;
    exportFile(): Json;
    /** 住文件的格整份换成读进来的（null = 全照 initial）；交回没读的。 */
    importFile(j: Json): readonly KeyDropped[];
}
/** 工作台：三个顶层对象。配置 = 配置组 + 键 + 值；视图、AppState 各是一张键的表。 */
export interface Workbench {
    readonly config: Config;
    readonly view: KeyStore;
    readonly appState: KeyStore;
}
export declare function openWorkbench(keys: {
    readonly config: readonly ConfigGroupDecl[];
    readonly view: readonly WorkbenchSubmodule[];
    readonly appState: readonly WorkbenchSubmodule[];
}, opts?: {
    readonly device?: ConfigDevicePort;
    readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void;
}): Workbench;
export declare function openKeyStore(keys: readonly WorkbenchKey<unknown>[]): KeyStore;
