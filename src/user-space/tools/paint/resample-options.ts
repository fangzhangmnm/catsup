// src/user-space/tools/paint/resample-options.ts —— 放大缩小一张画时「插值」那一格：有哪几种、叫什么、默认哪一种。改分辨率的弹窗、密度倍数的马后炮共用。
// created 2026-12-17 by Claude Opus 5.5（绘制工单第 66 刀；从 ../../interaction/object-sections/resample.ts 搬来，一个字没改）。
import type { EnumOption } from "../../../controller/tool-options.ts";
import { RESAMPLE_FILTERS } from "../../../systems/paint/index.ts";

/** 上一次选的方式。 */
export interface ResampleChoices { filter: string }
/** 放大缩小的方式：有哪几种、先后、默认（第一个）只在绘制系统的 RESAMPLE_FILTERS；这里只写给人看的名字（照画画软件 src/frontend/resample-modes.ts）。
 *  画画的「画布重采样」没有样条，自由变换有；双三次默认、样条留作自选是 user 2026-07-29 在画画里定的。 */
const FILTER_LABELS: Readonly<Record<(typeof RESAMPLE_FILTERS)[number], string>> = { bicubic: "双三次（高质量）", area: "缩小优化（清晰）", linear: "双线性（软）", spline: "样条（反复改不糊）", nearest: "最近邻（像素画）" };
export const RESAMPLE_FILTER_OPTION: EnumOption = { kind: "enum", label: "插值", def: RESAMPLE_FILTERS[0], scope: "session", values: RESAMPLE_FILTERS.map((id) => ({ id, label: FILTER_LABELS[id] })) };
