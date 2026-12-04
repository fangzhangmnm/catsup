import type { Client, Lease } from "./client.ts";
import { type OldMajorReader } from "./old-major-readers.ts";
import { type Version } from "./version.ts";
/** 一格为什么封着。 */
export type SealedWhy = 
/** 文件里的 major 比程序老，没有声明可以直接读，也没有「读旧 major」的代码。 */
"older-major"
/** 文件里的 major 比程序新。 */
 | "newer-major"
/** 放号的格子里的东西读不成三个数。 */
 | "unreadable-version"
/** 里面的内容不是这个客户写出来的样子。 */
 | "unreadable-content"
/** 有「读旧 major」的代码，人没同意转。 */
 | "conversion-declined"
/** 它离不了的一个租客封着。 */
 | "needs-sealed-tenant";
export type CarriedWhy = SealedWhy | "unknown-tenant" | "unknown-field";
export interface CarriedLease extends Lease {
    readonly why: Exclude<CarriedWhy, "unknown-field">;
    readonly bytes: number;
}
export interface CarriedField {
    readonly name: string;
    readonly value: unknown;
    readonly bytes: number;
}
/** 一个客户的一份内容里带着没读的东西。 */
export interface Carried {
    /** 不认识的字段。 */
    readonly fields: readonly CarriedField[];
    /** 整格带着的租客：封着的、不认识的。 */
    readonly leases: readonly CarriedLease[];
    /** 读了的租客里面带着的：占哪里 → 它带着的。 */
    readonly tenants: ReadonlyMap<string, Carried>;
}
export declare const NOTHING_CARRIED: Carried;
/** 单子上的一行：是什么、多大。 */
export interface CarriedEntry {
    /** 在哪：从最外面的客户一路进来经过的每一格的名字；最后一段之前是它的房东。 */
    readonly where: readonly string[];
    readonly kind: "tenant" | "field";
    /** 这一格 / 这个字段的名字。 */
    readonly name: string;
    /** 是谁（字段 = null）。 */
    readonly who: string | null;
    /** 文件里写的号（字段、读不出号的 = null）。 */
    readonly version: Version | null;
    readonly why: CarriedWhy;
    readonly bytes: number;
}
/** 带着的东西的单子：封着的客户、不认识的客户、不认识的字段，一样一行。 */
export declare function listCarried(carried: Carried, where?: readonly string[]): CarriedEntry[];
/** 要对人说一句的事。说什么话不在这里定。 */
export interface Notice {
    /** 在哪：从最外面的客户一路进来经过的每一格的名字（最外面的客户自己 = 空）。 */
    readonly where: readonly string[];
    readonly who: string;
    /** newer-minor = 读了看得懂的；别的 = 封着带走的原因。 */
    readonly kind: "newer-minor" | Exclude<SealedWhy, "needs-sealed-tenant">;
    /** 文件里写的号。 */
    readonly file: Version | null;
    /** 程序里这个客户现在的号。 */
    readonly program: Version;
    /** unreadable-content：哪里读不懂（英文）。 */
    readonly detail?: string;
}
/** 一处「读旧 major」的转换。 */
export interface Conversion {
    readonly where: readonly string[];
    readonly who: string;
    readonly from: Version;
    readonly to: Version;
}
export interface OpenOptions {
    /**
     * 「读旧 major」的转换：ask（默认）= 有要转的就不读，交出单子（needs-consent）；
     * allowed = 人同意了，转；declined = 人没同意，要转的那几格封着带走。
     */
    readonly conversions?: "ask" | "allowed" | "declined";
    /** 「读旧 major」的代码。默认 = 登记处 old-major-readers.ts 里的。 */
    readonly readers?: readonly OldMajorReader[];
}
export type Opened<Value> = {
    readonly kind: "opened";
    readonly value: Value;
    /** 带着的东西：save 时原样递回来。 */
    readonly carried: Carried;
    readonly notices: readonly Notice[];
    /** 这一次做了的转换。 */
    readonly converted: readonly Conversion[];
}
/** 有要转的，等人同意：一次打开合成这一张单子。 */
 | {
    readonly kind: "needs-consent";
    readonly conversions: readonly Conversion[];
}
/** 整份不开。cause = 起头的那一格（是谁、在哪、为什么）。 */
 | {
    readonly kind: "refused";
    readonly cause: Notice;
};
/**
 * 读进来。root = 最外面的客户；outermost = 它的地方和文件里写着的它的号（最外面的客户没有房东，号由叫的人从文件里取）。
 */
export declare function open<Raw, Value>(root: Client<Raw, Value>, outermost: {
    readonly version: Version | null;
    readonly raw: Raw;
}, options?: OpenOptions): Opened<Value>;
/** 存的时候没写进文件的一格：这一格里带着东西（封着的、不认识的），客户写的让给带着的。 */
export interface Skipped {
    readonly where: readonly string[];
    readonly place: string;
    readonly who: string;
}
/**
 * 写出去。carried = open 交出来的那一份（新建的内容不用给）。
 * 交回最外面的客户的地方，和它这份内容最低需要的号（最外面的客户没有房东，号由叫的人写进文件）；skipped = 让给带着的东西、没写进去的每一格。
 */
export declare function save<Raw, Value>(root: Client<Raw, Value>, value: Value, carried?: Carried): {
    raw: Raw;
    needs: Version;
    skipped: readonly Skipped[];
};
