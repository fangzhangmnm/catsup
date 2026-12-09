// src/systems/snap/align/solve.ts —— 硬表面对齐引擎的判断那一半：约束、秩、容差、取点求解（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 下面的代码从老的 src/editor/solver.ts 逐字搬来（施工单「第三十六刀」：判断那一半逐字搬，不改任何规则和常数；只改 import 和类型名）。
//   改过的只有：import 的路径；DrawPlane.face 从老内核的面编号换成「哪个摆放上的哪张面」；AlignHand 认 ElementRef 不认老的顶点 / 面编号；
//   solvePoint 里删了一行老的性能计数（perf.last[...]，老的 src/editor/perf-stats.ts 新的线不 import）。每一段的老行号写在段头。
// 老文件一行不改，留着当参考。常数住 src/controller/feel.ts（手感表只留一份，大刀第三十八刀）；上岸表第 101 件起由调用方当参数（SnapFeel）递进来，这里不 import。
import { type Pt, type PlaneParams, type Pt3, add3, closestOnAxis, dist3, dot3, ptKey3, rayPlane, scale3, sub3 } from "../../../utilities/exact-math/vec3.ts";
import type { EpsSet, PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { ElementRef } from "../../../derived-data/snap-target/index.ts";
import { cos } from "../../../utilities/exact-math/index.ts";

// ---- 老 solver.ts 28–29
/** 绘图平面；face 有值 = 这张平面来自一张膜（首点面锁 / 含点膜），裸落其内报「面上」（SU On Face，2026-09-06 user：「还没有落笔的时候也应该显示面上的吸附」）。 */
export interface DrawPlane { plane: PlaneParams; basis: { u: Pt3; v: Pt3 }; face?: { readonly path: readonly string[]; readonly face: ElementRef }; }

// ---- 老 solver.ts 32–105（View / AxName / ConTag / ToolTarget / Locus / Constraint / TIER / RANK / 手感常数 / RAY_PARALLEL_COS / epsScale / frameEps / GAP_WORLD / Solution / intersect1D）
export interface View { pf: PointerFrame; vp: Viewport; }
export type AxName = "x" | "y" | "z" | "u" | "v";

export interface ConTag {
  kind: "endpoint" | "origin" | "midpoint" | "intersection" | "edge" | "cross" | "axis" | "align" | "plane" | "guide" | "guidePoint" | "grid" | "edgeExt" | "tool" | "center" | "poolOrigin" | "axisCross";
  src?: Pt3;
  axis?: AxName;
  /** 工具目标的人话标签（「正方形」「黄金分割」「半圆」…），直接进光标提示。 */
  label?: string;
}
/**
 * 工具自带的推断目标（B22，user 2026-10-24「rect, 2 point arc 这些是不是正方形，半圆，你忘了做 snap？这些工具提供的 snap 点你想一下怎么设计接口」）：
 * SU 的「正方形 / 黄金分割」= 第二点落在从首点出发的对角线上（1-D），「半圆」= 凸度点落在弦中垂线上离弦 |AB|/2 处（0-D），
 * 「平行 / 垂直于边」= 从首点出发的两条线（1-D）。它们和端点、轴线一样是约束，只是由**工具按当前手势状态造**出来——
 * 一个口：AlignQuery.toolTargets；求解器当普通约束一起字典序裁决（能与轴线合成交点），标签进提示。
 */
export interface ToolTarget { locus: Locus; rank: number; label: string; src?: Pt3; eps?: "point" | "line"; }
export type Locus =
  | { dim: 0; p: Pt3 }
  | { dim: 1; a: Pt3; dir: Pt3; len?: number }   // len 有=线段 [a, a+dir·len]；无=无限直线
  | { dim: 2; plane: PlaneParams };
export interface Constraint { locus: Locus; rank: number; eps: number; tag: ConTag; /** 透视（DT15）：被膜挡住也算（选中的组 / 组件的轴原点埋在几何里也吸得到）。 */ xray?: boolean; /** 层级档（#30）：0 自己 / 1 近亲 / 2 其他；缺省 0。ε 按 TIER_EPS 缩、排序距离按 TIER_DIST 放大 = 近亲优先、远亲照样能吸。 */ tier?: 0 | 1 | 2; }
/** #30 捕获半径按层级加权（user 2026-10-24「4听你的」「同组优先就是捕获半径之类的？」）：不是排除——远亲的圈小一点、排序里远一点。 */
export const TIER_EPS = [1, 0.85, 0.7] as const, TIER_DIST = [1, 1.25, 1.6] as const;

/** 秩（0.11 尺规纪元加参考几何：参考点在端点与中点之间，参考线与边同秩「线上」；线 × 线交点由合成器涌现、0-D 先于 1-D 胜出）。 */
export const RANK = { endpoint: 90, origin: 80, poolOrigin: 80, guidePoint: 75, midpoint: 70, center: 70, intersection: 65, edge: 60, guide: 60, cross: 55, axisLine: 45, grid: 20, plane: 10 } as const;
/**
 * 硬表面对齐的手感：桌面帧的容差表。上岸表第 101 件（2026-11-29 Claude Opus 5.5）：吸附不认识手感表，由调用吸附的一方递进来
 * （数值住 src/controller/feel.ts 的 SNAP_FEEL，一个不改）。VR 帧自带 eps（PointerFrame.eps），桌面的这几样它不用。
 *
 * ε 语义（user 2026-09-06「吸附的语义还是屏幕大小…height+aspect 这个老 gl convention」）：
 * 所有 ε 按 **refVpH（800）px 高的视口**标定，实际使用按 `vp.h / refVpH` 等比缩放——等价于「fovY 的角度分数」
 * （透视：ε_px = θ/fovY·vp.h；正交拿 halfH 当"角度"换算，同一个式子）。屏幕越大圈越大，high-DPI 无关，宽屏/竖屏只看高度。
 */
export interface SnapFeel {
  /** 求解器候选 ε：点 / 边 / 线（无限直线 & 轴线）/ 合成（角点）。 */
  readonly eps: { readonly point: number; readonly edge: number; readonly line: number; readonly combo: number };
  /** 取点基准容差（tolPx 按它折成倍数）。 */
  readonly snapPx: number;
  /** 实体拾取容差。 */
  readonly hitPx: number;
  /** 第二点平面「近擦」容差：光标离含锚点膜的剪影这么近 = 仍算在那张膜上（滑出底边不翻面）。 */
  readonly planeNearPx: number;
  /** 点按 / 拖动门槛（tap 不缩放，drag 按 vp.h / refVpH 缩放）。 */
  readonly tapPx: number;
  readonly dragPx: number;
  /** 桌面 ε 标定用的视口高度（px）。 */
  readonly refVpH: number;
  /** 1-D 轨迹与指针射线夹角小于这么多度 = 公垂点病态（射线每动 1° 点飞 1/sin），该轨迹不参赛。单位：度。
   *  2026-09-08 user「小屋子的侧面上画线的时候 z 轴对齐不见了」：朝北看时 Y 轴线与 Z 轴线在视线里重合、并列取 Y、点飞到 18 m 外。 */
  readonly rayParallelDeg: number;
}
const epsScale = (vp: Viewport, feel: SnapFeel): number => vp.h / feel.refVpH;
/**
 * 本帧的容差集（A17）：帧自带 eps → 用它（VR：度常量，独立）；否则桌面 = feel.eps × (tolPx / feel.snapPx)，单位 = fovY 的 1/800
 * （tolPx = snapPx·vp.h/800 即等比 epsScale——数值与旧「scale = tolPx/8」路径逐字相同）。planeNear/hit/tap/drag 同理。
 */
export function frameEps(pf: PointerFrame, vp: Viewport, tolPx: number, feel: SnapFeel): EpsSet {
  const own = pf.eps?.(vp);
  if (own) return own;
  const k = tolPx / feel.snapPx, E = feel.eps;
  return { point: E.point * k, edge: E.edge * k, line: E.line * k, combo: E.combo * k, hit: feel.hitPx * k, snap: feel.snapPx * k, planeNear: feel.planeNearPx * epsScale(vp, feel), tap: feel.tapPx, drag: feel.dragPx * epsScale(vp, feel) };
}
const GAP_WORLD = 1e-5;

export interface Solution { p: Pt3; dim: number; rank: number; d: number; used: Constraint[]; }

/** 两条 1-D 轨迹的真相交（3D 两线一般不交；gap≤δ 才成立；段界须满足）。取段上点（sticky 落边）。 */
export function intersect1D(A: { a: Pt3; dir: Pt3; len?: number }, B: { a: Pt3; dir: Pt3; len?: number }): Pt3 | null {
  const bb = dot3(A.dir, B.dir);
  const denom = 1 - bb * bb;
  if (Math.abs(denom) < 1e-9) return null;
  const w0 = sub3(A.a, B.a);
  const e = dot3(A.dir, w0), f = dot3(B.dir, w0);
  const tA = (bb * f - e) / denom;
  const tB = (f - bb * e) / denom;
  if (A.len !== undefined && (tA < -1e-9 || tA > A.len + 1e-9)) return null;
  if (B.len !== undefined && (tB < -1e-9 || tB > B.len + 1e-9)) return null;
  const qA = { x: A.a.x + A.dir.x * tA, y: A.a.y + A.dir.y * tA, z: A.a.z + A.dir.z * tA };
  const qB = { x: B.a.x + B.dir.x * tB, y: B.a.y + B.dir.y * tB, z: B.a.z + B.dir.z * tB };
  if (dist3(qA, qB) > GAP_WORLD) return null;
  return B.len !== undefined ? qB : qA;
}

// ---- 老 solver.ts 107–212（solvePoint；删了老的 191 行 perf 计数）
export function solvePoint(
  view: View,
  s: { x: number; y: number },
  C: readonly Constraint[],
  opts: {
    comboEps: number;
    /** 1-D 轨迹与指针射线夹角小于这么多度不参赛（SnapFeel.rayParallelDeg）。 */
    rayParallelDeg: number;
    hidden?: (p: Pt3) => boolean;
    /** 1-D 轨迹遮挡裁剪：返回 [tMin,tMax] 内的被挡区间（见 occludedSpansOnLine）；不给=不裁 */
    spans1D?: (a: Pt3, dir: Pt3, tMin: number, tMax: number) => [number, number][];
  },
): Solution | null {
  const { pf, vp } = view;
  const comboEps = opts.comboEps, RAY_PARALLEL_COS = cos((opts.rayParallelDeg * Math.PI) / 180);
  const ray = pf.ray(s.x, s.y, vp);
  // 度量（A17）：桌面 = px、VR = 度；求解器不再看坐标
  const sd = (p: Pt3): number => pf.distTo(s.x, s.y, p, vp);
  const lineScreenDist = (a: Pt3, dir: Pt3, len?: number): number => {
    const b = len !== undefined ? add3(a, scale3(dir, len)) : add3(a, dir);   // 无限直线：相机那边精确处理（不再截成写死的 100 m；2026-10-26 user「不应该写死特征长度」）
    return pf.distToSeg(s.x, s.y, a, b, vp, len === undefined).d;
  };

  // ③ 字典序选择
  // 重叠轨迹稳定裁决（user 2026-09-03：两条一直重叠的轴不许来回翻）：
  // dist 量化 0.5px 桶——同线候选精确同距，浮点噪声不换桶；同桶再按 tag 确定性排序
  const KIND_PRI: Record<string, number> = { endpoint: 0, origin: 0, poolOrigin: 0, midpoint: 0, center: 0, axis: 1, align: 2, "edge-align": 3, edge: 4 };
  const tagKey = (x: Solution): string => {
    const t = x.used[0]?.tag as { kind?: string; axis?: string; src?: Pt3 } | undefined;
    return `${KIND_PRI[t?.kind ?? ""] ?? 9}|${t?.kind ?? ""}|${t?.axis ?? ""}|${t?.src ? ptKey3(t.src) : ""}`;
  };
  // 秩序（D16，2026-10-24）：强 0-D（实几何 / 参考点 / 交点 / 合成交点）> 1-D（边上 / 轴线 / 参考线）> 格点（地板：只在没别的时才赢）> 平面。
  // 之前是纯「维度优先」——网格一开满屏格点（秩 20 的 0-D）压过锚点的轴线，竖直拖屋脊永远落到地面格点（user「开了吸附之后move没法把屋脊抬起来了」）。
  // 显式 > 隐式（user 2026-10-24「正方形的时候格点吸附被覆盖了。我估计背后有系统性问题」）：用户开的网格是显式意图，工具自带的软目标**线**
  // （正方形 / 黄金分割对角线）是隐式提示 → 软目标线排在格点之后；软目标**点**（半圆）与合成交点仍是强 0-D。网格关着时一切照旧。
  const softLine = (x: Solution): boolean => x.dim === 1 && (x.used[0]?.tag as { kind?: string } | undefined)?.kind === "tool";
  const cls = (x: Solution): number => (x.dim === 0 ? (x.rank <= RANK.grid ? 2 : 0) : x.dim === 1 ? (softLine(x) ? 2.5 : 1) : 3);
  const order = (a: Solution, b: Solution): number =>
    cls(a) - cls(b) || b.rank - a.rank ||
    Math.round(a.d * 2) - Math.round(b.d * 2) ||
    (tagKey(a) < tagKey(b) ? -1 : tagKey(a) > tagKey(b) ? 1 : 0);
  // 先判 0 维（极点那 226 毫秒的小刀；规则、赢家不变）：0 维的目标照上面同一套排好，从最好的往下判挡，判到第一个看得见的就停。
  // 它要是强 0 维（cls 0），秩又比每一个 1 维目标都高，后面怎么算都赢不了它：1 维的候选整类排在它后面（cls 1 / 2.5），
  // 两条线配出来的交点秩 = 两条里大的那个 < 它；这时 1 维的遮挡裁剪、两两配对都不用算，直接交回。不满足就照下面全算一遍（判过的挡由调用方记着）。
  {
    const zero: Solution[] = [];
    let max1 = -Infinity;
    for (const c of C) {
      const L = c.locus;
      if (L.dim === 0) { const d = sd(L.p); if (d <= c.eps * TIER_EPS[c.tier ?? 0]) zero.push({ p: L.p, dim: 0, rank: c.rank, d: d * TIER_DIST[c.tier ?? 0], used: [c] }); }
      else if (L.dim === 1 && c.rank > max1) max1 = c.rank;
    }
    zero.sort(order);
    const hid0 = opts?.hidden;
    const first = zero.find((z) => !(hid0 && !z.used[0].xray && hid0(z.p)));
    if (first && cls(first) === 0 && first.rank > max1) return first;
  }
  const cands: Solution[] = [];
  const act1: { c: Constraint; l: { a: Pt3; dir: Pt3; len?: number } }[] = [];
  const hid = opts?.hidden;
  for (const c of C) {
    const L = c.locus;
    const tw = TIER_EPS[c.tier ?? 0], td = TIER_DIST[c.tier ?? 0];   // #30：远亲圈小、排序靠后
    if (L.dim === 0) {
      const d = sd(L.p);
      if (d <= c.eps * tw && !(hid && !c.xray && hid(L.p))) cands.push({ p: L.p, dim: 0, rank: c.rank, d: d * td, used: [c] });
    } else if (L.dim === 1) {
      const d = lineScreenDist(L.a, L.dir, L.len);
      if (d > c.eps * tw) continue;
      if (Math.abs(dot3(L.dir, ray.dir)) > RAY_PARALLEL_COS) continue;   // 近平行：解病态，不参赛
      const q = closestOnAxis(L.a, L.dir, ray.origin, ray.dir);
      if (!q) continue;
      let t = dot3(sub3(q, L.a), L.dir);
      if (L.len !== undefined) t = Math.max(0, Math.min(L.len, t));
      let dEff = d;
      if (opts?.spans1D) {
        // 遮挡=裁可见区间：候选 t 落在被挡段 → 钳到最近可见边界（不否决——否决会在剪影边界横跳）
        const lo = L.len !== undefined ? 0 : -Infinity, hi = L.len !== undefined ? L.len : Infinity;   // 无限直线 = 真的无界（以前 t ± 1e5 m）
        const occ = opts.spans1D(L.a, L.dir, lo, hi);
        // 落在被挡段里：段内部，或正好在段的边界上、而那个边界是线段的端点（不是轮廓）。2026-10-26：以前一律严格不等号——
        // 候选先被钳到线段端点、整段都被挡时端点恰在边界上 → 当成可见 → 隔着炮塔吸到后面车身边的一小段（user「面上面拖的时候…有时候突然弹到下面」）
        const E9 = 1e-9;
        let inside: [number, number] | null = null;
        for (const sp of occ) {
          const inLo = t > sp[0] + E9 || (sp[0] <= lo + E9 && t >= sp[0] - E9);
          const inHi = t < sp[1] - E9 || (sp[1] >= hi - E9 && t <= sp[1] + E9);
          if (inLo && inHi) { inside = sp; break; }
        }
        if (inside) {
          const cl = [inside[0], inside[1]].filter((x) => x > lo + 1e-9 && x < hi - 1e-9);
          if (!cl.length) continue;                                   // 整段可达范围全被挡
          t = cl.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b));
          const pc = { x: L.a.x + L.dir.x * t, y: L.a.y + L.dir.y * t, z: L.a.z + L.dir.z * t };
          dEff = sd(pc);
          if (dEff > c.eps * tw) continue;                            // 边界点已滑出吸附圈=干净掉出
        }
      } else if (hid) {
        const pt0 = { x: L.a.x + L.dir.x * t, y: L.a.y + L.dir.y * t, z: L.a.z + L.dir.z * t };
        if (hid(pt0)) continue;
      }
      const p = { x: L.a.x + L.dir.x * t, y: L.a.y + L.dir.y * t, z: L.a.z + L.dir.z * t };
      cands.push({ p, dim: 1, rank: c.rank, d: dEff * td, used: [c] });
      act1.push({ c, l: L });
    } else {
      const q = rayPlane(ray.origin, ray.dir, L.plane.n, L.plane.d);
      if (q) cands.push({ p: q, dim: 2, rank: c.rank, d: 0, used: [c] });
    }
  }
  // ② 降维合成（不级联）
  for (let i = 0; i < act1.length; i++) {
    for (let j = i + 1; j < act1.length; j++) {
      const q = intersect1D(act1[i].l, act1[j].l);
      if (!q) continue;
      if (hid && hid(q)) continue;
      const d = sd(q);
      const tj = Math.max(act1[i].c.tier ?? 0, act1[j].c.tier ?? 0) as 0 | 1 | 2;
      if (d > comboEps * TIER_EPS[tj]) continue;
      cands.push({ p: q, dim: 0, rank: Math.max(act1[i].c.rank, act1[j].c.rank), d: d * TIER_DIST[tj], used: [act1[i].c, act1[j].c] });
    }
  }
  if (!cands.length) return null;
  cands.sort(order);
  return cands[0];
}

// ---- 老 solver.ts 214–236（AlignHand / NO_HAND / AlignQuery；手里的东西改认 ElementRef）
/** 手中集：拖拽中属于「手」的顶点谓词 + 手中膜的遮挡性（pp=opaque：光标在帽上背后无目标=SU 连续；
 *  move=transparent：落点必须可见）。触手膜/触手边/由它们派生的目标一律不参赛。 */
export interface AlignHand {
  has(point: ElementRef): boolean;             // 顶点在手里（0-D 退赛；边/链的端点在手里 → 整链退赛）
  opaque: boolean;                         // 手中膜是否遮挡（pp 帽=不透明；move/draw=透明）
  /** 膜在手里（透明时豁免遮挡、不产面交线）。不给 = 由顶点推（触手膜）。draw 类工具应只报 BIRTH 出来的膜：
   *  DIVIDE 子膜与母膜同影柱，豁免它=母膜消失=背后几何露出来（2026-09-06 侧面拖矩形吸到背后底边案）。 */
  faces?(face: ElementRef): boolean;
}
/** 「空手」：没有任何手中集（首点查询、无手势的悬停、测试）。**必须显式表态**，不许省略——省略就是 2026-09-06「一 snap 一 snap」自吸事故的根。 */
export const NO_HAND: AlignHand = { has: () => false, opaque: false };
/** 对齐查询（2026-09-03 整改收敛：exclude/skipFace/hiddenOverride/occluder/axes 五补丁参数退役）。
 *  世界 W 只有一个 = 调用方的现实（壳的 liveWorld()；旧 snapshot 结构性禁入——snap-model SSoT 立法节）。 */
export interface AlignQuery {
  plane: DrawPlane;                        // 2-D 兜底（画面平面，含基）
  anchor?: Pt3 | null;                     // 轴线源
  alignSources?: readonly Pt3[] | null;    // 充能源
  chargedEdges?: readonly { a: Pt3; b: Pt3 }[] | null;   // 充能边（0.11.6）：出延长线 + 延长线与附近边 / 另一条充能延长线的交点
  toolTargets?: readonly ToolTarget[] | null;             // 工具自带目标（B22）：正方形 / 黄金分割 / 半圆…
  xrayPoints?: readonly Pt3[] | null;                     // 透视点（DT15）：选中的组 / 组件的轴原点——被几何挡住也能吸；调用方负责不给「在手里」的（免得自己吸自己）
  lines?: boolean;                         // false = 不注册轴/共轴 1-D 线（pp：不吸 xyz 轴）
  hand: AlignHand;                         // 手中集，**必填**（表态制：空手写 NO_HAND）——对齐引擎永远不吸手里的东西
}

// ---- 老 solver.ts 607–642（carrierIntersect / lineFaceIntervals）
/** 两载线（无限直线）真相交点；平行/异面 → null。 */
export function carrierIntersect(A: { a: Pt3; dir: Pt3 }, B: { a: Pt3; dir: Pt3 }): Pt3 | null {
  const bb = dot3(A.dir, B.dir);
  const denom = 1 - bb * bb;
  if (Math.abs(denom) < 1e-9) return null;
  const w0 = sub3(A.a, B.a);
  const e = dot3(A.dir, w0), f = dot3(B.dir, w0);
  const tA = (bb * f - e) / denom, tB = (f - bb * e) / denom;
  const qA = { x: A.a.x + A.dir.x * tA, y: A.a.y + A.dir.y * tA, z: A.a.z + A.dir.z * tA };
  const qB = { x: B.a.x + B.dir.x * tB, y: B.a.y + B.dir.y * tB, z: B.a.z + B.dir.z * tB };
  if (dist3(qA, qB) > GAP_WORLD) return null;
  return qA;
}

/** 直线 p(t)=p0+t·d 与膜区域（外环−洞，even-odd）的相交 t 区间。环 pts 为该面基下 2D。 */
export function lineFaceIntervals(p0: Pt, d: Pt, rings: readonly (readonly Pt[])[]): [number, number][] {
  const ts: number[] = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const ex = b.x - a.x, ey = b.y - a.y;
      const denom = ex * d.y - ey * d.x;   // cross(e, d)
      if (Math.abs(denom) < 1e-12) continue;
      const s = ((p0.x - a.x) * d.y - (p0.y - a.y) * d.x) / denom;   // cross(p0−a, d)/cross(e, d)
      if (s < 0 || s >= 1) continue;
      const t = Math.abs(d.x) > Math.abs(d.y)
        ? (a.x + s * ex - p0.x) / d.x
        : (a.y + s * ey - p0.y) / d.y;
      ts.push(t);
    }
  }
  ts.sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]);
  return out;
}

// ---- 老 solver.ts 679–694（SnapKind / SnapHint / Snap3）
export type SnapKind =
  | "endpoint" | "midpoint" | "on-edge" | "origin"
  | "center" | "pool-origin"   // 圆心 / 选中的组·组件的轴原点（DT15）
  | "axis-x" | "axis-y" | "axis-z"
  | "axis-dir"   // 锁住的方向不和坐标架任何一根轴平行（轴键 N / T 按出来的；锁的一轮，统筹 11-13：不带轴名的那一种）
  | "align" | "align-combo" | "edge-align"
  | "on-extension"   // 充能边的延长线上（0.11.6）
  | "intersection" | "cross-line"
  | "on-guide" | "guide-point" | "guide-cross"   // 参考线上 / 参考点 / 参考线交点（0.11 尺规纪元）
  | "grid-point" | "increment"                    // 格点 / 整数长度（0.11 ⑤ 绝对网格）
  | "tool"                                        // 工具自带目标（B22）：标签在 Snap3.label
  | "on-face"   // 裸落在膜内（2-D 目标；仅当平面来自膜且点在环内）
  | "on-mirror-plane"   // 在镜像面上（自由建模；2026-12-09，修改器收尾，试行：挪点时镜像面上没有点、边的地方也吸得上）
  | "h-stop";   // pp 高度通道咬合（标量吸附，非光标目标）
/** 1-DOF 约束的视觉提示：从源点到吸附点的虚线（SU from-point 同款）。 */
export interface SnapHint { a: Pt3; b: Pt3; axis: "x" | "y" | "z" | "u" | "v" | "i" | "d"; }   // d = 锁住的方向不平行于任何轴（axis-dir）
export interface Snap3 { p: Pt3; kind: SnapKind | null; hints?: SnapHint[]; /** 工具目标的人话标签（kind = "tool" 时）。 */ label?: string; }
