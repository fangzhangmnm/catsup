// src/user-space/interaction/assembly.ts —— 交互的组装：只做「把交互的几块装起来」，不写规则、不写功能。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 37 件；user 12-02：「交互内核应该只管规则的干净表达。各种功能能踢外围就外围，组装分出一个文件专门干」）。
// 装的几块：工具的清单（底座的工具 + 各家引擎交的工具，右键弹出拼上各家挂的命令）→ 吸附的世界 → 工具的底座 → 交互内核 → 交互外围（画面上的标记的翻译）。
// app 壳只叫 assembleInteraction 一次，拿回三个口：
//   · ui     交互内核和界面之间的抽象接口（给适配器）
//   · input  输入那一侧唯一的口（给输入抽象层的 attachInput）
//   · marks  画面的口：画面上的标记，辅助几何的清单（给画风；UX 表第 37 件）
// 交互内核（kernel.ts、actions.ts、command-say.ts、ui-interface.ts）和交互外围（periphery/）都不 import 这个文件。
import { densityItems } from "../tools/paint/density-items.ts";   // 密度倍数（绘制工单第 66 刀）
import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { openSnapCache } from "../../systems/snap/cache.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { openToolBase, type ToolDoc } from "../tools/base.ts";
import { TOOLS as BASE_TOOLS } from "../tools/index.ts";
import { makeTransformTools } from "../tools/transform.ts";
import { ORIGIN_TOOL } from "../tools/origin.ts";   // 原点工具（2026-12-11）
import { PAINT_TOOLS } from "../tools/paint/brush.ts";   // 绘制模式的画笔、橡皮、吸管（绘制工单第 25 刀）
import { PAINT_BUCKET_TOOL } from "../tools/paint/bucket.ts";   // 油漆桶（绘制工单第 65 刀）
import type { FaceRegion } from "../tools/face-region.ts";
import { faceRegionIn } from "./face-region.ts";
import { finalSurfaceHit } from "../../derived-data/final-surface-hit/index.ts";
import { surfaceTexelAt, surfaceTexelLength } from "../../systems/paint/index.ts";
import type { TransformElements } from "../tools/transform-elements.ts";
import { defaultSelectionContext } from "../tools/default-selection.ts";
import { baseContextItems } from "../tools/context-menu.ts";
import { hierarchyItems, hierarchyKeyItems, type NewChildType } from "../tools/hierarchy-items.ts";
import type { ContextPopup, ModeToolVariant, ToolClass } from "../tools/tool.ts";
import type { InputReceiver } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { ACTIVE_PATH, MODE, PAINT_LAYER_GUID, PAINT_TARGET, TOOL } from "../workbench/keys.ts";
import { readEditAids } from "./edit-aids.ts";
import { MODE_FACES } from "./mode-bar.ts";
import { activePath } from "./active-path.ts";
import { pointedLayer } from "./pointed-layer.ts";
import { SNAP_GROUP, SNAP_LOCK } from "../workbench/config-groups.ts";
import { optionGroup, storedKey, toolRow } from "../../controller/tool-options.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { openInteractionKernel, type InteractionKernelDeps } from "./kernel.ts";
import type { InteractionUiInterface } from "./ui-interface.ts";
import { openInteractionMarks, type InteractionMarks } from "./periphery/marks.ts";
import { openPaintAhead, type PaintAhead } from "./periphery/paint-ahead.ts";

type ToolContext = NonNullable<ModeToolVariant["context"]>;
export interface Interaction {
  readonly ui: InteractionUiInterface;
  readonly input: InputReceiver;
  readonly marks: InteractionMarks;
  /** 绘制模式里先替第一笔备好（./periphery/paint-ahead.ts）：总接线的循环每次同步叫 sync；跟着这一份交互一起收。 */
  readonly paintAhead: Pick<PaintAhead, "sync">;
  /** 现在在哪一层（active-path.ts 的读法；总接线读选区、判断「现在在哪一层变了」用）。 */
  layerPath(): readonly string[];
  /** 现在在哪一层变了（视图那一格被写了，或者文档变了、存着的路走得通的那一段变了）：总接线的同步点叫一次。 */
  layerChanged(): void;
  /** 画出来的全部东西的点（世界坐标，整个场景）：拍缩略图时裁切用（src/view/thumbnail-crop.ts）。 */
  drawnPoints(): Pt3[];
  close(): void;
}
export interface InteractionParts {
  readonly doc: ToolDoc & InteractionKernelDeps["doc"] & Parameters<typeof openSnapCache>[0];
  readonly scene: Guid;
  readonly wb: Workbench;
  /** 各家引擎交的工具（自由建模的那几把），排在底座的工具后面。 */
  readonly tools: readonly ToolClass[];
  /** 管这一层的图元的那一家引擎交给变换这一族工具的那一半（部件引擎工单第 6 刀）：变换、移动、旋转、缩放、复制、挪是用户态自己的工具，这里装起来，排在各家的工具前面。 */
  readonly transformElements: TransformElements;
  /** 管这一层的图元的那一家引擎交的「从一张面出发的一片面」（绘制工单第 65 刀：油漆桶的「范围」）。不给 = 油漆桶只填点中的那一张。 */
  readonly faceRegion?: FaceRegion;
  /** 右键弹出下半截里各家挂的命令：拼在工具交的那一份后面。 */
  readonly contextCommands: (ctx: Parameters<ToolContext>[0], at: Parameters<ToolContext>[1], on: ContextPopup["on"]) => ContextPopup["items"];
  /** 右键「新建子物体 ›」里能新建哪几种（空物体 + 装着的引擎各交一种；部件引擎工单第 7 刀）。 */
  readonly newChildTypes: readonly NewChildType[];
  /** 键表认出的动作里归各家引擎的那几个（自由建模的 M 合并、J 连线）交什么项；不认 = null。 */
  readonly keyItems: (ctx: Parameters<ToolContext>[0], at: Parameters<ToolContext>[1], action: string) => ContextPopup["items"] | null;
  /** 吸附对象在文档的名单上叫什么。 */
  readonly snapName: string;
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  /** 现在的相机（只读）。 */
  readonly camera: () => OrbitCamera;
  readonly vp: Viewport;
  /** 页面 ↔ 屏：交给二维界面的位置从屏换成页面（src/systems/pointer-frame 的 ScreenPlacement）。 */
  readonly screen: ScreenPlacement;
  /** 文档的口（app 壳里文档的生命周期；上岸表第 132 件）。 */
  readonly document: InteractionKernelDeps["document"];
  /** 这一页上的浮窗的口（参考小窗）。不给 = 没有。 */
  readonly windows?: InteractionKernelDeps["windows"];
  readonly pageMenu?: InteractionKernelDeps["pageMenu"];
  readonly imageImports?: InteractionKernelDeps["imageImports"];
  readonly modelImports?: InteractionKernelDeps["modelImports"];
  /** 给颜色起名（按颜色拆图层）。不给 = 名字写 #rrggbb。 */
  readonly colorNaming?: InteractionKernelDeps["colorNaming"];
  /** 编辑辅助的「自动」在现在的画风里是哪一档（视图设置那两格写给人看）。 */
  readonly autoTier?: InteractionKernelDeps["autoTier"];
  /** 开着的菜单的名册（点外面关；输入模块施工单第 17 刀）。不给 = 没有。 */
  readonly menus?: InteractionKernelDeps["menus"];
  /** 一个定义的镜像面（吸附的「在镜像面上」；2026-12-09）。总接线递修改器系统的那一份；不给 = 没有。 */
  readonly snapPlanes?: (asset: string) => readonly { readonly axis: 0 | 1 | 2 }[];
}

export function assembleInteraction(p: InteractionParts): Interaction {
  const { doc, scene, wb } = p;
  /** 现在在哪一层：只问 active-path.ts 的那一处读法（存着的路上走得通的最长一段）；底座、交互外围、总接线拿到的都是这一份。 */
  const layerPath = (): readonly string[] => activePath(doc.reader, wb, scene);
  /** 右键弹出：上面胶囊、「…」照工具交的（没有右键口的工具 = 默认选择行为的那一份）；下面的上下文菜单照点中的是什么分三份（UX 表第 42 件）：
   *  工具交的那几行 + 不分引擎的那一份（孩子、空处；src/user-space/tools/context-menu.ts）+ 层次编辑（src/user-space/tools/hierarchy-items.ts）+ 各家挂的（这一层自己的图元）。 */
  const elementPoints: Parameters<typeof hierarchyItems>[4] = (c, layer, sel) => p.transformElements.points(c, layer, sel);
  /** 点在空处（on = self）：这一层的项之外，选着的东西也各交各的（user 12-07：「空白的地方右键的时候，应该是所有的被选中的图元都贡献菜单项」）——
   *  选着直接部件 = 再照「点在孩子上」问一遍，选着点、边、面 = 再照「点在图元上」问一遍（没有点中的那一个：要点中才有意思的几项各家自己不交）；同一个 id 只留头一份。 */
  const targetsOf = (ctx: Parameters<ToolContext>[0], pop: ContextPopup): readonly ContextPopup[] => {
    if (pop.on !== "self") return [pop];
    const s = ctx.selection, more: ContextPopup[] = [pop];
    if (s.parts.length) more.push({ ...pop, where: "selection", on: "child" });
    if (s.point.length + s.edge.length + s.face.length > 0) more.push({ ...pop, where: "selection", on: "element" });
    return more;
  };
  const withCommands = (f: ToolContext): ToolContext => (ctx, at) => {
    const pop = f(ctx, at);
    if (!pop) return null;
    const seen = new Set<string>(), items = [...pop.items, ...targetsOf(ctx, pop).flatMap((t) => [...baseContextItems(ctx, t.on), ...hierarchyItems(ctx, at, t, p.newChildTypes, elementPoints), ...p.contextCommands(ctx, at, t.on), ...densityItems(ctx, at, t.on)])];
    return { ...pop, items: items.filter((it) => !seen.has(it.id) && !!seen.add(it.id)) };
  };
  /** 键表认出的动作交什么项：层次编辑的键（做成组件、炸开、合并进这个；和右键那一栏同一份，2026-12-06）先问，不是 = 各家引擎的（要光标）。 */
  const keyItems = (ctx: Parameters<ToolContext>[0], at: Parameters<ToolContext>[1] | null, action: string): ContextPopup["items"] | null => hierarchyKeyItems(ctx, at, action, elementPoints) ?? (at ? p.keyItems(ctx, at, action) : null);
  const tools = [...BASE_TOOLS, ...makeTransformTools(p.transformElements), ORIGIN_TOOL, ...PAINT_TOOLS, PAINT_BUCKET_TOOL, ...p.tools].map((t): ToolClass => (t.mode?.context ? { ...t, mode: { ...t.mode, context: withCommands(t.mode.context) } } : t));
  const snap = openSnapCache(doc, p.snapName);
  // 工具的选项 = 配置里各组拼出来的那一行（没改过的 = 表里的默认）；写配置只有交互内核，底座只在画布上点手柄时写手柄那一组
  /** 被挡住的拾不拾得到（X 光；编辑辅助的表 ./edit-aids.ts）：用户态里拾取要问的只有这一个口，底座和动作门拿的是同一个。 */
  const xray = (): boolean => readEditAids(wb, scene).picks_occluded;
  /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。画 = 正在编辑的就是这一层，而且编辑辅助里软边那一样开着（./edit-aids.ts）。
   *  和 xray 一样只在这里定义一次，底座、动作门和拾取拿的是同一个。 */
  const softEdgesVisible = (path: readonly string[]): boolean => {
    const active = layerPath();
    return path.length === active.length && path.every((p, i) => p === active[i]) && readEditAids(wb, scene).draws("soft_edge");
  };
  const base = openToolBase({ doc, scene, viewNow: () => ({ pf: p.camera(), vp: p.vp }), layerPath, setLayerPath: (path) => wb.view.set(ACTIVE_PATH, [...path], scene), snap, tools, context: withCommands(defaultSelectionContext), keyItems,
    snapLock: () => wb.config.get(SNAP_GROUP, SNAP_LOCK) === true, xray, softEdgesVisible, ownElements: () => MODE_FACES[wb.appState.get(MODE, scene)].picksOwnElements, options: (t) => toolRow(t, wb.config.get), setHandleSetting: (g, k, v) => { wb.config.set(g, storedKey(g, k), v); }, setOption: (tool, k, v) => { const g = optionGroup(tool, k); if (g) wb.config.set(g, storedKey(g, k), v); },
    paintTarget: () => wb.view.get(PAINT_TARGET, scene), paintLayer: (asset) => pointedLayer(doc.reader, asset, wb.view.get(PAINT_TARGET, scene), wb.view.get(PAINT_LAYER_GUID, scene))?.layer.id ?? null, surfaceHit: (asset, ray, column) => { const h = finalSurfaceHit(doc, asset, ray); return h && column !== undefined ? { ...h, texel: surfaceTexelAt(doc, asset, column, h), texelLength: surfaceTexelLength(doc, asset, column, h) } : h; },
    faceRegion: (asset, face, range) => (p.faceRegion ? faceRegionIn(doc, p.faceRegion, asset, face, range) : [face]),   // 多大、停在哪 = ./face-region.ts
    ...(p.snapPlanes ? { snapPlanes: p.snapPlanes } : {}) });
  const modeTools = new Set(tools.filter((t) => t.mode).map((t) => t.id));
  if (modeTools.has(wb.appState.get(TOOL, scene))) base.setTool(wb.appState.get(TOOL, scene));   // 记着的那一把没有模式工具的变体 = 留在底座开头的那一把
  const kernel = openInteractionKernel({ doc, scene, base, wb, snap, xray, softEdgesVisible, registered: new Set(tools.map((t) => t.id)), modeTools, cursorTools: new Set(tools.filter((t) => !t.mode || (t.mode.kind !== "select-and-gizmos" && t.mode.kind !== "locked-selection-gizmos")).map((t) => t.id)), camAct: p.camAct, camera: p.camera, vp: p.vp, screen: p.screen, document: p.document, ...(p.windows ? { windows: p.windows } : {}), ...(p.pageMenu ? { pageMenu: p.pageMenu } : {}), ...(p.imageImports ? { imageImports: p.imageImports, imageLandsAtOrigin: true } : {}), ...(p.modelImports ? { modelImports: p.modelImports } : {}), ...(p.menus ? { menus: p.menus } : {}), ...(p.colorNaming ? { colorNaming: p.colorNaming } : {}), ...(p.autoTier ? { autoTier: p.autoTier } : {}) });
  const marks = openInteractionMarks({ base, doc, scene, layerPath, snap, camera: p.camera, vp: p.vp });
  // 画出来的全部东西的点（世界坐标；整个场景，不管在哪一层）：拍缩略图时裁切用（src/view/thumbnail-crop.ts，2026-12-14）。读的是吸附的世界（画出来的才在里面）。
  const drawnPoints = (): Pt3[] => {
    const sc = readEditorScene(doc.reader, scene);
    if (!sc) return [];
    const w = snap.world(sc.root, []), out: Pt3[] = [];
    for (let k = 0; k < w.count; k++) {
      const M = w.matrix(k), P = w.shape(k).points.position, n = w.shape(k).points.count;
      for (let i = 0; i < n; i++) { const x = P[3 * i]!, y = P[3 * i + 1]!, z = P[3 * i + 2]!; out.push({ x: M[0]! * x + M[1]! * y + M[2]! * z + M[3]!, y: M[4]! * x + M[5]! * y + M[6]! * z + M[7]!, z: M[8]! * x + M[9]! * y + M[10]! * z + M[11]! }); }
    }
    return out;
  };
  const paintAhead = openPaintAhead({ doc, wb, scene, layerPath });
  return { ui: kernel.ui, input: kernel.input, marks, paintAhead, layerPath, drawnPoints, layerChanged: () => base.layerChanged(), close() { paintAhead.close(); kernel.close(); base.close(); snap.close(); } };
}
