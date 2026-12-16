import { type Look } from "../contract/look.ts";
import { type Recipe } from "./index.ts";
export interface CompiledLook {
    readonly recipe: Recipe;
    readonly gaps: readonly string[];
}
/** 引擎自己的那一份：跟相机的平光 + 线稿，所有旋钮都是「不动」的那一条渲染（截图基线 0 像素差）。VR 里、拍缩略图时照这一份画；setLook 之前也是这一份。 */
export declare const ENGINE_PLAIN_LOOK: Look;
export declare function compileLook(look: Look): CompiledLook;
/** 屏上盖着的几块（刘海、挖孔、底部横条）最多画几块（着色器里的数组一样长）。 */
export declare const MAX_CUTOUTS = 4;
/** 这一份画风里引擎画不出来、会照最近的画的几样（每样一句话；空 = 都照着画）。和 setLook 之后的 lookGaps() 是同一份话；纯函数，画风那一层的面板照它说（画风工单第 3 刀，2026-12-10）。 */
export declare function lookGapsOf(look: Look): readonly string[];
