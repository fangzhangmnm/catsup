// minccino/overlay/ —— 辅助几何契约（第三批；以前叫叠加层）（骨架稿 v2 不变量 7：编辑器 / 玩家 / 游戏画的「第五样东西」——辅助几何；屏幕空间恒定大小 + 深度感知 + 永远在上的开关）。
// 分工：**内容归提交方**（哪几段线、什么颜色、什么键），**量尺归引擎**（OverlayCtx：一像素多长、视野多远、相机的右 / 上 / 前——XR 里按角尺寸、桌面按深度，
// 提交方不用知道是哪种），**画归后端**。created 2026-10-29 by Claude Fable 5.1（步 6a / 6b / 6c）
//
// 窄接口（刀 a，v0.17.17；user 10-29「小仓鼠不应该认识编辑器。它只认识最少的东西，不应该有graphics.drawgizmosline这种东西，接口要窄！」）：
// 引擎这边**没有样式表、没有编辑器的名字**（以前的 LINE_STYLES 是 lock / gizmo / protractor… 一张编辑器词表）。每个 item 自带几个 GL 层面的画法参数：
// 线宽 / 点大小、深度模式（visible 被面挡住的不画 · through 压最上 · hidden 只画被挡住的那段）、透明度、叠放次序（layer）。
// 「锁轴线 = 细 · 压最上 · 0.75」这种话留在提交方自己的画风表里（src/look/aux.ts）。设计稿 ai-docs/20261029-narrow-interface-design.md。
import type { Vec3 } from "../contract/geometry.ts";
import type { Look } from "../contract/look.ts";

// 2026-10-29 Opus 5.5（切刀第 2 步，窄接口设计稿 §7.1；user「原则上一切都得按照渲染分辨率画」「小栗鼠功能上允许不同分辨率混合画。但是原则上默认用主分辨率」）：
// 没有「叠加层那一遍」了。每项多两个 GL 层面的量，**缺省 = 跟内容一起、主分辨率**：
//   · stage：0 = 和模型一起画（像素化的画面里进小图、被描边 / 辉光，缺省）；1 = 排在这一帧的后处理之后画（仍在同一张小图、同一块深度，只是不被描边 / 不发光）。
//   · resolution：main = 主分辨率（缺省）；native = 画布原分辨率（混合分辨率是一项功能、缺省关）。
// 偏离缺省只由提交方的画风表决定（src/look/aux.ts）；引擎不认识 gizmo / 顶点 / 文字这些词。主分辨率被下采样时，细于 2 格的线一律画成 1 像素的 GL 线（和模型的边同一条规矩）。
// 辅助几何缺省不写深度（depthWrite 要写才写）：不挡模型、像素描边不描它。颜色照常给 sRGB / 线性；画进小图时后端自己按小图的约定换。

/** 画在这一帧的哪一步（见文件头）。 */
export type AuxStage = 0 | 1;
/** 画在哪个分辨率（见文件头）。 */
export type AuxResolution = "main" | "native";

// 少颜色的画面（接口工单第 8 刀，2026-12-16 Claude Opus 5.5）多的两样，都只在小图上、量化之后画，用的是这一帧量化的最深、最浅两端：
//   · rim：画的这些格外面再镶一格，颜色是相反的那一端（画的偏浅 = 镶最深，偏深 = 镶最浅），底下是深是浅都看得见。给了它就不看 stage / resolution。不走小图的画风里 = 不镶。
//   · against（照一份摆放的面）：不用给的颜色，一格一格照底下的深浅挑相反的那一端。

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
  readonly orient?: { readonly kind: "upTo"; readonly dir: Vec3 } | { readonly kind: "basis"; readonly x: Vec3; readonly y: Vec3; readonly z: Vec3 };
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
// ---- 照一份摆放画（画风和 UX 之间的接口工单第 4 刀，2026-12-16 Claude Fable 5.2）----
// 上面四种自带坐标；下面三种不带坐标：指着内容里的一份摆放，引擎照那份摆放现在的几何（面、边、点），用这一项给的样子再画一遍。
// 各有自己的节点和材质，不和内容自己的线共用（内容的线怎么画只看画风）。这里照旧只有 GL 层面的量：引擎不知道交来的是编辑线、软边淡线还是选中的点。
/** 内容里的一份摆放：哪一份几何（pool）的哪一个摆放（id = 位置表 ids 里的那一个）。只算这个摆放自己的几何，不算它的孩子。指着不在的 = 当没有。 */
export interface PlacementRef { readonly pool: string; readonly id: number }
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
export function hexToLinear(hex: number): [number, number, number] {
  const f = (c: number): number => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
  return [f(((hex >> 16) & 255) / 255), f(((hex >> 8) & 255) / 255), f((hex & 255) / 255)];
}
