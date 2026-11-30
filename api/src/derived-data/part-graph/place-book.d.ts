import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
export declare const byStr: (a: string, b: string) => 0 | 1 | -1;
export declare const EMPTY: readonly never[];
export declare class PlaceBook {
    #private;
    constructor(who: string);
    /** owner 认不出东西（什么都不摆）。 */
    bad(g: Guid): boolean;
    /** owner 摆着谁各几次（认不出的主人也照记着，读的人自己看 bad）。 */
    from(owner: Guid): ReadonlyMap<Guid, number> | undefined;
    /** 谁摆着 asset 各几次。 */
    to(asset: Guid): ReadonlyMap<Guid, number> | undefined;
    photo(): Json;
    /** 照 reader 现在的样子从头数一份照片（不动这一本；认不出的主人整张不算）。 */
    static scratch(r: AssetReader, who: string): Json;
    /** 清掉、照 reader 现在的样子从头数（不交边）。 */
    rebuild(r: AssetReader): void;
    /** 把账上的补进来（只看 JSON 那一栏；第二十三刀第 2 节）。 */
    apply(t: ReadonlyMap<Guid, AssetTouched>, r: AssetReader): void;
}
