import type { Vec3 } from "../contract/geometry.ts";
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
    readonly rim?: boolean;
    /** 不另建材质，用后端自己的边线材质（线宽跟线稿粗细走、SU 轮廓线 shader、X 光下换透视那份）；widthPx / depth 只是说明。 */
    readonly shared?: "edge";
}
/** 一组点（世界坐标）；sizePx = 手感像素；shape 圆 / 方；pull = 往相机拉的系数（null = 不拉）；color null = 每点一色（colors，**sRGB 浮点**，点的 shader 直接出）。 */
export interface OverlayPoints {
    readonly kind: "points";
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly colors?: readonly number[] | null;
    readonly sizePx: number;
    /** hollow = 方的、中间三分之一是相反的那一端的颜色（见文件头的 rim）。 */
    readonly shape: "round" | "square" | "hollow";
    readonly pull: number | null;
    readonly color: number | null;
    readonly depth: "visible" | "through";
    readonly alpha?: number;
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
    readonly rim?: boolean;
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
    readonly rim?: boolean;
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
    readonly rim?: boolean;
}
/** 内容里的一份摆放：哪一份几何（pool）的哪一个摆放（id = 位置表 ids 里的那一个）。只算这个摆放自己的几何，不算它的孩子。指着不在的 = 当没有。 */
export interface PlacementRef {
    readonly pool: string;
    readonly id: number;
}
/** 照一份摆放的边画一遍。 */
export interface OverlayPlacementEdges {
    readonly kind: "placement_edges";
    readonly id: string;
    readonly placement: PlacementRef;
    /** 哪些边：all = 全部（软边和内容的线同一条规矩：转成外轮廓时才画）；smooth = 只画软边（每条都画）；
     *  content = 这一帧内容自己的线画出来的那些，原样盖一遍（一样粗、画哪些边一样；内容的线这一帧不画 = 这一项也不画）。 */
    readonly edges: "all" | "smooth" | "content";
    /** 只画哪几行（边那张表的行号；edges = all 时）。点了名的每条都画（软边也画、也不看是不是外轮廓），一律照外轮廓那么粗。指着不在的行 = 当没有。 */
    readonly rows?: ArrayLike<number>;
    /** 只画这几张面（面那张表的行号）围着的边；和 rows 一起给 = 两样都画。几何说不出面由哪几条边围成（没给 faceEdges）= 当没有。 */
    readonly aroundFaces?: ArrayLike<number>;
    /** 整组一色（sRGB）。 */
    readonly color: number;
    /** 线宽（CSS px）；"edge" = 走内容的线那一路：线稿粗细是多少就多粗，线稿是 1 像素线它也是 1 像素线，轮廓加粗、颜色的写法都和内容的线一样
     *  （所以走小图的画风里，它和内容的线一样比给的颜色暗——内容的线那一路的老毛病，账在绘制工单第 87 刀）。 */
    readonly widthPx: number | "edge";
    /** 被面挡住的不画（别的深度模式还没有人用，没做）；被挡住的那一段要淡淡地画 = occludedAlpha。 */
    readonly depth: "visible";
    readonly alpha?: number;
    /** 被面挡住的那一段也画一遍，涂这么浓（0–1；颜色、粗细和没挡住的一样）。不写 = 不画。 */
    readonly occludedAlpha?: number;
    /** 叠放次序（大的后画）；不写 = 排在内容的线之后。
     *  同一份摆放上，一条边被点了名的一项（rows / aroundFaces）画着，排在它下面的项就不画这一条（一样高 = 后交的在上面）：一条边不叠着画两遍，半透明的那一段不会越叠越深。 */
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
    readonly rim?: boolean;
    /** 这一项画着的那份摆放上，内容自己的线这一帧不画（这一项顶替它；被挡住的那一遍也不画，这一项自己用 occludedAlpha 说）。不写 = 两样都画，这一项盖在上面。 */
    readonly insteadOfContentLines?: boolean;
}
/** 照一份摆放的面画一遍：整组一色、不打光，盖在面上（接口工单第 6 刀，2026-12-16 Claude Opus 5.5）。
 *  露不露 = 和线、别的盖在面上的高亮同一个判断（拿同一个点和面的平面比），面的深度不动、也不写深度。 */
export interface OverlayPlacementFaces {
    readonly kind: "placement_faces";
    readonly id: string;
    readonly placement: PlacementRef;
    /** 只画哪几张面（面那张表的行号）；不给 = 这个摆放上的全部。指着不在的行 = 当没有。 */
    readonly rows?: ArrayLike<number>;
    /** 整组一色（sRGB）。 */
    readonly color: number;
    readonly alpha?: number;
    readonly depth: "visible";
    /** 面上的洞（贴图透明、内容不画的那些格）：cover = 整张面都盖，洞里也涂；skip = 内容画出来的地方才盖。 */
    readonly holes: "cover" | "skip";
    /** 照底下的深浅挑颜色（文件头；color、alpha 不用）：every = 每一格；dots = 隔几格一个点，底下看得见。只在排在后处理之后（stage 1）时有。 */
    readonly against?: "every" | "dots";
    /** 叠放次序（大的后画）；不写 = 垫在网格、坐标轴和所有的线底下。 */
    readonly layer?: number;
    readonly stage?: AuxStage;
    readonly resolution?: AuxResolution;
    readonly rim?: boolean;
}
/** 照一份摆放的点画一遍：rows = 点那张表的哪几行（不给 = 这个摆放上的全部点；指着不在的行 = 当没有）。别的量和 OverlayPoints 同一套。 */
export interface OverlayPlacementPoints extends Pick<OverlayPoints, "sizePx" | "shape" | "pull" | "depth" | "alpha" | "layer" | "stage" | "resolution" | "rim"> {
    readonly kind: "placement_points";
    readonly id: string;
    readonly placement: PlacementRef;
    readonly rows?: ArrayLike<number>;
    /** 整组一色（sRGB）。 */
    readonly color: number;
    /** 被面挡住的点也画一遍，涂这么浓（0–1；颜色、大小、形状和没挡住的一样）。不写 = 不画。
     *  同一份摆放上，一个点被点了名的一项（rows）画着，排在它下面的项被挡住时就不画这一个（一样高 = 后交的在上面）：半透明的不叠着画两遍。 */
    readonly occludedAlpha?: number;
}
export type OverlayOfPlacement = OverlayPlacementFaces | OverlayPlacementEdges | OverlayPlacementPoints;
export type OverlayItem = OverlayLines | OverlayPoints | OverlayMarker | OverlayTris | OverlayOfPlacement;
/** 引擎给提交方的量尺：都按当前视图（XR = HMD 位置 + 角尺寸；桌面 = 相机深度 / 正交半高）。 */
export interface OverlayCtx {
    /** 这一点处一个手感像素多长（世界米）。 */
    worldPerPx(p: Vec3): number;
    /** 屏上的一点（手感像素，屏的左上角是原点，y 朝下）在世界里的位置：落在过视野中心 target、正对相机的那张平面上（那一处的精度和模型一样）。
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
    /** 主分辨率的一格（一个渲染像素）有几个手感像素：要按「主分辨率的格」定大小的东西（字）用它。 */
    readonly feelPerRenderPixel: number;
}
/** 0xRRGGBB → 线性空间 rgb（= three Color.setHex 在默认色彩管理下的值；公式和 three ColorManagement.SRGBToLinear 逐字一样，结果位级相同）。 */
export declare function hexToLinear(hex: number): [number, number, number];
