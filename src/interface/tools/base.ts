// src/interface/tools/base.ts —— 工具的底座（大刀第三十八刀，施工单「第三十八刀」）：指针和键进来，命令调用出去。自己不存模型的任何东西。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 手势的一生只走 document 现成的口（第三十二刀写紧过的拖动那条路）：按下 = beginGesture + insertMark；每一帧 = rollbackToMark → 工具交的那几条
//   appendCommand → publishFrame；抬起 / 回车 = commitGesture；Esc / 指针取消 / 换工具 = cancelGesture。写被拒（锁着、命令不收）= 取消这一下、提示行说为什么。
// 每一帧先退回记号、再问工具（统筹 11-26 批）。全部工具一个规矩：
//   · 工具在 frame / typed 里读到的，永远是这个手势开头的样子（真身），不是上一帧的预演。
//   · 没在手势里的时候（hover、begin）读到的是现在的样子。
//   · 工具要是真需要预演之后的样子，自己照交出去的调用算，不向底座要；碰到这种情况先报统筹。
// 笔：轻按是找、重按是落、抬笔是全部落定（ai-docs/20261113-freeform-pen-grammar.md；判重按 = src/controller/hard-press.ts，原样）。鼠标、手指按下就落。
// 锁：X / Y / Z = 沿那根轴，同一个键再按 = 取消，Shift + 键 = 锁面（src/controller/axis-constraint.ts，原样）；方向 = 现在这一层的坐标架。
// 对外的状态是一份算出来的数据（state），下游开账（cursor）在同步点取「哪几栏变了」，自己去读 state；不向底座要别的东西。
// 两步的手势（大刀第四十刀，统筹 11-26 批；规矩写在 tool.ts 文件头）：抬起时先退回记号问工具的 lift，交 true = 还没完、phase 记 "wait"；
//   等的时候没按着的移动照递 frame，再按下先退回记号递 press 再递 frame，移出画布不落定。不写 lift 的工具走老路，一步不变。
//   进等着的那一刻清掉打的字（统筹 11-26 定）：每一步各打各的数，上一步没用上的数不留到下一步当别的量用。
// 落定后的提示（第四十一刀）：每一帧记下各条命令交回的东西；落定成了（commitGesture 交 "committed"）再问工具的 settled，它交回的那句话进提示行。
// 键盘起手（第四十一刀）：keyboardStart(工具, 光标最后的位置) → 问那把工具的 beginAtCursor，手势直接进「等着」（同两步手势的第二步，不另加阶段）：
//   不按着的移动照递 frame；按下 = 在按下那一点落定（不等抬起）；Esc、右键（没有 secondary）、指针取消 = 取消。
// 常驻的和借来的（UX 表第 1 件，2026-11-30，Claude Opus 5.5；user 11-30「Blender 是做完或取消后回到原来那把工具」）：state.tool 只是常驻的那把，
//   只有 setTool 写它；键盘起手借来的那把只挂在这一个手势上（state.gesture.tool），手势落定或取消就没了，state.tool 一直没动过。
//   这一刻用哪把工具的选项、拾取范围、落定后的提示和小窗 = 有手势问手势的那把，没有问常驻的那把（using）。键盘起手的手势里不出手柄。
//   各把工具不知道自己是不是借来的。
// 手势里的右键（第四十一刀）：pointer({ kind: "secondary" }) → 退回记号问工具的 secondary，交回调用 = 照它落定，没有 / null = 取消。
// 配置：ToolCtx.config.options = 这把工具那一行现在的值。值的主人是工作台（tool_options 键）：装配的那一处递 deps.options 进来（从工作台读）；
//   不递 = 配置表里的默认值（小刀「改工具选项的那一条界面」，edited 2026-11-26 by Claude Opus 5.5）。底座只在要用时问一次，不存。
// 操纵手柄（大刀第四十二刀，规矩 = 施工单第四十一刀「一、操纵手柄」，接口统筹 11-26 定；handles.ts）：工具写了 handles = 挂哪一家。底座管
//   什么时候出、朝哪、按在哪个把手上、这一帧画什么；开没开、朝向住工作台 tool_options 的 handles 组（读 = deps.options("handles")，写 = deps.setOption），不进工件。
//   · 点和拖：按下到抬起离开不超过 TAP_RULES[设备].slop = 点（手感表现成的）。键盘起手的不算。
//   · 点在把手上，或者手柄开着时点在选区上 = 取消这一下、换朝向；没开时点在选区上（隔过连击窗口，紧跟着的第二下不算 = 要和双击分开，user 10-30）、
//     HANDLES_ON_TAP 那台设备是真 = 取消这一下、出手柄；别的点 = 照常落定、收起手柄。拖 = 照常；按在把手上拖 = ctx.grip 带着那根轴 / 那个面。
//   · state.handles 是算出来的数据：底座开一本文档的账，页面来取账（cursor().take）或者读 state 时，先看文档的账和 handles 那组选项变没变，
//     有变才重算（撤销、重做、小窗改值、工作台在外面改都这样接住）；写的时候什么都不做。拖着的时候轴是按下那一刻的、原点跟着预演走。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call, CommandComment } from "../../document-model/undo/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import { assetAtPath, readEditorScene, selectedElements } from "../../../lib/editor-scene/index.ts";
import { followEditLayer } from "./follow-edit-layer.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { pickAt, pickArea, type PickHit } from "../../systems/pick/index.ts";
import { freeformSnap } from "../../systems/snap/freeform.ts";
import type { SnapCache } from "../../systems/snap/cache.ts";
import { axisBegin, axisConstraint, axisPress, type AxisKey, type AxisState } from "../../controller/axis-constraint.ts";
import { pressDown, pressMove, type PressState } from "../../controller/hard-press.ts";
import { HIT_PX, MESH_VERT_HIT_PX, SNAP_PX, tapRulePx, unitPx } from "../../controller/feel.ts";
import { HANDLES_ON_TAP, deviceOf, snapsNow } from "../../controller/stance.ts";
import { pickKindsOf } from "../../controller/tool-config.ts";
import { optionRow, type OptionValue } from "../../controller/tool-config.ts";
import { TAP_SAY, type Grip, type HandleFamily, type HandleFrame, type Orient, gripAt, handlesSay, nextOrient } from "./handles.ts";
import { axisNameOf, type ContextPopup, type Afterthought, type Guide, type PointerSample, type SnapMark, type Tool, type ToolCtx, type ToolGesture } from "./tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** secondary = 手势里按了右键（第四十一刀）：问工具的 secondary，交回调用就照它落定，不然取消；不在手势里 = 什么都不做（菜单归壳）。 */
export interface PointerInput extends PointerSample { readonly kind: "down" | "move" | "up" | "leave" | "cancel" | "secondary" }
export interface KeyInput { readonly kind: "down" | "up"; readonly key: string; readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean } }
export interface ToolState {
  readonly tool: string;
  readonly gesture: null | { readonly tool: string; readonly phase: string };
  readonly locks: { readonly axis: "x" | "y" | "z" | null; readonly plane: "xy" | "yz" | "xz" | null };
  readonly typing: string | null;
  readonly hint: string;
  readonly snap: null | { readonly at: Pt3; readonly kind: string };
  readonly guides: readonly { readonly a: Pt3; readonly b: Pt3; readonly axis: "x" | "y" | "z" | null }[];
  /** 落定后改参数的小窗（第四十一刀）：刚落定的那一步还能改的参数和现在的值；没有 = null（界面开账读它，改值叫 changeAfterthought）。 */
  readonly after: null | { readonly title: string; readonly fields: Afterthought["fields"]; readonly values: Readonly<Record<string, OptionValue>> };
  /** 操纵手柄这一刻（和相机无关的那一半；页面用 handles.ts handleDraw 按相机算像素尺寸再画）：手上的工具没手柄 / 没开 / 没选区 = null。 */
  readonly handles: HandleFrame | null;
  /** 框选 / 套索这一刻在屏幕上的那一圈（画布本地 CSS 像素）；没有 = null（页面画虚线）。 */
  readonly area: readonly { readonly x: number; readonly y: number }[] | null;
  /** 预选：没按下时光标下、按下去会作用在谁（工具的 hover 交的）；没有 = null。 */
  readonly preselect: PickHit | null;
  /** 右键弹出的东西（底座的 context 问工具交的；n 每交一次加一，壳看 n 变了才开）。x, y = 画布本地 CSS 像素。起新手势 / 换工具 = null。 */
  readonly selectionWindow: null | ({ readonly n: number; readonly x: number; readonly y: number } & ContextPopup);
}
export type ToolField = keyof ToolState;
export interface ToolCursor { take(): ReadonlySet<ToolField> | null; close(): void }
export interface ToolBase {
  setTool(id: string): void;
  pointer(e: PointerInput): void;
  /** 键盘起手（第四十一刀）：换到 id 那把工具，在 at（光标最后的位置）问它的 beginAtCursor；手势直接进「等着」——不按着也每次移动问 frame，
   *  按下 = 落定（在按下那一点），Esc / 右键 / 指针取消 = 取消。手势里不起第二个；工具没有这个口 = 提示行说一句。 */
  keyboardStart(id: string, at: PointerSample, variant?: string): void;
  /** 小窗里改了一个值（第四十一刀）：只在历史最上面那一步就是刚落定的那一步时才改——把它重新打开、换成工具 changed 交回的那串、再落定（历史条数不变）；
   *  最上面已经不是它了 = 小窗收起；命令拒了 = 原来那一步原样回来、提示行说为什么。手势开着 / 没有小窗 = 什么都不做。 */
  changeAfterthought(key: string, value: OptionValue): void;
  /** 小窗收起（页面在撤销 / 重做时叫；底座自己在起新手势、换工具时收）。 */
  closeAfterthought(): void;
  key(e: KeyInput): void;
  /** 不在手势里按了右键（2026-11-30）：问手上的工具（没有 context 口 = 装配时递的默认那一份）要弹什么，放进 state.selectionWindow；手势里 = 什么都不做（手势里的右键走 pointer secondary）。 */
  context(at: PointerSample): void;
  /** 手势里先问这一下的工具认不认这个键（ToolGesture.key；页面在查键表之前问）：认了 = true，已经补过一帧。没有手势、打数打到一半、工具不认 = false。 */
  gestureKey(e: KeyInput): boolean;
  readonly state: ToolState;
  cursor(): ToolCursor;
  close(): void;
}

const FIELDS: readonly ToolField[] = ["tool", "gesture", "locks", "typing", "hint", "snap", "guides", "after", "handles", "area", "preselect", "selectionWindow"];
const PLANE_OF = { x: "yz", y: "xz", z: "xy" } as const;
const TYPED = /^[0-9.,+\-*/x×°'"a-zA-Zµ]$/;

/** 有手柄的工具按下的这一下：哪一家、按下时手柄开没开、按在选区上没有、是不是紧跟着上一下的第二下、按下处、走远了没有、按下那一刻的轴。 */
interface TapRec { readonly fam: HandleFamily; readonly shown: boolean; readonly onSel: boolean; readonly follow: boolean; readonly down: { readonly x: number; readonly y: number }; moved: boolean; readonly axes: HandleFrame["axes"] | null }

/** 底座用到的那几样（document 在最上面、线里别的库不知道它：照 src/systems/snap/cache.ts 写成结构类型，装配时把 document 递进来）。 */
export interface ToolDoc {
  readonly reader: AssetReader;
  /** 这个根的实例化物体的表（document.instances；第五十三刀：ctx.activeMatrix 直接问它）。 */
  instances(root: Guid): InstancedObjects;
  readonly gestureOpen: boolean;
  beginGesture(label: string): void;
  insertMark(): number;
  rollbackToMark(mark: number): void;
  appendCommand(name: string, args?: Call["args"]): unknown;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  /** 最近一次叫命令时它说了什么（第四十九刀；文档的 lastComments）。 */
  lastComments(): readonly CommandComment[];
  /** 小窗用（第五十刀；文档现成的）：撤销历史最上面是哪一步；把最上面那一步换成这一串命令重做。 */
  topHistoryStep(): number | null;
  adjustLastGesture(step: number, commands: readonly Call[]): number | null;
  /** 照自适应的规则办事用（第五十九刀）：接在最上面那一条后面跑一串；被拒交回 { refused }。 */
  runGesture(commands: readonly Call[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
  readonly writeLocked: boolean;   // 第六十刀：照办那一小段锁着时不问
  /** 行号反查的放法（文档现成的两个口 + 订阅；上岸表第 95 件）：底座自己不碰，只递给 followEditLayer（只给当前编辑到的这一层留着）。 */
  thingsWithRowReferrers(): Guid[];
  releaseRowReferrers(guid: Guid): void;
  onChanges(fn: (c: { readonly why: string }) => void): () => void;
  /** 手柄那一栏听账用（大刀第四十二刀）：文档现成的账，要 json + tables。 */
  subscribeChanges(want: { json: true; tables: true }): { take(): unknown; close(): void };
}
export function openToolBase(deps: { readonly doc: ToolDoc; readonly scene: Guid; readonly snap: SnapCache; readonly tools: readonly Tool[]; readonly options?: (tool: string) => Readonly<Record<string, OptionValue>>; /** 写工作台 tool_options 那一格（手柄的 show / orient）；不递 = 写不了（手柄出不来、换不了朝向）。 */ readonly setOption?: (tool: string, key: string, value: OptionValue) => void; /** 右上角吸附锁钮开没开（工作台 snap_lock 键；笔 / 手指的吸附的底跟它走，规矩在 controller/stance.ts snapsNow）。 */ readonly snapLock: () => boolean; /** 工具没写 context 时右键弹什么（boot 递「选」的那一份）。 */ readonly context?: Tool["context"]; }): ToolBase {
  const { doc, scene, snap } = deps;
  const optionsOf = deps.options ?? ((tool: string): Readonly<Record<string, OptionValue>> => optionRow(tool, {}));
  const tools = new Map<string, Tool>();
  for (const t of deps.tools) { if (tools.has(t.id)) throw new Error(`openToolBase: two tools are called ${t.id}`); tools.set(t.id, t); }
  if (!tools.size) throw new Error("openToolBase: tools is a non-empty list");
  let st: ToolState = { tool: deps.tools[0].id, gesture: null, locks: { axis: null, plane: null }, typing: null, hint: "", snap: null, guides: [], after: null, handles: null, area: null, preselect: null, selectionWindow: null };
  let windowN = 0;
  const cursors = new Set<{ changed: Set<ToolField> | null }>();
  let open = true;
  const stopFollow = followEditLayer(doc, scene);   // 行号反查只给「当前编辑到哪一层」留着：落定 / 撤销 / 重做之后对齐，和手势无关
  // 这一下手势的（手势完了全丢：不留跨两次手势的东西）
  let g: { gesture: ToolGesture; tool: string; mark: number; last: PointerSample; /** lift 交了 true、还没再按下。 */ waiting: boolean; /** 最近一次交出去的那串调用说的话（每条叫完读 doc.lastComments()，照先后攒起来；落定时给 settled；第四十九刀）。 */ comments: CommandComment[]; /** 这一下按在哪个手柄把手上。 */ grip: Grip | null; /** 有手柄的工具按下的这一下（点还是拖、按在哪）；键盘起手的 = null。 */ tap: TapRec | null; /** 键盘起手的：等着的时候按下 = 落定。 */ keyed: boolean } | null = null;
  let axis: AxisState = axisBegin(1);
  let pen: { state: PressState; armed: boolean } | null = null;
  // 手柄（算出来的那一栏）：自己一本文档的账 + 上一次读的 handles 选项 + 底座自己的变动（换工具、悬停的把手、手势起止）
  const hdc = doc.subscribeChanges({ json: true, tables: true });
  let hOpts = "", hDirty = true, hot: string | null = null, lastTap: { t: number; x: number; y: number; device: string } | null = null;
  const handleOpts = (): Readonly<Record<string, OptionValue>> => optionsOf("handles");
  const setHandle = (key: "show" | "orient", v: OptionValue): void => { if (handleOpts()[key] !== v) deps.setOption?.("handles", key, v); };

  const set = (patch: Partial<ToolState>): void => {
    const next = { ...st, ...patch } as ToolState;
    for (const f of FIELDS) if (JSON.stringify(next[f]) !== JSON.stringify(st[f])) for (const c of cursors) c.changed?.add(f);
    st = Object.freeze(next);
  };
  const frameOf = () => { const w = snap.world(readEditorScene(doc.reader, scene)?.root ?? scene, readEditorScene(doc.reader, scene)?.activePath ?? []); return w.frame; };
  const locksOf = (): ToolState["locks"] => {
    const c = axisConstraint(axis), F = frameOf();
    const named = (d: Pt3) => axisNameOf(d, F);
    if (c.kind === "line") return { axis: named(c.dir), plane: null };
    if (c.kind === "plane") { const a = named(c.normal); return { axis: null, plane: a ? PLANE_OF[a] : null }; }
    if (c.kind === "planeDir") { const a = named(c.normal); return { axis: named(c.dir), plane: a ? PLANE_OF[a] : null }; }
    return { axis: null, plane: null };
  };
  let marks: { m: SnapMark | null; gs: readonly Guide[]; hint: string | null; area?: readonly { x: number; y: number }[] | null; pre?: PickHit | null } = { m: null, gs: [], hint: null };
  /** 这一刻用的那把：有手势 = 手势的那把（键盘起手借来的也是它），没有 = 常驻的那把。 */
  const using = (): string => g?.tool ?? st.tool;
  const ctxOf = (grip?: Grip | null, tool: string = using()): ToolCtx => {
    const sc = readEditorScene(doc.reader, scene), layer = sc ? assetAtPath(doc.reader, sc.root, sc.activePath) : null;
    const rows = (d: "point" | "edge" | "face") => (layer === null || !doc.reader.table(layer, d) ? [] : selectedElements(doc.reader, layer, d));
    const world = () => snap.world(sc?.root ?? scene, sc?.activePath ?? []);
    const index = (pf: PointerFrame, vp: Viewport) => snap.index(world(), pf, vp);
    return {
      reader: doc.reader, sceneGuid: scene, scene: sc, layer,
      activeMatrix: () => { if (!sc) return null; const t = doc.instances(sc.root), id = t.instance(sc.activePath); return id === undefined ? null : t.matrix(id); },
      selection: { point: rows("point"), edge: rows("edge"), face: rows("face") },
      world, index,
      pick: (at) => { const w = world(), kinds = pickKindsOf(optionsOf(tool)); return pickAt(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, at.x, at.y, { tolerance: HIT_PX * unitPx(at.vp), pointTolerance: MESH_VERT_HIT_PX * unitPx(at.vp), ...(kinds ? { kinds } : {}) }); },   // 半径按 fovY 的 1/800 换算（feel.ts unitPx）；拾取范围 = 这把工具那一行的 pick 三个开关（配置表 PICK，share）
      snapFreeform: (at, moving) => { const w = world(); return freeformSnap(w, at.pf, at.vp, at.x, at.y, SNAP_PX * unitPx(at.vp), moving, snap.index(w, at.pf, at.vp)); },
      lock: axisConstraint(axis),
      grip: grip !== undefined ? grip : g?.grip ?? null,
      snaps: () => snapsNow(deps.snapLock()),   // 只看锁钮（2026-11-30：Shift 在手势里是微调）
      config: { options: optionsOf(tool) },
      hint: (t) => { marks.hint = t; }, mark: (m) => { marks.m = m; }, guides: (gs) => { marks.gs = gs; }, area: (pts) => { marks.area = pts; },
      preselect: (hit) => { marks.pre = hit; },
      pickArea: (area, at) => {
        const w = world(), kinds = pickKindsOf(optionsOf(tool)), ap = sc?.activePath ?? [];
        const hits = pickArea(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, area, { ...(kinds ? { kinds } : {}), only: (p) => p.length === ap.length && p.every((x, i) => x === ap[i]) }).filter((h) => h.asset === layer && !h.selectLocked);   // 锁定了选择的那一份框不进来（选的这一步拒；拾取照常算）
        const cat = (d: "point" | "edge" | "face") => [...new Set(hits.flatMap((h) => h[d]))].sort((a, b) => a - b);
        return { point: cat("point"), edge: cat("edge"), face: cat("face") };
      },
    };
  };
  /** 手柄这一刻：手上的工具有手柄 ∧ 开着 ∧ 有选区才有；键盘起手的手势里没有（借来的那把不出手柄，常驻那把的也不出）。拖着的时候轴是按下那一刻的（原点跟着预演走：读的就是预演之后的文档）。 */
  const handlesNow = (): HandleFrame | null => {
    if (g?.keyed) return null;
    const th = tools.get(using())?.handles, ho = handleOpts();
    if (!th || !ho.show) return null;
    const giz = th.gizmo(ctxOf(), String(ho.orient) as Orient);
    if (!giz) return null;
    return { family: th.family, origin: giz.origin, axes: g?.tap?.axes ?? giz.axes, hot: g ? (g.grip?.id ?? null) : hot };
  };
  /** 手柄那一栏：文档的账、handles 那组选项、底座自己的变动，有一样变了才重算（取账 / 读 state 时叫；写的时候什么都不做）。 */
  const pullHandles = (): void => {
    if (!open) return;
    if (after && !g && doc.topHistoryStep() !== after.step) closeAfter();   // 第五十刀：底座自己听账——撤销、重做、别人落定了一步 = 最上面不是记下的那一步 = 小窗收起
    const d = hdc.take(), o = JSON.stringify(handleOpts());
    if (d === null && o === hOpts && !hDirty) return;
    hOpts = o; hDirty = false;
    set({ handles: handlesNow() });
  };
  /** 按在选区上没有（这一层的、选着的那一行）。 */
  const onSelection = (c: ToolCtx, at: PointerSample): boolean => {
    const hit = c.pick(at), sc = c.scene;
    if (!hit || !sc || hit.asset !== c.layer || hit.path.length !== sc.activePath.length || !hit.path.every((x, i) => x === sc.activePath[i])) return false;
    return (hit.domain === "point" ? c.selection.point : hit.domain === "edge" ? c.selection.edge : c.selection.face).includes(hit.row);
  };
  /** 悬停：记下光标下的把手（高亮）。 */
  const hoverHandles = (at: PointerSample): void => {
    const th = tools.get(st.tool)!.handles;
    if (!th) return;
    const ho = handleOpts(), giz = ho.show ? th.gizmo(ctxOf(), String(ho.orient) as Orient) : null;
    const h = giz ? gripAt(giz, th.family, at.pf, at.vp, at.x, at.y)?.id ?? null : null;
    if (h !== hot) { hot = h; hDirty = true; }
  };
  // 落定后改参数的小窗：工具交回的那份 + 刚才落定（或最近一次改值落定）的那一步（文档的 HistoryStepId，第五十刀）
  let after: { a: Afterthought; step: number } | null = null;
  const closeAfter = (): void => { after = null; if (st.after) set({ after: null }); };
  const flushMarks = (): void => { set({ snap: marks.m ? { at: marks.m.at, kind: marks.m.kind } : null, guides: marks.gs, area: marks.area ?? null, preselect: marks.pre ?? null, ...(marks.hint !== null ? { hint: marks.hint } : {}) }); marks = { m: null, gs: [], hint: null }; };
  const endGesture = (how: "commit" | "cancel", why?: string): void => {
    if (!g) return;
    const gs = g.gesture, comments = g.comments, tool = g.tool;   // 落定后的提示和小窗问这一下的那把（借来的也是它），手势收了以后照样
    let committed = false;
    if (doc.gestureOpen) { if (how === "commit") committed = doc.commitGesture() === "committed"; else doc.cancelGesture(); }
    g = null; axis = axisBegin(1); hDirty = true;
    marks = { m: null, gs: [], hint: null };   // 这一帧工具写了、还没交出去的提示和标记一起丢（不然下一下会盖掉「没做成」）
    set({ gesture: null, typing: null, locks: { axis: null, plane: null }, snap: null, guides: [], area: null, ...(why ? { hint: why } : {}) });
    if (committed && gs.settled) {   // 落定后的提示（第四十一刀）：状态先收干净，再问；只收它交回的一句话
      const say = gs.settled(ctxOf(undefined, tool), comments);
      marks = { m: null, gs: [], hint: null };
      if (typeof say === "string") set({ hint: say });
    }
    const step = committed ? doc.topHistoryStep() : null;
    if (committed && gs.afterthought && step !== null) {   // 落定后改参数的小窗（第四十一刀）：问一次；记下落定的那一步（底座听账：最上面不是它了 = 收起）
      const a = gs.afterthought(ctxOf(undefined, tool));
      marks = { m: null, gs: [], hint: null };
      if (a) { after = { a, step }; set({ after: { title: a.title, fields: a.fields, values: { ...a.values } } }); }
    }
  };
  /** 一帧：退回记号 → 问工具（读到的是手势开头的样子）→ 跑它交的调用 → 发布。写被拒 / 命令抛 = 整个手势取消、提示行说为什么。 */
  const rerun = (): void => {
    if (!g) return;
    try { doc.rollbackToMark(g.mark); } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    const ctx = ctxOf();
    const calls = st.typing !== null && g.gesture.typed ? g.gesture.typed(ctx, st.typing) : g.gesture.frame(ctx, g.last);
    const comments: CommandComment[] = [];
    try {
      if (calls) for (const c of calls) { doc.appendCommand(c.name, c.args); comments.push(...doc.lastComments()); }
      doc.publishFrame();
    } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.comments = comments;
    flushMarks();
  };
  const openGesture = (gesture: ToolGesture, tool: string, at: PointerSample, keyed: boolean, grip: Grip | null = null, tap: TapRec | null = null): void => {
    if (doc.gestureOpen) throw new Error("ToolBase: a gesture is open in the document that the tool base did not open");
    closeAfter();   // 人做了别的事（另一个手势）= 小窗收起
    if (st.selectionWindow) set({ selectionWindow: null });   // 选择小窗也收起
    doc.beginGesture(gesture.label);
    g = { gesture, tool, mark: doc.insertMark(), last: at, waiting: keyed, comments: [], grip, tap, keyed };
    hDirty = true;
    set({ gesture: { tool, phase: keyed ? "wait" : "drag" } });
    rerun();
  };
  const begin = (at: PointerSample): void => {
    const tool = tools.get(st.tool)!, th = tool.handles;
    let grip: Grip | null = null, tap: TapRec | null = null;
    if (th) {   // 有手柄的工具：按在哪个把手上、按在选区上没有、是不是紧跟着上一下的第二下（连击窗口 = 手感表那一种指针的）
      const c0 = ctxOf(null), ho = handleOpts(), giz = ho.show ? th.gizmo(c0, String(ho.orient) as Orient) : null;
      if (giz) grip = gripAt(giz, th.family, at.pf, at.vp, at.x, at.y);
      const rule = tapRulePx(at.device, at.vp), lt = lastTap;
      const follow = at.clicks > 1 || (!!lt && lt.device === at.device && at.t - lt.t <= rule.windowMs && hypot(at.x - lt.x, at.y - lt.y) <= rule.reach);
      tap = { fam: th.family, shown: giz !== null, onSel: !grip && onSelection(c0, at), follow, down: { x: at.x, y: at.y }, moved: false, axes: giz?.axes ?? null };
    }
    const gesture = tool.begin(ctxOf(grip), at);
    flushMarks();
    if (!gesture) { if (tap) { lastTap = null; setHandle("show", false); } return; }   // 起不了（没选区、点在别处）= 收起
    openGesture(gesture, tool.id, at, false, grip, tap);
  };
  /** 有手柄的工具点了一下（没拖）：点在把手上 / 手柄开着点在选区上 = 取消这一下、换朝向；没开点在选区上 = 取消这一下、出手柄；别的 = 照常落定、收起。 */
  const tapped = (at: PointerSample): void => {
    const t = g!.tap!, sel = t.onSel && !t.follow;
    lastTap = { t: at.t, x: at.x, y: at.y, device: at.device };
    if (g!.grip || (sel && t.shown)) { endGesture("cancel"); const n = nextOrient(String(handleOpts().orient)); setHandle("orient", n.orient); set({ hint: n.say }); return; }
    if (sel && HANDLES_ON_TAP[deviceOf(at.device)]) { endGesture("cancel"); setHandle("show", true); set({ hint: handlesSay(t.fam) }); return; }
    g!.last = at; rerun();
    if (g) endGesture("commit");
    setHandle("show", false);
    const s = ctxOf().selection;
    set({ hint: s.point.length + s.edge.length + s.face.length ? TAP_SAY : "" });
  };
  /** 退回记号再问工具的一个口（lift / press 读到的也是手势开头的样子）。写被拒 = 取消这一下；交 false = 手势已经没了。 */
  const atMark = (ask: () => void): boolean => {
    if (!g) return false;
    try { doc.rollbackToMark(g.mark); ask(); } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return false; }
    return true;
  };
  /** 等着的时候又按下了（笔 = 重按那一刻）。 */
  const pressAgain = (at: PointerSample): void => {
    if (!g) return;
    const gs = g.gesture;
    if (!atMark(() => gs.press?.(ctxOf(), at))) return;
    if (g.keyed) { g.last = at; rerun(); if (g) endGesture("commit"); return; }   // 键盘起手：按下 = 在按下那一点落定（不等抬起）
    g.waiting = false; g.last = at;
    set({ gesture: { tool: g.tool, phase: "drag" } });
    rerun();
  };
  /** 手势里的右键：退回记号问 secondary；交回调用 = 照它落定，没有口 / 交回 null = 取消。写被拒 = 取消、提示行说为什么。 */
  const secondary = (at: PointerSample): void => {
    if (!g) return;
    const gs = g.gesture;
    let calls: readonly Call[] | null = null;
    if (gs.secondary && !atMark(() => { calls = gs.secondary!(ctxOf(), at); })) return;
    if (!calls) { endGesture("cancel", "取消了这一下"); return; }
    const comments: CommandComment[] = [];
    try { for (const c of calls as readonly Call[]) { doc.appendCommand(c.name, c.args); comments.push(...doc.lastComments()); } doc.publishFrame(); }
    catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.comments = comments;
    flushMarks();
    endGesture("commit");
  };
  /** 抬起：不写 lift = 落定（老路）；lift 交 true = 等下一下。 */
  const lift = (at: PointerSample): void => {
    if (!g) return;
    if (g.tap && !g.tap.moved && !g.waiting) { if (!g.gesture.selecting) { tapped(at); return; } lastTap = null; setHandle("show", false); }   // 有手柄的工具点了一下；交给「选」的那一下 = 收起手柄、照「选」落定
    g.last = at;
    const gs = g.gesture;
    let more = false;
    if (gs.lift && !atMark(() => { more = gs.lift!(ctxOf(), at); })) return;
    if (more) { g.waiting = true; set({ gesture: { tool: g.tool, phase: "wait" }, typing: null }); }   // 进等着就清掉打的字：每一步各打各的数（统筹 11-26 定）
    rerun();
    if (!g || more) return;
    endGesture("commit");
  };

  return {
    get state() { pullHandles(); return st; },
    setTool(id) {
      if (!open) throw new Error("ToolBase: closed");
      if (!tools.has(id)) throw new Error(`setTool: no tool ${id}`);
      endGesture("cancel");
      if (id !== st.tool) { closeAfter(); hot = null; hDirty = true; }   // 换工具 = 小窗收起、手柄跟着换
      set({ tool: id, hint: "", preselect: null, selectionWindow: null });
    },
    keyboardStart(id, at, variant) {
      if (!open) throw new Error("ToolBase: closed");
      if (!tools.has(id)) throw new Error(`keyboardStart: no tool ${id}`);
      if (g) return;   // 手势里不起第二个
      const tool = tools.get(id)!;   // 借来的：不写 state.tool（常驻的那把不动），只挂在下面开的这一个手势上
      if (!tool.beginAtCursor) { set({ hint: "这把工具不能键盘起手" }); return; }
      hot = null;
      const gesture = tool.beginAtCursor(ctxOf(undefined, id), at, variant);
      flushMarks();
      if (!gesture) return;
      openGesture(gesture, id, at, true);
    },
    changeAfterthought(key, value) {
      if (!open) throw new Error("ToolBase: closed");
      const cur = after, shown = st.after;
      if (!cur || !shown || g || doc.gestureOpen) return;
      if (!cur.a.fields.some((f) => f.key === key)) throw new Error(`changeAfterthought: no field ${key}`);
      if (shown.values[key] === value) return;
      const next = { ...shown.values, [key]: value }, why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
      let calls: readonly Call[] | null;
      try { calls = cur.a.changed(next); } catch (e) { set({ hint: `没改成：${why(e)}` }); return; }
      if (!calls || !calls.length) { set({ hint: `${cur.a.title}：按这个值做不成，没改` }); return; }
      // 第五十刀：最上面那一步还是不是记下的那一步（不是 = 收起）→ 文档换参数重做上一步
      if (doc.topHistoryStep() !== cur.step) { closeAfter(); set({ hint: `${cur.a.title}：刚才那一步已经不在历史最上面了，没改` }); return; }
      let r: number | null;
      try { r = doc.adjustLastGesture(cur.step, calls); }
      catch (e) { set({ hint: `${cur.a.title}：没改成，还是原来那样（${why(e)}）` }); return; }
      if (r === cur.step) { set({ after: { ...shown, values: next } }); return; }   // 换了值、命令一个字没变：原来那一步原样
      // 重跑什么都没变（r === null）：命令说过话 = 没改成（任何代号都算，统筹 11-26：不看是不是 badArgs）；why 只给开发，不上提示行。
      // lastComments = 新那一串最后跑的那条说的（前面几条说的现在拿不到）
      if (r === null) { set({ hint: doc.lastComments().length > 0 ? `${cur.a.title}：没改成，还是原来那样` : `${cur.a.title}：按这个值做出来什么都没变，刚才那一步原样留着` }); return; }
      after = { a: cur.a, step: r };
      set({ after: { ...shown, values: next }, hint: "" });
    },
    closeAfterthought() { if (!open) throw new Error("ToolBase: closed"); closeAfter(); },
    pointer(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (e.kind === "cancel" || (e.kind === "leave" && !g)) { pen = null; endGesture("cancel"); if (st.preselect) set({ preselect: null }); return; }
      if (e.kind === "secondary") { pen = null; secondary(e); return; }
      if (e.kind === "down") {
        if (g && !g.waiting) return;   // 已经在一个手势里（多指另算，归壳）
        const press = (at: PointerSample): void => { if (g) pressAgain(at); else begin(at); };
        if (e.device === "pen") {
          const s = pressDown({ t: e.t, p: e.pressure, x: e.x, y: e.y });
          pen = { state: s.state, armed: !s.hit };
          if (s.hit) press({ ...e, x: s.hit.x, y: s.hit.y });
          else if (g) { g.last = e; rerun(); }   // 等着的时候轻按 = 找（照样递 frame）
          else { const tool = tools.get(st.tool)!; tool.hover?.(ctxOf(), e); hoverHandles(e); flushMarks(); }   // 轻按 = 找
          return;
        }
        press(e);
        return;
      }
      if (e.kind === "move") {
        if (pen?.armed && (!g || g.waiting)) {
          const s = pressMove(pen.state, { t: e.t, p: e.pressure, x: e.x, y: e.y });
          pen = { state: s.state, armed: !s.hit };
          if (s.hit) { const at = { ...e, x: s.hit.x, y: s.hit.y }; if (g) pressAgain(at); else begin(at); return; }   // 重按那一刻落在那一点
        }
        if (g) {
          if (g.tap && !g.tap.moved && !g.waiting && hypot(e.x - g.tap.down.x, e.y - g.tap.down.y) > tapRulePx(e.device, e.vp).slop) g.tap.moved = true;   // 走出点按容差 = 拖
          g.last = e; rerun(); return;
        }
        const tool = tools.get(st.tool)!;
        tool.hover?.(ctxOf(), e); hoverHandles(e); flushMarks();
        return;
      }
      if (e.kind === "up" || e.kind === "leave") { pen = null; if (g && !g.waiting) lift(e); }   // 等着的时候抬起（笔轻按又抬）、移出画布 = 接着等
    },
    key(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (e.kind !== "down") return;
      if (e.key === "Escape") { endGesture("cancel", "取消了这一下"); return; }
      if (!g) return;
      const k = e.key.toLowerCase();
      if (st.typing === null && (k === "x" || k === "y" || k === "z") && !e.mods.ctrl && !e.mods.alt) {
        const F = frameOf();
        axis = axisPress(axis, { key: k as AxisKey, shift: e.mods.shift, dir: F[k as "x" | "y" | "z"], ref: k });
        set({ locks: locksOf() }); rerun(); return;
      }
      if (e.key === "Enter") { if (st.typing !== null) rerun(); endGesture("commit"); return; }
      if (!g.gesture.typed) return;
      if (e.key === "Backspace") { const t = (st.typing ?? "").slice(0, -1); set({ typing: t === "" ? null : t }); rerun(); return; }
      if (TYPED.test(e.key)) { set({ typing: (st.typing ?? "") + e.key }); rerun(); }
    },
    context(at) {
      if (!open) throw new Error("ToolBase: closed");
      if (g) return;
      const f = tools.get(st.tool)!.context ?? deps.context;
      const r = f ? f(ctxOf(), at) : null;
      flushMarks();
      if (r?.first?.length) {   // 弹之前先跑的一步（先只选点中的那一个）：一步、进撤销；被拒 = 不弹、提示行说为什么
        try { doc.beginGesture("选"); for (const c of r.first) doc.appendCommand(c.name, c.args); doc.publishFrame(); doc.commitGesture(); }
        catch (e) { if (doc.gestureOpen) doc.cancelGesture(); set({ hint: `没做成：${(e as Error).message}` }); return; }
      }
      set({ selectionWindow: r && (r.capsule.length || r.menu.length) ? { n: ++windowN, x: at.x, y: at.y, capsule: r.capsule, menu: r.menu } : null });
    },
    gestureKey(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (e.kind !== "down" || !g || st.typing !== null || !g.gesture.key) return false;
      if (!g.gesture.key(ctxOf(), e.key.toLowerCase(), e.mods)) return false;
      rerun();
      return true;
    },
    cursor() {
      const c = { changed: null as Set<ToolField> | null };
      cursors.add(c);
      let first = true;
      return {
        take() { pullHandles(); if (first) { first = false; c.changed = new Set(); return null; } const out = c.changed!; c.changed = new Set(); return out; },
        close() { cursors.delete(c); },
      };
    },
    close() { if (!open) return; endGesture("cancel"); open = false; stopFollow(); hdc.close(); cursors.clear(); },
  };
}
