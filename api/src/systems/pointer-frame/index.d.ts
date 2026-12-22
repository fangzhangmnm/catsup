import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
/** 屏的视口。桌面的单位 = 手感像素（正常的屏高 = 800；src/minccino/screen-layout.ts），不是窗口的 CSS 像素。
 *  full = 屏是从一块正常的屏上裁下来的一条时，没裁之前有多高（相机的竖直视场角、半高说的是它）；不写 = 没裁，和 h 一样。 */
export interface Viewport {
    w: number;
    h: number;
    full?: number;
    cells?: ScreenCells;
}
/** 屏上的格（src/minccino/screen-layout.ts 算的；定义 = ai-docs/20261216-render-correctness-and-precision.md「三样东西」和第六节）。进、出都是手感像素；不写（VR、没有屏的测试）= 不取格、哪里都算屏里。
 *  一个问法：屏上一点 → 指着的格，或者没有（null = 屏外。位置定义在整个平面上，格只在屏里面）。
 *  谁能叫（守卫 test/screen-viewport-guard.test.ts）：拾取基座 ./aim.ts 和 src/user-space/tools/paint/brush.ts；别处用 aim.ts 的 aimAt、onScreen、pointedSample。 */
export interface ScreenCell {
    /** 鼠标位置的子像素的正中：问几何是谁（点选、吸附、把手、落点）照它。 */
    readonly pointerSubpixelCenter: {
        x: number;
        y: number;
    };
    /** 它所在的渲染像素的正中：那一格显示的就是正中那一点，问显示的是什么（画、取 texel）照它。 */
    readonly renderPixelCenter: {
        x: number;
        y: number;
    };
}
export interface ScreenCells {
    cellAt(x: number, y: number): ScreenCell | null;
}
/** 页面 ↔ 屏。换算只有两处：进来 = 输入设备（src/user-space/input-devices），出去 = 交互内核交给二维界面的那几个位置。二维界面只用窗口的 CSS 像素，3D 只用手感像素。
 *  画布上的点 = CSS 像素、画布左上角起；屏上的点 = 手感像素、屏的左上角起。 */
export interface ScreenPlacement {
    toScreen(x: number, y: number): {
        x: number;
        y: number;
    };
    toCanvas(x: number, y: number): {
        x: number;
        y: number;
    };
    /** 一个手感像素有多少个 CSS 像素。 */
    cssPerFeelPixel(): number;
    /** 屏在页面上挪了或者换了大小，这个数就变。 */
    rev(): number;
}
export interface Ray {
    origin: Pt3;
    dir: Pt3;
}
export interface ScreenPt {
    x: number;
    y: number;
}
/** 容差集（本帧自己的量纲）：point/edge/line/combo = 求解器候选 ε；hit = 实体拾取；snap = 取点基准；planeNear = 近擦膜；tap/drag = 手势判定。 */
export interface EpsSet {
    point: number;
    edge: number;
    line: number;
    combo: number;
    hit: number;
    snap: number;
    planeNear: number;
    tap: number;
    drag: number;
}
/** 贴在面上：从一点沿视线往眼睛（viewDir）量，这么近（米）之内碰到的面不算挡住它。拾取和对齐的遮挡都用这一个。
 *  不是共面容差：那个量的是点到平面的垂直距离。登记 = ai-docs/20261216-render-correctness-and-precision.md 第五节第 17 行。
 *  BRep 第 25 刀（2026-12-21 Claude Code）：原来拾取的 SURFACE、对齐的 SURFACE_OFFSET 各写一份，合成这一处，数没改。 */
export declare const SURFACE_OFFSET = 0.00001;
export interface PointerFrame {
    ray(x: number, y: number, vp: Viewport): Ray;
    distTo(x: number, y: number, p: Pt3, vp: Viewport): number;
    distToSeg(x: number, y: number, a: Pt3, b: Pt3, vp: Viewport, infinite?: boolean): {
        d: number;
        t: number;
    };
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
    project?(p: Pt3, vp: Viewport): {
        x: number;
        y: number;
    } | null;
}
