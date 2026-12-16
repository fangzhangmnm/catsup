import { type Version } from "./version.ts";
/** 对外的样子变了之后，号至少要升哪一位。 */
export type Bump = "none" | "minor" | "major";
/** before → after 升得够不够。号往回走 = 不够。 */
export declare function bumpDone(before: Version, after: Version, needed: Bump): boolean;
/** after 的 major 比 before 的新（升 major 的那一次要在改名和退役的表里有去向）。 */
export declare function majorRaised(before: Version, after: Version): boolean;
/** 改名和退役的表的一行：哪个模块、升到哪个 major 的那一次、怎么变的。数据，只增不减；以后迁移脚本照它做。 */
export type ApiChange = {
    readonly module: string;
    readonly atMajor: number;
    readonly kind: "rename";
    readonly from: string;
    readonly to: string;
} | {
    readonly module: string;
    readonly atMajor: number;
    readonly kind: "retire";
    readonly name: string;
} | {
    readonly module: string;
    readonly atMajor: number;
    readonly kind: "params";
    readonly name: string;
    readonly note: string;
};
/** 表本身（数据）在 src/systems/api/name-changes.ts（2026-12-11 起；这个文件夹不认识任何一条真的命令），叫的人递进来。 */
/** 一个模块从 was 这个 major 升到 now，名单上不见了的命令在表里有没有去向（改名的 from、退役的 name；was 之后、到 now 为止的每一次 major 登记的都算）。交回没有去向的。
 *  比的两页之间可以隔着不止一次 major（一轮 major 没收口时对着开工之前的那一页比）。 */
export declare function withoutApiDestination(module: string, was: number, now: number, gone: readonly string[], table: readonly ApiChange[]): string[];
