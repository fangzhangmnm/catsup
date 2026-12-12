import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import type { SelMode } from "./ids.ts";
/** 没选区时按下作用在谁上（= 捕捉优先级；半径见 solver.ts HIT_PX / MESH_VERT_HIT_PX）。 */
export type Grab = "element" | "face" | "pointOrEdge" | "pick" | "scrub" | "handle" | "ground" | "none";
/** 点一下（没拖）是什么。 */
export type Tap = "select" | "place" | "drop" | "apply" | "none";
/** 没选区又按在空处拖是什么。 */
export type EmptyDrag = "box" | "lasso" | "scrub" | "none";
/** 默认沿什么动 / 沿什么量。 */
export type Direction = "frame" | "normal" | "perp" | "inPlane" | "viewPlane" | "viewAxis" | "uniform" | "drawPlane" | "none";
/** 吸附立场（user 10-28「cad的理科生脑子是复杂吸附，自由建模摸形体…是viewport no snapping」）。 */
export type SnapStance = "infer" | "off" | "none";
/** 变换中心（user 10-26「不要叫轴心。叫变换中心」；默认按选的是什么：单组件 = 它的原点、散几何 / 多组件 = 包围盒；临时 = pick）。 */
export type Center = "auto" | "grab" | "mean" | "bbox" | "none";
/** 做完以后选区去哪（user 10-28「如果一开始没选区的话…操作好了还是没选区…只有有选区的时候才保留选区」）。 */
export type After = "keepIfHad" | "keep" | "clear" | "none";
export interface Stance {
    readonly grab: Grab;
    readonly tap: Tap;
    readonly emptyDrag: EmptyDrag;
    readonly direction: Direction;
    readonly snap: SnapStance;
    /** 按住 Shift = 什么（人话；规律 = 把本工作台的吸附立场反过来；选择 = 加 / 切换；UX 心智模型 §3-3 等手柄上线后统一）。 */
    readonly shift: string;
    /** 按住 Ctrl（⌘）= 这把工具的另一种做法（复制 / 从中心 / 加边 / 溶解 / 减选 / 吸色…）；"—" = 没有。 */
    readonly ctrl: string;
    /** 按住 Alt = 换目标 / 换变体（环 / 洞、沿法线…）；"—" = 没有（Alt 还当复制 = UX 心智模型 §3-2 要改）。 */
    readonly alt: string;
    readonly center: Center;
    /** 方向键 / X Y Z 锁的种类（= ToolHandler.lock；null = 这把工具不吃锁）。 */
    readonly lock: "axis" | "plane" | null;
    /** 手势语法（= ToolHandler.grammar）：steps = 按下 / 点 = 一步、再按 = 落定；direct = 按住拖、松手提交。 */
    readonly grammar: "steps" | "direct";
    readonly after: After;
    /** 充能（硬表面：悬停停留的点进充能集，生命周期 = 工具子步）。 */
    readonly charge: boolean;
    /** 意图门（硬表面：屏上拖的方向判意图，反方向的吸附不合法）。 */
    readonly intent: boolean;
    /**
     * 有选区时按下作用在什么上（账本 UX30，user 10-28「move类的东西，在有选择的时候，如果空白处拖动是类似blender的做法，但是如果有明显的选择含义，比如点一个点，那么还是换选择」
     * 「所以相当于看点的是选区，空白，还是选区外的可选择对象」）：split3 = 按在选区上（含选中面 / 边的边和点）→ 对选区做；空处 → 对选区做（Blender）；
     * 选区外的可选对象 → 选区换成它、再做、做完留着它。缺 = 这把工具的手势模块自己管（硬表面 SketchUp 语义、画线 / 刮 / 尺规不看选区）。读的人 = tools/selecting.ts pressTarget。
     */
    readonly press?: "split3";
    /** 还没做的部分（表里先写明立场、不发明行为）。 */
    readonly todo?: string;
}
/**
 * 选区布尔的默认值按手势 × 设备（UX 心智模型 §3-7 user 10-28 拍：鼠标 点 = 替换 / 框 = 替换 / 套索 = 加；笔 点 = 切换 / 框 = 加 / 套索 = 加——笔没有 Shift，框错了清掉重来；手指以后、先照笔）。
 * 设备词定死：mouse = 键鼠；pen = iPad 上的 Apple Pencil（有触屏的设备）；finger = 没有笔的触屏（以后）。Shift / Ctrl / 右下角「选区」两档在这上面覆盖（selecting.ts selModeOf）。
 */
export type Device = "mouse" | "pen" | "finger";
export declare const BOOLEAN_DEFAULT: Readonly<Record<Device, Readonly<Record<"click" | "box" | "lasso", SelMode>>>>;
/** 吸附的底（自由建模 `snap: "off"` 那些工具；周账 F-128，user 10-29「shift是反转吸附同意。不过这样的话触屏版的shift clip的话需要是一开始默认开着吸附，然后toggle反转」）：
 *  鼠标 = 底是关（Blender：naive G 就是屏幕空间，按住 Shift 才吸）；笔 / 手指 = 底跟右上角吸附锁钮（和硬表面同一颗钮，开着就吸），键名芯片锁住 Shift = 反过来。
 *  规律一句话：吸 = 底 XOR Shift，没有第三种状态；硬表面的底一直是锁钮（stance "infer"），不在此列。读它的只有 snapsNow（下面）。 */
export declare const SNAP_BASE: Readonly<Record<Device, "lock" | "off">>;
/** 这一下吸不吸（自由建模挪 / 转 / 缩 / 挤出）：只看右上角吸附锁钮（工作台 snap_lock 键），鼠标、笔、手指一样。规矩只在这里。
 *  手势中改的（点锁钮、按住 Ctrl）是空心、只管这一下，由工具的底座在这个值上面盖一层（src/user-space/tools/base.ts 文件头「全局规则」；UX 表第 3 件，2026-11-30）。
 *  2026-11-28 Claude Opus 5.5（上岸表第 15 件；user 11-28「规矩放进现有的立场表，输入层保持无知，新加的只有锁钮那一个键」）。
 *  2026-11-30 Claude Opus 5.5 改：user 11-30「要不要shift变成微调，然后吸附是之前有一个手动开关的？」「这么说是因为吸附有不同语义，还会吸grid。我建议默认关吧」——
 *  手势里 Shift 一律是微调（照 Blender），10-29 那条「shift是反转吸附」（周账 F-128，上面 SNAP_BASE 的出处）在新程序里作废；锁钮新文件默认关（workbench/keys.ts SNAP_LOCK）。 */
export declare function snapsNow(lockOn: boolean): boolean;
/** 选区方式（配置表 select.mode 的四档，照 Blender 工具头：替换 / 加选 / 减选 / 切换）。2026-12-02 UX 表第 43 件第四版：「自动」「多选」退了，不再照设备猜（上面 BOOLEAN_DEFAULT 只剩老程序读）。 */
export type SelectionMode = "replace" | "add" | "subtract" | "xor";
/** 点选这一下怎么合进已有选区：按住 Shift / Ctrl = 切换（键鼠照旧；Ctrl 点在有 Active Selection 时是最短路径，那一条在默认选择行为里先判）；不然照选区方式，切换 = toggle。 */
export declare function clickModeNow(mode: string, mods: {
    readonly shift: boolean;
    readonly ctrl: boolean;
}): "replace" | "add" | "subtract" | "toggle";
/** 双击、三击这一下怎么合进已有选区（2026-12-02，user「shift的时候双击的逻辑有点乱，理一下」）：双击、三击 = 把点中的这一个长大（它和周围 / 一圈 / 连着的一整块），
 *  结果只看这一次，不管前面那一下单击做了什么。Shift = 加上（只加不减）、Ctrl = 去掉（同 Ctrl 拖）；不按修饰键照选区方式：替换 = 换成长大的那一块，加选、切换 = 加上，减选 = 去掉。 */
export declare function multiClickModeNow(mode: string, mods: {
    readonly shift: boolean;
    readonly ctrl: boolean;
}): "replace" | "add" | "remove";
/** 框选 / 套索这一下怎么合进已有选区：Ctrl = 减；Shift = 加；不然照选区方式。框和套索一样（以前鼠标的套索默认加，2026-12-02 照 Blender 改成跟着选区方式）。 */
export declare function areaModeNow(mode: string, mods: {
    readonly shift: boolean;
    readonly ctrl: boolean;
}): SelectionMode;
/** 点第二下弹操纵手柄（自由建模的移动 / 旋转 / 缩放 / 挤出；tools/mesh-handles.ts；v0.17.61 起 = 选中以后再点它，不是双击）。按设备一行。
 *  10-29 早些时候记的是「只针对触屏自由建模」（gizmo 设计稿 §8）；user 10-29 夜「mesh模式移动的时候单击新图元或者单击选区的时候应该出现gizmos……这个是mesh的行为，和brep没关系」
 *  → 三种指针都开（硬表面不走这里）。要回到只给触屏 = 鼠标那格改 false（右下「手柄」开关照样能手动开）。2026-10-30 Claude Opus 5.5 */
export declare const HANDLES_ON_TAP: Readonly<Record<Device, boolean>>;
/** 键鼠「先选，再快捷键，再拖」；笔「先选工具，再选，再拖」——两种顺序互斥，按设备分（user 2026-11-29：「键盘鼠标 模式 和笔模式的交互是互斥的 键鼠是先选，然后快捷键，然后拖动 笔是选工具，然后选，然后拖动」；
 *  在键鼠上推翻 UX30 的「有选区时拖空白 = 拖选区」：「同意：键鼠在任何工具里都能「先框选、再 G」。 同意」）。
 *  会选的工具（移动 / 旋转 / 缩放 / 沿法线 / 挤出 / 插入）里：鼠标按在这把工具抓不到的地方（空白、别的部件），或者按着 Shift / Ctrl 按下 = 这一下交给「选」（点 = 选 / Shift 加减，拖 = 框选 / 套索，Shift 加、Ctrl 减）；
 *  按在把手上、键盘起手不走这里。拖起来以后 Shift 是微调（这一问只在按下那一刻问；2026-11-30 前是吸附）。笔、手指照 11-13 的（UX30：按在空白处 = 对选区做；笔轻按不出框）。2026-11-29 Claude Opus 5.5
 *  2026-12-11（Claude Opus 5.5）：按着 Shift / Ctrl 按下 = 交给「选」不再只限鼠标。笔、手指以前没有 Shift，这一格走不到；工具栏上有了屏幕上的 Shift 钮
 *  （user 12-11「这样用笔的时候多选的问题就解决了」），按着它是人明说要选，和鼠标一样。「按在抓不到的地方」那一格照旧只给鼠标。 */
export declare function selectsFirst(device: Device, notGrabbable: boolean, mods: {
    readonly shift: boolean;
    readonly ctrl: boolean;
}): boolean;
/**
 * 快捷工具的两种进法（UX 表第 41 件；user 11-30「我在想的是快捷工具就做键鼠快捷范式和gizmos模式范式两种，看你怎么进」「快捷工具的两种范式由起手那一下的设备定 对的」）：
 *   · "atCursor" 在光标处马上起手：挪鼠标定量（键盘、鼠标进的）。
 *   · "gizmo"    出把手：出这把工具那一家把手（助残 gizmo），拖把手定量（笔、手指、以后的 VR 手柄进的）。
 * 只看起手那一下的设备，不看这台机器（同一台 iPad 接了键盘，按 G 就是在光标处马上起手）。手指跟着笔走（user 12-11：程序判断不了，键鼠的人也会摸触屏）。
 * 2026-12-11 从输入模块（原 devices.ts）搬来：交互范式是纯概念、不进机制（user 11-30、12-11），按设备分的规则都住立场表（Claude Opus 5.5）。
 * 同日施工单第 9 刀改名（user「几个名字都按照你的提议改一下」）：ShortcutParadigm / shortcutParadigmOf → ShortcutEntry / shortcutEntryOf，"keyMouseShortcut" → "atCursor"；
 *   这里说的是快捷工具从哪一下进、进来先做什么，不是交互范式。user 11-30 的叫法是「键鼠快捷范式」「gizmos 模式范式」。
 */
export type ShortcutEntry = "atCursor" | "gizmo";
export declare function shortcutEntryOf(entry: "keyboard" | "mouse" | "pen" | "touch"): ShortcutEntry;
export declare const STANCE: Readonly<Record<ModeId, Partial<Record<Tool, Stance>>>>;
/** 这把工具在这个工作台的立场（没有 = 守卫测试会红；运行时返回 undefined 让调用方自己兜底）。 */
export declare function stanceOf(mode: ModeId, tool: Tool): Stance | undefined;
/** 指针种类 → 设备词（鼠标 / 笔 / 手指）。手指版还没做：有触屏的设备上 touch 指针先按笔的默认。 */
/**
 * 笔用哪种按法（笔的设计稿 ai-docs/20261113-freeform-pen-grammar.md 第三节那张表）：seek = 要先找位置的（轻按 / 悬空 = 找位置，重按 = 下点：刀的每个点、环切点哪条边……）；
 * grab = 重按起、重按或抬笔落定（移动 / 缩 / 转 / 挤出 / 插入 / 倒角，第七节第 6 步）；不在表里 = 轻按就算点击（选东西、按钮、拖柄、橡皮、笔刷、画画的一笔）。
 * 判到重按时笔尖闪一圈只给表里的工具（不在表里的工具里按重了什么都不发生，不该闪）。重按怎么判在 hard-press.ts，工具自己不读压力。
 * 进表的工具，输入翻成「找位置 / 下点 / 抬笔」在 editor/seek-input.ts；报压感的笔抬起先等抬笔宽限（feel.ts LIFT_GRACE_MS，设置里能改）。
 * 刀第一个进来（第七节第 3 步）；移动 / 旋转 / 缩放 / 沿法线 / 挤出 / 变换 / 插入·倒角 = grab（第七节第 6 步：笔轻 = 选、重 = 抓，翻译在 controller/grab-relay.ts；2026-11-13 Claude Opus 5.5）。
 * 过渡的做法（统筹 11-13）：只许这张表知道哪把工具算哪一族，别处不许按工具名分叉；「命令和工具分家」那一轮手势重做时并进每把工具自己的手势定义。
 */
export type PenPress = "seek" | "grab";
/**
 * **新程序不再读这张表**（输入模块施工单第 14 刀，2026-12-11）：每把工具自己声明音系（ToolClass.phonology，src/user-space/tools/tool.ts），交互内核照手上那把工具答；这张表只剩老程序（src/app/main.ts）在读。
 * 以前（2026-11-30，UX 表第 2 件，Claude Opus 5.5）：输入抽象层（src/user-space/input-abstraction/press.ts）按下时问这张表——在表里 = 笔要重按才算按下（seek 和 grab 眼下一样：
 * 轻按找位置、重按起手、抬笔落定；grab 的「轻点选、轻按把手就拖」没接），不在表里 = 笔尖碰到就算按下。拉出（create）照设计稿第三节「轻按找位置，重按定位置」进表。
 */
export declare const PEN_PRESS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, PenPress>>>>>;
export declare function penPressOf(mode: ModeId, tool: Tool): PenPress | null;
export declare function deviceOf(pointerType: string): Device;
