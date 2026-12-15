import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type InteractionField } from "./ui-interface.ts";
/** asset = 现在这一层摆的定义（编辑器场景读不出来 = null）；target = paint target。 */
export declare function paintUvReadout(reader: AssetReader, asset: Guid | null, target: string): InteractionField;
