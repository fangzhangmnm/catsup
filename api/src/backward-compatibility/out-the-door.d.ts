import type { AnyClient } from "./client.ts";
import type { NameChanges } from "./name-changes.ts";
/** 一棵客户的树声明的名字：是谁 → 字段、租客（都排过序）。 */
export type DeclaredNames = Readonly<Record<string, {
    readonly fields: readonly string[];
    readonly tenants: readonly string[];
}>>;
/** 跟着 major 走的一份声明：名目、现在的 major、每一条（optional = 可以没有：老文件里没有也读得了）。 */
export interface FrozenDeclaration {
    readonly key: string;
    readonly major: number;
    readonly items: readonly {
        readonly text: string;
        readonly optional: boolean;
    }[];
}
/** 登记的样子。 */
export interface NamesOutTheDoor {
    readonly clients: DeclaredNames;
    readonly by_major: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
}
/** 走一遍客户的树，数出声明的名字。 */
export declare function declaredNames(root: AnyClient): DeclaredNames;
/** 往登记里追加现在声明的名字。只增不减：登记里有、现在没声明的留着。交回新的登记和这一次加了什么（一样一句）。
 *  by_major：一个名目的这个 major 头一次见 = 整份记下；见过 = 只追加「可以没有」的新条目（别的新条目留给守卫红）。 */
export declare function recordNames(recorded: NamesOutTheDoor, declared: DeclaredNames, frozen: readonly FrozenDeclaration[]): {
    readonly next: NamesOutTheDoor;
    readonly added: readonly string[];
};
/** 登记里现在没声明、表里又没有去向的名字（一样一句）。空 = 都有着落。 */
export declare function namesWithoutDestination(recorded: NamesOutTheDoor, declared: DeclaredNames, changes: NameChanges): string[];
/** 表里的老名字、退役的名字里，现在又被声明了的（一样一句）。空 = 没有名字被拿去装别的意思。 */
export declare function namesUsedAgain(declared: DeclaredNames, changes: NameChanges): string[];
/** 跟着 major 走的声明里不对的地方（一样一句）：登记过的条目变了、少了；新加了不是「可以没有」的条目。major 没登记过的不查。 */
export declare function frozenProblems(recorded: NamesOutTheDoor, frozen: readonly FrozenDeclaration[]): string[];
