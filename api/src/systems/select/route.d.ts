import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { RouteArg } from "../api/transform-schema.ts";
/** 从 from 这一层到 to 这一层的路线：公共的那一段不算；往上的最里面的在前，往下的最外面的在前。
 *  有一层的摆放读不懂 = { unreadable: 那个部件 }（叫的人说一句，不当成没写）。路径走不通 = 抛（叫之前先确认过走得通）。 */
export declare function routeBetween(reader: AssetReader, root: Guid, from: readonly string[], to: readonly string[]): RouteArg | {
    readonly unreadable: string;
};
