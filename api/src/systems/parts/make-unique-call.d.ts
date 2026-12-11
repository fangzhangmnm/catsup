import type { Guid } from "../../document-model/asset-workpiece/index.ts";
/** asset = 这几个部件摆的那个定义；mint = 铸一个新的 GUID。 */
export declare function makeUniqueCall(dependency: {
    ownClosure(guid: Guid): readonly Guid[];
}, owner: Guid, parts: readonly string[], asset: Guid, mint: () => Guid): {
    readonly name: "part.make_unique";
    readonly args: {
        readonly owner: Guid;
        readonly parts: string[];
        readonly new_asset: Guid;
        readonly owned?: Record<string, Guid>;
    };
};
