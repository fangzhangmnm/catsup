// src/app/boot.ts —— 新的总接线（大刀第三十九刀「页面起来」）：老的 src/app/main.ts、session.ts 不改、不进编译，产品的入口换成这一个文件。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十九刀」。
// 它是最上面把 document 递进去的那一处（和开发页 scripts/engine-view/main.ts 同一个角色；户口守卫「document 是唯一装配口」只点名放过这一个文件）。
// 别的零件（界面的同步点 ui-sync.ts、适配器 src/interface/ui-adapter、输入抽象层 src/interface/input-abstraction、工作台 src/interface/workbench）都只吃这里递进去的东西。
//
// 界面没重写（user 1.707）：长什么样、点了做什么照老的（index.html 的骨架、样式、图标、字原样）；变的是每个零件的数据从哪来、怎么知道变了（user 1.711）：
//   界面不「拿东西」（user 1.709 / 1.710）：每个零件开 cursor，在同步点（startUiLoop 每一帧）取，只改变了的那一块。没有零件拿 reader 走整份数据、没有每帧问「现在是什么」再比。
//   · 工具栏、撤销 / 重做钮、提示行、右键弹出、右上角那一列、没接的灰钮：都在适配器 src/interface/ui-adapter/（2026-12-02，UX 表第 34 件），
//     只用交互内核和界面之间的抽象接口（src/interface/interaction/ui-interface.ts）；这个文件只把接口和页面上的位置递进去。
//     底座里没登记的工具画成灰色占位符（加新工具 = 底座登记 + src/controller/tool-faces.ts 有它的一行）。
//   · 工具选项：值住工作台的 tool_options 键，底座的 ToolCtx.config.options 从这一格读（下面 openToolBase 的 options）；页面上没有改它的那一条（UX 表第 19 件拆线，2026-12-01：工具照默认做，工具仪表盘以后接）。
//   · 画：文档的 cursor、摆放的 cursor、工作台相机键、底座的 snap / guides、画布大小，任何一样变了才画一帧。
// 相机归工作台（user 1.699：编辑器相机是工作台的东西、按编辑器场景各记一份）：手势路由的 orbit / pan / zoomAt 算出新值写进工作台；
//   画和指针用的 OrbitCamera 是从工作台的值照出来的（值换了才重照）。
// 持久化这一刀不做（user 1.713 / 1.714：页面放工具之前，持久化放工具之后）：不碰同步库、图库、IDB。
// 开机内容是临时的：一份内存里的空文档 + 一个编辑器场景 + 一个根 + 根里一个方块，经命令放进去，算一步。持久化那一刀换成「打开文件」。
//   这一步在撤销历史里：撤到头会把编辑器场景一起撤掉，页面就坏了——持久化那一刀开文件不进历史，这一处跟着没了（第三十九刀报告里写明）。
// 老页面常驻的钮 2026-11-30 都摆回来了（接上的和灰着的在适配器 src/interface/ui-adapter/index.ts 和 view-column.ts）；本来就 hidden 的（锁的牌子、面包屑、读数、框选框、套索、图库、各个 sheet）照旧藏着。
//   右下的参数小窗这一页只装改工具选项的那一条：手上的工具有选项才出。
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../document-model/document/index.ts";
import { readEditorScene } from "../../lib/editor-scene/index.ts";
import { FREEFORM } from "../freeform/index.ts";   // 大刀第四十七刀：自由建模对外只有这一样（注册单 + 工具）
import { AssetSceneSource, listEngineHeld } from "../workpiece-view/scene-source.ts";
import { selectionMarksOf } from "../derived-data/selection-marks/index.ts";
import { openResourceManagement } from "../systems/resource-management/index.ts";
import { selectionView } from "../systems/select/index.ts";
import { Renderer3 } from "../minccino/providers/three/render3.ts";
import type { OverlayCtx, OverlayItem } from "../minccino/overlay/index.ts";
import { translateAux, type AuxColor, type AuxItem } from "../look/aux.ts";
import { pointLooks, softEdgeLook } from "../look/points.ts";
import { handleAux } from "../view/handle-aux.ts";
import { highlightAux } from "../view/highlight-aux.ts";
import { mountKeyCast } from "./ui/key-cast.ts";
import { SELECT_TOOL } from "../interface/tools/select.ts";
import type { Tool } from "../interface/tools/tool.ts";
import { handleDraw } from "../interface/tools/handles.ts";
import { OrbitCamera } from "../view/camera.ts";
import { openSnapCache } from "../systems/snap/cache.ts";
import { openToolBase, type PointerInput } from "../interface/tools/base.ts";
import type { RawPointerSample } from "../interface/tools/tool.ts";
import { Devices, attachGestures, openToolChannel, type InputKind, type RouteTarget, type ToolPointer } from "../interface/input-abstraction/index.ts";
import { penPressOf } from "../controller/stance.ts";
import { TOOLS as BASE_TOOLS } from "../interface/tools/index.ts";
import { resolveKey, type KeyContext, type KeyEvt } from "../controller/keymap.ts";
import type { ModeId, Tool as ToolId } from "../controller/ids.ts";
import { startUiLoop, type UiPart } from "./ui-sync.ts";
import { openWorkbench } from "../interface/workbench/index.ts";
import { ACTIVE_PATH, EDITOR_CAMERA, MODE, SNAP_LOCK, TOOL, TOOL_OPTIONS_KEY, WORKBENCH_KEYS, type EditorCamera } from "../interface/workbench/keys.ts";
import { openInteractionKernel } from "../interface/interaction/kernel.ts";
import type { InteractionUiInterface } from "../interface/interaction/ui-interface.ts";
import { mountUiAdapter } from "../interface/ui-adapter/index.ts";
import { optionRow, withOption } from "../controller/tool-config.ts";

// ---------- 开机内容（临时，见文件头） ----------
const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-0000000000e5", PART = "00000000-0000-4000-9000-000000000001";
let n = 0;
const doc: Document = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => new Date().toISOString() }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED });
doc.runGesture([
  { name: "asset.add", args: { guid: BOX, type: "definitions", properties: { name: "box", geometry_type: "mesh" } } },
  { name: "asset.add", args: { guid: ROOT, type: "definitions", properties: { name: "root", geometry_type: "empty", parts: [{ guid: PART, asset: { ref: BOX } }] } } },
  { name: "asset.add", args: { guid: SCENE, type: "editor_scenes", properties: { root: { ref: ROOT }, view_layer: { selected: [], active: null } } } },
  { name: "mesh.addPrimitive", args: { guid: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
] as never, { label: "新的文档" });
doc.clearHistory();   // 建场景那一步不进历史：开机之后按撤销什么都不做（第五十一刀）
const root = readEditorScene(doc.reader, SCENE)!.root;

// ---------- 工作台（这一刀只有「文件」那一家、只在内存里）：三个顶层对象 config / view / appState（上岸表第 125 件） ----------
const wb = openWorkbench(WORKBENCH_KEYS);
wb.view.set(ACTIVE_PATH, [PART], SCENE);   // 开机站在方块那一层里（临时，和开机内容一起；原来写在编辑器场景里）
/** 现在在哪一层：视图里那一格。进一层 / 退一层 = 写它，不是命令。 */
const layerPath = (): readonly string[] => wb.view.get(ACTIVE_PATH, SCENE);

// ---------- 工具底座 ----------
/** 右键弹出（UX 表第 5 件）：上面胶囊、「…」照工具交的（没有右键口的工具 = 「选」的那一份）；下面的上下文菜单拼上自由建模挂的命令（合并那一组）。 */
const withCommands = (f: NonNullable<Tool["context"]>): NonNullable<Tool["context"]> => (ctx, at) => { const p = f(ctx, at); return p ? { ...p, menu: [...p.menu, ...FREEFORM.contextMenu(ctx, at, p.where)] } : null; };
const TOOLS = [...BASE_TOOLS, ...FREEFORM.tools].map((t): Tool => (t.context ? { ...t, context: withCommands(t.context) } : t));   // 底座的工具 + 自由建模模块交出来的（大刀第四十七刀第 ④ 步）
const REGISTERED = new Set(TOOLS.map((t) => t.id));
const snap = openSnapCache(doc, "Snap");   // 吸附对象照名字拿（自由建模的注册单登的；大刀第四十七刀）
const base = openToolBase({ doc, scene: SCENE, layerPath, setLayerPath: (p) => wb.view.set(ACTIVE_PATH, [...p], SCENE), snap, tools: TOOLS, context: withCommands(SELECT_TOOL.context!), snapLock: () => wb.config.get(SNAP_LOCK, SCENE), setSnapLock: (on) => wb.config.set(SNAP_LOCK, on, SCENE), options: (t) => optionRow(t, wb.config.get(TOOL_OPTIONS_KEY, SCENE)), setOption: (t, k, v) => { const next = withOption(wb.config.get(TOOL_OPTIONS_KEY, SCENE), t, k, v); if (next) wb.config.set(TOOL_OPTIONS_KEY, next, SCENE); } });   // 工具的选项 = 工作台那一格（没写的 = 表里的默认）
base.setTool(wb.appState.get(TOOL, SCENE));

// ---------- 相机：工作台的值 → 照出来的 OrbitCamera ----------
const applyCam = (c: OrbitCamera, v: EditorCamera): OrbitCamera => {
  c.target = { x: v.target[0], y: v.target[1], z: v.target[2] }; c.yaw = v.yaw; c.pitch = v.pitch; c.halfH = v.halfH; c.projection = v.projection; c.fovY = v.fovY;
  return c;
};
const valueOf = (c: OrbitCamera): EditorCamera => ({ target: [c.target.x, c.target.y, c.target.z], yaw: c.yaw, pitch: c.pitch, halfH: c.halfH, projection: c.projection, fovY: c.fovY });
const cam = new OrbitCamera();
let camValue: EditorCamera | null = null;
/** 现在的相机：工作台里的值换了（不是同一个对象）才重照。读工作台是拿真相，不是界面去拿数据。 */
const liveCam = (): OrbitCamera => { const v = wb.view.get(EDITOR_CAMERA, SCENE); if (v !== camValue) { applyCam(cam, v); camValue = v; } return cam; };
/** 相机的一个动作：从工作台的值起算、算完写回工作台。 */
const camAct = (f: (c: OrbitCamera) => void): void => { const c = applyCam(new OrbitCamera(), wb.view.get(EDITOR_CAMERA, SCENE)); f(c); wb.view.set(EDITOR_CAMERA, valueOf(c), SCENE); };

// ---------- 画布 + 渲染 ----------
const canvas = document.getElementById("board") as HTMLCanvasElement;
mountKeyCast(document.getElementById("keyCast")!, canvas);   // 显示按键（UX 表第 6 件，默认开）
const vp = { w: 1, h: 1 };
const renderer = new Renderer3(canvas);
const source = new AssetSceneSource(doc, root);
renderer.setSource(source);
listEngineHeld(doc, "EngineHeld", source, renderer);   // 引擎手里的那一份进名单（大刀第四十五刀）：这一页只有一个视图
let dirty = true;
const resize = (): void => {
  const r = canvas.getBoundingClientRect();
  vp.w = Math.max(1, Math.round(r.width)); vp.h = Math.max(1, Math.round(r.height));
  renderer.resize(vp, window.devicePixelRatio || 1);
  dirty = true;
};
new ResizeObserver(resize).observe(canvas);
resize();
// 选中的标记是派生数据（上岸表第 103 件）：这里只把选的系统读出来的选区 set 进去、把它交给引擎（面、边的标记）和叠加层（选中的部件的外框）。
const selMarks = selectionMarksOf(doc, root), selMarksSub = selMarks.subscribe();
selMarks.selection.set(selectionView(doc.reader, SCENE, layerPath()));
/** 外框的十二条边（角的先后 = boxCorners：第 i 个角 x、y、z 各取 i 的一位）。 */
const BOX_EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
// 第四十七刀 ⑤（第四十二刀留下的）：锁轴线、吸附点改走辅助几何 → 画风表 translateAux（老画风表里的角色：线 lock、标记 snap、颜色按吸附的种类），
//   这里不留线宽和颜色的数，只留「哪个名字叫哪个颜色角色」（照老的 src/editor/overlay-lines.ts SNAP_COLORS 里新的线用到的那几种）。
const AXIS_ROLE: Readonly<Record<"x" | "y" | "z", AuxColor>> = { x: "axisX", y: "axisY", z: "axisZ" };
const SNAP_ROLE: Readonly<Record<string, AuxColor>> = { endpoint: "snapEndpoint", "on-edge": "snapEdge", "on-face": "snapFace", origin: "snapInfer" };
/** 吸附小球的大小：屏幕像素（老的 src/editor/overlay.ts SNAP_MARKER_PX 原样）。 */
const SNAP_MARKER_PX = 5;
/** 吸附点 + 锁轴线 + 操纵手柄（经渲染器的叠加层；数据只从底座的状态来；三样都是辅助几何经画风那一层 translateAux）。 */
const overlay = (ctx: OverlayCtx): OverlayItem[] => {
  const st = base.state, aux: AuxItem[] = [];
  for (const [i, g] of st.guides.entries()) {
    aux.push({ kind: "lines", role: "lock", id: `guide-${i}`, key: `${g.a.x},${g.a.y},${g.a.z},${g.b.x},${g.b.y},${g.b.z}`, positions: [g.a.x, g.a.y, g.a.z, g.b.x, g.b.y, g.b.z], color: g.axis ? AXIS_ROLE[g.axis] : "snapGuide" });
  }
  for (const [i, b] of selMarks.current().boxes.entries()) {
    const positions: number[] = [];
    for (const k of BOX_EDGES) positions.push(b[3 * k], b[3 * k + 1], b[3 * k + 2]);
    aux.push({ kind: "lines", role: "selectionBox", id: `selbox-${i}`, key: b.join(","), positions, color: "selected" });
  }
  if (st.preselect || st.snap?.on) {   // 预选（2026-11-30）+ 拾取高亮（UX 表第 6 件：这一下吸到 / 拾到的，只会是这一层自己的）
    const sc = readEditorScene(doc.reader, SCENE), ap = layerPath();
    if (sc) {
      const w = snap.world(sc.root, ap);
      if (st.preselect) aux.push(...highlightAux(w, st.preselect, ap, "preselect"));
      if (st.snap?.on) aux.push(...highlightAux(w, { path: ap, domain: st.snap.on.domain, row: st.snap.on.row }, ap, "pick"));
    }
  }
  if (st.snap) aux.push({ kind: "marker", role: "snap", id: "snap", at: st.snap.at, scale: SNAP_MARKER_PX * ctx.worldPerPx(st.snap.at), color: SNAP_ROLE[st.snap.kind] ?? "snapFace" });
  const out = translateAux(aux, ctx);
  if (st.handles) out.push(...translateAux(handleAux(handleDraw(st.handles, liveCam(), vp)), ctx));
  return out;
};
const draw = (): void => {
  if (!dirty) return;
  dirty = false;
  // 点和软边淡线长什么样归画风；正在编辑的那一层交给画风（上岸表第 104、110 件）
  renderer.render({ camera: liveCam(), viewport: vp, marks: () => selMarks.current().marks, editing: () => selMarks.current().editingLayer, overlay, pointLook: pointLooks, softEdgeLook });
};

// ---------- 手势路由：相机 → 工作台；工具指针 → 底座 ----------
let lastPtr: ToolPointer | null = null;
/** 一下指针的原样样本（画布本地坐标 + 这一刻的相机和视口）。点和拖、连击、笔的轻重归输入抽象层（src/interface/input-abstraction；UX 表第 2 件，2026-11-30），这里不判。 */
const rawOf = (p: ToolPointer): RawPointerSample => {
  lastPtr = p;
  const device = p.pointerType === "pen" || p.pointerType === "touch" ? p.pointerType : "mouse";
  const ctrl = p.ctrlKey !== undefined ? p.ctrlKey : !!p.copy && !p.altKey;   // 2026-11-28：Ctrl 单独一位（按着 Alt 也分得出）
  return { x: p.x, y: p.y, pf: liveCam(), vp, device, pressure: p.pressure ?? 0.5, t: p.at ?? performance.now(), mods: { shift: p.shiftKey, ctrl, alt: !!p.altKey } };
};
/** 不经输入抽象层直接递给底座的一下（键盘起手的起点、右键菜单的位置、手势里照最后的位置补一帧）：不是点也不是拖。 */
const asInput = (kind: InputKind, p: ToolPointer) => ({ ...rawOf(p), kind, clicks: 1, motion: kind === "drag" ? "drag" as const : null });
const sample = (p: ToolPointer) => ({ ...rawOf(p), clicks: 1, motion: null });
/** 手势里照最后的位置补一帧（软选择半径、小窗改值之后）：拖着 = 一下「拖」，等着 = 一下「悬停」。 */
const refreshTool = (): void => { if (base.state.gesture && lastPtr) base.pointer(asInput(base.state.gesture.phase === "wait" ? "hover" : "drag", lastPtr)); };
/** 认设备（推可能的输入范式；眼下没有哪一处读它）。 */
const devices = new Devices();
/** 工具指针的通道：笔在这把工具里要不要重按 = 立场表（有手势问手势的那把，借来的也算）。 */
const toolChannel = openToolChannel<RawPointerSample>({
  env: () => ({ penPress: penPressOf(wb.appState.get(MODE, SCENE) as ModeId, (base.state.gesture?.tool ?? base.state.tool) as ToolId) ? "hard" : "contact" }),
  sink: (e) => base.pointer(e),
});
const cancelTool = (): void => { if (lastPtr && (base.state.gesture || toolChannel.contact)) toolChannel.feed("cancel", rawOf(lastPtr)); };
const target: RouteTarget = {
  pointerDown: (p) => toolChannel.feed("down", rawOf(p)),
  pointerMove: (p) => toolChannel.feed("move", rawOf(p)),
  pointerUp: (p) => toolChannel.feed("up", rawOf(p)),
  pointerLeave: () => { if (lastPtr) toolChannel.feed("leave", rawOf(lastPtr)); },
  cancel: cancelTool,
  abortGesture: cancelTool,
  gestureInProgress: () => base.state.gesture !== null,
  rightClickInGesture: () => { if (!base.state.gesture || !lastPtr) return false; toolChannel.feed("secondary", rawOf(lastPtr)); return true; },   // 手势中右键归底座：工具有 secondary 就照它落定，没有 = 取消这一下（第四十一刀）
  fingerTap: () => false,                // 单指轻点 = 取消（没有工具认手指轻点）
  hierarchyTapAt: () => {},              // 手指双击进出一层：这一刀没接（见报告）
  draw: () => { dirty = true; },
  cam: {
    orbit: (dx, dy) => camAct((c) => c.orbit(dx, dy)),
    pan: (dx, dy, v) => camAct((c) => c.pan(dx, dy, v)),
    zoomAt: (f, sx, sy, v) => camAct((c) => c.zoomAt(f, sx, sy, v)),
  },
  vp: () => vp,
};
/** 交互内核对界面零件留的口（UX 表第 33 件）：适配器只用 ui 这四个成员；键表认出的动作经 kernel.keyAction 进同一个门。 */
const kernel = openInteractionKernel({ doc, scene: SCENE, base, wb, snap, registered: REGISTERED, camAct, camera: liveCam, vp,
  cursorAt: () => { const p = route.lastPointer() ?? lastPtr; return p ? sample(p) : null; },   // 光标在整个窗口上的最后位置（input-abstraction/dom.ts lastPointer；2026-11-30）
  refresh: refreshTool });
const ui: InteractionUiInterface = kernel.ui;
// 不在手势里的右键（2026-11-30，user 11-30「以后右键就是上面是胶囊下面是上下文菜单」）：问底座，底座问手上的工具（没写的照「选」）
const route = attachGestures(canvas, target, { fingerDraws: () => false, onUndo: () => ui.act("undo"), onRedo: () => ui.act("redo"), devices,
  onContext: (x, y) => { if (!lastPtr || base.state.gesture) return; base.context(sample({ ...lastPtr, x, y })); } });

// ---------- 键盘：键表认出的动作交给交互内核（和界面的 act 同一个门）；它不接的交给底座（锁轴、打数、回车、Esc） ----------
const anySelected = (): boolean => { const v = selectionView(doc.reader, SCENE, layerPath()); return !!v && (v.point.length + v.edge.length + v.face.length > 0 || (readEditorScene(doc.reader, SCENE)?.selected.length ?? 0) > 0); };
const keyCtx = (): KeyContext => { const any = anySelected(); return { mode: wb.appState.get(MODE, SCENE), tool: (base.state.gesture?.tool ?? base.state.tool) as ToolId, gesture: base.state.gesture !== null, anySelection: any, actableSelection: any, walk: "off", walking: false, mirrorSession: false, lockStyle: "axis", typingWants: () => base.state.gesture !== null, typing: base.state.typing !== null }; };
const mods = (e: KeyboardEvent) => ({ shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey });
window.addEventListener("keydown", (e) => {
  devices.noteKey(e);   // 认设备：按过实体键盘（输入框里打的不算，devices.ts 判）
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  // 2026-11-30（user 11-30「ctrl plus有时候会变成zoom」）：Ctrl / ⌘ + = + - _ 0 是浏览器缩放整页的键，这一页一律不交给浏览器——
  //   原来只有键表认出来、条件也满足（比如没在手势里）才拦，条件不满足时键漏给浏览器，整页就缩放了。
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ["=", "+", "-", "_", "0"].includes(e.key)) e.preventDefault();
  // 2026-11-29：手势里先问这一下的工具认不认这个键（插入拖着时 I / B / O 换开关，照 Blender），认了就不再查键表
  if (base.state.gesture && !e.repeat && base.gestureKey({ kind: "down", key: e.key, mods: mods(e) })) { e.preventDefault(); return; }
  const ke: KeyEvt = { key: e.key, code: e.code, ...mods(e) };
  const r = resolveKey(keyCtx(), ke);
  // 键表认出的动作（撤销 / 重做、扩缩选、全选、软选择、键盘起手、换工具、删除、造面……）= 交互内核（src/interface/interaction/actions.ts）；
  //   新程序还没做的在那里说一句。它不要的照旧交给底座（锁轴、打数、回车、Esc 取消）。
  if (r && r !== "swallow" && kernel.keyAction(r)) { e.preventDefault(); return; }
  base.key({ kind: "down", key: e.key, mods: mods(e) });
});
window.addEventListener("keyup", (e) => base.key({ kind: "up", key: e.key, mods: mods(e) }));
// ---------- 界面零件：全部在适配器里（src/interface/ui-adapter；UX 表第 34 件），壳只把接口和页面上的位置递进去 ----------
// 适配器只认识 ui 这四个成员。拖着动相机（右上角的环绕、平移、缩放拖柄）是连续的量，接口的 act 不带量：和画布上拖着动相机一样，送到这里的 camAct。
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const uiParts = mountUiAdapter({ ui,
  nav: { orbit: (dx, dy) => camAct((c) => c.orbit(dx, dy)), pan: (dx, dy) => camAct((c) => c.pan(dx, dy, vp)), zoomBy: (k) => camAct((c) => c.zoomBy(k)) },
  places: { toolbar: byId("toolbar"), undo: byId("btnUndo"), redo: byId("btnRedo"), hint: byId("hint"), hintKeys: byId("hintKeys"), viewColumn: byId("viewGizmo"), canvas, menu: byId("btnMenu"), save: byId("btnSave"), modeSelect: byId("modeSelect") } });

// ---------- 画面那一侧和财政部的同步（不经适配器：画面上的标记是另一个口，UX 表第 37 件） ----------
/** 框选 / 套索那一圈（底座的 area）：页面上现成的 #lasso SVG 盖在画布上，坐标 = 画布本地 CSS 像素。2026-11-28 Claude Opus 5.5（上岸表第 15 件）。 */
function areaPart(): UiPart {
  const el = document.getElementById("lasso")!, poly = el.querySelector("polygon")!, tc = base.cursor();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("area")) return;
      const pts = base.state.area;
      if (!pts) { el.setAttribute("hidden", ""); return; }   // SVG 元素没有 hidden 这个属性（只有 HTML 元素有），只能写标记
      const b = canvas.getBoundingClientRect();
      el.removeAttribute("hidden");
      Object.assign((el as unknown as HTMLElement).style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
      poly.setAttribute("points", pts.map((p) => `${p.x},${p.y}`).join(" "));
    },
    close() { tc.close(); },
  };
}
/** 画不画：文档写过、摆放变了、选中的标记变了、相机键变了、现在在哪一层变了、底座的吸附 / 提示线变了。
 *  文档写过或者现在在哪一层变了 = 重读选区交给选中的标记；现在在哪一层变了还告诉底座一声（行号反查、手柄跟着）。 */
function drawPart(): UiPart {
  const dc = doc.subscribeChanges({ json: true, tables: true }), ic = doc.instances(root).cursor(), wc = wb.view.cursor(), tc = base.cursor();   // 第五十三刀：摆放变了 = 实例化物体的表的账（摆放的账收掉）
  return {
    sync() {
      const d = dc.take() !== null, w = wc.take(), moved = !!w?.includes(`active_path@${SCENE}`);
      if (moved) base.layerChanged();
      if (d || moved) selMarks.selection.set(selectionView(doc.reader, SCENE, layerPath()));
      const m = selMarksSub.take(), p = ic.take(), t = tc.take();
      if (d || moved || m !== null || p === null || p.born.length || p.died.length || p.changed.length || w?.includes(`editor_camera@${SCENE}`) || (t && (t.has("snap") || t.has("guides") || t.has("handles") || t.has("preselect")))) dirty = true;
    },
    close() { dc.close(); ic.close(); wc.close(); tc.close(); selMarksSub.close(); },
  };
}

/** 财政部的时机（上岸表第 111 件）：文档写过、而且没有手势开着 = 一步落定了（命令落定、撤销、重做都会写），告诉财政部一声。过不过一遍由财政部定。 */
function resourcePart(): UiPart {
  const rm = openResourceManagement(doc, root), dc = doc.subscribeChanges({ json: true, tables: true });
  let written = false;
  return {
    sync() {
      if (dc.take() !== null) written = true;
      if (!written || doc.gestureOpen) return;
      written = false;
      rm.stepSettled();
    },
    close() { dc.close(); },
  };
}
startUiLoop([...uiParts, areaPart(), resourcePart(), drawPart()], draw);
