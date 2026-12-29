import { type Bitmap } from "./bitmap.ts";
import { type Recipe } from "./recipe.ts";
/** 和图一起交回的说明（导入工单第二节第 1 条）。实长、建议的取样第一天还没有：配方里没有能定它们的格。 */
export interface DevelopNotes {
    readonly width: number;
    readonly height: number;
    readonly source_width: number;
    readonly source_height: number;
    /** 输出的图里有没有不是完全不透明的像素。 */
    readonly has_alpha: boolean;
}
export interface Developed {
    readonly image: Bitmap;
    readonly notes: DevelopNotes;
}
export declare function develop(source: Bitmap, recipe: Recipe): Developed;
