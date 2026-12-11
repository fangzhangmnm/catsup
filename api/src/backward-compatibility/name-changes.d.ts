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
/** 现在的表。
 *  2026-12-11 清空（改名施工；user 12-11：「好，升major」「我又不想留一大堆很脏的remapping，尤其是如果有swap的话」）：存进文件的名字照用语规范全部换过，
 *  容器升到 3.0.0、内核升到 22.0.0，这之前存的文件整份拒开，所以这之前的行（asset 类型 textures → images、视图和 AppState 分子模块的那几行）都用不上了。
 *  这张表只接「新名字以前从没用过」的改名（user 12-11 没反对的建议，等 user 定）：两个名字互换、一个拆成几个、值的改名、attribute 的改名走 major，不给这张表加新的能力。 */
export declare const NAME_CHANGES: NameChanges;
/** 换租客的名字：给一批兄弟租客在文件里的名字（一个主人的一份内容里的全部），交回「文件里的名字 → 现在的名字」。 */
export type TenantNames = (inFile: Iterable<string>) => (name: string) => string;
/** 照一个主人的表做出换租客名字的函数。 */
export declare function tenantNames(changes: readonly NameChange[]): TenantNames;
