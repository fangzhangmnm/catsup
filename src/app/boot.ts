// src/app/boot.ts —— 新的总接线（大刀第三十九刀「页面起来」）：老的 src/app/main.ts、session.ts 不改、不进编译，产品的入口换成这一个文件。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十九刀」。
// 它是最上面把 document 递进去的那一处（和开发页 scripts/engine-view/main.ts 同一个角色；户口守卫「document 是唯一装配口」只点名放过这一个文件）。
// 别的零件（界面的同步点 ui-sync.ts、适配器 src/user-space/ui-adapter、输入抽象层 src/user-space/input-abstraction、工作台 src/user-space/workbench）都只吃这里递进去的东西。
// 输入（UX 表第 36 件，2026-12-02）：这个文件里没有键盘和指针的监听、不直接叫底座收输入的口；输入抽象层（attachInput）交出来的全部进交互内核的 kernel.input。
//
// 界面没重写（user 1.707）：长什么样、点了做什么照老的（index.html 的骨架、样式、图标、字原样）；变的是每个零件的数据从哪来、怎么知道变了（user 1.711）：
//   界面不「拿东西」（user 1.709 / 1.710）：每个零件开 cursor，在同步点（startUiLoop 每一帧）取，只改变了的那一块。没有零件拿 reader 走整份数据、没有每帧问「现在是什么」再比。
//   · 工具栏、撤销 / 重做钮、提示行、右键弹出、右上角那一列、没接的灰钮：都在适配器 src/user-space/ui-adapter/（2026-12-02，UX 表第 34 件），
//     只用交互内核和界面之间的抽象接口（src/user-space/interaction/ui-interface.ts）；这个文件只把接口和页面上的位置递进去。
//     底座里没登记的工具画成灰色占位符（加新工具 = 底座登记 + src/controller/tool-faces.ts 有它的一行）。
//   · 工具选项：值住工作台的配置，底座的 ToolCtx.config.options 从那里读（组装在 src/user-space/interaction/assembly.ts）；页面上没有改它的那一条（UX 表第 19 件拆线，2026-12-01：工具照默认做，工具仪表盘以后接）。
//   · 画：文档的 cursor、摆放的 cursor、工作台相机键、画面上的标记（interaction.marks 的账）、画布大小，任何一样变了才画一帧。
// 相机归工作台（user 1.699：编辑器相机是工作台的东西、按编辑器场景各记一份）：相机手势经交互内核算出新值写进工作台（camAct）；
//   画和指针用的 OrbitCamera 是从工作台的值照出来的（值换了才重照）。
// 持久化这一刀不做（user 1.713 / 1.714：页面放工具之前，持久化放工具之后）：不碰同步库、图库、IDB。
// 开机内容是临时的：一份内存里的空文档 + 一个编辑器场景 + 一个根 + 根里一个方块，经命令放进去，算一步。持久化那一刀换成「打开文件」。
//   这一步在撤销历史里：撤到头会把编辑器场景一起撤掉，页面就坏了——持久化那一刀开文件不进历史，这一处跟着没了（第三十九刀报告里写明）。
// 老页面常驻的钮 2026-11-30 都摆回来了（接上的和灰着的在适配器 src/user-space/ui-adapter/index.ts 和 view-column.ts）；本来就 hidden 的（锁的牌子、面包屑、读数、框选框、套索、图库、各个 sheet）照旧藏着。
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
import { translateAux } from "../look/aux.ts";
import { selectionBoxAux } from "../look/selection-box.ts";
import { pointLooks, softEdgeLook } from "../look/points.ts";
import { mountKeyCast } from "./ui/key-cast.ts";
import { OrbitCamera } from "../view/camera.ts";
import { Devices, attachInput } from "../user-space/input-abstraction/index.ts";
import { inputGate } from "./input-dom.ts";
import { startUiLoop, type UiPart } from "./ui-sync.ts";
import { openWorkbench } from "../user-space/workbench/index.ts";
import { ACTIVE_PATH, EDITOR_CAMERA, WORKBENCH_KEYS, type EditorCamera } from "../user-space/workbench/keys.ts";
import { assembleInteraction } from "../user-space/interaction/assembly.ts";
import { mountUiAdapter } from "../user-space/ui-adapter/index.ts";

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

// ---------- 工作台：三个顶层对象 config / view / appState（上岸表第 125 件）。配置的文件那一家还没人存（上岸表第 133 件）；
//   本机那一家的口在配置里留着（openWorkbench 的 device），这里没递：后面要接的 src/app/device-kv.ts 是老程序的文件，新程序 import 它要先进翻译层名单（UX 表第 35 件，等 user） ----------
const wb = openWorkbench(WORKBENCH_KEYS);
wb.view.set(ACTIVE_PATH, [PART], SCENE);   // 开机站在方块那一层里（临时，和开机内容一起；原来写在编辑器场景里）
/** 现在在哪一层：视图里那一格。进一层 / 退一层 = 写它，不是命令。 */
const layerPath = (): readonly string[] => wb.view.get(ACTIVE_PATH, SCENE);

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
// 画面上的东西两个来处，都是辅助几何，经画风（translateAux）交给渲染引擎；壳只把两份接在一起：
//   · 选中的部件的外框：派生数据「选中的标记」→ 画风的 selectionBoxAux；
//   · 画面上的标记（吸附点、引导线、预选、拾取高亮、手柄、框选的圈）：交互交出来的 interaction.marks（画面的口，UX 表第 37 件）。
const overlay = (ctx: OverlayCtx): OverlayItem[] => translateAux([...selectionBoxAux(selMarks.current().boxes), ...interaction.marks.items()], ctx);
const draw = (): void => {
  if (!dirty) return;
  dirty = false;
  // 点和软边淡线长什么样归画风；正在编辑的那一层交给画风（上岸表第 104、110 件）
  renderer.render({ camera: liveCam(), viewport: vp, marks: () => selMarks.current().marks, editing: () => selMarks.current().editingLayer, overlay, pointLook: pointLooks, softEdgeLook });
};

// ---------- 交互：组装在 src/user-space/interaction/assembly.ts（底座、交互内核、交互外围），这里只递零件、拿回三个口 ----------
//   ui = 给适配器；input = 输入抽象层交出来的全部只进这一个口（UX 表第 36 件）；marks = 画面的口（上面的 overlay 读）。
const interaction = assembleInteraction({ doc, scene: SCENE, wb, tools: FREEFORM.tools, contextCommands: FREEFORM.contextMenu, keyItems: FREEFORM.keyItems, snapName: "Snap", camAct, camera: liveCam, vp });   // 吸附对象照名字拿（自由建模的注册单登的）
// 输入闸（面的名册）：哪个面开着要拿走输入，由装这个面的地方登记（弹出菜单自己登了一行；以后的库界面、对话框在这里登）。实例还住 src/app/input-dom.ts（界面小部件直接引着它）。
attachInput(canvas, window, interaction.input, { gate: inputGate, devices: new Devices() });   // 认设备：推可能的输入范式（眼下没有哪一处读）
// ---------- 界面零件：全部在适配器里（src/user-space/ui-adapter；UX 表第 34 件），壳只把接口和页面上的位置递进去 ----------
// 适配器只认识 ui 这五个成员（右上角拖着动相机 = 接口的 drag，交互内核经 camAct 写回工作台）。
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const uiParts = mountUiAdapter({ ui: interaction.ui,
  places: { toolbar: byId("toolbar"), undo: byId("btnUndo"), redo: byId("btnRedo"), hint: byId("hint"), hintKeys: byId("hintKeys"), viewColumn: byId("viewGizmo"), canvas, menu: byId("btnMenu"), save: byId("btnSave"), modeSelect: byId("modeSelect"), dashboard: byId("dashboard") } });

// ---------- 画面那一侧和财政部的同步 ----------
/** 画不画：文档写过、摆放变了、选中的标记变了、相机键变了、现在在哪一层变了、画面上的标记变了。
 *  文档写过或者现在在哪一层变了 = 重读选区交给选中的标记；现在在哪一层变了还告诉交互一声（行号反查、手柄跟着）。 */
function drawPart(): UiPart {
  const dc = doc.subscribeChanges({ json: true, tables: true }), ic = doc.instances(root).cursor(), wc = wb.view.cursor(), mc = interaction.marks.cursor();   // 第五十三刀：摆放变了 = 实例化物体的表的账（摆放的账收掉）
  return {
    sync() {
      const d = dc.take() !== null, w = wc.take(), moved = !!w?.includes(`active_path@${SCENE}`);
      if (moved) interaction.layerChanged();
      if (d || moved) selMarks.selection.set(selectionView(doc.reader, SCENE, layerPath()));
      const m = selMarksSub.take(), p = ic.take(), t = mc.take();
      if (d || moved || m !== null || p === null || p.born.length || p.died.length || p.changed.length || w?.includes(`editor_camera@${SCENE}`) || t) dirty = true;
    },
    close() { dc.close(); ic.close(); wc.close(); mc.close(); selMarksSub.close(); },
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
startUiLoop([...uiParts, resourcePart(), drawPart()], draw);
