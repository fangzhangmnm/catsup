import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
/** 起了的名字；没起名（没写、空的）= null。 */
export declare function assetName(reader: AssetReader, asset: Guid): string | null;
/** 给人看的叫法：没起名 = 定义的 GUID 的头四位（随手的标签，不是身份）。 */
export declare const assetLabel: (reader: AssetReader, asset: Guid) => string;
/** 把这个定义的名字写成 name 要跑的命令。 */
export declare const assetNameCalls: (asset: Guid, name: string) => readonly ApiCall[];
/** 把这个定义改名成 to：是一步、进撤销（空的、没变的怎么办 = rename-step.ts）。 */
export declare function renameAsset(reader: AssetReader, asset: Guid, to: string, d: {
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    refuse(text: string): void;
}): void;
/** 这个定义的图标：照它的几何类型（共享图标库的名字）；别的 = object。 */
export declare const assetIcon: (reader: AssetReader, asset: Guid) => string;
