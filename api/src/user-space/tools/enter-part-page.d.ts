import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { type ToolCtx, type ToolPage, type ToolPageItem } from "./tool.ts";
export declare const ENTER_PART_ITEM: ToolPageItem;
/** 这一层只选着一个部件、没选着图元 = 它的路径；别的 = null。 */
export declare function singleSelectedPart(ctx: ToolCtx): readonly string[] | null;
/** 一个部件（从根下来的路径）在世界里的外接球；这一份世界里找不到 = null。 */
export declare function partSphere(ctx: ToolCtx, path: readonly string[]): {
    center: Pt3;
    radius: number;
    extent?: Pt3[];
} | null;
/** 只选着一个部件时的小页（只有「进入」一颗）；别的情形 = null。 */
export declare function enterPartPage(ctx: ToolCtx): ToolPage | null;
