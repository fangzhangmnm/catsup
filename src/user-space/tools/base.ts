// src/user-space/tools/base.ts —— 工具的底座（大刀第三十八刀，施工单「第三十八刀」）：指针和键进来，命令调用出去。自己不存模型的任何东西。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 手势的一生只走 document 现成的口（第三十二刀写紧过的拖动那条路）：按下 = beginGesture（交回票，记在 g.step）+ 票的 insertMark；每一帧 = rollbackToMark → 工具交的那几条
//   appendCall → publishFrame；抬起 / 回车 = commit；Esc / 指针取消 / 换工具 = cancel（都是票上的口，绘制返工工单第 6 刀）。写被拒（锁着、命令不收）= 取消这一下、提示行说为什么。
// 每一帧先退回记号、再问工具（统筹 11-26 批）。全部工具一个规矩：
//   · 工具在 frame / typed 里读到的，永远是这个手势开头的样子（真身），不是上一帧的预演。
//   · 没在手势里的时候（hover、begin）读到的是现在的样子。
//   · 工具要是真需要预演之后的样子，自己照交出去的调用算，不向底座要；碰到这种情况先报统筹。
// 指针进来的已经是输入抽象层（src/user-space/input-abstraction，UX 表第 2 件，2026-11-30）分好的：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 移出 / 取消。
//   底座不量容差、不读压力：分清了是点（at.motion = "tap"）还是拖（"drag"）才起手势，起手的位置是按下那一点；笔在哪把工具里要重按、不报压感的笔怎么兜都在那边。
//   「按下」只给键盘起手的手势用（按下那一刻落定，这一下后面的点 / 拖不再起新手势）。
// 锁：X / Y / Z = 沿那根轴，同一个键再按 = 取消，Shift + 键 = 锁面（src/controller/axis-constraint.ts，原样）；方向 = 现在这一层的坐标架。
// 对外的状态是一份算出来的数据（state），下游开账（cursor）在同步点取「哪几栏变了」，自己去读 state；不向底座要别的东西。
// 两步的手势（大刀第四十刀，统筹 11-26 批；规矩写在 tool.ts 文件头）：抬起时先退回记号问工具的 lift，交 true = 还没完、phase 记 "wait"；
//   等的时候没按着的移动照递 frame，再按下先退回记号递 press 再递 frame，移出画布不落定。不写 lift 的工具走老路，一步不变。
//   进等着的那一刻清掉打的字（统筹 11-26 定）：每一步各打各的数，上一步没用上的数不留到下一步当别的量用。
// 落定后的提示（第四十一刀）：每一帧记下各条命令交回的东西；落定成了（commitGesture 交 "committed"）再问工具的 settled，它交回的那句话进提示行。
// 起手要有格，续手只要位置（2026-12-17，Claude Opus 5.5；屏外的输入，ai-docs/20261216-render-correctness-and-precision.md 第六节；user 12-17 倾向，tentative）：
//   指针的位置定义在整个平面上，屏外（壳、黑边）照样有坐标，格只在屏里面。靠指着某处开始的事要有格，只在这里判（hasCell，三处）：
//   · 没有手势开着：屏外的按下 / 点 / 拖不起手、不归默认选择行为、不出工具护栏（begin）；悬停 = 收掉预选和标记（hoverAt）；右键不弹菜单（context；进着的 ④ 快捷工具照样退出：退出不靠指着）。屏里的空处照旧。
//   · 手势开着：位置在哪都收（键盘起手的在屏外按下 = 落定，右键 = 问 secondary，拖出屏照常挪）。键盘起手（enterShortcutTool）、视角、滚轮不问格。
//   想翻成「屏外 = 空处」（屏外能拉框、点一下取消选择）= 让 hasCell 一律交 true。
// 键盘起手（第四十一刀；2026-12-02 起 = 基于选区的快捷工具 ③）：enterShortcutTool(工具类型, 光标最后的位置) → 问它快捷工具的变体的 start，手势直接进「等着」（同两步手势的第二步，不另加阶段）：
//   不按着的移动照递 frame；按下 = 在按下那一点落定（不等抬起）；Esc、右键（没有 secondary）、指针取消 = 取消。
// 模式工具和快捷工具（UX 表第 1 件 2026-11-30、第 40 件 2026-12-02；词和结构 user 定，见 tool.ts ToolClass）：
//   · state.tool = 模式工具（左栏上拿的，常驻），只有 setTool 写它。
//   · state.shortcutTool = 这一刻进着的快捷工具（至多一把；没有 = null）。手势落定或取消、Esc、右键、点左栏任何一格 = 退出快捷工具，state.tool 一直没动过。
//   · 这一刻用哪个工具类型的选项、拾取范围、提示、落定后的提示和马后炮 = 有手势问手势的那个，没有手势、进着快捷工具问快捷工具，都没有问模式工具（using）。
//     进着快捷工具时不出手柄。
//   · 怎么进照快捷工具的变体明写的 kind（tool.ts ShortcutToolKind），底座不推：
//     ③ "selection-based"：先查这一层有没有选区，没有 = 进不去、提示行说一句；有 = 问变体的 start，手势直接进「等着」（上面「键盘起手」那一段）。
//     ④ "direct-command"：进来不起手；悬停问同一个工具类型的模式工具的变体的 hover，下一下按下只问它的 begin（不归默认选择行为），
//        和左栏拿着它一模一样；那一下它不认 = 接着等、提示行照它说的。
//   · ④ 的工具类型就是手上的模式工具 = 什么都不变。手势里进不了快捷工具；等着 ④ 时又进一把 = 换成新的那把。
//   · 两种进法（UX 表第 41 件，2026-12-02，Claude Opus 5.5；user 11-30「快捷工具的两种范式由起手那一下的设备定 对的」「如果系统判断你不是用鼠标和快捷键进的，快捷工具加一个助残gizmos」）：
//     进的那一刻问立场表 shortcutEntryOf(起手那一下的设备)。键盘、鼠标 = 「在光标处马上起手」，照上面走。笔、手指 = 「出把手」，只改 ③：
//     进来不起手，出这把工具那一家把手（助残 gizmo；ShortcutToolVariant.handles，不写用模式工具的变体挂的那一家），不看手柄开没开；等下一下按下——
//     拖把手 = 照 start 起手、ctx.grip 带着那根轴 / 那个面，松手落定、退出；点把手 = 什么都不做、接着等（2026-12-11 起不换朝向）；点 / 拖在把手以外 = 退出快捷工具（不往下当选）。
//     这把工具没有把手（插入、倒角）= 下一下拖 = 在按下那一点照 start 起手，松手落定；点 = 退出。④ 两种进法一样（本来就等下一下按下）。
// 全局规则（UX 表第 3 件，2026-11-30，Claude Opus 5.5；手势基座图第三节，user 11-30「尽量有一个比较统一的规则而不是每个工具各自而政」）：各把工具不写自己的落定、取消。
//   · 拖的手势：松手 / 抬笔落定；Esc 取消。多步手势（lift 交 true）：回车完成（空格不是确认）；Esc 取消；
//     再点一下最后那个点（等着的时候点在上一下按下那一点的点按容差以内）= 完成，不再问工具的 press（user 11-30「再点一下最后那个点，就完成 可以」）；
//     笔抬起 = 全部落定：笔的抬起不管工具的 lift 交什么都落定（笔的设计稿：抬笔是 commit all）。
//     笔按住当中又重按了一下（输入抽象层的「重按」，2026-12-02 user「数位笔模式时，抬起commit，重按也可以是commit，如果是最后一步的话」）：问工具的 more，
//     没有下一步 = 在重按那一点落定，这一笔余下的拖、抬笔不再起新手势；还有下一步（刀的下一个刀点、拉出的第二步）= 不管。
//   · 对齐和工具选项按什么时候改分（user 11-30「可以」）：手势外改 = 实心，写工作台、常驻；手势中改 = 空心，只记在这一个手势上（state.once），手势落定或取消就复原。
//     改的口只有 setOption / setSnap，「这一下算哪一种」只在这里判；不收成空心 = 交回 false，常驻的值由交互内核写配置（UX 表第 35 件）；手势中按住 Ctrl = 这一下吸附反过来，松开复原（键鼠快捷那一行）。G G（这一次沿边滑）走 setOption。
// 上下文只在这里造（ctxOf；「现在在哪一层」第二刀，2026-12-14）：ToolCtx 的 scene、layer 永远有值。编辑器场景读不出来 = 不造：每个入口（指针、进快捷工具、键、确定、
//   右键、键表的项、手势里的键和滚轮、改选项、改轴、给上一步打数）开头问一次 noScene，造不出来 = 手势开着就取消、这一下什么都不做、提示行说 NO_SCENE 那一句；
//   把手、小页那一栏同理不出。场景读得出来而现在这一层走不通 = 抛：「现在在哪一层」只有 src/user-space/interaction/active-path.ts 一处读法，它保证走得通，抛出来说明有人绕过了它。
// 工具的前提（绘制工单第 21 刀，2026-12-12；设计 = ai-docs/20261209-paint-workorder.md 第四节「第 21 刀」）：这一刻整把工具能不能用，只在这里问（premiseOf）。
//   · 两条，先后 = 底座自带的一条（基于选区的快捷工具 ③ 在这一层没有选区 = 进不去）→ 工具类型自己声明的 ToolClass.premise。
//   · 没按下时问手上的那一把（进着 ④ 快捷工具 = 那一把）：不能用 = state.blocked（界面把光标打叉），悬停不问工具的 hover、提示行说为什么。
//   · 按下时（begin）、进快捷工具时（enterShortcutTool）问：不能用 = 不起手 / 进不去，交出工具护栏的内容 state.guard（一句为什么 + 可以有的一颗 consent 钮；n 每交一次加一）。
//   · 工具护栏什么时候收（只在这里定）：那把工具的前提满足了、换了模式工具、起了手势、进了快捷工具、点了 consent（交互内核叫 dismissGuard）、「取消」音位。
//     它不是模态：不拦别的工具、视角、菜单；右键照常弹。
//   · 什么时候重问：文档的账、现在在哪一层、工具选项、底座自己的变动（和手柄那一栏同一个时机 pullHandles），加上每一下悬停。前提只许读这几样。
// 提示行（UX 表第 6 件，2026-11-30）：state.keys = 「按什么做什么」那一排，照这一刻的工具、光标下是什么（工具亮了预选照预选，不然照拾取）、手势的阶段、设备拼（key-hints.ts）；
//   锁轴、Ctrl 反吸附那两格只在这一下工具真读过锁、问过吸不吸时写（ctx.lock / ctx.snaps 记下来）。state.snap.on = 这一下吸到 / 拾到的图元（拾取高亮）。
// 手势里的右键（第四十一刀）：secondary(at) → 退回记号问工具的 secondary，交回调用 = 照它落定，没有 / null = 取消。右键这个音位只有一个口（交互内核的 rightClick），
//   手势里叫 secondary、手势外叫 context，由交互内核分（输入模块施工单第 16 刀，2026-12-11；以前手势里的右键是 pointer 的一种 kind）。
// 配置：ToolCtx.config.options = 这把工具那一行现在的值。值住工作台的配置（每把工具一个配置组、共用的各一组；UX 表第 35 件）：装配的那一处递 deps.options 进来（照 toolRow 拼）；
//   不递 = 配置表里的默认值（小刀「改工具选项的那一条界面」，edited 2026-11-26 by Claude Opus 5.5）。底座只在要用时问一次，不存。
// 操纵手柄（大刀第四十二刀，规矩 = 施工单第四十一刀「一、操纵手柄」，接口统筹 11-26 定；handles.ts）：工具写了 handles = 挂哪一家。底座管
//   什么时候出、朝哪、按在哪个把手上、这一帧画什么；朝向、变换中心住每把工具自己那一行（2026-12-03 起各记各的；读 = deps.options(工具)，写 = deps.setHandleSetting：画布上的点不经交互内核，这是底座唯一写配置的地方），不进工件。
//   · 有选区就挂着，不靠点一下打开（2026-12-02，UX 表第 45 件；user「和变换对齐，这样更干净，就是有选区的时候弹，鼠标点只是普通的选区操作罢了」）：
//     手上的模式工具写了 handles、这一层有选区 = 出；没有开关。点在把手上 = 取消这一下、什么都不做（2026-12-11 起不换朝向）；拖把手 = ctx.grip 带着那根轴 / 那个面。
//     把手以外的点、拖照这把工具和选区的关系走（pressGoesTo）。点和拖是输入抽象层分好的（at.motion）。键盘起手的手势里不出。
// 默认选择行为和每把工具与选区的关系（UX 表第 38 件，2026-12-02，Claude Fable 5.2；user 11-30「【选择和Gizmos模式工具】下，工具不认的，归默认选择行为：yes」
//   「2a 锁定选区指令式 2b立即选择指令式」「2c 无需选区的直接指令式，比如刀，这里你不能操作选区」）：一下按下归谁只在这里判（pressGoesTo），照模式工具的变体明写的种类（ModeToolVariant.kind）；
//   各把工具里没有选的代码，默认选择行为只有 default-selection.ts 一份。提示行上默认选择行为的那几格也由这里照同一张表拼（keysTable）。
//   · state.handles 是算出来的数据：底座开一本文档的账，页面来取账（cursor().take）或者读 state 时，先看文档的账和 handles 那组选项变没变，
//     有变才重算（撤销、重做、马后炮改值、工作台在外面改都这样接住）；写的时候什么都不做。拖着的时候轴是按下那一刻的、原点跟着预演走。
import { uiText } from "../../controller/ui-language.ts";
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { UnfinishedParticipantError, type CommandComment } from "../../document-model/undo/index.ts";
import type { ApiCall, ApiGesture } from "../../systems/api/index.ts";
import type { Occurrences } from "../../document-model/expansion/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import { assetAtPath, readEditorScene, selectedElements } from "../../../lib/editor-scene/index.ts";
import { selectionAt } from "../../systems/select/index.ts";
import type { FaceRange } from "./face-region.ts";
import { followEditLayer } from "./follow-edit-layer.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { gestureLayerMatrix } from "../../systems/to-stored/index.ts";   // 起手在算出来的那一行上（镜出来的那一半）：这一下手势用哪个「这一层摆在世界里的矩阵」（修改器工单第 4 刀）
import { onScreen, pickAt, pickArea, type ExtraSnapTargets, type PickHit } from "../../systems/pick/index.ts";
import { freeformSnap } from "../../systems/snap/freeform.ts";
import type { SnapCache } from "../../systems/snap/cache.ts";
import { axisBegin, axisConstraint, axisPress, type AxisKey, type AxisState } from "../../controller/axis-constraint.ts";
import { HIT_PX, MESH_VERT_HIT_PX, PICK_SHARES, SNAP_PX, tapRule } from "../../controller/feel.ts";
import { atan2, cos, hypot, sin } from "../../utilities/exact-math/index.ts";
import { add3, cross3, dot3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import type { Classified } from "../input-abstraction/index.ts";
import { deviceOf, selectsFirst, shortcutEntryOf, snapsNow } from "../../controller/stance.ts";
import { defaultSelectionKeys, defaultSelectionGesture } from "./default-selection.ts";
import { openSelectionOrigin } from "./selection-origin.ts";
import { pickKindsOf } from "../../controller/tool-options.ts";
import { defaultRow, optionGroup, type OptionValue } from "../../controller/tool-options.ts";
import { TAP_ACTS, type CustomFrame, type Grip, type HandleFamily, type HandleFrame, type Orient, type Pivot, type ToolHandles, gripAt, handlesSay } from "./handles.ts";
import { axisNameOf, type ContextPopup, type ContextBand, type LastStepEdit, type Guide, type KeyHint, type PointerSample, type RawPointerSample, type SnapMark, type ModeToolVariant, type ToolClass, type ToolPage, type ToolPremise, type SelectionWindowItem, type ToolCtx, type ToolGesture, type ToolKeys, type Under } from "./tool.ts";
import type { ElementRef } from "../../derived-data/snap-target/index.ts";
import { DEFAULT_PHONOLOGY, type Device, type EntryDevice, type Phonology } from "../input-abstraction/index.ts";
import { composeKeys } from "./key-hints.ts";
import { layoutContextMenu } from "./context-menu.ts";
import { paintFollowedText } from "./paint-followed.ts";

/** 输入抽象层分好的一下（kind 见 input-abstraction/press.ts InputKind）。右键不在这里：手势里 = secondary()，手势外 = context()（输入模块施工单第 16 刀）。 */
export type PointerInput = Classified<RawPointerSample> & Pick<PointerSample, "windowColor">;
/** 按着 Shift 按下归默认选择行为时 Shift 的意思（default-selection.ts：Shift 点 = 加选 / 换 Active，Shift 拖 = 框选加上）。 */
const SHIFT_ADDS = uiText("加选", "Add");
export interface KeyInput { readonly kind: "down" | "up"; readonly key: string; readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean } }
export interface ToolState {
  readonly tool: string;
  /** keyed = 键盘起手的（「在光标处马上起手」：鼠标一挪就是量）；usesLock = 这一下工具读过锁轴（披露用：工具仪表盘上要不要有锁轴那一格）。 */
  readonly gesture: null | { readonly tool: string; readonly phase: string; readonly keyed: boolean; readonly usesLock: boolean; /** 这是重新打开的上一步（给上一步打数，UX 表第 103 件）。 */ readonly again?: true };
  readonly locks: { readonly axis: "x" | "y" | "z" | null; readonly plane: "xy" | "yz" | "xz" | null };
  readonly typing: string | null;
  readonly hint: string;
  /** 吸附 / 拾取的标记；on = 这一下吸到 / 拾到的是这一层的哪个点、边、面（拾取高亮，UX 表第 6 件）。 */
  readonly snap: null | { readonly at: Pt3; readonly kind: string; readonly on: ElementRef | null };
  /** 提示行上「按什么做什么」那一排（UX 表第 6 件；怎么拼在 key-hints.ts）。 */
  readonly keys: readonly KeyHint[];
  readonly guides: readonly { readonly a: Pt3; readonly b: Pt3; readonly axis: "x" | "y" | "z" | null }[];
  /** 马后炮（lastStepEdit，UX 表第 43 件）：刚落定的那一步（文档的 HistoryStepId）+ 工具交回的那一份；n 每交一次加一。底座只交出去，不改参数、不判断什么时候收：
   *  这些归马后炮模块（src/user-space/interaction/last-step-edit.ts），交互内核转交。起新手势、换工具、进快捷工具 = null（人做了别的事）。 */
  readonly lastStepEdit: null | { readonly n: number; readonly step: number; readonly edit: LastStepEdit };
  /** 操纵手柄这一刻（和相机无关的那一半；页面用 handles.ts handleDraw 按相机算像素尺寸再画）：手上的工具没手柄 / 没开 / 没选区 = null。 */
  readonly handles: HandleFrame | null;
  /** 小页：没有手势 = 手上的模式工具交的跟着选区的小页（进着快捷工具时没有）；多步手势等下一下的时候 = 手势交的（刀的「完成」）。和手柄那一栏同一个时机算。 */
  readonly page: ToolPage | null;
  /** 框选 / 套索这一刻在屏幕上的那一圈（画布本地 CSS 像素）；没有 = null（页面画虚线）。 */
  readonly area: readonly { readonly x: number; readonly y: number }[] | null;
  /** 预选：没按下时光标下、按下去会作用在谁（工具的 hover 交的）；没有 = null。 */
  readonly preselect: (PickHit & { readonly does?: "remove" }) | null;
  /** 右键弹出的东西（底座的 context 问工具交的；n 每交一次加一，壳看 n 变了才开）。x, y = 画布本地 CSS 像素。起新手势 / 换工具 = null。 */
  readonly selectionWindow: null | { readonly n: number; readonly x: number; readonly y: number; readonly where: ContextPopup["where"]; readonly on: ContextPopup["on"]; readonly bands: readonly ContextBand[] };
  /** 空心（UX 表第 3 件）：手势中改的、只管这一下的值；手势落定或取消 = null。snap = 这一下吸不吸（null = 照右上角锁钮）；options = 手势那把工具这一下改过的选项。 */
  readonly once: null | { readonly snap: boolean | null; readonly options: Readonly<Record<string, OptionValue>> };
  /** 进着的快捷工具（工具类型的 id；UX 表第 40 件）：从进到退出；没有 = null。③ 一进就有手势；④ 等下一下按下时没有手势。 */
  readonly shortcutTool: string | null;
  /** 改过的轴（UX 表第 76 件）：orient / pivot = 朝向、变换中心改过没有（仪表盘那两格照它显示「自定义」）；没改过 = null。 */
  readonly customFrame: null | { readonly orient: boolean; readonly pivot: boolean };
  /** 正等着改轴的那一下（点了改轴钮、Ctrl + .）。 */
  readonly axisEdit: boolean;
  /** 手上的工具（进着 ④ 快捷工具 = 那一把）这一刻前提没满足、整把用不了（界面把光标打叉）；手势里 = false。绘制工单第 21 刀。 */
  readonly blocked: boolean;
  /** 工具护栏的内容（绘制工单第 21 刀）：按下、进快捷工具被前提拦住的那一下交的；n 每交一次加一；tool = 哪把工具的前提。收的时机见文件头。没有 = null。 */
  readonly guard: null | { readonly n: number; readonly tool: string; readonly why: string; readonly consent: ToolPremise["consent"] | null };
}
/** 画面上的标记那五栏（UX 表第 37 件）：去处是画面，不是界面零件。读它的只有交互外围的翻译（src/user-space/interaction/periphery/marks.ts），从 base.marks 读。 */
export type ToolMarks = Pick<ToolState, "snap" | "guides" | "handles" | "area" | "preselect">;
/** 画面上的标记是哪几栏（取账的人照它分：这几栏变了 = 画面要重画）。 */
export const MARK_FIELDS: readonly (keyof ToolMarks)[] = ["snap", "guides", "handles", "area", "preselect"];
/** 给界面那一侧的：底座的状态去掉画面上的标记那五栏。 */
export type ToolUiState = Omit<ToolState, keyof ToolMarks>;
export type ToolField = keyof ToolState;
export interface ToolCursor { take(): ReadonlySet<ToolField> | null; close(): void }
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
  context(at: PointerSample, pick?: { readonly hit: PickHit | null }): void;
  /** 键表认出的动作里归引擎的那几个（自由建模的 M 合并、J 连线；2026-12-02）：问装配时递的 keyItems，交回那几项（项里的调用点的那一刻才算）。
   *  手势里、没递、引擎不认 = null。at = 光标（不在画布上 = null：层次编辑的键 G、Ctrl+G、Ctrl+Shift+G 不要光标，2026-12-06）。 */
  keyItems(at: PointerSample | null, action: string): readonly SelectionWindowItem[] | null;
  /** 手势里先问这一下的工具认不认这个键（ToolGesture.key；页面在查键表之前问）：认了 = true，已经补过一帧。没有手势、打数打到一半、工具不认 = false。 */
  gestureKey(e: KeyInput): boolean;
  /** 手势里滚了一下滚轮（ToolGesture.wheel；交互内核在拿去缩放之前问）：工具认了 = true（凑够了格就补过一帧）。没有手势、工具不认 = false。 */
  gestureWheel(notches: number, mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }): boolean;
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

const FIELDS: readonly ToolField[] = ["tool", "gesture", "locks", "typing", "hint", "snap", "keys", "guides", "lastStepEdit", "handles", "page", "area", "preselect", "selectionWindow", "once", "shortcutTool", "customFrame", "axisEdit", "blocked", "guard"];
const PLANE_OF = { x: "yz", y: "xz", z: "xy" } as const;
/** 编辑器场景读不出来时提示行的那一句（全仓只有底座说；以前 default-selection.ts 各说各的）。 */
export const NO_SCENE = "这里没有能读的编辑器场景";
/** 这一家的手柄开不开看 show：变换那一家有选区就挂着（见文件头）。 */
const TYPED = /^[0-9.,+\-*/x×°'"a-zA-Zµ]$/;

/** 有手柄的工具按下的这一下：是点不是拖、按下那一刻的轴。 */
interface TapRec { readonly fam: HandleFamily; /** 点一下这个把手是这把工具的事（圆圈加号；复制把手的中心 = 原地复制一份）。 */ readonly acts: boolean; readonly tapped: boolean; readonly axes: HandleFrame["axes"] | null }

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
  runGesture(commands: readonly ApiCall[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
  readonly writeLocked: boolean;   // 第六十刀：照办那一小段锁着时不问
  /** 行号反查的放法（文档现成的两个口 + 订阅；上岸表第 95 件）：底座自己不碰，只递给 followEditLayer（只给当前编辑到的这一层留着）。 */
  thingsWithRowReferrers(): Guid[];
  releaseRowReferrers(guid: Guid): void;
  onChanges(fn: (c: { readonly why: string }) => void): () => void;
  /** 手柄那一栏听账用（大刀第四十二刀）：文档现成的账，要 json + tables。 */
  subscribeChanges(want: { json: true; tables: true }): { take(): unknown; close(): void };
}
export function openToolBase(deps: { readonly doc: ToolDoc; /** 现在的相机和视口（ctx.lastPointer 配现在的视角用）。不递 = 照那一下自己带的。 */ readonly viewNow?: () => Pick<PointerSample, "pf" | "vp">; /** 从一张面出发的一片面（组装的那一处把引擎的走法和算过之后的边的标记接起来；绘制工单第 65 刀）。不递 = 说不出。 */ readonly faceRegion?: (asset: Guid, face: number, range: FaceRange) => readonly number[] | null; readonly scene: Guid; /** 现在在哪一层（工作台的视图）：读和写。 */ readonly layerPath: () => readonly string[]; readonly setLayerPath: (path: readonly string[]) => void; readonly snap: SnapCache; readonly tools: readonly ToolClass[]; readonly options?: (tool: string) => Readonly<Record<string, OptionValue>>; /** 写配置（只有画布上点手柄改手柄的开关和朝向用：指针不经交互内核，直接进底座）；不递 = 写不了（手柄出不来、换不了朝向）。 */ readonly setHandleSetting?: (group: string, key: string, value: OptionValue) => void; /** 右上角吸附锁钮开没开（配置 snap.lock；笔 / 手指的吸附的底跟它走，规矩在 controller/stance.ts snapsNow）。 */ readonly snapLock: () => boolean; /** X 光开没开（工作台的视图；2026-12-10 画风工单第 3 刀之后）：开着 = 拾取不判遮挡（点选、预选、框选都带上；X 光下拾什么是拾取系统的规矩）。不递 = 关着。 */ readonly xray?: () => boolean; /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。 */ readonly softEdgesVisible?: (path: readonly string[]) => boolean; /** 拾取拾不拾正在编辑的这一层自己的点、边、面（模式表 MODE_FACES.picksOwnElements；绘制 = 不拾，选择只做层级导航）。不递 = 拾。下面的部件照旧都拾得到。 */ readonly ownElements?: () => boolean; /** 工具没写 context 时右键弹什么（组装的那一处递默认选择行为的那一份）。 */ readonly context?: ModeToolVariant["context"]; /** 键表认出的动作里归引擎的那几个交什么项（组装的那一处递各家引擎的那一份 + 层次编辑的键）。 */ readonly keyItems?: (ctx: ToolCtx, at: PointerSample | null, action: string) => readonly SelectionWindowItem[] | null; /** 一个定义的镜像面（它自己坐标架的坐标面；2026-12-09）：吸附多一个目标「在镜像面上」。组装的那一处递修改器系统的那一份；不递 = 没有。 */ readonly snapPlanes?: (asset: Guid) => readonly { readonly axis: 0 | 1 | 2 }[]; /** paint target（工作台的视图；绘制工单第 25 刀）。不递 = "color"。 */ readonly paintTarget?: () => string; /** 这一层的定义里画笔落在哪个图层（点着的图层的 id；绘制工单第 33 刀）。不递 / null = 最上面的那一个。 */ readonly paintLayer?: (asset: Guid) => number | null; /** 最后那一份表面上的落点（组装的那一处递 derived query；底座不碰派生数据）。不递 = 永远没打中。 */ readonly surfaceHit?: ToolCtx["surfaceHit"]; /** 写一把工具的一个工具选项（手势落定之后交的 ToolGesture.options：吸管）。不递 = 写不了。 */ readonly setOption?: (tool: string, key: string, value: OptionValue) => void; }): ToolBase {
  const { doc, scene, snap } = deps;
  const optionsOf = deps.options ?? defaultRow;
  const tools = new Map<string, ToolClass>();
  for (const t of deps.tools) {
    if (tools.has(t.id)) throw new Error(`openToolBase: two tool classes are called ${t.id}`);
    if (!t.mode && !t.shortcut) throw new Error(`openToolBase: tool class ${t.id} has no variant`);
    if (t.shortcut?.kind === "direct-command" && !t.mode) throw new Error(`openToolBase: tool class ${t.id} has a direct-command shortcut variant but no mode variant`);
    tools.set(t.id, t);
  }
  /** 这个工具类型的模式工具的变体（state.tool、④ 的快捷工具都保证有）。 */
  const modeOf = (id: string): ModeToolVariant => { const m = tools.get(id)?.mode; if (!m) throw new Error(`ToolBase: tool class ${id} has no mode variant`); return m; };
  const firstMode = deps.tools.find((t) => t.mode);
  if (!firstMode) throw new Error("openToolBase: no tool class has a mode variant");
  if (!tools.size) throw new Error("openToolBase: tools is a non-empty list");
  let st: ToolState = { tool: firstMode.id, gesture: null, locks: { axis: null, plane: null }, typing: null, hint: "", snap: null, keys: [], guides: [], lastStepEdit: null, handles: null, page: null, area: null, preselect: null, selectionWindow: null, once: null, shortcutTool: null, customFrame: null, axisEdit: false, blocked: false, guard: null };
  let windowN = 0, guardN = 0;
  /** 「出把手」进的 ③（UX 表第 41 件）：从进到退出（手势里也留着，手柄照它出）；how = 起法。「在光标处马上起手」 / 没进着 = null。 */
  let assist: { readonly how: string | undefined } | null = null;
  /** 助残 gizmo 挂哪一家：快捷工具的变体写的，不写用模式工具的变体的；都没有 = undefined。 */
  const assistHandlesOf = (id: string): ToolHandles | undefined => { const t = tools.get(id); return t?.shortcut?.kind === "selection-based" ? t.shortcut.handles ?? t.mode?.handles : undefined; };
  const cursors = new Set<{ changed: Set<ToolField> | null }>();
  let open = true;
  const layerPath = deps.layerPath;
  const follow = followEditLayer(doc, scene, layerPath);   // 行号反查只给「当前编辑到哪一层」留着：落定 / 撤销 / 重做之后对齐，和手势无关
  // 这一下手势的（手势完了全丢：不留跨两次手势的东西）
  type LiveGesture = { /** 重新打开的上一步（给上一步打数）：原来那一步的号。光标冻在落定那一刻；按下 = 确定。 */ again?: number; /** 重新打开时带回来的那串字还没动过：打的第一个字顶替它（像全选着）。 */ fresh?: boolean; /** 重新打开之后动过没有（打数、换轴、改选项……重跑过一帧）：没动过就确定 = 当取消办。 */ changed?: boolean; /** 开着的这一步的票。 */ step: ApiGesture; gesture: ToolGesture; tool: string; mark: number; last: PointerSample; /** lift 交了 true、还没再按下。 */ waiting: boolean; /** 最近一次交出去的那串调用说的话（每条叫完读 doc.lastComments()，照先后攒起来；落定时给 settled；第四十九刀）。 */ comments: CommandComment[]; /** 这一下按在哪个手柄把手上。 */ grip: Grip | null; /** 有手柄的工具按下的这一下（点还是拖、按在哪）；键盘起手的 = null。 */ tap: TapRec | null; /** 键盘起手的：等着的时候按下 = 落定。 */ keyed: boolean; /** 这一下归了默认选择行为（底座判的）：点一下照它落定，不按手柄那一套解释（不出手柄）。 */ bySelection: boolean; /** 上一下按下的那一点（再点一下它 = 完成）。 */ pressAt: PointerSample; /** 起手那一刻的三根轴（X / Y / Z 键锁的就是它们）。 */ axes: Readonly<Record<"x" | "y" | "z", Pt3>>; /** 改轴的那一拖：开手势前的改过的轴（Esc = 退回它）。不是改轴 = undefined。 */ axisBefore?: { readonly frame: CustomFrame | null }; /** 起手那一下点中的那一次出现的位移换算（拾取交的 PickHit.motion）：有 = 这一下手势里 ctx.activeMatrix() 交乘过它的那一个（src/systems/to-stored）。点中的是存着的那一行、键盘起手、按在把手上 = null。 */ motion: Float64Array | null };
  let g = null as LiveGesture | null;
  /** 正在问工具 begin 的那一下的位移换算（手势还没开，g 还没有）；开了手势就记在 g.motion 上。 */
  let startMotion: Float64Array | null = null;
  /** 最近一次点选（点一下归默认选择行为）点中的是这一层自己的算出来的那一行（2026-12-09，修改器收尾，试行）：它的位移换算和点完之后的选区。
   *  有、选区还是那时候的 = 把手出在那一半上，从把手起的手势也带这个换算（写了 movedRows 的工具）；选区变了（框选、撤销、换层……）= 不作数，回到存着的那一半。视图态：不进文件、不进撤销、不写选区。 */
  let picked: { motion: Float64Array; sig: string | null } | null = null;
  /** 现在算把手（画把手、悬停、按下时找按在哪个把手上、改轴）：activeMatrix 照 picked 的换算；值 = 问的是这把工具的哪个变体（各自明写 movedRows）。 */
  let askingHandles: "mode" | "shortcut" | null = null;
  /** 这一刻照 picked 的换算算把手：画出来的、悬停亮的、按得中的、改轴对着的是同一副（2026-12-09：只有画和按下两处照了，悬停、改轴、助残 gizmo 照的是存着的那一半）。 */
  const withPicked = <T,>(via: "mode" | "shortcut", f: () => T): T => { askingHandles = via; try { return f(); } finally { askingHandles = null; } };
  /** 最近一次点选点中的那一半的换算，这把工具的这个变体收不收：模式工具看 mode.movedRows，快捷工具（G / R / S / E……键盘起手、助残 gizmo）看 shortcut.movedRows。
   *  2026-12-09 以前只看 mode：G / R / S 没有模式工具的变体，键盘起手永远照存着的那一半，把手却出在点中的那一半——点在镜出来的那一半上再按 G，拖的方向就反了。 */
  const pickedMotion = (tool: string, via: "mode" | "shortcut"): Float64Array | null => {
    const t = tools.get(tool), sv = t?.shortcut;
    if (!picked || !(via === "mode" ? t?.mode?.movedRows : sv?.kind === "selection-based" && sv.movedRows)) return null;
    const sig = selectionSig();
    if (picked.sig === null) picked.sig = sig; else if (picked.sig !== sig) { picked = null; return null; }
    return picked.motion;
  };
  /** 手势里按着 Ctrl（这一下吸附反过来；只认按下、松开的那一刻，键的连发不算）。 */
  let ctrlHeld = false;
  /** 手势里按着 Alt（按下的那一刻切手势写的 altToggles 那一格；按住时的连发不算；2026-12-08）。从 Alt+S 进来时 Alt 本来就按着：底座没见过这一下按下，不切。 */
  let altHeld = false;
  let axis: AxisState = axisBegin(1);
  /** 刚落定的那一下手势，留着给「给上一步打数」（retypeLast）重新打开：手势本身、落定那一刻的光标（在 g.last 里）、锁的轴、打的字、落定成历史里的哪一步、当时在哪一层。
   *  寿命同落定时交的马后炮：起新手势、换工具 = 丢（closeAfter）；历史最上面不是那一步了、换了一层 = 用的时候发现、丢。只有收打数的手势才留。
   *  对照：Blender 把上一个操作的实例和参数留在窗口管理器里（F9、Shift+R 读它）；SketchUp 的工具对象自己记着上一步，数值框再打数交给它。 */
  let kept: { g: LiveGesture; axis: AxisState; typing: string | null; step: number; layer: string; /** 落定那一刻「只管这一下」的那几格（Ctrl 反吸附、Alt 切的那一格、G G）：重新打开时原样带回（2026-12-08）。 */ once: ToolState["once"] } | null = null;
  // 手柄（算出来的那一栏）：自己一本文档的账 + 上一次读的 handles 选项 + 底座自己的变动（换工具、悬停的把手、手势起止）
  const hdc = doc.subscribeChanges({ json: true, tables: true });
  let hOpts = "", hDirty = true, hot: string | null = null;
  /** 键盘起手的手势在「按下」那一刻落定了：这一下后面的点 / 拖 / 松手不再起新手势（下一次按下清掉）。 */
  let spent = false;
  /** 朝向、变换中心：每把工具各记各的（工具选项那一行的 orient / pivot，UX 表第 85 件）；这把工具没有这两格（挤出、插入：自己定）= 物体、中间。 */
  const origin = openSelectionOrigin();
  /** 改过的轴（UX 表第 76 件；讨论 ai-docs/talks/20261203-gizmo-axis-edit.md）：只活在这一次变换里，不进撤销（撤销只归元婴；user 12-04 选「甲」）。
   *  规矩只有一条：文档一有变动 = 没了，改轴也一起关掉——变动只看撤销历史最上面那一步的号（top）：落定、换选区（选区在工件里）、撤销、重做、别人落定一步都会换号；
   *  拖到一半的预演、取消不换号。不是文档变动的另算：换工具、没手势时按 Esc、换了一层（sig 里有现在在哪一层）。 */
  let custom: { sig: string; top: unknown; frame: CustomFrame } | null = null;
  /** 正等着改轴的那一下。 */
  let axisEditing = false;
  /** 写改过的轴（null = 丢掉），连着 state 那两格。 */
  const setCustom = (frame: CustomFrame | null, sig?: string): void => {
    custom = frame && (frame.origin || frame.axes) ? { sig: sig ?? custom?.sig ?? selectionSig(), top: custom ? custom.top : doc.topHistoryStep(), frame } : null;
    hDirty = true;
    const cf = custom ? { orient: !!custom.frame.axes, pivot: !!custom.frame.origin } : null;
    if (JSON.stringify(cf) !== JSON.stringify(st.customFrame)) set({ customFrame: cf });
  };
  /** 改轴钮按下那一刻历史最上面是哪一步（还没改过轴时，文档变了也要关掉改轴）。 */
  let axisTop: unknown = null;
  const setAxisEditing = (on: boolean): void => { axisEditing = on; if (on) axisTop = doc.topHistoryStep(); if (st.axisEdit !== on) set({ axisEdit: on }); };
  /** 选区的指纹：现在在哪一层 + 选着的点、边、面（selection-origin.ts 只比它变没变）。 */
  const selectionSig = (): string => { const s = ctxOf().selection; return `${layerPath().join('/')}|${s.point.join(',')}|${s.edge.join(',')}|${s.face.join(',')}|${s.parts.join(',')}`; };
  /** 这一层有没有选区：选着的点、边、面，和选着的直接部件都算（部件引擎工单第 6 刀）。 */
  const anySelected = (s: ToolCtx["selection"]): boolean => s.point.length + s.edge.length + s.face.length + s.parts.length > 0;
  const frameOpts = (tool: string): { orient: Orient; pivot: Pivot } => { const o = optionsOf(tool); return { orient: String(o.orient ?? "object") as Orient, pivot: String(o.pivot ?? "center") as Pivot }; };
  const setOrient = (tool: string, v: Orient): void => { const G = optionGroup(tool, "orient"); if (G && frameOpts(tool).orient !== v) deps.setHandleSetting?.(G, "orient", v); };
  /** 这把工具挂的那一家把手（快捷工具的变体写了用它的，不然用模式工具的变体的）。 */
  const handlesOfTool = (id: string): ToolHandles | undefined => { const t = tools.get(id); return (t?.shortcut?.kind === "selection-based" ? t.shortcut.handles : undefined) ?? t?.mode?.handles; };

  const set = (patch: Partial<ToolState>): void => {
    const next = { ...st, ...patch } as ToolState;
    for (const f of FIELDS) if (JSON.stringify(next[f]) !== JSON.stringify(st[f])) for (const c of cursors) c.changed?.add(f);
    st = Object.freeze(next);
  };
  const layerFrame = () => snap.world(sceneOf().root, layerPath()).frame;
  /** X / Y / Z 键锁的三根轴 = 把手的三根轴（同一个口：工具的 handles.gizmo；UX 表第 85 件）：这把工具有朝向那一格才照它，没有 = 这一层的轴；手势里用起手那一刻的（g.axes）。 */
  const toolAxes = (tool: string, c: ToolCtx): Readonly<Record<"x" | "y" | "z", Pt3>> => {
    const th = "orient" in optionsOf(tool) ? handlesOfTool(tool) : undefined, o = frameOpts(tool);
    return th?.gizmo(c, o.orient, o.pivot)?.axes ?? layerFrame();
  };
  const frameOf = () => g?.axes ?? layerFrame();
  const locksOf = (): ToolState["locks"] => {
    const c = axisConstraint(axis), F = frameOf();
    const named = (d: Pt3) => axisNameOf(d, F);
    if (c.kind === "line") return { axis: named(c.dir), plane: null };
    if (c.kind === "plane") { const a = named(c.normal); return { axis: null, plane: a ? PLANE_OF[a] : null }; }
    if (c.kind === "planeDir") { const a = named(c.normal); return { axis: named(c.dir), plane: a ? PLANE_OF[a] : null }; }
    return { axis: null, plane: null };
  };
  let marks: { m: SnapMark | null; gs: readonly Guide[]; hint: string | null; area?: readonly { x: number; y: number }[] | null; pre?: (PickHit & { readonly does?: "remove" }) | null } = { m: null, gs: [], hint: null };
  const snapNow = (): boolean => st.once?.snap ?? snapsNow(deps.snapLock());
  /** 这一刻用的工具类型：有手势 = 手势的那个（快捷工具的也是它），没有手势、进着快捷工具 = 快捷工具，都没有 = 模式工具。 */
  const using = (): string => g?.tool ?? st.shortcutTool ?? st.tool;
  /** 提示行要的：最近一次指针的设备、悬停时光标下是什么；这一下手势里工具读没读锁、问没问吸不吸（读了才在提示行写那一格）。 */
  let device: Device = "mouse", under: Under = "none";
  const used = { lock: false, snaps: false };
  /** 拾取按这一下的样本记一份（hover 里工具问一次、底座看光标下是什么再问一次，不重复算）。 */
  let pickMemo: { at: PointerSample; tool: string; hit: PickHit | null } | null = null;
  /** 最近一次指针在画布上的样本（ToolCtx.lastPointer）。 */
  let lastSample: PointerSample | null = null;
  /** 上下文造得出来吗 = 编辑器场景读得出来（文件头「上下文只在这里造」）。 */
  const sceneReadable = (): boolean => readEditorScene(doc.reader, scene) !== null;
  /** 读编辑器场景；读不出来 = 抛（入口都先问过 noScene，走到这里说明有一处入口漏了）。 */
  function sceneOf() { const sc = readEditorScene(doc.reader, scene); if (!sc) throw new Error("ToolBase: the editor scene cannot be read (every entry checks noScene first)"); return sc; }
  /** 造不出上下文的那一下：手势开着 = 取消，提示行说这一句（全底座只有这一处说）。交回 true = 这一下什么都不做。 */
  const noScene = (): boolean => {
    if (sceneReadable()) return false;
    if (g) endGesture("cancel");
    marks = { m: null, gs: [], hint: null };
    set({ hint: NO_SCENE, preselect: null, snap: null, guides: [], area: null, handles: null, page: null });
    return true;
  };
  const ctxOf = (grip?: Grip | null, tool: string = using()): ToolCtx => {
    const sc = sceneOf(), ap = layerPath();
    const layer = assetAtPath(doc.reader, sc.root, ap);
    if (layer === null) throw new Error(`ToolBase: the layer path [${ap.join(", ")}] does not lead anywhere from the root ${sc.root} (someone read the active path around src/user-space/interaction/active-path.ts)`);
    const rows = (d: "point" | "edge" | "face") => (!doc.reader.table(layer, d) ? [] : selectedElements(doc.reader, layer, d));
    const world = () => snap.world(sc.root, ap);
    const index = (pf: PointerFrame, vp: Viewport) => snap.index(world(), pf, vp);
    return {
      reader: doc.reader, dependency: doc.dependency, sceneGuid: scene, scene: sc, layer, layerPath: ap, setLayerPath: deps.setLayerPath,
      activeMatrix: () => {
        const t = doc.occurrences(sc.root), id = t.occurrence(ap), W = id === undefined ? null : t.matrix(id), mo = g ? g.motion : startMotion ?? (askingHandles ? pickedMotion(tool, askingHandles) : null);
        if (!mo) return W;
        // 起手在算出来的那一行上：这一下手势里换成乘过位移换算的（规矩只在 src/systems/to-stored）。根这一层表里没有行（工具照单位阵办）= 照单位阵乘
        return W ? gestureLayerMatrix(W, mo) : ap.length === 0 ? gestureLayerMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], mo) : null;
      },
      matrixAt: (path) => { const t = doc.occurrences(sc.root), id = t.occurrence(path); return id === undefined ? null : t.matrix(id); },
      occurrenceMatrix: (hit) => {
        const t = doc.occurrences(sc.root), id = t.occurrence(ap), W = id === undefined ? (ap.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null) : t.matrix(id);
        if (!W) return null;
        return hit.motion ? gestureLayerMatrix(W, hit.motion) : Float64Array.from(W);
      },
      selection: { point: rows("point"), edge: rows("edge"), face: rows("face"), parts: selectionAt(doc.reader, scene, ap)?.parts ?? [] },   // 选着的直接部件问「选」（部件引擎工单第 6 刀）
      world, index,
      pick: ((at: PointerSample, extraSnapTargets?: ExtraSnapTargets) => {
        if (!extraSnapTargets && pickMemo && pickMemo.at === at && pickMemo.tool === tool) return pickMemo.hit;
        const w = world(), kinds = deps.ownElements?.() === false ? NO_OWN_ELEMENTS : pickKindsOf(optionsOf(tool)), shares = PICK_SHARES[tools.get(tool)?.pickPriority ?? "point"];   // 几级都拾到了怎么分 = 这把工具类型优先哪一级（ToolClass.pickPriority；2026-12-11）
        const opts = { softEdgesVisible: deps.softEdgesVisible, tolerance: HIT_PX, pointTolerance: MESH_VERT_HIT_PX, shares, xray: deps.xray?.() === true, ...(kinds ? { kinds, kindsOnly: (p: readonly string[]) => p.length === ap.length && p.every((x, i) => x === ap[i]) } : {}) };
        if (extraSnapTargets) return pickAt(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, at.x, at.y, { ...opts, extraSnapTargets });   // 工具带来的吸附对象原样递给拾取，不记那一份（2026-12-02）
        const hit = pickAt(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, at.x, at.y, opts); pickMemo = { at, tool, hit }; return hit;
      }) as ToolCtx["pick"],   // 半径 = 手感像素；拾取范围 = 这把工具那一行的 pick 三个开关（配置表 PICK，share），只管正在编辑的这一层；下面的部件点、边、面都点得中（user 11-30）
      snapFreeform: (at, moving, held) => {
        const w = world(), F = w.frame, cl = deps.snapPlanes ? deps.snapPlanes(layer) : [];
        // 镜像面（2026-12-09，修改器收尾，试行）：这一层的定义交的坐标面换到世界里（法向 = 另外两根轴的叉积）。哪几个面由组装的那一处递，底座不认识修改器
        const planes = cl.map(({ axis }) => ({ origin: F.origin, normal: cross3(axis === 0 ? F.y : axis === 1 ? F.z : F.x, axis === 0 ? F.z : axis === 1 ? F.x : F.y) }));
        return freeformSnap(w, at.pf, at.vp, at.x, at.y, SNAP_PX, moving, snap.index(w, at.pf, at.vp), held, planes.length ? planes : undefined);
      },
      get lock() { if (g) used.lock = true; return axisConstraint(axis); },
      grip: grip !== undefined ? grip : g?.grip ?? null,
      customFrame: custom && "orient" in optionsOf(tool) ? custom.frame : null,   // 只给配置里有朝向那一格的工具（变换这一族）；挤出、插入照自己的

      snaps: () => { if (g) used.snaps = true; return snapNow(); },   // 锁钮，手势中改过的照空心（UX 表第 3 件；2026-11-30：Shift 在手势里是微调）
      config: { options: g && tool === g.tool && st.once ? { ...optionsOf(tool), ...st.once.options } : optionsOf(tool) },
      hint: (t) => { marks.hint = t; }, mark: (m) => { marks.m = m; }, guides: (gs) => { marks.gs = gs; }, area: (pts) => { marks.area = pts; },
      paintTarget: deps.paintTarget?.() ?? "color",
      get paintLayer() { return deps.paintLayer?.(layer) ?? null; },
      surfaceHit: (asset, ray, column) => deps.surfaceHit?.(asset, ray, column) ?? null,
      faceRegion: (face, range) => deps.faceRegion?.(layer, face, range) ?? null,
      lastPointer: () => lastSample && { ...lastSample, ...deps.viewNow?.() },
      preselect: (hit, does) => { marks.pre = hit && does ? { ...hit, does } : hit; },
      pickArea: (area, at, rule) => {
        if (deps.ownElements?.() === false) return { point: [], edge: [], face: [] };   // 框选只框这一层自己的点、边、面：这个模式不拾它们 = 框不进东西
        const w = world(), kinds = pickKindsOf(optionsOf(tool));
        const hits = pickArea(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, area, { ...(kinds ? { kinds } : {}), ...(rule ? { rule } : {}), softEdgesVisible: deps.softEdgesVisible, xray: deps.xray?.() === true, only: (p) => p.length === ap.length && p.every((x, i) => x === ap[i]) }).filter((h) => h.asset === layer && !h.selectLocked);   // 锁定了选择的那一份框不进来（选的这一步拒；拾取照常算）
        const cat = (d: "point" | "edge" | "face") => [...new Set(hits.flatMap((h) => h[d]))].sort((a, b) => a - b);
        return { point: cat("point"), edge: cat("edge"), face: cat("face") };
      },
    };
  };
  /** 不拾这一层自己的点、边、面时递给拾取的三个开关（配合 kindsOnly = 这一层：只关这一层的，下面的部件不受影响）。 */
  const NO_OWN_ELEMENTS = { points: false, edges: false, faces: false } as const;
  // ---------- 工具的前提（文件头「工具的前提」）----------
  /** 基于选区的快捷工具在这一层没有选区时的那一句（底座自带的一条前提）。 */
  const NEEDS_SELECTION: ToolPremise = { why: "这个快捷工具对选区做：先选点、边、面或者部件" };
  /** 这把工具照这种进法这一刻能不能用：能 = null。via = 问的是哪个变体（"shortcut" 只在进快捷工具那一下用：③ 多一条「要有选区」）。 */
  const premiseOf = (id: string, via: "mode" | "shortcut"): ToolPremise | null => {
    const t = tools.get(id);
    if (!t) return null;
    const c = ctxOf(undefined, id);
    if (via === "shortcut" && t.shortcut?.kind === "selection-based" && !anySelected(c.selection)) return NEEDS_SELECTION;
    return t.premise?.(c) ?? null;
  };
  /** 被前提拦住了：交出工具护栏的内容，提示行也说一句。 */
  const raiseGuard = (id: string, via: "mode" | "shortcut", p: ToolPremise): void => {
    guardVia = via;
    set({ guard: { n: ++guardN, tool: id, why: p.why, consent: p.consent ?? null }, hint: p.why });
  };
  /** 工具护栏是照哪种进法问出来的（重问时照同一种问）。 */
  let guardVia: "mode" | "shortcut" = "mode";
  const dropGuard = (): void => { if (st.guard) set({ guard: null }); };
  /** 重问：手上的那一把打不打叉；工具护栏说的那一条满足了没有（满足了 = 收）。手势里不问。 */
  const pullPremise = (): void => {
    if (g) { if (st.blocked) set({ blocked: false }); return; }
    const blocked = !assist && premiseOf(st.shortcutTool ?? st.tool, "mode") !== null;   // 「出把手」进的 ③ 进来时问过；按下时再问
    if (blocked !== st.blocked) set({ blocked });
    if (st.guard && premiseOf(st.guard.tool, guardVia) === null) set({ guard: null });
  };
  /** 手柄这一刻：手上的工具有手柄 ∧ 有选区才有；键盘起手的手势里、进着快捷工具时没有（模式工具的也不出）。拖着的时候轴是按下那一刻的（原点跟着预演走：读的就是预演之后的文档）。 */
  const handlesNow = (): HandleFrame | null => {
    if (!g && !assist && origin.quiet(selectionSig())) return null;   // 选区是这把工具直接拖出来的：不出（user 11-30「直接拖没有gizmos」）
    if (g && !g.axisBefore) {   // 手势里：拖着的时候一律不出把手（user 2026-12-03「拖动的时候不应该显示gizmos」）；等下一下的时候 = 手势自己交的那一副（没交 = 不出）
      const w = g.waiting && !g.keyed ? g.gesture.handles?.(ctxOf()) ?? null : null;
      return w ? { family: w.family, origin: w.gizmo.origin, axes: w.gizmo.axes, hot: null, ...(w.gizmo.radius !== undefined ? { radius: w.gizmo.radius } : {}) } : null;
    }
    if (g && !g.axisBefore) return null;
    if (st.shortcutTool && !assist) return null;
    const id = assist ? st.shortcutTool! : using(), th = assist ? assistHandlesOf(id) : tools.get(id)?.mode?.handles, ho = frameOpts(id);
    if (!th) return null;
    const giz = withPicked(assist ? "shortcut" : "mode", () => th.gizmo(ctxOf(), ho.orient, ho.pivot));
    if (!giz) return null;
    return { family: th.family, origin: giz.origin, axes: giz.axes, hot, ...(giz.ops ? { ops: giz.ops } : {}), ...(th.purpose ? { purpose: th.purpose } : {}), ...(giz.radius !== undefined ? { radius: giz.radius } : {}), ...(giz.dirs ? { dirs: giz.dirs } : {}), ...(giz.wedgeAlong ? { wedgeAlong: giz.wedgeAlong } : {}) };
  };
  /** 手柄那一栏：文档的账、handles 那组选项、底座自己的变动，有一样变了才重算（取账 / 读 state 时叫；写的时候什么都不做）。 */
  const pullHandles = (): void => {
    if (!open) return;
    if (!sceneReadable()) { if (st.handles || st.page) set({ handles: null, page: null }); return; }   // 造不出上下文：没有把手、小页（入口那里说过一句）
    if (!g && (custom || axisEditing) && (custom ? custom.top : axisTop) !== doc.topHistoryStep() || custom && !g && selectionSig() !== custom.sig) { setCustom(null); if (axisEditing) setAxisEditing(false); }   // 文档有了变动（换了历史最上面那一步）/ 换了一层 = 改过的轴没了、改轴关掉
    const d = hdc.take(), o = JSON.stringify(frameOpts(assist ? st.shortcutTool! : using()));
    if (d === null && o === hOpts && !hDirty) return;
    hOpts = o; hDirty = false;
    pullPremise();
    set({ handles: handlesNow() });
    const pg = !g && origin.quiet(selectionSig()) ? null : g ? (g.waiting ? g.gesture.page?.(ctxOf()) ?? null : null) : st.shortcutTool ? null : tools.get(st.tool)?.mode?.page?.(ctxOf()) ?? null;   // 手势里：只有等下一下的时候问手势的；没有手势：问手上的模式工具的
    if (JSON.stringify(pg) !== JSON.stringify(st.page)) set({ page: pg });   // 比的是钉子和钮的名字（函数不进比较）：选区没变就不换，换了才是新的一份
  };
  /** 悬停：记下光标下的把手（高亮）。 */
  const hoverHandles = (at: PointerSample): void => {
    const th = modeOf(st.tool).handles;
    if (!th) return;
    const ho = frameOpts(st.tool), giz = withPicked("mode", () => th.gizmo(ctxOf(), ho.orient, ho.pivot));
    const gr = giz ? gripAt(giz, th.family, at.pf, at.vp, at.x, at.y) : null, h = gr?.id ?? null;
    if (h !== hot) { hot = h; hDirty = true; }
    if (gr && th.purpose === "copy") marks = { ...marks, hint: `复制出一份：${gr.say}` };   // 光标在复制的把手上：提示行说拖下去是复制（披露，user 12-02）
  };
  // 马后炮：落定时交出去的那一份（UX 表第 43 件）；人做了别的事 = 收回。改参数、什么时候收起归马后炮模块。
  let lastStepN = 0;
  const closeAfter = (): void => { kept = null; if (st.lastStepEdit) set({ lastStepEdit: null }); };
  /** 这一下按下处是不是这把工具能做的：这一层自己的、没锁的图元，种类在工具声明的 actsOn 里；这一层的直接部件 = 工具声明了 actsOnParts。 */
  const onActable = (tool: ModeToolVariant, c: ToolCtx, at: PointerSample): boolean => {
    const hit = c.pick(at);
    if (!hit || hit.locked) return false;
    if (hit.path.length > c.layerPath.length && c.layerPath.every((x, i) => x === hit.path[i])) return tool.actsOnParts === true;   // 这一层的直接部件（或者它里面的东西）
    if (hit.asset !== c.layer || hit.path.length !== c.layerPath.length || !hit.path.every((x, i) => x === c.layerPath[i])) return false;
    return !tool.actsOn || tool.actsOn.includes(hit.domain);
  };
  /** 一下按下归谁（UX 表第 38 件）：照模式工具的变体明写的种类判（tool.ts ModeToolKind）。"tool" = 只问工具；"selection" = 只归默认选择行为；
   *  "tool-then-selection" = 先问工具，工具不认（交回 null）再归默认选择行为；"nobody" = 这一下什么都不起。按在把手上 = 一律归工具。 */
  const pressGoesTo = (tool: ModeToolVariant, c: ToolCtx, at: PointerSample, grip: Grip | null): "tool" | "selection" | "tool-then-selection" | "nobody" => {
    if (grip) return "tool";
    switch (tool.kind) {
      case "select-and-gizmos": return "selection";
      case "locked-selection-gizmos": return "nobody";
      case "locked-selection-command": return anySelected(c.selection) ? "tool" : "tool-then-selection";
      case "immediate-selection-command":
        if (at.motion === "tap" && !tool.tapBegins) return "selection";   // 点一下（单击、双击、三击）= 普通的选区操作；按住拖才是这把工具的事（UX 表第 45 件，user 12-02）
        if (at.clicks >= 2 && at.motion === "tap") return "selection";   // 认点一下的工具（环切）：双击、三击还是归默认选择行为（user 11-30：各种工具选择的时候都有）
        return selectsFirst(deviceOf(at.device), !onActable(tool, c, at), at.mods) ? "selection" : "tool-then-selection";   // 键鼠「先选、再快捷键、再拖」（立场表）
      case "no-selection-command": return "tool";
    }
  };
  /** 提示行查的表：工具自己的那几行，加上照同一张关系表会归默认选择行为的那几格。①a = 默认选择行为的整张表在前；②b 键鼠 = 光标下是这把工具做不了的东西时用默认选择行为那一行，再加 Shift 点。 */
  const keysTable = (tool: ModeToolVariant): ToolKeys | undefined => {
    const own = tool.keys ?? {}, D = defaultSelectionKeys(deps.layerPath());
    if (tool.kind === "select-and-gizmos") { const row = (u: Under) => [...(D[u] ?? []), ...(own[u] ?? [])]; return { point: row("point"), edge: row("edge"), face: row("face"), part: row("part"), none: row("none"), any: own.any ?? [] }; }
    if (tool.kind !== "immediate-selection-command") return tool.keys;
    const tapSelects: readonly KeyHint[] = tool.tapBegins ? [] : [{ keys: uiText("点", "Click"), does: uiText("选它", "Select") }];   // 点一下 = 普通的选区操作（UX 表第 45 件）
    if (device !== "mouse") return { ...own, any: [...(own.any ?? []), ...tapSelects] };
    const row = (u: "point" | "edge" | "face") => (!tool.actsOn || tool.actsOn.includes(u) ? own[u] ?? [] : D[u] ?? []);
    return { point: row("point"), edge: row("edge"), face: row("face"), part: tool.actsOnParts ? own.part ?? [] : D.part ?? [], none: D.none ?? [], any: [...(own.any ?? []), ...tapSelects, { keys: uiText("Shift 点", "Shift click"), does: uiText("加选", "Add") }] };
  };
  /** ④ 直接指令式快捷工具等下一下按下时提示行查的表：只有它自己的那几行（这一下不归默认选择行为），加上怎么退出（UX 表第 40 件）。 */
  const shortcutKeys = (tool: ModeToolVariant): ToolKeys => ({ ...(tool.keys ?? {}), any: [...(tool.keys?.any ?? []), { keys: uiText("Esc / 右键", "Esc / Right click"), does: uiText("退出快捷工具", "Exit quick tool") }] });
  /** 「出把手」进的 ③ 等下一下按下时提示行查的表（UX 表第 41 件）。 */
  const assistKeys = (id: string): ToolKeys => ({ any: assistHandlesOf(id)
    ? [{ keys: uiText("拖手柄", "Drag handle"), does: "定量，松手落定" }, { keys: "点别处", does: uiText("退出快捷工具", "Exit quick tool") }]
    : [{ keys: uiText("拖", "Drag"), does: uiText("从按下的那一点起手，松手落定", "Drag and release to confirm") }, { keys: uiText("点", "Click"), does: uiText("退出快捷工具", "Exit quick tool") }] });
  /** 提示行那一排这一刻是什么（照 key-hints.ts 拼）。 */
  const keysNow = (): readonly KeyHint[] => composeKeys({
    device, under, toolKeys: assist && !g ? assistKeys(st.shortcutTool!) : st.shortcutTool && !g ? shortcutKeys(modeOf(st.shortcutTool)) : keysTable(modeOf(st.tool)),
    gesture: g ? { phase: g.waiting ? "wait" : "drag", keyed: g.keyed, own: typeof g.gesture.keys === "function" ? g.gesture.keys(g.waiting ? "wait" : "drag") : g.gesture.keys ?? [], usesLock: used.lock, usesSnap: used.snaps, typed: !!g.gesture.typed, repeats: !!g.gesture.typedRepeats, secondary: !!g.gesture.secondary } : null,
  });
  const flushMarks = (): void => { set({ snap: marks.m ? { at: marks.m.at, kind: marks.m.kind, on: marks.m.on ?? null } : null, guides: marks.gs, area: marks.area ?? null, preselect: marks.pre ?? null, ...(marks.hint !== null ? { hint: marks.hint } : {}) }); marks = { m: null, gs: [], hint: null }; set({ keys: keysNow() }); };
  const endGesture = (how: "commit" | "cancel", why?: string): void => {
    if (!g) return;
    if (how === "commit" && g.gesture.leavesOpen && g.step.open) {   // 收尾：落定之前跑工具交的最后几条（GestureLeavesOpen.finish）
      const said: CommandComment[] = [];
      try { for (const c of g.gesture.leavesOpen.finish(ctxOf(), g.last)) { g.step.appendCall(c); said.push(...doc.lastComments()); } }
      catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
      g.comments = said;
      why = g.gesture.said?.(ctxOf(), said) || why;
    }
    const gs = g.gesture, comments = g.comments, tool = g.tool, direct = !g.bySelection && g.grip === null, picked = g.bySelection, axisDrag = !!g.axisBefore;   // 选区是谁定的（selection-origin.ts）   // 落定后的提示和马后炮问这一下的那个工具类型（快捷工具的也是它），手势收了以后照样
    const again = g.again, gKeep = g, axisKeep = axis, typedKeep = st.typing, onceKeep = st.once;
    let committed = false;
    // 给上一步打数：重新打开之后什么都没动就确定 = 当取消办（原来那一步原样回来、号不变）
    if (g.step.open) { if (how === "commit" && !(g.again !== undefined && !g.changed)) {
      try { committed = g.step.commit() === "committed"; }
      catch (e) { if (!(e instanceof UnfinishedParticipantError)) throw e; how = "cancel"; why = `没做成，这一下整个取消了：${e.message}`; }   // 有东西没收尾：元婴已经整步取消
    } else g.step.cancel(); }   // 重新打开的：取消 / 没换成新的一步 = 原来那一步原样回来（APIRegistry 管）
    if (again !== undefined && !committed && !why) why = how === "commit" ? "上一步没变" : "没改上一步";
    g = null; assist = null; axis = axisBegin(1); hDirty = true; ctrlHeld = false; altHeld = false;
    if (axisDrag) setAxisEditing(false);   // 改轴的那一拖完了：回到变换的样子（一下就完）
    // 落定了 = 历史最上面换了一步，pullHandles 那一条规矩把改过的轴丢掉（落定的那一步自己记着当时的中心和朝向）
    if (committed && direct) origin.madeByDrag(selectionSig());
    else if (how === "commit" && picked) origin.reset();   // 默认选择行为的一下（点已经选着的，选区没变、历史不多一步也算）= 人选的：照常出   // 直接拖出来的选区 = 安静（不出把手、小页），直到选区再变
    marks = { m: null, gs: [], hint: null };   // 这一帧工具写了、还没交出去的提示和标记一起丢（不然下一下会盖掉「没做成」）
    used.lock = false; used.snaps = false;
    set({ gesture: null, typing: null, locks: { axis: null, plane: null }, snap: null, guides: [], area: null, once: null, shortcutTool: null, ...(why ? { hint: why } : {}) });   // 空心的复原；退出快捷工具
    set({ keys: keysNow() });
    if ((committed || (how === "commit" && gs.options)) && gs.settled) {   // 落定后的提示（交了 options 的手势不改文档也问：吸管，绘制工单第 25 刀）（第四十一刀）：状态先收干净，再问；只收它交回的一句话
      const say = gs.settled(ctxOf(undefined, tool), comments);
      marks = { m: null, gs: [], hint: null };
      if (typeof say === "string") set({ hint: say });
    }
    // 画跟着面走了（paint.faces_changed，2026-12-28）：不管哪把工具，接在它那一句后面（工具没说 = 接在提示行现在那一句后面）
    const paint = committed ? paintFollowedText(comments) : "";
    if (paint) set({ hint: st.hint ? `${st.hint}；${paint}` : paint });
    if (how === "commit" && gs.options && deps.setOption) for (const o of gs.options(ctxOf(undefined, tool))) deps.setOption(o.tool, o.key, o.value);   // 这一下要改的工具选项（吸管；绘制工单第 25 刀）：不进撤销，所以只看是不是落定、不看历史多没多一步
    const step = committed ? doc.topHistoryStep() : null;
    if (committed && step !== null && gs.typed) kept = { g: gKeep, axis: axisKeep, typing: typedKeep, step, layer: layerPath().join("/"), once: onceKeep };   // 留着：给上一步打数时重新打开
    else if (again === undefined || committed) kept = null;   // 重新打开的没换成新的一步 = 原来留着的那一份照旧作数
    if (committed && gs.lastStepEdit && step !== null) {   // 马后炮（UX 表第 43 件）：问一次，连同落定的那一步交出去
      const edit = gs.lastStepEdit(ctxOf(undefined, tool));
      marks = { m: null, gs: [], hint: null };
      if (edit) set({ lastStepEdit: { n: ++lastStepN, step, edit } });
    }
  };
  /** 一帧：退回记号 → 问工具（读到的是手势开头的样子）→ 跑它交的调用 → 发布。写被拒 / 命令抛 = 整个手势取消、提示行说为什么。 */
  const rerun = (): void => {
    if (!g) return;
    if (g.again !== undefined) g.changed = true;
    const open = g.gesture.leavesOpen;   // 开着一样要收尾的东西的手势（画笔的一笔）：不回到记号，每一帧只往后追加
    if (!open) try { g.step.rollbackToMark(g.mark); } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    const ctx = ctxOf();
    const comments: CommandComment[] = [];
    try {
      if (open) { for (const c of open.frame(ctx, g.last) ?? []) { g.step.appendCall(c); comments.push(...doc.lastComments()); } }
      else {
        const calls = st.typing !== null && g.gesture.typed ? g.gesture.typed(ctx, st.typing, g.last) : g.gesture.frame(ctx, g.last);
        if (calls) for (const c of calls) { g.step.appendCall(c); comments.push(...doc.lastComments()); }
      }
      g.step.publishFrame();
    } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.comments = comments;
    const frameSay = g.gesture.said?.(ctx, comments);   // 这一帧的命令说了什么（有一条说做不了）：工具把原因说进提示行（部件引擎工单第 6 刀）
    if (frameSay) marks = { ...marks, hint: frameSay };
    flushMarks();
  };
  const openGesture = (gesture: ToolGesture, tool: string, at: PointerSample, keyed: boolean, grip: Grip | null = null, tap: TapRec | null = null, bySelection = false): void => {
    if (doc.gestureOpen) throw new Error("ToolBase: a gesture is open in the document that the tool base did not open");
    if (gesture.leavesOpen) for (const k of ["typed", "lift", "press", "more", "secondary"] as const) if (gesture[k]) throw new Error(`ToolBase: the gesture ${gesture.label} of ${tool} has both leavesOpen and ${k}`);
    if (gesture.atOnce) for (const k of ["leavesOpen", "typed", "lift", "press", "more"] as const) if (gesture[k]) throw new Error(`ToolBase: the gesture ${gesture.label} of ${tool} has both atOnce and ${k}`);
    closeAfter();   // 人做了别的事（另一个手势）= 马后炮收回
    dropGuard(); if (st.blocked) set({ blocked: false });   // 起了手势 = 工具护栏收
    if (st.selectionWindow) set({ selectionWindow: null });   // 选择小窗也收起
    const axes = tap?.axes ?? toolAxes(tool, ctxOf(grip, tool));   // 开手势之前算：读的是起手时的选区
    const step = doc.beginGesture(gesture.label);
    g = { step, gesture, tool, mark: step.insertMark(), last: at, waiting: keyed, comments: [], grip, tap, keyed, bySelection, pressAt: at, axes, motion: bySelection ? null : startMotion };
    hDirty = true;
    set({ gesture: { tool, phase: keyed ? "wait" : "drag", keyed, usesLock: false } });
    rerun();
    if (g && gesture.atOnce) { endGesture("commit"); return; }   // 一次做完的：起手就落定
    if (g) set({ gesture: { tool, phase: g.waiting ? "wait" : "drag", keyed, usesLock: used.lock } });   // 第一帧跑过才知道工具读没读锁
  };
  /** 起手要有格（文件头）：这一下指着屏里的某一格。 */
  const hasCell = (at: PointerSample): boolean => !inWindow(at) && onScreen(at.vp, at);
  /** 指在浮窗里（PointerSample.windowColor）：屏里没有格，可是起得了手——指着的是那里的颜色。 */
  const inWindow = (at: PointerSample): boolean => at.windowColor !== undefined;
  /** 上一下点是不是点在把手上（连击里分「连点把手」和「双击、三击图元」）。 */
  let tapsOnGrip = false;
  /** 「出把手」进的 ③ 等着时按下了（文件头「两种进法」）。 */
  const assistPress = (at: PointerSample): void => {
    const id = st.shortcutTool!, variant = tools.get(id)!.shortcut!, th = assistHandlesOf(id);
    if (variant.kind !== "selection-based") throw new Error(`ToolBase: ${id} is not a selection-based shortcut tool`);
    const ho = frameOpts(id), giz = th ? withPicked("shortcut", () => th.gizmo(ctxOf(null), ho.orient, ho.pivot)) : null, grip = th && giz ? gripAt(giz, th.family, at.pf, at.vp, at.x, at.y) : null;
    if (th ? !grip : at.motion === "tap") { exitShortcut("退出了快捷工具"); return; }   // 点 / 拖在把手以外（没把手的：点）= 退出，不往下当选
    if (grip && at.motion === "tap") { set({ hint: "按住把手拖" }); return; }   // 点把手 = 什么都不做、接着等（2026-12-11 起不换朝向：user「把变换球双击换axis的方法去掉，不舒服」）
    startMotion = pickedMotion(id, "shortcut");   // 助残 gizmo 出在哪一半，手势就在哪一半（同模式工具从把手起）
    try {
      const gesture = variant.start(ctxOf(grip, id), at, assist!.how);
      flushMarks();
      if (!gesture) { exitShortcut(st.hint); return; }   // 起不了 = 退出，提示行留着工具说的为什么
      openGesture(gesture, id, at, false, grip, th && giz ? { fam: th.family, acts: false, tapped: false, axes: giz.axes } : null);   // 拖着时轴是按下那一刻的
    } finally { startMotion = null; }
  };
  const begin = (at: PointerSample): void => {
    if (!hasCell(at) && !inWindow(at)) return;   // 屏外起不了手：什么都不变、不说话
    {   // 工具的前提：整把工具这一刻用不了 = 这一下什么都不起（不选、不问工具），交出工具护栏的内容
      const id = st.shortcutTool ?? st.tool, no = premiseOf(id, assist ? "shortcut" : "mode");
      if (no) { marks = { m: null, gs: [], hint: null }; flushMarks(); if (!st.blocked) set({ blocked: true }); raiseGuard(id, assist ? "shortcut" : "mode", no); return; }
    }
    if (assist) { assistPress(at); return; }
    if (axisEditing) { axisEditPress(at); return; }
    const id = st.shortcutTool ?? st.tool, tool = modeOf(id), th = st.shortcutTool ? undefined : tool.handles;   // ④：下一下按下走同一个工具类型的模式工具的变体的起手（进着快捷工具不出手柄）
    let grip: Grip | null = null, tap: TapRec | null = null;
    if (th) {   // 有手柄的工具：按在哪个把手上、按在选区上没有、是不是紧跟着上一下的第二下（连击窗口 = 手感表那一种指针的）
      const giz = withPicked("mode", () => th.gizmo(ctxOf(null), frameOpts(id).orient, frameOpts(id).pivot));
      if (giz) grip = gripAt(giz, th.family, at.pf, at.vp, at.x, at.y);
      if (grip && at.motion === "tap" && at.clicks >= 2 && !tapsOnGrip) grip = null;   // 连击里中途冒出来的把手不接这一下：双击、三击照「选」（user 11-30）；从把手上起的连点照旧归把手（点一下 = 什么都不做）
      tapsOnGrip = at.motion === "tap" && grip !== null;
      tap = { fam: th.family, acts: TAP_ACTS.has(th.family) || (th.purpose === "copy" && grip?.id === "mc"), tapped: at.motion === "tap", axes: giz?.axes ?? null };
    }
    const c = ctxOf(grip), who = st.shortcutTool ? "tool" : pressGoesTo(tool, c, at, grip);   // ④：这一下只问快捷工具，它不认 = 接着等（不归默认选择行为）
    // 这一下点中的是不是这一层自己的、存着的那一行的另一次出现（修改器工单第 4 刀）：是 = 这把工具写了 movedRows 才问它，这一下手势带着那个位移换算；按在把手上的不看
    let moved: Float64Array | null = null;
    if (!grip && (who === "tool" || who === "tool-then-selection")) {
      const h = c.pick(at), lp = layerPath();
      if (h && h.motion && h.asset === c.layer && h.path.length === lp.length && h.path.every((x, i) => x === lp[i])) moved = h.motion;
    }
    let gesture: ToolGesture | null = null, bySelection = false;
    if (who === "tool" || who === "tool-then-selection") {
      if (moved && !tool.movedRows) marks.hint = "这一处是修改器算出来的那一半，这把工具还不能在它上面起手：在存着的那一半上做";
      else { startMotion = moved ?? (grip ? pickedMotion(id, "mode") : null); try { gesture = tool.begin(ctxOf(grip), at); } catch (e) { startMotion = null; throw e; } }   // 从把手起：把手出在哪一半，手势就在哪一半（picked）
    }
    if (!gesture && (who === "selection" || who === "tool-then-selection")) {   // 归默认选择行为（工具不认时说的那句提示：默认选择行为起了手势就不留）
      const said = marks;
      marks = { m: null, gs: [], hint: null };
      gesture = defaultSelectionGesture(c, at); bySelection = gesture !== null;
      if (at.motion === "tap") {
        origin.reset(); hDirty = true;
        const h = c.pick(at), lp = layerPath();   // 点中的是这一层自己的算出来的那一行 = 记下它的换算（把手出在那一半）；别的 = 回到存着的那一半
        picked = h && h.motion && h.asset === c.layer && h.path.length === lp.length && h.path.every((x, i) => x === lp[i]) ? { motion: h.motion, sig: null } : null;
      }   // 点了一下（归默认选择行为，选区变没变都算）= 人选的：把手照常出
      if (!gesture && marks.hint === null) marks = said;
    }
    flushMarks();
    if (!gesture) { startMotion = null; return; }   // 起不了；④ = 接着等
    try { openGesture(gesture, id, at, false, grip, tap, bySelection); } finally { startMotion = null; }
  };
  /** 手上的工具能不能改轴、这一刻的手柄（带着改过的轴）：没手柄、不收改轴、没有选区 = null。 */
  const axisTarget = (): { th: ToolHandles; giz: NonNullable<ReturnType<ToolHandles["gizmo"]>> } | null => {
    if (g || st.shortcutTool) return null;
    const th = tools.get(st.tool)?.mode?.handles;
    if (!th?.alignTo || !("orient" in optionsOf(st.tool))) return null;
    const ho = frameOpts(st.tool), giz = withPicked("mode", () => th.gizmo(ctxOf(), ho.orient, ho.pivot));   // 改轴对着的 = 画出来的那一副
    return giz ? { th, giz } : null;
  };
  /** 等着改轴时按下了（一下就完，UX 表第 76 件）：点 = 照点中的东西对齐（点 = 挪中心，边 = 一根轴顺着边，面 = Z 沿法向），点空 = 不改；
   *  拖中心 = 带吸附挪中心；拖环 = 绕那根轴转三根轴；拖在别处 = 不改。做完回到变换的样子。 */
  const axisEditPress = (at: PointerSample): void => {
    const tgt = axisTarget();
    if (!tgt) { setAxisEditing(false); flushMarks(); return; }
    const { th, giz } = tgt, c0 = ctxOf(null);
    if (at.motion === "tap") {
      const f = th.alignTo!(c0, at, giz);
      setAxisEditing(false);
      if (!f) { set({ hint: "没点中东西：轴没改" }); flushMarks(); return; }
      setCustom({ origin: f.origin ?? custom?.frame.origin ?? null, axes: f.axes ?? custom?.frame.axes ?? null });
      set({ hint: f.axes ? "轴对上了：拖把手做这一次变换（Esc 丢掉改过的轴）" : "变换中心挪过去了：拖把手做这一次变换（Esc 丢掉改过的轴）" });
      flushMarks(); return;
    }
    const grip = gripAt(giz, "rotate", at.pf, at.vp, at.x, at.y);   // 改轴的把手 = 环 + 中心（没有箭头、缩放块）
    if (!grip || (grip.id !== "mc" && !grip.axis)) { setAxisEditing(false); set({ hint: "没按在中心、环上：轴没改" }); flushMarks(); return; }
    const before = custom ? custom.frame : null, sig = selectionSig(), o0 = giz.origin, A0 = giz.axes, r0 = at.pf.ray(at.x, at.y, at.vp);
    const turn = { prev: null as number | null, acc: 0 };
    const gesture: ToolGesture = {
      label: uiText("改轴", "Edit axes"),
      frame(c, s) {
        if (grip.id === "mc") {   // 拖中心：吸到点、边、面就落在那里，不然在过中心、垂直于视线的面里挪
          const t = c.snaps(s) ? c.snapFreeform(s, { has: () => false }) : null;
          let o = o0;
          if (t) { o = t.p; c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
          else { const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp); o = add3(o0, dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), o0, { axis: null, plane: null }, dragMaxLen(r0, top, bot, o0)).d); }
          setCustom({ origin: o, axes: before?.axes ?? null }, sig);
          c.hint("改轴：挪变换中心");
          return null;
        }
        const ps = s.pf.project?.(o0, s.vp), k = grip.axis!;   // 拖环：绕那根轴转三根轴（角度照屏幕上绕中心转过的角累加，同旋转）
        if (!ps) return null;
        if (turn.prev === null) turn.prev = atan2(at.y - ps.y, at.x - ps.x);
        if (hypot(s.x - ps.x, s.y - ps.y) > 0) { const a1 = atan2(s.y - ps.y, s.x - ps.x), d = turn.prev - a1; turn.acc += atan2(sin(d), cos(d)); turn.prev = a1; }
        const toCam = scale3(s.pf.ray(ps.x, ps.y, s.vp).dir, -1);
        let th0 = turn.acc; if (dot3(k, toCam) < 0) th0 = -th0;
        if (c.snaps(s)) th0 = Math.round(th0 / (Math.PI / 12)) * (Math.PI / 12);   // 吸附开着 = 15° 一档
        const R = (v: Pt3): Pt3 => add3(add3(scale3(v, cos(th0)), scale3(cross3(k, v), sin(th0))), scale3(k, dot3(k, v) * (1 - cos(th0))));
        setCustom({ origin: before?.origin ?? null, axes: { x: normalize3(R(A0.x)), y: normalize3(R(A0.y)), z: normalize3(R(A0.z)) } }, sig);
        c.hint(`改轴：绕这根轴转了 ${(th0 * 180 / Math.PI).toFixed(1)}°`);
        return null;
      },
      settled() { return "轴改好了：拖把手做这一次变换（Esc 丢掉改过的轴）"; },
    };
    flushMarks();
    openGesture(gesture, st.tool, at, false, grip, null);
    if (g) g.axisBefore = { frame: before };
  };
  /** 点了一下把手（没拖）= 取消这一下，什么都不做（2026-12-11 起不换朝向；朝向只在工具仪表盘上选）。 */
  const tapped = (): void => { endGesture("cancel"); set({ hint: "按住把手拖" }); };
  /** 退回记号再问工具的一个口（lift / press 读到的也是手势开头的样子）。写被拒 = 取消这一下；交 false = 手势已经没了。 */
  const atMark = (ask: () => void): boolean => {
    if (!g) return false;
    try { g.step.rollbackToMark(g.mark); ask(); } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return false; }
    return true;
  };
  /** 再点一下最后那个点：这一下点在上一下按下那一点的点按容差以内（同一种设备；容差照手感表 TAP_RULES，和输入抽象层分点 / 拖的同一个数）。 */
  const onLastPress = (at: PointerSample): boolean => {
    const p = g?.pressAt;
    return !!p && p.device === at.device && hypot(at.x - p.x, at.y - p.y) <= tapRule(at.device).slop;
  };
  /** 等着的时候又按下了（笔 = 重按那一刻）。 */
  const pressAgain = (at: PointerSample): void => {
    if (!g) return;
    const gs = g.gesture;
    g.tap = null;   // 手柄那一套只看手势的第一下
    const wh = g.keyed ? null : gs.handles?.(ctxOf()) ?? null;   // 等着的时候手势挂着把手：这一下按在哪个上，经 ctx.grip 交给 press 和之后的每一帧
    g.grip = wh ? gripAt(wh.gizmo, wh.family, at.pf, at.vp, at.x, at.y) : g.grip;
    if (!atMark(() => gs.press?.(ctxOf(), at))) return;
    if (g.keyed) { g.last = at; rerun(); if (g) endGesture("commit"); return; }   // 键盘起手：按下 = 在按下那一点落定（不等抬起）
    g.waiting = false; hDirty = true; g.last = at; g.pressAt = at;
    set({ gesture: { tool: g.tool, phase: "drag", keyed: g.keyed, usesLock: used.lock } });
    rerun();
  };
  /** 手势里的右键：退回记号问 secondary；交回调用 = 照它落定，没有口 / 交回 null = 取消。写被拒 = 取消、提示行说为什么。 */
  const secondary = (at: PointerSample): void => {
    if (!g) return;
    const gs = g.gesture;
    const got: { calls: readonly ApiCall[] | null } = { calls: null };
    if (gs.secondary && !atMark(() => { got.calls = gs.secondary!(ctxOf(), at); })) return;
    const calls = got.calls;
    if (!calls) { endGesture("cancel", "取消了这一下"); return; }
    const comments: CommandComment[] = [];
    try { for (const c of calls) { g.step.appendCall(c); comments.push(...doc.lastComments()); } g.step.publishFrame(); }
    catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.comments = comments;
    flushMarks();
    endGesture("commit");
  };
  /** 抬起：不写 lift = 落定（老路）；lift 交 true = 等下一下。 */
  const lift = (at: PointerSample): void => {
    if (!g) return;
    if (g.tap?.tapped && !g.waiting && g.grip && !g.tap.acts) { tapped(); return; }   // 点在把手上 = 什么都不做（圆圈加号那一家：点一下是这把工具的事，照常走）；别的点照常走
    g.last = at;
    const gs = g.gesture;
    let more = false;
    if (gs.lift && !atMark(() => { more = gs.lift!(ctxOf(), at); })) return;
    if (at.device === "pen") more = false;   // 笔抬起 = 全部落定（全局规则，不管工具交什么）
    if (more) { g.waiting = true; hDirty = true; set({ gesture: { tool: g.tool, phase: "wait", keyed: g.keyed, usesLock: used.lock }, typing: null }); }   // 进等着就清掉打的字：每一步各打各的数（统筹 11-26 定）
    if (!gs.leavesOpen) rerun();   // 开着东西的手势：最后的位置由收尾那一下交
    if (!g || more) return;
    endGesture("commit");
  };

  /** 笔按住当中又重按了一下：最后一步 = 在这一点落定（和抬笔一样不问 lift），之后这一笔余下的都不算；
   *  不是最后一步 = 这一步在这一点完、下一步从这一点起（= 鼠标在这里松开、再在同一点按下：问 lift，交 true 就接着 pressAgain）。
   *  2026-12-11 user「刀为什么没法重按下点 应该是重按下点，抬起commit」：原来不是最后一步时什么都不做，刀的重按下不了点。 */
  const repress = (at: PointerSample): void => {
    if (!g) return;
    const gs = g.gesture;
    let more = false;
    if (gs.more && !atMark(() => { more = gs.more!(ctxOf(), at); })) return;
    if (more) {
      let wait = false;
      g.last = at;
      if (gs.lift && !atMark(() => { wait = gs.lift!(ctxOf(), at); })) return;
      if (wait) { g.waiting = true; pressAgain(at); return; }   // 下一步从这一点起；抬笔照旧 = 全部落定（lift 里的全局规则）
    }
    g.last = at;
    if (!gs.leavesOpen) rerun();
    if (g) endGesture("commit");
    spent = true;
  };

  /** 悬停：问这一刻用的工具类型（④ 等着 = 快捷工具）的模式工具的变体的 hover，再看光标下是什么。 */
  const hoverAt = (at: PointerSample): void => {
    if (!hasCell(at)) {   // 屏外没有格：光标下没有东西
      if (hot !== null) { hot = null; hDirty = true; }
      under = "none"; marks = { m: null, gs: [], hint: null }; flushMarks(); return;
    }
    if (assist) {   // 「出把手」进的 ③（笔悬停）：只亮光标下的把手
      const th = assistHandlesOf(st.shortcutTool!), ho = frameOpts(st.shortcutTool!), giz = th ? withPicked("shortcut", () => th.gizmo(ctxOf(), ho.orient, ho.pivot)) : null;
      const h = th && giz ? gripAt(giz, th.family, at.pf, at.vp, at.x, at.y)?.id ?? null : null;
      if (h !== hot) { hot = h; hDirty = true; }
      under = "none"; flushMarks(); return;
    }
    {   // 工具的前提：用不了 = 不问工具的 hover（没有预选、没有把手的高亮），提示行说为什么
      const no = premiseOf(using(), "mode");
      if (no !== null !== st.blocked) set({ blocked: no !== null });
      if (st.guard && premiseOf(st.guard.tool, guardVia) === null) set({ guard: null });
      if (no) { if (hot !== null) { hot = null; hDirty = true; } under = "none"; marks = { m: null, gs: [], hint: no.why }; flushMarks(); return; }
    }
    const tool = modeOf(using()), c = ctxOf();
    tool.hover?.(c, at); hoverHandles(at);
    if (tool.wants && marks.hint === null && !st.shortcutTool && tool.handles && anySelected(c.selection) && !tool.handles.gizmo(c, frameOpts(using()).orient, frameOpts(using()).pivot)) marks = { ...marks, hint: tool.wants };   // 有选区、把手不出：说一句该怎么做
    const h = marks.pre ?? c.pick(at);   // 光标下是什么：工具亮了预选照预选，没亮照拾取
    under = !h ? "none" : h.path.length === layerPath().length && h.path.every((x, i) => x === layerPath()[i]) ? h.domain : "part";
    flushMarks();
  };
  /** 退出快捷工具：手势开着 = 取消这一下（endGesture 一起退出）；④ 等着没按下 = 退出、预选和标记收起。 */
  const exitShortcut = (why?: string): void => {
    if (g) { endGesture("cancel", why); return; }
    if (!st.shortcutTool) return;
    assist = null; hot = null;
    marks = { m: null, gs: [], hint: null };
    set({ shortcutTool: null, preselect: null, snap: null, guides: [], hint: why ?? "" });   // 快捷工具悬停时说的话一起收掉
    hDirty = true;
    set({ keys: keysNow() });
  };

  return {
    phonologyOf: (id) => ({ ...DEFAULT_PHONOLOGY, ...tools.get(id)?.phonology }),
    premise: (id) => premiseOf(id, "mode"),
    quickActions() { return tools.get(st.shortcutTool ?? st.tool)?.mode?.quickActions ?? []; },
    shiftMeaning() {
      if (g) return g.gesture.shift ?? null;
      const mode = tools.get(st.shortcutTool ?? st.tool)?.mode;
      if (!mode) return null;
      if (mode.shift !== undefined) return mode.shift;
      return mode.kind === "select-and-gizmos" || mode.kind === "immediate-selection-command" ? SHIFT_ADDS : null;
    },
    get state() { pullHandles(); return st; },
    get marks() { pullHandles(); return st; },
    setTool(id) {
      if (!open) throw new Error("ToolBase: closed");
      if (!tools.has(id)) throw new Error(`setTool: no tool ${id}`);
      modeOf(id);   // 没有模式工具的变体的工具类型上不了左栏
      exitShortcut();
      if (id !== st.tool) { closeAfter(); hot = null; hDirty = true; setCustom(null); setAxisEditing(false); dropGuard(); }   // 换工具 = 马后炮收回、手柄跟着换、改过的轴没了
      origin.reset();   // 进一把工具时已有的选区 = 照常出把手
      set({ tool: id, hint: "", preselect: null, selectionWindow: null });
      set({ keys: keysNow() });
    },
    enterShortcutTool(id, at, how, entry) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      if (!tools.has(id)) throw new Error(`enterShortcutTool: no tool ${id}`);
      if (g) return;   // 手势里进不了快捷工具
      const variant = tools.get(id)!.shortcut;   // 不写 state.tool（模式工具不动），只记在 state.shortcutTool
      if (!variant) { set({ hint: "这个工具没有快捷工具的做法" }); return; }
      if (assist) exitShortcut();   // 等着下一下按下的助残 gizmo 先退出
      {   // 工具的前提（底座自带的「③ 要有选区」排在工具自己声明的前面）：没满足 = 进不去，交出工具护栏的内容；④ 等着的那一把先退出
        const no = premiseOf(id, "shortcut");
        if (no) { exitShortcut(); raiseGuard(id, "shortcut", no); return; }
        dropGuard();   // 进了快捷工具 = 上一条工具护栏收
      }
      if (variant.kind === "direct-command") {   // ④ 对象 = 下一下按下的图元：进来不起手
        if (id === st.tool) { exitShortcut(); return; }   // 手上的模式工具就是它：什么都不变
        closeAfter(); hot = null; hDirty = true;
        if (st.selectionWindow) set({ selectionWindow: null });
        set({ shortcutTool: id, hint: "" });
        hoverAt(at);
        return;
      }
      exitShortcut();   // ③：等着 ④ 时按了 ③ 的键 = 先退出那一把
      hot = null;
      if (shortcutEntryOf(entry) === "gizmo") {   // 「出把手」（UX 表第 41 件）：不起手，出助残 gizmo，等下一下按下
        closeAfter();
        if (st.selectionWindow) set({ selectionWindow: null });
        assist = { how }; hDirty = true;
        set({ shortcutTool: id, preselect: null, snap: null, guides: [], hint: assistHandlesOf(id) ? `${handlesSay(assistHandlesOf(id)!.family, assistHandlesOf(id)!.purpose).replace(/；.*$/, "")}；点别处 = 退出` : "拖一下 = 从按下的那一点起手；点一下 = 退出" });
        set({ keys: keysNow() });
        return;
      }
      startMotion = pickedMotion(id, "shortcut");   // 键盘起手（G / R / S / E……）：最近一次点选点中的是镜出来的那一半 = 手势在那一半上算，和把手一样（2026-12-09 以前照存着的那一半，拖的方向反了）
      try {
        const gesture = variant.start(ctxOf(undefined, id), at, how);
        flushMarks();
        if (!gesture) return;
        if (id !== st.tool) set({ shortcutTool: id });
        openGesture(gesture, id, at, true);
      } finally { startMotion = null; }
    },
    exitShortcutTool() { if (!open) throw new Error("ToolBase: closed"); exitShortcut(); },
    axisEdit(on) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      const want = on ?? !axisEditing;
      if (!want) { if (axisEditing) { setAxisEditing(false); set({ hint: "不改轴了" }); } return; }
      if (g) { set({ hint: "做完这一下再改轴" }); return; }
      if (st.shortcutTool) { set({ hint: "快捷工具里不能改轴" }); return; }
      const th = tools.get(st.tool)?.mode?.handles;
      if (!th?.alignTo || !("orient" in optionsOf(st.tool))) { set({ hint: "这把工具没有能改的轴（变换、复制才有）" }); return; }
      if (!axisTarget()) { set({ hint: "先选点、边、面，才有轴可改" }); return; }
      setAxisEditing(true);
      set({ hint: "改轴：点一个点 = 中心挪过去；点一条边 = 一根轴顺着边；点一个面 = Z 沿法向；拖中心 = 挪；拖环 = 转；Esc = 不改" });
    },
    dropCustomFrame(which) {
      if (!open) throw new Error("ToolBase: closed");
      if (!custom) return;
      const f = custom.frame;
      setCustom(which === "orient" ? { origin: f.origin, axes: null } : { origin: null, axes: f.axes });
    },
    shortcutEntry() { return st.shortcutTool === null ? null : assist ? "gizmo" : "atCursor"; },
    retypeLast() {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      if (g) { if (g.again !== undefined) endGesture("cancel"); return; }   // 正在给上一步打数 = 退出；别的手势里不管
      const k = kept;
      if (k && (doc.gestureOpen || doc.topHistoryStep() !== k.step || layerPath().join("/") !== k.layer)) kept = null;
      if (!kept || !k) { set({ hint: "给上一步打数：上一步不是拖出来的（或者那把工具不收打数），没有可改的" }); return; }
      const step = doc.reopenGesture();
      if (!step) { set({ hint: "给上一步打数：这一步打不开，没改" }); return; }
      g = { ...k.g, step, mark: 0, waiting: true, keyed: true, comments: [], again: k.step, fresh: k.typing !== null, changed: false };
      axis = k.axis; hDirty = true; ctrlHeld = false; altHeld = false;
      set({ once: k.once });
      set({ gesture: { tool: g.tool, phase: "wait", keyed: true, usesLock: false, again: true }, typing: k.typing, locks: locksOf(), snap: null, guides: [], preselect: null });
      // 元婴重新打开的样子 = 那一步做之前（手势工单，2026-12-15）：照留着的那一下手势马上重跑一帧，画面 = 落定时的样子（人打第一个字时走的也是这一条）
      rerun();
      if (!g) return;   // 重跑没成 = 取消了：原来那一步原样回来，提示行是为什么
      g.changed = false;   // 到这里什么都没动：这时确定 = 当取消办
      set({ hint: `给上一步打数（${g.gesture.label}）：打数、X / Y / Z 换方向；回车 / 点一下 = 确定，Esc / \` = 不改` });
      set({ keys: keysNow() });
    },
    setOption(group, key, value) {
      if (!open) throw new Error("ToolBase: closed");
      if (g && noScene()) return false;   // 手势开着才会补帧：造不出上下文 = 手势取消了，照没有手势办
      if (!g || optionGroup(g.tool, key) !== group) return false;   // 实心：常驻，交互内核写配置
      set({ once: { snap: st.once?.snap ?? null, options: { ...(st.once?.options ?? {}), [key]: value } } }); rerun(); return true;   // 空心：只管这一下
    },
    setSnap(on) {
      if (!open) throw new Error("ToolBase: closed");
      if (g && noScene()) return false;
      if (!g) return false;   // 实心：常驻，交互内核写配置
      set({ once: { snap: on, options: st.once?.options ?? {} } }); rerun(); return true;   // 空心：只管这一下
    },
    snapNow() { return snapNow(); },
    pointer(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      const liftIfHeld = (at: PointerSample): void => { if (g && !g.waiting) lift(at); };
      const hover = (): void => hoverAt(e);
      device = e.device;
      if (e.kind !== "cancel" && e.kind !== "leave" && !inWindow(e)) lastSample = e;
      if (g && g.again !== undefined) {   // 给上一步打数：光标冻在落定那一刻，挪鼠标不重算；按下 = 确定（同手势里「点一下 = 定」，user 12-07），右键 = 不改
        if (e.kind === "press") { endGesture("commit"); spent = true; }
        return;
      }
      switch (e.kind) {
        case "cancel": spent = false; endGesture("cancel"); under = "none"; set({ preselect: null }); set({ keys: keysNow() }); return;
        case "leave": if (g) { if (!g.waiting) lift(e); return; } endGesture("cancel"); under = "none"; set({ preselect: null }); set({ keys: keysNow() }); return;   // 等着的时候移出画布 = 接着等
        case "hover": if (g) { if (g.waiting) { g.last = e; rerun(); } return; } hover(); return;   // 等着的时候不按着挪（笔轻按着找）= 照样递 frame
        case "press": spent = false; if (g?.keyed && g.waiting) { pressAgain(e); spent = true; } return;   // 键盘起手：按下 = 在按下那一点落定（不等抬起）
        case "tap": if (spent) return; if (g) { if (g.waiting) { if (onLastPress(e)) { endGesture("commit"); return; } pressAgain(e); liftIfHeld(e); } return; } begin(e); liftIfHeld(e); return;   // 点 = 在按下那一点按下再抬起；等着的时候再点最后那个点 = 完成
        case "dragStart": if (spent) return; if (g) { if (g.waiting) pressAgain(e); return; } begin(e); return;
        case "drag": if (spent) return; if (g) { if (!g.waiting) { g.last = e; rerun(); } return; } hover(); return;   // 起不了手势的那一下拖 = 照旧悬停
        case "release": if (spent) return; if (g && !g.waiting) lift(e); return;
        case "repress": if (spent || !g || g.waiting || g.keyed) return; repress(e); return;
      }
    },
    key(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      if (e.key === "Control" || e.key === "Meta") {   // 手势中按住 Ctrl = 这一下吸附反过来、松开复原（对齐的空心，键鼠快捷那一行）
        const down = e.kind === "down";
        if (!g || down === ctrlHeld) return;
        ctrlHeld = down;
        const on = !snapNow(), extra = g.gesture.ctrlSnap ?? {}, opts = { ...(st.once?.options ?? {}) };
        if (on && down && !snapsNow(deps.snapLock())) Object.assign(opts, extra);   // 总开关关着、Ctrl 把它临时打开：盖上这个手势写的 ctrlSnap（旋转 = 取整也开）
        else for (const k of Object.keys(extra)) delete opts[k];   // 松开 Ctrl / 关掉：拿掉
        set({ once: { snap: on, options: opts }, hint: `这一下吸附${on ? uiText("开", "On") : uiText("关", "Off")}` }); rerun(); return;
      }
      if (e.key === "Alt") {   // 手势中按一下 Alt = 切手势写的 altToggles 那一格，只管这一下（照 Blender 膨胀 / 收缩拖着时 Alt 切等厚；2026-12-08）。认按下的那一刻，不认按着
        const down = e.kind === "down";
        if (!down) { altHeld = false; return; }
        if (!g || altHeld) return;
        altHeld = true;
        const key = g.gesture.altToggles;
        if (!key) return;
        const cur = (st.once?.options[key] ?? optionsOf(g.tool)[key]) === true;
        set({ once: { snap: st.once?.snap ?? null, options: { ...(st.once?.options ?? {}), [key]: !cur } } }); rerun(); return;
      }
      if (e.kind !== "down") return;
      if (!g) return;
      const k = e.key.toLowerCase();
      if ((k === "x" || k === "y" || k === "z") && !e.mods.ctrl && !e.mods.alt) {   // 打了数字之后也算锁轴，数字留着（user 12-07：「我希望能够x之后反悔y」；单位里没有 x、y、z，乘只认 * ×）
        const F = frameOf();
        axis = axisPress(axis, { key: k as AxisKey, shift: e.mods.shift, dir: F[k as "x" | "y" | "z"], ref: k });
        set({ locks: locksOf() }); rerun(); return;
      }
      if (!g.gesture.typed) return;
      if (e.key === "Backspace") { g.fresh = false; const t = (st.typing ?? "").slice(0, -1); set({ typing: t === "" ? null : t }); rerun(); return; }
      if (TYPED.test(e.key)) { const head = g.fresh ? "" : st.typing ?? ""; g.fresh = false; set({ typing: head + e.key }); rerun(); }
    },
    confirm() {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      if (!g) return;
      if (st.typing !== null && !(g.again !== undefined && !g.changed)) rerun();   // 给上一步打数、重新打开之后什么都没动：不重跑，下面当取消办
      endGesture("commit");
    },
    cancel() {   // 改轴的取消分两层（UX 表第 76 件）：手势里 = 只取消这一下（改过的轴留着；改轴的那一拖 = 退回拖之前）；没手势 = 先丢等着改轴、再丢改过的轴
      if (!open) throw new Error("ToolBase: closed");
      if (g) { const before = g.axisBefore; endGesture("cancel", "取消了这一下"); if (before) { setCustom(before.frame); set({ hint: "没改轴" }); } return; }
      if (st.guard) { set({ guard: null }); return; }   // 工具护栏亮着：取消只收它
      if (axisEditing) { setAxisEditing(false); set({ hint: "不改轴了" }); return; }
      if (custom && !st.shortcutTool) { setCustom(null); set({ hint: "改过的轴丢掉了：朝向、变换中心回到右下角选的那一档" }); return; }
      exitShortcut("退出了快捷工具");
    },
    secondary(at) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      device = at.device;
      if (g && g.again !== undefined) { endGesture("cancel"); return; }   // 给上一步打数时的右键 = 不改
      secondary(at);
    },
    context(at, pick) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return;
      if (g) return;
      if (st.shortcutTool) { exitShortcut("退出了快捷工具"); return; }   // ④ 等着时按右键 = 退出（照 Blender：右键取消），不弹
      if (!pick && !hasCell(at)) return;   // 屏外右键：不弹（清单里右键一行不靠指着，照弹）
      const f = modeOf(st.tool).context ?? deps.context;
      // pick = 点中的是什么已经知道了（清单里右键一行；2026-12-07 UX 表第 102 件）：这一次的拾取一律交它，不在画布上拾取，菜单和画布上右键同一个部件一样
      const ctx = pick ? { ...ctxOf(), pick: () => pick.hit } : ctxOf();
      const r = f ? f(ctx, at) : null;
      flushMarks();
      if (r?.first?.length) {   // 弹之前先跑的一步（先只选点中的那一个）：一步、进撤销；被拒 = 不弹、提示行说为什么
        const step = doc.beginGesture(uiText("选", "Select"));
        try { for (const c of r.first) step.appendCall(c); step.publishFrame(); step.commit(); }
        catch (e) { if (step.open) step.cancel(); set({ hint: `没做成：${(e as Error).message}` }); return; }
      }
      const bands = r ? layoutContextMenu(r) : [];   // 排成几栏归中心表（context-menu.ts；2026-12-02 胶囊退役）
      set({ selectionWindow: r && bands.length ? { n: ++windowN, x: at.x, y: at.y, where: r.where, on: r.on, bands } : null });
    },
    keyItems(at, action) {
      if (!open) throw new Error("ToolBase: closed");
      if (noScene()) return null;
      if (g || !deps.keyItems) return null;
      return deps.keyItems(ctxOf(), at, action);
    },
    gestureKey(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (g && noScene()) return false;
      if (e.kind !== "down" || !g || st.typing !== null || !g.gesture.key) return false;
      if (!g.gesture.key(ctxOf(), e.key.toLowerCase(), e.mods)) return false;
      rerun();
      return true;
    },
    gestureWheel(notches, mods) {
      if (!open) throw new Error("ToolBase: closed");
      if (g && noScene()) return false;
      if (!g || !g.gesture.wheel) return false;
      if (!g.gesture.wheel(ctxOf(), notches, mods)) return false;
      if (notches !== 0) rerun();
      return true;
    },
    dismissGuard() { if (!open) throw new Error("ToolBase: closed"); dropGuard(); },
    layerChanged() { if (!open) return; pickMemo = null; picked = null; hDirty = true; follow.align(); },
    cursor() {
      const c = { changed: null as Set<ToolField> | null };
      cursors.add(c);
      let first = true;
      return {
        take() { pullHandles(); if (first) { first = false; c.changed = new Set(); return null; } const out = c.changed!; c.changed = new Set(); return out; },
        close() { cursors.delete(c); },
      };
    },
    close() { if (!open) return; endGesture("cancel"); open = false; follow.stop(); hdc.close(); cursors.clear(); },
  };
}
