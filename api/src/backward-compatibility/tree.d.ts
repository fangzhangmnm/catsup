import type { Client, Lease, NotReadWhy } from "./client.ts";
import { type NameChanges } from "./name-changes.ts";
import { type OldMajorReader } from "./old-major-readers.ts";
import { type Version } from "./version.ts";
/** 带着的一样为什么没读：没读的一格（NotReadWhy），或者不认识的字段。 */
export type CarriedWhy = NotReadWhy | "unknown-field";
export interface CarriedLease extends Lease {
    readonly why: NotReadWhy;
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
    /** 整格带着的租客：拒读的、不认识的（客户自己拿着的不在这里）。 */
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
    /** 文件里写的号（字段、不认识的租客、读不出号的 = null）。 */
    readonly version: Version | null;
    readonly why: CarriedWhy;
    readonly bytes: number;
}
/** 带着的东西的单子：拒读的客户、不认识的客户、不认识的字段，一样一行。 */
export declare function listCarried(carried: Carried, where?: readonly string[]): CarriedEntry[];
/** 单子上的一行指的是哪一样：在哪、是字段还是一格、叫什么。 */
export type CarriedPick = Pick<CarriedEntry, "where" | "kind" | "name">;
/** 从带着的东西里拿掉几样（人点了清理的；文件协议收尾工单第 5 刀，2026-12-04）：交回新的一份，原来那一份不动。
 *  单子上没有的 = 不管。拿掉之后存的时候不再写回：那一格 / 那个字段从文件里没了（那一格这一版会写的话，这一版写的进文件）。 */
export declare function withoutCarried(carried: Carried, picks: readonly CarriedPick[]): Carried;
/** 要对人说一句的事。说什么话不在这里定。 */
export interface Notice {
    /** 在哪：从最外面的客户一路进来经过的每一格的名字（最外面的客户自己 = 空）。 */
    readonly where: readonly string[];
    readonly who: string;
    /** newer-minor = 读了看得懂的；别的 = 没读的原因。 */
    readonly kind: "newer-minor" | Exclude<NotReadWhy, "needs-not-read-tenant" | "unknown-tenant">;
    /** 文件里写的号。 */
    readonly file: Version | null;
    /** 程序里这个客户现在的号（没有号的概念的客户 = null）。 */
    readonly program: Version | null;
    /** unreadable-content：哪里读不懂（英文）。 */
    readonly detail?: string;
}
/** 一处「读旧 major」的转换。 */
export interface Conversion {
    readonly where: readonly string[];
    readonly who: string;
    readonly from: Version;
    readonly to: Version;
    /** 给人看的说明：登记这条转换的那一方写的（OldMajorReader.said）。 */
    readonly said: string;
}
export interface OpenOptions {
    /**
     * 「读旧 major」的转换：ask（默认）= 有要转的就不读，交出单子（needs-consent）；
     * allowed = 人同意了，转；declined = 人没同意，要转的那几格拒读、原样带着。
     */
    readonly conversions?: "ask" | "allowed" | "declined";
    /** 「读旧 major」的代码。默认 = 登记处 old-major-readers.ts 里的。 */
    readonly readers?: readonly OldMajorReader[];
    /** 改名和退役的表。默认 = name-changes.ts 里的。 */
    readonly names?: NameChanges;
}
export type Opened<Value> = {
    readonly kind: "opened";
    readonly value: Value;
    /** 带着的东西：save 时原样递回来。 */
    readonly carried: Carried;
    readonly notices: readonly Notice[];
    /** 这一次做了的转换。 */
    readonly converted: readonly Conversion[];
    /** 坏了的每一格（没读、没带着）。 */
    readonly damaged: readonly Damaged[];
}
/** 有要转的，等人同意：一次打开合成这一张单子。 */
 | {
    readonly kind: "needs-consent";
    readonly conversions: readonly Conversion[];
}
/** 整份不开。cause = 起头的那一格（是谁、在哪、为什么）。damaged = 最外面的客户坏了（号对得上、内容读不懂），不是版本不对。 */
 | {
    readonly kind: "cannot-open";
    readonly cause: Notice;
    readonly damaged: boolean;
};
/** 坏了的一格：号这个程序认识，内容却不是这一版写得出来的样子。不带着；怎么办由叫的人定。 */
export interface Damaged {
    /** 在哪：从最外面的客户一路进来经过的每一格的名字，最后一段是它自己占的那一格。 */
    readonly where: readonly string[];
    readonly who: string;
    /** 哪里读不懂（英文）。 */
    readonly detail: string;
}
/**
 * 读进来。root = 最外面的客户；outermost.raw = 它的地方。最外面的客户没有房东：它的号归它自己读（numberFrom = "own"）；
 * 它要是一个成员（号在房东的表里），由叫的人当房东，把号放在 outermost.version 上。
 */
export declare function open<Raw, Value>(root: Client<Raw, Value>, outermost: {
    readonly raw: Raw;
    readonly version?: Version | null;
}, options?: OpenOptions): Opened<Value>;
/** 存的时候没写进文件的一格：这一格里带着东西（拒读的、不认识的），客户写的让给带着的。 */
export interface Skipped {
    readonly where: readonly string[];
    readonly place: string;
    readonly who: string;
}
/**
 * 写出去。carried = open 交出来的那一份（新建的内容不用给）。
 * 交回最外面的客户的地方（号在自己内容里的客户已经把号写进去了），和它这份内容最低需要的号；skipped = 让给带着的东西、没写进去的每一格。
 */
export declare function save<Raw, Value>(root: Client<Raw, Value>, value: Value, carried?: Carried): {
    raw: Raw;
    needs: Version | null;
    skipped: readonly Skipped[];
};
