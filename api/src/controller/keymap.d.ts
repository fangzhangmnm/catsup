import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import { type Chord, type DocumentKey, type KeyEvt } from "./key-names.ts";
export type { Chord, KeyEvt } from "./key-names.ts";
export { chordsOf } from "./key-names.ts";
/** 查表要看的现状（app 层每次按键现算；全是只读）。 */
export interface KeyContext {
    readonly mode: ModeId;
    readonly tool: Tool;
    /** 手势进行中（按下没松 / 点了一下在等第二下 / 键盘起手的模态中）。 */
    readonly gesture: boolean;
    /** 有任何选中（含参考几何）：删除 / Esc 看这个。 */
    readonly anySelection: boolean;
    /** 有工具能动的选中（点 / 边 / 面 / 组 / 组件）：剪切 / 拷贝 / 合并 / 复制并挪看这个（只选着参考线时这几个键不响）。 */
    readonly actableSelection: boolean;
    /** 步行阶段：off / place（放置中）/ walk（FPS）/ edit（原地编辑）。 */
    readonly walk: "off" | "place" | "walk" | "edit";
    /** locomotion 在步行模式（FPS 或原地编辑）。 */
    readonly walking: boolean;
    readonly mirrorSession: boolean;
    /** 当前工具吃哪种锁（null = 不吃：选择 / 橡皮…）。 */
    readonly lockStyle: "axis" | "plane" | null;
    /** 打字要不要这一下（「正在打的字」的唯一主人 controller/typed-input.ts 问：手势中打数 / 刚做完一步的数值小窗，去向它自己定；2026-10-29 周账 F-125 并成一层）。。 */
    readonly typingWants: (e: KeyEvt) => boolean;
    /** 正在打字（缓冲里有字）：自由建模的 1 / 2 / 3 只在没在打的时候归拾取。缺 = 没在打。 */
    readonly typing?: boolean;
}
export interface Binding {
    readonly chord: Chord;
    readonly action: string;
    readonly label: string;
    readonly when?: (c: KeyContext, e: KeyEvt) => boolean;
}
export interface Layer {
    readonly id: string;
    readonly bindings: readonly Binding[]; /** 独占：没绑的键也吞掉、不往下传（FPS 里键盘归走路）。 */
    readonly exclusive?: boolean;
}
export interface Resolved {
    readonly action: string;
    readonly label: string;
    readonly layer: string;
    readonly chord: Chord;
}
/** 按键 → 查键表用的和弦：抽象层认出了名字（统一的键：全选、删除、拷贝……）= 名字，不然照 key-names.ts 的写法拼。 */
export declare function chordOf(e: KeyEvt): Chord;
/**
 * 文档那一层（输入模块施工单第 28 刀，2026-12-17）：文件在就听，不在主视口的键表里（layersOf 不压它）。
 * 和弦写名字（key-names.ts 的 DOCUMENT_KEY_CHORDS）；哪一下算、要不要先给打字的框归输入模块，交互内核只收到名字、照这张表做（documentBinding）。
 */
export declare const DOCUMENT: Layer;
export declare const documentBinding: (key: DocumentKey) => Binding;
/**
 * 参考窗自己的键表（第 28 刀）：指着它的时候键归它。空格 = 播放 / 暂停（音视频的卡），← → 、, . = 上一帧 / 下一帧（视频的卡），粘贴 = 贴进窗。
 * 动作由它的宿主做（src/app/reference-window-host.ts）。
 */
export declare const REFERENCE_WINDOW: Layer;
/** 浮窗的键表（每扇窗一张；没有自己的键的窗不写）。 */
export declare const WINDOW_LAYERS: readonly Layer[];
/** 一扇浮窗的键表里这一下是哪个动作；没有 = null。 */
export declare const resolveWindowKey: (layer: Layer, e: KeyEvt) => string | null;
/** 全局层（主视口的键表里最底的一层）。 */
export declare const GLOBAL: Layer;
/** 自由建模工作台层（Blender 键位；user 10-27「能不能blender 快捷键无缝接上」）。 */
export declare const FREEFORM: Layer;
export declare const GESTURE: Layer;
/** 手势中打数（Blender「S Z 0」= 缩放、锁 Z、打 0、回车；user 10-28 晚「这也是一个新的模式」）：它说要就给它——数字 / 小数点 / 正负号、有数之后的单位字、退格、回车。
 *  X / Y / Z 它不要（单位里没有这三个字母）、N / T 在单位还没开始打时不要（units.ts quantityKey）→ 落到下面的手势层照旧当轴，打到一半也能锁。读法和单位文本框同一个（units.ts parseQuantity / quantityKey）。 */
export declare const TYPING: Layer;
export declare const PICK: Layer;
/** 镜像会话（马前炮）：「确定」音位（回车）= 应用（「取消」走全局那一行）。 */
export declare const MIRROR: Layer;
/** 数值小窗：它说要就给它（数字开头 / 缓冲非空时的单位字母 / 回车 / 退格）。 */
/** 步行三阶段。 */
export declare const WALK_EDIT: Layer;
export declare const WALK_PLACE: Layer;
export declare const WALK_FPS: Layer;
/** [ ] = 画笔、橡皮小一点 / 大一点（WeebPaint 同款；交互内核照手上那把工具露着的那一格大小改）。 */
/** Ctrl+E = 点着的图层向下合并（WeebPaint 同款；交互内核转给图层页的那一颗钮）。 */
export declare const PAINT_MERGE_DOWN = "paint.merge_down";
export declare const PAINT_SIZE_SMALLER = "paint.size_smaller", PAINT_SIZE_BIGGER = "paint.size_bigger";
/** 绘制模式（绘制工单第 25 刀，2026-12-13；键 user 12-13 定 = 讨论日记 talks/20261213-paint-knife25-layout.md，tentative）：
 *  B = 画笔、E = 画笔 / 橡皮切换（WeebPaint 的键；这两条是 user 12-13 点名的，盖过 12-02「模式工具不配快捷键」——那一条说的是建模）；
 *  Shift+X = 吸管（Blender 绘制模式的 Sample Color），I 也是（WeebPaint）；[ ] = 大小（WeebPaint）。
 *  按住 E = 临时橡皮还没做：松键那一下现在到不了交互内核（要给输入模块的接收口加一个成员，先报 user）。 */
export declare const PAINT: Layer;
/** 现在压着哪几层（从底到顶）。纯函数：没有转移，每次按键现算。 */
export declare function layersOf(c: KeyContext): Layer[];
/**
 * 「确定」「取消」两个音位（输入模块施工单第 15 刀，2026-12-11）：键表里这两个不是键，是音位，和弦就写音位的名字。
 * 哪几个键归成这两个音位归输入模块（src/user-space/input-abstraction/confirm-cancel.ts：回车 = 确定、Esc = 取消）；这里只记给人看的写法，和那张表对着。
 * 按键查表（resolveKey）查不到这两行；交互内核收到音位时用 resolvePhoneme 查。
 */
export declare const PHONEME_CHORDS: Readonly<Record<"confirm" | "cancel", {
    readonly full: string;
    readonly short: string;
}>>;
/** 收到「确定」「取消」音位 → 动作（从顶往下第一个绑了这个音位的层；打数层的「*」不算，打数不吃确定、取消）。 */
export declare function resolvePhoneme(c: KeyContext, phoneme: "confirm" | "cancel"): Resolved | "swallow" | null;
/** 这一下按键 → 动作（从顶往下第一个绑了的层）；"swallow" = 独占层吞掉了没绑的键；null = 没人要（交给浏览器）。 */
export declare function resolveKey(c: KeyContext, e: KeyEvt): Resolved | "swallow" | null;
/** 披露 / 帮助页用：现在这个和弦从顶往下各层分别是什么（第一条就是生效的）。 */
export declare function explainKey(c: KeyContext, e: KeyEvt): {
    layer: string;
    label: string;
}[];
/** 和弦 → 一下假的按键（判 when 用）：字母 / 数字按物理键还原。 */
export declare const evtOfChord: (ch: Chord) => KeyEvt;
/**
 * 现在压着的层里带这个修饰键的和弦（从顶往下；同一个和弦第一个生效的那条；when 不成立的跳过、让下层的露出来；独占层到此为止）。
 * 读的人 = app 的状态行：按住 Shift / Ctrl / Alt 一小会儿不按别的键 = 露出来。
 */
export declare function modifierChords(c: KeyContext, mod: "shift" | "ctrl" | "alt"): {
    chord: Chord;
    label: string;
    layer: string;
}[];
/** 和弦给人看：shift+z → Shift+Z；ctrl+shift+b → Ctrl+Shift+B；arrowright → →。 */
/** 键的短记号里「鼠标点一下」的记号：一个私用区的字符，画的人把它换成鼠标小符号（图标格子 src/app/ui/icon-grid.ts）。 */
export declare const MOUSE_CLICK = "\uE000";
/** 带鼠标的键的短记号：修饰键（"alt"、"ctrl+alt"，没有 = ""）+ 点几下（「Alt 点」= ⌥ 加一个鼠标小符号；双击 = 两个）。 */
export declare function mouseKeyText(mods?: string, clicks?: number): string;
/** short = 短记号（格子右上角、菜单行尾这种挤的地方）：Ctrl = ^、Shift = ⇧、Alt = ⌥，Delete = ⌦、Esc = ⎋ 这类也各一个符号，不写加号（⇧D、^R、^⇧B）；里面只有字母、数字和符号。user 2026-12-02：「ctrl shift也许不应该用那么长的单词」。帮助页、提示行照旧写全称。 */
export declare function chordLabel(ch: Chord, short?: boolean): string;
/** 每一层给人看的名字 + 什么时候压上来（层的 id → 一节）。加一层 = 这里一行（守卫：每层都得有）。 */
export declare const LAYER_DOCS: Readonly<Record<string, {
    title: string;
    when: string;
}>>;
export declare const ALL_LAYERS: readonly Layer[];
/** 菜单、胶囊上给人看的键（UX 表第 42 件，2026-12-02 Claude Opus 5.5：键的主人只有这张键表，界面上不手抄）：这个动作在自由建模层、全局层绑的键里取最短的那个。
 *  一个都没绑 = undefined（菜单上就不写键）。 */
export declare function keyTextOf(action: string): string | undefined;
/** 一个工具类型的键（给人看的写法）：拿起它的键（tool.key:…:<工具类型>）或者进它的快捷工具的键（modal:<工具类型>，不带起法的那一条）；没有 = undefined。 */
export declare function toolKeyTextOf(tool: string): string | undefined;
/**
 * 快捷键表（数据 → 文字；帮助页「快捷键」一节就是它）：每层一节、每条 = 和弦（给人看的写法）+ 做什么。工具键的名字由调用方给（左柱那张表的中文，keymap 不认识中文工具名）。
 * 同一层里同一个和弦只列一次（when 分情况的几条合成一行，用「 / 」连）。"*"（数值小窗吃一切）写成一句话。
 * words = 换一种语言写、只列一部分（首发工单第 3 刀，2026-12-28 Claude Code）：缺的照键表的中文、全部列。一条都不剩的和弦不出行。
 */
export interface KeyDocWords {
    /** 一节的标题和「什么时候」。 */
    readonly layer?: (id: string) => {
        readonly title: string;
        readonly when: string;
    };
    /** 一条做什么（工具键也走它，不再问 toolLabel）。 */
    readonly does?: (b: Binding, layer: Layer) => string;
    /** "*" 那一行的键怎么写。 */
    readonly any?: string;
    /** 这一条列不列。 */
    readonly keep?: (b: Binding, layer: Layer) => boolean;
}
export declare function keyDocs(toolLabel: (t: Tool) => string, words?: KeyDocWords): {
    id: string;
    title: string;
    when: string;
    rows: {
        keys: string;
        does: string;
    }[];
}[];
/** 同一个键再按一下 = 组里换下一把（user 10-25；app 层 toolKey 做轮换，数据住这里，提示也读它）：键 → 组（组内第一个 = 那个键原本切到的工具）。 */
export declare const TOOL_CYCLES: Readonly<Record<Chord, readonly Tool[]>>;
/**
 * 工具键能跨到哪些工作台（统筹 11-11）：在这一行的工作台里按工具键、要的工具不在这里 = 明着换到这一行列出的工作台里有这把工具、又管得了正在编辑的这种身体的那个
 * （按工作台表的先后），提示行说一句「换到了『X』工作台」，再拿工具。没在表里 = 不跳：编辑器的 setTool 拒收、说这把工具在哪（它自己从不换工作台）。
 * 内容 = 以前 setTool 悄悄做的那条规则原样（按 B 在哪都拿得到油漆桶，SketchUp 式；user 可能一直在用），只是限定在这张表列出的工作台之间。
 * 画画工作台不出现在这张表里（守卫 test/workbench-tools.test.ts）：从画画出不去（那里 E 人以为是画画的橡皮，以前一按就被切到自由建模、拿建模的橡皮擦掉了模型）、
 * 别处也不能靠工具键进画画（进画画要叫醒画板，只能明着进）。新加的工作台默认不在表里，要通才登记。
 */
export declare const TOOL_KEY_JUMPS: Readonly<Partial<Record<ModeId, readonly ModeId[]>>>;
export interface ToolKey {
    readonly chord: Chord;
    readonly how: "pick" | "cycle" | "modal";
    readonly label: string;
}
/**
 * 这个工作台里这把工具的键（和真按下去同一条 resolveKey；手上拿着别的工具、有选区、没在手势里）：
 * pick = 从别的工具按它就拿起这把；cycle = 那个键的组里再按几下轮到它；modal = 键盘起手（Blender G / R / S / E；label = 键表那一条，带变体时用得上）。
 * inMode = 这个工作台有没有这把工具（轮换只在工作台有的工具里转，app toolKey 同规矩）。
 */
export declare function toolKeysOf(mode: ModeId, tool: Tool, inMode?: (t: Tool) => boolean): ToolKey[];
/** 工具提示里的键那一截（「M · G 键盘起手」；没有键 = ""）：pick 直接写键名；没有 pick 才写 cycle「再按 E / X」；modal 写「G 键盘起手」（同义的并成「Alt+S / Alt+W 键盘起手」）、带变体的写那条的名字（「Ctrl+B 倒角」）。 */
export declare function toolKeyText(mode: ModeId, tool: Tool, inMode?: (t: Tool) => boolean): string;
/** 肌肉记忆层面的「意思」：轴键（axis.press，两个建模工作台的动作里同一套）按轴算一个意思；「选这把工具」和「键盘起手做这件事」是同一个动词就算一个意思。 */
export declare function meaningOf(action: string): string;
/** 拿来比的几个地方（会来回切的：两个建模工作台 × 拿着选择 / 移动，加验证、表面）。 */
export declare const MUSCLE_CONTEXTS: Readonly<Record<string, Omit<KeyContext, "typingWants">>>;
/** 现在的冲突：和弦 → 意思 → 在哪几个地方（没绑的不算；只有一种意思的不列）。 */
export declare function muscleConflicts(): Map<Chord, Map<string, string[]>>;
/**
 * 已知的冲突（10-28 登记 = 当时的现状；UX15 列过前五个），**等 user 逐条拍**：留着（两个工作台各是各的肌肉记忆）/ 改掉某一边。拍了就改这里和键表。
 * 新冒出来的（不在这里）= 守卫红：先想清楚是不是真要这么绑，要的话登记进来并告诉 user。
 */
export declare const KNOWN_CONFLICTS: Readonly<Record<Chord, string>>;
