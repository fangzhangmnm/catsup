import { type Mark, type MarkAccent, type OverlayCtx, type OverlayItem } from "../render-engine.ts";
import type { UxLook } from "./answer.ts";
import type { UxItem } from "./words.ts";
/** UX 交的项 → 引擎的辅助几何项。键带上画风的缓存键和函数的缓存键：换了画风、换了本机的选中色 = 颜色可能变了，引擎重建。 */
export declare function translateUx(items: readonly UxItem[], ctx: OverlayCtx, ux: UxLook): OverlayItem[];
export declare function engineMarks(marks: readonly {
    readonly pool: string;
    readonly id: number;
    readonly domain: string;
    readonly rows?: readonly number[];
    readonly material: string;
}[]): readonly Mark[];
/** 选中的那一套（引擎的 setAccent）：面、边的标记槽各用什么颜色（点那两格引擎的标记槽不用了，MarkColors 的形状第 5 刀和这个口一起拿掉）。引擎自己不再合成：交给它的画风用 engineLook 包过（./facts.ts）。 */
export declare function engineAccent(ux: UxLook): MarkAccent;
