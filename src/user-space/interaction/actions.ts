// src/user-space/interaction/actions.ts —— 交互操作项和键表认出的动作进的同一个门：照动作的名字做什么（UX 表第 33 件）。
// created 2026-12-01 by Claude Fable 5.2。内容从三处搬来、行为照旧：src/app/key-actions.ts（2026-11-29 Claude Opus 5.5）、
//   src/app/boot.ts 里的撤销 / 重做、扩缩选、全选 / 全不选 / 反选、软选择、键盘起手，src/app/context-popup.ts 里「点了一项跑一步」。
// 改数据的都走现成的命令、一下 = 一步、进撤销；被拒 = 什么都不变、提示行说一句。新程序还没做的如实说「还没做」。
// 这里不碰 DOM：要弹小菜单 = 交给 kernel.ts 放进 display.popup；藏起所有窗 = display.chrome；提示行 = deps.say（只有交互内核一个说话的）。
// 键表这几个动作写配置的规矩照搬来之前的样子，没有改手感：软选择（O、[ ]）、拾取范围（1 2 3）、格点开关写的是常驻的值，手势里按也是；
//   只有 G G（这一下沿边滑）走底座的 setOption（手势中 = 空心）。接口上的 set 一律走底座的规矩（手势中改 = 空心）。两边要不要对齐由 user 定。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { AssetDoc, Guid } from "../../document-model/asset-workpiece/index.ts";
import { IMAGE_MAPPING, readImageMapping } from "../../systems/paint/index.ts";   // 工具选项的上下文：这一层有没有画（绘制工单第 19 刀）
import { assetAtPath, readEditorScene } from "../../../lib/editor-scene/index.ts";
import { HIDDEN, effectiveProperty, hiddenOf, partsOf } from "../../document-model/expansion/index.ts";
import { partFlagCalls, selectionAt, selectionView, wholeLayerCalls } from "../../systems/select/index.ts";
import { pickAt } from "../../systems/pick/index.ts";
import { DRAWN, SELECTABLE, placementsOf } from "../../derived-data/placements/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import { NO_SCENE, type ToolBase, type ToolDoc } from "../tools/base.ts";
import type { LastStepEdit, PointerSample, YesNoQuestion } from "../tools/tool.ts";
import { consented, consentedEdit, consentQuestion } from "./consent-question.ts";
import type { EntryDevice } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { keyTextOf } from "../../controller/keymap.ts";   // 菜单上给人看的键从键表查，不手抄
import { ACTIVE_PATH } from "../workbench/keys.ts";
import { activePath } from "./active-path.ts";
import { SNAP_GROUP, SNAP_LOCK } from "../workbench/config-groups.ts";
import { TOOL_OPTIONS, optionGroup, pickKindsOf, storedKey, selectionShape, toolRow, type OptionContext } from "../../controller/tool-options.ts";
import { pickAfter, pickSay, type PickKind } from "../../controller/pick-kinds.ts";
import { HIT_PX, MESH_VERT_HIT_PX, PICK_SHARES } from "../../controller/feel.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { DOM_LABEL, SIMILAR_MENU, similarCall } from "../tools/select-extra.ts";
import { HIERARCHY_KEYS } from "../tools/hierarchy-items.ts";
import { sayAfterCommands, type Said } from "./command-say.ts";
import { imagesNotReady, type ImageReadier } from "./ready-images.ts";
import { assetLabel } from "./asset-name.ts";

/** 文档上用到的口（document 只由 app 壳装配，这里不 import 它；照 base.ts 的 ToolDoc 写成结构类型）。 */
export type InteractionDoc = ToolDoc & Parameters<typeof placementsOf>[0] & {
  runGesture(calls: readonly ApiCall[], opts: { readonly label: string }): unknown;
  lastComments(): readonly Said[];
  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
};
/** 小菜单里的一行（kernel.ts 放进 display.popup；run 留在交互内核里，照 id 找）。 */
export interface MenuRow { readonly id: string; readonly label: string; readonly icon?: string; readonly hint?: string; readonly disabled?: string; readonly sectionBefore?: string; run(): void }
export interface ActionDeps {
  readonly doc: InteractionDoc;
  readonly scene: Guid;
  readonly base: ToolBase;
  readonly wb: Workbench;
  readonly snap: ReturnType<typeof openSnapCache>;
  /** X 光开没开（拾取不判遮挡）：交互的组装递，和递给底座的是同一个口；这里不读视图那一格。 */
  readonly xray: () => boolean;
  /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。 */
  readonly softEdgesVisible?: (path: readonly string[]) => boolean;
  readonly registered: ReadonlySet<string>;
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  readonly vp: Viewport;
  /** 光标最后的位置（键盘起手、选连着的、小菜单弹在哪）；还没进过画布 = null。 */
  readonly cursorAt: () => PointerSample | null;
  /** 手势里改了选项，照光标最后的位置补一帧。 */
  readonly refresh: () => void;
  /** 提示行说一句。 */
  readonly say: (text: string) => void;
  /** 提示行说一句「做不了」：和 say 一样进提示行，界面另外显示成警告的样子（display.refused；2026-12-06）。 */
  readonly refuse: (text: string) => void;
  /** 拿起一把工具（常驻）。 */
  readonly pickTool: (id: string) => void;
  /** 弹一个小菜单。 */
  readonly menu: (rows: readonly MenuRow[]) => void;
  /** 要用的画先解开（./ready-images.ts；交互内核开的那一个）。 */
  readonly images: Pick<ImageReadier, "wait" | "whyFailed">;
  /** 开一扇弹窗（绘制工单第 20 刀）：照这一份先填参数；afterDone = 确定并且落定了一步之后叫。开不了 = 那一头自己在提示行说为什么。 */
  readonly openDialog: (edit: LastStepEdit, afterDone?: () => void) => void;
  /** 做之前问一句 yes / no（绘制工单第 66 刀）：答应了 = 叫 run。 */
  readonly ask: (q: YesNoQuestion, run: () => void) => void;
  /** 藏起 / 叫回所有窗：现在藏着没有、改成藏着或露着。 */
  readonly chromeHidden: () => boolean;
  readonly setChrome: (hidden: boolean) => void;
  /** 一步落定了、那一步交了马后炮：交给马后炮模块（交互内核拿着；UX 表第 43 件）。 */
  readonly offerLastStep: (step: number | null, edit: LastStepEdit) => void;
  /** 再做一次上一步（UX 表第 68 件；Shift+R）：交给马后炮模块，交回要说的一句。layer = 现在在哪一层的那样东西。 */
  readonly repeatLast: (layer: Guid) => string;
  /** F9：要界面打开马后炮条上第一格的输入框（Blender F9）。没有马后炮 = false。 */
  readonly typeIntoLastStep: () => boolean;
}

type Sel = NonNullable<ReturnType<typeof selectionView>>;
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** 新程序还没做的：说一句。使用手册的快捷键表照它不列这几条（src/app/help-sheet.ts）。 */
export const NOT_YET: ReadonlySet<string> = new Set(["search.space", "edit.cut", "edit.copy"]);   // edit.paste 2026-12-28 拿掉：交互内核先接走（贴图片）   // view.xray 2026-12-10 接上了（画风工单第 3 刀：交互内核的视图设置先接走）
const WHOLE_LABEL = { all: uiText("全选", "Select all"), none: uiText("全不选", "Deselect all"), invert: uiText("反选", "Invert") } as const;
/** 右上角视图方块的六个轴球：点哪个球切到哪个视图；已经在那个视图 = 翻到对面。 */
const AXIS_VIEW = { "+x": ["right", "left"], "-x": ["left", "right"], "+y": ["back", "front"], "-y": ["front", "back"], "+z": ["top", "bottom"], "-z": ["bottom", "top"] } as const;

export interface Actions {
  /** 做一个动作。label = 这个动作叫什么（「还没做」那一句用）。交回 false = 这里不接（键交给底座：锁轴、打数、回车、Esc）。
   *  entry = 起手那一下的设备（键表认出的 = 键盘；右键弹出里点的 = 打开它的那一下的设备）：进快捷工具（modal:…）时照它定范式（UX 表第 41 件）。 */
  run(action: string, label: string, entry: EntryDevice): boolean;
  /** 跑一串调用 = 一步（右键弹出的项用）。 */
  /** edit = 这一步的马后炮（右键菜单、M 菜单里的项交的）：真落定了一步才问它、交给马后炮模块。 */
  /** said.done = 做成了说的那一句（不给 = 照命令说的话拼）。 */
  step(calls: readonly ApiCall[], label: string, edit?: () => LastStepEdit | null, said?: { readonly done?: string }): boolean;
  /** 点了一项即时命令（右键里的、小页上的、键叫出来的小菜单里的）：声明了「跑之前先填参数」（dialog）= 开弹窗；不然算它的调用、落定成一步（带马后炮）、叫 afterDone。 */
  item(it: ImmediateItem): void;
  /** 现在有没有选中的（点、边、面，或者物体）：键表的上下文要问。 */
  anySelected(): boolean;
  /** 工具选项露不露要看的上下文里，文档那一侧的几格（声明里的 when；绘制工单第 19 刀）：这一层选区的样子（点 / 边 / 面 / 空）、
   *  这一层的 image_mapping 里有没有带 image 的项。工作台那一格交互内核自己有。 */
  optionContext(): Omit<OptionContext, "mode">;
  /** 现在在的这一层摆的定义；编辑器场景读不出来 = null（大纲窗的图层页、UV 的读数读它的 image_mapping；绘制工单第 22 刀）。 */
  layerAsset(): Guid | null;
}

/** 一项即时命令里这个文件读的几样（SelectionWindowItem、ToolPageItem 都是）。 */
export interface ImmediateItem { readonly id: string; readonly label: string; readonly stepLabel?: string; images?(): readonly Guid[]; calls?(): readonly ApiCall[]; lastStepEdit?(): LastStepEdit | null; dialog?(): LastStepEdit | null; afterDone?(): void }
export function openActions(d: ActionDeps): Actions {
  const { doc, scene, base, wb, snap } = d;
  // 进门处查一次场景（「现在在哪一层」第二刀，2026-12-14）：run 开头场景读不出来 = 除了撤销、重做什么都不做，提示行说底座那一句（NO_SCENE）。
  //   过了门：sceneNow、layerNow、selNow 都有值；现在这一层走不通 = 抛（读法只有 active-path.ts 一处，它保证走得通）。
  const sceneReadable = (): boolean => readEditorScene(doc.reader, scene) !== null;
  const sceneNow = () => { const sc = readEditorScene(doc.reader, scene); if (!sc) throw new Error("actions: the editor scene cannot be read (run checks it at the door)"); return sc; };
  /** 现在在哪一层：只问 active-path.ts 的那一处读法（视图里存着的那一格上走得通的最长一段）。 */
  const layerPath = (): readonly string[] => activePath(doc.reader, wb, scene);
  const layerNow = (): Guid => { const ap = layerPath(), g = assetAtPath(doc.reader, sceneNow().root, ap); if (g === null) throw new Error(`actions: the layer path [${ap.join(", ")}] does not lead anywhere (someone read the active path around active-path.ts)`); return g; };
  /** 这一层的选区（过了门一定读得出）。 */
  const selNow = (): Sel => { const s = selectionView(doc.reader, scene, layerPath()); if (!s) throw new Error("actions: the editor scene cannot be read (run checks it at the door)"); return s; };
  const world = () => snap.world(sceneNow().root, layerPath());
  /** 这一层（路径 = active_path）锁着没有（不能改）。 */
  const lockedAt = (path: readonly string[]): boolean => { const w = world(), k = w.find(path); return k >= 0 && w.locked(k); };
  /** 要用的画里有还没解开的 = 说一句、解开之后叫 run，交回 true；都不用等 = false。等的时候文档走了一步、换了一层、起了手势 = 不跑（run 照的是按下那一刻的选区），说一句。 */
  const imagesFirst = (images: readonly Guid[], label: string, run: () => void): boolean => {
    const top = doc.topHistoryStep(), at = layerPath();
    if (!d.images.wait(images, () => {
      if (base.state.gesture || doc.topHistoryStep() !== top || !sceneReadable() || !same(layerPath(), at)) { d.refuse(uiText(`${label}：没做，等画解开的时候又做了别的，再做一次就行`, `${label}: something else changed while the painting was loading. Try again`)); return; }
      run();
    })) return false;
    d.say(uiText(`${label}：正在解开要用的画…`, `${label}: loading the painting…`));
    return true;
  };
  /** 一步：跑、照命令说的话说一句。被拒 = 什么都不变、说 refused。 */
  /** 交回跑没跑（被拒 = false；命令自己说做不了的那一句不算被拒，叫的人照文档现在的样子再看）。 */
  const step = (calls: readonly ApiCall[], label: string, o: { readonly done?: string; readonly unchanged?: string; readonly refused?: string; /** 命令要先问人、人答应了，或者等画解开了再跑，真做了之后叫（这时 step 已经交回 false 了）。 */ readonly afterAsked?: () => void } = {}, edit?: () => LastStepEdit | null): boolean => {
    const before = doc.topHistoryStep();
    try { if (calls.length) doc.runGesture(calls, { label }); }
    catch (err) { d.refuse(o.refused ?? `${label}：做不成`); console.warn(`${label} refused:`, err); return false; }
    const after = doc.topHistoryStep(), comments = calls.length ? doc.lastComments() : [];
    // 命令说有画还没解开、没做 = 解开之后同一串再跑一次；解不开 = 说是哪一张、为什么（2026-12-30）
    const folded = after === before ? imagesNotReady(comments) : [];
    if (folded.length) {
      if (imagesFirst(folded.map((x) => x.image), label, () => { if (step(calls, label, o, edit)) o.afterAsked?.(); })) return false;
      const bad = folded.find((x) => d.images.whyFailed(x.image) !== null);
      if (bad) { const of = doc.reader.has(bad.asset) ? assetLabel(doc.reader, bad.asset) : "", why = d.images.whyFailed(bad.image); d.refuse(uiText(`${label}：没做，「${of}」的画解不开（${why}）`, `${label}: the painting of “${of}” cannot be loaded (${why})`)); return false; }
    }
    // 命令说太大了、要做得明说 = 问一句；答应了带着「照做」重来（consent-question.ts）
    const q = after === before ? consentQuestion(label, comments) : null;
    if (q) { d.ask(q, () => { if (step(consented(calls), label, o, edit && (() => { const e = edit(); return e && consentedEdit(e); }))) o.afterAsked?.(); }); return false; }
    if (edit) { const e = edit(); if (e) d.offerLastStep(after !== before ? after : null, e); }   // 没多一步也出（按距离合并一个都没并上 = 正好要调大距离）：第一次改值接一步新的
    const text = sayAfterCommands(label, comments, { ran: calls.length > 0, ...(o.done !== undefined ? { done: o.done } : {}), ...(o.unchanged !== undefined ? { unchanged: o.unchanged } : {}) });
    // 命令自己说了做不了（文档没多一步、命令交了原因）= 做不了的样子（2026-12-06）
    (after === before && comments.length > 0 ? d.refuse : d.say)(text);
    return true;
  };
  const rowsOf = (s: Sel) => ({ points: s.point, edges: s.edge, faces: s.face });
  const hasRows = (s: Sel) => s.point.length + s.edge.length + s.face.length > 0;
  /** 选着的、这一层的直接部件（怎么读归「选」；部件引擎工单第 5 刀）。 */
  const directParts = (s: Sel): string[] => [...(selectionAt(doc.reader, scene, s.layerPath)?.parts ?? [])];

  // ---------- 撤销 / 重做 ----------
  // 文档的 undo() / redo() 只交成没成，不交那一步叫什么，所以这里说不出名字。
  function undoRedo(redo: boolean): void {
    if (base.state.gesture) return;
    d.say(redo ? (doc.redo() ? uiText("重做了一步", "Redone") : uiText("没有可重做的", "Nothing to redo")) : doc.undo() ? uiText("撤销了一步", "Undone") : uiText("没有可撤销的", "Nothing to undo"));
  }

  // ---------- 扩选 / 缩选（一步命令，照 Blender）、全选 / 全不选 / 反选（范围 = 这一层） ----------
  function selectStep(more: boolean): void {
    if (base.state.gesture) return;
    const layer = layerNow(), label = more ? uiText("扩选", "Grow selection") : uiText("缩选", "Shrink selection");
    // 命令认不出这一层的几何 = 抛（不按表名猜：模块的边）
    step([{ name: more ? "mesh.select_more" : "mesh.select_less", args: { asset: layer } }], label, { done: more ? "扩选了一圈" : "缩选了一圈", unchanged: more ? "扩选：没有能再扩的" : "缩选：没有能再缩的", refused: "扩选 / 缩选：这一层不是自由建模的网格" });
  }
  function selectWhole(op: "all" | "none" | "invert"): void {
    if (base.state.gesture) return;
    const sc = sceneNow();
    // 选不选得中照摆放表：画着并且能选（藏着的不在拾取的世界里，点不中，这里也不选）。按一下才过一遍整个场景。
    const pl = placementsOf(doc, sc.root), sp = pl.scene(), ok = new Set<string>();
    sp.rows.forEach((id, k) => { if ((sp.mask[k] & (DRAWN | SELECTABLE)) === (DRAWN | SELECTABLE)) ok.add(pl.table.path(id).join("/")); });
    step(wholeLayerCalls(doc.reader, scene, layerPath(), op, (path) => ok.has(path.join("/"))), WHOLE_LABEL[op]);
  }

  // ---------- 软选择：O = 开关、[ ] = 半径乘 / 除 1.1（Blender 滚轮调半径的倍数）。值 = 移动 / 旋转 / 缩放共用的那一行 ----------
  function softKey(action: string): void {
    const G = optionGroup("move", "proportional")!, on = wb.config.get(G, storedKey(G, "proportional")), R = Number(wb.config.get(G, storedKey(G, "proportionalSize")));
    const ok = action === "soft.toggle" ? wb.config.set(G, storedKey(G, "proportional"), !on)
      : wb.config.set(G, storedKey(G, "proportionalSize"), action === "soft.bigger" ? Math.max(R * 1.1, R + 0.001) : Math.min(R / 1.1, R - 0.001));
    if (!ok) return;
    const now = { proportional: wb.config.get(G, storedKey(G, "proportional")), proportionalSize: wb.config.get(G, storedKey(G, "proportionalSize")) };
    if (action !== "soft.toggle") d.refresh();   // 手势里：照最后的位置补一帧，新半径马上看得到
    d.say(action === "soft.toggle" ? (now.proportional ? "软选择 开" : "软选择 关") : `软选择半径 ${now.proportionalSize} m`);
  }

  // ---------- 删除（Delete / Backspace）、X 的小菜单 ----------
  function remove(kind: "delete" | "dissolve"): void {
    const s = selNow(), layer = layerNow();
    const parts = kind === "delete" ? directParts(s) : [];
    if (!hasRows(s) && !parts.length) { d.say(kind === "delete" ? uiText("删除：没有选中的", "Nothing selected to delete") : "溶解：没有选中的点、边、面"); return; }
    if (lockedAt(s.layerPath)) { d.say(uiText("这一层锁着，不能改", "This level is locked")); return; }
    // 删除 = 对 Selection 的指令：一条 selection.delete，图元和部件各归谁由 selection-broadcasting 分（部件引擎工单第 5 刀）。溶解只有 mesh 有，直接叫 mesh 的命令。
    const calls: ApiCall[] = kind === "delete" ? [{ name: "selection.delete", args: { scene, active_path: [...s.layerPath] } }] : [{ name: "mesh.dissolve", args: { asset: layer, ...rowsOf(s) } }];
    step(calls, kind === "delete" ? uiText("删除", "Delete") : uiText("溶解", "Dissolve"), { done: kind === "delete" ? uiText("删除了选中的", "Selection deleted") : "溶解了选中的" });
  }
  function deleteMenu(): void {
    const s = selNow();
    if (!hasRows(s) && !directParts(s).length) { d.say(uiText("删除：没有选中的", "Nothing selected to delete")); return; }
    d.menu([
      { id: "delete", label: uiText("删除", "Delete"), ...(keyTextOf("delete") ? { hint: keyTextOf("delete")! } : {}), run: () => remove("delete") },
      { id: "dissolve", label: uiText("溶解", "Dissolve"), hint: "只对点、边、面", ...(hasRows(s) ? {} : { disabled: uiText("没有选中的点、边、面", "Select vertices, edges or faces first") }), run: () => remove("dissolve") },
    ]);
  }

  // ---------- 造面（F） ----------
  function makeFace(): void {
    const s = selNow(), layer = layerNow();
    if (!hasRows(s)) { d.say("造面：先选几个点、边"); return; }
    if (lockedAt(s.layerPath)) { d.say(uiText("这一层锁着，不能改", "This level is locked")); return; }
    // 做不成时造面的算法自己带了人话原因（make-face.ts 的 why）：照实说那一句，不只报代号（UX 表第 40 件查 F「时灵时不灵」：
    //   常见的选法都做得成，做不成的那几种以前提示行只显示「造面（facesGiven）」这样的代号，看上去像按了没反应）。
    const calls: readonly ApiCall[] = [{ name: "mesh.make_edge_face", args: { asset: layer, ...rowsOf(s) } }];
    try { doc.runGesture(calls, { label: uiText("造面", "Make face") }); }
    catch (err) { d.say("造面：做不成"); console.warn("造面 refused:", err); return; }
    const said = doc.lastComments(), why = said.map((c) => (c as { why?: unknown }).why).filter((w): w is string => typeof w === "string");
    d.say(why.length ? `造面：没做，${why.join("；")}` : sayAfterCommands(uiText("造面", "Make face"), said, { done: "造了面" }));
  }

  // ---------- 选连着的一块（L / Shift+L） ----------
  function linked(off: boolean): void {
    const at = d.cursorAt(), layer = layerNow();
    if (!at) { d.say("选连着的：先把光标放到画布上"); return; }
    const w = world(), kinds = pickKindsOf(toolRow(base.state.tool, wb.config.get));
    const hit = pickAt(w, snap.index(w, at.pf, at.vp), at.pf, at.vp, at.x, at.y, { tolerance: HIT_PX, pointTolerance: MESH_VERT_HIT_PX, shares: PICK_SHARES.point, xray: d.xray(), softEdgesVisible: d.softEdgesVisible, ...(kinds ? { kinds } : {}) });   // X 光开着 = 不判遮挡（同底座的点选）
    if (!hit || hit.selectLocked || hit.asset !== layer || !same(hit.path, layerPath())) { d.say("选连着的：光标下没有这一层的点、边、面"); return; }
    const label = off ? "拿掉连着的" : "选连着的";
    step([{ name: "mesh.select_linked", args: { asset: layer, [hit.domain]: hit.row, ...(off ? { deselect: true } : {}) } }], label, { done: off ? "拿掉了连着的一块" : "选上了连着的一块", refused: `${label}：这一层不是自由建模的网格` });
  }

  // ---------- 选相似（Shift+G：弹菜单，按选区里有的几种图元分节）、非流形、镜像 ----------
  /** 一条选择命令 = 一步；没变说一句。 */
  function selectOp(calls: readonly ApiCall[], label: string): void {
    step(calls, label, { refused: `${label}：这一层不是自由建模的网格` });
  }
  function similarMenu(): void {
    const s = selNow(), layer = layerNow();
    if (!hasRows(s)) { d.say("选相似：先选几个点、边或面"); return; }
    const doms = (["point", "edge", "face"] as const).filter((k) => s[k].length > 0);
    d.menu(doms.flatMap((k) => SIMILAR_MENU[k].map((m, i): MenuRow => ({ id: m.type, label: m.label, ...(i === 0 && doms.length > 1 ? { sectionBefore: `相似的${DOM_LABEL[k]}` } : {}), run: () => selectOp([similarCall(layer, m.type)], "选相似") }))));
  }

  // ---------- 添加（Shift+A，照 Blender；user 2026-12-02） ----------
  /** 在光标处弹形状菜单；选了 = 写创建工具那一行的「形状」（模式工具的变体和快捷工具的变体读同一行），进一次创建的快捷工具（④：下一下按下才放，按之前悬停有预演）。
   *  进的位置 = 按 Shift+A 那一刻光标的位置（点菜单时光标在菜单上）。 */
  function createMenu(): void {
    const at = d.cursorAt();
    if (!at || !d.registered.has("create")) { d.say("添加：现在用不了"); return; }
    const G = optionGroup("create", "kind")!, now = wb.config.get(G, "kind");
    d.menu(TOOL_OPTIONS.create.kind.values.map((v, i): MenuRow => ({ id: v.id, label: v.label, ...(i === 0 ? { sectionBefore: uiText("添加", "Add") } : {}), ...(v.id === now ? { hint: "上次用的" } : {}),
      run: () => { wb.config.set(G, "kind", v.id); base.enterShortcutTool("create", at, undefined, "keyboard"); } })));
  }

  /** 这一项声明了「跑之前先填参数」、这一次也要填 = 开弹窗、交回 true。 */
  function fillFirst(it: ImmediateItem): boolean {
    if (!it.dialog) return false;
    let e: LastStepEdit | null;
    try { e = it.dialog(); } catch (err) { d.say(`${it.label}：做不成`); console.warn(`${it.label} refused:`, err); return true; }
    if (!e) return false;
    d.openDialog(e, it.afterDone ? () => it.afterDone!() : undefined);
    return true;
  }
  function item(it: ImmediateItem): void {
    if (it.images && imagesFirst(it.images(), it.stepLabel ?? it.label, () => item(it))) return;
    if (fillFirst(it)) return;
    let calls: readonly ApiCall[];
    try { calls = it.calls ? it.calls() : []; } catch (err) { d.say(`${it.stepLabel ?? it.label}：做不成`); console.warn(`item ${it.id} refused:`, err); return; }
    if (step(calls, it.stepLabel ?? it.label, it.afterDone ? { afterAsked: () => it.afterDone!() } : {}, it.lastStepEdit ? () => it.lastStepEdit!() : undefined)) it.afterDone?.();
  }

  // ---------- 归引擎的键：M 合并（弹小菜单）、J 连线（直接做）；项由引擎交（底座 keyItems → 自由建模 freeformKeyItems），和右键菜单里的是同一份 ----------
  function engineKey(action: string): void {
    const at = d.cursorAt(), s = selNow(), name = action === "merge.menu" ? uiText("合并", "Merge") : uiText("连线", "Connect");
    if (!at) { d.say(`${name}：先把光标放到画布上`); return; }
    const items = base.keyItems(at, action);
    if (!items) { d.say(`${name}：这一层不是自由建模的网格`); return; }
    if (!hasRows(s)) { d.say(`${name}：先选几个点`); return; }
    if (lockedAt(s.layerPath)) { d.say(uiText("这一层锁着，不能改", "This level is locked")); return; }
    const go = (it: (typeof items)[number]) => (): void => item(it);
    if (action === "merge.menu") { d.menu(items.map((it, i): MenuRow => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(i === 0 ? { sectionBefore: name } : {}), run: go(it) }))); return; }
    const it = items[0];
    if (it.disabled) { d.say(`${name}：没做，选着的点里没有两个在同一张面上、又还没连着`); return; }
    go(it)();
  }

  // ---------- 层次编辑的键：G / Ctrl+G 做成组件、Ctrl+Shift+G 炸开、Ctrl+J 合并进这个（2026-12-06）；项和右键「层次编辑」那一栏是同一份（hierarchy-items.ts） ----------
  function hierarchyKey(action: string): void {
    const items = base.keyItems(d.cursorAt(), action), it = items?.[0];
    if (!it) { d.refuse(`${(HIERARCHY_KEYS as Record<string, string>)[action] ?? action}：现在用不了`); return; }   // 手势里
    if (it.disabled) { d.refuse(it.hint ?? `${it.label}：没做`); return; }
    if (lockedAt(layerPath())) { d.refuse(`${it.label}：没做，这一层锁着，不能改`); return; }
    if (it.images && imagesFirst(it.images(), it.label, () => hierarchyKey(action))) return;
    if (fillFirst(it)) return;
    let calls: readonly ApiCall[];
    try { calls = it.calls ? it.calls() : []; } catch (err) { d.refuse(`${it.label}：做不成`); console.warn(`${it.label} refused:`, err); return; }
    if (!calls.length) { d.refuse(`${it.label}：没做，选着的东西读不懂`); return; }
    if (step(calls, it.label, it.afterDone ? { afterAsked: () => it.afterDone!() } : {}, it.lastStepEdit ? () => it.lastStepEdit!() : undefined)) it.afterDone?.();
  }

  // ---------- 拾取范围（1 / 2 / 3，Shift 加减） ----------
  function pick(kind: PickKind, how: "solo" | "toggle"): void {
    const G = optionGroup("select", "pickVerts")!, cur = { verts: wb.config.get(G, storedKey(G, "pickVerts")) === true, edges: wb.config.get(G, storedKey(G, "pickEdges")) === true, faces: wb.config.get(G, storedKey(G, "pickFaces")) === true };
    const next = pickAfter(cur, kind, how);
    for (const [k, v] of [["pickVerts", next.verts], ["pickEdges", next.edges], ["pickFaces", next.faces]] as const) wb.config.set(G, storedKey(G, k), v);
    d.say(pickSay(next));
  }

  // ---------- 藏（H）/ 藏起没选中的（Shift+H）/ 全部显示（Alt+H）：这一层的直接部件 ----------
  function hide(which: "selected" | "others" | "showAll"): void {
    const s = selNow(), layer = layerNow();
    const ps = partsOf(doc.reader, layer), all = ps === "unreadable" ? [] : ps, sel = new Set(directParts(s));
    const hiddenNow = (g: string, ref: Guid) => hiddenOf(effectiveProperty(doc.reader, layer, g, ref, HIDDEN));   // 物体的眼睛 = property hidden（自己一格，不和别的开关住在一起）
    const chosen = which === "showAll" ? all.filter((p) => hiddenNow(p.guid, p.asset.ref)) : which === "selected" ? all.filter((p) => sel.has(p.guid)) : all.filter((p) => !sel.has(p.guid) && !hiddenNow(p.guid, p.asset.ref));
    if (!chosen.length) {
      d.say(which === "showAll" ? "没有藏着的物体" : which === "selected" && hasRows(s) ? "点、边、面还不能藏（网格还没有藏起来的功能）；藏的是物体" : which === "selected" ? "藏：没有选中的物体" : "没有别的物体可藏");
      return;
    }
    const guids = chosen.map((p) => p.guid);
    // 藏起选中的 = 对 Selection 的指令（selection.hide）；藏起没选中的、全部显示对的不是选着的东西，留在这里直接叫部件清单的命令。
    const calls: ApiCall[] = which === "selected" ? [{ name: "selection.hide", args: { scene, active_path: [...s.layerPath] } }]
      : [...partFlagCalls(doc.reader, scene, s.layerPath, layer, guids, HIDDEN, which !== "showAll")];
    const label = which === "showAll" ? uiText("全部显示", "Show all") : which === "selected" ? "藏起选中的" : "藏起没选中的";
    step(calls, label, { done: `${label}：${guids.length} 个物体` });
  }

  // ---------- 视角：缩放到全部（Shift+Z）/ 缩放到选区（.） ----------
  /** 缩放：selection = 选区；layer = 现在这一层里的全部（这一层自己和它下面的；根上 = 整个场景）；scene = 整个场景，不管在哪一层。 */
  function zoom(to: "selection" | "layer" | "scene"): void {
    const toSelection = to === "selection";
    const w = world(), s = selNow(), pts: { x: number; y: number; z: number }[] = [];
    const push = (k: number, i: number) => { const M = w.matrix(k), P = w.shape(k).points.position, x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; pts.push({ x: M[0] * x + M[1] * y + M[2] * z + M[3], y: M[4] * x + M[5] * y + M[6] * z + M[7], z: M[8] * x + M[9] * y + M[10] * z + M[11] }); };
    // 缩放到全部 = 现在这一层里的全部（这一层自己和它下面的；根上 = 整个场景）。user 2026-12-11：「zoom to fit应该是当前层级」
    if (!toSelection) { const L = to === "scene" ? [] : layerPath(); for (let k = 0; k < w.count; k++) { const pk = w.path(k); if (pk.length >= L.length && L.every((x, i) => x === pk[i])) for (let i = 0; i < w.shape(k).points.count; i++) push(k, i); } }
    else {
      const k = w.find(s.layerPath);
      if (k >= 0) {
        const sh = w.shape(k), P = new Set(s.point), E = new Set(s.edge), F = new Set(s.face), use = new Set<number>();
        for (let i = 0; i < sh.points.count; i++) if (P.has(sh.points.row[i])) use.add(i);
        for (let e = 0; e < sh.segments.row.length; e++) if (E.has(sh.segments.row[e])) { use.add(sh.segments.ends[2 * e]); use.add(sh.segments.ends[2 * e + 1]); }
        for (let f = 0; f < sh.faces.row.length; f++) if (F.has(sh.faces.row[f])) for (let j = sh.faces.loopStart[f]; j < sh.faces.loopStart[f + 1]; j++) use.add(sh.faces.loop[j]);
        for (const i of use) push(k, i);
      }
      for (const part of s.parts) for (let j = 0; j < w.count; j++) { const pj = w.path(j); if (pj.length >= part.length && part.every((x, i) => x === pj[i])) for (let i = 0; i < w.shape(j).points.count; i++) push(j, i); }
    }
    if (!pts.length) { d.say(toSelection ? "缩放到选区：没有选中的" : to === "layer" && layerPath().length ? "缩放到全部：这一层里没有东西" : "缩放到全部：场景里没有东西"); return; }
    d.camAct((c) => c.fitPoints(pts, d.vp));
    d.say(toSelection ? uiText("缩放到选区", "Frame selection") : to === "scene" ? uiText("缩放到整个场景", "Frame scene") : uiText("缩放到全部", "Frame all"));
  }
  /** 有选中的东西没有（这一层的点、边、面，或者选着的部件）。 */
  const anySelected = (): boolean => { if (!sceneReadable()) return false; const v = selNow(); return hasRows(v) || v.parts.length > 0; };   // 只算这一层的（2026-12-07：别的层留着的选区不看）

  return {
    step: (calls, label, edit, said) => step(calls, label, said ?? {}, edit),
    item,
    run(action, label, entry) {
      const a = action, gesture = base.state.gesture !== null;
      if (a === "undo" || a === "redo") { undoRedo(a === "redo"); return true; }
      if (!sceneReadable()) { d.say(NO_SCENE); return true; }   // 进门处查一次场景（撤销、重做照做：文档可能撤回读得出的样子）
      if (a === "select.more" || a === "select.less") { selectStep(a === "select.more"); return true; }
      if (a === "select.all" || a === "select.none" || a === "select.invert") { selectWhole(a === "select.all" ? "all" : a === "select.none" ? "none" : "invert"); return true; }
      if (a === "soft.toggle" || a === "soft.smaller" || a === "soft.bigger") { softKey(a); return true; }
      // 进一把快捷工具：键表那一行 modal:<工具类型>[:<起法>]（G 移动、E 挤出、K 刀、Ctrl+R 环切……）。模式工具不动（UX 表第 1 件）；
      //   马上起手还是等下一下按下，照那个工具类型的快捷工具的变体明写的种类（UX 表第 40 件，base.ts 文件头「模式工具和快捷工具」）。
      const modal = /^modal:([a-zA-Z_]+)(?::(.+))?$/.exec(a);
      if (modal) {
        const at = d.cursorAt();
        if (d.registered.has(modal[1]) && at && !gesture) { base.enterShortcutTool(modal[1], at, modal[2], entry); return true; }   // 快捷键 = 键盘；右键 / 长按弹出里点的 = 打开它的那一下的设备（UX 表第 41 件）
      }
      const tool = /^tool\.key:[^:]+:(.+)$/.exec(a);
      if (tool) { if (gesture) return false; d.pickTool(tool[1]); return true; }
      const pk = /^pick\.(solo|toggle):(verts|edges|faces)$/.exec(a);
      if (pk) { pick(pk[2] as PickKind, pk[1] as "solo" | "toggle"); return true; }
      if (a === "move.slideToggle") {   // 手势里按 G（Blender G G）= 这一下沿边滑：空心，只管这一下，手势完了复原（底座 setOption 判；UX 表第 3 件）
        const G = optionGroup("move", "slide")!, on = (base.state.once?.options.slide ?? wb.config.get(G, "slide")) === true;
        if (!base.setOption(G, "slide", !on)) wb.config.set(G, "slide", !on);
        d.say(on ? "这一下不沿边滑" : uiText("这一下沿边滑", "Slide along edge"));
        return true;
      }
      // 右上角的视图方块（UX 表第 34 件：从界面零件搬来，手势里照旧能点）：点轴球 = 切视图，已经在那个视图 = 翻到对面；空处双击 = 透视 / 平行
      const axis = /^view\.axis:([+-][xyz])$/.exec(a);
      if (axis) {
        const [view, opposite] = AXIS_VIEW[axis[1] as keyof typeof AXIS_VIEW];
        d.camAct((c) => { const before = `${c.yaw.toFixed(3)}|${c.pitch.toFixed(3)}`; c.setView(view); if (`${c.yaw.toFixed(3)}|${c.pitch.toFixed(3)}` === before) c.setView(opposite); });
        return true;
      }
      if (a === "view.toggleProjection") { d.camAct((c) => { c.projection = c.projection === "persp" ? "ortho" : "persp"; }); return true; }
      if (gesture) return false;   // 下面的都是动作外的
      switch (a) {
        case "repeat.last": d.say(d.repeatLast(layerNow())); return true;   // Blender Shift+R = Repeat Last
        case "lastStep.retype": base.retypeLast(); return true;   // 反引号 = 给上一步打数（UX 表第 103 件）：底座把刚落定的那一下手势重新打开
        case "lastStep.type": if (!d.typeIntoLastStep()) d.say("没有刚做完的一步可改"); return true;   // F9 = 打开马后炮第一格的输入框（和给上一步打数是两回事，user 12-07）
        case "axis.edit": base.axisEdit(); return true;   // 改轴（UX 表第 76 件；Ctrl + .、仪表盘上的改轴钮）：进 / 出等着改轴的那一下
        case "delete": remove("delete"); return true;
        case "delete.menu": deleteMenu(); return true;
        case "dissolve": remove("dissolve"); return true;   // 右键菜单「溶解」（UX 表第 42 件；键盘上在 X 的小菜单里）
        case "layer.enterActive": {   // 右键点在孩子上「进到这个部件里」（UX 表第 42 件）：进 Active Selection 那个部件（弹菜单之前已经设成点中的那一个）；另一个入口 = 双击部件（user 12-07 改回），写视图，不是命令、不占撤销步
          const lp = layerPath(), a = sceneNow().active;
          if (!a || a.length !== lp.length + 1 || !same(a.slice(0, lp.length), lp)) { d.say("进到部件里：这一层没有 Active 的部件"); return true; }
          wb.view.set(ACTIVE_PATH, [...a], scene); d.say(uiText("进到这个部件里", "Enter component")); return true;
        }
        case "layer.up": {   // 右键空处「退一层」（UX 表第 42 件）= 写视图，不是命令、不占撤销步（同 Esc）
          const lp = layerPath();
          if (!lp.length) { d.say(uiText("已经在最外面一层", "Already at root")); return true; }
          wb.view.set(ACTIVE_PATH, lp.slice(0, -1), scene); d.say(uiText("退了一层", "Moved up")); return true;
        }
        case "mesh.makeFace": makeFace(); return true;
        case "select.linked": linked(false); return true;
        case "select.linked:remove": linked(true); return true;
        case "select.similar": similarMenu(); return true;
        case "create.menu": createMenu(); return true;
        case "merge.menu": case "mesh.connect": engineKey(a); return true;   // M、J（2026-12-02）
        case "component.make": case "component.explode": case "component.mergeInto": case "component.separate": hierarchyKey(a); return true;   // G / Ctrl+G、Ctrl+Shift+G、Ctrl+J（2026-12-06）
        case "select.nonManifold": selectOp([{ name: "mesh.select_non_manifold", args: { asset: layerNow() } }], "选非流形"); return true;
        case "select.mirror": selectOp([{ name: "mesh.select_mirror", args: { asset: layerNow() } }], "镜像选"); return true;
        case "hide": hide("selected"); return true;
        case "hide.others": hide("others"); return true;
        case "show.all": hide("showAll"); return true;
        case "view.zoomExtents": zoom("layer"); return true;
        case "view.zoomScene": zoom("scene"); return true;   // 右上角取景框钮连点两下（user 2026-12-11：「双击才是全部」）
        case "view.zoomTo": zoom("selection"); return true;
        case "view.zoomTap": zoom(anySelected() ? "selection" : "layer"); return true;   // 右上角放大镜、取景框钮点一下：有选区缩放到选区，没有缩放到这一层
        case "grid.toggle": { const on = !wb.config.get(SNAP_GROUP, SNAP_LOCK); wb.config.set(SNAP_GROUP, SNAP_LOCK, on); d.say(on ? "吸附 开" : "吸附 关"); return true; }
        case "ui.hideWindows": { const hidden = !d.chromeHidden(); d.setChrome(hidden); d.say(hidden ? "藏起了所有窗（再按 \\ 叫回来）" : "叫回了所有窗"); return true; }
        case "cancel": {   // 「取消」音位（Esc）在键表里认成的动作：退一层（施工单第 15 刀前叫 escape）
          if (base.state.typing !== null) return false;   // 刚做完一步的数值小窗里有字 = 交给底座
          if (base.state.shortcutTool) return false;   // 进着快捷工具（还没按下）= 交给底座退出（UX 表第 40 件）
          if (base.state.axisEdit || base.state.customFrame) return false;   // 等着改轴、改过轴 = 交给底座（Esc 先丢这些，再退一层；UX 表第 76 件）
          const lp = layerPath();
          if (lp.length === 0) return false;
          wb.view.set(ACTIVE_PATH, lp.slice(0, -1), scene);   // 退一层 = 写视图，不是命令、不占撤销步（上岸表第 125 件）
          d.say(uiText("退了一层", "Moved up")); return true;
        }
      }
      if (NOT_YET.has(a)) { d.say(`「${label}」新程序里还没做`); return true; }
      return false;
    },
    anySelected,
    layerAsset: () => (sceneReadable() ? layerNow() : null),
    optionContext: () => {
      if (!sceneReadable()) return { selection: selectionShape(null), layerHasImage: false };
      const g = layerNow();
      return { selection: selectionShape(selNow()),
        layerHasImage: readImageMapping((doc.reader.find(g, []) as AssetDoc | undefined)?.[IMAGE_MAPPING]).some((r) => r.image !== null) };
    },
  };
}
