import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import { type InputReceiver, type MenuLayers } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { type EditAidTier, type FloatWindowState } from "../workbench/keys.ts";
import { type OrbitCamera, type Viewport } from "../../view/camera.ts";
import { type InteractionDoc } from "./actions.ts";
import { type LastStepEditDoc } from "./last-step-edit.ts";
import type { ImageImport } from "../../image-import/index.ts";
import { type ModelImport } from "./model-import-step.ts";
import { type DialogDoc } from "./dialog.ts";
import { type HierarchyDeps } from "./lists/hierarchy.ts";
import type { ColorNaming } from "./lists/layer-split.ts";
import { type ObjectWindowDeps } from "./object-window.ts";
import { type InteractionActionItem, type InteractionUiInterface } from "./ui-interface.ts";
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
    cursor(): {
        take(): boolean;
        close(): void;
    };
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
export interface ModelImportPort {
    onImport(fn: ((model: ModelImport) => void) | null): void;
}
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
        readonly note: {
            readonly n: number;
            readonly text: string;
        } | null;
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
    cursor(): {
        take(): boolean;
        close(): void;
    };
    /** 做一个文档的动作（DOCUMENT_ACTIONS 里的 id）。做成没成从 state().note 出来。 */
    act(id: string): void;
    /** 读不了的数据（大纲窗那一页，2026-12-10）：一样一行；清掉 / 放回一行。做成没成从 state().note 出来。 */
    carried(): readonly {
        readonly id: string;
        readonly label: string;
        readonly note: string;
        readonly blocked: string | null;
        readonly cleared: boolean;
    }[];
    carriedToggle(id: string): void;
}
/** 页面这一级的动作（☰ 里文档那几项之外的：导入导出、设置、口令、开发者、帮助；2026-12-09 加的）：壳递，原样交回。 */
export interface PageMenuPort {
    /** ☰ 里的项（id 交回 act；在哪一页照 tab = 放置表 MENU_TABS 的 id，分段照 sectionBefore；灰着的写 disabled）。 */
    items(): readonly InteractionActionItem[];
    /** 开一本账：take() = 上次取过以后 items 变过没有。 */
    cursor(): {
        take(): boolean;
        close(): void;
    };
    act(id: string): void;
}
/**
 * 开着的菜单（输入模块施工单第 29 刀，2026-12-17）：开着哪几层、什么时候收的规矩在输入闸那一份（input-abstraction/menu-layers.ts），这里弹出的那一页也是其中一层。
 * popupContains = 一下按下落在画出来的那一页上吗（页由界面那一侧画；落点对这里不透明）。
 */
export interface OpenMenusPort {
    readonly layers: MenuLayers;
    popupContains(where: unknown): boolean;
}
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
    readonly autoTier?: () => {
        readonly gizmo: Exclude<EditAidTier, "auto">;
        readonly element: Exclude<EditAidTier, "auto">;
    } | null;
}
export declare function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel;
