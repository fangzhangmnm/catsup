import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { modifierOutputRows } from "../../systems/modifiers/index.ts";
import type { YesNoQuestion } from "./tool.ts";
/** 不用问 = null。 */
export declare function subdivisionQuestion(reader: AssetReader, asset: Guid, title: string, params: Parameters<typeof modifierOutputRows>[3]): YesNoQuestion | null;
