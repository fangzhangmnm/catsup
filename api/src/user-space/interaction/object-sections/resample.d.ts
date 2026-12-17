import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
/** 上一次选的方式；null = 还没选过，照默认。 */
export interface ResampleChoices {
    filter: string | null;
}
/** 对着一个定义的一个 UV map 开的弹窗；开不了 = 一句为什么。 */
export declare function resampleEdit(reader: AssetReader, asset: Guid, column: string, choices: ResampleChoices): LastStepEdit | string;
