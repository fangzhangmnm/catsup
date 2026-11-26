// src/tools/base.ts —— 工具的底座（大刀第三十八刀，施工单「第三十八刀」）：指针和键进来，命令调用出去。自己不存模型的任何东西。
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
// 键盘起手（第四十一刀）：keyboardStart(工具, 光标最后的位置) → 换工具、问 beginAtCursor，手势直接进「等着」（同两步手势的第二步，不另加阶段）：
//   不按着的移动照递 frame；按下 = 在按下那一点落定（不等抬起）；Esc、右键（没有 secondary）、指针取消 = 取消。
// 手势里的右键（第四十一刀）：pointer({ kind: "secondary" }) → 退回记号问工具的 secondary，交回调用 = 照它落定，没有 / null = 取消。
// 配置：ToolCtx.config.options = 这把工具那一行现在的值。值的主人是工作台（tool_options 键）：装配的那一处递 deps.options 进来（从工作台读）；
//   不递 = 配置表里的默认值（小刀「改工具选项的那一条界面」，edited 2026-11-26 by Claude Opus 5.5）。底座只在要用时问一次，不存。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Call } from "../../lib/undo/index.ts";
import { assetAtPath, readEditorScene, selectedElements } from "../../lib/editor-scene/index.ts";
import type { Pt3 } from "../../lib/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import { pickAt } from "../pick/index.ts";
import { freeformSnap } from "../snap/freeform.ts";
import type { SnapCache } from "../snap/cache.ts";
import { axisBegin, axisConstraint, axisPress, type AxisKey, type AxisState } from "../controller/axis-constraint.ts";
import { pressDown, pressMove, type PressState } from "../controller/hard-press.ts";
import { HIT_PX, MESH_VERT_HIT_PX, SNAP_PX } from "../controller/feel.ts";
import { optionRow, type OptionValue } from "../controller/tool-config.ts";
import { axisNameOf, type Afterthought, type Guide, type PointerSample, type SnapMark, type Tool, type ToolCtx, type ToolGesture } from "./tool.ts";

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
  readonly state: ToolState;
  cursor(): ToolCursor;
  close(): void;
}

const FIELDS: readonly ToolField[] = ["tool", "gesture", "locks", "typing", "hint", "snap", "guides", "after"];
const PLANE_OF = { x: "yz", y: "xz", z: "xy" } as const;
const TYPED = /^[0-9.,+\-*/x×°'"a-zA-Zµ]$/;

/** 底座用到的那几样（document 在最上面、线里别的库不知道它：照 src/snap/cache.ts 写成结构类型，装配时把 document 递进来）。 */
export interface ToolDoc {
  readonly reader: AssetReader;
  readonly gestureOpen: boolean;
  beginGesture(label: string): void;
  insertMark(): number;
  rollbackToMark(mark: number): void;
  appendCommand(name: string, args?: Call["args"]): unknown;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  /** 小窗用（第四十一刀）：开着的手势里现在的那张命令清单；把历史最上面那一步重新打开成手势；重做一步。都是文档现成的。 */
  readonly gestureCommands: readonly Call[] | null;
  reopenGesture(): boolean;
  redo(): boolean;
}
export function openToolBase(deps: { readonly doc: ToolDoc; readonly scene: Guid; readonly snap: SnapCache; readonly tools: readonly Tool[]; readonly options?: (tool: string) => Readonly<Record<string, OptionValue>> }): ToolBase {
  const { doc, scene, snap } = deps;
  const optionsOf = deps.options ?? ((tool: string): Readonly<Record<string, OptionValue>> => optionRow(tool, {}));
  const tools = new Map<string, Tool>();
  for (const t of deps.tools) { if (tools.has(t.id)) throw new Error(`openToolBase: two tools are called ${t.id}`); tools.set(t.id, t); }
  if (!tools.size) throw new Error("openToolBase: tools is a non-empty list");
  let st: ToolState = { tool: deps.tools[0].id, gesture: null, locks: { axis: null, plane: null }, typing: null, hint: "", snap: null, guides: [], after: null };
  const cursors = new Set<{ changed: Set<ToolField> | null }>();
  let open = true;
  // 这一下手势的（手势完了全丢：不留跨两次手势的东西）
  let g: { gesture: ToolGesture; tool: string; mark: number; last: PointerSample; /** lift 交了 true、还没再按下。 */ waiting: boolean; /** 最近一次交出去的那串调用各自交回的东西（落定时给 settled）。 */ results: unknown[]; /** 键盘起手的：等着的时候按下 = 落定。 */ keyed: boolean } | null = null;
  let axis: AxisState = axisBegin(1);
  let pen: { state: PressState; armed: boolean } | null = null;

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
  let marks: { m: SnapMark | null; gs: readonly Guide[]; hint: string | null } = { m: null, gs: [], hint: null };
  const ctxOf = (): ToolCtx => {
    const sc = readEditorScene(doc.reader, scene), layer = sc ? assetAtPath(doc.reader, sc.root, sc.activePath) : null;
    const rows = (d: "point" | "edge" | "face") => (layer === null || !doc.reader.table(layer, d) ? [] : selectedElements(doc.reader, layer, d));
    const world = () => snap.world(sc?.root ?? scene, sc?.activePath ?? []);
    const index = (pf: PointerFrame, vp: Viewport) => snap.index(world(), pf, vp);
    return {
      reader: doc.reader, sceneGuid: scene, scene: sc, layer,
      selection: { point: rows("point"), edge: rows("edge"), face: rows("face") },
      world, index,
      pick: (at) => { const w = world(); return pickAt(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, at.x, at.y, { tolerance: HIT_PX, pointTolerance: MESH_VERT_HIT_PX }); },
      snapFreeform: (at, moving) => { const w = world(); return freeformSnap(w, at.pf, at.vp, at.x, at.y, SNAP_PX, moving, snap.index(w, at.pf, at.vp)); },
      lock: axisConstraint(axis),
      config: { snapBase: false, options: optionsOf(st.tool) },
      hint: (t) => { marks.hint = t; }, mark: (m) => { marks.m = m; }, guides: (gs) => { marks.gs = gs; },
    };
  };
  // 落定后改参数的小窗：工具交回的那份 + 刚才落定（或最近一次改值落定）的那串命令（文档记下来的样子）
  let after: { a: Afterthought; calls: readonly Call[] } | null = null;
  const closeAfter = (): void => { after = null; if (st.after) set({ after: null }); };
  const sameCalls = (x: readonly Call[] | null, y: readonly Call[] | null): boolean => !!x && !!y && JSON.stringify(x) === JSON.stringify(y);
  const flushMarks = (): void => { set({ snap: marks.m ? { at: marks.m.at, kind: marks.m.kind } : null, guides: marks.gs, ...(marks.hint !== null ? { hint: marks.hint } : {}) }); marks = { m: null, gs: [], hint: null }; };
  const endGesture = (how: "commit" | "cancel", why?: string): void => {
    if (!g) return;
    const gs = g.gesture, results = g.results, cmds = doc.gestureCommands;
    let committed = false;
    if (doc.gestureOpen) { if (how === "commit") committed = doc.commitGesture() === "committed"; else doc.cancelGesture(); }
    g = null; axis = axisBegin(1);
    marks = { m: null, gs: [], hint: null };   // 这一帧工具写了、还没交出去的提示和标记一起丢（不然下一下会盖掉「没做成」）
    set({ gesture: null, typing: null, locks: { axis: null, plane: null }, snap: null, guides: [], ...(why ? { hint: why } : {}) });
    if (committed && gs.settled) {   // 落定后的提示（第四十一刀）：状态先收干净，再问；只收它交回的一句话
      const say = gs.settled(ctxOf(), results);
      marks = { m: null, gs: [], hint: null };
      if (typeof say === "string") set({ hint: say });
    }
    if (committed && gs.afterthought && cmds) {   // 落定后改参数的小窗（第四十一刀）：问一次；记下落定的那串命令（认「最上面那一步还是不是它」用）
      const a = gs.afterthought(ctxOf());
      marks = { m: null, gs: [], hint: null };
      if (a) { after = { a, calls: cmds }; set({ after: { title: a.title, fields: a.fields, values: { ...a.values } } }); }
    }
  };
  /** 一帧：退回记号 → 问工具（读到的是手势开头的样子）→ 跑它交的调用 → 发布。写被拒 / 命令抛 = 整个手势取消、提示行说为什么。 */
  const rerun = (): void => {
    if (!g) return;
    try { doc.rollbackToMark(g.mark); } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    const ctx = ctxOf();
    const calls = st.typing !== null && g.gesture.typed ? g.gesture.typed(ctx, st.typing) : g.gesture.frame(ctx, g.last);
    const results: unknown[] = [];
    try {
      if (calls) for (const c of calls) results.push(doc.appendCommand(c.name, c.args));
      doc.publishFrame();
    } catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.results = results;
    flushMarks();
  };
  const openGesture = (gesture: ToolGesture, tool: string, at: PointerSample, keyed: boolean): void => {
    if (doc.gestureOpen) throw new Error("ToolBase: a gesture is open in the document that the tool base did not open");
    closeAfter();   // 人做了别的事（另一个手势）= 小窗收起
    doc.beginGesture(gesture.label);
    g = { gesture, tool, mark: doc.insertMark(), last: at, waiting: keyed, results: [], keyed };
    set({ gesture: { tool, phase: keyed ? "wait" : "drag" } });
    rerun();
  };
  const begin = (at: PointerSample): void => {
    const tool = tools.get(st.tool)!, ctx = ctxOf(), gesture = tool.begin(ctx, at);
    flushMarks();
    if (!gesture) return;
    openGesture(gesture, tool.id, at, false);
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
    const results: unknown[] = [];
    try { for (const c of calls as readonly Call[]) results.push(doc.appendCommand(c.name, c.args)); doc.publishFrame(); }
    catch (e) { endGesture("cancel", `没做成：${(e as Error).message}`); return; }
    g.results = results;
    flushMarks();
    endGesture("commit");
  };
  /** 抬起：不写 lift = 落定（老路）；lift 交 true = 等下一下。 */
  const lift = (at: PointerSample): void => {
    if (!g) return;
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
    get state() { return st; },
    setTool(id) {
      if (!open) throw new Error("ToolBase: closed");
      if (!tools.has(id)) throw new Error(`setTool: no tool ${id}`);
      endGesture("cancel");
      if (id !== st.tool) closeAfter();   // 换工具 = 小窗收起
      set({ tool: id, hint: "" });
    },
    keyboardStart(id, at, variant) {
      if (!open) throw new Error("ToolBase: closed");
      if (!tools.has(id)) throw new Error(`keyboardStart: no tool ${id}`);
      if (g) return;   // 手势里不起第二个
      if (st.tool !== id) { endGesture("cancel"); closeAfter(); set({ tool: id, hint: "" }); }
      const tool = tools.get(id)!;
      if (!tool.beginAtCursor) { set({ hint: "这把工具不能键盘起手" }); return; }
      const gesture = tool.beginAtCursor(ctxOf(), at, variant);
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
      // 最上面那一步还是不是刚落定的那一步：重新打开，比重跑出来的命令（不是 = 取消，原来那一条回来；小窗收起）
      if (!doc.reopenGesture()) { closeAfter(); set({ hint: `${cur.a.title}：刚才那一步已经不在历史最上面了，没改` }); return; }
      if (!sameCalls(doc.gestureCommands, cur.calls)) { doc.cancelGesture(); closeAfter(); set({ hint: `${cur.a.title}：刚才那一步已经不在历史最上面了，没改` }); return; }
      let now: readonly Call[] | null;
      try {
        doc.rollbackToMark(0);   // 0 = 这一步的开头
        for (const c of calls) doc.appendCommand(c.name, c.args);
        now = doc.gestureCommands;
      } catch (e) { if (doc.gestureOpen) doc.cancelGesture(); set({ hint: `${cur.a.title}：没改成，还是原来那样（${why(e)}）` }); return; }
      if (sameCalls(now, cur.calls)) { doc.cancelGesture(); set({ after: { ...shown, values: next } }); return; }   // 换了值、命令一个字没变：原来那一步原样回来
      let r: "committed" | "nothing";
      try { doc.publishFrame(); r = doc.commitGesture(); }
      catch (e) { if (doc.gestureOpen) doc.cancelGesture(); set({ hint: `${cur.a.title}：没改成，还是原来那样（${why(e)}）` }); return; }
      if (r !== "committed") { doc.redo(); set({ hint: `${cur.a.title}：按这个值做出来什么都没变，刚才那一步原样留着` }); return; }   // 新的那一下什么都没变：原来那一步在重做那一头，重做回来
      after = { a: cur.a, calls: now! };
      set({ after: { ...shown, values: next }, hint: "" });
    },
    closeAfterthought() { if (!open) throw new Error("ToolBase: closed"); closeAfter(); },
    pointer(e) {
      if (!open) throw new Error("ToolBase: closed");
      if (e.kind === "cancel" || (e.kind === "leave" && !g)) { pen = null; endGesture("cancel"); return; }
      if (e.kind === "secondary") { pen = null; secondary(e); return; }
      if (e.kind === "down") {
        if (g && !g.waiting) return;   // 已经在一个手势里（多指另算，归壳）
        const press = (at: PointerSample): void => { if (g) pressAgain(at); else begin(at); };
        if (e.device === "pen") {
          const s = pressDown({ t: e.t, p: e.pressure, x: e.x, y: e.y });
          pen = { state: s.state, armed: !s.hit };
          if (s.hit) press({ ...e, x: s.hit.x, y: s.hit.y });
          else if (g) { g.last = e; rerun(); }   // 等着的时候轻按 = 找（照样递 frame）
          else { const tool = tools.get(st.tool)!; tool.hover?.(ctxOf(), e); flushMarks(); }   // 轻按 = 找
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
        if (g) { g.last = e; rerun(); return; }
        const tool = tools.get(st.tool)!;
        tool.hover?.(ctxOf(), e); flushMarks();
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
    cursor() {
      const c = { changed: null as Set<ToolField> | null };
      cursors.add(c);
      let first = true;
      return {
        take() { if (first) { first = false; c.changed = new Set(); return null; } const out = c.changed!; c.changed = new Set(); return out; },
        close() { cursors.delete(c); },
      };
    },
    close() { if (!open) return; endGesture("cancel"); open = false; cursors.clear(); },
  };
}
