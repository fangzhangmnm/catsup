// src/user-space/interaction/ui-interface.ts —— 交互内核和界面之间的抽象接口（UX 表第 33 件；名字 user 2026-12-01 定）。只有类型。
// created 2026-12-01 by Claude Fable 5.2。提案 ai-docs/20261201-ui-port-and-adapter-proposal.md 第三节；形状 user 12-01 同意。
// 界面零件和交互内核之间只过四种东西（前三种的叫法 user 12-01 定；第四种 user 12-02 加：「那是一个单独的控件类型，不是按钮」「它不是一个命令，而是类似cube一样一个可以拖动的东西」）：
//   · 字段（InteractionField）：一格带声明的值。人改了 = set(配置组, 键, 值)。配置组是配置里的组 = 用户配置字段；配置组是保留的名字（马后炮的参数、物件设置窗口的一格、视图设置里写进视图的格、
//     只披露的格）= 不进配置，交互内核照保留的名字转给管它的模块。接口上只有这一种字段（绘制工单第 18 刀，2026-12-12：原来的 UserConfigField、LastStepEditField、ObjectField、ViewSettingsField 并成这一个）。
//   · 交互操作项（InteractionActionItem）：点一下做一件事。人点了 = act(id)。
//   · 交互提示文案（InteractionTooltipText）：提示行上的一句话和键帽。只显示，没有往回。
//   · 可以拖动的控件（DragControl；描述性的叫法，名字 user 没定）：按住拖的东西，不是命令。人拖了 = drag(id, 这一下挪了多少)，每挪一下交一次，只交挪动量（user 12-02：「给挪动量更好，更舒服」「球之类的也一样」）；拖了做什么由交互内核定。
//     现在有三个：右上角的视图方块（拖 = 环绕）、平移拖柄、缩放拖柄。
// 接口六个成员：display（界面要显示的状态，一份算出来的只读数据）、cursor()（开一本账，在同步点取「哪几栏变了」）、set、act、drag（2026-12-02 user 定加的）、
//   list（2026-12-06 加的：清单里一行上的动作，带参数——哪一行、改成什么名字、放到谁下面；act 不带参数、装不下。user 12-06 看过「五个成员装不下、要开口子」之后说「开始做」，
//   形状是做的会话定的，披露过；讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md）。
// 第五种东西：清单（ListDisplay）——一行一行带深度的东西（层级；以后的资源和孤儿、素材架、图层是同一个形状的另外几张）。往外 = display.lists 里一张清单一栏、整张交
//   （只交展开着的那几枝）；往回 = list(哪张清单, 动作)。一行是什么、点了做什么由交互里那一张清单的来处定，界面只画行、原样交回行的 id。
// 规矩：
//   · 这个文件里的类型只有普通数据，没有函数（守卫 test/interaction-ui-interface.test.ts）。
//   · 界面那一侧原样交回 id，不解释 id 做什么；可以照 id 把一项摆到某个位置（撤销钮、重做钮）。
//   · 五个成员和四种东西的形状要改 = 先报 user；display 多一栏、多一项、多一个配置组不用等批，做完披露（user 12-01）。
//   · 落定后改的参数（马后炮）、物体面板上的 property 不是用户配置字段（user 12-01：「落定后改的参数是transient的」）。
//     马后炮的参数照旧走 set，配置组写保留的 LAST_STEP_EDIT_GROUP，交互内核转给马后炮模块，不进配置（UX 表第 43 件，2026-12-02；
//     user 12-02 回「做」，没单独拍走 set 还是另开一个口）。物体面板以后另说。
// 现在 display 里有的栏：rail、shortcutTool、fixed、popup、page（跟着选区的小页，UX 表第 74 件加的）、pointerIcon（画布上的光标换成工具图标，2026-12-03）、pointerBadge（带把手的工具在箭头右下挂的角标，2026-12-10）、status、refused（提示行这一句是不是做不了，2026-12-06）、chrome、viewNavigation（UX 表第 34 件加的：右上角的视图方块和两个拖柄）、
//   toolConfig（工具仪表盘）、lastStepEdit（马后炮）（UX 表第 43 件加的；英文名 user 12-02 定）、
//   document（开着的这一份文档：名字、存没存、保存钮、☰ 里文档的那几项；上岸表第 132 件加的，2026-12-02）。
//   shiftKey（工具栏上屏幕上的 Shift 钮写什么，2026-12-11）。
//   object（物件设置窗口，2026-12-07；字段的声明多了「文字」一种，user 12-07「加文字字段可以」）。
//   viewSettings（右上角第一行的 X 光钮、视图设置钮和视图设置那扇窗，画风工单第 3 刀，2026-12-10）。
//   dialog（弹窗：一条即时命令跑之前先填参数，绘制工单第 20 刀，2026-12-12）。
//   pointerBlocked（光标打叉）、toolGuard（工具护栏）（工具的前提，绘制工单第 21 刀，2026-12-12）。
//   mode、paintTarget（顶栏地址树的两格：模式下拉、paint target；绘制工单第 22 刀，2026-12-12）。2026-12-14（绘制工单第 33 刀）：paintTarget 拿掉了（paint target 改由大纲窗的图层页定）。
//   ListRow.status、ListRow.menu、ListDisplay.statusModes、ListAction 的 status / menu / statusMode（大纲窗行尾只留「状态」和「…」，2026-12-14 tentative；user：「层级的右边小按钮占的空间太多了」
//     「改名可以收到...里面吧」「眼睛和锁能不能合租一个图标」→「甲 + 页头三选一 + 划过去批量改 + Alt+点眼睛 solo。tentative，做」）。
//   ListRow.drawer（清单的一行下面的抽屉：几格字段，图层页的不透明度；改一格 = set(LIST_GROUP, 那一格的 key, 值)；绘制工单第 33 刀之后，2026-12-14；
//     同一天先做过 ListDisplay.fields = 页头下面的字段，user：「不透明度之类的东西能不能是点开图层之后的抽屉」，换成了这个）。
import { uiText } from "../../controller/ui-language.ts";
import type { FieldDef, OptionValue } from "../../controller/tool-options.ts";
import type { PartPath } from "../../controller/field-parts.ts";

/** 字段：配置组 + 键 + 值，带声明（种类、名字、取值或范围、单位、图标；声明 = 工具选项的三种加文字）。工具仪表盘、马后炮、物件设置窗口、视图设置四处用的是这一个类型。
 *  group = 配置里的组（用户配置字段），或者保留的名字（LAST_STEP_EDIT_GROUP、DIALOG_GROUP、OBJECT_GROUP、VIEW_SETTINGS_GROUP、AXIS_EDIT_GROUP、DISCLOSURE_GROUP、LIST_GROUP：不进配置）。
 *  声明是颜色的字段（def.kind = "color"）：值 = "#rrggbb"；界面上是一块色块，点了 = 取色面板指着它（见 COLOR_PANEL_GROUP）。 */
export interface InteractionField {
  /** 配置组（一把工具、几把工具共用的一组、吸附……），或者保留的名字。 */
  readonly group: string;
  readonly key: string;
  readonly def: FieldDef;
  readonly value: OptionValue;
  /** 空心：只管这一下（手势中改的；马后炮的参数全是）。不写 = 实心。 */
  readonly once?: true;
  /** 只读：这一格只是披露这一下生效的是什么，点不了（「在光标处马上起手」里鼠标一挪就是量；UX 表第 85 件，2026-12-03，user「做，然后看一下ui怎么分，不要和disabled搞混」）。
   *  能不能点只由交互内核定，界面照这个记号画：值照常亮、没有钮的样子。和灰着的（没做的那一档，def 里的 disabled）不是一回事。 */
  readonly readOnly?: true;
  /** 这一刻用不上的原因：这一格照常占着位置、灰着、点不动（2026-12-16；家族根 CLAUDE.md「快毕业的界面位置要稳」：不因为选了别的就多一行、少一行）。不写 = 用得上。 */
  readonly disabled?: string;
}
/** 只披露、不进配置的格写的配置组（保留的名字；这种格一定带 readOnly）。 */
export const DISCLOSURE_GROUP = "disclosure";
/** 交互操作项。 */
export interface InteractionActionItem {
  /** 界面原样交回给 act。 */
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly hint?: string;
  /** 悬停提示：这一项做什么（菜单里说明不写在行尾，行尾只放快捷键；2026-12-10）。 */
  readonly tip?: string;
  /** 放进哪一项的子菜单（那一项的 id；页面这一级递进来的项挂到文档那几项底下用，比如导出模型挂在「导出…」底下；2026-12-10。导出模型还没做，2026-12-28 起没有项在用）。 */
  readonly into?: string;
  /** held = 手上的模式工具（实心）；shortcut = 进着的快捷工具（空心）；on = 开着。 */
  readonly state?: "held" | "shortcut" | "on";
  /** 灰着，写明为什么。灰着的项照样可以交回 act：交互内核在提示行说为什么。 */
  readonly disabled?: string;
  /** 点开一组，只认一层。 */
  readonly children?: readonly InteractionActionItem[];
  /** 菜单里这一行前面的小标题。 */
  readonly sectionBefore?: string;
  /** 菜单分页时这一行在哪一页（页的 id；只有带页签的菜单看，现在只有 ☰：display.document.menuTabs）。2026-12-10 加的。 */
  readonly tab?: string;
  /** 排在一排钮里时的两个提示：钉在哪一头、放不下时谁先折（大的先）。怎么折归界面那一侧。 */
  readonly pin?: "start" | "end";
  readonly foldPriority?: number;
}
/** 交互提示文案：提示行上的东西。 */
export interface InteractionTooltipText {
  /** 工具的提示，或者刚才那一下的结果。 */
  readonly text: string;
  /** 按什么做什么。 */
  readonly keys: readonly { readonly keys: string; readonly does: string }[];
  readonly locks: { readonly axis: "x" | "y" | "z" | null; readonly plane: "xy" | "yz" | "xz" | null };
  /** 正在打的数；没在打 = null。 */
  readonly typing: string | null;
}
/** 左栏的一组：常驻的几把 + 用过才长出来的那一段（最多露 budget 格；栏上有空位时最多补到 room 格；fill = 用过的不够时按顺序补满）。「这次会话用过哪几把」是界面那一侧的排版记忆。 */
export interface RailGroup {
  readonly id: string;
  readonly pinned: readonly InteractionActionItem[];
  readonly pool: readonly InteractionActionItem[];
  readonly budget: number;
  readonly room: number;
  readonly fill: boolean;
}
/** 钉在三维位置上的页钉在哪（UX 表第 74 件，2026-12-02）：世界里的一个球（center、radius；radius 0 = 一个点），球里面是人关心的东西，页贴在球外面。
 *  screen = 交互内核照这一刻的相机和视口算好的、球在屏幕上的样子（画布本地 CSS 像素；圆心和半径）；在相机后面 = null。相机动了、视口变了这一栏跟着变。
 *  屏幕的画法读 screen；VR 的画法读 center、radius。 */
export interface PagePin {
  readonly center: readonly [number, number, number];
  readonly radius: number;
  /** rect = 世界里那几个外框的角投到屏幕上的外框（画布本地 CSS 像素）；钉子没交外框、或者有角在相机后面 = 没有这一格。 */
  readonly screen: { readonly x: number; readonly y: number; readonly r: number; readonly rect?: ScreenRect } | null;
}
export interface ScreenRect { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
/** 跟着选区的小页：手上的模式工具在有选区时挂在选区旁边的几个钮（橡皮：删除、溶解）。点一个 = act(那一项的 id)。「跟着选区的小页」是描述性的叫法，名字 user 没定。 */
export interface InteractionPage {
  readonly pin: PagePin;
  /** 贴在钉子的哪一边（界面照它先试这一边，放不下再换）。 */
  readonly side: "right-above" | "right-below";
  readonly items: readonly InteractionActionItem[];
}
/** 弹出的东西：右键 = 几栏格子（bands；2026-12-02 胶囊退役），键叫出来的小菜单 = 一列菜单（menu）。pin = 钉在哪（点下去的那一点；键叫出来的 = 光标最后的位置）。n 每弹一次换一个数。 */
export interface InteractionPopup {
  readonly n: number;
  /** 钉在三维里的哪一点（画布上右键、键叫出来的小菜单）；钉在清单的一行上 = null，看 anchor。 */
  readonly pin: PagePin | null;
  /** 钉在清单的一行上（层级窗口里右键一行；2026-12-07 UX 表第 102 件）：界面把它贴在那一行旁边。别的 = null。 */
  readonly anchor: { readonly list: string; readonly row: string } | null;
  /** 弹在什么上面（界面只拿它挑样式）：selection / unselected / empty = 右键点在哪；menu = 键叫出来的小菜单。 */
  readonly where: string;
  readonly bands: readonly InteractionPopupBand[];
  readonly menu: readonly InteractionActionItem[];
}
/** 右键弹出的一栏（编辑 / 选择 / 这一层）：格子一行四格，按顺序往下排。null = 空位（界面画成看不见的占位，后面的格子不挪位置）。 */
export interface InteractionPopupBand {
  readonly title: string;
  readonly cells: readonly (InteractionPopupCell | null)[];
}
/** 一格：一个交互操作项（带 children = 点开弹出菜单）；recommended = 照选区换的推荐格；childrenAsGrid = 点开的是同样的格子，不是文字菜单（「更多编辑」）。 */
export interface InteractionPopupCell {
  readonly item: InteractionActionItem;
  readonly recommended: boolean;
  readonly childrenAsGrid: boolean;
}
/** 可以拖动的控件：按住拖的东西，不是命令。每挪一下，界面交回 drag(id, 这一下挪了多少)。按下没拖就松手不算拖。 */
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
/** 工具仪表盘（toolConfig；右下角那一条，UX 表第 43 件）：这一刻主人那把工具的工具选项。主人 = 进着的快捷工具，没有就是手上的模式工具。
 *  四串照声明里的 pinned 分（绘制工单第 19 刀，2026-12-12）：quick = 快捷按键面板（左上）、faders = 推子组（左栏右边）、bar = 工具仪表盘的条上；
 *  more = 「…」里：不在条上的全部（user 12-02「没上条的选项无脑放」），快捷按键面板、推子组上的也在，所以条上加「…」永远全有。四串都照声明的先后；
 *  「…」里的分节 = 每一格 def.section，怎么摆归界面那一侧。露不露（声明的 shownWhen、when）交互内核挑好了。「…」展没展开、推子组展没展开是界面那一侧的排版记忆。
 *  快捷按键面板上不是工具选项的钮：没有键盘时的 Shift 钮 = display.shiftKey（意思照工具类型的声明）。 */
export interface ToolConfigDisplay {
  /** 主人那把工具的名字。 */
  readonly title: string;
  /** 主人是进着的快捷工具（画空心框）。 */
  readonly shortcut: boolean;
  readonly quick: readonly InteractionField[];
  /** 快捷按键面板上不是工具选项的钮（工具类型声明的 quickActions；绘制工单第 25 刀：画笔 / 橡皮切换）：点了 = act(id)。排在 quick 前面。 */
  readonly actions: readonly InteractionActionItem[];
  /** 推子组的几根：每一格的声明都是数值的选项（声明的守卫）。默认露两根，别的在推子组的「…」里。 */
  readonly faders: readonly InteractionField[];
  readonly bar: readonly InteractionField[];
  readonly more: readonly InteractionField[];
}
/** 改轴钮交回 set 时写的配置组（保留的名字，不是配置里的组；UX 表第 76 件）：set(AXIS_EDIT_GROUP, "editing", true / false) = 进 / 出等着改轴的那一下。 */
export const AXIS_EDIT_GROUP = "axisEdit";
/** 马后炮的参数交回 set 时写的配置组（保留的名字，不是配置里的组）。 */
export const LAST_STEP_EDIT_GROUP = "lastStepEdit";
/** 马后炮的三个交互操作项：展开「…」、折叠、关掉。 */
export const LAST_STEP_EDIT_OPEN = "lastStepEdit.open";
export const LAST_STEP_EDIT_FOLD = "lastStepEdit.fold";
export const LAST_STEP_EDIT_DISMISS = "lastStepEdit.dismiss";
/** 马后炮的一格 = 一个字段，group 写 LAST_STEP_EDIT_GROUP、once = true（transient，空心）：不是用户配置字段，改了 = set(LAST_STEP_EDIT_GROUP, key, 值)。 */
/** 马后炮（lastStepEdit；工具仪表盘上方那一格，UX 表第 43 件）：刚落定的那一步还能改的参数。条上 = pinned 是 bar 的（一个都没标 = 第一个），别的进「…」；
 *  开着 = 「…」展开着（住交互内核：以后打数照它定数字键归谁）。 */
export interface LastStepEditDisplay {
  readonly title: string;
  readonly bar: readonly InteractionField[];
  readonly more: readonly InteractionField[];
  readonly open: boolean;
  /** F9 要打开条上第一格的输入框（UX 表第 44、101 件）：每按一次换一个更大的序号，界面看到比上次大就打开那一格；0 = 这一份没要过。 */
  readonly typing: number;
  /** 这一步做了什么的一句（并掉了几个点……；2026-12-07）；没有 = null。 */
  readonly note: string | null;
}
/** 弹窗的参数交回 set 时写的配置组（保留的名字，不是配置里的组；同 LAST_STEP_EDIT_GROUP）。 */
export const DIALOG_GROUP = "dialog";
/** 弹窗的两个交互操作项：确定、取消（和回车、Esc 同一条路）。 */
export const DIALOG_CONFIRM = "dialog.confirm";
export const DIALOG_CANCEL = "dialog.cancel";
/** 弹窗（绘制工单第 20 刀，2026-12-12）：一条即时命令跑之前先填参数。editor 里面的模态，一次一扇；开着 = 一个开着的手势，文档里已经是照现在这组值做出来的样子。
 *  改一格 = set(那一格的 group = DIALOG_GROUP, key, 值)；确定 = act(confirm.id)；取消 = act(cancel.id)。它开着时按在视口上的那一下被吃掉、别的交互操作项不收（提示行说一句）。 */
export interface DialogDisplay {
  /** 每开一扇换一个数（界面照它知道是新开的一扇）。 */
  readonly n: number;
  readonly title: string;
  readonly sections: readonly InteractionSection[];
  /** 照现在这组值做不成时的一句为什么（这时确定不收）；做得成 = null。 */
  readonly note: string | null;
  /** 要人点头的一句（「画布会变成…要继续吗？」）：画在参数下面，确定那颗钮的字就是答应的话；没有 = null。只有一句、没有参数的窗 = 做之前问 yes / no（绘制工单第 66 刀）。 */
  readonly question: string | null;
  readonly confirm: InteractionActionItem;
  readonly cancel: InteractionActionItem;
}
/** 开着的这一份文档（左上的保存钮和 ☰；上岸表第 132 件）。 */
export interface DocumentDisplay {
  /** 带后缀的文件名。 */
  readonly name: string;
  /** blank = 新建之后一笔没动；dirty = 改过没存；saved = 存着的就是现在的样子。 */
  readonly state: "blank" | "dirty" | "saved";
  /** 保存钮：label = 钮上的话（存在哪、存没存）。 */
  readonly save: InteractionActionItem;
  /** ☰ 里文档的那几项：新建、打开、保存、导出一份副本、改名；修改锁锁着多一项「接着改」，解着多一项「锁上（先不改了）」。 */
  readonly menu: readonly InteractionActionItem[];
  /** ☰ 的页签（user 2026-10-24「汉堡菜单应该tab制度，和weebpaint一样」；2026-12-10 接回新程序）：menu 里每一项的 tab 是其中一页的 id。 */
  readonly menuTabs: readonly { readonly id: string; readonly label: string; readonly icon?: string }[];
  /** 修改锁（上岸表第 134 件）：none = 不归锁管（还没有家）；locked = 锁着，改了不会存回文件；unlocked = 这一次打开解着。 */
  readonly lock: "none" | "locked" | "unlocked";
  /** 门：锁着时常驻的那一颗「接着改」；没锁着 = null。 */
  readonly door: InteractionActionItem | null;
  /** 锁着时人按了存、被拒的次数：界面看到比上次大就让门闪一下，不弹东西。 */
  readonly lockFlash: number;
}
/** 一行的记号。 */
export type ListMark = "selected" | "here" | "hidden" | "band" | "fresh";
/** 清单里的一行。id 界面原样交回。 */
export interface ListRow {
  readonly id: string;
  readonly depth: number;
  readonly label: string;
  /** 没起名：label 是一个短码，界面画成淡色等宽。 */
  readonly unnamed?: true;
  readonly icon?: string;
  /** 小三角：open / closed；没有孩子 = null。点了 = list(…, { kind: "expand" })。 */
  readonly caret: "open" | "closed" | null;
  /** selected = 选着；here = 现在在这一层里面；hidden = 藏着；band = 摊开的一组里的一行（同一深度、左边一条线圈住）；
   *  fresh = 这一步刚出现的（做成组件、炸开、合并进这个之类做完新出来的部件；界面闪一下、滚到看得见；只在出现后的那一份清单里带着，2026-12-07）。 */
  readonly marks: readonly ListMark[];
  /** 这一行是合起来的几份（×N）：n = 几份、open = 摊开着。点那个数 = list(…, { kind: "count" })。不是合起来的 = 没有。 */
  readonly count?: { readonly n: number; readonly open: boolean };
  /** 名字后面的短字（图层的混合模式、不透明度；绘制工单第 91 刀）：text = 几个字，label = 悬停提示说清是什么。只是显示，不是钮。没有 = 不画。 */
  readonly tag?: { readonly text: string; readonly label: string };
  /** 行尾的格子（眼睛）：点了 = list(…, { kind: "cell", cell: 这一格的 id })。 */
  readonly cells: readonly ListCell[];
  /** 这一行能不能在行上改名、能不能拖走。 */
  readonly rename: boolean;
  readonly drag: boolean;
  /** 行尾的状态（大纲窗，2026-12-14）：一个底图 + 几个角标（icon = 图标名；corner = 挂在底图的哪个角），合成一格。点、按住划过几行 = list(…, { kind: "status" })。没有 = 这一行不画这一格。 */
  readonly status?: ListStatus;
  /** 「…」里的几项（有 = 行尾画一颗「…」，每一行都画；2026-12-14 起，之前只在选中的行上）：点了一项 = list(…, { kind: "menu", row, item: 那一项的 id })；
   *  id = LIST_RENAME 的那一项不交回，界面直接在行上开始改名。没有 = 不画「…」。 */
  readonly menu?: readonly InteractionActionItem[];
  /** 抽屉开着：这一行下面展开的几格字段（图层页 = 点着的那个图层的不透明度）。改一格 = set(LIST_GROUP, 那一格的 key, 值)，交给开着的那一页。
   *  开不开归清单（图层页：再点一次点着的那一行）；界面照它画，高度随里面的东西。没有 = 收着。 */
  readonly drawer?: readonly InteractionField[];
}
/** 行尾的状态：底图、画不画淡、角标、悬停提示（说清现在是什么样、点了改什么）。 */
export interface ListStatus { readonly icon: string; readonly dim?: boolean; readonly badges: readonly { readonly icon: string; readonly corner: "top-left" | "top-right" | "bottom-left" | "bottom-right" }[]; readonly label: string }
/** 「…」里的「改名」：界面直接在那一行上开始改名（改完照旧交 rename），不交回 menu。 */
export const LIST_RENAME = "list.rename";
export interface ListCell { readonly id: string; readonly icon: string; readonly label: string; /** 开着的样子（锁着、锁定了选择）；不是开关的格子 = 不写。 */ readonly on?: boolean }
/** 大纲窗标题栏上的一个开关（层级：合不合成一行）：点了 = list(…, { kind: "option", option: id })。 */
export interface ListOption { readonly id: string; readonly icon: string; readonly label: string; readonly on: boolean }

/** 一张清单：标题、展开之后的每一行（照显示的先后）。minDragDepth = 拖的时候落点最浅到第几层（层级：根那一行是第 0 层，别的行不能和它并排 = 1）。 */
export interface ListDisplay {
  readonly title: string;
  readonly rows: readonly ListRow[];
  readonly minDragDepth: number;
  /** 这一页怎么显示的开关（层级：合不合成一行）：界面收在页头右边的「显示 ▾」里（照 Blender 大纲视图的 Filter 弹层）。 */
  readonly options: readonly ListOption[];
  /** 这扇窗现在有哪几页（标题栏上的页签，照先后；这一张是现在那一页）。有的页有条件才出（读不了的数据：这一份里有才出）。 */
  readonly pages: readonly { readonly id: string; readonly title: string }[];
  /** 这一页是做什么的（固定的说明）：界面画成页头上的「?」，点了才展开（2026-12-10 user：「不要放解释占空间。非要的话用小问号的规矩」）；没有 = null。
   *  会随情况变的状态不放这里。 */
  readonly help: string | null;
  /** 页头上的搜索框（照 Blender 大纲视图的页头）：placeholder = 框里的淡字；disabled = 还不能用的原因。没有搜索 = null。 */
  readonly search: { readonly placeholder: string; readonly disabled?: string } | null;
  /** 列表上面的一排命令钮（点了 = list(…, { kind: "command", command: id })；没做的写 disabled）。 */
  readonly commands: readonly InteractionActionItem[];
  /** 没有行时灰框里写的话（占位的页、空的页）；null = 没有行也不画灰框。 */
  readonly empty: string | null;
  /** 页头的「点状态改哪一样」（几选一，图标钮；2026-12-14 tentative）：点了 = list(…, { kind: "statusMode", mode })。只有一样可改的页 = null。 */
  readonly statusModes: { readonly items: readonly { readonly id: string; readonly icon: string; readonly label: string }[]; readonly current: string } | null;
  /** 右键（手指长按）一行 = 界面在那一行上弹它的「…」（同一份 menu，点了一项照旧交 menu），不交 context。没有 = 交 context，弹什么归交互（层级页 = 画布上那一份右键）。 */
  readonly contextMenu?: true;
}
/** 大纲窗一页上的字段（行下面的抽屉里的）写的配置组（保留的名字，不进配置）：交给开着的那一页（InteractionList.set）。 */
export const LIST_GROUP = "list";
/** 清单里一行上的动作（界面交回 list）。row = 那一行的 id。
 *  tap = 点了这一行（clicks = 连着第几下；shift / ctrl = 按着的键）；expand = 点了小三角；count = 点了「×N」；cell = 点了行尾的一格；
 *  rename = 在行上把名字改成了 name；drop = 把这一行拖到了 parent 那一行下面、before 那一行前面（null = 排最后）；context = 右键这一行（手指长按没挪）。
 *  不对着一行的：option = 点了标题栏上的一个开关；page = 点了标题栏上的一个页签；command = 点了列表上面的一颗命令钮。
 *  2026-12-14：status = 点了一行的状态、或者按住从一行的状态划过几行（rows 第一个是按下的那一行；alt = 按着 Alt 单击 = solo）；menu = 点了「…」里的一项；statusMode = 页头换了「点状态改哪一样」。 */
export type ListAction =
  | { readonly kind: "tap"; readonly row: string; readonly clicks: number; readonly shift: boolean; readonly ctrl: boolean }
  | { readonly kind: "expand"; readonly row: string; readonly open: boolean }
  | { readonly kind: "count"; readonly row: string }
  | { readonly kind: "cell"; readonly row: string; readonly cell: string }
  | { readonly kind: "rename"; readonly row: string; readonly name: string }
  | { readonly kind: "drop"; readonly row: string; readonly parent: string; readonly before: string | null; /** 落在 parent 那一行上（不是行间的缝，这时 before = null）。 */ readonly onto?: boolean }
  | { readonly kind: "context"; readonly row: string }
  | { readonly kind: "option"; readonly option: string }
  | { readonly kind: "page"; readonly page: string }
  | { readonly kind: "command"; readonly command: string }
  | { readonly kind: "status"; readonly rows: readonly string[]; readonly alt: boolean }
  | { readonly kind: "menu"; readonly row: string; readonly item: string }
  | { readonly kind: "statusMode"; readonly mode: string };
/** 层级那张清单的名字（display.lists 的键、list 的第一个参数）；开关它的窗 = act(HIERARCHY_WINDOW)。 */
export const HIERARCHY_LIST = "hierarchy";
export const HIERARCHY_WINDOW = "window.hierarchy";
/** ☰ 文件页「导出…」那一项（子菜单：一份副本）；页面这一级的导出项写 into: EXPORT_MENU 挂进去。 */
export const EXPORT_MENU = "doc.exportMenu";
/** 大纲窗（Outliner；2026-12-10 user 定的叫法，之前叫大纲窗）的几页 = 标题栏上的页签（2026-12-10 起；之前是标题的下拉）：所有页同住一扇窗、一次开着一页。
 *  开关这扇窗 = act(HIERARCHY_WINDOW)（开的是上次那一页）；换页 = list(开着的那一张, { kind: "page", page })。
 *  加一页（素材架、图层）= 这里加一行、交互内核的 lists 那张表里加一份。哪几页现在露着看各张的 display().pages。 */
export const RESOURCES_LIST = "resources";
/** 图层页（绘制工单第 33 刀，2026-12-14）：这一层的定义的每张 image 和它的图层；点一行 = 之后的笔画在那一层。 */
export const PAINT_LAYERS_LIST = "paint_layers";
export const LIST_PAGES: readonly { readonly id: string; readonly title: string }[] = [{ id: HIERARCHY_LIST, title: uiText("层级", "Hierarchy") }, { id: PAINT_LAYERS_LIST, title: uiText("图层", "Layers") }, { id: RESOURCES_LIST, title: uiText("资源", "Assets") }];
/** 物件设置窗口（UX 表第 58 件，2026-12-07；讨论 ai-docs/talks/20261207-object-settings-window-survey.md）：一样东西的字段。
 *  往外 = display.object（窗没开 = null）；往回：改一格 = set(OBJECT_GROUP, 那一格的 key, 值)，落成一条命令、是一步；标题的下拉里换一页 = set(OBJECT_GROUP, OBJECT_PAGE_KEY, 那一页的 id)；
 *  点一个钮 = act(那一项的 id)；开关这扇窗 = act(OBJECT_WINDOW)。窗口盯着谁、每一格读哪里写哪里都在交互那一侧（object-window.ts），界面只画、原样交回。
 *  OBJECT_GROUP 是保留的名字，不是配置里的组（同 LAST_STEP_EDIT_GROUP）：物件的字段不是用户配置字段（user 12-01），不进配置。 */
export const OBJECT_GROUP = "object";
export const OBJECT_PAGE_KEY = "page";
export const OBJECT_WINDOW = "window.object";
/** 物件设置窗口的几页（标题的下拉；user 12-07：「只有一个的下拉也是下拉，然后到时候物体也是第一个就下拉」）。加一页 = 这里加一行。 */
export const OBJECT_PAGES: readonly { readonly id: string; readonly title: string }[] = [{ id: "object", title: uiText("物体", "Object") }, { id: "modifiers", title: uiText("修改器", "Modifiers") }, { id: "paint", title: uiText("绘制", "Paint") }];   // 绘制 = image_mapping、uv_policy（绘制工单第 22 刀）
/** 模式下拉里一项的 id 前缀：act(MODE_ITEM + 模式) = 换到那个模式（写工作台 AppState 的 mode；不是命令、不进撤销）。 */
export const MODE_ITEM = "mode:";
/** 顶栏下面那一行路径里一段的 id 前缀：act(LAYER_PATH_ITEM + 第几段) = 退到那一层（写视图；不是命令、不进撤销；2026-12-14）。 */
export const LAYER_PATH_ITEM = "layer_path:";
/** 顶栏的模式下拉（绘制工单第 22 刀）：现在是哪个模式（label、icon），点开的几项（每个模式一项，现在的那一项 state = "on"）。 */
export interface ModeDisplay {
  readonly label: string;
  readonly icon: string;
  readonly items: readonly InteractionActionItem[];
}
/** 物件设置窗口的一格 = 一个字段，group 写 OBJECT_GROUP（声明多一种文字：名字）。 */
/** 物件设置窗口这一刻的样子：开着哪一页；第一行写清盯着的是谁（user 10-28：「选窗要说明选择的是哪个object」）；一节一节的字段。 */
export interface ObjectWindowDisplay {
  readonly page: string;
  readonly who: string;
  readonly icon: string;
  /** 第一行后面的小图标（2026-12-09：盯着的定义带着的修改器，照清单的先后；on = 算着，不是 = 淡的）：点了 = act(id)。没有 = 不写。 */
  readonly badges?: readonly { readonly id: string; readonly label: string; readonly icon: string; readonly on: boolean }[];
  readonly sections: readonly InteractionSection[];
}
/** 视图设置那扇窗（画风工单第 3 刀，2026-12-10）：右上角「视图设置」钮打开，看法 = 工作台的视图（画风、X 光）加上选中色（配置里住本机的一格）。
 *  往外 = display.viewSettings；往回：点一项 = act(那一项的 id)；改一格 = set(那一格的 group, key, 值)——画风那几格写保留的 VIEW_SETTINGS_GROUP（写进视图，不进配置），
 *  选中色是真的用户配置字段（配置组 display）；标题的下拉里换一页 = set(VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGE_KEY, 那一页的 id)；开关这扇窗 = act(VIEW_SETTINGS_WINDOW)。
 *  哪一项做什么、写到哪都在交互那一侧（view-settings.ts），界面只画、原样交回。 */
export const VIEW_SETTINGS_GROUP = "viewSettings";
export const VIEW_SETTINGS_PAGE_KEY = "page";
export const VIEW_SETTINGS_WINDOW = "window.viewSettings";
/** X 光的开关（右上角的钮、Alt+Z 都交这一个）。 */
export const VIEW_XRAY = "view.xray";
/** 视图设置那扇窗的几页（标题的下拉）。加一页 = 这里加一行。 */
export const VIEW_SETTINGS_PAGES: readonly { readonly id: string; readonly title: string }[] = [{ id: "look", title: uiText("画风", "Style") }, { id: "edit-view", title: uiText("编辑视图", "View") }, { id: "units", title: uiText("单位", "Units") }];
/** 一节里的一个选择器（现在只有视图设置的画风；2026-12-10 user「画风应该是下拉而不是占用一大堆panel空间」「或者就不是下拉，而是按了出tabs，然后是一个文本框，如果你换了就会变成自定义」）：
 *  面板上只占一格 = 名字 + 钮面上的字（现在的是哪一份；哪一份都不是 = 「自定义」）；点开 = 一棵带分类、能展开收起的树（2026-12-14 起，界面零件库 0.9.2 的分类下拉；以前是带分页的菜单），
 *  点一项 = act(那一项的 id)。current = 现在选着的那一项的 id（null = 哪一项都不是，钮面写 value）。分类就是有 children 的节点（选不中）。 */
export interface InteractionPickerNode {
  readonly id: string;
  readonly label: string;
  /** 短名：第一级画成页签时页签上写的（不写 = label；屏幕和画风工单第 23 件，2026-12-14）。 */
  readonly short?: string;
  readonly hint?: string;
  /** 灰着、为什么。 */
  readonly disabled?: string;
  readonly children?: readonly InteractionPickerNode[];
}
export interface InteractionPicker {
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  /** 这一格在页面上的记号（界面上 data-field 用；不写 = 不标）。 */
  readonly key?: string;
  readonly tree: readonly InteractionPickerNode[];
  readonly current: string | null;
  /** 选了不关（UI 预制件工单第 7 刀，2026-12-16；user：「点一个，画面就跟着变 要」「但是不是每次都是这样。可以专门配置」）：点一项 = 照常 act，弹层留着；上下键走到哪一项就 act 哪一项。不写 = 选了就关。 */
  readonly stayOpen?: true;
  /** 同一行右端的一颗钮（「都跟它」；2026-12-16）：一直在，用不上时灰着（disabled），选了一项之后不会多出一行、把下面的钮往下推。 */
  readonly reset?: InteractionActionItem;
}
/** 一节：小标题（没有 = null）、一个选择器（没有 = 不写）、几格字段、几个钮、一句小字（没有 = null）。物件设置窗口、视图设置两扇窗用的是这一个类型
 *  （绘制工单第 18 刀，2026-12-12：原来的 ObjectSection、ViewSettingsSection 并成这一个）；一节由谁交 = 交互那一侧的来源（物件设置窗口：object-sections/source.ts；视图设置：view-settings.ts），
 *  界面不知道哪一节是谁的。两扇窗的适配器现在各画各的样子（物件设置窗口 = 一节一个块；视图设置 = 平铺、能折），各自只画自己那一侧的来源现在会交的那几格记号。 */
export interface InteractionSection {
  readonly id: string;
  readonly title: string | null;
  /** 小标题前面的图标。 */
  readonly icon?: string;
  /** 小标题后面的小图标，各带一句提示（修改器的作用域；2026-12-07 修改器工单第 7 刀）。 */
  readonly marks?: readonly { readonly icon: string; readonly hint: string }[];
  /** 选择器。能折的一节（fold）带选择器 = 这一节的预设，画在标题行右边、折着也看得见（2026-12-15 屏幕和画风工单第 74 件）；label 空 = 不写标签。 */
  readonly picker?: InteractionPicker;
  /** 选择器和几格排成一排（2026-12-15 视图设置「模拟屏幕、全屏……放一排」）；不写 = 一格一行。 */
  readonly inline?: true;
  readonly fields: readonly InteractionField[];
  readonly items: readonly InteractionActionItem[];
  readonly note: string | null;
  /** 那一句小字画成提醒的颜色。 */
  readonly warn?: true;
  /** 块（照 Unity 的 Inspector：一节 = 一个块，2026-12-10 user「按照一个json块编辑器的思路做」）标题行上的启用开关（修改器的「开着」）：画成勾选框，改了照常 set(那一格的 group, key, 值)。不写 = 没有。 */
  readonly toggle?: InteractionField;
  /** 块标题行最右边「⋯」里的动作（修改器的应用、拿掉；user 12-10「应用」「拿掉」收进「⋯」）：点了 = act(id)。不写 = 没有「⋯」。 */
  readonly menu?: readonly InteractionActionItem[];
  /** 这一节画成一颗撑满的「标题 ▾」下拉（照 Unity 的 Add Component）：items 是下拉里的几项。 */
  readonly adder?: true;
  /** 能折起来的一节（2026-12-10）：open = 展开着；summary = 折着时标题后面的一句（这一节每格现在的值）。点标题 = act(VIEW_SETTINGS_FOLD + 这一节的 id)。不给 = 折不折不归交互内核记。 */
  readonly fold?: { readonly open: boolean; readonly summary: string };
  /** 折叠组里的一个小话题（只有一行小标题、不单独折；组折着时交互那一侧不交它）。 */
  readonly sub?: true;
}
/** 取色面板（绘制工单第 24 刀，2026-12-12；user 12-12：一扇新的浮窗「对」）：一扇浮窗，里面是界面零件库的色轮，指着一个声明是颜色的字段。
 *  往外 = display.colorPanel（窗没开 = null）：field = 现在指着的那个字段（它这一刻的值就是色轮上的颜色）；没有可以指的 = null（色轮灰着）。
 *  往回：人在色轮上改了颜色 = set(那个字段的 group, key, "#rrggbb")，和在别处改这一格是同一条路；
 *  点了一格颜色的色块 = set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget(那一格的 group, key)) = 取色面板指着这一格、开窗；开关这扇窗 = act(COLOR_WINDOW)。
 *  指着值里的一部分（色带的一个色标的颜色；UI 预制件工单第 3 刀）：colorTarget 多给一段路径；往外 field = 那一格整个、part = 那一部分的路径、名字、颜色。
 *  写回 = set(那个字段的 group, key, 换过这一部分的整个值)，换 = src/controller/field-parts.ts 的 withPart。
 *  那一格里点着的换了 = set(COLOR_PANEL_GROUP, COLOR_PANEL_FOLLOW_KEY, colorTarget(…))：不开窗，本来就指着那一格的才跟过去；路径 null = 一个都没点着。
 *  指着谁、指着的那一格不在了怎么办都在交互那一侧（color-panel.ts）；界面只画、原样交回。COLOR_PANEL_GROUP 是保留的名字，不是配置里的组。 */
export const COLOR_WINDOW = "window.color";
export const COLOR_PANEL_GROUP = "colorPanel";
export const COLOR_PANEL_TARGET_KEY = "target";
export const COLOR_PANEL_FOLLOW_KEY = "follow";
/** 「哪个字段」（和它值里的哪一部分；空 = 整个值，null = 没有点着的）拼成 set 的值；交互内核用 colorTargetOf 拆，别处不拼字。 */
export const colorTarget = (group: string, key: string, path: PartPath | null = []): string => JSON.stringify([group, key, path]);
const isPath = (v: unknown): v is PartPath | null => v === null || (Array.isArray(v) && v.every((x) => typeof x === "string" || (Number.isInteger(x) && (x as number) >= 0)));
/** set 的值拆回「哪个字段」；不是 colorTarget 拼的 = null。 */
export function colorTargetOf(value: unknown): { readonly group: string; readonly key: string; readonly path: PartPath | null } | null {
  if (typeof value !== "string") return null;
  try { const v: unknown = JSON.parse(value); return Array.isArray(v) && v.length === 3 && typeof v[0] === "string" && typeof v[1] === "string" && isPath(v[2]) ? { group: v[0], key: v[1], path: v[2] } : null; } catch { return null; }
}
export interface ColorPanelDisplay {
  /** 现在指着的字段（声明是颜色的，或者值里有一部分是颜色的）；没有可以指的 = null。 */
  readonly field: InteractionField | null;
  /** 指着的是 field 的值里的一部分；指着整个值 = null。value = 那一部分现在的颜色。 */
  readonly part: { readonly path: PartPath; readonly label: string; readonly value: string } | null;
}
/** 视图设置里一节的折 / 开：act(VIEW_SETTINGS_FOLD + 那一节的 id)。 */
export const VIEW_SETTINGS_FOLD = "view.fold:";
/** 视图设置这一栏：右上角第一行的两颗钮（X 光：开着 = state on；视图设置：窗开着 = state on），窗（没开 = null）。 */
export interface ViewSettingsDisplay {
  readonly xray: InteractionActionItem;
  readonly button: InteractionActionItem;
  readonly window: { readonly page: string; readonly sections: readonly InteractionSection[] } | null;
}
/** 界面要显示的状态。每一栏只由三种东西组成（加上摆放要的数）。 */
export interface InteractionDisplay {
  readonly rail: readonly RailGroup[];
  /** 进着的快捷工具（左栏底部那一格；点它 = act(它的 id) = 退出快捷工具）；没有 = null。 */
  readonly shortcutTool: InteractionActionItem | null;
  /** 工具栏上屏幕上的 Shift 钮（2026-12-11）：does = 这一刻按着 Shift 是什么意思（工具声明的）；这一刻 Shift 没有意思 = null（钮不露）。
   *  钮锁住（点一下锁住、再点一下放开）= 屏幕上的修饰键按着，不经交互内核：界面那一头直接交给输入模块（input-devices/on-screen-keys.ts），交互内核收到的是和实体键盘一样的 Shift。 */
  readonly shiftKey: { readonly does: string } | null;
  /** 常驻的钮：撤销、重做。 */
  readonly fixed: readonly InteractionActionItem[];
  readonly popup: InteractionPopup | null;
  /** 跟着选区的小页；没有 = null。 */
  readonly page: InteractionPage | null;
  /** 画布上的光标换成这把工具的那一张（值 = 那把工具的图标名，界面按它查图标库的热点表）；手上的是选择、变换这类带把手的 = null = 箭头。 */
  readonly pointerIcon: string | null;
  /** 手上的是带把手的工具（选择、变换这类）时箭头右下挂的角标 = 那把工具的图标名；选择本身（图标就是箭头）= null。2026-12-10 加（user「变换的鼠标要不要带一个小变换」→「做」）。 */
  readonly pointerBadge: string | null;
  /** 光标打叉（绘制工单第 21 刀，2026-12-12）：手上的工具这一刻前提没满足、整把用不了（工具类型声明的 premise；底座问）。界面在画布的光标上加一个叉。 */
  readonly pointerBlocked: boolean;
  /** 工具护栏（用语规范 H35；绘制工单第 21 刀）：按下、进快捷工具被工具的前提拦住时出的横幅——一句为什么 + 可以有的一颗 consent 钮；所有工具共用这一栏。没有 = null。
   *  不是模态、不吃输入；什么时候收由交互那一侧定（前提满足了、换了工具、起了手势、点了 consent、取消）。 */
  readonly toolGuard: ToolGuardDisplay | null;
  readonly status: InteractionTooltipText;
  /** 提示行上现在这一句是不是「做不了」（2026-12-06 加的；user 12-06「做不了时的提示更明显：现在只在提示行说一句」）：n = 第几次做不了（变大 = 又来了一次，界面闪一下），
   *  text = 那一句（和 status.text 一样时界面把提示行换成警告的样子；提示行换了话 = 这一栏变 null）。不是 = null。 */
  readonly refused: { readonly n: number; readonly text: string } | null;
  /** 所有窗藏着没有（\ 键）。 */
  readonly chrome: "shown" | "hidden";
  /** 右上角的视图方块和拖柄。 */
  readonly viewNavigation: ViewNavigationDisplay;
  /** 工具仪表盘。 */
  readonly toolConfig: ToolConfigDisplay;
  /** 马后炮；没有 = null。 */
  readonly lastStepEdit: LastStepEditDisplay | null;
  /** 弹窗；没开 = null。 */
  readonly dialog: DialogDisplay | null;
  /** 开着的这一份文档。 */
  readonly document: DocumentDisplay;
  /** 这一页上的浮窗各一颗钮（右上角第一行；现在只有参考小窗；2026-12-03 加的）。state = "on" = 开着；点 = act(它的 id)。壳没递这个口 = 空的。 */
  readonly windows: readonly InteractionActionItem[];
  /** 清单（2026-12-06 加的）：一张清单一格，窗没开着 = null（不排行）。现在只有层级（HIERARCHY_LIST）。 */
  readonly lists: { readonly [list: string]: ListDisplay | null };
  /** 物件设置窗口（2026-12-07 加的）；窗没开着 = null。 */
  readonly object: ObjectWindowDisplay | null;
  /** 顶栏的模式下拉（绘制工单第 22 刀）。 */
  readonly mode: ModeDisplay;
  /** 顶栏下面那一行：现在在哪一层的路径（2026-12-14，src/user-space/interaction/layer-path.ts）。从最外面一层到现在这一层一段一项，现在这一层 state = "on"；
   *  点外面的一段 = act(那一项的 id) = 退到那一层。在最外面一层也有（只有一段）；场景读不出 = null（这一行不露）。 */
  readonly layerPath: readonly InteractionActionItem[] | null;
  /** 界面画的浮窗（大纲窗、物件设置窗口）上次摆在哪（2026-12-09 加的）：键 = 那扇窗开关的动作名（HIERARCHY_WINDOW、OBJECT_WINDOW）；没摆过 = 没有这一项（开的时候照默认的位置）。
   *  窗开的时候照它摆、摆完钳进视口；人挪了窗 = set(WINDOW_PLACE_GROUP, windowPlaceKey(那扇窗, "left" / "top"), 数)。 */
  readonly places: { readonly [window: string]: WindowPlaceDisplay };
  /** 右上角的 X 光钮、视图设置钮和视图设置那扇窗（画风工单第 3 刀，2026-12-10 加的）。 */
  readonly viewSettings: ViewSettingsDisplay;
  /** 取色面板（绘制工单第 24 刀，2026-12-12 加的）；窗没开着 = null。 */
  readonly colorPanel: ColorPanelDisplay | null;
}
/** 工具护栏那一栏：n = 第几次被拦（变大 = 又拦了一次，界面可以闪一下）；text = 一句为什么；consent = 那颗钮（点了 = act(它的 id)），没有 = null。 */
export interface ToolGuardDisplay { readonly n: number; readonly text: string; readonly consent: InteractionActionItem | null }
/** 工具护栏上 consent 钮的 id。 */
export const TOOL_GUARD_CONSENT = "toolGuard.consent";
/** 一扇浮窗摆在哪：CSS 像素、视口坐标，窗的左上角。 */
export interface WindowPlaceDisplay { readonly left: number; readonly top: number }
/** 人挪了界面画的浮窗交回 set 时写的组（保留的名字，不是配置里的组；同 OBJECT_GROUP）。键用 windowPlaceKey 拼、交互内核用 windowPlaceOfKey 拆，别处不拼字。 */
export const WINDOW_PLACE_GROUP = "window.place";
/** 「哪扇窗的哪个数」拼成 set 的键。 */
export const windowPlaceKey = (window: string, field: "left" | "top"): string => `${window}#${field}`;
/** set 的键拆回「哪扇窗的哪个数」；不是 windowPlaceKey 拼的 = null。 */
export function windowPlaceOfKey(key: string): { readonly window: string; readonly field: "left" | "top" } | null {
  const i = key.lastIndexOf("#");
  if (i <= 0) return null;
  const field = key.slice(i + 1);
  return field === "left" || field === "top" ? { window: key.slice(0, i), field } : null;
}
export type InteractionDisplayColumn = keyof InteractionDisplay;
export interface InteractionUiCursor {
  /** 第一次 = null（整份都读）；之后 = 上次取过以后变了的栏。 */
  take(): ReadonlySet<InteractionDisplayColumn> | null;
  close(): void;
}
/** 交互内核和界面之间的抽象接口。 */
export interface InteractionUiInterface {
  /** 往外：一份算出来的只读数据。 */
  readonly display: InteractionDisplay;
  /** 往外：开一本账。 */
  cursor(): InteractionUiCursor;
  /** 往回：改一个用户配置字段。写到哪（常驻 / 只管这一下）由交互内核照这一刻的状态定。
   *  changing = 手还没松（拖着、按着方向键；不给 = 定了，UI 预制件工单第 2 刀，2026-12-16）：会进撤销的格，同一格连着的几下「手还没松」加最后一下「定了」= 一步。
   *  交过「手还没松」的，松手时必须再交一次「定了」，值和上一次一样也要交。 */
  set(group: string, key: string, value: OptionValue, changing?: boolean): void;
  /** 往回：点了一个交互操作项。做成没成、说什么，从 display.status 出来。 */
  act(id: string): void;
  /** 往回：拖了一个可以拖动的控件，这一下挪了多少（CSS 像素；右、下为正）。拖了做什么由交互内核定。 */
  drag(id: string, dxPx: number, dyPx: number): void;
  /** 往回：清单里一行上的动作（哪张清单、什么动作）。做成没成、说什么，从 display.status 出来；行变了从 display.lists 出来。 */
  list(list: string, action: ListAction): void;
}
