import type { ModeId } from "./ids.ts";
import type { Tool } from "./ids.ts";
import type { Surface } from "./ids.ts";
/** 一格装一组、显示当前那把、小三角换（SU 小三角，user 10-24）。 */
export type RailSlot = {
    readonly tool: Tool;
} | {
    readonly flyout: "shapes" | "erasers";
};
/** 后面的组：pinned = 常驻；pool = 用过才长出来；budget = 这组最多几格。 */
export interface RailGroup {
    readonly id: string;
    readonly pinned: readonly Tool[];
    readonly pool: readonly Tool[];
    readonly budget: number;
    /** 用过的不够 budget 格时，按 pool 的顺序补满（这一段平时也露着）。自由建模第一组用（user 2026-11-30「复制和创建应该有一个是可见的」）；缺 = 没用过就只有「…」。 */
    readonly fill?: boolean;
    /** 栏上有空位时这一组最多露几格（补空位的上限）；缺 = budget。用过才长出来仍只到 budget（矮屏不因为用过的多就出滚动）。 */
    readonly room?: number;
}
/** 形状格的一组（矩形 / 中心矩形 / 圆角矩形 / 圆 / 弧）。橡皮格的一组 = tool-ids.ts ERASERS（SSoT 在那）。 */
export declare const SHAPES: readonly Tool[];
/** 第一组常驻（不吃预算）。 */
export declare const RAIL_FIRST: readonly RailSlot[];
export declare const RAIL_GROUPS: readonly RailGroup[];
/**
 * 工作台自己定死的一列（不走分组 / 预算）。自由建模 = user 10-27「选 拉 挪 转 缩 刀 删 插 八个常用的，先这么试一下」+「用两字词语吧和硬表面对齐」；
 * 验证 = 步行第一格（v0.15.43，user「12同意」）+ 选择 / 移动 / 旋转 + 尺规（v0.15.44「以及尺规还是要的」）。没列的工作台 = 走上面的分组。
 */
/** 定死一列里的小三角组（2026-10-28 夜 user「沿法向移动和推拉合租小三角」）：列里写组的第一把，格子显示最近用的那把，小三角 / 长按 / 右键 = 整组。 */
export declare const RAIL_FIXED_FLYOUTS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, readonly Tool[]>>>>>;
/** 左栏上叫快捷工具的变体的那几格（UX 表第 131 件，2026-12-15，Claude Fable 5.2；user 12-15：吸管「感觉确实是4」「做」）：点了 = 进这个工具类型的直接指令式快捷工具（④），
 *  手上的模式工具不动，做完、取消就退出；这一格画空心，再点一次 = 退出。不在这张表里的格子 = 拿模式工具。模式工具、快捷工具照寿命分，不照入口分。
 *  只放 ④（进来不起手、等下一下按下）；哪一把该进这张表逐把由 user 定。 */
export declare const RAIL_SHORTCUT: Readonly<Partial<Record<ModeId, readonly Tool[]>>>;
export declare const RAIL_FIXED: Readonly<Partial<Record<ModeId, readonly Tool[]>>>;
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
export declare const RAIL_FIXED_FOLD: Readonly<Partial<Record<ModeId, readonly RailFold[]>>>;
/** 同一把工具在某个工作台里另起的名字（user 10-27「要不要在自由建模工作台里显示成「拉」 可以」「或者叫挤出也行，更标准」；插入那一格合租倒角，user 10-28「3插入倒角」）。 */
export declare const RAIL_LABELS: Readonly<Partial<Record<ModeId, Partial<Record<Tool, string>>>>>;
/**
 * 分组的左栏（新页面 src/app/boot.ts 画）：一组 = 常驻（pinned）+ 用过才长出来（pool）。pool 照老页面的规矩：这次会话里用过的按最近使用长出来，
 * 最多 budget 格，其余藏着；整条左栏末尾只有一个矮的「…」（点开 = 所有组的 pool；2026-12-02 每组各自的「…」收成一个，画法 = 界面小部件 src/app/ui/tool-rail.ts）；budget = user 2026-11-30「第二组定 3 格、第三组 2 格 做」。底座里没登记的工具画成灰色占位符。
 * 自由建模 = user 2026-11-30：「第一组 选择 变换 橡皮 复制 第二组 挤出 刀| 面 环切 创建 倒角 插入 第三组 卷尺 坐标架 | 量角器 圆规 （以后可以慢慢接上，先占位）」
 *   +「自由建模的第二组再加一个边标注」；之后照交互大局图第五节（ai-docs/golden/交互的规则.gen.py 的 RAILS）：创建挪回第一组和复制抢一格、第二组加桥接和放样。
 *   「|」左边 = 常驻，右边 = 用过才长出来。笔刷（sculpt）不在这份清单里，左栏不放。
 */
/** 新页面左栏上一格装一组的工具（小三角；2026-12-03）：键 = 放置表里写的那一把，值 = 这一组的成员（含它自己）。格子上显示最近用的那一个。
 *  自由建模的橡皮 = 橡皮（删除）、溶解橡皮（user 12-03「需要两种不同的橡皮……和sketchup对齐，不是仪表盘，而是小三角」）。 */
export declare const RAIL_MEMBERS: Readonly<Partial<Record<ModeId, Readonly<Partial<Record<Tool, readonly Tool[]>>>>>>;
export declare const RAIL_GROUPED: Readonly<Partial<Record<ModeId, readonly RailGroup[]>>>;
export type MenuTab = "file" | "settings" | "help";
export interface MenuTabDef {
    readonly id: MenuTab;
    readonly label: string;
    readonly icon: string;
}
export declare const MENU_TABS: readonly MenuTabDef[];
/** ☰ 的一行放在哪：页 + 先后 + 分区小标题 / 前面一条线。id = 渲染器认的行（main.ts menuRow）；渲染器给 null = 这一行现在不露。 */
export interface MenuRow {
    readonly id: string;
    readonly tab: MenuTab;
    readonly section?: string;
    readonly separatorBefore?: boolean;
}
/** 右上渲染窗（视图浮窗）「单位」页的行，原样从 ☰ 搬来（2026-11-13 user「单位还是移动到右边的和渲染窗口合租成分页」；10-30 从视图窗搬进 ☰，这次搬回去当第二页）。
 *  单位制 / 吸附 / 栅格面 / 尺度参考都存在文件里（settings），只是住处换了、行为不变。渲染页那几行还在 main.ts 手写（viewMenu pending）。 */
export declare const VIEW_UNIT_ROWS: readonly {
    readonly id: string;
    readonly section?: string;
}[];
export declare const MENU_ROWS: readonly MenuRow[];
/** 一个放置面现在谁画：renderer = 那个文件（相对 src/）；pending = 还没有渲染器，写明为什么；preRegister = 这个面本来就没有界面、动作可以先登记在这（搜索 / 脚本接口）。 */
export type SurfaceStatus = {
    readonly renderer: string;
} | {
    readonly pending: string;
    readonly preRegister?: true;
};
/**
 * 注册表的每个放置面（commands/action.ts Surface）现在谁画。守卫：放在「pending 且不准先登记」的面上的动作 = 红（那种动作哪都看不见）；renderer 文件得真的在。
 * 加一个面 = Surface 加一个词 + 这里一行；接上渲染器 = 把 pending 换成 renderer。
 */
export declare const SURFACE_RENDERERS: Readonly<Record<Surface, SurfaceStatus>>;
