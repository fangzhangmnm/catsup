import type { Vec3 } from "../contract/geometry.ts";
import type { MarkColors } from "../recipe/colors.ts";
import type { Look } from "../contract/look.ts";
/** 画在这一帧的哪一步（见文件头）。 */
export type AuxStage = 0 | 1;
/** 画在哪个分辨率（见文件头）。 */
export type AuxResolution = "main" | "native";
/** 深度模式（GL 概念）：visible = 被面挡住的不画、共面时线赢面（line-visibility.ts）；through = 不测、压在最上；hidden = 深度**大于**才画 = 只画被挡住的那段（隐线，T73）。 */
export type DepthMode = "visible" | "through" | "hidden";
/** 一组线段（世界坐标，a b 成对）；颜色 = 每顶点线性空间 rgb（null = 用 color 整组一色）；key 没变 = 后端不重建几何。 */
export interface OverlayLines {
    readonly kind: "lines";
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly colors: readonly number[] | null;
    /** 整组一色（colors = null 时）；每帧可变、不进 key。 */
    readonly color?: number;
    /** 线宽（CSS px；后端按设备像素比折算）；`"edge"` = 跟线稿粗细走（断口小垂线那种「鼓包」）。 */
    readonly widthPx: number | "edge";
    readonly depth: DepthMode;
    /** < 1 = 半透明。 */
    readonly alpha?: number;
    /** 叠放次序（大的后画）；默认 0。 */
    readonly layer?: number;
    /** 辅助几何缺省不写深度（不挡模型、后处理不把它当模型——像素描边不描它）；要写 = true（落点环、胶囊这类要挡住后面的）。 */
    readonly depthWrite?: boolean;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
    /** 不另建材质，用后端自己的边线材质（线宽跟线稿粗细走、SU 轮廓线 shader、X 光下换透视那份）；widthPx / depth 只是说明。 */
    readonly shared?: "edge";
}
/** 一组点（世界坐标）；sizePx = CSS px；shape 圆 / 方；pull = 往相机拉的系数（null = 不拉）；color null = 每点一色（colors，**sRGB 浮点**，点的 shader 直接出）。 */
export interface OverlayPoints {
    readonly kind: "points";
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly colors?: readonly number[] | null;
    readonly sizePx: number;
    readonly shape: "round" | "square";
    readonly pull: number | null;
    readonly color: number | null;
    readonly depth: "visible" | "through";
    readonly alpha?: number;
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
}
export type MarkerGeom = "sphere" | "sphereHalf" | "box" | "cone" | "ring" | "plane";
/** 一个实心标记：几何形状 + 位置 + 缩放 + 颜色 + 朝向（朝向的矩阵数学归后端：upTo = 让 +Y 指向 dir；basis = 按三根轴摆）。每帧可变。 */
export interface OverlayMarker {
    readonly kind: "marker";
    readonly id: string;
    readonly geom: MarkerGeom;
    readonly at: Vec3;
    readonly scale: number | Vec3;
    readonly color: number;
    readonly orient?: {
        readonly kind: "upTo";
        readonly dir: Vec3;
    } | {
        readonly kind: "basis";
        readonly x: Vec3;
        readonly y: Vec3;
        readonly z: Vec3;
    };
    readonly depth: "visible" | "through";
    readonly depthWrite?: boolean;
    readonly alpha?: number;
    readonly doubleSide?: boolean;
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
}
/** 一组三角（世界坐标，每 3 个点一个）；key 没变不重建。 */
export interface OverlayTris {
    readonly kind: "tris";
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly color: number;
    readonly alpha?: number;
    readonly doubleSide?: boolean;
    readonly depth: "visible" | "through";
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
}
export type OverlayItem = OverlayLines | OverlayPoints | OverlayMarker | OverlayTris;
/** 引擎给提交方的量尺：都按当前视图（XR = HMD 位置 + 角尺寸；桌面 = 相机深度 / 正交半高）。 */
export interface OverlayCtx {
    /** 这一点处一个 CSS 像素多长（世界米）。 */
    worldPerPx(p: Vec3): number;
    /** 屏幕上的一点（画布本地 CSS 像素，左上角是原点，y 朝下）在世界里的位置：落在过视野中心 target、正对相机的那张平面上（那一处的精度和模型一样）。
     *  屏幕坐标的辅助几何（框选的圈）用它换成世界里的线，压在最上画。这个视图没有屏幕（XR）= null。 */
    atScreen(xPx: number, yPx: number): Vec3 | null;
    /** 无限长直线能画多远（过 p、方向 dir）：从离视野中心最近的那点往两边各「视野范围 + 到中心的距离」。 */
    infLine(p: Vec3, dir: Vec3): readonly [Vec3, Vec3];
    /** 无限长线的缓存键（视野范围按对数分档、中心按范围量化）。 */
    reachKey(): string;
    readonly target: Vec3;
    readonly forward: Vec3;
    readonly right: Vec3;
    readonly up: Vec3;
    /** 边线宽（设备像素）和设备像素比（断口小垂线的半长跟边线宽走）。 */
    readonly lineWeightPx: number;
    readonly dpr: number;
    /** 这一帧的画风（七条轴的值；提交方的画风翻译照它算；XR / 缩略图 = 引擎自己的那一份）。 */
    readonly look: Look;
    /** 这一帧的画风的缓存键（换了一份不一样的画风就变）：颜色可能跟着画风变的辅助几何把它拼进自己的键。 */
    readonly lookKey: string;
    /** 主分辨率的一格有几个 CSS 像素（下采样的屏 = 放大倍数；不下采样 = 1 / 设备像素比）：要按「主分辨率的格」定大小的东西（字）用它。 */
    readonly pixelCss: number;
    /** 这一帧的状态色（sRGB；引擎按 视口设置 > 画风 > 全局默认 算好）：选中 / 将删 / 检查。面 / 边的标记材质用的是同一组——辅助几何的点、参考线跟它对得上。 */
    readonly status: {
        readonly selected: number;
        readonly scrub: number;
        readonly warn: number;
    };
    /** 这一帧选中的那一套标记色（sRGB；画风写明、视图「选中色」整组换过）。点的样子（look/points.ts）从这里取色。 */
    readonly marks: MarkColors;
}
/** 0xRRGGBB → 线性空间 rgb（= three Color.setHex 在默认色彩管理下的值；公式和 three ColorManagement.SRGBToLinear 逐字一样，结果位级相同）。 */
export declare function hexToLinear(hex: number): [number, number, number];
