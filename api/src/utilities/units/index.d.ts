/** 表的说明里，说「点的位置那一列是什么单位」的那个键。 */
export declare const POINT_POSITION_UNIT_KEY = "unit.point.position";
/** 那个键下面写的话：点的位置一格 = 百万分之一米。文件里写的不是这一句 = 认不出（不换算、不猜）。 */
export declare const POINT_POSITION_UNIT = "1e-6 m";
/** 一米是多少格（和上面那句话是同一件事的两种写法：文件里的数 ÷ 它 = 米，米 × 它 = 文件里的数）。 */
export declare const POINT_POSITION_PER_METER = 1000000;
