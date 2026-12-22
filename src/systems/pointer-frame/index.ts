// pointer-frame.ts —— 指针帧：对齐引擎 / 拾取唯一认识的「指针」形状（A2 分层重构①，2026-09-07 落地；
// **A17 虚拟屏 sunset 2026-09-08：从「坐标图」改成「度量」，edited by Claude Fable 5.1**）。
// created 2026-09-07 by Claude Fable 5.1
//
// 求解器的核心是 **射线 + 距离度量**。它不再看任何屏幕坐标：只问「光标到这个点/这条线段/这个环有多远」「锚点处光标方向与某世界方向
// 的图向夹角」。**单位显式声明**（user 2026-09-08：「可怕的是 implicit unit…不能 implicit 依赖，而不是 explicit defined」）：
//   桌面（OrbitCamera）的度量单位 = **fovY 的 1/800**（视口高度分数 ≡ 竖直视场角分数；user 拍板用 fov 度而不是 css px，大屏 css px 会很大），
//   数值上等于 800 px 高视口里的 px；VR（XRPointerFrame）的度量单位 = **度**（手柄射线周围的球面角距）。
// 两个帧是**同一个基契约的两个实现**（不是 VR 继承桌面）：VR 的容差常量集独立，不被 PC 手感参数劫持。
// **没有虚拟屏**——VR 输入只有 (origin, dir)。user 2026-09-08：「需要投影平面的时候 explicit，no 静默。如果你只能看见 pointer，
// 那么你就只有 origin 和 dir」「每一个有物理意义的参数应该都是从物理意义定义的」。
// 每个帧带自己的容差集（eps）：桌面 = 手感像素常量（直接用、不乘比例）、VR 度常量（xr-pointer-frame.ts EPS_VR_DEG）——两套各自可调、互不牵动。
//
// 契约（solver / pick / editor 只用这些）：
//   ray(x, y, vp)                 过光标的射线（VR：永远是手柄射线，(x, y) 只是光标坐标的名义载体）。
//   distTo(x, y, p, vp)           光标到世界点 p 的度量距离。
//   distToSeg(x, y, a, b, vp, ∞)  光标到线段 [a,b]（∞=无限直线）的度量距离 + 最近参数 t∈[0,1]。
//   distBetween(p, q, vp)         两世界点在度量上的距离（单位法向的「每米多少度量」换算用）。
//   distToRing(x, y, ring, vp)    光标到闭合环的距离：环内 = 0，否则到最近边（近擦膜）。
//   dirCos(x, y, anchor, dirs, vp) 锚点处「光标方向」与各世界方向的图向 |cos|（宽锥三轴）；退化 → null。
//   viewDir(p)                    从 p 望向射线原点的单位方向（遮挡判定；可见性从拿枪的手判）。
//   viewDistance(p)               从 p 沿 viewDir(p) 到射线原点（眼睛 / 手）多远，米；正交 = Infinity（眼睛在无穷远）。遮挡只算这一段里的面。
//                                 （大刀第三十六刀加，Claude Opus 5.5 2026-11-26：老的遮挡只有下限、没有到眼睛为止的上限，相机背后的面也算挡住；统筹定 A。）
//   forward()                     指针前向（平面挑选的「面向度」；VR = 头向）。
//   eps?(vp)                      本帧容差集；缺省 = 桌面 px。
//   project?(p, vp)、projectRing?(ring, vp)  投到屏幕，只有有屏幕的帧才有；说明写在下面的接口上。

import type { Pt3 } from "../../utilities/exact-math/vec3.ts";

/** 屏的视口。桌面的单位 = 手感像素（正常的屏高 = 800；src/minccino/screen-layout.ts），不是窗口的 CSS 像素。
 *  full = 屏是从一块正常的屏上裁下来的一条时，没裁之前有多高（相机的竖直视场角、半高说的是它）；不写 = 没裁，和 h 一样。 */
export interface Viewport { w: number; h: number; full?: number; cells?: ScreenCells; }
/** 屏上的格（src/minccino/screen-layout.ts 算的；定义 = ai-docs/20261216-render-correctness-and-precision.md「三样东西」和第六节）。进、出都是手感像素；不写（VR、没有屏的测试）= 不取格、哪里都算屏里。
 *  一个问法：屏上一点 → 指着的格，或者没有（null = 屏外。位置定义在整个平面上，格只在屏里面）。
 *  谁能叫（守卫 test/screen-viewport-guard.test.ts）：拾取基座 ./aim.ts 和 src/user-space/tools/paint/brush.ts；别处用 aim.ts 的 aimAt、onScreen、pointedSample。 */
export interface ScreenCell {
  /** 鼠标位置的子像素的正中：问几何是谁（点选、吸附、把手、落点）照它。 */
  readonly pointerSubpixelCenter: { x: number; y: number };
  /** 它所在的渲染像素的正中：那一格显示的就是正中那一点，问显示的是什么（画、取 texel）照它。 */
  readonly renderPixelCenter: { x: number; y: number };
}
export interface ScreenCells { cellAt(x: number, y: number): ScreenCell | null }
/** 页面 ↔ 屏。换算只有两处：进来 = 输入设备（src/user-space/input-devices），出去 = 交互内核交给二维界面的那几个位置。二维界面只用窗口的 CSS 像素，3D 只用手感像素。
 *  画布上的点 = CSS 像素、画布左上角起；屏上的点 = 手感像素、屏的左上角起。 */
export interface ScreenPlacement {
  toScreen(x: number, y: number): { x: number; y: number };
  toCanvas(x: number, y: number): { x: number; y: number };
  /** 一个手感像素有多少个 CSS 像素。 */
  cssPerFeelPixel(): number;
  /** 屏在页面上挪了或者换了大小，这个数就变。 */
  rev(): number;
}
export interface Ray { origin: Pt3; dir: Pt3; }
export interface ScreenPt { x: number; y: number; }

/** 容差集（本帧自己的量纲）：point/edge/line/combo = 求解器候选 ε；hit = 实体拾取；snap = 取点基准；planeNear = 近擦膜；tap/drag = 手势判定。 */
export interface EpsSet {
  point: number; edge: number; line: number; combo: number;
  hit: number; snap: number; planeNear: number; tap: number; drag: number;
}

/** 贴在面上：从一点沿视线往眼睛（viewDir）量，这么近（米）之内碰到的面不算挡住它。拾取和对齐的遮挡都用这一个。
 *  不是共面容差：那个量的是点到平面的垂直距离。登记 = ai-docs/20261216-render-correctness-and-precision.md 第五节第 17 行。
 *  BRep 第 25 刀（2026-12-21 Claude Code）：原来拾取的 SURFACE、对齐的 SURFACE_OFFSET 各写一份，合成这一处，数没改。 */
export const SURFACE_OFFSET = 1e-5;

export interface PointerFrame {
  ray(x: number, y: number, vp: Viewport): Ray;
  distTo(x: number, y: number, p: Pt3, vp: Viewport): number;
  distToSeg(x: number, y: number, a: Pt3, b: Pt3, vp: Viewport, infinite?: boolean): { d: number; t: number };
  distBetween(p: Pt3, q: Pt3, vp: Viewport): number;
  distToRing(x: number, y: number, ring: readonly Pt3[], vp: Viewport): number;
  dirCos(x: number, y: number, anchor: Pt3, dirs: readonly Pt3[], vp: Viewport): (number | null)[];
  viewDir(p: Pt3): Pt3;
  /** 从 p 沿 viewDir(p) 到射线原点（眼睛 / 手）的距离，米；正交 = Infinity。遮挡判定只算 p 和它之间的面。 */
  viewDistance(p: Pt3): number;
  forward(): Pt3;
  eps?(vp: Viewport): EpsSet;
  /** 一圈世界里的点裁到投影的近界、投到屏幕，交回屏幕上的一圈（手感像素；整圈都在近界后面 = 空的）。相机的实现 = src/view/camera.ts。
   *  谁在用：硬表面框选和套索的「碰到就选」（src/systems/pick/index.ts）、对齐量光标到硬表面的面多远（src/systems/snap/align/faces.ts）。
   *  可以省：没有屏幕的帧（VR）没有「屏幕上的一圈」可交，同 project。没有它的时候：
   *    框选和套索 = 三个角逐个用 project 投，有一个角投不上或者靠不住，这个三角形就不算碰到（连 project 也没有 = 什么都框不到）；
   *    对齐 = 用本帧自己的度量 distToRing，不裁近界。 */
  projectRing?(ring: readonly Pt3[], vp: Viewport): readonly ScreenPt[];
  /** 世界点 → 屏幕点（有则可建屏幕索引 screen-index.ts；XR 帧没有）。 */
  project?(p: Pt3, vp: Viewport): { x: number; y: number } | null;
}
