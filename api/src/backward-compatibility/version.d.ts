export interface Version {
    readonly major: number;
    readonly minor: number;
    readonly patch: number;
}
export declare function version(major: number, minor: number, patch: number): Version;
/** 文件里的写法「21.0.0」→ 三个数。别的写法（一个整数、少一位、带前缀、不是字符串）= null，由叫的人决定怎么办。 */
export declare function parseVersion(text: unknown): Version | null;
export declare function formatVersion(v: Version): string;
/** 负 = a 比 b 老，0 = 一样，正 = a 比 b 新。三位都比（判断怎么读的时候 patch 不参与，那在 judge.ts）。 */
export declare function compareVersions(a: Version, b: Version): number;
/** 几个号里最新的那一个（一份内容用到几样东西，最低需要的号 = 其中最新的）。 */
export declare function newestVersion(first: Version, ...rest: Version[]): Version;
