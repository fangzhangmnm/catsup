import type { Version } from "../../backward-compatibility/index.ts";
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
    /** 这个配置组现在的号（三个数；升哪一位看文件协议大局图第二组）。 */
    readonly version: Version;
    readonly keys: Readonly<Record<string, ConfigKeyDecl>>;
}
/** 读存着的时候丢掉的一样：哪个配置组、哪个键（整组丢 = 没有 key）、为什么。 */
export interface ConfigDropped {
    readonly group: string;
    readonly key?: string;
    readonly why: string;
}
/** 一个家的值：配置组 → 键 → 值。 */
export type ConfigValues = Readonly<Record<string, Readonly<Record<string, unknown>>>>;
/** 本机那一家的小口：读出上次写的那一份（没有、读不了 = null），写进整份。存成什么样归装它的人（./files.ts 的 deviceConfigPort）。 */
export interface ConfigDevicePort {
    read(): ConfigValues | null;
    write(values: ConfigValues): void;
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
    /** 住这个家的每个键现在的值（全部明写；一个键都没有的配置组不在里面）。存盘时叫 "file"。 */
    exportHome(home: ConfigHome): ConfigValues;
    /** 住这个家的值整份换成给的这一份（没给的键 = 默认）；交回没读的（值不合法、不认识的）。开文件时叫 "file"。 */
    importHome(home: ConfigHome, values: ConfigValues | null): readonly ConfigDropped[];
}
export declare function openConfig(groups: readonly ConfigGroupDecl[], opts?: {
    readonly device?: ConfigDevicePort; /** 读本机那一家时丢掉的（开的时候读一次）。 */
    readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void;
}): Config;
