// src/systems/snap/align/point.ts —— 硬表面对齐引擎的取点吸附 snapPoint（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 照老的 src/editor/solver.ts snapPoint：ε = frameEps、候选半径 = 2·ε_combo、遮挡只对光标附近的（ε_combo + 8 以内的三角形）做、
//   求解交给逐字搬来的 solvePoint；约束 → Snap3 的叙事映射（hints / kind / label）是从老文件逐字搬来的（老行号 801–842，只把 insideFace 的第一个参数换成这一次问的 Live）。
// 老的两段网格分支（沿线的绝对格点 / 整格增量、自由落点的整角整格；老行号 745–800）没搬：新的线里还没有网格这份数据（targets.ts 文件头「没出的目标」）。
// 现算、不留：每次问现排世界坐标、现排目标、现挑附近的三角形；问完一样都不留。
import type { Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import { liveOf } from "../../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import { type AlignQuery, type Snap3, type SnapHint, type SnapKind, type SnapFeel, frameEps, solvePoint } from "./solve.ts";
import { handView, nearTris, occludedBy, occludedSpansOnLine, type Occ, type Own } from "./occlusion.ts";
import { buildTargets } from "./targets.ts";
import { insideFace } from "./faces.ts";
import { onRay, type ScreenIndex } from "../../../derived-data/screen-index/index.ts";

/** 坐标当键：数一位不差才算同一个（-0 和 0 分开）。 */
const numKey = (v: number): string => (Object.is(v, -0) ? "-0" : String(v));

export function snapPoint(
  world: SnapWorld,
  pf: PointerFrame,
  vp: Viewport,
  sx: number,
  sy: number,
  tolPx: number,
  /** 手感（桌面帧的容差表）：调用方递进来，吸附不认识手感表（上岸表第 101 件）。 */
  feel: SnapFeel,
  q: AlignQuery,
  /** 屏幕索引（src/systems/snap/cache.ts 给的）：候选只从指针附近的格子里长、遮挡只看附近的三角形；不给 = 全扫。结果一样。 */
  index?: ScreenIndex | null,
): Snap3 {
  const E = frameEps(pf, vp, tolPx, feel);
  const radiusPx = E.combo * 2;   // 局部性：候选只从指针 2·ε_combo 以内长出来（≥ 最大 ε，无损）
  const L = liveOf(world, pf.project ? (p) => pf.project!(p, vp) : undefined, index?.prepare(sx, sy, Math.max(radiusPx, E.combo + 8)),
    pf.project ? (p, q) => onRay(pf, vp, p, q) : undefined);   // 遮挡预筛认「投影靠不住」的角（同屏幕索引的判法）
  const hand = handView(q.hand), own = new WeakMap<object, Own>();
  const nt = nearTris(L, sx, sy, E.combo + 8);
  const occ: Occ = { L, pf, hand, tol: world.count ? world.shape(0).coplanarTol : 1e-5, near: nt?.tris ?? null, nearBox: nt?.box ?? null, project: pf.project ? (p) => { const q = pf.project!(p, vp); return q && onRay(pf, vp, p, q) ? q : null; } : null, own };   // 投影靠不住的候选 = null = 不按屏幕框筛、全打射线（大刀第三十七刀）
  const C = buildTargets({ L, pf, vp, x: sx, y: sy, radiusPx, eps: E, plane: q.plane.plane, basis: q.plane.basis, anchor: q.anchor,
    alignSources: q.alignSources, chargedEdges: q.chargedEdges, toolTargets: q.toolTargets, xrayPoints: q.xrayPoints, lines: q.lines,
    hand, own });
  // 同一个点挡没挡，一次问里只判一次（极点那 226 毫秒的小刀）：带着自己挨着的面的点（own 里有）按对象记；
  // 别的点（两条线配出来的交点，每一对都是新对象）挡没挡只看坐标，按坐标记——极点上 142 条边两两配，九千多个交点只有几百个不同的坐标。
  const seenObj = new WeakMap<object, boolean>(), seenAt = new Map<string, boolean>();
  const hiddenOnce = (p: Pt3): boolean => {
    if (own.has(p)) { let r = seenObj.get(p); if (r === undefined) seenObj.set(p, (r = occludedBy(occ, p))); return r; }
    const k = `${numKey(p.x)},${numKey(p.y)},${numKey(p.z)}`;
    let r = seenAt.get(k); if (r === undefined) seenAt.set(k, (r = occludedBy(occ, p))); return r;
  };
  const sol = solvePoint({ pf, vp }, { x: sx, y: sy }, C, {
    comboEps: E.combo,
    rayParallelDeg: feel.rayParallelDeg,
    hidden: hiddenOnce,
    spans1D: (a, dirL, tMin, tMax) => occludedSpansOnLine(occ, a, dirL, tMin, tMax),
  });
  if (!sol) return { p: q.anchor ?? { x: 0, y: 0, z: 0 }, kind: null };
  // ---- 老 solver.ts 801–842（逐字）
  const hints: SnapHint[] = [];
  for (const c of sol.used) {
    if (c.locus.dim === 1 && (c.tag.kind === "axis" || c.tag.kind === "align") && c.tag.src && c.tag.axis) {
      hints.push({ a: c.tag.src, b: sol.p, axis: c.tag.axis });
    } else if (c.locus.dim === 1 && c.tag.kind === "edgeExt" && c.tag.src) {
      hints.push({ a: c.tag.src, b: sol.p, axis: "i" });   // 延长线：从充能边的端点到吸附点
    } else if (c.locus.dim === 1 && c.tag.kind === "tool" && c.tag.src) {
      hints.push({ a: c.tag.src, b: sol.p, axis: "i" });   // 工具目标线（正方形对角线…）：从首点到吸附点
    } else if (c.locus.dim === 1 && c.tag.kind === "cross" && c.locus.len !== undefined) {
      // 交线：整段高亮（可描的虚拟轨迹）
      const L = c.locus;
      hints.push({ a: L.a, b: { x: L.a.x + L.dir.x * L.len!, y: L.a.y + L.dir.y * L.len!, z: L.a.z + L.dir.z * L.len! }, axis: "i" });
    }
  }
  let kind: SnapKind | null;
  const toolUsed = sol.used.find((c) => c.tag.kind === "tool");
  if (toolUsed) {
    kind = "tool";
  } else if (sol.used.length === 2) {
    kind = sol.used.some((c) => c.tag.kind === "guide") ? "guide-cross" : sol.used.some((c) => c.tag.kind === "edge") ? "edge-align" : "align-combo";
  } else {
    const t = sol.used[0].tag;
    kind = t.kind === "endpoint" ? "endpoint"
      : t.kind === "origin" ? "origin"
      : t.kind === "midpoint" ? "midpoint"
      : t.kind === "center" ? "center"
      : t.kind === "poolOrigin" ? "pool-origin"
      : t.kind === "intersection" || t.kind === "axisCross" ? "intersection"
      : t.kind === "cross" ? "cross-line"
      : t.kind === "edge" ? "on-edge"
      : t.kind === "axis" ? ((t.axis === "u" || t.axis === "v") ? "align" : (("axis-" + t.axis) as SnapKind))
      : t.kind === "align" ? "align"
      : t.kind === "edgeExt" ? "on-extension"
      : t.kind === "guide" ? "on-guide"
      : t.kind === "guidePoint" ? "guide-point"
      : t.kind === "grid" ? "grid-point"
      : (t.kind === "plane" && insideFace(L, q.plane, sol.p)) ? "on-face"
      : null;
  }
  // 单个目标带了说法（轴 × 面、参考圆上、参考球 × 边…）就显示它
  const label = toolUsed ? `${toolUsed.tag.label ?? "工具"}${sol.used.length === 2 ? "·交点" : ""}` : sol.used.length === 1 && sol.used[0].tag.label ? sol.used[0].tag.label : undefined;
  return { p: sol.p, kind, ...(hints.length ? { hints } : {}), ...(label ? { label } : {}) };
}
