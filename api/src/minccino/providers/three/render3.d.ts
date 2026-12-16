import type { RenderProvider, MarkAccent, XRFacade, XRHand, XRRigPose, XRRay, LineStyle, ProviderCaps, FrameInput } from "../../index.ts";
import { type BudgetReport, type Measurement, type Vec3, type View, type ViewportSize } from "../../index.ts";
import { type Held, type SceneSource } from "../../contract/scene-source.ts";
import { type PerfSink } from "../../perf.ts";
import type { Look } from "../../contract/look.ts";
export declare class Renderer3 implements RenderProvider {
    readonly name = "three";
    private renderer;
    private scene;
    private camOrtho;
    private camPersp;
    private dpr;
    private flatRes;
    private resolution;
    private lineMats;
    private lineMatPx;
    private faceMat;
    private pixelMat;
    private edgeDimMat;
    private pixelDimMat;
    private editThickMat;
    private editPixelMat;
    private slotNodes;
    /** 内容：上游（SceneSource）、开着的那本账、每份几何的显卡副本（大刀第三十三刀）。 */
    private source;
    /** 贴图（绘制工单第 4 刀）：问过上游的每一张；null = 上游这一刻没有（等它记进账再拿）。只留有几何用着的。 */
    /** 手上的贴图。own = 引擎自己上传的那一张（引擎建、引擎删）；不是 own = 上游在共用的显卡画面上交来的（TextureOnGraphics：只取样，不删）。 */
    private textures;
    /** 显卡画面交出去过没有（sharedGraphics）。交出去过 = 别人会在这块画面上画，引擎每次自己碰显卡之前把 three 记着的状态作废。 */
    private graphicsShared;
    private readonly noMap;
    private readonly mapU;
    private readonly mapSizeU;
    /** 面的底色那一段的 uniform（face-base.ts）：三条面 shader 共用同一组对象；两个开关每帧照画风设。 */
    private readonly faceBaseU;
    private readonly facePlanes;
    private cursor;
    private readonly gpus;
    /** 显卡画面丢了 / 换了源 = 下一帧全部重拿。 */
    private refetchAll;
    /** 手里的几何算没算倒角那几列（照画风有没有倒角；变了 = 全部重拿一次，bevel-edges.ts）。 */
    private bevelBuilt;
    /** 线现在是粗线（实例）还是像素线；线稿设定换了 = 线全部重拿。 */
    private linesThick;
    /** 内容变了几回（槽节点换了 / 几何换了）：穿衣服的键、遮蔽烘焙的键都用它。 */
    private contentGen;
    private sphereCache;
    private sphereGen;
    /** 这一帧的视图对象（画到哪 + 分辨率 + 预算 + 画质档；Minccino 契约 View）和 frame graph 的规划（哪些 pass 跑）。探针 / 血槽位读。 */
    lastView: View | null;
    /** 血槽位（步 7）：上一帧实测（毫秒 / 显存估算 / draw call / 三角）和预算核对（超了哪几项 + 一句披露；披露的 UI 归 Opus / 上线后）。 */
    lastMeasurement: Measurement | null;
    lastBudget: BudgetReport | null;
    lastPlan: {
        order: readonly string[];
        pruned: readonly string[];
    } | null;
    private dressKey;
    private emptyGeo;
    private emptyLineGeo;
    private faceMatOther;
    private faceMatFront;
    private faceMatOtherFront;
    private edgeMat;
    private markEdgeMat;
    private lineStyle;
    /** X 光（DT17）：开着 = 池的边透过面画淡的、选中的边不被挡。 */
    /** 被挡住的边（FrameInput.hiddenEdges；2026-12-15 之前是 edgeHidden 标记）：深度模式 hidden（深度大于才画）+ 半透明，画在模型那一层。 */
    private hiddenPixelMat;
    private hiddenThickMat;
    private lineWeight;
    private readonly profileAdd;
    /** 画风的线画哪些边（两份线着色器的 uEdges；绘制工单第 53 刀）：画风的线那几份材质共用这一个对象，每帧照 material.lineEdges 填；编辑线、标记、软边淡线各有自己的 0。 */
    private readonly lineEdges;
    /** 画风（画风工单第 2 刀）：收进来的七条轴的值、翻成的旋钮、画不出来的几样；lookGen = 换了一份不一样的画风就加一（辅助几何的缓存键、穿衣服的键跟它）。 */
    private look;
    private recipe;
    private gaps;
    private lookGen;
    /** 引擎自己的那一份（XR / 截图照它画）。 */
    private readonly plainRecipe;
    /** 这一帧真正生效的旋钮（XR / 截图 = 引擎自己的那一份）。 */
    private frameRecipe;
    private readonly unlitU;
    private pixelScreen;
    private aoBaker;
    private paper;
    private tron;
    private lastTarget;
    private bloom;
    private pixelSky;
    private envSky;
    private pbr;
    private aoSeen;
    private aoBaked;
    private aoChangedAt;
    private aoTimer;
    /** 每画完一帧：预算核对 + 实测（app 层的血槽位披露接它）。 */
    onMeasured: ((b: BudgetReport | null, m: Measurement) => void) | null;
    /** 后端自己想再画一帧（遮蔽停手后重烘好了）：app 层接 editor.draw。 */
    onRedrawWanted: (() => void) | null;
    private overlayLines;
    private overlayMarks;
    /** 计时口（消费方递进来的计数器；不给 = 不计）。 */
    private readonly perf;
    private gridMesh;
    private gridMat;
    private axesObj;
    /** 像素化风格的网格（GRID_PIX_FRAG 那张同心圈平面）/ 三色轴的原生 1 像素线版（PIXEL_GRID_LAYER；画进小图，光栅器自己的 Bresenham = 不糊不断）。 */
    private gridPix;
    private axesPix;
    private gridKey;
    private scratchV;
    /** 这一帧那一盏灯的方向（视空间、单位长）。 */
    private keyLightV;
    private scratchV2;
    private scratchM;
    private tmpColor;
    private rig;
    private controllers;
    private grips;
    private hands;
    private pointerVis;
    private wrist;
    readonly xr: XRFacade;
    constructor(canvas: HTMLCanvasElement, perf?: PerfSink);
    caps(): ProviderCaps;
    dispose(): void;
    /** 共用显卡画面（绘制工单第 14 刀）：交出 three 画画用的那一个 WebGL2 上下文。不是 WebGL2 = null。 */
    sharedGraphics(): unknown;
    /** 引擎要碰显卡了：画面交出去过 = 别人可能动过显卡的状态，three 记着的那一份不作数，作废（three 把状态设回它的缺省、之后照常设）。 */
    private ownGraphics;
    /** XR 画质（会话开始前设才生效；dev A/B 用）。foveation 0=全分辨率…1=周边最低；framebufferScale 相对设备推荐值。 */
    setXRQuality(q: {
        foveation?: number;
        framebufferScale?: number;
    }): void;
    /** rig 姿态（player 每帧同步；heading 绕 Z、origin 世界坐标）。 */
    setRig(pose: XRRigPose): void;
    private ctrlIndex;
    /** 控制器射线视觉：长度（到命中点）与颜色；null = 隐藏。光标球半径 ≈ 0.23° 角（1 m 处 4 mm）。 */
    setPointerVisual(hand: XRHand, v: {
        length: number;
        color: number;
    } | null): void;
    /**
     * 手腕面板：挂在 hand 手的 grip 上（grip 空间：原点掌心、−Z 沿手柄向前、+Y 手背向上）。面板贴在手背上方偏向手腕，
     * 法向 +Y（手背朝天时正对眼睛）；纹理 = 传入的 canvas（UI 显示用途的 canvas 2D）。
     */
    attachWristPanel(canvas: HTMLCanvasElement, widthM: number, heightM: number, hand: XRHand): void;
    detachWristPanel(): void;
    updateWristTexture(): void;
    /** 世界射线 ∩ 面板平面 → 面板 uv（u 右 0..1、v 下 0..1，与 canvas 像素同向）及距离；不在面板内 → null。 */
    wristHit(ray: XRRay): {
        u: number;
        v: number;
        dist: number;
    } | null;
    private subtitle;
    attachSubtitle(canvas: HTMLCanvasElement, widthM: number, heightM: number): void;
    detachSubtitle(): void;
    /** XR 会话中 HMD 的世界位置（marker 尺寸用；返回共享 scratch，勿保存）。 */
    private xrEye;
    /** 连续渲染循环（步行模式 / XR 会话）；null = 停（回到按需 draw）。three 的 setAnimationLoop 才能收 XR 帧。 */
    setLoop(cb: ((timeMs: number, frame?: unknown) => void) | null): void;
    resize(vp: ViewportSize, dpr: number): void;
    /** 粗线 resolution / linewidth：桌面 = canvas 设备像素 + DPR；XR = 每眼 viewport（每帧，WebXRManager 在回调前写好）。 */
    private syncLineScale;
    /** 世界单位/CSS 像素（在点 p 的深度处）——指示物按屏幕尺寸定大小用。XR：按到 HMD 的距离与 XR_PX_PER_DEG 折算。 */
    /** 调试 / 探针：画着的辅助几何的 id 和键（键里有什么归提交方）。 */
    auxKeys(): {
        id: string;
        key: string;
    }[];
    private worldPerPx;
    /**
     * 远处能看到多远（世界长度，从视野中心 target 量）：透视 = 远平面，正交 = 深度窗口半宽。无限长的线（参考线 / 充能延长线）画到这么远；
     * 和远平面一起按**场景包围球**定（2026-10-26，user「不应该写死特征长度。我们的普朗克长度到哈勃半径也跨了蛮多数量级了」：
     * 以前远平面 = 眼距×40 + 100 m、正交窗口下限 500 m、参考线 ±200 m——100 m / 500 m / 200 m 在毫米零件和公里场景两头都不对）。
     */
    private viewReach;
    /** 屏幕上的一点 → 过视野中心、正对相机的那张平面上的点（视野中心在画布正中；那张平面上一像素多长处处一样）。XR 里没有屏幕。 */
    private atScreen;
    /** 无限长直线（过 p、方向 dir 单位）的可画两端：从离视野中心最近的那点往两边各 viewReach + 那点到中心的距离。 */
    private infLine;
    /** 画无限长线的缓存键：视野范围按对数分档、中心按范围量化（相机大挪才重建）。 */
    private reachKey;
    private syncCamera;
    render(input: FrameInput): void;
    /** 平涂的材质 / 地面 / 遮蔽烘焙器：第一次有预设要它们时才建（要在拉流之前：槽节点换材质要用）。 */
    private ensurePaper;
    /**
     * 平涂 / 地面 / 遮蔽（剪纸 · 色纸）：预设要地面或遮蔽才建。遮蔽 = 后台作业的小学版：内容键（提供者给）变了先记下，停手 AO_QUIET_MS 才重烘
     * （拖着改的时候影子停在上一份，停手后跟上；第一次立刻烘）；烘的时间记在 perf.last["aoBake"]。场景是空的（没有包围球）= 不烘、不遮。
     */
    private syncPaper;
    /**
     * 风格那条路（Tron 第 1 步：像素描边）：① 模型画进小图（画布设备像素 ÷ k，k = 像素化 × 设备像素比取整，整数倍）——相机用 view offset 让小图恰好盖住
     * 「k × 小图」那么大一块，画布外多出来的那一点裁掉，叠加层和小图逐像素对齐；② 描边（后处理挂点）③ 最近邻放大回画布并写回深度 ④ 叠加层那一层
     * （网格、三轴、选中边、吸附、gizmo、文字、X 光线）按原分辨率画在上面，被写回的深度挡。选中 / 悬停的面是槽里的节点，跟着模型一起像素化。
     */
    /** 像素天每弧度几格：画面中心一个屏幕像素 = 一格。相机的竖直视野盖住整块画布，走屏幕那条路时一个屏幕像素 = ky 个设备像素
     *  （固定屏、全屏、铺满都一样算：全屏改的是 ky，所以换全屏会按新的密度重烘）；不走屏幕那条路 = 一个设备像素一格。正交相机没有视野角，照 45° 算。 */
    private pixelSkyDensity;
    /** 小图一格 = 几个设备像素（固定屏：放得下的最大整数倍，居中、四周黑边；铺满：像素化 × 设备像素比取整）。 */
    private styledK;
    private autoBuf;
    private curveSuggestion;
    quantCurveSuggestion(): number | null;
    /** 色阶量化曲线「自动」：读回这一帧的小图（量化之前的），亮度照量化那一步一样按暗色 → 亮色归一；两档 = 大津法挑阈值，多档 = 中位数；
     *  只统计不是背景色的像素；交回让它落到 0.5 的伽马（log 0.5 / log t），夹在 0.2–5。小图很小（最大几百 × 几百），读回只在开着「自动」的画风、画面要重画时做一次。 */
    private autoCurve;
    /** 有壳的屏四边留多宽的框（设备像素）：画面短边的 5%，至少 FILL_SHELL_PX 个 CSS 像素（user 12-14「所有的屏幕全屏的时候都要有框」；显像管的黑玻璃和壳的内沿要放得下）。没有壳 = 0。 */
    private shellFrame;
    /** 横、竖各几个设备像素一格。固定屏的像素不是方的（aspect = 高 ÷ 宽）时横竖各取整数：从放得下的最大 kx 往下找，竖 = round(kx × aspect)；
     *  先找比例差不到 2% 的（DOS 的 1.2 = 5:6、10:12），找不到就取放得下的里面比例最准的（宁可画面小一圈，不让画面变形）。 */
    private styledKXY;
    /** 这一帧的固定屏：像素轴是固定屏 = 它；只定比例 = 画布里（四边先让出壳的框）放得下的最大的 aspect 矩形，按一格 k 个设备像素折成整数个画面像素；铺满 = null。 */
    private fixedNow;
    private renderStyled;
    /** 这一遍画线之前：面的平面画进 w × h。这一帧没有线、没有网格和坐标轴 = 不画。VR 还没接（要两只眼睛各画一张）= 当作没有面、线全露。 */
    private prepareLines;
    /** 结构线的小图（像素描边用）：和线稿同一套边（轮廓、开放边、硬边），照几何画成 1 像素线，露不露和别的线同一个判断。编辑线、标记不在里面。
     *  轮廓也在里面：东西坐在地上的那一圈、贴着脸的刘海，前后差得太少，描边看深度找不到。 */
    private readonly structureMat;
    private renderStructure;
    /** 残影：描边 / 辉光之后的小图和上一帧混（屏幕的旋钮 ghost = 衰减时间）；拍缩略图那一帧不混、也不动历史。交回放大那一遍读的贴图。 */
    private ghostAt;
    private ghosted;
    /** 这一份画风画完一帧之后还要接着画多少秒画面才停下来（残影淡完；没有残影 = 0）。引擎按需画、不自己循环：叫的人照这个数在画面变过之后接着叫 render。 */
    settleSeconds(): number;
    /**
     * 辉光那遍里普通的面只写深度、不写颜色（2026-12-10，user「折纸，用辉光屏反而会过曝」「其实辉光的话，是不是要一点伪 HDR？」）：
     * 发光的东西（发光的线、轮廓光的面、网格、标记的线）照旧写进辉光图；普通的面当作亮度不超过 1 的表面，过不了「超过 1 才晕开」的门槛 = 不进辉光，
     * 但照样挡住后面的线。只有轮廓光（Tron）的面自己分得清哪里发光，那时不用这一步。交回一个放回去的函数。
     */
    private hushFaces;
    /** 只画一层、不清屏、画进 target（风格那条路里排在后处理之后 / 原分辨率那两遍）。 */
    private renderLayer;
    /** 风格那条路里网格线的颜色（原始 sRGB）：画风写了就用；没写 = 背景 × 网格系数（和以前的 1 像素网格同一个算法：背景的 sRGB 数 × 系数的线性值）。 */
    private pixelGridColor;
    /**
     * 离屏截图（缩略图；转正纪元 2026-09-20）：照现在的画风拍 w×h（user 2026-12-10「catsup 为什么thumb的截图不带画风？」——
     * 以前换白模，理由「画风是视图」是画风按设备记、不进文件的时候的；画风工单第 2 刀起画风跟着文件走）。
     * dpr = 拍出来的几个像素算一个 CSS 像素（主画布是 resize 给的设备像素比）：线宽、像素化、塑料壳都照它算，和屏幕上看着一样密。
     * 走屏幕那条路的画风（像素、固定屏）：照 w/dpr × h/dpr、dpr = 1 画，再每格原样放大 dpr 倍——像素块是整数个 CSS 像素，
     * 叫的人再按 dpr 平均回去（package-thumbnail 的四格平均）块的边不糊（user 12-10「像素屏当然是要有一个整数像素的换算」）。
     * 返回 RGBA、行序**自上而下**（three 读回是自下而上，这里翻好）。XR 会话中不截（相机归 XR）；VR 里退回线稿是另一回事（plainNow）。
     */
    captureRgba(input: FrameInput, dpr?: number): Uint8Array;
    /** 线稿风格（视图菜单「粗线稿」）：池的边换粗线 / 像素线 = 重拉一次（块不变，槽节点换几何）。 */
    setLineStyle(style: LineStyle): void;
    /** 这一帧的 pass 声明：不走屏幕 = 膜 + 边直接画进 frame；走屏幕 = 场景画进小图 → 后处理 → 放大（minccino/recipe recipePasses）。开关 = 在不在表里。
     *  XR 会话里先只走引擎自己的那一份（小图 / 放大还没接两只眼）。 */
    private passes;
    /** 这一帧该用的旋钮：XR 会话里 = 引擎自己的那一份（屏幕那条路没接两只眼；记账在画风工单）。截缩略图照画风画。 */
    private plainNow;
    private currentRecipe;
    private frameLook;
    private frameLookKey;
    private accent;
    setAccent(a: MarkAccent | null): void;
    getAccent(): MarkAccent | null;
    /** 画风 = 七条轴的值（画风工单第 2 刀）。和现在的一份值一样 = 什么都不做；不一样 = 重翻旋钮、重穿衣服。 */
    setLook(look: Look): void;
    getLook(): Look;
    lookGaps(): readonly string[];
    private lookJson;
    /** 不走屏幕那条路时的背景色（sRGB）。 */
    private bgHex;
    /** 正在截缩略图（这一帧不报血槽位）。 */
    private capturing;
    getLineStyle(): LineStyle;
    /** 实际画的线：像素化的风格（像素描边等）锁成原生 1 像素线——光栅器自己的 Bresenham = 像素准确；粗线是三角形拼的，放大后台阶不匀（user 10-29「调成1px就lineart perfect了……像素的时候锁1px加这么一条风格覆盖」）。Tron 例外：它自己的发光粗线。 */
    lineStyleInUse(): LineStyle;
    /** 线稿粗细（设备像素）：1 = 原生线；> 1 = 粗线 + SU 轮廓线。 */
    setLineWeight(w: number): void;
    getLineWeight(): number;
    /** 探针：这一帧不在主分辨率画的 / 排在后处理之后的辅助几何 id（缺省都空：画风表开了白名单才有）。 */
    nativeIds(): string[];
    lateIds(): string[];
    overlayVisible(id: string): boolean;
    /** 引擎这边的入口：流提供者（编辑器那边的 EditorStreamProvider；骨架稿 v2 不变量 2：引擎拉、提供者吐）。 */
    /** 内容那一道（大刀第三十三刀）：换了源 / 不给源 = 下一帧全部重拿；开着的那本账合上。 */
    setSource(src: SceneSource | null): void;
    /** 名单用的三样（大刀第四十五刀，HeldSource）：取账 = 每帧开头那一下；全部重拿 = 下一次取账整个重来；手里每份形状的摘要（收到时算好的）。 */
    takeSource(): void;
    refetchSource(): void;
    held(): Held;
    /** 场景的包围球（先取一次账，好让相机在画之前就知道东西在哪；不在契约里，给开发页 / 探针摆相机用）。没有内容 = null。 */
    sceneBounds(): {
        c: Vec3;
        r: number;
    } | null;
    /** 取账：null = 全部重拿；不然只重拿账上那几份（摆放先，新出现的那份顺手拿几何）。线稿设定换了 = 线全部重拿（这里跟几何一起拿）。 */
    private syncSource;
    /** 向上游要一张贴图的像素，传给显卡（换掉手上的那一张）。上游这一刻没有 = 记成 null。放大、缩小都取最近的那一格（像素画看得清；以后归材质 / 画风）。 */
    private fetchTexture;
    /** 放掉手上的一张：自己上传的 = 删；上游交来的 = 只让 three 忘掉它背后指着谁（那一张归上游，引擎不删）。 */
    private freeTexture;
    private dropTextures;
    /** 画一个槽的面之前：把这份几何的贴图换进面材质的 uniform（几份几何共用同一个材质，所以每次都换；不是带贴图口的材质 = 不管）。 */
    private bindMap;
    /** 重拿一份的摆放：零个 = 放掉这一份；第一次出现 = 交 true（要拿几何）。槽节点跟着个数增减，矩阵照新的设。 */
    private takePlacements;
    private dropNode;
    private dropPool;
    /** 一份几何 → 显卡：双精度转单精度、面用缺省的白、线照现在的线稿设定出像素线或粗线；包围球这一下算好；传上去之后数组放掉。拿不到 = 这份不画（摆放留着）。 */
    private upload;
    /** 场景的包围球：每份几何自己的球按每个摆放的矩阵挪过去（半径乘最大的轴长），再合成一个。内容没变 = 用上次的。 */
    private sceneSphere;
    /** 给每个槽节点穿衣服：按画风 / 线稿设定 / 是不是正在编辑的那一层挑材质和几何。editKey = null = 没有在编辑的（都当共面时赢的那一层）。
     *  线有两种、两个主人、互不借用（user 12-14）：画风的线 = 画风说画（material.edges = all）就画，用画风的材质（Tron 的发光线）；
     *  编辑线 = 编辑叠加层开着时正在编辑的那一层的边，用标准的线材质（不借画风的），像素画风里走 1 像素线那条路（= 像素化）；那一层两样都要画时画编辑线。 */
    private dress;
    /** 选中的面 → 它的边（画风的 marks.faces = edges；画风工单第 3 刀之后，2026-12-10）：faceSelected / faceActive 的标记换成同一份摆放上 edgeSelected / edgeActive 的标记，
     *  行 = 这几张面围着的边（几何交的 faceEdges）；Active 那张面的边只算 Active。几何说不出面由哪几条边围成（没给 faceEdges）= 这一条照原样涂面。别的标记原样。 */
    private facesAsEdgesMemo;
    /** facesAsEdges，照「交进来的那一份标记是不是同一份、几何变没变」记一次（2026-12-15）：选区没动的帧不重算每张面的边。 */
    private facesAsEdgesOnce;
    private facesAsEdges;
    /** hidden = 被挡住的边画不画（FrameInput.hiddenEdges；一帧一个值，每一份摆放都一样）。 */
    private syncMarks;
    /** 面的标记 → 顶点段（每个三角形 3 个顶点）。rows 不给 = 整个摆放。 */
    private faceSegs;
    /** 边的标记 → 线段号。rows 不给 = 整个摆放。 */
    private edgeSel;
    private static readonly EDGE_SLOTS;
    /** 画风专属东西的常驻表（residency.ts）：每帧画风递交「要哪几样」，表去对账（要的亮、不要的藏、久没要的放显存）。 */
    private readonly residency;
    private wanted;
    /** 标记色：选中的那一套 = 画风的颜色轴写明的（LookMarks），视图「选中色」整组换（撞色的将删 / 检查跟着它让开），颜色轴标了 keep 的不换；将删 / 检查 = 选中那一套里的警示；淡出 = 全局色板。
     *  （2026-12-02 起不再从强调色推；user「选中颜色应该是画风配置的不是推断的」。换画风 / 换「选中色」= 重穿衣服，标记材质按这一帧重写颜色。） */
    private markHex;
    /** 这一帧选中的那一套，交给叠加层 / 画风（OverlayCtx.marks）。 */
    private frameMarks;
    private lineMarkMats;
    /**
     * 「这是墨线」的记号（v0.17.51）：画风小图那一遍里，1 像素模型边（普通 / 淡出 / 选中悬停那几份）的透明通道写 0——描边那遍靠它认出墨线，清碎屑时不把对角走的墨线当孤点抹掉
     * （screen-pixel.ts OUTLINE_FS）。不透明 + 普通混合时 three 会把透明通道强制写成 1（OPAQUE），所以这一遍切成「不混合 + 不透明度 0」，画完切回：画到画布的东西一个字节不变。
     */
    private inkMark;
    /** 原生线的标记材质：可见那份（换成标记色）/ 隐线那份（深度大于才画、半透明）。 */
    private lineMarkMaterial;
    /** 原生（1 像素）线：索引把顶点分成「普通的 / 每个标记槽一段」（同面的踢掉再画）；底线不画的风格（剪纸 / 写实…）只画标记那几段。隐线那份同一套分段。 */
    private applyPixelLineMarks;
    /** 粗线（实例化）：被标记的那几条拷一份（位置 / 两侧面 / 轮廓旗照抄，颜色换成标记色），用边线材质画；底线换成「旗」自己拷的那份、被标记的旗写 -1（着色器收成零宽）
     *  = 每条线只画一遍（2026-10-29 Opus；Fable 元规则「一遍」：以前底线照画、拷贝靠画序盖上去）。X 光再配一份「深度大于才画」的，隐线那份底线同样踢掉被标记的。
     *  第三十三刀：顶点数组传上显卡就放了，拷的那几条和旗从上游再要一遍（lines()；对不上 = 当没有）。 */
    private syncThickMarks;
    /** 放掉槽自己那份粗线底线（共享的属性先摘下来，不跟着释放；只放掉自己的旗和底板四边形）。 */
    private dropThickOwn;
    /** 槽的节点扔掉时：标记粗线那份自己的几何（thickMark / thickMarkHidden 共用，每个槽建时自己 new 一份）也还掉——以前漏了，每换一次文件漏一份（1-4d「连开十份文件」量出来的，2026-11-11 Opus）。 */
    private dropThickMark;
    /** 被标记的边的粗线拷贝（边线材质、颜色 = 标记色）；轮廓旗没有（原生线来的）= 按内边画。 */
    private setMarkCopy;
    /** 线的材质槽（刀 c：只有 edgeDim）：白模的边 → 淡出那份；别的风格（Tron）的线材质自己不认淡出 = 照旧。 */
    private lineSlotMaterial;
    private static readonly MARK_SLOTS;
    private applyMarks;
    private static readonly POINT_SLOTS;
    /** 这一帧有点画在哪几层（后处理之后 / 原分辨率那遍有人才画）。 */
    private ptPasses;
    /** 点的材质：画法一样的共用一份（大小每帧按量尺设）。 */
    private ptMats;
    private syncPoints;
    private soft;
    private softMat;
    private syncSoftEdges;
    private dropPtOwn;
    private dropMarked;
    private markMats;
    /** 标记的材质 = 这个槽的面材质 + SEL / DIM 变体（同一套 shader / uniforms / 深度偏移；每个风格的 shader 自己说变体长什么样：白模 = 换成状态色 / 往淡出色拉一半、写实 = 叠色、Tron = Clu 橙 + 辉光）。uMark = 调色板里那个槽位的颜色。 */
    private markMaterial;
    private makeSlotNodes;
    /** XR：key light 钉在 HMD 相机系（右上方一点：同 recipe/compile.ts 的 HEADLIGHT）。 */
    private xrKeyLight;
    /** 共享粗线材质（resolution 共享 Vector2；linewidth 由 syncLineScale 每帧按 lineScale 写）。 */
    /** 一组小三轴（每个帧：原点出三根屏幕定长 POOL_AXES_PX 的短轴，RGB = XYZ）；key 没变就不重建。返回新 key。 */
    /** 锁着时的轴线：每根过 through、两头各伸 LOCK_LINE_SPAN_PX 屏幕像素那么长（按那一点的一像素多长换算）；颜色 = 轴色，斜面 = 中性灰。 */
    /** 模型的粗线：轮廓线的顶点着色器（PROFILE_LINE_VERTEX）+ 露不露的判断。 */
    private profileLine;
    private lineMat;
    /**
     * 地面网格 = 一张 shader 平面（GRID_FRAG；0.13.23 起不再一条条线）+ 三色轴一份粗线（SU 约定：X 红 / Y 绿 / Z 蓝向上）。
     * 0.11 ⑤ 起跟帧与格距走：平面贴在帧的 XY 面上、过帧原点；格距 / 细分是 uniform。网格关着时只画 1 m 主线（sub = 1）。
     */
    private rebuildGrid;
    private gridFrame;
    /** 网格平面这一帧摆在哪、多大（两张共用 uniform）：圆心 = 相机脚下（正交 = 视线目标下；拉近细看的地方三角形小），半径 = 相机看得到的最远处 × 2（正交再加半个视口）——视锥里的地面全在圈里。 */
    private syncGridSpan;
}
