// src/user-space/interaction/kernel.ts —— 交互内核对界面零件留的那一个口的实现（UX 表第 33 件）。
// created 2026-12-01 by Claude Fable 5.2。接口 = ./ui-interface.ts（交互内核和界面之间的抽象接口；形状 user 12-01 同意）。
// 界面零件只拿到 kernel.ui 这五个成员：
//   · display：界面要显示的状态。由底座的状态（工具、手势、提示、右键弹出）、工作台的 AppState（模式）、文档能不能撤销算出来。
//     右上角那一栏（viewNavigation）= 视图方块（壳递进来的相机这一刻的朝向）和两个拖柄；工作台的视图那张表变了才重算。
//     算的时机 = 有人读 display 或者取账的时候（同底座的手柄那一栏）：三本账里有变的才重算，逐栏比过、变了的记进每个取账的人的账里。
//   · cursor()：开一本账。
//   · set(配置组, 键, 值, 手还没松)：「手还没松」的几下和「定了」在 field-drag.ts 并成一步（2026-12-16）。改一个用户配置字段（配置组 = 工作台配置里登记的，config-groups.ts）。先问底座收不收成空心（手势中、手势那把工具读这个键）；
//     不收 = 常驻，这里写工作台的配置（UX 表第 35 件：只有交互内核写配置；底座只在画布上点手柄时写手柄那一组）。
//     配置组是保留的 LAST_STEP_EDIT_GROUP = 改马后炮的一个参数，转给马后炮模块（UX 表第 43 件），不进配置。
//   · act(id)：点了一个交互操作项。三种 id：
//       tool:<工具>           拿起一把工具（常驻）
//       page:<钮>             跟着选区的小页上的一个钮（手上的模式工具交的，UX 表第 74 件）
//       popup:<n>:<项>        弹出的东西里的一项（要跑的调用留在这里，照 id 找；n 对不上 = 那一份已经作废，不做）
//       别的                   动作的名字，和键表认出的动作进同一个门（actions.ts）
//   · drag(id, dx, dy)：拖了一个可以拖动的控件，这一下挪了多少（不是命令，不进动作的门）。view.orbit = 环绕、view.pan = 平移、view.zoom = 上下拖缩放；手势里照旧能拖。
// 藏在后面的规矩：
//   · 提示行只有这里一个说话的：status.text = 这里刚说的那一句，底座又说话了（提示、锁、打数、手势起止变了）就让位给底座的提示。
//   · 进着哪把快捷工具明写在项的 state 和 shortcutTool 那一栏里（底座的 state.shortcutTool）；那一格的 id = shortcutTool.exit，点了 = 退出快捷工具。点左栏任何一格也先退出（UX 表第 40 件）。
//     撤销钮灰不灰 = fixed 里那两项的 disabled。
//   · 右键弹出：底座问工具交的那一份（项带着函数）留在这里，交出去的项只有数据。点菜单里的一项 = 这一份作废；点上面一排钮里的一项 = 留着（扩一圈可以连按）。
//     菜单里进快捷工具的那几行（动作名 modal:…，UX 表第 42 件的「快捷工具」一节）：起手那一下的设备 = 打开这个菜单的那一下的设备（鼠标右键 = 「在光标处马上起手」，
//     笔 / 手指长按 = 「出把手」；UX 表第 41 件，user 11-30「长按的右键也有快捷工具，但是如果系统判断你不是用鼠标和快捷键进的，快捷工具加一个助残gizmos」）。
//   · 「手上的工具」只有这里写（工作台 AppState 的 tool 键 + 底座的 setTool）。
// 输入那一侧只有 kernel.input 这一个口（UX 表第 36 件，2026-12-02）：输入抽象层交出来的键、工具指针、视角手势、右键都从这里进，app 壳不直接叫底座。
//   · 视角（输入模块施工单第 13 刀，2026-12-11）：输入模块交「视角」音位（input.look），这里只定交不交给摄像机模块（src/user-space/camera/），转 / 平移 / 缩放归它。
//     现在一律交；画画的一笔当中不动相机、步行模式要认领视角，到时候在 input.look 里认（原来是设备层问 cameraLocked / look，新程序没接）。
//     没被认领的滚轮缩放、右上角的拖柄也经摄像机模块。
//   · 一下键归谁在这里一处定，先后：弹出的东西（只接 Esc）→ 手势里的工具（ToolGesture.key）→ 键表（认出的动作和 act 进同一个门）→ 底座（锁轴、打数、回车、Esc 取消）。
//     键表的上下文在这里拼。排在这之前的三样（输入法、文本框、开着的面）归输入抽象层和输入闸，到不了这里。
//   · 滚轮（2026-12-02）：一下滚轮归谁，先后：手势里的工具（ToolGesture.wheel：倒角和创建圆的段数）→ 手上那把工具（手势的、快捷工具、模式工具）在配置表里标着 wheel 的那一格
//     （环切的几刀：切之前悬停、Ctrl+R 进着快捷工具时也改得到；照 ui.set 的规矩，手势外 = 常驻、手势里 = 只管这一下；PageUp / PageDown 同，排在键表前面）→ 软选择的半径（手势那把工具读软选择、软选择开着、
//     没按 Ctrl / Alt；照 Blender，user 12-02「要」；一格 = 一下 ] / [，和键表的动作进同一个门）→ 交给摄像机模块朝光标缩放。
//   · 指针：补上这一刻的相机和视口再交给底座；光标最后的位置记在这里（键盘起手的起点、小菜单弹在哪、手势里补一帧）。
// 工具仪表盘和马后炮（UX 表第 43 件，2026-12-02）：
//   · display.toolConfig：主人 = 手势的那把 / 进着的快捷工具 / 手上的模式工具（同键表的上下文）；露哪几格照声明（optionEntries：shownWhen、when；上下文 = 工作台 + actions.optionContext()），
//     照声明的 pinned 分成快捷按键面板、推子组、条上三串，不在条上的进「…」；值 = 配置，手势里改过的照空心那一份。
//   · 马后炮模块（./last-step-edit.ts）住这里：底座落定时交出 state.lastStepEdit → offer；底座收回（起新手势、换工具）→ dismiss；文档变了 → check（最上面不是那一步了 = 收起）。
//     展开、折叠、关掉 = act 的三个保留 id；改值 = set(LAST_STEP_EDIT_GROUP, …)，说的话进提示行。
// 弹窗（绘制工单第 20 刀，2026-12-12）：一条即时命令跑之前先填参数。模块 = ./dialog.ts，住这里（一个子状态）；开着 = 文档里一个开着的手势，不经底座。
//   · 开：项声明了 dialog（actions.item → openDialog）。开的时候马后炮、弹出的东西都收起。
//   · 它开着时这里拦的（规矩只在这个文件）：「确定」「取消」两个音位先归它（排在那一串最前）；别的键不接；指针不交给底座、按在视口上的那一下吃掉、右键不弹；
//     滚轮只缩放相机；act 只收它的确定、取消和视图方块的那三样，set 只收它的参数和挪窗，list 不收——不收的在提示行说一句。右上角的拖柄（drag）、视角照常。
//   · 改一格 = set(DIALOG_GROUP, …)；display.dialog 那一栏 = 标题、几节、确定、取消。
// 文档的口（上岸表第 132 件，2026-12-02）：新建、打开、保存、导出一份副本、改名不在这里做——一份文档的生命周期住 app 壳（src/systems/document-lifecycle/document-lifecycle.ts），
//   比这个内核活得长（换一份文档 = 这个内核关掉、照新的一份再开一个）。壳递进来一个口 deps.document：state() = 名字、家、改过没存、刚才那件事说的一句；
//   这里把它算成 display.document 那一栏（保存钮上的话、☰ 里的几项），把 doc.* 这几个动作（界面点的、键表认出的 Ctrl+S / Ctrl+O）原样交回 act。
//   那边说的一句经这里进提示行（提示行只有这里一个说话的）。
// 画面上的标记（吸附点、引导线、预选、手柄、框选的框）不经这个文件：底座的 base.marks → 交互外围的翻译 periphery/marks.ts → 画风（画面的口，UX 表第 37 件）。
// 这个文件只管规则；翻译这一类功能在交互外围，把几块装起来在 assembly.ts（user 12-02）。这个文件不 import 那两处。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import { MODIFIERS_PAGE } from "./object-sections/modifiers.ts";
import type { AssetDoc, Guid } from "../../document-model/asset-workpiece/index.ts";
import { IMAGE_MAPPING, readImageMapping } from "../../systems/paint/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import { GESTURE_CANCEL, GESTURE_FINISH, GESTURE_SECONDARY, type PointerSample, type RawPointerSample, type SelectionWindowItem, type YesNoQuestion } from "../tools/tool.ts";
import { createMenuLayers, type ConfirmCancelInput, type EntryDevice, type InputReceiver, type InputSample, type MenuLayers, type MenuTicket, type SampledView } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { openLayerPath } from "./layer-path.ts";
import { ACTIVE_PATH, HIERARCHY_EXPANDED, HIERARCHY_MERGED, MODE, PAINT_LAYER_GUID, PAINT_LAYERS_COLLAPSED, PAINT_TARGET, TOOL, type EditAidTier, type FloatWindowState } from "../workbench/keys.ts";
import { activePath, readActivePath } from "./active-path.ts";
import { openWindowPlaces } from "./window-places.ts";
import { openColorPanel } from "./color-panel.ts";
import { SNAP_GROUP, SNAP_LOCK } from "../workbench/config-groups.ts";
import { MENU_TABS, RAIL_FIXED, RAIL_FIXED_FOLD, RAIL_GROUPED, RAIL_LABELS, RAIL_MEMBERS, RAIL_SHORTCUT } from "../../controller/placement.ts";
import { toolFace } from "../../controller/tool-faces.ts";
import type { ModeId, Tool as ToolId } from "../../controller/ids.ts";
import { AXIS_EDIT_TOGGLE, AXIS_LOCK_DISCLOSURE, optionEntries, optionGroup, storedKey, toolRow, wheelOption, type OptionDef, type OptionPinned, type OptionValue } from "../../controller/tool-options.ts";
import { chordOf, documentBinding, keyTextOf, resolveKey, resolvePhoneme, toolKeyTextOf, type KeyContext } from "../../controller/keymap.ts";
import { openCamera } from "../camera/index.ts";
import { worldPerPx, type OrbitCamera, type Viewport } from "../../view/camera.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { openActions, type InteractionDoc, type MenuRow } from "./actions.ts";
import { openLastStepEdit, type LastStepEditDoc } from "./last-step-edit.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import { defaultImagePlace, imageImportStep } from "./image-import-step.ts";
import type { ImageImport } from "../../image-import/index.ts";
import { type ModelImport, modelImportStep } from "./model-import-step.ts";
import { fmtLen } from "../../controller/units.ts";
import { openDialogModule, type DialogDoc } from "./dialog.ts";
import { openImageReadier } from "./ready-images.ts";
import { assetLabel } from "./asset-name.ts";
import { openFieldDrag, type FieldStepSaid } from "./field-drag.ts";
import { openHierarchyList, type HierarchyDeps } from "./lists/hierarchy.ts";
import { openResourcesList } from "./lists/resources.ts";
import { PAINT_LAYERS_MERGE_DOWN, openPaintLayersList } from "./lists/paint-layers.ts";
import type { ColorNaming } from "./lists/layer-split.ts";
import { paintUvReadout } from "./paint-uv-readout.ts";
import type { InteractionList } from "./lists/list.ts";
import { openObjectWindow, type ObjectWindowDeps } from "./object-window.ts";
import { openViewSettings } from "./view-settings.ts";
import { partSections } from "./object-sections/part.ts";
import { modifierSections } from "./object-sections/modifiers.ts";
import { paintSections } from "./object-sections/paint.ts";
import { openModeBar, toolOnEntering } from "./mode-bar.ts";
import { EYEDROPPER, PAINT_ERASER, PAINT_PEN, PAINT_TOGGLE_ERASER } from "../tools/paint/brush.ts";
import { PAINT_MERGE_DOWN, PAINT_SIZE_BIGGER, PAINT_SIZE_SMALLER } from "../../controller/keymap.ts";
import { COLOR_PANEL_FOLLOW_KEY, COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, COLOR_WINDOW, colorTargetOf, EXPORT_MENU, HIERARCHY_LIST, HIERARCHY_WINDOW, LIST_GROUP, LIST_PAGES, PAINT_LAYERS_LIST, RESOURCES_LIST, type ListDisplay, OBJECT_GROUP, OBJECT_WINDOW, WINDOW_PLACE_GROUP, windowPlaceOfKey, AXIS_EDIT_GROUP, DISCLOSURE_GROUP, LAST_STEP_EDIT_DISMISS, LAST_STEP_EDIT_FOLD, LAST_STEP_EDIT_GROUP, LAST_STEP_EDIT_OPEN, DIALOG_CANCEL, DIALOG_CONFIRM, DIALOG_GROUP, TOOL_GUARD_CONSENT, type DialogDisplay, type DocumentDisplay, type InteractionActionItem, type LastStepEditDisplay, type ToolConfigDisplay, type InteractionField, type InteractionDisplay, type InteractionDisplayColumn, type InteractionPopup, type PagePin, type InteractionUiInterface, type RailGroup } from "./ui-interface.ts";
import type { PickHit } from "../../systems/pick/index.ts";

export interface InteractionKernel {
  /** 交互内核和界面之间的抽象接口：界面零件只拿这一样。 */
  readonly ui: InteractionUiInterface;
  /** 输入那一侧唯一的口：输入抽象层交出来的全部（src/user-space/input-abstraction 的 InputReceiver）。 */
  readonly input: InputReceiver;
  close(): void;
}
/** 文档的口：app 壳里文档的生命周期交给交互内核的三样（上岸表第 132 件）。 */
/** 这一页上的浮窗的口（2026-12-03；参考小窗）：窗不归交互管，住 app 壳，比这个内核活得长。这里只把它们算成 display.windows 那一栏、把点的那一下原样交回 act；
 *  窗里面是什么、开了做什么这里不知道。 */
export interface PageWindowsPort {
  /** 每扇窗一项（id 交回 act；state "on" = 开着）。 */
  items(): readonly InteractionActionItem[];
  /** 开一本账：take() = 上次取过以后 items 变过没有。 */
  cursor(): { take(): boolean; close(): void };
  act(id: string): void;
  /** 这扇窗眼前的样子（存进工作台的视图；2026-12-09）。 */
  state(id: string): FloatWindowState;
  /** 照存着的样子开、摆（文档装上时；不算人动的，不叫变了）。 */
  restore(id: string, s: FloatWindowState): void;
  /** 吸管（2026-12-17）：true = 正拿着吸管，窗里按下就取色；false = 窗照平常。 */
  sampling(on: boolean): void;
  /** 窗里取到颜色时叫谁（只接一个；null = 不接）。color = "#rrggbb"，null = 那里没有颜色；done = 松手了（按住挪的时候每挪一下叫一次，最后一次 done）。 */
  onColor(fn: ((color: string | null, done: boolean) => void) | null): void;
}
/** 导入图片的口（导入工单第一期第 3 刀，2026-12-18）：三个入口（选文件、粘贴、拖进来）住 app 壳，读字节、解码都在那边；
 *  一张图解好码、开成一次导入（导入模块的 ImageImport）之后交给这里注册的那一个，这里开弹窗。换一份文档 = 这个内核关掉时注销，下一个内核再注册。 */
export interface ImageImportPort {
  /** 粘贴（统一的键 paste 落在主视口上 = edit.paste）：读剪贴板里的图。读到了经 onImport 交回来；没有图、读不了 = 那一头自己说。 */
  paste(): void;
  /** 一次导入到了交给谁（只接一个；null = 不接，到了的那一头自己 close）。 */
  onImport(fn: ((imp: ImageImport) => void) | null): void;
}
/** 导入模型的口（模型进出工单第 4 刀，2026-12-29）：选文件、拖进来住 app 壳，读好了交给这里注册的那一个。换文档时的注销同上。 */
export interface ModelImportPort { onImport(fn: ((model: ModelImport) => void) | null): void }
export interface DocumentPort {
  state(): {
    /** 带后缀的文件名。 */
    readonly name: string;
    /** 家：硬盘上的文件、还没有家、图库里的一份（上岸表第 137 件）。 */
    readonly home: "file" | "none" | "library";
    /** 图库：off = 这一页没有图库；none = 有、还没挂（没登录网盘、没选文件夹）；attached = 挂着。 */
    readonly library: "off" | "none" | "attached";
    /** 家在图库里时最近一次存传上去没有；别的 = null。 */
    readonly pushed: boolean | null;
    readonly dirty: boolean;
    /** 新建之后一笔没动。 */
    readonly blank: boolean;
    /** 刚才那件事说的一句（n 每说一句换一个数）。 */
    readonly note: { readonly n: number; readonly text: string } | null;
    /** 修改锁（上岸表第 134 件）：none = 不归锁管；locked = 锁着；unlocked = 这一次打开解着。 */
    readonly lock: "none" | "locked" | "unlocked";
    /** 锁着时人按了存、被拒的次数。 */
    readonly lockFlash: number;
    /** 这一份里有没有程序没读、原样带着的东西（有 = ☰ 里出「带着的东西…」；文件协议收尾工单第 5 刀）。 */
    readonly carried: boolean;
    /** 有没有文件可以回（回到文件的样子；上岸表第 154 件）。 */
    readonly revertable: boolean;
    /** 加密：off = 这一页没有加密；sealed = 加密的；plain = 不是（上岸表第 139 件）。 */
    readonly crypt: "off" | "sealed" | "plain";
    /** 图库里的作品、同步库管锁：能存一版（上岸表第 138 件）。 */
    readonly versions: boolean;
  };
  /** take() = 上次取过以后 state 变过没有（改过没存跟着文档变的不算）。 */
  cursor(): { take(): boolean; close(): void };
  /** 做一个文档的动作（DOCUMENT_ACTIONS 里的 id）。做成没成从 state().note 出来。 */
  act(id: string): void;
  /** 读不了的数据（大纲窗那一页，2026-12-10）：一样一行；清掉 / 放回一行。做成没成从 state().note 出来。 */
  carried(): readonly { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null; readonly cleared: boolean }[];
  carriedToggle(id: string): void;
}
/** 文档的动作：界面点的和键表认出的都原样交给文档的口。 */
const DOCUMENT_ACTIONS: ReadonlySet<string> = new Set(["doc.new", "doc.open", "doc.save", "doc.export_copy", "doc.rename", "doc.unlock", "doc.lock", "doc.gallery", "doc.into_gallery",
  "doc.revert", "doc.encrypt", "doc.decrypt", "doc.save_version", "doc.unlock_with_version"]);
/** 页面这一级的动作（☰ 里文档那几项之外的：导入导出、设置、口令、开发者、帮助；2026-12-09 加的）：壳递，原样交回。 */
export interface PageMenuPort {
  /** ☰ 里的项（id 交回 act；在哪一页照 tab = 放置表 MENU_TABS 的 id，分段照 sectionBefore；灰着的写 disabled）。 */
  items(): readonly InteractionActionItem[];
  /** 开一本账：take() = 上次取过以后 items 变过没有。 */
  cursor(): { take(): boolean; close(): void };
  act(id: string): void;
}
/**
 * 开着的菜单（输入模块施工单第 29 刀，2026-12-17）：开着哪几层、什么时候收的规矩在输入闸那一份（input-abstraction/menu-layers.ts），这里弹出的那一页也是其中一层。
 * popupContains = 一下按下落在画出来的那一页上吗（页由界面那一侧画；落点对这里不透明）。
 */
export interface OpenMenusPort { readonly layers: MenuLayers; popupContains(where: unknown): boolean }
export interface InteractionKernelDeps {
  readonly doc: InteractionDoc & LastStepEditDoc & DialogDoc & HierarchyDeps["doc"] & ObjectWindowDeps["doc"];
  readonly scene: Guid;
  readonly base: ToolBase;
  readonly wb: Workbench;
  readonly snap: ReturnType<typeof openSnapCache>;
  /** X 光开没开（拾取不判遮挡）：交互的组装递，和递给底座的是同一个口；原样转给动作门。 */
  readonly xray: () => boolean;
  /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。 */
  readonly softEdgesVisible?: (path: readonly string[]) => boolean;
  /** 底座里登记了的工具。 */
  readonly registered: ReadonlySet<string>;
  /** 有模式工具的变体的工具类型（上得了左栏、拿得起来的）。 */
  readonly modeTools: ReadonlySet<string>;
  /** 拿在手上（或者进着它的快捷工具）时光标换成这把工具的那一张的工具类型：模式工具不是带把手的那两种（①a ①b 用箭头），或者只有快捷工具的变体（G R S）。
   *  （2026-12-10 Claude Opus 5.5：以前只看模式工具是不是直接指令式，G R S 进来时光标不换。） */
  readonly cursorTools: ReadonlySet<string>;
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  /** 现在的相机（只读；壳从工作台的视图照出来的那一份）。 */
  readonly camera: () => OrbitCamera;
  readonly vp: Viewport;
  /** 页面 ↔ 屏：交给二维界面的位置（钉子、拖柄的挪动量）在这里换，界面只见 CSS 像素。 */
  readonly screen: ScreenPlacement;
  /** 文档的口。 */
  readonly document: DocumentPort;
  /** 这一页上的浮窗的口。不给 = 没有。 */
  readonly windows?: PageWindowsPort;
  /** 页面这一级的动作（☰ 里文档那几项后面）。不给 = 没有。 */
  readonly pageMenu?: PageMenuPort;
  /** 开着的菜单（点外面关）。不给 = 自己一份，只有这里弹出的那一页（按下一律算在它外面）。 */
  readonly menus?: OpenMenusPort;
  /** 导入图片（导入工单第一期第 3 刀）。不给 = 粘贴照旧说还没做。 */
  readonly imageImports?: ImageImportPort;
  /** 导入模型（模型进出工单第 4 刀）。不给 = 没有。 */
  readonly modelImports?: ModelImportPort;
  /** 导入的图生在这一层的原点、直接落定、马后炮里改（导入工单第一期第 5 刀）。不给 = 照第 3 刀开弹窗（测试用）。 */
  readonly imageLandsAtOrigin?: true;
  /** 给颜色起名（按颜色拆图层：新图层的名字 = 色名）；不给 = 名字写 #rrggbb。 */
  readonly colorNaming?: ColorNaming;
  /** 编辑辅助的「自动」在现在的画风里是哪一档；null = 画面没有像素化，几档一个样子。规矩归画风的函数，总接线递。不给 = 只写「自动」。 */
  readonly autoTier?: () => { readonly gizmo: Exclude<EditAidTier, "auto">; readonly element: Exclude<EditAidTier, "auto"> } | null;
}

const COLUMNS: readonly InteractionDisplayColumn[] = ["rail", "shortcutTool", "shiftKey", "fixed", "popup", "page", "pointerIcon", "pointerBadge", "pointerBlocked", "toolGuard", "status", "refused", "chrome", "viewNavigation", "toolConfig", "lastStepEdit", "dialog", "document", "windows", "lists", "object", "places", "viewSettings", "mode", "layerPath", "colorPanel"];
/** 右上角的两个拖柄（可以拖动的控件）。 */
const VIEW_HANDLES = [
  { id: "view.pan", label: uiText("平移（按住拖）", "Pan (drag)"), icon: "hand" },
  { id: "view.zoom", label: uiText("缩放：点一下 = 有选区缩放到选区、没有就缩放到这一层；按住上下拖 = 缩放", "Click to frame selection or level. Drag vertically to zoom"), icon: "zoom", tap: "view.zoomTap" },
] as const;
/** 左栏底部快捷工具那一格交回的 id：点了 = 退出快捷工具（UX 表第 40 件）。 */
const SHORTCUT_TOOL_EXIT = "shortcutTool.exit";
const RAIL_SHORTCUT_ITEM = "rail.shortcut:";   // 左栏上叫快捷工具的变体的那一格的 id（放置表 RAIL_SHORTCUT）
/** 右键里「物件设置」那两项交回的动作名（项在 src/user-space/tools/context-menu.ts）：点在部件上 = 盯着 Active 的那一份；点在空处 = 盯着现在在的这一层。 */
const OBJECT_POINT_ACTIVE = "object.pointActive", OBJECT_POINT_LAYER = "object.pointLayer";
/** 跟着选区的小页上的钮交回的 id 的开头，后面跟着动作的名字。 */
const PAGE_ITEM = "page:";
/** 弹窗开着时提示行的按键提示。 */
const DIALOG_KEYS = [{ keys: uiText("回车", "Enter"), does: uiText("确定", "OK") }, { keys: "Esc", does: uiText("取消", "Cancel") }] as const;
/** 工具交的项灰着但没说为什么时写的那一句。 */
const DISABLED_NO_REASON = uiText("现在用不了", "Unavailable");
/** 键表里「粘贴」落在主视口上的动作名（src/controller/keymap.ts）。 */
const EDIT_PASTE = "edit.paste";

export function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel {
  const { doc, scene, base, wb, registered, modeTools, cursorTools } = deps;
  /** 现在在哪一层：只问 active-path.ts 的那一处读法（视图里存着的那一格上走得通的最长一段）。 */
  const layerPath = (): readonly string[] => activePath(doc.reader, wb, scene);
  /** 上一次看的时候，存着的那条路是不是有几段走不通（active-path.ts 的 cut）。从通到不通的那一下在提示行说一句（user 2026-12-14：「说」）。 */
  let pathCut = readActivePath(doc.reader, wb, scene).cut;
  /** 打开右键弹出的那一下的设备（右键 = 鼠标；长按 = 笔、手指）：菜单里进快捷工具的那几行照它定进法（UX 表第 41 件）。 */
  let contextDevice: EntryDevice = "mouse";
  let open = true;
  const bc = base.cursor(), ac = wb.appState.cursor(), vc = wb.view.cursor(), cc = wb.config.cursor(), dc = doc.subscribeChanges({ json: true, tables: true });
  bc.take(); ac.take(); vc.take(); cc.take(); dc.take();
  /** 文档的口的账；noteSeen = 已经进过提示行的那一句的号（这个内核开起来之前说的不再说）。 */
  const pc = deps.document.cursor(), wnc = deps.windows?.cursor() ?? null, pmc = deps.pageMenu?.cursor() ?? null;
  let noteSeen = deps.document.state().note?.n ?? 0;
  /** 马后炮模块（UX 表第 43 件）。 */
  const lastStep = openLastStepEdit(doc, (q, run) => askYesNo(q, () => { const said = run(); if (said) say(said); }));
  /** 弹窗模块（绘制工单第 20 刀）。 */
  const dialog = openDialogModule(doc);
  /** 这里刚说的那一句；底座又说话了 = null。 */
  let note: string | null = null;
  let chromeHidden = false;
  /** 弹出的东西：交出去的那一份 + 留在这里的每一项点了做什么（true = 做完这一份作废）。 */
  let popup: { shown: Omit<InteractionPopup, "pin" | "anchor">; /** 钉在清单的一行上（清单里右键一行）；null = 钉在 at。 */ anchor: InteractionPopup["anchor"]; /** 钉在世界里的哪一点（弹的那一刻光标下的那条视线上、相机看着的那个深度）。 */ at: Pt3; run: Map<string, { go(): void; closes: boolean }>; fromBase: number | null } | null = null;
  let popupN = 0;
  let stale = true;
  const cursors = new Set<{ changed: Set<InteractionDisplayColumn> | null }>();

  const say = (text: string): void => { bc.take(); note = text; refused = null; stale = true; };
  /** 做不了：照样进提示行，另外记成「做不了」（display.refused；界面照它把提示行换成警告的样子、闪一下）。 */
  let refused: { n: number; text: string } | null = null, refusedN = 0;
  const refuse = (text: string): void => { say(text); refused = { n: ++refusedN, text }; };   // 先把底座到这一刻为止的变动取掉：之后底座再变才让位
  /** 要用的画先解开（./ready-images.ts）。 */
  const images = openImageReadier(doc.reader, (image, why) => { stale = true; if (why !== null) refuse(uiText(`图「${assetLabel(doc.reader, image)}」解不开（${why}）`, `Image “${assetLabel(doc.reader, image)}” cannot be loaded (${why})`)); });
  /** 现在这一层的定义的画都解开：手势改的是这一层，等不了异步；这一层没有面、藏着时显示不会替它解。 */
  const readyLayerImages = (): void => {
    const asset = actions.layerAsset();
    if (asset !== null) for (const m of readImageMapping((doc.reader.find(asset, []) as AssetDoc | undefined)?.[IMAGE_MAPPING])) if (m.image !== null) images.state(m.image as Guid);
  };
  const modeNow = (): ModeId => wb.appState.get(MODE, scene) as ModeId;
  const labelOf = (mode: ModeId, t: string): string => RAIL_LABELS[mode]?.[t as ToolId] ?? toolFace(t).label;
  /** [ ]：手上的画笔 / 橡皮现在露着的那一格大小（普通的笔 = 屏幕像素，乘除 1.25；一格一格的笔 = texel，加减 1）。别的工具 = 说一句。 */
  const stepBrushSize = (dir: 1 | -1): void => {
    const t = base.state.shortcutTool ?? base.state.tool;
    if (t !== PAINT_PEN && t !== PAINT_ERASER) { say("[ ] 调画笔、橡皮的大小：先拿起画笔或橡皮"); return; }
    const e = optionEntries(t, toolRow(t, (g, k) => wb.config.get(g, k) as OptionValue), { mode: modeNow(), ...actions.optionContext() }).find((x) => x.key === "size" || x.key === "pixelSize");
    if (!e || e.def.kind !== "number") return;
    const now = Number(e.value), next = e.key === "pixelSize" ? now + dir : Math.round(dir > 0 ? Math.max(now + 1, now * 1.25) : Math.min(now - 1, now / 1.25));
    const v = Math.max(e.def.min, Math.min(e.def.max, next)), g = optionGroup(t, e.key)!;
    if (!base.setOption(g, e.key, v)) wb.config.set(g, storedKey(g, e.key), v);
    say(`大小 ${v}${e.def.unit ? ` ${e.def.unit}` : ""}`); stale = true;
  };
  const pickTool = (t: string): void => {
    if (base.state.shortcutTool) base.exitShortcutTool();   // 点左栏任何一格 = 退出快捷工具（点的是别的模式工具就同时换过去；UX 表第 40 件）
    if (!registered.has(t)) { say(`${labelOf(modeNow(), t)}：还没做`); return; }
    if (!modeTools.has(t)) { say(`${labelOf(modeNow(), t)}：只有快捷工具，左栏上拿不了`); return; }   // 移动 / 旋转 / 缩放：只有快捷工具的变体（G / R / S）
    wb.appState.set(TOOL, t, scene);
    if (t !== base.state.tool) base.setTool(t);
    stale = true;
  };


  /** 拿着吸管没有（告诉浮窗的那一份）。 */
  let sampling = false;
  /** 浮窗里正按着取色（从按下到松手）；entered = 没拿吸管（手指长按），这一下替人进的吸管。 */
  let windowPick: { readonly entered: boolean } | null = null;
  /** 浮窗里指着一个颜色：当成吸管的一下指针交给底座（按下、拖、松手），取什么、写到哪、说什么、退不退都归吸管，和指在模型上同一条路。这里不写颜色。 */
  const colorFromWindow = (color: string | null, done: boolean): void => {
    if (!open) return;
    const at = (kind: "dragStart" | "drag" | "release"): Parameters<ToolBase["pointer"]>[0] =>
      ({ x: -1, y: -1, t: performance.now(), device: "touch", pressure: 0, mods: { shift: false, ctrl: false, alt: false }, ...viewNow(), kind, clicks: 1, motion: "drag", windowColor: color });
    const holding = (): boolean => (base.state.shortcutTool ?? base.state.tool) === EYEDROPPER;
    if (!windowPick) {
      if (done || dialog.now() || fieldDrag.open || base.state.gesture) return;   // 一笔没画完、弹窗开着：不接
      if (modeNow() !== "paint") { say(uiText("绘制模式里才能取颜色", "Switch to Paint to pick colors")); return; }   // 吸管只在绘制模式里有
      const entered = !holding();
      if (entered) base.enterShortcutTool(EYEDROPPER, at("dragStart"), undefined, "touch");
      windowPick = { entered };
      base.pointer(at("dragStart"));
    } else if (holding()) base.pointer(at(done ? "release" : "drag"));   // 中途取消了、换了工具 = 这一下余下的不算
    if (done) {
      if (windowPick.entered && base.state.shortcutTool === EYEDROPPER) { const why = base.state.hint; base.exitShortcutTool(); say(why); }   // 长按没取到：替人进的吸管收掉
      windowPick = null;
    }
    stale = true;
  };
  deps.windows?.onColor(colorFromWindow);

  /** 一次导入到了（导入工单第一期第 3 刀）：照它开一份「一次导入」（./image-import-step.ts）、开弹窗；确定落定了 = 同一份交给马后炮接着改。
   *  原图跟着那一份走：弹窗、马后炮放手时叫它的 release。开不了（弹窗开着、手上一下没做完、场景读不出来）= 当场放掉、说为什么。 */
  const startImport = (imp: ImageImport): void => {
    const owner = open ? actions.layerAsset() : null;
    if (!owner) { imp.close(); if (open) refuse("导入图片：现在没有能放进去的一层"); return; }
    const edit = imageImportStep({ imp, owner, mint: () => crypto.randomUUID() });
    if (deps.imageLandsAtOrigin) {   // 第 5 刀（user 12-18：生在这一层的原点，大小在马后炮里调）：直接落定一步，交给马后炮
      if (base.state.gesture || dialog.now() || fieldDrag.open) { edit.release?.(); refuse("导入图片：手上一下没做完"); return; }
      const sc = readEditorScene(doc.reader, scene), lp = layerPath(), t = sc ? doc.occurrences(sc.root) : null, id = t ? t.occurrence(lp) : undefined;
      const M = t && id !== undefined ? t.matrix(id) : lp.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null;
      if (!M) { edit.release?.(); refuse("导入图片：现在这一层读不出摆在哪"); return; }
      const d0 = defaultImagePlace(deps.camera().snapshot(), deps.vp, M, edit.aspect);
      const before = doc.topHistoryStep();
      try { doc.runGesture(edit.place(d0.place, d0.width), { label: edit.title }); }
      catch (e) { edit.release?.(); refuse(`导入图片：没做成（${e instanceof Error ? e.message : String(e)}）`); return; }
      if (doc.topHistoryStep() === before) { edit.release?.(); refuse("导入图片：没做成"); return; }
      menus.closeAll(); setPopup(null);
      lastStep.offer(doc.topHistoryStep(), edit);
      say(d0.onScreen ? "导入了图片，在这一层的原点：马后炮里改摆法、原点、大小" : "导入了图片，在这一层的原点（现在不在视野里）：马后炮里改摆法、原点、大小");
      stale = true;
      return;
    }
    const no = dialog.open(edit, () => { lastStep.offer(doc.topHistoryStep(), edit); stale = true; });
    if (no !== null) { edit.release?.(); refuse(no); return; }
    lastStep.dismiss(); menus.closeAll(); setPopup(null);
    say("导入图片：改参数，画面跟着变；回车确定，Esc 取消");
    stale = true;
  };
  deps.imageImports?.onImport(startImport);

  /** 一份读好的模型到了（模型进出工单第 4 刀）：在这一层的原点落定成一步，交给马后炮（./model-import-step.ts）。做不了 = 当场放掉、说为什么。 */
  const startModelImport = (model: ModelImport): void => {
    const name = uiText("导入模型", "Import model"), owner = open ? actions.layerAsset() : null;
    if (!owner) { for (const x of model.images.values()) x.close(); if (open) refuse(uiText("导入模型：现在没有能放进去的一层", "Import model: nowhere to put it")); return; }
    const edit = modelImportStep({ model, owner, mint: () => crypto.randomUUID() }), no = (why: string): void => { edit.release?.(); refuse(uiText(`${name}：${why}`, `${name}: ${why}`)); };
    if (base.state.gesture || dialog.now() || fieldDrag.open) { no(uiText("手上一下没做完", "finish the current action first")); return; }
    const before = doc.topHistoryStep();
    try { doc.runGesture(edit.first(), { label: edit.title }); }
    catch (e) { console.error("model import failed", e); no(e instanceof Error ? e.message : String(e)); return; }
    if (doc.topHistoryStep() === before) { no(uiText("没做成", "nothing was added")); return; }
    menus.closeAll(); setPopup(null);
    lastStep.offer(doc.topHistoryStep(), edit);
    model.landed(edit.notes);
    const size = edit.size.map((x) => fmtLen(x, 2)).join(" × ");
    say(uiText(`导入了「${model.parsed.name}」，${size}，在这一层的原点：马后炮里改单位、朝向、原点`, `Imported ${model.parsed.name}, ${size}, at the origin of this level. Change unit, axes and origin in Last step`));
    stale = true;
  };
  deps.modelImports?.onImport(startModelImport);

  /** 开一扇弹窗：照这一份先填参数。开不了 = 提示行说为什么。 */
  const openDialog = (edit: Parameters<typeof dialog.open>[0], afterDone?: () => void): void => {
    const no = dialog.open(edit, afterDone);
    if (no !== null) { refuse(no); return; }
    lastStep.dismiss(); menus.closeAll();
    say((englishUI ? `${edit.title}: Preview changes` : `${edit.title}：改参数，画面跟着变`));
  };
  /** 一格字段正改着、手还没松（set 的 changing）。 */
  let fieldChanging = false;
  /** 做之前问一句 yes / no（绘制工单第 66 刀；一扇没有参数的弹窗）。手还没松 = 不弹，只说一句：松手那一下那一家会再问一次。 */
  const askYesNo = (q: YesNoQuestion, run: () => void): void => {
    if (fieldChanging) { refuse(`${q.title}：${q.text.replace(/要继续吗？$/, "松手之后问要不要继续")}`); return; }
    const no = dialog.ask(q, run);
    if (no !== null) { refuse(no); return; }
    menus.closeAll(); stale = true;
    say(q.text.split("\n", 1)[0]);   // 下面几行（清理的名单）只在弹窗里
  };
  /** 弹窗开着：别的交互操作项、别的字段、清单都不收，说一句。 */
  const heldByDialog = (): boolean => { const n = dialog.now(); if (!n) return false; refuse(`先确定或者取消「${n.title}」`); return true; };
  /** 弹窗开着时 act 照收的：视图方块的那三样（只写视图）。 */
  const actsDuringDialog = (id: string): boolean => id === COLOR_WINDOW || id.startsWith("view.axis:") || id === "view.toggleProjection" || id === "view.zoomTap";

  // ---------- 钉在三维位置上的页（弹出的东西、跟着选区的小页；UX 表第 74 件）----------
  /** 钉子：世界里的球，加上照这一刻的相机和视口算的屏幕上的样子。相机（工作台的视图）变了、视口大小变了都会重算 display（pull）。 */
  const pinOf = (c: Pt3, radius: number, extent?: readonly Pt3[]): PagePin => {
    const cam = deps.camera(), s = cam.project(c, deps.vp), k = radius > 0 ? worldPerPx(cam, deps.vp, c) : null;
    let rect: { left: number; top: number; right: number; bottom: number } | undefined;
    if (extent?.length) {   // 外框的角投到屏幕上取外框；有一个角在相机后面 = 不交（照点贴）
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, ok = true;
      for (const p of extent) { const q = cam.project(p, deps.vp); if (!q) { ok = false; break; } l = Math.min(l, q.x); r = Math.max(r, q.x); t = Math.min(t, q.y); b = Math.max(b, q.y); }
      if (ok) rect = { left: l, top: t, right: r, bottom: b };
    }
    const S = deps.screen, css = S.cssPerFeelPixel(), tl = rect && S.toCanvas(rect.left, rect.top), br = rect && S.toCanvas(rect.right, rect.bottom);
    return { center: [c.x, c.y, c.z], radius, screen: s ? { ...S.toCanvas(s.x, s.y), r: k && k > 0 ? (radius / k) * css : 0, ...(tl && br ? { rect: { left: tl.x, top: tl.y, right: br.x, bottom: br.y } } : {}) } : null };
  };
  /** 画布上的一点 → 世界里的一点：这一点的视线上、相机看着的那个深度。 */
  const worldAt = (x: number, y: number): Pt3 => {
    const cam = deps.camera(), r = cam.ray(x, y, deps.vp), dd = r.dir.x * r.dir.x + r.dir.y * r.dir.y + r.dir.z * r.dir.z || 1;
    const t = ((cam.target.x - r.origin.x) * r.dir.x + (cam.target.y - r.origin.y) * r.dir.y + (cam.target.z - r.origin.z) * r.dir.z) / dd;
    return { x: r.origin.x + r.dir.x * t, y: r.origin.y + r.dir.y * t, z: r.origin.z + r.dir.z * t };
  };
  let screenSeen = deps.screen.rev();
  // ---------- 弹出的东西 ----------
  const menus = deps.menus?.layers ?? createMenuLayers();
  let popupLayer: MenuTicket | null = null;
  /** 换一页、收掉：弹出的那一页和别的菜单一样是一层，登记在 menus 里；别处把它收了（Esc、按在外面、快捷键、开了别的菜单）= 这一份作废。 */
  const setPopup = (p: typeof popup): void => {
    popupLayer?.close(); popupLayer = null;
    popup = p; stale = true;
    if (p) popupLayer = menus.open({ label: "弹出的那一页", contains: (where) => deps.menus?.popupContains(where) ?? false, onClose: () => { popup = null; stale = true; } });
  };
  /** 键叫出来的小菜单：弹在光标最后的位置，没有 = 画布中间。 */
  const menu = (rows: readonly MenuRow[]): void => {
    const n = ++popupN, at = cursorAt(), run = new Map<string, { go(): void; closes: boolean }>();
    const items = rows.map((r): InteractionActionItem => {
      const id = `popup:${n}:${r.id}`;
      run.set(id, { go: r.run, closes: true });
      return { id, label: r.label, ...(r.icon ? { icon: r.icon } : {}), ...(r.hint ? { hint: r.hint } : {}), ...(r.disabled ? { disabled: r.disabled } : {}), ...(r.sectionBefore ? { sectionBefore: r.sectionBefore } : {}) };
    });
    setPopup({ shown: { n, where: "menu", bands: [], menu: items }, anchor: null, at: worldAt(at ? at.x : deps.vp.w / 2, at ? at.y : deps.vp.h / 2), run, fromBase: null });
  };
  // ---------- 光标最后的位置（输入那一侧递进来的最后一下：工具指针、右键、整个窗口上的挪动） ----------
  let last: InputSample | null = null;
  /** 现在的相机和视口，拍成快照（相机、视口在壳里都是原地改的同一个对象，不拍就会跟着变）。 */
  const viewNow = (): SampledView => ({ pf: deps.camera().snapshot(), vp: { ...deps.vp } });
  /** 交给底座的一下：相机和视口是采到这一下那一刻的，这里不补、不换（输入模块施工单第 31 刀）。 */
  const raw = (s: InputSample): RawPointerSample => ({ x: s.x, y: s.y, pf: s.pf, vp: s.vp, device: s.device, pressure: s.pressure, t: s.t, mods: s.mods });
  /** 光标停着的那个位置照现在的视角新采一下（光标的位置是真相，视角跟着现在走）。 */
  const resampled = (s: InputSample): InputSample => ({ ...s, ...viewNow() });
  /** 不是点也不是拖的一下（键盘起手的起点、右键菜单的位置）。 */
  const still = (s: InputSample): PointerSample => ({ ...raw(s), clicks: 1, motion: null });
  const cursorAt = (): PointerSample | null => (last ? still(resampled(last)) : null);
  /** 照光标最后的位置补一帧（软选择半径、滚轮改了工具的一格之后）：拖着 = 一下「拖」，等着 = 一下「悬停」；
   *  没有手势 = 一下「悬停」（2026-12-02：环切切之前滚轮改了几刀，悬停的预览要跟着重画）。 */
  const refresh = (): void => {
    const g = base.state.gesture;
    if (!last) return;
    const now = raw(resampled(last));
    if (!g) { base.pointer({ ...now, kind: "hover", clicks: 1, motion: null }); return; }
    if (g.phase === "wait") base.pointer({ ...now, kind: "hover", clicks: 1, motion: null }); else base.pointer({ ...now, kind: "drag", clicks: 1, motion: "drag" });
  };
  /** 摄像机模块（施工单第 13 刀）：视角音位、没被认领的滚轮、右上角的拖柄经它转 / 平移 / 缩放。 */
  const camera = openCamera({ camAct: deps.camAct, get vp() { return deps.vp; } });
  const actions = openActions({ doc, scene, base, wb, snap: deps.snap, xray: deps.xray, softEdgesVisible: deps.softEdgesVisible, registered, camAct: deps.camAct, vp: deps.vp, cursorAt, refresh,
    say, refuse, images, pickTool, menu, openDialog, ask: askYesNo, chromeHidden: () => chromeHidden, setChrome: (h) => { chromeHidden = h; stale = true; },
    offerLastStep: (step, edit) => { lastStep.offer(step, edit); stale = true; },
    repeatLast: (layer) => { const said = lastStep.repeat(layer); stale = true; return said; },
    typeIntoLastStep: () => { const ok = lastStep.typeInto(); if (ok) stale = true; return ok; } });
  /** 拖着改一格字段 = 一个开着的手势，松手落定成一步（UI 预制件工单第 2 刀，2026-12-16）。 */
  const fieldDrag = openFieldDrag({ doc, say, refuse });
  /** 各家 set 里交的一串调用：拖着 = 进那个手势；不然 = 照旧一步。 */
  const fieldStep = (calls: readonly ApiCall[], label: string, o?: FieldStepSaid): boolean => fieldDrag.step(calls, label, o) ?? actions.step(calls, label, undefined, o);
  /** 清单里右键一行：交给底座，点中的是什么已经知道（不在画布上拾取）；弹出来的钉在那一行上。 */
  const listContext = (list: string) => (hit: PickHit | null, row: string): void => {
    if (base.state.gesture) return;
    const before = base.state.selectionWindow?.n ?? null;
    contextDevice = "mouse";
    base.context(cursorAt() ?? still({ x: deps.vp.w / 2, y: deps.vp.h / 2, t: performance.now(), device: "mouse", pressure: 0, mods: { shift: false, ctrl: false, alt: false }, ...viewNow() }), { hit });
    if ((base.state.selectionWindow?.n ?? null) !== before) popupFromBase({ list, row });
  };
  /** 清单（2026-12-06）：一种视图一份，都是 lists/list.ts 那一个形状；这里只照名字接，不认识里面是什么。现在只有层级。
   *  所有清单同住一扇窗（接口的 LIST_PAGES），一次开着一页：listPage = 现在（上次）那一页。 */
  const lists: ReadonlyMap<string, InteractionList> = new Map([[HIERARCHY_LIST, openHierarchyList({ doc, scene, showModifiers: (path) => { objectWindow.pointPath(path, MODIFIERS_PAGE); stale = true; },
    layerPath, setLayerPath: (p) => { wb.view.set(ACTIVE_PATH, [...p], scene); },
    expanded: () => wb.view.get(HIERARCHY_EXPANDED, scene), setExpanded: (ids) => { wb.view.set(HIERARCHY_EXPANDED, [...ids], scene); },
    merged: () => wb.view.get(HIERARCHY_MERGED, scene), setMerged: (on) => { wb.view.set(HIERARCHY_MERGED, on, scene); },
    context: (hit, row) => listContext(HIERARCHY_LIST)(hit, row),
    step: fieldStep, say, refuse })],
    [PAINT_LAYERS_LIST, openPaintLayersList({ reader: doc.reader, layerAsset: () => actions.layerAsset(),   // 图层页（绘制工单第 33 刀）：点一行 = 写视图的 paint target 和点着的图层
      target: () => wb.view.get(PAINT_TARGET, scene), setTarget: (t) => { wb.view.set(PAINT_TARGET, t, scene); },
      pointedGuid: () => wb.view.get(PAINT_LAYER_GUID, scene), setPointed: (guid) => { wb.view.set(PAINT_LAYER_GUID, guid, scene); },
      collapsed: () => wb.view.get(PAINT_LAYERS_COLLAPSED, scene), setCollapsed: (guids) => { wb.view.set(PAINT_LAYERS_COLLAPSED, [...guids], scene); },
      canvas: () => { const p = base.premise(PAINT_PEN), c = p?.consent; return p ? { why: p.why, consent: c ? { label: c.label, ...(c.icon ? { icon: c.icon } : {}) } : null } : null; },   // 画笔这一刻的前提：没有画布 = 放它的那一颗 consent 钮（「创建画布…」），点了和工具护栏上那一颗同一条路
      runCreateCanvas: () => { const c = base.premise(PAINT_PEN)?.consent; if (!c) return; actions.item({ id: TOOL_GUARD_CONSENT, label: c.label, ...(c.calls ? { calls: () => c.calls!() } : {}), ...(c.dialog ? { dialog: () => c.dialog!() } : {}), ...(c.lastStepEdit ? { lastStepEdit: () => c.lastStepEdit!() } : {}), ...(c.afterDone ? { afterDone: () => c.afterDone!() } : {}) }); stale = true; },
      openDialog: (edit, afterDone) => { openDialog(edit, afterDone); stale = true; },
      ...(deps.colorNaming ? { colorNaming: deps.colorNaming } : {}),
      imageState: (image) => images.state(image),
      step: fieldStep, say, refuse })],
    [RESOURCES_LIST, openResourcesList({ doc, ask: askYesNo, step: fieldStep, say, refuse, carried: () => deps.document.carried(), toggle: (id) => deps.document.carriedToggle(id) })]]);
  let listPage: string = LIST_PAGES[0].id;
  /** 大纲窗的几页（标题栏上的页签）。 */
  /** 图层页只在绘制模式露（user 12-14「A」）；别的模式下页签上没有它。 */
  const listPages = (): readonly { readonly id: string; readonly title: string }[] => modeNow() === "paint" ? LIST_PAGES : LIST_PAGES.filter((p) => p.id !== PAINT_LAYERS_LIST);
  /** 换出绘制模式时开着的是图层页 = 换回第一页（层级）。上次那一页记着图层页、又不在绘制模式（开窗、照文件摆窗）同样。 */
  const followListMode = (): void => {
    if (listPages().some((p) => p.id === listPage)) return;
    const was = lists.get(listPage)!, to = LIST_PAGES[0].id;
    listPage = to;
    if (was.open) { was.setOpen(false); lists.get(to)!.setOpen(true); }
    stale = true;
  };
  /** 各页的 display 添上页签那一格；页签和那一页都没变 = 交回同一个对象（清单没变就不逐行比）。 */
  const withPages = new Map<string, { readonly from: object; readonly key: string; readonly out: ListDisplay }>();
  const listDisplay = (id: string, l: InteractionList): ListDisplay | null => {
    const d = l.display();
    if (!d) { withPages.delete(id); return null; }
    const pages = listPages(), key = pages.map((p) => p.id).join("|"), was = withPages.get(id);
    if (was && was.from === d && was.key === key) return was.out;
    const out: ListDisplay = { ...d, pages };
    withPages.set(id, { from: d, key, out });
    return out;
  };
  /** 物件设置窗口（UX 表第 58 件，2026-12-07）：盯着谁、开着哪一页在 object-window.ts；窗里的节由谁交 = sources 这一串（照先后；加一摊东西 = 加一行），这里只接线。 */
  /** 视图设置（画风工单第 3 刀，2026-12-10）：右上角的 X 光钮、视图设置钮和那扇窗；每一项做什么、写到哪在 view-settings.ts，这里只接线。 */
  const viewSettings = openViewSettings({ wb, scene, say, ...(deps.autoTier ? { autoTier: deps.autoTier } : {}) });
  const layerPathBar = openLayerPath({ reader: doc.reader, scene, layerPath, setLayerPath: (p) => { wb.view.set(ACTIVE_PATH, [...p], scene); }, say });   // 顶栏下面那一行路径（2026-12-14）
  const modeBar = openModeBar({ wb, scene, say, pickTool: (id) => { if (modeTools.has(id)) pickTool(id); }, premise: (id) => base.premise(id) });   // 顶栏的模式下拉（绘制工单第 22 刀；paint target 那一格第 33 刀拿掉了）
  const objectWindow = openObjectWindow({ doc, scene, sources: [partSections, modifierSections, paintSections], layerPath, step: fieldStep, openDialog: (edit) => { openDialog(edit); stale = true; }, ask: askYesNo, say, refuse });
  /** 取色面板（绘制工单第 24 刀，2026-12-12）：开没开、指着哪个字段。 */
  const colorPanel = openColorPanel();
  /** 浮窗开没开、摆在哪（2026-12-09）：存在工作台的视图里，写只在 window-places.ts。大纲窗自己的一样 = 开着哪一页。 */
  const shell = deps.windows;
  const places = openWindowPlaces({
    view: wb.view,
    kernel: {
      [HIERARCHY_WINDOW]: {
        open: () => [...lists.values()].some((l) => l.open),
        own: () => ({ page: listPage }),
        restore: (on, own) => { const p = own?.page; if (typeof p === "string" && lists.has(p)) listPage = p; if (on) lists.get(listPage)!.setOpen(true); },
      },
      [OBJECT_WINDOW]: { open: () => objectWindow.open, own: () => undefined, restore: (on) => { if (on) objectWindow.setOpen(true); } },
      [COLOR_WINDOW]: { open: () => colorPanel.open, own: () => undefined, restore: (on) => { if (on) colorPanel.setOpen(true); } },   // 取色面板（绘制工单第 24 刀）：指着谁不存
    },
    ...(shell ? { shell: { ids: () => shell.items().map((i) => i.id), state: (id: string) => shell.state(id), restore: (id: string, st: FloatWindowState) => shell.restore(id, st) } } : {}),
  });
  places.restore();
  followListMode();
  /** 底座的右键弹出（工具交的，项带着函数）→ 交出去的只有数据；函数留在 run 里。 */
  function popupFromBase(anchor: InteractionPopup["anchor"] = null): void {
    const w = base.state.selectionWindow;
    if (!w) { if (popup?.fromBase !== null) setPopup(null); return; }
    if (popup?.fromBase === w.n) return;
    const n = ++popupN, run = new Map<string, { go(): void; closes: boolean }>(), entry = contextDevice;
    const conv = (it: SelectionWindowItem, closes: boolean): InteractionActionItem => {
      const id = `popup:${n}:${it.id}`;
      // action = 动作的名字（全选这几样），进同一个门；不然跑它的调用（点的那一刻才算：选区可能已经被前一下改过）
      if (!it.children) run.set(id, { closes, go: () => { if (it.action) { runAction(it.action, it.label, entry); return; } actions.item(it); } });
      return { id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: DISABLED_NO_REASON } : {}),
        ...(it.children ? { children: it.children.map((c) => conv(c, closes)) } : {}) };
    };
    const bands = w.bands.map((b) => ({ title: b.title, cells: b.cells.map((c) => (c ? { item: conv(c.item, !c.item.keepOpen), recommended: c.recommended === true, childrenAsGrid: c.childrenAsGrid === true } : null)) }));
    setPopup({ shown: { n, where: w.where, bands, menu: [] }, anchor, at: worldAt(w.x, w.y), run, fromBase: w.n });
  }

  // ---------- 同一个门 ----------
  function runAction(action: string, label: string, entry: EntryDevice = "keyboard"): boolean {
    if (DOCUMENT_ACTIONS.has(action)) { deps.document.act(action); stale = true; return true; }   // 文档的动作：原样交给文档的口
    if (modeBar.act(action)) { stale = true; return true; }   // 顶栏：换模式（写工作台，不是命令）
    if (layerPathBar.act(action)) { stale = true; return true; }   // 顶栏下面那一行路径：退到点的那一层（写视图，不是命令）
    if (viewSettings.act(action)) { stale = true; return true; }   // 视图设置：X 光（钮、Alt+Z）、开关那扇窗、窗里的项
    if (action === HIERARCHY_WINDOW) { followListMode(); const l = lists.get(listPage)!; l.setOpen(!l.open); stale = true; return true; }   // 开 / 关大纲窗（开的是上次那一页）
    if (deps.windows?.items().some((w) => w.id === action)) { deps.windows.act(action); stale = true; return true; }   // 浮窗的钮：原样交给浮窗的口
    if (deps.pageMenu?.items().some((w) => w.id === action)) { deps.pageMenu.act(action); stale = true; return true; }   // 页面这一级的动作：原样交给页面的口
    if (action === COLOR_WINDOW) { colorPanel.setOpen(!colorPanel.open); stale = true; return true; }   // 开 / 关取色面板（指着谁不变）
    if (action === OBJECT_WINDOW) { objectWindow.setOpen(!objectWindow.open); stale = true; return true; }   // 开 / 关物件设置窗口（盯着谁不变）
    if (action === OBJECT_POINT_ACTIVE) { objectWindow.pointActive(); stale = true; return true; }   // 右键点在部件上「物件设置」：盯着 Active 的那一份（弹菜单之前已经设成点中的那一个），开窗；写的是这扇窗的视图态，不是命令
    if (action === OBJECT_POINT_LAYER) { objectWindow.pointLayer(); stale = true; return true; }   // 右键空处「物件设置」：盯着现在在的这一层，开窗
    if (objectWindow.act(action)) { stale = true; return true; }   // 物件设置窗口里的钮（做成唯一）
    if (action === PAINT_TOGGLE_ERASER) { pickTool(base.state.tool === PAINT_ERASER ? PAINT_PEN : PAINT_ERASER); return true; }   // 画笔 / 橡皮切换（E、快捷按键面板最左边那颗；绘制工单第 25 刀）
    if (action === PAINT_MERGE_DOWN) { lists.get(PAINT_LAYERS_LIST)!.act({ kind: "command", command: PAINT_LAYERS_MERGE_DOWN }); stale = true; return true; }   // Ctrl+E = 图层页页头那一颗（WeebPaint）
    if (action === PAINT_SIZE_SMALLER || action === PAINT_SIZE_BIGGER) { stepBrushSize(action === PAINT_SIZE_BIGGER ? 1 : -1); return true; }   // [ ] = 笔小一点 / 大一点（WeebPaint 同款）
    if (action.startsWith("tool:")) { pickTool(action.slice(5)); return true; }
    if (action === EDIT_PASTE && deps.imageImports) { deps.imageImports.paste(); return true; }   // 粘贴：现在只有剪贴板里的图（导入工单第一期第 3 刀）；原位粘贴几何还没做   // 拿起一把模式工具（和左栏点的同一个口；右键「原点 › 用把手调…」用，2026-12-11）
    const done = actions.run(action, label, entry);
    if (done) stale = true;
    return done;
  }

  // ---------- 界面要显示的状态 ----------
  const railShortcut = (mode: ModeId, t: string): boolean => (RAIL_SHORTCUT[mode] ?? []).includes(t as ToolId);
  const toolItem = (mode: ModeId, t: string, held: string, shortcut: string | null): InteractionActionItem => ({
    id: railShortcut(mode, t) ? `${RAIL_SHORTCUT_ITEM}${t}` : `tool:${t}`, label: labelOf(mode, t), icon: toolFace(t).icon,   // 放置表里写着叫快捷工具的变体的那一格（RAIL_SHORTCUT）：点了 = 进 / 退出它的快捷工具
    ...(toolKeyTextOf(t) ? { hint: toolKeyTextOf(t)! } : {}),   // 同一个工具类型的键（界面上写的快捷键的规矩，user 12-02）
    ...(t === held ? { state: "held" as const } : t === shortcut ? { state: "shortcut" as const } : {}),
    ...(railShortcut(mode, t) ? (registered.has(t) ? {} : { disabled: uiText("还没做", "Not available yet") }) : modeTools.has(t) ? {} : { disabled: registered.has(t) ? uiText("只有快捷工具", "Quick tool only") : uiText("还没做", "Not available yet") }),
  });
  const viewNavigation = (): InteractionDisplay["viewNavigation"] => {
    const c = deps.camera(), r = c.right(), u = c.up(), f = c.forward();
    return { cube: { drag: { id: "view.orbit", label: uiText("视图方向", "View orientation") }, axisTap: "view.axis:", emptyDoubleTap: "view.toggleProjection",
      right: [r.x, r.y, r.z], up: [u.x, u.y, u.z], forward: [f.x, f.y, f.z], projection: c.projection, fovY: c.fovY }, handles: VIEW_HANDLES };
  };
  /** 工具仪表盘、马后炮的一格：声明一定是工具选项的三种之一（摆在哪看声明里的 pinned）；交出去就是接口上的字段。 */
  type OptionField = InteractionField & { readonly def: OptionDef };
  /** 工具仪表盘：主人那把工具露的几格，分成条上和「…」。 */
  const toolConfig = (): ToolConfigDisplay => {
    const st = base.state, mode = modeNow(), owner = st.gesture?.tool ?? st.shortcutTool ?? st.tool;
    const once = st.gesture && st.gesture.tool === owner ? st.once?.options ?? {} : {};
    const row = { ...toolRow(owner, (g, k) => wb.config.get(g, k) as OptionValue), ...once };
    const snapOnce = st.gesture && st.gesture.tool === owner ? st.once?.snap ?? null : null;   // 吸附在手势里改过（Ctrl、点了钮）= 空心
    // 只读（UX 表第 85 件）：「在光标处马上起手」里（键盘起手的手势、键盘进的快捷工具）鼠标一挪就是量，仪表盘点不了，只披露这一下生效的是什么。规矩只在这里。
    const ro = (st.gesture?.keyed ?? false) || base.shortcutEntry() === "atCursor" ? { readOnly: true as const } : {};
    const fields = optionEntries(owner, row, { mode, ...actions.optionContext() })
      .map((e): OptionField => {
        const group = optionGroup(owner, e.key)!, snapped = group === SNAP_GROUP && e.key === SNAP_LOCK && snapOnce !== null;
        const custom = (e.key === "orient" && st.customFrame?.orient) || (e.key === "pivot" && st.customFrame?.pivot);   // 改过的轴（UX 表第 76 件）：那一格显示「自定义」、空心（只管这一次变换）
        return { group, key: e.key, def: e.def, value: custom ? "custom" : snapped ? snapOnce : e.value, ...(custom || snapped || e.key in once ? { once: true as const } : {}), ...ro };
      });
    // 改轴钮：工具仪表盘条上单独一格，挨着朝向那一格前面（这把工具有朝向那一格才有；手势里不出）
    const oi = fields.findIndex((f) => f.key === "orient");
    if (oi >= 0 && !st.gesture && !st.shortcutTool) fields.splice(oi, 0, { group: AXIS_EDIT_GROUP, key: "editing", def: AXIS_EDIT_TOGGLE, value: st.axisEdit });   // 不画空心：它不是「只管这一下」的值，亮 = 正等着改轴
    // 锁轴那一格：只披露（手势里按了 X / Y / Z、抓了哪个把手）。这一下工具读过锁，或者正抓着带轴的把手才有。
    const hot = st.gesture ? base.marks.handles?.hot ?? null : null, grip = hot && /^[mrs][xyz]$/.test(hot) ? hot[1] : hot && /^p(xy|yz|zx|xz)$/.test(hot) ? (hot.slice(1) === "xz" ? "zx" : hot.slice(1)) : null;
    const locked = st.locks.axis ?? (st.locks.plane === "xz" ? "zx" : st.locks.plane) ?? grip;
    if (st.gesture && (st.gesture.usesLock || grip)) fields.unshift({ group: DISCLOSURE_GROUP, key: "axisLock", def: AXIS_LOCK_DISCLOSURE, value: locked ?? "none", once: true, readOnly: true });
    if (mode === "paint") fields.unshift(paintUvReadout(doc.reader, actions.layerAsset(), wb.view.get(PAINT_TARGET, scene)) as OptionField);   // 绘制模式：paint target 那一项的 UV 是自动还是手动（只读；第 33 刀从顶栏挪来）
    const at = (p: OptionPinned) => fields.filter((f) => f.def.pinned === p);
    const acts = st.gesture ? [] : base.quickActions().map((a): InteractionActionItem => ({ id: a.id, label: a.label, ...(a.icon ? { icon: a.icon } : {}), ...(a.hint ? { hint: a.hint } : {}), ...(a.id === `tool:${st.tool}` || (st.shortcutTool && a.id === `modal:${st.shortcutTool}`) ? { state: "on" as const } : {}) }));   // 快捷按键面板上的钮（绘制工单第 25 刀）：手势里不露
    return { title: labelOf(mode, owner), shortcut: owner !== st.tool, actions: acts, quick: at("quick"), faders: at("fader"), bar: at("bar"), more: fields.filter((f) => f.def.pinned !== "bar") };
  };
  /** 马后炮：条上 = pinned 是 bar 的，一个都没标 = 第一个。 */
  const lastStepEdit = (): LastStepEditDisplay | null => {
    const n = lastStep.now();
    if (!n) return null;
    const shown = n.fields.filter((f) => { const on = (f.def as OptionDef).shownWhen; return !on || n.values[on.key] === undefined || on.in.includes(String(n.values[on.key])); });   // 照另一格的值露不露，和弹窗同一条（油漆桶的缺口宽，2026-12-17）
    const fields = shown.map((f): OptionField => ({ group: LAST_STEP_EDIT_GROUP, key: f.key, def: f.def as OptionDef, value: n.values[f.key]!, once: true }));
    const marked = fields.some((f) => f.def.pinned === "bar"), onBar = (f: (typeof fields)[number], i: number): boolean => (marked ? f.def.pinned === "bar" : i === 0);
    return { title: n.title, bar: fields.filter(onBar), more: fields.filter((f, i) => !onBar(f, i)), open: n.open, typing: n.typing, note: n.note };
  };
  /** 弹窗：参数照声明里的 section 分成几节（没写 section 的在不带小标题的一节里）。 */
  const dialogDisplay = (): DialogDisplay | null => {
    const n = dialog.now();
    if (!n) return null;
    const secs: { title: string | null; fields: InteractionField[] }[] = [];
    for (const f of n.fields) {
      const on = (f.def as OptionDef).shownWhen;   // 只看这扇弹窗里另一格的值（曲线：通道选了哪个，露哪一条；绘制工单第 76 刀）
      if (on && !on.in.includes(String(n.values[on.key]))) continue;
      const title = (f.def as OptionDef).section ?? null;
      let sec = secs.find((x) => x.title === title);
      if (!sec) secs.push(sec = { title, fields: [] });
      sec.fields.push({ group: DIALOG_GROUP, key: f.key, def: f.def, value: n.values[f.key]!, once: true });
    }
    const computed = n.computed.map((f): InteractionField => ({ group: DISCLOSURE_GROUP, key: f.key, def: f.def, value: f.value, readOnly: true }));   // 算出来给人看的几格：自己一节，排在参数下面
    return { n: n.n, title: n.title, sections: [...secs.map((x, i) => ({ id: `dialog:${i}`, title: x.title, fields: x.fields, items: [], note: null })), ...(computed.length ? [{ id: "dialog:computed", title: null, fields: computed, items: [], note: null }] : [])], note: n.note, question: n.question?.text ?? null,
      confirm: { id: DIALOG_CONFIRM, label: n.question?.yes ?? uiText("确定", "OK") }, cancel: { id: DIALOG_CANCEL, label: uiText("取消", "Cancel") } };
  };
  /** 页面这一级递进来、要挂到文档那几项底下的（into = 那一项的 id）。 */
  const pageInto = (id: string): InteractionActionItem[] => (deps.pageMenu?.items() ?? []).filter((x) => x.into === id).map(({ into: _into, tab: _tab, ...x }) => x);
  /** 开着的这一份文档：保存钮上的话照家和存没存（照写歌的说法），☰ 里文档的那几项。 */
  const documentDisplay = (): DocumentDisplay => {
    const s = deps.document.state(), key = (a: string) => { const k = keyTextOf(a); return k ? { hint: k } : {}; };
    const says = s.lock === "locked" ? "锁着：在这里改了不会存（「接着改」之后才存得回文件）"
      : s.home === "file" ? (s.dirty ? uiText("改过还没存回文件（点 = 存）", "Unsaved changes (click to save)") : uiText("存在本地文件里了", "Saved locally"))
      : s.home === "library" ? (s.dirty ? "改过，还没存进图库（停一会儿会自己存；点 = 现在存）" : s.pushed === false ? "存在这台设备的图库里，还没传上去" : s.pushed ? "存在图库里，传上去了" : "图库里的")
      : s.blank ? uiText("新的文档，还没存", "New project, unsaved") : s.dirty ? uiText("还没存（点 = 存）", "Unsaved (click to save)") : uiText("存过一份，之后没再改", "Saved");
    return {
      name: s.name, state: s.blank ? "blank" : s.dirty ? "dirty" : "saved",
      lock: s.lock, lockFlash: s.lockFlash,
      door: s.lock === "locked" ? { id: "doc.unlock", label: uiText("接着改", "Continue editing"), icon: "unlock", hint: "锁着：在这里改了不会存回文件。点一下 = 解开这个文件，管到关掉它、换开别的为止" } : null,
      save: { id: "doc.save", label: `${s.name} · ${says}`, icon: "floppy-disk", ...key("doc.save") },
      menuTabs: MENU_TABS,
      menu: [
        ...([
        ...(s.library !== "off" ? [{ id: "doc.gallery", label: uiText("图库…", "Gallery…"), icon: "gallery", sectionBefore: s.name }] : []),
        { id: "doc.new", label: uiText("新建", "New"), ...(s.library === "off" ? { sectionBefore: s.name } : {}) },
        { id: "doc.open", label: uiText("打开…", "Open…"), ...key("doc.open") },
        // 保存不在 ☰ 里：左上角的保存钮、Ctrl+S（照 WeebPaint、写歌；2026-12-10 user「文件菜单太乱」）
        ...(s.library === "attached" && s.home !== "library" && !s.blank ? [{ id: "doc.into_gallery", label: uiText("存进图库", "Save to gallery") }] : []),
        { id: EXPORT_MENU, label: uiText("导出…", "Export…"), icon: "export", children: [{ id: "doc.export_copy", label: uiText("一份副本（.catsup）", "Download a copy (.catsup)"), tip: uiText("整份文件另存一份下载下来；开着的这一份不换家", "Download a copy and keep editing this project") }, ...pageInto(EXPORT_MENU)] },
        { id: "doc.rename", label: uiText("改名…", "Rename…") },
        ...(s.lock === "locked" ? [{ id: "doc.unlock", label: uiText("接着改", "Continue editing"), icon: "unlock", sectionBefore: "" }, ...(s.versions ? [{ id: "doc.unlock_with_version", label: uiText("存一版再改", "Save version and edit") }] : [])] : s.lock === "unlocked" ? [{ id: "doc.lock", label: uiText("锁上（先不改了）", "Lock"), icon: "lock", sectionBefore: "" }] : []),
        ...(s.revertable ? [{ id: "doc.revert", label: uiText("回到文件的样子…", "Revert…"), tip: uiText("重读文件，内存里改的丢掉", "Reload the saved file and discard changes") }] : []),
        ...(s.versions ? [{ id: "doc.save_version", label: uiText("存一版", "Save version"), tip: "同一个夹里复制一份，锁着" }] : []),
        ...(s.crypt === "sealed" ? [{ id: "doc.decrypt", label: uiText("解除加密…", "Remove encryption…"), icon: "unlock", tip: "变回明文" }] : s.crypt === "plain" && !s.blank ? [{ id: "doc.encrypt", label: uiText("加密保护…", "Encrypt…"), icon: "lock", tip: "整个图库一个口令；7-Zip 也能开" }] : []),
        ] as InteractionActionItem[]).map((x) => ({ ...x, tab: "file" })),
        ...(deps.pageMenu?.items() ?? []).filter((x) => !x.into),
      ],
    };
  };
  /** 界面上这一刻露着的全部字段（工具仪表盘、马后炮、弹窗、物件设置窗口、视图设置）：取色面板从里面找它指着的那一格。 */
  const shownFields = (d: Pick<InteractionDisplay, "toolConfig" | "lastStepEdit" | "dialog" | "object" | "viewSettings" | "lists">): InteractionField[] => {
    const out: InteractionField[] = [];
    const sections = (ss: readonly { readonly fields: readonly InteractionField[]; readonly toggle?: InteractionField }[] | undefined): void => { for (const s of ss ?? []) { out.push(...s.fields); if (s.toggle) out.push(s.toggle); } };
    if (d.toolConfig) out.push(...d.toolConfig.quick, ...d.toolConfig.faders, ...d.toolConfig.bar, ...d.toolConfig.more);
    if (d.lastStepEdit) out.push(...d.lastStepEdit.bar, ...d.lastStepEdit.more);
    sections(d.dialog?.sections); sections(d.object?.sections); sections(d.viewSettings.window?.sections);
    for (const l of Object.values(d.lists)) for (const r of l?.rows ?? []) if (r.drawer) out.push(...r.drawer);   // 大纲窗的行的抽屉里的字段（图层页背景那一行的颜色；绘制工单第 61 刀）
    return out;
  };
  const compute = (): InteractionDisplay => {
    const st = base.state, mode = modeNow(), shortcut = st.shortcutTool;
    const members = RAIL_MEMBERS[mode] ?? {};
    const items = (ts: readonly string[]) => ts.map((t) => { const ms = members[t as ToolId]; return ms ? { ...toolItem(mode, t, st.tool, shortcut), children: ms.map((m) => toolItem(mode, m, st.tool, shortcut)) } : toolItem(mode, t, st.tool, shortcut); });   // 一格装一组（小三角）：成员照放置表
    const grouped = RAIL_GROUPED[mode];
    // 没分组的工作台：定死的一列 + 下面的折叠组，全部平铺成一组
    const fold = (RAIL_FIXED_FOLD[mode] ?? []).flatMap((f) => f.pool);
    const rail: RailGroup[] = grouped
      ? grouped.map((g) => ({ id: g.id, pinned: items(g.pinned), pool: items(g.pool), budget: g.budget, room: g.room ?? g.budget, fill: !!g.fill }))
      : [{ id: "fixed", pinned: items(RAIL_FIXED[mode] ?? []), pool: items(fold), budget: fold.length, room: fold.length, fill: true }];
    const shown: Omit<InteractionDisplay, "colorPanel"> = {
      rail,
      shortcutTool: shortcut && !railShortcut(mode, shortcut) ? { ...toolItem(mode, shortcut, st.tool, shortcut), id: SHORTCUT_TOOL_EXIT, hint: uiText("快捷工具；点一下 = 退出", "Click to exit quick tool") } : null,   // 左栏底部那一格（UX 表第 40 件）；栏上有自己那一格的（RAIL_SHORTCUT）在原格画空心，底部不另长
      shiftKey: (() => { const does = base.shiftMeaning(); return does === null ? null : { does }; })(),   // 屏幕上的 Shift 钮（2026-12-11）：意思照工具声明（底座 shiftMeaning）
      fixed: [
        { id: "undo", label: uiText("撤销", "Undo"), ...(doc.canUndo() ? {} : { disabled: uiText("没有可撤销的", "Nothing to undo") }) },
        { id: "redo", label: uiText("重做", "Redo"), ...(doc.canRedo() ? {} : { disabled: uiText("没有可重做的", "Nothing to redo") }) },
      ],
      popup: popup ? { ...popup.shown, pin: popup.anchor ? null : pinOf(popup.at, 0), anchor: popup.anchor } : null,
      page: st.page ? { pin: pinOf(st.page.pin.center, st.page.pin.radius, st.page.pin.extent), side: st.page.side ?? "right-above", items: st.page.items.map((it) => { const key = it.hint ?? (it.action && !it.action.startsWith("gesture.") ? keyTextOf(it.action) : null); return { id: `${PAGE_ITEM}${it.id}`, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(key ? { hint: key } : {}) }; }) } : null,
      pointerIcon: cursorTools.has(st.shortcutTool ?? st.tool) ? toolFace(st.shortcutTool ?? st.tool).icon : null,   // 有自己光标的工具拿在手上（或者进着它的快捷工具）= 光标换成它的那一张（按图标名查图标库的热点表）
      pointerBadge: (() => { const id = st.shortcutTool ?? st.tool, icon = toolFace(id).icon; return cursorTools.has(id) || icon === "select" ? null : icon; })(),   // 带把手的工具：箭头 + 右下角标（选择本身不挂）
      pointerBlocked: st.blocked && !dialog.now(),   // 工具的前提没满足（底座问的）：光标打叉
      toolGuard: st.guard && !dialog.now() ? { n: st.guard.n, text: st.guard.why, consent: st.guard.consent ? { id: TOOL_GUARD_CONSENT, label: st.guard.consent.label, ...(st.guard.consent.icon ? { icon: st.guard.consent.icon } : {}) } : null } : null,   // 工具护栏：底座交的那一份；弹窗开着时不露
      status: { text: note ?? st.hint, keys: dialog.now() ? DIALOG_KEYS : st.keys.map((k) => ({ keys: k.keys, does: k.does })), locks: st.locks, typing: st.typing },   // 弹窗开着：按键提示只有它的两样
      refused: refused && note === refused.text ? refused : null,
      chrome: chromeHidden ? "hidden" : "shown",
      viewNavigation: viewNavigation(),
      toolConfig: toolConfig(),
      lastStepEdit: lastStepEdit(),
      dialog: dialogDisplay(),
      document: documentDisplay(),
      windows: deps.windows?.items() ?? [],
      lists: Object.fromEntries([...lists].map(([k, l]) => [k, listDisplay(k, l)])),
      object: objectWindow.display(),
      viewSettings: viewSettings.display(),
      places: places.display(),
      mode: modeBar.mode(),
      layerPath: layerPathBar.display(),
    };
    // 弹窗开着：别的字段都改不了，取色面板只在指着弹窗里的一格时开着（绘制工单第 76 刀）；人开没开着它照旧记着
    if (shown.dialog) { const c = colorPanel.display(() => shownFields(shown).filter((x) => x.group === DIALOG_GROUP), () => []); return { ...shown, colorPanel: c?.field ? c : null }; }
    return { ...shown, colorPanel: colorPanel.display(() => shownFields(shown), () => { const t = shown.toolConfig; return t ? [...t.quick, ...t.bar, ...t.more] : []; }) };   // 取色面板最后算：它指着的是上面这几栏里露着的一格
  };
  readyLayerImages();
  let display: InteractionDisplay = Object.freeze(compute());
  stale = false;
  const pull = (): void => {
    if (!open) return;
    const f = bc.take(), w = ac.take(), v = vc.take(), k = cc.take(), d = dc.take();
    if (w) followListMode();   // 换了模式：图层页签跟着露 / 藏
    if (f?.has("lastStepEdit")) { const o = base.state.lastStepEdit; if (o) lastStep.offer(o.step, o.edit); else lastStep.dismiss(); stale = true; }   // 底座落定时交的 / 收回的
    if (lastStep.check()) stale = true;
    if (d !== null || v) {   // 文档变了、视图被写了：存着的那条路这一下开始有几段走不通 = 人被挪到了外面一层，说一句（撤销把所在的部件撤没了、从别处删掉了它）
      const cut = readActivePath(doc.reader, wb, scene).cut;
      if (cut && !pathCut) say("原来所在的部件不在了，回到外面一层");
      pathCut = cut;
      if (!base.state.gesture) readyLayerImages();
    }
    if (f && (f.has("hint") || f.has("locks") || f.has("typing") || f.has("gesture"))) note = null;   // 底座又说话了 = 这里那句让位
    if (f?.has("selectionWindow")) popupFromBase();
    if (f && (f.has("gesture") || f.has("tool")) && popup && popup.fromBase === null) setPopup(null);   // 起了手势、换了工具 = 键叫出来的小菜单作废（右键弹出的那一份底座自己清）
    const p = pc.take();
    if (wnc?.take()) stale = true;
    if (pmc?.take()) stale = true;
    for (const l of lists.values()) if (l.open && l.changed()) stale = true;
    if (objectWindow.open && objectWindow.changed()) stale = true;
    if (screenSeen !== deps.screen.rev()) { screenSeen = deps.screen.rev(); stale = true; }   // 屏变了或者在页面上挪了：钉子在屏幕上的位置要重算
    if (p) { const n = deps.document.state().note; if (n && n.n !== noteSeen) { noteSeen = n.n; say(n.text); } }   // 文档那边说的一句进提示行
    if (!stale && !(f && f.size) && !w && !v && !k && d === null && !p) return;
    stale = false;
    { const on = (base.state.shortcutTool ?? base.state.tool) === EYEDROPPER; if (on !== sampling) { sampling = on; deps.windows?.sampling(on); } }
    places.follow();   // 眼前的窗和视图里的不一样 = 写视图（开关窗、换页、参考窗挪了都会让上面某一样变）
    const next = compute();
    const sameLists = (a: InteractionDisplay["lists"], b: InteractionDisplay["lists"]): boolean => Object.keys(a).every((k) => a[k] === b[k]);   // 清单没变 = 交回的是同一个对象，不用逐行比
    for (const c of COLUMNS) if (c === "lists" ? !sameLists(next.lists, display.lists) : JSON.stringify(next[c]) !== JSON.stringify(display[c])) for (const k of cursors) k.changed?.add(c);
    display = Object.freeze(next);
  };

  /** 一格字段写到哪：照配置组分给各家。 */
  const setField = (group: string, key: string, value: OptionValue): void => {
    if (group === DIALOG_GROUP) { dialog.change(key, value); stale = true; return; }   // 弹窗的参数：回到记号、换参数重跑（不进配置）
    if (group === COLOR_PANEL_GROUP) { const t = key === COLOR_PANEL_TARGET_KEY ? colorTargetOf(value) : null; if (t?.path) { colorPanel.point(t.group, t.key, t.path); stale = true; } return; }   // 点了一格颜色的色块：取色面板指着它（视图态，不进配置；弹窗开着时也收）
    if (heldByDialog()) return;
    if (group === LAST_STEP_EDIT_GROUP) { const said = lastStep.change(key, value); if (said !== null) say(said); stale = true; return; }   // 马后炮：不进配置
    if (group === OBJECT_GROUP) { objectWindow.set(key, value); stale = true; return; }
    if (group === LIST_GROUP) { const l = lists.get(listPage); if (l?.open) l.set?.(key, value); stale = true; return; }   // 大纲窗开着的那一页的字段（图层页的不透明度）
    if (viewSettings.set(group, key, value)) { stale = true; return; }   // 视图设置的一格：画风那几格写视图（不进配置），选中色写配置（住本机）
    if (group === AXIS_EDIT_GROUP) { base.axisEdit(value === true); stale = true; return; }   // 改轴钮：不进配置（UX 表第 76 件）
    if ((key === "orient" || key === "pivot") && base.state.customFrame?.[key]) { base.dropCustomFrame(key); if (value === "custom") { stale = true; return; } }   // 「自定义」时点了任何一档 = 丢掉改过的那一样，再照点的那一档
    if (group === SNAP_GROUP && key === SNAP_LOCK) { if (typeof value !== "boolean") throw new Error("set: snap.lock is a boolean"); if (!base.setSnap(value)) wb.config.set(group, key, value); }
    else if (!base.setOption(group, key, value)) wb.config.set(group, storedKey(group, key), value);   // 不合法 = 配置不收，什么都不变
    stale = true;
  };
  const ui: InteractionUiInterface = {
    get display() { pull(); return display; },
    cursor() {
      const c = { changed: null as Set<InteractionDisplayColumn> | null };
      cursors.add(c);
      return {
        take() { pull(); if (c.changed === null) { c.changed = new Set(); return null; } const out = c.changed; c.changed = new Set(); return out; },
        close() { cursors.delete(c); },
      };
    },
    set(group, key, value: OptionValue, changing = false) {
      if (group === DISCLOSURE_GROUP) return;   // 只披露的格：没有可改的东西
      if (!open) { if (changing === false) return; throw new Error("InteractionKernel: closed"); }   // 关了之后补交的「定了」：没有要收的
      if (group === WINDOW_PLACE_GROUP) { const k = windowPlaceOfKey(key); if (k && typeof value === "number") places.moved(k.window, k.field, value); stale = true; return; }   // 人挪了浮窗：不进配置；窗自己钳位置也走这里，不打断拖着的那一格
      if (group === COLOR_PANEL_GROUP && key === COLOR_PANEL_FOLLOW_KEY) { const t = colorTargetOf(value); if (t) { colorPanel.follow(t.group, t.key, t.path); stale = true; } return; }   // 取色面板指着的那一格里点着的换了：拖着那一格的时候也会来，不打断它
      stale = true;
      fieldChanging = changing;
      try { fieldDrag.set(group, key, changing, () => setField(group, key, value)); } finally { fieldChanging = false; }   // 「手还没松」和「定了」在这里并成一步（field-drag.ts）
    },
    act(id) {
      if (!open) throw new Error("InteractionKernel: closed");
      fieldDrag.settle();
      pull();
      if (id === DIALOG_CONFIRM) { confirm({}); return; }   // 弹窗的确定、取消：和回车、Esc 同一条路
      if (id === DIALOG_CANCEL) { cancel({}); return; }
      if (dialog.now() && !actsDuringDialog(id)) { heldByDialog(); return; }
      if (id === LAST_STEP_EDIT_OPEN || id === LAST_STEP_EDIT_FOLD) { lastStep.setOpen(id === LAST_STEP_EDIT_OPEN); stale = true; return; }
      if (id === LAST_STEP_EDIT_DISMISS) { lastStep.dismiss(); stale = true; return; }
      if (id === TOOL_GUARD_CONSENT) {   // 工具护栏上的 consent 钮：护栏收起，照那一份做（一串调用落定成一步，或者开弹窗）——和点一项即时命令同一个入口
        const c = base.state.guard?.consent;
        if (!c) return;
        base.dismissGuard();
        actions.item({ id: TOOL_GUARD_CONSENT, label: c.label, ...(c.calls ? { calls: () => c.calls!() } : {}), ...(c.dialog ? { dialog: () => c.dialog!() } : {}), ...(c.lastStepEdit ? { lastStepEdit: () => c.lastStepEdit!() } : {}), ...(c.afterDone ? { afterDone: () => c.afterDone!() } : {}) });
        stale = true; return;
      }
      if (id.startsWith("popup:")) {
        const it = popup?.run.get(id);
        if (!it) return;   // 那一份已经作废，或者点的是点开一组的那一行
        if (it.closes) setPopup(null);
        it.go(); stale = true; return;
      }
      if (id.startsWith(PAGE_ITEM)) { const it = base.state.page?.items.find((x) => x.id === id.slice(PAGE_ITEM.length)); if (!it) return;   // 跟着选区的小页上的一个钮：动作的名字 = 和键表、右键进同一个门；一串调用 = 落定成一步（带马后炮）
        if (it.action === GESTURE_SECONDARY) { if (last) base.secondary(still(last)); stale = true; return; }   // 照手势的 secondary 落定（创建的「不转了」= 手势里按右键）
        if (it.action === GESTURE_FINISH) { confirm({}); stale = true; return; }   // 多步手势的小页：「完成」=「确定」音位、「取消」=「取消」音位，和回车、Esc 同一条路（施工单第 15 刀；以前是假装按了键）
        if (it.action === GESTURE_CANCEL) { cancel({}); stale = true; return; }
        if (it.action) { runAction(it.action, it.label, "mouse"); return; }
        actions.item(it); stale = true; return; }
      if (id.startsWith(RAIL_SHORTCUT_ITEM)) {   // 左栏上叫快捷工具的变体的那一格（UX 表第 131 件）：进着它 = 退出；不然进它（④ 进来不起手，所以光标在哪不要紧：没进过画布就拿视口正中）
        const t = id.slice(RAIL_SHORTCUT_ITEM.length);
        if (base.state.shortcutTool === t) base.exitShortcutTool();
        else if (!base.state.gesture && registered.has(t)) base.enterShortcutTool(t, cursorAt() ?? still({ x: deps.vp.w / 2, y: deps.vp.h / 2, t: performance.now(), device: "mouse", pressure: 0, mods: { shift: false, ctrl: false, alt: false }, ...viewNow() }), undefined, "mouse");
        stale = true; return; }
      if (id.startsWith("tool:")) { pickTool(id.slice(5)); return; }
      if (id === SHORTCUT_TOOL_EXIT) { base.exitShortcutTool(); stale = true; return; }
      if (!runAction(id, id)) say(`「${id}」：现在做不了`);
    },
    list(list, action) {
      if (!open) throw new Error("InteractionKernel: closed");
      const l = lists.get(list);
      if (!l) throw new Error(`list: no list "${list}"`);
      fieldDrag.settle();
      pull();
      if (heldByDialog()) return;
      if (action.kind === "page") {   // 点了标题栏上的一个页签：关掉这一页、开那一页
        const to = listPages().some((p) => p.id === action.page) ? lists.get(action.page) : undefined;
        if (to && to !== l) { l.setOpen(false); to.setOpen(true); listPage = action.page; stale = true; }
        return;
      }
      l.act(action); stale = true;
    },
    drag(id, dxPx, dyPx) {
      if (!open) throw new Error("InteractionKernel: closed");
      const css = deps.screen.cssPerFeelPixel(), dx = dxPx / css, dy = dyPx / css;
      if (id === "view.orbit") camera.drag("orbit", dx, dy);
      else if (id === "view.pan") camera.drag("pan", dx, dy);
      else if (id === "view.zoom") camera.drag("zoom", dx, dy);
      else throw new Error(`drag: no drag control "${id}"`);
    },
  };
  // ---------- 输入那一侧 ----------
  /** 键表的上下文（新程序没有的几样写死：步行、镜像会话）。 */
  const keyContext = (): KeyContext => {
    const st = base.state, any = actions.anySelected();
    return { mode: modeNow(), tool: (st.gesture?.tool ?? st.shortcutTool ?? st.tool) as ToolId, gesture: st.gesture !== null, anySelection: any, actableSelection: any, walk: "off", walking: false, mirrorSession: false, lockStyle: "axis",
      typingWants: () => base.state.gesture !== null, typing: st.typing !== null };
  };
  /** 这一刻手势那把工具读软选择、软选择开着（手势里改过的空心值优先）：滚轮改半径。 */
  /** 手上那把工具（手势的、快捷工具、模式工具）标着 wheel 的那一格往上挪 n 格（夹在范围里）：没有这一格 = false。 */
  const stepWheelOption = (n: number): boolean => {
    const st = base.state, tool = st.gesture?.tool ?? st.shortcutTool ?? st.tool, w = wheelOption(tool), G = w ? optionGroup(tool, w.key) : null;
    if (!w || !G) return false;
    if (n === 0) return true;
    const cur = Number((st.gesture ? st.once?.options[w.key] : undefined) ?? wb.config.get(G, storedKey(G, w.key)));
    const next = Math.min(w.def.max, Math.max(w.def.min, (Number.isFinite(cur) ? cur : w.def.def) + n * w.def.step));
    ui.set(G, w.key, next);
    if (!st.gesture) { say(`${labelOf(modeNow(), tool)}：${w.def.label} ${next}`); refresh(); }   // 切之前：照光标最后的位置重新悬停，预览跟着画（手势里 ui.set 已经补过一帧）
    return true;
  };
  const softRadiusWheel = (tool: string): boolean => {
    const G = optionGroup(tool, "proportional");
    if (!G) return false;
    return (base.state.once?.options.proportional ?? wb.config.get(G, storedKey(G, "proportional"))) === true;
  };
  // 「确定」「取消」两个音位（输入模块施工单第 15 刀，2026-12-11）：照 golden《输入模块的定义》第七节的先后认——
  //   ⓪ 弹窗开着（绘制工单第 20 刀）：确定 = 落定、取消 = 像没做过，排在最前。
  //   ①（旁边的小窗那一条第 28 刀拿掉了：指着浮窗时这两个音位到不了这里。）② 菜单开着：取消 = 收最上面一层；确定 = 什么都不发生（不选高亮项，user 定）。
  //   ②½ 取消：没有手势、工具护栏亮着 = 收起工具护栏（绘制工单第 21 刀）。
  //   ③ 取消：没有手势、马后炮亮着 = 收起马后炮（第 21 刀）。
  //   ③ 手势开着：工具的 gesture.key 只认键（插入拖着时 I / B / O），不认这两个音位，直接往下。④ 马后炮亮着：确定 = 收起。
  //   ⑤ 键表 + 上下文认成动作（resolvePhoneme；取消 = 退一层）。⑥ 都不认：交底座（确定 = 落定、取消 = 取消这一下 / 丢改过的轴 / 退出快捷工具）。
  //   界面上多步手势小页的「完成」「取消」钮也走这两个函数。
  const confirm = (e: ConfirmCancelInput): void => {
    if (fieldDrag.open) { fieldDrag.settle(); stale = true; return; }   // 一格字段正拖着：确定 = 照现在的样子落定，取消 = 像没拖过
    if (dialog.now()) { const r = dialog.confirm(); if (r.said) (r.closed ? say : refuse)(r.said); stale = true; return; }   // ⓪ 弹窗开着：确定 = 落定（照这组值做不成 = 不收、说一句）
    // ④ 没有手势、马后炮亮着时 = 收起（同马后炮右边的勾：那一步已经做了，收起这一格）。user 2026-12-07：「回车是commit，以后就这个心智模型」；UX 表第 101 件。
    //    给上一步打数 = 反引号，打开第一格的输入框 = F9（键表）。
    if (menus.up()) return;   // ②
    if (!base.state.gesture && lastStep.now()) { lastStep.dismiss(); stale = true; return; }
    const r = resolvePhoneme(keyContext(), "confirm");   // ⑤
    if (r && r !== "swallow" && runAction(r.action, r.label)) return;
    base.confirm();   // ⑥
  };
  const cancel = (e: ConfirmCancelInput): void => {
    if (fieldDrag.open) { fieldDrag.cancel(); say(uiText("取消了", "Canceled")); stale = true; return; }
    if (dialog.now()) { say(dialog.cancel()); stale = true; return; }   // ⓪ 弹窗开着：取消 = 像没做过
    if (menus.escape()) { stale = true; return; }   // ②
    if (!base.state.gesture && base.state.guard) { base.dismissGuard(); stale = true; return; }   // ②½ 工具护栏亮着（绘制工单第 21 刀）：取消只收它
    // ③ 没有手势、马后炮亮着 = 收起马后炮，右下只剩工具的仪表盘（输入模块施工单第 21 刀；user 12-11「esc先后一层一层关，先右键」「马后炮esc收之后变成马前炮（仪表盘）」）。
    //    手势里不走这一条：取消照旧取消这一下。
    if (!base.state.gesture && lastStep.now()) { lastStep.dismiss(); stale = true; return; }
    const r = resolvePhoneme(keyContext(), "cancel");   // ⑤
    if (r && r !== "swallow" && runAction(r.action, r.label)) return;
    base.cancel();   // ⑥
  };
  const input: InputReceiver = {
    key(e) {
      if (!open) throw new Error("InteractionKernel: closed");
      const ki = { kind: e.kind, key: e.key, mods: e.mods };
      if (e.kind === "up") { base.key(ki); return; }
      pull();
      if (fieldDrag.open) return;   // 一格字段正拖着：别的键不接（色轮按着 Shift 细调也走到这里，不能打断）
      if (dialog.now()) return;   // 弹窗开着：别的键不接（回车、Esc 是「确定」「取消」音位，不到这里）
      // ① 回车、Esc 不到这里：它们是「确定」「取消」音位（下面 confirm / cancel）
      // ①½ 菜单开着（右键页、键叫出来的小菜单、下拉、☰ 都一样）：键认得出动作 = 菜单全收掉、照做，快捷键就是菜单上的一颗钮（user 12-11、12-16）；认不出 = 什么都不发生。
      //    按住不放的连发不算，不然叫出小菜单的那个键按住会把它一开一关。
      if (menus.up()) {
        if (e.repeat) return;
        if (base.state.gesture && base.gestureKey(ki)) { menus.closeAll(); return; }
        const r = resolveKey(keyContext(), { key: e.key, code: e.code, ...e.mods, ...(e.name ? { name: e.name } : {}) });
        if (r && r !== "swallow") { menus.closeAll(); runAction(r.action, r.label); }
        return;
      }
      // ② 手势里先问这一下的工具认不认这个键（插入拖着时 I / B / O 换开关，照 Blender），认了就不再查键表
      if (base.state.gesture && !e.repeat && base.gestureKey(ki)) return;
      // ②½ PageUp / PageDown = 手上那把工具标着 wheel 的那一格（同滚轮一格；环切的几刀，照 Blender）
      if ((e.key === "PageUp" || e.key === "PageDown") && !e.mods.ctrl && !e.mods.alt && stepWheelOption(e.key === "PageUp" ? 1 : -1)) return;
      // ②⅝ 正在给上一步打数时再按一次反引号 = 退出、不改（手势里键表不接键，所以在这里认；UX 表第 103 件）
      if (base.state.gesture?.again && !e.repeat && chordOf({ key: e.key, code: e.code, ...e.mods }) === "`") { base.retypeLast(); return; }
      // ③ 键表认出的动作，和界面的 act 进同一个门
      const r = resolveKey(keyContext(), { key: e.key, code: e.code, ...e.mods, ...(e.name ? { name: e.name } : {}) });
      if (r && r !== "swallow" && runAction(r.action, r.label)) return;
      // ④ 都不接的交给底座：锁轴、打数
      base.key(ki);
    },
    // 文档的键（撤销、重做、存、打开；输入模块施工单第 28 刀）：先关掉开着的菜单和弹出的那一页，再照做（快捷键 = 菜单上的一颗钮）。
    documentKey(key, repeat) {
      if (!open) throw new Error("InteractionKernel: closed");
      pull();
      if (repeat && (key === "save" || key === "open")) return;
      menus.closeAll();
      const b = documentBinding(key);
      runAction(b.action, b.label);
    },
    confirm(e) { if (!open) throw new Error("InteractionKernel: closed"); pull(); confirm(e); },
    cancel(e) { if (!open) throw new Error("InteractionKernel: closed"); pull(); cancel(e); },
    pointer(e) { if (!open) return; last = e; if (dialog.now() || fieldDrag.open) return;   // 弹窗开着、一格字段正拖着：指针不交给底座
      base.pointer({ ...raw(e), kind: e.kind, clicks: e.clicks, motion: e.motion }); },
    cursor(at) { last = at; },
    // 每一下指针按下（输入模块施工单第 17、29 刀）：落在外面的菜单收掉。收了 = 落在视口上的这一下吃掉（不清选区、不起手势；以前出过「点外面关菜单的同时起了一笔」）；
    //   落在界面元素上（工具栏的钮……）= 网页照常，一下就换到那颗钮。
    pressAnywhere(e) {
      if (!open) return false;
      if (fieldDrag.open) stale = true;
      fieldDrag.settle();   // 另一个指针按下：拖着的那一格落定，那只手后面来的不算
      const closed = menus.press(e.where);
      return (closed || dialog.now() !== null) && e.onViewport;   // 弹窗开着：按在视口上的那一下也吃掉
    },
    rightClick(at) {   // 「右键」音位只这一个口（输入模块施工单第 16 刀）：手势开着 = 问工具（原地留下、取消）；没有 = 弹菜单
      if (!open) return;
      last = at;
      if (dialog.now()) return;
      if (base.state.gesture) { base.secondary(still(at)); return; }
      contextDevice = at.device; base.context(still(at));
    },
    look(e) { if (!open) return; camera.look(e); },   // 视角音位：交不交给摄像机模块在这里定（现在一律交）
    wheel(e) {
      if (!open) return;
      if (dialog.now()) { camera.wheel(e.dyPx, e.x, e.y); return; }
      const gst = base.state.gesture;
      if (gst && base.gestureWheel(e.notches, e.mods)) return;
      if (!e.mods.ctrl && !e.mods.alt && stepWheelOption(e.notches)) return;
      if (gst && !e.mods.ctrl && !e.mods.alt && softRadiusWheel(gst.tool)) {
        for (let i = 0; i < Math.abs(e.notches); i++) runAction(e.notches > 0 ? "soft.bigger" : "soft.smaller", "软选择半径");
        return;
      }
      camera.wheel(e.dyPx, e.x, e.y);
    },
    gestureInProgress: () => base.state.gesture !== null,
    captured: () => (fieldDrag.open ? "field" : dialog.now() ? "dialog" : base.state.gesture ? "gesture" : popup ? "popup" : null),
    phonology: () => {   // 音系（输入模块 input-abstraction/phonology.ts；2026-12-11 由 penPress、longPressMenu 两个口并成一个；第 14 刀起照手上那把工具自己的声明 ToolClass.phonology，不再查立场表）
      const st = base.state, ph = base.phonologyOf(st.gesture?.tool ?? st.shortcutTool ?? st.tool);
      return {
        penLight: ph.penLight,   // 刀、环切、面、拉出、移动、旋转、缩放、复制声明了「hover」：笔轻按是悬停、重按才算点选
      };
    },
    viewport: viewNow,
  };
  return {
    ui,
    input,
    close() { if (!open) return; setPopup(null); fieldDrag.cancel(); if (dialog.now()) dialog.cancel();   // 弹窗开着就换文档 / 关页：像没做过
      lastStep.dismiss();   // 马后炮拿着的那一份（导入的原图）放掉
      deps.imageImports?.onImport(null); deps.modelImports?.onImport(null); deps.windows?.onColor(null); if (sampling) deps.windows?.sampling(false);
      open = false; images.close(); bc.close(); ac.close(); vc.close(); cc.close(); dc.close(); pc.close(); wnc?.close(); pmc?.close(); for (const l of lists.values()) l.close(); objectWindow.close(); cursors.clear(); },
  };
}
