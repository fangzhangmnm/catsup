import type { Version } from "../../backward-compatibility/index.ts";
import { type Args, type Param } from "./parameter-schema.ts";
/** 一条的对外的样子（命令清单、升号时的对照读这一半）。 */
export interface ApiOutsideInfo {
    readonly name: string;
    /** 一句说明，英文，给开发的人和脚本看。交回什么写在这里。 */
    readonly doc: string;
    readonly params: {
        readonly [key: string]: Param;
    };
}
/** 一条的登记：对外的样子 + 做法。交回的是普通数据。 */
export interface ApiOutsideSpec extends ApiOutsideInfo {
    run(args: Args): Promise<unknown>;
}
/** 一个模块对外的样子（一个前缀一个）：号是它自己的三个数，意思同 ApiModule.version。 */
export interface ApiOutsideSurface {
    readonly prefix: string;
    readonly version: Version;
    readonly entries: readonly ApiOutsideInfo[];
}
export interface ApiOutsideModule extends ApiOutsideSurface {
    readonly entries: readonly ApiOutsideSpec[];
}
export declare class OutsideDocumentRegistry {
    #private;
    /** 名字不合规矩、不在自己的前缀下面、重了，参数的 schema写错 = 当场抛。 */
    constructor(modules: readonly ApiOutsideModule[]);
    has(name: string): boolean;
    /** 照名字叫一条。没有这一条、参数对不上 = 抛，什么都没做。 */
    call(name: string, args?: unknown): Promise<unknown>;
    entries(): readonly (ApiOutsideInfo & {
        readonly module: string;
    })[];
    modules(): readonly {
        readonly prefix: string;
        readonly version: Version;
    }[];
}
