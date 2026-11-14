// kernel/policy.ts —— 推拉 / 跟随按列名办事的那几条规矩（施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.6：懂意思的代码从核心搬出来）。
// created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 2a：从 kernel/layers.ts 原样搬来，名字照保留名表；行为一点不变）。
// 列名是保留名（attr/reserved.ts 的硬表面那一份）：soft 不画线、curve 曲线成员、smooth 明暗连续、fold 面内的折线。

/** 推拉 / 跟随的帽边不继承的列：折线只活在一个多边形内部，帽边已经是别的面之间的边了。 */
export const CAP_EXCLUDE: ReadonlySet<string> = new Set(["fold"]);
/** 推拉 / 跟随：原边带哪一列 → 它扫出的侧棱带哪几列（帽边 = 原边的全部列，CAP_EXCLUDE 除外）。soft / curve / smooth 边的侧棱 = soft + smooth（圆柱侧面不画线、平滑着色）。 */
export const EDGE_LAYER_POLICY: Readonly<Record<string, readonly string[]>> = { soft: ["soft", "smooth"], curve: ["soft", "smooth"], smooth: ["soft", "smooth"] };
/**
 * 环上一个顶点的侧棱（riser：顶点沿扫掠方向拉出的那条棱）该带的列：**两侧的环边都带策略里的列才软**
 * （圆弧内部顶点的侧棱软 + 平滑；圆弧端点 / 直边角点的侧棱硬）。推拉与跟随共用这一条（2026-10-21）。
 */
export function riserLayers(prev: readonly string[], next: readonly string[]): string[] {
  const hit = (ls: readonly string[]): boolean => ls.some((l) => l in EDGE_LAYER_POLICY);
  if (!hit(prev) || !hit(next)) return [];
  const out = new Set<string>();
  for (const l of [...prev, ...next]) for (const r of EDGE_LAYER_POLICY[l] ?? []) out.add(r);
  return [...out];
}
