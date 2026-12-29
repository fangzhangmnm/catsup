// controller/placement.ts —— 放置表的 app 那半：左柱（手 + 工具袋）和 ☰ 放什么、第几（UX 心智模型 §2.2 / §8 补 3；账本 UX34；接线清单第 1 条）。
// created 2026-10-28 by Claude Opus 5.5
// user 10-28：「放置表管的事不同的面板里面放什么指令，不只是左栏和右键菜单」。注册表里的指令（修复 / 转换 / 网格体动词）住 editor/commands 的放置表；
// 这里是注册表管不着的两块——左柱放的是**工具**（立场表 controller/stance.ts 的行），☰ 放的是 app 动词（保存 / 图库 / 锁上 / 设置…）。
// 分工：**这张表 = 放哪、第几**（数据）；渲染器（app/main.ts）= 长什么样（字 / 图标 / 动态的勾和数字 / 点了做什么）。
// 改左柱分组、改 ☰ 某页的顺序 = 改这里一行，不碰 main.ts。守卫 test/placement.test.ts。
import { uiText } from "./ui-language.ts";
import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import type { Surface } from "./ids.ts";

// ---------------- 左柱 ----------------
// 2026-10-24 user 定稿（参考 SU 不照抄；「鼠标就是选择」）：第一组常驻 选择 / 画线 / 形状格 / 橡皮格；后面每组有**预算**，开局只显示常驻，
// 池里的工具用过了、且还有预算就长出一格「最近」槽；柱子不够高先吃最近槽、再吃常驻（吃掉的都在 ⌄ 里）。su 的视角操作不进左柱（右边 view 栏管）。

/** 一格装一组、显示当前那把、小三角换（SU 小三角，user 10-24）。 */
export type RailSlot = { readonly tool: Tool } | { readonly flyout: "shapes" | "erasers" };
/** 后面的组：pinned = 常驻；pool = 用过才长出来；budget = 这组最多几格。 */
export interface RailGroup {
  readonly id: string; readonly pinned: readonly Tool[]; readonly pool: readonly Tool[]; readonly budget: number;
  /** 用过的不够 budget 格时，按 pool 的顺序补满（这一段平时也露着）。自由建模第一组用（user 2026-11-30「复制和创建应该有一个是可见的」）；缺 = 没用过就只有「…」。 */
  readonly fill?: boolean;
  /** 栏上有空位时这一组最多露几格（补空位的上限）；缺 = budget。用过才长出来仍只到 budget（矮屏不因为用过的多就出滚动）。 */
  readonly room?: number;
}

/** 形状格的一组（矩形 / 中心矩形 / 圆角矩形 / 圆 / 弧）。橡皮格的一组 = tool-ids.ts ERASERS（SSoT 在那）。 */
export const SHAPES: readonly Tool[] = ["rect", "center_rectangle", "rotated_rectangle", "circle", "arc"];
/** 第一组常驻（不吃预算）。 */
export const RAIL_FIRST: readonly RailSlot[] = [{ tool: "select" }, { tool: "line" }, { flyout: "shapes" }, { flyout: "erasers" }];
export const RAIL_GROUPS: readonly RailGroup[] = [
  { id: "edit", pinned: ["extrude", "move"], pool: ["inset", "follow_me", "rotate", "scale", "transform"], budget: 4 },
  { id: "measure", pinned: ["tape", "axes"], pool: ["protractor", "compass"], budget: 3 },   // 卷尺 / 轴常驻（v0.15.19 误把 user 10-27「卷尺和座标架相对比较低频，不需要常驻」读成也管硬表面，那句说的是自由建模）
  { id: "paint", pinned: ["paint"], pool: [], budget: 1 },
];
/**
 * 工作台自己定死的一列（不走分组 / 预算）。自由建模 = user 10-27「选 拉 挪 转 缩 刀 删 插 八个常用的，先这么试一下」+「用两字词语吧和硬表面对齐」；
 * 验证 = 步行第一格（v0.15.43，user「12同意」）+ 选择 / 移动 / 旋转 + 尺规（v0.15.44「以及尺规还是要的」）。没列的工作台 = 走上面的分组。
 */
/** 定死一列里的小三角组（2026-10-28 夜 user「沿法向移动和推拉合租小三角」）：列里写组的第一把，格子显示最近用的那把，小三角 / 长按 / 右键 = 整组。 */
export const RAIL_FIXED_FLYOUTS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, readonly Tool[]>>>>> = {
  // 自由建模那一行（推拉 ▾ 沿法线、删除 ▾ 软边橡皮、笔刷 ▾）2026-11-30 随自由建模换成分组（RAIL_GROUPED）拿掉了；新页面不画小三角
};
/** 左栏上叫快捷工具的变体的那几格（UX 表第 131 件，2026-12-15，Claude Fable 5.2；user 12-15：吸管「感觉确实是4」「做」）：点了 = 进这个工具类型的直接指令式快捷工具（④），
 *  手上的模式工具不动，做完、取消就退出；这一格画空心，再点一次 = 退出。不在这张表里的格子 = 拿模式工具。模式工具、快捷工具照寿命分，不照入口分。
 *  只放 ④（进来不起手、等下一下按下）；哪一把该进这张表逐把由 user 定。 */
export const RAIL_SHORTCUT: Readonly<Partial<Record<ModeId, readonly Tool[]>>> = { paint: ["eyedropper"] };
export const RAIL_FIXED: Readonly<Partial<Record<ModeId, readonly Tool[]>>> = {
  // 自由建模 2026-11-30 起不走定死一列，走 RAIL_GROUPED（user 定的三组清单）
  paint: ["select", "paint_pen", "paint_eraser", "eyedropper", "paint_bucket"],   // 选择在最前（user 12-14：「左栏最前面放现成的那把选择 对，当然是同一把」；绘制里只选部件 = 层级导航，MODE_FACES.picksOwnElements）。绘制（第 25 刀，user 12-13）：画笔、橡皮；油漆桶 = 第 65 刀（2026-12-15：填图；写物体色、面色 = 第 75 刀）。吸管 = 左栏一格（绘制工单第 60 刀，user 12-15「吸管应该从快捷面板拿掉，放在工具面板里面」），取完色换回上一把；键照旧 Shift+X / I
  object: ["select", "transform", "move", "rotate", "scale"],   // 摆放（空物体，第 1 版第五节第 3 条）：选、变换（主工具）、移动 / 旋转 / 缩放；要几何的工具不在这个工作台里
  verify: ["walk", "select", "transform", "tape"],   // 2026-10-30 user「验证的移动旋转收第一个...量角器 圆规 座标架收第二个...」「然后变换也归验证的tools，常驻，放移动旋转那一家」
};
/**
 * 定死一列下面的折叠组（user 10-28 夜「笔刷小三角同意。然后算是自动折叠的不是常驻的。删除，插入倒角也折叠」）：
 * 平时只有一条矮「…」（点开 = 整组）；这次会话里用过的按最近使用长出来，最多 budget 格（和硬表面后面几组的「池」同一个意思，只是没有常驻）。
 * 小三角组（RAIL_FIXED_FLYOUTS）也能放进来：写组的第一把，长出来的那格显示最近用的那把。
 */
export interface RailFold {
  readonly pool: readonly Tool[];
  readonly budget: number;
  /** 挂在定死一列哪把工具的后面（缺 = 列尾）。一个工作台可以有几组「…」（验证：移动 / 旋转一组挂在变换后面、尺规一组挂在卷尺后面）。 */
  readonly after?: Tool;
}
export const RAIL_FIXED_FOLD: Readonly<Partial<Record<ModeId, readonly RailFold[]>>> = {
  verify: [{ pool: ["move", "rotate"], budget: 2, after: "transform" }, { pool: ["protractor", "compass", "axes"], budget: 2, after: "tape" }],   // 变换（三家把手一起，2026-10-30 user「7也做」；gizmo 设计稿 §6「留成单独的工具…自由建模左柱要不要加它 user 定」→ 先放折叠组）   // 笔刷 ▾ 也在折叠组里（user「算是自动折叠的不是常驻的」）
};
/** 同一把工具在某个工作台里另起的名字（user 10-27「要不要在自由建模工作台里显示成「拉」 可以」「或者叫挤出也行，更标准」；插入那一格合租倒角，user 10-28「3插入倒角」）。 */
// 自由建模 2026-11-30 照 user 的清单改名：挤出、刀、创建（原来叫拉出）、插入（倒角另占一格）；橡皮 = 工具本名（原来这里改叫删除）
export const RAIL_LABELS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, string>>>>> = { freeform: { extrude: uiText("挤出", "Extrude"), knife: uiText("刀", "Knife"), create: uiText("创建", "Create"), inset: uiText("插入", "Inset") } };

/**
 * 分组的左栏（新页面 src/app/boot.ts 画）：一组 = 常驻（pinned）+ 用过才长出来（pool）。pool 照老页面的规矩：这次会话里用过的按最近使用长出来，
 * 最多 budget 格，其余藏着；整条左栏末尾只有一个矮的「…」（点开 = 所有组的 pool；2026-12-02 每组各自的「…」收成一个，画法 = 界面小部件 src/app/ui/tool-rail.ts）；budget = user 2026-11-30「第二组定 3 格、第三组 2 格 做」。底座里没登记的工具画成灰色占位符。
 * 自由建模 = user 2026-11-30：「第一组 选择 变换 橡皮 复制 第二组 挤出 刀| 面 环切 创建 倒角 插入 第三组 卷尺 坐标架 | 量角器 圆规 （以后可以慢慢接上，先占位）」
 *   +「自由建模的第二组再加一个边标注」；之后照交互大局图第五节（ai-docs/golden/交互的规则.gen.py 的 RAILS）：创建挪回第一组和复制抢一格、第二组加桥接和放样。
 *   「|」左边 = 常驻，右边 = 用过才长出来。笔刷（sculpt）不在这份清单里，左栏不放。
 */
/** 新页面左栏上一格装一组的工具（小三角；2026-12-03）：键 = 放置表里写的那一把，值 = 这一组的成员（含它自己）。格子上显示最近用的那一个。
 *  自由建模的橡皮 = 橡皮（删除）、溶解橡皮（user 12-03「需要两种不同的橡皮……和sketchup对齐，不是仪表盘，而是小三角」）。 */
export const RAIL_MEMBERS: Readonly<Partial<Record<ModeId, Readonly<Partial<Record<Tool, readonly Tool[]>>>>>> = {
  freeform: { erase: ["erase", "dissolve_erase", "soft_erase"] },   // 柔边橡皮 2026-12-14（user「catsup 能紧急补一下柔边橡皮吗」）   // 变换和挪 12-03 合租过（user「变换和tweak合租」）；12-11 挪单独提出来常驻（RAIL_GROUPED 第一组）
};
export const RAIL_GROUPED: Readonly<Partial<Record<ModeId, readonly RailGroup[]>>> = {
  freeform: [
    { id: "basic", pinned: ["select", "tweak", "transform", "erase"], pool: ["copy", "create"], budget: 1, fill: true },   // 挪在选择和变换之间、常驻（user 2026-12-11「把挪提出来，放在选择和变换之间，常驻」）   // 复制、创建抢一格（user 11-30「创建挪回第一组，和复制抢一格」）；平时露着一格（fill），没用过 = 复制
    // 先后 = 优先级（user 12-11：「优先级是刀，挤出 环切 插入 倒角 面 膨胀，缩放（占位，以后设计）」；12-03 那版是「刀 挤出 环切 倒角 面 插入 桥接 放样」）：
    // 栏上有空位时 pool 里排在前面的先上屏（界面小部件 src/app/ui/tool-rail.ts）。多余的空间都给这一组（user 12-11「多余的空间都给二区的后备队员」）= room 放到整个 pool。
    // 缩放（scale）自由建模里还没有模式工具，左栏上是灰的占位。桥接、放样 12-11 的清单里没提，排在最后。
    { id: "edit", pinned: ["knife", "extrude"], pool: ["loop_cut", "inset", "bevel", "poly_build", "target_weld", "shrink", "scale", "bridge", "loft"], budget: 3, room: 9 },
    // 三区原来只有边标注（edge_mark；user 12-11「三区只留一个边标注（以后退役）」）。工具还没做，2026-12-28 整组不露（首发工单第 1 刀）；工具名和图标留着，恢复的条件在欠账表第一节
    // 四区只留坐标架（user 12-11）；卷尺、量角器、圆规不上栏，只在「…」里
    // 那一格现在是原点工具，坐标架（还没做）和它合租、排在「…」里（user 2026-12-11：「改成原点工具，然后合租座标架，以后慢慢想要不要」）
    { id: "measure", pinned: ["origin"], pool: ["axes", "tape", "protractor", "compass"], budget: 0 },
  ],
};

// ---------------- ☰ ----------------
// 分页 = WeebPaint 范式（A30，user 2026-10-24「汉堡菜单应该tab制度，和weebpaint一样」）；文件页 = 合租法（user 10-24「看一下weebpaint是怎么收的更干净的，谁和谁合租」）：
// 新建 / 打开合一行、导入单独一行（在它下面；user 10-29「导入必须单独放……新建打开下面专门放一个导入」）、导出与另存合一行，各开小弹层；保存走顶栏保存钮，登录走图库页——都不占菜单行。

export type MenuTab = "file" | "settings" | "help";
export interface MenuTabDef { readonly id: MenuTab; readonly label: string; readonly icon: string }
export const MENU_TABS: readonly MenuTabDef[] = [
  { id: "file", label: uiText("文件", "File"), icon: "floppy-disk" },
  // 「单位」页 11-13 搬到右上渲染窗做第二页（user「单位还是移动到右边的和渲染窗口合租成分页」）；那四行 = VIEW_UNIT_ROWS
  { id: "settings", label: uiText("设置", "Settings"), icon: "settings" },
  { id: "help", label: uiText("帮助", "Help"), icon: "help" },
];
/** ☰ 的一行放在哪：页 + 先后 + 分区小标题 / 前面一条线。id = 渲染器认的行（main.ts menuRow）；渲染器给 null = 这一行现在不露。 */
export interface MenuRow { readonly id: string; readonly tab: MenuTab; readonly section?: string; readonly separatorBefore?: boolean }
/** 右上渲染窗（视图浮窗）「单位」页的行，原样从 ☰ 搬来（2026-11-13 user「单位还是移动到右边的和渲染窗口合租成分页」；10-30 从视图窗搬进 ☰，这次搬回去当第二页）。
 *  单位制 / 吸附 / 栅格面 / 尺度参考都存在文件里（settings），只是住处换了、行为不变。渲染页那几行还在 main.ts 手写（viewMenu pending）。 */
export const VIEW_UNIT_ROWS: readonly { readonly id: string; readonly section?: string }[] = [
  { id: "unitSystem" },   // 单位制（显示 / 输入的长度单位 + 网格进位 + 吸附有哪几档一起换）
  { id: "unitSnap" },     // 吸附长度
  { id: "unitPlane" },    // 栅格面（关 = 网格和三色轴都不画）
  { id: "scaleRef", section: uiText("尺度参考", "Scale reference") },   // 一行：看哪些 ▾ · 最多几条 ▾ · 适用范围与出处
];
export const MENU_ROWS: readonly MenuRow[] = [
  { id: "gallery", tab: "file" },
  { id: "newOpen", tab: "file" },
  { id: "importHub", tab: "file" },
  { id: "exportHub", tab: "file" },
  { id: "lock", tab: "file" },              // 锁上 / 解锁（演示锁，同一行，渲染器按状态换字；周账 F-124 吃掉定稿 / 改稿）
  { id: "encrypt", tab: "file" },           // 加密保护… / 解除加密…（同一行按状态换字；图库家才出；周账 F-123）
  // 「模型」页撤了（user 10-30「这一栏里面几乎所有的东西都不应跟出现在这里吧。前三个是修复，整理好，然后材质是同居的属性，然后清空模型归右键，而且可能就是全选删除，
  // 我们这里不需要清空画布快捷键」）：软化 / 焊接 / 拍平 → 修复面板；材质 → 油漆桶（再点一下 / 工具条色块）；清空 → 空白处右键「全选」再删
  { id: "finger", tab: "settings" },
  { id: "liftGrace", tab: "settings" },     // 抬笔宽限（毫秒，点一下换一档；用重按的工具里报压感的笔抬起先等这么久：笔的设计稿第三节）
  { id: "lefthand", tab: "settings", section: "VR" },   // 支持 VR 的设备才出（视图窗口只管画风以后挪来，user 10-30）
  { id: "pwLock", tab: "settings", section: uiText("口令", "Password") },     // 锁定（忘掉口令）；解锁着才出
  { id: "pwForget", tab: "settings", section: uiText("口令", "Password") },   // 忘记这台设备记着的口令（X 到期）；记着才出
  { id: "factoryReset", tab: "settings", section: uiText("开发者", "Developer") },   // 家规 2½：还原出厂住开发者菜单；「强制更新」是另一个钮，留在帮助页
  { id: "help", tab: "help" },
  { id: "debuglog", tab: "help" },
  { id: "update", tab: "help" },
];

// ---------------- 放置面的渲染器登记 ----------------
/** 一个放置面现在谁画：renderer = 那个文件（相对 src/）；pending = 还没有渲染器，写明为什么；preRegister = 这个面本来就没有界面、动作可以先登记在这（搜索 / 脚本接口）。 */
export type SurfaceStatus = { readonly renderer: string } | { readonly pending: string; readonly preRegister?: true };
/**
 * 注册表的每个放置面（commands/action.ts Surface）现在谁画。守卫：放在「pending 且不准先登记」的面上的动作 = 红（那种动作哪都看不见）；renderer 文件得真的在。
 * 加一个面 = Surface 加一个词 + 这里一行；接上渲染器 = 把 pending 换成 renderer。
 */
export const SURFACE_RENDERERS: Readonly<Record<Surface, SurfaceStatus>> = {
  contextBar: { renderer: "app/selection-actions.ts" },     // 几何层：右键菜单 + 笔 / 手指浮条
  objectWindow: { renderer: "app/object-window.ts" },       // 物体窗口（字段 + 物体级动词）
  objectMaterials: { renderer: "app/object-window.ts" },    // 物体窗口「材质和贴图」页（第 1 版第五节第 2 条：只看 + 把画拿掉）
  repairWindow: { renderer: "app/machine-window.ts" },      // 修复这台机器的面板
  repairPanel: { renderer: "editor/editor.ts" },            // 修复面板的步骤表（REPAIR_STEPS；以后搬上指令板）
  objectMenu: { renderer: "app/selection-actions.ts" },     // 子物件的右键 / 浮条菜单：main.ts 把这个面上的动作画成 layer = child 的 HudItem，selection-actions.ts 按层筛
  hamburger: { pending: "☰ 放的是 app 动词，表 = 本文件 MENU_ROWS，不是注册表指令" },
  toolStrip: { pending: "左柱放的是工具，表 = 本文件 RAIL_*，不是注册表指令" },
  contextMenu: { pending: "右键菜单走 contextBar 那张表" },
  radial: { pending: "环形菜单还没做（UX 账本：radial 备选）" },
  viewMenu: { pending: "视图 ☰ 还是 main.ts 手写，下一刀吃进来" },
  wristPanel: { pending: "VR 手腕面板直接吃 HudModel.edits()（VR 暂 sunset）" },
  search: { pending: "空格搜索等名字稳定（UX21）", preRegister: true },
  api: { pending: "脚本接口没做", preRegister: true },
};
