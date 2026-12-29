// controller/keymap.ts —— 分层键表 + 上下文栈：「什么时候按 X 是什么意思」（UX 心智模型 §2.7；账本 UX17 / UX18）。created 2026-10-28 by Claude Fable 5.1
// user 10-28「不是说x代表什么，而是说，在什么时候，按x是什么意思」「状态机会组合爆炸吧。然后写条件容易错，行为树可能太复杂了专业也不对口」
// 「X 我的建议是在选择模式下面x才是删除？move模式相当于blender帮你自动按G，所以这个时候x永远路由到轴」。
//
// 做法（Blender 键表分层 / Emacs minor-mode 键表那派，不是状态机、不是 when 条件表）：
//   · 每一层 = 一张小表「和弦 → 动作」；层有：全局、工作台（自由建模）、手势中、镜像会话、数值小窗、步行三阶段。（「操作工具层」2026-11-13 拿掉：轴键只在动作里管用，锁的一轮第二步。）
//   · 每次按键从编辑器现状**算出**压着哪几层（layersOf，纯函数，没有转移），从顶往下找第一个绑了这个和弦的层（resolve）。
//   · 层是加法不是乘法；「什么时候」= 现在栈里有什么。层内偶尔用 when 谓词（有没有选区 / 在不在走路），尽量少。
//   · 这个文件零 DOM、零编辑器 import（只认和弦和一个只读上下文）；动作是字符串 id，app 层（main.ts）按 id 做事。守卫 test/keymap.test.ts。
// 这一版 = v0.15.46 的 keydown 那串 if 抄成层（行为照旧），只改了 user 拍的 X（UX17）：操作工具里 X / Y / Z 永远 = 轴，选择工具里 X = 删除；
// 另一处有意的清理：按着 Shift 的字母键不再误触工具键（以前 Shift+L 也会切到画线）。
import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import { chordsOf, rawChordOf, type Chord, type DocumentKey, type KeyEvt } from "./key-names.ts";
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
export interface Binding { readonly chord: Chord; readonly action: string; readonly label: string; readonly when?: (c: KeyContext, e: KeyEvt) => boolean }
export interface Layer { readonly id: string; readonly bindings: readonly Binding[]; /** 独占：没绑的键也吞掉、不往下传（FPS 里键盘归走路）。 */ readonly exclusive?: boolean }
export interface Resolved { readonly action: string; readonly label: string; readonly layer: string; readonly chord: Chord }

/** 按键 → 查键表用的和弦：抽象层认出了名字（统一的键：全选、删除、拷贝……）= 名字，不然照 key-names.ts 的写法拼。 */
export function chordOf(e: KeyEvt): Chord { return e.name ?? rawChordOf(e); }

const B = (chord: Chord, action: string, label: string, when?: Binding["when"]): Binding => (when ? { chord, action, label, when } : { chord, action, label });
const notWalking = (c: KeyContext): boolean => !c.walking;

// 模式工具不配快捷键，选择除外（user 2026-12-02：「除了选择之外左栏（或者所有的模式工具）都是手或者鼠标点的，不要快捷键，快捷键都是快捷工具」「选择用w，和blender对齐」「硬表面的键删」）：
//   快捷键只发起快捷工具（modal:…）和即时命令；拿起模式工具（tool.key:…）只有 W = 选择一条。原来照 SketchUp 的那张工具键表（空格 / Tab = 选择、P = 推拉、M、Q、R、C、A、T、W、B……）
//   和硬表面里 E = 推拉、K = 画线那两条一起删了；硬表面接回新程序时照同一条规矩重新定。空格留给空格搜索（UX 表第 50 件）。

/**
 * 文档那一层（输入模块施工单第 28 刀，2026-12-17）：文件在就听，不在主视口的键表里（layersOf 不压它）。
 * 和弦写名字（key-names.ts 的 DOCUMENT_KEY_CHORDS）；哪一下算、要不要先给打字的框归输入模块，交互内核只收到名字、照这张表做（documentBinding）。
 */
export const DOCUMENT: Layer = {
  id: "document",
  bindings: [B("undo", "undo", "撤销"), B("redo", "redo", "重做"), B("save", "doc.save", "保存"), B("open", "doc.open", "打开本地文件…")],
};
export const documentBinding = (key: DocumentKey): Binding => DOCUMENT.bindings.find((b) => b.chord === key)!;

/**
 * 参考窗自己的键表（第 28 刀）：指着它的时候键归它。空格 = 播放 / 暂停（音视频的卡），← → 、, . = 上一帧 / 下一帧（视频的卡），粘贴 = 贴进窗。
 * 动作由它的宿主做（src/app/reference-window-host.ts）。
 */
export const REFERENCE_WINDOW: Layer = {
  id: "window:reference",
  bindings: [
    B("space", "reference.play", "播放 / 暂停"),
    B("arrowleft", "reference.prevFrame", "上一帧"), B(",", "reference.prevFrame", "上一帧"),
    B("arrowright", "reference.nextFrame", "下一帧"), B(".", "reference.nextFrame", "下一帧"),
    B("paste", "reference.paste", "把剪贴板里的图、文字贴进参考窗"),
  ],
};
/** 浮窗的键表（每扇窗一张；没有自己的键的窗不写）。 */
export const WINDOW_LAYERS: readonly Layer[] = [REFERENCE_WINDOW];
/** 一扇浮窗的键表里这一下是哪个动作；没有 = null。 */
export const resolveWindowKey = (layer: Layer, e: KeyEvt): string | null => { const ch = chordOf(e); return layer.bindings.find((b) => b.chord === ch)?.action ?? null; };

/** 全局层（主视口的键表里最底的一层）。 */
export const GLOBAL: Layer = {
  id: "global",
  bindings: [
    B("w", "tool.key:w:select", "工具：选择（Blender W）", notWalking),
    B("space", "search.space", "空格搜索", notWalking),
    // 回车 = 确定（user 2026-12-07「回车是commit，以后就这个心智模型」）；UX 表第 101、103 件。Blender 的反引号是视图饼菜单（user：「视图饼完全没用」），F9 = 调整上一步操作。
    B("`", "lastStep.retype", "给上一步打数（把刚拖完的那一下重新打开：打数、X / Y / Z，回车 = 确定，Esc / 再按一次 = 不改）", (c) => !c.gesture),
    B("f9", "lastStep.type", "马后炮：打开第一格的输入框（Blender F9）", (c) => !c.gesture),
    B("g", "component.make", "做成组件（选着的部件、点、边、面收进一个新的部件；自由建模里 G 归移动，用 Ctrl+G）"),
    B("h", "hide", "隐藏选中", notWalking),
    B("shift+z", "view.zoomExtents", "缩放到全部"),
    B(".", "view.zoomTo", "缩放到选区"), B("ctrl+.", "axis.edit", "改轴（这一次变换的中心和朝向；Blender Ctrl+. = 只动原点）", (c) => !c.gesture),
    B("shift+tab", "grid.toggle", "格点吸附开 / 关"),
    B("\\", "ui.hideWindows", "藏起 / 叫回所有窗（手指 = 四指轻点）"),   // user 10-30「一键藏起所有窗，像 Procreate 四指轻点全屏。 现在就可以做」
    // L / Shift+L = 选连着的一块 / 拿掉（Blender；user 11-13 批：两个建模工作台都是，硬表面画线只剩 K）；手势进行中、步行、画画里不响应
    B("l", "select.linked", "选连着的一块（光标下打中的那一块加进选区；Blender L）", (c) => (c.mode === "geometry" || c.mode === "freeform") && !c.gesture && !c.walking),
    B("shift+l", "select.linked:remove", "从选区拿掉光标下连着的那一块（Blender Shift+L）", (c) => (c.mode === "geometry" || c.mode === "freeform") && !c.gesture && !c.walking),
    B("select_all", "select.all", "全选"), B("ctrl+i", "select.invert", "反选"), B("alt+a", "select.none", "全不选"),
    B("ctrl+x", "edit.cut", "剪切", (c) => c.actableSelection), B("copy", "edit.copy", "拷贝", (c) => c.actableSelection), B("paste", "edit.paste", "粘贴图片（剪贴板里的）"),
    B("alt+h", "show.all", "全部显示"), B("alt+z", "view.xray", "X 光"),
    B("ctrl+g", "component.make", "做成组件"), B("ctrl+j", "component.mergeInto", "合并进这个（选着的别的部件合并进光标下那一个；Blender Ctrl+J）", (c) => c.actableSelection), B("ctrl+shift+g", "component.explode", "炸开（选着的部件）"),
    B("p", "component.separate", "分离成同级（选着的点、边、面做成一个新的物体，和正在编辑的这一个同级；Blender P）"),
    B("delete", "delete", "删除", (c) => c.anySelection),   // 统一的键「删除」= Delete、退格（key-names.ts）
    B("x", "delete.menu", "删除（光标处弹小菜单；硬表面没有现成的溶解）", (c) => c.mode === "geometry" && !c.walking),   // 动作外 X（统筹 11-13 第 1 条，两个工作台都是；动作里 = 手势层的轴键）
    B("cancel", "cancel", "取消 / 退一层", (c) => !c.gesture),   // 「取消」音位（Esc）；手势里 = 交给底座取消这一下（以前靠打数层的「*」先吃掉 Esc）
    // 方向键锁（A9）2026-11-13 退掉：user「锁xyz就xyz，不用方向键」（锁的一轮第三步）；方向键空出来先不绑别的
  ],
};

/** 自由建模工作台层（Blender 键位；user 10-27「能不能blender 快捷键无缝接上」）。 */
export const FREEFORM: Layer = {
  id: "workbench:freeform",
  bindings: [
    B("g", "modal:move", "移动（键盘起手）"), B("r", "modal:rotate", "旋转（键盘起手）"), B("s", "modal:scale", "缩放（键盘起手）"), B("e", "modal:extrude", "挤出（键盘起手）"), B("i", "modal:inset", "插入（键盘起手）"),
    B("a", "select.all", "全选"), B("j", "mesh.connect", "连线（同一张面上选着的点之间切开这张面；两点同面 = Blender J，跨面的没做）", (c) => !c.gesture), B("m", "merge.menu", "合并（光标处弹小菜单；Blender M）", (c) => !c.gesture), B("f", "mesh.makeFace", "造面（Blender F：一圈边 = 补洞，一条链 / 两条边 / 几个点 = 一张面，两个点 = 一条边）"),   // 压过全局的 F（偏移 / 插入；插入留 I）；user 11-13 重做小屋子卡在 F
    B("shift+a", "create.menu", "添加（光标处弹形状菜单，选了进一次创建的快捷工具；Blender Shift+A）", (c) => !c.gesture), B("shift+r", "repeat.last", "再做一次上一步（对现在的选区；Blender Shift+R = Repeat Last）", (c) => !c.gesture), B("shift+d", "modal:copy", "复制并接着挪（键盘起手；Blender Shift+D = Duplicate）", (c) => !c.gesture && c.actableSelection),
    B("ctrl+numpadplus", "select.more", "扩选一圈（Blender Ctrl+小键盘加）", (c) => !c.gesture), B("ctrl+=", "select.more", "扩选一圈（没有小键盘时）", (c) => !c.gesture), B("ctrl+shift++", "select.more", "扩选一圈（大键盘按着 Shift 按出的 +；2026-11-30 user「我没有小键盘」）", (c) => !c.gesture),   // 2026-11-28 Claude Opus 5.5，上岸表第 14 件
    B("ctrl+numpadminus", "select.less", "缩选一圈（Blender Ctrl+小键盘减）", (c) => !c.gesture), B("ctrl+-", "select.less", "缩选一圈（没有小键盘时）", (c) => !c.gesture),
    B("shift+g", "select.similar", "选相似（光标处弹菜单；Blender Shift+G）", (c) => !c.gesture),   // 2026-11-30 Claude Opus 5.5：选择那一类的命令（select-commands 分支）接上发起键，照 Blender
    B("ctrl+alt+shift+m", "select.nonManifold", "选非流形（Blender Ctrl+Shift+Alt+M）", (c) => !c.gesture), B("ctrl+shift+m", "select.mirror", "镜像选（沿 X；Blender Shift+Ctrl+M）", (c) => !c.gesture),
    B("o", "soft.toggle", "软选择 开 / 关"), B("[", "soft.smaller", "软半径 小一点"), B("]", "soft.bigger", "软半径 大一点"),   // Blender O；[ ] = WeebPaint 调笔刷粗细同款（user 10-28 夜「weebpaint的slider」）   // Blender 的「添加」= 这里的新建工具（user 10-28 晚「Shift+A 同意」）
    B("shift+h", "hide.others", "藏起没选中的（Blender Shift+H；H = 藏选中的、Alt+H = 全部显示在全局层）", (c) => !c.gesture),   // 统筹 11-13
    // 动作外按 X = 在光标处弹小菜单「删除 / 溶解」（拿着什么工具都一样；统筹 11-13 按 user「动作里外」那条线定，原来的「X = 立刻删除」和操作工具里的「先锁」同一刀换掉）。
    // 动作外 Y / Z 不响应（Shift+Z 落到全局层 = 缩放到全部）；动作里 X / Y / Z / N / T 归手势层 = 轴。
    B("x", "delete.menu", "删除 / 溶解（光标处弹小菜单）"),
    B("alt+s", "modal:shrink", "膨胀 / 收缩（键盘起手；Blender Shrink/Fatten）"), B("alt+w", "modal:shrink", "膨胀 / 收缩（键盘起手；Blender Shrink/Fatten）"),
    B("k", "modal:knife", "切割（快捷工具，下一下点第一个刀点）"),
    B("ctrl+r", "modal:loop_cut", "环切（快捷工具，下一下点边）"), B("ctrl+b", "modal:bevel", "倒角（键盘起手）"), B("ctrl+shift+b", "modal:bevel:points", "倒角（点）（键盘起手）"),
  ],
};

/** 手势中（自由建模）：轴键 = 编辑器 axisPress → 语法模块 controller/axis-constraint.ts（单按 = 要这个方向、加 Shift = 垂直于它的面、同一个键再按 = 取消；
 *  设计稿 ai-docs/20261113-axis-constraint-module-design.md，锁的一轮第二步）。N = 按键那一刻光标下那张面的法线、T = 光标下那条边。别的层不绑这几个键当轴。 */
const AXIS_KEY_NAMES: readonly (readonly [string, string, string])[] = [["x", "沿 X", "只在 YZ 面里"], ["y", "沿 Y", "只在 XZ 面里"], ["z", "沿 Z", "只在 XY 面里"], ["n", "沿光标下那张面的法线", "只在光标下那张面里"], ["t", "沿光标下那条边", "只在垂直于光标下那条边的面里"]];
export const GESTURE: Layer = {
  id: "gesture",
  bindings: [
    ...AXIS_KEY_NAMES.flatMap(([k, one, plane]) => [B(k, `axis.press:${k}`, one), B(`shift+${k}`, `axis.press:${k}:shift`, plane)]),
    B("g", "move.slideToggle", "这一次沿边滑（Blender G G）", (c) => c.mode === "freeform" && c.tool === "move"),
  ],
};
/** 手势中打数（Blender「S Z 0」= 缩放、锁 Z、打 0、回车；user 10-28 晚「这也是一个新的模式」）：它说要就给它——数字 / 小数点 / 正负号、有数之后的单位字、退格、回车。
 *  X / Y / Z 它不要（单位里没有这三个字母）、N / T 在单位还没开始打时不要（units.ts quantityKey）→ 落到下面的手势层照旧当轴，打到一半也能锁。读法和单位文本框同一个（units.ts parseQuantity / quantityKey）。 */
export const TYPING: Layer = { id: "typing", bindings: [B("*", "typing.key", "打数", (c, e) => c.typingWants(e))] };
/** 自由建模的拾取范围（Blender 1 / 2 / 3；user 10-29「mesh模式里面123对应单选点线面。然后什么是都可以选？」；按法一处定 = pick-kinds.ts）：
 *  压在「刚做完一步」的数值小窗上面——没在打字时数字键归它（Blender 做完一步按 1 / 2 / 3 照样换点边面；改刚才那一步走右下角的马后炮）；
 *  小窗里已经有字了就让给打字。手势中的打数（S Z 0）在更上面，不受影响。 */
const notTyping = (c: KeyContext): boolean => !c.typing;
export const PICK: Layer = { id: "freeform:pick", bindings: [
  B("1", "pick.solo:verts", "只选点（再按 1 = 都能选）", notTyping), B("2", "pick.solo:edges", "只选边（再按 2 = 都能选）", notTyping), B("3", "pick.solo:faces", "只选面（再按 3 = 都能选）", notTyping),
  B("shift+1", "pick.toggle:verts", "点：能选 / 不能选", notTyping), B("shift+2", "pick.toggle:edges", "边：能选 / 不能选", notTyping), B("shift+3", "pick.toggle:faces", "面：能选 / 不能选", notTyping),
] };   // 手势中打数 + 数值小窗 = 同一层（主人 typed-input.ts 定去向）
/** 镜像会话（马前炮）：「确定」音位（回车）= 应用（「取消」走全局那一行）。 */
export const MIRROR: Layer = { id: "mirror-session", bindings: [B("confirm", "mirror.apply", "应用镜像")] };
/** 数值小窗：它说要就给它（数字开头 / 缓冲非空时的单位字母 / 回车 / 退格）。 */
/** 步行三阶段。 */
export const WALK_EDIT: Layer = { id: "walk:edit", bindings: [B("tab", "walk.resume", "继续走（从按 Tab 那一帧接着走）", (c) => !c.gesture), B("cancel", "walk.exit", "离开步行", (c) => !c.gesture && !c.anySelection)] };   // Tab 来回切（user 10-29「fps的暂停的时候tab应该能切回去」）
export const WALK_PLACE: Layer = { id: "walk:place", bindings: [B("cancel", "walk.cancelPlace", "取消放置")] };
export const WALK_FPS: Layer = { id: "walk:fps", exclusive: true, bindings: [B("tab", "walk.editInPlace", "原地编辑"), B("cancel", "walk.exit", "离开步行")] };

/** [ ] = 画笔、橡皮小一点 / 大一点（WeebPaint 同款；交互内核照手上那把工具露着的那一格大小改）。 */
/** Ctrl+E = 点着的图层向下合并（WeebPaint 同款；交互内核转给图层页的那一颗钮）。 */
export const PAINT_MERGE_DOWN = "paint.merge_down";
export const PAINT_SIZE_SMALLER = "paint.size_smaller", PAINT_SIZE_BIGGER = "paint.size_bigger";
/** 绘制模式（绘制工单第 25 刀，2026-12-13；键 user 12-13 定 = 讨论日记 talks/20261213-paint-knife25-layout.md，tentative）：
 *  B = 画笔、E = 画笔 / 橡皮切换（WeebPaint 的键；这两条是 user 12-13 点名的，盖过 12-02「模式工具不配快捷键」——那一条说的是建模）；
 *  Shift+X = 吸管（Blender 绘制模式的 Sample Color），I 也是（WeebPaint）；[ ] = 大小（WeebPaint）。
 *  按住 E = 临时橡皮还没做：松键那一下现在到不了交互内核（要给输入模块的接收口加一个成员，先报 user）。 */
export const PAINT: Layer = {
  id: "paint",
  bindings: [
    B("b", "tool:paint_pen", "工具：画笔（WeebPaint B）", (c) => !c.gesture),
    B("e", "paint.toggle_eraser", "画笔 / 橡皮切换（WeebPaint E）", (c) => !c.gesture),
    B("shift+x", "modal:eyedropper", "吸管：下一下点哪里取哪里的颜色（Blender Shift+X）", (c) => !c.gesture),
    B("i", "modal:eyedropper", "吸管（WeebPaint I）", (c) => !c.gesture),
    B("[", PAINT_SIZE_SMALLER, "笔小一点（WeebPaint [）"), B("]", PAINT_SIZE_BIGGER, "笔大一点（WeebPaint ]）"),
    B("ctrl+e", PAINT_MERGE_DOWN, "点着的图层向下合并（WeebPaint Ctrl+E）", (c) => !c.gesture),
  ],
};

/** 现在压着哪几层（从底到顶）。纯函数：没有转移，每次按键现算。 */
export function layersOf(c: KeyContext): Layer[] {
  const out: Layer[] = [GLOBAL];
  const freeform = c.mode === "freeform" && !c.walking;
  if (freeform) out.push(FREEFORM);
  if (c.mode === "paint" && !c.walking) out.push(PAINT);
  if ((freeform || (c.mode === "geometry" && !c.walking)) && c.gesture) out.push(GESTURE);   // 轴键：两个建模工作台的动作里都是（锁的一轮第三步接上硬表面）
  if (c.gesture) out.push(TYPING);   // 手势中：打数压在手势层上面（数字 / 单位先给它，X Y Z 不是量的字、照旧锁轴）
  if (c.mirrorSession) out.push(MIRROR);
  if (!c.gesture) out.push(TYPING);   // 刚做完一步：数值小窗在镜像会话下面、步行层下面（同一层对象，两个位置）
  if (freeform && !c.gesture) out.push(PICK);   // 1 / 2 / 3 压在数值小窗上面（没在打字时）
  if (c.walk === "edit") out.push(WALK_EDIT);
  if (c.walk === "place") out.push(WALK_PLACE);
  if (c.walk === "walk") out.push(WALK_FPS);
  return out;
}

/**
 * 「确定」「取消」两个音位（输入模块施工单第 15 刀，2026-12-11）：键表里这两个不是键，是音位，和弦就写音位的名字。
 * 哪几个键归成这两个音位归输入模块（src/user-space/input-abstraction/confirm-cancel.ts：回车 = 确定、Esc = 取消）；这里只记给人看的写法，和那张表对着。
 * 按键查表（resolveKey）查不到这两行；交互内核收到音位时用 resolvePhoneme 查。
 */
export const PHONEME_CHORDS: Readonly<Record<"confirm" | "cancel", { readonly full: string; readonly short: string }>> = { confirm: { full: "Enter", short: "↵" }, cancel: { full: "Esc", short: "⎋" } };
const isPhonemeChord = (ch: Chord): ch is "confirm" | "cancel" => ch === "confirm" || ch === "cancel";
/** 收到「确定」「取消」音位 → 动作（从顶往下第一个绑了这个音位的层；打数层的「*」不算，打数不吃确定、取消）。 */
export function resolvePhoneme(c: KeyContext, phoneme: "confirm" | "cancel"): Resolved | "swallow" | null {
  const e: KeyEvt = { key: phoneme, code: phoneme, shift: false, ctrl: false, alt: false }, stack = layersOf(c);
  for (let i = stack.length - 1; i >= 0; i--) {
    const L = stack[i];
    for (const b of L.bindings) if (b.chord === phoneme && (!b.when || b.when(c, e))) return { action: b.action, label: b.label, layer: L.id, chord: phoneme };
    if (L.exclusive) return "swallow";
  }
  return null;
}

/** 这一下按键 → 动作（从顶往下第一个绑了的层）；"swallow" = 独占层吞掉了没绑的键；null = 没人要（交给浏览器）。 */
export function resolveKey(c: KeyContext, e: KeyEvt): Resolved | "swallow" | null {
  const chord = chordOf(e), stack = layersOf(c);
  for (let i = stack.length - 1; i >= 0; i--) {
    const L = stack[i];
    for (const b of L.bindings) if ((b.chord === chord || b.chord === "*") && (!b.when || b.when(c, e))) return { action: b.action, label: b.label, layer: L.id, chord };
    if (L.exclusive) return "swallow";
  }
  return null;
}

/** 披露 / 帮助页用：现在这个和弦从顶往下各层分别是什么（第一条就是生效的）。 */
export function explainKey(c: KeyContext, e: KeyEvt): { layer: string; label: string }[] {
  const chord = chordOf(e), out: { layer: string; label: string }[] = [];
  for (const L of [...layersOf(c)].reverse()) for (const b of L.bindings) if ((b.chord === chord || b.chord === "*") && (!b.when || b.when(c, e))) out.push({ layer: L.id, label: b.label });
  return out;
}

// ---------- 披露：按住一个修饰键时这一层有什么（接线清单第 5 条；2026-10-28 Claude Opus 5.5）----------
/** 和弦 → 一下假的按键（判 when 用）：字母 / 数字按物理键还原。 */
export const evtOfChord = (ch: Chord): KeyEvt => {
  const real = chordsOf(ch)[0];
  if (real !== ch) return { ...evtOfChord(real), name: ch as never };   // 写名字的和弦
  const parts = ch.split("+"), name = ch.endsWith("++") ? "+" : parts[parts.length - 1];   // 末尾是加号键本身（ctrl+shift++），同 chordLabel
  const code = /^[a-z]$/.test(name) ? `Key${name.toUpperCase()}` : /^[0-9]$/.test(name) ? `Digit${name}` : name;
  return { key: name === "space" ? " " : name, code, shift: parts.includes("shift"), ctrl: parts.includes("ctrl"), alt: parts.includes("alt") };
};
/**
 * 现在压着的层里带这个修饰键的和弦（从顶往下；同一个和弦第一个生效的那条；when 不成立的跳过、让下层的露出来；独占层到此为止）。
 * 读的人 = app 的状态行：按住 Shift / Ctrl / Alt 一小会儿不按别的键 = 露出来。
 */
export function modifierChords(c: KeyContext, mod: "shift" | "ctrl" | "alt"): { chord: Chord; label: string; layer: string }[] {
  const seen = new Set<Chord>(), out: { chord: Chord; label: string; layer: string }[] = [];
  for (const L of [...layersOf(c)].reverse().concat(DOCUMENT)) {
    for (const b of L.bindings) for (const ch of chordsOf(b.chord)) {
      if (ch === "*" || seen.has(ch) || !ch.split("+").slice(0, -1).includes(mod)) continue;
      if (b.when && !b.when(c, evtOfChord(b.chord))) continue;
      seen.add(ch); out.push({ chord: ch, label: b.label, layer: L.id });
    }
    if (L.exclusive) break;
  }
  return out;
}
/** 和弦给人看：shift+z → Shift+Z；ctrl+shift+b → Ctrl+Shift+B；arrowright → →。 */
/** 键的短记号里「鼠标点一下」的记号：一个私用区的字符，画的人把它换成鼠标小符号（图标格子 src/app/ui/icon-grid.ts）。 */
export const MOUSE_CLICK = "\uE000";
/** 短记号：修饰键和有名字的键各一个符号（user 2026-12-02：「快捷键不要出现中文或者英语，就字母和符号」）。 */
const SHORT_KEYS: Readonly<Record<string, string>> = { ctrl: "^", shift: "⇧", alt: "⌥", delete: "⌦", backspace: "⌫", tab: "⇥", space: "␣", numpadplus: "+", numpadminus: "−" };
/** 带鼠标的键的短记号：修饰键（"alt"、"ctrl+alt"，没有 = ""）+ 点几下（「Alt 点」= ⌥ 加一个鼠标小符号；双击 = 两个）。 */
export function mouseKeyText(mods = "", clicks = 1): string {
  return (mods ? mods.split("+").map((p) => SHORT_KEYS[p] ?? p.toUpperCase()).join("") : "") + MOUSE_CLICK.repeat(clicks);
}
/** short = 短记号（格子右上角、菜单行尾这种挤的地方）：Ctrl = ^、Shift = ⇧、Alt = ⌥，Delete = ⌦、Esc = ⎋ 这类也各一个符号，不写加号（⇧D、^R、^⇧B）；里面只有字母、数字和符号。user 2026-12-02：「ctrl shift也许不应该用那么长的单词」。帮助页、提示行照旧写全称。 */
export function chordLabel(ch: Chord, short = false): string {
  if (isPhonemeChord(ch)) return short ? PHONEME_CHORDS[ch].short : PHONEME_CHORDS[ch].full;   // 确定、取消：音位，写它归的那个键
  const ARROWS: Record<string, string> = { arrowleft: "←", arrowright: "→", arrowup: "↑", arrowdown: "↓" };
  const parts = ch.endsWith("++") ? [...ch.slice(0, -2).split("+"), "+"] : ch.split("+");   // 末尾是加号键本身（ctrl+shift++）：按「+」拆会拆出空串（UX 表第 42 件查出，2026-12-02）
  const full = parts.map((p) => ARROWS[p] ?? (p.length === 1 ? p.toUpperCase() : p === "ctrl" ? "Ctrl" : p === "alt" ? "Alt" : p === "shift" ? "Shift" : p === "numpadplus" ? "Numpad +" : p === "numpadminus" ? "Numpad −" : p[0].toUpperCase() + p.slice(1))).join("+");
  if (short) { const SHORT = SHORT_KEYS; return parts.map((p) => SHORT[p] ?? ARROWS[p] ?? (p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1))).join(""); }
  return full;
}

// ---------- 快捷键表（帮助页从这里生成，不手抄；账本 UX40 / 接线清单第 11 条，user 10-28「快捷键用数据生成，然后使用手册到时候得好好写归，和快捷键分开来是两个东西宣发纪元」）----------
/** 每一层给人看的名字 + 什么时候压上来（层的 id → 一节）。加一层 = 这里一行（守卫：每层都得有）。 */
export const LAYER_DOCS: Readonly<Record<string, { title: string; when: string }>> = {
  document: { title: "文件", when: "文件开着就听：鼠标停在窗上、正在打字时也管用（打字时的撤销、重做归打字的框）" },
  "window:reference": { title: "参考窗", when: "鼠标停在参考窗上" },
  global: { title: "到处都在", when: "" },
  "workbench:freeform": { title: "自由建模", when: "在网格体里" },
  paint: { title: "绘制", when: "" },
  gesture: { title: "建模 · 手势进行中", when: "按下了还没落定（轴键只管这一下：落定 / 取消就没了；同一个键再按 = 取消它）" },
  "freeform:pick": { title: "自由建模 · 拾取范围", when: "在网格体里、没在打数时（Blender 的 1 / 2 / 3）" },
  typing: { title: "打数", when: "手势进行中直接打（移动 / 旋转 / 缩放 / 挤出 / 插入 / 膨胀收缩；S Z 0 = 沿 Z 压平；回车 / 点一下 = 定，退格改，Esc 取消）；或刚拖完一步按反引号 ` = 给上一步打数（同一套打法，没打的照刚才拖的）" },
  "mirror-session": { title: "镜像会话", when: "硬表面「镜像…」把手出来时" },
  "walk:edit": { title: "步行 · 原地编辑", when: "" },
  "walk:place": { title: "步行 · 放置", when: "点地面落人之前" },
  "walk:fps": { title: "步行", when: "键盘归走路：WASD 走、空格跳，别的只认下面这几个" },
};
export const ALL_LAYERS: readonly Layer[] = [DOCUMENT, GLOBAL, FREEFORM, PAINT, GESTURE, TYPING, PICK, MIRROR, WALK_EDIT, WALK_PLACE, WALK_FPS, ...WINDOW_LAYERS];
/** 菜单、胶囊上给人看的键（UX 表第 42 件，2026-12-02 Claude Opus 5.5：键的主人只有这张键表，界面上不手抄）：这个动作在自由建模层、全局层绑的键里取最短的那个。
 *  一个都没绑 = undefined（菜单上就不写键）。 */
export function keyTextOf(action: string): string | undefined {
  let best: string | undefined;
  const shadowed = new Set(FREEFORM.bindings.map((b) => b.chord));   // 全局层里被自由建模层盖住的键不写（全局的 G = 做成组件，自由建模里 G 归移动：写 G 就是谎报；2026-12-06）
  for (const L of [FREEFORM, GLOBAL, DOCUMENT]) for (const b of L.bindings) if (b.action === action && b.chord !== "*" && !(L === GLOBAL && shadowed.has(b.chord))) for (const ch of chordsOf(b.chord)) { const t = chordLabel(ch, true); if (best === undefined || t.length < best.length) best = t; }
  return best;
}
/** 一个工具类型的键（给人看的写法）：拿起它的键（tool.key:…:<工具类型>）或者进它的快捷工具的键（modal:<工具类型>，不带起法的那一条）；没有 = undefined。 */
export function toolKeyTextOf(tool: string): string | undefined {
  let best: string | undefined;
  for (const L of [FREEFORM, GLOBAL]) for (const b of L.bindings) {
    if (b.chord === "*") continue;
    const pick = /^tool\.key:[^:]+:(.+)$/.exec(b.action);
    if (b.action !== `modal:${tool}` && pick?.[1] !== tool) continue;
    const t = chordLabel(b.chord, true);
    if (best === undefined || t.length < best.length) best = t;
  }
  return best;
}
/**
 * 快捷键表（数据 → 文字；帮助页「快捷键」一节就是它）：每层一节、每条 = 和弦（给人看的写法）+ 做什么。工具键的名字由调用方给（左柱那张表的中文，keymap 不认识中文工具名）。
 * 同一层里同一个和弦只列一次（when 分情况的几条合成一行，用「 / 」连）。"*"（数值小窗吃一切）写成一句话。
 * words = 换一种语言写、只列一部分（首发工单第 3 刀，2026-12-28 Claude Code）：缺的照键表的中文、全部列。一条都不剩的和弦不出行。
 */
export interface KeyDocWords {
  /** 一节的标题和「什么时候」。 */
  readonly layer?: (id: string) => { readonly title: string; readonly when: string };
  /** 一条做什么（工具键也走它，不再问 toolLabel）。 */
  readonly does?: (b: Binding, layer: Layer) => string;
  /** "*" 那一行的键怎么写。 */
  readonly any?: string;
  /** 这一条列不列。 */
  readonly keep?: (b: Binding, layer: Layer) => boolean;
}
export function keyDocs(toolLabel: (t: Tool) => string, words: KeyDocWords = {}): { id: string; title: string; when: string; rows: { keys: string; does: string }[] }[] {
  return ALL_LAYERS.map((L) => {
    const doc = words.layer?.(L.id) ?? LAYER_DOCS[L.id] ?? { title: L.id, when: "" }, by = new Map<Chord, string[]>();
    for (const b of L.bindings) {
      if (words.keep && !words.keep(b, L)) continue;
      const m = /^tool\.key:[^:]+:(.+)$/.exec(b.action), label = words.does ? words.does(b, L) : m ? toolLabel(m[1] as Tool) : b.label;
      const list = by.get(b.chord) ?? by.set(b.chord, []).get(b.chord)!;
      if (!list.includes(label)) list.push(label);
    }
    return { id: L.id, title: doc.title, when: doc.when, rows: [...by].map(([ch, labels]) => ({ keys: ch === "*" ? words.any ?? "数字 / 运算符" : chordsOf(ch).map((c) => chordLabel(c)).join(" / "), does: labels.join(" / ") })) };
  });
}

// ---------- 工具的键（工具提示 / 小三角 / 手腕面板从这里生成，不手抄；2026-10-28 晚 Claude Opus 5.5）----------
// user 10-28 晚「tooltip你没有更新，这背后有什么架构问题和可以设计瑞士奶酪的修」：以前左柱按钮的提示读 main.ts 工具表里手写的键名（第二份拷贝，而且不分工作台：
// 自由建模「删除（E）」，可那里 E = 挤出键盘起手）。键表 v0.16.3 立的时候、帮助页 v0.16.17 改生成的时候都没把它收进来。现在提示 = 这里按真按键（resolveKey）现算。
/** 同一个键再按一下 = 组里换下一把（user 10-25；app 层 toolKey 做轮换，数据住这里，提示也读它）：键 → 组（组内第一个 = 那个键原本切到的工具）。 */
export const TOOL_CYCLES: Readonly<Record<Chord, readonly Tool[]>> = { e: ["erase", "weld_erase", "soft_erase"], r: ["rect", "center_rectangle", "rotated_rectangle"], t: ["tape", "protractor", "axes"] };
/**
 * 工具键能跨到哪些工作台（统筹 11-11）：在这一行的工作台里按工具键、要的工具不在这里 = 明着换到这一行列出的工作台里有这把工具、又管得了正在编辑的这种身体的那个
 * （按工作台表的先后），提示行说一句「换到了『X』工作台」，再拿工具。没在表里 = 不跳：编辑器的 setTool 拒收、说这把工具在哪（它自己从不换工作台）。
 * 内容 = 以前 setTool 悄悄做的那条规则原样（按 B 在哪都拿得到油漆桶，SketchUp 式；user 可能一直在用），只是限定在这张表列出的工作台之间。
 * 画画工作台不出现在这张表里（守卫 test/workbench-tools.test.ts）：从画画出不去（那里 E 人以为是画画的橡皮，以前一按就被切到自由建模、拿建模的橡皮擦掉了模型）、
 * 别处也不能靠工具键进画画（进画画要叫醒画板，只能明着进）。新加的工作台默认不在表里，要通才登记。
 */
export const TOOL_KEY_JUMPS: Readonly<Partial<Record<ModeId, readonly ModeId[]>>> = {
  geometry: ["freeform", "surface", "verify", "object"],
  freeform: ["geometry", "surface", "verify", "object"],
  surface: ["geometry", "freeform", "verify", "object"],
  verify: ["geometry", "freeform", "surface", "object"],
  object: ["geometry", "freeform", "surface", "verify"],   // 摆放（空物体，2026-11-13）：跳转照样按「管不管得了这种身体」筛——摆放只管空物体，别处的工具也管不了空物体，所以这两头实际上谁也跳不到谁；登记上是为了规矩只有一条
};
export interface ToolKey { readonly chord: Chord; readonly how: "pick" | "cycle" | "modal"; readonly label: string }
/**
 * 这个工作台里这把工具的键（和真按下去同一条 resolveKey；手上拿着别的工具、有选区、没在手势里）：
 * pick = 从别的工具按它就拿起这把；cycle = 那个键的组里再按几下轮到它；modal = 键盘起手（Blender G / R / S / E；label = 键表那一条，带变体时用得上）。
 * inMode = 这个工作台有没有这把工具（轮换只在工作台有的工具里转，app toolKey 同规矩）。
 */
export function toolKeysOf(mode: ModeId, tool: Tool, inMode: (t: Tool) => boolean = () => true): ToolKey[] {
  const from: Tool = tool === "select" ? "line" : "select";
  const c: KeyContext = { mode, tool: from, gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: null, typingWants: () => false };
  const chords: Chord[] = [];
  for (const L of ALL_LAYERS) for (const b of L.bindings) if (b.chord !== "*" && !chords.includes(b.chord)) chords.push(b.chord);
  const out: ToolKey[] = [];
  for (const ch of chords) {
    const r = resolveKey(c, evtOfChord(ch));
    if (!r || r === "swallow") continue;
    const pick = /^tool\.key:([^:]+):(.+)$/.exec(r.action), modal = /^modal:([a-zA-Z_]+)(:.+)?$/.exec(r.action);
    if (pick) {
      const cyc = (TOOL_CYCLES[pick[1]] ?? []).filter(inMode);
      if (pick[2] === tool) out.push({ chord: ch, how: "pick", label: r.label });
      else if (cyc.includes(tool) && cyc.includes(pick[2] as Tool)) out.push({ chord: ch, how: "cycle", label: r.label });
    } else if (modal && modal[1] === tool) out.push({ chord: ch, how: "modal", label: modal[2] ? r.label : "" });
  }
  return out;
}
/** 工具提示里的键那一截（「M · G 键盘起手」；没有键 = ""）：pick 直接写键名；没有 pick 才写 cycle「再按 E / X」；modal 写「G 键盘起手」（同义的并成「Alt+S / Alt+W 键盘起手」）、带变体的写那条的名字（「Ctrl+B 倒角」）。 */
export function toolKeyText(mode: ModeId, tool: Tool, inMode?: (t: Tool) => boolean): string {
  const ks = toolKeysOf(mode, tool, inMode);
  const pick = ks.filter((k) => k.how === "pick").map((k) => chordLabel(k.chord));
  const cyc = ks.filter((k) => k.how === "cycle").map((k) => chordLabel(k.chord));
  const plain = ks.filter((k) => k.how === "modal" && !k.label).map((k) => chordLabel(k.chord));
  const variants = ks.filter((k) => k.how === "modal" && k.label).map((k) => `${chordLabel(k.chord)} ${k.label.replace(/（键盘起手）$/, "")}`);
  return [...pick, ...(!pick.length && cyc.length ? [`再按 ${cyc.join(" / ")}`] : []), ...(plain.length ? [`${plain.join(" / ")} 键盘起手`] : []), ...variants].join(" · ");
}

// ---------- 肌肉记忆冲突（账本 UX15，user 10-28「其实玩游戏最怕的就是两个魂系游戏，一个的x是紧急躲避，一个的x是喝药」）----------
// 原则：同一个键在会来回切的几个地方意思不许不同；没有孟婆汤，就让冲突看得见、逐条拍。守卫 test/keymap.test.ts：新冒出来的冲突 = 红；下面登记的 = 已知、等 user 拍。
/** 肌肉记忆层面的「意思」：轴键（axis.press，两个建模工作台的动作里同一套）按轴算一个意思；「选这把工具」和「键盘起手做这件事」是同一个动词就算一个意思。 */
export function meaningOf(action: string): string {
  const lock = /^axis\.press:([xyz])(:shift)?$/.exec(action);
  if (lock) return `锁 ${lock[1].toUpperCase()}${lock[2] ? " 面" : ""}`;
  const tool = /^tool\.key:[^:]+:(.+)$/.exec(action), modal = /^modal:([a-zA-Z_]+)/.exec(action);
  const verb = tool?.[1] ?? modal?.[1];
  return verb ? `动词 ${verb}` : action;
}
/** 拿来比的几个地方（会来回切的：两个建模工作台 × 拿着选择 / 移动，加验证、表面）。 */
export const MUSCLE_CONTEXTS: Readonly<Record<string, Omit<KeyContext, "typingWants">>> = {
  "硬表面·选择": { mode: "geometry", tool: "select", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: null },
  "硬表面·移动": { mode: "geometry", tool: "move", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: "axis" },
  "自由建模·选择": { mode: "freeform", tool: "select", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: null },
  "自由建模·移动": { mode: "freeform", tool: "move", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: "axis" },
  "验证·选择": { mode: "verify", tool: "select", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: null },
  "表面·选择": { mode: "surface", tool: "select", gesture: false, anySelection: true, actableSelection: true, walk: "off", walking: false, mirrorSession: false, lockStyle: null },
};
/** 现在的冲突：和弦 → 意思 → 在哪几个地方（没绑的不算；只有一种意思的不列）。 */
export function muscleConflicts(): Map<Chord, Map<string, string[]>> {
  const out = new Map<Chord, Map<string, string[]>>(), chords = new Set<Chord>();
  for (const L of ALL_LAYERS) for (const b of L.bindings) if (b.chord !== "*") chords.add(b.chord);
  for (const ch of [...chords].sort()) {
    const by = new Map<string, string[]>();
    for (const [where, c0] of Object.entries(MUSCLE_CONTEXTS)) {
      const r = resolveKey({ ...c0, typingWants: () => false }, evtOfChord(ch));
      if (r === null || r === "swallow") continue;
      const m = meaningOf(r.action); (by.get(m) ?? by.set(m, []).get(m)!).push(where);
    }
    if (by.size > 1) out.set(ch, by);
  }
  return out;
}
/**
 * 已知的冲突（10-28 登记 = 当时的现状；UX15 列过前五个），**等 user 逐条拍**：留着（两个工作台各是各的肌肉记忆）/ 改掉某一边。拍了就改这里和键表。
 * 新冒出来的（不在这里）= 守卫红：先想清楚是不是真要这么绑，要的话登记进来并告诉 user。
 */
// user 10-29 拍：这六个「保持现状」（两个工作台各留各的；账本 UX71）。新冲出来的照旧 = 守卫红、再拍。
export const KNOWN_CONFLICTS: Readonly<Record<Chord, string>> = {
  a: "硬表面 = 弧 · 自由建模 = 全选（Blender）",
  e: "硬表面 = 推拉 · 自由建模 = 挤出起手（同一个动词）· 验证 / 表面 = 橡皮（锁的一轮第三步：硬表面 E 换成推拉、橡皮不占键）",
  f: "硬表面 = 偏移 · 自由建模 = 造面（Blender F；user 11-13 重做小屋子卡在 F，统筹插队单：硬表面的 F 不动、插入留 I）",
  g: "硬表面 = 建组件（SketchUp）· 自由建模 = 抓起来移动（Blender）",
  k: "硬表面 = 画线 · 自由建模 = 切割（user 10-29「brep里面K也是线，先这样弄一下，之后可以好好理」：画线本来就能切开面，算同一个「切」的手感）",
  r: "硬表面 = 矩形 · 自由建模 = 旋转（Blender）",
};

