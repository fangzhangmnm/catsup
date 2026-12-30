// src/user-space/tools/tool.ts —— 工具类型和它的变体（ToolClass；2026-12-02 以前叫 Tool，一把工具 = 一个模块）（大刀第三十八刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十八刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 工具只交命令调用，不碰 document：开手势、每帧退回重跑、发布、落定、取消全归底座（base.ts）。工具不留跨两次手势的东西。
// 读到的是什么样子（统筹 11-26 批，全部工具一个规矩）：
//   · frame / typed 里读到的，永远是这个手势开头的样子（真身），不是上一帧的预演——底座先退回记号、再问工具。
//   · 没在手势里的时候（hover、begin）读到的是现在的样子。
//   · 真需要预演之后的样子，自己照交出去的调用算，不向底座要；碰到这种情况先报统筹。
// 两步的手势（大刀第四十刀，统筹 11-26 批：拉出要「抬起时说还没完」）：ToolGesture 加两个可选的口 lift / press。
//   · 抬起时底座照常重算最后一帧，再问 lift：交 true = 还没完——不落定，state.gesture.phase 记成 "wait"；接着没按着的移动照样递 frame，
//     再按下（笔照旧轻按找、重按才算）先递 press 再递 frame，再抬起再问一次 lift；移出画布不落定；Esc / 换工具 / 指针取消 = 取消，回车 = 落定。
//   · 进等着的那一刻底座清掉打的字（统筹 11-26 定）：每一步各打各的数，上一步没用上的数不留到下一步当别的量用。
//   · 不写 lift 的工具行为不变：抬起就落定（选择、移动、旋转、缩放、删除都不写）。
//   · 全局规则归底座（UX 表第 3 件，2026-11-30）：笔抬起 = 全部落定（lift 交什么都不管）；再点一下最后那个点 = 完成（不问 press）。工具不写这几样。
//     笔按住当中又重按了一下（2026-12-02）：底座问 more，没有下一步 = 在重按那一点落定。写了 lift 的工具配一个 more（只问不改）。
// 手势里的右键（第四十一刀「底座补齐」，接口统筹定、已报 user）：ToolGesture.secondary。底座收到右键 → 先退回记号问它：交回一串调用 = 照它落定
//   （挤出的「原地留下」、拉出的「直接落定」）；没有这个口或者交回 null = 取消这一下。不在手势里的右键不归底座（菜单那一层）。
// 落定后的提示（第四十一刀）：ToolGesture.settled。底座落定之后叫一次，comments = 这一步里每条命令说的话（第四十九刀：以前是每条命令交回的东西；照交出去的那串调用的先后攒起来）；
//   只许交回一句提示进提示行——这里不能再叫命令、不能写数据（ctx 只读，ctx.hint 在这里不起作用，用返回值）。没落定（什么都没交 / 取消）不叫。
// 操纵手柄（大刀第四十二刀，接口统筹 11-26 定）：ModeToolVariant.handles = 这把工具挂哪一家把手（不写 = 没手柄）。什么时候出、朝哪、按在哪个把手上、这一帧画什么全归底座；
//   工具只从 ctx.grip 读这一下的锁（按在把手上 = 对选区做、锁那根轴 / 那个面；中心 = 这把工具的默认做法）。
// 配置（统筹 11-26）：config.options = 这把工具在配置表（src/controller/tool-options.ts）里那一行现在的值；这一刀只有默认值，改过的值以后住工作台。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { EditorScene } from "../../../lib/editor-scene/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import type { AreaHit, AreaRule, ExtraSnapTargetHit, ExtraSnapTargets, PickDomain, PickHit, ScreenArea } from "../../systems/pick/index.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import type { ScreenIndex } from "../../derived-data/screen-index/index.ts";
import type { ElementRef } from "../../derived-data/snap-target/index.ts";
import type { FinalSurfaceHit } from "../../derived-data/final-surface-hit/index.ts";
import type { FaceRange } from "./face-region.ts";
import type { AxisConstraint } from "../../controller/axis-constraint.ts";
import type { FieldDef, OptionDef, OptionValue } from "../../controller/tool-options.ts";
import type { CustomFrame, Grip, HandleFamily, HandleGizmo, ToolHandles } from "./handles.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

import type { Device, Motion, Phonology } from "../input-abstraction/index.ts";
export type { Device, Motion } from "../input-abstraction/index.ts";
export interface Mods { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }
/** 输入抽象层要的那几栏 + 工具要的度量（原样事件就是这个形状；src/user-space/input-abstraction 分好之后加上 clicks / motion = PointerSample）。 */
export interface RawPointerSample {
  readonly x: number; readonly y: number;
  readonly pf: PointerFrame; readonly vp: Viewport;
  readonly device: Device;
  /** 笔的压力 0..1。留给画笔和以后在 3D 里新发明的、要按压力连续变化的手势。
   *  **不许拿它判重按**：重按是输入抽象层判好交出来的笔的手势（按下、「重按」这一下；判法只在 controller/hard-press.ts），工具和底座只认那几个事件（user 2026-12-02）。 */
  readonly pressure: number;
  readonly t: number;
  readonly mods: Mods;
}
/**
 * 一个指针样本：屏幕坐标、这一刻的度量和视口、设备、压力、按着的修饰键、连着点了几下（双击 = 2）、这一下是点还是拖。
 * motion（UX 表第 2 件，2026-11-30）：输入抽象层分好的——"tap" = 没走出点按容差就抬起（位置是按下那一点），"drag" = 走出了；悬停、移出、键盘起手 = null。
 *   底座只在分清之后才起手势，所以 begin 拿到的 at.motion 已经是定了的：工具照它分点和拖，不自己量容差。
 */
export interface PointerSample extends RawPointerSample {
  readonly clicks: number;
  readonly motion: Motion;
  /** 写了 = 这一下指在页面的一扇浮窗里（参考窗），值 = 指着的颜色 "#rrggbb"，null = 那里是透明的；位置（x、y）这时没有意思，底座当它在屏外。
   *  只递给吸管（交互内核的 colorFromWindow）；怎么取、松手之后怎么样归吸管，和指在模型上同一个手势。 */
  readonly windowColor?: string | null;
}
/** 吸附 / 拾取的标记：at = 那一点（世界坐标）；kind = 吸到哪一类（标记的颜色）；on = 这一下吸到 / 拾到的是这一层的哪个点、边、面（拾取高亮画它；UX 表第 6 件）。 */
export interface SnapMark { readonly at: Pt3; readonly kind: string; readonly on?: ElementRef | null }
/**
 * 提示行上的一格（UX 表第 6 件，2026-11-30；手势基座讨论收束第 5 条：状态栏提示跟着光标下面是什么变、显示按键）：keys = 按什么（「点」「拖」「Shift 点」「G」「X Y Z」），
 * does = 做什么。按什么用这几个词：点 / 拖 / 双击 / 三击 / 右键（壳在没有右键的设备上不写右键那几格）+ 修饰键 + 键名；键名照键表（src/controller/keymap.ts）写。
 */
export interface KeyHint { readonly keys: string; readonly does: string }
/** 光标下是什么（提示行查工具的表用）：这一层自己的点 / 边 / 面，别的部件，什么都没有。 */
export type Under = "point" | "edge" | "face" | "part" | "none";
/** 一把工具的提示表：光标停在什么上面时，按什么做什么。any = 不管光标下是什么都有的那几格（排在后面）。底座照这一刻的预选（没有就照拾取）挑一行，再拼上全局的键。 */
export type ToolKeys = Readonly<Partial<Record<Under | "any", readonly KeyHint[]>>>;
export interface Guide { readonly a: Pt3; readonly b: Pt3; readonly axis: "x" | "y" | "z" | null }
/** 从中心到光标的那条线（缩放、旋转、倒角这类「离中心多远 / 绕中心转多少」的量法用；Blender 同样画）：光标那一点取在过中心、垂直于光标视线的平面上。
 *  2026-11-30 Claude Opus 5.5（user 11-30「对齐中心不对」：原来看不见量法用的中心在哪）。 */
export function centerLine(s: PointerSample, center: Pt3): Guide {
  const r = s.pf.ray(s.x, s.y, s.vp), dd = r.dir.x * r.dir.x + r.dir.y * r.dir.y + r.dir.z * r.dir.z || 1;
  const t = ((center.x - r.origin.x) * r.dir.x + (center.y - r.origin.y) * r.dir.y + (center.z - r.origin.z) * r.dir.z) / dd;
  return { a: center, b: { x: r.origin.x + r.dir.x * t, y: r.origin.y + r.dir.y * t, z: r.origin.z + r.dir.z * t }, axis: null };
}
/** 世界里的外框（lo、hi）的八个角（钉在三维位置上的页的 extent 用）。 */
export function boxCorners(lo: readonly number[], hi: readonly number[]): Pt3[] {
  const out: Pt3[] = [];
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) out.push({ x, y, z });
  return out;
}
/** 方向 d 是坐标架 F 的哪根轴（正反都算；都不是 = null）。底座给锁起名、工具给锁轴线上色，都问这一处。 */
export function axisNameOf(d: Pt3, F: { readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 }): "x" | "y" | "z" | null {
  const L = hypot(d.x, d.y, d.z) || 1;
  for (const k of ["x", "y", "z"] as const) { const a = F[k]; if (Math.abs(d.x * a.x + d.y * a.y + d.z * a.z) / (L * (hypot(a.x, a.y, a.z) || 1)) > 1 - 1e-9) return k; }
  return null;
}

/** 工具能问到的全部（做窄：老的 ToolCtx 六十来个口不照列；要加先报统筹）。 */
export interface ToolCtx {
  readonly reader: AssetReader;
  /** 依赖图（派生数据，只读）：谁指着谁、几样东西指着它（部件引擎工单第 7 刀：右键的「做成唯一」只在别处还有人摆着那个定义时出）。 */
  readonly dependency: DepReads;
  readonly sceneGuid: Guid;
  /** 编辑器场景读出来的（选了哪些部件）。读不出来的时候底座不造上下文（工具里不用想这一种）。 */
  readonly scene: EditorScene;
  /** 现在在哪一层（工作台的视图里那一格；上岸表第 125 件）：从根下来的一串部件的 guid，[] = 根。 */
  readonly layerPath: readonly string[];
  /** 进到 / 退到 path 那一层 = 写视图（不是命令、不进撤销）。 */
  setLayerPath(path: readonly string[]): void;
  /** 现在这一层是哪一样东西（读法只有 src/user-space/interaction/active-path.ts 一处，场景读得出来时一定走得通）。 */
  readonly layer: Guid;
  /** 这一层的 Selection：这一层自己的图元（行号），和选着的直接部件（guid，照主人的部件清单的先后；问「选」的 selectionAt；部件引擎工单第 6 刀）。 */
  readonly selection: { readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[]; readonly parts: readonly string[] };
  /** 现在这一层摆在世界里的矩阵（3 × 4，occurrence 的表上 activePath 那一行的 matrix；藏着的照样有行、照样交）。
   *  这条路上没有这一行 = null（不编一个单位阵）。第五十三刀加（统筹 11-26：工具要这一层的矩阵就问表，不走一遍文件）。 */
  activeMatrix(): Float64Array | null;
  /** 从根下来的这一条路上那一份摆在世界里的矩阵（3 × 4；occurrence 的表，同 activeMatrix）。没有这一行 = null。变换这一族问选着的部件摆在哪（第 6 刀）。 */
  matrixAt(path: readonly string[]): Float64Array | null;
  /** 点中的这一样（这一层自己的点、边、面）画在世界里用的矩阵（2026-12-09，修改器收尾）：点中的是存着的那一次出现 = 这一层摆在世界里的矩阵；
   *  是修改器算出来的那一次出现 = 乘过它的位移换算的那一个（规矩在 src/systems/to-stored，工具不读位移换算）。一刀里每个刀点各自换（刀点可以落在两半上）。
   *  不是这一层的、这一层没有行（根照单位阵）以外问不到 = null。 */
  occurrenceMatrix(hit: { readonly motion?: Float64Array | null }): Float64Array | null;
  /** 拾取和吸附读的那一份世界 + 这台相机下的屏幕索引。 */
  world(): SnapWorld;
  index(pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  /** 拾取（src/systems/pick）：容差按手感表。 */
  pick(at: PointerSample): PickHit | null;
  /** 带上工具自己的吸附对象（extraSnapTargets；user 2026-12-02 定的名字）：这一下手势里还没落进网格的点、线段、三角形（现在只有刀的刀点）。
   *  它们和世界里的一起参赛，规矩全在拾取里（src/systems/pick 的 ExtraSnapTargets）；点中了交哪一种、第几个。 */
  pick(at: PointerSample, extraSnapTargets: ExtraSnapTargets): PickHit | ExtraSnapTargetHit | null;
  /** 自由建模的吸附（src/systems/snap/freeform）：moving 里的点不算。 */
  snapFreeform(at: PointerSample, moving: { has(p: ElementRef): boolean }, /** 拿着的部件（路径）：给了 = 别的部件里的几何也吸，拿着的不吸自己（UX 表第 70 件）。 */ held?: readonly (readonly string[])[]): { p: Pt3; kind: string; on?: ElementRef } | null;
  /** 锁（底座管：X / Y / Z 键）。 */
  readonly lock: AxisConstraint;
  /** 这一下按在哪个手柄把手上（底座管）：null = 没按在把手上，照常走选法。 */
  readonly grip: Grip | null;
  /** 改过的轴（底座管，UX 表第 76 件）：这把工具的配置里有朝向那一格、又改过轴才有；没有 = 照规则档。手柄的原点和轴、变换绕的那一点都要照它（自由建模 = freeformGizmo 读）。 */
  readonly customFrame?: CustomFrame | null;
  /** 这一下吸不吸（自由建模挪 / 转 / 缩 / 挤出问）：规矩在立场表 controller/stance.ts snapsNow（只看右上角吸附锁钮；2026-11-30 起 Shift 不再管吸附），工具不自己算。 */
  snaps(at: PointerSample): boolean;
  /** 这把工具在配置表里的那几项：options = 配置表（src/controller/tool-options.ts）里这把工具那一行现在的值，表里没有这把工具 = 空。 */
  readonly config: { readonly options: Readonly<Record<string, string | number | boolean>> };
  hint(text: string): void;
  mark(m: SnapMark | null): void;
  /** 框选 / 套索这一刻在屏幕上的样子（画布本地 CSS 像素，一圈折线；页面画虚线）。不叫 = 这一帧没有。 */
  area(pts: readonly { readonly x: number; readonly y: number }[] | null): void;
  /** 框进区域的这一层自己的点 / 边 / 面（遮挡同单击；拾取范围照这把工具那一行的点 / 边 / 面三个开关）。at = 这一下的样本（拿它的度量和视口）。 */
  /** rule：inside = 整个进来才算（框选、套索，不写 = 这个）；touch = 刷到就算（刷选）。 */
  pickArea(area: ScreenArea, at: PointerSample, rule?: AreaRule): { readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[] };
  guides(g: readonly Guide[]): void;
  /** 预选（preselect；名字 user 11-30 定）：没按下时，这一下按下去会作用在谁（光标下的图元或部件）。只在 hover 里叫；不叫 = 这一刻没有。怎么画归画风（src/view/highlight-aux.ts）。 */
  /** 画笔这一下写进 image_mapping 的哪一项（paint target，工作台的视图；绘制工单第 22、25 刀）。 */
  readonly paintTarget: string;
  /** 画笔落在 paint target 那张 image 的哪个图层（点着的图层的 id，大纲窗的图层页点的；绘制工单第 33 刀）。null = 没有画、或者照最上面的那一个（paint.stroke 不给 layer）。 */
  readonly paintLayer: number | null;
  /** 一条射线（这个定义自己的坐标，米）打在它最后那一份表面的哪里（derived query「最后那一份上的落点」，src/derived-data/final-surface-hit；绘制工单第 25 刀：画笔把屏幕上的线落到表面上）。
   *  没打中 = null。别的东西挡没挡着、是哪一份部件不在这里。 */
  /** column 给了 = 顺手交落点在这一列 UV 上取哪个 texel（整数的格号，和画面上取的是同一格；吸管用），和那里一个 texel 在空间里实际多长（像素笔用；那张面在这一列上没有位置 = null）。 */
  surfaceHit(asset: Guid, ray: { readonly origin: readonly [number, number, number]; readonly dir: readonly [number, number, number] }, column?: string): (FinalSurfaceHit & { readonly texel?: readonly [number, number] | null; readonly texelLength?: number | null }) | null;
  /** 从一张存着的面出发的一片面（存着的面；油漆桶的「范围」，绘制工单第 65、84 刀）。多大、停在哪些边上 = FaceRange（./face-region.ts）；棱照修改器算过之后的认 = 画面上看到的棱。
   *  走法归管这一层的图元的那一家引擎。说不出 = null。 */
  faceRegion(face: number, range: FaceRange): readonly number[] | null;
  /** 最近一次指针在画布上的样本（悬停、按下、拖都算；没有过 = null），位置是那一下的，相机和视口是现在的。前提、弹窗这类没有指针递进来的地方要看相机和视口时读它（「创建画布」照现在的视口推荐密度；绘制工单第 25 刀）。 */
  lastPointer(): PointerSample | null;
  preselect(hit: PickHit | null, /** 按下去会对它做什么：不写 = 选上 / 对它做（浅蓝）；remove = 会删掉、溶掉它（红；橡皮、溶解橡皮）。颜色归画风，意思归交互（2026-12-03，user「橡皮和溶解橡皮应该和刀一样悬浮的是红的吧，理一下颜色语义」）。 */ does?: "remove"): void;
}
/** 右键弹出的一项（格子里的一格，或「更多 ›」点开的菜单里的一行）：calls 在人点它的那一刻才算（选区可能已经被前一下改过）；
 *  action = 交给壳去做的动作（全选 / 全不选 / 反选：选不选得中要照摆放表，工具读不到），有它就不看 calls；disabled = 灰着；
 *  children = 点开一组（格子里的一格 = 点开弹出菜单；菜单里的一行 = 一层子菜单）。只认一层：children 里的 children 不看。
 *  排在哪一栏、哪一档、什么选区下推荐，不写在项上，照 id 查中心表（src/user-space/tools/context-menu.ts CONTEXT_TABLE；2026-12-02 胶囊退役）。 */
export interface SelectionWindowItem { readonly id: string; readonly label: string; /** 做的时候提示行、历史、小窗标题里的叫法；格子上的字太短、离开菜单看不懂时写（×2 → 贴图密度 ×2）。不写 = label。 */ readonly stepLabel?: string; readonly icon?: string; readonly hint?: string; readonly disabled?: boolean; readonly action?: string; calls?(): readonly ApiCall[]; /** 马后炮（UX 表第 43 件，2026-12-02）：calls 跑出来的那一步落定之后叫一次，交回能回头改的参数；没有 = 不出马后炮。 */ lastStepEdit?(): LastStepEdit | null; /** 跑之前先填参数（绘制工单第 20 刀，2026-12-12）：写了 = 点这一项不直接跑 calls，交互内核照交回的这一份开一扇弹窗（开着时改一格就照 changed 重跑预演，确定落定、取消像没做过；src/user-space/interaction/dialog.ts）。和马后炮同一个形状；changed 每次都在「回到打开那一刻的样子」之后叫。交回 null = 这一次不用填，照常跑 calls。 */ dialog?(): LastStepEdit | null; /** 这一项要用到的画（2026-12-30）：写了 = 交互内核先把它们解开，再问 dialog、再跑 calls（src/user-space/interaction/ready-images.ts）。 */ images?(): readonly Guid[]; /** calls 跑完（没被拒）之后叫一次：写视图这类不是命令的事（新建子物体之后进到它里面；部件引擎工单第 7 刀）。命令可能自己说了做不了，这里先看文档现在的样子再做。 */ afterDone?(): void; readonly children?: readonly SelectionWindowItem[]; /** 点完弹出不关（扩一圈、缩一圈可以连按）。 */ readonly keepOpen?: true }
/** 右键点在哪（UX 表第 4 件；手势基座讨论第三节）：selection = 点在选着的东西上（对选区）；unselected = 点在没选着的图元 / 部件上（先只选它再弹，user 11-30 定「甲」）；
 *  empty = 点在空处（对这一层 / 场景；选区不动）。 */
export type ContextWhere = "selection" | "unselected" | "empty";
/** 右键点中的是什么（UX 表第 42 件；user 11-30「点击不同图元，孩子，或者空地（=自己）的context menu应该分开来」）：下面的上下文菜单照它分三份。
 *  element = 这一层自己的点、边、面；child = 这一层的孩子（部件）；self = 空处，也就是这一层自己。和 ContextWhere 是两件事：那一个管弹之前先不先选上，这一个管菜单装什么。 */
export type ContextTarget = "element" | "child" | "self";
/** 选区的指纹（2026-12-02，user「根据选区意图推断，抽象一个规则出来」）：右键这一下作用在哪一种东西上。中心表照它挑编辑那一栏的推荐格。
 *  只有一种图元选着 = 那一种；几种混着 = 点中的那一种；点在部件上 = part；空处 = none。 */
export type ContextFingerprint = "point" | "edge" | "face" | "part" | "none";
/** 右键弹出的东西（2026-12-02 胶囊退役）：items = 各家交的项（选择那一类、不分引擎的、这一层的引擎挂的），排成哪几栏由中心表定（context-menu.ts layoutContextMenu）。
 *  on = 点中的是什么；fp = 选区的指纹；first = 弹之前先跑的一步（where = unselected 时先只选点中的那一个）。 */
export interface ContextPopup { readonly where: ContextWhere; readonly on: ContextTarget; readonly fp: ContextFingerprint; readonly first?: readonly ApiCall[]; readonly items: readonly SelectionWindowItem[] }
/** 排好的一栏（编辑 / 选择 / 这一层）：格子一行四格，按顺序往下排；null = 空着的格（推荐格不够时留着位置）。recommended = 推荐格（照选区换的那几格）。 */
export interface ContextBand { readonly title: string; readonly cells: readonly (ContextCell | null)[] }
export interface ContextCell { readonly item: SelectionWindowItem; readonly recommended?: true; /** 带 children 时点开是同样的格子（不是文字菜单；「更多编辑」）。 */ readonly childrenAsGrid?: true }

/**
 * 工具类型（tool class）和工具类型变体（tool class variant）。名字 user 2026-12-02 定；结构 user 同日「可以」。
 *   · 工具类型：一种叫得出名字的操作在界面上的做法（挤出、刀、环切、移动）。配置组、图标、名字都跟着工具类型的 id。
 *   · 工具类型变体：同一个工具类型在某一种寿命下的那一份。同一个工具类型的变体做同一件事、用同一行工具选项，不同的只是活多久、对象从哪来。
 *     一个工具类型有一到两个变体：模式工具的变体（mode，拿在手上，常驻）、快捷工具的变体（shortcut，进着，做完或取消就退出，手上那把不动）。
 *     寿命和入口是两件事（user 2026-12-15）：左栏的一格、一个键叫哪个变体写在放置表和键表里，不是变体的定义。
 *     每个变体明写自己是哪一种（kind）：模式工具五种、快捷工具两种（手势基座图第二节）。底座只照 kind 办事，不从变体写了哪几个口去推。
 *   · 基于选区的即时命令（F、M、X）不是工具，是命令的入口，不在这里。
 *
 * 模式工具的种类 = 它和选区的关系（UX 表第 38 件，2026-12-02；五种的名字和分法 user 2026-11-30 定，英文的写法是做的人照中文名译的）。
 * 底座照它判一下按下归这把工具还是归默认选择行为（base.ts pressGoesTo；default-selection.ts）。按在手柄的把手上一律归工具。
 *   · "select-and-gizmos"           ①a 选择和 Gizmos 模式工具（选、变换）：把手以外的每一下都归默认选择行为。
 *   · "locked-selection-gizmos"     ①b 锁定选区的 Gizmos 模式工具（带框缩放，待定）：把手以外的不改选区、也不归工具。
 *   · "locked-selection-command"    ②a 锁定选区指令式模式工具（定轴移动、定轴旋转）：有选区 = 每一下都归工具；没选区 = 先问工具，工具不认的归默认选择行为。
 *   · "immediate-selection-command" ②b 立即选择指令式模式工具（挤出、插入、倒角、环切……）：点到选区 = 对选区、点到别的能做的 = 只对它，由工具自己认；工具不认的归默认选择行为。
 *                                   键鼠按在这把工具做不了的地方、按着 Shift / Ctrl 按下（立场表 selectsFirst），双击、三击 = 不问工具，直接归默认选择行为。
 *   · "no-selection-command"        ②c 无需选区的直接指令式模式工具（刀、橡皮）：每一下都归工具，不归默认选择行为；工具不看、不改选区。
 * ①b、②a 现在没有工具（2026-12-02），那两行规矩是照手势基座图的表写的，没被走到过。
 */
export type ModeToolKind = "select-and-gizmos" | "locked-selection-gizmos" | "locked-selection-command" | "immediate-selection-command" | "no-selection-command";
/**
 * 快捷工具的种类（手势基座图第二节 ③ ④；名字 user 2026-11-30 定）：
 *   · "selection-based" ③ 基于选区的快捷工具（G R S E I Ctrl+B）：对象 = 选区。没有选区 = 进不去，提示行说一句；有 = 在光标处马上起手（start），
 *                       手势直接进「等着」：不按着也跟着指针走，按下 = 落定，Esc / 右键 = 取消。
 *   · "direct-command"  ④ 直接指令式快捷工具（K、Ctrl+R）：对象 = 下一下按下的图元。进来不起手；悬停、按下都用同一个工具类型的模式工具的变体
 *                       （user 11-30：「其实就是【直接指令式模式工具】，只不过是快捷工具的逻辑罢了」），那一下它不认 = 接着等。所以它必须有模式工具的变体。
 */
export type ShortcutToolKind = "selection-based" | "direct-command";

/** 钉在三维位置上的页钉在哪：世界里的一个球（center、radius；radius 0 = 一个点）。球里面是人关心的东西（选区、点下去的那一点），页贴在球外面。 */
/** extent = 选区在世界里的外框的几个角（可以不写）：写了，屏幕的画法把它们投到屏幕上取外框，小页贴在外框的右上角外面（2026-12-14 user：「能放右上吗」）；不写 = 贴在 center 那一点旁边。 */
export interface PagePinWorld { readonly center: Pt3; readonly radius: number; readonly extent?: readonly Pt3[] }
/** 跟着选区的小页（UX 表第 74 件，2026-12-02；user「比如橡皮的话也可以弹一个删除的按钮」「就是弹出的是一个小页」；「跟着选区的小页」是描述性的叫法，名字 user 没定）：
 *  手上的模式工具在有选区时挂在选区旁边的几个钮，和把手是同一类东西（有选区就出），只是点一下就做（即时命令）。一个钮 = 一个动作的名字（action：和键表、右键菜单进同一个门），或者一串调用（calls：点的那一刻才算；可以带马后炮，量在马后炮里改）。 */
export interface ToolPageItem { readonly id: string; readonly label: string; readonly icon?: string; readonly hint?: string; readonly action?: string; calls?(): readonly ApiCall[]; lastStepEdit?(): LastStepEdit | null }
export interface ToolPage { readonly pin: PagePinWorld; readonly items: readonly ToolPageItem[]; /** 贴在钉子的哪一边（不写 = 右上）。 */ readonly side?: "right-above" | "right-below" }
/** 小页上的钮可以用的两个保留的动作名（多步手势等下一下的时候挂的小页用）：完成这个手势（= 回车）、取消这个手势（= Esc）。没有键盘的人靠它们收尾。 */
export const GESTURE_FINISH = "gesture.finish", GESTURE_CANCEL = "gesture.cancel";
/** 第三个保留的动作名：照这个手势的 secondary 落定（= 手势里按右键；创建的「不转了」）。 */
export const GESTURE_SECONDARY = "gesture.secondary";
/** 模式工具的变体：左栏上拿的那一份。 */
export interface ModeToolVariant {
  /** 模式工具五种里的哪一种（见 ModeToolKind）。 */
  readonly kind: ModeToolKind;
  /** 这把工具能对这一层自己的哪几种图元做（只有 ②b 读；不写 = 点、边、面都能）：键鼠按在别的东西上 = 归默认选择行为。 */
  readonly actsOn?: readonly ("point" | "edge" | "face")[];
  /** 这把工具也能对这一层的直接部件做（只有 ②b 读；变换这一族的复制、挪；部件引擎工单第 6 刀）：键鼠按在部件上拖 = 归这把工具，不归默认选择行为。 */
  readonly actsOnParts?: true;
  /** 点一下（不拖）也是这把工具的起手（只有 ②b 读；环切：点一下 = 切在正中、接着挪）。不写 = 点一下归默认选择行为，按住拖才问 begin
   *  （UX 表第 45 件，user 2026-12-02「鼠标点只是普通的选区操作罢了」）。 */
  readonly tapBegins?: true;
  /** 按下的那一下点中的是存着的那一行的另一次出现（mirror 镜出来的那一半；拾取交的 PickHit.motion）时，这把工具收不收（修改器工单第 4 刀，2026-12-07）。
   *  写了 = 收：这一下手势里 ctx.activeMatrix() 交的是乘过位移换算的那一个（src/systems/to-stored），工具照常用它在世界和这一层的坐标之间来回，自己不用知道。
   *  不写 = 底座不问 begin、提示行说一句在存着的那一半上做。写之前核一遍：这把工具只经 ctx.activeMatrix() 换坐标；它交给命令的是行号、量、位置、变换，
   *  不是照一个坐标架新造的几何（带反射的矩阵下造出来的面是反的）。 */
  readonly movedRows?: true;
  /** 不在手势里时，按着 Shift 在这把工具里是什么意思（写在工具栏上那颗屏幕上的 Shift 钮上；2026-12-11）。
   *  不写 = 照种类：①a、②b 的按下归默认选择行为时 Shift = 加选（底座 shiftMeaning）；别的种类 = 没有意思、钮不露。 */
  readonly shift?: string;
  /** 有选区、但这把工具的把手不出（选的不是它要的）时，提示行说的那一句：指令式、短（user 2026-12-03「用指令式的……不要用免责声明和推卸责任的语气」）。工具的 hover 自己说了话就不说。 */
  readonly wants?: string;
  /** 快捷按键面板上这把工具挂的钮（绘制工单第 25 刀；user 12-13「钮就直接连语义/音素」）：一个钮 = 一个动作的名字（和键表、右键进同一个门），点了就做。
   *  排在快捷按键面板的工具选项前面（最左边）。不写 = 没有。 */
  readonly quickActions?: readonly { readonly id: string; readonly label: string; readonly icon?: string; readonly hint?: string }[];
  /** 挂的操纵手柄：哪一家 + 原点和三根轴怎么算（handles.ts 的 ToolHandles，第四十七刀「甲」）；不写 = 没有手柄。 */
  readonly handles?: ToolHandles;
  /** 跟着选区的小页：这一刻挂什么（底座在没有手势、没进着快捷工具时问；交回 null = 不挂，一般是没有选区）。不写 = 这把工具没有小页。 */
  page?(ctx: ToolCtx): ToolPage | null;
  /** 按下的那一刻（底座判过这一下归这把工具才问）：这把工具认不认这一下。不认 = null；②b（②a 没选区时）不认的那一下底座接着交给默认选择行为。 */
  begin(ctx: ToolCtx, at: PointerSample): ToolGesture | null;
  /** 没按下时指针动了：只许改提示和吸附的标记，不许动数据。 */
  hover?(ctx: ToolCtx, at: PointerSample): void;
  /** 提示行的表（UX 表第 6 件）：光标停在什么上面时按什么做什么。不写 = 只有全局的那几格。 */
  readonly keys?: ToolKeys;
  /** 不在手势里按了右键（2026-11-30）：在这里弹什么（上面胶囊、下面菜单）。没有这个口 = 底座问装配时递进来的默认那一份（default-selection.ts defaultSelectionContext）；交回 null = 不弹。 */
  context?(ctx: ToolCtx, at: PointerSample): ContextPopup | null;
}
/** 快捷工具的变体：快捷键、空格搜索、右键进来的那一份。 */
export type ShortcutToolVariant =
  | {
    readonly kind: "selection-based";
    /** 在光标处对选区起手（底座查过这一层有选区才问）：不按着键、跟着指针走；按下 = 落定，Esc / 右键 = 取消。
     *  how = 同一个工具类型下的几种起法（插入那一格：inset / bevel / bevelVerts；倒角和插入分家之后没有）。交回 null = 现在起不了，提示里说为什么。 */
    start(ctx: ToolCtx, at: PointerSample, how?: string): ToolGesture | null;
    /** 助残 gizmo 挂哪一家把手（「出把手」进的：笔、手指，UX 表第 41 件）。不写 = 用同一个工具类型的模式工具的变体挂的那一家；都没有 = 不出把手，
     *  下一下按下拖 = 在按下那一点起手（同 start），松手落定。工具不写两遍：拖把手时 start 照常从 ctx.grip 读锁。 */
    readonly handles?: ToolHandles;
    /** 最近一次点选点中的是镜出来的那一半（底座的 picked）、选区还是那时的：这把快捷工具收不收在那一半上起手（2026-12-09）。
     *  写了 = 收：键盘起手、助残 gizmo 起手的这一下手势里 ctx.activeMatrix() 交乘过位移换算的那一个，助残 gizmo 也出在那一半上——和模式工具从把手起手同一个样子。
     *  不写 = 照存着的那一半。写之前核的两样同模式工具的 movedRows。 */
    readonly movedRows?: true;
  }
  | { readonly kind: "direct-command" };
/**
 * 工具的前提没满足时交的那一份（绘制工单第 20 刀之后的第 21 刀，2026-12-12；工具护栏 = 用语规范 H35）：why = 一句为什么；
 * consent = 一颗钮，人点了 = 照它做（一串调用落定成一步，或者先开一扇弹窗填参数；和右键里的一项即时命令同一个形状，走同一个入口）。不写 consent = 只说为什么。
 * 这一下代价大（很卡、相对不可逆）也是这个口：why 说代价，consent = 「继续」，调用就是那件事本身。
 */
export interface ToolPremise {
  readonly why: string;
  readonly consent?: { readonly label: string; readonly icon?: string; calls?(): readonly ApiCall[]; dialog?(): LastStepEdit | null; lastStepEdit?(): LastStepEdit | null; afterDone?(): void };
}
/** 工具类型（见上面那一大段）。至少有一个变体；"direct-command" 的快捷工具的变体必须配着模式工具的变体（底座开的时候查）。 */
export interface ToolClass {
  readonly id: string;
  readonly mode?: ModeToolVariant;
  readonly shortcut?: ShortcutToolVariant;
  /** 这把工具的前提（绘制工单第 21 刀，2026-12-12）：这一刻整把工具能不能用——点哪里都做不了才算不能（只是光标下这一样做不了不算，那是 begin 交 null）。
   *  能用 = null；不能 = 一句为什么 + 可以有的一颗 consent 钮（ToolPremise）。两个变体共用这一个。只读：只许读文档、现在在哪一层、这把工具的选项，不许改东西、不许说话。
   *  只有底座问（base.ts「工具的前提」）：没按下时问 → 光标打叉（state.blocked）；按下、进快捷工具时问 → 不起手、交出工具护栏的内容（state.guard）。
   *  底座自带一条排在它前面：基于选区的快捷工具（③）在这一层没有选区时进不去。不写 = 只有底座自带的那一条。 */
  premise?(ctx: ToolCtx): ToolPremise | null;
  /** 这把工具的音系（输入模块 input-abstraction/phonology.ts）：只写和默认音系（DEFAULT_PHONOLOGY）不一样的那几格，不写 = 默认。
   *  手上是这把工具时（手势里 = 起手势的那一把，快捷工具里 = 那把快捷工具），交互内核照它答输入模块的 phonology()（ToolBase.phonologyOf）。
   *  每把工具自己声明（输入模块施工单第 14 刀，2026-12-11；之前住立场表 controller/stance.ts 的 PEN_PRESS，按工具名查）。 */
  readonly phonology?: Partial<Phonology>;
  /** 这把工具优先拾哪一级（2026-12-11；user：「点线面的选择优先级应该对工具aware，比如extrude, insert优先面（现在小面点不到），bevel优先边」「我说的是优先级，不是全占」）。
   *  = 几级都拾到了时取哪一套比例（src/controller/feel.ts 的 PICK_SHARES，裁决在 src/systems/pick 的 PickShares）；不是先后，别的几级照样拾得到，只是让出交界的地方。
   *  手上是这把工具时，底座的 ctx.pick 照它递：悬停的预选、按下归不归这把工具、点一下选的是什么都跟着它。不写 = "point"。
   *  和拾取范围的三个开关是两件事：开关管哪几级参赛，这一格管参赛的几级怎么分。 */
  readonly pickPriority?: PickDomain;
}
/** 手势里开着一样东西（撤销核心里不交记录的参与者：没收尾就落定 = 整步取消）。交「后面还有」的命令（paint.stroke 的 unfinished）的工具写它，两个口都必须有：
 *  没有 finish 编译不过；守卫 test/tool-leaves-open-guard.test.ts 查哪些文件交了「后面还有」却没写它。
 *  底座对这种手势不回到记号：每一帧只往后追加，还会变的那一截由命令自己换掉（paint.stroke 的 tail）。所以它不许再写 typed / lift / press / more / secondary（开手势时查）。 */
export interface GestureLeavesOpen {
  /** 这一帧往后追加的调用。读到的是前面的调用都跑过之后的样子。null = 这一帧没有新的。一帧里可能被问几次，交过的不再交。 */
  frame(ctx: ToolCtx, at: PointerSample): readonly ApiCall[] | null;
  /** 收尾：落定之前问一次（抬笔、松手、回车、重按都走这里；取消不问），交最后几条调用。at = 最后的位置，不另外再问一次 frame。 */
  finish(ctx: ToolCtx, at: PointerSample): readonly ApiCall[];
}
export interface ToolGesture {
  readonly label: string;
  /** 这一下手势里按着 Shift 是什么意思（屏幕上的 Shift 钮上写的；2026-12-11）。不写 = 这一下里 Shift 没有意思、钮不露。
   *  只写这把工具自己读 mods.shift 做的事（移动、缩放、旋转的微调）；Shift + 键（锁面）是组合键，不写在这里。 */
  readonly shift?: string;
  /** 手势里按住 Ctrl 把吸附临时打开时（总开关原来关着），这一下另外盖上的选项（空心、只管这一下，松开 Ctrl 拿掉）。
   *  旋转写「取整 = 开」：按住 Ctrl 旋转 = 吸到元素、没吸到就 15° 一档（user 2026-12-03「旋转的取整我也希望ctrl的时候默认开」）。底座照办，工具不用自己判 Ctrl。 */
  /** 手势里按一下 Alt 切哪一格工具选项（这把工具的配置组里的一个开关；空心，只管这一下，手势结束复原；底座管，工具每一帧照 ctx.config.options 读）。
   *  照 Blender：膨胀 / 收缩拖着时 Alt 切等厚。不写 = Alt 在手势里没有意思（2026-12-08）。 */
  readonly altToggles?: string;
  readonly ctrlSnap?: Readonly<Record<string, string | number | boolean>>;
  /** 这一下手势里提示行多写的几格（这把工具自己认的键：插入的 I / B / O……；多步手势在等下一下时「点」做什么）。可以按阶段给（drag = 按着，wait = 等下一下）。
   *  松手 / 回车 / Esc、再点最后那个点、锁轴、打数、Ctrl 反吸附归底座，不用写。 */
  readonly keys?: readonly KeyHint[] | ((phase: "drag" | "wait") => readonly KeyHint[]);
  /** 这一帧的命令调用（预演）。落定时用的就是最后一帧交的这一份。null = 这一帧不动数据。 */
  frame(ctx: ToolCtx, at: PointerSample): readonly ApiCall[] | null;
  /** 这个手势在这一步里开着一样要收尾的东西（画笔、橡皮：开着的一笔；绘制返工工单第 3 刀，2026-12-16）。写了 = 底座每一帧问它的 frame，不问上面的 frame（照样要写，交 null）。 */
  readonly leavesOpen?: GestureLeavesOpen;
  /** 一次做完的手势（油漆桶；绘制返工工单第 26 刀，2026-12-17）：写了 = 起手那一下问一次 frame，跑完当场落定，不等抬起；按住拖着的后面几下不再算。所以它不许再写 leavesOpen / lift / press / more / typed（开手势时查）。 */
  readonly atOnce?: true;
  /** 打了数：照这个数交命令调用。不收打数的工具不写。at = 这一刻的光标（打着字时挪鼠标也会再问；只打了份数「/4」「*4」时量照它算，UX 表第 44 件）。
   *  「量 /N」「量 *N」照 typed-repeat.ts 拆；各把工具里份数是什么意思自己定。 */
  typed?(ctx: ToolCtx, text: string, at: PointerSample): readonly ApiCall[] | null;
  /** 打数认不认份数（「量 /N」「量 *N」，typed-repeat.ts）：写了 = 认，提示行说份数那一句；不写 = 只认一个量（2026-12-08：原来提示行对所有收打数的手势都说份数）。 */
  readonly typedRepeats?: true;
  /** 多步手势等下一下的时候挂的把手（2026-12-03）：哪一家、原点和轴。底座只在「等着」的时候问；等着时再按下，按在这副把手的哪一个上经 ctx.grip 交给 press。
   *  不写 = 等着的时候不出把手。拖着的时候一律不出把手（底座的规矩：user 2026-12-03「拖动的时候不应该显示gizmos」）。 */
  handles?(ctx: ToolCtx): { readonly family: HandleFamily; readonly gizmo: HandleGizmo } | null;
  /** 多步手势等下一下的时候挂的小页（user 2026-12-02「刀的话也加一个finish的按钮」）：钉在哪、几个钮（一般是 GESTURE_FINISH）。底座只在「等着」的时候问；不写 = 不挂。 */
  page?(ctx: ToolCtx): ToolPage | null;
  /** 抬起（底座先重算过最后一帧）：true = 这一下还没完，不落定、等下一下（见文件头）。不写 = 抬起就落定。 */
  lift?(ctx: ToolCtx, at: PointerSample): boolean;
  /** 这时候抬起的话还有没有下一步（= 现在问 lift 会交什么），只问、不改工具自己的状态。写了 lift 就要写它；不写 = 没有下一步（同不写 lift = 抬起就落定）。
   *  底座拿它判笔按住当中的重按：没有下一步 = 这是最后一步，重按就落定（2026-12-02 user「数位笔模式时，抬起commit，重按也可以是commit，如果是最后一步的话」）。 */
  more?(ctx: ToolCtx, at: PointerSample): boolean;
  /** 还没完的时候又按下了（笔是重按那一刻）。之后照常递 frame。 */
  press?(ctx: ToolCtx, at: PointerSample): void;
  /** 手势里按下了一个键（2026-11-29，照 Blender 插入那种拖着时按 I / B / O 换开关）：key = 小写的键名。交回 true = 这把工具认了这个键，底座照最后的位置补一帧、
   *  键不再往下走（不当锁轴、打数、键表里的动作）；false / 没有这个口 = 照旧。打数打到一半时不问。 */
  key?(ctx: ToolCtx, key: string, mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }): boolean;
  /** 手势里滚了一下滚轮（2026-12-02，照 Blender 环切的几刀、倒角的段数）：notches = 这一下凑够了几格（往上滚为正、整数；触控板的一小下可以是 0），
   *  mods = 按着的修饰键。交回 true = 这把工具认这一下滚轮——不拿去缩放；notches 不是 0 时底座照最后的位置补一帧。
   *  false / 没有这个口 = 照旧缩放（触控板的捏合在浏览器里是按着 Ctrl 的滚轮，所以按着 Ctrl 的一般交 false）。认不认只看这把工具，不看格数。 */
  wheel?(ctx: ToolCtx, notches: number, mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }): boolean;
  /** 手势里按了右键。交回一串调用 = 照它落定（挤出的「原地留下」、拉出的「直接落定」）；没有这个口或者交回 null = 取消。读到的是手势开头的样子。 */
  secondary?(ctx: ToolCtx, at: PointerSample): readonly ApiCall[] | null;
  /** 每一帧的调用跑完叫一次（部件引擎工单第 6 刀）：comments = 这一帧里每条命令说的话。有一条说做不了（部件会带切变）= 交回一句原因进提示行；不写 / 不交 = 不说。只读，不能再叫命令。 */
  said?(ctx: ToolCtx, comments: readonly CommandComment[]): string | void;
  /** 落定之后叫一次。comments = 这一步里每条命令说的话（照交出去的那串调用的先后；第四十九刀）。只许交回一句提示；这里不能再叫命令、不能写数据。 */
  settled?(ctx: ToolCtx, comments: readonly CommandComment[]): string | void;
  /** 落定之后叫一次：这一下要改的工具选项（吸管取到的颜色写进画笔的颜色；绘制工单第 25 刀）。tool = 哪把工具那一行（可以是别的工具）、key = 选项的键。
   *  底座照这几格写配置（不进撤销、不算改过文档）；工具自己不写配置。没落定（取消）不叫。 */
  options?(ctx: ToolCtx): readonly { readonly tool: string; readonly key: string; readonly value: OptionValue }[];
  /** 落定之后叫一次：马后炮（lastStepEdit；名字 user 2026-12-02 定，以前叫 afterthought）——这一步可以回头改的参数。changed(values) 交回换了参数之后的那串调用
   *  （同一条命令，换参数）；交回 null = 按这组值做不成（不动数据、提示行说一句）。没有这个口 / 交回 null = 不出马后炮。
   *  改参数的规矩不在底座：底座只把「落定的这一步 + 这一份」放进 state.lastStepEdit，交互内核转交马后炮模块（src/user-space/interaction/last-step-edit.ts；UX 表第 43 件）。 */
  lastStepEdit?(ctx: ToolCtx): LastStepEdit | null;
}
/** 照参数现在的值算出来的一格：声明和值一起交。 */
export interface ComputedField { readonly key: string; readonly def: FieldDef; readonly value: OptionValue }
/** 马后炮的一份：这一步的名字、能改的参数（带键名，键 = values 的键）、现在的值、换参数之后交哪串调用。
 *  参数的声明和工具选项同一种（OptionDef）：pinned: "bar" = 折叠时也露在条上（没有一个标 = 露第一个）；section = 「…」里归哪一节；先后 = fields 的先后（UX 表第 43 件）。 */
/** 做之前问一句 yes / no（绘制工单第 66 刀，2026-12-17；user：「需要和其他的护栏对齐，其他的都是yes no的」）：代价大（很慢、可能撑爆内存）、但人要做就做的事。
 *  text = 会怎样 + 要不要继续；yes = 那颗钮上的字，另一颗是「取消」。界面 = 弹窗那一扇（../interaction/dialog.ts 的 ask）。 */
export interface YesNoQuestion { readonly title: string; readonly text: string; readonly yes: string }
export interface LastStepEdit {
  readonly title: string;
  readonly fields: readonly { readonly key: string; readonly def: OptionDef }[];
  readonly values: Readonly<Record<string, OptionValue>>;
  changed(values: Readonly<Record<string, OptionValue>>): readonly ApiCall[] | null;
  /** 人改了 key 这一格之后，别的格跟着成什么样（导入工单第一期第 4 刀，2026-12-18：图片平面的宽、高锁着长宽比）。交回整组值，弹窗、马后炮照它显示、照它问 changed。
   *  不写 = 别的格不动。只许改别的格的值，不许叫命令。 */
  follow?(values: Readonly<Record<string, OptionValue>>, key: string): Readonly<Record<string, OptionValue>>;
  /** 再做一次上一步（UX 表第 68 件，2026-12-02；Blender 的 Repeat Last，Shift+R）：对现在的选区、照这些参数再做一次要交的调用。
   *  layer = 现在在哪一层的那样东西（一定有：叫的人从「现在在哪一层」的那一处读法拿，场景读不出来在入口就挡住了）。读选区要读活的（这一份是落定那一刻交的，那时的选区已经旧了）。
   *  做不了（换了一层、没有选区）= null；不写这个口 = 这一步不能再做一次。 */
  repeat?(values: Readonly<Record<string, OptionValue>>, layer: Guid): readonly ApiCall[] | null;
  /** 这一步做了什么的一句（写在马后炮上；2026-12-07，user：「能预览看见有多少个点被合并在马中炮吗……这里太不透明了」）：
   *  said = 刚跑的那一串命令说的话（代号 + 各自带的几栏）；落定时、每改一次值之后各问一次。没有可说的 = null；不写这个口 = 不写。 */
  note?(said: readonly { readonly code: string }[]): string | null;
  /** 这组值做之前要先问一句的（细分级数很高）；不用问 = null；不写这个口 = 从来不问。马后炮改值时问；命令跑了才知道要问的（画布太大）不经这里，见 ../interaction/consent-question.ts。 */
  askFirst?(values: Readonly<Record<string, OptionValue>>): YesNoQuestion | null;
  /** 照现在的值算出来、只给人看的几格（按颜色拆图层：拆出哪几种颜色、各占多少）。画在参数下面，只读，键不许和参数的重。只有弹窗画它；每改一次值问一次。不写 = 没有。 */
  computed?(values: Readonly<Record<string, OptionValue>>): readonly ComputedField[];
  /** 这一份不再有人拿着时叫一次（导入工单第一期第 3 刀，2026-12-18）：手里拿着大块的、不进历史的东西（导入的原图）在这里放掉。
   *  弹窗取消、确定了没落定 = 弹窗叫；确定落定了交给马后炮（afterDone 里 offer）之后，马后炮收起、换成别的一份 = 马后炮叫。不写 = 没有要放的。 */
  release?(): void;
}
