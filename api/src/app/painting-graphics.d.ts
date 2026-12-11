import { type PaintingGraphics } from "../paint-blob/painting.ts";
/** 整页一份的做法：context = 向渲染引擎要它的显卡画面（WebGL2；没有 = null）。交回的函数第一次被问才建，之后都是同一个。 */
export declare function sharedPaintingGraphics(context: () => unknown): () => PaintingGraphics | null;
