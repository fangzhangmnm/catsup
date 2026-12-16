import { type EditLineLook, type MarkAccent, type OverlayCtx, type OverlayItem, type PointLook, type PointSlot, type SoftEdgeLook } from "../render-engine.ts";
import type { UxLook } from "./answer.ts";
import type { UxItem } from "./words.ts";
/** UX 交的项 → 引擎的辅助几何项。键带上画风的缓存键和函数的缓存键：换了画风、换了本机的选中色 = 颜色可能变了，引擎重建。 */
export declare function translateUx(items: readonly UxItem[], ctx: OverlayCtx, ux: UxLook): OverlayItem[];
/** 这一帧每种点的画法（一帧输入的 pointLook）：正在编辑的那一层的全部点、选中的点、Active 的那一个点。 */
export declare function enginePointLooks(ux: UxLook): Readonly<Record<PointSlot, PointLook>>;
/** 软边淡线（一帧输入的 softEdgeLook）。 */
export declare function engineSoftEdgeLook(ux: UxLook): SoftEdgeLook;
/** 编辑线（一帧输入的 editLineLook）。 */
export declare function engineEditLineLook(ux: UxLook): EditLineLook;
/** 选中的那一套（引擎的 setAccent）：面、边、点的标记槽各用什么颜色。引擎自己不再合成：交给它的画风用 engineLook 包过（./facts.ts）。 */
export declare function engineAccent(ux: UxLook): MarkAccent;
