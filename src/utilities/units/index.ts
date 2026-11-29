// src/utilities/units/index.ts —— 度量衡小库：文件里的数是什么单位，只在这里说一次（上岸表第 62 件）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「有一个专门管度量衡/单位的库」）。
// 这里只有常数，没有函数、不 import 任何东西。谁要把文件里的数换成米、要认文件里写的单位那句话，都从这里拿，不自己写 1e6、不自己写那句话。
// 现在只有一样：点的位置。以后别的量（角度、时间、光……）进文件时，它的单位也登记在这里。

/** 表的说明里，说「点的位置那一列是什么单位」的那个键。 */
export const POINT_POSITION_UNIT_KEY = "unit.point.position";
/** 那个键下面写的话：点的位置一格 = 百万分之一米。文件里写的不是这一句 = 认不出（不换算、不猜）。 */
export const POINT_POSITION_UNIT = "1e-6 m";
/** 一米是多少格（和上面那句话是同一件事的两种写法：文件里的数 ÷ 它 = 米，米 × 它 = 文件里的数）。 */
export const POINT_POSITION_PER_METER = 1e6;
