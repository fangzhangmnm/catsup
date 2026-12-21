// src/systems/snap/align/plane.ts —— 硬表面对齐引擎的平面求解（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 判断那一半从老的 src/editor/solver.ts 逐字搬来（轴平面、宽锥三选一、擦射线、底面偏置挑选器、resolvePlane / resolveRectPlane 的决定顺序）；
//   改过的只有：import；第一个参数从老的合成视图 k 换成 SnapWorld（resolvePlane 里 k → world）；k.coplanarTol → COPLANAR（同一个数：共面容差 10 微米）；
//   gridDrawPlane 新的线里还没有网格这份数据：位置留着、恒交 null（网格回来时接）。
// 读几何的那一半照新数据重写（文件末尾）：光标下的面 / 含点的面 / 点在不在面上，按三角形算；不平的面当作没有面。
import type { ScreenIndex } from "../../../derived-data/screen-index/index.ts";
import { type Pt3, COPLANAR_TOL_DEFAULT, canonicalPlane, closestOnAxis, distToPlane, dot3, planeBasis } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Ray, Viewport } from "../../pointer-frame/index.ts";
import { type AlignHand, type AxName, type DrawPlane, type Snap3, type ToolTarget, type SnapFeel, frameEps } from "./solve.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import { snapPoint } from "./point.ts";
import { faceUnderCursor, hitUnderCursor, lockTolerance, nearFaceContaining } from "./faces.ts";
import { cos, sin } from "../../../utilities/exact-math/index.ts";

const COPLANAR = COPLANAR_TOL_DEFAULT;

// ---- 老 solver.ts 850–906（AXIS_NORMALS / mkAxisPlane / axisPlanesThrough / inferAxisByDirection / grazing / pickByFacing / axisPlane）
const AXIS_NORMALS: readonly Pt3[] = [{ x: 0, y: 0, z: 1 }, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }];

export function mkAxisPlane(n: Pt3, through: Pt3): DrawPlane {
  const pl = canonicalPlane(n, dot3(n, through));
  return { plane: pl, basis: planeBasis(pl) };
}
export const axisPlanesThrough = (p: Pt3): DrawPlane[] => AXIS_NORMALS.map((n) => mkAxisPlane(n, p));

/**
 * 宽锥三轴三选一（SU move 的方向推断；user 2026-09-07：「effectively 就是三个轴三选一，因为 360 度去掉六个 60 度的吸附 cone 也没剩下
 * 太多东西了。也许这样的话我们能做的纯激光笔，不需要手势」）：光标相对锚点在角度尺上的方向，与三条世界轴在锚点处的投影方向比，
 * 最小夹角 ≤ coneDeg（默认 30° = 六个 60° 锥）的轴胜出；点 = 射线到该轴的公垂点。射线与轴近平行（|cos| > 0.985）或轴在角度尺上
 * 投影退化 → 该轴不参赛。edited by Claude Fable 5.1 2026-09-07
 */
export function inferAxisByDirection(pf: PointerFrame, vp: Viewport, anchor: Pt3, sx: number, sy: number, coneDeg = 30, keep?: { axis: AxName; coneDeg: number }): { axis: AxName; p: Pt3 } | null {
  const ray = pf.ray(sx, sy, vp);
  const minCos = cos((coneDeg * Math.PI) / 180);
  const AX: { axis: AxName; dir: Pt3 }[] = [{ axis: "x", dir: { x: 1, y: 0, z: 0 } }, { axis: "y", dir: { x: 0, y: 1, z: 0 } }, { axis: "z", dir: { x: 0, y: 0, z: 1 } }];
  const axisCos = pf.dirCos(sx, sy, anchor, AX.map((a) => a.dir), vp);   // 图向夹角：桌面 = 屏幕向量；VR = 锚点方向切平面
  let best: { axis: AxName; dir: Pt3; c: number } | null = null;
  // 轴锁迟滞（D17，2026-10-24）：上一帧已经锁在某根轴上 → 这一帧只要还在更宽的退出锥内就继续锁它（进 30° / 出 keep.coneDeg）——
  // 抬笔前的飘、手腕的小弧线不再把锁甩掉（甩掉 = 落定帧退回相机平面自由点 = 屋脊两端带着侧墙一起折）。
  if (keep) {
    const i = AX.findIndex((a) => a.axis === keep.axis), c = i >= 0 ? axisCos[i] : null;
    if (i >= 0 && c !== null && c >= cos((keep.coneDeg * Math.PI) / 180) && Math.abs(dot3(AX[i].dir, ray.dir)) <= 0.985) best = { axis: AX[i].axis, dir: AX[i].dir, c };
  }
  if (!best) AX.forEach(({ axis, dir }, i) => {
    if (Math.abs(dot3(dir, ray.dir)) > 0.985) return;   // 射线与轴近平行：公垂点病态，不参赛
    const c = axisCos[i];
    if (c === null) return;
    if (c >= minCos && (!best || c > best.c)) best = { axis, dir, c };
  });
  if (!best) return null;
  const b: { axis: AxName; dir: Pt3; c: number } = best;
  const p = closestOnAxis(anchor, b.dir, ray.origin, ray.dir);
  return p ? { axis: b.axis, p } : null;
}

/** 擦射线：射线与平面夹角 < minDeg → 交点会甩到无穷远，调用方保持上一帧（user 2026-09-07「最后会甩到顶面平面无限远的地方。这个是 bug」）。 */
export function grazing(plane: DrawPlane, ray: Ray, minDeg = 6): boolean {
  return Math.abs(dot3(plane.plane.n, ray.dir)) < sin((minDeg * Math.PI) / 180);
}

/** 唯一平面挑选器：底面偏置 > 面向度。 */
export function pickByFacing(pf: PointerFrame, arr: readonly DrawPlane[]): DrawPlane {
  const fwd = pf.forward();
  if (Math.abs(fwd.z) >= 0.34) {
    const ground = arr.find((c) => Math.abs(c.plane.n.z) > 0.999);
    if (ground) return ground;
  }
  return arr.reduce((a, b) => (Math.abs(dot3(b.plane.n, fwd)) > Math.abs(dot3(a.plane.n, fwd)) ? b : a));
}

/** 轴系平面本体（d=0）——自由落点兜底。 */
export function axisPlane(pf: PointerFrame): DrawPlane {
  return pickByFacing(pf, axisPlanesThrough({ x: 0, y: 0, z: 0 }));
}

// ---- 老 solver.ts 907–913（gridDrawPlane）：新的线里没有网格的数据，位置留着恒交 null
/** 网格开着时的「空处落点平面」= 网格面（user 2026-10-24「grid可以配置成xy yz xz，这样方便我吸附画立面」）；网格关着 = null。
 *  新的线里还没有网格这份数据（等它回来接，见 targets.ts 文件头「没出的目标」）：现在一律 null。 */
export function gridDrawPlane(_world: SnapWorld, _through?: Pt3): DrawPlane | null { return null; }

// ---- 老 solver.ts 915–918（cameraPlane）
/** 过 through 的轴向平面（锚定在几何上的点用）。 */
export function cameraPlane(pf: PointerFrame, through: Pt3): DrawPlane {
  return pickByFacing(pf, axisPlanesThrough(through));
}

// ---- 老 solver.ts 966–1032（resolvePlane / resolveRectPlane；k → world，k.coplanarTol → COPLANAR）
/**
 * 平面求解（字典序见文件头）。p1 无 = 首点查询（facePlane=调用方 raycast 的面锁候选）；
 * p1 有 = 第二点查询（含点平面拉动）。fixed=面锁成立（裸落膜内）。
 */
export function resolvePlane(
  world: SnapWorld,
  pf: PointerFrame,
  vp: Viewport,
  sx: number,
  sy: number,
  tolPx: number,
  /** 手感（桌面帧的容差表）：调用方递进来（上岸表第 101 件）。 */
  feel: SnapFeel,
  opts: { p1?: Pt3 | null; facePlane?: DrawPlane | null; alignSources?: readonly Pt3[] | null; hand: AlignHand;
    /** 首点所在平面（如地面）：无膜承接时的兜底平面——不再按指针面向度挑轴平面（2026-09-07 VR：站着画远处地面俯仰 < 20° 就翻成竖直面 =「画线突然跳到空中」）。 */
    basePlane?: DrawPlane | null;
    /** 工具自带目标（B22；按平面基算的话由调用方按上一帧平面给）。 */
    toolTargets?: readonly ToolTarget[] | null;
    /** 屏幕索引（src/systems/snap/cache.ts 给的）；不给 = 全扫。结果一样。 */
    index?: ScreenIndex | null },
): { plane: DrawPlane; fixed: boolean; snap: Snap3 } {
  const { p1, facePlane, alignSources, hand, basePlane, toolTargets } = opts, ix = opts.index ?? null;
  if (p1) {
    // 含点（膜）：光标射线命中的膜若也含锚点 → 该膜平面胜出（SU：从共享边拖进哪张面，矩形/线就躺哪张面）。
    // 2026-09-06 修（user：「一个 cube，我从侧面的底边开始往上拖 rect，结果没有吸附在侧面上，反而一直显示边上」）——
    // 此前第二点只在过锚点的三个轴平面里挑且先按俯视偏置取地面，光标穿过侧面落到地面底边附近 → 永远「边上」。
    const under = faceUnderCursor(world, pf, vp, sx, sy, ix);
    if (under && distToPlane(p1, under.plane) <= lockTolerance(world, under, COPLANAR)) {
      const snap = snapPoint(world, pf, vp, sx, sy, tolPx, feel, { plane: under, anchor: p1, alignSources, hand, toolTargets }, ix);
      return { plane: under, fixed: false, snap };
    }
    // 近擦（2026-09-06 侧面拖矩形案）：光标滑出含锚点膜的剪影几个像素（如底边下方）仍算在那张膜上，
    // 否则按落底偏置挑过锚点轴平面会把矩形翻到水平面、角点飞走。纯几何无历史（黏性版 2026-09-07 撤）。
    const near = nearFaceContaining(world, pf, vp, sx, sy, p1, frameEps(pf, vp, tolPx, feel).planeNear, ix);
    if (near) {
      const snap = snapPoint(world, pf, vp, sx, sy, tolPx, feel, { plane: near, anchor: p1, alignSources, hand, toolTargets }, ix);
      return { plane: near, fixed: false, snap };
    }
    const candidates = axisPlanesThrough(p1);
    const base = basePlane ?? gridDrawPlane(world, p1) ?? pickByFacing(pf, candidates);   // 网格开着：第二点默认落网格面（画立面）
    const snap = snapPoint(world, pf, vp, sx, sy, tolPx, feel, { plane: base, anchor: p1, alignSources, hand, toolTargets }, ix);
    if (basePlane && distToPlane(snap.p, basePlane.plane) <= lockTolerance(world, basePlane, COPLANAR)) return { plane: basePlane, fixed: false, snap };   // 黏在首点平面上
    const containing = candidates.filter((c) => distToPlane(snap.p, c.plane) <= COPLANAR);
    return { plane: containing.length ? pickByFacing(pf, containing) : base, fixed: false, snap };
  }
  const base = facePlane ?? gridDrawPlane(world) ?? axisPlane(pf);   // 网格开着：空处首点落网格面
  const snap = snapPoint(world, pf, vp, sx, sy, tolPx, feel, { plane: base, alignSources, hand }, ix);
  if (snap.kind === null) {
    // 不平的面（大刀第三十七刀，user 1.695「不平的面和挡没挡住，按三角形算」）：裸落、光标射线先碰到的是一张不平的面 = 「面上」，
    // 落点 = 碰到的那个三角形上的点；面锁不成立（不平的面不锁面），平面挂到这一点上（同下面「被低维吸附赢走」）
    const h = hitUnderCursor(world, pf, vp, sx, sy, ix);
    if (h && !h.lp.shape.faces.planar[h.f]) return { plane: pickByFacing(pf, axisPlanesThrough(h.p)), fixed: false, snap: { p: h.p, kind: "on-face" } };
  }
  if (snap.kind === null || snap.kind === "on-face") return { plane: base, fixed: !!facePlane, snap };   // 裸落（含「面上」）= 面锁成立
  // 首点被低维吸附赢走：面锁作废（延迟承诺），平面挂到解析点上
  return { plane: pickByFacing(pf, axisPlanesThrough(snap.p)), fixed: false, snap };
}

/** 薄壳（历史 API；语义=resolvePlane 第二点查询）。 */
export function resolveRectPlane(
  world: SnapWorld,
  pf: PointerFrame,
  vp: Viewport,
  p1: Pt3,
  sx: number,
  sy: number,
  tolPx: number,
  feel: SnapFeel,
  alignSources: readonly Pt3[] | undefined,
  hand: AlignHand,
  basePlane?: DrawPlane | null,
  toolTargets?: readonly ToolTarget[] | null,
): { plane: DrawPlane; snap: Snap3 } {
  // hand = 手中集（预演里新生的顶点/工具自报的移动集）：不传 = 矩形/线会吸到自己上一帧的角点（2026-09-06 user「一 snap 一 snap」真凶，
  // lab 时代就有、ε 放大后显形；线第二点当日改走本函数被拖下水）
  const r = resolvePlane(world, pf, vp, sx, sy, tolPx, feel, { p1, alignSources, hand, basePlane, toolTargets });
  return { plane: r.plane, snap: r.snap };
}
