// 大刀第三十八刀：工具的底座的三道常驻检查（施工单 ai-docs/20261121-big-knife-workorder.md「第三十八刀」第 8 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
//   ① 经底座跑 = 同一串命令调用直接跑（随机的指针 / 键，每个手势落定的那一份调用记下来，另一份文档 runGesture 照放，样子逐字一样）；
//      顺带：每一帧问工具的时候，文档的样子 = 按下那一刻的样子（底座先退回记号再问；第四十刀统筹批的规矩）；
//   ② 取消之后一个字不变、历史不多一步（拖到一半 Esc / 指针取消 / 换工具）；
//   ③ 锁着时能选、不能移动旋转缩放（document 的写锁：选区是看法、照写；挪点被拒 = 这一下取消、一个字不变）。
//   第四十一刀：① 的随机收尾里掺进右键（有 secondary 的照它落定、没有的取消），记录照右键交回的那一份。
//   第四十刀拉出（两步的手势）加三道：④ 点一下 = 配置里的尺寸（测试自己给选项的值）；⑤ 拖 → 松手等着 → 移出画布不落定 → 不按着挪 = 转朝向 → 再点一下落定，
//      朝向 = 指针绕落点转过的角（测试自己算）；⑥ 等着的时候 Esc / 指针取消 / 换工具 = 一个字不变、历史不多一步；第一步打的字进等着就清掉。
import { PAINT_TOOLS } from "../src/user-space/tools/paint/brush.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import type { ApiCall, ApiGesture } from "../src/systems/api/index.ts";
import type { ThroughApi } from "../src/systems/api/through.ts";
import { selectedElements } from "../lib/editor-scene/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { freeformSnap } from "../src/systems/snap/freeform.ts";
import { highlightAux } from "../src/view/highlight-aux.ts";
import { openInteractionMarks } from "../src/user-space/interaction/periphery/marks.ts";
import { snapTargetsOf } from "../src/derived-data/of-document.ts";
import { openLastStepEdit } from "../src/user-space/interaction/last-step-edit.ts";
import { openToolBase, type ToolBase } from "../src/user-space/tools/base.ts";
import { openToolChannel, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import type { RawPointerSample } from "../src/user-space/tools/tool.ts";
import { TOOLS } from "../src/user-space/tools/index.ts";
import { makeTransformTools } from "../src/user-space/tools/transform.ts";
import { APIRegistry, DOCUMENT_MODEL_API, commandsThroughApi } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import type { ToolClass, ToolGesture } from "../src/user-space/tools/tool.ts";
import { toolRow, optionGroup, optionKey, storedKey, TOOL_OPTIONS, type OptionDef } from "../src/controller/tool-options.ts";
import { openConfig, type Config } from "../src/user-space/workbench/config.ts";
import { CONFIG_GROUPS } from "../src/user-space/workbench/config-groups.ts";
/** 一份配置（UX 表第 35 件）：照 [工具, 选项, 值] 改过几格。 */
const cfgWith = (...sets: readonly (readonly [string, string, unknown])[]): Config => { const c = openConfig(CONFIG_GROUPS); for (const [t, k, v] of sets) assert(c.set(optionGroup(t, k)!, optionKey(t, k)!, v), `${t}.${k} 设得上`); return c; };
import { look as jsonLook } from "./document-walk-kit.ts";
import { snapsNow } from "../src/controller/stance.ts";

/** 测试里的文档：照总接线那样包过一层，叫命令经 APIRegistry。 */
type Doc = ThroughApi<Document>;
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };

function makeDoc(): Doc {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED });
  const api = new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]);   // 元婴返工工单第 6 刀：mesh.* 只在 APIRegistry，开局也经它
  api.runGesture([
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  // 变换这一族交的是 selection.*（系统层的命令，登记在 APIRegistry）：文档照总接线那样包一层，叫命令经 APIRegistry（部件引擎工单第 6 刀）
  return commandsThroughApi(d, api);
}
function camera(): OrbitCamera {
  const c = new OrbitCamera(); c.projection = "persp"; c.target = { x: 0, y: 0, z: 0 }; c.halfH = Math.tan(c.fovY / 2) * 3; c.yaw = -0.8; c.pitch = 0.5;
  return c;
}
/** 记下每个手势落定的那一份调用（最后一次 frame / typed 交的）。给了 d：每一帧问工具时比一下文档的样子 = 按下那一刻的样子。
 *  UX 表第 38 件起归默认选择行为的那一下不经工具的 begin：那一份调用由 recordingDoc 在底座往文档里跑的时候记。 */
function recording(tools: readonly ToolClass[], log: { last: readonly ApiCall[] | null }, d?: Doc): ToolClass[] {
  /** 包一层：每个口问工具时比一下文档的样子，frame / typed / secondary 交的那一份记下来。 */
  const wrap = (id: string, g: ToolGesture, at0: string): ToolGesture => {
    const same = (how: string) => { if (d) eq(look(d), at0, `${id} ${how}：问工具的时候读到的不是这一下开头的样子`); };
    const w: ToolGesture = { label: g.label, frame: (c, s) => { same("frame"); return (log.last = g.frame(c, s)); } };
    if (g.typed) { const ty = g.typed; (w as { typed?: ToolGesture["typed"] }).typed = (c, x, s) => { same("typed"); return (log.last = ty(c, x, s)); }; }
    if (g.lift) { const li = g.lift; (w as { lift?: ToolGesture["lift"] }).lift = (c, s) => { same("lift"); return li(c, s); }; }   // 两步的工具：抬起 / 再按下也先退回记号再问
    if (g.press) { const pr = g.press; (w as { press?: ToolGesture["press"] }).press = (c, s) => { same("press"); pr(c, s); }; }
    if (g.secondary) { const se = g.secondary; (w as { secondary?: ToolGesture["secondary"] }).secondary = (c, s) => { same("secondary"); const out = se(c, s); if (out) log.last = out; return out; }; }   // 第四十一刀：右键交回的调用 = 落定的那一份
    return w;
  };
  return tools.map((t): ToolClass => {
    const m = t.mode, sc = t.shortcut;
    return {
      id: t.id,
      ...(m ? { mode: { kind: m.kind, ...(m.actsOn ? { actsOn: m.actsOn } : {}), begin(ctx, at) { const at0 = d ? look(d) : "", g = m.begin(ctx, at); return g ? wrap(t.id, g, at0) : null; } } } : {}),
      ...(sc ? { shortcut: sc.kind === "selection-based" ? { kind: sc.kind, ...(sc.handles ? { handles: sc.handles } : {}), start(ctx, at, how) { const at0 = d ? look(d) : "", g = sc.start(ctx, at, how); return g ? wrap(t.id, g, at0) : null; } } : sc } : {}),
    };
  });
}
/** 底座看到的文档：每一帧（退回记号之后）往里跑的那串调用记进 log.last（底座自己交给默认选择行为的那一下也记得到）。 */
function recordingDoc(d: Doc, log: { last: readonly ApiCall[] | null }): Doc {
  let cur: ApiCall[] = [];
  return new Proxy(d, { get(t, k) {
    // 票也包一层：记的是票上的加命令、退回记号
    const ticket = (g: ApiGesture): ApiGesture => ({ get open() { return g.open; }, appendCommand: g.appendCommand, insertMark: g.insertMark, publishFrame: g.publishFrame, commit: g.commit, cancel: g.cancel,
      rollbackToMark: (m) => { cur = []; log.last = null; g.rollbackToMark(m); }, appendCall: (c) => { const out = g.appendCall(c); cur.push(c); log.last = cur.slice(); return out; } });
    if (k === "beginGesture") return (label: string) => ticket(t.beginGesture(label));
    if (k === "reopenGesture") return () => { const g = t.reopenGesture(); return g && ticket(g); };
    const v = Reflect.get(t, k, t) as unknown;
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  } });
}
/** 文档的样子：JSON（jsonLook）+ 每张表的活行和每一格（挪点、选区都在表里，只比 JSON 看不出来）。 */
function look(d: Doc): string {
  const r = d.reader, out: unknown[] = [jsonLook(d)];
  for (const g of [...r.guids()].sort()) for (const k of r.domains(g)) {
    const t = r.table(g, k)!, alive: number[] = [];
    for (let i = 0; i < t.end; i++) if (t.alive(i)) alive.push(i);
    out.push([g, k, t.end, alive, t.columns().map((c) => [c.name, Array.from(t.column(c.name), String)])]);
  }
  return JSON.stringify(out);
}
/** 撤销栈里有几步（撤到头数、再重做回来；锁着时撤销也被拒，先放开锁再数）。 */
// 门不让时放行哪些地方由装门的人交（上岸表第 116 件）：这里的「锁」放行选区和现在在哪一层，清单的内容碰巧和不算改过的地方一样
const steps = (d: Doc, gate: ((w: string) => string | null) | null = null): number => { d.setWriteLock(null); const n = countSteps(d); if (gate) d.setWriteLock(gate, STANDARD_UNSTAMPED); return n; };
const countSteps = (d: Doc): number => { let n = 0; while (d.canUndo()) { d.undo(); n++; } for (let k = 0; k < n; k++) d.redo(); return n; };
const rnd = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
const ALL = [...TOOLS, ...makeTransformTools(FREEFORM.transformElements), ...PAINT_TOOLS, ...FREEFORM.tools];   // 底座登记的全部工具（src/user-space/tools/index.ts）+ 自由建模模块交出来的（同 boot）：加一把工具，① 自动跑到它

/** 指针的原样一下（鼠标）：经输入抽象层（UX 表第 2 件）分成点 / 拖再递给底座，和页面上一样。 */
interface Evt { readonly kind: RawKind | "secondary"; readonly s: RawPointerSample }
/** "secondary" = 手势里按了右键：右键不经工具指针的通道，交互内核在手势里交底座的 secondary（输入模块施工单第 16 刀）。 */
function feeder(base: ToolBase): (e: Evt) => void {
  const ch = openToolChannel<RawPointerSample>({ phonology: () => ({ penLight: "press" }), sink: (e) => base.pointer(e) });
  return (e) => { if (e.kind === "secondary") base.secondary({ ...e.s, clicks: 1, motion: null }); else ch.feed(e.kind, e.s); };
}
/** 现在在哪一层住工作台的视图里（上岸表第 125 件）：测试里每个底座自己拿一格，开着的时候站在方块那一层。 */
const layerDeps = () => { let p: readonly string[] = [PART]; return { layerPath: () => p, setLayerPath: (q: readonly string[]) => { p = q; } }; };
function rig(d: Doc, tools: readonly ToolClass[] = ALL, opts?: Config, log?: { last: readonly ApiCall[] | null }) {
  const cam = camera(), snap = openSnapCache(d, "Snap"), base = openToolBase({ doc: log ? recordingDoc(d, log) : d, scene: SCENE, ...layerDeps(), snap, tools, snapLock: () => true, ...(opts ? { options: (t: string) => toolRow(t, opts.get) } : {}) });
  const c = cam.project({ x: 0, y: 0, z: 0 }, VP)!, top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  /** 顶面上离开 Z 轴的一点：点顶面又不想落在把手上时用（2026-12-11 轴上缩放块搬到箭头尖外面之后，顶面中心在屏幕上正好挨着 Z 的缩放块）。 */
  const topSide = cam.project({ x: 0.2, y: 0.15, z: 1 }, VP)!;
  let t = 0;
  const P = (kind: Evt["kind"], x: number, y: number, mods = { shift: false, ctrl: false, alt: false }): Evt =>
    ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods } });
  const pointer = feeder(base);
  const key = (k: string, shift = false) => k === "Enter" ? base.confirm() : k === "Escape" ? base.cancel() : base.key({ kind: "down", key: k, mods: { shift, ctrl: false, alt: false } });   // 回车、Esc = 确定、取消两个音位（输入模块施工单第 15 刀）
  return { base, pointer, snap, c, top, topSide, P, key, cam };
}
/** BOX 这张几何点那张表第 from 行往后的点，米（经吸附对象读，和工具读的是同一份；部件没摆放 = 世界）。 */
function pointsFrom(d: Doc, from: number): { x: number; y: number; z: number }[] {
  const sh = snapTargetsOf(d).fromScratch(BOX)!, P = sh.points, out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < P.count; i++) if (P.row[i] >= from) out.push({ x: P.position[3 * i], y: P.position[3 * i + 1], z: P.position[3 * i + 2] });
  return out;
}
/** 地面上的一点（盒子外头，拾取打不到盒子）。 */
const GROUND = { x: 2, y: -1, z: 0 };

describe("工具的底座（第三十八刀）", () => {
  it("① 随机的指针 / 键经底座跑 = 同一串命令调用直接跑", () => {
    let totalWaited = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const A = makeDoc(), B = makeDoc(), log: { last: readonly ApiCall[] | null } = { last: null };
      const r = rig(A, recording(ALL, log, A), undefined, log), R = rnd(seed);
      let committed = 0, waited = 0;
      for (let g = 0; g < 24; g++) {
        const cls = ALL[Math.floor(R() * ALL.length)];
        const x0 = r.c.x + (R() - 0.5) * 120, y0 = (r.c.y + r.top.y) / 2 + (R() - 0.5) * 120;
        const mods = { shift: R() < 0.3, ctrl: false, alt: false };
        log.last = null;
        const before = steps(A);
        // 有模式工具的变体 = 拿起来按下；只有快捷工具的变体（移动 / 旋转 / 缩放）= 进快捷工具（有选区才起得了手，手势直接是「等着」，下面等着的那一段收尾）
        if (cls.mode) { r.base.setTool(cls.id); r.pointer(r.P("down", x0, y0, mods)); }
        else r.base.enterShortcutTool(cls.id, { ...r.P("move", x0, y0, mods).s, clicks: 1, motion: null }, undefined, R() < 0.3 ? "pen" : "keyboard");   // 笔进的 = 「出把手」：出把手、等下一下按下（UX 表第 41 件）
        let x = x0, y = y0;
        for (let k = 0; k < 4; k++) {
          x += (R() - 0.5) * 60; y += (R() - 0.5) * 60;
          r.pointer(r.P("move", x, y, mods));
          if (R() < 0.2) r.key("xyz"[Math.floor(R() * 3)], R() < 0.3);
        }
        if (R() < 0.2) for (const ch of String(Math.round(R() * 30) / 10)) r.key(ch);
        const end = R();
        if (end < 0.15) r.key("Escape"); else if (end < 0.3) r.key("Enter"); else if (end < 0.4) r.pointer(r.P("secondary", x, y, mods)); else r.pointer(r.P("up", x, y, mods));   // 右键（第四十一刀）：有 secondary 的照它落定，没有的取消
        if (r.base.state.gesture && cls.mode) r.pointer(r.P("up", x, y, mods));
        if (r.base.state.gesture?.phase === "wait") {   // 两步的工具（拉出）等着：不按着挪几下（转朝向），再随机收——点一下 / 回车 / Esc / 移出画布（接着等，回车落定）
          waited++;
          for (let k = 0; k < 2; k++) { x += (R() - 0.5) * 60; y += (R() - 0.5) * 60; r.pointer(r.P("move", x, y, mods)); }
          if (R() < 0.2) for (const ch of String(Math.round(R() * 900) / 10)) r.key(ch);
          const e2 = R();
          if (e2 < 0.15) r.key("Escape"); else if (e2 < 0.3) r.key("Enter"); else if (e2 < 0.4) r.pointer(r.P("leave", x, y, mods)); else if (e2 < 0.5) r.pointer(r.P("secondary", x, y, mods));
          else { r.pointer(r.P("down", x, y, mods)); if (R() < 0.5) { x += (R() - 0.5) * 60; y += (R() - 0.5) * 60; r.pointer(r.P("move", x, y, mods)); } r.pointer(r.P("up", x, y, mods)); }
          if (r.base.state.gesture) { eq(r.base.state.gesture.phase, "wait", `种子 ${seed} 第 ${g} 下：移出画布之后接着等`); r.key("Enter"); }
        }
        if (steps(A) === before + 1) { assert(log.last !== null, `种子 ${seed} 第 ${g} 下：多了一步却没有调用`); B.runGesture(log.last!, { label: "x" }); committed++; }
        else eq(steps(A), before, `种子 ${seed} 第 ${g} 下：步数只能不变或多一步`);
        eq(look(A), look(B), `种子 ${seed} 第 ${g} 下：经底座跑和直接跑不一样`);
      }
      assert(committed > 3, `种子 ${seed}：落定的太少（${committed}），检查等于没查`);
      totalWaited += waited;
      r.base.close(); r.snap.close();
    }
    if (ALL.some((t) => t.id === "create")) assert(totalWaited > 3, `两步的手势等着的太少（${totalWaited}），第二步等于没查`);
  });

  it("② 取消之后一个字不变、历史不多一步（Esc / 指针取消 / 换工具）", () => {
    const d = makeDoc(), r = rig(d);
    r.base.setTool("select"); r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 顶面的正中（盒子底面中心是原点，原点是一条竖边的投影附近）
    for (const [tool, how] of [["move", "esc"], ["rotate", "cancel"], ["scale", "switch"], ["move", "leave-typed"]] as const) {
      const s0 = steps(d), l0 = look(d);
      r.base.enterShortcutTool(tool, { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");   // 移动 / 旋转 / 缩放只有快捷工具的变体（G / R / S）
      r.pointer(r.P("move", r.top.x + 40, r.top.y + 30));
      r.key("x");
      assert(r.base.state.gesture !== null && d.gestureOpen, `${tool}：手势应该开着`);
      assert(look(d) !== l0, `${tool}：拖到一半应该已经在预演（不然取消等于没测）`);
      if (how === "esc") r.key("Escape");
      else if (how === "cancel") r.pointer(r.P("cancel", 0, 0));
      else if (how === "switch") r.base.setTool("select");
      else { r.key("2"); r.key("Escape"); }
      eq(d.gestureOpen, false, `${tool} ${how}：手势关了`);
      eq(look(d), l0, `${tool} ${how}：一个字不变`);
      eq(steps(d), s0, `${tool} ${how}：历史不多一步`);
      eq(r.base.state.gesture, null, `${tool} ${how}：底座的状态里没有手势`);
      eq(r.base.state.locks.axis, null, `${tool} ${how}：锁跟着手势丢`);
      eq(r.base.state.shortcutTool, null, `${tool} ${how}：退出了快捷工具`);
    }
  });

  it("③ 锁着时能选、不能移动旋转缩放", () => {
    const d = makeDoc(), r = rig(d);
    const gate = () => "作品锁着";
    d.setWriteLock(gate, STANDARD_UNSTAMPED);
    const mid = { x: r.top.x, y: r.top.y };   // 顶面的正中
    const s0 = steps(d, gate);
    r.base.setTool("select"); r.pointer(r.P("down", mid.x, mid.y)); r.pointer(r.P("up", mid.x, mid.y));
    eq(steps(d, gate), s0 + 1, "锁着也选得上（一步）");
    eq(selectedElements(d.reader, BOX, "face").length, 1, "选中一张面");
    for (const tool of ["move", "rotate", "scale"]) {
      const l0 = look(d), s1 = steps(d, gate);
      r.base.enterShortcutTool(tool, { ...r.P("move", mid.x, mid.y).s, clicks: 1, motion: null }, undefined, "keyboard");   // G / R / S
      r.pointer(r.P("move", mid.x + 50, mid.y - 40));   // 锁着：第一帧就被拒，手势取消、快捷工具退出；不再按下（那一下会落到模式工具「选」上）
      eq(r.base.state.shortcutTool, null, `${tool}：被拒之后退出了快捷工具`);
      eq(look(d), l0, `${tool}：锁着时一个字不变`);
      eq(steps(d, gate), s1, `${tool}：锁着时历史不多一步`);
      eq(d.gestureOpen, false, `${tool}：手势没留着`);
      assert(/没做成/.test(r.base.state.hint), `${tool}：提示行说为什么（现在：${r.base.state.hint}）`);
    }
  });
  it("④ 拉出：点一下 = 配置里的尺寸；删除落定后提示行 = 删除了 N 处", () => {
    const d = makeDoc(), cfg = cfgWith(["create", "kind", "box"], ["create", "size", 0.5]);
    const r = rig(d, ALL, cfg), at = r.cam.project(GROUND, VP)!, n0 = d.reader.table(BOX, "point")!.end, s0 = steps(d);
    r.base.setTool("create");
    r.pointer(r.P("down", at.x, at.y)); r.pointer(r.P("up", at.x, at.y));
    eq(r.base.state.gesture, null, "点一下就落定，不等第二步");
    eq(steps(d), s0 + 1, "一步");
    const ps = pointsFrom(d, n0), size = Number(cfg.get("create", "size"));
    const ext = (k: "x" | "y" | "z") => Math.max(...ps.map((p) => p[k])) - Math.min(...ps.map((p) => p[k]));
    for (const k of ["x", "y", "z"] as const) assert(Math.abs(ext(k) - size) < 1e-9, `${k} 方向 ${ext(k)} = 配置的 ${size}`);
    const bottom = ps.filter((p) => Math.abs(p.z - GROUND.z) < 1e-9);
    eq(bottom.length, 4, "底面四个点落在地面上");
    const cx = bottom.reduce((a, p) => a + p.x, 0) / 4, cy = bottom.reduce((a, p) => a + p.y, 0) / 4;
    assert(Math.hypot(cx - GROUND.x, cy - GROUND.y) < 1e-6, `底面中心在按下那一点（差 ${Math.hypot(cx - GROUND.x, cy - GROUND.y)}）`);
    // 第四十一刀：落定后的提示。点一下盒子顶面正中（盒子水平方向以原点为中心）：落定之后提示行是工具 settled 交回的那句，
    //   N = 刮到的处数（照老的话）；只刮到一张面 = 1 处、表里正好少一张面（测试自己数表）。
    const alive = (): number => { const F = d.reader.table(BOX, "face")!; let k = 0; for (let i = 0; i < F.end; i++) if (F.alive(i)) k++; return k; };
    const f0 = alive();
    r.base.setTool("erase");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));
    eq(r.base.state.gesture, null, "删除：落定了");
    eq(f0 - alive(), 1, "删除：刮到的是顶面这一张");
    eq(r.base.state.hint, "删除了 1 处", "删除：落定后提示行 = 删除了 N 处（不是预演时的「删除 1 处」）");
    r.base.close(); r.snap.close();
  });

  it("⑤ 拉出两步：松手等着、移出画布不落定、不按着挪 = 转朝向、再点一下落定；转过了按右键 = 不转直接落定", () => {
    const d = makeDoc(), cfg = cfgWith(["create", "kind", "box"]);
    const r = rig(d, ALL, cfg), n0 = d.reader.table(BOX, "point")!.end, s0 = steps(d);
    const R0 = 0.3, turn = 40 * Math.PI / 180;   // 离 0 / 90° 和贴轴都远（3° 以内才吸）
    const on = (a: number) => r.cam.project({ x: GROUND.x + R0 * Math.cos(a), y: GROUND.y + R0 * Math.sin(a), z: GROUND.z }, VP)!;
    const g0 = r.cam.project(GROUND, VP)!, s1 = on(0), s2 = on(turn);
    r.base.setTool("create");
    r.pointer(r.P("down", g0.x, g0.y));
    for (let k = 1; k <= 4; k++) r.pointer(r.P("move", g0.x + (s1.x - g0.x) * k / 4, g0.y + (s1.y - g0.y) * k / 4));
    r.pointer(r.P("up", s1.x, s1.y));
    eq(r.base.state.gesture?.phase, "wait", "拖过了松手 = 等着转朝向");
    assert(d.gestureOpen, "手势还开着（还没落定）");
    r.pointer(r.P("leave", s1.x, s1.y));
    eq(r.base.state.gesture?.phase, "wait", "移出画布 = 接着等");
    r.pointer(r.P("move", s2.x, s2.y));   // 没按着挪：照样递 frame
    r.pointer(r.P("down", s2.x, s2.y)); r.pointer(r.P("up", s2.x, s2.y));   // 再点一下 = 落定（再抬起照样问 lift）
    eq(r.base.state.gesture, null, "落定了");
    eq(steps(d), s0 + 1, "一步");
    const bottom = pointsFrom(d, n0).filter((p) => Math.abs(p.z - GROUND.z) < 1e-9);
    eq(bottom.length, 4, "底面四个点");
    for (const p of bottom) {   // 方块转了 turn：四个角在 turn + 45° + k·90°
      const a = Math.atan2(p.y - GROUND.y, p.x - GROUND.x) - turn - Math.PI / 4, q = Math.PI / 2, m = ((a % q) + q) % q;
      assert(Math.min(m, q - m) < 1e-9, `角 ${(a * 180 / Math.PI).toFixed(6)}° 是 90° 的整数倍`);
    }
    r.base.close(); r.snap.close();
    // 第四十一刀：手势里的右键 = 不转直接落定（老的 commitInPlace）。同样拖出、同样转过 turn，再按右键：方块照起始朝向，四个角在 45° + k·90°。
    const d2 = makeDoc(), r2 = rig(d2, ALL, cfg!), m0 = d2.reader.table(BOX, "point")!.end, t0 = steps(d2);
    r2.base.setTool("create");
    r2.pointer(r2.P("down", g0.x, g0.y));
    for (let k = 1; k <= 4; k++) r2.pointer(r2.P("move", g0.x + (s1.x - g0.x) * k / 4, g0.y + (s1.y - g0.y) * k / 4));
    r2.pointer(r2.P("up", s1.x, s1.y));
    r2.pointer(r2.P("move", s2.x, s2.y));
    r2.pointer(r2.P("secondary", s2.x, s2.y));
    eq(r2.base.state.gesture, null, "右键：落定了");
    eq(steps(d2), t0 + 1, "右键：一步");
    const b2 = pointsFrom(d2, m0).filter((p) => Math.abs(p.z - GROUND.z) < 1e-9);
    eq(b2.length, 4, "右键：底面四个点");
    for (const p of b2) {
      const a = Math.atan2(p.y - GROUND.y, p.x - GROUND.x) - Math.PI / 4, q = Math.PI / 2, m = ((a % q) + q) % q;
      assert(Math.min(m, q - m) < 1e-9, `右键：角 ${(a * 180 / Math.PI).toFixed(6)}° 是 90° 的整数倍（没转）`);
    }
    r2.base.close(); r2.snap.close();
  });

  it("⑥ 拉出等着的时候 Esc / 指针取消 / 换工具 = 一个字不变、历史不多一步", () => {
    const d = makeDoc(), r = rig(d);
    const g0 = r.cam.project(GROUND, VP)!, s1 = r.cam.project({ x: GROUND.x + 0.3, y: GROUND.y + 0.1, z: GROUND.z }, VP)!;
    for (const how of ["esc", "cancel", "switch"] as const) {
      const s0 = steps(d), l0 = look(d);
      r.base.setTool("create");
      r.pointer(r.P("down", g0.x, g0.y)); r.pointer(r.P("move", s1.x, s1.y));
      r.key("3"); r.key("0");   // 第一步打的数
      assert(r.base.state.typing !== null, `${how}：第一步打的字收到了`);
      r.pointer(r.P("up", s1.x, s1.y));
      eq(r.base.state.gesture?.phase, "wait", `${how}：等着`);
      eq(r.base.state.typing, null, `${how}：进等着清掉第一步打的字（不留到第二步当角度）`);
      assert(look(d) !== l0, `${how}：等着的时候在预演（不然取消等于没测）`);
      if (how === "esc") r.key("Escape"); else if (how === "cancel") r.pointer(r.P("cancel", 0, 0)); else r.base.setTool("select");
      eq(d.gestureOpen, false, `${how}：手势关了`);
      eq(look(d), l0, `${how}：一个字不变`);
      eq(steps(d), s0, `${how}：历史不多一步`);
      eq(r.base.state.gesture, null, `${how}：底座的状态里没有手势`);
    }
    r.base.close(); r.snap.close();
  });

  it("⑦ 键盘起手（第四十一刀）：不按着也跟着走；Esc / 右键 = 工件一个字节不变、历史不多一步；按下 = 在那一点落定一步", () => {
    const d = makeDoc(), r = rig(d), none = { shift: false, ctrl: false, alt: false };
    r.base.setTool("select");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 先选顶面（键盘起手只动选区）
    const before = look(d), s0 = steps(d), pos0 = Array.from(d.reader.table(BOX, "point")!.column("position"));
    const to = { x: r.top.x + 30, y: r.top.y - 20 };
    for (const how of ["Esc", "右键"] as const) {
      r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
      eq(r.base.state.tool, "select", `${how}：模式工具还是选（快捷工具不写 state.tool）`);
      eq(r.base.state.gesture?.tool, "move", `${how}：这一个手势用的是快捷工具「移动」`);
      eq(r.base.state.gesture?.phase, "wait", `${how}：起手就是「等着」`);
      r.pointer(r.P("move", to.x, to.y));
      assert(look(d) !== before, `${how}：不按着挪 = 跟着走（这一帧的样子变了）`);
      if (how === "Esc") r.base.cancel(); else r.pointer(r.P("secondary", to.x, to.y));
      eq(r.base.state.gesture, null, `${how}：取消了`);
      eq(r.base.state.tool, "select", `${how}：取消之后还是模式工具「选」`);
      eq(look(d), before, `${how}：工件一个字节不变`);
      eq(steps(d), s0, `${how}：历史不多一步`);
    }
    r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    r.pointer(r.P("move", to.x, to.y));
    r.pointer(r.P("down", to.x, to.y));
    eq(r.base.state.gesture, null, "按下就落定（不等抬起）");
    eq(r.base.state.tool, "select", "落定之后还是模式工具「选」");
    r.pointer(r.P("up", to.x, to.y));
    eq(steps(d), s0 + 1, "一步（抬起不再多）");
    const pos1 = Array.from(d.reader.table(BOX, "point")!.column("position")), moved: number[] = [];
    for (let i = 0; i < pos0.length / 3; i++) if (pos0[3 * i] !== pos1[3 * i] || pos0[3 * i + 1] !== pos1[3 * i + 1] || pos0[3 * i + 2] !== pos1[3 * i + 2]) moved.push(i);
    eq(moved.length, 4, "动的正好是选中的顶面那四个点");
    const dd = (i: number, k: number) => pos1[3 * i + k] - pos0[3 * i + k];   // 微米；同一个平移作用在不同坐标上，浮点最后几位可以不同
    for (const i of moved) for (let k = 0; k < 3; k++) assert(Math.abs(dd(i, k) - dd(moved[0], k)) < 1e-6, `四个点挪的一样多（第 ${i} 个点第 ${k} 维差 ${dd(i, k) - dd(moved[0], k)} µm）`);
    assert(Math.hypot(dd(moved[0], 0), dd(moved[0], 1), dd(moved[0], 2)) > 1, "真挪了");
    r.base.close(); r.snap.close();
  });

  it("⑦½ 复制（Shift+D；2026-12-02）：键盘起手跟着走，按下落定一步 = 多一份顶面、原来的点不动、抄出来的挪开了；右键 = 抄出来的叠在原处留下（也是一步）；Esc = 一个字节不变", () => {
    const d = makeDoc(), r = rig(d), none = { shift: false, ctrl: false, alt: false };
    r.base.setTool("select");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 先选顶面
    const T = (k: string) => d.reader.table(BOX, k)!, n0 = { p: T("point").count, e: T("edge").count, f: T("face").count }, s0 = steps(d), before = look(d);
    const pos0 = Array.from(T("point").column("position")).slice(0, 3 * T("point").end), to = { x: r.top.x + 30, y: r.top.y - 20 };
    const enter = () => r.base.enterShortcutTool("copy", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    enter();
    eq(r.base.state.gesture?.tool, "copy", "这一个手势用的是快捷工具「复制」");
    r.pointer(r.P("move", to.x, to.y));
    r.base.cancel();
    eq(look(d), before, "Esc：工件一个字节不变"); eq(steps(d), s0, "Esc：历史不多一步");
    enter(); r.pointer(r.P("move", to.x, to.y)); r.pointer(r.P("down", to.x, to.y)); r.pointer(r.P("up", to.x, to.y));
    eq(steps(d), s0 + 1, "按下落定：一步");
    eq(`${T("point").count - n0.p}/${T("edge").count - n0.e}/${T("face").count - n0.f}`, "4/4/1", "多 4 个点、4 条边、1 张面");
    const pos1 = Array.from(T("point").column("position"));
    eq(JSON.stringify(pos1.slice(0, pos0.length)), JSON.stringify(pos0), "原来的点一个没动");
    const sel = (k: string) => { const t = T(k), c = t.column("selected"), out: number[] = []; for (let i = 0; i < t.end; i++) if (t.alive(i) && c[i] === 1) out.push(i); return out; };
    const newPts = sel("point");
    eq(newPts.length, 4, "选区 = 抄出来的 4 个点"); eq(sel("face").length, 1, "和抄出来的那张面");
    assert(newPts.every((p) => p >= pos0.length / 3), "选着的点都是新长的");
    const src = pos0.length / 3 - 0, dist = (p: number) => { let best = Infinity; for (let q = 0; q < src; q++) best = Math.min(best, Math.hypot(pos1[3 * p] - pos0[3 * q], pos1[3 * p + 1] - pos0[3 * q + 1], pos1[3 * p + 2] - pos0[3 * q + 2])); return best; };
    assert(newPts.every((p) => dist(p) > 1), "抄出来的点挪开了（不叠在任何一个原来的点上）");
    // 右键 = 叠在原处留下
    const s1 = steps(d), n1 = T("point").count;
    enter(); r.pointer(r.P("move", to.x + 10, to.y)); r.pointer(r.P("secondary", to.x + 10, to.y));
    eq(r.base.state.gesture, null, "右键：手势收了");
    eq(steps(d), s1 + 1, "右键：留下了一步"); eq(T("point").count - n1, 4, "右键：又多 4 个点");
    const pos2 = Array.from(T("point").column("position")), again = sel("point");
    assert(again.every((p) => newPts.some((q) => pos2[3 * p] === pos2[3 * q] && pos2[3 * p + 1] === pos2[3 * q + 1] && pos2[3 * p + 2] === pos2[3 * q + 2])), "右键：新抄出来的叠在被抄的那 4 个点上");
    r.base.close(); r.snap.close();
  });

  it("⑦⅞ 左栏的焊接（②b；2026-12-11，Maya 的 Target Weld）：拖一个点放到另一个点上 = 并过去、位置留在放下去的那个点；松在空处 = 不做；点一下 = 选", () => {
    const d = makeDoc(), r = rig(d);
    const T = (k: string) => d.reader.table(BOX, k)!;
    const alive = (): number => { const t = T("point"); let k = 0; for (let i = 0; i < t.end; i++) if (t.alive(i)) k++; return k; };
    const top = pointsFrom(d, 0).filter((p) => p.z > 0.5);
    eq(top.length, 4, "方块顶上 4 个角");
    // 两个顶角：屏幕上隔得最远的一对里挑一对相邻的（共一条边）就行，这里取第一个和离它最近的另一个
    const A = top[0], B = top.slice(1).sort((p, q) => Math.hypot(p.x - A.x, p.y - A.y) - Math.hypot(q.x - A.x, q.y - A.y))[0];
    const a = r.cam.project(A, VP)!, b = r.cam.project(B, VP)!;
    r.base.setTool("select");
    r.pointer(r.P("down", 5, 5)); r.pointer(r.P("up", 5, 5));   // 新建的方块整个选着：点空白清掉选区，下面从「没有选区」开始
    eq(selectedElements(d.reader, BOX, "point").length, 0, "从没有选区开始");
    const n0 = alive(), s0 = steps(d);
    r.base.setTool("target_weld");
    eq(r.base.state.tool, "target_weld", "左栏拿得起焊接");
    // 松在空处：不做
    r.pointer(r.P("down", a.x, a.y)); r.pointer(r.P("move", 5, 5)); r.pointer(r.P("up", 5, 5));
    eq(alive(), n0, "松在空处：一个点都没并"); eq(steps(d), s0, "松在空处：历史不多一步");
    // 拖到另一个点上
    r.pointer(r.P("down", a.x, a.y)); r.pointer(r.P("move", (a.x + b.x) / 2, (a.y + b.y) / 2)); r.pointer(r.P("move", b.x, b.y)); r.pointer(r.P("up", b.x, b.y));
    eq(steps(d), s0 + 1, "拖到另一个点上松手：一步");
    eq(alive(), n0 - 1, "少了一个点");
    const after = pointsFrom(d, 0), near = (p: { x: number; y: number; z: number }) => after.filter((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 1e-6).length;
    eq(near(B), 1, "放下去的那个点的位置上有一个点"); eq(near(A), 0, "拖起来的那个点的位置上没有点了");
    // 点一下 = 普通的选区操作
    const c = r.cam.project(top.find((p) => near(p) === 1 && p !== B)!, VP)!;
    r.pointer(r.P("down", c.x, c.y)); r.pointer(r.P("up", c.x, c.y));
    eq(selectedElements(d.reader, BOX, "point").length, 1, "点一下：选上了点中的点"); eq(alive(), n0 - 1, "点一下：没有并点");
    // 有选区：按在选着的点上拖 = 整块选区一起并到放下去的那个点上
    const rest = after.filter((p) => p.z > 0.5 && near(p) === 1 && Math.hypot(p.x - B.x, p.y - B.y, p.z - B.z) > 1e-6 && r.cam.project(p, VP)!.x !== c.x);
    const e = r.cam.project(rest[0], VP)!;
    r.pointer(r.P("down", e.x, e.y, { shift: true, ctrl: false, alt: false })); r.pointer(r.P("up", e.x, e.y, { shift: true, ctrl: false, alt: false }));   // Shift 点 = 加选
    eq(selectedElements(d.reader, BOX, "point").length, 2, "选着两个点");
    const s2 = steps(d);
    r.pointer(r.P("down", c.x, c.y)); r.pointer(r.P("move", (c.x + b.x) / 2, (c.y + b.y) / 2)); r.pointer(r.P("move", b.x, b.y)); r.pointer(r.P("up", b.x, b.y));
    eq(steps(d), s2 + 1, "一步"); eq(alive(), n0 - 3, "两个选着的点都并到了放下去的点上");
    const last = pointsFrom(d, 0);
    eq(last.filter((q) => Math.hypot(q.x - B.x, q.y - B.y, q.z - B.z) < 1e-6).length, 1, "位置留在放下去的那个点");
    r.base.close(); r.snap.close();
  });

  it("⑦⅞½ 合并 › 到最后一个（2026-12-11，Blender Merge > At Last）：并到 Active 的那个点上；Active 不是选着的点 = 不出这一项", () => {
    const d = makeDoc(), cam = camera(), snap = openSnapCache(d, "Snap");
    const base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => true, keyItems: (c, q, act) => (q ? FREEFORM.keyItems(c, q, act) : null) });
    let t = 0;
    const P = (kind: RawKind, x: number, y: number, shift = false): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift, ctrl: false, alt: false } } });
    const pointer = feeder(base), tap = (q: { x: number; y: number }, shift = false): void => { pointer(P("down", q.x, q.y, shift)); pointer(P("up", q.x, q.y, shift)); };
    const sample = (q: { x: number; y: number }) => ({ ...P("move", q.x, q.y).s, clicks: 1, motion: null });
    const lastItem = (q: { x: number; y: number }) => base.keyItems(sample(q), "merge.menu")?.find((i) => i.id === "merge:last");
    base.setTool("select");
    tap({ x: 5, y: 5 });   // 点空白：清掉选区
    const top = pointsFrom(d, 0).filter((p) => p.z > 0.5), A = top[0], B = top[1];
    const a = cam.project(A, VP)!, b = cam.project(B, VP)!;
    eq(lastItem(b), undefined, "没有选着的 Active 点：不出「到最后一个」");
    tap(a, true); tap(b, true);   // Shift 点：加选，后点的那个成为 Active
    eq(selectedElements(d.reader, BOX, "point").length, 2, "选着两个点");
    const item = lastItem(a);
    assert(item && item.calls, "Active 是选着的点：出「到最后一个」");
    d.runGesture(item!.calls!());
    const after = pointsFrom(d, 0), at = (p: { x: number; y: number; z: number }) => after.filter((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 1e-6).length;
    eq(at(B), 1, "并到了 Active（后点的那个）的位置"); eq(at(A), 0, "先点的那个的位置上没有点了");
    base.close(); snap.close();
  });

  it("⑦¾ 左栏的复制（②b；2026-12-02）：没有选区、直接在面上按下拖 = 复制它（选区落在抄出来的那一份上）；点一下不拖 = 不复制；Shift+R = 对现在的选区再做一次，连按排成一排", () => {
    const d = makeDoc(), r = rig(d);
    const T = (k: string) => d.reader.table(BOX, k)!, n0 = T("point").count, s0 = steps(d);
    const sel = (k: string) => { const t = T(k), out: number[] = []; if (!t.columns().some((c) => c.name === "selected")) return out; const c = t.column("selected"); for (let i = 0; i < t.end; i++) if (t.alive(i) && c[i] === 1) out.push(i); return out; };
    const at = (p: number) => { const P = T("point").column("position"); return [P[3 * p], P[3 * p + 1], P[3 * p + 2]]; };
    r.base.setTool("copy");
    eq(r.base.state.tool, "copy", "左栏拿得起复制（有模式工具的变体）");
    // 点一下不拖：这把工具不复制
    r.pointer(r.P("down", r.topSide.x, r.topSide.y)); r.pointer(r.P("up", r.topSide.x, r.topSide.y));
    eq(T("point").count, n0, "点一下不拖：没有多出点");
    eq(sel("face").length, 1, "点一下不拖：归默认选择行为，选上了点中的面");
    r.base.setTool("select");
    r.pointer(r.P("down", 5, 5)); r.pointer(r.P("up", 5, 5));   // 点空白：清掉选区，下面从「没有选区」开始
    r.base.setTool("copy");
    eq(sel("face").length + sel("edge").length + sel("point").length, 0, "从没有选区开始");
    const s1 = steps(d), to = { x: r.top.x + 40, y: r.top.y - 30 };
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("move", to.x, to.y)); r.pointer(r.P("up", to.x, to.y));
    eq(steps(d), s1 + 1, "按下拖、松手：一步");
    eq(T("point").count - n0, 4, "多了 4 个点（顶面抄了一份）");
    const first = sel("point");
    eq(first.length, 4, "选区 = 抄出来的 4 个点"); eq(sel("face").length, 1, "和抄出来的那张面");
    const o = r.base.state.lastStepEdit;
    assert(o && o.edit.repeat, "落定交出的马后炮带着「再做一次」");
    const lse = openLastStepEdit(d);
    lse.offer(o!.step, o!.edit);
    // 连按两次：每次从上一次抄出来的那一份再抄一份、挪同样多
    const p1 = first.map(at);
    eq(lse.repeat(BOX), "又做了一次：复制", "第一次");
    const second = sel("point"), p2 = second.map(at);
    eq(lse.repeat(BOX), "又做了一次：复制", "第二次");
    const third = sel("point"), p3 = third.map(at);
    eq(steps(d), s1 + 3, "每按一次多一步"); eq(T("point").count - n0, 12, "一共抄了三份");
    eq(lse.now(), null, "再做一次之后马后炮收起（它认的是原来那批图元）");
    const step = (a: number[][], b: number[][]) => JSON.stringify(a.map((p, i) => p.map((x, k) => Math.round(b[i][k] - x))));
    eq(step(p2, p3), step(p1, p2), "三份之间隔得一样远（排成一排）");
    assert(third.every((p) => !second.includes(p) && !first.includes(p)), "选区每次都换到最新的那一份");
    eq(lse.repeat("00000000-0000-4000-8000-00000000ffff" as never), "再做一次（复制）：现在没有能做的选区", "换了一层：不做");
    d.undo();
    eq(lse.repeat(BOX), "再做一次：上一步不能再做一次", "撤销之后历史最上面不是那一步了：不做");
    r.base.close(); r.snap.close();
  });

  it("⑦⅞ 手势里按住 Ctrl = 这一下吸附反过来、松开复原（照 Blender；底座管，问过「这一下吸不吸」的工具都带）", () => {
    const d = makeDoc(), r = rig(d), ctrl = { shift: false, ctrl: true, alt: false }, none = { shift: false, ctrl: false, alt: false };
    r.base.setTool("select");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));
    for (const tool of ["move", "copy", "extrude"]) {
      r.base.enterShortcutTool(tool, { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
      r.pointer(r.P("move", r.top.x + 20, r.top.y - 10));
      eq(r.base.state.once?.snap ?? null, null, `${tool}：没按 Ctrl = 照锁钮（这个夹具里锁钮开着）`);
      r.base.key({ kind: "down", key: "Control", mods: ctrl });
      eq(r.base.state.once?.snap, false, `${tool}：按住 Ctrl = 这一下吸附关`);
      r.base.key({ kind: "up", key: "Control", mods: none });
      eq(r.base.state.once?.snap, true, `${tool}：松开 = 回到开`);
      r.base.cancel();
      eq(r.base.state.once, null, `${tool}：手势完了，空心的那一层没了`);
    }
    r.base.close(); r.snap.close();
  });

  it("⑧ 马后炮（第四十一刀；UX 表第 43 件起改参数归马后炮模块，底座只交出去）：改一个值 = 历史条数不变、撤销一次回到手势之前；命令拒了 = 一个字节不变、提示行有话；最上面不是那一步了 = 不改、收起", () => {
    const d = makeDoc(), cfg = cfgWith(["create", "kind", "cylinder"], ["create", "size", 0.5]);
    const r = rig(d, ALL, cfg), at = r.cam.project(GROUND, VP)!, s0 = steps(d), L0 = look(d);
    const alive = (): number => { const T = d.reader.table(BOX, "point")!; let k = 0; for (let i = 0; i < T.end; i++) if (T.alive(i)) k++; return k; };
    const p0 = alive();
    r.base.setTool("create");
    r.pointer(r.P("down", at.x, at.y)); r.pointer(r.P("up", at.x, at.y));
    const o = r.base.state.lastStepEdit;
    assert(o, "落定了底座就交出马后炮的那一份");
    const lse = openLastStepEdit(d);
    lse.offer(o!.step, o!.edit);
    const a = lse.now();
    eq(a!.fields.map((f) => f.key).join(","), "align,size,segments,spin", "圆柱的马后炮 = 对齐、尺寸、段数、朝向（照老的）");
    eq(a!.values.segments, 16, "段数从 16 起");
    eq(steps(d), s0 + 1, "落定一步");
    const d16 = alive() - p0;
    assert(d16 > 0, "建出了点");
    lse.change("segments", 8);
    eq(steps(d), s0 + 1, "改一个值：历史条数不变");
    eq(lse.now()?.values.segments, 8, "马后炮里的值跟着改");
    eq((alive() - p0) * 2, d16, "换成 8 段：点数正好一半（是替换那一步，不是在后面又加一个）");
    const L8 = look(d);
    const said = lse.change("segments", 2);   // 段数合不合法归命令（3 到 1024）：工具照传，命令拒
    eq(look(d), L8, "命令拒了：工件一个字节不变");
    eq(steps(d), s0 + 1, "命令拒了：历史条数不变");
    assert(/没改成/.test(said ?? ""), `命令拒了：有话说（「${said}」）`);
    eq(lse.now()?.values.segments, 8, "命令拒了：马后炮里的值还是 8");
    d.undo();
    eq(look(d), L0, "撤销一次 = 回到手势之前");
    lse.change("segments", 12);   // 不先 check()：看马后炮模块自己认不认得「最上面已经不是那一步了」
    eq(look(d), L0, "最上面不是那一步了：不改");
    eq(steps(d), s0, "最上面不是那一步了：历史一条不多不少");
    eq(lse.now(), null, "最上面不是那一步了：马后炮收起");
    r.base.close(); r.snap.close();
  });
  it("⑨ 操纵手柄（UX 表第 45 件，2026-12-02）：有选区就挂着；点一下 = 普通的选区操作；点把手 = 什么都不做（2026-12-11 起不换朝向）；点空处 = 清掉选区、手柄跟着没 = 历史里没有多出改几何的一步", () => {
    const d = makeDoc(), cam = camera(), snap = openSnapCache(d, "Snap");
    const opts = openConfig(CONFIG_GROUPS);
    const base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => true, options: (t: string) => toolRow(t, opts.get), setHandleSetting: (g, k, v) => { opts.set(g, storedKey(g, k), v); } });
    const top = cam.project({ x: 0, y: 0, z: 1 }, VP)!, g = cam.project(GROUND, VP)!;
    let t = 0;
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 1000), mods: { shift: false, ctrl: false, alt: false } } });   // 每一下隔一秒 = 隔过连击窗口
    const pointer = feeder(base);
    const tap = (x: number, y: number): void => { pointer(P("down", x, y)); pointer(P("up", x, y)); };
    base.setTool("extrude");
    tap(g.x, g.y);   // 点空处 = 默认选择行为清掉选区
    eq(base.marks.handles, null, "没有选区 = 没有手柄");
    const s0 = steps(d);
    tap(top.x, top.y);   // 挤出里点一下没选的面 = 选上它（默认选择行为），不挤
    assert(base.marks.handles !== null && base.marks.handles.family === "pull", "有选区 = 挂着挤出那一家");
    eq(steps(d), s0 + 1, "点一下 = 只多一步选的");
    const before = look(d);
    const o = cam.project(base.marks.handles!.origin, VP)!;
    tap(o.x, o.y);   // 点在挤出的圆点上：挤出那一家永远朝法向，没有朝向可换；点一下 = 取消这一下，什么都不变
    eq(opts.get("transform", "orientation"), "object", "点挤出的把手不换朝向");
    eq(look(d), before, "点挤出的圆点：工件一个字节不变");
    base.setTool("transform");
    tap(o.x, o.y);   // 变换：点在把手上（中心）
    eq(opts.get("transform", "orientation"), "object", "点变换的把手不换朝向（2026-12-11 起，朝向只在工具仪表盘上选）");
    base.setTool("extrude");
    eq(look(d), before, "点变换的把手：工件一个字节不变");
    tap(g.x, g.y);
    eq(base.marks.handles, null, "点空处 = 选区清掉、手柄跟着没");
    base.close(); snap.close();
  });
  // UX 表第 76 件（created 2026-12-03 by Claude Opus 5.5；讨论 ai-docs/talks/20261203-gizmo-axis-edit.md）：改过的轴只活在这一次变换里。
  it("⑩ 改轴：点点 = 中心挪过去、点面 = Z 沿法向；没点中 = 不改；Esc 分两层（拖到一半 = 只取消这一拖、改过的轴留着；没手势 = 丢掉改过的轴）；落定 = 回到规则档", () => {
    const d = makeDoc(), cam = camera(), snap = openSnapCache(d, "Snap"), opts = openConfig(CONFIG_GROUPS);
    const base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => false, options: (t: string) => toolRow(t, opts.get), setHandleSetting: (gr, k, v) => { opts.set(gr, storedKey(gr, k), v); } });
    let t = 0;
    const J = (x: unknown): string => JSON.stringify(x);
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 1000), mods: { shift: false, ctrl: false, alt: false } } });
    const pointer = feeder(base), at = (p: { x: number; y: number; z: number }) => cam.project(p, VP)!;
    const tap = (p: { x: number; y: number; z: number }): void => { const q = at(p); pointer(P("down", q.x, q.y)); pointer(P("up", q.x, q.y)); };
    const esc = (): void => base.cancel();
    const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, why: string): void => assert(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6, `${why}：${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    base.setTool("transform");
    tap({ x: 0.2, y: 0.15, z: 1 });   // 变换（①a）：点一下顶面 = 选上它（离开 Z 轴一点：顶面中心在屏幕上挨着 Z 的缩放块）
    near(base.marks.handles!.origin, { x: 0, y: 0, z: 1 }, "规则档：中间 = 顶面的中心");
    base.axisEdit();
    eq(base.state.axisEdit, true, "进了等着改轴");
    tap({ x: 0.5, y: 0.5, z: 1 });   // 点一个点
    eq(base.state.axisEdit, false, "一下就完");
    eq(J(base.state.customFrame), J({ orient: false, pivot: true }), "点点 = 只改中心");
    near(base.marks.handles!.origin, { x: 0.5, y: 0.5, z: 1 }, "把手摆到点上");
    esc();
    eq(base.state.customFrame, null, "没手势时 Esc = 丢掉改过的轴");
    near(base.marks.handles!.origin, { x: 0, y: 0, z: 1 }, "回到规则档");
    base.axisEdit(); tap(GROUND);
    eq(J([base.state.axisEdit, base.state.customFrame]), J([false, null]), "没点中 = 不改、也退出");
    base.axisEdit(); tap({ x: 0.2, y: 0.1, z: 1 });   // 点面
    eq(J(base.state.customFrame), J({ orient: true, pivot: true }), "点面 = 中心、朝向都改");
    near(base.marks.handles!.origin, { x: 0.2, y: 0.1, z: 1 }, "中心在点中处");
    near(base.marks.handles!.axes.z, { x: 0, y: 0, z: 1 }, "Z = 面的法向");
    const s0 = steps(d), l0 = look(d), o = at({ x: 0.2, y: 0.1, z: 1 });
    pointer(P("down", o.x, o.y)); pointer(P("move", o.x + 40, o.y + 20)); pointer(P("move", o.x + 60, o.y + 30));
    assert(d.gestureOpen && look(d) !== l0, "拖中心 = 挪着（预演）");
    esc(); pointer(P("up", o.x + 60, o.y + 30));
    eq(J([look(d), steps(d)]), J([l0, s0]), "拖到一半 Esc：一个字不变");
    eq(J(base.state.customFrame), J({ orient: true, pivot: true }), "拖到一半 Esc：改过的轴留着");
    pointer(P("down", o.x, o.y)); pointer(P("move", o.x + 40, o.y + 20)); pointer(P("up", o.x + 40, o.y + 20));
    eq(steps(d), s0 + 1, "拖完 = 落定一步");
    eq(base.state.customFrame, null, "落定 = 改过的轴没了");
    base.close(); snap.close();
  });
  it("⑪ 改轴之后旋转：马后炮里有朝向、变换中心两格，换成「中间」= 这一步改绕顶面中心转，换回「自定义」= 又绕改过的那一点；历史条数不变", () => {
    const d = makeDoc(), cam = camera(), snap = openSnapCache(d, "Snap"), opts = openConfig(CONFIG_GROUPS);
    const base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => false, options: (t: string) => toolRow(t, opts.get), setHandleSetting: (gr, k, v) => { opts.set(gr, storedKey(gr, k), v); } });
    let t = 0;
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 1000), mods: { shift: false, ctrl: false, alt: false } } });
    const pointer = feeder(base), at = (p: { x: number; y: number; z: number }) => cam.project(p, VP)!;
    const tap = (p: { x: number; y: number; z: number }): void => { const q = at(p); pointer(P("down", q.x, q.y)); pointer(P("up", q.x, q.y)); };
    /** 顶面四个点的中心（z = 1 的那几个点）。 */
    const topMid = () => { const ps = pointsFrom(d, 0).filter((p) => p.z > 0.5); return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length }; };
    base.setTool("transform");
    tap({ x: 0, y: 0, z: 1 });
    base.axisEdit(); tap({ x: 0.5, y: 0.5, z: 1 });   // 改轴：中心挪到顶面的一个角
    const q0 = at({ x: 0.2, y: -0.3, z: 1 }), q1 = at({ x: -0.3, y: 0.2, z: 1 });
    base.enterShortcutTool("rotate", { ...P("move", q0.x, q0.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    base.key({ kind: "down", key: "z", mods: { shift: false, ctrl: false, alt: false } });
    pointer(P("move", q1.x, q1.y)); pointer(P("down", q1.x, q1.y)); pointer(P("up", q1.x, q1.y));   // 绕 Z 转一下，按下落定
    const o = base.state.lastStepEdit;
    assert(o, "落定了交出马后炮");
    const s1 = steps(d), lse = openLastStepEdit(d);
    lse.offer(o!.step, o!.edit);
    eq(lse.now()!.fields.map((f) => f.key).join(","), "angle,orient,pivot", "旋转的马后炮 = 角度、朝向、变换中心");
    eq(lse.now()!.values.pivot, "custom", "这一步绕的是改过的那一点");
    const m1 = topMid();
    assert(Math.hypot(m1.x, m1.y) > 1e-3, "绕角转：顶面的中心挪开了");
    lse.change("pivot", "center");
    const m2 = topMid();
    assert(Math.hypot(m2.x, m2.y) < 1e-9, `换成「中间」= 绕顶面中心转：中心不动（${JSON.stringify(m2)}）`);
    eq(steps(d), s1, "换变换中心：历史条数不变");
    lse.change("pivot", "custom");
    const m3 = topMid();
    assert(Math.hypot(m3.x - m1.x, m3.y - m1.y) < 1e-9, "换回「自定义」= 又绕那个角");
    base.close(); snap.close();
  });
  it("⑬ 改过的轴只活到文档的下一次变动（2026-12-04，user 选「甲」：撤销只归元婴）：撤一步几何（选区没变）= 改过的轴没了；等着改轴时重做一步 = 改轴关掉", () => {
    const d = makeDoc(), r = rig(d), none = { shift: false, ctrl: false, alt: false };
    r.base.setTool("transform");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 选顶面
    r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    r.base.key({ kind: "down", key: "z", mods: none });
    r.pointer(r.P("move", r.top.x, r.top.y - 40)); r.pointer(r.P("down", r.top.x, r.top.y - 40)); r.pointer(r.P("up", r.top.x, r.top.y - 40));   // 顶面往上挪一点，落定一步（选区不变）
    const sel = JSON.stringify(selectedElements(d.reader, BOX, "face")), s1 = steps(d);
    const q = r.cam.project(pointsFrom(d, 0).filter((p) => p.z > 0.5)[0], VP)!;
    r.base.axisEdit(); r.pointer(r.P("down", q.x, q.y)); r.pointer(r.P("up", q.x, q.y));   // 改轴：点顶面的一个角
    eq(JSON.stringify(r.base.state.customFrame), JSON.stringify({ orient: false, pivot: true }), "改过了变换中心");
    eq(steps(d), s1, "改轴不进历史");
    assert(d.undo(), "撤一步");
    eq(JSON.stringify(selectedElements(d.reader, BOX, "face")), sel, "撤的是几何那一步，选区没变");
    eq(r.base.state.customFrame, null, "撤一步 = 改过的轴没了");
    r.base.axisEdit();
    eq(r.base.state.axisEdit, true, "等着改轴");
    assert(d.redo(), "重做一步");
    eq(r.base.state.axisEdit, false, "文档变了 = 改轴关掉");
    r.base.close(); r.snap.close();
  });
  it("⑭ 吸附的基点（2026-12-04，user「拖把手和键盘起手时用变换中心，直接拖几何时用最近的点」）：键盘起手挪顶面、吸到底面的一个角 = 落上去的是变换中心（顶面中间），不是离光标最近的那个角", () => {
    const d = makeDoc(), r = rig(d);
    r.base.setTool("transform");
    r.pointer(r.P("down", r.topSide.x, r.topSide.y)); r.pointer(r.P("up", r.topSide.x, r.topSide.y));   // 选顶面；变换中心 = 中间 = (0, 0, 1)
    const corner = { x: 0.5, y: -0.5, z: 0 }, q = r.cam.project(corner, VP)!;
    const p0 = pointsFrom(d, 0);
    r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    r.pointer(r.P("move", q.x, q.y)); r.pointer(r.P("down", q.x, q.y)); r.pointer(r.P("up", q.x, q.y));   // 光标压在底面那个角上 = 吸到它
    const p1 = pointsFrom(d, 0), top = p1.filter((_, i) => p0[i].z > 0.5);   // 原来在顶面上的那四个点（照行的先后对）
    const c = top.reduce((a, p) => ({ x: a.x + p.x / top.length, y: a.y + p.y / top.length, z: a.z + p.z / top.length }), { x: 0, y: 0, z: 0 });
    assert(top.length === 4, `顶面四个点（${top.length}）`);
    assert(Math.hypot(c.x - corner.x, c.y - corner.y, c.z - corner.z) < 1e-6, `顶面的中心落到那个角上：${JSON.stringify(c)}`);
    r.base.close(); r.snap.close();
  });
  it("⑫ 开着取整时光标压在模型上拖：落在面上不盖过取整，挪的量 = 吸附长度的整数倍（2026-12-04，user「取整被自我吸附给覆盖」）", () => {
    const opts = cfgWith(["transform", "snapToGrid", true], ["transform", "snapToGeometry", true]), L = Number(opts.get(optionGroup("transform", "snapLength")!, optionKey("transform", "snapLength")!));
    assert(L > 0, "吸附长度有一档");
    for (const lock of ["x", "y"] as const) {
      const d = makeDoc(), r = rig(d, ALL, opts);
      r.cam.pitch = 1.35;   // 几乎朝下看：光标射线穿过手里的顶面、打到不动的底面（斜着看会从侧面出去，侧面也在手里）
      const top = r.cam.project({ x: 0, y: 0, z: 1 }, VP)!;
      r.base.setTool("select");
      r.pointer(r.P("down", top.x, top.y)); r.pointer(r.P("up", top.x, top.y));   // 选顶面
      const p0 = pointsFrom(d, 0);
      r.base.enterShortcutTool("move", { ...r.P("move", top.x, top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
      r.key(lock);
      const w = r.cam.project({ x: lock === "x" ? 0.33 : 0.04, y: lock === "y" ? 0.33 : 0.04, z: 1 }, VP)!, to = { x: w.x + 3, y: w.y + 2 };   // 沿锁的那根轴拖约 0.33 m（不在一档上）
      r.pointer(r.P("move", to.x, to.y)); r.pointer(r.P("down", to.x, to.y)); r.pointer(r.P("up", to.x, to.y));
      const p1 = pointsFrom(d, 0), k = lock === "x" ? "x" : "y";
      const moved = p1.map((p, i) => p[k] - p0[i][k]).filter((v) => Math.abs(v) > 1e-9);
      assert(moved.length === 4, `锁 ${lock}：顶面四个点挪了（${moved.length}）`);
      const n = moved[0] / L;
      assert(Math.abs(n - Math.round(n)) < 1e-6, `锁 ${lock}：挪了 ${moved[0]} m，不是吸附长度 ${L} m 的整数倍`);
      r.base.close(); r.snap.close();
    }
  });
  it("⑮ 给上一步打数（反引号；UX 表第 103 件，2026-12-07）：把刚落定的那一下重新打开，打数 / X Y Z 走手势里的那一段；回车 / 按下 = 换掉那一步、历史不多一步；Esc / 再叫一次 = 原样", () => {
    const d = makeDoc(), r = rig(d);
    const zs = (): number => Math.max(...pointsFrom(d, 0).map((q) => q.z)), xs = (): number => Math.max(...pointsFrom(d, 0).map((q) => q.x));
    r.base.setTool("select"); r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 选顶面
    r.base.retypeLast();
    eq(r.base.state.gesture, null, "上一步是选（不收打数）= 什么都不做"); eq(d.gestureOpen, false);
    const l0 = look(d), s0 = steps(d), x0 = xs();
    r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    r.pointer(r.P("move", r.top.x + 40, r.top.y - 30)); r.key("z");
    r.pointer(r.P("down", r.top.x + 40, r.top.y - 30)); r.pointer(r.P("up", r.top.x + 40, r.top.y - 30));
    eq(r.base.state.gesture, null, "随便拖了一下，落定了"); eq(steps(d), s0 + 1, "多了一步");
    const z1 = zs();
    assert(Math.abs(z1 - 1) > 1e-6, "顶面沿 Z 挪开了");
    // 回车 = 换掉那一步
    r.base.retypeLast();
    assert(r.base.state.gesture?.again === true && d.gestureOpen, "重新打开了"); assert(Math.abs(zs() - z1) < 1e-9, "打开时样子和落定时一样（底座照留着的那一下手势重跑了一帧）"); eq(r.base.state.locks.axis, "z", "锁的轴带回来了");
    const lr = look(d); r.pointer(r.P("move", r.top.x - 200, r.top.y + 100)); eq(look(d), lr, "光标冻着：挪鼠标不重算");
    r.key("2"); assert(Math.abs(zs() - 3) < 1e-6, `打 2 = 沿 Z 挪 2（顶面到 3，现在 ${zs()}）`);
    r.key("Enter");
    eq(d.gestureOpen, false); eq(r.base.state.gesture, null); eq(steps(d), s0 + 1, "历史条数不变"); assert(Math.abs(zs() - 3) < 1e-6, "落定在 3");
    assert(r.base.state.lastStepEdit !== null, "马后炮换成新的那一步的");
    // 打了数字之后按 X = 换方向，数字留着；带回来的那串字像全选着：打的第一个字顶替它
    r.base.retypeLast(); eq(r.base.state.typing, "2", "上次打的字带回来");
    r.key("5"); eq(r.base.state.typing, "5", "第一个字顶替带回来的"); r.key("x"); eq(r.base.state.typing, "5", "按 X 数字留着"); eq(r.base.state.locks.axis, "x");
    r.pointer(r.P("down", 10, 10));   // 按下 = 确定
    eq(r.base.state.gesture, null); eq(steps(d), s0 + 1); assert(Math.abs(zs() - 1) < 1e-6 && Math.abs(xs() - (x0 + 5)) < 1e-6, `改成沿 X 挪 5（z ${zs()}，x ${xs()}）`);
    r.pointer(r.P("up", 10, 10)); eq(steps(d), s0 + 1, "确定的那一下不再起别的手势");
    // 重新打开之后什么都没动就确定 = 当取消办：原来那一步原样回来（号不变）
    { const lu = look(d), tu = d.topHistoryStep(); r.base.retypeLast(); assert(r.base.state.gesture?.again === true, "打开了"); r.key("Enter");
      eq(d.gestureOpen, false); eq(r.base.state.gesture, null); eq(look(d), lu, "没动就确定：一个字不变"); eq(d.topHistoryStep(), tu, "没动就确定：还是原来那一步"); eq(r.base.state.hint, "上一步没变"); }
    // Esc / 再叫一次 / 右键 = 原样；打了一样的数回车 = 照做一遍（元婴不留命令，没有东西可比），数据一样、历史条数不变
    const l2 = look(d);
    for (const how of ["esc", "again", "secondary", "same"] as const) {
      r.base.retypeLast(); r.key(how === "same" ? "5" : "9"); if (how !== "same") assert(look(d) !== l2, `${how}：在预演`);
      if (how === "esc") r.key("Escape"); else if (how === "again") r.base.retypeLast(); else if (how === "secondary") r.pointer(r.P("secondary", 10, 10)); else r.key("Enter");
      eq(d.gestureOpen, false, how); eq(r.base.state.gesture, null, how); if (how === "same") assert(Math.abs(zs() - 1) < 1e-6 && Math.abs(xs() - (x0 + 5)) < 1e-6, "same：点还在原处（那一步照做了一遍，戳是新的）"); else eq(look(d), l2, `${how}：一个字不变`); eq(steps(d), s0 + 1, `${how}：历史条数不变`);
    }
    d.undo(); eq(look(d), l0, "撤一步 = 回到拖之前");
    r.base.retypeLast(); eq(r.base.state.gesture, null, "历史最上面不是那一步了 = 不开");
  });
  it("⑯ 屏幕上的 Shift 钮写什么（2026-12-11）：选、挤出 = 加选；刀 = 没有（钮不露）；移动拖着 = 微调；取消之后回到加选", () => {
    const d = makeDoc(), r = rig(d);
    r.base.setTool("select"); eq(r.base.shiftMeaning(), "加选", "选");
    r.base.setTool("knife"); eq(r.base.shiftMeaning(), null, "刀：Shift 没有意思");
    r.base.setTool("extrude"); eq(r.base.shiftMeaning(), "加选", "挤出（②b）：按着 Shift 按下归默认选择行为");
    r.base.setTool("select");
    r.pointer(r.P("down", r.top.x, r.top.y)); r.pointer(r.P("up", r.top.x, r.top.y));   // 先选顶面
    r.base.enterShortcutTool("move", { ...r.P("move", r.top.x, r.top.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    eq(r.base.shiftMeaning(), "微调", "移动拖着：Shift = 微调");
    r.base.cancel();
    eq(r.base.shiftMeaning(), "加选", "取消之后回到选的意思");
  });
});

// 2026-11-28（Claude Opus 5.5，上岸表第 14 件剩下的「软选择」）：几把工具共用一个值（配置表的 share）。
// 上岸表第 95 件（created 2026-11-29 by Claude Fable 5.2）：元婴的行号反查被问到就建、建了就留着；哪一样还用得着由壳来说（src/user-space/tools/follow-edit-layer.ts）。
describe("根定义自己带几何（2026-12-07，user：「根可以是mesh，默认cube是根的几何」）", () => {
  /** 新文档开局的样子（src/app/boot.ts seedNewDocument）：根是一份 mesh，方块是它的几何，没有部件；人站在根这一层。 */
  function rootMeshDoc(): Doc {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED });
    const api = new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API]);   // 元婴返工工单第 6 刀：mesh.* 只在 APIRegistry，开局也经它
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    ]);
    return commandsThroughApi(d, api);
  }
  const hasExit = (base: ToolBase): boolean => base.state.keys.some((k) => k.does === "退一层");   // 提示行那一排（光标在空处时）
  it("站在根这一层：点得中根的面、挤得出来；空处的提示里没有「退一层」，在部件里面才有", () => {
    const d = rootMeshDoc(), cam = camera(), snap = openSnapCache(d, "Snap");
    let lp: readonly string[] = [];
    const base = openToolBase({ doc: d, scene: SCENE, layerPath: () => lp, setLayerPath: (q) => { lp = q; }, snap, tools: ALL, snapLock: () => true });
    const pointer = feeder(base), top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
    let t = 0;
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } } });
    base.setTool("select"); pointer(P("down", top.x, top.y)); pointer(P("up", top.x, top.y));
    eq(selectedElements(d.reader, ROOT, "face").length, 1, "点顶面 = 选中根的一张面");
    const faces0 = d.reader.table(ROOT, "face")!.end;
    base.enterShortcutTool("extrude", { ...P("move", top.x, top.y).s, clicks: 1, motion: null }, undefined, "keyboard");   // E
    pointer(P("move", top.x, top.y - 60)); pointer(P("down", top.x, top.y - 60)); pointer(P("up", top.x, top.y - 60));
    assert(d.reader.table(ROOT, "face")!.end > faces0, `挤出在根上多出了面（提示行：${base.state.hint}）`);
    pointer(P("move", 5, 5));   // 光标到空处
    eq(hasExit(base), false, "根这一层：不写「退一层」");
    eq(lp.length, 0, "还在根这一层");
  });
  it("在部件里面（老的开局）：空处的提示里有「退一层」", () => {
    const d = makeDoc(), r = rig(d);
    r.base.setTool("select"); r.pointer(r.P("move", 5, 5));
    eq(hasExit(r.base), true, "部件里面：写着「退一层」");
  });
});

describe("行号反查只给当前编辑到的这一层留着（上岸表第 95 件）", () => {
  const OTHER = "00000000-0000-4000-8000-0000000000aa";
  const prim = (g: string): ApiCall[] => [
    { name: "document.asset.add", args: { asset: g, type: "definitions", properties: { name: { value: "other" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: g, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ] as never;
  it("没有壳：命令问过的那样东西，反查建了就留着；有壳：落定之后不是当前这一层的被放掉，撤销重做之后也一样；放了再改照样对", () => {
    const B = makeDoc();
    B.runGesture(prim(OTHER));
    assert(B.thingsWithRowReferrers().includes(OTHER as never), `没有壳：建了就留着（${JSON.stringify(B.thingsWithRowReferrers())}）`);
    const A = makeDoc(), r = rig(A);
    const others = (): string => JSON.stringify(A.thingsWithRowReferrers().filter((t) => t !== BOX));
    eq(others(), "[]", "开的时候对齐过一次");
    A.runGesture(prim(OTHER));
    eq(others(), "[]", "落定之后：不是当前这一层（BOX）的被放掉");
    A.undo(); eq(others(), "[]", "撤销之后"); A.redo(); eq(others(), "[]", "重做之后");
    A.runGesture([{ name: "mesh.delete_elements", args: { asset: OTHER, faces: [0] } }]);   // 放了之后再改它的拓扑：命令和填洞重新问，照样对
    eq(others(), "[]", "再落定之后又放掉");
    eq(look(A), (() => { B.runGesture([{ name: "mesh.delete_elements", args: { asset: OTHER, faces: [0] } }]); return look(B); })(), "放过反查的那一份和没放过的那一份，文档逐格一样");
    r.base.close();
  });
});

describe("工具选项：几把工具共用的值（share）", () => {
  it("移动里开软选择、旋转缩放跟着开；值只存在共用的那个配置组；同名的定义各工具写成一样", () => {
    const c = cfgWith(["move", "proportional", true]);
    eq(toolRow("rotate", c.get).proportional, true, "旋转读到");
    eq(toolRow("scale", c.get).proportional, true, "缩放读到");
    const stored = () => c.exportHome("file") as Record<string, Record<string, unknown>>;
    eq(stored().proportional.enabled, true, "存在共用的那一组里");
    assert(!("enabled" in stored().move) && !("enabled" in stored().rotate), "各把工具自己的组里没有这个键");
    c.set(optionGroup("scale", "proportionalSize")!, optionKey("scale", "proportionalSize")!, 2.5);
    eq(toolRow("move", c.get).proportionalSize, 2.5, "缩放改的半径移动读到");
    c.set("proportional", "enabled", false);
    eq(stored().proportional.size, 2.5, "半径存在共用的那一组里"); eq(stored().proportional.enabled, false, "改回默认 = 存的是默认（住文件的键全部明写）");
    const seen = new Map<string, string>();
    for (const opts of Object.values(TOOL_OPTIONS as Record<string, Record<string, OptionDef>>)) for (const [k, d] of Object.entries(opts)) if (d.share) {
      // share 写着一把工具的名字 = 用那把工具自己的那一格（油漆桶的颜色 = 画笔的颜色，2026-12-15）：那一格得在、自己不是共用的，除了 share 写成一样
      const own = (TOOL_OPTIONS as Record<string, Record<string, OptionDef>>)[d.share]?.[k];
      if (d.share in TOOL_OPTIONS) { assert(own && !own.share, `${d.share} 自己有 ${k} 这一格`); eq(JSON.stringify({ ...d, share: undefined }), JSON.stringify(own), `${d.share}.${k}：写成一样`); continue; }
      const key = `${d.share}.${k}`, j = JSON.stringify(d), was = seen.get(key);
      if (was !== undefined) eq(j, was, `${key}：每把工具写成一样`); else seen.set(key, j);
    }
  });
});

// 2026-11-28 Claude Opus 5.5（上岸表第 15 件）：吸附的规矩只在立场表一处（snapsNow），底座照这一下的设备和锁钮问它、工具只问 ctx.snaps。
// 2026-11-30 Claude Opus 5.5（user 11-30「shift变成微调，然后吸附是之前有一个手动开关的」）：只看锁钮，Shift 不管吸附。
describe("这一下吸不吸：只看锁钮（controller/stance.ts snapsNow）", () => {
  it("锁钮开 = 吸、关 = 不吸", () => { eq(snapsNow(true), true, "锁钮开"); eq(snapsNow(false), false, "锁钮关"); });
});

// 2026-11-28 Claude Opus 5.5（上岸表第 15 件）：画画还没进新的线，配置表里笔 / 橡皮的出厂值照笔的记录写成数；这里对着笔的记录核（只在笔的记录里说一处，改了那里这里红）。
describe("配置表里画画的出厂值 = 换笔下拉里头一支笔的出厂值（绘制工单第 25 刀改：几支笔照画画软件的出厂笔，src/controller/brush-presets.ts）", () => {
  it("笔、橡皮：可选的几支 = 预设表；默认 = 头一支；大小、硬度 = 那一支的", async () => {
    const { PEN_PRESETS, ERASER_PRESETS } = await import("../src/controller/brush-presets.ts");
    for (const [o, rows, what] of [[TOOL_OPTIONS.paint_pen, PEN_PRESETS, "笔"], [TOOL_OPTIONS.paint_eraser, ERASER_PRESETS, "橡皮"]] as const) {
      eq(JSON.stringify(o.brush.values.map((v) => [v.id, v.label])), JSON.stringify(rows.map((r) => [r.id, r.label])), `${what}：可选的几支`);
      eq(o.brush.def, rows[0].id, `${what}：默认那一支`);
      eq(o.hardness.def, rows[0].hardness, `${what}：硬度`);
    }
  });
});

// 修改器工单第 3、4 刀（2026-12-07，Claude Fable 5.2）：在 mirror 镜出来的那一半上起手。
import { MODIFIERS_API, MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
describe("在修改器算出来的那一半上起手（修改器工单第 3、4 刀）", () => {
  const MIRROR = "00000000-0000-4000-a000-000000000001";
  /** 根是一份 mesh：方块摆在 x = 2 那一侧，挂一个 x 的 mirror（另一半在 x = −2 那一侧）。 */
  function mirrorDoc(): Doc {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, MODIFIERS_REGISTRATION as never], unstamped: STANDARD_UNSTAMPED });
    const x = commandsThroughApi(d, new APIRegistry(d, [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API, MODIFIERS_API]));
    x.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [2, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
      { name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: MIRROR, params: { axis: "x" } } },
    ]);
    return x;
  }
  /** 吸附对象里的点（米）：存着的那一次出现（没有位移换算、或者是单位阵）和另一次出现分开。 */
  function occurrences(d: Doc): { stored: Map<number, { x: number; y: number; z: number }>; moved: Map<number, { x: number; y: number; z: number }> } {
    const sh = snapTargetsOf(d).fromScratch(ROOT)!, P = sh.points, M = sh.motion.points, stored = new Map(), moved = new Map();
    for (let i = 0; i < P.count; i++) {
      const p = { x: P.position[3 * i], y: P.position[3 * i + 1], z: P.position[3 * i + 2] };
      const same = !M || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((k) => M[12 * i + k] === (k === 0 || k === 5 || k === 10 ? 1 : 0));
      (same ? stored : moved).set(P.row[i], p);
    }
    return { stored, moved };
  }
  function setup() {
    const d = mirrorDoc(), cam = camera(), snap = openSnapCache(d, "Snap");
    cam.halfH = Math.tan(cam.fovY / 2) * 8;
    let lp: readonly string[] = [], t = 0;
    const base = openToolBase({ doc: d, scene: SCENE, layerPath: () => lp, setLayerPath: (q) => { lp = q; }, snap, tools: ALL, snapLock: () => false });
    const pointer = feeder(base);
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } } });
    const drag = (a: { x: number; y: number }, dx: number, dy: number) => { pointer(P("move", a.x, a.y)); pointer(P("down", a.x, a.y)); for (let k = 1; k <= 5; k++) pointer(P("move", a.x + dx * k / 5, a.y + dy * k / 5)); pointer(P("up", a.x + dx, a.y + dy)); };
    return { d, cam, base, pointer, P, drag };
  }
  it("吸附对象：每个存着的点出现两次，另一次出现带着位移换算（x 反号）；点中另一半 = 点中存着的那一行，两半一起选上", () => {
    const { d, cam, base, pointer, P } = setup(), o = occurrences(d);
    eq(o.stored.size, 8, "存着的八个点"); eq(o.moved.size, 8, "镜出来的八个点");
    for (const [row, p] of o.stored) { const m = o.moved.get(row)!; assert(m.x === -p.x && m.y === p.y && m.z === p.z, `第 ${row} 行的另一次出现在镜像面另一侧`); }
    const row = [...o.moved].sort((a, b) => b[1].z - a[1].z || a[1].x - b[1].x)[0][0], s = cam.project(o.moved.get(row)!, VP)!;
    base.setTool("select"); pointer(P("down", s.x, s.y)); pointer(P("up", s.x, s.y));
    eq(JSON.stringify(selectedElements(d.reader, ROOT, "point")), JSON.stringify([row]), "点另一半上的点 = 选上存着的那一行");
  });
  it("预选、拾取高亮画在光标下的那一次出现上：悬停在另一半的点上 = 高亮在另一半，不在存着的那一半（2026-12-09）", () => {
    const { d, cam, base, pointer, P } = setup(), o = occurrences(d);
    const snap2 = openSnapCache(d, "SnapForMarks");
    const marks = openInteractionMarks({ base, doc: d, scene: SCENE, layerPath: () => [], snap: snap2, camera: () => cam as never, vp: VP });
    const row = [...o.moved].sort((a, b) => b[1].z - a[1].z || a[1].x - b[1].x)[0][0], m = o.moved.get(row)!, p = o.stored.get(row)!;
    const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, msg: string) => assert(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, `${msg}（${JSON.stringify(a)} ≠ ${JSON.stringify(b)}）`);
    const pointOf = (role: string) => { const it = marks.items().find((q) => q.geometry === "points" && q.word === role) as { positions: number[] } | undefined; return it ? { x: it.positions[0], y: it.positions[1], z: it.positions[2] } : null; };
    base.setTool("select");
    let s = cam.project(m, VP)!; pointer(P("move", s.x, s.y));
    near(pointOf("preselect")!, m, "预选：光标在另一半的点上 = 画在另一半");
    s = cam.project(p, VP)!; pointer(P("move", s.x, s.y));
    near(pointOf("preselect")!, p, "预选：光标在存着的那一半的点上 = 画在存着的那一半");
    // 拾取高亮那一路：吸附交的 on 带着是哪一次出现，高亮照它画
    const w = snap2.world(ROOT, []), sm = cam.project(m, VP)!;
    const hit = freeformSnap(w, cam as never, VP, sm.x, sm.y, 12, { has: () => false })!;
    eq(hit.on?.row, row, "吸到另一半的点 = 存着的那一行");
    const hp = (highlightAux(w, { path: [], ...hit.on! }, [], "pick")[0] as unknown as { positions: number[] }).positions;
    near({ x: hp[0], y: hp[1], z: hp[2] }, m, "拾取高亮：吸到另一半的点 = 画在另一半");
  });
  it("挪：在另一半上的一个点上起手拖，镜出来的那个点跟着光标走，存着的那个点反着动；是一步，撤销回到原样", () => {
    const { d, cam, base, drag } = setup(), o = occurrences(d), before = look(d);
    const row = [...o.moved].sort((a, b) => b[1].z - a[1].z || a[1].x - b[1].x)[0][0], m0 = o.moved.get(row)!, p0 = o.stored.get(row)!, s = cam.project(m0, VP)!;
    base.setTool("tweak"); drag(s, 40, -25);
    const o1 = occurrences(d), m1 = o1.moved.get(row)!, p1 = o1.stored.get(row)!, s1 = cam.project(m1, VP)!;
    assert(Math.hypot(m1.x - m0.x, m1.y - m0.y, m1.z - m0.z) > 1e-6, `镜出来的点动了（提示行：${base.state.hint}）`);
    assert(Math.abs(s1.x - (s.x + 40)) < 1 && Math.abs(s1.y - (s.y - 25)) < 1, `镜出来的点落在光标下面（差 ${(s1.x - s.x - 40).toFixed(2)}, ${(s1.y - s.y + 25).toFixed(2)} 像素）`);
    assert(Math.abs((p1.x - p0.x) + (m1.x - m0.x)) < 1e-9 && Math.abs((p1.y - p0.y) - (m1.y - m0.y)) < 1e-9 && Math.abs((p1.z - p0.z) - (m1.z - m0.z)) < 1e-9, "存着的点的位移 = 镜出来的点的位移照镜像面反过来");
    d.undo(); eq(look(d), before, "撤销一步回到原样");
  });
  it("吸附「在镜像面上」（2026-12-09）：光标射线打到镜像面、落在这一层看得见的几何的外框里 = 吸上去；外框外面、没递镜像面 = 没有", () => {
    // 一张方片摆在 x 从 0.2 到 1 那一段，挂 x 的 mirror：两半中间 −0.2 到 0.2 是空的，镜像面从那里穿过
    let n = 0;
    const d0 = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, MODIFIERS_REGISTRATION as never], unstamped: STANDARD_UNSTAMPED });
    const d = commandsThroughApi(d0, new APIRegistry(d0, [...DOCUMENT_MODEL_API, FREEFORM.apiWith(modifierClipPlanes), PARTS_API, SELECTION_API, MODIFIERS_API]));
    d.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "plane", frame: { o: [0.6, 0, 0.5], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [0.8, 0.8, 0] } },
      { name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: MIRROR, params: { axis: "x" } } },
    ]);
    const cam = camera(), w = openSnapCache(d, "Snap").world(ROOT, []);
    const planes = [{ origin: { x: 0, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 } }];
    const s = cam.project({ x: 0, y: 0.3, z: 0.5 }, VP)!;   // 方片在 z = 0.5：落点不在三根轴上
    const hit = freeformSnap(w, cam as never, VP, s.x, s.y, 12, { has: () => false }, null, undefined, planes);
    eq(hit?.kind, "on-mirror-plane", "吸在镜像面上");
    assert(Math.abs(hit!.p.x) < 1e-9 && Math.abs(hit!.p.y - 0.3) < 1e-6 && Math.abs(hit!.p.z - 0.5) < 1e-6, `落点在光标下的镜像面上（${JSON.stringify(hit!.p)}）`);
    eq(freeformSnap(w, cam as never, VP, s.x, s.y, 12, { has: () => false }, null), null, "没递镜像面 = 没有");
    const far = cam.project({ x: 0, y: 3, z: 0.5 }, VP)!;
    eq(freeformSnap(w, cam as never, VP, far.x, far.y, 12, { has: () => false }, null, undefined, planes), null, "外框外面 = 没有");
  });
  it("把手出在点选时点中的那一半（2026-12-09）：点另一半上的点 = 变换的把手在那一半；框选 / 换了选区 = 回到存着的那一半", () => {
    const { d, cam, base, pointer, P } = setup(), o = occurrences(d);
    const row = [...o.moved].sort((a, b) => b[1].z - a[1].z || a[1].x - b[1].x)[0][0], m = o.moved.get(row)!, p = o.stored.get(row)!, s = cam.project(m, VP)!;
    base.setTool("transform");
    pointer(P("move", s.x, s.y)); pointer(P("down", s.x, s.y)); pointer(P("up", s.x, s.y));
    eq(JSON.stringify(selectedElements(d.reader, ROOT, "point")), JSON.stringify([row]), "点中的是存着的那一行");
    const h = base.marks.handles;
    assert(h !== null, "出了把手");
    assert(Math.hypot(h!.origin.x - m.x, h!.origin.y - m.y, h!.origin.z - m.z) < 1e-9, `把手在镜出来的那一半（${JSON.stringify(h!.origin)}，那一半的点 ${JSON.stringify(m)}）`);
    // 点存着的那一半上的同一个点 = 把手回到存着的那一半
    const sp = cam.project(p, VP)!;
    pointer(P("move", sp.x, sp.y)); pointer(P("down", sp.x, sp.y)); pointer(P("up", sp.x, sp.y));
    const h2 = base.marks.handles!;
    assert(Math.hypot(h2.origin.x - p.x, h2.origin.y - p.y, h2.origin.z - p.z) < 1e-9, "点存着的那一半 = 把手在存着的那一半");
  });
  it("G 跟着点选时点中的那一半（2026-12-09 返工）：点另一半上的点再按 G 挪，镜出来的点跟着光标走；笔进的助残 gizmo 也出在那一半", () => {
    const { d, cam, base, pointer, P } = setup(), o = occurrences(d);
    const row = [...o.moved].sort((a, b) => b[1].z - a[1].z || a[1].x - b[1].x)[0][0], m0 = o.moved.get(row)!, s = cam.project(m0, VP)!;
    base.setTool("transform");
    pointer(P("move", s.x, s.y)); pointer(P("down", s.x, s.y)); pointer(P("up", s.x, s.y));
    base.enterShortcutTool("move", { ...P("move", s.x, s.y).s, clicks: 1, motion: null }, undefined, "keyboard");
    assert(base.state.gesture !== null, `G 起了手（提示行：${base.state.hint}）`);
    for (let k = 1; k <= 5; k++) pointer(P("move", s.x + 8 * k, s.y - 5 * k));
    pointer(P("down", s.x + 40, s.y - 25)); pointer(P("up", s.x + 40, s.y - 25));
    const m1 = occurrences(d).moved.get(row)!, s1 = cam.project(m1, VP)!;
    assert(Math.abs(s1.x - (s.x + 40)) < 1 && Math.abs(s1.y - (s.y - 25)) < 1, `镜出来的点落在光标下面（差 ${(s1.x - s.x - 40).toFixed(2)}, ${(s1.y - s.y + 25).toFixed(2)} 像素）`);
    d.undo();
    // 笔进的 G = 助残 gizmo：出在点中的那一半
    base.enterShortcutTool("move", { ...P("move", s.x, s.y).s, clicks: 1, motion: null }, undefined, "pen");
    const h = base.marks.handles;
    assert(h !== null && Math.hypot(h.origin.x - m0.x, h.origin.y - m0.y, h.origin.z - m0.z) < 1e-9, `助残 gizmo 在镜出来的那一半（${JSON.stringify(h?.origin)}）`);
  });
  it("刀在另一半上起手（2026-12-09）：刀点各自换回存着的坐标，一刀从一半划到另一半 = 两段在镜像面上接上，切的是存着的那一份", () => {
    // 一张横跨镜像面的方片，加对称之后切开、留 x ≥ 0 那一半：存着的 = x 从 0 到 1 的那一片，镜出来的 = −1 到 0
    let n = 0;
    const d0 = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, MODIFIERS_REGISTRATION as never], unstamped: STANDARD_UNSTAMPED });
    const d = commandsThroughApi(d0, new APIRegistry(d0, [...DOCUMENT_MODEL_API, FREEFORM.apiWith(modifierClipPlanes), PARTS_API, SELECTION_API, MODIFIERS_API]));
    d.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "plane", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 0] } },
      ...addModifierCalls(ROOT, "mirror", MIRROR, { axis: "x" }, "positive"),
    ]);
    const cam = camera(), snap = openSnapCache(d, "Snap");
    cam.halfH = Math.tan(cam.fovY / 2) * 4;
    let t = 0;
    const base = openToolBase({ doc: d, scene: SCENE, layerPath: () => [], setLayerPath: () => {}, snap, tools: ALL, snapLock: () => false });
    const pointer = feeder(base);
    const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } } });
    const tap = (w: { x: number; y: number; z: number }) => { const s = cam.project(w, VP)!; pointer(P("move", s.x, s.y)); pointer(P("down", s.x, s.y)); pointer(P("up", s.x, s.y)); };
    const facesBefore = d.reader.table(ROOT, "face")!.end;
    base.setTool("knife");
    tap({ x: -0.5, y: -0.3, z: 0 });   // 第一个刀点在镜出来的那一半的面里
    assert(base.state.gesture !== null, `刀在另一半上起了手（${base.state.hint}）`);
    tap({ x: 0.5, y: 0.3, z: 0 });     // 第二个刀点在存着的那一半的面里：刀线跨过镜像面
    base.confirm();
    eq(base.state.gesture, null, "回车落刀");
    const T = d.reader.table(ROOT, "point")!, pos = T.column("position"), xs: number[] = [];
    for (let r = 0; r < T.end; r++) if (T.alive(r)) xs.push(pos[3 * r]);
    assert(xs.every((x) => x >= 0), `存着的点都还在 x ≥ 0 那一侧（${xs.join(", ")}）`);
    assert(d.reader.table(ROOT, "face")!.end > facesBefore, `存着的那一片被切开了（${base.state.hint}）`);
    // 刀线在存着的那一份上：从 (0.5, 0.3) 到镜像面上，再到第一个刀点换回来的 (0.5, −0.3)——两段在镜像面上接上
    const U = 1e6;   // 位置这一列存的是微米
    const near = (x: number, y: number) => { for (let r = 0; r < T.end; r++) if (T.alive(r) && Math.hypot(pos[3 * r] / U - x, pos[3 * r + 1] / U - y) < 1e-6) return true; return false; };
    assert(near(0.5, 0.3) && near(0.5, -0.3) && near(0, 0), "两个刀点都落在存着的那一片上（镜出来的那个换回来了），两段在镜像面上的 (0, 0) 接上");
  });
});

describe("笔在要重按的工具里：重按 = 下一步，抬笔 = 落定（2026-12-11，user「刀为什么没法重按下点 应该是重按下点，抬起commit」）", () => {
  it("刀：重按落第一个刀点、轻贴着挪、再重按落第二个、抬笔落刀；中途的重按不落定", () => {
    const d = makeDoc(), r = rig(d), s0 = steps(d), pts0 = d.reader.table(BOX, "point")!.end;
    const A = r.cam.project({ x: -0.3, y: -0.2, z: 1 }, VP)!, B = r.cam.project({ x: 0.3, y: 0.2, z: 1 }, VP)!, C = r.cam.project({ x: 0, y: 0.4, z: 1 }, VP)!;   // 方块以原点为中心、顶面 z = 1
    let t = 0;
    const E = (kind: string, at: { x: number; y: number }, motion: "tap" | "drag" | null = null) =>
      r.base.pointer({ x: at.x, y: at.y, pf: r.cam, vp: VP, device: "pen", pressure: 0.8, t: (t += 16), mods: { shift: false, ctrl: false, alt: false }, kind, clicks: 1, motion } as never);
    r.base.setTool("knife");
    E("hover", A); E("press", A); E("dragStart", A, "drag"); E("drag", B, "drag");   // 重按落笔（输入抽象层这时发「按下」），轻贴着挪出容差 = 开始拖
    assert(r.base.state.gesture !== null, `刀起了手（${r.base.state.hint}）`);
    E("repress", B, "drag");
    eq(r.base.state.hint, "切割：2 个刀点", "重按落了第二个刀点");
    assert(r.base.state.gesture !== null, "中途的重按不落定（刀还开着）");
    eq(r.base.state.gesture?.phase, "drag", "重按之后接着下一个刀点（不是等着）");
    E("drag", C, "drag");
    E("release", C, "drag");
    eq(r.base.state.gesture, null, "抬笔 = 落刀");
    eq(steps(d), s0 + 1, "一步");
    assert(d.reader.table(BOX, "point")!.end > pts0, `顶面被切开了（${r.base.state.hint}）`);
    r.base.close(); r.snap.close();
  });
});

// 2026-12-11（改名施工复查，Claude Fable 5.2）：键表里进快捷工具的每个动作 modal:<工具的 id> 指着一把登记过的工具。
//   起因：工具的 id 改名（pp → extrude、offset → inset、loopCut → loop_cut）之后键表没跟上，E、I、Ctrl+R 按下去什么都不做，测试是绿的（测试直接叫 enterShortcutTool，没经过键表）。
describe("键表和工具的 id 对得上", () => {
  it("键表每一层里 modal:<id> 的 id 都是登记过的工具；认动作名的写法认得带下划线的 id", async () => {
    const { ALL_LAYERS } = await import("../src/controller/keymap.ts");
    const ids = new Set(ALL.map((t) => t.id)), bad: string[] = [];
    for (const layer of ALL_LAYERS) for (const b of layer.bindings) { const m = /^modal:([^:]+)/.exec(b.action); if (m && !ids.has(m[1])) bad.push(`${b.chord} → ${b.action}（${layer.id}）`); }
    eq(bad.join("\n"), "", "键表里指着不存在的工具的");
    assert([...ids].some((id) => id.includes("_")), "对照：真有带下划线的工具 id");
  });
});

// ───── texel 的映射第 5 刀（2026-12-16，Claude Opus 5.5）：指着哪 = 鼠标位置的子像素的正中；拖着挪了多少 = 连续的量
import { pickArea, pickAt } from "../src/systems/pick/index.ts";
import { gripAt } from "../src/user-space/tools/handles.ts";
import { layoutScreen, onPage } from "../src/minccino/screen-layout.ts";
describe("鼠标位置的子像素", () => {
  // 一块格子很大的屏：80 × 60 个渲染像素，一格横竖各分 2 份；视口照屏自己的
  const l = layoutScreen({ pixelate: 1, fixed: { width: 80, height: 60, aspect: 1, fit: false, pointer_subpixels: 2 }, ratio: null, shell: false }, 800, 600, 1), V = onPage(l, 600, 1).viewport;
  const PLAIN = { w: V.w, h: V.h, full: V.full }, mid = (x: number, y: number) => V.cells.cellAt(x, y)!.pointerSubpixelCenter;
  const J = (v: unknown) => JSON.stringify(v, (_k, x) => (ArrayBuffer.isView(x) ? Array.from(x as Float64Array) : x));
  it("点选、吸附、把手的命中：和从那一格的正中问一样；同一格里挪光标，答案不变", () => {
    const d = makeDoc(), r = rig(d), w = r.snap.world(ROOT, [PART]), R = rnd(5); let hits = 0, grips = 0, moved = 0;
    const g = { origin: { x: 0, y: 0, z: 0.5 }, axes: { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } } as never;
    for (let i = 0; i < 600; i++) {
      const x = V.w * (0.25 + 0.5 * R()), y = V.h * (0.2 + 0.6 * R()), m = mid(x, y), o = { tolerance: 6, pointTolerance: 14 };
      const a = pickAt(w, r.snap.index(w, r.cam, V), r.cam, V, x, y, o);
      eq(J(a), J(pickAt(w, r.snap.index(w, r.cam, PLAIN), r.cam, PLAIN, m.x, m.y, o)), "点选"); if (a) hits++;
      eq(J(freeformSnap(w, r.cam, V, x, y, 12, { has: () => false })), J(freeformSnap(w, r.cam, PLAIN, m.x, m.y, 12, { has: () => false })), "吸附");
      const h = gripAt(g, "transform", r.cam, V, x, y); eq(J(h), J(gripAt(g, "transform", r.cam, PLAIN, m.x, m.y)), "把手"); if (h) grips++;
      if (J(pickAt(w, null, r.cam, PLAIN, x, y, o)) !== J(a)) moved++;
    }
    assert(hits > 200 && grips > 20 && moved > 100, `点中 ${hits}、抓到把手 ${grips}、和不取格不一样的 ${moved}`);
    r.base.close(); r.snap.close();
  });
  it("创建的落点 = 那一格的正中打到地面的地方", () => {
    const at = (vp: typeof PLAIN, x: number, y: number): unknown => {
      const d = makeDoc(), log: { last: readonly ApiCall[] | null } = { last: null }, r = rig(d, ALL, undefined, log), q = { ...r.P("down", x, y).s, vp };
      r.base.setTool("create"); r.pointer({ kind: "down", s: q }); r.pointer({ kind: "up", s: { ...q, t: q.t + 16 } });
      const c = log.last; r.base.close(); r.snap.close(); return c;
    };
    const s = camera().project({ x: 0.9, y: -0.7, z: 0 }, PLAIN)!, m = mid(s.x, s.y), a = at(V, s.x, s.y);
    assert(a !== null && J(a).includes("mesh.add_primitive"), J(a)); eq(J(a), J(at(PLAIN, m.x, m.y))); assert(J(a) !== J(at(PLAIN, s.x, s.y)), "这一点不在格的正中");
  });
  it("拖着移动、旋转、缩放：带不带格，挪的量一位不差，不是一格一格", () => {
    for (const tool of ["move", "rotate", "scale"]) {
      const run = (vp: typeof PLAIN): string[] => {
        const d = makeDoc(), cam = camera(), snap = openSnapCache(d, "Snap"), base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => false }), ptr = feeder(base); let t = 0;
        const P = (kind: RawKind, x: number, y: number): Evt => ({ kind, s: { x, y, pf: cam, vp, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } } });
        base.setTool("select"); const s = mid(cam.project({ x: 0.2, y: 0.15, z: 1 }, PLAIN)!.x, cam.project({ x: 0.2, y: 0.15, z: 1 }, PLAIN)!.y); ptr(P("down", s.x, s.y)); ptr(P("up", s.x, s.y));   // 选顶面
        base.enterShortcutTool(tool, { ...P("move", s.x + 60, s.y + 40).s, clicks: 1, motion: null }, undefined, "keyboard");
        const out: string[] = []; for (let i = 1; i <= 12; i++) { ptr(P("move", s.x + 60 + i * 0.7, s.y + 40 + i * 0.4)); out.push(J(pointsFrom(d, 0))); }   // 一步不到一个手感像素
        base.close(); snap.close(); return out;
      };
      const a = run(V), b = run(PLAIN);
      eq(a.join("\n"), b.join("\n"), tool); eq(new Set(a).size, 12, `${tool}：每一步都动了一点`);
    }
  });
});

// ───── 屏外的输入（2026-12-17，Claude Opus 5.5；ai-docs/20261216-render-correctness-and-precision.md 第六节）：位置定义在整个平面上，格只在屏里；起手要有格，续手只要位置
describe("屏外的输入", () => {
  // 一块四面有黑边的屏：80 × 60 格放大 8 倍，摆在 800 × 600 的画布上
  const l = layoutScreen({ pixelate: 1, fixed: { width: 80, height: 60, aspect: 1, fit: false }, ratio: null, shell: true }, 800, 600, 1), V = onPage(l, 600, 1).viewport;
  const J = (v: unknown) => JSON.stringify(v, (_k, x) => (ArrayBuffer.isView(x) ? Array.from(x as Float64Array) : x));
  const table = (d: Doc, k: string) => d.reader.table(BOX, k)!;
  const chosen = (d: Doc) => (["point", "edge", "face"] as const).map((k) => selectedElements(d.reader, BOX, k).length);
  /** 相机、底座、指针；target 挪相机，把方块的某一处推到屏的边上。 */
  function stage(target = { x: 0, y: 0, z: 0 }, snapLock = true) {
    const d = makeDoc(), cam = camera(); cam.target = target;
    const snap = openSnapCache(d, "Snap"), base = openToolBase({ doc: d, scene: SCENE, ...layerDeps(), snap, tools: ALL, snapLock: () => snapLock, context: () => ({ where: "empty", on: null, items: [{ id: "test", label: "测试", calls: () => [] }] }) as never }), ptr = feeder(base); let t = 0;
    const S = (x: number, y: number): RawPointerSample => ({ x, y, pf: cam, vp: V, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } });
    const P = (kind: Evt["kind"], x: number, y: number): void => ptr({ kind, s: S(x, y) });
    const at = (x: number, y: number) => ({ ...S(x, y), clicks: 1, motion: null });
    return { d, cam, base, snap, P, at, tap: (x: number, y: number) => { P("down", x, y); P("up", x, y); }, q: (x: number, y: number, z: number) => cam.project({ x, y, z }, V)!, close() { base.close(); snap.close(); } };
  }
  const OUT: readonly (readonly [number, number])[] = [[-20, 300], [V.w + 20, 300], [400, -20], [400, V.h + 20]];

  it("没有手势：屏外的点、拖、悬停、右键什么都不变；屏里的空处照旧", () => {
    const r = stage(), top = r.q(0.2, 0.15, 1), n0 = steps(r.d);
    r.base.setTool("select"); r.tap(top.x, top.y); eq(chosen(r.d)[2], 1, "选着顶面"); eq(steps(r.d), n0 + 1);
    const was = look(r.d);
    for (const [x, y] of OUT) {
      r.P("move", top.x, top.y); r.P("move", x, y); eq(r.base.marks.preselect, null); eq(r.base.marks.snap, null);
      r.tap(x, y); r.P("down", x, y); eq(r.base.state.gesture, null, "按下不起手"); r.P("move", top.x, top.y); r.P("move", 500, 400); eq(r.base.marks.area, null, "从屏外拖进来不拉框"); r.P("up", 500, 400);
      r.base.context(r.at(x, y)); eq(r.base.state.selectionWindow, null, "不弹菜单");
    }
    eq(look(r.d), was); eq(steps(r.d), n0 + 1);
    for (const tool of ["create", "knife", "paint_pen"]) { r.base.setTool(tool); for (const [x, y] of OUT) r.tap(x, y); eq(r.base.state.guard, null, tool); eq(r.base.state.gesture, null, tool); }
    eq(look(r.d), was, "别的工具也起不了手");
    r.base.setTool("select"); r.base.context(r.at(30, 30)); assert(r.base.state.selectionWindow !== null, "屏里空处右键 = 弹");
    r.tap(30, 30); eq(chosen(r.d).join(), "0,0,0", "屏里空处点 = 取消选择");
    r.close();
  });
  it("G 起手：在屏外按下 = 落定，右键 = 取消；光标在屏外按 G 照样起手，挪的量一样", () => {
    const run = (from: readonly [number, number], to: readonly [number, number], end: "press" | "right"): { pts: string; steps: number } => {
      const r = stage(undefined, false), top = r.q(0.2, 0.15, 1);
      r.base.setTool("select"); r.tap(top.x, top.y); const n0 = steps(r.d);
      r.base.enterShortcutTool("move", r.at(...from), undefined, "keyboard"); assert(r.base.state.gesture !== null, "起手了");
      r.P("move", ...to);
      if (end === "press") r.P("down", ...to); else r.base.secondary(r.at(...to));
      eq(r.base.state.gesture, null); if (end === "press") r.P("up", ...to);
      const out = { pts: J(pointsFrom(r.d, 0)), steps: steps(r.d) - n0 }; r.close(); return out;
    };
    const still = J(pointsFrom(makeDoc(), 0));
    const a = run([400, 300], [400, -60], "press"); eq(a.steps, 1, "屏外按下 = 落定"); assert(a.pts !== still);
    const b = run([400, 300], [400, -60], "right"); eq(b.steps, 0, "屏外右键 = 取消"); eq(b.pts, still);
    eq(run([-40, 300], [-40, -60], "press").steps, 1, "起点也在屏外");
  });
  it("拖着点出屏：位置连续（和没有边界的屏挪得一样），出屏之后不吸附", () => {
    const run = (vp: object, lock: boolean): string[] => {
      const r = stage(undefined, lock), p = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, y]) => r.q(x!, y!, 1)).reduce((a, b) => (b.x < a.x ? b : a)), out: string[] = [];
      r.base.setTool("select"); r.tap(p.x, p.y); eq(chosen(r.d)[0], 1, "选着一个点");
      r.base.enterShortcutTool("move", { ...r.at(p.x, p.y), vp } as never, undefined, "keyboard");
      for (let i = 1; i <= 12; i++) { r.base.pointer({ ...r.at(p.x - i * 60, p.y + i * 3.3), vp, kind: "hover" } as never); out.push(J(pointsFrom(r.d, 0)) + J(r.base.marks.snap?.kind ?? null)); }
      r.base.cancel(); r.close(); return out;
    };
    const { cells: _c, ...plain } = V;
    const a = run(V, false); eq(a.join("\n"), run(plain, false).join("\n"), "挪的量"); eq(new Set(a).size, 12, "每一步都动");
    const r = stage(), w = r.snap.world(ROOT, [PART]); let inside = 0;
    for (let x = -300; x < V.w + 300; x += 23) for (let y = -300; y < V.h + 300; y += 23) {
      const s = freeformSnap(w, r.cam, V, x, y, 12, { has: () => false });
      if (x < 0 || y < 0 || x >= V.w || y >= V.h) eq(s, null, `屏外 ${x}, ${y}`); else if (s) inside++;
    }
    assert(inside > 50, `屏里吸到 ${inside}`); r.close();
  });
  it("光标在屏里边上、顶点在屏外、在容差之内 = 点不中、吸不到；把手伸到屏外的那一头抓不到", () => {
    // 挪相机，让方块顶面的一个角刚好在屏的左边外面 4 个手感像素
    const tops = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const, cam = camera();
    const leftmost = (t: number): number => { cam.target = { x: t, y: 0, z: 0 }; return Math.min(...tops.map(([x, y]) => cam.project({ x, y, z: 1 }, V)!.x)); };
    const s0 = Math.sign(leftmost(0) + 4); let hi = leftmost(1) < leftmost(0) ? 0.1 : -0.1; while (Math.sign(leftmost(hi) + 4) === s0) hi *= 1.3;
    let lo = 0; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Math.sign(leftmost(m) + 4) === s0) lo = m; else hi = m; }
    const r = stage({ x: hi, y: 0, z: 0 }), c = tops.map(([x, y]) => r.q(x, y, 1));
    const { cells: _c, ...plain } = V; let seen = 0;
    const w = r.snap.world(ROOT, [PART]);
    for (const q of c) for (let dx = 0.5; dx < 9; dx++) {
      if (!(q.x < 0 && q.x > -8)) continue;
      const o = { tolerance: 6, pointTolerance: 14 }, x = dx, free = pickAt(w, null, r.cam, plain, x, q.y, o), here = pickAt(w, null, r.cam, V, x, q.y, o);
      if (free?.domain === "point") seen++;
      assert(here?.domain !== "point", "点不中屏外的点"); const s = freeformSnap(w, r.cam, V, x, q.y, 14, { has: () => false }); assert(s?.kind !== "endpoint", "吸不到屏外的点");
      const g = { origin: { x: 0, y: 0, z: 0 }, axes: { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } } } as never; eq(gripAt(g, "transform", r.cam, V, -dx, q.y), null, "屏外抓不到把手");
    }
    assert(seen > 3, `对照：没有边界时点得中 ${seen} 次`); r.close();
  });
  it("框选、刷选拖出屏：只圈屏里看得见的", () => {
    const r = stage({ x: 1.6, y: 0.6, z: 0 }); r.base.setTool("select");
    const pts = pointsFrom(r.d, 0).map((p) => r.q(p.x, p.y, p.z)), on = (q: { x: number; y: number }) => q.x >= 0 && q.y >= 0 && q.x < V.w && q.y < V.h;
    const some = pts.filter(on).length; assert(some > 0 && some < pts.length, `一部分在屏外（${some} / ${pts.length}）`);
    // 从右下角拉到屏外的左上：框盖住了屏外的那几个点
    const far = [-900, -900] as const, start = [V.w - 8, V.h - 8] as const, box = { minX: far[0], minY: far[1], maxX: start[0], maxY: start[1] };
    r.P("down", ...start); r.P("move", 400, 300); r.P("move", ...far); r.P("up", ...far);
    const got = selectedElements(r.d.reader, BOX, "point"), w = r.snap.world(ROOT, [PART]), { cells: _c, ...plain } = V;
    const free = pickArea(w, null, r.cam, plain, box, {})[0]!, here = pickArea(w, null, r.cam, V, box, {})[0]!, off = (rows: readonly number[]) => rows.filter((i) => !on(pts[i]!));
    assert(got.length > 0 && off(got).length === 0, `屏外的点圈不进：${got}`); eq(got.join(), here.point.join()); assert(off(free.point).length > 0, "对照：没有边界时圈得到");
    assert(here.edge.length < free.edge.length, "有一头在屏外的边也不算");
    // 刷选：圈心在屏外面一点，只刷到屏里的
    const at = pts[off(free.point)[0]!]!, brush = { minX: at.x - 5, minY: at.y - 5, maxX: at.x + 5, maxY: at.y + 5 };
    assert(pickArea(w, null, r.cam, plain, brush, { rule: "crossing" }).some((h) => h.point.length > 0)); assert(pickArea(w, null, r.cam, V, brush, { rule: "crossing" }).every((h) => h.point.length === 0), "刷不到屏外的点");
    r.close();
  });
});
