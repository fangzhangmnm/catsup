import type { StrokeCoverageMaker } from "../systems/paint/base/stroke-coverage.ts";
/** 整页一份的做法：context = 向渲染引擎要它的显卡画面（WebGL2；没有 = null）。开不了（没有 WebGL2、画面正丢着、画布比贴图的上限大）= 交回 null，一笔用 CPU 的那一份。 */
export declare function strokeCoverageGraphics(context: () => unknown): StrokeCoverageMaker;
