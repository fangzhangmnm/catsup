/** 推拉 / 跟随的帽边不继承的列：折线只活在一个多边形内部，帽边已经是别的面之间的边了。 */
export declare const CAP_EXCLUDE: ReadonlySet<string>;
/** 推拉 / 跟随：原边带哪一列 → 它扫出的侧棱带哪几列（帽边 = 原边的全部列，CAP_EXCLUDE 除外）。soft / curve / smooth 边的侧棱 = soft + smooth（圆柱侧面不画线、平滑着色）。 */
export declare const EDGE_LAYER_POLICY: Readonly<Record<string, readonly string[]>>;
/**
 * 环上一个顶点的侧棱（riser：顶点沿扫掠方向拉出的那条棱）该带的列：**两侧的环边都带策略里的列才软**
 * （圆弧内部顶点的侧棱软 + 平滑；圆弧端点 / 直边角点的侧棱硬）。推拉与跟随共用这一条（2026-10-21）。
 */
export declare function riserLayers(prev: readonly string[], next: readonly string[]): string[];
