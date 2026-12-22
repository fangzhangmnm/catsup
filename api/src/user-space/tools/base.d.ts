import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type CommandComment } from "../../document-model/undo/index.ts";
import type { ApiCall, ApiGesture } from "../../systems/api/index.ts";
import type { Occurrences } from "../../document-model/expansion/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import type { FaceRange } from "./face-region.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { type PickHit } from "../../systems/pick/index.ts";
import type { SnapCache } from "../../systems/snap/cache.ts";
import type { Classified } from "../input-abstraction/index.ts";
import { type OptionValue } from "../../controller/tool-options.ts";
import { type HandleFrame } from "./handles.ts";
import { type ContextPopup, type ContextBand, type LastStepEdit, type KeyHint, type PointerSample, type RawPointerSample, type ModeToolVariant, type ToolClass, type ToolPage, type ToolPremise, type SelectionWindowItem, type ToolCtx } from "./tool.ts";
import type { ElementRef } from "../../derived-data/snap-target/index.ts";
import { type EntryDevice, type Phonology } from "../input-abstraction/index.ts";
/** 输入抽象层分好的一下（kind 见 input-abstraction/press.ts InputKind）。右键不在这里：手势里 = secondary()，手势外 = context()（输入模块施工单第 16 刀）。 */
export type PointerInput = Classified<RawPointerSample> & Pick<PointerSample, "windowColor">;
export interface KeyInput {
    readonly kind: "down" | "up";
    readonly key: string;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
}
export interface ToolState {
    readonly tool: string;
    /** keyed = 键盘起手的（「在光标处马上起手」：鼠标一挪就是量）；usesLock = 这一下工具读过锁轴（披露用：工具仪表盘上要不要有锁轴那一格）。 */
    readonly gesture: null | {
        readonly tool: string;
        readonly phase: string;
        readonly keyed: boolean;
        readonly usesLock: boolean; /** 这是重新打开的上一步（给上一步打数，UX 表第 103 件）。 */
        readonly again?: true;
    };
    readonly locks: {
        readonly axis: "x" | "y" | "z" | null;
        readonly plane: "xy" | "yz" | "xz" | null;
    };
    readonly typing: string | null;
    readonly hint: string;
    /** 吸附 / 拾取的标记；on = 这一下吸到 / 拾到的是这一层的哪个点、边、面（拾取高亮，UX 表第 6 件）。 */
    readonly snap: null | {
        readonly at: Pt3;
        readonly kind: string;
        readonly on: ElementRef | null;
    };
    /** 提示行上「按什么做什么」那一排（UX 表第 6 件；怎么拼在 key-hints.ts）。 */
    readonly keys: readonly KeyHint[];
    readonly guides: readonly {
        readonly a: Pt3;
        readonly b: Pt3;
        readonly axis: "x" | "y" | "z" | null;
    }[];
    /** 马后炮（lastStepEdit，UX 表第 43 件）：刚落定的那一步（文档的 HistoryStepId）+ 工具交回的那一份；n 每交一次加一。底座只交出去，不改参数、不判断什么时候收：
     *  这些归马后炮模块（src/user-space/interaction/last-step-edit.ts），交互内核转交。起新手势、换工具、进快捷工具 = null（人做了别的事）。 */
    readonly lastStepEdit: null | {
        readonly n: number;
        readonly step: number;
        readonly edit: LastStepEdit;
    };
    /** 操纵手柄这一刻（和相机无关的那一半；页面用 handles.ts handleDraw 按相机算像素尺寸再画）：手上的工具没手柄 / 没开 / 没选区 = null。 */
    readonly handles: HandleFrame | null;
    /** 小页：没有手势 = 手上的模式工具交的跟着选区的小页（进着快捷工具时没有）；多步手势等下一下的时候 = 手势交的（刀的「完成」）。和手柄那一栏同一个时机算。 */
    readonly page: ToolPage | null;
    /** 框选 / 套索这一刻在屏幕上的那一圈（画布本地 CSS 像素）；没有 = null（页面画虚线）。 */
    readonly area: readonly {
        readonly x: number;
        readonly y: number;
    }[] | null;
    /** 预选：没按下时光标下、按下去会作用在谁（工具的 hover 交的）；没有 = null。 */
    readonly preselect: (PickHit & {
        readonly does?: "remove";
    }) | null;
    /** 右键弹出的东西（底座的 context 问工具交的；n 每交一次加一，壳看 n 变了才开）。x, y = 画布本地 CSS 像素。起新手势 / 换工具 = null。 */
    readonly selectionWindow: null | {
        readonly n: number;
        readonly x: number;
        readonly y: number;
        readonly where: ContextPopup["where"];
        readonly on: ContextPopup["on"];
        readonly bands: readonly ContextBand[];
    };
    /** 空心（UX 表第 3 件）：手势中改的、只管这一下的值；手势落定或取消 = null。snap = 这一下吸不吸（null = 照右上角锁钮）；options = 手势那把工具这一下改过的选项。 */
    readonly once: null | {
        readonly snap: boolean | null;
        readonly options: Readonly<Record<string, OptionValue>>;
    };
    /** 进着的快捷工具（工具类型的 id；UX 表第 40 件）：从进到退出；没有 = null。③ 一进就有手势；④ 等下一下按下时没有手势。 */
    readonly shortcutTool: string | null;
    /** 改过的轴（UX 表第 76 件）：orient / pivot = 朝向、变换中心改过没有（仪表盘那两格照它显示「自定义」）；没改过 = null。 */
    readonly customFrame: null | {
        readonly orient: boolean;
        readonly pivot: boolean;
    };
    /** 正等着改轴的那一下（点了改轴钮、Ctrl + .）。 */
    readonly axisEdit: boolean;
    /** 手上的工具（进着 ④ 快捷工具 = 那一把）这一刻前提没满足、整把用不了（界面把光标打叉）；手势里 = false。绘制工单第 21 刀。 */
    readonly blocked: boolean;
    /** 工具护栏的内容（绘制工单第 21 刀）：按下、进快捷工具被前提拦住的那一下交的；n 每交一次加一；tool = 哪把工具的前提。收的时机见文件头。没有 = null。 */
    readonly guard: null | {
        readonly n: number;
        readonly tool: string;
        readonly why: string;
        readonly consent: ToolPremise["consent"] | null;
    };
}
/** 画面上的标记那五栏（UX 表第 37 件）：去处是画面，不是界面零件。读它的只有交互外围的翻译（src/user-space/interaction/periphery/marks.ts），从 base.marks 读。 */
export type ToolMarks = Pick<ToolState, "snap" | "guides" | "handles" | "area" | "preselect">;
/** 画面上的标记是哪几栏（取账的人照它分：这几栏变了 = 画面要重画）。 */
export declare const MARK_FIELDS: readonly (keyof ToolMarks)[];
/** 给界面那一侧的：底座的状态去掉画面上的标记那五栏。 */
export type ToolUiState = Omit<ToolState, keyof ToolMarks>;
export type ToolField = keyof ToolState;
export interface ToolCursor {
    take(): ReadonlySet<ToolField> | null;
    close(): void;
}
export interface ToolBase {
    setTool(id: string): void;
    /** 这把工具的音系 = 默认音系盖上它自己声明的那几格（ToolClass.phonology；输入模块施工单第 14 刀）。没登记的工具 = 默认。 */
    phonologyOf(id: string): Phonology;
    /** 这把工具（模式工具的变体）这一刻的前提：能用 = null。给界面别处要放同一颗 consent 钮的地方问（大纲窗的图层页放「创建画布…」）；不弹护栏、不说话。 */
    premise(id: string): ToolPremise | null;
    /** 这一刻按着 Shift 是什么意思（工具栏上屏幕上的 Shift 钮写它；2026-12-11）；没有意思 = null（钮不露）。
     *  手势里 = 手势声明的（ToolGesture.shift）；不在手势里 = 手上的模式工具声明的（ModeToolVariant.shift），没声明照种类：①a、②b = 加选（按着 Shift 按下归默认选择行为，
     *  立场表 selectsFirst），别的 = null。④ 快捷工具等着下一下时照它的模式工具的变体答。 */
    shiftMeaning(): string | null;
    /** 快捷按键面板上手上那把工具挂的钮（ModeToolVariant.quickActions；绘制工单第 25 刀）：进着快捷工具 = 那一把的。没有 = 空。 */
    quickActions(): NonNullable<ModeToolVariant["quickActions"]>;
    pointer(e: PointerInput): void;
    /** 进一把快捷工具（快捷键、右键菜单、长按菜单，以后的空格搜索；UX 表第 40、41 件）：at = 光标最后的位置，how = 同一个工具类型下的几种起法，
     *  entry = 起手那一下的设备（快捷键 = "keyboard"；菜单里点的 = 打开菜单那一下的设备），照它定两种进法（文件头「两种进法」）。
     *  怎么进照它快捷工具的变体的 kind（文件头「模式工具和快捷工具」）。手势里进不了；这个工具类型没有快捷工具的变体 = 提示行说一句。 */
    enterShortcutTool(id: string, at: PointerSample, how: string | undefined, entry: EntryDevice): void;
    /** 退出快捷工具（点左栏任何一格）：手势开着 = 取消这一下；没进着 = 什么都不做。 */
    exitShortcutTool(): void;
    /** 改轴（UX 表第 76 件；改轴钮、Ctrl + .）：on = 进 / 出等着改轴的那一下，不给 = 换过来。手势里、进着快捷工具、手上的工具不能改轴、没有选区 = 进不去，提示行说一句。 */
    axisEdit(on?: boolean): void;
    /** 丢掉改过的朝向 / 变换中心那一样（仪表盘上在「自定义」时点了任何一档）。没改过 = 什么都不做。 */
    dropCustomFrame(which: "orient" | "pivot"): void;
    /** 进着的快捷工具是哪一种进法（立场表 ShortcutEntry）（没进着 = null）：atCursor = 在光标处马上起手（键盘、鼠标进的），gizmo = 出把手（笔、手指进的，助残 gizmo）。 */
    shortcutEntry(): "atCursor" | "gizmo" | null;
    /** 给上一步打数（反引号；UX 表第 103 件，user 2026-12-07：「马后炮就是先随便拖一下，然后精确数字更新」）：把刚落定的那一下手势重新打开，光标停在落定那一刻，
     *  之后的打数、X / Y / Z、退格、回车、Esc 走的就是手势里的那一段；回车 / 点一下 = 照新的换掉那一步，Esc / 右键 / 再叫一次 = 原来那一步原样回来。
     *  正在给上一步打数时叫 = 退出。没有刚落定的手势（上一步是即时命令、历史最上面换了、换了一层、那把工具不收打数）= 什么都不做，提示行说一句。 */
    retypeLast(): void;
    /** 一下键（锁轴、打数、退格、手势里按着 Ctrl / Alt）。回车、Esc 不是键，是下面两个音位（输入模块施工单第 15 刀）。 */
    key(e: KeyInput): void;
    /** 「确定」音位（回车、多步手势小页上的「完成」）：手势里 = 落定这一下（打着数的照打的数）；没有手势 = 什么都不做。 */
    confirm(): void;
    /** 「取消」音位（Esc、多步手势小页上的「取消」）：手势里 = 只取消这一下（改轴的那一拖 = 退回拖之前）；没有手势 = 先丢等着改轴、再丢改过的轴、再退出快捷工具（UX 表第 76 件）。 */
    cancel(): void;
    /** 改一个用户配置字段，问底座收不收成空心（UX 表第 3 件）：手势开着、手势那把工具读这个配置组的这个键 = 空心，只管这一下（state.once.options），补一帧，交回 true；
     *  不然交回 false，常驻的值由交互内核写配置（UX 表第 35 件：只有交互内核写配置，底座不写）。 */
    setOption(group: string, key: string, value: OptionValue): boolean;
    /** 改吸附（右上角锁钮）：手势开着 = 空心，只管这一下（state.once.snap），补一帧，交回 true；不然 false（常驻的由交互内核写）。 */
    setSnap(on: boolean): boolean;
    /** 这一刻吸不吸：有空心的照空心，不然照锁钮（锁钮的显示读它）。 */
    snapNow(): boolean;
    /** 手势里按了右键（第四十一刀；输入模块施工单第 16 刀由 pointer 的 secondary 改成这一个口）：问这个手势的 secondary，交回调用 = 照它落定，没有口 / 交回 null = 取消这一下；
     *  给上一步打数时 = 原来那一步原样回来。没有手势 = 什么都不做。 */
    secondary(at: PointerSample): void;
    /** 不在手势里按了右键（2026-11-30）：问手上的工具（没有 context 口 = 装配时递的默认那一份）要弹什么，放进 state.selectionWindow；手势里 = 什么都不做（手势里的右键是 secondary()）。 */
    context(at: PointerSample, pick?: {
        readonly hit: PickHit | null;
    }): void;
    /** 键表认出的动作里归引擎的那几个（自由建模的 M 合并、J 连线；2026-12-02）：问装配时递的 keyItems，交回那几项（项里的调用点的那一刻才算）。
     *  手势里、没递、引擎不认 = null。at = 光标（不在画布上 = null：层次编辑的键 G、Ctrl+G、Ctrl+Shift+G 不要光标，2026-12-06）。 */
    keyItems(at: PointerSample | null, action: string): readonly SelectionWindowItem[] | null;
    /** 手势里先问这一下的工具认不认这个键（ToolGesture.key；页面在查键表之前问）：认了 = true，已经补过一帧。没有手势、打数打到一半、工具不认 = false。 */
    gestureKey(e: KeyInput): boolean;
    /** 手势里滚了一下滚轮（ToolGesture.wheel；交互内核在拿去缩放之前问）：工具认了 = true（凑够了格就补过一帧）。没有手势、工具不认 = false。 */
    gestureWheel(notches: number, mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    }): boolean;
    /** 收起工具护栏（点了 consent：交互内核先读 state.guard.consent、叫这个、再照 consent 做）。没有 = 什么都不做。 */
    dismissGuard(): void;
    /** 现在在哪一层变了（视图里那一格；上岸表第 125 件）：装配的那一处听视图的 cursor，变了叫一次——行号反查对齐、手柄重算、拾取的记忆作废。 */
    layerChanged(): void;
    /** 给界面那一侧的状态（没有画面上的标记那五栏）。 */
    readonly state: ToolUiState;
    /** 画面上的标记（和 state 同一刻的）。 */
    readonly marks: ToolMarks;
    cursor(): ToolCursor;
    close(): void;
}
/** 编辑器场景读不出来时提示行的那一句（全仓只有底座说；以前 default-selection.ts 各说各的）。 */
export declare const NO_SCENE = "\u8FD9\u91CC\u6CA1\u6709\u80FD\u8BFB\u7684\u7F16\u8F91\u5668\u573A\u666F";
/** 底座用到的那几样（document 在最上面、线里别的库不知道它：照 src/systems/snap/cache.ts 写成结构类型，装配时把 document 递进来）。 */
export interface ToolDoc {
    readonly reader: AssetReader;
    /** 依赖图（派生数据）：谁指着谁（部件引擎工单第 7 刀：右键的「做成唯一」问一个定义还有没有别人摆着）。 */
    readonly dependency: DepReads;
    /** 这个根的实例化物体的表（document.instances；第五十三刀：ctx.activeMatrix 直接问它）。 */
    occurrences(root: Guid): Occurrences;
    readonly gestureOpen: boolean;
    /** 开一步，交回票（APIRegistry 的同名口）：往这一步里加命令、退回、发布一帧、落定、取消都经它，底座把它记在这一下手势上（LiveGesture.step）。 */
    beginGesture(label: string): ApiGesture;
    /** 把历史最上面那一步重新变成开着的手势（APIRegistry 的同名口；给上一步打数用，UX 表第 103 件）。 */
    reopenGesture(): ApiGesture | null;
    /** 最近一次叫命令时它说了什么（第四十九刀；文档的 lastComments）。 */
    lastComments(): readonly CommandComment[];
    /** 撤销历史最上面是哪一步（文档现成的）：落定时连同马后炮的那一份交出去。 */
    topHistoryStep(): number | null;
    /** 照自适应的规则办事用（第五十九刀）：接在最上面那一条后面跑一串；被拒交回 { refused }。 */
    runGesture(commands: readonly ApiCall[], opts: {
        readonly label?: string;
        readonly joinTopHistoryStep: true;
    }): unknown[] | {
        readonly refused: "notAtHistoryTop" | "historyEmpty";
    };
    readonly writeLocked: boolean;
    /** 行号反查的放法（文档现成的两个口 + 订阅；上岸表第 95 件）：底座自己不碰，只递给 followEditLayer（只给当前编辑到的这一层留着）。 */
    thingsWithRowReferrers(): Guid[];
    releaseRowReferrers(guid: Guid): void;
    onChanges(fn: (c: {
        readonly why: string;
    }) => void): () => void;
    /** 手柄那一栏听账用（大刀第四十二刀）：文档现成的账，要 json + tables。 */
    subscribeChanges(want: {
        json: true;
        tables: true;
    }): {
        take(): unknown;
        close(): void;
    };
}
export declare function openToolBase(deps: {
    readonly doc: ToolDoc; /** 现在的相机和视口（ctx.lastPointer 配现在的视角用）。不递 = 照那一下自己带的。 */
    readonly viewNow?: () => Pick<PointerSample, "pf" | "vp">; /** 从一张面出发的一片面（组装的那一处把引擎的走法和算过之后的边的标记接起来；绘制工单第 65 刀）。不递 = 说不出。 */
    readonly faceRegion?: (asset: Guid, face: number, range: FaceRange) => readonly number[] | null;
    readonly scene: Guid; /** 现在在哪一层（工作台的视图）：读和写。 */
    readonly layerPath: () => readonly string[];
    readonly setLayerPath: (path: readonly string[]) => void;
    readonly snap: SnapCache;
    readonly tools: readonly ToolClass[];
    readonly options?: (tool: string) => Readonly<Record<string, OptionValue>>; /** 写配置（只有画布上点手柄改手柄的开关和朝向用：指针不经交互内核，直接进底座）；不递 = 写不了（手柄出不来、换不了朝向）。 */
    readonly setHandleSetting?: (group: string, key: string, value: OptionValue) => void; /** 右上角吸附锁钮开没开（配置 snap.lock；笔 / 手指的吸附的底跟它走，规矩在 controller/stance.ts snapsNow）。 */
    readonly snapLock: () => boolean; /** X 光开没开（工作台的视图；2026-12-10 画风工单第 3 刀之后）：开着 = 拾取不判遮挡（点选、预选、框选都带上；X 光下拾什么是拾取系统的规矩）。不递 = 关着。 */
    readonly xray?: () => boolean; /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。 */
    readonly softEdgesVisible?: (path: readonly string[]) => boolean; /** 拾取拾不拾正在编辑的这一层自己的点、边、面（模式表 MODE_FACES.picksOwnElements；绘制 = 不拾，选择只做层级导航）。不递 = 拾。下面的部件照旧都拾得到。 */
    readonly ownElements?: () => boolean; /** 工具没写 context 时右键弹什么（组装的那一处递默认选择行为的那一份）。 */
    readonly context?: ModeToolVariant["context"]; /** 键表认出的动作里归引擎的那几个交什么项（组装的那一处递各家引擎的那一份 + 层次编辑的键）。 */
    readonly keyItems?: (ctx: ToolCtx, at: PointerSample | null, action: string) => readonly SelectionWindowItem[] | null; /** 一个定义的镜像面（它自己坐标架的坐标面；2026-12-09）：吸附多一个目标「在镜像面上」。组装的那一处递修改器系统的那一份；不递 = 没有。 */
    readonly snapPlanes?: (asset: Guid) => readonly {
        readonly axis: 0 | 1 | 2;
    }[]; /** paint target（工作台的视图；绘制工单第 25 刀）。不递 = "color"。 */
    readonly paintTarget?: () => string; /** 这一层的定义里画笔落在哪个图层（点着的图层的 id；绘制工单第 33 刀）。不递 / null = 最上面的那一个。 */
    readonly paintLayer?: (asset: Guid) => number | null; /** 最后那一份表面上的落点（组装的那一处递 derived query；底座不碰派生数据）。不递 = 永远没打中。 */
    readonly surfaceHit?: ToolCtx["surfaceHit"]; /** 写一把工具的一个工具选项（手势落定之后交的 ToolGesture.options：吸管）。不递 = 写不了。 */
    readonly setOption?: (tool: string, key: string, value: OptionValue) => void;
}): ToolBase;
