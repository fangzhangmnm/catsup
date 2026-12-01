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
export interface WorkbenchCursor {
    take(): readonly string[] | null;
    close(): void;
}
export interface KeyStore {
    get<T>(key: WorkbenchKey<T>, scope?: string): T;
    set<T>(key: WorkbenchKey<T>, value: T, scope?: string): void;
    cursor(): WorkbenchCursor;
    exportFile(): Json;
    importFile(j: Json): void;
}
/** 工作台：三个顶层对象，各是一张键的表。 */
export interface Workbench {
    readonly config: KeyStore;
    readonly view: KeyStore;
    readonly appState: KeyStore;
}
export declare function openWorkbench(keys: {
    readonly config: readonly WorkbenchKey<unknown>[];
    readonly view: readonly WorkbenchKey<unknown>[];
    readonly appState: readonly WorkbenchKey<unknown>[];
}): Workbench;
export declare function openKeyStore(keys: readonly WorkbenchKey<unknown>[]): KeyStore;
