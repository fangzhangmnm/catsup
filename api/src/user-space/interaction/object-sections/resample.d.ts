import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import { type ResampleChoices } from "../../tools/paint/resample-options.ts";
export type { ResampleChoices } from "../../tools/paint/resample-options.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
/** 对着一个定义的一个 UV map 开的弹窗；开不了 = 一句为什么。 */
export declare function resampleEdit(reader: AssetReader, asset: Guid, column: string, choices: ResampleChoices): LastStepEdit | string;
