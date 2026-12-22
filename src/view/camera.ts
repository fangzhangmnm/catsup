// camera.ts —— 轨道相机：纯数学、零 three 依赖（用户拍板：3D 库模块解耦慢慢攒，相机独立）。
// 世界约定：z 向上（SU 蓝轴）。渲染适配器（render3.ts）从这里读参数去配 three 的相机；
// 拾取/求解（pick.ts / solver.ts）用这里的 angularPx / ray / viewDir（PointerFrame 接口，A2 2026-09-07 改名射线语义）——完全不经过 three。
//
// 投影两制（2026-09-06 user「做 perspective camera 吧」，edited by Claude Fable 5.1）：
//   - ortho：老样子，halfH = 正交半高（世界单位）。测试/探针全部默认此制，数值一字不改。
//   - persp：halfH 语义不变 = **target 深度处**的视野半高；眼距 = halfH / tan(fov/2)。
//     zoom 仍是「改 halfH」（等价于 dolly），pan 的 px→世界换算在 target 深度处与正交完全一致。
//   对齐引擎的模型投影无关（snap-model §7 预留）：屏距 ε 走 angularPx，射线走 ray，
//   遮挡走 viewDir(p)（正交=常向量，透视=p→眼）。
//   **height + aspect 老 GL 约定**（user 2026-09-06）：相机只由「竖直量 + 视口宽高比」定义——透视=fovY（gluPerspective 的 fovy），
//   正交=halfH；横向永远 = 竖直量 × aspect。吸附 ε 的单位因此是手感像素（正常的屏高的 1/800），≡ fovY 的角度分数。

import { type Pt3, type Xform, add3, applyDir, applyPt, cross3, dot3, normalize3, pointInRing, scale3, sub3 } from "../utilities/exact-math/vec3.ts";

import type { PointerFrame, Ray, ScreenPt, Viewport } from "../systems/pointer-frame/index.ts";
import { atan2, cos, hypot, sin, tan } from "../utilities/exact-math/index.ts";
export type { Viewport } from "../systems/pointer-frame/index.ts";
export type Projection = "ortho" | "persp";

const WORLD_UP: Pt3 = { x: 0, y: 0, z: 1 };
const EYE_DIST_ORTHO = 5000; // 正交下 eye 距离只影响 near/far 布置
const NEAR_MIN = 0.5;        // 透视：眼前的点投影退化，near 之内一律钳到 near（不产生 NaN）；第一人称改小（cam.nearMin）
/** 默认视野半高（米）：人体尺度——target 深度处看到约 8 m 高的世界（SU 开场那个人影的量级）。
 *  2026-09-07 VR 首轮反馈（user：「尺寸错了，进 vr 之后一格有可能 10 米甚至更大」）：此前 220 m 半高 + 50 m 网格是 lab 时代的
 *  无单位遗产，PC 上看着正常只因为相机站得远；VR 1:1 才露馅。内部单位米（A10 纪律），PC/VR 同一份网格 1 m。edited by Claude Fable 5.1 */
export const DEFAULT_HALF_H = 4;
/** zoom 下限（米）：SU 也常拿来做小零件 CAD（user 2026-09-07「下限还可以更小，很多人用 sketchup 做 cad 的」）。 */
export const HALF_H_MIN = 1e-3;
export const HALF_H_MAX = 1e5;

/** 屏露出正常屏高的几成（裁下来的一条 < 1；src/minccino/screen-layout.ts）。 */
const shown = (vp: Viewport): number => vp.h / (vp.full ?? vp.h);

export class OrbitCamera implements PointerFrame {
  target: Pt3 = { x: 0, y: 0, z: 0 };
  yaw = -Math.PI / 4;          // 绕 z
  pitch = Math.PI / 6;         // 从地平线抬头
  halfH = DEFAULT_HALF_H;      // 视野半高（米，target 深度处）——zoom 就是改它
  projection: Projection = "ortho";
  fovY = (50 * Math.PI) / 180; // 透视竖直视场角（SU 默认 35° 偏窄；50° 更像 Blender 默认镜头）
  nearMin = NEAR_MIN;          // 眼前钳位深度（步行模式 0.05：贴墙的吸附目标也要投得准）

  /** 拍一份快照：之后这台相机再转再挪，快照不变（target 每次换的是整个对象，不原地改）。一下指针带着的相机就是它（输入模块施工单第 31 刀）。 */
  snapshot(): OrbitCamera { return Object.assign(new OrbitCamera(), this); }

  /** target→eye 方向（单位）。 */
  eyeDir(): Pt3 {
    const cp = cos(this.pitch);
    return { x: cp * cos(this.yaw), y: cp * sin(this.yaw), z: sin(this.pitch) };
  }
  /** 眼到 target 的距离（透视=由 halfH 与 fov 推出；正交=常数）。 */
  eyeDist(): number {
    return this.projection === "persp" ? this.halfH / tan(this.fovY / 2) : EYE_DIST_ORTHO;
  }
  eye(): Pt3 { return add3(this.target, scale3(this.eyeDir(), this.eyeDist())); }
  forward(): Pt3 { return scale3(this.eyeDir(), -1); }
  right(): Pt3 { return normalize3(cross3(this.forward(), WORLD_UP)); }
  up(): Pt3 { return cross3(this.right(), this.forward()); }

  /** 从 p 望向眼睛的单位方向（遮挡判定用；正交=eyeDir 常向量）。PointerFrame.viewDir。 */
  viewDir(p: Pt3): Pt3 {
    if (this.projection !== "persp") return this.eyeDir();
    return normalize3(sub3(this.eye(), p));
  }
  /** 从 p 沿 viewDir(p) 到眼睛多远（透视 = |眼睛 − p|；正交 = Infinity：眼睛在无穷远，背后没有「过了眼睛」这回事）。PointerFrame.viewDistance（大刀第三十六刀，Claude Opus 5.5 2026-11-26）。 */
  viewDistance(p: Pt3): number {
    if (this.projection !== "persp") return Infinity;
    const e = this.eye();
    return hypot(e.x - p.x, e.y - p.y, e.z - p.z);
  }

  orbit(dxPx: number, dyPx: number): void {
    this.yaw -= dxPx * 0.008;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + dyPx * 0.008));
  }
  pan(dxPx: number, dyPx: number, vp: Viewport): void {
    const perPx = (2 * this.halfH) / (vp.full ?? vp.h);
    this.target = add3(this.target, add3(scale3(this.right(), -dxPx * perPx), scale3(this.up(), dyPx * perPx)));
  }
  zoomBy(f: number): void {
    this.halfH = Math.max(HALF_H_MIN, Math.min(HALF_H_MAX, this.halfH * f));
  }
  /** 透视的眼前钳位深度：nearMin 与眼距 5% 取小——贴近小零件时 near 跟着缩，投影/拾取不退化，渲染 near 也用它。 */
  nearClamp(): number { return Math.min(this.nearMin, this.eyeDist() * 0.05); }
  /** 朝光标缩放：target 深度平面上光标下的世界点保持钉在光标下（两制同式）。 */
  zoomAt(f: number, sx: number, sy: number, vp: Viewport): void {
    const wx = ((sx / vp.w) * 2 - 1) * this.halfW(vp);
    const wy = (1 - (sy / vp.h) * 2) * this.halfH * shown(vp);
    const P = add3(add3(this.target, scale3(this.right(), wx)), scale3(this.up(), wy));
    const before = this.halfH;
    this.zoomBy(f);
    const k = this.halfH / before;
    this.target = add3(P, scale3(sub3(this.target, P), k));
  }

  halfW(vp: Viewport): number { return (this.halfH * vp.w) / (vp.full ?? vp.h); }

  /** PointerFrame.project：屏幕索引用（= angularPx）。 */
  project(p: Pt3, vp: Viewport): { x: number; y: number } | null { return this.angularPx(p, vp); }
  /** PointerFrame.projectRing：一圈点裁到近界再投（透视才裁；正交逐点投）。 */
  projectRing(ring: readonly Pt3[], vp: Viewport): ScreenPt[] {
    if (this.projection !== "persp") return ring.map((p) => this.angularPx(p, vp));
    const eye = this.eye(), forward = this.forward(), near = this.nearClamp();
    const depth = (p: Pt3): number => dot3(sub3(p, eye), forward) - near;
    const out: ScreenPt[] = [];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i], da = depth(a), db = depth(b);
      if ((da >= 0) !== (db >= 0)) out.push(this.angularPx(add3(a, scale3(sub3(b, a), da / (da - db))), vp));
      if (db >= 0) out.push(this.angularPx(b, vp));
    }
    return out;
  }

  /** 世界 → 屏幕上的点（手感像素）：project、projectRing 和本类几个度量共用的内部算术；契约里的口是 project 和 projectRing，不是它。
   *  透视：眼前 near 之内的点按 near 深度投影（有限值，不 NaN）。 */
  angularPx(p: Pt3, vp: Viewport): ScreenPt {
    if (this.projection === "persp") {
      const rel = sub3(p, this.eye());
      const z = Math.max(dot3(rel, this.forward()), this.nearClamp());
      const t = tan(this.fovY / 2) * shown(vp);
      const sx = dot3(rel, this.right()) / (z * t * (vp.w / vp.h));
      const sy = dot3(rel, this.up()) / (z * t);
      return { x: (sx * 0.5 + 0.5) * vp.w, y: (0.5 - sy * 0.5) * vp.h };
    }
    const rel = sub3(p, this.target);
    const sx = dot3(rel, this.right()) / this.halfW(vp);
    const sy = dot3(rel, this.up()) / (this.halfH * shown(vp));
    return { x: (sx * 0.5 + 0.5) * vp.w, y: (0.5 - sy * 0.5) * vp.h };
  }

  // ---- PointerFrame 度量（A17 sunset 2026-09-08）：桌面度量 = CSS px，算术与旧 solver/pick 内联版逐字相同（golden 零变化） ----
  distTo(x: number, y: number, p: Pt3, vp: Viewport): number {
    const s = this.angularPx(p, vp);
    return hypot(s.x - x, s.y - y);
  }
  /**
   * 光标到线段 [a,b]（infinite = 过 a、b 的无限直线）的屏距 + 最近点在**原线段上的参数** t（0 = a、1 = b）。
   * 透视下精确（2026-10-26，user「还有哪些不精确的算法也一起查一下」「不应该写死特征长度」）：
   *   ① 线段先按近平面裁掉相机背后的那截（以前背后的点按近平面深度硬投，屏上方向是错的）；整段在背后 = 无穷远；
   *   ② 无限直线任取它在眼前的两点（深度 = 眼距、两倍眼距——随相机走，不写死长度）：屏上那条线和取哪两点无关，精确；
   *   ③ 屏上参数 → 线段参数做透视校正（屏上线性变化的是 1/深度）——以前直接把屏上参数当线段参数，拾取的遮挡判在偏了的点上。
   */
  distToSeg(x: number, y: number, a0: Pt3, b0: Pt3, vp: Viewport, infinite = false): { d: number; t: number } {
    let a = a0, b = b0, tA = 0, tB = 1;   // 裁剪 / 取点之后两端在原线段上的参数
    const persp = this.projection === "persp";
    const lerp = (t: number): Pt3 => add3(a0, scale3(sub3(b0, a0), t));
    if (persp) {
      const e = this.eye(), f = this.forward(), n = this.nearClamp();
      const za = dot3(sub3(a0, e), f), zb = dot3(sub3(b0, e), f), dz = zb - za;
      if (infinite) {
        if (Math.abs(dz) <= 1e-12 * (Math.abs(za) + Math.abs(zb))) { if (za <= n) return { d: Infinity, t: 0 }; }   // 平行于成像面：整条同一深度
        else { const D = Math.max(this.eyeDist(), 2 * n); tA = (D - za) / dz; tB = (2 * D - za) / dz; a = lerp(tA); b = lerp(tB); }
      } else {
        if (za <= n && zb <= n) return { d: Infinity, t: 0 };
        if (za < n) tA = (n - za) / dz; else if (zb < n) tB = (n - za) / dz;
        if (tA !== 0) a = lerp(tA);
        if (tB !== 1) b = lerp(tB);
      }
    }
    const p1 = this.angularPx(a, vp), p2 = this.angularPx(b, vp);
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return { d: hypot(x - p1.x, y - p1.y), t: tA };
    let s = ((x - p1.x) * dx + (y - p1.y) * dy) / l2;
    const d = infinite ? Math.abs((x - p1.x) * dy - (y - p1.y) * dx) / Math.sqrt(l2) : hypot(x - (p1.x + (s = Math.max(0, Math.min(1, s))) * dx), y - (p1.y + s * dy));
    let u = s;
    if (persp) {   // 屏上参数 s → 3D 参数：1/z 在屏上线性 ⇒ u = s·zA / ((1−s)·zB + s·zA)
      const e = this.eye(), f = this.forward(), zA = dot3(sub3(a, e), f), zB = dot3(sub3(b, e), f), den = (1 - s) * zB + s * zA;
      if (Math.abs(den) > 1e-300) u = (s * zA) / den;
    }
    return { d, t: tA + u * (tB - tA) };
  }
  distBetween(p: Pt3, q: Pt3, vp: Viewport): number {
    const a = this.angularPx(p, vp), b = this.angularPx(q, vp);
    return hypot(a.x - b.x, a.y - b.y);
  }
  distToRing(x: number, y: number, ring: readonly Pt3[], vp: Viewport): number {
    const poly = ring.map((q) => this.angularPx(q, vp));
    if (pointInRing({ x, y }, poly)) return 0;
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const abx = b.x - a.x, aby = b.y - a.y;
      const l2 = abx * abx + aby * aby;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / l2)) : 0;
      d = Math.min(d, hypot(x - (a.x + t * abx), y - (a.y + t * aby)));
    }
    return d;
  }
  dirCos(x: number, y: number, anchor: Pt3, dirs: readonly Pt3[], vp: Viewport): (number | null)[] {
    const a2 = this.angularPx(anchor, vp);
    const dx = x - a2.x, dy = y - a2.y;
    const len = hypot(dx, dy);
    if (len < 1e-6) return dirs.map(() => null);
    return dirs.map((dir) => {
      const q = this.angularPx(add3(anchor, scale3(dir, 0.01)), vp);
      const ax = q.x - a2.x, ay = q.y - a2.y;
      const al = hypot(ax, ay);
      if (al < 1e-9) return null;
      return Math.abs(dx * ax + dy * ay) / (len * al);
    });
  }

  /** 屏幕 px → 世界拾取射线（PointerFrame.ray；正交：方向恒为 forward；透视：过眼点的发散射线）。 */
  ray(x: number, y: number, vp: Viewport): Ray {
    if (this.projection === "persp") {
      const t = tan(this.fovY / 2) * shown(vp);
      const nx = ((x / vp.w) * 2 - 1) * t * (vp.w / vp.h);
      const ny = (1 - (y / vp.h) * 2) * t;
      const dir = normalize3(add3(add3(this.forward(), scale3(this.right(), nx)), scale3(this.up(), ny)));
      return { origin: this.eye(), dir };
    }
    const wx = ((x / vp.w) * 2 - 1) * this.halfW(vp);
    const wy = (1 - (y / vp.h) * 2) * this.halfH * shown(vp);
    const origin = add3(add3(this.eye(), scale3(this.right(), wx)), scale3(this.up(), wy));
    return { origin, dir: this.forward() };
  }

  /** 模型整个经刚体 M 换了坐标（根换原点）：视角跟着换，屏幕上的模型不动（user 10-30「模型在视口上的位置不动，视角平移，对齐组件的行为」）。
   *  跟位置 + 绕竖轴的转；相机永远 Z 朝上，M 把 Z 歪了的那部分跟不了。 */
  follow(M: Xform): void {
    this.target = applyPt(M, this.target);
    const x = applyDir(M, { x: 1, y: 0, z: 0 }), z = applyDir(M, { x: 0, y: 0, z: 1 });
    if (Math.abs(z.z - 1) < 1e-6) this.yaw += atan2(x.y, x.x);
  }
  /** 视图预置（SU 视图菜单同款；yaw 以 +X 为 0、逆时针；pitch 正=俯视）。 */
  setView(name: "iso" | "top" | "bottom" | "front" | "right" | "back" | "left"): void {
    switch (name) {
      case "iso": this.yaw = -Math.PI / 4; this.pitch = 0.61; break;
      case "top": this.yaw = -Math.PI / 2; this.pitch = 1.55; break;
      case "bottom": this.yaw = -Math.PI / 2; this.pitch = -1.55; break;   // 底视（gizmo 的 −Z 球）
      case "front": this.yaw = -Math.PI / 2; this.pitch = 0; break;   // 从 -Y（南）看向 +Y
      case "back": this.yaw = Math.PI / 2; this.pitch = 0; break;
      case "right": this.yaw = 0; this.pitch = 0; break;             // 从 +X 看
      case "left": this.yaw = Math.PI; this.pitch = 0; break;
    }
  }

  /** 缩放到包住一组点（空集=回原点默认尺度）。 */
  fitPoints(pts: readonly Pt3[], vp: Viewport, fallbackHalfH = DEFAULT_HALF_H): void {
    if (!pts.length) { this.target = { x: 0, y: 0, z: 0 }; this.halfH = fallbackHalfH; return; }
    let cx = 0, cy = 0, cz = 0;
    for (const p of pts) { cx += p.x; cy += p.y; cz += p.z; }
    this.target = { x: cx / pts.length, y: cy / pts.length, z: cz / pts.length };
    const r = this.right(), u = this.up(), toEye = this.eyeDir();
    const aspect = vp.w / vp.h, margin = 1.25;
    // 透视：离相机近的点投影更大——点 p 落在画面里要 halfH ≥ margin·横向 + tan(fov/2)·(p 朝相机那边的深度)（2026-10-26：以前按正交算，
    // 近处的角会跑出画面；导入的空节点标记离模型远时正好撞上）。正交没有第二项。
    const t = this.projection === "persp" ? tan(this.fovY / 2) : 0;
    let need = 0;
    for (const p of pts) {
      const rel = sub3(p, this.target);
      need = Math.max(need, Math.max(Math.abs(dot3(rel, u)), Math.abs(dot3(rel, r)) / aspect) / shown(vp) * margin + t * dot3(rel, toEye));
    }
    this.halfH = Math.max(HALF_H_MIN, Math.min(HALF_H_MAX, need));
  }
}


// 大刀第四十刀（统筹 11-26 定）：worldPerPx 从老的 src/editor/plane-gizmo.ts 原样拷来（拉出拖多远 = 多大），老文件一个字不动，老程序清掉时删老的那一份。edited 2026-11-26 by Claude Opus 5.5（Catsup小弟）
/**
 * 世界长度 / 屏幕 px（在 p 处）：沿垂直于视线的方向投两点量。投不出来 → null。变换 gizmo / 空组件标记共用（2026-10-26）。
 * 量尺方向不由调用方给（2026-10-28 user「硬表面的镜像的gizmos大小不应该随着视口乱动」：以前镜像面把手沿面内的轴量，
 * 那根轴斜着朝镜头时投影变短 → 算出来的把手巨大、转一下视角就忽大忽小；变换 gizmo 10-26 修过同一个坑，这回收进函数里）。
 */
export function worldPerPx(pf: PointerFrame, vp: Viewport, p: Pt3): number | null {
  if (!pf.project) return null;
  const w = pf.viewDir(p), u = normalize3(cross3(w, Math.abs(w.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }));
  const a = pf.project(p, vp), b = pf.project(add3(p, u), vp);
  if (!a || !b) return null;
  const d = hypot(a.x - b.x, a.y - b.y);
  return d > 1e-9 ? 1 / d : null;
}

