import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import { DependencyGraph } from "../../derived-data/dependency-graph/index.ts";
export interface InventoryRow {
    readonly guid: Guid;
    readonly type: string;
    readonly users: number;
}
/** 家当：这份文件里每一样东西，和它被几样别的东西直接指着（自己指自己不算；照 guid 排）。
 *  dep = 接在同一个工件上的依赖图（第十六刀起它只有这一刻，和 reader 读到的是同一刻）。 */
export declare function inventory(reader: AssetReader, dep: DependencyGraph): readonly InventoryRow[];
/** 孤儿：从 roots 出发顺着引用走不到的东西（照 guid 排）。roots 里不在的不管。
 *  从头数：谁也不问，把走到的每样东西的 JSON 现翻一遍（破坏性的动作之前不信跟着变动维护的那一份）。 */
export declare function orphans(reader: AssetReader, roots: Iterable<Guid>): readonly Guid[];
export { registerDependencyCommands } from "./commands.ts";
export { DependencyGraph, type DepReads, type DepSource, type RefCount } from "../../derived-data/dependency-graph/index.ts";
export { isRef, isOwn, eachRefIn, rewriteRefs, remapUsers } from "./refs.ts";
export { ONE_OWNER, ownRules } from "./own-rule.ts";
