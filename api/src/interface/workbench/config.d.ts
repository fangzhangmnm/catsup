import type { Json } from "./index.ts";
export type ConfigHome = "none" | "file" | "device" | "library";
export type ConfigValue = string | number | boolean;
export interface ConfigKeyDecl {
    readonly def: ConfigValue;
    readonly home: ConfigHome;
    /** 交进来的值 → 合法的样子（数夹到范围、按步长取整……）；不合法 = undefined。存着的值只有 coerce 交回它自己才算合法（读存着的不替人修）。 */
    coerce(v: unknown): ConfigValue | undefined;
}
export interface ConfigGroupDecl {
    readonly name: string;
    /** 版本拍子：一个正整数。只在一个键的意思变了、又不换键名的时候升；加键、删键不用升。 */
    readonly beat: number;
    readonly keys: Readonly<Record<string, ConfigKeyDecl>>;
}
/** 读存着的时候丢掉的一样：哪个配置组、哪个键（整组丢 = 没有 key）、为什么。 */
export interface ConfigDropped {
    readonly group: string;
    readonly key?: string;
    readonly why: string;
}
/** 本机那一家的小口：读出上次写的那一份（没有 = null），写进整份。 */
export interface ConfigDevicePort {
    read(): Json | null;
    write(stored: Json): void;
}
export interface ConfigCursor {
    take(): readonly string[] | null;
    close(): void;
}
export interface Config {
    /** 改过的值，没改过 = 声明里的默认。配置组、键没登记 = 抛（写错了名字是程序的错）。 */
    get(group: string, key: string): ConfigValue;
    /** 照声明改成合法的样子再写；不合法 = false，什么都不变。 */
    set(group: string, key: string, value: unknown): boolean;
    /** 回到默认：给了 key 只这一个键，不给 = 整组。 */
    reset(group: string, key?: string): void;
    /** 这个配置组的声明（交互内核拼用户配置字段时用）。 */
    describe(group: string): ConfigGroupDecl;
    cursor(): ConfigCursor;
    /** 壳存盘时叫：住文件的那几组改过的值。 */
    exportFile(): Json;
    /** 壳开文件时叫：住文件的值整份换成读进来的这一份；交回丢掉了什么（壳说一句）。 */
    importFile(stored: Json): readonly ConfigDropped[];
}
export declare function openConfig(groups: readonly ConfigGroupDecl[], opts?: {
    readonly device?: ConfigDevicePort; /** 读本机那一家时丢掉的（开的时候读一次）。 */
    readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void;
}): Config;
