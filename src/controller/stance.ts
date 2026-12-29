// controller/stance.ts —— 工具的立场表：每把工具 × 每个工作台一行，写明它「抓什么 / 点一下是什么 / 空处拖是什么 / 沿什么动 / 吸不吸 / 修饰键 / 变换中心 / 做完选区去留」。
// created 2026-10-28 by Claude Fable 5.1（0.16 镜像 + UX 整理纪元；UX 心智模型 `ai-docs/20261028-ux-mental-model.md` §2.3 / §7 原话对账）。
//
// 为什么是一张表（user 10-28）：「关键是不同的子工具的选择逻辑是不是都不一样。能不能把这些逻辑整理出来做一个深模块窄接口」「我嘲笑pre ai modeling software的原因是他们是直乘。所以才需要配置用户preference
// = 元编程…我们现在都变成我们自己的立场。比如我之前说了select和lasso和rect select走不同的默认布尔模式，然后用的轴向也是不一样的…这个是智能，但是这个的智能的实现能不能不屎山」。
// 立场 = 数据，不是散在各工具里的 if：同一把工具在硬表面（SketchUp 语义）和自由建模（Blender 语义）立场不同 = 表里两行并排（周账 F-117「两套肌肉记忆焊在一起」的解法：把焊缝画出来）。
// 工具模块（tools/*.ts）只剩「拿到目标以后做什么」。引擎读表的地方：tools/selecting.ts（抓什么 / 布尔默认）、tool-config.ts（「选区」两档的出厂值按设备）；守卫 test/stance.test.ts（每把工具每个工作台必有一行、语法 / 锁和手势模块一致）。
// 住在 src/controller/（user 10-28「控制器的代码单独一个文件夹 对」）：控制器 = 无头骑士，这个文件夹里不许运行时 import 内核 / 网格 / three / DOM（守卫同一个测试）；老文件碰到哪个搬哪个。
// 这一版 = 零行为变更：每格按 v0.15.46 的现状填，出处见心智模型 §7（原话 → 格子）。还没做的（套索、选区把手…）在表里标 todo，不发明行为。
import { uiText } from "./ui-language.ts";
import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import type { SelMode } from "./ids.ts";

/** 没选区时按下作用在谁上（= 捕捉优先级；半径见 solver.ts HIT_PX / MESH_VERT_HIT_PX）。 */
export type Grab =
  | "element"       // 点 > 边 > 面（常量半径）
  | "face"          // 只认面（点和边不挡路，小面也按得到；挤边 / 点 = 先选中）
  | "pointOrEdge"   // 点 / 边上的点（切割的落点）
  | "pick"          // 取点：吸附求解出来的那个点（画线 / 卷尺这类）
  | "scrub"         // 刮：按住划过的都算（橡皮 / 油漆桶）
  | "handle"        // 把手 / 缩放柄
  | "ground"        // 地面（步行放置）
  | "none";
/** 点一下（没拖）是什么。 */
export type Tap =
  | "select"        // 选它 / 点空处清（和选择工具同一套 selecting.ts clickSelect）
  | "place"         // 放这一步的点（SketchUp 点 → 挪 → 点 / 画线点 → 点）
  | "drop"          // 落点（切割）
  | "apply"         // 直接做（油漆桶点一下 = 涂；橡皮点一下 = 擦）
  | "none";
/** 没选区又按在空处拖是什么。 */
export type EmptyDrag = "box" | "lasso" | "scrub" | "none";
/** 默认沿什么动 / 沿什么量。 */
export type Direction =
  | "frame"      // 坐标架（硬表面：推断的轴 / 面 / 点，user 10-28「硬表面默认轴…用轴来设定绘图面」）
  | "normal"     // 法向（挤出面；沿法线）
  | "perp"       // 垂直（挤出边 / 点，user「默认垂直」）
  | "inPlane"    // 面内（偏移 / 插入）
  | "viewPlane"  // 视线平面（自由建模挪 = 相对拖）
  | "viewAxis"   // 绕视线（自由建模转）
  | "uniform"    // 均匀（自由建模缩）
  | "drawPlane"  // 画面平面（画线 / 矩形 / 圆 / 弧 / 尺规：从相机或坐标架挑）
  | "none";
/** 吸附立场（user 10-28「cad的理科生脑子是复杂吸附，自由建模摸形体…是viewport no snapping」）。 */
export type SnapStance =
  | "infer"   // 硬表面：默认推断（点 / 边 / 面 / 轴 / 格点 / 整格 / 15°），Shift = 临时反过来
  | "off"     // 自由建模：吸不吸只看右上角吸附锁钮（snapsNow，2026-11-30；吸 = 点 > 线 > 面 / 15° / 0.1 一档），Shift = 微调
  | "none";   // 根本没有吸附这回事（草稿 / 步行 / 选择）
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
export const BOOLEAN_DEFAULT: Readonly<Record<Device, Readonly<Record<"click" | "box" | "lasso", SelMode>>>> = {
  mouse: { click: "replace", box: "replace", lasso: "add" },
  pen: { click: "toggle", box: "add", lasso: "add" },
  finger: { click: "toggle", box: "add", lasso: "add" },
};

/** 吸附的底（自由建模 `snap: "off"` 那些工具；周账 F-128，user 10-29「shift是反转吸附同意。不过这样的话触屏版的shift clip的话需要是一开始默认开着吸附，然后toggle反转」）：
 *  鼠标 = 底是关（Blender：naive G 就是屏幕空间，按住 Shift 才吸）；笔 / 手指 = 底跟右上角吸附锁钮（和硬表面同一颗钮，开着就吸），键名芯片锁住 Shift = 反过来。
 *  规律一句话：吸 = 底 XOR Shift，没有第三种状态；硬表面的底一直是锁钮（stance "infer"），不在此列。读它的只有 snapsNow（下面）。 */
export const SNAP_BASE: Readonly<Record<Device, "lock" | "off">> = { mouse: "off", pen: "lock", finger: "lock" };   // 只剩老程序（src/editor/）读；新程序的规矩见下面 snapsNow
/** 这一下吸不吸（自由建模挪 / 转 / 缩 / 挤出）：只看右上角吸附锁钮（工作台 snap_lock 键），鼠标、笔、手指一样。规矩只在这里。
 *  手势中改的（点锁钮、按住 Ctrl）是空心、只管这一下，由工具的底座在这个值上面盖一层（src/user-space/tools/base.ts 文件头「全局规则」；UX 表第 3 件，2026-11-30）。
 *  2026-11-28 Claude Opus 5.5（上岸表第 15 件；user 11-28「规矩放进现有的立场表，输入层保持无知，新加的只有锁钮那一个键」）。
 *  2026-11-30 Claude Opus 5.5 改：user 11-30「要不要shift变成微调，然后吸附是之前有一个手动开关的？」「这么说是因为吸附有不同语义，还会吸grid。我建议默认关吧」——
 *  手势里 Shift 一律是微调（照 Blender），10-29 那条「shift是反转吸附」（周账 F-128，上面 SNAP_BASE 的出处）在新程序里作废；锁钮新文件默认关（workbench/keys.ts SNAP_LOCK）。 */
export function snapsNow(lockOn: boolean): boolean { return lockOn; }
/** 选区方式（配置表 select.mode 的四档，照 Blender 工具头：替换 / 加选 / 减选 / 切换）。2026-12-02 UX 表第 43 件第四版：「自动」「多选」退了，不再照设备猜（上面 BOOLEAN_DEFAULT 只剩老程序读）。 */
export type SelectionMode = "replace" | "add" | "subtract" | "xor";
const modeOf = (mode: string): SelectionMode => (mode === "add" || mode === "subtract" || mode === "xor" ? mode : "replace");
/** 点选这一下怎么合进已有选区：按住 Shift / Ctrl = 切换（键鼠照旧；Ctrl 点在有 Active Selection 时是最短路径，那一条在默认选择行为里先判）；不然照选区方式，切换 = toggle。 */
export function clickModeNow(mode: string, mods: { readonly shift: boolean; readonly ctrl: boolean }): "replace" | "add" | "subtract" | "toggle" {
  if (mods.shift || mods.ctrl) return "toggle";
  const m = modeOf(mode);
  return m === "xor" ? "toggle" : m;
}
/** 双击、三击这一下怎么合进已有选区（2026-12-02，user「shift的时候双击的逻辑有点乱，理一下」）：双击、三击 = 把点中的这一个长大（它和周围 / 一圈 / 连着的一整块），
 *  结果只看这一次，不管前面那一下单击做了什么。Shift = 加上（只加不减）、Ctrl = 去掉（同 Ctrl 拖）；不按修饰键照选区方式：替换 = 换成长大的那一块，加选、切换 = 加上，减选 = 去掉。 */
export function multiClickModeNow(mode: string, mods: { readonly shift: boolean; readonly ctrl: boolean }): "replace" | "add" | "remove" {
  if (mods.shift) return "add";
  if (mods.ctrl) return "remove";
  const m = modeOf(mode);
  return m === "replace" ? "replace" : m === "subtract" ? "remove" : "add";
}
/** 框选 / 套索这一下怎么合进已有选区：Ctrl = 减；Shift = 加；不然照选区方式。框和套索一样（以前鼠标的套索默认加，2026-12-02 照 Blender 改成跟着选区方式）。 */
export function areaModeNow(mode: string, mods: { readonly shift: boolean; readonly ctrl: boolean }): SelectionMode {
  if (mods.ctrl) return "subtract";
  if (mods.shift) return "add";
  return modeOf(mode);
}
/** 点第二下弹操纵手柄（自由建模的移动 / 旋转 / 缩放 / 挤出；tools/mesh-handles.ts；v0.17.61 起 = 选中以后再点它，不是双击）。按设备一行。
 *  10-29 早些时候记的是「只针对触屏自由建模」（gizmo 设计稿 §8）；user 10-29 夜「mesh模式移动的时候单击新图元或者单击选区的时候应该出现gizmos……这个是mesh的行为，和brep没关系」
 *  → 三种指针都开（硬表面不走这里）。要回到只给触屏 = 鼠标那格改 false（右下「手柄」开关照样能手动开）。2026-10-30 Claude Opus 5.5 */
export const HANDLES_ON_TAP: Readonly<Record<Device, boolean>> = { mouse: true, pen: true, finger: true };
/** 键鼠「先选，再快捷键，再拖」；笔「先选工具，再选，再拖」——两种顺序互斥，按设备分（user 2026-11-29：「键盘鼠标 模式 和笔模式的交互是互斥的 键鼠是先选，然后快捷键，然后拖动 笔是选工具，然后选，然后拖动」；
 *  在键鼠上推翻 UX30 的「有选区时拖空白 = 拖选区」：「同意：键鼠在任何工具里都能「先框选、再 G」。 同意」）。
 *  会选的工具（移动 / 旋转 / 缩放 / 沿法线 / 挤出 / 插入）里：鼠标按在这把工具抓不到的地方（空白、别的部件），或者按着 Shift / Ctrl 按下 = 这一下交给「选」（点 = 选 / Shift 加减，拖 = 框选 / 套索，Shift 加、Ctrl 减）；
 *  按在把手上、键盘起手不走这里。拖起来以后 Shift 是微调（这一问只在按下那一刻问；2026-11-30 前是吸附）。笔、手指照 11-13 的（UX30：按在空白处 = 对选区做；笔轻按不出框）。2026-11-29 Claude Opus 5.5
 *  2026-12-11（Claude Opus 5.5）：按着 Shift / Ctrl 按下 = 交给「选」不再只限鼠标。笔、手指以前没有 Shift，这一格走不到；工具栏上有了屏幕上的 Shift 钮
 *  （user 12-11「这样用笔的时候多选的问题就解决了」），按着它是人明说要选，和鼠标一样。「按在抓不到的地方」那一格照旧只给鼠标。 */
export function selectsFirst(device: Device, notGrabbable: boolean, mods: { readonly shift: boolean; readonly ctrl: boolean }): boolean { return mods.shift || mods.ctrl || (device === "mouse" && notGrabbable); }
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
export function shortcutEntryOf(entry: "keyboard" | "mouse" | "pen" | "touch"): ShortcutEntry { return entry === "keyboard" || entry === "mouse" ? "atCursor" : "gizmo"; }

const S = (s: Stance): Stance => s;
/** 硬表面取量工具的公共立场（SketchUp 语义）。 */
const HARD_PICK = { grab: "pick" as const, tap: "place" as const, emptyDrag: "none" as const, snap: "infer" as const, shift: "格点 / 整格 / 15° 反转", center: "none" as const, grammar: "steps" as const, after: "none" as const, charge: true, intent: true };
const RULER = S({ ...HARD_PICK, direction: "drawPlane", ctrl: "—", alt: "—", lock: "axis", intent: false });

/** 硬表面建模（SketchUp 语义；user「sketchup的行为不变」）。 */
const GEOMETRY: Partial<Record<Tool, Stance>> = {
  select: S({ grab: "element", tap: "select", emptyDrag: "box",   /* 框 / 套索 = 选项「空处拖」（tool-config select.drag，v0.16.11） */ direction: "none", snap: "none", shift: "点 = 切换、框 = 加", ctrl: uiText("减选", "Subtract"), alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false, todo: "再点选区 = 扩缩条" }),
  line: S({ ...HARD_PICK, direction: "drawPlane", ctrl: "—", alt: "—", lock: "axis", intent: true }),
  rect: S({ ...HARD_PICK, direction: "drawPlane", ctrl: "临时从中心", alt: "—", lock: "plane", intent: false }),
  center_rectangle: S({ ...HARD_PICK, direction: "drawPlane", ctrl: "临时从角", alt: "—", lock: "plane", intent: false }),
  rotated_rectangle: S({ ...HARD_PICK, direction: "drawPlane", ctrl: "—", alt: "—", lock: "plane", intent: false }),   // 三击：边 / 角度 / 长度（user 10-26）
  circle: S({ ...HARD_PICK, direction: "drawPlane", ctrl: "—", alt: "—", lock: "plane", intent: false }),
  arc: S({ ...HARD_PICK, direction: "drawPlane", shift: "提示里显示扫过的角度", ctrl: "—", alt: "—", lock: "plane", intent: false }),
  move: S({ grab: "element", tap: "place", emptyDrag: "none", direction: "frame", snap: "infer", shift: "格点反转", ctrl: "复制（Alt / ⌘ 也认 → §3-2 要改）", alt: "（= 复制）", center: "grab", lock: "axis", grammar: "steps", after: "none", charge: true, intent: true, todo: "第一下先悬停找参考点再取（user 10-24）" }),
  rotate: S({ grab: "element", tap: "place", emptyDrag: "none", direction: "frame", snap: "infer", shift: "15° 档反转", ctrl: uiText("复制", "Copy"), alt: "（= 复制）", center: "grab", lock: "plane", grammar: "steps", after: "none", charge: true, intent: true }),   // 三击：圆心 / 参考 / 角度
  scale: S({ grab: "handle", tap: "none", emptyDrag: "none", direction: "frame", snap: "infer", shift: "面心柄 = 等比、锚点仍在对面（UX35）", ctrl: "—", alt: "—", center: "bbox", lock: null, grammar: "direct", after: "keep", charge: false, intent: true }),
  transform: S({ grab: "handle", tap: "none", emptyDrag: "none", direction: "frame", snap: "infer", shift: "格点反转", ctrl: uiText("复制", "Copy"), alt: "（= 复制）", center: "auto", lock: null, grammar: "direct", after: "keep", charge: false, intent: false, todo: "临时变换中心（pick）、xy / yz / xz 面块把手（user 10-26）" }),
  extrude: S({ grab: "face", tap: "place", emptyDrag: "none", direction: "normal", snap: "infer", shift: "整格反转", ctrl: "加边（不自愈）", alt: "—", center: "none", lock: null, grammar: "steps", after: "none", charge: false, intent: true }),   // 充能不用：一维投影（user 10-24）
  inset: S({ grab: "face", tap: "place", emptyDrag: "none", direction: "inPlane", snap: "infer", shift: "格点反转", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "steps", after: "none", charge: false, intent: true }),
  follow_me: S({ grab: "face", tap: "none", emptyDrag: "none", direction: "none", snap: "infer", shift: "—", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  erase: S({ grab: "scrub", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: "硬化", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  weld_erase: S({ grab: "scrub", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: "动作反过来（拆）", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  soft_erase: S({ grab: "scrub", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: "动作反过来（硬）", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  erase_face: S({ grab: "face", tap: "apply", emptyDrag: "none", direction: "none", snap: "none", shift: "—", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  tape: S({ ...RULER, todo: "直尺 / 圆规合租小三角（user 10-25）" }),
  protractor: S({ ...RULER, lock: "plane" }),
  compass: S({ ...RULER, lock: "plane" }),
  axes: S({ ...RULER, lock: null, snap: "infer", charge: true }),   // 两模式：三下定帧 / 点一下只换位置（user 10-26）
};

/** 表面工作台（上色）。 */
const SURFACE: Partial<Record<Tool, Stance>> = {
  select: GEOMETRY.select!,
  paint: S({ grab: "face", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: uiText("连通体", "Linked"), ctrl: uiText("平滑组", "Smooth group"), alt: "吸色", center: "none", lock: null, grammar: "direct", after: "keep", charge: false, intent: false }),   // 单 / 双 / 三击 = 一张 / 共面泛洪 / 整个（user 10-24）；有选区 = 直接涂选区
};

/** 自由建模（Blender 语义；user「有机体建模是不能有snap的…naive g就是screen space」）。 */
const FREEFORM_XFORM = { press: "split3" as const, grab: "element" as const, tap: "select" as const, emptyDrag: "box" as const, snap: "off" as const, center: "mean" as const, lock: "axis" as const, grammar: "steps" as const, after: "keepIfHad" as const, charge: false, intent: false };
const FREEFORM: Partial<Record<Tool, Stance>> = {
  select: S({ ...GEOMETRY.select!, alt: "点边 = 环 / 洞" }),
  move: S({ ...FREEFORM_XFORM, direction: "viewPlane", shift: "微调（× 0.1）", ctrl: "—", alt: "—" }),   // 吸不吸只看锁钮（snapsNow，2026-11-30）
  rotate: S({ ...FREEFORM_XFORM, direction: "viewAxis", shift: "微调（× 1/30）", ctrl: "—", alt: "—" }),
  scale: S({ ...FREEFORM_XFORM, direction: "uniform", shift: "微调（× 0.1）", ctrl: "—", alt: "—" }),
  shrink: S({ ...FREEFORM_XFORM, direction: "normal", shift: "—", ctrl: "—", alt: "（Alt+S / Alt+W = 这把工具）", lock: null }),   // 沿法线不吃锁（每个点沿自己的方向；锁的一轮第三步）
  extrude: S({ ...FREEFORM_XFORM, grab: "face", direction: "normal", shift: "微调（× 0.1）", ctrl: "—", alt: "—" }),   // 面默认沿法向；边 / 点默认屏幕平面（Blender 手感，user 10-28 晚）；另一种拖法 = 手柄中心（v0.17.59，gizmo 设计稿 §3：Shift 只管吸附）
  transform: S({ ...FREEFORM_XFORM, direction: "viewPlane", shift: uiText("微调", "Fine control"), ctrl: "—", alt: "—" }),   // 变换 = 三家把手一起挂着（v0.17.59，gizmo 设计稿 §6）
  inset: S({ ...FREEFORM_XFORM, grab: "face", direction: "inPlane", shift: "微调（× 0.1）", ctrl: "（Ctrl+B / Ctrl+Shift+B 键盘 = 倒角 / 倒点）", alt: "—", lock: null }),   // 面 = 插入、边 = 倒角、点 = 倒点
  knife: S({ grab: "pointOrEdge", tap: "drop", emptyDrag: "none", direction: "inPlane", snap: "infer", shift: "—", ctrl: "（Ctrl+R = 环切）", alt: "—", center: "none", lock: null, grammar: "direct", after: "clear", charge: false, intent: false }),   // 每个点按下、滑动、松手才定（W-3 v0.18.50）；同一处再点一下 = 收刀；环切 = Ctrl+R / 右键（W-2）；刀吸点 / 中点 / 边
  erase: S({ grab: "scrub", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: uiText("溶解", "Dissolve"), ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  soft_erase: S({ grab: "scrub", tap: "apply", emptyDrag: "scrub", direction: "none", snap: "none", shift: "动作反过来（硬 = 手标棱）", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),   // 网格体的软边橡皮（2026-10-29 Opus）
  create: S({ grab: "pick", tap: "place", emptyDrag: "none", direction: "none", snap: "off", shift: "锁 / 放开长宽比（平的形状）· 转朝向时 15° 一档", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "keep", charge: false, intent: false }),   // 新建（FM182）：落点 = 按下那一点打到的点 / 边 / 面 / 地面；点一下 = 马前炮尺寸、拖 = 拖多大、松手出环转朝向（UX57）；做完新的那个留在选区
  // 软编辑笔刷（2026-10-29 Opus 5.5，账本 UX53）：按住刮、不用先选；半径 = 左栏 dial（和软选择共用）；Shift = 临时抹平（Blender 同款）
  brush_grab: S({ grab: "scrub", tap: "none", emptyDrag: "none", direction: "viewPlane", snap: "none", shift: "临时抹平", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  brush_draw: S({ grab: "scrub", tap: "apply", emptyDrag: "none", direction: "normal", snap: "none", shift: "临时抹平", ctrl: "反过来（压进去）", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  brush_smooth: S({ grab: "scrub", tap: "apply", emptyDrag: "none", direction: "none", snap: "none", shift: "—", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
  brush_flatten: S({ grab: "scrub", tap: "apply", emptyDrag: "none", direction: "normal", snap: "none", shift: "临时抹平", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),
};

/** 验证工作台（步行 + 摆东西 + 尺规）。 */
const VERIFY: Partial<Record<Tool, Stance>> = {
  walk: S({ grab: "ground", tap: "place", emptyDrag: "none", direction: "none", snap: "none", shift: "—", ctrl: "—", alt: "—", center: "none", lock: null, grammar: "direct", after: "none", charge: false, intent: false }),   // 编辑器这边没有手势（放置归 app 层 locomotion）
  select: GEOMETRY.select!, transform: GEOMETRY.transform!, move: GEOMETRY.move!, rotate: GEOMETRY.rotate!, tape: GEOMETRY.tape!, protractor: GEOMETRY.protractor!, compass: GEOMETRY.compass!, axes: GEOMETRY.axes!,
};

/** 画画工作台（贴图主线 1-7）：笔 / 橡皮按住刮 = 一笔（点一下 = 一个点），不选中、不吸附；吸管点一下 = 取色。工具不碰几何（宿主的画画控制器接手）。 */
const PAINT_STROKE = { grab: "scrub" as const, tap: "apply" as const, emptyDrag: "none" as const, direction: "none" as const, snap: "none" as const, shift: "—", ctrl: "—", alt: "—", center: "none" as const, lock: null, grammar: "direct" as const, after: "none" as const, charge: false, intent: false };
const PAINT: Partial<Record<Tool, Stance>> = {
  paint_pen: S({ ...PAINT_STROKE }),
  paint_eraser: S({ ...PAINT_STROKE }),
  eyedropper: S({ ...PAINT_STROKE, grab: "none", tap: "apply" }),
  paint_bucket: S({ ...PAINT_STROKE }),   // 油漆桶（2026-11-13）：点一下 = 填颜色连着的一片；按住拖 = 只填按下的那一片（2026-12-17 第 72、73 刀起；之前拖过去的面都填）
};

/** 物体工作台（选物体 / 摆放）：和硬表面同一份选择 / 移动 / 旋转 / 缩放的立场。 */
const OBJECT: Partial<Record<Tool, Stance>> = { select: GEOMETRY.select!, move: GEOMETRY.move!, rotate: GEOMETRY.rotate!, scale: GEOMETRY.scale!, transform: GEOMETRY.transform! };

export const STANCE: Readonly<Record<ModeId, Partial<Record<Tool, Stance>>>> = { geometry: GEOMETRY, surface: SURFACE, freeform: FREEFORM, verify: VERIFY, object: OBJECT, paint: PAINT };

/** 这把工具在这个工作台的立场（没有 = 守卫测试会红；运行时返回 undefined 让调用方自己兜底）。 */
export function stanceOf(mode: ModeId, tool: Tool): Stance | undefined { return STANCE[mode]?.[tool]; }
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
export const PEN_PRESS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, PenPress>>>>> = { freeform: { knife: "seek", loop_cut: "seek", poly_build: "seek", bridge: "seek", create: "seek", move: "grab", rotate: "grab", scale: "grab", copy: "grab" } };   // 2026-12-11 user：挤出、插入（倒角）、膨胀（沿法线）不需要悬停 = 出表；刀、环切、面（和 2026-12-16 的桥接）需要悬停 = 在表（「刀需要，因为容易点歪，insert extrude bevel不容易点歪」）；系统的整理 user 以后自己做   // 复制 2026-12-02 进表：和挤出同一族（user「也需要和extrude一样有重按的手感」）   // 变换 2026-11-30 出表：点 = 选、拖 = 框选、拖手柄，和「选」一样笔尖碰到就算
export function penPressOf(mode: ModeId, tool: Tool): PenPress | null { return PEN_PRESS[mode]?.[tool] ?? null; }
export function deviceOf(pointerType: string): Device { return pointerType === "mouse" ? "mouse" : pointerType === "pen" ? "pen" : "finger"; }
