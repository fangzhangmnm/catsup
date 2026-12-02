import type { OptionDef, OptionValue } from "../../controller/tool-config.ts";
/** 用户配置字段：配置组 + 键 + 值，带声明（种类、名字、取值或范围、单位、图标）。 */
export interface UserConfigField {
    /** 配置组（一把工具、几把工具共用的一组、吸附……）。 */
    readonly group: string;
    readonly key: string;
    readonly def: OptionDef;
    readonly value: OptionValue;
    /** 空心：只管这一下（手势中改的）。 */
    readonly once: boolean;
    readonly readOnly?: true;
}
/** 交互操作项。 */
export interface InteractionActionItem {
    /** 界面原样交回给 act。 */
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    /** held = 常驻的那把（实心）；lent = 借来的那把（空心）；on = 开着。 */
    readonly state?: "held" | "lent" | "on";
    /** 灰着，写明为什么。灰着的项照样可以交回 act：交互内核在提示行说为什么。 */
    readonly disabled?: string;
    /** 点开一组，只认一层。 */
    readonly children?: readonly InteractionActionItem[];
    /** 菜单里这一行前面的小标题。 */
    readonly sectionBefore?: string;
    /** 排在一排钮里时的两个提示：钉在哪一头、放不下时谁先折（大的先）。怎么折归界面那一侧。 */
    readonly pin?: "start" | "end";
    readonly foldPriority?: number;
}
/** 交互提示文案：提示行上的东西。 */
export interface InteractionTooltipText {
    /** 工具的提示，或者刚才那一下的结果。 */
    readonly text: string;
    /** 按什么做什么。 */
    readonly keys: readonly {
        readonly keys: string;
        readonly does: string;
    }[];
    readonly locks: {
        readonly axis: "x" | "y" | "z" | null;
        readonly plane: "xy" | "yz" | "xz" | null;
    };
    /** 正在打的数；没在打 = null。 */
    readonly typing: string | null;
}
/** 左栏的一组：常驻的几把 + 用过才长出来的那一段（最多露 budget 格；fill = 用过的不够时按顺序补满）。「这次会话用过哪几把」是界面那一侧的排版记忆。 */
export interface RailGroup {
    readonly id: string;
    readonly pinned: readonly InteractionActionItem[];
    readonly pool: readonly InteractionActionItem[];
    readonly budget: number;
    readonly fill: boolean;
}
/** 弹出的东西：上面一排钮（capsule，带固定收在「…」里的 more），下面菜单（menu）。x、y = 画布本地 CSS 像素。n 每弹一次换一个数。 */
export interface InteractionPopup {
    readonly n: number;
    readonly x: number;
    readonly y: number;
    /** 弹在什么上面（界面只拿它挑样式）：selection / unselected / empty = 右键点在哪；menu = 键叫出来的小菜单。 */
    readonly where: string;
    readonly capsule: readonly InteractionActionItem[];
    readonly more: readonly InteractionActionItem[];
    readonly menu: readonly InteractionActionItem[];
}
/** 一次拖动的三段：start = 开始拖（挪过门槛的那一刻）；move = 拖动中（每挪一下）；end = 拖完（松手或者被系统取消）。 */
export type DragPhase = "start" | "move" | "end";
/** 可以拖动的控件：按住拖的东西，不是命令。界面交回 drag(id, 哪一段, 这一下挪了多少)。按下没拖就松手不算拖，三段都不交。 */
export interface DragControl {
    /** 界面原样交回给 drag。 */
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    /** 按下没拖就松手 = 点了这一个交互操作项（交回 act）；没有 = 点一下不做事。 */
    readonly tap?: string;
}
/** 右上角的视图方块：一个可以拖动的控件，加上它要画的相机的三个方向（世界坐标里的单位向量，x、y、z）和投影。 */
export interface ViewCube {
    readonly drag: DragControl;
    /** 点六个轴球之一 = act(axisTap + 轴球的名字)，名字 = +x -x +y -y +z -z。 */
    readonly axisTap: string;
    /** 空处双击 = act(emptyDoubleTap)。 */
    readonly emptyDoubleTap: string;
    readonly right: readonly [number, number, number];
    readonly up: readonly [number, number, number];
    readonly forward: readonly [number, number, number];
    readonly projection: "ortho" | "persp";
    /** 透视的竖直视场角（弧度）。 */
    readonly fovY: number;
}
/** 右上角看哪里的那一组：视图方块、下面一排拖柄。 */
export interface ViewNavigationDisplay {
    readonly cube: ViewCube;
    readonly handles: readonly DragControl[];
}
/** 界面要显示的状态。每一栏只由三种东西组成（加上摆放要的数）。 */
export interface InteractionDisplay {
    readonly rail: readonly RailGroup[];
    /** 借来的那把（键盘起手借的）；没有 = null。 */
    readonly lent: InteractionActionItem | null;
    /** 常驻的钮：撤销、重做。 */
    readonly fixed: readonly InteractionActionItem[];
    readonly popup: InteractionPopup | null;
    readonly status: InteractionTooltipText;
    /** 所有窗藏着没有（\ 键）。 */
    readonly chrome: "shown" | "hidden";
    /** 右上角的视图方块和拖柄。 */
    readonly viewNavigation: ViewNavigationDisplay;
}
export type InteractionDisplayColumn = keyof InteractionDisplay;
export interface InteractionUiCursor {
    /** 第一次 = null（整份都读）；之后 = 上次取过以后变了的栏。 */
    take(): ReadonlySet<InteractionDisplayColumn> | null;
    close(): void;
}
/** 界面零件人弹出的东西关了（点在外面、按了 Esc）时交回的 id。 */
export declare const POPUP_DISMISS = "popup.dismiss";
/** 交互内核和界面之间的抽象接口。 */
export interface InteractionUiInterface {
    /** 往外：一份算出来的只读数据。 */
    readonly display: InteractionDisplay;
    /** 往外：开一本账。 */
    cursor(): InteractionUiCursor;
    /** 往回：改一个用户配置字段。写到哪（常驻 / 只管这一下）由交互内核照这一刻的状态定。 */
    set(group: string, key: string, value: OptionValue): void;
    /** 往回：点了一个交互操作项。做成没成、说什么，从 display.status 出来。 */
    act(id: string): void;
    /** 往回：拖了一个可以拖动的控件。start、end 时挪的量是 0；move 时 = 这一下挪了多少（CSS 像素；右、下为正）。拖了做什么由交互内核定。 */
    drag(id: string, phase: DragPhase, dxPx: number, dyPx: number): void;
}
