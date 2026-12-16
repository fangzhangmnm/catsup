import { type Mark, type OverlayCtx, type OverlayItem } from "../render-engine.ts";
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
}[], ux: UxLook): readonly Mark[];
