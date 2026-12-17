import type { GraphicsSurface } from "../../../paint-blob/painting-graphics.ts";
import type { StrokeCoverageMaker } from "./stroke-coverage.ts";
/** 整页一份的做法：surface = 要那块共用的显卡画面（没有 = null），warn = 用不了时往哪说。开不了（没有显卡画面、画面正丢着、画布比贴图的上限大）= 交回 null，一笔用 CPU 的那一份。 */
export declare function strokeCoverageGraphics(surface: () => GraphicsSurface | null, warn: (msg: string) => void): StrokeCoverageMaker;
