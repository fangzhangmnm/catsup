import { type AssetDoc, type AssetWriter, type Guid } from "../asset-workpiece/index.ts";
import type { Json, WritePass } from "../undo/index.ts";
/** 一个引用 = 恰好一个键 ref、值是字符串的字典。全仓只有这一处说。 */
export declare function isRef(v: unknown): v is {
    readonly ref: Guid;
};
/** 一个归属的引用 = 恰好一个键 own、值是字符串的字典。全仓只有这一处说。 */
export declare function isOwn(v: unknown): v is {
    readonly own: Guid;
};
/** 一份 JSON 里的每一个引用（两种写法都交；任何深度；头三个保留的键不算）。owned = 这一个是归属的引用。 */
export declare function eachRefIn(doc: AssetDoc | undefined, f: (target: Guid, owned: boolean) => void): void;
/** 把一个值里指着 map 里旧的那些引用换成新的（两种写法都换，写法不变）；没有要换的 = 交回原来那个值本身（换了的交回新的一份，不冻）。 */
export declare function rewriteRefs(v: Json, map: ReadonlyMap<Guid, Guid>): Json;
/** 整批改指：within 里每样东西，最上面哪个键里有要换的，就把那个键的值整个换成改好的；没有要换的不写。
 *  用的是工件普通的「放」。within 里每样都必须在（不在 = 抛，什么都没写）；交回改了几样东西。 */
export declare function remapUsers(w: AssetWriter, pass: WritePass, map: ReadonlyMap<Guid, Guid>, within: Iterable<Guid>): number;
