import type { Look } from "../contract/look.ts";
import type { Recipe } from "./index.ts";
export interface CompiledLook {
    readonly recipe: Recipe;
    readonly gaps: readonly string[];
}
/** 引擎自己的那一份：跟相机的平光 + 线稿，所有旋钮都是「不动」的那一条渲染（截图基线 0 像素差）。VR 里、拍缩略图时照这一份画；setLook 之前也是这一份。 */
export declare const ENGINE_PLAIN_LOOK: Look;
export declare function compileLook(look: Look): CompiledLook;
