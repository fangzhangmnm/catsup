/** 表里的一行。 */
export type NameChange = {
    readonly kind: "tenant";
    readonly from: string;
    readonly to: string;
} | {
    readonly kind: "field";
    readonly from: readonly string[];
    readonly to: readonly string[];
} | {
    readonly kind: "retired";
    readonly what: "field" | "tenant";
    readonly name: string;
};
/** 整张表：主人（是谁）→ 它的行，照写的先后。 */
export type NameChanges = Readonly<Record<string, readonly NameChange[]>>;
/** 现在的表。空的：还没有改过名字、退役过名字。 */
export declare const NAME_CHANGES: NameChanges;
/** 换租客的名字：给一批兄弟租客在文件里的名字（一个主人的一份内容里的全部），交回「文件里的名字 → 现在的名字」。 */
export type TenantNames = (inFile: Iterable<string>) => (name: string) => string;
/** 照一个主人的表做出换租客名字的函数。 */
export declare function tenantNames(changes: readonly NameChange[]): TenantNames;
