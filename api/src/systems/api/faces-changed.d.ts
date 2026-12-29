import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandContext, JoinedFaceJson } from "./registry.ts";
/** 照声明逐家叫。没有新长的、也没有并出来的 = 不叫。 */
export declare function announceFacesChanged(ctx: CommandContext, changed: {
    readonly asset: Guid;
    readonly born: readonly number[];
    readonly joined: readonly JoinedFaceJson[];
}): void;
