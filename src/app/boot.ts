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
// 一份开着的文档能关、能换（上岸表第 131 件，2026-12-02 Claude Fable 5.2）：这个文件分两段——
//   · 整页只有一份、不跟着文档换的：画布、渲染引擎、显示按键、页面上的位置。
//   · 绑在一份文档上的整套：工作台、显示入口、选中的标记、交互（底座、交互内核、交互外围）、输入抽象层的接线、适配器、财政部、同步点。
//     openDocument(doc) 照一份文档装起整套；closeDocument() 把整套收掉。换一份 = 先关再开。同一时间最多开着一份。
//   开机走「新建」（newDocument）：一份内存里的新文档 = 一个编辑器场景 + 一个根 + 根里一个方块（user 2026-12-02 夜：新建放一个方块），
//   建的这一步不进撤销历史。一份文档里现在只有一个编辑器场景，打开就进那一个。
// 新建、打开、保存（无地；上岸表第 132 件，2026-12-02 Claude Fable 5.2）：什么时候开哪一份、关哪一份不在这个文件里定——
//   文档的生命周期（src/systems/document-lifecycle/document-lifecycle.ts，经 src/app/document-page.ts 接到网页上）拿着开着的那一份和它的家，
//   这个文件只交给它四样：建文档的选项（documentOptions）、新文档里放什么（seedNewDocument）、一份文档能不能装（fits）、怎么装和怎么收（openDocument / closeDocument）。
// 工作台存进文件、配置的本机那一家（上岸表第 133 件，2026-12-03 Claude Fable 5.2）：工作台一份文档一个，在 openDocument 里建。
//   · 打开的文件带来的工作台的值（start.workbench）在这里读进刚建的工作台；存、导出的时候文档的生命周期来要（workbenchStored）。文件名、是谁、现在的号、里面的样子归 src/user-space/workbench/files.ts（工作台是容器转租出去的一个客户，这里把它的客户递给文档的生命周期）。
//   · 配置里住本机的那一家 = 本机键值（src/app/device-kv.ts）里的一格 workbench.config：每建一个工作台读一次（所以跨文档留着），改了当场写。
//   交互内核经「文档的口」（就是生命周期本身）拿到名字、存没存，把 doc.* 的动作交回去。不碰同步库、图库、IDB。
// 修改锁，无地的一半（上岸表第 134 件，2026-12-02 Claude Fable 5.2）：锁只管文件，归文档的生命周期（src/systems/document-lifecycle/edit-lock.ts）；这个文件不为它装元婴写入的门。
// 包里的缩略图（上岸表第 140 件，2026-12-09 Claude Opus 5.5）：存、导出的时候文档的生命周期来要（thumbnailNow）；这里照开着的那一份的相机叫渲染引擎拍，
//   拍成什么样（正方形、多大、JPEG）在 src/app/package-thumbnail.ts，放在包里哪里归文件库的容器。
// 参考窗（2026-12-03 Claude Fable 5.2；库 @internal/reference-window，宿主 = src/app/reference-window-host.ts）：整页只有一份，不跟着文档换；牌组跟着文档走。
//   宿主不认识文档的生命周期、交互内核、输入闸，这个文件把它接到三处：
//   · 文档的生命周期：牌组在包里的那个目录登记成一个注册的目录（referenceDirectory；容器的清单里一行：占哪里、是谁、号）——换文档时把读到的字节交给宿主，存的时候向宿主要，宿主说变了 = 改过没存。
//   · 交互内核：浮窗的口（pageWindows）——右上角那颗钮照 display.windows 画，点了原样交回这里。
//   · 输入闸：名册上登记一行「参考窗有焦点」——键盘输入路由照名册把键留给参考窗，不进交互内核。
// 老页面常驻的钮 2026-11-30 都摆回来了（接上的和灰着的在适配器 src/user-space/ui-adapter/index.ts 和 view-column.ts）；本来就 hidden 的（锁的牌子、面包屑、读数、框选框、套索、图库、各个 sheet）照旧藏着。
//   右下的参数小窗这一页只装改工具选项的那一条：手上的工具有选项才出。
import { englishUI, uiText } from "../controller/ui-language.ts";
import { APP_VERSION } from "../version.ts";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../document-model/document/index.ts";
import { readEditorScene } from "../../lib/editor-scene/index.ts";
import { APIRegistry, DOCUMENT_MODEL_API, OutsideDocumentRegistry, commandsThroughApi, type ModulesMatchCommandMap, type OutsideModulesMatchCommandMap } from "../systems/api/index.ts";   // 部件引擎工单第 2 刀：叫命令的唯一一个门
import { ASSET_API } from "../systems/assets/index.ts";   // asset 系统：清理没人用的定义和图（asset.delete_orphans；2026-12-17）
import { UV_API } from "../systems/uv/index.ts";
import { AUTO_UV_API, AUTO_UV_REGISTRATION } from "../systems/auto-uv/index.ts";   // 绘制工单第 26 刀：auto uv（uv_policy 的定义、auto_uv.*）   // 绘制工单第 5 刀：UV 系统的命令（uv.layout、uv.snap）
import { MODIFIERS_API, MODIFIERS_REGISTRATION, modifierClipPlanes } from "../systems/modifiers/index.ts";   // 修改器工单第 2 刀：修改器系统的命令、modifiers 这个 property 的定义
import { PARTS_API } from "../systems/parts/index.ts";   // 部件引擎工单第 3 刀：部件引擎的命令
import { SELECTION_API } from "../systems/selection-broadcasting/index.ts";   // 部件引擎工单第 5 刀：对 Selection 下指令的四条
import { FREEFORM } from "../freeform/index.ts";   // 大刀第四十七刀：自由建模对外只有这一样（注册单 + 工具）
import { EMPTY_CHILD } from "../user-space/tools/hierarchy-items.ts";
import { newObjectSeed } from "./new-object-template.ts";   // 平滑工单第 4 刀：新物体明写「按角度平滑 30°」   // 部件引擎工单第 7 刀：右键「新建子物体 ›」里的空物体
import { AssetSceneSource, listEngineHeld } from "../workpiece-view/scene-source.ts";
import { selectionMarksOf } from "../derived-data/selection-marks/index.ts";
import { openResourceManagement } from "../systems/resource-management/index.ts";
import { selectionView } from "../systems/select/index.ts";
import { Renderer3 } from "../minccino/providers/three/render3.ts";
import type { OverlayCtx, OverlayItem } from "../minccino/overlay/index.ts";
import { layerBoxAux, selectionBoxAux } from "../look/selection-box.ts";
import { editOverlayAux, outsideAux } from "../look/edit-overlay.ts";
import { BLINK_MS, lookFacts, translateUx, uxLookOf, type DeviceSelection, type UxLook } from "../look/ux/index.ts";
import type { Look } from "../look/render-engine.ts";
import { accentOf } from "../look/choices.ts";
import { resolvedLook, withQuantCurve, withScreenFill } from "../look/stored.ts";
import { DISPLAY_GROUP, SELECTION_COLOR } from "../user-space/workbench/config-groups.ts";
import { mountKeyCast } from "./ui/key-cast.ts";
import { colorNaming } from "./ui/color-wheel.ts";
import { OrbitCamera } from "../view/camera.ts";
import { Devices, OnScreenKeys, PointerIntegers, attachInput, hasTouchScreen, inputGate } from "../user-space/input-abstraction/index.ts";
import { pressPulse, longPressRing } from "./ui/press-pulse.ts";
import { onPopupPage } from "./ui/menu-layer.ts";
import { REFERENCE_WINDOW, resolveWindowKey } from "../controller/keymap.ts";
import { startUiLoop, type UiPart } from "./ui-sync.ts";
import { openWorkbench, type Json, type Workbench } from "../user-space/workbench/index.ts";
import { WORKBENCH_PLACE, deviceConfigPort, exportWorkbench, importWorkbench, workbenchClient, type WorkbenchStored } from "../user-space/workbench/files.ts";
import type { ConfigDevicePort } from "../user-space/workbench/config.ts";
import { deviceKvGetJson, deviceKvPersistent, deviceKvSetJson } from "./device-kv.ts";
import { deployment } from "../deployment.ts";
import { showHintLines } from "./site-hint.ts";
import { ACTIVE_PATH, EDITOR_CAMERA, LOOK, MODE, QUANT_CURVE, SCREEN_FILL, WORKBENCH_KEYS, type EditorCamera, type FloatWindowState } from "../user-space/workbench/keys.ts";
import { assembleInteraction } from "../user-space/interaction/assembly.ts";
import { readEditAids, type EditAids } from "../user-space/interaction/edit-aids.ts";
import { mountUiAdapter } from "../user-space/ui-adapter/index.ts";
import { mountDocumentPage } from "./document-page.ts";
import { openImageImportEntries } from "./image-import-entry.ts";
import { openModelExport } from "./model-export-entry.ts";
import { openModelImportEntries } from "./model-import-entry.ts";
import { FORMAT_WORDS } from "./model-exchange-words.ts";
import type { FormatId } from "../model-exchange/index.ts";
import { docModule } from "../systems/document-lifecycle/index.ts";
import { mountLibrary } from "./library.ts";   // 图库（上岸表第 137 件）：同步库的口递给文档的生命周期，图库页、登录、闸门都在那一个文件里
import { documentBuild } from "../systems/document-lifecycle/document-file.ts";
import { withGeometryReadings } from "./geometry-readings.ts";
import { REFERENCE_CLIENT, REFERENCE_DIRECTORY, createReferenceWindowHost } from "./reference-window-host.ts";
import { EDITOR_SCENE_REGISTRATION } from "../../lib/editor-scene/index.ts";
import { PAINT_API, PAINT_REGISTRATION, configureStrokeCoverage, openPaintImagePixels, strokeCoverageGraphics } from "../systems/paint/index.ts";   // 绘制工单第 4 刀：两个 property 的定义、图的像素的读法
import { Painting, openPaintingTiles, paintingRegistration, type PaintingOpts } from "../paint-blob/painting.ts";
import { sharedPaintingGraphics } from "../paint-blob/painting-graphics.ts";
import { openTileCompaction } from "./painting-tile-compaction.ts";
import { showNotice } from "./ui/notice.ts";
import { firstSpot, joinWindowStack, windowTopFloor } from "./ui/float-host.ts";
import { centerSquare, packageThumbnail, thumbnailPlan, type PackageThumbnail } from "./package-thumbnail.ts";
import { cropForThumbnail } from "../view/thumbnail-crop.ts";
import { openChoiceSheet } from "./ui/sheets.ts";
import { finishResetAtBoot, resetToFactory } from "./reset-to-factory.ts";
import { passwordMenuAct, passwordMenuItems, passwordMenuVersion, sealPorts, wirePasswords } from "./passwords.ts";
import type { PageMenuPort } from "../user-space/interaction/kernel.ts";
import { EXPORT_MENU } from "../user-space/interaction/ui-interface.ts";
import { flush as flushDebugLog, initDebugLog, note } from "./debug-log.ts";
import { reportError } from "./error-funnel.ts";
import { initDebugLogSheet, openDebugLogSheet } from "./debug-log-sheet.ts";
import { initHelpSheet } from "./help-sheet.ts";
import { initPwaShell } from "./pwa-shell.ts";
import { installUiCursors } from "../user-space/ui-adapter/cursor-images.ts";

document.documentElement.lang = englishUI ? "en" : "zh-CN";
if (englishUI) {
  for (const [selector, label] of [
    [".hud-topleft", "Menu and cloud"], ["#modeSelect", "Switch mode"], ["#crumbs", "Current level"],
    ["#quickPanel", "Quick keys"], [".hud-rail-tools", "Tools"], ["#toolbar", "Tools"],
    ["#viewGizmo", "View"], ["#busyOverlay", "Working…"], ["#galleryFull", "Gallery"],
  ] as const) document.querySelector(selector)?.setAttribute("aria-label", label);
  document.getElementById("btnUndo")!.title = "Undo (Ctrl+Z / two-finger tap)";
  document.getElementById("btnRedo")!.title = "Redo (Ctrl+Y / three-finger tap)";
}

// 开机第一件事：上一页刚还原出厂 = 自家的库再删一遍（排在任何人打开它们之前；src/app/reset-to-factory.ts）
const resetFinished = finishResetAtBoot();
wirePasswords();   // 问口令的面板、在这台设备上记住（上岸表第 139 件）

// ---------- app 壳开机最先做的：黑匣子、全局报错（2026-12-10 接回新程序；老程序在 src/app/main.ts 开头做的同两样） ----------
// 黑匣子（调试日志的数据源）在建同步库、登录之前就要能落盘。脚本错、异步错都进报错的入口（提示 + 黑匣子 + 控制台），不静默。
initDebugLog();
installUiCursors();   // 鼠标光标全部自己画（2026-12-10）：界面那一套装成根元素上的 --cur-<名字>，styles.css 用 var() 取
window.addEventListener("error", (ev) => reportError(ev.error ?? ev.message));
window.addEventListener("unhandledrejection", (ev) => reportError(ev.reason));

// ---------- 整页只有一份的：画布、渲染引擎、显示按键、页面上的位置 ----------
const canvas = document.getElementById("board") as HTMLCanvasElement;
const keyCast = mountKeyCast(document.getElementById("keyCast")!);   // 显示按键（UX 表第 6 件，默认开）：只从输入模块的只看的口拿（下面 attachInput 的 watch；输入模块施工单第 18 刀）
const renderer = new Renderer3(canvas);
/** 遥测：指针的坐标是不是整数（渲染精确性那一页第七节第 3 件）。一次开机只写一行：页面头一次到后台、并且至少一种设备看够了的那一刻，写进黑匣子。 */
const pointerIntegers = new PointerIntegers();
document.addEventListener("visibilitychange", function report() {
  const line = document.visibilityState === "hidden" ? pointerIntegers.line(window.devicePixelRatio) : null;
  if (line === null) return;
  document.removeEventListener("visibilitychange", report);
  note("input", line); flushDebugLog();   // 到后台之后页面可能直接被收走，当场落盘
});
/** 这一帧要不要画：画布大小变了、开着的那一份文档有东西变了。 */
let dirty = true;
// 3D 的视口 = 屏，不是窗口（user 2026-12-16：「窗口大小不得进入任何3d。屏的大小是唯一真相」；src/minccino/screen-layout.ts）。
// 画布的 CSS 尺寸只交给渲染引擎；屏摆在哪、视口多大由它答，这里照抄进 vp（同一个对象，交互一直拿着它）。
let onPageNow = renderer.screenOnPage(), screenRev = 0;
const vp = { ...onPageNow.viewport };
/** 画风换了、画布大小变了之后叫：屏变了 = 视口、换算跟着换。 */
const syncScreen = (): void => {
  const s = renderer.screenOnPage(), o = onPageNow;
  if (s.left === o.left && s.top === o.top && s.width === o.width && s.height === o.height && s.cols === o.cols && s.rows === o.rows && s.pointerSubpixels === o.pointerSubpixels && s.viewport.w === o.viewport.w && s.viewport.h === o.viewport.h) return;
  onPageNow = s; screenRev++; Object.assign(vp, s.viewport);
};
const screenPlacement = { toScreen: (x: number, y: number) => onPageNow.toScreen(x, y), toCanvas: (x: number, y: number) => onPageNow.toCanvas(x, y), cssPerFeelPixel: () => onPageNow.cssPerFeelPixel(), rev: () => screenRev };
const resize = (): void => {
  const r = canvas.getBoundingClientRect();
  renderer.resize({ w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) }, window.devicePixelRatio || 1);
  syncScreen();
  dirty = true;
};
new ResizeObserver(resize).observe(canvas);
resize();
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
// 左下角提示行那一块的最下面写 app 的版本号（只写号，不写日期；user 2026-12-03「这里的左下角显示app版本」）。
{ const v = document.createElement("span"); v.className = "app-version"; v.textContent = APP_VERSION.replace(/-\d{4}-\d{2}-\d{2}$/, ""); byId("hintWrap").appendChild(v); }
const places = { toolbar: byId("toolbar"), undo: byId<HTMLButtonElement>("btnUndo"), redo: byId<HTMLButtonElement>("btnRedo"), hint: byId("hint"), hintKeys: byId("hintKeys"), viewColumn: byId("viewGizmo"), canvas,
  menu: byId<HTMLButtonElement>("btnMenu"), save: byId<HTMLButtonElement>("btnSave"), lock: byId("lockBadge"), modeSelect: byId<HTMLButtonElement>("modeSelect"), dashboard: byId("dashboard"), quickPanel: byId("quickPanel"), crumbs: byId("crumbs"), stage: byId("stage") };

// ---------- 参考窗：整页一份；三处接线在文件头 ----------
const REFERENCE_WINDOW_ACTION = "window.reference";
const referenceHost = createReferenceWindowHost({
  info: (text) => { showNotice({ text, level: "info" }); },
  error: (text) => { showNotice({ text, level: "error" }); },
  topFloor: windowTopFloor,
  defaultRect: () => {   // 第一次开：右边、右上角那一列下面（左边是工具栏）
    const g = places.viewColumn.getBoundingClientRect(), w = Math.min(300, window.innerWidth - 32), h = Math.min(340, Math.max(160, window.innerHeight - g.bottom - 80));
    return { ...firstSpot({ left: Math.max(8, window.innerWidth - w - 12), top: Math.max(96, Math.round(g.bottom + 8)) }, { w, h }, referenceHost.el), width: w, height: h };
  },
  askImport: async (q) => {
    const mb = (q.bytes / 1024 / 1024).toFixed(1);
    const keep = { label: "存进文件", value: "keep" as const }, ram = { label: "只放内存（不存进文件）", value: "ram" as const };
    const v = await openChoiceSheet(`「${q.name}」有 ${mb} MB`, q.suggestRam ? "存进文件会让文件变大。只放内存 = 这次用，下次打开是个空位，把同一个文件拖回来就补上。" : "存进文件会让文件变大。", q.suggestRam ? [{ ...ram, primary: true }, keep] : [{ ...keep, primary: true }, ram]);
    return v ?? "cancel";
  },
  focusCanvas: () => { (document.activeElement as HTMLElement | null)?.blur?.(); },
});
/** 宿主说「变了」（牌组、开没开、几张）：记一个数给浮窗的口的账，再告诉注册的目录那一头。 */
let referenceVersion = 0, referenceDirectoryChanged: () => void = () => {};
referenceHost.onChange(() => { referenceVersion++; referenceDirectoryChanged(); });
// 参考窗和别的浮窗排同一个前后、开关也交给窗口系统拨（规矩在 ui/float-host.ts）：按在它上面 = 到最前；它露出来的那一下也到最前；宿主只说要不要开着。
{ const sw = joinWindowStack(referenceHost.el, "reference", (on) => referenceHost.show(on), { key: (e, repeat) => { const a = resolveWindowKey(REFERENCE_WINDOW, e); return a === null ? null : referenceHost.act(a, repeat); } }); referenceHost.bindSwitch((wanted) => sw.setWanted(wanted)); }
/** 注册的目录：给文档的生命周期（它不认识参考窗）。 */
const referenceDirectory = {
  dir: REFERENCE_DIRECTORY, who: REFERENCE_CLIENT.who,
  load: (files: ReadonlyMap<string, Uint8Array>) => referenceHost.load(files),
  files: () => referenceHost.files(),
  rev: () => referenceHost.rev(),
  listen: (changed: () => void) => { referenceDirectoryChanged = changed; },
};
/** 浮窗的口：给交互内核（它不认识参考窗）。 */
const pageWindows = {
  items: () => { const n = referenceHost.count(); return [{ id: REFERENCE_WINDOW_ACTION, label: uiText("参考小窗", "Reference"), icon: "picture-in-picture", hint: n ? `这份文档带着 ${n} 张` : uiText("空的", "Empty"), ...(referenceHost.isOpen() ? { state: "on" as const } : {}) }]; },
  cursor() { let seen = referenceVersion; return { take: () => { if (seen === referenceVersion) return false; seen = referenceVersion; return true; }, close() {} }; },
  act: (id: string) => { if (id === REFERENCE_WINDOW_ACTION) referenceHost.toggle(); },
  sampling: (on: boolean) => referenceHost.sampling(on),   // 吸管在窗里取色（2026-12-17）
  onColor: (fn: ((color: string | null, done: boolean) => void) | null) => referenceHost.onColor(fn),
  // 参考窗的样子 ↔ 工作台视图里那一格（2026-12-09）：参考窗自己的几样记在 own 里（minimized、lowRes、lowResMode 三样都明写）。宿主不认识工作台，换算只在这里。
  state: (id: string): FloatWindowState => {
    if (id !== REFERENCE_WINDOW_ACTION) throw new Error(`pageWindows: no window ${id}`);
    const l = referenceHost.look();
    return { open: l.open, ...(l.rect ?? {}), own: { minimized: l.minimized, low_res: l.lowRes, low_res_mode: l.lowResMode } };
  },
  restore: (id: string, s: FloatWindowState) => {
    if (id !== REFERENCE_WINDOW_ACTION) return;
    const o = s.own ?? {};
    referenceHost.restore({
      open: s.open,
      rect: s.left !== undefined && s.top !== undefined ? { left: s.left, top: s.top, ...(s.width !== undefined ? { width: s.width } : {}), ...(s.height !== undefined ? { height: s.height } : {}) } : null,
      minimized: o.minimized === true,
      lowRes: typeof o.low_res === "number" && o.low_res >= 0 ? o.low_res : 0,
      lowResMode: o.low_res_mode,
    });
  },
};
// ---------- 相机：工作台的值 ↔ OrbitCamera ----------
const applyCam = (c: OrbitCamera, v: EditorCamera): OrbitCamera => {
  c.target = { x: v.target[0], y: v.target[1], z: v.target[2] }; c.yaw = v.yaw; c.pitch = v.pitch; c.halfH = v.half_h; c.projection = v.projection; c.fovY = v.fov_y;
  return c;
};
const valueOf = (c: OrbitCamera): EditorCamera => ({ target: [c.target.x, c.target.y, c.target.z], yaw: c.yaw, pitch: c.pitch, half_h: c.halfH, projection: c.projection, fov_y: c.fovY });

// ---------- 新建：一份新文档里有什么（一个编辑器场景、一个根、根里一个方块） ----------
/** 建文档的选项。每份文档一份（各自的戳的来源）。 */
function documentOptions(): DocumentOptions {
  let n = 0;
  return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => new Date().toISOString() }, registrations: [...STANDARD_REGISTRATIONS, EDITOR_SCENE_REGISTRATION, MODIFIERS_REGISTRATION, PAINT_REGISTRATION, AUTO_UV_REGISTRATION, PAINTING_REGISTRATION], unstamped: STANDARD_UNSTAMPED };   // EDITOR_SCENE_REGISTRATION 只交 property 的定义（root、view_layer；显示那一份的 default_smooth_mode 平滑工单第 3 刀退役了）；PAINT_REGISTRATION = 绘制系统的两个 property 的定义（image_mapping、color_settings；绘制工单第 4 刀）
}
/** 产品的 API 里有哪些模块：文件模型 API、各家系统（自由建模、部件引擎……）。以后每多一家系统在这里加它的模块。 */
/** 包里格式是 ora 的内容 = 一张画（画的包装）；别的格式照旧是一段字节（绘制工单第 4 刀）。编、解时的警告进控制台。 */
/** 一张画怎么建（绘制工单第 11 刀）：画画内核的显卡接口整页一份、第一次要用才建（src/paint-blob/painting-graphics.ts）；总接线只递渲染引擎交的显卡画面。
 *  第 14 刀：建在渲染引擎交出来的那块显卡画面上——画一笔时渲染引擎不上传贴图，显存里一张图只有内核合成的那一份。 */
const PAINTING_OPTS: PaintingOpts = Object.freeze({ wroteWith: `CatsUp ${APP_VERSION}`, warn: (msg: string) => console.warn(msg), note: (msg: string) => note("paint", msg), graphics: sharedPaintingGraphics(() => renderer.sharedGraphics(), (msg) => console.warn(msg)) });
/** 圆笔的笔迹缓冲在显卡上的那一份（绘制返工工单第 4 刀）：同一块画面，整页一份，每份文档建好就递。 */
const STROKE_COVERAGE = strokeCoverageGraphics(() => renderer.sharedGraphics(), (msg) => console.warn(msg));
/** 画的旧图块的压缩（绘制返工工单第 5 刀）：整页一份，在第一张画之前装好。手停着 = 每帧画之前问一次（draw）；到后台 = 一段一段压完。 */
const tileCompaction = openTileCompaction(openPaintingTiles((msg) => note("paint", msg)), { now: performance.now(), later: (fn) => { setTimeout(fn, 0); }, warn: (msg) => { console.warn(msg); note("paint", msg); } });
document.addEventListener("visibilitychange", () => tileCompaction.setHidden(document.visibilityState === "hidden"));
const PAINTING_BLOBS = Object.freeze({ ora: (bytes: Uint8Array) => new Painting(bytes, PAINTING_OPTS) });
/** 文档的登记单：格式是 ora 的内容怎么新建（document.asset.create_blob；paint.add_image 叫它）。 */
const PAINTING_REGISTRATION = paintingRegistration(PAINTING_OPTS);
const API_MODULES = [...DOCUMENT_MODEL_API, FREEFORM.apiWith(modifierClipPlanes), PARTS_API, SELECTION_API, MODIFIERS_API, UV_API, AUTO_UV_API, PAINT_API, ASSET_API] as const;
// 静态检查（给 API 加类型的工单第 4 刀，2026-12-12；user：「这个运行时要接住，然后也希望加上静态检查」）：这张名单里各模块的命令名并起来 = ApiCommandMap 的名字，一字不差。
//   名单里少一家（它的命令在表里、叫得过编译、到运行时才抛「没有这条命令」）、多一家没进表的 = 这一行编译不过，类型里写着差的是哪几条。
const API_MODULES_MATCH_COMMAND_MAP: ModulesMatchCommandMap<typeof API_MODULES> = true;
void API_MODULES_MATCH_COMMAND_MAP;
/** 一份文档一个 APIRegistry（叫命令的唯一一个门；第一次问才建）。 */
const apis = new WeakMap<Document, APIRegistry>();
function apiOf(doc: Document): APIRegistry { let a = apis.get(doc); if (!a) apis.set(doc, a = new APIRegistry(doc, API_MODULES)); return a; }

/** 往一份空的文档里放开局的东西。交回「一开始站在哪一层」（根这一层）。放的这一步不进撤销历史：新建之后按撤销什么都不做（第五十一刀）。
 *  根定义自己是一份 mesh，方块是它的几何（user 2026-12-07：「根可以是mesh，默认cube是根的几何」；照 SketchUp：最外面一层直接能画，
 *  学层级之前没有一层可以退出去）。部件是之后人自己做成组件、新建子物体才有的。
 *  两样东西的 GUID 每份新文档现铸（上岸表第 132 件：存成文件之后，两份文件里的东西不该是同一个身份）。 */
function seedNewDocument(doc: Document): { activePath: readonly string[] } {
  const ROOT = crypto.randomUUID(), SCENE = crypto.randomUUID();
  apiOf(doc).runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    ...newObjectSeed("mesh", ROOT),
  ], { label: uiText("新的文档", "New project") });
  doc.clearHistory();
  return { activePath: [] };
}

/** 视图设置的「选中色」（src/look/choices.ts 里的一套，#rrggbb）→ 画风的函数收的本机的偏好（sRGB 的数；「跟画风」= null）。 */
function deviceSelection(id: string): DeviceSelection | null {
  const c = accentOf(id), n = (h: string): number => parseInt(h.slice(1), 16);
  return c.marks ? { face_selected: n(c.marks.face_selected), face_active: n(c.marks.face_active), face_hover: n(c.marks.face_hover), edge_selected: n(c.marks.edge_selected), edge_active: n(c.marks.edge_active), point_selected: n(c.marks.point_selected), point_active: n(c.marks.point_active),
    ...(c.scrub ? { scrub: n(c.scrub) } : {}), ...(c.warn ? { warn: n(c.warn) } : {}) } : null;
}
/** 画风和 UX 之间的接口在总接线的这一头（接口工单第 3 刀）：这一份画风、这一套本机的选中色、这一刻的编辑辅助，画风的函数是哪一个。同一组只算一次。 */
interface UxFrame { readonly look: Look; readonly accentId: string; readonly aids: EditAids; readonly ux: UxLook }
let uxFrame: UxFrame | null = null;
function uxFor(look: Look, accentId: string, aids: EditAids): UxFrame {
  if (!uxFrame || uxFrame.look !== look || uxFrame.accentId !== accentId || uxFrame.aids !== aids) uxFrame = { look, accentId, aids, ux: uxLookOf(lookFacts(look), { selection: deviceSelection(accentId) }, aids) };
  return uxFrame;
}

// ---------- 开一份文档 / 关掉这一份 ----------
/** 开着的那一份（没有 = null）：只记怎么收。 */
let opened: { readonly doc: Document; readonly scene: string; readonly wb: Workbench; shot(): PackageThumbnail | null; imagesReady(): Promise<void>; close(): void } | null = null;
/** 配置里住本机的那一家：本机键值里的一格。 */
const DEVICE_CONFIG_KEY = "workbench.config";
const deviceConfig: ConfigDevicePort = deviceConfigPort(
  { read: () => deviceKvGetJson<Json | null>(DEVICE_CONFIG_KEY, null), write: (stored) => deviceKvSetJson(DEVICE_CONFIG_KEY, stored) },
  WORKBENCH_KEYS.config,
  (notices, damaged) => { for (const n of notices) console.info(`device config: ${n.who} ${n.where.join(" / ")}: ${n.kind}`); for (const d of damaged) console.info(`device config: ${d.who} ${d.where.join(" / ")}: damaged (${d.detail})`); },
);
/** 装着的那一份的工作台的值（存、导出的时候文档的生命周期来要）。没装着 = 抛。 */
function workbenchStored(): WorkbenchStored {
  if (!opened) throw new Error("boot: no document is open, there is no workbench to save");
  return exportWorkbench(opened.wb);
}
/** 装着的那一份现在的缩略图（存、导出的时候文档的生命周期来要）。没装着 = 没有。 */
const thumbnailNow = (): PackageThumbnail | null => opened?.shot() ?? null;
/** 画面上的画都解开了（或者解不开）：导出一份副本之前等它，封面上才有贴图。 */
const thumbnailReady = async (): Promise<void> => { await opened?.imagesReady(); };

const editorScenes = (doc: Document): string[] => [...doc.reader.guids()].filter((g) => readEditorScene(doc.reader, g) !== null);
/** 这一份能不能装到页面上：一份文档里现在只许正好一个编辑器场景（多场景到时候再定进哪一个）。不能 = 一句为什么。 */
function fits(doc: Document): string | null {
  const n = editorScenes(doc).length;
  return n === 1 ? null : `this program opens documents that hold exactly one editor scene, this one holds ${n}`;
}
/** 文档里的那一个编辑器场景。不是正好一个 = 抛（打开文件的那条路先问过 fits）。 */
function onlyEditorScene(doc: Document): string {
  const scenes = editorScenes(doc);
  if (scenes.length !== 1) throw new Error(`boot: a document is expected to hold exactly one editor scene, this one holds ${scenes.length}`);
  return scenes[0]!;
}

/** 开一份文档：照这一份装起绑在文档上的整套。start.activePath = 一开始站在哪一层（不给 = 工作台的默认）；
 *  start.workbench = 打开的文件带来的工作台的值（工作台的客户读出来的）。已经开着一份 = 抛（先关）。交回读工作台时没读的每一条（哪里：为什么）。 */
function openDocument(doc: Document, start: { readonly activePath?: readonly string[]; readonly workbench?: unknown } = {}): readonly string[] {
  if (opened) throw new Error("boot: a document is already open; close it before opening another");
  const scene = onlyEditorScene(doc);

  // 工作台：三个顶层对象 config / view / appState（上岸表第 125 件），一份文档一个。先读本机那一家（建的时候），再读文件带来的三个文件（上岸表第 133 件）。
  const unread: string[] = [];
  const wb = openWorkbench(WORKBENCH_KEYS, { device: deviceConfig, onDeviceDropped: (dropped) => { for (const d of dropped) unread.push(`本机存着的配置 ${[d.group, d.key].filter((x) => x).join(".")}：${d.why}`); } });
  if (start.workbench) for (const u of importWorkbench(wb, start.workbench as WorkbenchStored)) unread.push(`${u.at}：${u.why}`);
  if (start.activePath) wb.view.set(ACTIVE_PATH, [...start.activePath], scene);

  // 相机归工作台（按编辑器场景各记一份）：画和指针用的 OrbitCamera 是从工作台的值照出来的。
  const cam = new OrbitCamera();
  let camValue: EditorCamera | null = null;
  /** 现在的相机：工作台里的值换了（不是同一个对象）才重照。读工作台是拿真相，不是界面去拿数据。 */
  const liveCam = (): OrbitCamera => { const v = wb.view.get(EDITOR_CAMERA, scene); if (v !== camValue) { applyCam(cam, v); camValue = v; } return cam; };
  /** 相机的一个动作：从工作台的值起算、算完写回工作台。 */
  const camAct = (f: (c: OrbitCamera) => void): void => { const c = applyCam(new OrbitCamera(), wb.view.get(EDITOR_CAMERA, scene)); f(c); wb.view.set(EDITOR_CAMERA, valueOf(c), scene); };

  // 显示入口：这一份文档的根交给渲染引擎
  // 图的像素（绘制工单第 4 刀）：绘制系统的那一份读法，递给显示入口；显示不 import 绘制系统。还收着的画被显示问到时由它叫摊开，摊开好了记进它的账。
  const images = openPaintImagePixels(doc, (msg) => console.warn(msg));
  // 照场景的根开的几样，收在一起：场景的根能改指（顶替父物体，2026-12-17），改指了 = 整组换成照新的根开的那一组（下面 rootPart；撤销、重做把根改回去也走它）。
  //   别处要知道根是谁 = 现读编辑器场景，不留着。
  const openRooted = (root: string) => {
    const source = new AssetSceneSource(doc, root, images);
    renderer.setSource(source);
    const held = listEngineHeld(doc, "EngineHeld", source, renderer);   // 引擎手里的那一份进名单（大刀第四十五刀）：这一页只有一个视图
    // 选中的标记是派生数据（上岸表第 103 件）：这里只把选的系统读出来的选区 set 进去、把它交给引擎（面、边的标记）和叠加层（选中的部件的外框）。
    const marks = selectionMarksOf(doc, root), marksSub = marks.subscribe(), moved = doc.occurrences(root).cursor();
    return { root, marks, marksSub, moved, resources: openResourceManagement(doc, root),
      close() { moved.close(); marksSub.close(); marks.selection.set(null); held.dispose(); renderer.setSource(null); source.dispose(); } };
  };
  let rooted = openRooted(readEditorScene(doc.reader, scene)!.root);

  // 交互：组装在 src/user-space/interaction/assembly.ts（底座、交互内核、交互外围），这里只递零件、拿回三个口。
  //   ui = 给适配器；input = 输入抽象层交出来的全部只进这一个口（UX 表第 36 件）；marks = 画面的口（下面的 overlay 读）。
  const interaction = assembleInteraction({ doc: commandsThroughApi(doc, apiOf(doc)), scene, wb, tools: FREEFORM.tools, transformElements: FREEFORM.transformElements, faceRegion: FREEFORM.faceRegion, contextCommands: FREEFORM.contextMenu, newChildTypes: [EMPTY_CHILD, { ...FREEFORM.newChild, seed: (asset) => newObjectSeed(FREEFORM.newChild.geometryType, asset) }], keyItems: FREEFORM.keyItems, snapName: "Snap", camAct, camera: liveCam, vp, screen: screenPlacement, document: documentPort, windows: pageWindows, pageMenu, imageImports: imageImports.port, modelImports: modelImports.port, menus: { layers: inputGate.menus, popupContains: onPopupPage }, colorNaming: colorNaming(), autoTier: () => { const u = uxNow(); renderer.setLook(u.look); return u.ux.auto_tier(renderer.feelPerRenderPixel()); },   // 先把现在的画风交给引擎再问一格多大：人刚换了画风、下一帧还没画的时候也对
    snapPlanes: (asset) => modifierClipPlanes(doc.reader, asset) });   // 吸附对象照名字拿（自由建模的注册单登的）
  /** 上一次同步点看到的「现在在哪一层」（交互交的，active-path.ts 的读法）。 */
  let layerSeen = interaction.layerPath();
  rooted.marks.selection.set(selectionView(doc.reader, scene, layerSeen));
  // 输入闸（面的名册）：哪个面开着要拿走输入，由装这个面的地方登记；浮窗由窗口系统登记（ui/float-host.ts）。实例住输入模块（input-abstraction/input-gate.ts）。
  const onScreenKeys = new OnScreenKeys();   // 屏幕上的修饰键（工具栏上的 Shift 钮，2026-12-11）：界面按住 → 输入模块当实体键交出去
  const input = attachInput(canvas, window, interaction.input, { screen: screenPlacement, gate: inputGate, devices: new Devices(), integers: pointerIntegers, onHardPress: pressPulse, onLongPress: longPressRing, watch: keyCast.watch, onScreen: onScreenKeys });   // 认设备：推可能的交互范式（眼下没有哪一处读）
  // 界面零件：全部在适配器里（src/user-space/ui-adapter；UX 表第 34 件），壳只把接口和页面上的位置递进去。
  // 适配器只认识 ui 这五个成员（右上角拖着动相机 = 接口的 drag，交互内核经 camAct 写回工作台）。
  // ☰ 下面屏幕上的 Shift 钮、「…」钮只在有触屏的设备上给（2026-12-11 晚，user：「这个和shift都是只有触屏的时候才会有的」）。
  const touchScreen = hasTouchScreen(navigator);
  const uiParts = mountUiAdapter({ ui: interaction.ui, places, ...(touchScreen ? { latchKey: (key: "shift", on: boolean) => (on ? onScreenKeys.press(key) : onScreenKeys.release(key)), tapKey: (key: "menu") => onScreenKeys.tap(key) } : {}) });

  // 画面上的东西两个来处，交的都是词和几何，经画风的函数（src/look/ux/，translateUx）交给渲染引擎；壳只把两份接在一起：
  //   · 选中的部件的外框、打开的组件的灰色外框：派生数据「选中的标记」→ 画风的 selectionBoxAux、layerBoxAux；
  //   · 画面上的标记（吸附点、引导线、预选、拾取高亮、手柄、框选的圈）：交互交出来的 interaction.marks（画面的口，UX 表第 37 件）。
  //   · 编辑叠加层（正在编辑的那一层的编辑线、全部点、软边淡线，和选中的边、点）：同一份派生数据 → editOverlayAux（接口工单第 4 刀；以前是渲染引擎一帧输入上的四格）。
  /** 这一刻视图的画风（文件里存的那一份照设备表填满成轴的值；同一份值不重翻）、本机的选中色、编辑辅助下，画风的函数。 */
  const uxNow = (): UxFrame => uxFor(withQuantCurve(withScreenFill(resolvedLook(wb.view.get(LOOK, scene)), wb.view.get(SCREEN_FILL, scene)), wb.view.get(QUANT_CURVE, scene)), String(wb.config.get(DISPLAY_GROUP, SELECTION_COLOR)), readEditAids(wb, scene));
  let ux = uxNow();   // draw 每一帧换
  /** 来处全部接在一起，画不画只问编辑辅助的表（哪个开关管哪几族；这里不写条件）。 */
  const overlay = (ctx: OverlayCtx): OverlayItem[] => { const sm = rooted.marks.current(), items = [...outsideAux(sm.outside), ...editOverlayAux(sm.editingLayer, sm.marks), ...layerBoxAux(sm.layerBox), ...selectionBoxAux(sm.boxes), ...interaction.marks.items()].filter((it) => ux.aids.draws(it.word)); blinking = items.some((it) => ux.ux.blinks(it.word)); return translateUx(items, ctx, ux.ux, phase); };
  let changedAt = 0;
  // 小的黑白屏上选中的靠闪（画风的函数说哪些词闪，节奏也是它的 BLINK_MS；接口工单第 8 刀）。只在换的那一下重画，中间不画。
  //   选区一变先翻一下（马上看得见选上了）；手势开着时停在原样，不边拖边闪。
  let blinking = false, blinkFrom = 0, phase: "rest" | "flip" = "rest";
  const phaseAt = (now: number): "rest" | "flip" => (doc.gestureOpen || (now - blinkFrom) % (BLINK_MS.rest + BLINK_MS.flip) >= BLINK_MS.flip ? "rest" : "flip");
  const draw = (): void => {
    // 残影（屏幕轴）：画面变过之后还要接着画一会儿，等残影淡完（引擎按需画、不自己循环；它说要多久）
    const now = performance.now();
    if (dirty || doc.gestureOpen) tileCompaction.busy(now);   // 看得见的变了、手上有一下没做完 = 手在动（排在闪之前：闪不算）
    tileCompaction.tick(now);
    if (blinking && phaseAt(now) !== phase) dirty = true;
    phase = phaseAt(now);
    if (dirty) changedAt = now;
    else if (!(now - changedAt < renderer.settleSeconds() * 1000)) return;
    dirty = false;
    ux = uxNow();
    renderer.setLook(ux.look); syncScreen();   // 画风归视图（按编辑器场景各一份）：文件里存的那一份照设备表填满成轴的值再交给引擎（引擎不认识设备）；同一份值不重翻
    // 模式、叠加层、X 光各管哪几族 = 编辑辅助的表（src/user-space/interaction/edit-aids.ts），这里照合成的结果交。
    // occludedEdges 只管内容自己的线；照一份摆放画的线被挡住时怎么画 = 画风的函数答。
    const aids = ux.aids;
    renderer.render({ camera: liveCam(), ...(aids.grid ? {} : { grid: null }), gridCoplanar: aids.grid_in_front ? "grid" : "faces", occludedEdges: () => aids.occluded_look_lines, editing: () => rooted.marks.current().editingLayer, overlay });
  };

  /** 场景的根改指了（命令、撤销、重做）= 照新的根重开那一组；排在同步点的最前面，后面几样拿到的都是新的。根读不出来 = 留着原来的。 */
  const rootPart = (): UiPart => {
    const dc = doc.subscribeChanges({ json: true });
    return {
      sync() {
        if (dc.take() === null) return;
        const root = readEditorScene(doc.reader, scene)?.root;
        if (root === undefined || root === rooted.root) return;
        rooted.close();
        rooted = openRooted(root);
        interaction.layerChanged();   // 现在在哪一层的路可以一个字没变（都是最外面一层），那一层的定义换了
        dirty = true;
      },
      close() { dc.close(); },
    };
  };
  /** 画不画：文档写过、摆放变了、选中的标记变了、相机键变了、现在在哪一层变了、画面上的标记变了。
   *  文档写过或者现在在哪一层变了 = 重读选区交给选中的标记；现在在哪一层变了还告诉交互一声（行号反查、手柄跟着）。 */
  const drawPart = (): UiPart => {
    const dc = doc.subscribeChanges({ json: true, tables: true }), wc = wb.view.cursor(), mc = interaction.marks.cursor(), cc = wb.config.cursor(), ac = wb.appState.cursor();   // ac：换模式 = 重画（绘制模式里不画选区）   // 第五十三刀：摆放变了 = 实例化物体的表的账（摆放的账收掉）
    const stopVisible = doc.onVisibleChanges((c) => { if (c.participants.size) dirty = true; });   // 发布的第二栏：看得见但不是真相的变了（开着的一笔；绘制返工工单第 3 刀）。真相那一栏走上面几本账
    return {
      sync() {
        // 现在在哪一层变了 = 交互交的那条路和上一次的不一样：视图那一格被写了，或者文档变了、存着的路走得通的那一段变了（撤销把所在的部件撤没了）
        const d = dc.take() !== null, w = wc.take(), lp = d || w?.includes(`active_path@${scene}`) ? interaction.layerPath() : layerSeen;
        const moved = lp.length !== layerSeen.length || lp.some((x, i) => x !== layerSeen[i]);
        layerSeen = lp;
        if (moved) interaction.layerChanged();
        if (d || moved) rooted.marks.selection.set(selectionView(doc.reader, scene, lp));
        const m = rooted.marksSub.take(); if (m !== null && !doc.gestureOpen) blinkFrom = performance.now();
        const p = rooted.moved.take(), t = mc.take(), k = !!cc.take()?.length || !!ac.take()?.length;
        if (d || moved || m !== null || p === null || p.born.length || p.died.length || p.changed.length || w?.includes(`editor_camera@${scene}`) || w?.includes(`look@${scene}`) || w?.includes(`screen_fill@${scene}`) || w?.includes(`quant_curve@${scene}`) || readEditAids(wb, scene) !== ux.aids || k || t) dirty = true;
      },
      close() { dc.close(); wc.close(); mc.close(); cc.close(); ac.close(); stopVisible(); },
    };
  };
  /** 图的像素变了（文档里写过的另有上面那一条；这里管的是不经文档的那一种：收着的画摊开好了、开着的一笔盖着的变了）= 重画。 */
  const imagesPart = (): UiPart => {
    const ic = images.subscribe();
    return { sync() { if (ic.take().length) dirty = true; }, close() { ic.close(); } };
  };
  /** 财政部的时机（上岸表第 111 件）：文档写过、而且没有手势开着 = 一步落定了（命令落定、撤销、重做都会写），告诉财政部一声。过不过一遍由财政部定。 */
  const resourcePart = (): UiPart => {
    const dc = doc.subscribeChanges({ json: true, tables: true });
    let written = false;
    return {
      sync() {
        if (dc.take() !== null) written = true;
        if (!written || doc.gestureOpen) return;
        written = false;
        rooted.resources.stepSettled();
      },
      close() { dc.close(); },
    };
  };
  dirty = true;
  const loop = startUiLoop([rootPart(), ...uiParts, resourcePart(), { sync: () => interaction.paintAhead.sync(), close() {} }, drawPart(), imagesPart()], draw);

  opened = {
    doc, scene, wb,
    // 包里的缩略图（上岸表第 140 件）：存、导出的那一下照现在的相机和画风离屏拍一张（不带网格，屏幕正中间最大的那块正方形）。画布还没摆好 = 不拍。
    shot() {
      if (canvas.width < 2 || canvas.height < 2) return null;
      const camera = cropForThumbnail(centerSquare(liveCam(), vp), interaction.drawnPoints()).camera;   // 裁切：眼睛不动、框进画出来的东西；场景照原样（src/view/thumbnail-crop.ts）
      const look = renderer.getLook(), plan = thumbnailPlan(look.pixel, look.screen.panel.kind !== "none");
      // 不带网格、标记、叠加层；plan.cell = 拍的那一下像素那一格临时换成「铺满 cell」（画 n × n 格、屏效果按 cell 倍画），拍完换回来
      try { return packageThumbnail((t) => { if (t.cell !== null) renderer.setLook({ ...look, pixel: { mode: "fill", pixel_size: t.cell }, screen: { ...look.screen, shell: null } }); return renderer.captureRgba({ camera, grid: null }, { w: t.shot.side, h: t.shot.side }, t.shot.dpr); }, plan); }
      finally { renderer.setLook(look); dirty = true; }   // 拍的时候引擎换过一身衣服：下一帧照主视图重画
    },
    imagesReady: () => images.ready(),
    // 收的顺序和装的顺序倒着：同步点（连同每个界面零件、画面和财政部的账）→ 输入 → 交互（开着的手势在这里取消）→ 引擎手里的源和显示入口。
    close() { loop.stop(); input.dispose(); interaction.close(); rooted.close(); images.close(); },
  };
  return unread;
}

/** 关掉开着的这一份：绑在文档上的整套收掉。没开着 = 什么都不做。画布上留着最后一帧，到下一份开起来。 */
function closeDocument(): void {
  const o = opened;
  opened = null;
  o?.close();
}

// ---------- 文档的生命周期：新建、打开、保存、开着的是哪一份（上岸表第 132 件） ----------
/** 页面这一级的动作（☰ 里文档那几项之外的；2026-12-10 照老程序的 ☰ 补齐、分三页，user：「我想回归的就是这个」）。在哪一页 = 放置表 MENU_TABS 的 id。
 *  文件页：导入模型、导入图片、粘贴图片；「导出…」下面的四种模型格式（模型进出工单第 2 刀，2026-12-29）。
 *  设置页：「口令」一段；「开发者」一段（还原出厂设置；家族规则第 2½ 条）。
 *  帮助页：使用手册、调试日志、强制更新（行尾 = 版本号；清自家前缀的缓存再重启，家族规则：这颗钮留在普通菜单）。 */
const FACTORY_RESET = "page.factoryReset", HELP = "page.help", DEBUG_LOG = "page.debugLog", FORCE_UPDATE = "page.forceUpdate";
/** 导入图片的两项（导入工单第一期第 3 刀）：选文件、读剪贴板；拖进来在文档页（mountDocumentPage 的 dropOther）。三处都进 imageImports。 */
const IMPORT_IMAGE = "page.importImage", PASTE_IMAGE = "page.pasteImage";
/** 导入图片的三个入口（src/app/image-import-entry.ts）：做不了的事进一条通知。 */
const imageImports = openImageImportEntries({ say: (text) => showNotice({ text, level: "error" }) });
/** 导入模型（模型进出工单第 4 刀）：选文件；拖进来也走它（mountDocumentPage 的 dropOther：先认模型，再认图片——模型可能带着贴图一起来）。 */
const IMPORT_MODEL = "page.importModel", modelImports = openModelImportEntries();
/** 导出成别的软件的格式（模型进出工单第 2 刀）：挂在文件页「导出…」下面，id = 前缀 + 格式。 */
const EXPORT_MODEL = "page.exportModel.";
const modelExport = openModelExport(() => (opened ? { doc: opened.doc, scene: opened.scene, name: lifecycle.state().name } : null));
const pageMenu: PageMenuPort = {
  items: () => [
    ...FORMAT_WORDS.map((x) => ({ id: EXPORT_MODEL + x.id, label: x.label, tip: x.tip, into: EXPORT_MENU })),
    { id: IMPORT_MODEL, label: uiText("导入模型…", "Import model…"), icon: "import", tab: "file", tip: uiText("GLB、FBX、3MF、OBJ。贴图和 .mtl 一起选，或者打成一个 zip；也可以拖进来", "GLB, FBX, 3MF or OBJ. Select textures and .mtl together, or a zip. Or drop them here") },
    { id: IMPORT_IMAGE, label: uiText("导入图片…", "Import image…"), icon: "image", tab: "file", tip: uiText("也可以拖进来、粘贴（Ctrl+V）", "Or drop an image or paste (Ctrl+V)") },
    { id: PASTE_IMAGE, label: uiText("粘贴图片", "Paste image"), icon: "paste", tab: "file", tip: uiText("剪贴板里的图", "Clipboard image") },
    ...passwordMenuItems().map((x) => ({ ...x, tab: "settings" })),
    { id: FACTORY_RESET, label: uiText("还原出厂设置…", "Reset to defaults…"), icon: "trash-can", tab: "settings", sectionBefore: uiText("开发者", "Developer"), hint: uiText("这台设备上的数据清成刚装好的样子", "Clear local data and settings") },
    { id: HELP, label: uiText("使用手册", "Manual"), icon: "help", tab: "help" },
    { id: DEBUG_LOG, label: uiText("调试日志", "Debug log"), icon: "wrench", tab: "help", hint: uiText("复制给开发者", "Copy for developers") },
    { id: FORCE_UPDATE, label: uiText("强制更新", "Force update"), icon: "refresh", tab: "help", hint: APP_VERSION.replace(/-\d{4}-\d{2}-\d{2}$/, "") },
  ],
  cursor() { let seen = passwordMenuVersion(); return { take: () => { const v = passwordMenuVersion(); if (v === seen) return false; seen = v; return true; }, close() {} }; },
  act(id) {
    if (passwordMenuAct(id)) return;
    if (id.startsWith(EXPORT_MODEL)) { modelExport.run(id.slice(EXPORT_MODEL.length) as FormatId); return; }
    if (id === IMPORT_MODEL) { modelImports.pick(); return; }
    if (id === IMPORT_IMAGE) { imageImports.pick(); return; }
    if (id === PASTE_IMAGE) { imageImports.port.paste(); return; }
    if (id === FACTORY_RESET) void resetToFactory({ beforeWipe: () => lifecycle.libraryFlush() });
    else if (id === HELP) openHelp();
    else if (id === DEBUG_LOG) openDebugLogSheet();
    else if (id === FORCE_UPDATE) { note("sw", "force reset requested (menu)"); void pwa.forceReset(); }
  },
};
// 使用手册、调试日志两张面板（页面里现成的 #helpSheet、#debugLog）。
const openHelp = initHelpSheet();
initDebugLogSheet();
// PWA 容器的接线（src/app/pwa-shell.ts）：离线壳只在官网注册（开关表的 serviceWorker）；有新版本 = 一条不会自己收的通知带「刷新」；
//   刷新、强制更新之前先把图库里的那一份落本机（libraryFlush；硬盘上的文件、还没有家的由关页的挽留框和崩溃影子管）。回前台图库那一头的事归 src/app/library.ts 自己听。
const pwa = initPwaShell({
  onUpdateAvailable: () => { note("sw", "update available → notice"); showNotice({ id: "update", text: uiText("有新版本", "Update available"), level: "info", actions: [{ label: uiText("刷新", "Refresh"), primary: true, onClick: () => { note("sw", "reload requested"); void pwa.reload(); } }] }); },
  onLog: (m) => note("sw", m),
  onBeforeReload: async () => { note("sw", "reload requested → flush"); await lifecycle.libraryFlush(); },
});
if (new URLSearchParams(location.search).has("reset")) showNotice({ text: `已清缓存重启 · ${APP_VERSION}`, level: "info" });

const libraryHost = mountLibrary();
const lifecycle = mountDocumentPage({ library: libraryHost.deps, blobs: PAINTING_BLOBS, build: () => { const build = documentBuild(documentOptions()); return (contents) => { const doc = withGeometryReadings(build(contents)); configureStrokeCoverage(doc, STROKE_COVERAGE); return doc; }; } /* 每份文档建好就递「几何类型 → 读法」（修改器工单第 1 刀） */, seed: seedNewDocument, runStep: (doc, commands, label) => { apiOf(doc).runGesture(commands, { label }); }, fits, show: openDocument, hide: closeDocument, workbench: workbenchStored, workbenchTenant: { place: WORKBENCH_PLACE, client: workbenchClient(WORKBENCH_KEYS) }, directories: [referenceDirectory], thumbnail: thumbnailNow, thumbnailReady, seal: sealPorts }, (files) => modelImports.fromFiles(files) || imageImports.fromFiles(files));
// 开局照部署方式说的话（官网在哪；这个浏览器存不住东西）：上岸表第 136 件，src/app/site-hint.ts
showHintLines(deployment(), deviceKvPersistent());
// API 里在文档外面的那一类（上岸表第 168 件）：整页一个登记处，现在只有文档的生命周期的 doc 模块。
//   交互内核的「文档的口」：doc.* 里登记过的经登记处叫（界面点的、键表认出的、以后的脚本和 MCP 是同一个门）；只有界面才有的图库页交给文档的生命周期；读不了的数据那一页（大纲窗）经 carried / carriedToggle。
//   做成没成从 state().note 出来；这里只接住没人接的错。
const OUTSIDE_MODULES = [docModule(lifecycle)] as const;
// 静态检查（同上面 API_MODULES 那一句；给 API 加类型的工单第 6 刀）：这张名单里各模块的条目名并起来 = ApiOutsideCommandMap 的名字，一字不差；差了这一行编译不过。
const OUTSIDE_MODULES_MATCH_COMMAND_MAP: OutsideModulesMatchCommandMap<typeof OUTSIDE_MODULES> = true;
void OUTSIDE_MODULES_MATCH_COMMAND_MAP;
const outsideApi = new OutsideDocumentRegistry(OUTSIDE_MODULES);
const documentPort = {
  state: () => lifecycle.state(),
  cursor: () => lifecycle.cursor(),
  act: (id: string): void => { if (outsideApi.has(id)) outsideApi.call(id).catch((e) => console.error(`[boot] ${id} failed`, e)); else lifecycle.act(id); },
  carried: () => lifecycle.carriedRows(),
  carriedToggle: (id: string): void => { lifecycle.carriedToggle(id).catch((e) => console.error("[boot] carriedToggle failed", e)); },
};
lifecycle.start();   // 开机 = 一份新文档
void resetFinished;   // 还原出厂的收尾自己说一句
libraryHost.start(lifecycle);   // 这台设备挂过图库（网盘、本地文件夹）= 挂上；网盘的走闸门（先摆出本机的，再问登录和云端）
