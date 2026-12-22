// src/systems/pick/index.ts —— 拾取：屏幕上一个位置 → 哪一个摆放上的哪张面 / 哪条边 / 哪个点（大刀第三十四刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十四刀」。
// 重新做，照老规矩的意思、用新的东西（user：「拾取本身重新做可以参考老代码，但是用新的东西」「老的结构不要有任何 adapt」）：
//   读的是新的线自己的东西，不读、不适配老的合成视图和老内核的编号。
//   物体 = walk（src/document-model/expansion）；一份几何的三角形和线 = displayGeometry（切三角形只许这一份：点得中的 = 画出来的）；
//   点 = 那一份 point.position 活着的行；点、边挨着哪几张面 = 每张面的角照先后（lib/mesh 的 readMesh 读圈；对不对由几何类型保证）+ 角指着的点。
// 规矩（施工单第三节那张表；意思照老的 src/editor/pick.ts、solver.ts 的 occludedBy，代码没抄）：
//   ① 量距离只经指针的度量（pf.distTo / distToSeg），不看屏幕坐标。
//   ② 三级各拾一个候选：点、边取容差之内度量上最近的；面取沿射线最近的（两面都算）。几级都拾到了 = 交给裁决（resolve），
//      两两一对按比例分地方（PickShares；2026-12-11，user：「对应该这么做」）。容差是上限，比例只在容差之内分；优先级只是三个比例取多少，不是谁独占。
//   ③ 点、边只在看得见的时候参赛：从它沿 pf.viewDir 往眼睛那边，碰到别的三角形 = 被挡住，不算。
//      贴在面上（沿视线 SURFACE 之内）不算挡。
//   ④ 一个点不被自己挨着的面挡；边上的点不被这条边两侧的面挡（按角的表判挨着，不按贴不贴在平面上判）。
//   ⑤ X 光 = 永远不挡；X 光时只拾点和边，不拾面。
//   ⑥ 点 / 边 / 面三个开关，关掉的那一级不参赛，下一级顶上。点自己的半径可以单给。给了 kindsOnly = 开关只管它认的那几份，别的几份三级都参赛（2026-11-30）。
//   ⑦ 藏着的物体（走法的 hidden）不参赛、也不挡；指着不在的（missing）同样。转圈的摆放不往下走，它自己照算（同显示那一层）。
//   ⑧ 光标在屏外（没有格）= 没打中；候选的那一点投到屏上不在屏里 = 不参赛，哪怕在容差之内（2026-12-17 user 定；../pointer-frame/aim.ts）。框选、刷选只圈屏里的。
// 和显示那一层一样只认登记了的几何种类；读不懂的几何不参赛、也不挡。
// 这一刀不带：屏幕上的索引、框选、软边和折线的规矩（边一律可拾）、面心的小点、吸附、处境、层的开关（显示那一层的 eye 这里没有）。
// 补出来的边（显示几何里 lines.edge = -1 的，边那张表里没有这一行）：没有行号可交，不参赛。
// 大刀第三十七刀（2026-11-26，Claude Opus 5.5）：不再自己走一遍、自己切三角形——读吸附那一份世界（现在是 src/derived-data/snap-world，上岸表第 79 件；当时是 src/systems/snap/world.ts，样子 = src/systems/snap/shape.ts，
//   切法同显示几何，都问中层的 faceTriangles：点得中的 = 画出来的；第六十一刀丙只改了这句注释）和屏幕索引（src/derived-data/screen-index；上岸表第 80 件搬的）；cache（src/systems/snap/cache.ts）留着这两样。规矩一条没改：
//   点 = 样子里活着的点；边 = 样子里的线段（边那张表里有行号、没藏、两头不同的；补出来的不进，同上）；面 = 样子里的三角形（交它那张面的行号）；
//   挨着哪几张面 = 面的环上有它（同吸附）；挡没挡照旧不设上限（沿视线一路到底，含眼睛后面那一截）。
//   给了索引：点、边只看指针附近格子里的候选；面只看光标那一格的三角形；挡没挡只看候选那一点投到的那一格的三角形——
//   投影靠不住的（离眼睛比近平面还近、在背后）索引放进常驻表，候选那一点自己靠不住 = 全扫。没给索引 = 全扫。两边交回的一样。
// 代价（指导意见）：给了索引 = 附近格子里的候选数 × 它那一格的三角形；没给 = 随全场的三角形数涨。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { PointerFrame, Ray, Viewport } from "../pointer-frame/index.ts";
import { liveOf, type LivePart } from "../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { aimAt, onScreen, seenOnScreen } from "../pointer-frame/aim.ts";
import { faceTriangleRange, forEachBoundaryLoop, motionAt } from "../../derived-data/snap-target/index.ts";
import { onRay, type ScreenIndex } from "../../derived-data/screen-index/index.ts";

import { faceAreaTest } from "./face-area.ts";

export { onScreen, pointedSample } from "../pointer-frame/aim.ts";

type Vec3 = Ray["origin"];
/** 拾取的三级。 */
export type PickDomain = "point" | "edge" | "face";
/**
 * 几级都拾到了时怎么分地方（2026-12-11；user：「三级都先拾一遍……交给一个只做裁决的函数，按两两一对各用一个比例来分」「对应该这么做」）。
 * 三个比例都没有量纲，只用指针的度量（①），桌面、笔、以后 VR 的射线同一套；容差（点 14、边 6 手感像素，直接用、不乘比例）照旧是上限。
 *   · pointEdge：点对边。光标到点 dp，到那条边两头 da、db；dp ≤ pointEdge × (da + db) = 点赢。光标在边上时 da + db = 边在屏幕上的长度，
 *     所以 0.25 = 两头各占四分之一。
 *   · edgeFace：边对面。面的大小 R = 光标到这张面边界的距离 + 光标到面心的距离（光标在面心、贴着边界两头都正好是面心到边界的距离）；
 *     光标到那条边 de ≤ edgeFace × R = 边赢。大面上 6 px 的容差先到，比例不起作用；小面上边那条带跟着面缩，中间留给面。
 *   · pointFace：点对面。dp ≤ pointFace × R = 点赢（同上，大面上是 14 px 的圈先到）。
 * 裁决：点要赢过在场的边和面才交点；不然边要赢过在场的面才交边；不然交面（没有面就交边，再没有就交点）。
 * 一把工具优先哪一级 = 三个比例取哪一套（src/controller/feel.ts 的 PICK_SHARES，工具类型声明 pickPriority）。
 */
export interface PickShares { readonly pointEdge: number; readonly edgeFace: number; readonly pointFace: number }

export interface PickHit {
  readonly path: readonly string[];        // 从根下来的部件 GUID（和 placementOf 的路径同一种）
  readonly asset: Guid;                     // 哪一份几何
  readonly domain: "point" | "edge" | "face";
  readonly row: number;                     // 那一份几何自己表里的行号
  readonly at: Vec3;                        // 点中的地方，世界坐标，米
  readonly locked: boolean;                 // 这个物体一路传下来是不是锁着（不能改；工具自己拒）
  readonly selectLocked: boolean;           // 是不是锁定了选择（物体或者层；上岸表第 79 件）。拾取照常算——它照样点得中、照样挡后面的；选不选由选的那一步拒
  /** 位移换算（修改器工单第 4 刀，2026-12-07）：点中的这一次出现 = 存着的那一行（row）照这个矩阵摆过去的样子（吸附对象的 motion 里那一行，12 个数，那份几何自己的坐标）。
   *  没有这一格 = 点中的就是存着的那一行。拾取只原样交，不读它；怎么用只在 src/systems/to-stored。 */
  readonly motion?: Float64Array;
}
export interface PickOptions {
  readonly tolerance: number;               // 边的容差，本帧的量纲
  readonly pointTolerance?: number;         // 点自己的半径；不给 = tolerance
  /** 几级都拾到了怎么分（见 PickShares）。不给 = 不分比例：点 > 边 > 面，拾到了就交（容差之内的先到先得）。 */
  readonly shares?: PickShares;
  readonly kinds?: { readonly points?: boolean; readonly edges?: boolean; readonly faces?: boolean };
  /** kinds 只管哪几份（调的人按路径挑，比如只管正在编辑的这一层）；别的几份点、边、面都参赛。不给 = kinds 管所有的。 */
  readonly kindsOnly?: (path: readonly string[]) => boolean;
  readonly xray?: boolean;
  /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。专用工具可以一律答 true。 */
  readonly softEdgesVisible?: (path: readonly string[]) => boolean;
  /** 调的人带来的吸附对象（2026-12-02；口和名字 user 定的）：和世界里的一起参赛，规矩见 ExtraSnapTargets。 */
  readonly extraSnapTargets?: ExtraSnapTargets;
}
/**
 * 调的人带来的吸附对象（extraSnapTargets；user 2026-12-02 定的名字，「任何snap target都可以」）：这一下拾取之外不存在的点、线段、三角形，世界坐标，米。
 * 拾取不知道它们是什么（现在只有刀：这一刀还没落进网格的刀点）。它们没有「哪份几何、第几行」，点中了交 ExtraSnapTargetHit（哪一种、第几个）。
 * 参赛的规矩和世界里的一样，只有下面写明的几处不同：
 *   · 点和世界里的点同一级：同一个点的半径、同一种度量；一样近 = 世界里的点。线段和世界里的边同一级（同一个容差），一样近 = 世界里的边。三角形和世界里的面同一级（沿射线最近的），一样近 = 世界里的面。
 *   · 不看 kinds 的三个开关（那是「这把工具拾不拾网格的点 / 边 / 面」）；X 光时三角形照旧不拾。
 *   · 挡没挡：被世界里的三角形挡住的点、线段上的那一处不算（贴在面上不算挡）；带来的没有「自己挨着的面」可以免检，带来的三角形也不挡别人。
 */
export interface ExtraSnapTargets {
  readonly points?: readonly Vec3[];
  /** 线段：两头的位置（不是 points 里的下标；两头要不要也当点参赛，由调的人自己放进 points）。 */
  readonly segments?: readonly (readonly [Vec3, Vec3])[];
  readonly tris?: readonly (readonly [Vec3, Vec3, Vec3])[];
}
/** 点中了调的人带来的吸附对象：kind = 哪一种；index = 那一种里第几个；at = 点中的地方（世界坐标，米）；线段另交 t（从第一头量，0 到 1）。 */
export interface ExtraSnapTargetHit { readonly domain: "extra"; readonly kind: "point" | "segment" | "tri"; readonly index: number; readonly at: Vec3; readonly t?: number }

/** 贴在面上：沿视线这么近（米）之内碰到的面不算挡（意思同老的 occludedBy 用的共面容差 10 微米）。 */
const SURFACE = 1e-5;

/** world = 吸附的世界（src/derived-data/snap-world；cache.world 交的；藏着的、指着不在的、读不懂的本来就不在里面）；index = 这台相机下的屏幕索引（cache.index），不给 = 全扫。 */
export function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions & { readonly extraSnapTargets: ExtraSnapTargets }): PickHit | ExtraSnapTargetHit | null;
export function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions): PickHit | null;
export function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, cx: number, cy: number, opts: PickOptions): PickHit | ExtraSnapTargetHit | null {
  const aim = aimAt(vp, cx, cy);   // 指着的那一格的正中（../pointer-frame/aim.ts）
  if (!aim) return null;   // 屏外没有格
  const { x, y } = aim;
  const X = opts.extraSnapTargets;
  const xray = !!opts.xray, kinds = opts.kinds ?? {};
  // ⑥ 的范围：kindsOnly 认的那几份照三个开关；别的（比如这一层下面的部件）点、边、面都参赛（user 11-30「选取孩子的时候点边面都能拾取，不看拾取对象的规则」）
  const limited = opts.kindsOnly ? new Map<number, boolean>() : null;
  const on = (lp: LivePart, k: "points" | "edges" | "faces"): boolean => {
    if (kinds[k] !== false) return true;
    if (!limited) return false;
    let v = limited.get(lp.k);
    if (v === undefined) { v = opts.kindsOnly!(world.path(lp.k)); limited.set(lp.k, v); }
    return !v;
  };
  const proj = pf.project ? (p: Vec3) => pf.project!(p, vp) : undefined;
  const L = liveOf(world, proj, index?.prepare(x, y, Math.max(opts.tolerance, opts.pointTolerance ?? opts.tolerance)));
  const P = L.parts;
  const r = pf.ray(x, y, vp);
  const at = (lp: LivePart, k: number, n: number): number => { const N = lp.near; return N ? (k === 0 ? N.points : k === 1 ? N.segments : N.tris)[n] : n; };
  const count = (lp: LivePart, k: number): number => { const N = lp.near; return N ? (k === 0 ? N.points : k === 1 ? N.segments : N.tris).length : k === 0 ? lp.shape.points.count : k === 1 ? lp.shape.segments.count : lp.shape.tris.count; };

  const occluded = occlusionOf(P, index, pf, vp, xray);
  // 裁决用的度量（②）：点的候选到光标的距离；边的候选到光标的距离、到它两头的距离之和；面的候选的环（世界坐标）
  let pointDist = Infinity, edgeDist = Infinity, edgeSpan = Infinity, faceRings: readonly (readonly Vec3[])[] | null = null;

  // 点（世界里的点，再加调的人带来的点）
  const points = (): PickHit | ExtraSnapTargetHit | null => {
    let best: PickHit | ExtraSnapTargetHit | null = null, bd = opts.pointTolerance ?? opts.tolerance;
    if (kinds.points !== false || limited) for (const lp of P) {
      if (!on(lp, "points")) continue;
      const sh = lp.shape;
      for (let n = 0, m = count(lp, 0); n < m; n++) {
        const i = at(lp, 0, n), p = lp.pt(i);
        const dd = pf.distTo(x, y, p, vp);
        if (!(dd <= bd) || !seenOnScreen(pf, vp, p)) continue;
        const own = sh.points.face.subarray(sh.points.faceStart[i], sh.points.faceStart[i + 1]);
        if (occluded(p, lp, (f) => own.includes(f))) continue;
        bd = dd; pointDist = dd; best = { path: world.path(lp.k), asset: sh.asset, domain: "point", row: sh.points.row[i], at: p, locked: world.locked(lp.k), selectLocked: world.selectLocked(lp.k), ...motionAt(sh.motion.points, i) };
      }
    }
    const XP = X?.points;
    if (XP) for (let i = 0; i < XP.length; i++) {
      const p = XP[i], dd = pf.distTo(x, y, p, vp);
      if (!(dd <= bd) || (best && dd === bd) || !seenOnScreen(pf, vp, p)) continue;
      if (occluded(p, null, () => false)) continue;
      bd = dd; pointDist = dd; best = { domain: "extra", kind: "point", index: i, at: p };
    }
    return best;
  };

  // 边：样子里的线段（补出来的、没有行号的本来就不在），再加调的人带来的线段
  const edges = (): PickHit | ExtraSnapTargetHit | null => {
    let best: PickHit | ExtraSnapTargetHit | null = null, bd = opts.tolerance;
    if (kinds.edges !== false || limited) for (const lp of P) {
      if (!on(lp, "edges")) continue;
      const sh = lp.shape, E = sh.segments.ends, path = world.path(lp.k);
      const softVisible = sh.segments.soft && opts.softEdgesVisible?.(path);
      for (let n = 0, m = count(lp, 1); n < m; n++) {
        const s = at(lp, 1, n), ia = E[2 * s], ib = E[2 * s + 1];
        if (sh.segments.soft?.[s] && !softVisible) continue;
        const a = lp.pt(ia), b = lp.pt(ib);
        const { d, t } = pf.distToSeg(x, y, a, b, vp);
        if (!(d <= bd)) continue;
        const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) };
        if (!seenOnScreen(pf, vp, q)) continue;
        const own = sh.segments.face.subarray(sh.segments.faceStart[s], sh.segments.faceStart[s + 1]);   // 这条边两侧的面（吸附对象里现成的）
        if (occluded(q, lp, (f) => own.includes(f))) continue;
        bd = d; edgeDist = d; edgeSpan = pf.distTo(x, y, a, vp) + pf.distTo(x, y, b, vp); best = { path, asset: sh.asset, domain: "edge", row: sh.segments.row[s], at: q, locked: world.locked(lp.k), selectLocked: world.selectLocked(lp.k), ...motionAt(sh.motion.segments, s) };
      }
    }
    const XS = X?.segments;
    if (XS) for (let i = 0; i < XS.length; i++) {
      const [a, b] = XS[i], { d, t } = pf.distToSeg(x, y, a, b, vp);
      if (!(d <= bd) || (best && d === bd)) continue;
      const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) };
      if (!seenOnScreen(pf, vp, q) || occluded(q, null, () => false)) continue;
      bd = d; edgeDist = d; edgeSpan = pf.distTo(x, y, a, vp) + pf.distTo(x, y, b, vp); best = { domain: "extra", kind: "segment", index: i, at: q, t };
    }
    return best;
  };

  // 面：沿射线最近的三角形，交它的面；再加调的人带来的三角形。⑤ X 光只拾点和边
  const faces = (): PickHit | ExtraSnapTargetHit | null => {
    if (xray) return null;
    let best: PickHit | ExtraSnapTargetHit | null = null, bt = Infinity;
    const o = r.origin, dv = r.dir;
    if (kinds.faces !== false || limited) for (const lp of P) {
      if (!on(lp, "faces")) continue;
      const sh = lp.shape, C = sh.tris.corners;
      for (let n = 0, m = count(lp, 2); n < m; n++) {
        const t = at(lp, 2, n);
        const s = hitTri(o.x, o.y, o.z, dv.x, dv.y, dv.z, lp.wp, C[3 * t], C[3 * t + 1], C[3 * t + 2]);
        if (s > 0 && s < bt) {
          bt = s;
          if (opts.shares) {
            const F = sh.faces, f = sh.tris.face[t], rings: Vec3[][] = [];
            forEachBoundaryLoop(F, f, (a, b) => {
              const ring: Vec3[] = [];
              for (let j = a; j < b; j++) ring.push(lp.pt(F.loop[j]));
              rings.push(ring);
            });
            faceRings = rings;
          }
          best = { path: world.path(lp.k), asset: sh.asset, domain: "face", row: sh.faces.row[sh.tris.face[t]], at: { x: o.x + s * dv.x, y: o.y + s * dv.y, z: o.z + s * dv.z }, locked: world.locked(lp.k), selectLocked: world.selectLocked(lp.k), ...motionAt(sh.motion.faces, sh.tris.face[t]) };
        }
      }
    }
    const XT = X?.tris;
    if (XT) {
      const wp = new Float64Array(9);
      for (let i = 0; i < XT.length; i++) {
        const T = XT[i];
        for (let k = 0; k < 3; k++) { wp[3 * k] = T[k].x; wp[3 * k + 1] = T[k].y; wp[3 * k + 2] = T[k].z; }
        const s = hitTri(o.x, o.y, o.z, dv.x, dv.y, dv.z, wp, 0, 1, 2);
        if (s > 0 && s < bt) { bt = s; faceRings = [T]; best = { domain: "extra", kind: "tri", index: i, at: { x: o.x + s * dv.x, y: o.y + s * dv.y, z: o.z + s * dv.z } }; }
      }
    }
    return best;
  };

  // ② 三级各拾一个候选，再裁决
  const hp = points(), he = edges(), hf = faces(), S = opts.shares;
  if (!S) return hp ?? he ?? hf;
  /** 面的大小 R（见 PickShares）：各圈的最近真边 + 光标到面心。 */
  const faceSize = (rings: readonly (readonly Vec3[])[]): number => {
    let b = Infinity, cx = 0, cy = 0, cz = 0, n = 0;
    for (const ring of rings) for (let k = 0; k < ring.length; k++) {
      const a = ring[k], c = ring[(k + 1) % ring.length];
      b = Math.min(b, pf.distToSeg(x, y, a, c, vp).d);
      cx += a.x; cy += a.y; cz += a.z; n++;
    }
    return n >= 3 ? b + pf.distTo(x, y, { x: cx / n, y: cy / n, z: cz / n }, vp) : Infinity;
  };
  const rings = faceRings as readonly (readonly Vec3[])[] | null;
  const R = hf && rings ? faceSize(rings) : Infinity;
  if (hp && (!he || pointDist <= S.pointEdge * edgeSpan) && (!hf || pointDist <= S.pointFace * R)) return hp;
  if (he && (!hf || edgeDist <= S.edgeFace * R)) return he;
  return hf ?? he ?? hp;
}

/** ③④ 挡没挡（单击和框选共用一台；self = null：这一点不属于任何一份，没有自己挨着的面）：从 p 沿 viewDir 往眼睛那边（不设上限），碰到别的三角形（self 这一份里 own 认的面除外）= 挡住。X 光 = 永远不挡。 */
function occlusionOf(P: readonly LivePart[], index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, xray: boolean): (p: Vec3, self: LivePart | null, own: (f: number) => boolean) => boolean {
  const proj = pf.project ? (p: Vec3) => pf.project!(p, vp) : undefined;
  return (p, self, own) => {
    if (xray) return false;
    const d = pf.viewDir(p);
    let near: (Int32Array | null)[] | null = null;
    if (index && proj) { const q = proj(p); if (q && onRay(pf, vp, p, q)) near = index.prepare(q.x, q.y, 0).map((pp) => pp.near.tris); }
    for (let k = 0; k < P.length; k++) {
      const lp = P[k], T = lp.shape.tris, C = T.corners, N = near ? near[k] : null;
      for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
        const t = N ? N[j] : j;
        if (lp === self && own(T.face[t])) continue;
        const s = hitTri(p.x, p.y, p.z, d.x, d.y, d.z, lp.wp, C[3 * t], C[3 * t + 1], C[3 * t + 2]);
        if (s > SURFACE) return true;
      }
    }
    return false;
  };
}

// ---------------- 框选 / 套索（2026-11-28 Claude Opus 5.5，上岸表第 15 件：配置表「空处拖」那一格接上；照老的 src/editor/marquee.ts 的意思，代码没抄） ----------------
/** 屏幕上的一块区域（画布本地 CSS 像素）：框 = 矩形；套索 = 一圈折线（自动闭合）。 */
export type ScreenArea = { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number } | { readonly pts: readonly { readonly x: number; readonly y: number }[] };
/** 点在不在区域里：框 = 含边界；套索 = 奇偶规则（先用包围盒筛）。 */
export function areaTest(a: ScreenArea): (p: { x: number; y: number }) => boolean {
  if (!("pts" in a)) return (p) => p.x >= a.minX && p.x <= a.maxX && p.y >= a.minY && p.y <= a.maxY;
  const P = a.pts, n = P.length;
  if (n < 3) return () => false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of P) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return (p) => {
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return false;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) { const a1 = P[i], b1 = P[j]; if ((a1.y > p.y) !== (b1.y > p.y) && p.x < ((b1.x - a1.x) * (p.y - a1.y)) / (b1.y - a1.y) + a1.x) inside = !inside; }
    return inside;
  };
}
/** 一份几何上框进来的行（那份几何自己表里的行号，升序）。 */
export interface AreaHit { readonly path: readonly string[]; readonly asset: Guid; /** 这一份是不是锁定了选择（选的那一步拒）。 */ readonly selectLocked: boolean; readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[] }
/** 区域里怎么算选上（2026-12-11）：window = 整个进区域才算（框选、套索）；crossing = 碰到就算（刷选，Blender 的 Select Circle）。
 *  CAD 通用的叫法（AutoCAD 的 window / crossing selection）；同日输入模块施工单第 9 刀由 "inside" / "touch" 改名。 */
export type AreaRule = "window" | "crossing";
/** 刷选在屏幕上取样的间距，CSS px（输入模块工单第 10 刀，2026-12-11，Claude Opus 5.5）：面 = 区域里每隔这么远问一次「这里最前面的是哪张面」，边 = 沿边投到屏幕上每隔这么远取一点。
 *  1 px = Blender 实体模式下刷选读选择缓冲区（一像素一格）的意思；比一格还窄的面、边可能刷不到，和 Blender 一样。 */
const CROSSING_SAMPLE_PX = 1;
/** 一条边最多取这么多样（投到屏幕上特别长、或者一头投不上的边）；超过的照这个数均匀取。 */
const CROSSING_EDGE_SAMPLES_MAX = 4096;
/**
 * 框选 / 套索（rule = window：整个进区域才算）：点 = 投影在区域里且看得见；边 = 两端的点都进来了；面 = 环上的点都进来了且面心看得见（侧着看的薄片不算）。
 * 刷选（rule = crossing，照 Blender 的 Select Circle；输入模块工单第 10 刀 2026-12-11 改，user：「不是刷中心，而是要刷到面上任意看得见的地方」）：
 *   实体显示（不开 X 光）= 刷到看得见的任何一处就算。点同上；边 = 边上任何一处投进区域、又没被挡住（沿边在屏幕上每 CROSSING_SAMPLE_PX 取一点，两头也算）；
 *   面 = 区域里有一个像素上沿视线最前面的是这张面（每 CROSSING_SAMPLE_PX 一格，在 CPU 上逐格打射线，判法和单击拾面同一个：沿射线最近的三角形）。
 *   这就是 Blender 实体模式下读选择缓冲区（backbuffer）的意思，只是在 CPU 上算。别的物体（only 不认的那几份）照样挡，只是它们的面不交。
 *   开 X 光 = 不看遮挡：点同上；边 = 边上任何一处投进区域；面 = 面心进来了（Blender 在 X 光下刷面也是看面心）。
 * 遮挡和单击同一台（occlusionOf）；X 光 = 不看遮挡。kinds 关掉的那一种不交（点关着时边、面照样按点算，只是点不交）。
 * only = 只看哪几份（调的人按路径挑，比如只看这一层）。指针没有投影（不是桌面那种屏）= 什么都框不到。
 */
export function pickArea(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, area: ScreenArea, opts: { readonly kinds?: PickOptions["kinds"]; readonly xray?: boolean; readonly only?: (path: readonly string[]) => boolean; readonly rule?: AreaRule; readonly faceRule?: AreaRule; readonly softEdgesVisible?: PickOptions["softEdgesVisible"] }): AreaHit[] {
  if (!pf.project) return [];
  const crossing = opts.rule === "crossing";
  // faceRule 只切换硬表面框选/套索的面。刷选通过 rule 保留原判法。
  const faceRule = opts.faceRule ?? (crossing ? null : "window");
  const within = areaTest(area), kinds = opts.kinds ?? {}, out: AreaHit[] = [];
  const inArea = (q: { x: number; y: number }): boolean => within(q) && onScreen(vp, q);   // 圈的范围和屏求交：拖出屏的框只圈屏里看得见的
  const xray = !!opts.xray;
  const P = liveOf(world, (p: Vec3) => pf.project!(p, vp), undefined).parts, occluded = occlusionOf(P, index, pf, vp, xray);
  const box = areaBox(area), brepTest = faceRule ? faceAreaTest(area, vp) : null;
  // 刷选、实体显示：区域里每一格最前面的是哪张面（第 k 份 → 那一份 faces 里的下标）
  const frontFaces = crossing && !xray && kinds.faces !== false && P.some((lp) => !faceRule || !lp.shape.planarBrep) ? frontFacesIn(P, index, pf, vp, box, inArea) : null;
  for (const lp of P) {
    const path = world.path(lp.k);
    if (opts.only && !opts.only(path)) continue;
    const sh = lp.shape, nP = sh.points.count, inside = new Uint8Array(nP);
    for (let i = 0; i < nP; i++) {
      const p = lp.pt(i), q = pf.project(p, vp);
      if (!q || !onRay(pf, vp, p, q) || !inArea(q)) continue;
      const own = sh.points.face.subarray(sh.points.faceStart[i], sh.points.faceStart[i + 1]);
      if (!occluded(p, lp, (f) => own.includes(f))) inside[i] = 1;
    }
    const point: number[] = [], edge: number[] = [], face: number[] = [];
    if (kinds.points !== false) for (let i = 0; i < nP; i++) if (inside[i]) point.push(sh.points.row[i]);
    /** 一点（世界坐标）投影进区域、又没被挡住；own 里的面不算挡。 */
    const seen = (p: Vec3, own: (f: number) => boolean): boolean => { const q = pf.project!(p, vp); return !!q && onRay(pf, vp, p, q) && inArea(q) && !occluded(p, lp, own); };
    /** 刷选：第 s 条边（两头 a、b）中间有没有一处投进区域、又没被挡住（两头另算过）。沿边在屏幕上每 CROSSING_SAMPLE_PX 取一点，每一点自己投、自己判，
     *  所以透视下照样对；两头都投得上、投到屏幕上的包围盒和区域的不沾 = 不取样。挡不挡不算这条边两侧的面（同单击拾边）。 */
    const edgeCrossed = (s: number, a: number, b: number): boolean => {
      const A = lp.pt(a), B = lp.pt(b), qa = pf.project!(A, vp), qb = pf.project!(B, vp);
      const both = !!qa && !!qb && onRay(pf, vp, A, qa) && onRay(pf, vp, B, qb);
      if (both && (Math.max(qa!.x, qb!.x) < box.minX || Math.min(qa!.x, qb!.x) > box.maxX || Math.max(qa!.y, qb!.y) < box.minY || Math.min(qa!.y, qb!.y) > box.maxY)) return false;
      const n = both ? Math.min(CROSSING_EDGE_SAMPLES_MAX, Math.max(2, Math.ceil(hypot(qb!.x - qa!.x, qb!.y - qa!.y) / CROSSING_SAMPLE_PX))) : CROSSING_EDGE_SAMPLES_MAX;
      const own = sh.segments.face.subarray(sh.segments.faceStart[s], sh.segments.faceStart[s + 1]);
      for (let j = 1; j < n; j++) {
        const t = j / n;
        if (seen({ x: A.x + t * (B.x - A.x), y: A.y + t * (B.y - A.y), z: A.z + t * (B.z - A.z) }, (f) => own.includes(f))) return true;
      }
      return false;
    };
    if (kinds.edges !== false) {
      const E = sh.segments.ends, softVisible = sh.segments.soft && opts.softEdgesVisible?.(path);
      for (let s = 0; s < sh.segments.count; s++) {
        if (sh.segments.soft?.[s] && !softVisible) continue;
        const a = E[2 * s], b = E[2 * s + 1];
        if (crossing ? inside[a] || inside[b] || edgeCrossed(s, a, b) : inside[a] && inside[b]) edge.push(sh.segments.row[s]);
      }
    }
    if (kinds.faces !== false) {
      const F = sh.faces;
      for (let f = 0; f < F.row.length; f++) {
        const s0 = F.loopStart[f], n = F.loopStart[f + 1] - s0;
        if (n < 3) continue;
        if (sh.planarBrep && brepTest && faceRule) {
          if (brepFaceSelected(lp, f, pf, vp, brepTest, faceRule, xray, occluded)) face.push(F.row[f]);
          continue;
        }
        let all = true, x = 0, y = 0, z = 0;
        for (let j = 0; j < n; j++) { const i = F.loop[s0 + j]; if (!inside[i] && !crossing) { all = false; break; } const p = lp.pt(i); x += p.x; y += p.y; z += p.z; }
        const c = { x: x / n, y: y / n, z: z / n };
        if (frontFaces ? frontFaces[lp.k]?.has(f) === true : crossing ? seen(c, (g) => g === f) : all && !occluded(c, lp, (g) => g === f)) face.push(F.row[f]);
      }
    }
    if (point.length || edge.length || face.length) out.push({ path, asset: sh.asset, selectLocked: world.selectLocked(lp.k), point: point.sort((a, b) => a - b), edge: [...new Set(edge)].sort((a, b) => a - b), face: [...new Set(face)].sort((a, b) => a - b) });
  }
  return out;
}

/** 整面入框、实体彩边相交、X 光碰面心，共用一次面心遮挡查询。 */
function brepFaceSelected(lp: LivePart, f: number, pf: PointerFrame, vp: Viewport,
  test: ReturnType<typeof faceAreaTest>, rule: AreaRule, xray: boolean, occluded: ReturnType<typeof occlusionOf>): boolean {
  const F = lp.shape.faces, start = F.loopStart[f], n = F.loopStart[f + 1] - start;
  const center = { x: 0, y: 0, z: 0 };
  let inRange = true;
  forEachBoundaryLoop(F, f, (a, b) => {
    const screen: { x: number; y: number }[] = [];
    for (let k = a; k < b; k++) {
      const p = lp.pt(F.loop[k]);
      center.x += p.x; center.y += p.y; center.z += p.z;
      if (rule === "window" && inRange) {
        const q = pf.project!(p, vp);
        if (!q || !onRay(pf, vp, p, q)) inRange = false;
        else screen.push(q);
      }
    }
    if (rule === "window" && inRange && !test.encloses(screen)) inRange = false;
  });
  if (!inRange) return false;
  center.x /= n; center.y /= n; center.z /= n;
  if (rule === "crossing") {
    if (xray) {
      const q = pf.project!(center, vp);
      return q !== null && onRay(pf, vp, center, q) && test.contains(q);
    }
    const T = lp.shape.tris, [lo, hi] = faceTriangleRange(T, f);
    inRange = false;
    for (let t = lo; t < hi && !inRange; t++) {
      const tri = [lp.pt(T.corners[3 * t]), lp.pt(T.corners[3 * t + 1]), lp.pt(T.corners[3 * t + 2])];
      const q = pf.projectRing ? pf.projectRing(tri, vp) : tri.map((p) => {
        const s = pf.project!(p, vp);
        return s && onRay(pf, vp, p, s) ? s : null;
      });
      inRange = q.every((p) => p !== null) && test.crosses(q);
    }
  }
  return inRange && (xray || !occluded(center, lp, (g) => g === f));
}

/** 区域的包围盒（屏幕坐标）。 */
function areaBox(a: ScreenArea): { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number } {
  if (!("pts" in a)) return a;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const q of a.pts) { minX = Math.min(minX, q.x); minY = Math.min(minY, q.y); maxX = Math.max(maxX, q.x); maxY = Math.max(maxY, q.y); }
  return { minX, minY, maxX, maxY };
}

/**
 * 刷选、实体显示：区域里每一格（格心落在 CROSSING_SAMPLE_PX 的格点上）沿视线最前面的是哪张面 = CPU 上的选择缓冲区，只算区域盖到的那几格。
 * 交回 第 k 份 → 那一份 faces 里的下标（有的才有）。判法和 pickAt 拾面同一个（沿射线最近的三角形，两面都算），所以单击点得中的地方刷过去一定刷得到。
 * 给了屏幕索引 = 每一格只看那一格登记的三角形（加上投影靠不住的常驻表）；没给 = 全扫。
 * 代价（worst case）：格数 × 每格的三角形数；格数 ≈ 区域的面积（刷选一下 = 一条胶囊，半径 25 px 照视口折，挪得快时 ≈ 2r × 挪的距离）。没给索引时随全场的三角形数涨。
 */
function frontFacesIn(P: readonly LivePart[], index: ScreenIndex | null, pf: PointerFrame, vp: Viewport,
  box: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }, inArea: (p: { x: number; y: number }) => boolean): (Set<number> | undefined)[] {
  const out: (Set<number> | undefined)[] = [];
  if (!(Number.isFinite(box.minX) && Number.isFinite(box.minY) && Number.isFinite(box.maxX) && Number.isFinite(box.maxY))) return out;
  const S = CROSSING_SAMPLE_PX;
  // 格心 = (i + ½)·S：和区域在屏幕上的位置对齐到同一张格子，挪一点不会忽多忽少
  for (let gy = Math.ceil(box.minY / S - 0.5); (gy + 0.5) * S <= box.maxY; gy++) {
    for (let gx = Math.ceil(box.minX / S - 0.5); (gx + 0.5) * S <= box.maxX; gx++) {
      const q = { x: (gx + 0.5) * S, y: (gy + 0.5) * S };
      if (!inArea(q)) continue;
      const r = pf.ray(q.x, q.y, vp), o = r.origin, d = r.dir;
      const near = index ? index.prepare(q.x, q.y, 0) : null;
      let bt = Infinity, bk = -1, bf = -1;
      for (let k = 0; k < P.length; k++) {
        const lp = P[k], T = lp.shape.tris, C = T.corners, N = near ? near[k].near.tris : null;
        for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
          const t = N ? N[j] : j;
          const s = hitTri(o.x, o.y, o.z, d.x, d.y, d.z, lp.wp, C[3 * t], C[3 * t + 1], C[3 * t + 2]);
          if (s > 0 && s < bt) { bt = s; bk = lp.k; bf = T.face[t]; }
        }
      }
      if (bk >= 0) (out[bk] ??= new Set()).add(bf);
    }
  }
  return out;
}

/** 射线 o + s·d 和三个角（w 里第 a、b、c 个点，xyz）围的三角形交在哪：交到 = s（可以是负的），没交到 / 平行 = NaN。两面都算（Möller–Trumbore；同第三十四刀）。 */
function hitTri(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, w: Float64Array, a: number, b: number, c: number): number {
  const ax = w[3 * a], ay = w[3 * a + 1], az = w[3 * a + 2];
  const e1x = w[3 * b] - ax, e1y = w[3 * b + 1] - ay, e1z = w[3 * b + 2] - az, e2x = w[3 * c] - ax, e2y = w[3 * c + 1] - ay, e2z = w[3 * c + 2] - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-300) return NaN;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return NaN;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return NaN;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}
