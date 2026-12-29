// src/user-space/tools/default-selection.ts —— 默认选择行为（UX 表第 38 件，2026-12-02；名字 user 11-30 定）：只有这一份。
// 由「选」那把工具的文件（select.ts，created 2026-11-26 by Claude Opus 5.5）改名、收窄而来；edited by Claude Fable 5.2 2026-12-02。
// 谁走到这里由底座照每把工具声明的「和选区的关系」判（base.ts pressGoesTo）；各把工具不 import 这个文件。
// 规矩（照 Blender，user 11-30 定；双击、三击照 SketchUp）：
//   点图元 = 换成它（选区方式是替换时，点中已经选着的也只选它；user 12-02 改）；Shift 点 = 加选、点中选着的换成 Active（不去掉；user 12-02）；Ctrl 点 = 最短路径（从 Active Selection 起）；
//   Alt 点 = 选一圈（Shift+Alt = 翻那一圈，Ctrl+Alt = 一环）；双击 = 点：点环，边：边环，面：面环（点、面的方向照光标最近的那条边）；三击 = 连着的一整块；点空白 = 全不选；拖 = 框选 / 套索（不分方向，Shift 加、Ctrl 减；area-select.ts）；
//   双击一个部件 = 进到它里面，双击空处 = 退一层（都是写视图，不是命令；user 12-07：「这是一个坏选择，取消，双击进入。选全部右键菜单」——12-02 的「双击部件 = 选当前层级下所有同一定义」作废，
//   那一样只在右键选择栏「选当前层级下所有同一定义」）。选区是看法：锁着也能写（STANDARD_UNSTAMPED）。
// 笔重按 = 按着 Shift（2026-12-11 下午做的试行，同晚拿掉；user：「这个好像不太灵，拿掉」）：笔要加选 = 按住工具栏上屏幕上的 Shift 钮（input-devices/on-screen-keys.ts），
//   这里收到的就是 mods.shift，和键鼠同一条路。为什么拿掉 = ai-docs/talks/20261211-pen-hard-press-multiselect-postmortem.md。
// 选成环：命令 mesh.select_loop（src/freeform/commands.ts）。这里只认得命令的名字、不 import 自由建模、不按点边面角读表（模块的边，守卫 test/workpiece-view-imports-guard.test.ts）：
//   点中的不是这一层自己的点 / 边 / 面 = 不做、说一句。替换时这一层直接选着的部件（view_layer.selected）也清掉，同普通点一下。
// 右键弹出里选择那一类的项也在这里：defaultSelectionContext（工具没写自己的右键 = 底座用它）；排成格子归中心表 context-menu.ts（2026-12-02 胶囊退役）。
import { uiText } from "../../controller/ui-language.ts";
import { areaCalls, activeCalls, clickCalls, sameAssetCalls } from "../../systems/select/index.ts";
import { pointedSample, type PickHit } from "../../systems/pick/index.ts";
import { activeSelectionOf } from "../../document-model/geometry-type/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { ContextFingerprint, ContextPopup, ContextTarget, ContextWhere, KeyHint, ToolCtx, ToolGesture, ToolKeys, PointerSample, SelectionWindowItem } from "./tool.ts";
import { DOM_LABEL, SIMILAR_MENU, similarCall } from "./select-extra.ts";
import { clickModeNow, multiClickModeNow } from "../../controller/stance.ts";
import { areaSelectGesture } from "./area-select.ts";
import { keyTextOf, mouseKeyText } from "../../controller/keymap.ts";   // 右键格子上给人看的键从键表查，不手抄（UX 表第 42 件）

/** 默认选择行为的提示表（UX 表第 6 件）：光标停在什么上面时按什么做什么（规矩照 defaultSelectionGesture / clickOrBox）。底座照工具和选区的关系拼进提示行。 */
const ON_ELEMENT = [{ keys: uiText("点", "Click"), does: uiText("只选它", "Select only") }, { keys: uiText("三击", "Triple click"), does: uiText("选连着的一整块", "Select connected") }, { keys: uiText("Shift 点", "Shift click"), does: uiText("加选 / 换 Active", "Add / Set active") }, { keys: uiText("Ctrl 点", "Ctrl click"), does: uiText("最短路径", "Shortest path") }, { keys: uiText("Alt 点", "Alt click"), does: uiText("选一圈", "Select loop") }, { keys: uiText("拖", "Drag"), does: uiText("框选", "Box select") }] as const;
/** 点那一格后面插上双击（双击按图元分：点 / 边 / 面各一样）。 */
const withDouble = (does: string, el: readonly KeyHint[] = ON_ELEMENT): KeyHint[] => [el[0], { keys: uiText("双击", "Double click"), does }, { keys: uiText("Shift / Ctrl 双击", "Shift / Ctrl double click"), does: uiText("加上 / 去掉", "Add / Remove") }, ...el.slice(1)];
const ON_NONE = [{ keys: uiText("点", "Click"), does: uiText("清掉选区", "Deselect") }, { keys: uiText("拖", "Drag"), does: uiText("框选", "Box select") }] as const;
const KEYS_INSIDE: ToolKeys = {
  point: withDouble(uiText("选一圈", "Select loop")), edge: [...withDouble(uiText("选一圈", "Select loop")), { keys: uiText("Ctrl Alt 点", "Ctrl Alt click"), does: uiText("选一环", "Select ring") }], face: withDouble(uiText("选面环", "Select face loop")),
  part: [{ keys: uiText("点", "Click"), does: uiText("选这个部件", "Select component") }, { keys: uiText("双击", "Double click"), does: uiText("进到里面", "Enter") }, { keys: uiText("拖", "Drag"), does: uiText("框选", "Box select") }],
  none: [...ON_NONE, { keys: uiText("双击", "Double click"), does: uiText("退一层", "Go up") }],
};
const KEYS_AT_ROOT: ToolKeys = { ...KEYS_INSIDE, none: ON_NONE };
/** 现在这一层的提示表。根这一层外面没有层，双击空处什么都不做（defaultSelectionGesture），所以不写「退一层」（2026-12-07：根带几何之后，人开局就站在这里）。 */
export const defaultSelectionKeys = (layerPath: readonly string[]): ToolKeys => (layerPath.length ? KEYS_INSIDE : KEYS_AT_ROOT);

/** 右键：先看点在哪（ContextWhere），再照 CONTEXT_BY_WHERE 那一行交选择那一类的项和选区的指纹。排成哪几栏归中心表（context-menu.ts；2026-12-02 胶囊退役）。 */
export function defaultSelectionContext(ctx: ToolCtx, at: PointerSample): ContextPopup | null {
  const h = ctx.pick(at), hit = h && !h.selectLocked ? h : null;
  const where: ContextWhere = !hit ? "empty" : alreadySelected(ctx, hit) ? "selection" : "unselected";
  return CONTEXT_BY_WHERE[where](ctx, at, hit);
}
/** 一下按下归默认选择行为：交回这一下的手势；这一下什么都不起（进一层 / 退一层已经写了视图、三击在部件上、没有能读的场景）= null。 */
export function defaultSelectionGesture(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const hit = ctx.pick(at), lp = ctx.layerPath;
  if (at.clicks >= 2 && at.motion === "tap") {
    if (hit && own(ctx, hit)) return multiClick(ctx, at, hit);   // 这一层自己的图元：双击 = 选环，三击 = 连着的一整块
    if (at.clicks > 2) return null;   // 部件上、空处只认双击（三击不再进一层、退一层）
    const part = hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path[lp.length] : null;
    // 双击部件 = 进到它里面 = 写视图（user 12-07 改回；选当前层级下所有同一定义只在右键）：不是命令、不起手势、不占撤销步
    if (part !== null) { ctx.setLayerPath([...lp, part]); ctx.hint(uiText("进到这个部件里", "Enter component")); return null; }
    // 双击空处 = 退一层 = 写视图（上岸表第 125 件）：不是命令、不起手势、不占撤销步
    if (!hit && lp.length) { ctx.setLayerPath(lp.slice(0, -1)); ctx.hint(uiText("退一层", "Go up")); }
    return null;
  }
  if (at.mods.alt) { const r = loopCalls(ctx, at, hit, at.mods.shift ? "toggle" : "replace", at.mods.ctrl); if (typeof r === "string") { ctx.hint(r); return null; } return { label: r.label, frame: () => r.calls }; }
  if (!hit) {
    return areaSelectGesture(ctx, at);   // 空处：点 = 清掉这一层的；拖 = 框选 / 套索 / 刷选（配置表「空处拖」）
  }
  return clickOrBox(ctx, at, hit);
}

/** 双击、三击这一层自己的图元（user 11-30「各种工具选择的时候恢复双击和三击的功能，双击是选择它和周围。三击是 L」；「周围」= SketchUp 那种，user 随后纠正）：
 *  双击：边 = 选环（同 Alt 点）；面 = 选面环（同 Alt 点面，方向照光标最近的那条边；user 2026-12-02「面双击的时候可以选面环吗」）；
 *  点 = 选点环（同 Alt 点点，方向照光标最近的那条边，Blender 点模式的 Loop Select；user 2026-12-11「点双击还是选环比较方便」，取代 11-30 的「它和相邻的点」mesh.select_around）；
 *  三击 = 连着的一整块（mesh.select_linked，同 L）。
 *  怎么合进选区（2026-12-02 理过，user「shift的时候双击的逻辑有点乱，理一下」；规矩在立场表 multiClickModeNow）：结果只看这一次，不管前面那一下单击做了什么——
 *  替换 = 只剩长大的那一块；Shift = 加上（不会去掉）；Ctrl = 去掉。以前 Shift 双击边是「翻那一圈」，紧跟着的第一下单击已经把那条边加上了，于是又被翻掉。锁了选择的 = 不做。 */
function multiClick(ctx: ToolCtx, at: PointerSample, hit: PickHit): ToolGesture | null {
  if (hit.selectLocked) { ctx.hint(uiText("锁定了选择，选不了", "Selection locked")); return null; }
  const how = multiClickModeNow(String(ctx.config.options.mode), at.mods), g = ctx.layer, linked = at.clicks >= 3;
  const verb = how === "add" ? uiText("加上", "Add") : how === "remove" ? uiText("去掉", "Remove") : uiText("选", "Select");
  if (!linked) {   // 双击边 = 边环（user 11-30「边双击选环」）、双击面 = 面环（user 12-02）、双击点 = 点环（user 12-11），同 Alt 点
    const r = loopCalls(ctx, at, hit, how, false);
    if (typeof r === "string") { ctx.hint(r); return null; }
    const label = r.label.replace(/^选/, verb);
    ctx.hint(label);
    return { label, frame: () => r.calls };
  }
  const first = how === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace") : [];   // 替换：先只剩它（mesh.select_linked 自己不清）
  const off = how === "remove", grow: ApiCall = { name: "mesh.select_linked", args: { asset: g, [hit.domain]: hit.row, ...(off ? { deselect: true } : {}) } };
  const label = `${verb}连着的一整块`;
  ctx.hint(label);
  return { label, frame: () => [...first, grow] };
}

/** 按在图元 / 部件上：点 = 点选（选区那一档照旧）；拖 = 框选 / 套索（user 11-30「选变换是框」：「选」里按在图元上拖也是框）。
 *  点中已经选着的：替换 = 只选它；加选 = 选区不变、成为 Active Selection；Shift 点 = 换 Active、不去掉（user 12-02 改，取代 11-30「选区不变」那条）。点和拖由输入抽象层分（at.motion；UX 表第 2 件）。胶囊同日先改双击、又改到右键（见 defaultSelectionContext）。 */
function clickOrBox(ctx: ToolCtx, at: PointerSample, hit: PickHit): ToolGesture | null {
  if (at.motion === "drag") return areaSelectGesture(ctx, at);
  const how = clickModeNow(String(ctx.config.options.mode), at.mods);   // 选区方式 × Shift / Ctrl（立场表；2026-12-02 四档）
  const plain = !at.mods.shift && !at.mods.ctrl && !at.mods.alt, was = alreadySelected(ctx, hit);
  // 点中已经选着的（2026-12-02 改，user「替换的时候单击应该是只选这个，shift单击才是换active」；照 Blender）：
  //   替换 + 单击 = 只选它（照常替换）；加选 + 单击 = 选区不变、它成为 Active Selection；
  //   Shift + 单击选着的 = 它成为 Active（本来就是 = 什么都不变）；没选的 Shift + 单击 = 加上、成为 Active（clickCalls toggle）。
  //   Shift 点不去掉（2026-12-02，user「是不是不支持去掉就永远没有这个问题了？因为点两下去掉本来就奇怪」）：连着点几下结果都一样，紧跟着被认成双击也不会和前一下打架；
  //   和 Blender 不同（Blender 的 Shift 点 Active 那一个 = 去掉）。去掉一个：减选方式点、Ctrl 拖、Ctrl 双击。
  const shiftOnly = at.mods.shift && !at.mods.ctrl && !at.mods.alt;
  const onSel = !hit.selectLocked && was && ((plain && how === "add") || shiftOnly);
  const path = at.mods.ctrl && !at.mods.shift && !at.mods.alt && own(ctx, hit) ? pathCalls(ctx, hit) : null;   // Ctrl+点 = 最短路径（Blender 的发起键）
  const toggle = (): readonly ApiCall[] => clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "toggle");
  const click = onSel ? activeCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit) : path ?? (how === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace")
    : how === "toggle" ? toggle() : how === "add" ? (was ? [] : toggle()) : (was ? toggle() : []));   // 加选：没选的才加；减选：选着的才去掉
  return { label: path ? uiText("最短路径", "Shortest path") : uiText("选", "Select"), frame: () => (click.length ? click : null) };
}
/** Ctrl+点 = 最短路径（mesh.select_shortest_path），照 Blender：从 Active Selection 连到点中的那一个（上岸表第 126 件，2026-12-02；起点不给，命令自己读）。
 *  没有 Active Selection、或者它和点中的不是同一种图元 = null：这一下当普通的点（Blender 的 edbm_shortest_path_pick_invoke 这时放过去给点选）。 */
function pathCalls(ctx: ToolCtx, hit: PickHit): readonly ApiCall[] | null {
  const act = activeSelectionOf(ctx.reader, ctx.layer);
  if (!act || act.domain !== hit.domain) return null;
  return [{ name: "mesh.select_shortest_path", args: { asset: ctx.layer, domain: hit.domain, to: hit.row } }];
}
/** 点中的是不是已经选着：这一层自己的图元 = 选中那一列有它；这一层的直接部件 = view_layer.selected 里有它。 */
function alreadySelected(ctx: ToolCtx, hit: PickHit): boolean {
  const sc = ctx.scene, lp = ctx.layerPath;
  if (own(ctx, hit)) return (hit.domain === "point" ? ctx.selection.point : hit.domain === "edge" ? ctx.selection.edge : ctx.selection.face).includes(hit.row);
  if (hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x)) { const part = hit.path.slice(0, lp.length + 1); return sc.selected.some((p) => p.length === part.length && p.every((x, i) => x === part[i])); }
  return false;
}
const own = (ctx: ToolCtx, hit: PickHit): boolean => hit.asset === ctx.layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
/** 右键按点在哪分（UX 表第 4 件；手势基座讨论第三节「倾向」，unselected 那一行 user 11-30 定「甲」，empty 选区不动是 AI 定的）：
 *  selection  = 点在选着的东西上：对选区；弹之前点中的那一个成为 Active Selection（同左键，UX 表第 42 件）；对点中的那一个的几项拿它当起点。
 *  unselected = 点在没选着的图元 / 部件上：先只选它（一步，能撤销），然后同 selection。
 *  empty      = 点在空处：对这一层；要点中一个图元才有意思的几项不出，只有对整份的几项。
 *  加东西、粘贴（讨论里写在 empty 那一行）新程序里还没有命令，等命令上架（UX 表第 5 件）。 */
const CONTEXT_BY_WHERE: Record<ContextWhere, (ctx: ToolCtx, at: PointerSample, hit: PickHit | null) => ContextPopup> = {
  selection: (ctx, at, hit) => onElement(ctx, at, hit, "selection", activeCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit!)),   // 点中的那一个成为 Active Selection（同左键点已经选着的；UX 表第 42 件）
  unselected: (ctx, at, hit) => onElement(ctx, at, hit, "unselected", clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace")),
  empty: (ctx, at) => ({ where: "empty", on: "self", fp: "none", items: [...selectCells(ctx, at, null), ...selectMenu(ctx, null)] }),
};
/** 点在东西上（选着的 / 没选着的）：点中的是这一层自己的图元 = 对它的那几项都出；是部件 = 只有对整份的（部件上没有一圈、一环、扩一圈可选）。 */
function onElement(ctx: ToolCtx, at: PointerSample, hit: PickHit | null, where: ContextWhere, first: readonly ApiCall[]): ContextPopup {
  const mine = hit && own(ctx, hit) ? hit : null;
  const on: ContextTarget = mine ? "element" : "child";   // 点中的不是这一层自己的图元 = 这一层的孩子（拾取只交这一层和它下面的）
  const fp: ContextFingerprint = !mine ? "part" : where === "unselected" ? mine.domain : fingerprintOf(ctx, mine);
  return { where, on, fp, first, items: [...(mine ? selectCells(ctx, at, mine) : [...sameAssetCell(ctx, hit), ...selectPlain()]), ...selectMenu(ctx, mine)] };
}
/** 选区的指纹（user 12-02「根据选区意图推断，抽象一个规则出来」）：选区里只有一种图元 = 那一种；几种混着 = 点中的那一种。 */
function fingerprintOf(ctx: ToolCtx, hit: PickHit): ContextFingerprint {
  const s = ctx.selection, kinds = (["point", "edge", "face"] as const).filter((k) => s[k].length > 0);
  return kinds.length === 1 ? kinds[0] : hit.domain;
}
/** 选择的常用那几格（user 11-30「- connected loop ring +」；12-02 胶囊退役后照中心表排成格子）：缩一圈、扩一圈、连着的一整块、一圈、一环 + 全选、反选。
 *  hit = 点中的这一层自己的图元；没有（空处）= 只有缩一圈、扩一圈（这一层有选着的图元才出）+ 全选、反选。一环对面不起作用（命令那一头照 Blender 不管面）= 点在面上不出。
 *  每一项的调用在点它的那一刻才算。 */
function selectCells(ctx: ToolCtx, at: PointerSample, hit: PickHit | null): SelectionWindowItem[] {
  const g = ctx.layer, s = ctx.selection;
  const less: SelectionWindowItem = { id: "sel.less", label: uiText("缩一圈", "Shrink"), hint: keyTextOf("select.less"), keepOpen: true, calls: () => [{ name: "mesh.select_less", args: { asset: g } }] };
  const more: SelectionWindowItem = { id: "sel.more", label: uiText("扩一圈", "Grow"), hint: keyTextOf("select.more"), keepOpen: true, calls: () => [{ name: "mesh.select_more", args: { asset: g } }] };
  if (!hit) return [...(s.point.length + s.edge.length + s.face.length > 0 ? [less, more] : []), ...selectPlain()];
  const loop = loopCalls(ctx, at, hit, "replace", false), ring = loopCalls(ctx, at, hit, "replace", true);
  return [
    less, more,
    { id: "sel.linked", label: uiText("连着的", "Linked"), hint: keyTextOf("select.linked"), calls: () => [{ name: "mesh.select_linked", args: { asset: g, [hit.domain]: hit.row } }] },
    ...(hit.domain === "face" ? [{ id: "sel.linkedStop", label: uiText("连着的一片", "Connected"), calls: () => linkedStopCalls(ctx, hit.row) }] : []),
    ...(typeof loop === "string" ? [] : [{ id: "sel.loop", label: uiText("一圈", "Loop"), hint: mouseKeyText("alt"), calls: () => loop.calls }]),
    ...(typeof ring === "string" || hit.domain === "face" ? [] : [{ id: "sel.ring", label: uiText("一环", "Ring"), hint: mouseKeyText("ctrl+alt"), calls: () => ring.calls }]),
    ...selectPlain(),
  ];
}
/** 「连着的一片」：从点中的面往外走，停在棱和 UV 接缝上、越过 auxiliary——和油漆桶默认填的是同一片（user 2026-12-15；绘制工单第 84 刀，规矩在 ../interaction/face-region.ts）。
 *  加进选区（同「连着的」）。油漆桶自己的「停在」改了不影响这里。 */
function linkedStopCalls(ctx: ToolCtx, face: number): readonly ApiCall[] {
  const faces = ctx.faceRegion(face, { kind: "connected", stopAt: { sharp: true, uvSeam: true } });
  return faces ? areaCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, { point: [], edge: [], face: faces }, "add") : [];
}
/** 点在部件上：选当前层级下所有同一定义（同双击部件；UX 表第 69 件；名字 user 12-06 定，格子上的短叫法「选择所有实例」也是 user 12-06 定的）。点中的不是这一层的直接部件里的东西 = 不交。 */
function sameAssetCell(ctx: ToolCtx, hit: PickHit | null): SelectionWindowItem[] {
  const lp = ctx.layerPath;
  if (!hit || hit.selectLocked || hit.path.length <= lp.length || !lp.every((x, i) => hit.path[i] === x)) return [];
  const part = hit.path[lp.length];
  return [{ id: "sel.sameAsset", label: uiText("选择所有实例", "Select all instances"), calls: () => sameAssetCalls(ctx.reader, ctx.sceneGuid, lp, part, "replace", selectableIn(ctx)) }];
}
/** 这一层的一个直接部件选不选得中：吸附的世界里有一份在它下面、并且没锁定选择（藏着的、没画的不在吸附的世界里）。在叫的那一刻读世界。 */
function selectableIn(ctx: ToolCtx): (path: readonly string[]) => boolean {
  const w = ctx.world(), ok = new Set<string>();
  for (let k = 0; k < w.count; k++) {
    if (w.selectLocked(k)) continue;
    const p = w.path(k);
    for (let n = 1; n <= p.length; n++) ok.add(p.slice(0, n).join("/"));
  }
  return (path) => ok.has(path.join("/"));
}
/** 对整份的两格：全选、反选（部件上、空处、图元上都有）。 */
const selectPlain = (): SelectionWindowItem[] => [
  { id: "sel.all", label: uiText("全选", "Select all"), hint: keyTextOf("select.all"), action: "select.all" },
  { id: "sel.invert", label: uiText("反选", "Invert"), hint: keyTextOf("select.invert"), action: "select.invert" },
];
/** 高级选择（「更多选择 ›」里）：点在图元上时先是对它的几条，再是对整份的。 */
function selectMenu(ctx: ToolCtx, hit: PickHit | null): SelectionWindowItem[] {
  const { reader, sceneGuid } = ctx, g = ctx.layer;
  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;   // seed 在点的那一刻定（每点一次换一个；只取种子，照 exact-math/random.ts 头注释用 crypto）
  const out: SelectionWindowItem[] = [];
  if (hit) {
    const d = hit.domain;
    out.push(
      { id: "sel.drop", label: uiText("取消这一个", "Deselect this"), calls: () => clickCalls(reader, sceneGuid, ctx.layerPath, hit, "toggle") },
      { id: "sel.similar", label: `选相似的${DOM_LABEL[d]}`, hint: keyTextOf("select.similar"), children: SIMILAR_MENU[d].map((m) => ({ id: `similar:${m.type}`, label: m.label, calls: () => [similarCall(g, m.type)] })) },
      { id: "sel.nth", label: "隔一个取消（从这一个起）", calls: () => [{ name: "mesh.select_nth", args: { asset: g, [d]: hit.row } }] },
    );
  }
  out.push(
    { id: "sel.none", label: uiText("全不选", "Deselect all"), hint: keyTextOf("select.none"), action: "select.none" },
    { id: "sel.sharp", label: uiText("尖锐边（30°）", "Sharp edges (30°)"), calls: () => [{ name: "mesh.select_sharp_edges", args: { asset: g } }] },
    { id: "sel.nonManifold", label: uiText("非流形", "Non-manifold"), hint: keyTextOf("select.nonManifold"), calls: () => [{ name: "mesh.select_non_manifold", args: { asset: g } }] },
    { id: "sel.mirror", label: uiText("镜像（X）", "Mirror (X)"), hint: keyTextOf("select.mirror"), calls: () => [{ name: "mesh.select_mirror", args: { asset: g } }] },
    { id: "sel.random", label: uiText("随机选一半", "Random half"), children: (["point", "edge", "face"] as const).map((k) => ({ id: `random:${k}`, label: DOM_LABEL[k], calls: () => [{ name: "mesh.select_random", args: { asset: g, domain: k, seed: seed() } }] })) },
  );
  return out;
}
/** 这一层摆在世界里的矩阵的逆（3 × 4 行优先）：把视线换到这份几何自己的空间。奇异 = null。 */
function invert(m: Float64Array): number[] | null {
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, Cc = d * h - e * g, det = a * A + b * B + c * Cc;
  if (!(Math.abs(det) > 0)) return null;
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, Cc / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const tx = m[3], ty = m[7], tz = m[11];
  r[3] = -(r[0] * tx + r[1] * ty + r[2] * tz); r[7] = -(r[4] * tx + r[5] * ty + r[6] * tz); r[11] = -(r[8] * tx + r[9] * ty + r[10] * tz);
  return r;
}
/** 选成环要跑的调用（Alt 点、选择小窗的「一圈」）：mode = replace / toggle，ring = 边圈。点中的不是这一层自己的图元 = 交回一句为什么。 */
function loopCalls(ctx: ToolCtx, at: PointerSample, hit: PickHit | null, mode: "replace" | "toggle" | "add" | "remove", ring: boolean): { label: string; calls: readonly ApiCall[] } | string {
  const layer = ctx.layer;
  if (!hit || !own(ctx, hit)) return "选成环：要点在这一层的点、边或面上";
  let rayArg: number[] | null = null;
  if (hit.domain !== "edge") {
    const M = ctx.activeMatrix(), inv = M ? invert(M) : null;
    if (!inv) return "选成环：这一层的矩阵是奇异的";
    const p = pointedSample(at), ray = p.pf.ray(p.x, p.y, p.vp), o = ray.origin, d = ray.dir;
    rayArg = [inv[0] * o.x + inv[1] * o.y + inv[2] * o.z + inv[3], inv[4] * o.x + inv[5] * o.y + inv[6] * o.z + inv[7], inv[8] * o.x + inv[9] * o.y + inv[10] * o.z + inv[11],
      inv[0] * d.x + inv[1] * d.y + inv[2] * d.z, inv[4] * d.x + inv[5] * d.y + inv[6] * d.z, inv[8] * d.x + inv[9] * d.y + inv[10] * d.z];
  }
  // 替换时这一层直接选着的部件也清（clickCalls 空处 replace 的部件那一半；网格自己的选区由命令清，清之前它要数「已经选着没有」）
  const parts = mode === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, null, "replace").filter((c) => c.name === "document.asset.set_property_values") : [];
  const what = hit.domain === "face" ? "面环" : ring ? "边圈" : "边环";
  return { label: `选${what}`, calls: [...parts, { name: "mesh.select_loop", args: { asset: layer, ...(hit.domain === "edge" ? { edge: hit.row } : hit.domain === "point" ? { point: hit.row } : { face: hit.row }), mode, ...(ring ? { ring: true } : {}), ...(rayArg ? { ray: rayArg } : {}) } }] };
}
