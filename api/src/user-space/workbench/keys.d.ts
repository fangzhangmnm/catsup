import type { WorkbenchKey, WorkbenchSubmodule } from "./index.ts";
import { type StoredLook, type LookPreset, type PixelPreset } from "../../look/check.ts";
/** 编辑器相机（user 1.699：是工作台的东西、按编辑器场景各记一份）。长度单位米、角度弧度；target = 看着的那一点，half_h = 那个深度上视野的半高。 */
export interface EditorCamera {
    readonly target: readonly [number, number, number];
    readonly yaw: number;
    readonly pitch: number;
    readonly half_h: number;
    readonly projection: "persp" | "ortho";
    /** 竖直视场角，真相就是这一格。人动了画风的那一刻换成画风推荐的（src/user-space/interaction/look-camera.ts）；打开文件照这里存着的。 */
    readonly fov_y: number;
}
export declare const EDITOR_CAMERA: WorkbenchKey<EditorCamera>;
/** 当前工具（工具的 id；认不认识归底座：底座不认识的 id，装配的那一处不递过去）。 */
export declare const TOOL: WorkbenchKey<string>;
/** 编辑模式：工具栏照它挑格子、工具选项照它露不露（when.mode）。freeform = 自由建模；paint = 绘制（绘制工单第 22 刀，2026-12-12；mode 子模块 1.1.0）。 */
export type EditMode = "freeform" | "paint";
export declare const EDIT_MODES: readonly EditMode[];
export declare const MODE: WorkbenchKey<EditMode>;
/** 现在在哪一层（上岸表第 125 件，user 2026-12-01：进工作台的【视图】）：从根下来的一串部件的 guid，[] = 根这一层。按编辑器场景各记一份。
 *  不在工件里、不走核心撤销；路可以断（撤销把那一层撤没了）：存着的不改，读的只有一处 = src/user-space/interaction/active-path.ts
 *  （存着的路上走得通的最长一段；2026-12-14 起，别处不读这一格的值）。 */
export declare const ACTIVE_PATH: WorkbenchKey<readonly string[]>;
/** 层级窗口里展开着哪些行（行的 id：一份部件 = "p:" + 从根下来的部件 GUID 用 / 连，根 = "p:"；合起来的几份 = "x:" + 父亲的路径 + "|" + 定义的 GUID）。按编辑器场景各记一份。
 *  user 2026-12-07：跟着文件走、存进工作台的视图（「可以，顺便这种数据版本错误丢了就丢了，不敏感」）；路可以断（那一份删掉了）：存着的不改，排行的时候用不上就不用。 */
export declare const HIERARCHY_EXPANDED: WorkbenchKey<readonly string[]>;
/** 层级窗口里同一个定义摆了几份要不要合成一行（×N）。按编辑器场景各记一份。user 2026-12-07 同上。 */
export declare const HIERARCHY_MERGED: WorkbenchKey<boolean>;
/** 一扇浮窗现在的样子（大纲窗、物件设置窗口、参考窗）。left / top / width / height = CSS 像素、视口坐标；没有 = 没摆过（开的时候照默认的位置）。
 *  own = 这扇窗自己的几样，名字和意思归这扇窗：大纲窗 = 开着哪一页（page）；参考窗 = 收没收成小图标（minimized）、打码的档位（low_res）和样子（low_res_mode）。 */
export interface FloatWindowState {
    readonly open: boolean;
    readonly left?: number;
    readonly top?: number;
    readonly width?: number;
    readonly height?: number;
    readonly own?: Readonly<Record<string, string | number | boolean>>;
}
/** 浮窗开没开、摆在哪（2026-12-09，Claude Opus 5.5；user 12-09：「weebpaint是怎么样的，也许跟文件，然后我们的库本来就需要有自动放回视口的功能」，
 *  统筹照 WeebPaint「一个作品就是一张桌面」定成跟文件走、住视图）。按窗各记一份：scope = 那扇窗开关的动作名（window.hierarchy、window.object、window.reference）。
 *  只有交互内核写：存的是眼前的样子（小屏打开被钳回视口之后又存 = 存钳过的）。打开文件时照它灌回去，不算改过。 */
export declare const FLOAT_WINDOW: WorkbenchKey<FloatWindowState>;
/** 画风（画风工单第 2 刀，2026-12-10；设计 = ai-docs/20261209-look-axes-design.md 第三节）：七条轴的值，按编辑器场景各记一份（像编辑器相机；Blender 里画风也是每个视口各一份）。
 *  文件里只存轴的值，不存画风的名字、不记来自入口树的哪片叶子（user 12-09「数据上不存大类，只存几条轴」）。一开始 = 线稿。
 *  2026-12-10 起存的是 StoredLook（src/look/stored.ts）：多一个设备的名字，设备填的七块不写 = 跟设备（user 12-10「我们存的就是这个设备的名字」）；
 *  总接线每帧照设备表填满（resolvedLook）再交给渲染引擎，引擎只认轴。
 *  2026-12-14 起画风模板也存名字（preset），模板填的几格不写 = 跟模板（user 12-14「如果你选了某个模板…是会跟着更新一起动的」）；一开始 = 跟「线稿」这个模板。 */
export declare const LOOK: WorkbenchKey<StoredLook>;
/** 用户存的画风（名字 + 一份轴的值），整份文件一份、不按编辑器场景分（user 12-09「用户可以存preset，先跟着文件吧」）。按存的先后排；界面按名字排。 */
export declare const LOOK_PRESETS: WorkbenchKey<readonly LookPreset[]>;
/** 用户存的分辨率（名字 + 像素那一块），整份文件一份，和「我存的画风」同一种存法（user 12-15「分辨率应该也能自己设置和保存预设（参考画风预设保存的格式）」）。按存的先后排。 */
export declare const PIXEL_PRESETS: WorkbenchKey<readonly PixelPreset[]>;
/** X 光（画风工单第 3 刀，2026-12-10）：开着 = 被挡住的边也画出来（淡的）。和画风正交（user 12-09「x ray又是一个正交的」），所以不在画风的值里、自己一个子模块。
 *  按编辑器场景各记一份（像编辑器相机）；跟着文件走。开关 = 右上角的 X 光钮、Alt+Z（动作 view.xray）。 */
/** 全屏（2026-12-14，user：「所有的屏幕全屏的时候都要有框。然后全屏和屏幕画风正交，就是不会破坏预设」）：开着 = 模拟屏幕铺满窗口（一个画面像素照屏幕自己的大小），
 *  窗口四边一圈框照这块屏自己的壳；关着 = 屏幕模板写的固定分辨率。不进画风（换它画风那一格不变成「自定义」）；按编辑器场景各记一份，跟着文件走。 */
/** 叠加层（Overlays，名字照 Blender 视口右上那颗钮；Unity 叫 Gizmos）（2026-12-14，user：「我建议是显示编辑线和轴之类的先做同一个开关，正交，放渲染里面，这样预览效果方便」
 *  「编辑的线框选区gizmos都可以关，类似Unity和blender的那个开关，名字也取得一样」）：关 = 编辑线、点、选中的标记、把手（gizmo）、吸附的标记、网格和三色轴都不画，只看画风画出来的样子
 *  （画风自己的线照画）；= 只看成品的那一颗。它和模式、X 光各管哪几族 = src/user-space/interaction/edit-aids.ts 的表。按编辑器场景各记一份，跟着文件走。 */
export declare const SHOW_OVERLAYS: WorkbenchKey<boolean>;
/** 编辑辅助的两组在像素化的画面里照哪一档画（接口工单第 9 刀，2026-12-16；user「然后就是分像素化和不像素化，然后像素化里面分量化和不量化」）：把手（连同吸附点、锁轴线）一格，点线面（编辑线、点、选中的、预选和拾取、外框）一格。
 *  auto = 照这块屏定（规矩在画风的函数 src/look/ux/answer.ts）。哪个词归哪一组 = src/user-space/interaction/edit-aids.ts。按编辑器场景各记一份，跟着文件走。 */
export type EditAidTier = "auto" | "unpixelated" | "pixelated" | "pixelated_quantized";
export declare const GIZMO_TIER: WorkbenchKey<EditAidTier>;
export declare const ELEMENT_TIER: WorkbenchKey<EditAidTier>;
/** 网格和坐标轴与面一样深（贴着面）时谁画在前面（user 2026-12-16「优先面遮挡网格，如果深度一样的话。其实我是想这个可以配置」）。真的在面后面的照旧被挡住。 */
export type GridCoplanar = "faces" | "grid";
export declare const GRID_COPLANAR: WorkbenchKey<GridCoplanar>;
export declare const SCREEN_FILL: WorkbenchKey<boolean>;
/** 色阶量化曲线（2026-12-15 从画风里搬出来，屏幕和画风工单第 56 件；user 12-15「色阶量化曲线 我说了这个不进画风，是和内容有关的调整」）：
 *  量化之前对亮度做的伽马（1 = 不动）；"auto"（每一帧照画面挑）2026-12-16 退役（第 85 件；user：「那么先不要自动」），存着它的这一格照默认；和全屏一样是视图里和画风正交的一格，按编辑器场景各记一份、跟着文件走。 */
export declare const QUANT_CURVE: WorkbenchKey<number>;
export declare const XRAY: WorkbenchKey<boolean>;
/** paint target（绘制工单第 22 刀，2026-12-12；名字 = 用语规范 B14，user 12-12 定）：画笔这一下写进的那一个 image_mapping 的项，按项的名字指（项里换了 image，target 不变）。
 *  按编辑器场景各记一份（像「现在在哪一层」）；跟着文件走。一开始 = color（第一期唯一的语义）。这一层的定义里没有这一项 = 存着的不改，顶栏照「没有这一项」说。
 *  名字的规矩照 image_mapping 的项：不空的字符串（项的名字里能写什么归绘制系统，这里不多查）。 */
export declare const PAINT_TARGET: WorkbenchKey<string>;
/** 点着的图层（绘制工单第 33 刀，2026-12-14）：画笔落在 paint target 那张 image 的哪一个图层 = 那个图层的 GUID（存进文件的身份，画画内核发的）；null = 最上面的那一个。
 *  按编辑器场景各记一份，和 paint target 同一个子模块；跟着文件走、不进撤销。撤销、脚本挪了图层，点着的还是原来那一层。
 *  这张画里没有这个图层（删了、换了一张画）= 照最上面的那一个，存着的不改（它回来了又是它）。点了哪一行、新建、删之后点着哪一层，归大纲窗的图层页（interaction/lists/paint-layers.ts）。
 *  层次控件工单第 3 刀（2026-12-17，Claude Opus 5.5）之前存的是位置（键 paint_layer，退役了、不读、不转换）。 */
export declare const PAINT_LAYER_GUID: WorkbenchKey<string | null>;
/** 大纲窗的图层页里收着哪几张画（image 的 GUID；一张 image 只归一个定义，所以不用另记是哪个物体的）。没写着的 = 展开着，新的画一开始就展开。
 *  按编辑器场景各记一份，跟着文件走、不进撤销，同层级窗口的「展开着哪些行」。画没了 = 存着的不改，用不上就不用。图层组（层次控件工单第 4 刀）折没折也记在这里（组的 GUID）。
 *  2026-12-17，Claude Opus 5.5，层次控件工单第 2 刀。 */
export declare const PAINT_LAYERS_COLLAPSED: WorkbenchKey<readonly string[]>;
/** 工作台的三个顶层对象各登记什么（user 2026-12-01）：配置 = settings 语义的；视图 = 相机、现在在哪一层、层级窗口展开着哪些、合不合成一行、浮窗、画风和存的画风、X 光、paint target 和点着的图层；AppState = 手上的工具、模式。 */
export declare const WORKBENCH_KEYS: Readonly<{
    config: readonly import("./config.ts").ConfigGroupDecl[];
    view: readonly WorkbenchSubmodule[];
    appState: readonly WorkbenchSubmodule[];
}>;
